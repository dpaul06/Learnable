"""P10.E4: embeds the corpus and queries, ranks with BM25, writes the widget's JSON.
Run (CPU only):  python3 build.py <out.json> [<report.json>]
Models: sentence-transformers/all-MiniLM-L6-v2 (Apache-2.0, revision 1110a243...) and openai-community/gpt2 (MIT).
Embeddings are not stored; only scores (rounded to 3 decimals) and 2-D PCA coordinates."""
import json, math, re, sys, collections
import numpy as np
import torch
from corpus import PASSAGES, QUERIES, TOPICS, TOPIC_OF

torch.set_num_threads(4)
MINI = "sentence-transformers/all-MiniLM-L6-v2"
P = np.array(PASSAGES)
N, Q = len(PASSAGES), len(QUERIES)

# ---- 1. sentence embeddings (the library applies mean pooling and L2 normalisation, see the model's modules.json)
from sentence_transformers import SentenceTransformer
st = SentenceTransformer(MINI, device="cpu")
assert st.max_seq_length == 256
Ep = st.encode(PASSAGES, normalize_embeddings=False, convert_to_numpy=True)
Eq = st.encode([q for _, q, _ in QUERIES], convert_to_numpy=True)
print("norms of raw outputs (should be 1 already):", np.linalg.norm(Ep, axis=1)[:3], Ep.shape)
Ep /= np.linalg.norm(Ep, axis=1, keepdims=True)
Eq /= np.linalg.norm(Eq, axis=1, keepdims=True)
S_mini = Eq @ Ep.T

# ---- 2. mean-pooled GPT-2 (not trained for similarity): last hidden state averaged over the tokens
from transformers import AutoTokenizer, AutoModel
tok = AutoTokenizer.from_pretrained("openai-community/gpt2")
gp = AutoModel.from_pretrained("openai-community/gpt2").eval()
def gpt2_embed(texts):
    out = []
    for t in texts:
        ids = tok(t, return_tensors="pt")
        with torch.no_grad():
            h = gp(**ids).last_hidden_state[0]
        v = h.mean(0).numpy()
        out.append(v / np.linalg.norm(v))
    return np.array(out)
Gp = gpt2_embed(PASSAGES)
Gq = gpt2_embed([q for _, q, _ in QUERIES])
S_gpt = Gq @ Gp.T

# ---- 3. BM25 written out (Robertson and Zaragoza 2009; Lucene-style idf), no stemming
STOP = set("a an and are as at be but by can do does for from has have how i if in is it its my of on or so than that the their then there these they this to was we what when which while why will with you your".split())
def toks(s):
    return [w for w in re.findall(r"[a-z0-9]+(?:[.\-][a-z0-9]+)*", s.lower()) if w not in STOP]
D = [toks(p) for p in PASSAGES]
df = collections.Counter(w for d in D for w in set(d))
avg = sum(len(d) for d in D) / N
K1, B = 1.5, 0.75
def bm25(q):
    qs = toks(q)
    sc = np.zeros(N)
    for i, d in enumerate(D):
        tf = collections.Counter(d)
        for w in set(qs):
            if w in tf:
                idf = math.log(1 + (N - df[w] + 0.5) / (df[w] + 0.5))
                sc[i] += idf * tf[w] * (K1 + 1) / (tf[w] + K1 * (1 - B + B * len(d) / avg))
    return sc
S_bm = np.array([bm25(q) for _, q, _ in QUERIES])

S_mini, S_bm = np.round(S_mini, 4), np.round(S_bm, 4)
S_gpt = np.round(S_gpt, 6)   # the page uses these rounded scores

# ---- 4. ranks, reciprocal-rank fusion (constant 60, written by hand), metrics
def ranks_of(S):
    """rank order for each query (ties: lower index first, stable)."""
    return np.argsort(-S, axis=1, kind="stable")
R = {"mini": ranks_of(S_mini), "gpt2": ranks_of(S_gpt), "bm25": ranks_of(S_bm)}
def rrf(S1, S2, k=60):
    out = np.zeros_like(S1)
    for S in (S1, S2):
        order = ranks_of(S)
        for qi in range(Q):
            for pos, pi in enumerate(order[qi]):
                if S[qi, pi] > 0 or S is S_mini:   # BM25 zero scores are not matches and add nothing
                    out[qi, pi] += 1 / (k + pos + 1)
    return out
S_hyb = rrf(S_mini, S_bm)
R["hybrid"] = ranks_of(S_hyb)

def metrics(order, ks=(1, 3, 5, 10), name_=''):
    rec = {k: 0.0 for k in ks}; mrr = 0.0; firsts = []
    for qi, (_, _, rel) in enumerate(QUERIES):
        pos = [int(np.where(order[qi] == r)[0][0]) + 1 for r in rel]
        if name_ == "bm25":   # a passage with BM25 score 0 shares no word with the query: not retrieved at all
            pos = [p if S_bm[qi, order[qi][p - 1]] > 0 else 10**9 for p in pos]
        first = min(pos); firsts.append(first); mrr += 1 / first
        for k in ks:
            rec[k] += sum(1 for p in pos if p <= k) / len(rel)
    return {f"recall@{k}": rec[k] / Q for k in ks} | {"mrr": mrr / Q}, firsts
report = {}
for name, order in R.items():
    m, firsts = metrics(order, name_=name)
    report[name] = {"metrics": m, "first_relevant_rank": firsts}
    print(name, {k: round(v, 3) for k, v in m.items()}, firsts)
# by kind
kinds = sorted(set(k for k, _, _ in QUERIES))
for name, order in R.items():
    for kd in kinds:
        idx = [i for i, (k, _, _) in enumerate(QUERIES) if k == kd]
        mrr = np.mean([1 / report[name]["first_relevant_rank"][i] for i in idx])
        r1 = np.mean([report[name]["first_relevant_rank"][i] == 1 for i in idx])
        print(f"  {name:7s} {kd:10s} n={len(idx)} MRR {mrr:.3f} top-1 {r1:.2f}")
        report[name].setdefault("by_kind", {})[kd] = {"n": len(idx), "mrr": mrr, "top1": r1}

# ---- 5. anisotropy: average cosine of two different passages
def avg_cos(E):
    C = E @ E.T
    return float((C.sum() - np.trace(C)) / (len(E) * (len(E) - 1)))
report["avg_cos_between_passages"] = {"mini": avg_cos(Ep), "gpt2": avg_cos(Gp)}
print("average cosine between two different passages:", report["avg_cos_between_passages"])
# same-topic against different-topic average cosine
topic = np.array(TOPIC_OF)
for nm, E in (("mini", Ep), ("gpt2", Gp)):
    C = E @ E.T
    same = C[(topic[:, None] == topic[None, :]) & ~np.eye(N, dtype=bool)].mean()
    diff = C[topic[:, None] != topic[None, :]].mean()
    report.setdefault("same_vs_different_topic", {})[nm] = {"same": float(same), "different": float(diff)}
    print(nm, "same-topic avg cos", round(float(same), 3), "different-topic", round(float(diff), 3))

# ---- 5b. why GPT-2 vectors all look alike: the mean vector, and what centring does
mg = Gp.mean(0)
share = (mg ** 2) / (mg ** 2).sum()
report["gpt2_mean_vector"] = {"norm": float(np.linalg.norm(mg)), "top3_dim_share_of_squared_norm": float(np.sort(share)[-3:].sum())}
print("gpt2 mean-vector norm", np.linalg.norm(mg), "top-3 dims share of its squared norm", np.sort(share)[-3:].sum())
Gp_c = Gp - mg; Gq_c = Gq - mg
Gp_c /= np.linalg.norm(Gp_c, axis=1, keepdims=True); Gq_c /= np.linalg.norm(Gq_c, axis=1, keepdims=True)
mc, fc = metrics(ranks_of(Gq_c @ Gp_c.T))
report["gpt2_centred"] = {"metrics": mc, "avg_cos": avg_cos(Gp_c)}
print("gpt2 centred (subtract corpus mean):", {k: round(v, 3) for k, v in mc.items()}, "avg cos", avg_cos(Gp_c))
# token lengths
lens = [len(st.tokenizer(p)["input_ids"]) for p in PASSAGES]
report["wordpiece_lengths"] = {"min": min(lens), "max": max(lens), "mean": float(np.mean(lens))}
print("wordpieces per passage (with [CLS] and [SEP]): min", min(lens), "max", max(lens), "mean", np.mean(lens))

# ---- 6. PCA to 2-D of the MiniLM passage vectors (queries projected with the same map)
mu = Ep.mean(0)
U, s, Vt = np.linalg.svd(Ep - mu, full_matrices=False)
proj = lambda E: (E - mu) @ Vt[:2].T
Pp, Pq = proj(Ep), proj(Eq)
var = (s ** 2) / (s ** 2).sum()
report["pca_explained_variance_first_two"] = [float(var[0]), float(var[1])]
print("PCA explained variance of the first two components:", var[:2], "sum", var[:2].sum())
scale = max(np.abs(Pp).max(), np.abs(Pq).max())

r3 = lambda a: [[round(float(x), 3) for x in row] for row in a]
out = {
    "info": {"model": MINI, "revision": "1110a243fdf4706b3f48f1d95db1a4f5529b4d41", "licence": "Apache-2.0",
             "gpt2": "openai-community/gpt2 (MIT), last hidden state, mean over tokens",
             "bm25": {"k1": K1, "b": B, "stopwords": len(STOP), "stemming": False},
             "rrf_k": 60, "corpus_licence": "CC0, written for this lesson"},
    "topics": TOPICS, "topic_of": TOPIC_OF,
    "passages": PASSAGES,
    "queries": [{"kind": k, "q": q, "rel": rel} for k, q, rel in QUERIES],
    "mini": S_mini.tolist(), "gpt2": S_gpt.tolist(), "bm25": S_bm.tolist(),
    "pca": {"passages": r3(Pp / scale), "queries": r3(Pq / scale), "var": [round(float(var[0]), 4), round(float(var[1]), 4)]},
}
json.dump(out, open(sys.argv[1], "w"), separators=(",", ":"))
json.dump(report, open(sys.argv[2], "w"), indent=1, default=float) if len(sys.argv) > 2 else None
print("bytes:", len(json.dumps(out, separators=(",", ":"))))
