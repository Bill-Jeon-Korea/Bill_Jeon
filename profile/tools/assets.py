"""Rebuild the web fonts, which hold only the characters in use.
Run after changing any text:
  python3 profile/tools/assets.py <IBMPlexSansKR woff2 dir> <IBMPlexSansSC woff2 dir>
The dirs are fonts/complete/woff2/hinted in npm @ibm/plex-sans-kr and @ibm/plex-sans-sc.
Needs: pip install fonttools brotli"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).resolve().parents[2]
chars = set(map(chr, range(32, 127)))
for f in ("index.html", "profile/app.js", "profile/style.css"):
    chars |= set((root / f).read_text("utf-8"))
chars = {c for c in chars if c.isprintable()}
# Chinese characters and full-width punctuation come from the SC font only
han = {c for c in chars if "\u3000" <= c <= "\u303f" or "\u4e00" <= c <= "\u9fff" or "\uff00" <= c <= "\uffef"}
jobs = []
for fam, d, cs in (("KR", sys.argv[1], chars - han), ("SC", sys.argv[2], han)):
    for w in ("Regular", "SemiBold", "Bold"):
        jobs.append(subprocess.Popen([sys.executable, "-m", "fontTools.subset", f"{d}/IBMPlexSans{fam}-{w}.woff2",
            f"--text={''.join(sorted(cs))}", "--flavor=woff2", "--layout-features=*",
            f"--output-file={root}/profile/fonts/plex-{fam.lower()}-{w.lower()}.woff2"]))
sys.exit(any([j.wait() for j in jobs]))
