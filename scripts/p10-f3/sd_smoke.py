import numpy as np, time
from sd_lib import *
tok, tgt, dft = load()
prompt = tok("It is a truth universally acknowledged, that a single man in possession of a good fortune,", return_tensors='pt').input_ids[0].tolist()
ref, t = plain_greedy(tgt, prompt, 24)
print('plain', t, tok.decode(ref))
for k in [1, 3]:
    out, st = spec_generate(tgt, dft, prompt, 24, k, 'greedy', np.random.default_rng(0))
    print(k, out[:24] == ref, len(st['rounds']), st['t_tgt'], st['t_dft'])
out, st = spec_generate(tgt, dft, prompt, 24, 3, 'sample', np.random.default_rng(0))
print(tok.decode(out), len(st['rounds']))
