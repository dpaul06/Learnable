"""Reference for the P4.3 playground (src/widgets/neural-networks/mlpPlaygroundFns.ts): same made-up data, same seeded start,
full-batch gradient descent on the mean cross-entropy, written with NumPy.
Run: python3 tests/data/P4.3-reference.py > tests/data/P4.3-expected.json   (or with the argument "explore")"""
import json, math, sys
import numpy as np

M = 0xFFFFFFFF


def imul(a, b):
    return ((a & M) * (b & M)) & M


def mulberry32(seed):
    s = [seed & M]

    def rng():
        s[0] = (s[0] + 0x6D2B79F5) & M
        t = s[0]
        t = imul(t ^ (t >> 15), t | 1)
        t = (t ^ ((t + imul(t ^ (t >> 7), t | 61)) & M)) & M
        return ((t ^ (t >> 14)) & M) / 4294967296
    return rng


def gauss(rng):
    u1 = rng() or 1e-12
    u2 = rng()
    return math.sqrt(-2 * math.log(u1)) * math.cos(2 * math.pi * u2)


def make_data(preset):
    rng = mulberry32(7)
    X, y = [], []
    if preset == 'xor':
        for i in range(80):
            q = i // 20   # four blobs of 20 points around (1, 1), (-1, -1) [class 0] and (1, -1), (-1, 1) [class 1]
            cx, cy = [(1, 1), (-1, -1), (1, -1), (-1, 1)][q]
            gx = gauss(rng)
            gy = gauss(rng)
            X.append([cx + 0.35 * gx, cy + 0.35 * gy])
            y.append(0 if q < 2 else 1)
    elif preset == 'circles':
        for i in range(80):
            cls = 1 if i < 40 else 0
            ang = rng() * 2 * math.pi
            r = (0.6 if cls == 1 else 1.4) + 0.1 * gauss(rng)
            X.append([r * math.cos(ang), r * math.sin(ang)])
            y.append(cls)
    elif preset == 'moons':
        for i in range(80):
            cls = 0 if i < 40 else 1
            t = rng() * math.pi
            px = math.cos(t) if cls == 0 else 1 - math.cos(t)
            py = math.sin(t) if cls == 0 else 0.5 - math.sin(t)
            gx = gauss(rng)
            gy = gauss(rng)
            X.append([(px - 0.5) * 1.5 + 0.1 * gx, (py - 0.25) * 1.5 + 0.1 * gy])
            y.append(cls)
    else:
        for i in range(80):
            cls = 0 if i < 40 else 1
            s = 1 if cls == 1 else -1
            gx = gauss(rng)
            gy = gauss(rng)
            X.append([s * 0.9 + 0.3 * gx, s * 0.7 + 0.3 * gy])
            y.append(cls)
    return np.array(X), np.array(y, dtype=float).reshape(-1, 1)


SCALE = 0.8
ARCH = {'one': [2, 2, 1], 'two': [2, 4, 2, 1]}


def init(arch, seed):
    rng = mulberry32(1000 + seed)
    sizes = ARCH[arch]
    Ws, bs = [], []
    for l in range(len(sizes) - 1):
        nin, nout = sizes[l], sizes[l + 1]
        W = np.array([SCALE * gauss(rng) for _ in range(nin * nout)]).reshape(nout, nin)
        Ws.append(W)
        bs.append(np.zeros(nout))
    return Ws, bs


def fwd(Ws, bs, act, X):
    f = {'tanh': np.tanh, 'relu': lambda z: np.maximum(0, z), 'linear': lambda z: z}[act]
    hs = [X]
    for l in range(len(Ws)):
        z = hs[-1] @ Ws[l].T + bs[l]
        hs.append(1 / (1 + np.exp(-z)) if l == len(Ws) - 1 else f(z))
    return hs


def lossacc(Ws, bs, act, X, y):
    p = fwd(Ws, bs, act, X)[-1]
    q = np.clip(p, 1e-12, 1 - 1e-12)
    return float(-np.mean(y * np.log(q) + (1 - y) * np.log(1 - q))), float(np.mean((p > 0.5) == (y > 0.5)))


def dact(act, o):
    if act == 'tanh':
        return 1 - o ** 2
    if act == 'relu':
        return (o > 0) * 1.0
    return 1.0


def step(Ws, bs, act, X, y, eta):
    hs = fwd(Ws, bs, act, X)
    d = (hs[-1] - y) / len(X)
    for l in range(len(Ws) - 1, -1, -1):
        gW = d.T @ hs[l]
        gb = d.sum(0)
        if l > 0:
            d = (d @ Ws[l]) * dact(act, hs[l])
        Ws[l] = Ws[l] - eta * gW
        bs[l] = bs[l] - eta * gb


def run(preset, arch, act, eta, seed, checkpoints):
    X, y = make_data(preset)
    Ws, bs = init(arch, seed)
    out = {}
    last = max(checkpoints)
    for s in range(last + 1):
        if s in checkpoints:
            out[str(s)] = lossacc(Ws, bs, act, X, y)
        if s < last:
            step(Ws, bs, act, X, y, eta)
    return out, Ws


if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'json'
    if mode == 'explore':
        for preset in ['xor', 'circles', 'moons', 'linear']:
            for arch in ['one', 'two']:
                for act in ['tanh', 'relu', 'linear']:
                    row = []
                    for seed in range(1, 7):
                        o, _ = run(preset, arch, act, 0.5, seed, {3000})
                        row.append(round(o['3000'][1], 2))
                    print(preset, arch, act, row)
    else:
        configs = [
            ('xor', 'one', 'tanh', 0.5, 1), ('xor', 'one', 'tanh', 0.5, 3), ('xor', 'one', 'relu', 0.5, 2),
            ('circles', 'two', 'tanh', 0.5, 1), ('moons', 'two', 'tanh', 2, 2), ('linear', 'one', 'linear', 0.1, 4),
            ('circles', 'one', 'tanh', 0.1, 5),
        ]
        res = []
        for preset, arch, act, eta, seed in configs:
            o, Ws = run(preset, arch, act, eta, seed, {0, 1, 5, 20, 100})
            res.append(dict(preset=preset, arch=arch, act=act, lr=eta, seed=seed, checks=o))
        json.dump(res, sys.stdout)
