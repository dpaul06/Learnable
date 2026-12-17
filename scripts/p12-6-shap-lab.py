"""P12.6 Explainability: data and reference numbers for the SHAP waterfall widget and the lesson text.

Everything is MADE UP: a loan toy with five features and a hand-written model (no training).
Writes src/widgets/engineering/shapLabData.json (background rows, examples, LIME-style fits)
and tests/data/P12.6-reference.json (exact Shapley values computed here by averaging over all
orderings, independently of the TypeScript code, plus every number quoted in the lesson).
Run with: python3 scripts/p12-6-shap-lab.py
"""
import itertools
import json
import math
import numpy as np

FEATURES = ["income", "debt", "history", "savings", "late"]
MU = [52.0, 30.0, 8.0, 18.0, 0.7]      # centring constants of the toy (late payments: 0.7)
SD = [15.0, 10.0, 4.0, 9.0, 0.85]      # scaling constants (late payments: 0.85)


def f(X, copy=False):
    """Toy chance of repaying a loan, in [0, 1]. Columns: income, debt, history, savings, late[, monthly]."""
    X = np.atleast_2d(np.asarray(X, float))
    inc, debt, hist, sav, late = X[:, 0], X[:, 1], X[:, 2], X[:, 3], X[:, 4]
    ic = (inc - 52.0) / 15.0
    if copy:
        mc = (X[:, 5] - 52.0 / 12.0) / (15.0 / 12.0)
        ic = 0.5 * ic + 0.5 * mc
    dz = (debt - 30.0) / 10.0
    z = (1.0 + 0.9 * ic - 0.8 * dz + 0.5 * (hist - 8.0) / 4.0 + 0.3 * (sav - 18.0) / 9.0
         - 0.7 * late - 0.4 * dz * late)
    return 1.0 / (1.0 + np.exp(-z))


def with_copy(X):
    X = np.atleast_2d(np.asarray(X, float))
    return np.c_[X, X[:, 0] / 12.0]


rng = np.random.default_rng(12)
n = 200
inc = np.clip(np.round(rng.normal(52, 15, n)), 18, 110)
debt = np.clip(np.round(rng.normal(30, 10, n)), 5, 60)
hist = np.clip(np.round(rng.normal(8, 4, n)), 0, 25)
sav = np.clip(np.round(0.35 * inc + rng.normal(0, 6, n)), 0, None)
late = np.clip(rng.poisson(0.7, n), 0, 4)
BG = np.c_[inc, debt, hist, sav, late]
EXAMPLES = [
    {"name": "Maya", "x": [72, 22, 14, 30, 0]},
    {"name": "Tom", "x": [50, 40, 4, 8, 1]},
    {"name": "Lena", "x": [80, 52, 10, 25, 1]},
    {"name": "Omar", "x": [38, 20, 6, 12, 0]},
]
TYPICAL = [52, 30, 8, 18, 0]


def background(kind):
    if kind == "all":
        return BG
    if kind == "low":
        return BG[BG[:, 0] < np.median(BG[:, 0])]
    return np.array([TYPICAL], float)


def shapley(x, B, copy):
    """Exact Shapley values by averaging marginal contributions over all orderings (interventional value function)."""
    x = np.asarray(x, float)
    Bm = with_copy(B) if copy else B
    xm = with_copy(x)[0] if copy else x
    m = Bm.shape[1]

    def v(S):
        Z = Bm.copy()
        for j in S:
            Z[:, j] = xm[j]
        return float(f(Z, copy).mean())

    phi = np.zeros(m)
    perms = list(itertools.permutations(range(m)))
    for p in perms:
        S = []
        for j in p:
            before = v(S)
            S.append(j)
            phi[j] += v(S) - before
    phi /= len(perms)
    return v([]), v(range(m)), phi


ref = {"features": FEATURES, "shap": {}}
for k, e in enumerate(EXAMPLES):
    for kind in ["all", "low", "typical"]:
        for copy in [False, True]:
            base, fx, phi = shapley(e["x"], background(kind), copy)
            assert abs(base + phi.sum() - fx) < 1e-12
            ref["shap"][f"{k}|{kind}|{int(copy)}"] = {"base": base, "fx": fx, "phi": phi.tolist()}
ref["bg_means"] = BG.mean(0).tolist()
ref["bg_medians"] = np.median(BG, 0).tolist()
ref["bg_corr_income_savings"] = float(np.corrcoef(BG[:, 0], BG[:, 3])[0, 1])
ref["bg_mean_f"] = float(f(BG).mean())
ref["bg_low_n"] = int(len(background("low")))
ref["bg_low_income_max"] = float(background("low")[:, 0].max())
ref["fx"] = [float(f(e["x"])[0]) for e in EXAMPLES]
ref["typical_f"] = float(f(TYPICAL)[0])

# ---------------------------------------------------------------- the by-hand house example (3 features, 0/1)
def price(s, g, a):  # thousands of dollars: size (1 = large), garden, age (1 = old)
    return 200 + 30 * s + 20 * g - 10 * a + 10 * s * g

house = {}
players = ["size", "garden", "age"]
x = (1, 1, 1)
house["v"] = {}
for r in range(4):
    for S in itertools.combinations(range(3), r):
        z = [x[j] if j in S else 0 for j in range(3)]
        house["v"][",".join(players[j] for j in S) or "none"] = price(*z)
orders = []
phi = [0.0, 0.0, 0.0]
for p in itertools.permutations(range(3)):
    S, row = [], {}
    for j in p:
        z0 = [x[i] if i in S else 0 for i in range(3)]
        S.append(j)
        z1 = [x[i] if i in S else 0 for i in range(3)]
        row[players[j]] = price(*z1) - price(*z0)
        phi[j] += row[players[j]]
    orders.append({"order": [players[j] for j in p], **row})
house["orders"] = orders
house["phi"] = [q / 6 for q in phi]
house["fx"] = price(*x)
house["base"] = price(0, 0, 0)
ref["house"] = house
# the same example with the background replaced: only size = 1 reference
# (a second reference, a house that already has a garden)
def v_ref(S, ref0):
    z = [x[i] if i in S else ref0[i] for i in range(3)]
    return price(*z)
phi2 = [0.0] * 3
for p in itertools.permutations(range(3)):
    S = []
    for j in p:
        b = v_ref(S, (0, 1, 0))
        S.append(j)
        phi2[j] += v_ref(S, (0, 1, 0)) - b
house["phi_garden_reference"] = [q / 6 for q in phi2]
house["base_garden_reference"] = v_ref([], (0, 1, 0))

# ---------------------------------------------------------------- LIME-style local linear fits
WIDTHS = [0.5, 1.0, 1.7, 4.0]
DRAWS = 5
NS = 100  # perturbed points per fit (the lime package's default is 5000; 100 keeps the sampling noise visible)


def lime_fit(x, copy, draw, width, NS=NS):
    m = 6 if copy else 5
    r = np.random.default_rng(1000 + draw)
    eps = r.normal(size=(NS, m))
    xs = with_copy(x)[0] if copy else np.asarray(x, float)
    mu = np.array(MU + ([52.0 / 12.0] if copy else []))
    sd = np.array(SD + ([15.0 / 12.0] if copy else []))
    Z = xs + eps * sd
    y = f(Z, copy)
    d2 = (eps ** 2).sum(1)
    w = np.exp(-d2 / width ** 2)
    A = np.c_[np.ones(NS), eps]
    sw = np.sqrt(w)
    coef, *_ = np.linalg.lstsq(A * sw[:, None], y * sw, rcond=None)
    pred = A @ coef
    ybar = (w * y).sum() / w.sum()
    r2 = 1 - (w * (y - pred) ** 2).sum() / (w * (y - ybar) ** 2).sum()
    ess = w.sum() ** 2 / (w ** 2).sum()
    return coef[1:], float(r2), float(ess)


lime = {}
for copy in [False, True]:
    for k, e in enumerate(EXAMPLES):
        for wi, wd in enumerate(WIDTHS):
            for dr in range(DRAWS):
                c, r2, ess = lime_fit(e["x"], copy, dr, wd)
                lime[f"{int(copy)}|{k}|{wi}|{dr}"] = {"coef": [round(float(q), 4) for q in c], "r2": round(r2, 3), "ess": round(ess, 1)}

# the true local slope per SD (finite difference) for reference
def slopes(x, copy):
    xs = with_copy(x)[0] if copy else np.asarray(x, float)
    sd = np.array(SD + ([15.0 / 12.0] if copy else []))
    out = []
    for j in range(len(xs)):
        h = 1e-5 * sd[j]
        a, b = xs.copy(), xs.copy()
        a[j] += h; b[j] -= h
        out.append(float((f(a, copy)[0] - f(b, copy)[0]) / (2 * h) * sd[j]))
    return out

ref["slopes_per_sd"] = {f"{int(c)}|{k}": slopes(e["x"], c) for c in [False, True] for k, e in enumerate(EXAMPLES)}
ref["lime"] = lime

# ---------------------------------------------------------------- partial dependence and ICE for debt, model A
grid = [10, 20, 30, 40, 50]
pdp = []
for g in grid:
    Z = BG.copy(); Z[:, 1] = g
    pdp.append(float(f(Z).mean()))
ref["pdp_debt"] = {"grid": grid, "pd": pdp}
ice = {}
for k, e in enumerate(EXAMPLES):
    row = []
    for g in grid:
        z = np.array(e["x"], float); z[1] = g
        row.append(float(f(z)[0]))
    ice[e["name"]] = row
ref["ice_debt"] = ice

# with 2000 points per fit the five draws agree much more closely (spread of the largest-|coefficient| feature)
big = {}
for k in range(4):
    for wi, wd in enumerate(WIDTHS):
        cs = np.array([lime_fit(EXAMPLES[k]["x"], False, d, wd, 2000)[0] for d in range(DRAWS)])
        big[f"{k}|{wi}"] = {"max_range_over_draws": float((cs.max(0) - cs.min(0)).max()),
                           "top": [FEATURES[int(np.argmax(abs(c)))] for c in cs]}
ref["lime_2000"] = big
small = {}
for k in range(4):
    for wi, wd in enumerate(WIDTHS):
        cs = np.array([lime[f"0|{k}|{wi}|{d}"]["coef"] for d in range(DRAWS)])
        small[f"{k}|{wi}"] = {"max_range_over_draws": float((cs.max(0) - cs.min(0)).max()),
                             "top": [FEATURES[int(np.argmax(abs(c)))] for c in cs]}
ref["lime_100"] = small

# ---------------------------------------------------------------- counterfactuals for Tom
tom = np.array(EXAMPLES[1]["x"], float)
cf = {}
for j, nm in [(1, "debt"), (4, "late"), (0, "income")]:
    best = None
    for step in range(0, 80):
        for sgn in ([-1] if nm in ("debt", "late") else [1]):
            z = tom.copy(); z[j] = tom[j] + sgn * step
            if z[j] < 0:
                continue
            if f(z)[0] >= 0.5:
                best = (float(z[j]), float(f(z)[0]), step)
                break
        if best:
            break
    cf[nm] = best
ref["counterfactual_tom"] = cf
ref["tom_fx"] = float(f(tom)[0])


# ---------------------------------------------------------------- numbers for the exercises
lena_ess = [lime[f"0|2|0|{d}"]["ess"] for d in range(DRAWS)]
lena_r2 = {wi: [lime[f"0|2|{wi}|{d}"]["r2"] for d in range(DRAWS)] for wi in (0, 3)}
ref["lena_ess_w05"] = [min(lena_ess), max(lena_ess)]
ref["lena_r2"] = {str(k): [min(v), max(v)] for k, v in lena_r2.items()}
ref["ex_linear"] = {"f": "30a+10b", "x": [1, 1], "ref": [0, 0], "phi": [30.0, 10.0]}
ref["ex_kernel"] = {str(w): [round(math.exp(-d * d / (w * w)), 4) for d in (1.0, 2.0)] for w in (1.0, 2.0)}

# ---------------------------------------------------------------- widget data file
data = {
    "features": FEATURES,
    "units": ["k$ a year", "% of income", "years", "k$", "in 2 years"],
    "mu": MU, "sd": SD,
    "bg": BG.astype(int).tolist(),
    "examples": EXAMPLES,
    "typical": TYPICAL,
    "widths": WIDTHS, "draws": DRAWS, "n_lime_samples": NS,
    "lime": lime,
}
with open("src/widgets/engineering/shapLabData.json", "w") as fh:
    json.dump(data, fh, separators=(",", ":"))
with open("tests/data/P12.6-reference.json", "w") as fh:
    json.dump(ref, fh, indent=1)
print("bg means", np.round(BG.mean(0), 2), "corr inc-sav", round(ref["bg_corr_income_savings"], 3), "mean f", round(ref["bg_mean_f"], 4))
for k, e in enumerate(EXAMPLES):
    for kind in ["all", "low", "typical"]:
        r_ = ref["shap"][f"{k}|{kind}|0"]
        print(e["name"], kind, "base %.3f fx %.3f" % (r_["base"], r_["fx"]), np.round(r_["phi"], 3))
    r_ = ref["shap"][f"{k}|all|1"]
    print(e["name"], "copy", np.round(r_["phi"], 3))
print("house", house["phi"], house["fx"], house["phi_garden_reference"], house["base_garden_reference"])
print("pdp", np.round(pdp, 3)); print("ice", {k: np.round(v, 3).tolist() for k, v in ice.items()})
print("cf", cf, ref["tom_fx"])
print("slopes", {k: np.round(v, 3).tolist() for k, v in ref["slopes_per_sd"].items()})
for kk in (1,2):
  print(kk, {w: ref["lime_100"][f"{kk}|{w}"]["top"] for w in range(4)}, {w: round(ref["lime_100"][f"{kk}|{w}"]["max_range_over_draws"],3) for w in range(4)}, {w: round(ref["lime_2000"][f"{kk}|{w}"]["max_range_over_draws"],3) for w in range(4)}, {w: ref["lime_2000"][f"{kk}|{w}"]["top"] for w in range(4)})
for key in ["0|1|0|%d", "0|1|1|%d", "0|1|2|%d", "0|1|3|%d"]:
    print(key, [ (lime[key % d]["coef"], lime[key % d]["ess"], lime[key % d]["r2"]) for d in range(2)])
