"""P10.F1: build the small JSON files the page ships.
Usage: python3 -I make_json.py RUN.json OUT_DIR
- quantSlice.json: a 24 x 256 slice of one real weight matrix (SmolLM2-135M, layer 27, mlp.gate_proj),
  stored as raw bfloat16 bit patterns (exact), with the facts about the whole matrix.
- quantRun.json: the measured perplexities of the full-model run (copied, trimmed).
"""
import glob
import json
import sys

import numpy as np
from safetensors import safe_open

run_path, out_dir = sys.argv[1], sys.argv[2]
f = glob.glob('/home/dhiman/.cache/huggingface/hub/models--HuggingFaceTB--SmolLM2-135M/snapshots/*/model.safetensors')[0]
name = 'model.layers.27.mlp.gate_proj.weight'
with safe_open(f, 'pt') as s:
    w = s.get_tensor(name)
R0, NR, C0, NC = 896, 24, 128, 256
sl = w[R0:R0 + NR, C0:C0 + NC]
bits = sl.contiguous().view(__import__('torch').int16).numpy().astype(np.int64) & 0xFFFF
wf = w.float().numpy()
sf = sl.float().numpy()
row_abs = np.abs(sf).max(1)
outlier_row = int(np.argmax(row_abs))
others = [i for i in range(NR) if i != outlier_row]
typical = others[int(np.argsort(row_abs[others])[len(others) // 2])]
am = np.abs(wf)
i = int(np.argmax(am))
whole = dict(shape=list(wf.shape), absmax=float(am.max()), absmax_at=[i // wf.shape[1], i % wf.shape[1]], std=float(wf.std()),
             row903_absmax=float(am[903].max()), median_row_absmax=float(np.median(am.max(1))),
             row903_over_median=float(am[903].max() / np.median(am.max(1))),
             row903_std=float(wf[903].std()),
             n_over_5=int((am > 5).sum()), n=int(wf.size))
out = dict(layer=name, rows0=R0, cols0=C0, rows=NR, cols=NC, outlierRow=outlier_row, typicalRow=typical,
           bits=bits.flatten().tolist(), whole=whole,
           note='raw bfloat16 bit patterns; value = float32 with the 16 bits shifted left by 16')
json.dump(out, open(f'{out_dir}/quantSlice.json', 'w'), separators=(',', ':'))
run = json.load(open(run_path))
keep = ['name', 'method', 'bits', 'granularity', 'bits_per_weight', 'model_MB', 'ppl', 'seconds']
res = [{k: r[k] for k in keep} for r in run['results']]
json.dump(dict(model=run['model'], revision=run['revision'], torch=run['torch'], text=run['text'], eval_tokens=run['eval_tokens'],
               predicted_tokens=run['predicted_tokens'], window=run['window'], calib_tokens=run['calib_tokens'],
               n_linear=run['n_linear'], n_total=run['n_total'], results=res), open(f'{out_dir}/quantRun.json', 'w'), separators=(',', ':'))
print(whole, outlier_row, typical)
