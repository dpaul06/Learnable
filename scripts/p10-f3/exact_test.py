"""P10.F3 run (a), part 2: does speculative sampling give the target's distribution?

A. On three real contexts, the exact first-token rule is run 1,000,000 times on the real draft and target distributions
   (numpy only) and the emitted-token counts are compared with the target's p by chi-square and total variation.
   Two reference runs: direct draws from p (should look the same) and draws from the draft q alone (should not).
B. The full implementation (caches, k = 3 drafts, one round) is run 600 times on one chat prompt, and its first emitted token is
   compared with the target's p by chi-square.
Usage: python3 exact_test.py -> exact_results.json
"""
import json
import numpy as np
from scipy.stats import chi2 as chi2dist
from sd_lib import *

tok, tgt, dft = load()


def chat(text):
    return tok.apply_chat_template([{'role': 'user', 'content': text}], add_generation_prompt=True, tokenize=False)


CTX = {
    'austen': "It is a truth universally acknowledged, that a single man in possession of a good fortune,",
    'melville': "Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse,",
    'chat_france': chat("What is the capital of France, and why is it famous?"),
}


def tv(a, b):
    return 0.5 * float(np.abs(a - b).sum())


def chisq(counts, p, n, minexp=5.0):
    E = n * p
    big = E >= minexp
    O = np.append(counts[big], counts[~big].sum())
    Ex = np.append(E[big], E[~big].sum())
    if Ex[-1] < minexp:  # merge a tiny remainder into the last big bin
        O[-2] += O[-1]
        Ex[-2] += Ex[-1]
        O, Ex = O[:-1], Ex[:-1]
    stat = float(((O - Ex) ** 2 / Ex).sum())
    dof = len(O) - 1
    return stat, dof, float(chi2dist.sf(stat, dof))


rng = np.random.default_rng(12345)
N = 1_000_000
res = {'A': {}}
V = 49152
for name, text in CTX.items():
    ids = tok(text, return_tensors='pt', add_special_tokens=False).input_ids[0].tolist()
    p = fwd(tgt, DynamicCache(), ids)[-1]
    q = fwd(dft, DynamicCache(), ids)[-1]
    p = p / p.sum()
    q = q / q.sum()
    d = rng.choice(V, size=N, p=q)
    u = rng.random(N)
    ok = u < np.minimum(1.0, p[d] / q[d])
    out = d.copy()
    nrej = int((~ok).sum())
    r = np.maximum(p - q, 0.0)
    r = r / r.sum()
    out[~ok] = rng.choice(V, size=nrej, p=r)
    c_spec = np.bincount(out, minlength=V)
    c_direct = np.bincount(rng.choice(V, size=N, p=p), minlength=V)
    c_draft = np.bincount(d, minlength=V)
    beta = float(np.minimum(p, q).sum())
    res['A'][name] = dict(
        n=N, tv_p_q=tv(p, q), beta=beta, accept_rate=float(ok.mean()),
        spec=dict(zip(['chi2', 'dof', 'pvalue'], chisq(c_spec, p, N))), tv_spec_p=tv(c_spec / N, p),
        direct=dict(zip(['chi2', 'dof', 'pvalue'], chisq(c_direct, p, N))), tv_direct_p=tv(c_direct / N, p),
        draft_only=dict(zip(['chi2', 'dof', 'pvalue'], chisq(c_draft, p, N))), tv_draft_p=tv(c_draft / N, p),
        top=[(tok.decode([int(i)]), float(p[i]), float(q[i])) for i in np.argsort(-p)[:4]])
    print(name, json.dumps(res['A'][name]), flush=True)

# B. the full implementation
ids = tok(chat("Give three tips for learning to play the guitar."), return_tensors='pt', add_special_tokens=False).input_ids[0].tolist()
p = fwd(tgt, DynamicCache(), ids)[-1]
p = p / p.sum()
NB = 600
firsts = []
for s in range(NB):
    out, st = spec_generate(tgt, dft, ids, 1, 3, 'sample', np.random.default_rng(10_000 + s))
    firsts.append(out[0])
c = np.bincount(firsts, minlength=V)
res['B'] = dict(n=NB, k=3, **dict(zip(['chi2', 'dof', 'pvalue'], chisq(c, p, NB))), tv_emp_p=tv(c / NB, p),
                top=[(tok.decode([int(i)]), float(p[i]), int(c[i])) for i in np.argsort(-p)[:4]])
print('B', json.dumps(res['B']), flush=True)
json.dump(res, open('exact_results.json', 'w'), indent=1)
