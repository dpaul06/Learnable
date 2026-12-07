"""P8.12: a small trained flow-matching model on two moons, and one reflow step (Liu et al. 2023, Algorithm 1).

The code between the markers is the block shown in the lesson (so that its printed output is a real run). CPU only, about a
minute. Run: python3 scripts/p8-12-reflow.py
"""
# ---- begin lesson block ----
import numpy as np, torch
import torch.nn as nn
import sklearn.datasets as ds
torch.manual_seed(0)
np.random.seed(0)
h = 128

def data(n):  # two moons, (n, 2)
    x, _ = ds.make_moons(
        n, noise=0.06)
    c = torch.tensor([.5, .25])
    x = torch.tensor(x).float()
    return (x - c) * 2

def noise(n):
    return torch.randn(n, 2)

# input of the network: (x, t)
make_net = lambda: nn.Sequential(
    nn.Linear(3, h), nn.SiLU(),
    nn.Linear(h, h), nn.SiLU(),
    nn.Linear(h, h), nn.SiLU(),
    nn.Linear(h, 2))

def vel(net, x, t):
    z = torch.cat([x, t], 1)
    return net(z)

def train(pairs, steps=4000):
    # pairs(n) -> noise, data
    net = make_net()
    opt = torch.optim.Adam(
        net.parameters(), 2e-3)
    for _ in range(steps):
        a, b = pairs(512)
        t = torch.rand(512, 1)
        xt = (1 - t) * a + t * b
        v = vel(net, xt, t)
        err = v - (b - a)
        loss = (err ** 2).mean()
        opt.zero_grad()
        loss.backward()
        opt.step()
    return net

@torch.no_grad()
def euler(net, x, n):
    for i in range(n):
        t = x[:, :1] * 0 + i / n
        x = x + vel(net, x, t)/n
    return x

th = torch.arange(64)
th = th * 3.1416 / 64
dirs = torch.stack(
    [th.cos(), th.sin()])
def dist(a, b):  # sliced W1
    u = (a @ dirs).sort(0)[0]
    w = (b @ dirs).sort(0)[0]
    d = (u - w).abs()
    return d.mean().item()

def pairs1(n):
    return noise(n), data(n)
net1 = train(pairs1)

# reflow: net1's output as data
N = 40000
z0 = noise(N)
z1 = euler(net1, z0, 100)
def pairs2(n):
    i = torch.randint(0, N, (n,))
    return z0[i], z1[i]
net2 = train(pairs2)

test = noise(4000)
ref = data(4000)
print("  n plain reflow")
row = "%3d %.3f %.3f"
for n in (1, 2, 4, 20):
    p1 = euler(net1, test, n)
    p2 = euler(net2, test, n)
    a = dist(p1, ref)
    b = dist(p2, ref)
    print(row % (n, a, b))
# ---- end lesson block ----

@torch.no_grad()
def straightness(net, z0, n=100):
    x = z0.clone(); xs = [x]
    for i in range(n):
        t = torch.full((len(x), 1), i / n)
        x = x + net(torch.cat([x, t], 1)) / n
        xs.append(x)
    xs = torch.stack(xs)
    c = xs[-1] - xs[0]
    v = (xs[1:] - xs[:-1]) * n
    return (((v - c) ** 2).sum(2).mean(0).mean() / (c ** 2).sum(1).mean()).item()

print("noise vs data: %.3f" % dist(test, ref))
print("two data draws: %.3f" % dist(data(4000), ref))
print("plain 100 steps: %.3f" % dist(euler(net1, test, 100), ref))
print("reflow 100 steps: %.3f" % dist(euler(net2, test, 100), ref))
print("straightness plain %.3f, reflow %.3f" % (straightness(net1, test), straightness(net2, test)))
