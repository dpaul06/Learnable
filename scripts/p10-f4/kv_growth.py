"""P10.F4: KV cache growth with context for SmolLM2-360M-Instruct (bf16, CPU).

For each context length n: prefill n tokens, add up the bytes of the cache tensors,
compare with the formula 2 * layers * kv_heads * head_dim * bytes * n, and time 12
decode steps at that context (median). Also prints the formula for other models
read from their config.json files (no weights needed).
"""
import json
import statistics
import time

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

MODEL = "HuggingFaceTB/SmolLM2-360M-Instruct"
torch.manual_seed(0)
tok = AutoTokenizer.from_pretrained(MODEL, local_files_only=True)
model = AutoModelForCausalLM.from_pretrained(MODEL, dtype=torch.bfloat16, local_files_only=True).eval()
c = model.config
head_dim = c.hidden_size // c.num_attention_heads
per_token = 2 * c.num_hidden_layers * c.num_key_value_heads * head_dim * 2  # bytes, bf16
print("layers", c.num_hidden_layers, "kv heads", c.num_key_value_heads, "head_dim", head_dim, "bytes/token", per_token)

text = open("CURRICULUM.md").read()  # any English text will do for timing
ids_all = tok(text, return_tensors="pt").input_ids[0]
assert ids_all.numel() >= 2048
rows = []
with torch.inference_mode():
    model(ids_all[None, :8], use_cache=True)  # warm-up
    for n in (128, 512, 1024, 2048):
        ids = ids_all[:n][None]
        t = time.perf_counter()
        out = model(ids, use_cache=True)
        prefill = time.perf_counter() - t
        past = out.past_key_values
        tensors = [x for layer in past.layers for x in (layer.keys, layer.values)]
        measured = sum(x.numel() * x.element_size() for x in tensors)
        nxt = out.logits[:, -1].argmax(-1, keepdim=True)
        steps = []
        for _ in range(12):
            t = time.perf_counter()
            out = model(nxt, past_key_values=past, use_cache=True)
            steps.append(time.perf_counter() - t)
            past = out.past_key_values
            nxt = out.logits[:, -1].argmax(-1, keepdim=True)
        r = {
            "context": n,
            "formula_bytes": per_token * n,
            "measured_bytes": measured,
            "prefill_s": prefill,
            "decode_median_ms": statistics.median(steps) * 1000,
        }
        rows.append(r)
        print(r)
json.dump({"model": MODEL, "bytes_per_token": per_token, "rows": rows}, open("scripts/p10-f4/kv_growth_results.json", "w"), indent=1)
