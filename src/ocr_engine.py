"""Offline OCR engine: images -> searchable PDF + Word (.docx).

Uses Tesseract (bundled inside the `tesserocr` wheel) with Korean + English
models stored next to the program. No network access is used anywhere.
"""
from __future__ import annotations

import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Iterable

from PIL import Image, ImageFilter, ImageMath, ImageOps

try:  # iPhone HEIC photos
    from pillow_heif import register_heif_opener
    register_heif_opener()
except Exception:  # pragma: no cover
    pass

import pymupdf
import tesserocr
from docx import Document
from docx.enum.text import WD_BREAK
from docx.oxml.ns import qn
from docx.shared import Pt, Cm

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff", ".webp", ".gif", ".heic", ".heif"}
A4 = pymupdf.paper_rect("a4")
# Malgun Gothic is on every Windows 10/11; Apple SD Gothic Neo on every Mac
DOCX_FONT = "Apple SD Gothic Neo" if sys.platform == "darwin" else "맑은 고딕"


def app_dir() -> Path:
    return Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parent))


def find_tessdata() -> Path:
    for cand in (app_dir() / "tessdata", app_dir().parent / "tessdata",
                 Path(os.environ.get("OFFLINEOCR_TESSDATA", "")) if os.environ.get("OFFLINEOCR_TESSDATA") else None):
        if cand and (cand / "kor.traineddata").exists():
            return cand
    raise FileNotFoundError("tessdata (kor.traineddata) 폴더를 찾을 수 없습니다.")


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


def preprocess(im: Image.Image) -> Image.Image:
    """Greyscale + flatten uneven lighting of phone photos + contrast stretch."""
    g = ImageOps.grayscale(im)
    # keep OCR resolution reasonable: long side 2000..3600 px
    long_side = max(g.size)
    if long_side < 2000:
        s = 2000 / long_side
        g = g.resize((round(g.width * s), round(g.height * s)), Image.LANCZOS)
    elif long_side > 3600:
        s = 3600 / long_side
        g = g.resize((round(g.width * s), round(g.height * s)), Image.LANCZOS)
    bg = g.filter(ImageFilter.GaussianBlur(max(g.size) / 75))
    flat = ImageMath.lambda_eval(
        lambda a: a["convert"](a["min"](a["max"](
            a["float"](a["g"]) * 255.0 / (a["float"](a["bg"]) + 1.0), 0.0), 255.0), "L"),
        g=g, bg=bg)
    return ImageOps.autocontrast(flat, cutoff=1)


@dataclass
class PageResult:
    source: Path
    text: str
    words: list              # [(x0, y0, x1, y1, word, line_id, space_after)] in OCR-image pixels
    image: Image.Image       # original (rotated) colour image
    ocr_size: tuple[int, int] = (0, 0)


@dataclass
class Options:
    languages: str = "kor+eng"
    combine: bool = True           # one PDF/DOCX for all images, else one per image
    make_pdf: bool = True
    make_docx: bool = True
    jpeg_quality: int = 80
    max_image_px: int = 2600       # down-scale the picture stored in the PDF
    out_dir: Path | None = None
    base_name: str = ""


class OcrEngine:
    def __init__(self, tessdata: Path | None = None, languages: str = "kor+eng"):
        self.tessdata = Path(tessdata or find_tessdata())
        self.languages = languages
        # SINGLE_COLUMN, not AUTO: AUTO's page-layout step cuts the first Korean
        # syllable off a line (e.g. "안녕하세요" -> "녕하세요") and splits long lines.
        self.api = tesserocr.PyTessBaseAPI(path=str(self.tessdata), lang=languages,
                                           psm=tesserocr.PSM.SINGLE_COLUMN)
        # Korean model relies on this (otherwise spaces appear inside words)
        self.api.SetVariable("preserve_interword_spaces", "1")

    def close(self):
        self.api.End()

    def ocr_page(self, path: Path) -> PageResult:
        img = load_image(path)
        pre = preprocess(img)
        api = self.api
        api.SetImage(pre)
        api.SetSourceResolution(300)
        if not api.Recognize():
            raise RuntimeError(f"OCR 실패: {path.name}")
        text = api.GetUTF8Text() or ""
        words = []
        ri = api.GetIterator()
        line_id = 0
        if ri is not None:
            level = tesserocr.RIL.WORD
            for w in tesserocr.iterate_level(ri, level):
                if w.IsAtBeginningOf(tesserocr.RIL.TEXTLINE):
                    line_id += 1
                t = (w.GetUTF8Text(level) or "").strip()
                bb = w.BoundingBox(level)
                if t and bb:
                    words.append((*bb, t, line_id))
        api.Clear()
        # Korean "words" from the iterator can be single syllables; use the
        # page text (which knows the real spacing) to decide where spaces go.
        spaced, cur = [], 0
        for k, (x0, y0, x1, y1, t, line) in enumerate(words):
            j = text.find(t, cur)
            if j >= 0 and j - cur < 200:
                cur = j + len(t)
                sp = cur < len(text) and text[cur] == " "
            else:
                sp = True
            spaced.append((x0, y0, x1, y1, t, line, sp))
        return PageResult(path, clean_text(text), spaced, img, pre.size)


def clean_text(t: str) -> str:
    t = t.replace("\f", "").replace("\r", "")
    lines = [re.sub(r" {3,}", "    ", ln.rstrip()) for ln in t.split("\n")]
    out, blank = [], 0
    for ln in lines:
        if ln.strip():
            out.append(ln); blank = 0
        else:
            blank += 1
            if blank == 1:
                out.append("")
    return "\n".join(out).strip() + "\n"


# ---------------------------------------------------------------- writers
def write_pdf(pages: list[PageResult], dest: Path, opt: Options) -> None:
    doc = pymupdf.open()
    fontname, font = "KOCR", _cjk_font()
    for pr in pages:
        im = pr.image
        if max(im.size) > opt.max_image_px:
            s = opt.max_image_px / max(im.size)
            im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        landscape = im.width > im.height
        page_rect = pymupdf.Rect(0, 0, A4.height, A4.width) if landscape else A4
        page = doc.new_page(width=page_rect.width, height=page_rect.height)
        # fit image into the page keeping aspect ratio
        scale = min(page_rect.width / im.width, page_rect.height / im.height)
        w, h = im.width * scale, im.height * scale
        x0, y0 = (page_rect.width - w) / 2, (page_rect.height - h) / 2
        target = pymupdf.Rect(x0, y0, x0 + w, y0 + h)
        import io
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=opt.jpeg_quality, optimize=True)
        page.insert_image(target, stream=buf.getvalue())
        page.insert_font(fontname=fontname, fontbuffer=font.buffer)
        _add_text_layer(page, pr, target, fontname)
    doc.set_metadata({"producer": "Offline OCR (Tesseract + PyMuPDF)", "title": dest.stem})
    doc.subset_fonts()
    tmp = dest.with_suffix(".tmp.pdf")
    doc.save(tmp, garbage=3, deflate=True)
    doc.close()
    os.replace(tmp, dest)


_FONT = None


def _cjk_font() -> pymupdf.Font:
    global _FONT
    if _FONT is None:
        _FONT = pymupdf.Font("cjk")  # Droid Sans Fallback built into MuPDF (Hangul+Latin)
    return _FONT


def _add_text_layer(page, pr: PageResult, target: pymupdf.Rect, fontname: str) -> None:
    """Invisible (render mode 3) text placed exactly over each recognised word."""
    font = _cjk_font()
    sx = target.width / pr.ocr_size[0]
    sy = target.height / pr.ocr_size[1]
    words = pr.words
    for i, (x0, y0, x1, y1, word, line, space_after) in enumerate(words):
        last_in_line = i + 1 >= len(words) or words[i + 1][5] != line
        h = (y1 - y0) * sy
        w = (x1 - x0) * sx
        if h <= 0.5 or w <= 0.5:
            continue
        fs = max(2.0, h * 0.95)
        tl = font.text_length(word, fontsize=fs)
        if tl <= 0:
            continue
        base = pymupdf.Point(target.x0 + x0 * sx, target.y0 + y1 * sy - h * 0.12)
        try:
            page.insert_text(base, word + " " if (space_after and not last_in_line) else word, fontsize=fs, fontname=fontname, render_mode=3,
                             morph=(base, pymupdf.Matrix(w / tl, 1)))
        except Exception:
            pass


def _set_run_font(run, size_pt: float | None = None, bold: bool = False):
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


def write_docx(pages: list[PageResult], dest: Path, opt: Options) -> None:
    d = Document()
    sec = d.sections[0]
    sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
    for m in ("left_margin", "right_margin"):
        setattr(sec, m, Cm(2.0))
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

    for i, pr in enumerate(pages):
        h = d.add_paragraph()
        _set_run_font(h.add_run(f"[{i + 1}] {pr.source.name}"), 12, bold=True)
        for block in pr.text.strip().split("\n\n"):
            if not block.strip():
                continue
            p = d.add_paragraph()
            lines = block.split("\n")
            for j, ln in enumerate(lines):
                r = p.add_run(ln)
                _set_run_font(r)
                if j < len(lines) - 1:
                    r.add_break()
        if i < len(pages) - 1:
            d.add_paragraph().add_run().add_break(WD_BREAK.PAGE)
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
    """OCR all images and write outputs. Returns the list of created files."""
    if not images:
        raise ValueError("이미지가 없습니다.")
    out_dir = Path(opt.out_dir or images[0].parent)
    out_dir.mkdir(parents=True, exist_ok=True)
    engine = OcrEngine(languages=opt.languages)
    created: list[Path] = []
    try:
        results: list[PageResult] = []
        n = len(images)
        for i, img in enumerate(images):
            if cancelled():
                raise InterruptedError("취소되었습니다.")
            progress(i, n, f"OCR 분석 중 ({i + 1}/{n}): {img.name}")
            pr = engine.ocr_page(img)
            if opt.combine:
                results.append(pr)
            else:
                created += _write(out_dir, img.stem + "_OCR", [pr], opt)
                pr.image = None  # free memory
        if opt.combine:
            progress(n, n, "PDF / Word 파일 만드는 중...")
            base = opt.base_name.strip() or (images[0].stem + "_OCR" if n == 1 else "OCR_결과")
            created += _write(out_dir, base, results, opt)
        progress(n, n, "완료")
        return created
    finally:
        engine.close()


def _write(out_dir: Path, base: str, pages: list[PageResult], opt: Options) -> list[Path]:
    made = []
    if opt.make_pdf:
        p = unique_path(out_dir / f"{base}.pdf"); write_pdf(pages, p, opt); made.append(p)
    if opt.make_docx:
        p = unique_path(out_dir / f"{base}.docx"); write_docx(pages, p, opt); made.append(p)
    return made
