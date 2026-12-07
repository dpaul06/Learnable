"""P8.3: train the small VAEs of the lesson on scikit-learn's 8x8 digits and export the widget data.

Run from the repository root:  python3 scripts/p8-3-vae.py
Needs PyTorch (2.9.1 was used) and NumPy; runs on the CPU in about a minute.
Writes src/widgets/generative/vaeDecoder.json, src/widgets/generative/vaeCodes.json and
tests/data/P8.3-reference.json, and prints every number the lesson quotes from a training run.
"""
import json, time
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F

lines = open('public/data/digits-8x8.txt').read().split()
y = np.array([int(l[0]) for l in lines])
X = np.array([[int(c, 17) for c in l[1:]] for l in lines]) / 16.0          # (1797, 64), floats 0 to 1
rng = np.random.default_rng(0)
idx = rng.permutation(len(X))
tr, te = idx[:1437], idx[1437:]                                             # 1437 train, 360 held out
Ttr, Tte = torch.tensor(X[tr], dtype=torch.float32), torch.tensor(X[te], dtype=torch.float32)


class VAE(nn.Module):
    def __init__(self, k=2, h=64):
        super().__init__()
        self.e = nn.Sequential(nn.Linear(64, h), nn.ReLU())
        self.mu, self.lv = nn.Linear(h, k), nn.Linear(h, k)                # mean and log-variance heads
        self.d = nn.Sequential(nn.Linear(k, h), nn.ReLU(), nn.Linear(h, h), nn.ReLU(), nn.Linear(h, 64))

    def forward(self, x):
        h = self.e(x)
        mu, lv = self.mu(h), self.lv(h)
        z = mu + torch.exp(0.5 * lv) * torch.randn_like(mu)                 # reparameterization
        rec = F.binary_cross_entropy_with_logits(self.d(z), x, reduction='none').sum(1)
        kl_dims = 0.5 * (lv.exp() + mu ** 2 - 1 - lv)                       # (batch, k)
        return rec, kl_dims.sum(1), kl_dims, mu


def evaluate(m, T, draws=200):
    r, k, kd = [], [], []
    with torch.no_grad():
        for s in range(draws):
            torch.manual_seed(1000 + s)
            rec, kl, kld, _ = m(T)
            r.append(rec.mean().item()); k.append(kl.mean().item()); kd.append(kld.mean(0))
    return float(np.mean(r)), float(np.mean(k)), torch.stack(kd).mean(0)


def train(k=2, epochs=150, beta=1.0, seed=0, lr0=2e-3, log_every=0):
    torch.manual_seed(seed)
    m = VAE(k)
    opt = torch.optim.Adam(m.parameters(), lr0)
    sch = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs)
    hist = []
    for ep in range(epochs):
        perm = torch.randperm(len(Ttr))
        for i in range(0, len(Ttr), 64):
            rec, kl, _, _ = m(Ttr[perm[i:i + 64]])
            loss = (rec + beta * kl).mean()
            opt.zero_grad(); loss.backward(); opt.step()
        sch.step()
        if log_every and ((ep + 1) % log_every == 0 or ep == 0):
            state = torch.get_rng_state()                                   # logging must not change the training run
            hist.append((ep + 1, *evaluate(m, Ttr, 20)[:2], *evaluate(m, Tte, 20)[:2]))
            torch.set_rng_state(state)
    return m, hist


if __name__ == '__main__':
    t0 = time.time()
    m, hist = train(2, log_every=25)
    print('epoch  train_rec train_kl test_rec test_kl')
    for h in hist:
        print(' '.join(f'{v:8.3f}' if i else f'{int(v):5d}' for i, v in enumerate(h)))
    r, k, _ = evaluate(m, Ttr); rt, kt, _ = evaluate(m, Tte)
    print(f'final train: rec {r:.2f} kl {k:.2f} elbo {-(r + k):.2f}')
    print(f'final test : rec {rt:.2f} kl {kt:.2f} elbo {-(rt + kt):.2f}')
    p = Tte.clamp(1e-7, 1 - 1e-7)
    print('BCE of perfect reconstruction (test):', round(-(Tte * p.log() + (1 - Tte) * (1 - p).log()).sum(1).mean().item(), 2))
    print('encoder params', sum(p.numel() for mod in (m.e, m.mu, m.lv) for p in mod.parameters()),
          'decoder params', sum(p.numel() for p in m.d.parameters()))

    # export the decoder, the codes of the held-out digits, and reference outputs for the widget test
    rnd = lambda a, n: np.round(np.asarray(a, dtype=np.float64), n).tolist()
    dec = {}
    for name, i in (('1', 0), ('2', 2), ('3', 4)):
        dec['W' + name] = rnd(m.d[i].weight.detach().numpy(), 4)
        dec['b' + name] = rnd(m.d[i].bias.detach().numpy(), 4)
    json.dump(dec, open('src/widgets/generative/vaeDecoder.json', 'w'), separators=(',', ':'))
    with torch.no_grad():
        mu = m.mu(m.e(Tte)).numpy()
    order = np.argsort(y[te], kind='stable')
    CH = '0123456789abcdefg'
    codes = {'labels': ''.join(str(y[te][i]) for i in order), 'mu': rnd(mu[order], 3),
             'pix': [''.join(CH[int(round(v * 16))] for v in X[te][i]) for i in order]}
    json.dump(codes, open('src/widgets/generative/vaeCodes.json', 'w'), separators=(',', ':'))
    refz = [[0, 0], [1.5, -1], [-2, 2], [0.3, -0.7]]
    with torch.no_grad():
        rp = torch.sigmoid(m.d(torch.tensor(refz, dtype=torch.float32))).numpy()
    json.dump({'z': refz, 'probs': rnd(rp, 4), 'note': 'PyTorch float32 decoder with full-precision weights'},
              open('tests/data/P8.3-reference.json', 'w'))
    print('held-out digits per class', np.bincount(y[te]).tolist(), 'code mean', mu.mean(0).round(3).tolist(), 'std', mu.std(0).round(3).tolist())

    # the weight of the KL term (beta) on the same 2-D model
    print('beta  test_rec test_kl')
    for beta in (0.25, 1.0, 2.0, 4.0):
        mb, _ = train(2, beta=beta)
        r, k, _ = evaluate(mb, Tte)
        print(f'{beta:5} {r:8.2f} {k:7.2f}')

    # a larger latent: how many dimensions does the model use?
    m16, _ = train(16)
    r, k, kd = evaluate(m16, Tte)
    print(f'k=16 test: rec {r:.2f} kl {k:.2f}; KL per dimension:', [round(v, 2) for v in kd.tolist()])
    print('dimensions with KL below 0.05:', int((kd < 0.05).sum()))
    print('seconds', round(time.time() - t0))
