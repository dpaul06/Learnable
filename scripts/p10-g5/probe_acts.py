"""P10.G5: GPT-2 small residual-stream activations (layers 0..12) for tokens of Alice (Project Gutenberg #11, public domain),
label = token lies inside a curly double-quoted span. Writes probe_data.npz in the scratch folder."""
import sys, torch, numpy as np, re
from transformers import AutoTokenizer, GPT2LMHeadModel
torch.set_num_threads(2)
W = sys.argv[1]
txt = open(W + '/alice.txt').read()
a = txt.index('CHAPTER I.'); b = txt.index('*** END OF')
txt = re.sub(r'[ \t]+', ' ', txt[a:b])
tok = AutoTokenizer.from_pretrained('gpt2'); model = GPT2LMHeadModel.from_pretrained('gpt2').eval()
inside = np.zeros(len(txt), dtype=bool); st = False
for i, ch in enumerate(txt):
    if ch == '\u201c': st = True; continue
    if ch == '\u201d': st = False; continue
    inside[i] = st
enc = tok(txt, return_offsets_mapping=True)
ids = enc['input_ids']; offs = enc['offset_mapping']
lab = []; isq = []
for (s, e) in offs:
    seg = txt[s:e]
    isq.append(('\u201c' in seg) or ('\u201d' in seg))
    idx = [k for k in range(s, e) if not txt[k].isspace()]
    lab.append(int(len(idx) > 0 and all(inside[k] for k in idx)))
print(len(ids), 'tokens; in-quote rate', np.mean(lab), 'quote-mark tokens', sum(isq))
L = 256; X = []; Y = []; T = []; P = []
with torch.no_grad():
    for st0 in range(0, len(ids) - L + 1, L):
        chunk = torch.tensor([ids[st0:st0 + L]])
        hs = model(chunk, output_hidden_states=True).hidden_states
        H = torch.stack([h[0] for h in hs], 0).numpy()
        for j in range(32, L):
            if isq[st0 + j]: continue
            X.append(H[:, j, :].astype(np.float32)); Y.append(lab[st0 + j]); T.append(ids[st0 + j]); P.append(st0 + j)
X = np.stack(X); Y = np.array(Y); T = np.array(T); P = np.array(P)
print(X.shape, Y.mean())
np.savez_compressed(W + '/probe_data.npz', X=X, Y=Y, T=T, P=P)
