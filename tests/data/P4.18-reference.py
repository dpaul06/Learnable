"""P4.18 reference: the augmentation preview's transformations, computed with NumPy.

Run:  python3 tests/data/P4.18-reference.py > tests/data/P4.18-expected.json
tests/P4.18.spec.ts runs the widget's TypeScript on the same cases and compares every pixel.
The digits are the examples of the widget: image 360 of the data file is its 6, image 1696 its 9; the colour picture is drawn by the same rules as the widget.
"""
import json
import math
import numpy as np

M32 = 0xFFFFFFFF
PICK = {6: 360}  # the example 6 (index in the data file)


def mulberry32(seed):
    a = [seed & M32]

    def nxt():
        a[0] = (a[0] + 0x6D2B79F5) & M32
        t = a[0]
        t = ((t ^ (t >> 15)) * (t | 1)) & M32
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & M32)) & M32
        return ((t ^ (t >> 14)) & M32) / 4294967296

    return nxt


def noise_field(seed, n):
    r = mulberry32(seed * 7919 + 13)
    out = []
    while len(out) < n:
        u = max(r(), 1e-12)
        v = r()
        m = math.sqrt(-2 * math.log(u))
        out += [m * math.cos(2 * math.pi * v), m * math.sin(2 * math.pi * v)]
    return np.array(out[:n])


def digit(i):
    lines = open("public/data/digits-8x8.txt").read().split()
    return np.array([int(c, 17) for c in lines[i][1:]], float).reshape(8, 8, 1) / 16


def picture(sky, sun, sun_at, hill, hill_at):
    img = np.zeros((16, 16, 3))
    for y in range(16):
        for x in range(16):
            t = y / 15
            px = np.clip(np.array(sky) * (1.1 - 0.25 * t), 0, 1)
            if (x - sun_at[0]) ** 2 + (y - sun_at[1]) ** 2 <= 7:
                px = np.array(sun)
            if y >= 11 + int(math.floor(2 * math.sin((x + hill_at) / 3) + 0.5)):
                px = np.array(hill)
            img[y, x] = px
    return img


def near(v):
    return np.floor(v + 0.5 + 1e-9).astype(int)


def transform(img, flip=False, angle=0, dx=0, dy=0, sat=1, contrast=1, bright=0, sigma=0, cut=(0, 0, 0), z=None):
    h, w, c = img.shape
    d = img.copy()
    if flip:
        d = d[:, ::-1, :]
    if angle != 0:
        th = math.radians(angle)
        cs, sn = math.cos(th), math.sin(th)
        cy, cx = (h - 1) / 2, (w - 1) / 2
        ys, xs = np.mgrid[0:h, 0:w]
        sx = near(cx + (xs - cx) * cs - (ys - cy) * sn)
        sy = near(cy + (xs - cx) * sn + (ys - cy) * cs)
        ok = (sx >= 0) & (sx < w) & (sy >= 0) & (sy < h)
        out = np.zeros_like(d)
        out[ok] = d[sy[ok], sx[ok]]
        d = out
    if dx or dy:
        out = np.zeros_like(d)
        for y in range(h):
            for x in range(w):
                if 0 <= y - dy < h and 0 <= x - dx < w:
                    out[y, x] = d[y - dy, x - dx]
        d = out
    if c == 3 and sat != 1:
        g = d @ np.array([0.299, 0.587, 0.114])
        d = g[..., None] + sat * (d - g[..., None])
    d = np.clip((d - 0.5) * contrast + 0.5 + bright, 0, 1)
    if sigma > 0:
        d = np.clip(d + sigma * z.reshape(d.shape), 0, 1)
    size, r0, c0 = cut
    if size > 0:
        d[r0:r0 + size, c0:c0 + size, :] = 0
    return d


def mix(x1, x2, lam):
    return (1 - lam) * x1 + lam * x2


six = digit(PICK[6])
day = picture([0.45, 0.7, 0.95], [1, 0.85, 0.2], [11, 4], [0.2, 0.65, 0.25], 0)
z8 = noise_field(5, 64)
z16 = noise_field(5, 16 * 16 * 3)

cases = [
    dict(name="six-flip", img="six", kw=dict(flip=True)),
    dict(name="six-rot180", img="six", kw=dict(angle=180)),
    dict(name="six-rot20", img="six", kw=dict(angle=20)),
    dict(name="six-rot-40", img="six", kw=dict(angle=-40)),
    dict(name="six-shift", img="six", kw=dict(dx=1, dy=-2)),
    dict(name="six-light", img="six", kw=dict(contrast=0.6, bright=0.15)),
    dict(name="six-noise", img="six", kw=dict(sigma=0.1, z="z8")),
    dict(name="six-cut", img="six", kw=dict(cut=(3, 1, 2))),
    dict(name="six-all", img="six", kw=dict(flip=True, angle=15, dx=1, dy=1, contrast=1.2, bright=-0.1, sigma=0.05, z="z8", cut=(2, 5, 6))),
    dict(name="day-sat0", img="day", kw=dict(sat=0)),
    dict(name="day-color", img="day", kw=dict(sat=1.4, contrast=0.8, bright=0.1)),
    dict(name="day-rot30-shift", img="day", kw=dict(angle=30, dx=-2, dy=3)),
    dict(name="day-noise-cut", img="day", kw=dict(sigma=0.08, z="z16", cut=(5, 2, 9), flip=True)),
]
imgs = {"six": six, "day": day}
zs = {"z8": z8, "z16": z16}
out = {"six": six.ravel().tolist(), "day": day.ravel().tolist(), "z8": z8.tolist(), "z16": z16.tolist(), "cases": []}
for c in cases:
    kw = dict(c["kw"])
    if "z" in kw:
        kw["z"] = zs[kw["z"]]
    out["cases"].append({"name": c["name"], "img": c["img"], "kw": c["kw"], "out": transform(imgs[c["img"]], **kw).ravel().tolist()})

# mixup: (1 - lam) * a + lam * b, and the label mix
nine = digit(1696)
out["mix"] = {"lam": 0.3, "out": mix(six, nine, 0.3).ravel().tolist()}
print(json.dumps(out))
