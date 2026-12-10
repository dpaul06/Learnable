import numpy as np

v = np.array([8., 5., 4., 0.])
for T in [0.5, 1, 2, 4, 20]:
    e = np.exp(v / T - v.max() / T)
    p = e / e.sum()
    h = -(p * np.log(p)).sum()
    print(T, p.round(3), h.round(3))
