"""Re-apply the scoring rules to the stored run (no model needed). Usage: python3 rescore.py"""
import json
import scoring

d = json.load(open("run_p10e6.json"))
for r in d["results"]:
    scoring.score(d["tasks"][r["id"] - 1], r)
json.dump(d, open("run_p10e6.json", "w"), indent=1)
print("rescored", len(d["results"]))
