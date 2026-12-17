"""P12.8: recompute every number of the made-up mini-paper and of the lesson text (prints them; no data is written).
Run: python3 scripts/p12-8-numbers.py   (needs NumPy; SciPy only for the optional cross-check at the end)"""
import numpy as np

runs = {"Plain": [81.8, 80.6, 81.2], "Skip": [82.0, 82.7, 81.3], "GRS": [83.7, 82.1, 82.9]}
T2, T4 = 4.303, 2.776
for k, v in runs.items():
    v = np.array(v); s = v.std(ddof=1); se = s / np.sqrt(3)
    print(k, "mean", v.mean().round(3), "sd", s.round(3), "se", se.round(3), "ci half", (T2 * se).round(3), "sd(ddof0)", v.std().round(3))
for o in ("Plain", "Skip"):
    a, b = np.array(runs["GRS"]), np.array(runs[o])
    d = a.mean() - b.mean(); se = np.sqrt((a.var(ddof=1) + b.var(ddof=1)) / 3)
    print("GRS -", o, "gap", round(d, 3), "se", se.round(3), "interval", (d - T4 * se).round(2), (d + T4 * se).round(2))
print("t/sqrt3", T2 / np.sqrt(3), "ratio ci/sd", T2 / np.sqrt(3))
print("bar heights from 80:", 81.2 - 80, 82.9 - 80, "ratio", (82.9 - 80) / (81.2 - 80), "relative gap", (82.9 - 81.2) / 81.2)
print("params", 330 - 310)
# equation
x = np.array([2.0, 1.0]); u = np.array([0.5, 0.25]); W = np.array([[0.5, -1.0], [1.0, 0.5]])
for lam in (2.0, 0.0, 10.0, -10.0):
    a = lam * (u @ x); g = 1 / (1 + np.exp(-a)); y = x + g * (W @ x)
    print("lam", lam, "u.x", u @ x, "a", a, "gate", round(g, 4), "Wx", W @ x, "y", y.round(4))
# best of six equally good settings
r = np.random.default_rng(1)
m = r.normal(size=(2_000_000, 6)).max(1).mean()
print("E[max of 6 N(0,1)] simulated", m.round(4), " x se 0.462 =", (m * 0.8 / np.sqrt(3)).round(3), " x sd 0.8 =", (m * 0.8).round(3))
print('GRS half-width with 5 seeds, same s:', round(2.776 * 0.8 / np.sqrt(5), 3))
try:
    from scipy import stats
    print("scipy t.975 df2, df4:", stats.t.ppf(.975, 2).round(3), stats.t.ppf(.975, 4).round(3))
    for o in ("Plain", "Skip"):
        w = stats.ttest_ind(runs["GRS"], runs[o], equal_var=False); print("welch p vs", o, round(w.pvalue, 3))
except Exception as e:
    print("no scipy", e)
