"""P10.F3: repeat the exact first-token test of exact_test.py with 10 new seeds per context, to see whether a single small
chi-square p-value (0.0087 for chat_france in the first run) is a fluctuation or a real deviation.
If the rule is exact the p-values should look uniform on 0..1. Writes exact_repeat.json."""
import json
import numpy as np
from sd_lib import *
from exact_test_lib import chisq, tv

tok, tgt, dft = load()
V = 49152


def chat(text):
    return tok.apply_chat_template([{'role': 'user', 'content': text}], add_generation_prompt=True, tokenize=False)


CTX = {
    'austen': "It is a truth universally acknowledged, that a single man in possession of a good fortune,",
    'melville': "Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse,",
    'chat_france': chat("What is the capital of France, and why is it famous?"),
}
N = 1_000_000
res = {}
for name, text in CTX.items():
    ids = tok(text, return_tensors='pt', add_special_tokens=False).input_ids[0].tolist()
    p = fwd(tgt, DynamicCache(), ids)[-1]
    q = fwd(dft, DynamicCache(), ids)[-1]
    p, q = p / p.sum(), q / q.sum()
    r = np.maximum(p - q, 0.0)
    r = r / r.sum()
    ps, pd = [], []
    for seed in range(10):
        rng = np.random.default_rng(777 + seed)
        d = rng.choice(V, size=N, p=q)
        ok = rng.random(N) < np.minimum(1.0, p[d] / q[d])
        out = d.copy()
        out[~ok] = rng.choice(V, size=int((~ok).sum()), p=r)
        ps.append(chisq(np.bincount(out, minlength=V), p, N)[2])
        pd.append(chisq(np.bincount(rng.choice(V, size=N, p=p), minlength=V), p, N)[2])
    res[name] = dict(spec_pvalues=ps, direct_pvalues=pd, spec_min=min(ps), spec_below_005=sum(x < 0.05 for x in ps),
                     direct_below_005=sum(x < 0.05 for x in pd))
    print(name, json.dumps(res[name]), flush=True)
json.dump(res, open('exact_repeat.json', 'w'), indent=1)
