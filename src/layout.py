"""Turn raw OCR text lines into structured blocks (questions, choices, passages)."""
from __future__ import annotations

import re
import statistics
from dataclasses import dataclass
from difflib import SequenceMatcher

from paddle_ocr import TextLine

CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩"
CIRCLED_RE = re.compile(f"([{CIRCLED}])")
LET_CIRCLED = "ⓐⓑⓒⓓⓔ"


@dataclass
class Block:
    kind: str      # title | question | choices | text | passage | heading | footer | header
    text: str
    pts: str = ""
    rows: list | None = None   # table cells (kind == "table")


# ------------------------------------------------------------------ spacing
def respace(paddle_text: str, tess_text: str) -> str:
    """Paddle's Korean model often drops spaces; Tesseract keeps them.
    Take Paddle's characters and add the spaces Tesseract found at aligned positions."""
    if not tess_text.strip():
        return paddle_text
    paddle_text = paddle_text.replace("’", "'").replace("‘", "'")
    tess_text = tess_text.replace("’", "'").replace("‘", "'")
    p = paddle_text
    pc = [i for i, ch in enumerate(p) if not ch.isspace()]
    ps = "".join(p[i] for i in pc)
    ts_chars, tess_space_before = [], set()
    pending = False
    for ch in tess_text:
        if ch.isspace():
            pending = bool(ts_chars)
            continue
        if pending:
            tess_space_before.add(len(ts_chars)); pending = False
        ts_chars.append(ch)
    ts = "".join(ts_chars)
    sm = SequenceMatcher(None, ps, ts, autojunk=False)
    add_before = set()  # indices in ps before which to ensure a space
    for a, b, n in sm.get_matching_blocks():
        for k in range(n):
            if (b + k) in tess_space_before and (a + k) > 0:
                add_before.add(a + k)
    out, last_ps = [], -1
    # rebuild from p, inserting spaces
    ps_index = {orig: j for j, orig in enumerate(pc)}
    for i, ch in enumerate(p):
        j = ps_index.get(i)
        if j is not None and j in add_before and out and not out[-1].isspace():
            out.append(" ")
        out.append(ch)
    return "".join(out)


# ------------------------------------------------------------------ columns
def split_columns(lines: list[TextLine], width: float) -> list[list[TextLine]]:
    if len(lines) < 8:
        return [lines]
    best, best_cross = None, 10 ** 9
    for k in range(int(width * 0.38), int(width * 0.62), max(1, int(width * 0.005))):
        cross = sum(1 for l in lines if l.x0 < k < l.x1)
        if cross < best_cross:
            best, best_cross = k, cross
    if best is None:
        return [lines]
    left = [l for l in lines if (l.x0 + l.x1) / 2 < best]
    right = [l for l in lines if (l.x0 + l.x1) / 2 >= best]
    if best_cross <= 0.03 * len(lines) and len(left) >= 0.08 * len(lines) and len(right) >= 0.08 * len(lines):
        return [left, right]
    return [lines]


def _slope(l: TextLine) -> float:
    dx = float(l.box[1, 0] - l.box[0, 0])
    return float((l.box[1, 1] - l.box[0, 1]) / dx) if dx > 1 else 0.0


def _rows(lines: list[TextLine]) -> list[list[TextLine]]:
    """Group boxes into text rows, compensating for the tilt of photographed pages."""
    import numpy as np
    cx0 = statistics.mean((l.x0 + l.x1) / 2 for l in lines)
    cxs = np.array([(l.x0 + l.x1) / 2 - cx0 for l in lines])
    cys = np.array([l.cy for l in lines])
    ws = np.array([l.x1 - l.x0 for l in lines])
    hmed = statistics.median(l.h for l in lines)
    best_a, best_sc = 0.0, -1.0
    for a in np.linspace(-0.06, 0.06, 49):          # tan(angle) candidates, about +-3.4 degrees
        y = cys - a * cxs
        hist, _ = np.histogram(y, bins=np.arange(y.min(), y.max() + hmed * 0.5, hmed * 0.5), weights=ws)
        sc = float((hist ** 2).sum())
        if sc > best_sc:
            best_a, best_sc = float(a), sc
    gs = best_a

    def yc(l: TextLine) -> float:
        return l.cy - gs * ((l.x0 + l.x1) / 2 - cx0)

    keyed = sorted(((yc(l), l) for l in lines), key=lambda t: t[0])
    rows: list[list[tuple[float, TextLine]]] = []
    for y, l in keyed:
        placed = False
        for r in rows[-3:]:
            ry = statistics.mean(v for v, _ in r)
            rh = min(x.h for _, x in r)
            if abs(ry - y) < 0.5 * min(rh, l.h):
                r.append((y, l)); placed = True; break
        if not placed:
            rows.append([(y, l)])
    out = []
    for r in rows:
        out.append([l for _, l in sorted(r, key=lambda t: t[1].x0)])
    return sorted(out, key=lambda r: statistics.mean(yc(x) for x in r))


def _row_text(r: list[TextLine]) -> str:
    s = r[0].text
    for prev, cur in zip(r, r[1:]):
        gap = cur.x0 - prev.x1
        h = max(prev.h, cur.h)
        s += " " + cur.text
    return re.sub(r"\s+", " ", s).strip()


# ------------------------------------------------------------------ blocks
Q_RE = re.compile(r"^(\d{1,2})\s*(?=[^\d\s)])")
PTS_RE = re.compile(r"\s*(\d)\s*점\s*$")
LABEL_RE = re.compile(r"^서술형\s*(\d)$")


def _lang(t: str) -> str:
    ko = len(re.findall(r"[가-힣]", t)); en = len(re.findall(r"[A-Za-z]", t))
    return "ko" if ko > en * 0.5 else "en"


def _drop_noise_tokens(lines: list[TextLine], med_h: float) -> list[TextLine]:
    """Remove lone bracket glyphs ('[' ']') and stray 'I' / 'l' / 'j' that are really the brackets
    drawn around handwritten answers."""
    out = []
    for l in lines:
        t = l.text.strip()
        if t in ("[", "]", "[]", "[ ]", "]]", "[[", "|", "||", "j", ".j", "]."):
            continue
        out.append(l)
    final = []
    for l in out:
        t = l.text.strip()
        if t in ("I", "l", "1", "J", "i") and (l.x1 - l.x0) < 1.0 * l.h:
            same_row = [o for o in out if o is not l and abs(o.cy - l.cy) < 0.5 * med_h]
            gl = min((l.x0 - o.x1 for o in same_row if o.x1 <= l.x0 + 2), default=1e9)
            gr = min((o.x0 - l.x1 for o in same_row if o.x0 >= l.x1 - 2), default=1e9)
            if (gl > 1.0 * med_h and gl < 1e8) or (gr > 1.0 * med_h and gr < 1e8):
                continue
        final.append(l)
    return final


def _clean_handwriting_debris(t: str) -> str:
    """Brackets drawn around handwritten answers leave stray 'I' / '1' / 'j' next to them."""
    t = re.sub(r"(\[\S*)\s+[Ij1l](?=\s|$|\])", r"\1", t)        # "[day I or"  -> "[day or"
    t = re.sub(r"(?<=\s)[Ij1l]\s+(?=\S*\])", "", t)               # "I means]"   -> "means]"
    t = re.sub(r"^[.·]+(?=[A-Z가-힣])", "", t)
    t = re.sub(r"\s[Il1]\s+([a-z]{2,})\s+[Il1]([.!?])$", r" \1\2", t)   # "happier I place 1." -> "happier place."
    return t


def _norm(t: str) -> str:
    t = re.sub(f"([{CIRCLED}{LET_CIRCLED}])(?=\\S)", r"\1 ", t)
    t = re.sub(r"\s+([,.?!])", r"\1", t)
    t = re.sub(r"\s[o°]\s*(?=[" + CIRCLED + "])", " ", t)
    t = re.sub(r"\bl(?=['’](?:ve|m|ll|d|re)\b)", "I", t)
    t = re.sub(r"(괄호\s*)\S{0,3}\s*~\s*\S{0,3}(에)", r"\1ⓐ~ⓔ\2", t)
    if t.count("[") > t.count("]") and "/" in t:
        t = re.sub(r"(\[\s*\w+\s*/\s*\w+)(?!\w)", r"\1]", t, count=1)
    t = t.replace("[ ", "[").replace(" ]", "]")
    t = re.sub(r"\s*/\s*", " / ", t) if re.search(r"\w\s?/\s?\w", t) and "(" in t else t
    return t.strip()


def _snap_labels(lines: list[TextLine], med_h: float) -> None:
    """Small '(A)' '(B)' labels sit above their blank; move them onto the blank's row."""
    import numpy as np
    blanks = [l for l in lines if l.text == "________"]
    for l in lines:
        if not re.fullmatch(r"\(\s*[A-E]\s*\)", l.text):
            continue
        best, bd = None, 1e9
        for b in blanks:
            ox = min(l.x1, b.x1) - max(l.x0, b.x0)
            dy = abs(b.cy - l.cy)
            if ox > 0.3 * (l.x1 - l.x0) and dy < 1.6 * med_h and dy < bd:
                best, bd = b, dy
        if best is not None:
            l.box = l.box + np.array([0.0, best.cy - l.cy], np.float32)




# ------------------------------------------------------------------ spelling repair
_WORDS: set[str] = set()
_BYLEN: dict[int, list[str]] = {}
_SHORT = set("a an as at be by do go he i if in is it me my no of on or so to up us we am ok oh".split())
_CONF = {frozenset(p) for p in ("co", "oa", "eo", "ec", "uv", "wu", "il", "l1", "rn", "nh", "tf", "ij", "gq",
                               "yv", "uo", "ae", "ft", "vy", "ou", "ea", "su", "cu", "ce", "cd", "dl", "tl")}


def load_words(path) -> None:
    global _WORDS, _BYLEN
    try:
        with open(path, encoding="utf-8") as f:
            _WORDS = {w.strip() for w in f if w.strip()}
    except OSError:
        _WORDS = set()
    _BYLEN = {}
    for w in _WORDS:
        _BYLEN.setdefault(len(w), []).append(w)


def _known(w: str) -> bool:
    w = w.lower()
    return w in _WORDS or w in _SHORT or (w.endswith("s") and w[:-1] in _WORDS) \
        or (w.endswith("'s") and w[:-2] in _WORDS) or (w.endswith("ed") and w[:-2] in _WORDS) \
        or (w.endswith("d") and w[:-1] in _WORDS) or (w.endswith("ing") and (w[:-3] in _WORDS or w[:-3] + "e" in _WORDS))


def _wdist(a: str, b: str, limit: float) -> float:
    n, m = len(a), len(b)
    prev = [float(j) for j in range(m + 1)]
    for i in range(1, n + 1):
        cur = [float(i)] + [0.0] * m
        for j in range(1, m + 1):
            if a[i - 1] == b[j - 1]:
                sub = 0.0
            elif frozenset((a[i - 1], b[j - 1])) in _CONF:
                sub = 0.5
            else:
                sub = 1.0
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + sub)
        if min(cur) > limit:
            return 9.0
        prev = cur
    return prev[m]


def _fix_word(w: str, first: bool, prose: bool = False) -> str:
    if len(w) < 4:
        return w
    mixed = (not w.isupper()) and (not w.islower()) and (not w[0].isupper() or any(c.isupper() for c in w[1:]))
    if prose and not first and not w.isupper() and (w[0].isupper() or mixed):
        lw0 = w.lower()
        if _known(lw0) and lw0 in _WORDS:
            return lw0
    if _known(w):
        return w
    if w[0].isupper() and not first and not w.isupper() and not prose:
        return w
    lw = w.lower()
    cands = {lw}
    if "ri" in lw:
        cands.add(lw.replace("ri", "n"))
    if "rn" in lw:
        cands.add(lw.replace("rn", "m"))
    best, bc, tie = None, 1.01, False
    for c in cands:
        for L in (len(c) - 1, len(c), len(c) + 1):
            for cand in _BYLEN.get(L, ()):
                d = _wdist(c, cand, bc)
                if c is not lw:
                    d += 0.4
                if d < bc - 1e-9:
                    best, bc, tie = cand, d, False
                elif abs(d - bc) < 1e-9 and best is not None and cand != best:
                    tie = True
    if best is None or tie:
        return w
    if w[0].isupper() and not first and not prose and bc > 0.5:
        return w
    if w.isupper():
        return best.upper()
    return best.capitalize() if (w[0].isupper() and first) else best


def _spell_repair(t: str, prose: bool = False) -> str:
    """Repair misread English words with a built-in word list (offline)."""
    if not _WORDS or _lang(t) != "en":
        return t
    t = t.replace("\u2020", "t")
    toks = re.split(r"(\s+)", t)
    # re-join words split by a stray space ("po wer" -> "power")
    i = 0
    while i + 2 < len(toks):
        a, sp, b = toks[i], toks[i + 1], toks[i + 2]
        ma, mb = re.fullmatch(r"([A-Za-z]{2,})", a), re.fullmatch(r"([A-Za-z]{2,}[,.!?]?)", b)
        if ma and mb and sp.strip() == "":
            core = re.sub(r"[^A-Za-z]", "", b)
            if (not _known(a) or not _known(core)) and _known(a + core) and (a + core).lower() in _WORDS:
                toks[i:i + 3] = [a + b]
                continue
        i += 1
    out = []
    first = True
    for tk in toks:
        m = re.fullmatch(r"([^A-Za-z]*)([A-Za-z]+)([^A-Za-z]*)", tk)
        if m and not tk.isspace():
            tk = m.group(1) + _fix_word(m.group(2), first or bool(re.search(r"[.!?\"\u201c]$", "".join(out).rstrip())), prose) + m.group(3)
        if tk.strip():
            first = False
        out.append(tk)
    return "".join(out)


def _clean_prose(t: str) -> str:
    """Non-exam pages: remove brackets / stray marks left around handwritten answers."""
    keep = re.findall(r"\[(?:Script|서술형[^\]]*|\d+\s*~\s*\d+)\]", t)
    ph = {}
    for k, v in enumerate(keep):
        t = t.replace(v, f"\x00{k}\x00", 1)
    t = re.sub(r"(?<=[A-Za-z])\.[Il1](?=[,\s]|$)", "", t)
    t = t.replace("[", "").replace("]", "")
    t = re.sub(r"(?:(?<=\s)|^)[Il1|]\s+([A-Za-z]{2,})\s+[Il1|](?=[\s.,!?]|$)", r"\1", t)
    t = re.sub(r"(?<=[A-Za-z]{2})\s+[1|](?=[.,!?]|\s|$)", "", t)
    t = re.sub(r"(?<=[a-z]{3})[.!]\s+(?=[a-z])", " ", t)
    t = re.sub(r"^ay\s+it!", "Say It!", t)
    t = re.sub(r"\s{2,}", " ", t).strip()
    for k, v in enumerate(keep):
        t = t.replace(f"\x00{k}\x00", v)
    return t


def _extract_table(lines: list[TextLine], med_h: float, height: float):
    """Find a ruled word table (header contains 번호 + 품사/의미). Returns (above, table_rows, below)
    or None.  Cells are assigned to columns by horizontal position of the header tokens."""
    anchor = None
    for l in lines:
        if l.text.replace(" ", "") == "번호":
            anchor = l; break
    if anchor is None:
        return None
    band = [l for l in lines if abs(l.cy - anchor.cy) < 1.2 * max(anchor.h, med_h)]
    if len(band) < 4 or not any(re.sub(r"\s", "", l.text) in ("품사", "의미") for l in band):
        return None
    band.sort(key=lambda l: (l.x0 + l.x1) / 2)
    groups: list[list[TextLine]] = []
    for l in band:
        for g in groups:
            ox = min(l.x1, max(x.x1 for x in g)) - max(l.x0, min(x.x0 for x in g))
            if ox > 0.5 * min(l.x1 - l.x0, max(x.x1 for x in g) - min(x.x0 for x in g)):
                g.append(l); break
        else:
            groups.append([l])
    groups.sort(key=lambda g: sum((x.x0 + x.x1) / 2 for x in g) / len(g))
    centers = [sum((x.x0 + x.x1) / 2 for x in g) / len(g) for g in groups]
    bounds = [(a + b) / 2 for a, b in zip(centers, centers[1:])]

    def col(l: TextLine) -> int:
        cx = (l.x0 + l.x1) / 2
        return sum(cx > b for b in bounds)

    header = []
    for g in groups:
        header.append(" ".join(x.text for x in sorted(g, key=lambda x: x.cy)).strip())
    header = [re.sub(r"영어\s*단어/표현", "영어 단어/표현", h) for h in header]
    top = min(l.cy for l in band) - 0.6 * med_h
    above = [l for l in lines if l.cy < top]
    below_all = [l for l in lines if l.cy >= top and all(l is not b for b in band)]
    body = [l for l in below_all if l.y0 < 0.94 * height]
    rows = []
    if body:
        for r in _rows(body):
            cells = [""] * len(groups)
            for l in sorted(r, key=lambda x: x.x0):
                c = col(l)
                cells[c] = (cells[c] + " " + l.text.lstrip("·•.")).strip()
            rows.append(cells)
    return above, [header] + rows


def build_blocks(lines: list[TextLine], width: float, height: float) -> list[Block]:
    if not lines:
        return []
    med_h = statistics.median(l.h for l in lines if l.score >= 0.8) if any(l.score >= 0.8 for l in lines) else 30
    _snap_labels(lines, med_h)
    table_rows = None
    pre = [l for l in lines if l.score >= 0.80 or (l.score >= 0.3 and l.h >= 1.5 * med_h and len(l.text) <= 3)]
    try:
        ex = _extract_table(pre, med_h, height)
    except Exception:
        ex = None
    if ex is not None:
        above, table_rows = ex
        ids = {id(l) for l in above}
        lines = [l for l in lines if id(l) in ids]
    lines = _drop_noise_tokens(lines, med_h)
    keep = [l for l in lines if l.score >= 0.80 or (l.score >= 0.3 and l.h >= 1.5 * med_h and len(l.text) <= 3)]
    cols = split_columns(keep, width) if keep else []
    blocks: list[Block] = []
    pending_label = ""
    # header lines spanning the page (title row) come first: rows above first question
    for col in cols:
        prev_row_y1 = None
        for row in _rows(col):
            text = _row_text(row)
            if not text:
                continue
            h = statistics.mean(x.h for x in row)
            y_top = min(x.y0 for x in row)
            gap = (min(x.y0 for x in row) - prev_row_y1) if prev_row_y1 is not None else 1e9
            prev_row_y1 = max(x.y1 for x in row)
            is_big = h >= 1.7 * med_h
            is_footer = y_top > 0.94 * height or (re.search(r"Lesson\s*\d+\s*Time Travel", text) and y_top > 0.9 * height)
            if y_top < 0.12 * height and re.fullmatch(r"Lesson\s*\d*", text):
                blocks.append(Block("title", text)); continue
            if is_big and y_top < 0.12 * height and re.search(r"Lesson|Final|Test", text):
                blocks.append(Block("title", text)); continue
            if is_footer:
                blocks.append(Block("footer", text)); continue
            if re.match(r"^[•·]?\s*Answers? p\.?\s*\d+", text):
                blocks.append(Block("header", text)); continue
            if re.match(r"^\[\s*\d+\s*~\s*\d+\s*\]", text):
                text = _norm(text)
                text = re.sub(r"^\[\s*(\d+)\s*~\s*(\d+)\s*\]", r"[\1~\2]", text)
                m2 = re.match(r"^(\[\d+~\d+\][^\.\?]*?(?:시오|하시오|오)[\.]?)\s*(.*)$", text)
                if m2 and m2.group(2):
                    blocks.append(Block("heading", m2.group(1))); blocks.append(Block("passage", m2.group(2)))
                else:
                    blocks.append(Block("heading", text))
                continue
            m = LABEL_RE.match(text.replace(" ", ""))
            if m:
                pending_label = f"[서술형 {m.group(1)}] "; continue
            m = PTS_RE.fullmatch(text) if re.fullmatch(r"\d\s*점", text) else None
            if m:
                if blocks and blocks[-1].kind == "question" and not blocks[-1].pts:
                    blocks[-1].pts = f" ({m.group(1)}점)"
                continue
            pts = PTS_RE.search(text)
            pts_s = ""
            if pts and Q_RE.match(text) is not None or (pts and blocks and blocks[-1].kind == "question"):
                pts_s = f" ({pts.group(1)}점)"; text = text[:pts.start()]
            text = _clean_handwriting_debris(_norm(text))
            text = re.sub(r"^(\d)\s(\d)(?=\s?[가-힣A-Z])", r"\1\2", text)
            qm = Q_RE.match(text)
            choices = [c for c in CIRCLED_RE.split(text) if c]
            starts_choice = text[:1] in CIRCLED
            if qm and not starts_choice and len(qm.group(1)) == 2 and 1 <= int(qm.group(1)) <= 60 \
                    and not re.match(r"^\d+\s*[a-zA-Z]*\s*(minutes|years|days)", text):
                num = qm.group(1)
                rest = text[qm.end():].strip()
                blocks.append(Block("question", f"{pending_label}{num} {rest}".strip(), pts_s))
                pending_label = ""
            elif starts_choice:
                items = []
                for i in range(0, len(choices) - 1, 2):
                    items.append((choices[i] + " " + choices[i + 1]).strip())
                if len(choices) % 2 == 1:
                    items.append(choices[-1])
                for it in items:
                    blocks.append(Block("choice", it))
                if len(items) > 1:
                    blocks[-1].kind = "choice"; blocks[-len(items)].text = blocks[-len(items)].text
                    for b in blocks[-len(items):]:
                        b.kind = "choiceRow"
            else:
                if pts_s and blocks and blocks[-1].kind == "question" and not blocks[-1].pts:
                    blocks[-1].pts = pts_s
                prev = blocks[-1] if blocks else None
                ends = prev.text.rstrip()[-1:] if prev else ""
                joinable = (prev is not None and prev.kind in ("question", "choice", "text", "passage")
                            and gap < 1.9 * h and ends not in tuple('?.!"”:)]') and not pending_label
                            and not re.match(r"^\([A-C]\)\s", text)
                            and _lang(prev.text) == _lang(text))
                if joinable:
                    prev.text = (prev.text + " " + text).strip()
                else:
                    blocks.append(Block("text", (pending_label + text).strip())); pending_label = ""
    blocks = _group_choice_rows(blocks)
    if table_rows:
        blocks.append(Block("table", " ".join(" ".join(r) for r in table_rows), rows=table_rows))
    _fix_circled_letters(blocks)
    _fix_choices(blocks)
    exam = any(b.kind in ("question", "heading", "choice", "choiceRow") for b in blocks)
    for b in blocks:
        if b.kind in ("text", "passage", "question", "choice", "choiceRow"):
            if not exam:
                b.text = _clean_prose(b.text)
            b.text = _spell_repair(b.text, not exam)
        b.text = re.sub(r"\s{2,}", " ", b.text).strip() + b.pts
    blocks = [b for b in blocks if not (b.kind == "footer" and not re.search(r"Lesson", b.text))]
    merged: list[Block] = []
    for b in blocks:
        if b.kind == "title" and merged and merged[-1].kind == "title":
            merged[-1].text += " " + b.text
        else:
            merged.append(b)
    blocks = merged
    # footers/headers belong at the page end/start
    head = [b for b in blocks if b.kind == "header"]
    foot = [b for b in blocks if b.kind == "footer"]
    body = [b for b in blocks if b.kind not in ("header", "footer")]
    return head + body + foot


def _group_choice_rows(blocks: list[Block]) -> list[Block]:
    out: list[Block] = []
    for b in blocks:
        if b.kind == "choiceRow":
            if out and out[-1].kind == "choices":
                out[-1].text += " " + b.text
            else:
                out.append(Block("choices", b.text))
        else:
            out.append(b)
    for b in out:
        if b.kind == "choices":  # sort ①..⑤ order
            parts = [p.strip() for p in re.split(f"(?=[{CIRCLED}])", b.text) if p.strip()]
            parts.sort(key=lambda p: CIRCLED.find(p[0]))
            b.text = " ".join(parts)
    return out


_HINT = re.compile(r"(?:(?<![\w])([@⑥©®ⓐ-ⓔa-eA-E©⑧⑨])\s*)?\(\s*([a-z]{2,12})\s*\)")


def _fix_circled_letters(blocks: list[Block]) -> None:
    """Passages mark the words to change as ⓐ(move) ⓑ(arrive) ... The recogniser reads the circled
    letters as @, (6), (c), d ... or drops them. They always run ⓐ..ⓔ in order, so number them again
    for each passage that has 3-5 such hints."""
    letters = "ⓐⓑⓒⓓⓔ"
    seg: list[int] = []

    def flush():
        n = sum(len(_HINT.findall(blocks[i].text)) for i in seg)
        if 3 <= n <= 5:
            counter = 0
            for i in seg:
                def rep(m):
                    nonlocal counter
                    c = letters[counter]; counter += 1
                    return f"{c} ({m.group(2)})"
                blocks[i].text = _HINT.sub(rep, blocks[i].text)
        seg.clear()

    for i, b in enumerate(blocks):
        if b.kind in ("heading", "question"):
            flush()
        if b.kind in ("passage", "text"):
            seg.append(i)
    flush()


_NUM = re.compile(f"(?=[{CIRCLED}])")
_ENG_WORD = re.compile(r"[A-Za-z]{3,}")


def _fix_stray_underline_label(blocks: list[Block]) -> None:
    """'NN 윗글의 문맥상 …' followed by a stray '밑줄 친 중' line -> restore the full sentence."""
    i = 0
    while i < len(blocks) - 1:
        b, n = blocks[i], blocks[i + 1]
        if b.kind == "question" and n.kind == "text" and re.fullmatch(r"밑줄\s*친\s*(?:________\s*)?중?", n.text.strip()):
            b.text = re.sub(r"(윗글의)\s*(?:_+\s*)?중?\s*", r"\1 밑줄 친 ⓐ~ⓔ 중 ", b.text, count=1)
            del blocks[i + 1]
            if i + 1 >= len(blocks) or blocks[i + 1].kind not in ("choice", "choices"):
                blocks.insert(i + 1, Block("choices", "① ⓐ ② ⓑ ③ ⓒ ④ ⓓ ⑤ ⓔ"))
        i += 1


def _fix_choices(blocks: list[Block]) -> None:
    _fix_stray_underline_label(blocks)
    k = 0
    while k < len(blocks) - 1:
        if blocks[k].kind == "choices" and blocks[k + 1].kind == "choice":
            blocks[k].text += " " + blocks[k + 1].text
            del blocks[k + 1]
        else:
            k += 1
    # Repair choice numbering misread by the recogniser (② read as ⑥, empty items) and the
    # ⓐ~ⓔ answer rows of 'underlined ⓐ~ⓔ' questions.
    i = 0
    while i < len(blocks):
        b = blocks[i]
        if b.kind == "question" and re.search(r"밑줄\s*친.*중", b.text):
            j = i + 1
            while j < len(blocks) and blocks[j].kind in ("choice", "choices"):
                j += 1
            junk = " ".join(x.text for x in blocks[i + 1:j])
            if j > i + 1 and not _ENG_WORD.search(junk) and len(junk) < 60:
                b.text = re.sub(r"밑줄\s*친.*?중", "밑줄 친 ⓐ~ⓔ 중", b.text)
                blocks[i + 1:j] = [Block("choices", "① ⓐ ② ⓑ ③ ⓒ ④ ⓓ ⑤ ⓔ")]
        i += 1
    for b in blocks:
        if b.kind != "choices":
            continue
        parts = [p.strip() for p in _NUM.split(b.text) if p.strip()]
        items = [[p[0], p[1:].strip()] for p in parts]
        items = [it for it in items if it[1]]
        present = {it[0] for it in items if it[0] in CIRCLED[:5]}
        missing = [c for c in CIRCLED[:5] if c not in present]
        for it in items:
            if it[0] not in CIRCLED[:5] and missing:
                it[0] = missing.pop(0)
        arrows = sum("→" in it[1] for it in items)
        if arrows >= 3:
            for it in items:
                if "→" in it[1]:
                    k = CIRCLED.find(it[0])
                    if 0 <= k < 5:
                        it[1] = re.sub(r"^\S{0,2}\s*→", f"{'ⓐⓑⓒⓓⓔ'[k]} →", it[1])
        items.sort(key=lambda it: CIRCLED.find(it[0]))
        b.text = " ".join(f"{c} {t}" for c, t in items)
