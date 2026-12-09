"""P10.D5: simulated accuracy against thinking budget (number of samples k).
Everything here is INVENTED and labelled as a simulation in the lesson.
Writes src/widgets/llm/thinkingBudgetData.json.
Run from the repository root: python3 scripts/p10-d5-thinking-budget-sim.py
"""
import json
import numpy as np

KS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64]
NPROB = 20000
SEED = 0
# per-problem chance p that one sample is right: p ~ Beta(a, b), one set per mix
MIXES = {"easy": (5.0, 2.0), "mixed": (1.0, 1.0), "hard": (1.0, 4.0)}
# what the wrong samples say: share of wrong samples that give the most popular wrong answer
SPREADS = {"scattered": 0.1, "trap": 0.6}  # 10 wrong answers; "trap" has one with 60 percent
NWRONG = 10
TPR, FPR = 0.9, 0.2  # the invented verifier: accepts 90% of right and 20% of wrong samples


def run(mix, rng):
    """One draw of problems and samples per mix, shared by both spreads (same random numbers)."""
    a, b = MIXES[mix]
    p = rng.beta(a, b, NPROB)
    u = rng.random((NPROB, 64))
    tie = rng.random((NPROB, NWRONG + 1)) * 0.5
    flag_ok = rng.random((NPROB, 64))
    pick_u = rng.random((NPROB, 64)) * 0.5
    res = {}
    for spread, top in SPREADS.items():
        w = np.full(NWRONG, (1 - top) / (NWRONG - 1))
        w[0] = top
        probs = np.concatenate([p[:, None], (1 - p)[:, None] * w[None, :]], axis=1)  # col 0 = right
        cdf = np.cumsum(probs, axis=1)
        cat = (u[:, :, None] > cdf[:, None, :-1]).sum(2)  # (NPROB, 64) category per sample
        right = cat == 0
        counts = np.cumsum(np.eye(NWRONG + 1, dtype=np.int16)[cat], axis=1)
        flagged = np.where(right, flag_ok < TPR, flag_ok < FPR)
        out = {"pass": [], "vote": [], "verifier": []}
        for k in KS:
            # pass@k: at least one of the first k samples is right
            out["pass"].append(float(np.mean(right[:, :k].any(1))))
            out["vote"].append(float(np.mean((counts[:, k - 1, :] + tie).argmax(1) == 0)))
            chosen = (flagged[:, :k] * 1.0 + pick_u[:, :k]).argmax(1)
            out["verifier"].append(float(np.mean(right[np.arange(NPROB), chosen])))
        res[spread] = out
    return res, float(p.mean())


rng = np.random.default_rng(SEED)
data = {"ks": KS, "nproblems": NPROB, "seed": SEED, "tpr": TPR, "fpr": FPR, "nwrong": NWRONG,
        "mixes": {}, "spreads": SPREADS}
for mix in MIXES:
    res, pm = run(mix, rng)
    data["mixes"][mix] = {"beta": MIXES[mix], "mean_p": round(pm, 4), "curves": {}}
    for spread, o in res.items():
        data["mixes"][mix]["curves"][spread] = {k: [round(x, 3) for x in v] for k, v in o.items()}
json.dump(data, open("src/widgets/llm/thinkingBudgetData.json", "w"), separators=(",", ":"))
for mix, m in data["mixes"].items():
    print(mix, "mean p", m["mean_p"])
    for spread, c in m["curves"].items():
        print(" ", spread)
        for name, v in c.items():
            print("   ", f"{name:9}", " ".join(f"{x:.3f}" for x in v))
