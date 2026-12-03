"""Numbers and widget data for lesson P5.17 (adversarial examples and robustness).

Run from the repository root:  python3 scripts/p5-17-adversarial.py
Needs only NumPy. It rebuilds the P4.10 digits network (same data split, same seeds, same plain SGD), rounds the
weights to 4 decimals like src/widgets/neural-networks/mlpDigitsModel.json, checks that they agree, attacks the network
on the 270 test images and writes src/widgets/vision/adversarialDigits.json and tests/data/P5.17-expected.json.
Pixels are floats in 0-1 (ink count 0-16 divided by 16); every perturbed image is clipped back into 0-1.
"""
import json
import numpy as np

# ---------- data and the P4.10 network (same code as scripts/export-p4-10-digits.py) ----------
chars = "0123456789abcdefg"
lines = open("public/data/digits-8x8.txt").read().split()
y = np.array([int(s[0]) for s in lines])
raw = np.array([[chars.index(c) for c in s[1:]] for s in lines])
X = raw / 16.0
rng = np.random.default_rng(0)
idx = rng.permutation(len(y))
tr, va, te = idx[:1257], idx[1257:1527], idx[1527:]
Xtr, ytr, Xte, yte = X[tr], y[tr], X[te], y[te]


def softmax(Z):
    E = np.exp(Z - Z.max(axis=1, keepdims=True))
    return E / E.sum(axis=1, keepdims=True)


def forward(X, p):
    W1, b1, W2, b2 = p
    Z1 = X @ W1.T + b1
    H = np.maximum(Z1, 0)
    return H @ W2.T + b2, (Z1, H)


def train():
    r = np.random.default_rng(0)
    W1 = r.normal(0, np.sqrt(2 / 64), (32, 64)); b1 = np.zeros(32)
    W2 = r.normal(0, np.sqrt(2 / 32), (10, 32)); b2 = np.zeros(10)
    p = [W1, b1, W2, b2]
    r2 = np.random.default_rng(1)
    for ep in range(30):
        order = r2.permutation(len(Xtr))
        for s in range(0, len(Xtr), 32):
            bi = order[s:s + 32]
            xb, yb = Xtr[bi], ytr[bi]
            Z2, (Z1, H) = forward(xb, p)
            G2 = softmax(Z2); G2[np.arange(len(bi)), yb] -= 1; G2 /= len(bi)
            G1 = np.where(Z1 > 0, G2 @ p[2], 0.0)
            p = [p[0] - 0.5 * (G1.T @ xb), p[1] - 0.5 * G1.sum(0), p[2] - 0.5 * (G2.T @ H), p[3] - 0.5 * G2.sum(0)]
    return p


p = [np.round(a, 4) for a in train()]
ref = json.load(open("src/widgets/neural-networks/mlpDigitsModel.json"))
for a, k in zip(p, ["W1", "b1", "W2", "b2"]):
    print(k, "max difference to the P4.10 JSON", np.abs(a - np.array(ref[k])).max())


def input_grad(x, label, p):
    """Gradient of the cross-entropy loss for one image with respect to its 64 pixels."""
    W1, b1, W2, b2 = p
    Z2, (Z1, H) = forward(x[None], p)
    G2 = softmax(Z2)[0]; G2[label] -= 1
    G1 = np.where(Z1[0] > 0, G2 @ W2, 0.0)
    return G1 @ W1


def fgsm(x, label, eps, p):
    return np.clip(x + eps * np.sign(input_grad(x, label, p)), 0, 1)


def pred(x, p):
    return int(forward(x[None], p)[0].argmax())


def pgd(x, label, eps, p, steps=10, rand=None):
    alpha = 2.5 * eps / steps
    z = x.copy() if rand is None else np.clip(x + rand.uniform(-eps, eps, x.shape), 0, 1)
    for _ in range(steps):
        z = z + alpha * np.sign(input_grad(z, label, p))
        z = np.clip(np.clip(z, x - eps, x + eps), 0, 1)
    return z


Zte, _ = forward(Xte, p)
ok = np.where(Zte.argmax(1) == yte)[0]
print("test accuracy", len(ok), "/", len(yte))
out = {"testCorrect": int(len(ok)), "testN": int(len(yte))}

epss = [0.05, 0.1, 0.15, 0.2, 0.3]
noise = np.random.default_rng(123)   # same draws as the in-browser cell: (264, 20, 64) signs per epsilon
start = np.random.default_rng(7)     # PGD random starts, epsilons 0.05, 0.1, 0.15, 0.2 in this order
tab = []
for e in epss:
    f = np.mean([pred(fgsm(Xte[i], yte[i], e, p), p) != yte[i] for i in ok])
    signs = noise.choice([-1.0, 1.0], (len(ok), 20, 64))
    rand = np.clip(Xte[ok][:, None, :] + e * signs, 0, 1)
    rr = (forward(rand, p)[0].argmax(axis=-1) != yte[ok][:, None]).mean()
    pg = None
    if e < 0.25:
        pg = np.mean([pred(pgd(Xte[i], yte[i], e, p, 10, start), p) != yte[i] for i in ok])
    tab.append({"eps": e, "fgsm": round(float(f), 4), "random": round(float(rr), 4), "pgd": None if pg is None else round(float(pg), 4)})
    print(e, "FGSM", round(f, 4), "random", round(rr, 4), "PGD10", pg)
out["table"] = tab

# smallest FGSM eps on a 0.005 grid that flips the prediction
grid = np.round(np.arange(0.005, 0.6001, 0.005), 3)
minflip = {}
for i in ok:
    g = np.sign(input_grad(Xte[i], yte[i], p))
    for e in grid:
        if pred(np.clip(Xte[i] + e * g, 0, 1), p) != yte[i]:
            minflip[int(i)] = float(e)
            break
mf = np.array([minflip.get(int(i), np.nan) for i in ok])
print("never flipped up to 0.6:", int(np.isnan(mf).sum()), "median", np.nanmedian(mf),
      "quartiles", np.nanpercentile(mf, [25, 75]))
out["minFlipMedian"] = float(np.nanmedian(mf))
out["minFlipNever"] = int(np.isnan(mf).sum())

# widget images: first 3 correctly classified test images of each digit
imgs = []
for k in range(10):
    c = [i for i in ok if yte[i] == k][:3]
    for i in c:
        imgs.append({"digit": k, "test": int(i), "pixels": "".join(chars[v] for v in raw[te[i]]),
                     "minFlip": minflip.get(int(i))})
out["images"] = imgs
json.dump(out, open("src/widgets/vision/adversarialDigits.json", "w"), separators=(",", ":"))

# expected values for the widget test: FGSM probabilities at eps 0.1
exp = []
for im in imgs[:3] + imgs[10:12]:
    x = np.array([chars.index(c) for c in im["pixels"]]) / 16.0
    xa = fgsm(x, im["digit"], 0.1, p)
    exp.append({"pixels": im["pixels"], "digit": im["digit"], "test": im["test"], "eps": 0.1,
                "probsClean": np.round(softmax(forward(x[None], p)[0])[0], 6).tolist(),
                "probsAdv": np.round(softmax(forward(xa[None], p)[0])[0], 6).tolist()})
json.dump(exp, open("tests/data/P5.17-expected.json", "w"), separators=(",", ":"))
