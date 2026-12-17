"""P10.G4: the Code-tab snippet of the lesson, run for real (prints its output). Run after update_json_precision.py is not needed."""
import torch
from transformers import GPT2LMHeadModel

m = GPT2LMHeadModel.from_pretrained('gpt2')
sd = {k: v.detach().double() for k, v in m.state_dict().items()}
d, H, dh = 768, 12, 64
T = "transformer."


def mats(l):
    b = f"{T}h.{l}."
    at = b + "attn."
    W = sd[at + "c_attn.weight"]
    g = sd[b + "ln_1.weight"]
    g = g[:, None]
    q, k, v = [
        (g * W[:, i*d:(i+1)*d])
        .reshape(d, H, dh)
        .permute(1, 0, 2)
        for i in range(3)]
    o = sd[at + "c_proj.weight"]
    o = o.reshape(H, dh, d)
    return q, k, v, o


def kcomp(l1, h1, l2, h2):
    _, _, v1, o1 = mats(l1)
    q2, k2, _, _ = mats(l2)
    QK = q2[h2] @ k2[h2].T
    OV = v1[h1] @ o1[h1]
    num = (QK @ OV.T).norm()
    den = QK.norm() * OV.norm()
    return num / den


E = sd[T + "wte.weight"]
gf = sd[T + "ln_f.weight"]
UE = (gf[:, None] * E.T) @ E


def copying(l, h):
    _, _, v, o = mats(l)
    M = o[h] @ UE @ v[h]
    ev = torch.linalg.eigvals(M)
    s = ev.real.sum()
    return s / ev.abs().sum()


print(f"K 4.11 -> 5.5: {kcomp(4, 11, 5, 5):.3f}")
print(f"K 4.7  -> 5.5: {kcomp(4, 7, 5, 5):.3f}")
print(f"copy 5.5: {copying(5, 5):.2f}")
print(f"copy 4.11: {copying(4, 11):.2f}")
