"""P8.6: train the small autoregressive model (MADE-style masked network) of the lesson on scikit-learn's 8x8 digits.

Run from the repository root:  python3 scripts/p8-6-made.py
Needs PyTorch (2.9.1 was used) and NumPy; runs on the CPU in a few minutes.
Writes src/widgets/generative/madeModel.json (weights), src/widgets/generative/madeData.json (the 360 held-out digits,
binarised) and tests/data/P8.6-reference.json (per-pixel probabilities for the widget test), and prints every number
the lesson quotes from the training run.

Data: public/data/digits-8x8.txt (label, then 64 characters '0'..'g' = grey level 0..16). A pixel is "dark" (1) when its
grey level is at least 8 of 16. The split is the one of the P8.2 and P8.3 scripts: default_rng(0) permutation,
1437 for training and 360 held out.
Model: 64 inputs in raster order (degree d = 1..64), one hidden layer of 126 ReLU units whose degrees m(k) are 1..63
repeated twice, output d connected to hidden units with m(k) < d (MADE, Germain et al., 2015, Eq. 8 and 9; the degrees
are spread evenly instead of drawn at random). Output d is the logit of p(x_d = 1 | x_1..x_{d-1}).
"""
import json
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F

D, H = 64, 126
lines = open('public/data/digits-8x8.txt').read().split()
lab = np.array([int(l[0]) for l in lines])
G = np.array([[int(c, 17) for c in l[1:]] for l in lines])
B = (G >= 8).astype(np.float32)
rng = np.random.default_rng(0)
idx = rng.permutation(len(B))
tr, te = idx[:1437], idx[1437:]
Ttr, Tte = torch.tensor(B[tr]), torch.tensor(B[te])

m1 = 1 + (np.arange(H) % (D - 1))                          # hidden degrees 1..63, twice
MW = (m1[:, None] >= np.arange(1, D + 1)[None, :]).astype(np.float32)   # (H, D): hidden k sees input d if m(k) >= d
MV = (np.arange(1, D + 1)[:, None] > m1[None, :]).astype(np.float32)    # (D, H): output d sees hidden k if d > m(k)


class Made(nn.Module):
    def __init__(self):
        super().__init__()
        self.l1, self.l2 = nn.Linear(D, H), nn.Linear(H, D)
        self.MW, self.MV = torch.tensor(MW), torch.tensor(MV)

    def forward(self, x):
        h = F.relu(F.linear(x, self.l1.weight * self.MW, self.l1.bias))
        return F.linear(h, self.l2.weight * self.MV, self.l2.bias)          # logits, (N, 64)


def bits(m, T):
    with torch.no_grad():
        return (F.binary_cross_entropy_with_logits(m(T), T, reduction='none').sum(1) / np.log(2)).numpy()


torch.manual_seed(0)
m = Made()
EPOCHS = 150
opt = torch.optim.Adam(m.parameters(), lr=3e-3, weight_decay=3e-4)
sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, EPOCHS)
for ep in range(EPOCHS):
    perm = torch.randperm(len(Ttr))
    for i in range(0, len(perm), 64):
        xb = Ttr[perm[i:i + 64]]
        loss = F.binary_cross_entropy_with_logits(m(xb), xb, reduction='none').sum(1).mean()
        opt.zero_grad(); loss.backward(); opt.step()
    sched.step()

btr, bte = bits(m, Ttr), bits(m, Tte)
n_eff = int(MW.sum() + MV.sum() + H + D)
print('dark pixel fraction (all digits):', round(float(B.mean()), 4))
print('effective parameters:', n_eff)
print('MADE bits per image: train %.2f test %.2f; per pixel: train %.3f test %.3f' % (btr.mean(), bte.mean(), btr.mean() / 64, bte.mean() / 64))

# baseline: every pixel independent, probability = training frequency (clipped at 0.001)
p = B[tr].mean(0).clip(1e-3, 1 - 1e-3)
ind = lambda T: -(T * np.log2(p) + (1 - T) * np.log2(1 - p)).sum(1)
print('independent-pixel baseline: train %.2f test %.2f bits (%.3f per pixel)' % (ind(B[tr]).mean(), ind(B[te]).mean(), ind(B[te]).mean() / 64))
print('uniform: 64 bits (1 per pixel)')

# scrambled held-out digits: the same dark pixels, positions permuted (one fixed permutation per digit)
srng = np.random.default_rng(1)
scr = np.stack([x[srng.permutation(64)] for x in B[te]])
bs = bits(m, torch.tensor(scr))
print('scrambled held-out: mean %.2f bits (real %.2f); scrambled worse for %d of 360' % (bs.mean(), bte.mean(), int((bs > bte).sum())))

# ---------- export (4 decimals; weights stored only where the mask is 1) ----------
r3 = lambda a: [round(float(v), 4) for v in a]
W1 = m.l1.weight.detach().numpy(); b1 = m.l1.bias.detach().numpy()
V = m.l2.weight.detach().numpy(); c = m.l2.bias.detach().numpy()
model = {
    'H': H, 'threshold': 8,
    'W1': [r3(W1[k][:m1[k]]) for k in range(H)],             # hidden k: its m(k) weights, inputs 1..m(k)
    'b1': r3(b1),
    'V': [r3(V[d][np.where(m1 < d + 1)[0]]) for d in range(D)],   # output d (0-based): hidden units with m(k) <= d
    'c': r3(c),
    'marginal': r3(p),                                       # training frequency of a dark pixel, clipped to [0.001, 0.999]
}
json.dump(model, open('src/widgets/generative/madeModel.json', 'w'), separators=(',', ':'))

# the rounded model, evaluated with NumPy exactly as the browser does
def forward_np(x):
    h = np.zeros(H)
    for k in range(H):
        h[k] = max(0.0, model['b1'][k] + float(np.dot(model['W1'][k], x[:m1[k]])))
    out = np.zeros(D)
    for d in range(D):
        idxs = np.where(m1 < d + 1)[0]
        out[d] = model['c'][d] + (float(np.dot(model['V'][d], h[idxs])) if len(idxs) else 0.0)
    return 1 / (1 + np.exp(-out))

with torch.no_grad():
    P_torch = torch.sigmoid(m(Tte)).numpy()
P_np = np.stack([forward_np(x) for x in B[te][:60]])
print('max |p_numpy_rounded - p_torch| on 60 held-out digits: %.5f' % np.abs(P_np - P_torch[:60]).max())

hexs = lambda x: '%016x' % int(''.join(str(int(v)) for v in x), 2)
json.dump({'labels': ''.join(str(int(v)) for v in lab[te]), 'pix': [hexs(x) for x in B[te]]},
          open('src/widgets/generative/madeData.json', 'w'), separators=(',', ':'))

ref = {'cases': [{'index': i, 'x': ''.join(str(int(v)) for v in B[te][i]), 'p': [round(float(v), 5) for v in P_torch[i]],
                  'bits': round(float(bte[i]), 4)} for i in (0, 1, 2, 3, 100, 359)],
       'mean_test_bits': round(float(bte.mean()), 4), 'mean_scrambled_bits': round(float(bs.mean()), 4),
       'scramble_seed': 1}
json.dump(ref, open('tests/data/P8.6-reference.json', 'w'))

# a few unconditional samples, for a look
g = torch.Generator().manual_seed(5)
for s in range(3):
    x = torch.zeros(1, D)
    for d in range(D):
        pd = torch.sigmoid(m(x))[0, d]
        x[0, d] = (torch.rand(1, generator=g) < pd).float()
    print('\n'.join(''.join('#' if v else '.' for v in x[0, r * 8:(r + 1) * 8].tolist()) for r in range(8)), '\n')
