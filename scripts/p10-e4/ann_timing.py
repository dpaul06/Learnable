"""P10.E4: one exact-versus-approximate search measurement with faiss (CPU, 1 thread).
A synthetic set (NOT real text embeddings): N unit vectors in 384 dimensions drawn around 1,000 random cluster centres.
Run: python3 ann_timing.py [N]   -> prints exact time, HNSW time, recall@10 against the exact result."""
import sys, time, json
import numpy as np
import faiss

faiss.omp_set_num_threads(1)
N = int(sys.argv[1]) if len(sys.argv) > 1 else 200_000
d, nq, k = 384, 500, 10
rg = np.random.default_rng(0)
centres = rg.normal(size=(1000, d)).astype("float32")
def make(n):
    x = centres[rg.integers(0, 1000, n)] + 0.8 * rg.normal(size=(n, d)).astype("float32")
    return x / np.linalg.norm(x, axis=1, keepdims=True)
X, Qv = make(N), make(nq)

flat = faiss.IndexFlatIP(d); flat.add(X)
t = time.perf_counter(); _, I_exact = flat.search(Qv, k); t_exact = (time.perf_counter() - t) / nq

res = {"N": N, "d": d, "k": k, "queries": nq, "faiss": faiss.__version__}
res["exact_ms_per_query"] = t_exact * 1e3
for ef in (16, 64, 256):
    h = faiss.IndexHNSWFlat(d, 32, faiss.METRIC_INNER_PRODUCT)
    h.hnsw.efConstruction = 200
    if ef == 16:
        t = time.perf_counter(); h.add(X); res["hnsw_build_s"] = time.perf_counter() - t
        keep = h
    h = keep
    h.hnsw.efSearch = ef
    t = time.perf_counter(); _, I = h.search(Qv, k); dt = (time.perf_counter() - t) / nq
    rec = np.mean([len(set(I[i]) & set(I_exact[i])) / k for i in range(nq)])
    res[f"hnsw_efSearch_{ef}"] = {"ms_per_query": dt * 1e3, "recall@10": float(rec), "speedup": t_exact / dt}
print(json.dumps(res, indent=1))
