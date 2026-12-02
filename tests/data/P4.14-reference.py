"""Reference for tests/P4.14.spec.ts: the NumPy model, schedules (checked against torch.optim.lr_scheduler) and range test.
Run: python3 tests/data/P4.14-reference.py > tests/data/P4.14-expected.json (needs numpy and torch)."""
import numpy as np, math
rng = np.random.default_rng(0)
centers = np.array([[1, 1], [-1, -1], [1, -1], [-1, 1]], float)
labels = np.array([0, 0, 1, 1])
idx = rng.integers(0, 4, 200)
X = np.round(centers[idx] + 0.5 * rng.standard_normal((200, 2)), 4)
y = labels[idx].astype(float)
r = np.random.default_rng(1)
P0 = [np.round(0.5 * r.standard_normal((2, 8)),4), np.zeros(8), np.round(0.5 * r.standard_normal(8),4), np.zeros(())]

def loss_grad(params, xb, yb):
    W1, b1, w2, b2 = params
    h = np.tanh(xb @ W1 + b1)
    z = h @ w2 + b2
    p = 1 / (1 + np.exp(-z))
    L = np.mean(np.maximum(z,0) - z*yb + np.log1p(np.exp(-np.abs(z))))
    dz = (p - yb) / len(yb)
    dh = np.outer(dz, w2) * (1 - h ** 2)
    return L, [xb.T @ dh, dh.sum(0), h.T @ dz, dz.sum()]

def train(lrfun, steps=300, B=8, mu=0.0):
    params = [p.copy() for p in P0]
    buf = [np.zeros_like(p) for p in params]
    losses = [loss_grad(params, X, y)[0]]
    for t in range(steps):
        i = (np.arange(B) + t * B) % 200
        g = loss_grad(params, X[i], y[i])[1]
        lr = lrfun(t)
        for k in range(4):
            buf[k] = mu * buf[k] + g[k]
            params[k] = params[k] - lr * buf[k]
        losses.append(loss_grad(params, X, y)[0])
    return np.array(losses)
def cos(t,T,hi,lo=0): return lo+0.5*(hi-lo)*(1+math.cos(math.pi*t/T))

import json
import torch
from torch.optim import lr_scheduler as S

T = 300
def torch_lrs(make, n=T):
    p = torch.nn.Parameter(torch.zeros(1))
    opt = torch.optim.SGD([p], lr=0.1, momentum=0.9)
    sch = make(opt)
    out = []
    for _ in range(n):
        out.append(opt.param_groups[0]['lr']); opt.step(); sch.step()
    return out

def lr_np(kind, peak, final, warmup, every, t):
    if kind == 'constant': return peak
    if kind == 'step': return peak * 0.1 ** (t // every)
    if kind == 'exponential': return peak * (final / peak) ** (t / T)
    if kind == 'cosine': return cos(t, T, peak, final)
    if kind == 'warmcos': return peak * (t + 1) / warmup if t < warmup else cos(t - warmup, T - warmup, peak, final)
    if kind == 'onecycle':
        start = peak / 25; end = start / 1e4; up = 0.3 * T - 1
        a = lambda s, e, f: e + (s - e) / 2 * (math.cos(math.pi * f) + 1)
        return a(start, peak, t / up) if t <= up else a(peak, end, (t - up) / (T - 1 - up))

out = {'steps': T, 'torch': {}, 'cases': [], 'range': {}}
# schedules against PyTorch (peak 0.1)
tl = {}
tl['step'] = torch_lrs(lambda o: S.StepLR(o, 100, 0.1))
tl['exponential'] = torch_lrs(lambda o: S.ExponentialLR(o, (0.001 / 0.1) ** (1 / T)))
tl['cosine'] = torch_lrs(lambda o: S.CosineAnnealingLR(o, T, eta_min=0.001))
tl['onecycle'] = torch_lrs(lambda o: S.OneCycleLR(o, max_lr=0.1, total_steps=T))
tl['warmcos'] = torch_lrs(lambda o: S.SequentialLR(o, [S.LinearLR(o, start_factor=1 / 30, total_iters=29), S.CosineAnnealingLR(o, T_max=T - 30, eta_min=0.001)], milestones=[30]))
out['torch'] = tl
# NumPy training runs
for kind, peak, final, warmup, every in [('constant', 3, 0.001, 30, 100), ('constant', 0.3, 0.001, 30, 100), ('step', 3, 0.001, 30, 100), ('exponential', 1, 0.001, 30, 100),
                                         ('cosine', 3, 0.001, 30, 100), ('cosine', 0.3, 0.001, 30, 100), ('warmcos', 3, 0.001, 30, 100), ('warmcos', 1, 0.001, 60, 100), ('onecycle', 3, 0.001, 30, 100)]:
    lrs = [lr_np(kind, peak, final, warmup, every, t) for t in range(T)]
    L = train(lambda t: lrs[t])
    out['cases'].append({'kind': kind, 'peak': peak, 'final': final, 'warmup': warmup, 'every': every, 'lrs': lrs, 'loss': L.tolist()})
N = 150; lo = 1e-4; hi = 10
g = lambda t: lo * (hi / lo) ** (t / (N - 1))
L = train(g, steps=N)[1:]
a = int(L.argmin())
out['range'] = {'eta': [g(i) for i in range(N)], 'loss': L.tolist(), 'iMin': a, 'etaMin': g(a), 'suggested': g(a) / 10}
print(json.dumps(out))
