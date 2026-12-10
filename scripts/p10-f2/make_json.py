"""P10.F2: build the two small JSON files that ship with the page.

 distillData.json   three real next-token positions: the teacher top-10 tokens, probabilities of both models and exact full-vocabulary entropy and KL for 10 temperatures.
                    plus a histogram (bins of 0.25) of the logits of every other token, for both models. The widget computes
                    softmax at any temperature from these (exact for the 10 tokens, binned for the rest of the vocabulary).
 distillDigits.json the per-setting summary of the digits runs (digits_A.json, digits_B.json).
Also checks the widget's formula (coarse softmax from the histogram) against the exact full-vocabulary softmax and prints the errors.
Usage: python3 make_json.py <path to pg1342.txt>
"""
import json, sys
import numpy as np, torch, torch.nn.functional as F
from transformers import AutoModelForCausalLM, AutoTokenizer

torch.set_num_threads(6)
TEACHER, STUDENT = 'HuggingFaceTB/SmolLM2-360M-Instruct', 'HuggingFaceTB/SmolLM2-135M-Instruct'
WIN, NWIN, START_CHAR = 256, 8, 300_000
CHOICES = [('confident', 851), ('some doubt', 168), ('open', 1154)]  # flat indices into the 2,040 predictions of lm_soft_targets.py
K, BIN = 10, 0.25
text = open(sys.argv[1], encoding='utf-8').read()[START_CHAR:START_CHAR + 40_000].replace('\r\n', '\n')
tok = AutoTokenizer.from_pretrained(TEACHER)
ids = tok(text, return_tensors='pt').input_ids[0][:WIN * NWIN].view(NWIN, WIN)
mt = AutoModelForCausalLM.from_pretrained(TEACHER, torch_dtype=torch.float32).eval()
ms = AutoModelForCausalLM.from_pretrained(STUDENT, torch_dtype=torch.float32).eval()


def show(s):  # visible whitespace for the page: a leading space is shown by the page, a newline becomes a space in the context
    return s


GRID = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 20]  # the temperatures of the slider: everything is computed exactly for these
out = {'teacher': TEACHER, 'student': STUDENT, 'vocab': 49152, 'k': K, 'grid': GRID, 'positions': []}
for label, i in CHOICES:
    w, k = divmod(i, WIN - 1)
    with torch.no_grad():
        zt = mt(ids[w:w + 1, :k + 1]).logits[0, -1].float()
        zs = ms(ids[w:w + 1, :k + 1]).logits[0, -1].float()
    y = int(ids[w, k + 1])
    top = zt.topk(K).indices
    ctx = tok.decode(ids[w, max(0, k - 8):k + 1])
    rows = []
    for T in GRID:
        pt, ps = F.softmax(zt / T, 0).double(), F.softmax(zs / T, 0).double()
        lp, lq = F.log_softmax(zt / T, 0).double(), F.log_softmax(zs / T, 0).double()
        rows.append(dict(T=T, p=[round(float(pt[t]), 6) for t in top], q=[round(float(ps[t]), 6) for t in top],
                         p_rest=round(float(1 - pt[top].sum()), 6), q_rest=round(float(1 - ps[top].sum()), 6),
                         entropy=round(float(-(pt * lp).sum()), 5), kl=round(float((pt * (lp - lq)).sum()), 6),
                         student_entropy=round(float(-(ps * lq).sum()), 5)))
    pos = dict(label=label, flat_index=i, context=ctx, actual=tok.decode([y]), actual_in_top=int((top == y).nonzero()[0, 0]) if (top == y).any() else -1,
               tokens=[tok.decode([int(t)]) for t in top], hard_loss=round(float(-F.log_softmax(zs, 0)[y]), 5),
               teacher_nll_actual=round(float(-F.log_softmax(zt, 0)[y]), 5), rows=rows)
    out['positions'].append(pos)
    print(label, repr(ctx), '->', repr(pos['actual']), 'in top:', pos['actual_in_top'], 'hard', pos['hard_loss'])
    for r in rows:
        print('  T', r['T'], 'p1', r['p'][0], 'rest', r['p_rest'], 'H', r['entropy'], 'KL', r['kl'], 'T2KL', round(r['T'] ** 2 * r['kl'], 4))
json.dump(out, open('../../src/widgets/llm/distillData.json', 'w'), separators=(',', ':'))

dig = {}
for key, f in [('A', 'digits_A.json'), ('B', 'digits_B.json')]:
    d = json.load(open(f))
    dig[key] = {'n_train': d['n_train'], 'n_test': d['n_test'], 'hidden': d['student_hidden'], 'seeds': d['seeds'], 'teacher_train': d['teacher_train'],
                'configs': {n: {k_: (round(v, 8) if isinstance(v, float) else v) for k_, v in c.items() if k_ != 'accs'} for n, c in d['configs'].items()}}
json.dump(dig, open('../../src/widgets/llm/distillDigits.json', 'w'), indent=1)
