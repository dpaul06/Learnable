import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from common import contains_answer
HERE = os.path.dirname(__file__)
R = json.load(open(os.path.join(HERE, "run_rag.json")))
names = sys.argv[1:] or ["closed", "gold", "top3"]
for r in R["rows"]:
    print(r["q"], r["question"][:60], "| want", r["answers"][:1])
    for n in names:
        v = r["conds"][n]
        print("   ", n, "OK " if contains_answer(v["answer"], r["q"]) else "BAD", "gold" if v["has_gold"] else "----", repr(v["answer"][:110]))
