"""P4.15 reference: the batch-size widget's training runs, computed with NumPy.

Run:  python3 tests/data/P4.15-reference.py > tests/data/P4.15-expected.json
tests/P4.15.spec.ts runs the widget's TypeScript on the same settings and compares the numbers.
Model: logistic regression, 256 made-up 2-D points, plain mini-batch SGD, shuffled epochs, 20 epochs.
"""
import json
import numpy as np

M32 = 0xFFFFFFFF
N, EPOCHS = 256, 20


def mulberry32(seed):
    a = [seed & M32]

    def nxt():
        a[0] = (a[0] + 0x6D2B79F5) & M32
        t = a[0]
        t = ((t ^ (t >> 15)) * (t | 1)) & M32
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & M32)) & M32
        return ((t ^ (t >> 14)) & M32) / 4294967296

    return nxt


def make_data(seed=7):
    r = mulberry32(seed)
    X = np.zeros((N, 2))
    y = np.zeros(N)
    for i in range(N):
        c = 1 if r() < 0.5 else 0
        u1 = max(r(), 1e-12)
        u2 = r()
        rad = np.sqrt(-2 * np.log(u1))
        n1 = rad * np.cos(2 * np.pi * u2)
        n2 = rad * np.sin(2 * np.pi * u2)
        s = 1 if c else -1
        X[i] = [s * 1.5 + 2 * n1, s * 1.2 + 2 * n2]
        y[i] = c
    return X, y


def full_loss(w, X, y):
    z = X @ w[:2] + w[2]
    return float(np.mean(np.logaddexp(0, z) - y * z))


def checkpoints(steps, dense=2000):
    s = set(range(1, min(steps, dense) + 1))
    if steps > dense:
        for k in range(80):
            s.add(int(np.floor(dense * (steps / dense) ** (k / 79) + 0.5)))
        s.add(steps)
    return sorted(s)


def run(X, y, B, eta, seed=1):
    r = mulberry32(seed)
    w = np.array([-2.0, 2.0, 0.0])
    spe = N // B
    steps = spe * EPOCHS
    ck = checkpoints(steps)
    ci = 0
    t = 0
    bl, cl = [], []
    for _ in range(EPOCHS):
        perm = list(range(N))
        for i in range(N - 1, 0, -1):
            j = int(r() * (i + 1))
            perm[i], perm[j] = perm[j], perm[i]
        for s in range(spe):
            idx = perm[s * B:(s + 1) * B]
            z = X[idx] @ w[:2] + w[2]
            bl.append(float(np.mean(np.logaddexp(0, z) - y[idx] * z)))
            d = 1 / (1 + np.exp(-z)) - y[idx]
            g = np.array([np.mean(d * X[idx, 0]), np.mean(d * X[idx, 1]), np.mean(d)])
            w = w - eta * g
            t += 1
            if ci < len(ck) and ck[ci] == t:
                cl.append(full_loss(w, X, y))
                ci += 1
    return {"B": B, "eta": eta, "steps": steps, "batchHead": bl[:50], "batchTail": bl[-50:], "batchMax": max(bl), "ckSteps": ck, "ckLoss": cl, "final": cl[-1]}


X, y = make_data()
A = np.c_[X, np.ones(N)]
w = np.zeros(3)
for _ in range(60):
    p = 1 / (1 + np.exp(-A @ w))
    g = A.T @ (p - y) / N
    H = (A * (p * (1 - p))[:, None]).T @ A / N
    w -= np.linalg.solve(H, g)
configs = [(1, 0.03), (8, 0.03), (64, 0.03), (256, 0.03), (1, 0.00375), (64, 0.24), (256, 0.96), (128, 4.8), (4, 0.3)]
out = {
    "X0": X[:3].tolist(), "y0": y[:3].tolist(), "sumy": float(y.sum()),
    "optLoss": full_loss(w, X, y), "optW": w.tolist(), "lamMax": float(np.linalg.eigvalsh(H).max()),
    "runs": [run(X, y, B, eta) for B, eta in configs],
}
print(json.dumps(out))
