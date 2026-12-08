"""P8.13: train the tiny CLIP of the lesson on scikit-learn's 8x8 digits and export the widget data.

Run from the repository root:  python3 scripts/p8-13-clip.py
Needs PyTorch (2.9.1 was used) and NumPy; CPU only, about a minute.
Writes src/widgets/generative/clipTinyModel.json (weights, vocabulary, held-out digits) and
tests/data/P8.13-reference.json (reference embeddings from the stored, rounded weights), and prints every number the lesson quotes.
Data: UCI "Optical Recognition of Handwritten Digits" (Alpaydin and Kaynak), CC BY 4.0, same 1,437 / 360 split as P8.3.
"""
import json, math, os
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F

lines = open('public/data/digits-8x8.txt').read().split()
y = np.array([int(l[0]) for l in lines])
X = np.array([[int(c, 17) for c in l[1:]] for l in lines])             # integers 0..16
rng = np.random.default_rng(0)
idx = rng.permutation(len(X))
tr, te = idx[:1437], idx[1437:]                                         # same split as P8.3 / P8.7
Xf = X / 16.0

WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
NUMS = [str(i) for i in range(10)]
VOCAB = ['a', 'an', 'the', 'of', 'digit', 'number', 'photo', 'image', 'handwritten'] + WORDS + NUMS
W2I = {w: i for i, w in enumerate(VOCAB)}
# templates: slots {w} word, {n} numeral
TRAIN_T = ['a handwritten {w}', 'the digit {n}', 'a {n}', '{w}', 'a photo of the number {w}',
           'an image of the digit {n}']
PLAIN = TRAIN_T
UNSEEN = ['a photo of a handwritten {w}', 'an image of {n}']            # only words from the vocabulary, never used in training


def fill(t, c, att=None):
    return t.format(w=WORDS[c], n=NUMS[c], att=att or '')


def toks(s):
    return [W2I[w] for w in s.split()]


class Clip(nn.Module):
    def __init__(self, d=16, h=32, e=16):
        super().__init__()
        self.f1, self.f2 = nn.Linear(64, h), nn.Linear(h, d)            # image encoder: MLP
        self.emb = nn.Embedding(len(VOCAB), e)                          # text encoder: mean of word vectors, then linear
        self.g = nn.Linear(e, d)
        self.t = nn.Parameter(torch.tensor(math.log(1 / 0.07)))         # log of the logit scale, starts at 1/0.07

    def img(self, x):
        return F.normalize(self.f2(F.relu(self.f1(x))), dim=-1)

    def txt(self, tok_lists):
        m = torch.stack([self.emb(torch.tensor(t)).mean(0) for t in tok_lists])
        return F.normalize(self.g(m), dim=-1)


torch.manual_seed(0)
net = Clip()
opt = torch.optim.Adam(net.parameters(), lr=3e-3)
by_class = [tr[y[tr] == c] for c in range(10)]
Xt = torch.tensor(Xf, dtype=torch.float32)
rs = np.random.default_rng(1)
STEPS = 3000
for step in range(STEPS):
    i = np.array([rs.choice(by_class[c]) for c in range(10)])           # one digit per class: no two captions mean the same thing
    caps = []
    for j in i:
        t = TRAIN_T[rs.integers(len(TRAIN_T))]
        caps.append(toks(fill(t, y[j])))
    I, T = net.img(Xt[i]), net.txt(caps)
    logits = I @ T.T * net.t.exp().clamp(max=100)
    lab = torch.arange(10)
    loss = (F.cross_entropy(logits, lab) + F.cross_entropy(logits.T, lab)) / 2
    opt.zero_grad(); loss.backward(); opt.step()
    if step % 500 == 0 or step == STEPS - 1:
        print(step, round(loss.item(), 4), round(net.t.exp().clamp(max=100).item(), 2))


def class_emb(template):
    return net.txt([toks(fill(template, c)) for c in range(10)])


def ens(templates):
    T = sum(class_emb(t) for t in templates) / len(templates)
    return F.normalize(T, dim=-1)


def acc(T, ids):
    I = net.img(Xt[ids])
    return float(((I @ T.T).argmax(1).numpy() == y[ids]).mean())


print('scale', net.t.exp().clamp(max=100).item())
res = {}
with torch.no_grad():
    for t in PLAIN + UNSEEN:
        res[t] = acc(class_emb(t), te)
        print(f'{t!r:42} held-out zero-shot {res[t]:.4f}')
    res['ens'] = acc(ens(PLAIN), te)
    print('ensemble of the six plain templates', res['ens'])
    res['ens_train'] = acc(ens(PLAIN), tr)
    print('train-set accuracy with ensemble', res['ens_train'])


def r(a, k=3):
    return np.round(a.detach().numpy().astype(np.float64), k).tolist()


model = {
    'vocab': VOCAB,
    'img': {'W1': r(net.f1.weight), 'b1': r(net.f1.bias), 'W2': r(net.f2.weight), 'b2': r(net.f2.bias)},
    'txt': {'E': r(net.emb.weight), 'W': r(net.g.weight), 'b': r(net.g.bias)},
    'logitScale': round(net.t.exp().clamp(max=100).item(), 3),
    'templates': PLAIN, 'unseenTemplates': UNSEEN,
    'heldOut': {'labels': ''.join(str(v) for v in y[te]),
                'pixels': ''.join(''.join(format(v, 'x') if v < 16 else 'g' for v in X[j]) for j in te),   # 0-9 a-f, g = 16
                },
    'stats': res,
}
json.dump(model, open('src/widgets/generative/clipTinyModel.json', 'w'), separators=(',', ':'))
print('json bytes', os.path.getsize('src/widgets/generative/clipTinyModel.json'))

# --- reference computed in NumPy from the ROUNDED stored weights ---
M = json.load(open('src/widgets/generative/clipTinyModel.json'))
W1, b1, W2, b2 = [np.array(M['img'][k]) for k in ('W1', 'b1', 'W2', 'b2')]
E, Wg, bg = np.array(M['txt']['E']), np.array(M['txt']['W']), np.array(M['txt']['b'])


def nimg(x):
    z = W2 @ np.maximum(W1 @ x + b1, 0) + b2
    return z / np.linalg.norm(z)


def ntxt(s):
    m = E[[VOCAB.index(w) for w in s.split()]].mean(0)
    z = Wg @ m + bg
    return z / np.linalg.norm(z)


ref = {'imgs': [], 'texts': []}
for k in (0, 7, 100, 359):
    ref['imgs'].append({'k': k, 'emb': np.round(nimg(X[te[k]] / 16.0), 6).tolist()})
for s in ['a handwritten seven', 'the digit 3', 'nine', 'a photo of the number zero']:
    ref['texts'].append({'s': s, 'emb': np.round(ntxt(s), 6).tolist()})
json.dump(ref, open('tests/data/P8.13-reference.json', 'w'))
