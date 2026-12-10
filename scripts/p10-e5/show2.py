import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from common import contains_answer
R = json.load(open(os.path.join(os.path.dirname(__file__), "run_rag.json")))
rows = R["rows"]
ok = lambda r, n: contains_answer(r["conds"][n]["answer"], r["q"])
t1 = {r["q"] for r in rows if ok(r, "top1")}
t3 = {r["q"] for r in rows if ok(r, "top3")}
print("right at k=1 only", sorted(t1 - t3), "at k=3 only", sorted(t3 - t1), "both", len(t1 & t3))
print("top1 misses", [r["q"] for r in rows if not r["conds"]["top1"]["has_gold"]])
print("gold wrong", [(r["q"], r["conds"]["gold"]["answer"][:30]) for r in rows if not ok(r, "gold")])
print("top3 wrong", [r["q"] for r in rows if not ok(r, "top3")])
for q in (4, 9, 10):
    r = rows[q]
    print(q, r["question"], "|", r["conds"]["miss3"]["answer"])
    print(r["conds"]["miss3"]["user"][:900])
r = rows[3]
print("meal rerank3 chunks", r["conds"]["rerank3"]["chunks"], "top10 judge", [(c["id"], c["judge"], c["relevant"]) for c in r["top10"]][:6])
print("stage rank of right chunk for Q3 by judge", sorted(r["top10"], key=lambda c: -c["judge"]).index(next(c for c in r["top10"] if c["relevant"])) + 1)
