"""P10.G4: the Code-tab snippet of the lesson, run for real (prints its output)."""
import torch
from transformers import GPT2LMHeadModel

sd = {k: v.detach() for k, v in GPT2LMHeadModel.from_pretrained('gpt2').state_dict().items()}
d, H, dh = 768, 12, 64


def mats(l):
    a = f"transformer.h.{l}.attn."
    W = sd[a + "c_attn.weight"]
    g = sd[f"transformer.h.{l}"
           ".ln_1.weight"][:, None]
    q, k, v = [
        (g * W[:, i*d:(i+1)*d])
        .reshape(d, H, dh)
        .permute(1, 0, 2)
        for i in range(3)]
    o = sd[a + "c_proj.weight"
           ].reshape(H, dh, d)
    return q, k, v, o


def kcomp(l1, h1, l2, h2):
    _, _, v1, o1 = mats(l1)
    q2, k2, _, _ = mats(l2)
    QK = q2[h2] @ k2[h2].T
    OV = v1[h1] @ o1[h1]
    num = (QK @ OV.T).norm()
    return num / (QK.norm() * OV.norm())


def copying(l, h):
    _, _, v, o = mats(l)
    ev = torch.linalg.eigvals(
        o[h] @ v[h])
    return ev.real.sum() / ev.abs().sum()


print(f"K 4.11 -> 5.5: {kcomp(4, 11, 5, 5):.3f}")
print(f"K 4.7  -> 5.5: {kcomp(4, 7, 5, 5):.3f}")
print(f"copy 5.5: {copying(5, 5):.2f}")
print(f"copy 11.3: {copying(11, 3):.2f}")
