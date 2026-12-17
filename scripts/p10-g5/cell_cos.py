import numpy as np
rng = np.random.default_rng(0)
print("   d  mean|cos|  share<0.1")
for d in [2, 10, 100, 768]:
    v = rng.normal(size=(1000, d))
    n = np.linalg.norm(v, axis=1)
    v = v / n[:, None]
    c = np.abs(v[:500] @ v[500:].T)
    small = (c < 0.1).mean()
    print("%4d %9.3f %10.3f" % (
        d, c.mean(), small))
