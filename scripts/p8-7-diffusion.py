"""P8.7: train the small noise-predicting denoiser of the lesson on scikit-learn's 8x8 digits and export the widget data.

Run from the repository root:  python3 scripts/p8-7-diffusion.py [epochs]
Needs PyTorch (2.9.1 was used), NumPy and scikit-learn (only for the quality check); runs on the CPU in a few minutes.
Writes src/widgets/generative/diffusionDenoiser.json (weights as base64 float16), tests/data/P8.7-reference.json and
prints every number the lesson quotes.
"""
import json, time, base64, sys
import numpy as np, torch, torch.nn as nn

T = 100
BETA = np.linspace(1e-3, 0.2, T)                  # DDPM's 1e-4..0.02 over 1000 steps, rescaled to 100 steps
ALPHA = 1 - BETA
AB = np.cumprod(ALPHA)
NF = 8                                            # sinusoid frequencies in the time features
import os
H = int(os.environ.get("H", 192))
CLIP = True

lines = open('public/data/digits-8x8.txt').read().split()
X = np.array([[int(c, 17) for c in l[1:]] for l in lines]) / 16.0 * 2 - 1       # pixels in [-1, 1]
rng = np.random.default_rng(0)
idx = rng.permutation(len(X))
tr, te = idx[:1437], idx[1437:]
Xtr = torch.tensor(X[tr], dtype=torch.float32)


def temb(t):                                      # t: tensor of step numbers 1..T -> (n, 1 + 2*NF)
    u = t.float()[:, None] / T
    k = torch.arange(1, NF + 1, dtype=torch.float32)[None, :]
    return torch.cat([u, torch.sin(2 * np.pi * k * u), torch.cos(2 * np.pi * k * u)], 1)


class Net(nn.Module):
    def __init__(self):
        super().__init__()
        self.l1 = nn.Linear(64 + 1 + 2 * NF, H)
        self.l2 = nn.Linear(H, H)
        self.l3 = nn.Linear(H, 64)
        self.act = nn.SiLU()

    def forward(self, x, t):
        h = self.act(self.l1(torch.cat([x, temb(t)], 1)))
        h = self.act(self.l2(h))
        return self.l3(h)


ab_t = torch.tensor(AB, dtype=torch.float32)


def train(epochs, seed=0):
    torch.manual_seed(seed)
    m = Net(); ema = Net(); ema.load_state_dict(m.state_dict())
    opt = torch.optim.Adam(m.parameters(), 2e-3)
    steps = epochs * 12
    sch = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps)
    for s in range(steps):
        i = torch.randint(0, len(Xtr), (128,))
        x0 = Xtr[i]
        t = torch.randint(1, T + 1, (128,))
        eps = torch.randn_like(x0)
        a = ab_t[t - 1][:, None]
        xt = a.sqrt() * x0 + (1 - a).sqrt() * eps
        loss = ((m(xt, t) - eps) ** 2).mean()
        opt.zero_grad(); loss.backward(); opt.step(); sch.step()
        with torch.no_grad():
            for pe, pm in zip(ema.parameters(), m.parameters()):
                pe.mul_(0.995).add_(pm, alpha=0.005)
        if (s + 1) % 10000 == 0: print('step', s + 1, 'loss', round(loss.item(), 4), flush=True)
    return ema


def quant(net):
    """Round what ships: weights to int8 with one float16 scale per output row, biases to float16. The net keeps
    the rounded values in float32, so PyTorch and the browser use the same numbers."""
    packed = []
    with torch.no_grad():
        for nm in ['l1', 'l2', 'l3']:
            l = getattr(net, nm)
            sc = (l.weight.abs().amax(1) / 127).half().float().clamp_min(1e-8)
            q = torch.round(l.weight / sc[:, None]).clamp(-127, 127)
            l.weight.copy_(q * sc[:, None]); l.bias.copy_(l.bias.half().float())
            packed.append((q.to(torch.int8).numpy(), sc.numpy().astype(np.float16), l.bias.numpy().astype(np.float16)))
    return net, packed


@torch.no_grad()
def sample(net, xT, zs, keep=False):
    x = xT.clone(); traj = [x.clone()]
    for t in range(T, 0, -1):
        tt = torch.full((len(x),), t)
        e = net(x, tt)
        a, ab, b = ALPHA[t - 1], AB[t - 1], BETA[t - 1]
        if CLIP:   # use the clipped guess of x0 (pixels cannot leave [-1, 1]) in the posterior-mean form of the same update
            x0 = ((x - np.sqrt(1 - ab) * e) / np.sqrt(ab)).clamp(-1, 1)
            abp = AB[t - 2] if t > 1 else 1.0
            x = np.sqrt(abp) * b / (1 - ab) * x0 + np.sqrt(a) * (1 - abp) / (1 - ab) * x
        else:
            x = (x - b / np.sqrt(1 - ab) * e) / np.sqrt(a)
        if t > 1: x = x + np.sqrt(b) * zs[t - 2]
        traj.append(x.clone())
    return (x, traj) if keep else x


if __name__ == '__main__':
    epochs = int(sys.argv[1]) if len(sys.argv) > 1 else 6000
    t0 = time.time()
    net, packed = quant(train(epochs))
    print('train seconds', round(time.time() - t0), 'params', sum(p.numel() for p in net.parameters()))
    Xte = torch.tensor(X[te], dtype=torch.float32)
    g = torch.Generator().manual_seed(1)
    with torch.no_grad():
        l = []
        for t in range(1, T + 1):
            eps = torch.randn(len(Xte), 64, generator=g)
            xt = np.sqrt(AB[t - 1]) * Xte + np.sqrt(1 - AB[t - 1]) * eps
            l.append(((net(xt, torch.full((len(Xte),), t)) - eps) ** 2).mean().item())
    print('held-out eps-MSE mean over t', round(float(np.mean(l)), 4), 'at t=1', round(l[0], 3), 'at t=50', round(l[49], 3), 'at t=100', round(l[99], 3))
    n = 1000
    g = torch.Generator().manual_seed(2)
    xT = torch.randn(n, 64, generator=g)
    zs = [torch.randn(n, 64, generator=g) for _ in range(T - 1)]
    raw = sample(net, xT, zs)
    out = raw.clamp(-1, 1).numpy()
    from sklearn.linear_model import LogisticRegression
    y = np.array([int(l[0]) for l in lines])
    clf = LogisticRegression(max_iter=3000).fit(X[tr], y[tr])
    print('classifier held-out accuracy', round(clf.score(X[te], y[te]), 4))
    P = clf.predict_proba(out)
    Pte = clf.predict_proba(X[te])
    print('samples: mean max prob', round(P.max(1).mean(), 3), 'share with max prob > 0.9', round((P.max(1) > 0.9).mean(), 3))
    print('held-out digits: mean max prob', round(Pte.max(1).mean(), 3), 'share > 0.9', round((Pte.max(1) > 0.9).mean(), 3))
    print('class counts of samples', np.bincount(P.argmax(1), minlength=10).tolist())
    d = ((out[:, None, :] - X[tr][None]) ** 2).mean(2).min(1)
    dte = ((X[te][:, None, :] - X[tr][None]) ** 2).mean(2).min(1)
    print('nearest-train-digit MSE: samples median', round(float(np.median(d)), 4), ' held-out median', round(float(np.median(dte)), 4), ' samples min', round(float(d.min()), 4))
    print('raw sample pixel range', round(float(raw.min()), 2), round(float(raw.max()), 2))
    blob = b''.join(q.tobytes() + sc.tobytes() + bi.tobytes() for q, sc, bi in packed)
    b64 = base64.b64encode(blob).decode()
    json.dump({'T': T, 'H': H, 'NF': NF, 'b64': b64}, open('src/widgets/generative/diffusionDenoiser.json', 'w'))
    print('weights bytes', len(blob), 'json bytes', len(b64) + 40)
    g = torch.Generator().manual_seed(3)
    xs = torch.randn(6, 64, generator=g); ts = torch.tensor([1, 7, 30, 50, 88, 100])
    with torch.no_grad(): es = net(xs, ts)
    xT1 = torch.randn(2, 64, generator=g); zs1 = [torch.randn(2, 64, generator=g) for _ in range(T - 1)]
    fin, traj = sample(net, xT1, zs1, keep=True)
    json.dump({'xs': xs.tolist(), 'ts': ts.tolist(), 'eps': es.tolist(), 'xT': xT1.tolist(), 'zs': [z.tolist() for z in zs1],
               'traj_at': {str(k): traj[T - k][0].tolist() for k in (100, 50, 10, 0)}, 'final': fin.tolist()},
              open('tests/data/P8.7-reference.json', 'w'))
    torch.save(net.state_dict(), '/tmp/claude-1000/s/324158313396/scratchpad/P8.7/net.pt')
    np.save('/tmp/claude-1000/s/324158313396/scratchpad/P8.7/out.npy', out)
