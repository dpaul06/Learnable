"""P10.F4: exercise, quiz and side numbers quoted in the lesson. Writes sizing_extra_results.json."""
import json

D = json.load(open("src/widgets/llm/localModels.json"))
M = {m["id"]: m for m in D["models"]}
Q = {q["id"]: q["bpw"] for q in D["quants"]}


def kvtok(m):
    return 2 * m["layers"] * m["kvHeads"] * m["headDim"] * 2


def wgb(m, bpw):
    return m["params"] * bpw / 8 / 1e9


ex = {}
m14 = M["qwen2.5-14b"]
w14 = wgb(m14, Q["q4_k_m"])
ex["e1_w14_q4km"] = w14
ex["e1_kv_per_token"] = kvtok(m14)
ex["e1_kv_8k"] = kvtok(m14) * 8192 / 1e9
ex["e1_kv_16k"] = kvtok(m14) * 16384 / 1e9
ex["e1_kv_16k_8bit"] = kvtok(m14) * 16384 * (8.5 / 16) / 1e9
ex["e1_total_8k"] = w14 + ex["e1_kv_8k"] + 1
ex["e1_total_16k"] = w14 + ex["e1_kv_16k"] + 1
ex["e1_total_16k_8bit"] = w14 + ex["e1_kv_16k_8bit"] + 1
mm = M["mistral-7b-v0.3"]
w = wgb(mm, Q["q4_k_m"])
ex["e2_read_8k"] = w + kvtok(mm) * 8192 / 1e9
ex["e2_read_32k"] = w + kvtok(mm) * 32768 / 1e9
ex["e2_tok_8k_m4pro"] = 273 / ex["e2_read_8k"]
ex["e2_tok_32k_m4pro"] = 273 / ex["e2_read_32k"]
ex["e2_tok_32k_cpu51"] = 51 / ex["e2_read_32k"]
w8 = wgb(mm, Q["q8_0"])
kv8k = kvtok(mm) * 8192 / 1e9
read8 = w8 + kv8k
per = read8 / 32
n8 = int((8 - 1.0) // per)
rest8 = read8 - n8 * per
sec8 = n8 * per / 300 + rest8 / 51
ex["e3"] = {"w": w8, "kv": kv8k, "read": read8, "total": read8 + 1, "per_layer": per, "n_gpu": n8, "rest": rest8,
            "tok_s": 1 / sec8, "all_gpu": 300 / read8, "ram_share_time": (rest8 / 51) / sec8}
ex["quiz2_ram_share"] = (0.6 / 50) / (0.6 / 50 + 0.4 / 1000)
ex["sm17_q4km_w"] = wgb(M["smollm2-1.7b-instruct"], Q["q4_k_m"])
ex["sm17_kv_8k"] = kvtok(M["smollm2-1.7b-instruct"]) * 8192 / 1e9
ex["kv_ratio_sm17_over_qwen7"] = kvtok(M["smollm2-1.7b-instruct"]) / kvtok(M["qwen2.5-7b"])
ex["mistral_kv_32k_and_w_q4km"] = (kvtok(mm) * 32768 / 1e9, w)
ex["ddr5_4800_dual"] = 2 * 8 * 4800e6 / 1e9
ex["q4_0_eff_bpw_qwen35"] = 563036064 * 8 / 772845888
ex["q8_0_eff_bpw_qwen35"] = 833590240 * 8 / 772845888
ex["bf16_eff_bpw_qwen35"] = 1557660640 * 8 / 772845888
ex["weights_7B_all_types"] = {q: wgb(mm, b) for q, b in Q.items()}
ex["weights_72B_all_types"] = {q: wgb(M["qwen2.5-72b"], b) for q, b in Q.items()}
ex["qwen35_q8_GB"] = 833590240 / 1e9
ex["qwen15b_bf16_GB"] = 3087467144 / 1e9
ex["mlx_default_GB"] = 1807496278 / 1e9
ex["smollm2_360m_q8_file_MB"] = 386404992 / 1e6
ex["smollm2_360m_safetensors_MB"] = 723674912 / 1e6
json.dump(ex, open("scripts/p10-f4/sizing_extra_results.json", "w"), indent=1)


def show(o, pre=""):
    if isinstance(o, dict):
        for k, v in o.items():
            show(v, pre + str(k) + ".")
    elif isinstance(o, (list, tuple)):
        print(pre, [round(x, 4) for x in o])
    else:
        print(pre, round(o, 4) if isinstance(o, float) else o)


show(ex)
