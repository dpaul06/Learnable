import json, numpy as np, torch
from sae_toy import make_data, train_sae, evaluate
g = json.load(open('grid_raw.json'))['equal']
run = [r for r in g if r['S'] == 0.9][0]
W = torch.tensor(run['W'])
x, h = make_data(W, 0.9, 50000, seed=7)
xt, ht = make_data(W, 0.9, 20000, seed=8)
out = {'S': 0.9, 'W': run['W'], 'cells': []}
for d in [2, 5, 10]:
    for lam in [0.0, 0.03, 0.1, 0.2, 0.3, 0.5, 1.0]:
        We, be, Wd, bd = train_sae(h, d, lam)
        ev = evaluate(ht, We, be, Wd, bd, W)
        cell = dict(d=d, lam=lam, dec=Wd.T.tolist(), bd=bd.tolist(), **ev)
        out['cells'].append(cell)
        print(d, lam, {k: round(v, 3) for k, v in ev.items()}, flush=True)
# scatter sample: first 300 samples with at least one active feature
nz = (x.sum(1) > 0).nonzero().squeeze(1)[:300]
out['points'] = h[nz].tolist()
json.dump(out, open('sae_raw.json', 'w'))
