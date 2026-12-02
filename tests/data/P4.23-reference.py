"""NumPy reference for the P4.23 widget (grid vs random vs coarse-to-fine search on a made-up accuracy map)."""
import json, sys
import numpy as np

US, VS = 0.43, 0.65
BUDGETS = [4, 9, 16, 25, 36, 49, 64]
REPS = 200
HALF = 0.15


def objective(kind, u, v):
    u = np.asarray(u, float); v = np.asarray(v, float)
    if kind == "one":
        return 0.50 + 0.42 * np.exp(-(u - US) ** 2 / (2 * 0.09 ** 2)) * (1 - 0.3 * (v - VS) ** 2)
    return 0.50 + 0.42 * np.exp(-((u - US) ** 2 + (v - VS) ** 2) / (2 * 0.2 ** 2))


class Mulberry32:
    M = 0xFFFFFFFF

    def __init__(self, seed):
        self.a = seed & self.M

    @staticmethod
    def imul(a, b):
        return (a * b) & 0xFFFFFFFF

    def __call__(self):
        M = self.M
        self.a = (self.a + 0x6D2B79F5) & M
        t = self.a
        t = self.imul(t ^ (t >> 15), t | 1)
        t ^= (t + self.imul(t ^ (t >> 7), t | 61)) & M
        t &= M
        return ((t ^ (t >> 14)) & M) / 4294967296


def grid(n):
    k = round(n ** 0.5)
    return [((i + 0.5) / k, (j + 0.5) / k) for i in range(k) for j in range(k)]


def random_pts(n, seed):
    r = Mulberry32(seed)
    pts = []
    for _ in range(n):
        u = r(); v = r(); pts.append((u, v))
    return pts


def best(kind, pts):
    vals = [float(objective(kind, u, v)) for u, v in pts]
    i = int(np.argmax(vals))
    return vals[i], i


def coarse_fine(kind, n, seed):
    r = Mulberry32(seed)
    n1 = (n + 1) // 2
    pts = []
    for _ in range(n1):
        u = r(); v = r(); pts.append((u, v))
    _, i = best(kind, pts)
    bu, bv = pts[i]
    ulo, uhi = max(0.0, bu - HALF), min(1.0, bu + HALF)
    vlo, vhi = max(0.0, bv - HALF), min(1.0, bv + HALF)
    for _ in range(n - n1):
        u = ulo + (uhi - ulo) * r(); v = vlo + (vhi - vlo) * r(); pts.append((u, v))
    return pts


out = {"us": US, "vs": VS, "reps": REPS, "cases": [], "stats": []}
for kind in ("one", "both"):
    for n in BUDGETS:
        g = grid(n)
        gb, _ = best(kind, g)
        s = []
        rb = []; cb = []
        for seed in range(1, REPS + 1):
            rb.append(best(kind, random_pts(n, seed))[0])
            cb.append(best(kind, coarse_fine(kind, n, seed))[0])
        rb = np.array(rb); cb = np.array(cb)
        out["stats"].append({"kind": kind, "n": n, "grid": gb, "random": float(rb.mean()), "cf": float(cb.mean()),
                             "randBeatsGrid": float((rb > gb).mean()), "cfBeatsGrid": float((cb > gb).mean())})
        for seed in (1, 2, 3):
            rp = random_pts(n, seed); cp = coarse_fine(kind, n, seed)
            out["cases"].append({"kind": kind, "n": n, "seed": seed, "random": rp, "cf": cp,
                                 "randomBest": best(kind, rp)[0], "cfBest": best(kind, cp)[0], "gridBest": gb})
json.dump(out, open(sys.argv[1], "w"))
for s in out["stats"]:
    print(s["kind"], s["n"], "grid %.4f random %.4f cf %.4f  randBeat %.3f cfBeat %.3f" % (s["grid"], s["random"], s["cf"], s["randBeatsGrid"], s["cfBeatsGrid"]))
