"""P12.7: seeded made-up population for the threshold lab, and a reference of every number the lesson quotes.

Run: python3 scripts/p12-7-fairness-data.py
Writes src/widgets/engineering/fairnessData.json (counts of people at each score 0..100, per group and outcome)
and tests/data/P12.7-reference.json (an independent implementation of the lab's snaps, used by tests/P12.7.spec.ts).

Population: two groups of 1,000 people. Each person has a true probability p of a positive outcome, drawn from a
Beta distribution per group. The score is p rounded to a whole percent, so the score is calibrated in each group by
construction. The outcome is a Bernoulli(p) draw. SEED 370 was found by searching seeds 0..2999 for exactly 300 and
500 positives (base rates 30% and 50%) with the smallest gap in precision at threshold 0.50.
"""
import json
import numpy as np

SEED, N = 370, 1000
BETA = {"A": (0.7, 1.6), "B": (1.2, 1.2)}


def make(seed=SEED, n=N, beta=BETA):
    g = np.random.default_rng(seed)
    out = {}
    for k, (a, b) in beta.items():
        p = g.beta(a, b, n)
        s = np.round(p * 100).astype(int)
        y = (g.random(n) < p).astype(int)
        out[k] = (s, y)
    return out


def counts(s, y):
    neg = np.bincount(s[y == 0], minlength=101)
    pos = np.bincount(s[y == 1], minlength=101)
    return neg.tolist(), pos.tolist()


def cm(s, y, t):
    pred = s >= t
    tp = int((pred & (y == 1)).sum()); fp = int((pred & (y == 0)).sum())
    fn = int((~pred & (y == 1)).sum()); tn = int((~pred & (y == 0)).sum())
    return tp, fp, fn, tn


def rates(c):
    tp, fp, fn, tn = c
    n = tp + fp + fn + tn
    sel = (tp + fp) / n
    tpr = tp / (tp + fn)
    fpr = fp / (fp + tn)
    ppv = tp / (tp + fp) if tp + fp else None
    return dict(sel=sel, tpr=tpr, fpr=fpr, ppv=ppv)


MINSEL = 30  # predictive parity is only searched where at least this many people are selected


def snap(d, kind, ta, r=1):
    """Return (ta, tb) for a snap, holding group A's threshold at ta and moving B's, as the lab does."""
    sA, yA = d["A"]; sB, yB = d["B"]
    ra = rates(cm(sA, yA, ta))
    if kind == "cost":
        def best(s, y):
            costs = [(cm(s, y, t)[1] + r * cm(s, y, t)[2], abs(t - 50), t) for t in range(101)]
            return min(costs)[2]
        return best(sA, yA), best(sB, yB)
    cand = []
    for t in range(101):
        c = cm(sB, yB, t); rb = rates(c)
        if kind == "dp": g = abs(rb["sel"] - ra["sel"])
        elif kind == "eo": g = abs(rb["tpr"] - ra["tpr"])
        elif kind == "odds": g = max(abs(rb["tpr"] - ra["tpr"]), abs(rb["fpr"] - ra["fpr"]))
        elif kind == "pp":
            if c[0] + c[1] < MINSEL: continue
            g = abs(rb["ppv"] - ra["ppv"])
        cand.append((round(g, 12), abs(t - ta), t))
    return ta, min(cand)[2]


def summary(d, ta, tb, r=1):
    cA = cm(*d["A"], ta); cB = cm(*d["B"], tb)
    a, b = rates(cA), rates(cB)
    return dict(ta=ta, tb=tb, A=dict(cm=cA, **a), B=dict(cm=cB, **b),
                gaps=dict(dp=abs(a["sel"] - b["sel"]), eo=abs(a["tpr"] - b["tpr"]),
                          fpr=abs(a["fpr"] - b["fpr"]),
                          odds=max(abs(a["tpr"] - b["tpr"]), abs(a["fpr"] - b["fpr"])),
                          pp=abs(a["ppv"] - b["ppv"])),
                errors=cA[1] + cA[2] + cB[1] + cB[2],
                cost=(cA[1] + cB[1]) + r * (cA[2] + cB[2]))


if __name__ == "__main__":
    d = make()
    data = {"seed": SEED, "n": N, "beta": {k: list(v) for k, v in BETA.items()},
            "groups": {k: dict(zip(("neg", "pos"), counts(*d[k]))) for k in d}}
    # Population (not sample) precision, TPR, FPR and selection at 0.50 for the Beta set-up: score >= 50 means p >= 0.495.
    grid = (np.arange(2_000_000) + 0.5) / 2_000_000
    pop = {}
    for k, (a_, b_) in BETA.items():
        from math import lgamma
        lf = lgamma(a_ + b_) - lgamma(a_) - lgamma(b_)
        f = np.exp(lf + (a_ - 1) * np.log(grid) + (b_ - 1) * np.log1p(-grid)) / 2_000_000
        m = grid >= 0.495
        sel = f[m].sum(); tp = (grid * f)[m].sum(); pos = (grid * f).sum()
        pop[k] = dict(base_rate=pos, sel=sel, ppv=tp / sel, tpr=tp / pos, fpr=(sel - tp) / (1 - pos))
    with open("src/widgets/engineering/fairnessData.json", "w") as f:
        json.dump(data, f, separators=(",", ":"))
    ref = {"population50": pop, "positives": {k: int(d[k][1].sum()) for k in d}, "same50": summary(d, 50, 50), "snaps": {}}
    for kind in ("dp", "eo", "odds", "pp"):
        ref["snaps"][kind] = summary(d, *snap(d, kind, 50))
    for r in (1, 2, 4):
        ref["snaps"][f"cost{r}"] = summary(d, *snap(d, "cost", 50, r), r=r)
        ref["same50"][f"cost{r}"] = summary(d, 50, 50, r=r)["cost"]
    with open("tests/data/P12.7-reference.json", "w") as f:
        json.dump(ref, f, indent=1)
    print(json.dumps(ref, indent=1)[:6000])
