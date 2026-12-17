"""P10.G4: recompute only the Q-, K- and V-composition tables of headExplorer.json (two characters per score).

Run from the repository root: python3 scripts/p10-g4/make_comp_json.py  (same code as make_head_explorer_json.py, section 4).
"""
import json
import numpy as np
import torch
from transformers import GPT2LMHeadModel

torch.set_num_threads(4)
model = GPT2LMHeadModel.from_pretrained('gpt2').eval()
NL, NH, D, DH = 12, 12, 768, 64
ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'


def q4096(v, scale):
    k = int(min(4095, max(0, round(float(v) / scale * 4095))))
    return ALPHA[k // 64] + ALPHA[k % 64]


sd = {k_: v.detach().double() for k_, v in model.state_dict().items()}


def head_mats(l):
    W = sd[f'transformer.h.{l}.attn.c_attn.weight']
    g = sd[f'transformer.h.{l}.ln_1.weight'][:, None]
    Wq, Wk, Wv = [(g * W[:, i * D:(i + 1) * D]).reshape(D, NH, DH).permute(1, 0, 2) for i in range(3)]
    Wo = sd[f'transformer.h.{l}.attn.c_proj.weight'].reshape(NH, DH, D)
    return Wq, Wk, Wv, Wo


P = [head_mats(l) for l in range(NL)]
G = []
for l in range(NL):
    Wq, Wk, Wv, Wo = P[l]
    G.append((Wq.transpose(1, 2) @ Wq, Wk.transpose(1, 2) @ Wk, Wv.transpose(1, 2) @ Wv, Wo @ Wo.transpose(1, 2)))


def comp_all(kind, l1, l2):
    Wq1, Wk1, Wv1, Wo1 = P[l1]
    Wq2, Wk2, Wv2, Wo2 = P[l2]
    Gq1, Gk1, Gv1, Go1 = G[l1]
    Gq2, Gk2, Gv2, Go2 = G[l2]
    if kind == 'K':
        M = torch.einsum('apd,bdq->abqp', Wo1, Wk2)
        n2 = (torch.einsum('bij,abjk->abik', Gq2, M) * torch.einsum('abij,ajk->abik', M, Gv1)).sum((-1, -2))
        nA = torch.einsum('bij,bji->b', Gq2, Gk2)[None, :]
        nB = torch.einsum('aij,aji->a', Gv1, Go1)[:, None]
    elif kind == 'Q':
        M = torch.einsum('apd,bdq->abqp', Wo1, Wq2)
        n2 = (torch.einsum('bij,abjk->abik', Gk2, M) * torch.einsum('abij,ajk->abik', M, Gv1)).sum((-1, -2))
        nA = torch.einsum('bij,bji->b', Gq2, Gk2)[None, :]
        nB = torch.einsum('aij,aji->a', Gv1, Go1)[:, None]
    else:
        M = torch.einsum('apd,bdq->abpq', Wo1, Wv2)
        n2 = (torch.einsum('aij,abjk->abik', Gv1, M) * torch.einsum('abij,bjk->abik', M, Go2)).sum((-1, -2))
        nA = torch.einsum('aij,aji->a', Gv1, Go1)[:, None]
        nB = torch.einsum('bij,bji->b', Gv2, Go2)[None, :]
    return (n2 / (nA * nB)).sqrt().numpy()


comp = {}
for kind in 'KQV':
    S = np.zeros((NL, NH, NL, NH))
    for l1 in range(NL - 1):
        for l2 in range(l1 + 1, NL):
            S[l1, :, l2, :] = comp_all(kind, l1, l2)
    comp[kind] = S
q = 'src/widgets/llm/headExplorer.json'
data = json.load(open(q))
data['comp'] = {kd: ''.join(q4096(v, 0.25) for v in comp[kd].reshape(-1)) for kd in 'KQV'}
open(q, 'w').write(json.dumps(data, separators=(',', ':')))
print('K 4.11 -> 5.5: %.4f' % comp['K'][4, 11, 5, 5], ' 4.7 -> 5.5: %.4f' % comp['K'][4, 7, 5, 5])
for tgt in [(5, 5), (6, 9), (5, 1), (7, 10), (7, 2)]:
    col = sorted(((comp['K'][a_, b_, tgt[0], tgt[1]], f'{a_}.{b_}') for a_ in range(tgt[0]) for b_ in range(NH)), reverse=True)
    print('K into', tgt, [(n, round(float(v), 3)) for v, n in col[:3]])
