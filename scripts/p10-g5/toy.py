"""P10.G5: Elhage et al. 2022 toy model of superposition: n=5 features, m=2 hidden dims, ReLU output.
x_i = 0 with prob S else U[0,1]; h = W x; x' = ReLU(W^T h + b); loss = sum_i I_i (x_i - x'_i)^2."""
import torch
torch.set_num_threads(2)
n, m = 5, 2
def batch(k, S, gen):
    x = torch.rand(k, n, generator=gen)
    return x * (torch.rand(k, n, generator=gen) >= S).float()
def train(S, imp, seed, steps=5000, bs=2048):
    g = torch.Generator().manual_seed(seed)
    W = torch.nn.Parameter(torch.randn(m, n, generator=g) * 0.3)
    b = torch.nn.Parameter(torch.zeros(n))
    opt = torch.optim.AdamW([W, b], lr=1e-2, weight_decay=0.0)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, steps)
    I = torch.tensor(imp, dtype=torch.float32)
    for t in range(steps):
        x = batch(bs, S, g)
        xp = torch.relu(x @ W.T @ W + b)
        loss = ((x - xp) ** 2 * I).sum(1).mean()
        opt.zero_grad(); loss.backward(); opt.step(); sched.step()
    ge = torch.Generator().manual_seed(12345)
    with torch.no_grad():
        x = batch(100000, S, ge); xp = torch.relu(x @ W.T @ W + b)
        ev = ((x - xp) ** 2 * I).sum(1).mean().item()
    return W.detach().numpy(), b.detach().numpy(), ev
