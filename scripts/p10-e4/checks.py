"""P10.E4: every number in the lesson that is not in report.json or ann_timing.py comes from this file.
Run (CPU only):  HF_HUB_OFFLINE=1 python3 checks.py"""
import numpy as np
from corpus import PASSAGES

# ---- Cell 1: cosine, dot product and Euclidean distance, raw and normalised vectors
q = np.array([1.0, 2.0])
docs = np.array([[2.0, 4.1], [10.0, 0.0], [0.5, 0.6], [-1.0, 3.0]])
def unit(x): return x / np.linalg.norm(x, axis=-1, keepdims=True)
print("raw dot", docs @ q, "order", np.argsort(-(docs @ q)))
cos = unit(docs) @ unit(q); print("cosine", cos.round(3), "order", np.argsort(-cos))
eu = np.linalg.norm(docs - q, axis=1); print("euclid raw", eu.round(3), "order", np.argsort(eu))
qu, du = unit(q), unit(docs)
print("normalised dot", (du @ qu).round(3), "order", np.argsort(-(du @ qu)))
e2 = np.linalg.norm(du - qu, axis=1) ** 2; print("normalised squared euclid", e2.round(3), "order", np.argsort(e2), "2-2cos", (2 - 2 * (du @ qu)).round(3))

# ---- Cell 2: in-batch negatives, same 3 x 3 matrix as the CLIP lesson (rows = queries, columns = passages)
def softmax(z, axis): e = np.exp(z - z.max(axis=axis, keepdims=True)); return e / e.sum(axis=axis, keepdims=True)
C = np.array([[0.8, 0.3, 0.1], [0.4, 0.5, 0.2], [0.0, 0.6, 0.7]])
for s in (5, 20):
    P = softmax(C * s, 1); li = -np.log(np.diag(P)); print("scale", s, "row softmax", P.round(3).tolist(), "losses", li.round(3), "mean", li.mean().round(3))
# one query's loss when a hard negative (cosine 0.75 with query 1) joins the batch as an extra column
C4 = np.hstack([C, [[0.75], [0.2], [0.1]]])
P4 = softmax(C4 * 5, 1); l4 = -np.log(np.diag(P4)[:3]); print("with hard negative, scale 5", l4.round(3), l4.mean().round(3))
# the symmetric (both directions) loss at scale 5 is the CLIP lesson's 0.429
Pc = softmax(C * 5, 0); print("columns mean", (-np.log(np.diag(Pc))).mean().round(3))
print("ln 3", np.log(3).round(3), "ln 1024", np.log(1024).round(3), "ln 32768", np.log(32768).round(3))

# ---- Cell 3: recall@k and MRR on a tiny result list
ranked = [[7, 3, 9, 1, 4], [2, 8, 5, 6, 0], [4, 1, 3, 9, 2]]
relevant = [{3}, {5, 0}, {8}]
for k in (1, 3, 5):
    rec = np.mean([len(set(r[:k]) & rel) / len(rel) for r, rel in zip(ranked, relevant)]); print("recall@", k, round(rec, 3))
rr = []
for r, rel in zip(ranked, relevant):
    pos = [i + 1 for i, p in enumerate(r) if p in rel]; rr.append(1 / min(pos) if pos else 0)
print("reciprocal ranks", [round(x, 3) for x in rr], "MRR", round(float(np.mean(rr)), 3))

# ---- costs
N, d = 1_000_000, 384
print("exact search, 1e6 x 384: multiply-adds", N * d, "float32 bytes", N * d * 4, "GB", N * d * 4 / 1e9)
print("this page: encode", 84 + 22, "texts; cross-encoder pairs 22 x 84 =", 22 * 84)
print("SBERT: n(n-1)/2 for n=10000 =", 10000 * 9999 // 2)
print("BERT-base-sized vs MiniLM size: see model facts below")

# ---- model facts and the truncation experiment
from sentence_transformers import SentenceTransformer
st = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2", device="cpu")
n = sum(p.numel() for p in st[0].auto_model.parameters())
print("MiniLM parameters", n, "float32 MB", n * 4 / 1e6, "max_seq_length", st.max_seq_length, "dim", st.get_sentence_embedding_dimension())
print("pooling:", st[1].get_pooling_mode_str(), "| modules:", [type(m).__name__ for m in st])
tok = st.tokenizer
head = " ".join(PASSAGES[:14])                       # about 280 wordpieces
tail = "Error code E-4091 on the Brightline P200 printer means the toner cartridge is not seated properly."
print("head wordpieces", len(tok(head)["input_ids"]), "head+tail wordpieces", len(tok(head + " " + tail)["input_ids"]))
e = st.encode([head, head + " " + tail, tail, "E-4091"], normalize_embeddings=True)
print("cos(head, head+tail) =", float(e[0] @ e[1]), "(1.0 means the tail was cut off)")
print("cos(tail alone, query E-4091) =", float(e[2] @ e[3]), " cos(head+tail, query) =", float(e[1] @ e[3]), " cos(head, query) =", float(e[0] @ e[3]))
# a short head: the tail is kept
short = " ".join(PASSAGES[:3])
e2 = st.encode([short, short + " " + tail, "E-4091"], normalize_embeddings=True)
print("short head wordpieces", len(tok(short)["input_ids"]), "cos(short, short+tail) =", float(e2[0] @ e2[1]), " cos(short+tail, E-4091) =", float(e2[1] @ e2[2]))
# negation
pairs = [("The film was good.", "The film was not good."), ("The film was good.", "I enjoyed the movie."), ("The film was good.", "The tomatoes need more sun."),
         ("Take this medicine with food.", "Do not take this medicine with food."), ("Take this medicine with food.", "Swallow this pill during a meal.")]
for a, b in pairs:
    v = st.encode([a, b], normalize_embeddings=True); print(f"cos({a!r}, {b!r}) = {float(v[0] @ v[1]):.3f}")
# query versus the whole corpus: raw cosine scale
Ep = st.encode(PASSAGES, normalize_embeddings=True)
print("pairwise cosines of different passages: mean", float((Ep @ Ep.T)[~np.eye(len(Ep), dtype=bool)].mean()), "max", float((Ep @ Ep.T)[~np.eye(len(Ep), dtype=bool)].max()))
