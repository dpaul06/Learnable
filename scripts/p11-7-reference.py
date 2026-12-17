"""P11.7: independent NumPy reference for src/widgets/electives/fedCore.ts and the numbers quoted in the lesson.
Run: python3 scripts/p11-7-reference.py   (writes tests/data/P11.7-reference.json and prints the numbers)
Reads src/widgets/electives/fedData.json (written by p11-7-make-data.py)."""
import json, math
import numpy as np

D = json.load(open("src/widgets/electives/fedData.json"))
X, Y, XT, YT = (np.array(D[k]) for k in ("x", "y", "xt", "yt"))
SIZES = D["sizes"]; K = 8; LR = 0.1; DELTA = 1e-5
NOISE = np.array(D["noise"])


def parts(mode):
    order = D["iid"] if mode == "iid" else D["sorted"]
    out, i = [], 0
    for n in SIZES:
        out.append(np.array(order[i:i + n])); i += n
    return out


def local(th, idx, E):
    w = th.copy()
    for _ in range(E):
        r = w[0] * X[idx] + w[1] - Y[idx]
        w -= LR * np.array([np.mean(r * X[idx]), np.mean(r)])
    return w - th


def mse(th):
    return float(np.mean((th[0] * XT + th[1] - YT) ** 2))


A = np.c_[X, np.ones(len(X))]
CEN = np.linalg.lstsq(A, Y, rcond=None)[0]


def eps_zcdp(z, T, delta=DELTA):
    if z <= 0: return math.inf
    rho = T / (2 * z * z)
    return rho + 2 * math.sqrt(rho * math.log(1 / delta))


def run(mode, E, T, dp=None, seed=0):
    cl = parts(mode); th = np.zeros(2); n = np.array([len(c) for c in cl])
    dist = [float(np.linalg.norm(th - CEN))]; ms = [mse(th)]; dl = []; sc = []
    for t in range(T):
        d = [local(th, c, E) for c in cl]; dl.append([v.tolist() for v in d])
        if dp:
            C, z = dp
            s = [min(1.0, C / np.linalg.norm(v)) if np.linalg.norm(v) > C else 1.0 for v in d]
            sc.append(s)
            up = (sum(a * v for a, v in zip(s, d)) + z * C * NOISE[seed][t]) / K
        else:
            up = sum(nk / n.sum() * v for nk, v in zip(n, d))
        th = th + up
        dist.append(float(np.linalg.norm(th - CEN))); ms.append(mse(th))
    return dict(theta=th.tolist(), dist=dist, mse=ms, deltas=dl, scale=sc)


def exact_eps(z, T, delta=DELTA):
    """exact (eps, delta) of T-fold composition of the Gaussian mechanism (sensitivity 1, noise z): one Gaussian with sd z/sqrt(T)."""
    mu = math.sqrt(T) / z  # sensitivity / sd
    Phi = lambda a: 0.5 * math.erfc(-a / math.sqrt(2))  # erfc avoids cancellation in the tails
    dl = lambda e: Phi(-e / mu + mu / 2) - math.exp(e) * Phi(-e / mu - mu / 2)
    lo, hi = 0.0, 500.0
    for _ in range(200):
        mid = (lo + hi) / 2
        if dl(mid) > delta: lo = mid
        else: hi = mid
    return hi


if __name__ == "__main__":
    ref = {"central": CEN.tolist(), "central_test_mse": mse(CEN), "central_train_mse": float(np.mean((A @ CEN - Y) ** 2))}
    print("central", CEN, "test mse", mse(CEN))
    # E = 1 equals centralised gradient descent
    th = np.zeros(2)
    for _ in range(30):
        r = th[0] * X + th[1] - Y
        th -= LR * np.array([np.mean(r * X), np.mean(r)])
    a = run("iid", 1, 30); b = run("non", 1, 30)
    ref["e1"] = dict(central_gd=th.tolist(), iid=a["theta"], non=b["theta"], max_gap=float(np.max(np.abs(np.array(a["theta"]) - np.array(b["theta"])))))
    print("E=1 iid/non gap", ref["e1"]["max_gap"], "vs central GD", np.abs(th - np.array(a["theta"])).max())
    # rounds to reach distance < 0.1 and 30-round results
    ref["runs"] = {}
    for E in (1, 5, 20, 100):
        for mode in ("iid", "non"):
            r = run(mode, E, 30)
            first = next((t for t, d in enumerate(r["dist"]) if d < 0.1), None)
            ref["runs"][f"{mode}-{E}"] = dict(theta=r["theta"], dist=r["dist"], mse=r["mse"], first_below_0_1=first)
            print(mode, E, "round dist<0.1:", first, "dist30 %.4f" % r["dist"][-1], "mse30 %.4f" % r["mse"][-1], "theta", np.round(r["theta"], 4),
                  "dist1 %.3f mse1 %.3f" % (r["dist"][1], r["mse"][1]))
    # local optima (E very large) per phone, non-IID
    lo = []
    for c in parts("non"):
        Ac = np.c_[X[c], np.ones(len(c))]; lo.append(np.linalg.lstsq(Ac, Y[c], rcond=None)[0].tolist())
    ref["local_ls_non"] = lo; print("local LS", np.round(lo, 2).tolist())
    # first-round update norms (E=5, theta=0), both partitions
    for mode in ("iid", "non"):
        r = run(mode, 5, 1)
        nr = [float(np.linalg.norm(v)) for v in r["deltas"][0]]
        ref[f"norms5-{mode}"] = nr; print(mode, "round-1 update norms E=5", np.round(nr, 3), "median %.3f" % np.median(nr))
    # DP sweep: IID, E=5, C=1, 5 noise seeds, 30 rounds
    ref["dp"] = {}
    for C in (0.5, 1.0):
        for z in (0, 0.5, 1, 2, 4):
            res = [run("iid", 5, 30, (C, z), s) for s in range(5)]
            m = [r["mse"][-1] for r in res]; d = [r["dist"][-1] for r in res]
            e = eps_zcdp(z, 30); ex = exact_eps(z, 30) if z > 0 else math.inf
            fin = lambda v: None if math.isinf(v) else v  # JSON has no Infinity
            ref["dp"][f"C{C}-z{z}"] = dict(mse=m, dist=d, eps=fin(e), eps_exact=fin(ex), seed0=res[0]["theta"])
            print(f"C={C} z={z} mse30 mean {np.mean(m):.3f} (sd {np.std(m):.3f}, seed0 {m[0]:.3f}) dist mean {np.mean(d):.3f} eps_zcdp {e:.2f} exact {ex:.2f}")
    r = run("iid", 5, 30, (1.0, 0), 0); print("clip only C=1 z=0: mse30 %.4f dist30 %.4f" % (r["mse"][-1], r["dist"][-1]))
    ref["clip_only"] = dict(mse=r["mse"][-1], dist=r["dist"][-1], theta=r["theta"], scale=r["scale"][:3])
    for (m, E) in (("iid", 5), ("non", 5)):
        r = run(m, E, 30, (1.0, 1), 0); ref[f"dp1-{m}-{E}"] = dict(theta=r["theta"], mse=r["mse"], dist=r["dist"], scale=r["scale"][:2])
        print("DP C=1 z=1", m, E, "mse30 %.3f dist30 %.3f" % (r["mse"][-1], r["dist"][-1]), "eps %.1f" % eps_zcdp(1, 30))
    json.dump(ref, open("tests/data/P11.7-reference.json", "w"))
