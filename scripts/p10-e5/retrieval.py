"""Retrieval recall@k for several chunkers with all-MiniLM-L6-v2 (cached, CPU)."""
import os, sys, json, time
os.environ["HF_HUB_OFFLINE"] = "1"
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
from sentence_transformers import SentenceTransformer
from common import *

t0 = time.time()
model = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
Q = [q[0] for q in QA]
qv = model.encode(Q, normalize_embeddings=True)
res = {}
for name, f in CHUNKERS.items():
    chunks = f()
    cv = model.encode([t for _, t in chunks], normalize_embeddings=True)
    S = qv @ cv.T
    ranks = []
    for qi in range(len(QA)):
        order = np.argsort(-S[qi], kind="stable")
        rel = [relevant(chunks[j][1], qi) for j in order]
        ranks.append(rel.index(True) + 1 if any(rel) else None)
    top3w = [sum(nwords(chunks[j][1]) for j in np.argsort(-S[qi], kind="stable")[:3]) for qi in range(len(QA))]
    ncover = [sum(relevant(t, qi) for _, t in chunks) for qi in range(len(QA))]
    out = {"chunks": len(chunks), "mean_words": round(sum(nwords(t) for _, t in chunks) / len(chunks), 1),
           "ranks": ranks, "mean_words_top3": round(sum(top3w) / len(top3w), 1), "no_chunk_holds_sentence": sum(1 for n in ncover if n == 0)}
    for k in (1, 3, 5):
        out[f"recall@{k}"] = round(sum(1 for r in ranks if r and r <= k) / len(QA), 3)
    res[name] = out
    print(name, {k: v for k, v in out.items() if k != "ranks"})
json.dump(res, open(os.path.join(os.path.dirname(__file__), "retrieval_all.json"), "w"), indent=1)
print("seconds", round(time.time() - t0, 1))
