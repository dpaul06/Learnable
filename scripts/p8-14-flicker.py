# P8.14: toy flicker figure (public/media/P8.14-flicker/flicker.png) and the two numbers quoted in the lesson.
# Run: python3 scripts/p8-14-flicker.py public/media/P8.14-flicker/flicker.png
import numpy as np
from PIL import Image

def picture(z, shift=0.0):
    ys, xs = np.mgrid[0:32, 0:32]
    cx, cy = 16 + 6 * z[0] + shift, 16 + 6 * z[1]
    s = 4.0 * np.exp(0.3 * z[2])
    return np.exp(-((xs - cx) ** 2 + (ys - cy) ** 2) / (2 * s ** 2))

rng = np.random.default_rng(3)
T = 6
indep = [picture(rng.standard_normal(3)) for _ in range(T)]
z0 = rng.standard_normal(3)
shared = [picture(z0, shift=1.0 * t) for t in range(T)]
diff = lambda fr: np.mean([np.abs(fr[i + 1] - fr[i]).mean() for i in range(T - 1)])
print("independent:", round(diff(indep), 4), "shared:", round(diff(shared), 4))

if __name__ == "__main__":
    import sys
    scale = 4
    W = T * 32 * scale + (T + 1) * 6
    H = 2 * 32 * scale + 3 * 6
    img = np.full((H, W, 3), 110, dtype=np.uint8)
    for r, fr in enumerate([indep, shared]):
        for t, f in enumerate(fr):
            tile = np.kron(f, np.ones((scale, scale)))
            rgb = np.stack([30 + 90 * tile, 30 + 170 * tile, 30 + 225 * tile], -1).astype(np.uint8)
            y0 = 6 + r * (32 * scale + 6); x0 = 6 + t * (32 * scale + 6)
            img[y0:y0 + 32 * scale, x0:x0 + 32 * scale] = rgb
    Image.fromarray(img).save(sys.argv[1], optimize=True)
