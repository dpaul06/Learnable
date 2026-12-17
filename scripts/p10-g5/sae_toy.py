"""P10.G5: sparse autoencoder on the 2-D hidden layer of a toy superposition model (ground truth known)."""
import torch
torch.set_num_threads(2)
def make_data(W, S, N, seed):
    g = torch.Generator().manual_seed(seed)
    n = W.shape[1]
    x = torch.rand(N, n, generator=g) * (torch.rand(N, n, generator=g) >= S).float()
    return x, x @ W.T
def train_sae(h, d, lam, seed=0, steps=4000, lr=3e-3):
    g = torch.Generator().manual_seed(seed)
    m = h.shape[1]
    Wd = torch.nn.Parameter(torch.randn(m, d, generator=g))
    with torch.no_grad(): Wd /= Wd.norm(dim=0, keepdim=True)
    We = torch.nn.Parameter(Wd.detach().T.clone()); be = torch.nn.Parameter(torch.zeros(d)); bd = torch.nn.Parameter(torch.zeros(m))
    opt = torch.optim.Adam([Wd, We, be, bd], lr=lr)
    N = h.shape[0]
    for t in range(steps):
        x = h[torch.randint(0, N, (1024,), generator=g)]
        f = torch.relu((x - bd) @ We.T + be); r = f @ Wd.T + bd
        loss = ((x - r) ** 2).sum(1).mean() + lam * (f * Wd.norm(dim=0)).sum(1).mean()
        opt.zero_grad(); loss.backward(); opt.step()
    return We.detach(), be.detach(), Wd.detach(), bd.detach()
def evaluate(h, We, be, Wd, bd, Wtrue):
    f = torch.relu((h - bd) @ We.T + be); r = f @ Wd.T + bd
    mse = ((h - r) ** 2).sum(1).mean().item(); var = ((h - h.mean(0)) ** 2).sum(1).mean().item()
    l0 = (f > 0).float().sum(1).mean().item()
    dead = int(((f > 0).float().mean(0) == 0).sum().item())
    dn = Wd / Wd.norm(dim=0, keepdim=True).clamp_min(1e-9); tn = Wtrue / Wtrue.norm(dim=0, keepdim=True)
    rec = int(((tn.T @ dn).max(1).values >= 0.97).sum().item())
    return dict(mse_rel=mse / var, l0=l0, dead=dead, recovered=rec)
