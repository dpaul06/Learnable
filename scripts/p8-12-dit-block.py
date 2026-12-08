"""P8.12: a DiT block with adaLN-Zero and the flow-matching loss, in PyTorch (the lesson's Code tab).

The code between the markers is the block shown in the lesson, so its printed output is a real run.
Run: python3 scripts/p8-12-dit-block.py
"""
# ---- begin lesson block ----
import torch, torch.nn as nn
torch.manual_seed(0)
d = 96

ada = nn.Sequential(
    nn.SiLU(),
    nn.Linear(d, 6 * d))
nn.init.zeros_(ada[1].weight)
nn.init.zeros_(ada[1].bias)
ln = nn.LayerNorm(
    d, elementwise_affine=False)
attn = nn.MultiheadAttention(
    d, 4, batch_first=True)
mlp = nn.Sequential(
    nn.Linear(d, 4 * d),
    nn.GELU(),
    nn.Linear(4 * d, d))

def block(x, c):
    # x: (B, T, d), c: (B, d)
    p = ada(c)[:, None]
    s1, g1, a1, s2, g2, a2 = (
        p.chunk(6, -1))
    h = ln(x) * (1 + g1) + s1
    x = x + a1 * attn(h, h, h)[0]
    h = ln(x) * (1 + g2) + s2
    return x + a2 * mlp(h)

x = torch.randn(8, 64, d)
c = torch.randn(8, d)  # t, class
same = torch.equal(block(x,c), x)
print("identity at start:", same)

# pretend some training
nn.init.normal_(
    ada[1].weight, std=0.02)
same = torch.equal(block(x,c), x)
print("after training:", same)
# ---- end lesson block ----
n = lambda m: sum(q.numel() for q in m.parameters())
print("share of weights in ada: %.2f" % (n(ada) / (n(ada) + n(attn) + n(mlp))))
