# P10.C1: independent reference count of the parameters of one block for the "Decoder diff" widget.
# Run from the repository root: python3 tests/data/P10.C1-reference.py   (writes tests/data/P10.C1-reference.json)
# Written separately from src/widgets/llm/decoderDiffFns.ts: it counts the tensors of each block one by one.
import json

WIDTHS = {512: (8, 64, 2), 768: (12, 64, 4), 2048: (32, 64, 4), 4096: (32, 128, 8)}
# step: (pre-norm, final norm, rms, swiglu, bias, gqa); RoPE changes nothing in the counts
STEPS = [
    (False, False, False, False, True, False),
    (True, False, False, False, True, False),
    (True, True, False, False, True, False),
    (True, True, True, False, True, False),
    (True, True, True, True, True, False),
    (True, True, True, True, True, False),
    (True, True, True, True, False, False),
    (True, True, True, True, False, True),
]


def hidden(d):
    h = (2 * (4 * d)) // 3
    return ((h + 255) // 256) * 256


def tensors(d, heads, dh, g, pre, fin, rms, swiglu, bias, gqa):
    kv = (g if gqa else heads) * dh
    h = hidden(d) if swiglu else 4 * d
    t = {'q': (d, heads * dh), 'k': (d, kv), 'v': (d, kv), 'o': (heads * dh, d)}
    if swiglu:
        t.update({'gate': (d, h), 'up': (d, h), 'down': (h, d)})
    else:
        t.update({'w1': (d, h), 'w2': (h, d)})
    weights = sum(a * b for a, b in t.values())
    biases = sum(b for a, b in t.values()) if bias else 0
    norms = 2 * d * (1 if rms else 2)
    return weights, biases, norms, h


out = {}
for d, (heads, dh, g) in WIDTHS.items():
    rows = []
    for st in STEPS:
        w, b, n, h = tensors(d, heads, dh, g, *st)
        fin = (d if st[2] else 2 * d) if st[1] else 0
        rows.append({'total': w + b + n, 'hidden': h, 'final': fin, 'biases': b})
    out[str(d)] = rows
json.dump(out, open('tests/data/P10.C1-reference.json', 'w'), indent=1)
print({k: [r['total'] for r in v] for k, v in out.items()})
