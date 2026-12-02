"""Exports the data and the trained network for lesson P4.10 (build an MLP from scratch).

Run from the repository root:  python3 scripts/export-p4-10-digits.py
Needs NumPy and scikit-learn (only to read its bundled 8x8 digits data set).

Writes
  public/data/digits-8x8.txt                            1,797 lines: the digit, then 64 pixels (0-9, a-g = 10-16)
  src/widgets/neural-networks/mlpDigitsModel.json        the trained 64-32-10 network, learning curves, test results
  tests/data/P4.10-expected.json                         NumPy probabilities for the widget test

The training code is the same as the lesson's code cells (He-scaled normal start, seed 0, plain mini-batch SGD).
"""
import json
import numpy as np
from sklearn.datasets import load_digits


def init_params(sizes, seed=0):
    rng = np.random.default_rng(seed)
    params = []
    for d_in, d_out in zip(sizes[:-1], sizes[1:]):
        W = rng.normal(0.0, np.sqrt(2.0 / d_in), (d_out, d_in))
        params.append((W, np.zeros(d_out)))
    return params


def forward(X, params):
    (W1, b1), (W2, b2) = params
    Z1 = X @ W1.T + b1
    H = np.maximum(Z1, 0)
    Z2 = H @ W2.T + b2
    return Z2, (X, Z1, H)


def softmax(Z):
    E = np.exp(Z - Z.max(axis=1, keepdims=True))
    return E / E.sum(axis=1, keepdims=True)


def cross_entropy(Z, y):
    m = Z.max(axis=1, keepdims=True)
    logsum = m[:, 0] + np.log(np.exp(Z - m).sum(axis=1))
    return (logsum - Z[np.arange(len(y)), y]).mean()


def backward(Z2, y, cache, params):
    X, Z1, H = cache
    (W1, b1), (W2, b2) = params
    N = len(y)
    G2 = softmax(Z2)
    G2[np.arange(N), y] -= 1
    G2 /= N
    dW2 = G2.T @ H
    db2 = G2.sum(axis=0)
    G1 = np.where(Z1 > 0, G2 @ W2, 0.0)
    dW1 = G1.T @ X
    db1 = G1.sum(axis=0)
    return [(dW1, db1), (dW2, db2)]


def accuracy(Z, y):
    return float((Z.argmax(axis=1) == y).mean())


d = load_digits()
raw, y = d.data.astype(int), d.target
chars = "0123456789abcdefg"
with open("public/data/digits-8x8.txt", "w") as f:
    for lab, row in zip(y, raw):
        f.write(str(lab) + "".join(chars[v] for v in row) + "\n")

X = raw / 16.0
rng = np.random.default_rng(0)
idx = rng.permutation(len(y))
tr, va, te = idx[:1257], idx[1257:1527], idx[1527:]
Xtr, ytr, Xva, yva, Xte, yte = X[tr], y[tr], X[va], y[va], X[te], y[te]

params = init_params([64, 32, 10], seed=0)
rng2 = np.random.default_rng(1)
hist = []
for ep in range(30):
    order = rng2.permutation(len(tr))
    for s in range(0, len(tr), 32):
        bi = order[s:s + 32]
        Z2, cache = forward(Xtr[bi], params)
        g = backward(Z2, ytr[bi], cache, params)
        params = [(W - 0.5 * dW, b - 0.5 * db) for (W, b), (dW, db) in zip(params, g)]
    Zt, _ = forward(Xtr, params)
    Zv, _ = forward(Xva, params)
    hist.append([cross_entropy(Zt, ytr), cross_entropy(Zv, yva), accuracy(Zt, ytr), accuracy(Zv, yva)])

Zte, _ = forward(Xte, params)
print("unrounded test accuracy", accuracy(Zte, yte))

# Round the weights to 4 decimals for the web page, and measure everything with the rounded weights.
rp = [(np.round(W, 4), np.round(b, 4)) for W, b in params]
Zr, _ = forward(Xte, rp)
test_acc = accuracy(Zr, yte)
print("rounded test accuracy", test_acc, "unrounded predictions equal:", bool((Zr.argmax(1) == Zte.argmax(1)).all()))
conf = np.zeros((10, 10), int)
for t, p in zip(yte, Zr.argmax(1)):
    conf[t, p] += 1

# One test image per digit (the first of each class in the test split) as presets.
presets = []
for k in range(10):
    i = int(te[np.where(yte == k)[0][0]])
    presets.append({"digit": k, "index": i, "pixels": [int(v) for v in raw[i]]})

model = {
    "sizes": [64, 32, 10],
    "W1": rp[0][0].tolist(), "b1": rp[0][1].tolist(),
    "W2": rp[1][0].tolist(), "b2": rp[1][1].tolist(),
    "split": {"train": len(tr), "val": len(va), "test": len(te)},
    "testAccuracy": test_acc, "testCorrect": int(round(test_acc * len(te))),
    "history": [[round(v, 4) for v in h] for h in hist],
    "confusion": conf.tolist(),
    "presets": presets,
}
with open("src/widgets/neural-networks/mlpDigitsModel.json", "w") as f:
    json.dump(model, f, separators=(",", ":"))

# Expected probabilities from NumPy for the widget test: the ten presets plus a few other test images.
extra = [int(i) for i in te[10:16]]
imgs = [p["pixels"] for p in presets] + [[int(v) for v in raw[i]] for i in extra]
Pexp = softmax(forward(np.array(imgs) / 16.0, rp)[0])
with open("tests/data/P4.10-expected.json", "w") as f:
    json.dump({"images": imgs, "probs": np.round(Pexp, 8).tolist()}, f, separators=(",", ":"))
print("done; mean final train/val loss", hist[-1])
