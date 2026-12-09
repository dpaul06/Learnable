"""P10.D5: a GRPO loss for one group, in PyTorch, on made-up token probabilities (CPU only).
The lesson's Code tab shows this code (lines kept short for phones) and its printed output.
Run from the repository root with CUDA hidden: CUDA_VISIBLE_DEVICES= python3 scripts/p10-d5-grpo-loss.py
"""
import torch

torch.set_num_threads(1)


def grpo_loss(lp, old, ref, r,
              mask, eps, beta):
    # lp, old, ref: (G, T)
    # r: (G,)  mask: (G, T)
    s = r.std(unbiased=False)
    m = r.mean()
    a = (r - m) / (s + 1e-6)
    a = a[:, None]
    rho = (lp - old).exp()
    lo, hi = 1 - eps, 1 + eps
    cl = rho.clamp(lo, hi)
    st = torch.min(rho*a, cl*a)
    d = ref - lp
    kl = d.exp() - d - 1
    per = (st - beta * kl) * mask
    n = mask.sum(1)
    per = per.sum(1) / n
    return -per.mean()


T = torch.tensor
old = T([[.2, .5, .4],
         [.3, .25, .1],
         [.6, .2, .1],
         [.25, .4, .5]])
new = T([[.26, .55, .45],
         [.28, .22, .1],
         [.55, .18, .1],
         [.3, .45, .55]])
ref = T([[.1, .5, .4],
         [.3, .3, .1],
         [.6, .2, .1],
         [.2, .4, .45]])
mask = T([[1., 1, 1],
          [1, 1, 1],
          [1, 1, 0],
          [1, 1, 1]])
r = T([1., 0, 0, 1])

lp = new.log().requires_grad_()
loss = grpo_loss(lp, old.log(),
                 ref.log(), r,
                 mask, 0.2, 0.04)
loss.backward()
print(round(loss.item(), 4))
g = lp.grad.numpy().round(3)
print(g[0])
print(g[1])

same = grpo_loss(old.log(), old.log(), old.log(), r, mask, 0.2, 0.04)
print("no change, no KL:", round(same.item(), 4))
z = grpo_loss(new.log(), old.log(), ref.log(), T([1., 1, 1, 1]), mask, 0.2, 0.04)
print("all rewards equal:", round(z.item(), 4))
