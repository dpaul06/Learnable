import numpy as np

p = np.array([0.5, 0.3, 0.2])
q = np.array([0.2, 0.5, 0.3])
rng = np.random.default_rng(0)
n = 100000
d = rng.choice(3, size=n, p=q)
u = rng.random(n)
ok = u < np.minimum(1, p[d] / q[d])
r = np.maximum(p - q, 0)
r = r / r.sum()
fix = rng.choice(3, size=n, p=r)
out = np.where(ok, d, fix)
f = lambda x: np.bincount(x) / n
print("accept", ok.mean().round(3))
print("draft ", f(d).round(3))
print("output", f(out).round(3))
print("target", p)
