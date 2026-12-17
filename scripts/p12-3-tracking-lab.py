"""P12.3: precompute the tracking lab. Tiny NumPy MLP on a made-up two-moons set.
Writes src/widgets/engineering/trackingLabData.json (shipped with the page)
and tests/data/P12.3-reference.json (numbers the spec checks against the text).
Run: python3 scripts/p12-3-tracking-lab.py
"""
import json, platform, itertools, sys
import numpy as np

NOISE, N_TR, N_VA, N_TE, EPOCHS, BS, H = 0.4, 150, 150, 4000, 30, 32, 8
LRS = [0.02, 0.05, 0.1, 0.3, 1.0]
LABELS = ["A", "B", "C", "D", "E"]
SEEDS = list(range(10))
T_CRIT_9 = 2.262  # two-sided 95 percent t value, 9 degrees of freedom


def moons(n, noise, rng):
    t = rng.uniform(0, np.pi, n // 2)
    a = np.c_[np.cos(t), np.sin(t)]
    b = np.c_[1 - np.cos(t), 0.5 - np.sin(t)]
    X = np.r_[a, b] + rng.normal(0, noise, (n, 2))
    y = np.r_[np.zeros(n // 2), np.ones(n // 2)]
    p = rng.permutation(n)
    return X[p], y[p]


def make_data():
    rng = np.random.default_rng(1)
    Xtr, ytr = moons(N_TR, NOISE, rng)
    Xva, yva = moons(N_VA, NOISE, rng)
    Xte, yte = moons(N_TE, NOISE, rng)
    return Xtr, ytr, Xva, yva, Xte, yte


def train(Xtr, ytr, lr, seed, init_scale=0.5, dtype=np.float64):
    rng = np.random.default_rng(seed)
    W1 = (rng.normal(0, 1, (2, H)) * init_scale).astype(dtype)
    b1 = np.zeros(H, dtype)
    W2 = (rng.normal(0, 1, (H,)) * init_scale).astype(dtype)
    b2 = dtype(0)
    X = Xtr.astype(dtype)
    y = ytr.astype(dtype)
    lr = dtype(lr)
    n = len(X)
    for _ in range(EPOCHS):
        idx = rng.permutation(n)
        for i in range(0, n, BS):
            j = idx[i:i + BS]
            x, t = X[j], y[j]
            h = np.tanh(x @ W1 + b1)
            p = 1 / (1 + np.exp(-(h @ W2 + b2)))
            dz = (p - t) / dtype(len(j))
            gW2 = h.T @ dz
            gb2 = dz.sum()
            dh = np.outer(dz, W2) * (1 - h ** 2)
            W1 = W1 - lr * (x.T @ dh)
            b1 = b1 - lr * dh.sum(0)
            W2 = W2 - lr * gW2
            b2 = b2 - lr * gb2
    return W1, b1, W2, b2


def acc(m, X, y):
    W1, b1, W2, b2 = m
    X = X.astype(W1.dtype)
    z = np.tanh(X @ W1 + b1) @ W2 + b2
    return float(((z > 0) == (y > 0.5)).mean())


def flat(m):
    return np.concatenate([np.ravel(a).astype(np.float64) for a in m])


def r4(x):
    return round(float(x), 4)


Xtr, ytr, Xva, yva, Xte, yte = make_data()

val, test = [], []
for lr in LRS:
    v, t = [], []
    for s in SEEDS:
        m = train(Xtr, ytr, lr, s)
        v.append(acc(m, Xva, yva))
        t.append(acc(m, Xte, yte))
    val.append(v)
    test.append(t)

summary = []
for k, lr in enumerate(LRS):
    v = np.array(val[k]); t = np.array(test[k])
    sd = float(np.std(v, ddof=1))
    summary.append(dict(id=LABELS[k], lr=lr, mean=r4(v.mean()), sd=r4(sd), min=r4(v.min()), max=r4(v.max()),
                        half=r4(T_CRIT_9 * sd / np.sqrt(len(v))), test_mean=r4(t.mean())))

# winner by seed (ties listed)
winners = []
for s in SEEDS:
    col = [val[k][s] for k in range(len(LRS))]
    top = max(col)
    winners.append([LABELS[k] for k in range(len(LRS)) if col[k] == top])

# best single run of all 50, its test score
flat_runs = [(val[k][s], k, s) for k in range(len(LRS)) for s in SEEDS]
best_val = max(r[0] for r in flat_runs)
best_runs = [(k, s) for (v, k, s) in flat_runs if v == best_val]

# selection versus easier validation set (computed here, quoted in the lesson)
V = np.array(val); T = np.array(test)
best_test = [test[k][s] for k, s in best_runs]
within = [float(np.corrcoef(V[k], T[k])[0, 1]) for k in range(len(LRS))]
selection = dict(
    val_mean_all=r4(V.mean()), test_mean_all=r4(T.mean()), drop_all=r4(V.mean() - T.mean()),
    best_val=r4(best_val), best_test_mean=r4(np.mean(best_test)), best_drop=r4(best_val - np.mean(best_test)),
    selection_part=r4((best_val - np.mean(best_test)) - (V.mean() - T.mean())),
    best_over_val_mean=r4(best_val - V.mean()), test_best_over_all=r4(np.mean(best_test) - T.mean()),
    corr_within=[round(c, 2) for c in within], n_correct_all=int(round(T.sum() * N_TE)),
)

# the recorded run and the 5 things that can be lost
REC_LR, REC_SEED = 0.3, 0
GUESS = dict(lr=0.1, seed=5, init_scale=1.0)
rng = np.random.default_rng(99)
flip = rng.choice(N_TR, 15, replace=False)
ytr_v2 = ytr.copy(); ytr_v2[flip] = 1 - ytr_v2[flip]

rec_model = train(Xtr, ytr, REC_LR, REC_SEED)
rec_val = acc(rec_model, Xva, yva)
rec_flat = flat(rec_model)
FIELDS = ["config", "code", "data", "seed", "env"]
rerun = {}
for mask in itertools.product([0, 1], repeat=5):  # 1 = that field was lost, so a guess is used
    lost = dict(zip(FIELDS, mask))
    lr = GUESS["lr"] if lost["config"] else REC_LR
    seed = GUESS["seed"] if lost["seed"] else REC_SEED
    init = GUESS["init_scale"] if lost["code"] else 0.5
    y_use = ytr_v2 if lost["data"] else ytr
    dt = np.float32 if lost["env"] else np.float64
    m = train(Xtr, y_use, lr, seed, init, dt)
    rerun["".join(map(str, mask))] = dict(val=r4(acc(m, Xva, yva)), maxdiff=float(np.max(np.abs(flat(m) - rec_flat))))

# exact repeat
again = train(Xtr, ytr, REC_LR, REC_SEED)
exact = bool(np.array_equal(flat(again), rec_flat))

data = dict(
    meta=dict(task="made-up two moons", noise=NOISE, n_train=N_TR, n_val=N_VA, n_test=N_TE, hidden=H, epochs=EPOCHS,
              batch=BS, data_seed=1, t_crit=T_CRIT_9, numpy=np.__version__, python=platform.python_version()),
    settings=[dict(id=LABELS[k], lr=LRS[k]) for k in range(len(LRS))],
    selection=selection, seeds=SEEDS, val=val, test=test, summary=summary, winners=winners,
    best_all=dict(val=r4(best_val), runs=[dict(setting=LABELS[k], seed=s, test=r4(test[k][s])) for k, s in best_runs]),
    record=dict(lr=REC_LR, seed=REC_SEED, val=r4(rec_val), exact_repeat=exact, guess=GUESS, flipped_labels=15,
                fields=FIELDS, rerun=rerun),
)
json.dump(data, open("src/widgets/engineering/trackingLabData.json", "w"), indent=0)
json.dump(dict(selection=selection, summary=summary, winners=winners, best_all=data["best_all"], record_val=r4(rec_val), exact=exact,
               rerun=rerun), open("tests/data/P12.3-reference.json", "w"), indent=1)

if __name__ == "__main__":
    for s in summary: print(s)
    print("winners by seed", winners)
    print("best all", data["best_all"])
    print("selection", selection)
    print("record", rec_val, exact)
    for k, v in rerun.items():
        if sum(map(int, k)) <= 1 or k == "11111": print(k, v)
