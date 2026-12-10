"""P10.F4: builds the small data file of the sizing widget from verified sources.

Inputs: model_facts.json (Hugging Face API + config.json, fetched by model_facts.py),
bits per weight from the llama.cpp quantize README (Llama 3.1 8B table, read 2026-12-10),
bandwidths from the official pages named in the plan's Fact-check table, and the
bandwidth measured on the lesson machine (bandwidth_results.json).
Writes src/widgets/llm/localModels.json (a few KB).
"""
import json

facts = json.load(open("scripts/p10-f4/model_facts.json"))
bw = json.load(open("scripts/p10-f4/bandwidth_results.json"))
measured_read = round(bw["torch_sum_read_8threads"]["best_GBps"])  # GB/s, one machine

short = {
    "HuggingFaceTB/SmolLM2-360M-Instruct": "SmolLM2 360M",
    "HuggingFaceTB/SmolLM2-1.7B-Instruct": "SmolLM2 1.7B",
    "mistralai/Mistral-7B-v0.3": "Mistral 7B v0.3",
    "Qwen/Qwen2.5-7B": "Qwen2.5 7B",
    "Qwen/Qwen2.5-14B": "Qwen2.5 14B",
    "Qwen/Qwen2.5-32B": "Qwen2.5 32B",
    "Qwen/Qwen2.5-72B": "Qwen2.5 72B",
}
models = []
for repo, label in short.items():
    f = facts[repo]
    models.append({
        "id": repo.split("/")[1].lower(),
        "label": label,
        "repo": repo,
        "params": f["params"],
        "layers": f["layers"],
        "kvHeads": f["kv_heads"],
        "headDim": f["head_dim"],
        "maxCtx": f["max_position_embeddings"],
        "licence": f["license"],
    })

# bits per weight of llama.cpp's file types for Llama 3.1 8B (quantize README table)
quants = [
    {"id": "f16", "label": "F16", "bpw": 16.0005},
    {"id": "q8_0", "label": "Q8_0", "bpw": 8.5008},
    {"id": "q6_k", "label": "Q6_K", "bpw": 6.5633},
    {"id": "q5_k_m", "label": "Q5_K_M", "bpw": 5.7036},
    {"id": "q4_k_m", "label": "Q4_K_M", "bpw": 4.8944},
    {"id": "q3_k_m", "label": "Q3_K_M", "bpw": 3.9960},
    {"id": "q2_k", "label": "Q2_K", "bpw": 3.1593},
]

machines = [
    {"id": "cpu", "label": "Laptop CPU, 16 GB RAM", "kind": "cpu", "mem": 16, "bw": measured_read,
     "note": f"bandwidth: measured on the lesson's machine ({measured_read} GB/s); replace it with yours"},
    {"id": "m4", "label": "Apple M4, 32 GB", "kind": "unified", "mem": 32, "bw": 120,
     "note": "Apple: up to 32 GB unified memory, 120 GB/s (newsroom, 2024)"},
    {"id": "m4pro", "label": "Apple M4 Pro, 64 GB", "kind": "unified", "mem": 64, "bw": 273,
     "note": "Apple: up to 64 GB, 273 GB/s (newsroom, 2024)"},
    {"id": "m4max", "label": "Apple M4 Max, 128 GB", "kind": "unified", "mem": 128, "bw": 546,
     "note": "Apple: up to 128 GB, up to 546 GB/s (newsroom, 2024)"},
    {"id": "rtx4090", "label": "RTX 4090, 24 GB", "kind": "gpu", "mem": 24, "bw": 1008,
     "note": "NVIDIA: 24 GB GDDR6X; 1,008 GB/s from the Ada whitepaper (P10.B8)"},
    {"id": "a100", "label": "A100 80 GB SXM", "kind": "gpu", "mem": 80, "bw": 2039,
     "note": "NVIDIA A100 80 GB SXM: 80 GB HBM2e, 2,039 GB/s (P10.B8)"},
    {"id": "mygpu", "label": "My own GPU", "kind": "gpu", "mem": 8, "bw": 300,
     "note": "placeholders: type the VRAM and bandwidth from your card's spec sheet"},
    {"id": "myunified", "label": "My own shared-memory machine", "kind": "unified", "mem": 16, "bw": 100,
     "note": "placeholders: type your memory size and its bandwidth"},
]
data = {"models": models, "quants": quants, "machines": machines, "ramBw": measured_read, "ramGB": 32}
json.dump(data, open("src/widgets/llm/localModels.json", "w"), indent=1)
print(json.dumps(data)[:600], len(json.dumps(data)))
