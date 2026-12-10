"""Every other number of the P10.E5 lesson: token counts, chunk arithmetic, the four-way table, exercise answers."""
import os, sys, json, math
os.environ["HF_HUB_OFFLINE"] = "1"
sys.path.insert(0, os.path.dirname(__file__))
from transformers import AutoTokenizer
from corpus import DOCS, QA, N_MAIN
from common import *

tok = AutoTokenizer.from_pretrained("HuggingFaceTB/SmolLM2-360M-Instruct")
main = DOCS[:N_MAIN]
words = sum(nwords(t) for _, t in main)
toks = len(tok.encode("\n\n".join(t for _, t in main)))
print("main documents:", N_MAIN, "words", words, "tokens", toks)
allw = sum(nwords(t) for _, t in DOCS)
allt = len(tok.encode("\n\n".join(t for _, t in DOCS)))
print("all", len(DOCS), "documents words", allw, "tokens", allt)
lens = [nwords(evidence_sentence(q)) for q in range(len(QA))]
print("evidence sentence words min/max/mean", min(lens), max(lens), round(sum(lens) / len(lens), 1))
R = json.load(open(os.path.join(os.path.dirname(__file__), "run_rag.json")))
chunks = R["chunks_main"]
print("main chunker: chunks", len(chunks), "of which from the ten documents", sum(1 for c in chunks if c["doc"] < N_MAIN))
print("system prompt tokens", len(tok.encode(R["settings"]["system_rag"])))

# exercise 1: windows
def nwin(n, size, ov):
    a, c = 0, 0
    while True:
        c += 1
        if a + size >= n:
            return c
        a += size - ov
print("windows(1000, 200, 50) =", nwin(1000, 200, 50), "formula", math.ceil((1000 - 200) / 150) + 1)
print("windows(1000, 200, 0) =", nwin(1000, 200, 0))
# exercise 2
print("k max", (2048 - 150 - 300) // 400, (2048 - 150 - 300) / 400)
# exercise 3
print("top1", 19 / 23 * 14 / 19, 14 / 19, "top3", 18 / 23, 23 / 23 * 18 / 23)
# the four-way table from report.json
rep = json.load(open(os.path.join(os.path.dirname(__file__), "report.json")))
for k in ("top1", "top3", "top5", "miss3", "gold", "rerank3", "pos1", "pos3", "pos5", "frag3"):
    c = rep["conds"][k]
    print(k, c["correct"], "of 23; right and supported", c.get("right_grounded"), "gen error", c.get("generation_error"),
          "miss", c.get("retrieval_miss"), "dont know", c.get("dont_know"), "tokens", c["mean_prompt_tokens"])
# which wrong answers with the evidence present at k=3 are refusals?
rows = R["rows"]
n_ref = n_other = 0
for r in rows:
    c = r["conds"]["top3"]
    ok = contains_answer(c["answer"], r["q"])
    if c["has_gold"] and not ok:
        if "don't know" in c["answer"].lower():
            n_ref += 1
        else:
            n_other += 1
            print("   other wrong at k=3:", r["q"], c["answer"])
print("k=3 wrong with evidence: refusals", n_ref, "other", n_other)
# miss3: wrong, not refusal
n_ref = sum(1 for r in rows if "don't know" in r["conds"]["miss3"]["answer"].lower())
print("miss3 refusals", n_ref, "confident wrong", len(rows) - n_ref)
# timing
print("timing", R["timing"])
