"""P10.F3 run (c): prefill against decode, and decode with a batch, on a CPU (SmolLM2-360M-Instruct, float32, 6 threads).
CPU numbers only: they show the shape of the asymmetry, not what a GPU does.
"""
import json, time
import numpy as np, torch
from transformers import AutoModelForCausalLM, AutoTokenizer, DynamicCache
from sd_lib import TARGET

torch.set_num_threads(6)
tok = AutoTokenizer.from_pretrained(TARGET)
m = AutoModelForCausalLM.from_pretrained(TARGET, torch_dtype=torch.float32).eval()
base = tok("It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife. " * 40,
           return_tensors='pt', add_special_tokens=False).input_ids[0]
res = {}
nparams = sum(p.numel() for p in m.parameters())
res['params'] = nparams
res['weight_bytes_fp32'] = nparams * 4


def med(f, reps):
    ts = []
    for _ in range(reps):
        t0 = time.perf_counter()
        f()
        ts.append(time.perf_counter() - t0)
    return float(np.median(ts)), ts


with torch.no_grad():
    pre = {}
    for n in [1, 8, 32, 128, 512]:
        x = base[:n][None]
        t, _ = med(lambda: m(x, use_cache=True), 7)
        pre[n] = dict(seconds=t, ms_per_token=1000 * t / n)
        print('prefill', n, pre[n], flush=True)
    res['prefill'] = pre
    dec = {}
    CTX = 64
    for B in [1, 2, 4, 8, 16, 32]:
        x = base[:CTX][None].repeat(B, 1)
        ts = []
        for _ in range(7):
            cache = DynamicCache()
            m(x, past_key_values=cache, use_cache=True)
            nxt = base[CTX:CTX + 1][None].repeat(B, 1)
            t0 = time.perf_counter()
            m(nxt, past_key_values=cache, use_cache=True)
            ts.append(time.perf_counter() - t0)
        t = float(np.median(ts))
        dec[B] = dict(seconds=t, ms_per_token=1000 * t / B, tokens_per_second=B / t)
        print('decode batch', B, dec[B], flush=True)
    res['decode_batch'] = dec
json.dump(res, open('pd_results.json', 'w'), indent=1)
