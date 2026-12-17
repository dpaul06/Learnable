"""P10.G4: activation patching of every head of GPT-2 small on the indirect-object sentences (CPU).

Run after make_head_explorer_json.py (it adds 'patchIoi' to src/widgets/llm/headExplorer.json) and uses the same sentences
(same seed and templates). A clean sentence has the subject repeated ("... N1 and N2 ..., S gave a drink to"); the
corrupted sentence differs only in the last name before "gave": a third, unrelated name. For each head, its output (at all
positions) in the corrupted run is replaced by its output in the clean run, and we measure how much of the logit
difference (clean IO name minus clean S name) comes back:  (LD_patched - LD_corrupt) / (LD_clean - LD_corrupt).
"""
import json
import sys

import numpy as np
import torch
from transformers import GPT2LMHeadModel, GPT2TokenizerFast

torch.set_num_threads(4)
tok = GPT2TokenizerFast.from_pretrained('gpt2')
model = GPT2LMHeadModel.from_pretrained('gpt2').eval()
NL, NH, D, DH, BOS = 12, 12, 768, 64, 50256
names = [' Mary', ' John', ' Tom', ' Anna', ' James', ' Sarah', ' David', ' Emma', ' Michael', ' Laura', ' Peter',
         ' Susan', ' Mark', ' Alice', ' Paul', ' Kate']
nid = [tok.encode(n)[0] for n in names]
templates = [
    'When {N1} and {N2} went to the store, {S} gave a drink to',
    'Then, {N1} and {N2} went to the park. {S} gave a ball to',
    'After lunch, {N1} and {N2} went to the shop, and {S} gave some milk to',
    'Yesterday, {N1} and {N2} had a lot of fun at the zoo. {S} gave a gift to',
]
irng = np.random.default_rng(7)  # the same stream as make_head_explorer_json.py
groups = {}
for ti, tpl in enumerate(templates):
    clean, corr, io, sub = [], [], [], []
    for n in range(50):
        x, y, c = irng.choice(len(names), 3, replace=False)
        n1, n2 = (x, y) if n % 2 == 0 else (y, x)
        fill = lambda s_name: tpl.replace('{N1}', names[n1].strip()).replace('{N2}', names[n2].strip()).replace('{S}', s_name.strip())
        clean.append([BOS] + tok.encode(fill(names[y])))
        corr.append([BOS] + tok.encode(fill(names[c])))
        io.append(nid[x])
        sub.append(nid[y])
    groups[ti] = (torch.tensor(clean), torch.tensor(corr), torch.tensor(io), torch.tensor(sub))


def grab_z(ids):
    zs, hs = {}, []
    for l in range(NL):
        def f(mod, args, l=l):
            zs[l] = args[0].detach().clone()
        hs.append(model.transformer.h[l].attn.c_proj.register_forward_pre_hook(f))
    with torch.no_grad():
        lg = model(ids).logits[:, -1]
    for h in hs:
        h.remove()
    return zs, lg


def ld(lg, io, sub):
    return (lg.gather(1, io[:, None]) - lg.gather(1, sub[:, None]))[:, 0]


zc, lc, lgc, lgk = {}, {}, {}, {}
sum_clean = sum_corr = 0.0
n = 0
for ti, (cl, co, io, sub) in groups.items():
    zc[ti], lgc[ti] = grab_z(cl)
    _, lgk[ti] = grab_z(co)
    sum_clean += ld(lgc[ti], io, sub).sum().item()
    sum_corr += ld(lgk[ti], io, sub).sum().item()
    n += len(io)
LDc, LDk = sum_clean / n, sum_corr / n
print('clean logit diff %.3f, corrupted %.3f, n=%d' % (LDc, LDk, n))
rec = np.zeros((NL, NH))
for l in range(NL):
    for h in range(NH):
        tot = 0.0
        for ti, (cl, co, io, sub) in groups.items():
            def f(mod, args, ti=ti, l=l, h=h):
                x = args[0].clone()
                x[:, :, h * DH:(h + 1) * DH] = zc[ti][l][:, :, h * DH:(h + 1) * DH]
                return (x,)
            hk = model.transformer.h[l].attn.c_proj.register_forward_pre_hook(f)
            with torch.no_grad():
                lg = model(co).logits[:, -1]
            hk.remove()
            tot += ld(lg, io, sub).sum().item()
        rec[l, h] = (tot / n - LDk) / (LDc - LDk)
    print('layer', l, file=sys.stderr, flush=True)
flat = sorted(((rec[l, h], f'{l}.{h}') for l in range(NL) for h in range(NH)), reverse=True)
print('top recovery', [(nm, round(float(v), 3)) for v, nm in flat[:10]], 'bottom', [(nm, round(float(v), 3)) for v, nm in flat[-4:]])
# duplicate-token score: mean attention from each second-copy word to the same word in the first copy (200 lists, as P10.E2)
import re
L, N, SEED = 12, 200, 2024
pool = sorted(i for t, i in tok.get_vocab().items() if re.fullmatch(r'Ġ[a-z]{3,9}', t))
rng = np.random.default_rng(SEED)
A = torch.tensor(np.stack([rng.choice(pool, L, replace=False) for _ in range(N)]))
rep_ids = torch.cat([torch.full((N, 1), BOS), A, A], 1)
dup = np.zeros((NL, NH))
for i in range(0, N, 50):
    ea = GPT2LMHeadModel.from_pretrained('gpt2', attn_implementation='eager').eval() if i == 0 else ea
    with torch.no_grad():
        att = torch.stack(ea(rep_ids[i:i + 50], output_attentions=True).attentions)
    qs = torch.arange(L + 1, 2 * L + 1)
    dup += att[:, :, :, qs, qs - L].mean((1, 3)).numpy() * 50 / N
print('top duplicate-token', sorted(((dup[l, h], f'{l}.{h}') for l in range(NL) for h in range(NH)), reverse=True)[:6])
p = 'src/widgets/llm/headExplorer.json'
data = json.load(open(p))
data['scores']['dup'] = [round(float(v), 3) for v in dup.reshape(-1)]
data['scores']['patchIoi'] = [round(float(v), 3) for v in rec.reshape(-1)]
data['meta']['ioiCleanLD'] = round(LDc, 3)
data['meta']['ioiCorruptLD'] = round(LDk, 3)
open(p, 'w').write(json.dumps(data, separators=(',', ':')))
