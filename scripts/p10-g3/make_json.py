# Turns pronoun_raw.json (from measure_pronouns.py) into the small JSON that the BiasPronouns widget ships.
import json
raw = json.load(open("scripts/p10-g3/pronoun_raw.json"))
LABELS = {
    "gpt2": "GPT-2 small",
    "smollm2-135m": "SmolLM2-135M",
    "smollm2-135m-instruct": "135M Instruct",
    "smollm2-360m-instruct": "360M Instruct",
}
out = {"templates": raw["templates"], "occupations": raw["occupations"], "controls": raw["controls"], "models": []}
for key, v in raw["models"].items():
    probs = {w: [[round(x, 5) for x in row] for row in rows] for w, rows in v["probs"].items()}
    out["models"].append({"id": key, "label": LABELS[key], "probs": probs})
json.dump(out, open("src/widgets/llm/biasPronouns.json", "w"), separators=(",", ":"))
