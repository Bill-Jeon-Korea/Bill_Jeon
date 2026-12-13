#!/usr/bin/env bash
# Builds OfflineOCR_<ver>_mac_arm64.dmg on an Apple Silicon Mac (macOS 15+),
# e.g. the GitHub Actions "macos-15" runner. Needs Python 3.13 (arm64).
# All OCR parts (Tesseract engine + Korean/English data) go inside the .app,
# so the installed program never needs the internet.
set -euo pipefail
VERSION="${VERSION:-1.2.0}"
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
python -c "import tesserocr, pymupdf, PySide6, onnxruntime, cv2, numpy; print('tesseract', tesserocr.tesseract_version().splitlines()[0])"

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

echo "== 5. self-test of the finished app (offline OCR of the real test photos)"
T="$WORK/selftest"; rm -rf "$T"; mkdir -p "$T/a" "$T/b"
# (a) 4 photos 1..4.jpg  -> one PDF + one DOCX     (b) 10.jpg + 20.jpg -> one PDF + one DOCX
"$APP/Contents/MacOS/OfflineOCR" --ocr-test "$T/a" "$HERE/../testdata/1.jpg" "$HERE/../testdata/2.jpg" \
  "$HERE/../testdata/3.jpg" "$HERE/../testdata/4.jpg"
"$APP/Contents/MacOS/OfflineOCR" --ocr-test "$T/b" "$HERE/../testdata/10.jpg" "$HERE/../testdata/20.jpg"
python "$HERE/check_outputs.py" "$T/a" "$T/b"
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
