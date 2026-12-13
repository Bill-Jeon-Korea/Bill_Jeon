#!/usr/bin/env bash
# Builds OfflineOCR_Setup_<ver>.exe (Windows 10/11 x64) on Linux (Ubuntu).
# Needs: python3 (3.11+), pip, curl, unzip, nsis (apt install nsis).
# Everything the app needs at runtime is downloaded here ONCE and packed into
# the installer, so the installed program never needs the internet.
set -euo pipefail
VERSION="${VERSION:-1.0.0}"
PYVER="${PYVER:-3.13.17}"          # Windows CPython from the official NuGet package
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
WORK="${WORK:-$ROOT/.work}"
B="$WORK/bundle"
OUT="${OUT:-$ROOT/dist}"
rm -rf "$B"; mkdir -p "$WORK/dl" "$B" "$OUT"

echo "== 1. Windows Python $PYVER (nuget)"
if [ ! -f "$WORK/dl/python.$PYVER.zip" ]; then
  curl -fsSL -o "$WORK/dl/python.$PYVER.zip" "https://api.nuget.org/v3-flatcontainer/python/$PYVER/python.$PYVER.nupkg"
fi
rm -rf "$WORK/py" && mkdir -p "$WORK/py" && unzip -q "$WORK/dl/python.$PYVER.zip" -d "$WORK/py"
cp -r "$WORK/py/tools" "$B/python"
rm -rf "$B/python/include" "$B/python/libs" "$B/python/Lib/test" "$B/python/Lib/idlelib" \
       "$B/python/Lib/ensurepip" "$B/python/Lib/turtledemo"

echo "== 2. Windows wheels (cp313 win_amd64)"
PYTAG="${PYVER%.*}"; PYTAG="${PYTAG/./}"
python3 -m pip download -q --only-binary=:all: --no-deps --platform win_amd64 \
  --python-version "${PYVER%.*}" --implementation cp -d "$WORK/dl/wheels" \
  -r "$HERE/requirements-win.txt"
python3 -m pip install -q --no-deps --no-compile --only-binary=:all: --platform win_amd64 \
  --python-version "${PYVER%.*}" --target "$B/python/Lib/site-packages" "$WORK"/dl/wheels/*.whl

echo "== 3. prune PySide6 to QtCore/QtGui/QtWidgets"
cd "$B/python/Lib/site-packages/PySide6"
keep_re='^(Qt6Core|Qt6Gui|Qt6Widgets|Qt6Svg)\.dll$|^Qt(Core|Gui|Widgets)\.pyd$|^(__init__|_config|_git_pyside_version)\.py$|^(concrt140|msvcp140.*|vcruntime140.*|vccorlib140|pyside6\.abi3)\.dll$|^plugins$|^translations$'
for f in *; do echo "$f" | grep -qE "$keep_re" || rm -rf "$f"; done
(cd plugins && for d in *; do case $d in platforms|imageformats|styles|iconengines) ;; *) rm -rf "$d";; esac; done)
find translations -type f ! -name 'qtbase_ko.qm' -delete
cd "$B"
rm -rf "$B/python/Lib/site-packages/bin"
find "$B/python" -name "*.pyi" -delete

echo "== 4. Tesseract language data (tessdata_best: kor + eng)"
mkdir -p "$WORK/dl/tessdata" "$B/tessdata"
for l in kor eng; do
  [ -f "$WORK/dl/tessdata/$l.traineddata" ] || curl -fsSL -o "$WORK/dl/tessdata/$l.traineddata" \
     "https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/main/$l.traineddata"
  cp "$WORK/dl/tessdata/$l.traineddata" "$B/tessdata/"
done

echo "== 5. app files"
mkdir -p "$B/app"
cp "$ROOT/src/app.py" "$ROOT/src/ocr_engine.py" "$ROOT/src/app.ico" "$B/app/"
cp "$ROOT/build/LICENSES.txt" "$ROOT/build/사용법.txt" "$B/"
# pre-compile .pyc (same 3.13 bytecode on every OS) so first start is fast
if python3 -c 'import sys; sys.exit(0 if sys.version_info[:2]==(3,13) else 1)'; then
  python3 -m compileall -q -j0 "$B/python/Lib" "$B/app" >/dev/null || true
fi

echo "== 6. NSIS installer"
LANG=C.UTF-8 LC_ALL=C.UTF-8 makensis -INPUTCHARSET UTF8 -V2 -DVERSION="$VERSION" -DSRC="$B" \
  -DOUTFILE="$OUT/OfflineOCR_Setup_$VERSION.exe" "$HERE/installer.nsi"
ls -la "$OUT"
