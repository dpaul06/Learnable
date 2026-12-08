# P10.A5: reference implementation (NumPy) of the decoding pipeline of the "Decoding sliders" widget.
# Run from the repository root: python3 tests/data/P10.A5-reference.py   (writes tests/data/P10.A5-reference.json)
# The order is the one of Hugging Face transformers 4.57: repetition penalty, temperature, top-k, top-p, min-p.
import json
import numpy as np

D = json.load(open('src/widgets/llm/decodeGpt2.json'))


def expand(pr, theta=1.0, seen=()):
    ents = []
    for i, (txt, lg, tid) in enumerate(pr['named']):
        z = lg
        if i in seen and theta != 1:
            z = lg * theta if lg < 0 else lg / theta
        ents.append((z, 0, i, 1))
    for v, c in pr['rest']:
        ents.append((v, 1, -1, c))
    ents.sort(key=lambda e: (-e[0], e[1], e[2]))
    labels, zs = [], []
    for z, _, lab, c in ents:
        labels += [lab] * c
        zs += [z] * c
    return np.array(labels), np.array(zs)


def pipeline(pr, T=1.0, k=0, p=1.0, minp=0.0, theta=1.0, seen=()):
    labels, z = expand(pr, theta, seen)
    n = len(z)
    if T == 0:
        pm = np.zeros(n)
        pm[0] = 1.0
        return labels, pm, 1.0
    s = z / T
    e_all = np.exp(s - s.max())
    total = e_all.sum()
    keep = np.ones(n, bool)
    if k and k < n:
        keep[k:] = False

    def soft(mask):
        e = np.where(mask, e_all, 0.0)
        return e / e.sum()

    if p < 1.0:
        cum = np.cumsum(soft(keep))
        m = int(np.searchsorted(cum, p - 1e-12) + 1)
        keep[m:] = False
    if minp > 0:
        q = soft(keep)
        keep &= q >= minp * q.max() - 1e-15
    pm = soft(keep)
    return labels, pm, float(e_all[keep].sum() / total)


def summary(pr, **kw):
    labels, pm, kept_mass = pipeline(pr, **kw)
    named = [0.0] * len(pr['named'])
    for lab, q in zip(labels, pm):
        if lab >= 0:
            named[lab] = float(q)
    nz = pm[pm > 0]
    return {'named': named, 'other': float(pm[labels < 0].sum()), 'kept': int((pm > 0).sum()),
            'bits': float(-(nz * np.log2(nz)).sum()), 'keptMass': kept_mass}


SETTINGS = [
    (0, {}), (1, {}), (2, {}),
    (1, {'T': 0.5}), (1, {'T': 2.0}), (2, {'T': 0.5}), (2, {'T': 2.0}), (0, {'T': 2.0}), (1, {'T': 0}),
    (1, {'k': 1}), (1, {'k': 5}), (1, {'k': 50}), (2, {'k': 50}), (0, {'k': 50}), (2, {'k': 5}),
    (0, {'p': 0.9}), (1, {'p': 0.5}), (1, {'p': 0.9}), (1, {'p': 0.95}), (2, {'p': 0.5}), (2, {'p': 0.9}), (2, {'p': 0.95}),
    (1, {'minp': 0.02}), (1, {'minp': 0.05}), (1, {'minp': 0.1}), (1, {'minp': 0.3}),
    (2, {'minp': 0.02}), (2, {'minp': 0.05}), (2, {'minp': 0.1}), (2, {'minp': 0.3}),
    (1, {'T': 0.7, 'p': 0.9}), (1, {'T': 0.8, 'k': 40, 'p': 0.9, 'minp': 0.05}), (2, {'T': 1.5, 'p': 0.5}),
    (2, {'k': 50, 'p': 0.95}),
    (0, {'theta': 1.2, 'seen': [0]}), (0, {'theta': 1.05, 'seen': [0]}),
    (1, {'theta': 1.2, 'seen': [0]}), (1, {'theta': 1.05, 'seen': [0, 1]}), (1, {'theta': 1.01, 'seen': [0]}),
    (2, {'theta': 1.2, 'seen': [0, 1, 2], 'T': 0.7, 'p': 0.9}),
]

if __name__ == '__main__':
    out = []
    for pi, kw in SETTINGS:
        out.append({'prompt': pi, 'opts': kw, **summary(D['prompts'][pi], **kw)})
    json.dump(out, open('tests/data/P10.A5-reference.json', 'w'), separators=(',', ':'))
    print(len(out), 'settings written')
