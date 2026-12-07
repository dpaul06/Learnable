"""P8.9: NumPy reference for the widget (datasets, exact noised score, DDIM, Langevin). Run: python3 scripts/p8-9-score-field.py writes tests/data/P8.9-reference.json."""
import numpy as np, json, sys
T = 1000
beta = np.linspace(1e-4, 0.02, T); alpha = 1 - beta
abar = np.concatenate([[1.0], np.cumprod(alpha)])  # abar[t], t = 0..T

def moons():
    th = np.pi * np.arange(12) / 11
    a = np.stack([np.cos(th), np.sin(th)], 1)
    b = np.stack([1 - np.cos(th), 0.5 - np.sin(th)], 1)
    mu = (np.concatenate([a, b]) - np.array([0.5, 0.25])) * 1.2
    return dict(mu=mu, s=0.17, w=np.full(24, 1 / 24), group=np.array([0] * 12 + [1] * 12))

def blobs():
    return dict(mu=np.array([[-1.8, 0.0], [1.8, 0.0]]), s=0.4, w=np.array([0.8, 0.2]), group=np.array([0, 1]))

def score(m, x, t):
    ab = abar[t]
    c = np.sqrt(ab) * m['mu']; v = ab * m['s'] ** 2 + 1 - ab
    d = ((x[:, None, :] - c[None]) ** 2).sum(-1)
    lp = np.log(m['w']) - 0.5 * d / v
    r = np.exp(lp - np.logaddexp.reduce(lp, axis=1, keepdims=True))
    return (r[:, :, None] * (-(x[:, None, :] - c[None]) / v)).sum(1)

def eps_exact(m, x, t): return -np.sqrt(1 - abar[t]) * score(m, x, t)

def taus(S): return np.round(np.linspace(0, T, S + 1)).astype(int)

def ddim(m, xT, S, eta=0.0, rng=None):
    x = xT.copy(); tt = taus(S)
    for i in range(S, 0, -1):
        t, tp = tt[i], tt[i - 1]
        e = eps_exact(m, x, t)
        a, ap = abar[t], abar[tp]
        x0 = (x - np.sqrt(1 - a) * e) / np.sqrt(a)
        sg = eta * np.sqrt((1 - ap) / (1 - a)) * np.sqrt(1 - a / ap)
        x = np.sqrt(ap) * x0 + np.sqrt(1 - ap - sg ** 2) * e
        if sg > 0: x = x + sg * rng.standard_normal(x.shape)
    return x

def langevin(m, x, t, M, eta, rng):
    x = x.copy()
    for _ in range(M): x = x + eta / 2 * score(m, x, t) + np.sqrt(eta) * rng.standard_normal(x.shape)
    return x

def levels(L=20):
    return np.unique(np.round(np.linspace(np.sqrt(T), 0, L) ** 2).astype(int))[::-1]

def annealed(m, x, per, rng, L=20):
    x = x.copy()
    for t in levels(L):
        e = 0.1 * max(1 - abar[t], 0.0025)
        for _ in range(per): x = x + e / 2 * score(m, x, t) + np.sqrt(e) * rng.standard_normal(x.shape)
    return x

def stats(m, x):
    d = ((x[:, None, :] - m['mu'][None]) ** 2).sum(-1)
    k = d.argmin(1)
    near = (np.sqrt(d.min(1)) <= 2 * m['s']).mean()
    shareB = (m['group'][k] == 1).mean()
    return near, shareB

if __name__ == '__main__':
    import os
    pts = np.array([[0.9, 0.9], [-1.5, 0.3], [0.0, 0.0], [2.5, -2.0], [-0.4, 1.1], [1.8, 0.2]])
    out = {'abar': {str(t): float(abar[t]) for t in [1, 10, 100, 250, 500, 1000]}, 'points': pts.tolist(), 'scores': {}, 'eps': {}, 'ddim': {}}
    xT = np.array([[0.5, -1.2], [-1.0, 0.7], [1.5, 1.5], [0.1, 0.0], [-2.0, -1.0], [0.8, 2.2]])
    out['xT'] = xT.tolist()
    for name, m in [('moons', moons()), ('blobs', blobs())]:
        out['scores'][name] = {str(t): score(m, pts, t).tolist() for t in [0, 10, 100, 500, 1000]}
        out['eps'][name] = {str(t): eps_exact(m, pts, t).tolist() for t in [10, 250, 1000]}
        out['ddim'][name] = {str(S): ddim(m, xT, S).tolist() for S in [3, 10, 50]}
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests', 'data', 'P8.9-reference.json')
    json.dump(out, open(path, 'w'), indent=1)
    print('wrote', path)
