import numpy as np
relu = lambda z: np.maximum(0, z)
nm = np.linalg.norm
unit = lambda M: M / nm(M, axis=0)
a = 2 * np.pi * np.arange(5) / 5
W = 1.1 * np.array([np.cos(a),
                    np.sin(a)])
fmt = "%.1f  %6.3f  %6.2f  %5d"
print("lam  unexpl  active  found")
for lam in [0.1, 0.3]:
    rng = np.random.default_rng(0)
    on = rng.random((3000, 5)) < 0.1
    x = rng.random((3000, 5)) * on
    h = x @ W.T
    D = unit(rng.normal(size=(2,5)))
    E, b = D.T.copy(), np.zeros(5)
    L = lam / 3000
    for t in range(1500):
        f = relu(h @ E.T + b)
        g = 2 * (f @ D.T - h) / 3000
        k = (g @ D + L) * (f > 0)
        D = unit(D - g.T @ f)
        E -= k.T @ h
        b -= k.sum(0)
    f = relu(h @ E.T + b)
    err = ((h - f @ D.T) ** 2).sum()
    cos = (W / 1.1).T @ D
    found = sum(cos.max(1) > 0.97)
    on = (f > 0).sum(1).mean()
    un = err / (h ** 2).sum()
    row = (lam, un, on, found)
    print(fmt % row)
