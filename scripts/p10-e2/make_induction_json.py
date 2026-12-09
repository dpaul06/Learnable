"""P10.E2: real attention patterns and losses of GPT-2 small on a repeated list of random words.

Run from the repository root (CPU only):  python3 scripts/p10-e2/make_induction_json.py
Writes src/widgets/llm/inductionGpt2.json (about 9 KB) and prints the numbers quoted in the lesson.
Model: openai-community/gpt2 (GPT-2 small, MIT licence), from the local Hugging Face cache.
"""
import json
import re

import numpy as np
import torch
from transformers import GPT2LMHeadModel, GPT2TokenizerFast

torch.set_num_threads(4)
tok = GPT2TokenizerFast.from_pretrained('gpt2')
model = GPT2LMHeadModel.from_pretrained('gpt2', attn_implementation='eager').eval()

L, N, SEED = 12, 200, 2024
# single-token words: a space, then 3 to 9 lowercase letters
pool = sorted(i for t, i in tok.get_vocab().items() if re.fullmatch(r'Ġ[a-z]{3,9}', t))
rng = np.random.default_rng(SEED)
A = torch.tensor(np.stack([rng.choice(pool, L, replace=False) for _ in range(N)]))
ids = torch.cat([torch.full((N, 1), 50256), A, A], 1)  # <|endoftext|>, copy 1, copy 2
with torch.no_grad():
    out = model(ids, output_attentions=True)
att = torch.stack(out.attentions)  # layer, batch, head, query, key

q = torch.arange(L + 1, 2 * L)
k = torch.arange(2, L + 1)
ind = att[:, :, :, q, k].mean((1, 3)).numpy()  # induction score
q2 = torch.arange(2, 2 * L + 1)
prev = att[:, :, :, q2, q2 - 1].mean((1, 3)).numpy()  # previous-token score
top = sorted(((ind[l, h], l, h) for l in range(12) for h in range(12)), reverse=True)[:6]
print('top induction scores', [(f'{l}.{h}', round(float(v), 3)) for v, l, h in top])
topp = sorted(((prev[l, h], l, h) for l in range(12) for h in range(12)), reverse=True)[:4]
print('top previous-token scores', [(f'{l}.{h}', round(float(v), 3)) for v, l, h in topp])

lp = torch.log_softmax(out.logits[:, :-1], -1)
nll = -lp.gather(2, ids[:, 1:, None])[..., 0]  # nll[:, k] = loss of predicting token k+1
print('copy 1 words 2-12: %.2f   copy 2 words 2-12: %.2f' % (nll[:, 1:L].mean(), nll[:, L + 1:].mean()))
print('first word of copy 2: %.2f   uniform ln(pool): %.2f' % (nll[:, L].mean(), np.log(len(pool))))
pred = out.logits[:, :-1].argmax(-1)
print('top-1 accuracy, copy 2 words 2-12: %.3f' % (pred[:, L + 1:] == ids[:, L + 2:]).float().mean())

idx = 0
toks = ['<|endoftext|>'] + [tok.decode([int(t)]) for t in ids[idx, 1:]]
heads = [(4, 11), (5, 5), (6, 9), (7, 10), (5, 1), (0, 1)]
H = []
for l, h in heads:
    a = att[l, idx, h].numpy()
    rows = [[round(float(v), 2) for v in a[i, :i + 1]] for i in range(2 * L + 1)]
    H.append({'id': f'{l}.{h}', 'ind': round(float(ind[l, h]), 3), 'prev': round(float(prev[l, h]), 3), 'att': rows})
data = {
    'meta': {'model': 'openai-community/gpt2', 'licence': 'MIT', 'L': L, 'nSeq': N, 'seed': SEED, 'pool': len(pool),
             'note': 'List 0 of 200 random lists of 12 distinct words, each written twice after <|endoftext|>.'},
    'tokens': toks,
    'heads': H,
    'nll': [round(float(v), 2) for v in nll[idx]],
    'meanNll': [round(float(v), 2) for v in nll.mean(0)],
}
with open('src/widgets/llm/inductionGpt2.json', 'w') as f:
    f.write(json.dumps(data, separators=(',', ':')))
print('tokens', toks)
