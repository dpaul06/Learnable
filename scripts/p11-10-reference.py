"""P11.10 reference numbers: a toy "weather" (Lorenz 1996, 40 variables on a ring) with learned one-step emulators.
Writes src/widgets/electives/scienceRolloutData.json (the widget's data) and tests/data/P11.10-reference.json.
Everything is seeded; run: python3 scripts/p11-10-reference.py"""
import json
import numpy as np

K, F, DT = 40, 8.0, 0.01
STEPS = 600          # lead of 6.0 time units
EVERY = 10           # one stored lead per 0.1 time unit
NMEM = 20
LEVELS = [0.001, 0.01, 0.1]


def f(x):
    a = np.roll(x, -1, -1) - np.roll(x, 2, -1)
    return a * np.roll(x, 1, -1) - x + F


def step(x):
    k1 = f(x)
    k2 = f(x + DT / 2 * k1)
    k3 = f(x + DT / 2 * k2)
    k4 = f(x + DT * k3)
    s = k1 + 2 * k2 + 2 * k3 + k4
    return x + DT / 6 * s


def feats(X, quad=True):
    c = [np.roll(X, s, -1) for s in (2, 1, 0, -1, -2)]
    cols = [np.ones_like(X)] + c
    if quad:
        for i in range(5):
            for j in range(i, 5):
                cols.append(c[i] * c[j])
    return np.stack(cols, -1)


x = F * np.ones(K)
x[0] += 0.01
for _ in range(1000):
    x = step(x)
sim = [x]
for _ in range(2000):
    sim.append(step(sim[-1]))
sim = np.array(sim)
sd = float(sim.std())
mean = float(sim.mean())

emus = {}
one = {}
for name, quad in (("lin", False), ("quad", True)):
    A = feats(sim[:-1], quad)
    n = A.shape[-1]
    y = (sim[1:] - sim[:-1]).ravel()
    w = np.linalg.lstsq(A.reshape(-1, n), y, rcond=None)[0]
    emus[name] = (lambda w, quad: (lambda X: X + feats(X, quad) @ w))(w, quad)
    # one-step error on a later stretch
    one[name] = w
# later, held-out stretch (continues the same run)
test = [sim[-1]]
for _ in range(20000):
    test.append(step(test[-1]))
test = np.array(test)
one_step = {}
for name in ("lin", "quad"):
    e = np.sqrt(np.mean((emus[name](test[:-1]) - test[1:]) ** 2))
    one_step[name] = float(e)
one_step["persist"] = float(np.sqrt(np.mean((test[:-1] - test[1:]) ** 2)))

starts = list(range(0, 20000 - STEPS, 400))      # 49 start states
nlead = STEPS // EVERY + 1
sel = list(range(0, STEPS + 1, EVERY))


def rollout(g, x0, T=STEPS):
    out = [x0]
    for _ in range(T):
        out.append(g(out[-1]))
    return np.array(out)


def truth_from(s):
    return rollout(step, test[s])


truths = {s: truth_from(s) for s in starts}
res = {"dt": DT, "every": EVERY, "steps": STEPS, "sd": sd, "mean": mean, "members": NMEM,
       "leads": [round(i * DT, 4) for i in sel], "oneStep": one_step, "levels": []}
sharp_truth = float(np.mean([truths[s][sel].std(axis=1).mean() for s in starts]))
res["sharpTruth"] = sharp_truth
for eps in LEVELS:
    acc = {k: np.zeros(len(sel)) for k in ("persist", "lin", "quad", "quadExact", "perfect", "ensMeanErr", "ensSpread")}
    sharp = {k: np.zeros(len(sel)) for k in ("quad", "ensMean")}
    for s in starts:
        rng = np.random.default_rng(1000 + s)
        tr = truths[s]
        x0 = tr[0] + eps * rng.standard_normal(K)
        preds = {
            "persist": np.repeat(x0[None], STEPS + 1, 0),
            "lin": rollout(emus["lin"], x0),
            "quad": rollout(emus["quad"], x0),
            "quadExact": rollout(emus["quad"], tr[0]),
            "perfect": rollout(step, x0),
        }
        for k, p in preds.items():
            acc[k] += np.mean((p[sel] - tr[sel]) ** 2, axis=1)
        sharp["quad"] += preds["quad"][sel].std(axis=1)
        # ensemble: members scatter around the analysis x0 with the same size as the analysis error
        mem = x0[None] + eps * rng.standard_normal((NMEM, K))
        traj = [mem]
        for _ in range(STEPS):
            traj.append(emus["quad"](traj[-1]))
        traj = np.array(traj)[sel]                      # lead, member, K
        m = traj.mean(axis=1)
        acc["ensMeanErr"] += np.mean((m - tr[sel]) ** 2, axis=1)
        acc["ensSpread"] += traj.var(axis=1, ddof=1).mean(axis=1)
        sharp["ensMean"] += m.std(axis=1)
    n = len(starts)
    lev = {"eps": eps}
    for k, v in acc.items():
        lev[k] = [round(float(np.sqrt(a / n) / sd), 5) for a in v]
    for k, v in sharp.items():
        lev["sharp_" + k] = [round(float(a / n / sharp_truth), 4) for a in v]
    res["levels"].append(lev)

json.dump(res, open("src/widgets/electives/scienceRolloutData.json", "w"), separators=(",", ":"))

# numbers quoted in the text
def at(lev, key, t):
    return lev[key][int(round(t / (DT * EVERY)))]

def first_over(lev, key, thr):
    for t, v in zip(res["leads"], lev[key]):
        if v >= thr:
            return t
    return None

ref = {"sd": sd, "mean": mean, "oneStep": one_step, "oneStepOverSd": {k: v / sd for k, v in one_step.items()},
       "starts": len(starts), "sharpTruth": sharp_truth}
for lev in res["levels"]:
    e = lev["eps"]
    ref[f"eps{e}"] = {
        "at": {str(t): {k: at(lev, k, t) for k in ("persist", "lin", "quad", "quadExact", "perfect", "ensMeanErr")} | {"ensSpread": float(np.sqrt(at(lev, "ensSpread", t) ** 2)), "sharpQuad": at(lev, "sharp_quad", t), "sharpEnsMean": at(lev, "sharp_ensMean", t)} for t in (0.0, 0.5, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0)},
        "firstOverHalf": {k: first_over(lev, k, 0.5) for k in ("persist", "lin", "quad", "quadExact", "perfect", "ensMeanErr")},
    }
json.dump(ref, open("tests/data/P11.10-reference.json", "w"), indent=1)
print("sd %.4f mean %.4f" % (sd, mean))
print("one-step RMSE:", {k: round(v, 5) for k, v in one_step.items()}, "in sd:", {k: round(v / sd, 5) for k, v in one_step.items()})
for lev in res["levels"]:
    e = lev["eps"]
    print("eps", e)
    for k in ("persist", "lin", "quad", "quadExact", "perfect", "ensMeanErr", "ensSpread", "sharp_quad", "sharp_ensMean"):
        print("  %-10s" % k, [round(lev[k][int(round(t / 0.1))], 3) for t in (0, 0.5, 1, 2, 3, 4, 5, 6)])
    print("  first over 0.5 sd:", ref[f"eps{e}"]["firstOverHalf"])
