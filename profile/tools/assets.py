"""Rebuild fonts (subset to the characters in use) and copy source assets.
Run after changing any text:  python3 profile/tools/assets.py <IBMPlexSansKR woff2 dir>
Needs: pip install fonttools brotli"""
import pathlib, subprocess, sys
root = pathlib.Path(__file__).resolve().parents[2]
chars = set(map(chr, range(32, 127)))
for f in ("index.html", "profile/app.js", "profile/style.css"):
    chars |= set((root / f).read_text("utf-8"))
txt = "".join(sorted(c for c in chars if c.isprintable()))
for w in ("Regular", "SemiBold", "Bold"):
    subprocess.run([sys.executable, "-m", "fontTools.subset", f"{sys.argv[1]}/IBMPlexSansKR-{w}.woff2",
        f"--text={txt}", "--flavor=woff2", "--layout-features=*",
        f"--output-file={root}/profile/fonts/plex-kr-{w.lower()}.woff2"], check=True)
