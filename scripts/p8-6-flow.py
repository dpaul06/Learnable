"""P8.6: train the small normalizing flow of the lesson (affine coupling layers, RealNVP style) on two moons.

Run from the repository root:  python3 scripts/p8-6-flow.py
Needs PyTorch (2.9.1 was used) and NumPy; runs on the CPU in about a minute.
Writes src/widgets/generative/flowModel.json (weights) and tests/data/P8.6-flow-reference.json, and prints the numbers
the lesson quotes.

Data: 2000 points of the two-moons set generated with NumPy (default_rng(0); upper moon (cos t, sin t), lower moon
(1 - cos t, 0.5 - sin t), t uniform in [0, pi], Gaussian noise of standard deviation 0.1), then standardised to
mean 0 and standard deviation 1 on each axis. The base distribution is N(0, I).
Flow: K = 6 affine coupling layers (Dinh et al., 2017, Eq. 4 and 5). Layer k keeps one coordinate (alternating) and
sets  y_b = x_b * exp(s(x_a)) + t(x_a)  for the other, with s and t from one network 1 -> 16 -> 16 -> 2 (ReLU) and
s = tanh(raw), so that the scale of one layer stays between exp(-1) and exp(1).
Data to noise is f = f_K o ... o f_1; ln p(x) = ln N(f(x); 0, I) + sum of the log-scales.
"""
import json
import numpy as np, torch, torch.nn as nn

rng = np.random.default_rng(0)
N = 2000
t = rng.uniform(0, np.pi, N)
up = rng.random(N) < 0.5
X = np.where(up[:, None], np.stack([np.cos(t), np.sin(t)], 1), np.stack([1 - np.cos(t), 0.5 - np.sin(t)], 1))
X = X + rng.normal(0, 0.1, X.shape)
MEAN, STD = X.mean(0), X.std(0)
X = (X - MEAN) / STD
X = torch.tensor(X, dtype=torch.float32)

K, HID = 6, 16


class Coupling(nn.Module):
    def __init__(self, a):
        super().__init__()
        self.a = a                                  # index of the coordinate that is kept (0 or 1)
        self.net = nn.Sequential(nn.Linear(1, HID), nn.ReLU(), nn.Linear(HID, HID), nn.ReLU(), nn.Linear(HID, 2))

    def st(self, xa):
        o = self.net(xa)
        return torch.tanh(o[:, :1]), o[:, 1:]

    def forward(self, x):                           # data direction: returns y and log|det|
        xa, xb = x[:, self.a:self.a + 1], x[:, 1 - self.a:2 - self.a]
        s, tt = self.st(xa)
        yb = xb * torch.exp(s) + tt
        y = torch.cat([xa, yb], 1) if self.a == 0 else torch.cat([yb, xa], 1)
        return y, s[:, 0]

    def inverse(self, y):
        ya, yb = y[:, self.a:self.a + 1], y[:, 1 - self.a:2 - self.a]
        s, tt = self.st(ya)
        xb = (yb - tt) * torch.exp(-s)
        return torch.cat([ya, xb], 1) if self.a == 0 else torch.cat([xb, ya], 1)


torch.manual_seed(0)
layers = nn.ModuleList([Coupling(k % 2) for k in range(K)])


def log_prob(x):
    ld = torch.zeros(len(x))
    for l in layers:
        x, d = l(x)
        ld = ld + d
    return -0.5 * (x ** 2).sum(1) - np.log(2 * np.pi) + ld, x, ld


opt = torch.optim.Adam(layers.parameters(), lr=3e-3)
STEPS = 4000
sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, STEPS)
for step in range(STEPS):
    xb = X[torch.randint(0, N, (512,))]
    loss = -log_prob(xb)[0].mean()
    opt.zero_grad(); loss.backward(); opt.step(); sched.step()
with torch.no_grad():
    lp, z, ld = log_prob(X)
print('mean negative log-likelihood (nats), training points: %.4f' % (-lp.mean()))
print('mean z: %s, std z: %s' % (np.round(z.mean(0).numpy(), 3), np.round(z.std(0).numpy(), 3)))
print('parameters:', sum(p.numel() for p in layers.parameters()))

# sampling check: invert the flow on noise, compare the sample cloud with the data
g = torch.Generator().manual_seed(1)
zz = torch.randn(5000, 2, generator=g)
with torch.no_grad():
    xs = zz
    for l in reversed(list(layers)):
        xs = l.inverse(xs)
print('samples: mean %s std %s (data std 1, 1)' % (np.round(xs.mean(0).numpy(), 3), np.round(xs.std(0).numpy(), 3)))
with torch.no_grad():
    back = xs
    for l in layers:
        back, _ = l(back)
print('round trip max error: %.2e' % (back - zz).abs().max())

r4 = lambda a: np.round(a.detach().numpy(), 4).tolist()
model = {'K': K, 'hidden': HID, 'mean': MEAN.round(5).tolist(), 'std': STD.round(5).tolist(), 'layers': []}
for l in layers:
    L1, L2, L3 = l.net[0], l.net[2], l.net[4]
    model['layers'].append({'a': l.a, 'W1': r4(L1.weight), 'b1': r4(L1.bias), 'W2': r4(L2.weight), 'b2': r4(L2.bias),
                            'W3': r4(L3.weight), 'b3': r4(L3.bias)})
model['data'] = np.round(X[:300].numpy(), 3).tolist()          # 300 training points, to draw next to the density
json.dump(model, open('src/widgets/generative/flowModel.json', 'w'), separators=(',', ':'))

# reference values for the browser test: ln p, z, per-layer log-dets at a few points (from the float32 model)
pts = torch.tensor([[0.0, 0.0], [-1.0, 0.5], [1.0, -0.5], [0.5, 1.0], [-1.2, -1.0], [2.0, 2.0]])
ref = []
with torch.no_grad():
    for p in pts:
        x = p[None]
        dets, cur = [], x
        for l in layers:
            cur, d = l(cur)
            dets.append(round(float(d[0]), 5))
        lpp = float(log_prob(x)[0])
        ref.append({'x': p.tolist(), 'z': [round(float(v), 5) for v in cur[0]], 'logdets': dets, 'logp': round(lpp, 5)})
json.dump(ref, open('tests/data/P8.6-flow-reference.json', 'w'))
for r in ref:
    print(r['x'], 'ln p = %.3f' % r['logp'], 'sum logdet = %.3f' % sum(r['logdets']))
# integral of p over a wide box, by a grid
gx = np.linspace(-5, 5, 401)
GX, GY = np.meshgrid(gx, gx)
with torch.no_grad():
    P = np.exp(log_prob(torch.tensor(np.stack([GX.ravel(), GY.ravel()], 1), dtype=torch.float32))[0].numpy())
print('integral of p over [-5,5]^2: %.4f' % (P.sum() * (gx[1] - gx[0]) ** 2))
