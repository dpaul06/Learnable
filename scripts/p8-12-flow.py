"""P8.12: NumPy reference for the exact fields of src/widgets/generative/flowMatchingFns.ts.

Writes tests/data/P8.12-reference.json, which tests/P8.12.spec.ts compares the TypeScript engine against. It also prints the
numbers that the lesson quotes (seed 1 of the widget). Run: python3 scripts/p8-12-flow.py
"""
import json
import math
import numpy as np

PI = np.array([0.4, 0.3, 0.3])
MU = np.array([[-2.2, 0.0], [1.5, 1.8], [1.5, -1.8]])
S = 0.2
N_PTS, FINE, N_REF, N_PROJ = 240, 200, 2400, 24


def mulberry32(seed):
    a = seed & 0xFFFFFFFF

    def nxt():
        nonlocal a
        a = (a + 0x6D2B79F5) & 0xFFFFFFFF
        t = a
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0

    return nxt


def normals(rnd, n):
    out = np.zeros(n)
    for i in range(0, n, 2):
        u1 = 1 - rnd()
        u2 = rnd()
        r = math.sqrt(-2 * math.log(u1))
        out[i] = r * math.cos(2 * math.pi * u2)
        if i + 1 < n:
            out[i + 1] = r * math.sin(2 * math.pi * u2)
    return out


def sample_data(seed, n):
    rnd = mulberry32(seed)
    z = normals(rnd, 2 * n).reshape(n, 2)
    out = np.zeros((n, 2))
    for i in range(n):
        u = rnd()
        k = 0 if u < PI[0] else (1 if u < PI[0] + PI[1] else 2)
        out[i] = MU[k] + S * z[i]
    return out


def posterior(x, a, sg):
    """x: (n, 2). Returns E[x_data | x] and E[eps | x] for the path x = a x_data + sg eps."""
    V = a * a * S * S + sg * sg
    d = x[:, None, :] - a * MU[None]
    lp = np.log(PI) - np.log(V) - (d ** 2).sum(2) / (2 * V)
    r = np.exp(lp - lp.max(1, keepdims=True))
    r /= r.sum(1, keepdims=True)
    ex = (r[:, :, None] * (MU[None] + a * S * S * d / V)).sum(1)
    ee = (r[:, :, None] * (sg * d / V)).sum(1)
    return ex, ee


def v_flow(x, t):
    ex, ee = posterior(x, t, 1 - t)
    return ex - ee


beta = lambda u: 0.1 + 19.9 * u
abar = lambda u: math.exp(-(0.1 * u + 9.95 * u * u))


def score(x, u):
    ab = abar(u)
    _, ee = posterior(x, math.sqrt(ab), math.sqrt(1 - ab))
    return -ee / math.sqrt(1 - ab)


def drift_pf(x, u):
    return -0.5 * beta(u) * (x + score(x, u))


def euler(method, start, n):
    xs = [start.copy()]
    x = start.copy()
    for i in range(n):
        if method == "flow":
            x = x + v_flow(x, i / n) / n
        elif method == "pf":
            x = x - drift_pf(x, 1 - i / n) / n
        else:
            u, un = 1 - i / n, 1 - (i + 1) / n
            ab, abn = abar(u), abar(un)
            eps = -math.sqrt(1 - ab) * score(x, u)
            x0 = (x - math.sqrt(1 - ab) * eps) / math.sqrt(ab)
            x = math.sqrt(abn) * x0 + math.sqrt(1 - abn) * eps
        xs.append(x.copy())
    return np.array(xs)


def ref_sorted(seed=9001):
    ref = sample_data(seed, N_REF)
    out = []
    for j in range(N_PROJ):
        th = math.pi * j / N_PROJ
        out.append(np.sort(ref @ np.array([math.cos(th), math.sin(th)])))
    return out


def sliced_w1(x, rs):
    n, m = len(x), len(rs[0])
    idx = np.floor((np.arange(n) + 0.5) * m / n).astype(int)
    tot = 0.0
    for j, r in enumerate(rs):
        th = math.pi * j / len(rs)
        p = np.sort(x @ np.array([math.cos(th), math.sin(th)]))
        tot += np.mean(np.abs(p - r[idx]))
    return tot / len(rs)


def on_mode(x):
    d = np.sqrt(((x[:, None, :] - MU[None]) ** 2).sum(2)).min(1)
    return float(np.mean(d < 3 * S))


def straightness(xs):
    n = len(xs) - 1
    c = xs[-1] - xs[0]
    v = np.diff(xs, axis=0) * n
    s = (((v - c[None]) ** 2).sum(2) / n).sum(0)
    return float(s.sum() / (c ** 2).sum())


def start_points(seed):
    return normals(mulberry32(seed * 7919 + 13), 2 * N_PTS).reshape(N_PTS, 2)


if __name__ == "__main__":
    rs = ref_sorted()
    ref = {}
    pts = [[-1.0, 0.5], [0.3, -0.2], [1.4, 1.7], [2.0, -1.0], [-2.3, 0.1], [0.0, 0.0]]
    ts = [0.0, 0.1, 0.5, 0.9]
    ref["fields"] = []
    for p in pts:
        for t in ts:
            x = np.array([p])
            ref["fields"].append({
                "x": p, "t": t,
                "flow": v_flow(x, t)[0].tolist(),
                # diffusion time u: use 1 - t as an arbitrary test value in (0, 1]
                "score": score(x, max(1 - t, 0.05))[0].tolist(),
                "drift": drift_pf(x, max(1 - t, 0.05))[0].tolist(),
                "u": max(1 - t, 0.05),
            })
    st = start_points(1)[:5]
    ref["start5"] = st.tolist()
    ref["runs"] = {}
    for m in ("pf", "ddim", "flow"):
        ref["runs"][m] = {str(n): euler(m, st, n)[-1].tolist() for n in (1, 2, 4, 8, 32)}
    fine5 = {m: straightness(euler(m, st, FINE)) for m in ("pf", "ddim", "flow")}
    ref["straight5"] = fine5
    # metric test: 30 generated points vs a 300-point reference
    g = sample_data(5, 30)
    r300 = sample_data(6, 300)
    rs300 = []
    for j in range(N_PROJ):
        th = math.pi * j / N_PROJ
        rs300.append(np.sort(r300 @ np.array([math.cos(th), math.sin(th)])))
    ref["metric"] = {"gen": g.tolist(), "ref": r300.tolist(), "sw": sliced_w1(g, rs300), "onMode": on_mode(g)}
    ref["data_sample"] = sample_data(3, 4).tolist()
    ref["start_seed1_first3"] = start_points(1)[:3].tolist()

    # the numbers quoted on the page: seed 1, the widget's 240 particles
    page = {}
    for seed in (1, 2, 3):
        e = start_points(seed)
        page[seed] = {"straight": {m: straightness(euler(m, e[:60], FINE)) for m in ("pf", "ddim", "flow")}, "n": {}}
        for n in (1, 2, 4, 8, 32, 100):
            page[seed]["n"][n] = {m: {"sw": sliced_w1(euler(m, e, n)[-1], rs), "on": on_mode(euler(m, e, n)[-1])} for m in ("pf", "ddim", "flow")}
    ref["page"] = {str(k): v for k, v in page.items()}
    ref["floor_data"] = {"sw": sliced_w1(sample_data(77, N_PTS), rs), "on": on_mode(sample_data(77, N_PTS))}
    ref["noise"] = {"sw": sliced_w1(start_points(1), rs), "on": on_mode(start_points(1))}
    with open("tests/data/P8.12-reference.json", "w") as f:
        json.dump(ref, f)
    for seed in (1, 2, 3):
        print("seed", seed, {m: round(v, 3) for m, v in page[seed]["straight"].items()})
        for n, d in page[seed]["n"].items():
            print(" ", n, {m: (round(v["sw"], 3), round(v["on"], 2)) for m, v in d.items()})
    print("floor", ref["floor_data"], "noise", ref["noise"])
