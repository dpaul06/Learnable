import json, numpy as np
r3 = lambda a: np.round(np.array(a), 3).tolist()
g = json.load(open('grid_raw.json'))
n = 5
out = {'n': n, 'm': 2, 'modes': {}}
for mk, imp in [('decay', [0.7 ** i for i in range(n)]), ('equal', [1.0] * n)]:
    rows = []
    for r in g[mk]:
        S = r['S']; p = 1 - S; var = p / 3 - p * p / 4
        top2 = sum(imp[i] * var for i in range(2, n))   # keep features 1 and 2, drop the rest (optimal constant for the others)
        rows.append({'S': S, 'W': r3(r['W']), 'b': r3(r['b']), 'loss': round(r['loss'], 4), 'top2': round(top2, 4)})
    out['modes'][mk] = {'imp': r3(imp), 'rows': rows}
json.dump(out, open('../../src/widgets/llm/superpositionToy.json', 'w'), separators=(',', ':'))
s = json.load(open('sae_raw.json'))
T = np.array(s['W']); T = T / np.linalg.norm(T, axis=0)
def aligned(c):
    D = np.array(c['dec']); D = D / np.linalg.norm(D, axis=1, keepdims=True)
    return int(((D @ T).max(1) >= 0.97).sum())
cells = [{'al': aligned(c), 'd': c['d'], 'lam': c['lam'], 'dec': r3(c['dec']), 'mse': round(c['mse_rel'], 3), 'l0': round(c['l0'], 2), 'dead': c['dead'], 'rec': c['recovered']} for c in s['cells']]
json.dump({'W': r3(s['W']), 'points': r3(s['points']), 'cells': cells}, open('../../src/widgets/llm/saeToy.json', 'w'), separators=(',', ':'))
