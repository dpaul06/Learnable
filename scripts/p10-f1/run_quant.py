"""P10.F1: simulated weight quantization of SmolLM2-135M, measured by perplexity.

Usage: python3 -I run_quant.py PG1342.txt OUT.json [--quick]
Text: Project Gutenberg #1342 (Pride and Prejudice, Jane Austen), public domain.
Evaluation tokens: the first 64 windows of 512 tokens after the story starts.
Calibration tokens for GPTQ: 32 windows of 512 tokens from later in the book (disjoint).
Weights are quantized, dequantized, and run in fp32 on the CPU: this measures quality, not speed.
Only the 210 linear layers inside the 30 decoder layers are quantized; the (tied) embedding
matrix and the norm weights stay in bf16 values.
"""
import json
import sys
import time

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

from quant_lib import gptq, nf4, rtn_asym_group, rtn_sym

torch.set_num_threads(8)
REPO = 'HuggingFaceTB/SmolLM2-135M'
WIN, N_EVAL, N_CAL = 512, 64, 32
LIN = ['self_attn.q_proj', 'self_attn.k_proj', 'self_attn.v_proj', 'self_attn.o_proj',
       'mlp.gate_proj', 'mlp.up_proj', 'mlp.down_proj']

text_path, out_path = sys.argv[1], sys.argv[2]
raw = open(text_path, encoding='utf-8').read()
a = raw.index('It is a truth universally acknowledged')
b = raw.index('*** END OF THE PROJECT GUTENBERG')
body = raw[a:b]

tok = AutoTokenizer.from_pretrained(REPO, local_files_only=True)
ids = tok(body, return_tensors='pt').input_ids[0]
ev = ids[:N_EVAL * WIN].reshape(N_EVAL, WIN)
cal_start = 100_000
cal = ids[cal_start:cal_start + N_CAL * WIN].reshape(N_CAL, WIN)
assert len(ids) > cal_start + N_CAL * WIN

model = AutoModelForCausalLM.from_pretrained(REPO, torch_dtype=torch.float32, local_files_only=True).eval()
rev = model.config._commit_hash
layers = model.model.layers
mods = {f'{i}.{n}': layers[i].get_submodule(n) for i in range(len(layers)) for n in LIN}
orig = {k: m.weight.data.clone() for k, m in mods.items()}
n_lin = sum(w.numel() for w in orig.values())
n_total = sum(p.numel() for p in model.parameters())
print('tokens in text', len(ids), 'eval tokens', ev.numel(), 'linear weights', n_lin, 'all', n_total, flush=True)


@torch.no_grad()
def perplexity():
    tot, cnt = 0.0, 0
    for i in range(0, N_EVAL, 8):
        x = ev[i:i + 8]
        logits = model(x).logits
        nll = torch.nn.functional.cross_entropy(logits[:, :-1].reshape(-1, logits.shape[-1]), x[:, 1:].reshape(-1), reduction='sum')
        tot += nll.item()
        cnt += x[:, 1:].numel()
    return tot / cnt


def reset():
    for k, m in mods.items():
        m.weight.data.copy_(orig[k])


class Stop(Exception):
    pass


@torch.no_grad()
def run_gptq(bits, sym):
    reset()
    nsc = 0
    for li in range(len(layers)):
        names = [f'{li}.{n}' for n in LIN]
        H = {k: torch.zeros(orig[k].shape[1], orig[k].shape[1], dtype=torch.float64) for k in names}
        cnt = {'n': 0}
        hooks = []
        for k in names:
            def pre(m, inp, k=k):
                x = inp[0].reshape(-1, inp[0].shape[-1])
                H[k] += (x.T @ x).double()
                if k.endswith('q_proj'):
                    cnt['n'] += x.shape[0]
            hooks.append(mods[k].register_forward_pre_hook(pre))

        def stop(m, i, o):
            raise Stop
        hooks.append(layers[li].register_forward_hook(stop))
        for j in range(0, N_CAL, 8):
            try:
                model(cal[j:j + 8])
            except Stop:
                pass
        for h in hooks:
            h.remove()
        for k in names:
            Q, ns = gptq(mods[k].weight.data, H[k] * 2 / cnt['n'], bits, sym)
            mods[k].weight.data.copy_(Q)
            nsc += ns
    return nsc


EMB_NORM_BYTES = (n_total - n_lin) * 2  # embeddings and norms kept as bf16 values


def entry(name, method, bits, gran, bpw_scale_bits, nscales, t0, ppl, extra=None):
    bpw = bits + bpw_scale_bits * nscales / n_lin
    e = dict(name=name, method=method, bits=bits, granularity=gran, bits_per_weight=round(bpw, 4),
             linear_MB=round(bpw * n_lin / 8 / 1e6, 2), model_MB=round((bpw * n_lin / 8 + EMB_NORM_BYTES) / 1e6, 2),
             nscales=nscales, ppl=round(float(torch.exp(torch.tensor(ppl))), 4), nll=round(ppl, 5), seconds=round(time.time() - t0, 1))
    if extra:
        e.update(extra)
    return e


results = []
t0 = time.time()
base = perplexity()
results.append(dict(name='fp32 (bf16 weights)', method='none', bits=16, granularity='-', bits_per_weight=16.0,
                    linear_MB=round(16 * n_lin / 8 / 1e6, 2), model_MB=round(n_total * 2 / 1e6, 2), nscales=0,
                    ppl=round(float(torch.exp(torch.tensor(base))), 4), nll=round(base, 5), seconds=round(time.time() - t0, 1)))
print(results[-1], flush=True)


def save():
    json.dump(dict(model=REPO, revision=rev, torch=torch.__version__, text='Project Gutenberg #1342',
                   eval_tokens=ev.numel(), predicted_tokens=N_EVAL * (WIN - 1), window=WIN, calib_tokens=cal.numel(),
                   n_linear=n_lin, n_total=n_total, results=results), open(out_path, 'w'), indent=1)


def do_rtn(method, bits, gran):
    t = time.time()
    nsc = 0
    with torch.no_grad():
        for k, m in mods.items():
            if method == 'rtn_sym':
                q, n = rtn_sym(orig[k], bits, gran)
            else:
                q, n = rtn_asym_group(orig[k], bits)
            m.weight.data.copy_(q)
            nsc += n
    p = perplexity()
    sb = 16 if method == 'rtn_sym' else 16 + bits  # fp16 scale (+ a bits-wide zero point when asymmetric)
    results.append(entry(f'RTN {method[4:]} {gran} {bits}-bit', method, bits, gran, sb, nsc, t, p))
    print(results[-1], flush=True)
    save()


quick = '--quick' in sys.argv
for bits in ([8, 4] if quick else [8, 6, 4, 3, 2]):
    for gran in ['tensor', 'channel', 'group']:
        do_rtn('rtn_sym', bits, gran)
for bits in ([4] if quick else [8, 6, 4, 3, 2]):
    do_rtn('rtn_asym', bits, 'group')
# group 64, symmetric, 4-bit: the block size NF4 uses
t = time.time()
nsc = 0
with torch.no_grad():
    for k, m in mods.items():
        q, n = rtn_sym(orig[k], 4, 'group', group=64)
        m.weight.data.copy_(q)
        nsc += n
p = perplexity()
results.append(entry('RTN sym group64 4-bit', 'rtn_sym', 4, 'group64', 16, nsc, t, p))
print(results[-1], flush=True)
# NF4, block 64, scales in fp32; and with double quantization
for dq in (False, True):
    t = time.time()
    nsc = 0
    with torch.no_grad():
        for k, m in mods.items():
            q, n = nf4(orig[k], 64, dq)
            m.weight.data.copy_(q)
            nsc += n
    p = perplexity()
    sb = (8 + 32 / 256) if dq else 32
    results.append(entry('NF4 block64' + (' double-quant' if dq else ''), 'nf4', 4, 'block64', sb, nsc, t, p))
    print(results[-1], flush=True)
    save()
# GPTQ
if not quick:
    for bits, sym in [(4, False), (3, False), (2, False), (4, True), (3, True)]:
        t = time.time()
        nsc = run_gptq(bits, sym)
        p = perplexity()
        sb = 16 if sym else 16 + bits
        results.append(entry(f'GPTQ {"sym" if sym else "asym"} group128 {bits}-bit', 'gptq_sym' if sym else 'gptq_asym', bits, 'group', sb, nsc, t, p))
        print(results[-1], flush=True)
        save()
reset()
save()
print('total seconds', round(time.time() - t0, 1))
