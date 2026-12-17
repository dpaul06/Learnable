import json, numpy as np
from toy import train, n
Ss = [0, 0.2, 0.4, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95, 0.97, 0.99]
modes = {'decay': [0.7 ** i for i in range(n)], 'equal': [1.0] * n}
out = {}
for mk, imp in modes.items():
    out[mk] = []
    for S in Ss:
        runs = sorted([train(S, imp, seed) for seed in range(4)], key=lambda r: r[2])
        W, b, ev = runs[0]
        out[mk].append({'S': S, 'W': W.tolist(), 'b': b.tolist(), 'loss': ev, 'all': [r[2] for r in runs]})
        print(mk, S, round(ev, 5), [round(r[2], 5) for r in runs], flush=True)
json.dump(out, open('grid_raw.json', 'w'))
