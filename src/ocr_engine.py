"""Offline OCR engine: images -> clean text PDF + Word (.docx).

Pipeline (everything runs locally, no network):
  1. PP-OCRv5 text detection + Korean/English recognition (ONNX Runtime)
  2. Tesseract (kor+eng) only to restore word spacing the recogniser drops
  3. layout analysis: columns, rows, questions, choices, passages
  4. write a typeset PDF (no source image) and an editable .docx
"""
from __future__ import annotations

import html
import io
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Iterable

import cv2
import numpy as np
from PIL import Image, ImageOps

try:  # iPhone HEIC photos
    from pillow_heif import register_heif_opener
    register_heif_opener()
except Exception:  # pragma: no cover
    pass

import pymupdf
from docx import Document
from docx.enum.text import WD_BREAK
from docx.oxml.ns import qn
from docx.shared import Pt, Cm, RGBColor

import layout
from paddle_ocr import PaddleOCR

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff", ".webp", ".gif", ".heic", ".heif"}
# Malgun Gothic is on every Windows 10/11; Apple SD Gothic Neo on every Mac
DOCX_FONT = "Apple SD Gothic Neo" if sys.platform == "darwin" else "맑은 고딕"


def app_dir() -> Path:
    return Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))


def _find(*rel: str) -> Path:
    for base in (app_dir(), app_dir().parent, Path(os.environ.get("OFFLINEOCR_HOME", "."))):
        p = base.joinpath(*rel)
        if p.exists():
            return p
    raise FileNotFoundError("/".join(rel) + " 를 찾을 수 없습니다.")


def list_images(paths: Iterable[str | os.PathLike]) -> list[Path]:
    out: list[Path] = []
    for p in map(Path, paths):
        if p.is_dir():
            out += sorted(q for q in p.iterdir() if q.suffix.lower() in IMAGE_EXTS)
        elif p.suffix.lower() in IMAGE_EXTS and p.exists():
            out.append(p)
    seen, uniq = set(), []
    for p in out:
        if p.resolve() not in seen:
            seen.add(p.resolve()); uniq.append(p)
    return uniq


def load_image(path: Path) -> Image.Image:
    im = Image.open(path)
    im.seek(0)
    im = ImageOps.exif_transpose(im)  # phone photos: honour rotation flag
    if im.mode not in ("RGB", "L"):
        bg = Image.new("RGB", im.size, "white")
        rgba = im.convert("RGBA")
        bg.paste(rgba, mask=rgba.split()[-1])
        im = bg
    return im.convert("RGB")


@dataclass
class PageResult:
    source: Path
    blocks: list            # layout.Block list
    text: str


@dataclass
class Options:
    make_pdf: bool = True
    make_docx: bool = True
    out_dir: Path | None = None
    base_name: str = ""


class OcrEngine:
    def __init__(self):
        import tesserocr
        self.ocr = PaddleOCR(_find("models"))
        layout.load_words(_find("models") / "en_words.txt")
        self.tess = tesserocr.PyTessBaseAPI(path=str(_find("tessdata")), lang="kor+eng",
                                            psm=tesserocr.PSM.SINGLE_LINE)
        self.tess.SetVariable("preserve_interword_spaces", "1")

    def close(self):
        try:
            self.tess.End()
        except Exception:
            pass

    def ocr_page(self, path: Path) -> PageResult:
        img = load_image(path)
        bgr = cv2.cvtColor(np.asarray(img), cv2.COLOR_RGB2BGR)
        lines = self.ocr(bgr)
        # answer blanks / underlines found as horizontal rules -> "________" tokens
        try:
            hs = sorted(l.h for l in lines)
            med_h = hs[len(hs) // 2] if hs else 30.0
            for x0, y, x1 in self.ocr.blank_lines(bgr, [l.box for l in lines]):
                top, bot = y - 0.75 * med_h, y + 0.25 * med_h
                box = np.array([[x0, top], [x1, top], [x1, bot], [x0, bot]], np.float32)
                lines.append(layout.TextLine(box, "________", 1.0))
        except Exception:
            pass
        for l in lines:
            if l.text == "________":
                continue
            try:
                crop = self.ocr._crop(bgr, l.box)
                self.tess.SetImage(Image.fromarray(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)))
                l.text = layout.respace(l.text, (self.tess.GetUTF8Text() or "").strip())
            except Exception:
                pass
        blocks = layout.build_blocks(lines, bgr.shape[1], bgr.shape[0])
        text = "\n".join(b.text for b in blocks)
        return PageResult(path, blocks, text)


# ---------------------------------------------------------------- PDF
CSS = """
body { font-family: Nanum; font-size: 10pt; line-height: 1.45; color: #111; }
p { margin: 0 0 5pt 0; }
p.title { font-size: 15pt; font-weight: bold; margin: 0 0 8pt 0; border-bottom: 1.5pt solid #222; padding-bottom: 3pt; }
p.q { font-weight: bold; margin-top: 8pt; }
p.c { margin-left: 10pt; }
p.t { margin-left: 4pt; }
p.pass { margin: 0 0 3pt 10pt; padding-left: 6pt; border-left: 2.5pt solid #bbb; color: #222; }
p.h { font-weight: bold; margin-top: 10pt; }
p.hd { font-size: 8.5pt; color: #666; }
p.ft { font-size: 8.5pt; color: #666; margin-top: 10pt; text-align: center; }
table.wt { border-collapse: collapse; width: 100%; margin: 6pt 0; }
table.wt th { background: #e8e8e8; font-weight: bold; border: 0.8pt solid #444; padding: 2pt 3pt; font-size: 8.5pt; }
table.wt td { border: 0.8pt solid #444; padding: 2pt 3pt; font-size: 8.5pt; }
p.pg { page-break-before: always; font-size: 1pt; margin: 0; }
"""


def _css(scale: float) -> str:
    return re.sub(r"(\d+(?:\.\d+)?)pt", lambda m: f"{float(m.group(1)) * scale:.2f}pt", CSS)


def _blocks_html(pages: list[PageResult]) -> str:
    out = ["<body>"]
    for i, pr in enumerate(pages):
        if i:
            out.append('<p class="pg">&nbsp;</p>')
        for b in pr.blocks:
            t = html.escape(b.text)
            if b.kind == "table" and b.rows:
                out.append('<table class="wt">')
                for ri, r in enumerate(b.rows):
                    tag = "th" if ri == 0 else "td"
                    out.append("<tr>" + "".join(f"<{tag}>{html.escape(c)}</{tag}>" for c in r) + "</tr>")
                out.append("</table>")
                continue
            if b.kind == "title":
                out.append(f'<p class="title">{t}</p>')
            elif b.kind == "question":
                m = re.match(r"^(\[서술형 \d\]\s*)?(\d{1,2})\s(.*)$", b.text)
                out.append(f'<p class="q">{t}</p>')
            elif b.kind in ("choice", "choices"):
                out.append(f'<p class="c">{t}</p>')
            elif b.kind == "heading":
                out.append(f'<p class="h">{t}</p>')
            elif b.kind == "passage":
                out.append(f'<p class="pass">{t}</p>')
            elif b.kind == "header":
                out.append(f'<p class="hd">{t}</p>')
            elif b.kind == "footer":
                out.append(f'<p class="ft"><i>{t}</i></p>')
            else:
                out.append(f'<p class="t">{t}</p>')
    out.append("</body>")
    return "\n".join(out)


def _render(pages: list[PageResult], scale: float, margin: float) -> bytes:
    fonts = _find("fonts")
    css = "@font-face{font-family:Nanum;src:url(NanumGothic-Regular.ttf);}" \
          "@font-face{font-family:Nanum;font-weight:bold;src:url(NanumGothic-Bold.ttf);}" + _css(scale)
    story = pymupdf.Story(html=_blocks_html(pages), user_css=css, archive=pymupdf.Archive(str(fonts)))
    media = pymupdf.paper_rect("a4")
    where = media + (margin, margin, -margin, -margin)
    buf = io.BytesIO()
    writer = pymupdf.DocumentWriter(buf)
    more = 1
    while more:
        dev = writer.begin_page(media)
        more, _ = story.place(where)
        story.draw(dev)
        writer.end_page()
    writer.close()
    return buf.getvalue()


def write_pdf(pages: list[PageResult], dest: Path) -> None:
    """Typeset the text; shrink the type until every source image fits on one A4 page."""
    data = b""
    for scale, margin in ((1.0, 50), (0.92, 46), (0.85, 42), (0.78, 40), (0.72, 36)):
        data = _render(pages, scale, margin)
        n = pymupdf.open("pdf", data).page_count
        if n <= len(pages):
            break
    doc = pymupdf.open("pdf", data)
    doc.set_metadata({"producer": "Offline OCR", "title": dest.stem})
    try:
        doc.subset_fonts()
    except Exception:
        pass
    data = doc.tobytes(garbage=3, deflate=True)
    doc.close()
    dest.write_bytes(data)


# ---------------------------------------------------------------- DOCX
def _set_run_font(run, size_pt: float | None = None, bold: bool = False, italic=False, color=None):
    run.font.name = DOCX_FONT
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = rpr.makeelement(qn("w:rFonts"), {})
        rpr.append(rfonts)
    for k in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        rfonts.set(qn(k), DOCX_FONT)
    if size_pt:
        run.font.size = Pt(size_pt)
    run.bold = bold
    run.italic = italic
    if color:
        run.font.color.rgb = RGBColor(*color)


def write_docx(pages: list[PageResult], dest: Path) -> None:
    d = Document()
    sec = d.sections[0]
    sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
    sec.left_margin = sec.right_margin = Cm(2.0)
    sec.top_margin = sec.bottom_margin = Cm(2.0)
    st = d.styles["Normal"]
    st.font.name = DOCX_FONT
    st.font.size = Pt(10.5)
    rpr = st.element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = rpr.makeelement(qn("w:rFonts"), {}); rpr.append(rfonts)
    for k in ("w:ascii", "w:hAnsi", "w:eastAsia", "w:cs"):
        rfonts.set(qn(k), DOCX_FONT)
    st.paragraph_format.space_after = Pt(4)
    st.paragraph_format.line_spacing = 1.3

    for i, pr in enumerate(pages):
        if i:
            d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
        for b in pr.blocks:
            if b.kind == "table" and b.rows:
                ncol = max(len(r) for r in b.rows)
                tb = d.add_table(rows=len(b.rows), cols=ncol)
                tb.style = "Table Grid"
                for ri, r in enumerate(b.rows):
                    for ci, c in enumerate(r):
                        cell = tb.cell(ri, ci)
                        cell.paragraphs[0].paragraph_format.space_after = Pt(0)
                        _set_run_font(cell.paragraphs[0].add_run(c), 9, bold=(ri == 0))
                d.add_paragraph()
                continue
            p = d.add_paragraph()
            pf = p.paragraph_format
            if b.kind == "title":
                _set_run_font(p.add_run(b.text), 16, bold=True)
            elif b.kind == "question":
                pf.space_before = Pt(8)
                _set_run_font(p.add_run(b.text), bold=True)
            elif b.kind in ("choice", "choices"):
                pf.left_indent = Cm(0.5)
                _set_run_font(p.add_run(b.text))
            elif b.kind == "heading":
                pf.space_before = Pt(8)
                _set_run_font(p.add_run(b.text), bold=True)
            elif b.kind == "passage":
                pf.left_indent = Cm(0.5)
                _set_run_font(p.add_run(b.text), color=(0x22, 0x22, 0x22))
            elif b.kind == "header":
                _set_run_font(p.add_run(b.text), 8.5, color=(0x66, 0x66, 0x66))
            elif b.kind == "footer":
                p.alignment = 1
                _set_run_font(p.add_run(b.text), 8.5, italic=True, color=(0x66, 0x66, 0x66))
            else:
                pf.left_indent = Cm(0.2)
                _set_run_font(p.add_run(b.text))
    d.core_properties.title = dest.stem
    tmp = dest.with_name(dest.stem + ".tmp.docx")
    d.save(tmp)
    os.replace(tmp, dest)


def unique_path(p: Path) -> Path:
    if not p.exists():
        return p
    n = 2
    while True:
        q = p.with_name(f"{p.stem} ({n}){p.suffix}")
        if not q.exists():
            return q
        n += 1


def run_job(images: list[Path], opt: Options,
            progress: Callable[[int, int, str], None] = lambda *a: None,
            cancelled: Callable[[], bool] = lambda: False) -> list[Path]:
    """OCR all images and write one combined PDF and/or DOCX. Returns created files."""
    if not images:
        raise ValueError("이미지가 없습니다.")
    out_dir = Path(opt.out_dir or images[0].parent)
    out_dir.mkdir(parents=True, exist_ok=True)
    progress(0, len(images), "OCR 엔진 불러오는 중...")
    engine = OcrEngine()
    try:
        results: list[PageResult] = []
        n = len(images)
        for i, img in enumerate(images):
            if cancelled():
                raise InterruptedError("취소되었습니다.")
            progress(i, n, f"OCR 분석 중 ({i + 1}/{n}): {img.name}")
            results.append(engine.ocr_page(img))
        progress(n, n, "PDF / Word 파일 만드는 중...")
        base = opt.base_name.strip() or (images[0].stem + "_OCR" if n == 1 else "OCR_결과")
        created: list[Path] = []
        if opt.make_pdf:
            p = unique_path(out_dir / f"{base}.pdf"); write_pdf(results, p); created.append(p)
        if opt.make_docx:
            p = unique_path(out_dir / f"{base}.docx"); write_docx(results, p); created.append(p)
        progress(n, n, "완료")
        return created
    finally:
        engine.close()
