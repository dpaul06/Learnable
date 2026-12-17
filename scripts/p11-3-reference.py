"""P11.3: reference numbers for the lesson text and the spec (NumPy). Run after p11-3-make-data.py.
Writes tests/data/P11.3-reference.json and prints everything the lesson quotes."""
import json, numpy as np

d = json.load(open("src/widgets/electives/recsysData.json"))
MU, LAM = d["mu"], d["lambda"]
Q = np.array([m["q"] for m in d["movies"]]); BI = np.array([m["b"] for m in d["movies"]])
out = {}

def fit(ratings, lam=LAM):
    X = np.array([[1, *Q[i]] for i, _ in ratings]).reshape(-1, 3)
    y = np.array([r - MU - BI[i] for i, r in ratings])
    w = np.linalg.solve(X.T @ X + lam * np.eye(3), X.T @ y)
    return w[0], w[1:]
def top(b, p, rated, k=5):
    s = MU + BI + b + Q @ p
    idx = [i for i in np.argsort(-s, kind="stable") if i not in rated][:k]
    return [int(i) for i in idx], [float(s[i]) for i in idx]

# 1. every stored user is reproduced by the browser's least-squares step
dev = 0
for u in d["users"]:
    b, p = fit(u["r"]); dev = max(dev, abs(b - u["b"]), *abs(p - np.array(u["p"])))
print("max deviation of refit vs stored user vectors", dev)
out["max_refit_dev"] = dev
out["users"] = {}
for u in (0, 7, 42):
    us = d["users"][u]; rated = {i for i, _ in us["r"]}
    t, s = top(us["b"], np.array(us["p"]), rated)
    out["users"][u] = {"n": len(us["r"]), "b": us["b"], "p": us["p"], "top": t, "scores": s, "mean": float(np.mean([r for _, r in us["r"]]))}
    print("user", u, out["users"][u])
P = {"space": [[0,5],[1,5],[2,4],[20,1],[30,1],[40,2]], "comedy": [[24,5],[25,5],[26,4],[0,2],[12,1],[36,2]]}
out["presets"] = {}
for k, rs in P.items():
    b, p = fit(rs); t, s = top(b, p, {i for i, _ in rs})
    out["presets"][k] = {"b": float(b), "p": [float(x) for x in p], "top": t, "scores": s}
    print(k, b, p, t, [d["movies"][i]["t"] for i in t], np.round(s, 2))
b, p = fit([[0, 5]]); out["one_rating"] = {"b": float(b), "p": [float(x) for x in p], "top": top(b, p, {0})[0]}
print("one rating (Orbit Seven=5):", b, p, top(b, p, {0}))
b, p = fit([]); t, s = top(b, p, set()); out["no_rating"] = {"top": t, "scores": s}
print("no ratings top", t, [d["movies"][i]["t"] for i in t], np.round(s, 2))
# popularity (most rated) and best mean+bias
pop = np.argsort(-np.array([m["n"] for m in d["movies"]]), kind="stable")[:5]
print("most rated", list(pop), [d["movies"][i]["t"] for i in pop])
# neighbours
def nn(i, k=4):
    c = Q @ Q[i] / (np.linalg.norm(Q, axis=1) * np.linalg.norm(Q[i]))
    c[i] = -9
    idx = np.argsort(-c, kind="stable")[:k]
    return [int(j) for j in idx], [float(c[j]) for j in idx]
out["nn"] = {i: nn(i) for i in (0, 29, 43)}
for i in (0, 29, 43): print("nn", i, d["movies"][i]["t"], [d["movies"][j]["t"] for j in nn(i)[0]], np.round(nn(i)[1], 3))
# the dot product worked example for the lesson: user 0 and movie 29
u0 = d["users"][0]; i = 29
print("user 0 x movie", i, d["movies"][i]["t"], "mu", MU, "bi", BI[i], "bu", u0["b"], "p", u0["p"], "q", Q[i], "dot", np.dot(u0["p"], Q[i]),
      "score", MU + BI[i] + u0["b"] + np.dot(u0["p"], Q[i]))
out["eval"] = d["eval"]; out["n_ratings"] = d["n_ratings"]
# long tail
n = np.sort([m["n"] for m in d["movies"]])[::-1]
out["tail"] = {"top10_share": float(n[:10].sum() / n.sum()), "bottom24_share": float(n[24:].sum() / n.sum()), "max": int(n[0]), "min": int(n[-1])}
print(out["tail"], d["eval"], d["n_ratings"] / (100 * 48))

# 2. toy table (Ana..Eli x A..E), centred item-item
R = np.array([[5,4,0,1,1],[4,5,4,0,2],[0,4,3,3,0],[1,0,2,5,4],[2,1,0,4,5]], float); M = R > 0
um = np.array([R[u][M[u]].mean() for u in range(5)]); C = np.where(M, R - um[:, None], 0)
def sim(i, j):
    both = M[:, i] & M[:, j]; a, b = C[both, i], C[both, j]; return float(a @ b / np.sqrt(a @ a * b @ b))
def rawcos(i, j):
    both = M[:, i] & M[:, j]; a, b = R[both, i], R[both, j]; return float(a @ b / np.sqrt(a @ a * b @ b))
S = {f"C{'ABCDE'[j]}": sim(2, j) for j in (0, 1, 3, 4)}
num = sum(S[f"C{'ABCDE'[j]}"] * C[0, j] for j in (0, 1, 3, 4)); den = sum(abs(S[f"C{'ABCDE'[j]}"]) for j in (0, 1, 3, 4))
pred = um[0] + num / den
out["toy"] = {"user_means": um.tolist(), "centred_ana": C[0].tolist(), "sim_C": S, "raw_CD": rawcos(2, 3), "num": num, "den": den, "pred_ana_C": pred}
print("toy", json.dumps(out["toy"]))
# 3. SGD step
p = np.array([0.5, -0.2]); q = np.array([1.0, 0.4]); t = 2.0; g = 0.1; lam = 0.1
e = t - q @ p; q2 = q + g * (e * p - lam * q); p2 = p + g * (e * q - lam * p)
out["sgd"] = {"pred": float(q @ p), "e": float(e), "q2": q2.tolist(), "p2": p2.tolist(), "pred2": float(q2 @ p2), "e2": float(t - q2 @ p2)}
print("sgd", out["sgd"])
# 4. ranking metrics
rel = np.array([1, 0, 1, 0, 0]); tot = 3
dcg = lambda r: sum(x / np.log2(k + 2) for k, x in enumerate(r))
ideal = dcg(sorted(rel.tolist() + [1] * 0, reverse=True)[:5]) if False else dcg([1, 1, 1, 0, 0])
out["rank"] = {"P5": rel.sum() / 5, "R5": rel.sum() / tot, "dcg": dcg(rel), "idcg": ideal, "ndcg": dcg(rel) / ideal,
               "dcg_b": dcg([0, 0, 1, 1, 0]), "ndcg_b": dcg([0, 0, 1, 1, 0]) / ideal}
print("rank", out["rank"])
# 5. implicit confidence
out["implicit"] = {"c0": 1, "c1": 1 + 40 * 1, "c3": 1 + 40 * 3}
# 6. in-batch softmax
s = np.array([[2.0, 1.0, 0.5], [1.5, 2.0, 0.2], [0.8, 0.6, 1.8]]); pj = np.array([0.5, 0.3, 0.05])
def loss(sc): 
    lp = sc - np.log(np.exp(sc).sum(1, keepdims=True)); return -np.diag(lp)
l0 = loss(s); l1 = loss(s - np.log(pj))
sm = lambda x: np.exp(x) / np.exp(x).sum(1, keepdims=True)
out["batch"] = {"loss_plain": l0.tolist(), "loss_corr": l1.tolist(), "mean_plain": float(l0.mean()), "mean_corr": float(l1.mean()),
                "row3_plain": sm(s)[2].tolist(), "row3_corr": sm(s - np.log(pj))[2].tolist()}
print("batch", json.dumps(out["batch"]))
json.dump(out, open("tests/data/P11.3-reference.json", "w"), indent=1)
