"""Collect the run files written by lora_run.py into src/widgets/llm/loraRun.json (validation curves only, rounded)."""
import json, sys

src = sys.argv[1]  # folder with full.json lora1.json lora4.json lora16.json base.json
out = sys.argv[2]
names = {"full": "Full fine-tuning", "lora16": "LoRA r = 16", "lora4": "LoRA r = 4", "lora1": "LoRA r = 1"}
runs, steps, extra = [], None, {}
for k, label in names.items():
    r = json.load(open(f"{src}/{k}.json"))
    steps = [s for s, _ in r["val"]]
    runs.append(dict(id=k, label=label, trainable=r["trainable"], seconds=r["seconds"], lr=r["lr"], alpha=r["alpha"],
                     val=[[s, round(v, 4)] for s, v in r["val"]]))
    extra[k] = {x: r[x] for x in r if x not in ("val", "train")}
base = json.load(open(f"{src}/base.json"))
data = dict(
    val_steps=steps,
    base_val=round(base["val"][0][1], 4),
    floor=round(base["floor_per_token"], 4),
    total=base["total"],
    val_lines=base["val_lines"],
    val_tokens=base["val_tokens"],
    runs=runs,
)
json.dump(data, open(out, "w"), separators=(",", ":"))
json.dump(extra, open(sys.argv[3], "w"), indent=1)
print(len(open(out).read()), "bytes")
