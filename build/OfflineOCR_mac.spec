# PyInstaller spec: macOS .app (Apple Silicon). Run from repo root via build/build_mac.sh
import os
VERSION = os.environ.get("VERSION", "1.2.0")
ROOT = os.path.abspath(os.path.join(SPECPATH, ".."))
TESSDATA = os.environ["TESSDATA_DIR"]

a = Analysis(
    [os.path.join(ROOT, "src", "app.py")],
    pathex=[os.path.join(ROOT, "src")],
    datas=[
        (os.path.join(TESSDATA, "kor.traineddata"), "tessdata"),
        (os.path.join(TESSDATA, "eng.traineddata"), "tessdata"),
        (os.path.join(ROOT, "src", "app.ico"), "."),
        (os.path.join(ROOT, "src", "models"), "models"),
        (os.path.join(ROOT, "src", "fonts"), "fonts"),
    ],
    hiddenimports=["pillow_heif", "pyclipper", "cv2", "onnxruntime"],
    excludes=["tkinter", "unittest", "pydoc_data", "test",
              "PySide6.QtNetwork", "PySide6.QtQml", "PySide6.QtQuick", "PySide6.QtSql",
              "PySide6.QtTest", "PySide6.QtDBus", "PySide6.QtOpenGL", "PySide6.QtPrintSupport",
              "PySide6.QtConcurrent", "PySide6.QtXml"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name="OfflineOCR",
          console=False, target_arch="arm64", codesign_identity=None, upx=False)
coll = COLLECT(exe, a.binaries, a.datas, name="OfflineOCR", upx=False)
app = BUNDLE(
    coll,
    name="OfflineOCR.app",
    icon=os.path.join(ROOT, "src", "app.ico"),
    bundle_identifier="local.offlineocr.converter",
    version=VERSION,
    info_plist={
        "CFBundleName": "OfflineOCR",
        "CFBundleDisplayName": "오프라인 OCR 변환기",
        "CFBundleShortVersionString": VERSION,
        "CFBundleVersion": VERSION,
        "LSMinimumSystemVersion": "15.0",
        "LSArchitecturePriority": ["arm64"],
        "NSHighResolutionCapable": True,
        "NSRequiresAquaSystemAppearance": False,
        "LSApplicationCategoryType": "public.app-category.productivity",
        "CFBundleDevelopmentRegion": "ko",
        "CFBundleDocumentTypes": [{
            "CFBundleTypeName": "Image",
            "CFBundleTypeRole": "Viewer",
            "LSHandlerRank": "Alternate",
            "LSItemContentTypes": ["public.image", "public.jpeg", "public.png", "public.tiff",
                                   "public.heic", "public.heif", "com.microsoft.bmp",
                                   "org.webmproject.webp", "com.compuserve.gif"],
        }],
    },
)
