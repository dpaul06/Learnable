"""P10.G5: does the model use the quote-state probe direction? Project it out of the stream after block 6 (hidden_states[6])
and compare the next-token loss with projecting out random directions."""
import sys, re, json, torch, numpy as np
from transformers import AutoTokenizer, GPT2LMHeadModel
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
torch.set_num_threads(2)
W = sys.argv[1]
d = np.load(W + '/probe_data.npz'); X, Y, T, P = d['X'], d['Y'], d['T'], d['P']
n = len(Y); cut = int(0.7 * n); tr = np.arange(n) < cut; te = ~tr
LAYER = 6
x = X[:, LAYER]; sc = StandardScaler().fit(x[tr])
clf = LogisticRegression(C=0.01, max_iter=3000).fit(sc.transform(x[tr]), Y[tr])
w = clf.coef_[0] / sc.scale_            # direction in raw space
w = torch.tensor(w / np.linalg.norm(w), dtype=torch.float32)
print('probe test acc', clf.score(sc.transform(x[te]), Y[te]))
# word-identity lookup baseline
from collections import Counter, defaultdict
cnt = defaultdict(lambda: [0, 0])
for t, y in zip(T[tr], Y[tr]): cnt[t][y] += 1
glob = int(Y[tr].mean() >= 0.5)
pred = np.array([int(cnt[t][1] > cnt[t][0]) if t in cnt else glob for t in T[te]])
print('majority class test acc', max(Y[te].mean(), 1 - Y[te].mean()), 'identity lookup acc', (pred == Y[te]).mean())
txt = open(W + '/alice.txt').read(); a = txt.index('CHAPTER I.'); b = txt.index('*** END OF')
txt = re.sub(r'[ \t]+', ' ', txt[a:b])
tok = AutoTokenizer.from_pretrained('gpt2'); model = GPT2LMHeadModel.from_pretrained('gpt2').eval()
enc = tok(txt, return_offsets_mapping=True); ids = enc['input_ids']; offs = enc['offset_mapping']
closing = [txt[offs[j][0]] == '\u201d' and (j == len(ids) - 1 or offs[j + 1][0] != offs[j][0]) for j in range(len(ids))]
dir_ = {'cur': None}
def hook(mod, inp, out):
    v = dir_['cur']
    if v is None: return out
    h = out[0] if isinstance(out, tuple) else out
    h = h - (h @ v)[..., None] * v
    return (h,) + tuple(out[1:]) if isinstance(out, tuple) else h
model.transformer.h[LAYER - 1].register_forward_hook(hook)
L = 256; start = (int(0.7 * len(ids)) // L) * L
res = {}
g = torch.Generator().manual_seed(0)
rands = []
for _ in range(5):
    r = torch.randn(768, generator=g); rands.append(r / r.norm())
conds = {'none': None, 'probe': w}
for i, r in enumerate(rands): conds['rand%d' % i] = r
# closing quote tokens: tokens whose decoded text contains the curly close quote
for name, v in conds.items():
    dir_['cur'] = v; tot = []; closes = []
    with torch.no_grad():
        for s in range(start, len(ids) - L + 1, L):
            chunk = torch.tensor([ids[s:s + L]])
            lg = model(chunk).logits[0, :-1]
            nll = torch.nn.functional.cross_entropy(lg, chunk[0, 1:], reduction='none').numpy()
            for j in range(32, L - 1):
                tot.append(nll[j])
                if closing[s + j + 1]: closes.append(nll[j])
    res[name] = (float(np.mean(tot)), float(np.mean(closes)), len(tot), len(closes))
    print(name, res[name], flush=True)
json.dump(res, open(W + '/ablate_res.json', 'w'))
