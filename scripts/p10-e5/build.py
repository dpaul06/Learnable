"""Build src/widgets/llm/ragPipelineData.json and report.json from run_rag.json (no models needed)."""
import os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from common import *

HERE = os.path.dirname(__file__)
R = json.load(open(os.path.join(HERE, "run_rag.json")))
rows, chunks = R["rows"], R["chunks_main"]
# Re-score every stored answer with the final rule (run_rag.py stored the first version of the rule, which
# missed "Tuesdays" and accepted a list of weekdays for the museum question). The answers are not changed.
for r in rows:
    for c in r["conds"].values():
        c["correct"] = contains_answer(c["answer"], r["q"])
fchunks = R["chunks_frag"]

COND_ORDER = ["closed", "gold", "top1", "top3", "top5", "miss3", "rerank3", "pos1", "pos3", "pos5", "frag3"]
used = set()
out_rows = []
for r in rows:
    qi = r["q"]
    top = [c["id"] for c in r["top10"]]
    cand = {}
    for c in r["top10"]:
        cand[c["id"]] = [c["cos"], int(c["relevant"])]
    conds = {}
    for name, c in r["conds"].items():
        if name in ("gold", "frag3"):
            continue  # not shown in the widget
        ids = c["chunks"]
        for j in ids:
            used.add(j)
            if j not in cand:
                cand[j] = [None, int(relevant(chunks[j]["text"], qi))]
        conds[name] = {"ids": ids, "ans": c["answer"], "ok": c["correct"], "gold": c["has_gold"], "tok": c["prompt_tokens"]}
    for j in top:
        used.add(j)
    out_rows.append({"top": top, "judge": [c["judge"] for c in r["top10"]], "cand": {str(k): v for k, v in cand.items()},
                     "conds": conds})

data = {"info": {"llm": R["settings"]["llm"], "embedder": R["settings"]["embedder"], "revisions": R["settings"]["revisions"],
                 "chunker": R["settings"]["main_chunker"], "nChunks": len(chunks), "decoding": R["settings"]["decoding"],
                 "corpus": "ten invented documents plus 84 filler passages, CC0, written for the lessons"},
        "sys": {"rag": R["settings"]["system_rag"], "closed": R["settings"]["system_closed"]},
        "questions": [{"q": r["question"], "a": r["answers"][0] if r["answers"] else ""} for r in rows],
        "chunks": {str(j): chunks[j]["text"] for j in sorted(used)},
        "rows": out_rows}
# display answers: the accepted string that is the clearest
DISPLAY = {}
json.dump(data, open(os.path.join(HERE, "..", "..", "src", "widgets", "llm", "ragPipelineData.json"), "w"), separators=(",", ":"))

# ---- report
rep = {"n_questions": len(rows), "timing": R["timing"], "settings": R["settings"], "conds": {}}
for name in COND_ORDER:
    ok = sum(1 for r in rows if r["conds"][name]["correct"])
    gold = sum(1 for r in rows if r["conds"][name]["has_gold"])
    toks = [r["conds"][name]["prompt_tokens"] for r in rows]
    cell = {"correct": ok, "has_gold": gold, "mean_prompt_tokens": round(sum(toks) / len(toks), 1)}
    if name != "closed":
        grounded = sum(1 for r in rows if r["conds"][name]["has_gold"] and r["conds"][name]["correct"])
        gen_err = sum(1 for r in rows if r["conds"][name]["has_gold"] and not r["conds"][name]["correct"])
        lucky = sum(1 for r in rows if not r["conds"][name]["has_gold"] and r["conds"][name]["correct"])
        miss = sum(1 for r in rows if not r["conds"][name]["has_gold"] and not r["conds"][name]["correct"])
        cell["dont_know"] = sum(1 for r in rows if "don't know" in r["conds"][name]["answer"].lower())
        cell.update({"right_grounded": grounded, "generation_error": gen_err, "right_without_evidence": lucky, "retrieval_miss": miss})
    rep["conds"][name] = cell

# reranker effect on retrieval (top-10 list of the main chunker)
def rank_of_first_rel(order_flags):
    for i, f in enumerate(order_flags):
        if f:
            return i + 1
    return None
bi, rr = [], []
for r in rows:
    flags = [c["relevant"] for c in r["top10"]]
    bi.append(rank_of_first_rel(flags))
    jorder = sorted(r["top10"], key=lambda c: -c["judge"])
    rr.append(rank_of_first_rel([c["relevant"] for c in jorder]))
def at(rs, k):
    return sum(1 for x in rs if x and x <= k)
rep["rerank"] = {"bi": {f"recall@{k}": at(bi, k) for k in (1, 3, 5, 10)}, "judge": {f"recall@{k}": at(rr, k) for k in (1, 3, 5, 10)},
                 "bi_ranks": bi, "judge_ranks": rr}
json.dump(rep, open(os.path.join(HERE, "report.json"), "w"), indent=1)
print(json.dumps({k: v for k, v in rep.items() if k not in ("settings",)}, indent=1))
print("data bytes", os.path.getsize(os.path.join(HERE, "..", "..", "src", "widgets", "llm", "ragPipelineData.json")))
