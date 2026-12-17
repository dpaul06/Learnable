"""P10.G4: data for the attention-head explorer (GPT-2 small, all 144 heads), computed on the CPU.

Run from the repository root:  python3 scripts/p10-g4/make_head_explorer_json.py
Writes src/widgets/llm/headExplorer.json and prints the numbers quoted in the lesson.
Model: openai-community/gpt2 (GPT-2 small, MIT licence), from the local Hugging Face cache. No other weights.

What it computes
  1. Attention patterns of every head on three short texts (one char per weight, 64 levels, rounded to 1/63).
  2. Per head: induction score, previous-token score (200 random lists written twice, as in P10.E2),
     OV copying score (sum of eigenvalues / sum of their absolute values, Olsson et al. 2022).
  3. Per head: effect of removing it (zero and mean ablation) on the loss of the second copy (same 200 lists)
     and on the IO-minus-S logit difference of 200 indirect-object sentences written for this lesson.
  4. Q-, K- and V-composition scores between every pair of heads in different layers (Elhage et al. 2021).
  5. Value-vector size at the start token against other tokens, and a few group ablations.
"""
import json
import os
import re
import sys

import numpy as np
import torch
from transformers import GPT2LMHeadModel, GPT2TokenizerFast

torch.set_num_threads(4)
tok = GPT2TokenizerFast.from_pretrained('gpt2')
model = GPT2LMHeadModel.from_pretrained('gpt2', attn_implementation='eager').eval()
NL, NH, D, DH = 12, 12, 768, 64
BOS = 50256
ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'  # 64 symbols


def q64(v, scale=1.0):
    return ALPHA[int(min(63, max(0, round(float(v) / scale * 63))))]


def q4096(v, scale):
    """Two base-64 characters: 4096 levels from 0 to scale."""
    k = int(min(4095, max(0, round(float(v) / scale * 4095))))
    return ALPHA[k // 64] + ALPHA[k % 64]


# ---------------------------------------------------------------- the repeated random lists (as P10.E2)
L, N, SEED = 12, 200, 2024
pool = sorted(i for t, i in tok.get_vocab().items() if re.fullmatch(r'Ġ[a-z]{3,9}', t))
rng = np.random.default_rng(SEED)
A = torch.tensor(np.stack([rng.choice(pool, L, replace=False) for _ in range(N)]))
rep_ids = torch.cat([torch.full((N, 1), BOS), A, A], 1)  # N x 25


def run(ids, hooks=None, attn=False):
    hs = [h for h in (hooks or [])]
    try:
        with torch.no_grad():
            return model(ids, output_attentions=attn)
    finally:
        for h in hs:
            h.remove()


# ---------------------------------------------------------------- 1. attention patterns on three texts
texts = {
    'random': ('Twelve random words, written twice', rep_ids[0:1]),
    'ioi': ('When Mary and John went to the store, John gave a drink to', None),
    'fox': ('The red fox saw the red door, and the red fox ran through it.', None),
}
enc = {}
for k, (label, ids) in texts.items():
    if ids is None:
        ids = torch.tensor([[BOS] + tok.encode(label)])
    enc[k] = ids
out_texts = []
for k, (label, _) in texts.items():
    ids = enc[k]
    o = run(ids, attn=True)
    att = torch.stack(o.attentions)[:, 0]  # layer, head, q, k
    T = ids.shape[1]
    s = []
    for l in range(NL):
        for h in range(NH):
            for i in range(T):
                s.append(''.join(q64(att[l, h, i, j]) for j in range(i + 1)))
    toks = ['<|endoftext|>'] + [tok.decode([int(t)]) for t in ids[0, 1:]]
    print(k, T, toks)
    out_texts.append({'id': k, 'label': label, 'tokens': toks, 'att': ''.join(s)})
    enc[k + '_att'] = att

# ---------------------------------------------------------------- 2. scores on the 200 lists
o = run(rep_ids, attn=True)
att = torch.stack(o.attentions)  # layer, batch, head, q, k
q = torch.arange(L + 1, 2 * L)
k = torch.arange(2, L + 1)
ind = att[:, :, :, q, k].mean((1, 3)).numpy()
q2 = torch.arange(2, 2 * L + 1)
prev = att[:, :, :, q2, q2 - 1].mean((1, 3)).numpy()
del att
lp = torch.log_softmax(o.logits[:, :-1], -1)
nll = -lp.gather(2, rep_ids[:, 1:, None])[..., 0]
base_loss2 = nll[:, L + 1:].mean().item()
base_loss1 = nll[:, 1:L].mean().item()
print('baseline loss copy1 words 2-12 %.3f copy2 %.3f' % (base_loss1, base_loss2))

sd = {k_: v.detach().double() for k_, v in model.state_dict().items()}


def head_mats(l):
    W = sd[f'transformer.h.{l}.attn.c_attn.weight']
    g = sd[f'transformer.h.{l}.ln_1.weight'][:, None]
    Wq, Wk, Wv = [(g * W[:, i * D:(i + 1) * D]).reshape(D, NH, DH).permute(1, 0, 2) for i in range(3)]
    Wo = sd[f'transformer.h.{l}.attn.c_proj.weight'].reshape(NH, DH, D)
    return Wq, Wk, Wv, Wo


P = [head_mats(l) for l in range(NL)]
copy = np.zeros((NL, NH))
for l in range(NL):
    for h in range(NH):
        ev = torch.linalg.eigvals(P[l][3][h] @ P[l][2][h])  # nonzero eigenvalues of W_V W_O
        copy[l, h] = (ev.real.sum() / ev.abs().sum()).item()

# ---------------------------------------------------------------- 3. ablations
def z_hook(l, h, repl):
    """Replace head h's output (before W_O) by repl, a tensor broadcastable to (B, T, 64)."""
    def f(mod, args):
        x = args[0].clone()
        x[:, :, h * DH:(h + 1) * DH] = repl
        return (x,)
    return model.transformer.h[l].attn.c_proj.register_forward_pre_hook(f)


def grab_z(ids):
    zs = {}
    hs = []
    for l in range(NL):
        def f(mod, args, l=l):
            zs[l] = args[0].detach().clone()
        hs.append(model.transformer.h[l].attn.c_proj.register_forward_pre_hook(f))
    with torch.no_grad():
        model(ids)
    for h in hs:
        h.remove()
    return zs


z_rep = grab_z(rep_ids)  # layer -> (N, 25, 768)
z_rep_mean = {l: z_rep[l].mean(0, keepdim=True) for l in z_rep}  # per-position mean over the 200 lists


def rep_loss(abl, n=N):
    """abl: list of (l, h, mode). Returns mean loss of copy 2, words 2-12, and of copy 1."""
    hs = []
    for l, h, mode in abl:
        repl = 0.0 if mode == 'zero' else z_rep_mean[l][:, :, h * DH:(h + 1) * DH]
        hs.append(z_hook(l, h, repl))
    try:
        with torch.no_grad():
            lg = model(rep_ids[:n]).logits
    finally:
        for hh in hs:
            hh.remove()
    nl = -torch.log_softmax(lg[:, :-1], -1).gather(2, rep_ids[:n, 1:, None])[..., 0]
    return nl[:, L + 1:].mean().item(), nl[:, 1:L].mean().item()


# ---- IOI data (templates written for this lesson; names single tokens with a leading space)
names = [' Mary', ' John', ' Tom', ' Anna', ' James', ' Sarah', ' David', ' Emma', ' Michael', ' Laura', ' Peter',
         ' Susan', ' Mark', ' Alice', ' Paul', ' Kate']
nid = []
for n in names:
    e = tok.encode(n)
    assert len(e) == 1, n
    nid.append(e[0])
templates = [
    'When {N1} and {N2} went to the store, {S} gave a drink to',
    'Then, {N1} and {N2} went to the park. {S} gave a ball to',
    'After lunch, {N1} and {N2} went to the shop, and {S} gave some milk to',
    'Yesterday, {N1} and {N2} had a lot of fun at the zoo. {S} gave a gift to',
]
irng = np.random.default_rng(7)
ioi_set, abc_set = [], []
for ti, tpl in enumerate(templates):
    for n in range(50):
        x, y, c = irng.choice(len(names), 3, replace=False)  # x: IO, y: subject S, c: a third name
        n1, n2 = (x, y) if n % 2 == 0 else (y, x)  # IO first (ABB order) or subject first (BAB order)
        fill = lambda s_name: tpl.replace('{N1}', names[n1].strip()).replace('{N2}', names[n2].strip()).replace('{S}', s_name.strip())
        ioi_set.append((ti, fill(names[y]), nid[x], nid[y]))
        abc_set.append((ti, fill(names[c]), nid[x], nid[y]))
print('example IOI :', ioi_set[0][1], '| IO', tok.decode([ioi_set[0][2]]), '| S', tok.decode([ioi_set[0][3]]))
print('example IOI :', ioi_set[1][1])
print('example ABC :', abc_set[0][1])


def encode_group(sset):
    groups = {}
    for ti, s, io, sub in sset:
        groups.setdefault(ti, []).append((torch.tensor(tok.encode(s)), io, sub))
    res = {}
    for ti, items in groups.items():
        ids = torch.stack([torch.cat([torch.tensor([BOS]), x[0]]) for x in items])
        res[ti] = (ids, torch.tensor([x[1] for x in items]), torch.tensor([x[2] for x in items]))
    return res


ioi_g = encode_group(ioi_set)
abc_g = encode_group(abc_set)
for ti in ioi_g:
    assert ioi_g[ti][0].shape[1] == abc_g[ti][0].shape[1], ti
z_abc_mean = {ti: grab_z(abc_g[ti][0]) for ti in abc_g}
z_abc_mean = {ti: {l: z[l].mean(0, keepdim=True) for l in z} for ti, z in z_abc_mean.items()}


def ioi_metrics(abl):
    """abl: list of (l, h, mode). Returns mean logit difference IO - S, share IO > S, mean IO probability."""
    ld, win, pio, n = 0.0, 0, 0.0, 0
    for ti, (ids, io, sub) in ioi_g.items():
        hs = []
        for l, h, mode in abl:
            repl = 0.0 if mode == 'zero' else z_abc_mean[ti][l][:, :, h * DH:(h + 1) * DH]
            hs.append(z_hook(l, h, repl))
        try:
            with torch.no_grad():
                lg = model(ids).logits[:, -1]
        finally:
            for hh in hs:
                hh.remove()
        d_ = lg.gather(1, io[:, None])[:, 0] - lg.gather(1, sub[:, None])[:, 0]
        ld += d_.sum().item()
        win += (d_ > 0).sum().item()
        pio += torch.softmax(lg, -1).gather(1, io[:, None]).sum().item()
        n += len(io)
    return ld / n, win / n, pio / n


b_ld, b_win, b_pio = ioi_metrics([])
print('IOI baseline: logit diff %.3f, IO>S %.3f, IO prob %.3f (n=%d)' % (b_ld, b_win, b_pio, sum(len(v[1]) for v in ioi_g.values())))

NS = N  # all 200 lists
base_loss2_s = rep_loss([], NS)[0]
ZERO_HEADS = [(5, 5), (6, 9), (5, 1), (7, 10), (7, 2), (4, 11), (0, 1), (3, 0), (9, 9), (9, 6), (10, 0), (10, 7), (11, 10), (7, 3), (8, 6)]
abl_rep = {'zero': np.full((NL, NH), np.nan), 'mean': np.zeros((NL, NH))}
abl_ioi = {'zero': np.full((NL, NH), np.nan), 'mean': np.zeros((NL, NH))}
if not os.environ.get('SKIP_SWEEP'):
    for l in range(NL):
        for h in range(NH):
            abl_rep['mean'][l, h] = rep_loss([(l, h, 'mean')], NS)[0] - base_loss2_s
            abl_ioi['mean'][l, h] = ioi_metrics([(l, h, 'mean')])[0] - b_ld
            if (l, h) in ZERO_HEADS:
                abl_rep['zero'][l, h] = rep_loss([(l, h, 'zero')], NS)[0] - base_loss2_s
                abl_ioi['zero'][l, h] = ioi_metrics([(l, h, 'zero')])[0] - b_ld
        print('layer', l, 'done', file=sys.stderr, flush=True)

# ---------------------------------------------------------------- 4. composition scores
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
g = torch.Generator().manual_seed(0)
rb = []
for _ in range(200):
    a_, b_, c_ = [torch.randn(D, DH, generator=g, dtype=torch.double) for _ in range(3)]
    d_ = torch.randn(DH, D, generator=g, dtype=torch.double)
    WQK, WOV = a_ @ b_.T, c_ @ d_
    rb.append((torch.linalg.norm(WQK @ WOV.T) / (torch.linalg.norm(WQK) * torch.linalg.norm(WOV))).item())
print('random-matrix baseline K: mean %.4f sd %.4f' % (np.mean(rb), np.std(rb)))
pairs = np.array([[comp[kd][l1, a, l2, b] for l1 in range(NL - 1) for l2 in range(l1 + 1, NL) for a in range(NH) for b in range(NH)] for kd in 'KQV'])
print('all-pairs mean K,Q,V', pairs.mean(1), 'p99', np.percentile(pairs, 99, axis=1), 'max', pairs.max(1))

# ---------------------------------------------------------------- 5. value size at the start token, group ablations
vn = []
zs_v = {}
hs = []
for l in range(NL):
    def f(mod, args, out, l=l):
        zs_v[l] = out.detach()[:, :, 2 * D:]
    hs.append(model.transformer.h[l].attn.c_attn.register_forward_hook(f))
with torch.no_grad():
    model(rep_ids)
for h in hs:
    h.remove()
ratio = np.zeros((NL, NH))
for l in range(NL):
    v = zs_v[l].reshape(N, 25, NH, DH).norm(dim=-1)  # N, T, H
    ratio[l] = (v[:, 0].mean(0) / v[:, 1:].mean((0, 1))).numpy()
print('value norm at start token / other tokens: median %.3f, share of heads below 0.5: %.3f' % (np.median(ratio), (ratio < 0.5).mean()))
mean_att0 = att_start = None
o = run(rep_ids[:40], attn=True)
att = torch.stack(o.attentions)
to_start = att[:, :, :, 1:, 0].mean((1, 3)).numpy()  # mean attention to start token from the other positions
del att
print('mean attention to start token over all heads %.3f; heads with > 0.5: %d' % (to_start.mean(), (to_start > 0.5).sum()))

ind_heads = [(5, 5), (6, 9), (5, 1), (7, 10), (7, 2)]
groups = {
    'zero 5.5': [(5, 5, 'zero')],
    'mean 5.5': [(5, 5, 'mean')],
    'mean 5.5+6.9': [(5, 5, 'mean'), (6, 9, 'mean')],
    'mean 5 induction heads': [(l, h, 'mean') for l, h in ind_heads],
    'zero 5 induction heads': [(l, h, 'zero') for l, h in ind_heads],
    'mean 4.11': [(4, 11, 'mean')],
    'mean 4.11 + 5 induction': [(4, 11, 'mean')] + [(l, h, 'mean') for l, h in ind_heads],
}
gres = {}
for name, abl in groups.items():
    gres[name] = rep_loss(abl)
    print('group', name, 'copy2 %.4f copy1 %.4f' % gres[name])
# five random heads of layers 5-7, mean ablation, 10 draws
rr = np.random.default_rng(3)
cand = [(l, h) for l in range(12) for h in range(12) if (l, h) not in ind_heads + [(4, 11)]]
draws = []
for _ in range(10):
    ch = [cand[i] for i in rr.choice(len(cand), 5, replace=False)]
    draws.append(rep_loss([(l, h, 'mean') for l, h in ch])[0])
print('five random other heads, mean ablation, copy2 loss: mean %.4f min %.4f max %.4f' % (np.mean(draws), np.min(draws), np.max(draws)))
ioi_groups = {
    'name movers zero': [(9, 9, 'zero'), (9, 6, 'zero'), (10, 0, 'zero')],
    'name movers mean': [(9, 9, 'mean'), (9, 6, 'mean'), (10, 0, 'mean')],
    'name movers + backups mean': [(9, 9, 'mean'), (9, 6, 'mean'), (10, 0, 'mean')] + [(l, h, 'mean') for l, h in [(9, 0), (9, 7), (10, 1), (10, 2), (10, 6), (10, 10), (11, 2), (11, 9)]],
    'negative name movers mean': [(10, 7, 'mean'), (11, 10, 'mean')],
    's-inhibition mean': [(7, 3, 'mean'), (7, 9, 'mean'), (8, 6, 'mean'), (8, 10, 'mean')],
}
ires = {}
for name, abl in ioi_groups.items():
    ires[name] = ioi_metrics(abl)
    print('ioi group', name, 'logit diff %.4f IO>S %.4f IOprob %.4f' % ires[name])

if os.environ.get('SKIP_SWEEP'):
    sys.exit(0)  # only the group ablations and the value-norm numbers were wanted
# ---------------------------------------------------------------- write
def r3(x):
    return [None if np.isnan(v) else round(float(v), 3) for v in x.reshape(-1)]


data = {
    'meta': {'model': 'openai-community/gpt2', 'licence': 'MIT', 'nLists': N, 'seed': SEED, 'L': L,
             'baseLoss2': round(base_loss2, 3), 'baseLoss1': round(base_loss1, 3), 'ioiBaseLogitDiff': round(b_ld, 3),
             'ioiN': sum(len(v[1]) for v in ioi_g.values()), 'alpha': ALPHA, 'compScale': 0.25,
             'randomBaselineK': round(float(np.mean(rb)), 4)},
    'texts': out_texts,
    'scores': {
        'ind': r3(ind), 'prev': r3(prev), 'copy': r3(copy),
        'ablRepZero': r3(abl_rep['zero']), 'ablRepMean': r3(abl_rep['mean']),
        'ablIoiZero': r3(abl_ioi['zero']), 'ablIoiMean': r3(abl_ioi['mean']),
        'toStart': r3(to_start), 'startValueRatio': r3(ratio),
    },
    'comp': {kd: ''.join(q4096(v, 0.25) for v in comp[kd].reshape(-1)) for kd in 'KQV'},
}
with open('src/widgets/llm/headExplorer.json', 'w') as f:
    f.write(json.dumps(data, separators=(',', ':')))
np.save('scripts/p10-g4/full_scores.npy', {'comp': comp, 'ind': ind, 'prev': prev, 'copy': copy, 'abl_rep': abl_rep, 'abl_ioi': abl_ioi}, allow_pickle=True)
print('wrote', sum(len(t['att']) for t in out_texts), 'attention chars')
for nm, arr in [('ind', ind), ('prev', prev), ('copy', copy), ('ablRepMean', abl_rep['mean']), ('ablRepZero', abl_rep['zero']), ('ablIoiMean', abl_ioi['mean']), ('ablIoiZero', abl_ioi['zero'])]:
    flat = sorted(((arr[l, h], f'{l}.{h}') for l in range(NL) for h in range(NH) if not np.isnan(arr[l, h])), reverse=True)
    print(nm, 'top', [(n, round(float(v), 3)) for v, n in flat[:8]], 'bottom', [(n, round(float(v), 3)) for v, n in flat[-5:]])
