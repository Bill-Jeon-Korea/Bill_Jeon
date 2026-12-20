"""세션(pkl) → 3D 뷰어용 swings.js. 좌표: Three.js (X 오른쪽, Y 위, Z 카메라 쪽), 단위 mm 정수."""
import pickle, json, numpy as np
from scipy.ndimage import gaussian_filter1d
PLAYERS = [  # key, 표시이름, 성별, 클럽 길이(m), 클럽
    ("aaron", "Aaron Rai", "male", 1.10, "드라이버"),
    ("tiger", "Tiger Woods", "male", 1.10, "드라이버"),
    ("ryu", "류해란 (Haeran Ryu)", "female", 1.07, "드라이버"),
    ("korda", "Nelly Korda", "female", 0.95, "아이언"),
]
PNAMES = ["Ideal Address", "Address", "Start Sweep", "Back Alignment", "Start Shoulder Back", "Backswing Top", "Transition",
          "DB Alignment", "Impact", "Lowest Club Head", "DF Alignment", "Start Shoulder Forward", "Downswing Top", "Finish"]
PLANE_DEG = 35.0  # 스윙 평면 기울기(수직 기준) 가정 → 샤프트 깊이 추정
# (부모, 자식) – 뼈 길이 고정용 트리. -1 = 골반 중심, -2 = 어깨 중심
TREE = [(-1, 23), (-1, 24), (-1, -2), (-2, 11), (-2, 12), (-2, 0), (0, 7), (0, 8), (0, 2), (0, 5),
        (11, 13), (13, 15), (15, 19), (15, 17), (12, 14), (14, 16), (16, 20), (16, 18),
        (23, 25), (25, 27), (27, 29), (27, 31), (24, 26), (26, 28), (28, 30), (28, 32)]
KEEP = [0, 2, 5, 7, 8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]

def getp(P, j):
    if j == -1: return (P[:, 23] + P[:, 24]) / 2
    if j == -2: return (P[:, 11] + P[:, 12]) / 2
    return P[:, j]

def fix_bones(P):
    out = P.copy()
    virt = {-1: getp(P, -1), -2: getp(P, -2)}
    newv = {-1: virt[-1].copy()}
    for pa, ch in TREE:
        src_p = virt[pa] if pa < 0 else P[:, pa]
        src_c = virt[ch] if ch < 0 else P[:, ch]
        d = src_c - src_p
        ln = np.linalg.norm(d, axis=1, keepdims=True) + 1e-9
        L = np.median(ln)
        base = newv[pa] if pa < 0 else out[:, pa]
        nc = base + d / ln * L
        if ch < 0: newv[ch] = nc
        else: out[:, ch] = nc
    return out

def main():
    data = {}
    for key, nm, g, clen, cname in PLAYERS:
        s = pickle.load(open(f"/home/user/work/sess/{key}.pkl", "rb"))
        a, b = s["range"]; fps = s["info"]["fps"]; k = float(s["k"] or 1.0)
        W = s["roi"][1] - s["roi"][0]; H = s["info"]["height"]
        ph = s["phases"]
        f1, f13 = ph["P1"]["frame"], ph["P13"]["frame"]
        f0 = min(ph["P0"]["frame"], f1)
        s0 = max(a, int(f1 - 0.6 * fps * k)); s1 = min(b, int(f13 + 0.7 * fps * k))
        idx = np.arange(s0, s1 + 1)
        L3 = s["L3"][idx].astype(float)               # MediaPipe world (x 오른쪽, y 아래, z 멀어짐), m
        L2 = s["L2"][idx, :, :2].astype(float) * np.array([W, H])
        # 깊이 노이즈 추가 평활 (실시간 프레임 기준 σ≈1.2)
        sig = 1.2 * k
        L3[:, :, 2] = gaussian_filter1d(L3[:, :, 2], sig, axis=0, mode="nearest")
        if k > 1.5:   # 슬로모션: 실시간 프레임 기준 약 0.35프레임 폭으로 전체 관절 평활
            L3 = gaussian_filter1d(L3, 0.35 * k, axis=0, mode='nearest')
        L3 = fix_bones(L3)
        # 골반 이동(스웨이·상하): 2D 골반 중심 이동량을 m 로 환산
        tor3 = np.median(np.linalg.norm(getp(L3, -2) - getp(L3, -1), axis=1))
        tor2 = np.median(np.linalg.norm(((L2[:, 11] + L2[:, 12]) - (L2[:, 23] + L2[:, 24])) / 2, axis=1))
        sc = tor3 / tor2
        hip2 = (L2[:, 23] + L2[:, 24]) / 2
        ia = int(np.clip(f1 - s0, 0, len(idx) - 1))
        off = (hip2 - hip2[ia]) * sc
        off = gaussian_filter1d(off, 1.0 * k, axis=0, mode="nearest")
        L3[:, :, 0] += off[:, None, 0]; L3[:, :, 1] += off[:, None, 1]
        # 클럽: 이미지 평면 각 + 스윙 평면 가정으로 깊이
        T = s["T"][idx].astype(float)
        T = np.interp(np.arange(len(T)), np.where(~np.isnan(T))[0], T[~np.isnan(T)])
        T = gaussian_filter1d(T, 0.5 * k, mode='nearest')   # 슬로모션 영상 샤프트 각 떨림 완화
        r = np.deg2rad(T + 90.0); dx, dy = np.cos(r), np.sin(r)
        dz = -dy * np.tan(np.deg2rad(PLANE_DEG))
        # 팔로스루 이후(연속각 < -200°) 샤프트는 머리 뒤로 감겨 몸 뒤쪽(+z)에 있음 → 점진적으로 뒤쪽 깊이로 전환
        w = np.clip((-200.0 - T) / 70.0, 0, 1)
        dz = (1 - w) * dz + w * 0.75
        v = np.stack([dx, dy, dz], 1); v /= np.linalg.norm(v, axis=1, keepdims=True)
        grip = L3[:, [15, 16, 19, 20]].mean(1)
        head = grip + v * clen
        P = np.concatenate([L3[:, KEEP], grip[:, None], head[:, None]], 1)
        # Three.js 좌표로: y, z 반전, 바닥 = 어드레스 때 발 최저점, 원점 = 어드레스 골반 중심 x,z
        P[:, :, 1] *= -1; P[:, :, 2] *= -1
        foot = [KEEP.index(j) for j in (29, 30, 31, 32)]
        lo = max(0, ia - 3)
        ground = P[lo:ia + 4, foot, 1].min()
        P[:, :, 1] -= ground
        hipc = (P[ia, KEEP.index(23)] + P[ia, KEEP.index(24)]) / 2
        P[:, :, 0] -= hipc[0]; P[:, :, 2] -= hipc[2]
        q = np.round(P * 1000).astype(int)
        phases = [dict(id=f"P{i}", name=PNAMES[i], f=int(np.clip(ph[f"P{i}"]["frame"] - s0, 0, len(idx) - 1))) for i in range(14)]
        data[key] = dict(name=nm, gender=g, club=cname, fps=fps, k=round(k, 2), playFps=round(fps / k, 3),
                         n=len(idx), joints=KEEP + ["grip", "head"], phases=phases,
                         tempo=round(float(s["tempo"]), 1), version=s["version"],
                         pos=q.reshape(-1).tolist())
        print(key, len(idx), "frames, k", round(k, 2), "ground", round(ground, 3), "range y", P[:, :, 1].min().round(2), P[:, :, 1].max().round(2))
    js = "window.SWING3D=" + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";\n"
    open("/home/user/work/repo/GSMA/viewer3d/swings.js", "w").write(js)
    print("bytes", len(js))

if __name__ == "__main__":
    main()
