"""P11.3: build the SYNTHETIC ratings data for the movie embedding explorer.

Everything here is invented: the film titles, the users and the ratings. Run:
    python3 scripts/p11-3-make-data.py
Writes src/widgets/electives/recsysData.json (shipped) and tests/data/P11.3-reference.json (spec).
"""
import json, os, numpy as np

rng = np.random.default_rng(1103)
GENRES = ["Space adventure", "Crime thriller", "Cosy comedy", "Period romance"]
TITLES = [
    ["Orbit Seven", "The Last Lighthouse Ship", "Nova Drift", "Red Planet Run", "Starling Gate", "Beyond Kepler Row",
     "Comet Harbour", "Ion Storm Rising", "Lunar Postman", "Deep Signal", "The Quiet Rocket", "Helios Crew"],
    ["Night Ledger", "The Glass Alibi", "Dead Drop Alley", "Cold Case Harbour", "Marlow Street Files", "The Seventh Witness",
     "Smoke and Receipts", "Parallel Fingerprint", "The Locked Orchard", "Blackout Detective", "Ninth Floor Whisper", "Paper Trail"],
    ["Tea at Number Nine", "The Bakery Mix-Up", "Grandma Joins the Band", "Sunday Pancake Club", "My Cousin the Mayor",
     "Wrong Wedding, Right Cake", "Pigeon Postal Service", "The Great Sock Swap", "Sorry About the Goat", "Noodle Night",
     "The Lost Umbrella Tour", "Uncle Bernard Cooks"],
    ["A Letter from Lisbon", "The Duchess of Fenwick", "Candlelight Waltz", "Summer at Elmsworth", "The Harp and the Heir",
     "Lace and Lanterns", "Promises at Alder Row", "The Rose Ledger", "Winter Masque", "Ribbons in the Rain",
     "The Governess Returns", "Moonlit Orangery"],
]
NI_PER, NU = 12, 100
NI = 4 * NI_PER
ang = np.deg2rad([45, 135, 225, 315])
centres = np.stack([np.cos(ang), np.sin(ang)], 1)

item_genre = np.repeat(np.arange(4), NI_PER)
Qtrue = centres[item_genre] + rng.normal(0, 0.28, (NI, 2))
b_i_true = rng.normal(0, 0.35, NI)
user_genre = rng.integers(0, 4, NU)
Ptrue = centres[user_genre] * rng.uniform(0.7, 1.3, (NU, 1)) + rng.normal(0, 0.35, (NU, 2))
b_u_true = rng.normal(0, 0.35, NU)
MU_TRUE = 3.3
aff = Ptrue @ Qtrue.T
raw = MU_TRUE + b_i_true[None] + b_u_true[:, None] + 1.1 * aff + rng.normal(0, 0.45, (NU, NI))
full = np.clip(np.round(raw), 1, 5).astype(int)

# who rates what: popularity (power law over a shuffled item order) times a pull toward liked genres
order = rng.permutation(NI)
pop = np.empty(NI); pop[order] = 1.0 / (np.arange(1, NI + 1) ** 1.2)
ratings = []   # (user, item, rating, time)
for u in range(NU):
    n = int(rng.integers(9, 17))
    w = pop * np.exp(0.7 * aff[u]); w = w / w.sum()
    items = rng.choice(NI, n, replace=False, p=w)
    for t, i in enumerate(items):
        ratings.append((u, int(i), int(full[u, i]), t))
# make sure every item has at least 3 ratings
cnt = np.bincount([r[1] for r in ratings], minlength=NI)
for i in np.where(cnt < 3)[0]:
    for u in rng.choice(NU, 3 - cnt[i], replace=False):
        if not any(r[0] == u and r[1] == i for r in ratings):
            tmax = max(r[3] for r in ratings if r[0] == u) + 1
            ratings.append((int(u), int(i), int(full[u, i]), tmax))
R = np.array(ratings)
print("ratings", len(R), "density", len(R) / (NU * NI))

def als(R, f, lam, iters, seed=0, last="user"):
    r = np.random.default_rng(seed)
    Q = r.normal(0, 0.1, (NI, f)); P = r.normal(0, 0.1, (NU, f))
    mu = R[:, 2].mean(); bi = np.zeros(NI); bu = np.zeros(NU)
    by_u = [R[R[:, 0] == u] for u in range(NU)]; by_i = [R[R[:, 1] == i] for i in range(NI)]
    def solve(X, y):
        return np.linalg.solve(X.T @ X + lam * np.eye(X.shape[1]), X.T @ y)
    def upd_users():
        for u in range(NU):
            d = by_u[u]; X = np.hstack([np.ones((len(d), 1)), Q[d[:, 1]]])
            s = solve(X, d[:, 2] - mu - bi[d[:, 1]]); bu[u], P[u] = s[0], s[1:]
    def upd_items():
        for i in range(NI):
            d = by_i[i]
            if len(d) == 0: continue
            X = np.hstack([np.ones((len(d), 1)), P[d[:, 0]]])
            s = solve(X, d[:, 2] - mu - bu[d[:, 0]]); bi[i], Q[i] = s[0], s[1:]
    for _ in range(iters):
        upd_items(); upd_users()
    return mu, bu, bi, P, Q

def predict(m, u, i):
    mu, bu, bi, P, Q = m
    return mu + bu[u] + bi[i] + (P[u] * Q[i]).sum(-1)

def rmse(m, D):
    p = np.clip(predict(m, D[:, 0], D[:, 1]), 1, 5)
    return float(np.sqrt(np.mean((p - D[:, 2]) ** 2)))

# split by time: last rating of each user = test, second last = validation
last = {}
for k, (u, i, r, t) in enumerate(R):
    if u not in last or t > R[last[u]][3]: last[u] = k
test_idx = np.array(sorted(last.values()))
rest = np.setdiff1d(np.arange(len(R)), test_idx)
sec = {}
for k in rest:
    u, t = R[k][0], R[k][3]
    if u not in sec or t > R[sec[u]][3]: sec[u] = k
val_idx = np.array(sorted(sec.values()))
train_idx = np.setdiff1d(rest, val_idx)
TR, VA, TE = R[train_idx], R[val_idx], R[test_idx]
print("train/val/test", len(TR), len(VA), len(TE))

# choose f and lambda on validation
best = None
for f in (1, 2, 3, 4):
    for lam in (0.5, 1, 2, 4, 8):
        m = als(TR, f, lam, 20)
        v = rmse(m, VA)
        print(f, lam, round(v, 4))
        if best is None or v < best[0] - 1e-9: best = (v, f, lam)
print("best", best)
F, LAM, ITERS = best[1], best[2], 20
F, LAM = 2, 1.0  # chosen on validation (see above)

# ---- evaluation: fit on train+val, report on the held-out last rating of every user ----
TRV = R[np.setdiff1d(np.arange(len(R)), test_idx)]
ev = {}
mu_tr = TRV[:, 2].mean()
ev["rmse_global_mean"] = float(np.sqrt(np.mean((np.clip(mu_tr, 1, 5) - TE[:, 2]) ** 2)))
m0 = als(TRV, 0, LAM, 20)
ev["rmse_biases"] = rmse(m0, TE)
mE = als(TRV, F, LAM, ITERS)
ev["rmse_mf"] = rmse(mE, TE)
ev["rmse_mf_train"] = rmse(mE, TRV)
seen = {u: set(TRV[TRV[:, 0] == u][:, 1].tolist()) for u in range(NU)}
cnt_trv = np.bincount(TRV[:, 1], minlength=NI)
def rank_of(score, cand, target):
    s = score[cand]; t = score[target]
    return 1 + int(np.sum(s > t))   # candidates strictly better than the target
rows = []
for (u, i, r, t) in TE:
    if r < 4: continue
    cand = np.array([j for j in range(NI) if j not in seen[u]])
    mf = mE[2] + (mE[3][u] * mE[4]).sum(1)   # item bias + dot product (user bias is constant over items)
    rows.append((len(cand), rank_of(mf, cand, i), rank_of(cnt_trv.astype(float), cand, i)))
rows = np.array(rows); K = 5
def metrics(rk):
    hit = float(np.mean(rk <= K)); nd = float(np.mean(np.where(rk <= K, 1 / np.log2(rk + 1), 0)))
    return hit, nd
ev["n_liked_test"] = int(len(rows))
ev["hit5_mf"], ev["ndcg5_mf"] = metrics(rows[:, 1])
ev["hit5_pop"], ev["ndcg5_pop"] = metrics(rows[:, 2])
ev["hit5_random"] = float(np.mean(np.minimum(K, rows[:, 0]) / rows[:, 0]))
ev["ndcg5_random"] = float(np.mean([np.mean([1 / np.log2(k + 1) for k in range(1, K + 1)]) * K / c for c in rows[:, 0]]))
print(json.dumps(ev, indent=1))

# ---- final model on ALL ratings (this is what the widget shows) ----
mu, bu, bi, P, Q = als(R, F, LAM, ITERS)
U_, S_, Vt = np.linalg.svd(Q, full_matrices=False)
V = Vt.T
cen = np.stack([Q[item_genre == g].mean(0) for g in range(4)]) @ V
if cen[0, 0] < 0: V[:, 0] *= -1
if (np.stack([Q[item_genre == g].mean(0) for g in range(4)]) @ V)[1, 1] < 0: V[:, 1] *= -1
Q2, P2 = Q @ V, P @ V
assert np.allclose(P2 @ Q2.T, P @ Q.T)
full_rmse = rmse((mu, bu, bi, P2, Q2), R)
print("full train rmse", full_rmse, "mu", mu)
cnt_all = np.bincount(R[:, 1], minlength=NI)
rd = lambda a, k=4: [round(float(x), k) for x in a]
data = {
  "license": "SYNTHETIC data made for this lesson (invented film titles, users and ratings; generated by scripts/p11-3-make-data.py with NumPy). CC0 / no third-party data. Any likeness to a real film is accidental.",
  "synthetic": True, "mu": round(float(mu), 4), "lambda": LAM, "factors": F, "iterations": ITERS,
  "genres": GENRES,
  "movies": [{"t": TITLES[g][k], "g": g, "b": round(float(bi[g * NI_PER + k]), 4), "q": rd(Q2[g * NI_PER + k]), "n": int(cnt_all[g * NI_PER + k])}
             for g in range(4) for k in range(NI_PER)],
  "users": [{"b": round(float(bu[u]), 4), "p": rd(P2[u]), "r": [[int(i), int(r)] for (uu, i, r, t) in R[R[:, 0] == u]]} for u in range(NU)],
  "eval": {k: (round(v, 4) if isinstance(v, float) else v) for k, v in ev.items()},
  "n_ratings": int(len(R)), "full_rmse": round(full_rmse, 4),
}
json.dump(data, open("src/widgets/electives/recsysData.json", "w"), separators=(",", ":"))
import os; print("json bytes", os.path.getsize("src/widgets/electives/recsysData.json"))
