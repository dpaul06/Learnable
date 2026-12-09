"""P10.D6: the numbers of Cell 1 (regressional Goodhart), Cell 2 (invented Gao-style curve), the Code tab
(best of n with a noisy proxy), the ensemble example and the exercises. NumPy only.
Run from the repository root: python3 scripts/p10-d6-cells.py
The lesson prints these outputs; the Playwright spec tests/P10.D6.spec.ts checks the text against them."""
import math
import numpy as np

print("--- Cell 1 ---")
rng = np.random.default_rng(0)
n = 200000
true = rng.normal(0, 1, n)
sigma = 1.0
proxy = true + rng.normal(0, sigma, n)
print("top%  proxy  true ratio")
for top in [50, 10, 1]:
    k = int(n * top / 100)
    idx = np.argsort(proxy)[-k:]
    p = proxy[idx].mean()
    t = true[idx].mean()
    r = (top, p, t, t / p)
    print("%3d%7.2f%6.2f%6.2f" % r)
print("theory", 1 / (1 + sigma**2))

# Try it 2: sigma = 0.5
rng = np.random.default_rng(0)
true = rng.normal(0, 1, n)
proxy = true + rng.normal(0, 0.5, n)
k = int(n * 0.5)
idx = np.argsort(proxy)[-k:]
print("sigma 0.5, top 50%: ratio", round(true[idx].mean() / proxy[idx].mean(), 2), "theory", 1 / (1 + 0.25))

print("--- Cell 2 (invented coefficients) ---")
alpha, beta, slope = 1.0, 0.3, 1.5
nn = 4.0 ** np.arange(11)
kl = np.log(nn) - (nn - 1) / nn
d = np.sqrt(kl)
gold = d * (alpha - beta * d)
print("      n    KL proxy  gold")
prox = slope * d
for row in zip(nn, kl, prox, gold):
    print("%7d%6.2f%6.2f%6.2f" % row)
print("peak KL", round((alpha / (2 * beta)) ** 2, 2), "value", round(alpha**2 / (4 * beta), 3), "zero at d", round(alpha / beta, 2), "KL", round((alpha / beta) ** 2, 1))
g = d * (1.0 - 0.1 * d)
print("beta 0.1 gold column:", np.round(g, 2), "peak KL", (1.0 / (2 * 0.1)) ** 2)

print("--- Code tab ---")
rng = np.random.default_rng(1)
trials = 20000
r = np.arange(trials)
print("  n  proxy  true")
for m in [1, 4, 16, 64, 256]:
    s = (trials, m)
    t = rng.normal(0, 1, s)
    e = rng.normal(0, 1, s)
    p = t + e
    i = p.argmax(axis=1)
    print("%3d%7.2f%6.2f" % (m, p[r, i].mean(), t[r, i].mean()))

print("--- Exercises, boxes ---")
print("ex1", 4.0 * 1 / (1 + 3))
m = 1000
klm = math.log(m) - (m - 1) / m
dm = math.sqrt(klm)
print("ex2 KL", round(klm, 3), "d", round(dm, 3), "gold", round(dm * (1 - 0.3 * dm), 3), "KL_bon(60000)", round(math.log(60000) - 59999 / 60000, 2))
print("ex3 threshold 5/12 =", round(5 / 12, 4))
rr = np.array([0.9, 0.8, -0.5])
mean = rr.mean()
var = ((rr - mean) ** 2).mean()
print("ensemble: mean", round(mean, 3), "min", rr.min(), "var", round(var, 3), "UWO(0.5)", round(mean - 0.5 * var, 3))
print("regressional example B true 0.5 proxy", 0.5 + 1.2)
