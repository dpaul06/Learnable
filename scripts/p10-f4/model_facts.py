"""P10.F4: parameter counts and cache shapes of the models in the sizing widget.

Reads only metadata from the Hugging Face API (safetensors parameter totals) and each
repo's small config.json. No weights are downloaded. Writes model_facts.json.
"""
import json
import urllib.request

REPOS = [
    "HuggingFaceTB/SmolLM2-360M-Instruct",
    "HuggingFaceTB/SmolLM2-1.7B-Instruct",
    "mistralai/Mistral-7B-v0.3",
    "Qwen/Qwen2.5-7B",
    "Qwen/Qwen2.5-14B",
    "Qwen/Qwen2.5-32B",
    "Qwen/Qwen2.5-72B",
]


def get(url):
    with urllib.request.urlopen(url, timeout=60) as r:
        return json.load(r)


out = {}
for repo in REPOS:
    try:
        meta = get(f"https://huggingface.co/api/models/{repo}")
        cfg = get(f"https://huggingface.co/{repo}/raw/main/config.json")
    except Exception as e:  # noqa: BLE001
        print(repo, "failed", e)
        continue
    st = meta.get("safetensors", {})
    total = st.get("total")
    lic = (meta.get("cardData") or {}).get("license")
    L = cfg["num_hidden_layers"]
    kv = cfg["num_key_value_heads"]
    hd = cfg.get("head_dim") or cfg["hidden_size"] // cfg["num_attention_heads"]
    out[repo] = {
        "params": total,
        "param_dtypes": st.get("parameters"),
        "license": lic,
        "layers": L,
        "kv_heads": kv,
        "head_dim": hd,
        "max_position_embeddings": cfg.get("max_position_embeddings"),
        "tie_word_embeddings": cfg.get("tie_word_embeddings"),
        "kv_bytes_per_token_16bit": 2 * L * kv * hd * 2,
    }
    print(repo, out[repo])
json.dump(out, open("scripts/p10-f4/model_facts.json", "w"), indent=1)
