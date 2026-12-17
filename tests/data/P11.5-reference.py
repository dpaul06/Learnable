"""P11.5 reference: NumPy mirror of src/widgets/electives/sslCollapse.ts (same generators, same maths, vectorised).
Writes tests/data/P11.5-reference.json: for each mode and seed 0 to 7, the readouts at steps 0, 10, 100 and 300.
Run: python3 tests/data/P11.5-reference.py"""
import json, math, os
import numpy as np

N, SIGMA, GAMMA, EPS, TAU = 24, np.array([0.2, 0.6]), 1.0, 1e-4, 0.5
CENTRES = np.array([[-1.6, 0.9], [1.6, 0.9], [0.0, -1.8]])
LR = {'pull': 0.1, 'nce': 0.5, 'var': 0.02, 'vicreg': 0.02}
LAM = MU = NU = 1.0
STEPS = (0, 10, 100, 300)

def mulberry32(seed):
    state = [seed & 0xFFFFFFFF]
    def rng():
        state[0] = (state[0] + 0x6D2B79F5) & 0xFFFFFFFF
        t = state[0]
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return rng

def normal(rng):
    u1 = 1 - rng(); u2 = rng()
    return math.sqrt(-2 * math.log(u1)) * math.cos(2 * math.pi * u2)

def setup(seed):
    rng = mulberry32(seed)
    X = np.zeros((N, 2))
    for i in range(N):
        g = i // 8
        a = normal(rng); b = normal(rng)
        X[i] = [CENTRES[g][0] + 0.45 * a, CENTRES[g][1] + 0.45 * b]
    W = np.zeros((2, 2))
    for r in range(2):
        for c in range(2):
            W[r, c] = 0.7 * normal(rng)
    return X, W

def views(X, seed, t):
    rng = mulberry32(seed * 1000003 + 1000 + t)
    xa = np.zeros_like(X); xb = np.zeros_like(X)
    for i in range(N):
        xa[i] = [X[i, 0] + SIGMA[0] * normal(rng), X[i, 1] + SIGMA[1] * normal(rng)]
    for i in range(N):
        xb[i] = [X[i, 0] + SIGMA[0] * normal(rng), X[i, 1] + SIGMA[1] * normal(rng)]
    return xa, xb

def var_cov(Z):
    n, d = Z.shape
    Zc = Z - Z.mean(0)
    C = Zc.T @ Zc / (n - 1)
    S = np.sqrt(np.diag(C) + EPS)
    v = np.mean(np.maximum(0, GAMMA - S))
    gv = -(1 / d) * (GAMMA - S > 0)[None, :] * Zc / ((n - 1) * S[None, :])
    off = C - np.diag(np.diag(C))
    c = np.sum(off ** 2) / d
    gc = (4 / (d * (n - 1))) * Zc @ off
    gc = gc - gc.mean(0)
    return v, c, gv, gc

def loss_grad(mode, Za, Zb):
    n = len(Za)
    if mode == 'pull':
        L = np.mean(np.sum((Za - Zb) ** 2, 1))
        g = 2 * (Za - Zb) / n
        return dict(total=L, inv=L, v=0, c=0, nce=0), g, -g
    if mode == 'nce':
        na = np.linalg.norm(Za, axis=1, keepdims=True) + 1e-9
        nb = np.linalg.norm(Zb, axis=1, keepdims=True) + 1e-9
        Ua, Ub = Za / na, Zb / nb
        S = Ua @ Ub.T / TAU
        def sm(S):
            E = np.exp(S - S.max(1, keepdims=True)); return E / E.sum(1, keepdims=True)
        P1 = sm(S); P2 = sm(S.T)
        L = (np.mean(-np.log(np.diag(P1))) + np.mean(-np.log(np.diag(P2)))) / 2
        I = np.eye(n)
        dS = ((P1 - I) + (P2 - I).T) / (2 * n)
        dUa = dS @ Ub / TAU; dUb = dS.T @ Ua / TAU
        gA = (dUa - np.sum(dUa * Ua, 1, keepdims=True) * Ua) / na
        gB = (dUb - np.sum(dUb * Ub, 1, keepdims=True) * Ub) / nb
        return dict(total=L, inv=0, v=0, c=0, nce=L), gA, gB
    use_cov = mode == 'vicreg'
    inv = np.mean(np.sum((Za - Zb) ** 2, 1))
    vA, cA, gvA, gcA = var_cov(Za); vB, cB, gvB, gcB = var_cov(Zb)
    gA = LAM * 2 * (Za - Zb) / n + MU * gvA + (NU * gcA if use_cov else 0)
    gB = -LAM * 2 * (Za - Zb) / n + MU * gvB + (NU * gcB if use_cov else 0)
    v = vA + vB; c = (cA + cB) if use_cov else 0
    return dict(total=LAM * inv + MU * v + NU * c, inv=inv, v=v, c=c, nce=0), gA, gB

def embed(mode, W, X):
    Z = X @ W.T
    return Z / (np.linalg.norm(Z, axis=1, keepdims=True) + 1e-9) if mode == 'nce' else Z

def stats(Z):
    Zc = Z - Z.mean(0); C = Zc.T @ Zc / (len(Z) - 1)
    ev = np.clip(np.linalg.eigvalsh(C), 1e-12, None); p = ev / ev.sum()
    return dict(sd=np.sqrt(np.diag(C)).tolist(), corr=float(C[0, 1] / math.sqrt(C[0, 0] * C[1, 1])), rank=float(np.exp(-(p * np.log(p)).sum())))

def run(mode, seed):
    X, W = setup(seed); out = {}
    for t in range(max(STEPS) + 1):
        if t in STEPS:
            xa, xb = views(X, seed, t)
            terms, _, _ = loss_grad(mode, xa @ W.T, xb @ W.T)
            out[str(t)] = dict(stats(embed(mode, W, X)), terms={k: float(v) for k, v in terms.items()})
        if t == max(STEPS): break
        xa, xb = views(X, seed, t)
        _, gA, gB = loss_grad(mode, xa @ W.T, xb @ W.T)
        W = W - LR[mode] * (gA.T @ xa + gB.T @ xb)
    return out

if __name__ == '__main__':
    ref = {m: {str(s): run(m, s) for s in range(8)} for m in LR}
    path = os.path.join(os.path.dirname(__file__), 'P11.5-reference.json')
    json.dump(ref, open(path, 'w'), indent=1)
    for m in LR:
        r = ref[m]['0']['300']; print(m, [round(x, 3) for x in r['sd']], round(r['rank'], 3), round(r['corr'], 3), {k: round(v, 3) for k, v in r['terms'].items()})
