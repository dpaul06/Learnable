"""P10.G5: simulation of the antipodal-pair vs drop-one cost (two equal features, one dimension) and the cosine statistics."""
import numpy as np
def sim(S, N=2_000_000):
    g = np.random.default_rng(1)
    x = g.random((N, 2)) * (g.random((N, 2)) >= S)
    h = x[:, 0] - x[:, 1]
    anti = ((x[:, 0] - np.maximum(h, 0)) ** 2 + (x[:, 1] - np.maximum(-h, 0)) ** 2).mean()
    drop = ((x[:, 1] - x[:, 1].mean()) ** 2).mean()
    return anti, drop
for S in [0, 0.3, 3 / 7, 0.6, 0.9]:
    a, d = sim(S); p = 1 - S
    print(round(S, 3), 'anti', round(a, 5), round(p * p / 3, 5), 'drop', round(d, 5), round(p / 3 - p * p / 4, 5))
for S in [0.5, 0.8, 0.9, 0.95]:
    p = 1 - S; print('P(>=2 of 5 on)', S, round(1 - S ** 5 - 5 * p * S ** 4, 4))
