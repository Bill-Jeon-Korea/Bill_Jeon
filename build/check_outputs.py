"""CI check of the converted results: pages, text-only PDF (no images), text content, word tables."""
import sys, pathlib, pymupdf, docx

def pdf_info(p):
    d = pymupdf.open(p)
    imgs = sum(len(pg.get_images()) for pg in d)
    text = "\n".join(pg.get_text() for pg in d)
    return len(d), imgs, text

def docx_text(p):
    d = docx.Document(p)
    t = "\n".join(x.text for x in d.paragraphs)
    cells = "\n".join(c.text for tb in d.tables for r in tb.rows for c in r.cells)
    return t + "\n" + cells, len(d.tables)

ok = True
for folder in sys.argv[1:]:
    f = pathlib.Path(folder)
    n, imgs, txt = pdf_info(f / "selftest.pdf")
    dt, ntab = docx_text(f / "selftest.docx")
    print(f"== {f.name}: PDF {n} pages, {imgs} images, {len(txt)} chars; DOCX {len(dt)} chars, {ntab} tables")
    print(txt); print("-- DOCX tables:", ntab)
    (f / "pdf_text.txt").write_text(txt, encoding="utf-8")
    (f / "docx_text.txt").write_text(dt, encoding="utf-8")
    if imgs != 0: print("FAIL: PDF contains images"); ok = False
    if len(txt) < 500 or len(dt) < 500: print("FAIL: too little text"); ok = False
    if any(m in txt for m in ("ⓐ", "ⓑ")) or "①" in txt: pass
print("CHECK OK" if ok else "CHECK FAILED"); sys.exit(0 if ok else 1)
