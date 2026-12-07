"""P8.10: train a small CLASS-CONDITIONAL noise-predicting denoiser on scikit-learn's 8x8 digits (same family and
schedule as P8.7), sample guided grids for the lesson's slider and export the data.

Run from the repository root:  python3 scripts/p8-10-guidance.py [steps]
Needs PyTorch (2.9.1 was used), NumPy and scikit-learn (for the digit classifier that measures the samples). CPU only.
Writes src/widgets/generative/guidanceGrids.json and prints every number the lesson quotes.
"""
import json, time, sys, base64
import numpy as np, torch, torch.nn as nn

T = 100
BETA = np.linspace(1e-3, 0.2, T)                  # same reduced schedule as P8.7
ALPHA = 1 - BETA
AB = np.cumprod(ALPHA)
NF = 8
H = 192
NULL = 10                                         # class index of the "no label" token
P_UNCOND = 0.15                                   # label dropout probability during training
SCALES = [0, 1, 2, 3, 5, 8]
NSHOW = 12                                        # samples shipped per (class, scale)
NMEAS = 200                                       # samples measured per (class, scale); the first NSHOW are shown

lines = open('public/data/digits-8x8.txt').read().split()
X = np.array([[int(c, 17) for c in l[1:]] for l in lines]) / 16.0 * 2 - 1
Y = np.array([int(l[0]) for l in lines])
rng = np.random.default_rng(0)
idx = rng.permutation(len(X))
tr, te = idx[:1437], idx[1437:]
Xtr, Ytr = torch.tensor(X[tr], dtype=torch.float32), torch.tensor(Y[tr])


def temb(t):
    u = t.float()[:, None] / T
    k = torch.arange(1, NF + 1, dtype=torch.float32)[None, :]
    return torch.cat([u, torch.sin(2 * np.pi * k * u), torch.cos(2 * np.pi * k * u)], 1)


class Net(nn.Module):
    """eps_theta(x_t, t, y): the class embedding (11 rows: ten digits and the null token) is added to the first
    hidden layer, like the time embedding is added to the feature maps of a U-Net."""
    def __init__(self):
        super().__init__()
        self.l1 = nn.Linear(64 + 1 + 2 * NF, H)
        self.emb = nn.Embedding(11, H)
        self.l2 = nn.Linear(H, H)
        self.l3 = nn.Linear(H, 64)
        self.act = nn.SiLU()

    def forward(self, x, t, y):
        h = self.act(self.l1(torch.cat([x, temb(t)], 1)) + self.emb(y))
        h = self.act(self.l2(h))
        return self.l3(h)


ab_t = torch.tensor(AB, dtype=torch.float32)


def train(steps, seed=0):
    torch.manual_seed(seed)
    m = Net(); ema = Net(); ema.load_state_dict(m.state_dict())
    opt = torch.optim.Adam(m.parameters(), 2e-3)
    sch = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps)
    for s in range(steps):
        i = torch.randint(0, len(Xtr), (128,))
        x0, y = Xtr[i], Ytr[i].clone()
        y[torch.rand(128) < P_UNCOND] = NULL
        t = torch.randint(1, T + 1, (128,))
        eps = torch.randn_like(x0)
        a = ab_t[t - 1][:, None]
        xt = a.sqrt() * x0 + (1 - a).sqrt() * eps
        loss = ((m(xt, t, y) - eps) ** 2).mean()
        opt.zero_grad(); loss.backward(); opt.step(); sch.step()
        with torch.no_grad():
            for pe, pm in zip(ema.parameters(), m.parameters()):
                pe.mul_(0.995).add_(pm, alpha=0.005)
        if (s + 1) % 10000 == 0: print('step', s + 1, 'loss', round(loss.item(), 4), flush=True)
    return ema


@torch.no_grad()
def sample(net, y, s, xT, zs):
    """DDPM sampler of P8.7 (clipped clean guess, variance beta_t) with eps_tilde = eps_null + s (eps_y - eps_null)."""
    x = xT.clone()
    yn = torch.full_like(y, NULL)
    for t in range(T, 0, -1):
        tt = torch.full((len(x),), t)
        e0 = net(x, tt, yn)
        e = e0 if s == 0 else e0 + s * (net(x, tt, y) - e0)
        a, ab, b = ALPHA[t - 1], AB[t - 1], BETA[t - 1]
        x0 = ((x - np.sqrt(1 - ab) * e) / np.sqrt(ab)).clamp(-1, 1)
        abp = AB[t - 2] if t > 1 else 1.0
        x = np.sqrt(abp) * b / (1 - ab) * x0 + np.sqrt(a) * (1 - abp) / (1 - ab) * x
        if t > 1: x = x + np.sqrt(b) * zs[t - 2]
    return x.clamp(-1, 1)


def pairwise_rms(a):
    """Mean over all pairs of the root-mean-square pixel difference (pixels in [-1, 1])."""
    d = ((a[:, None, :] - a[None, :, :]) ** 2).mean(2) ** 0.5
    n = len(a)
    return d.sum() / (n * (n - 1))


if __name__ == '__main__':
    steps = int(sys.argv[1]) if len(sys.argv) > 1 else 72000
    t0 = time.time()
    net = train(steps)
    print('train seconds', round(time.time() - t0), 'params', sum(p.numel() for p in net.parameters()))
    from sklearn.linear_model import LogisticRegression
    clf = LogisticRegression(max_iter=3000).fit(X[tr], Y[tr])
    print('classifier held-out accuracy', round(clf.score(X[te], Y[te]), 4))
    # same seeds for every scale: one start noise and one noise list per (class, sample index)
    g = torch.Generator().manual_seed(10)
    xT = torch.randn(10, NMEAS, 64, generator=g)
    zs = [torch.randn(10, NMEAS, 64, generator=g) for _ in range(T - 1)]
    out = {}
    for si, s in enumerate(SCALES):
        for c in range(10):
            y = torch.full((NMEAS,), c)
            out[(c, s)] = sample(net, y, s, xT[c], [z[c] for z in zs]).numpy()
    print('sampling seconds', round(time.time() - t0))
    stats = {}
    for s in SCALES:
        accs, conf, div = [], [], []
        for c in range(10):
            P = clf.predict_proba(out[(c, s)])
            accs.append((P.argmax(1) == c).mean()); conf.append(P[:, c].mean()); div.append(pairwise_rms(out[(c, s)]))
        stats[s] = (accs, conf, div)
        sat = float((np.abs(np.concatenate([out[(c, s)] for c in range(10)])) > 0.99).mean())
        print('s', s, 'acc', round(float(np.mean(accs)), 3), 'p(class)', round(float(np.mean(conf)), 3),
              'diversity', round(float(np.mean(div)), 3), 'share of pixels at +-1', round(sat, 3))
    allu = np.concatenate([out[(c, 0)] for c in range(10)])
    print('s=0 predicted class counts', np.bincount(clf.predict(allu), minlength=10).tolist())
    ytr_div = [pairwise_rms(X[tr][Y[tr] == c][:NMEAS]) for c in range(10)]
    print('real digits diversity per class (train)', [round(float(v), 3) for v in ytr_div], 'mean', round(float(np.mean(ytr_div)), 3))
    print('per-class acc at s=1', [round(float(v), 2) for v in stats[1][0]])
    print('per-class acc at s=8', [round(float(v), 2) for v in stats[8][0]])
    px = np.stack([np.stack([np.round((out[(c, s)][:NSHOW] + 1) / 2 * 255) for s in SCALES]) for c in range(10)]).astype(np.uint8)
    blob = px.tobytes()   # shape (10 classes, 6 scales, NSHOW, 64)
    meas = {'acc': [[round(float(a), 4) for a in stats[s][0]] for s in SCALES],
            'conf': [[round(float(a), 4) for a in stats[s][1]] for s in SCALES],
            'div': [[round(float(a), 4) for a in stats[s][2]] for s in SCALES]}
    json.dump({'scales': SCALES, 'nshow': NSHOW, 'nmeas': NMEAS, 'b64': base64.b64encode(blob).decode(),
               'realDiv': [round(float(v), 4) for v in ytr_div], **meas},
              open('src/widgets/generative/guidanceGrids.json', 'w'))
    print('pixel bytes', len(blob))
    torch.save(net.state_dict(), '/tmp/claude-1000/s/324158313396/scratchpad/P8.10/net.pt')
