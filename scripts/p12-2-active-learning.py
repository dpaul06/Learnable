"""Builds the data of lesson P12.2 (data collection and labeling): src/widgets/engineering/activeLabData.json.

Run from the repository root:  python3 scripts/p12-2-active-learning.py        (about 20 seconds; NumPy only)

A made-up 2-D pool: two Gaussian blobs (class 0 at (-1.2, 0), class 1 at (+1.2, 0), spread 0.6 in each direction),
200 points per class. The "patch" pool adds 60 points in a small box on the true boundary (x in -0.12..0.12, y in
1.6..2.6) whose labels are coin flips (a stand-in for items on which annotators cannot agree). A fresh test set of
2,000 clean points (1,000 per class, same blobs) is the same for every run.
Model: logistic regression with a small L2 penalty on the two weights (0.01; the bias is free), fitted by Newton's method.
Each run starts from 6 labelled points (3 per class, drawn at random from the non-patch points; run r uses seed 1000+r)
and adds labels until 66 are used, either 1 per round or 10 per round. Strategies:
  random   pick the batch uniformly at random from the unlabelled pool
  unc      pick the batch of points whose predicted probability is closest to 0.5 (least confident = margin = entropy
           for two classes; Settles 2009, Section 3.1)
  spread   (batch of 10 only) take the most uncertain point, then repeatedly the most uncertain point at least 0.7 away
           from every point already in the batch
20 runs per setting. Stored: the number of the 2,000 test points classified correctly after every round, for every run,
and for run 0 the pick order and the fitted (w1, w2, b) after every round.
"""
import json
import numpy as np

SD, MU, N_PER = 0.6, 1.2, 200
N_PATCH, PATCH_X, PATCH_Y = 60, 0.12, (1.6, 2.6)
LAM, BUDGET, INIT, RUNS, SPREAD_D = 0.01, 66, 6, 20, 0.7


def make(kind):
    r = np.random.default_rng(0)
    X = np.vstack([r.normal([-MU, 0], SD, (N_PER, 2)), r.normal([MU, 0], SD, (N_PER, 2))])
    y = np.r_[np.zeros(N_PER), np.ones(N_PER)].astype(int)
    patch = np.zeros(len(y), bool)
    if kind == "patch":
        P = np.c_[r.uniform(-PATCH_X, PATCH_X, N_PATCH), r.uniform(*PATCH_Y, N_PATCH)]
        X = np.vstack([X, P])
        y = np.r_[y, r.integers(0, 2, N_PATCH)]
        patch = np.r_[patch, np.ones(N_PATCH, bool)]
    return X, y, patch


rt = np.random.default_rng(555)
XT = np.vstack([rt.normal([-MU, 0], SD, (1000, 2)), rt.normal([MU, 0], SD, (1000, 2))])
YT = np.r_[np.zeros(1000), np.ones(1000)].astype(int)
N_TEST = len(YT)


def fit(X, y, it=25):
    A = np.c_[X, np.ones(len(X))]
    w = np.zeros(3)
    R = np.diag([LAM, LAM, 0.0])
    for _ in range(it):
        p = 1 / (1 + np.exp(-A @ w))
        g = A.T @ (p - y) + R @ w
        H = (A.T * (p * (1 - p))) @ A + R + 1e-9 * np.eye(3)
        w = w - np.linalg.solve(H, g)
    return w


def prob(w, X):
    return 1 / (1 + np.exp(-(np.c_[X, np.ones(len(X))] @ w)))


def n_correct(w):
    return int(((prob(w, XT) > 0.5) == YT).sum())


def run(kind, strategy, batch, seed):
    X, y, patch = make(kind)
    r = np.random.default_rng(1000 + seed)
    i0 = r.choice(np.where(y[:N_PER] == 0)[0], 3, replace=False)
    i1 = r.choice(N_PER + np.where(y[N_PER:2 * N_PER] == 1)[0], 3, replace=False)
    lab = [int(i) for i in list(i0) + list(i1)]
    init = list(lab)
    acc, ws, picks, first = [], [], [], None
    while True:
        w = fit(X[lab], y[lab])
        acc.append(n_correct(w))
        ws.append([float(v) for v in w])
        if len(lab) >= BUDGET:
            break
        pool = np.array([i for i in range(len(y)) if i not in lab])
        if strategy == "random":
            ch = [int(i) for i in r.choice(pool, batch, replace=False)]
        else:
            order = pool[np.argsort(np.abs(prob(w, X[pool]) - 0.5), kind="stable")]
            if strategy == "unc":
                ch = [int(i) for i in order[:batch]]
            else:
                ch = []
                for c in order:
                    if all(np.linalg.norm(X[c] - X[k]) > SPREAD_D for k in ch):
                        ch.append(int(c))
                    if len(ch) == batch:
                        break
        if first is None:
            d = [np.linalg.norm(X[a] - X[b]) for i, a in enumerate(ch) for b in ch[i + 1:]]
            first = float(np.mean(d)) if d else 0.0
        lab += ch
        picks += ch
    return acc, ws, picks, init, first, int(patch[picks].sum())


out = {"meta": {"runs": RUNS, "n_test": N_TEST, "init": INIT, "budget": BUDGET, "lam": LAM, "spread_d": SPREAD_D,
                "sd": SD, "mu": MU, "batches": [1, 10],
                "line_correct": int(((XT[:, 0] > 0) == YT).sum())},
       "pool": {}, "acc": {}, "run0": {}, "first_spread": {}, "patch_picks": {}}
for kind in ("clean", "patch"):
    X, y, patch = make(kind)
    out["pool"][kind] = {"x": [[round(float(a), 3), round(float(b), 3)] for a, b in X], "y": [int(v) for v in y],
                         "patch": [int(v) for v in patch]}
    for batch in (1, 10):
        for s in ("random", "unc", "spread"):
            if s == "spread" and batch == 1:
                continue
            key = f"{kind}|{batch}|{s}"
            accs, fs, pp = [], [], []
            for seed in range(RUNS):
                acc, ws, picks, init, first, npatch = run(kind, s, batch, seed)
                accs.append(acc); fs.append(first); pp.append(npatch)
                if seed == 0:
                    out["run0"][key] = {"init": init, "picks": picks,
                                        "w": [[round(v, 4) for v in w] for w in ws]}
            out["acc"][key] = accs
            out["first_spread"][key] = round(float(np.mean(fs)), 3)
            out["patch_picks"][key] = pp
A = out["acc"]
def col(k, r):
    return [row[r] for row in A[k]]
def pct(v):
    return round(100 * float(v) / N_TEST, 2)
st = {}
# accuracy after 16 labels (round 10 with 1 label per round, round 1 with 10): mean, median run, runs ahead
for kind in ("clean", "patch"):
    for b, r in ((1, 10), (10, 1)):
        for s_ in ("random", "unc", "spread"):
            k = f"{kind}|{b}|{s_}"
            if k in A:
                c = col(k, r)
                st[f"{k}|at16_mean"] = pct(np.mean(c))
                st[f"{k}|at16_median"] = pct(np.median(c))
                st[f"{k}|at16_min"] = pct(min(c))
        for a_, b_ in (("unc", "random"), ("spread", "unc")):
            ka, kb = f"{kind}|{b}|{a_}", f"{kind}|{b}|{b_}"
            if ka in A:
                st[f"{kind}|{b}|{a_}_ahead_of_{b_}_at16"] = int(sum(x > y for x, y in zip(col(ka, r), col(kb, r))))
    for s_ in ("random", "unc"):
        k = f"{kind}|1|{s_}"
        st[f"{k}|at66_mean"] = pct(np.mean(col(k, 60)))
out["stats"] = st
json.dump(out, open("src/widgets/engineering/activeLabData.json", "w"), separators=(",", ":"))
print("wrote src/widgets/engineering/activeLabData.json")
