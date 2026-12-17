"""P10.G4: rewrite the scores of headExplorer.json with 5 decimals (from full_scores.npy, saved by make_head_explorer_json.py),
replace the copying score by the token-space one, and pack the composition tables with three characters (18 bits) per score.

Run from the repository root after make_head_explorer_json.py and make_patching_json.py:  python3 scripts/p10-g4/update_json_precision.py

Token-space copying score (Elhage et al. 2021; Olsson et al. 2022): the OV circuit seen from tokens to logits is
E W_V W_O U (E: embedding table, U: unembedding with the final norm's scale), a 50257 x 50257 matrix of rank at most 64.
Its nonzero eigenvalues are those of the 64 x 64 matrix W_O (U E) W_V, and the score is sum(eigenvalues) / sum(|eigenvalues|).
The learned scales of the layer norms are folded in; centring and rescaling are ignored.
"""
import json

import numpy as np
import torch
from transformers import GPT2LMHeadModel

torch.set_num_threads(4)
ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
NL, NH, D, DH = 12, 12, 768, 64
model = GPT2LMHeadModel.from_pretrained('gpt2').eval()
sd = {k: v.detach().double() for k, v in model.state_dict().items()}
E = sd['transformer.wte.weight']  # 50257 x 768
gf = sd['transformer.ln_f.weight']
UE = (gf[:, None] * E.T) @ E  # 768 x 768
copy = np.zeros((NL, NH))
for l in range(NL):
    W = sd[f'transformer.h.{l}.attn.c_attn.weight']
    g = sd[f'transformer.h.{l}.ln_1.weight'][:, None]
    Wv = (g * W[:, 2 * D:]).reshape(D, NH, DH).permute(1, 0, 2)
    Wo = sd[f'transformer.h.{l}.attn.c_proj.weight'].reshape(NH, DH, D)
    for h in range(NH):
        ev = torch.linalg.eigvals(Wo[h] @ UE @ Wv[h])
        copy[l, h] = (ev.real.sum() / ev.abs().sum()).item()

full = np.load('scripts/p10-g4/full_scores.npy', allow_pickle=True).item()
q = 'src/widgets/llm/headExplorer.json'
data = json.load(open(q))


def r5(x):
    return [None if np.isnan(v) else round(float(v), 5) for v in np.asarray(x).reshape(-1)]


S = data['scores']
S['ind'], S['prev'] = r5(full['ind']), r5(full['prev'])
S['copy'] = r5(copy)
S['copyResidual'] = r5(full['copy'])  # the earlier residual-space eigenvalue score, kept for the record
S['ablRepZero'], S['ablRepMean'] = r5(full['abl_rep']['zero']), r5(full['abl_rep']['mean'])
S['ablIoiZero'], S['ablIoiMean'] = r5(full['abl_ioi']['zero']), r5(full['abl_ioi']['mean'])


def q18(v, scale=0.25):
    k = int(min(262143, max(0, round(float(v) / scale * 262143))))
    return ALPHA[k // 4096] + ALPHA[(k // 64) % 64] + ALPHA[k % 64]


data['comp'] = {kd: ''.join(q18(v) for v in full['comp'][kd].reshape(-1)) for kd in 'KQV'}
data['meta']['compChars'] = 3
open(q, 'w').write(json.dumps(data, separators=(',', ':')))
top = sorted(((copy[l, h], f'{l}.{h}') for l in range(NL) for h in range(NH)), reverse=True)
print('token-space copying: top', [(n, round(v, 3)) for v, n in top[:8]])
print('count > 0.9', int((copy > 0.9).sum()), ' count > 0', int((copy > 0).sum()))
for hh in [(5, 5), (6, 9), (5, 1), (7, 10), (7, 2), (4, 11), (3, 0), (0, 1), (9, 9), (10, 0)]:
    print(hh, round(copy[hh], 3), 'residual-space', round(full['copy'][hh], 3))
print('rank of 5.5 among 144:', 1 + int((copy > copy[5, 5]).sum()))
pairs = np.array([full['comp']['K'][a, b, c, d] for a in range(11) for c in range(a + 1, 12) for b in range(12) for d in range(12)])
print('K pairs', len(pairs), 'median %.4f p99 %.4f max %.4f' % (np.median(pairs), np.percentile(pairs, 99), pairs.max()), 'n >0.097:', int((pairs > 0.0968).sum()))
print('K 4.11->5.5 %.4f 4.7->5.5 %.4f' % (full['comp']['K'][4, 11, 5, 5], full['comp']['K'][4, 7, 5, 5]))
