"""P4.22 reference: the eight training runs behind the loss-curve gallery.

Usage: python3 tests/data/P4.22-reference.py [out.json]
Writes tests/data/P4.22-expected.json by default. The block between the two
"shared" markers is copied word for word into the lesson's code cell (the test
checks that); the widget's fixture src/widgets/neural-networks/lossCurves.json
must equal the output of this script.
"""
import json
import sys

# --- shared: begin
import numpy as np

def make_data(n, seed, noise=0.0, rule="xor"):
    r = np.random.default_rng(seed)
    X = r.standard_normal((n, 10))
    s = X[:, 0] * X[:, 1] if rule == "xor" else X[:, 0] + X[:, 1]
    y = (s > 0).astype(int)        # "xor": x1, x2 same sign; "sum": x1 + x2 > 0
    flip = r.random(n) < noise     # flip some labels
    return X, np.where(flip, 1 - y, y)

def softmax(Z):
    E = np.exp(Z - Z.max(axis=1, keepdims=True))
    return E / E.sum(axis=1, keepdims=True)

def ce(P, y):
    return -np.log(P[np.arange(len(y)), y] + 1e-12).mean()

def train(Xtr, ytr, Xva, yva, H=32, lr=0.1, steps=400, B=None,
          init=1.0, drop=0.0, seed=0, every=5):
    """One hidden ReLU layer of H units (H=0: no hidden layer).
    Returns the training and validation loss every "every" steps."""
    r = np.random.default_rng(seed)
    d = Xtr.shape[1]
    if H:
        W1 = r.standard_normal((H, d)) * np.sqrt(2 / d) * init
        W2 = r.standard_normal((2, H)) * np.sqrt(1 / H) * 0.1 * init
    else:
        W2 = r.standard_normal((2, d)) * np.sqrt(1 / d) * 0.1 * init
    b1, b2 = np.zeros(H), np.zeros(2)
    tr, va = [], []
    for t in range(steps + 1):
        idx = np.arange(len(ytr)) if B is None else r.choice(len(ytr), B, replace=False)
        X, y = Xtr[idx], ytr[idx]
        if H:
            Z1 = X @ W1.T + b1
            mask = (r.random(Z1.shape) > drop) / (1 - drop) if drop else 1.0
            A = np.maximum(Z1, 0) * mask
        else:
            A = X
        P = softmax(A @ W2.T + b2)
        if t % every == 0:
            tr.append(ce(P, y))
            Hv = np.maximum(Xva @ W1.T + b1, 0) if H else Xva
            va.append(ce(softmax(Hv @ W2.T + b2), yva))
        G = P.copy()
        G[np.arange(len(y)), y] -= 1
        G /= len(y)
        if H:
            G1 = (G @ W2) * (Z1 > 0) * mask
            W1, b1 = W1 - lr * (G1.T @ X), b1 - lr * G1.sum(axis=0)
        W2, b2 = W2 - lr * (G.T @ A), b2 - lr * G.sum(axis=0)
    return np.round(tr, 3), np.round(va, 3)

def gallery():
    Xa, ya = make_data(1000, 1)                    # 1000 training examples
    Xv, yv = make_data(500, 99)                    # 500 validation examples
    Xs, ys = make_data(100, 2, 0.2, "sum")         # 100 examples, 20% wrong labels
    Xsv, ysv = make_data(500, 98, 0.2, "sum")
    return {
        "healthy":  train(Xa, ya, Xv, yv, lr=0.3),
        "low_lr":   train(Xa, ya, Xv, yv, lr=0.003),
        "high_lr":  train(Xa, ya, Xv, yv, lr=10),
        "overfit":  train(Xs, ys, Xsv, ysv, H=64, lr=0.05),
        "underfit": train(Xa, ya, Xv, yv, H=0, lr=0.5),
        "dropout":  train(Xa, ya, Xv, yv, lr=0.3, drop=0.5),
        "plateau":  train(Xa, ya, Xv, yv, lr=0.3, init=0.01),
        "noisy":    train(Xa, ya, Xv, yv, lr=0.1, B=8),
    }
# --- shared: end

if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else "tests/data/P4.22-expected.json"
    curves = {k: {"train": tr.tolist(), "val": va.tolist()} for k, (tr, va) in gallery().items()}
    with open(out, "w") as f:
        json.dump({"every": 5, "steps": 400, "curves": curves}, f, separators=(",", ":"))
    for k, c in curves.items():
        print(k, c["train"][0], c["train"][-1], c["val"][0], c["val"][-1], "max", max(c["train"]), max(c["val"]), "min val", min(c["val"]))
