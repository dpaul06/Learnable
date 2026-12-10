"""P10.F4: every sizing number quoted in the lesson, computed from the data files.

Reads src/widgets/llm/localModels.json (built by make_json.py), decode_results.jsonl,
bandwidth_results.json, kv_growth_results.json. Prints numbers and writes sizing_results.json.
GB = 10^9 bytes.
"""
import json
import statistics

D = json.load(open("src/widgets/llm/localModels.json"))
M = {m["id"]: m for m in D["models"]}
Q = {q["id"]: q["bpw"] for q in D["quants"]}
BW = json.load(open("scripts/p10-f4/bandwidth_results.json"))
KV = json.load(open("scripts/p10-f4/kv_growth_results.json"))
R = [json.loads(l) for l in open("scripts/p10-f4/decode_results.jsonl")]
out = {}


def kvtok(m):
    return 2 * m["layers"] * m["kvHeads"] * m["headDim"] * 2


def wgb(m, bpw):
    return m["params"] * bpw / 8 / 1e9


# --- hook: Mistral 7B v0.3 -------------------------------------------------
m = M["mistral-7b-v0.3"]
hook = {
    "fp16_GB": wgb(m, 16),
    "q4km_GB": wgb(m, Q["q4_k_m"]),
    "kv_per_token": kvtok(m),
    "kv_8k_GB": kvtok(m) * 8192 / 1e9,
    "kv_32k_GB": kvtok(m) * 32768 / 1e9,
}
hook["total_q4km_8k_GB"] = hook["q4km_GB"] + hook["kv_8k_GB"] + 1.0
hook["read_q4km_8k_GB"] = hook["q4km_GB"] + hook["kv_8k_GB"]
for name, bw in [("cpu51", 51), ("m4_120", 120), ("m4pro_273", 273), ("rtx4090_1008", 1008)]:
    hook[f"tok_{name}"] = bw / hook["read_q4km_8k_GB"]
out["hook"] = hook

# --- table: weights per model and file type -------------------------------
tab = {}
for mid, mm in M.items():
    tab[mid] = {q: wgb(mm, b) for q, b in Q.items()}
    tab[mid]["kv_per_token"] = kvtok(mm)
    tab[mid]["kv_8k_GB"] = kvtok(mm) * 8192 / 1e9
    tab[mid]["kv_32k_GB"] = kvtok(mm) * 32768 / 1e9
out["table"] = tab

# --- bits: what a Q8_0 file of SmolLM2-360M should weigh, against the real file -
real_q8 = 386404992  # HuggingFaceTB/SmolLM2-360M-Instruct-GGUF, smollm2-360m-instruct-q8_0.gguf (HF API)
pred_q8 = M["smollm2-360m-instruct"]["params"] * Q["q8_0"] / 8
out["q8_file"] = {"real_bytes": real_q8, "predicted_bytes": pred_q8, "ratio": real_q8 / pred_q8}
out["q8_effective_bpw"] = real_q8 * 8 / M["smollm2-360m-instruct"]["params"]
ollama_360 = 726e6  # smollm2:360m on ollama.com/library (listed 726MB) ~ 16-bit
out["ollama_360_bpw_if_726MB"] = ollama_360 * 8 / M["smollm2-360m-instruct"]["params"]
# Llama 3.1 8B, README: Q4_K_M 4.58 GiB, F16 14.96 GiB -> parameters implied
out["llama31_8b_params_from_f16_GiB"] = 14.96 * 2**30 / (16.0005 / 8)
out["llama31_q4km_GiB_from_params"] = 8.03e9 * 4.8944 / 8 / 2**30

# --- offload example: Qwen2.5-72B Q4_K_M, 8K, on a 24 GB card with 32 GB of system RAM ---------------
m32 = M["qwen2.5-72b"]
w32, kv32 = wgb(m32, Q["q4_k_m"]), kvtok(m32) * 8192 / 1e9
read32 = w32 + kv32
per_layer = read32 / m32["layers"]
n_gpu = int((24 - 1.0) // per_layer)
rest = read32 - n_gpu * per_layer
sec = n_gpu * per_layer / 1008 + rest / 51
ram_ok = rest <= 32 - 4
out["offload32b"] = {"ram_ok": ram_ok, "gpu_seconds": n_gpu * per_layer / 1008, "ram_seconds": rest / 51, "ram_share_of_time": (rest / 51) / sec, 
    "w": w32, "kv": kv32, "read": read32, "total": read32 + 1, "layers": m32["layers"],
    "per_layer": per_layer, "n_gpu": n_gpu, "rest": rest, "tok_per_s": 1 / sec,
    "all_gpu_ceiling": 1008 / read32, "all_cpu_ceiling": 51 / read32,
}

# --- measured bandwidth ---------------------------------------------------
out["bandwidth"] = {k: v for k, v in BW.items() if isinstance(v, dict)}
bw_ref = BW["torch_sum_read_8threads"]["best_GBps"]

# --- decode: measured against the floor -----------------------------------
rows = {}
for r in R:
    key = (r["model"].split("/")[1], r["dtype"])
    rows.setdefault(key, []).append(r)
dec = []
for (name, dt), rs in rows.items():
    ms = statistics.mean(r["decode_median_ms"] for r in rs)
    read = rs[0]["read_bytes_per_step"]
    floor_ms = read / (bw_ref * 1e9) * 1000
    dec.append({
        "model": name, "dtype": dt, "params": rs[0]["params"], "weight_GB": rs[0]["weight_bytes"] / 1e9,
        "read_GB": read / 1e9, "ms_runs": [round(r["decode_median_ms"], 2) for r in rs],
        "ms": ms, "tok_s": 1000 / ms, "floor_ms": floor_ms, "floor_tok_s": 1000 / floor_ms,
        "share_of_floor": floor_ms / ms, "implied_GBps": read / (ms / 1000) / 1e9,
        "rss_base": rs[0]["rss_before_GB"], "rss_after_load": statistics.mean(r["rss_after_load_GB"] for r in rs),
        "peak_rss": max(r["peak_rss_end_GB"] for r in rs),
        "peak_over_weights": max(r["peak_rss_end_GB"] for r in rs) / (rs[0]["weight_bytes"] / 1e9),
        "extra_over_base_and_weights": max(r["peak_rss_end_GB"] for r in rs) - rs[0]["rss_before_GB"] - rs[0]["weight_bytes"] / 1e9,
        "prefill_ms": statistics.mean(r["prefill_s"] for r in rs) * 1000, "prompt_tokens": rs[0]["prompt_tokens"],
    })
out["decode"] = dec
out["bf16_over_fp32_speed"] = {
    n: next(d["tok_s"] for d in dec if d["model"] == n and d["dtype"] == "bfloat16") / next(d["tok_s"] for d in dec if d["model"] == n and d["dtype"] == "float32")
    for n in ["SmolLM2-135M-Instruct", "SmolLM2-360M-Instruct", "gpt2"]
}

# --- KV growth ------------------------------------------------------------
out["kv"] = KV
out["kv_decode_ratio_2048_over_128"] = KV["rows"][-1]["decode_median_ms"] / KV["rows"][0]["decode_median_ms"]
out["kv_extra_ms_per_1000_tokens"] = (KV["rows"][-1]["decode_median_ms"] - KV["rows"][0]["decode_median_ms"]) / (2048 - 128) * 1000
out["kv_prefill_ms_per_token"] = [(r["context"], r["prefill_s"] / r["context"] * 1000) for r in KV["rows"]]
out["kv_cache_vs_weights_2048"] = KV["rows"][-1]["measured_bytes"] / 723674912

# --- context and GQA ------------------------------------------------------
gqa = {}
for mid in ["smollm2-1.7b-instruct", "qwen2.5-7b", "mistral-7b-v0.3", "qwen2.5-72b"]:
    mm = M[mid]
    gqa[mid] = {"kv_per_token": kvtok(mm), "kv_32k_GB": kvtok(mm) * 32768 / 1e9, "kv_8k_GB": kvtok(mm) * 8192 / 1e9,
                "if_mha_per_token": 2 * mm["layers"] * (mm["kvHeads"] * 0 + {"smollm2-1.7b-instruct": 32, "qwen2.5-7b": 28, "mistral-7b-v0.3": 32, "qwen2.5-72b": 64}[mid]) * mm["headDim"] * 2}
out["gqa"] = gqa

json.dump(out, open("scripts/p10-f4/sizing_results.json", "w"), indent=1, default=float)


def show(o, pre=""):
    if isinstance(o, dict):
        for k, v in o.items():
            show(v, pre + str(k) + ".")
    elif isinstance(o, list):
        print(pre, [round(x, 4) if isinstance(x, float) else x for x in o][:8])
    else:
        print(pre, round(o, 4) if isinstance(o, float) else o)


for k in ["hook", "q8_file", "q8_effective_bpw", "ollama_360_bpw_if_726MB", "llama31_8b_params_from_f16_GiB", "llama31_q4km_GiB_from_params", "offload32b", "bf16_over_fp32_speed", "kv_decode_ratio_2048_over_128", "kv_extra_ms_per_1000_tokens", "kv_prefill_ms_per_token", "kv_cache_vs_weights_2048", "gqa"]:
    show(out[k], k + ".")
print()
for d in dec:
    print(d["model"][:12], d["dtype"][:4], f"read {d['read_GB']:.3f} GB  {d['ms']:.1f} ms  {d['tok_s']:.1f} tok/s  floor {d['floor_tok_s']:.1f}  share {d['share_of_floor']:.2f}  implied {d['implied_GBps']:.1f}  peak {d['peak_rss']:.2f} ({d['peak_over_weights']:.2f}x)  base {d['rss_base']:.2f}  load {d['rss_after_load']:.2f} extra {d['extra_over_base_and_weights']:.2f} runs {d['ms_runs']}")
print("table, Qwen 72B Q4_K_M", tab["qwen2.5-72b"]["q4_k_m"], "SmolLM2 1.7B f16", tab["smollm2-1.7b-instruct"]["f16"])
