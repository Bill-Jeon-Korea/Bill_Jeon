#!/usr/bin/env bash
# Builds OfflineOCR_<ver>_mac_arm64.dmg on an Apple Silicon Mac (macOS 15+),
# e.g. the GitHub Actions "macos-15" runner. Needs Python 3.13 (arm64).
# All OCR parts (Tesseract engine + Korean/English data) go inside the .app,
# so the installed program never needs the internet.
set -euo pipefail
VERSION="${VERSION:-1.0.0}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
WORK="${WORK:-$ROOT/.work-mac}"
OUT="${OUT:-$ROOT/dist}"
PY="${PYTHON:-python3}"
[ "$(uname -s)" = Darwin ] && [ "$(uname -m)" = arm64 ] || { echo "Run on an Apple Silicon Mac"; exit 1; }
mkdir -p "$WORK" "$OUT"

echo "== 1. venv + wheels"
rm -rf "$WORK/venv"
"$PY" -m venv "$WORK/venv"
. "$WORK/venv/bin/activate"
python -m pip install -q --upgrade pip
python -m pip install -q --only-binary=:all: -r "$HERE/requirements-mac.txt"
python -c "import tesserocr, pymupdf, PySide6; print('tesseract', tesserocr.tesseract_version().splitlines()[0])"

echo "== 2. tessdata_best kor + eng"
export TESSDATA_DIR="$WORK/tessdata"
mkdir -p "$TESSDATA_DIR"
for l in kor eng; do
  [ -s "$TESSDATA_DIR/$l.traineddata" ] || curl -fsSL -o "$TESSDATA_DIR/$l.traineddata" \
    "https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/main/$l.traineddata"
done

echo "== 3. PyInstaller .app"
cd "$ROOT"
rm -rf "$WORK/pyi" "$OUT/OfflineOCR.app"
VERSION="$VERSION" pyinstaller --noconfirm --clean --log-level WARN \
  --workpath "$WORK/pyi" --distpath "$WORK/pyi-dist" "$HERE/OfflineOCR_mac.spec"
APP="$WORK/pyi-dist/OfflineOCR.app"

echo "== 4. drop unused Qt pieces, thin universal2 binaries to arm64, ad-hoc sign"
QT="$APP/Contents/Frameworks/PySide6/Qt"
if [ -d "$QT/translations" ]; then find "$QT/translations" -type f ! -name 'qtbase_ko.qm' -delete; fi
find "$APP" -type f \( -name '*.dylib' -o -name '*.so' -o -perm -u+x \) -print0 |
  while IFS= read -r -d '' f; do
    if lipo -info "$f" 2>/dev/null | grep -q 'Architectures in the fat file'; then
      lipo "$f" -thin arm64 -output "$f.thin" 2>/dev/null && mv "$f.thin" "$f" || rm -f "$f.thin"
    fi
  done
# Apple Silicon refuses to run unsigned code: sign everything ad-hoc (no Apple ID needed)
codesign --force --deep --sign - --timestamp=none "$APP"
codesign --verify --deep --strict "$APP" && echo "codesign ok"
du -sh "$APP"

echo "== 5. self-test of the finished app (offline OCR on a generated page)"
T="$WORK/selftest"; rm -rf "$T"; mkdir -p "$T"
python - "$T/page.png" <<'PY'
import sys
from PIL import Image, ImageDraw, ImageFont
f = ImageFont.truetype("/System/Library/Fonts/AppleSDGothicNeo.ttc", 64)
im = Image.new("RGB", (2000, 1000), "white"); d = ImageDraw.Draw(im)
d.text((120, 200), "안녕하세요 오프라인 문자 인식", font=f, fill="black")
d.text((120, 450), "The quick brown fox jumps over the lazy dog", font=f, fill="black")
im.save(sys.argv[1])
PY
"$APP/Contents/MacOS/OfflineOCR" --ocr-test "$T/page.png" "$T"
python - "$T" <<'PY'
import sys, pymupdf, docx, pathlib
t = pathlib.Path(sys.argv[1])
txt = pymupdf.open(t / "selftest.pdf")[0].get_text()
dt = "\n".join(p.text for p in docx.Document(t / "selftest.docx").paragraphs)
print("PDF text:", txt.strip().replace("\n", " | "))
print("DOCX text:", dt.strip().replace("\n", " | "))
assert "안녕하세요" in txt and "quick" in txt, "PDF text layer missing"
assert "안녕하세요" in dt and "quick" in dt, "DOCX text missing"
print("SELFTEST OK")
PY
# GUI starts and quits by itself after 0.5 s
"$APP/Contents/MacOS/OfflineOCR" --selftest && echo "GUI start ok"

echo "== 6. DMG"
S="$WORK/dmg"; rm -rf "$S"; mkdir -p "$S"
ditto "$APP" "$S/OfflineOCR.app"
ln -s /Applications "$S/Applications"
cp "$HERE/mac_처음실행방법.txt" "$S/처음 실행 방법 (꼭 읽어주세요).txt"
cp "$HERE/LICENSES.txt" "$S/LICENSES.txt"
DMG="$OUT/OfflineOCR_${VERSION}_mac_arm64.dmg"
rm -f "$DMG"
hdiutil create -volname "OfflineOCR $VERSION" -srcfolder "$S" -fs HFS+ -format UDZO -imagekey zlib-level=9 -ov "$DMG"
hdiutil verify "$DMG"
shasum -a 256 "$DMG" | tee "$DMG.sha256"
ls -la "$OUT"
