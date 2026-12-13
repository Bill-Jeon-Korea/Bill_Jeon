"""PP-OCRv5 (Korean) text detection + recognition on ONNX Runtime. Fully offline."""
from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort
import pyclipper


@dataclass
class TextLine:
    box: np.ndarray          # 4x2 float32 (tl, tr, br, bl) in image px
    text: str
    score: float

    @property
    def x0(self): return float(self.box[:, 0].min())
    @property
    def x1(self): return float(self.box[:, 0].max())
    @property
    def y0(self): return float(self.box[:, 1].min())
    @property
    def y1(self): return float(self.box[:, 1].max())
    @property
    def h(self): return self.y1 - self.y0
    @property
    def cy(self): return (self.y0 + self.y1) / 2


def _order_pts(pts: np.ndarray) -> np.ndarray:
    s = pts.sum(1); d = np.diff(pts, axis=1).ravel()
    return np.array([pts[s.argmin()], pts[d.argmin()], pts[s.argmax()], pts[d.argmax()]], np.float32)


class PaddleOCR:
    def __init__(self, model_dir: Path, threads: int | None = None):
        model_dir = Path(model_dir)
        so = ort.SessionOptions()
        so.log_severity_level = 3
        so.intra_op_num_threads = threads or max(1, (__import__("os").cpu_count() or 4))
        prov = ["CPUExecutionProvider"]
        self.det = ort.InferenceSession(str(model_dir / "det.onnx"), so, providers=prov)
        self.rec = ort.InferenceSession(str(model_dir / "rec_korean.onnx"), so, providers=prov)
        chars = (model_dir / "korean_dict.txt").read_text("utf-8").split("\n")
        if chars and chars[-1] == "":
            chars.pop()
        self.chars = ["<blank>"] + chars + [" "]
        self.det_in = self.det.get_inputs()[0].name
        self.rec_in = self.rec.get_inputs()[0].name

    # ------------------------------------------------------------ detection
    def detect(self, bgr: np.ndarray, limit: int = None, thresh=0.3, box_thresh=0.55,
               unclip=None, min_side=3) -> list[np.ndarray]:
        import os
        limit = limit or int(os.environ.get("OCR_LIMIT", "2200"))
        unclip = unclip or float(os.environ.get("OCR_UNCLIP", "1.5"))
        h, w = bgr.shape[:2]
        scale = limit / max(h, w) if max(h, w) > limit else 1.0
        if max(h, w) < 960:
            scale = 960 / max(h, w)
        nh, nw = max(32, int(round(h * scale / 32)) * 32), max(32, int(round(w * scale / 32)) * 32)
        img = cv2.resize(bgr, (nw, nh), interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)
        x = (img.astype(np.float32) / 255.0 - [0.406, 0.456, 0.485]) / [0.225, 0.224, 0.229]  # BGR order
        x = x.transpose(2, 0, 1)[None].astype(np.float32)
        prob = self.det.run(None, {self.det_in: x})[0][0, 0]
        mask = (prob > thresh).astype(np.uint8)
        contours, _ = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
        boxes = []
        sx, sy = w / nw, h / nh
        for c in contours[:2000]:
            if len(c) < 4:
                continue
            rect = cv2.minAreaRect(c)
            if min(rect[1]) < min_side:
                continue
            pts = cv2.boxPoints(rect)
            # box score = mean prob inside the polygon
            m = np.zeros(prob.shape, np.uint8)
            cv2.fillPoly(m, [pts.astype(np.int32)], 1)
            sc = float(prob[m > 0].mean()) if m.any() else 0
            if sc < box_thresh:
                continue
            poly = pts
            area = cv2.contourArea(poly); per = cv2.arcLength(poly.reshape(-1, 1, 2), True)
            dist = area * unclip / max(per, 1e-6)
            off = pyclipper.PyclipperOffset()
            off.AddPath([tuple(p) for p in poly.astype(int).tolist()], pyclipper.JT_ROUND, pyclipper.ET_CLOSEDPOLYGON)
            exp = off.Execute(dist)
            if not exp:
                continue
            rect2 = cv2.minAreaRect(np.array(exp[0], np.float32).reshape(-1, 1, 2))
            if min(rect2[1]) < min_side + 2:
                continue
            q = _order_pts(cv2.boxPoints(rect2))
            q[:, 0] = np.clip(q[:, 0] * sx, 0, w - 1); q[:, 1] = np.clip(q[:, 1] * sy, 0, h - 1)
            boxes.append(q)
        return boxes

    # ------------------------------------------------------------ recognition
    @staticmethod
    def _crop(bgr, q):
        w = int(round(max(np.linalg.norm(q[0] - q[1]), np.linalg.norm(q[2] - q[3]))))
        h = int(round(max(np.linalg.norm(q[0] - q[3]), np.linalg.norm(q[1] - q[2]))))
        w, h = max(w, 1), max(h, 1)
        M = cv2.getPerspectiveTransform(q, np.array([[0, 0], [w, 0], [w, h], [0, h]], np.float32))
        c = cv2.warpPerspective(bgr, M, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
        if h / w >= 1.5:
            c = np.rot90(c)
        return c

    def recognize(self, crops: list[np.ndarray], batch=8):
        out = [("", 0.0)] * len(crops)
        order = sorted(range(len(crops)), key=lambda i: crops[i].shape[1] / max(crops[i].shape[0], 1))
        for b in range(0, len(order), batch):
            idx = order[b:b + batch]
            ratios = [crops[i].shape[1] / crops[i].shape[0] for i in idx]
            W = max(32, int(math.ceil(48 * max(max(ratios), 320 / 48))))
            arr = np.zeros((len(idx), 3, 48, W), np.float32)
            for k, i in enumerate(idx):
                c = crops[i]
                rw = min(W, max(1, int(math.ceil(48 * c.shape[1] / c.shape[0]))))
                r = cv2.resize(c, (rw, 48), interpolation=cv2.INTER_CUBIC).astype(np.float32)
                r = (r / 255.0 - 0.5) / 0.5
                arr[k, :, :, :rw] = r.transpose(2, 0, 1)
            logits = self.rec.run(None, {self.rec_in: arr})[0]
            ids = logits.argmax(-1); mx = logits.max(-1)
            for k, i in enumerate(idx):
                prev, s, sc = 0, [], []
                for t, cid in enumerate(ids[k]):
                    if cid != 0 and cid != prev:
                        s.append(self.chars[cid]); sc.append(mx[k, t])
                    prev = cid
                out[i] = ("".join(s), float(np.mean(sc)) if sc else 0.0)
        return out

    def blank_lines(self, bgr: np.ndarray, text_boxes: list[np.ndarray]) -> list[np.ndarray]:
        """Find dark horizontal rules (answer blanks, underlines) that are not under recognised text."""
        g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
        h, w = g.shape
        sc = 2200.0 / max(h, w)
        if sc < 1:
            g = cv2.resize(g, None, fx=sc, fy=sc, interpolation=cv2.INTER_AREA)
        else:
            sc = 1.0
        bw = cv2.adaptiveThreshold(cv2.GaussianBlur(g, (3, 3), 0), 255, cv2.ADAPTIVE_THRESH_MEAN_C,
                                   cv2.THRESH_BINARY_INV, 41, 18)
        k = cv2.getStructuringElement(cv2.MORPH_RECT, (60, 1))
        lines = cv2.morphologyEx(bw, cv2.MORPH_OPEN, k)
        lines = cv2.dilate(lines, cv2.getStructuringElement(cv2.MORPH_RECT, (9, 1)))
        n, lab, st, _ = cv2.connectedComponentsWithStats(lines, connectivity=8)
        tb = []
        for b in text_boxes:
            bh = float(b[:, 1].max() - b[:, 1].min())
            tb.append((b[:, 0].min() * sc, b[:, 1].min() * sc, b[:, 0].max() * sc, (b[:, 1].max() + 0.7 * bh) * sc))
        top_limit = 0.06 * g.shape[0]
        out = []
        for i in range(1, n):
            x, y, ww, hh, area = st[i]
            if ww < 70 or hh > 14 or ww > 0.30 * g.shape[1]:
                continue
            if area < 0.5 * ww * 2:
                continue
            # skip rules that sit inside recognised text (underlined words, glyph strokes)
            ov = 0.0
            for (x0, y0, x1, y1) in tb:
                ix = min(x + ww, x1) - max(x, x0)
                iy = min(y + hh, y1) - max(y, y0)
                if ix > 0 and iy > 0:
                    ov = max(ov, ix / ww)
            if ov > 0.30 or y < top_limit:
                continue
            out.append(np.array([x / sc, (y + hh / 2) / sc, (x + ww) / sc], np.float32))
        return out

    def __call__(self, bgr: np.ndarray) -> list[TextLine]:
        boxes = self.detect(bgr)
        crops = [self._crop(bgr, q) for q in boxes]
        res = self.recognize(crops)
        res_lines = [TextLine(q, t, s) for q, (t, s) in zip(boxes, res) if t.strip()]
        self.last_boxes = [l.box for l in res_lines]
        return res_lines
