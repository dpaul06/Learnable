import numpy as np

def sm(z, T):
    e = np.exp((z - z.max()) / T)
    return e / e.sum()

v = np.array([8., 5., 4., 0.])
z = np.array([6., 6., 1., 0.])
for T in [1, 4, 20, 100]:
    p, q = sm(v, T), sm(z, T)
    g = (q - p) / T
    print("T", T)
    print(" grad", g.round(4))
    s = g * T * T
    print(" x T^2", s.round(3))
d = (z - z.mean()) - (v - v.mean())
print("(z-v)/N", (d / 4).round(3))
p, q = sm(v, 4), sm(z, 4)
ce = -(p * np.log(q)).sum()
h = -(p * np.log(p)).sum()
kl = (p * np.log(p / q)).sum()
print("CE - H", (ce - h).round(4))
print("KL", kl.round(4))
