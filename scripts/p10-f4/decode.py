"""P10.F4: decode speed and memory of one cached model on this CPU.

usage: decode.py <model-id> <float32|bfloat16>
Runs in its own process so that peak RSS belongs to this model alone.
Steps: read RSS, load (local files only), read RSS, prefill a prompt, then decode
64 greedy tokens one at a time with the KV cache, timing every step.
Appends one JSON line to decode_results.jsonl.
"""
import json
import resource
import statistics
import sys
import time

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

model_id, dtype_name = sys.argv[1], sys.argv[2]
dtype = {"float32": torch.float32, "bfloat16": torch.bfloat16}[dtype_name]
torch.manual_seed(0)


def rss_gb():
    for line in open("/proc/self/status"):
        if line.startswith("VmRSS"):
            return int(line.split()[1]) * 1024 / 1e9


def peak_gb():
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * 1024 / 1e9


rss0, peak0 = rss_gb(), peak_gb()
tok = AutoTokenizer.from_pretrained(model_id, local_files_only=True)
model = AutoModelForCausalLM.from_pretrained(model_id, torch_dtype=dtype, local_files_only=True)
model.eval()
rss_load, peak_load = rss_gb(), peak_gb()

params = sum(p.numel() for p in model.parameters())  # tied weights are counted once
bytes_per = torch.finfo(dtype).bits // 8
weight_bytes = params * bytes_per
# bytes a decode step must read: every weight, except the input-embedding table
# when it is not shared with the output layer (then one row is read, not the table)
emb = model.get_input_embeddings().weight
tied = model.get_output_embeddings().weight.data_ptr() == emb.data_ptr()
read_bytes = weight_bytes if tied else weight_bytes - emb.numel() * bytes_per

prompt = "The history of the printing press began when"
ids = tok(prompt, return_tensors="pt").input_ids
n_prompt = ids.shape[1]
N_NEW = 64

with torch.inference_mode():
    # warm-up (first call allocates buffers)
    model(ids[:, :4], use_cache=True)
    t = time.perf_counter()
    out = model(ids, use_cache=True)
    t_prefill = time.perf_counter() - t
    past = out.past_key_values
    nxt = out.logits[:, -1].argmax(-1, keepdim=True)
    steps = []
    toks = [int(nxt)]
    for _ in range(N_NEW):
        t = time.perf_counter()
        out = model(nxt, past_key_values=past, use_cache=True)
        steps.append(time.perf_counter() - t)
        past = out.past_key_values
        nxt = out.logits[:, -1].argmax(-1, keepdim=True)
        toks.append(int(nxt))

med = statistics.median(steps)
res = {
    "model": model_id,
    "dtype": dtype_name,
    "threads": torch.get_num_threads(),
    "params": params,
    "weight_bytes": weight_bytes,
    "tied_embeddings": tied,
    "read_bytes_per_step": read_bytes,
    "prompt_tokens": n_prompt,
    "prefill_s": t_prefill,
    "decode_median_ms": med * 1000,
    "decode_min_ms": min(steps) * 1000,
    "tokens_per_s_median": 1 / med,
    "implied_GBps_median": read_bytes / med / 1e9,
    "rss_before_GB": rss0,
    "rss_after_load_GB": rss_load,
    "peak_rss_after_load_GB": peak_load,
    "rss_end_GB": rss_gb(),
    "peak_rss_end_GB": peak_gb(),
    "text": tok.decode(toks[:20]),
}
print(json.dumps(res))
open("scripts/p10-f4/decode_results.jsonl", "a").write(json.dumps(res) + "\n")
