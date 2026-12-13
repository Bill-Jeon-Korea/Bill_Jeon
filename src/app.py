"""오프라인 OCR 변환기 - 이미지 → 검색 가능한 PDF + Word(.docx)

Windows 10/11 + macOS (Apple Silicon), 완전 오프라인 동작 (네트워크 사용 없음).
"""
from __future__ import annotations

import os
import sys
import traceback
from pathlib import Path

APP_NAME = "오프라인 OCR 변환기"
APP_ID = "OfflineOCR.Converter.1"
VERSION = "1.0.0"


def _log_dir() -> Path:
    if sys.platform == "darwin":
        d = Path.home() / "Library" / "Logs" / "OfflineOCR"
    else:
        base = os.environ.get("LOCALAPPDATA") or str(Path.home())
        d = Path(base) / "OfflineOCR"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _excepthook(et, ev, tb):
    msg = "".join(traceback.format_exception(et, ev, tb))
    try:
        (_log_dir() / "error.log").open("a", encoding="utf-8").write(msg + "\n")
    except Exception:
        pass
    try:
        from PySide6.QtWidgets import QMessageBox
        QMessageBox.critical(None, APP_NAME, "예기치 않은 오류가 발생했습니다.\n\n" + msg[-1500:])
    except Exception:
        pass


sys.excepthook = _excepthook

if os.name == "nt":
    try:
        import ctypes
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_ID)
    except Exception:
        pass

from PySide6.QtCore import Qt, QThread, Signal, QSize, QUrl, QEvent
from PySide6.QtGui import QIcon, QImageReader, QPixmap, QDesktopServices, QFont
from PySide6.QtWidgets import (
    QApplication, QWidget, QVBoxLayout, QHBoxLayout, QPushButton, QListWidget,
    QListWidgetItem, QFileDialog, QLabel, QCheckBox, QLineEdit, QProgressBar,
    QMessageBox, QAbstractItemView, QGroupBox, QPlainTextEdit,
)

import ocr_engine as eng

HERE = Path(__file__).resolve().parent
FILTER = "이미지 (" + " ".join("*" + e for e in sorted(eng.IMAGE_EXTS)) + ");;모든 파일 (*.*)"


class Worker(QThread):
    progress = Signal(int, int, str)
    finished_ok = Signal(list)
    failed = Signal(str)

    def __init__(self, images, opt):
        super().__init__()
        self.images, self.opt, self._cancel = images, opt, False

    def cancel(self):
        self._cancel = True

    def run(self):
        try:
            out = eng.run_job(self.images, self.opt,
                              progress=lambda i, n, m: self.progress.emit(i, n, m),
                              cancelled=lambda: self._cancel)
            self.finished_ok.emit([str(p) for p in out])
        except InterruptedError as e:
            self.failed.emit(str(e))
        except Exception as e:
            tb = traceback.format_exc()
            try:
                (_log_dir() / "error.log").open("a", encoding="utf-8").write(tb + "\n")
            except Exception:
                pass
            self.failed.emit(f"{type(e).__name__}: {e}")


class ImageList(QListWidget):
    files_dropped = Signal(list)

    def __init__(self):
        super().__init__()
        self.setAcceptDrops(True)
        self.setIconSize(QSize(64, 64))
        self.setSelectionMode(QAbstractItemView.ExtendedSelection)
        self.setDragDropMode(QAbstractItemView.InternalMove)
        self.setDefaultDropAction(Qt.MoveAction)

    def dragEnterEvent(self, e):
        if e.mimeData().hasUrls():
            e.acceptProposedAction()
        else:
            super().dragEnterEvent(e)

    def dragMoveEvent(self, e):
        if e.mimeData().hasUrls():
            e.acceptProposedAction()
        else:
            super().dragMoveEvent(e)

    def dropEvent(self, e):
        if e.mimeData().hasUrls():
            self.files_dropped.emit([u.toLocalFile() for u in e.mimeData().urls() if u.isLocalFile()])
            e.acceptProposedAction()
        else:
            super().dropEvent(e)

    def paintEvent(self, ev):
        super().paintEvent(ev)
        if self.count() == 0:
            from PySide6.QtGui import QPainter
            p = QPainter(self.viewport())
            p.setPen(Qt.gray)
            p.drawText(self.viewport().rect(), Qt.AlignCenter,
                       "여기에 이미지 파일(또는 폴더)을 끌어다 놓으세요\n\n"
                       "JPG · PNG · BMP · TIFF · WEBP · HEIC")


class Main(QWidget):
    def __init__(self):
        super().__init__()
        self.setWindowTitle(f"{APP_NAME} {VERSION}")
        ico = HERE / "app.ico"
        if ico.exists():
            self.setWindowIcon(QIcon(str(ico)))
        self.resize(760, 640)
        self.worker: Worker | None = None
        self.out_dir: Path | None = None

        lay = QVBoxLayout(self)
        title = QLabel(f"<b style='font-size:15pt'>{APP_NAME}</b>  "
                       "<span style='color:#666'>이미지 속 글자를 읽어 PDF와 Word 파일로 만듭니다 (인터넷 불필요)</span>")
        lay.addWidget(title)

        self.list = ImageList()
        self.list.files_dropped.connect(self.add_paths)
        lay.addWidget(self.list, 1)

        row = QHBoxLayout()
        for text, fn in (("이미지 추가...", self.pick_files), ("폴더 추가...", self.pick_folder),
                         ("▲ 위로", lambda: self.move(-1)), ("▼ 아래로", lambda: self.move(1)),
                         ("선택 삭제", self.remove_sel), ("모두 지우기", self.clear)):
            b = QPushButton(text); b.clicked.connect(fn); row.addWidget(b)
        lay.addLayout(row)

        box = QGroupBox("출력 설정")
        bl = QVBoxLayout(box)
        r1 = QHBoxLayout()
        self.chk_pdf = QCheckBox("PDF (원본 이미지 + 검색 가능한 텍스트)"); self.chk_pdf.setChecked(True)
        self.chk_docx = QCheckBox("Word (.docx, 텍스트)"); self.chk_docx.setChecked(True)
        r1.addWidget(self.chk_pdf); r1.addWidget(self.chk_docx); r1.addStretch()
        bl.addLayout(r1)
        r2 = QHBoxLayout()
        self.chk_combine = QCheckBox("여러 이미지를 하나의 파일로 합치기"); self.chk_combine.setChecked(True)
        self.chk_eng_only = QCheckBox("영어만 인식 (한국어 끄기)")
        r2.addWidget(self.chk_combine); r2.addWidget(self.chk_eng_only); r2.addStretch()
        bl.addLayout(r2)
        r3 = QHBoxLayout()
        r3.addWidget(QLabel("파일 이름:"))
        self.name = QLineEdit(); self.name.setPlaceholderText("비워두면 자동 (예: OCR_결과)")
        r3.addWidget(self.name, 1)
        bl.addLayout(r3)
        r4 = QHBoxLayout()
        r4.addWidget(QLabel("저장 폴더:"))
        self.out_lbl = QLineEdit(); self.out_lbl.setReadOnly(True)
        self.out_lbl.setPlaceholderText("비워두면 첫 번째 이미지가 있는 폴더")
        r4.addWidget(self.out_lbl, 1)
        b = QPushButton("변경..."); b.clicked.connect(self.pick_out); r4.addWidget(b)
        bl.addLayout(r4)
        lay.addWidget(box)

        self.bar = QProgressBar(); self.bar.setValue(0)
        lay.addWidget(self.bar)
        self.status = QLabel("이미지를 추가한 뒤 [변환 시작]을 누르세요.")
        lay.addWidget(self.status)
        self.log = QPlainTextEdit(); self.log.setReadOnly(True); self.log.setMaximumHeight(90)
        lay.addWidget(self.log)

        row2 = QHBoxLayout()
        self.btn_open = QPushButton("결과 폴더 열기"); self.btn_open.setEnabled(False)
        self.btn_open.clicked.connect(self.open_out)
        self.btn_cancel = QPushButton("취소"); self.btn_cancel.setEnabled(False)
        self.btn_cancel.clicked.connect(self.cancel)
        self.btn_go = QPushButton("변환 시작"); self.btn_go.setMinimumHeight(36)
        f = self.btn_go.font(); f.setBold(True); self.btn_go.setFont(f)
        self.btn_go.clicked.connect(self.start)
        row2.addWidget(self.btn_open); row2.addStretch(); row2.addWidget(self.btn_cancel); row2.addWidget(self.btn_go)
        lay.addLayout(row2)
        self.last_dir: Path | None = None

    # ------------------------------------------------------------ list ops
    def paths(self) -> list[Path]:
        return [Path(self.list.item(i).data(Qt.UserRole)) for i in range(self.list.count())]

    def add_paths(self, paths):
        existing = {str(p.resolve()).lower() for p in self.paths()}
        added = 0
        for p in eng.list_images(paths):
            key = str(p.resolve()).lower()
            if key in existing:
                continue
            existing.add(key)
            it = QListWidgetItem(p.name)
            it.setToolTip(str(p))
            it.setData(Qt.UserRole, str(p))
            rd = QImageReader(str(p)); rd.setAutoTransform(True)
            sz = rd.size()
            if sz.isValid() and sz.width() > 0:
                rd.setScaledSize(sz.scaled(64, 64, Qt.KeepAspectRatio))
            img = rd.read()
            if not img.isNull():
                it.setIcon(QIcon(QPixmap.fromImage(img)))
            self.list.addItem(it)
            added += 1
        skipped = len(paths) - added
        self.status.setText(f"이미지 {self.list.count()}개" + (f" (지원하지 않거나 중복된 항목 {skipped}개 제외)" if skipped > 0 and added < len(paths) else ""))

    def pick_files(self):
        fs, _ = QFileDialog.getOpenFileNames(self, "이미지 선택", str(self.last_dir or Path.home()), FILTER)
        if fs:
            self.last_dir = Path(fs[0]).parent
            self.add_paths(fs)

    def pick_folder(self):
        d = QFileDialog.getExistingDirectory(self, "이미지 폴더 선택", str(self.last_dir or Path.home()))
        if d:
            self.add_paths([d])

    def pick_out(self):
        d = QFileDialog.getExistingDirectory(self, "저장 폴더 선택", str(self.out_dir or self.last_dir or Path.home()))
        if d:
            self.out_dir = Path(d); self.out_lbl.setText(d)

    def move(self, step):
        rows = sorted({self.list.row(i) for i in self.list.selectedItems()}, reverse=step > 0)
        for r in rows:
            nr = r + step
            if 0 <= nr < self.list.count():
                it = self.list.takeItem(r); self.list.insertItem(nr, it); it.setSelected(True)

    def remove_sel(self):
        for it in self.list.selectedItems():
            self.list.takeItem(self.list.row(it))

    def clear(self):
        self.list.clear()

    # ------------------------------------------------------------ run
    def set_busy(self, busy: bool):
        for w in (self.btn_go, self.list, self.chk_pdf, self.chk_docx, self.chk_combine,
                  self.chk_eng_only, self.name):
            w.setEnabled(not busy)
        self.btn_cancel.setEnabled(busy)

    def start(self):
        imgs = self.paths()
        if not imgs:
            QMessageBox.information(self, APP_NAME, "먼저 이미지를 추가하세요."); return
        if not (self.chk_pdf.isChecked() or self.chk_docx.isChecked()):
            QMessageBox.information(self, APP_NAME, "PDF 또는 Word 중 하나 이상 선택하세요."); return
        bad = set('\\/:*?"<>|')
        if any(c in bad for c in self.name.text()):
            QMessageBox.warning(self, APP_NAME, '파일 이름에 \\ / : * ? " < > | 는 쓸 수 없습니다.'); return
        opt = eng.Options(
            languages="eng" if self.chk_eng_only.isChecked() else "kor+eng",
            combine=self.chk_combine.isChecked(),
            make_pdf=self.chk_pdf.isChecked(), make_docx=self.chk_docx.isChecked(),
            out_dir=self.out_dir, base_name=self.name.text())
        self.result_dir = self.out_dir or imgs[0].parent
        self.bar.setRange(0, len(imgs)); self.bar.setValue(0)
        self.log.clear()
        self.set_busy(True)
        self.worker = Worker(imgs, opt)
        self.worker.progress.connect(self.on_progress)
        self.worker.finished_ok.connect(self.on_done)
        self.worker.failed.connect(self.on_fail)
        self.worker.start()

    def cancel(self):
        if self.worker:
            self.worker.cancel(); self.status.setText("취소하는 중... (현재 이미지 처리 후 멈춥니다)")

    def on_progress(self, i, n, msg):
        self.bar.setValue(i); self.status.setText(msg); self.log.appendPlainText(msg)

    def on_done(self, files):
        self.set_busy(False); self.bar.setValue(self.bar.maximum())
        self.btn_open.setEnabled(True)
        self.status.setText(f"완료! 파일 {len(files)}개를 만들었습니다.")
        for f in files:
            self.log.appendPlainText("저장: " + f)
        QMessageBox.information(self, APP_NAME, "변환이 끝났습니다.\n\n" + "\n".join(files))

    def on_fail(self, msg):
        self.set_busy(False)
        self.status.setText("실패: " + msg); self.log.appendPlainText("오류: " + msg)
        QMessageBox.warning(self, APP_NAME, msg)

    def open_out(self):
        QDesktopServices.openUrl(QUrl.fromLocalFile(str(self.result_dir)))

    def closeEvent(self, e):
        if self.worker and self.worker.isRunning():
            if QMessageBox.question(self, APP_NAME, "변환 중입니다. 종료할까요?") != QMessageBox.Yes:
                e.ignore(); return
            self.worker.cancel(); self.worker.wait(60000)
        e.accept()


class App(QApplication):
    """macOS: files dropped on the Dock icon / "Open With" arrive as QFileOpenEvent."""
    def __init__(self, argv):
        super().__init__(argv)
        self.window = None
        self.pending: list[str] = []

    def event(self, e):
        if e.type() == QEvent.FileOpen:
            f = e.file()
            if f:
                if self.window is not None:
                    self.window.add_paths([f])
                else:
                    self.pending.append(f)
            return True
        return super().event(e)


def _ocr_selftest(argv) -> int:
    """Headless check used by the build: --ocr-test <image> <out_dir>."""
    i = argv.index("--ocr-test")
    img, out = Path(argv[i + 1]), Path(argv[i + 2])
    files = eng.run_job([img], eng.Options(out_dir=out, base_name="selftest"),
                        progress=lambda a, b, m: print(m, flush=True))
    for f in files:
        print("made", f, f.stat().st_size, flush=True)
    return 0


def main():
    if "--ocr-test" in sys.argv:
        sys.exit(_ocr_selftest(sys.argv))
    app = App(sys.argv)
    app.setApplicationName(APP_NAME)
    if os.name == "nt":
        app.setFont(QFont("Malgun Gothic", 9))
    w = Main()
    app.window = w
    w.show()
    if app.pending:
        w.add_paths(app.pending); app.pending = []
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    if args:
        w.add_paths(args)
    if "--selftest" in sys.argv:  # used by the build to check the bundle works
        from PySide6.QtCore import QTimer
        QTimer.singleShot(500, app.quit)
    sys.exit(app.exec())


if __name__ == "__main__":
    main()
