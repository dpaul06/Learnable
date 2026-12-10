"""P10.F3: real traces of speculative decoding for the stepper widget (src/widgets/llm/specTraces.json).
Draft SmolLM2-135M-Instruct, target SmolLM2-360M-Instruct, CPU. One chat prompt, 32 new tokens, k = 1..6,
greedy verification and the exact rejection-sampling rule (temperature 1). Fixed seeds.
"""
import json, sys
import numpy as np
from sd_lib import *

N_NEW = 32
PROMPT = "What is the capital of France, and why is it famous?"
tok, tgt, dft = load()
text = tok.apply_chat_template([{'role': 'user', 'content': PROMPT}], add_generation_prompt=True, tokenize=False)
ids = tok(text, return_tensors='pt', add_special_tokens=False).input_ids[0].tolist()
seeds = {int(k): v for k, v in json.loads(sys.argv[1]).items()} if len(sys.argv) > 1 else {}
out = dict(prompt=PROMPT, n_new=N_NEW, draft=DRAFT, target=TARGET, modes={})


def s(t):
    return tok.decode([t])


for mode in ['greedy', 'sample']:
    out['modes'][mode] = {}
    for k in range(1, 7):
        seed = seeds.get(k, 100 + k) if mode == 'sample' else 0
        new, st = spec_generate(tgt, dft, ids, N_NEW, k, mode, np.random.default_rng(seed))
        rounds = []
        for r in st['rounds']:
            ds = []
            for x in r['drafts']:
                e = dict(t=s(x['d']), q=round(x['q'], 4), p=round(x['p'], 4), ok=bool(x['ok']))
                if mode == 'greedy':
                    e['top'] = s(x['top'])
                else:
                    e['u'] = round(x['u'], 4)
                    e['r'] = round(min(1.0, x['p'] / x['q']), 4)
                    assert (e['u'] < e['r']) == e['ok'] or e['r'] >= 1.0, e
                ds.append(e)
            rounds.append(dict(d=ds, rest=[s(x) for x in r['drafted'][len(ds):]], x=s(r['extra']), kind=r['kind']))
        out['modes'][mode][str(k)] = dict(seed=seed, rounds=rounds, text=tok.decode(new), tokens=len(new), passes=len(rounds))
        print(mode, k, seed, len(new), len(rounds), repr(tok.decode(new))[:100], flush=True)
json.dump(out, open('../../src/widgets/llm/specTraces.json', 'w'), separators=(',', ':'), ensure_ascii=False)
