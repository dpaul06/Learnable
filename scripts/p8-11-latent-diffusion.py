"""P8.11: train the tiny latent diffusion model of the lesson and export the widget data.

Run from the repository root:  python3 scripts/p8-11-latent-diffusion.py
Needs PyTorch (2.9.1 was used), NumPy and scikit-learn (only for the quality check); CPU only, about a minute.
Steps: (1) retrain the P8.3 VAE (scripts/p8-3-vae.py, seed 0: its decoder equals src/widgets/generative/vaeDecoder.json);
(2) encode the 1437 training digits to 2-D codes (the encoder means); (3) train a small class-conditional noise-predicting
network on those codes (the "U-Net" of the toy); (4) export it and reference outputs for tests/P8.11.spec.ts.
Writes src/widgets/generative/latentDiffusionNet.json and tests/data/P8.11-reference.json; prints every number the lesson quotes.
"""
import importlib.util, json, time, base64, sys
import numpy as np, torch, torch.nn as nn

spec = importlib.util.spec_from_file_location('vae', 'scripts/p8-3-vae.py')
vae = importlib.util.module_from_spec(spec); spec.loader.exec_module(vae)

T = 100
BETA = np.linspace(1e-3, 0.2, T)                  # the schedule of the P8.7 widget (100 steps)
ALPHA = 1 - BETA
AB = np.cumprod(ALPHA)
NF, H, NEMB, NCLS = 8, 128, 8, 10                 # time frequencies, hidden width, embedding size, digit classes
P_DROP = 0.1                                      # share of training steps with the label replaced by "empty" (index 10)
NIN = 2 + 1 + 2 * NF + NEMB

t0 = time.time()
vm, _ = vae.train(2)                              # the P8.3 VAE, same seed
with torch.no_grad():
    Z = vm.mu(vm.e(vae.Ttr))                      # (1437, 2) encoder means of the training digits
    Zte = vm.mu(vm.e(vae.Tte))
ytr = torch.tensor(vae.y[vae.tr]); yte = vae.y[vae.te]
print('vae+encode secs', round(time.time() - t0, 1), 'latent std', Z.std(0).numpy().round(3).tolist())
ab_t = torch.tensor(AB, dtype=torch.float32)
shipped = json.load(open('src/widgets/generative/vaeDecoder.json'))            # the decoder P8.3 ships (read only)
dev = max(np.abs(vm.d[i].weight.detach().numpy().round(4) - np.array(shipped['W' + k])).max() for i, k in ((0, '1'), (2, '2'), (4, '3')))
print('largest difference between the retrained VAE decoder and the shipped one (4 decimals):', float(dev))


def temb(t):
    u = t.float()[:, None] / T
    k = torch.arange(1, NF + 1, dtype=torch.float32)[None, :]
    return torch.cat([u, torch.sin(2 * np.pi * k * u), torch.cos(2 * np.pi * k * u)], 1)


class Net(nn.Module):
    """eps_theta(z_t, t, y): a class embedding tau(y) (11 rows, row 10 = empty prompt) joins z_t and the time features."""
    def __init__(self):
        super().__init__()
        self.emb = nn.Embedding(NCLS + 1, NEMB)
        self.l1, self.l2, self.l3 = nn.Linear(NIN, H), nn.Linear(H, H), nn.Linear(H, 2)
        self.act = nn.SiLU()

    def forward(self, z, t, y):
        h = self.act(self.l1(torch.cat([z, temb(t), self.emb(y)], 1)))
        return self.l3(self.act(self.l2(h)))


def train(steps=30000, seed=0):
    torch.manual_seed(seed)
    m = Net(); ema = Net(); ema.load_state_dict(m.state_dict())
    opt = torch.optim.Adam(m.parameters(), 2e-3)
    sch = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps)
    for s in range(steps):
        i = torch.randint(0, len(Z), (256,))
        z0, y = Z[i], ytr[i].clone()
        y[torch.rand(256) < P_DROP] = NCLS
        t = torch.randint(1, T + 1, (256,))
        eps = torch.randn_like(z0)
        a = ab_t[t - 1][:, None]
        zt = a.sqrt() * z0 + (1 - a).sqrt() * eps
        loss = ((m(zt, t, y) - eps) ** 2).mean()
        opt.zero_grad(); loss.backward(); opt.step(); sch.step()
        with torch.no_grad():
            for pe, pm in zip(ema.parameters(), m.parameters()):
                pe.mul_(0.995).add_(pm, alpha=0.005)
    return ema


def quant(net):
    """Weights to int8 with one float16 scale per output row, biases and the embedding to float16; the net keeps the
    rounded values (as in scripts/p8-7-diffusion.py) so PyTorch and the browser use the same numbers."""
    packed = []
    with torch.no_grad():
        net.emb.weight.copy_(net.emb.weight.half().float())
        for nm in ['l1', 'l2', 'l3']:
            l = getattr(net, nm)
            sc = (l.weight.abs().amax(1) / 127).half().float().clamp_min(1e-8)
            q = torch.round(l.weight / sc[:, None]).clamp(-127, 127)
            l.weight.copy_(q * sc[:, None]); l.bias.copy_(l.bias.half().float())
            packed.append((q.to(torch.int8).numpy(), sc.numpy().astype(np.float16), l.bias.numpy().astype(np.float16)))
    return net, packed


@torch.no_grad()
def sample(net, zT, zs, y, s=1.0, keep=False):
    """Reverse chain. y: tensor of class ids. s = guidance scale: eps = eps_empty + s (eps_y - eps_empty); s = 1 is plain eps_y."""
    z = zT.clone(); traj = [z.clone()]
    empty = torch.full_like(y, NCLS)
    for t in range(T, 0, -1):
        tt = torch.full((len(z),), t)
        ey = net(z, tt, y)
        e = ey if s == 1.0 else net(z, tt, empty) + s * (ey - net(z, tt, empty))
        a, ab, b = ALPHA[t - 1], AB[t - 1], BETA[t - 1]
        z = (z - b / np.sqrt(1 - ab) * e) / np.sqrt(a)
        if t > 1: z = z + np.sqrt(b) * zs[t - 2]
        traj.append(z.clone())
    return (z, traj) if keep else z


def decode(z):
    with torch.no_grad():
        return torch.sigmoid(vm.d(z)).numpy()


if __name__ == '__main__':
    steps = int(sys.argv[1]) if len(sys.argv) > 1 else 30000
    t1 = time.time()
    net, packed = quant(train(steps))
    print('train secs', round(time.time() - t1), 'params', sum(p.numel() for p in net.parameters()))
    from sklearn.linear_model import LogisticRegression
    Xtr, Xte = vae.Ttr.numpy(), vae.Tte.numpy()
    clf = LogisticRegression(max_iter=3000).fit(Xtr, vae.y[vae.tr])
    print('classifier held-out accuracy on real digits', round(clf.score(Xte, yte), 4))
    print('classifier accuracy on the DECODED held-out codes (VAE reconstructions)', round((clf.predict(decode(Zte)) == yte).mean(), 4))
    n = 1000
    g = torch.Generator().manual_seed(2)
    zT = torch.randn(n, 2, generator=g); zs = [torch.randn(n, 2, generator=g) for _ in range(T - 1)]
    yy = torch.arange(n) % NCLS
    for s in (1.0, 2.0, 3.0, 5.0, 8.0):
        out = sample(net, zT, zs, yy, s)
        p = clf.predict_proba(decode(out))
        print(f's={s}: decoded class matches the prompt {(p.argmax(1) == yy.numpy()).mean():.3f}; mean max prob {p.max(1).mean():.3f}; latent mean {out.mean(0).numpy().round(2).tolist()} std {out.std(0).numpy().round(2).tolist()}')
    # prior draws of the VAE (P8.3) for comparison: no conditioning, decode N(0, I)
    pz = torch.randn(n, 2, generator=g)
    p = clf.predict_proba(decode(pz))
    print('VAE prior draws: mean max prob', round(p.max(1).mean(), 3))
    # unconditional diffusion samples (all prompts empty)
    out = sample(net, zT, zs, torch.full((n,), NCLS), 1.0)
    p = clf.predict_proba(decode(out))
    print('empty prompt, s=1: mean max prob', round(p.max(1).mean(), 3), 'latent std', out.std(0).numpy().round(2).tolist())
    # how far from a real code: nearest training code distance
    d = torch.cdist(out, Z).min(1).values
    dr = torch.cdist(Zte, Z).min(1).values
    dp = torch.cdist(pz, Z).min(1).values
    print('median nearest-training-code distance: diffusion', round(d.median().item(), 3), 'held-out real', round(dr.median().item(), 3), 'prior draws', round(dp.median().item(), 3))
    print('share of draws farther than 0.5 from any training code: diffusion', round((d > .5).float().mean().item(), 3), 'prior', round((dp > .5).float().mean().item(), 3), 'held-out', round((dr > .5).float().mean().item(), 3))
    # ---- export: embedding (float16) then per layer int8 weights, float16 row scales, float16 biases
    blob = net.emb.weight.detach().numpy().astype(np.float16).tobytes() + b''.join(q.tobytes() + sc.tobytes() + bi.tobytes() for q, sc, bi in packed)
    json.dump({'T': T, 'H': H, 'NF': NF, 'NEMB': NEMB, 'NCLS': NCLS, 'b64': base64.b64encode(blob).decode()},
              open('src/widgets/generative/latentDiffusionNet.json', 'w'), separators=(',', ':'))
    print('weights bytes', len(blob), 'json bytes', len(base64.b64encode(blob)) + 60)
    # ---- reference outputs for the browser test
    g = torch.Generator().manual_seed(3)
    zq = torch.randn(6, 2, generator=g); tq = torch.tensor([1, 7, 30, 50, 88, 100]); yq = torch.tensor([0, 3, 7, 10, 5, 9])
    with torch.no_grad(): eq = net(zq, tq, yq)
    runs = []
    for y0, s in ((7, 3.0), (3, 1.0)):
        zT1 = torch.randn(1, 2, generator=g); zs1 = [torch.randn(1, 2, generator=g) for _ in range(T - 1)]
        fin, traj = sample(net, zT1, zs1, torch.tensor([y0]), s, keep=True)
        runs.append({'y': y0, 's': s, 'zT': zT1[0].tolist(), 'zs': [z[0].tolist() for z in zs1], 'traj': [z[0].tolist() for z in traj],
                     'image': decode(fin)[0].tolist()})
    zdec = torch.tensor([[0, 0], [1.5, -1], [-2, 2]], dtype=torch.float32)
    json.dump({'z': zq.tolist(), 't': tq.tolist(), 'y': yq.tolist(), 'eps': eq.tolist(), 'runs': runs,
               'dec_z': zdec.tolist(), 'dec': decode(zdec).tolist()}, open('tests/data/P8.11-reference.json', 'w'))
    print('total secs', round(time.time() - t0))
