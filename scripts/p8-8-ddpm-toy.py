"""P8.8 toy DDPM: trains the small noise-prediction network of the signature widget and exports it.

Run (CPU, about 45 s):  python3 scripts/p8-8-ddpm-toy.py
Writes src/widgets/generative/ddpmMoonsNet.json: the 200 training points, the schedule settings, the weights of the
network eps_theta(x, t) (rounded to 4 decimals) and reference inputs/outputs that the tests compare the TypeScript code to.

Data: 200 points of a two-moons shape generated here with a fixed seed (own synthetic data), centred and scaled by one
number so that the overall standard deviation of all coordinates is 1.
Schedule: linear beta from 1e-4 * (1000/T) to 0.02 * (1000/T) over T = 100 steps, so that abar_T is tiny, as for T = 1000.
Network: input (x1, x2, 9 time features) -> 64 -> 64 -> 64 -> 2 with SiLU, 9218 numbers.
Training: L_simple (Eq. 14 of Ho et al. 2020), batch 512 from the 200 points, Adam, learning rate 2e-3 with cosine decay, 20000 steps.
"""
import json
import pathlib
import time

import numpy as np
import torch
import torch.nn as nn

OUT = pathlib.Path(__file__).resolve().parent.parent / "src/widgets/generative/ddpmMoonsNet.json"
T = 100
N_TRAIN = 200
STEPS = 20000
FREQ = [1, 2, 4, 8]


def moons(n, seed, noise=0.06):
    rng = np.random.default_rng(seed)
    n1 = n // 2
    n2 = n - n1
    a = rng.uniform(0, np.pi, n1)
    b = rng.uniform(0, np.pi, n2)
    x = np.r_[np.c_[np.cos(a), np.sin(a)], np.c_[1 - np.cos(b), 0.5 - np.sin(b)]]
    return x + rng.normal(0, noise, x.shape)


def schedule(T):
    s = 1000 / T
    beta = np.linspace(1e-4 * s, 0.02 * s, T)
    return beta, 1 - beta, np.cumprod(1 - beta)


def temb(t):
    u = t.float() / T
    f = [u[:, None]]
    for k in FREQ:
        f += [torch.sin(np.pi * k * u)[:, None], torch.cos(np.pi * k * u)[:, None]]
    return torch.cat(f, 1)


class Net(nn.Module):
    def __init__(s, h=64):
        super().__init__()
        s.l1, s.l2, s.l3, s.l4 = nn.Linear(11, h), nn.Linear(h, h), nn.Linear(h, h), nn.Linear(h, 2)

    def forward(s, x, t):
        z = torch.cat([x, temb(t)], 1)
        for l in (s.l1, s.l2, s.l3):
            z = nn.functional.silu(l(z))
        return s.l4(z)


def np_forward(layers, x, t):
    """float64 NumPy forward pass with the rounded weights (what the browser computes)."""
    u = t / T
    feats = [u]
    for k in FREQ:
        feats += [np.sin(np.pi * k * u), np.cos(np.pi * k * u)]
    z = np.concatenate([x, np.array(feats)])
    for i, (W, b) in enumerate(layers):
        z = W @ z + b
        if i < 3:
            z = z / (1 + np.exp(-z))
    return z


def eps_exact(x, t, ab, X):
    a = ab[t - 1]
    d2 = ((x - np.sqrt(a) * X) ** 2).sum(-1)
    lw = -d2 / (2 * (1 - a))
    w = np.exp(lw - lw.max())
    w /= w.sum()
    return (x - np.sqrt(a) * (w @ X)) / np.sqrt(1 - a)


def main():
    beta, alpha, ab = schedule(T)
    X0 = moons(N_TRAIN, 0)
    mu = X0.mean(0)
    sd = float(X0.std())
    X = (X0 - mu) / sd
    Xt = torch.tensor(X, dtype=torch.float32)
    abt = torch.tensor(ab, dtype=torch.float32)

    torch.manual_seed(0)
    torch.set_num_threads(2)
    net = Net()
    opt = torch.optim.Adam(net.parameters(), lr=2e-3)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, STEPS)
    t0 = time.time()
    for i in range(STEPS):
        x0 = Xt[torch.randint(0, N_TRAIN, (512,))]
        t = torch.randint(1, T + 1, (512,))
        e = torch.randn(512, 2)
        a = abt[t - 1][:, None]
        xt = a.sqrt() * x0 + (1 - a).sqrt() * e
        loss = ((e - net(xt, t)) ** 2).mean()
        opt.zero_grad()
        loss.backward()
        opt.step()
        sched.step()
        if i % 4000 == 0 or i == STEPS - 1:
            print(f"step {i:5d}  L_simple {loss.item():.4f}  {time.time() - t0:.0f} s", flush=True)

    layers = []
    for l in (net.l1, net.l2, net.l3, net.l4):
        W = np.round(l.weight.detach().numpy().astype(np.float64), 4)
        b = np.round(l.bias.detach().numpy().astype(np.float64), 4)
        layers.append((W, b))
    n_params = sum(W.size + b.size for W, b in layers)

    rng = np.random.default_rng(5)
    refs = []
    for x1, x2, t in [(0.3, -0.2, 1), (1.1, 0.4, 20), (-0.5, 0.9, 50), (2.0, -1.5, 80), (0.0, 0.0, 100), (-2.2, 1.3, 7)]:
        x = np.array([x1, x2])
        refs.append({"x": [x1, x2], "t": t, "net": np_forward(layers, x, t).round(6).tolist(),
                     "exact": eps_exact(x, t, ab, np.round(X, 4)).round(6).tolist()})
    out = {
        "T": T,
        "freq": FREQ,
        "beta_first": float(beta[0]),
        "beta_last": float(beta[-1]),
        "abar_T": float(ab[-1]),
        "center": mu.round(6).tolist(),
        "scale": round(sd, 6),
        "train": np.round(X, 4).tolist(),
        "layers": [{"W": W.flatten().tolist(), "b": b.tolist(), "out": W.shape[0], "in": W.shape[1]} for W, b in layers],
        "refs": refs,
        "n_params": int(n_params),
    }
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print("parameters:", n_params, " file bytes:", OUT.stat().st_size)

    # a quick quality check: sample with the rounded weights and compare with fresh data
    g = np.random.default_rng(1)
    x = g.normal(size=(1000, 2))
    for t in range(T, 0, -1):
        e = np.array([np_forward(layers, p, t) for p in x])
        m = (x - beta[t - 1] / np.sqrt(1 - ab[t - 1]) * e) / np.sqrt(alpha[t - 1])
        if t > 1:
            m = m + np.sqrt(beta[t - 1]) * g.normal(size=x.shape)
        x = m
    F = (moons(5000, 123) - mu) / sd

    def nn_dist(a, b):
        return np.sqrt(((a[:, None] - b[None]) ** 2).sum(-1)).min(1)

    print("samples within 0.15 of fresh data:", float((nn_dist(x, F) < 0.15).mean()))
    print("mean distance to nearest training point:", float(nn_dist(x, X).mean()))


if __name__ == "__main__":
    main()
