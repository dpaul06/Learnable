"""Trains the small CNN of lesson P5.8 (what do CNNs learn?) and exports what the lesson's widget needs.

Run from the repository root:  python3 scripts/p5-8-what-cnns-learn.py
Needs NumPy, SciPy and PyTorch (written with PyTorch 2.9.1, CPU only, about one minute).

The data set is made by code (no photos): a 16x16 grey picture holds one 7x7 shape (a plus, a cross, a ring or a
filled square) at a random place, a dim 2x2 distractor blob that never touches it, and Gaussian noise.
The label is the shape. The distractor says nothing about the label, so an explanation that is faithful to the
model should put little weight on it.

Writes
  src/widgets/vision/whatCnnsLearnData.json   kernels, 8 test pictures with feature maps, saliency, Grad-CAM, occlusion
                                              (trained and random weights), optimised pictures; all arrays are base64 uint8
  tests/data/P5.8-expected.json               float numbers for the widget test (Grad-CAM, upsampling, hand example)
  and prints every number the lesson quotes.
"""
import base64
import json
import os
import sys

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from scipy.stats import spearmanr

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
S = 16                      # picture side
NAMES = ["plus", "cross", "ring", "square"]
NOISE = 0.25                # standard deviation of the pixel noise (values are in 0-1 before clipping)


# ---------------------------------------------------------------- data
def shape_mask(k):
    m = np.zeros((7, 7))
    if k == 0:                                   # plus
        m[3, :] = 1
        m[:, 3] = 1
    elif k == 1:                                 # cross (two diagonals)
        for i in range(7):
            m[i, i] = 1
            m[i, 6 - i] = 1
    elif k == 2:                                 # ring (outline of a square)
        m[0, :] = 1
        m[6, :] = 1
        m[:, 0] = 1
        m[:, 6] = 1
    else:                                        # filled square
        m[1:6, 1:6] = 1
    return m


def make(n, seed):
    """pictures (n, 1, 16, 16) float32 in [0, 1], labels, shape boxes (r0, c0, r1, c1), distractor boxes"""
    rng = np.random.default_rng(seed)
    X = np.zeros((n, 1, S, S), np.float32)
    y = rng.integers(0, 4, n)
    box = np.zeros((n, 4), int)
    dis = np.zeros((n, 4), int)
    for i in range(n):
        r, c = rng.integers(0, S - 7 + 1, 2)
        img = np.zeros((S, S))
        img[r:r + 7, c:c + 7] = shape_mask(y[i]) * rng.uniform(0.7, 1.0)
        while True:                              # a 2x2 blob that does not overlap the shape's box
            dr, dc = rng.integers(0, S - 1, 2)
            if dr + 2 <= r or dr >= r + 7 or dc + 2 <= c or dc >= c + 7:
                break
        img[dr:dr + 2, dc:dc + 2] = np.maximum(img[dr:dr + 2, dc:dc + 2], 0.5)
        img += rng.normal(0, NOISE, (S, S))
        X[i, 0] = np.clip(img, 0, 1)
        box[i] = (r, c, r + 7, c + 7)
        dis[i] = (dr, dc, dr + 2, dc + 2)
    return X, y, box, dis


# ---------------------------------------------------------------- model
class Net(nn.Module):
    """conv 5x5 (8 maps) -> conv 3x3 stride 2 (16) -> conv 3x3 stride 2 (32) -> global average -> linear (4)"""

    def __init__(self):
        super().__init__()
        self.c1 = nn.Conv2d(1, 8, 5, padding=2)
        self.c2 = nn.Conv2d(8, 16, 3, stride=2, padding=1)
        self.c3 = nn.Conv2d(16, 32, 3, stride=2, padding=1)
        self.fc = nn.Linear(32, 4)

    def forward(self, x, maps=False):
        a1 = F.relu(self.c1(x))                  # (N, 8, 16, 16)
        a2 = F.relu(self.c2(a1))                 # (N, 16, 8, 8)
        a3 = F.relu(self.c3(a2))                 # (N, 32, 4, 4)
        out = self.fc(a3.mean(dim=(2, 3)))       # (N, 4) class scores
        return (out, a1, a2, a3) if maps else out


def train(seed=0, epochs=15):
    Xtr, ytr, _, _ = make(4000, 0)
    torch.manual_seed(seed)
    net = Net()
    opt = torch.optim.Adam(net.parameters(), 1e-2)
    X, y = torch.tensor(Xtr), torch.tensor(ytr)
    for _ in range(epochs):
        perm = torch.randperm(len(X))
        for i in range(0, len(X), 64):
            idx = perm[i:i + 64]
            loss = F.cross_entropy(net(X[idx]), y[idx])
            opt.zero_grad()
            loss.backward()
            opt.step()
    return net.eval()


# ---------------------------------------------------------------- explanations
def saliency(net, x, cls):
    """|d score_cls / d pixel|, x is (N, 1, 16, 16), cls is (N,) -> (N, 16, 16)"""
    x = x.clone().requires_grad_(True)
    net(x)[torch.arange(len(x)), cls].sum().backward()
    return x.grad[:, 0].abs()


def gradcam(net, x, cls):
    """returns Grad-CAM at the last conv layer before ReLU upsampling: cam (N,4,4), upsampled (N,16,16), alpha (N,32), maps a3"""
    out, a1, a2, a3 = net(x, maps=True)
    a3.retain_grad()
    net.fc(a3.mean(dim=(2, 3)))[torch.arange(len(x)), cls].sum().backward()
    alpha = a3.grad.mean(dim=(2, 3))                         # (N, 32): global average of the gradients
    cam = F.relu((alpha[:, :, None, None] * a3).sum(1))      # (N, 4, 4)
    up = F.interpolate(cam[:, None], size=S, mode="bilinear", align_corners=False)[:, 0]
    return cam.detach(), up.detach(), alpha.detach(), a3.detach()


def occlusion(net, x, cls, size=3):
    """drop in the class probability when a size x size square is set to 0; one value per position (N, 14, 14)"""
    n = len(x)
    with torch.no_grad():
        p0 = F.softmax(net(x), 1)[torch.arange(n), cls]
        m = S - size + 1
        out = torch.zeros(n, m, m)
        for r in range(m):
            for c in range(m):
                xo = x.clone()
                xo[:, :, r:r + size, c:c + size] = 0
                out[:, r, c] = p0 - F.softmax(net(xo), 1)[torch.arange(n), cls]
    return out


def share(maps, boxes):
    """fraction of the (non-negative) map's total that lies inside each picture's box"""
    f = []
    for m, (r0, c0, r1, c1) in zip(maps, boxes):
        f.append(m[r0:r1, c0:c1].sum() / max(m.sum(), 1e-12))
    return float(np.mean(f))


def spearman(a, b):
    """Spearman rank correlation with tied values given their average rank; nan if either map is constant"""
    a, b = a.ravel(), b.ravel()
    if a.max() == a.min() or b.max() == b.min():
        return float("nan")
    return float(spearmanr(a, b)[0])


def optimise(net, cls, steps=400, lam=0.02, seed=0):
    """gradient ascent on the pixels: raise the class score above the best other class score, keep the picture
    small (L2 penalty), pixels clamped to 0-1"""
    g = torch.Generator().manual_seed(seed)
    x = (0.05 * torch.randn(1, 1, S, S, generator=g)).clamp(0, 1).requires_grad_(True)
    opt = torch.optim.Adam([x], 0.05)
    for _ in range(steps):
        logits = net(x)[0]
        others = torch.cat([logits[:cls], logits[cls + 1:]])
        score = logits[cls] - others.max() - lam * (x ** 2).sum()
        opt.zero_grad()
        (-score).backward()
        opt.step()
        with torch.no_grad():
            x.clamp_(0, 1)
    return x.detach()[0, 0]


# ---------------------------------------------------------------- export helpers
def b64(a):
    return base64.b64encode(np.asarray(a, np.uint8).tobytes()).decode()


def q_unit(a):
    """non-negative array -> (uint8 scaled by its own maximum, maximum)"""
    a = np.asarray(a, np.float64)
    m = float(a.max())
    if m <= 0:
        return np.zeros(a.shape, np.uint8), 0.0
    return np.round(a / m * 255).astype(np.uint8), m


def main():
    torch.set_num_threads(4)
    net = train()
    Xte, yte, bte, dte = make(1000, 1)
    X = torch.tensor(Xte)
    X = torch.round(X * 255) / 255                           # the exported pictures are 8-bit; use the same ones here
    Xte = X.numpy()
    with torch.no_grad():
        logits = net(X)
    pred = logits.argmax(1).numpy()
    acc = float((pred == yte).mean())
    print("params", sum(p.numel() for p in net.parameters()), "test accuracy", acc,
          "errors", int((pred != yte).sum()), "per class", [round(float((pred[yte == k] == k).mean()), 3) for k in range(4)])

    top_logit = logits.max(1).values
    print("predicted-class score on the test pictures: mean %.1f, largest %.1f" % (top_logit.mean(), top_logit.max()))

    # random network (same architecture, new random weights)
    torch.manual_seed(123)
    rnd = Net().eval()
    with torch.no_grad():
        pr = rnd(X).argmax(1).numpy()
    print("random-weights accuracy", float((pr == yte).mean()), "predicts", np.bincount(pr, minlength=4).tolist())

    cls = torch.tensor(pred)
    sal = saliency(net, X, cls).numpy()
    cam, up, alpha, a3 = gradcam(net, X, cls)
    up = up.numpy()
    sal_r = saliency(rnd, X, cls).numpy()
    cam_r, up_r, _, _ = gradcam(rnd, X, cls)
    up_r = up_r.numpy()
    box_area = float(np.mean([(b[2] - b[0]) * (b[3] - b[1]) for b in bte]) / (S * S))
    dis_area = float(np.mean([(b[2] - b[0]) * (b[3] - b[1]) for b in dte]) / (S * S))
    print("area share: shape box %.3f, distractor %.4f" % (box_area, dis_area))
    print("saliency share in shape box %.3f, in distractor %.3f" % (share(sal, bte), share(sal, dte)))
    print("grad-cam share in shape box %.3f, in distractor %.3f" % (share(up, bte), share(up, dte)))
    print("RANDOM weights: saliency in box %.3f, distractor %.3f; grad-cam in box %.3f, distractor %.3f" %
          (share(sal_r, bte), share(sal_r, dte), share(up_r, bte), share(up_r, dte)))
    print("random weights: pictures whose Grad-CAM is all zero:", int((up_r.reshape(1000, -1).sum(1) == 0).sum()))
    sp_sal = np.array([spearman(sal[i], sal_r[i]) for i in range(1000)])
    sp_cam = np.array([spearman(up[i], up_r[i]) for i in range(1000)])
    print("Spearman (ties averaged) trained vs random: saliency %.3f over %d pictures, grad-cam %.3f over %d pictures (rest undefined: constant map)" %
          (np.nanmean(sp_sal), int((~np.isnan(sp_sal)).sum()), np.nanmean(sp_cam), int((~np.isnan(sp_cam)).sum())))
    print("exact shares: saliency box %.4f, grad-cam box %.4f" % (share(sal, bte), share(up, bte)))
    bright = X[:, 0].numpy()
    print("baseline: raw pixel brightness inside the box %.4f, on the blob %.4f" % (share(bright, bte), share(bright, dte)))
    # randomise only the last (linear) layer
    half = Net().eval()
    half.load_state_dict(net.state_dict())
    torch.manual_seed(7)
    with torch.no_grad():
        half.fc.weight.copy_(torch.randn_like(half.fc.weight) * 0.3)
        half.fc.bias.zero_()
    sal_h = saliency(half, X, cls).numpy()
    print("Spearman trained vs only-last-layer-random: saliency %.3f" % np.nanmean([spearman(sal[i], sal_h[i]) for i in range(1000)]))

    # occlusion on all test pictures (trained net): drop when the 7x7 shape box / the 2x2 blob is blanked
    with torch.no_grad():
        p0 = F.softmax(net(X), 1)[torch.arange(1000), cls]
        xs, xd = X.clone(), X.clone()
        for i in range(1000):
            r0, c0, r1, c1 = bte[i]
            xs[i, :, r0:r1, c0:c1] = 0
            r0, c0, r1, c1 = dte[i]
            xd[i, :, r0:r1, c0:c1] = 0
        ps = F.softmax(net(xs), 1)[torch.arange(1000), cls]
        pd = F.softmax(net(xd), 1)[torch.arange(1000), cls]
    print("mean predicted-class probability: %.3f; shape blanked %.3f; blob blanked %.3f" % (p0.mean(), ps.mean(), pd.mean()))
    print("shape blanked: pictures whose predicted class changes %.3f, blob blanked %.3f" %
          (float((net(xs).argmax(1) != cls).float().mean()), float((net(xd).argmax(1) != cls).float().mean())))

    # ---- how the feature maps behave
    m3 = a3m_all = net(X, maps=True)[3].detach()
    means = np.stack([m3[torch.tensor(yte == k)].mean(dim=(0, 2, 3)).numpy() for k in range(4)])   # (4 classes, 32 maps)
    for c in range(32):
        r = means[:, c]
        if r.max() > 0.3 and np.sort(r)[-2] < 0.35 * r.max():
            print("layer-3 map %d (1-based) mean activation per class %s" % (c + 1, np.round(r, 2).tolist()))
    a1_, a2_ = net(X, maps=True)[1].detach(), net(X, maps=True)[2].detach()
    print("maps that are 0 on all 1000 test pictures: layer 1 %d of 8, layer 2 %d of 16, layer 3 %d of 32" %
          (int((a1_.amax(dim=(0, 2, 3)) == 0).sum()), int((a2_.amax(dim=(0, 2, 3)) == 0).sum()), int((m3.amax(dim=(0, 2, 3)) == 0).sum())))
    print("share of zero values: layer 1 %.2f, layer 2 %.2f, layer 3 %.2f" % tuple(float((a == 0).float().mean()) for a in (a1_, a2_, m3)))

    # ---- first-layer kernels
    k1 = net.c1.weight.detach().numpy()[:, 0]            # (8, 5, 5)
    b1 = net.c1.bias.detach().numpy()
    print("first-layer kernel sums", np.round(k1.sum((1, 2)), 2).tolist(), "biases", np.round(b1, 2).tolist())
    print("kernel max |w|", float(np.abs(k1).max()))

    # ---- pick eight pictures: two correct per class (one correct cross and one mistake for the cross class)
    wrong = [i for i in range(1000) if pred[i] != yte[i]]
    chosen = []
    for k in range(4):
        idx = [i for i in range(1000) if yte[i] == k and pred[i] == k][:2]
        if k == 1:
            idx = idx[:1] + wrong[:1]
        chosen += idx
    print("misclassified test indices", wrong, [(NAMES[yte[i]], NAMES[pred[i]]) for i in wrong])
    print("chosen", chosen)

    inputs = []
    exp = {}
    with torch.no_grad():
        out, a1, a2, a3m = net(X, maps=True)
        outr, a1r, a2r, a3r = rnd(X, maps=True)
        prob = F.softmax(out, 1).numpy()
        prob_r = F.softmax(outr, 1).numpy()
    for i in chosen:
        xi = X[i:i + 1]
        item = {"cls": int(yte[i]), "pred": int(pred[i]), "probs": [round(float(p), 4) for p in prob[i]],
                "probsRandom": [round(float(p), 4) for p in prob_r[i]],
                "box": [int(v) for v in bte[i]], "dis": [int(v) for v in dte[i]],
                "img": b64(np.round(Xte[i, 0] * 255))}
        for name, a in (("l1", a1), ("l2", a2), ("l3", a3m)):
            arr = a[i].numpy()                               # (C, h, w)
            mx = arr.reshape(arr.shape[0], -1).max(1)
            u = np.zeros(arr.shape, np.uint8)
            for c in range(arr.shape[0]):
                if mx[c] > 0:
                    u[c] = np.round(arr[c] / mx[c] * 255)
            item[name] = b64(u)
            item[name + "max"] = [round(float(v), 4) for v in mx]
        # saliency, Grad-CAM, occlusion for every class (trained and random)
        for tag, model in (("", net), ("R", rnd)):
            with_occ = tag == ""
            sals, cams, occs = [], [], []
            salmax, cammax = [], []
            alphas = []
            for c in range(4):
                cc = torch.tensor([c])
                s = saliency(model, xi, cc).numpy()[0]
                u, m = q_unit(s)
                sals.append(u)
                salmax.append(round(m, 5))
                cm, upc, al, _ = gradcam(model, xi, cc)
                u, m = q_unit(cm.numpy()[0])
                cams.append(u)
                cammax.append(round(m, 5))
                alphas.append([round(float(v), 4) for v in al[0]])
                if with_occ:
                    o = occlusion(model, xi, cc).numpy()[0]   # (14, 14), drops in probability, can be negative
                    occs.append(np.round(np.clip(o, 0, 1) * 255).astype(np.uint8))
            item["sal" + tag] = b64(np.stack(sals))
            item["sal" + tag + "max"] = salmax
            item["cam" + tag] = b64(np.stack(cams))
            item["cam" + tag + "max"] = cammax
            if with_occ:
                item["alpha"] = alphas
                item["occ"] = b64(np.stack(occs))
        inputs.append(item)

    # ---- optimised pictures
    opt_imgs = []
    for c in range(4):
        x = optimise(net, c)
        with torch.no_grad():
            lg = net(x[None, None])[0]
            pr_ = F.softmax(lg, dim=0)
        opt_imgs.append({"img": b64(np.round(x.numpy() * 255)), "logits": [round(float(v), 2) for v in lg], "probs": [round(float(v), 4) for v in pr_]})
        print("optimised for", NAMES[c], "logits", np.round(lg.numpy(), 1).tolist(), "probability", round(float(pr_[c]), 4),
              "pixel mean %.3f, max %.3f" % (x.mean(), x.max()))
    # the same, for one first-layer unit: maximise the centre response of kernel 0 under a norm limit -> the kernel itself
    data = {
        "classes": NAMES, "accuracy": acc, "typicalScore": round(float(top_logit.mean()), 1), "largestScore": round(float(top_logit.max()), 1),
        "kernels": [[round(float(v), 4) for v in k.ravel()] for k in k1], "biases": [round(float(v), 4) for v in b1],
        "fcWeights": [[round(float(v), 4) for v in row] for row in net.fc.weight.detach().numpy()],
        "optimised": opt_imgs,
        "inputs": inputs,
    }
    path = os.path.join(ROOT, "src/widgets/vision/whatCnnsLearnData.json")
    with open(path, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print("wrote", path, os.path.getsize(path), "bytes")

    # ---- hand example (Grad-CAM on 2x2 maps) checked against autograd
    A = torch.tensor([[[2., 0.], [1., 0.]], [[0., 1.], [0., 3.]], [[1., 1.], [1., 1.]]], requires_grad=True)   # (3, 2, 2)
    Wh = torch.tensor([1.0, -2.0, 0.0])                 # linear head after a global average: score = sum_k Wh_k * mean(A_k)
    score = (Wh[:, None, None] * A).mean(dim=(1, 2)).sum()
    score.backward()
    alpha_h = A.grad.mean(dim=(1, 2))
    camh = F.relu((alpha_h[:, None, None] * A.detach()).sum(0))
    uph = F.interpolate(camh[None, None], size=4, mode="bilinear", align_corners=False)[0, 0]
    print("hand example: alpha", alpha_h.tolist(), "cam", camh.tolist(), "upsampled\n", uph.numpy().round(4))

    # ---- one picture for the test
    i0 = chosen[0]
    exp["pictureIndex"] = int(i0)
    exp["alpha"] = [float(v) for v in alpha[i0]]
    exp["cam4"] = [[float(v) for v in row] for row in cam[i0].numpy()]
    exp["camUp"] = [[float(v) for v in row] for row in up[i0]]
    exp["probs"] = [float(v) for v in prob[i0]]
    exp["pred"] = int(pred[i0])
    exp["accuracy"] = acc
    exp["handAlpha"] = alpha_h.tolist()
    exp["handCam"] = camh.tolist()
    exp["handUp"] = uph.numpy().tolist()
    with open(os.path.join(ROOT, "tests/data/P5.8-expected.json"), "w") as f:
        json.dump(exp, f)

    # numbers for the lesson text
    i = chosen[0]
    print("picture", i, "true", NAMES[yte[i]], "pred", NAMES[pred[i]], "probs", np.round(prob[i], 4).tolist())
    top = np.argsort(-np.abs(alpha[i].numpy()))[:5]
    print("top |alpha|", [(int(k), round(float(alpha[i][k]), 4)) for k in top], "fc weight row", np.round(net.fc.weight.detach().numpy()[pred[i]][top], 3).tolist())
    print("alpha * 16 vs fc weight (all 32): max abs diff", float(np.abs(alpha[i].numpy() * 16 - net.fc.weight.detach().numpy()[pred[i]]).max()))
    print("fully blank-grid occlusion:", occlusion(net, X[i:i + 1], torch.tensor([pred[i]])).numpy().max())
    sys.stdout.flush()


if __name__ == "__main__":
    main()
