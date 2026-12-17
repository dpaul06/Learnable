"""P11.11: independent reference for src/widgets/electives/worldToy.ts and the numbers the lesson quotes.
Run: python3 scripts/p11-11-reference.py   (writes tests/data/P11.11-reference.json and prints the numbers)
Reads src/widgets/electives/worldData.json (written by p11-11-make-data.py). Pure-Python arithmetic in the same
order as the TypeScript, so the browser and this script agree to the last digit."""
import json
import math

F, D0, D1 = 0.08, 0.05, 0.4
START = (1.5, 5.0, 0.0, 0.0)
GOAL = (8.0, 5.0)
GOAL_R = 0.5
ACT = [(0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)]
BLOCK, N_CAND, T_EP, H_PLAN = 5, 200, 40, 30
D = json.load(open("src/widgets/electives/worldData.json"))
MODELS = {"A": D["A"]["W"], "B_rock": D["B_rock"]["W"], "B_free": D["B_free"]["W"]}


def mulberry32(seed):
    a = [seed & 0xFFFFFFFF]
    M = 0xFFFFFFFF

    def rnd():
        a[0] = (a[0] + 0x6D2B79F5) & M
        t = a[0]
        t = ((t ^ (t >> 15)) * (t | 1)) & M
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & M)) & M
        return ((t ^ (t >> 14)) & M) / 4294967296

    return rnd


def inrock(x, y):
    return 4.5 < x < 5.5 and 3 < y < 7


def true_step(s, a, rock):
    x, y, u, v = s
    d = D0 + D1 * math.sqrt(u * u + v * v)
    u2 = (1 - d) * u + F * ACT[a][0]
    v2 = (1 - d) * v + F * ACT[a][1]
    nx = x + u2
    if nx < 0 or nx > 10 or (rock and inrock(nx, y)):
        nx = x
        u2 = 0.0
    ny = y + v2
    if ny < 0 or ny > 10 or (rock and inrock(nx, ny)):
        ny = y
        v2 = 0.0
    return (nx, ny, u2, v2)


def model_step(W, s, a):
    z = (s[0], s[1], s[2], s[3], float(ACT[a][0]), float(ACT[a][1]), 1.0)
    out = []
    for j in range(4):
        acc = 0.0
        for i in range(7):
            acc += z[i] * W[i][j]
        out.append(acc)
    return tuple(out)


def stepper(kind, rock):
    if kind == "true":
        return lambda s, a: true_step(s, a, rock)
    W = MODELS[kind if kind == "A" else ("B_rock" if rock else "B_free")]
    return lambda s, a: model_step(W, s, a)


def rollout(stepf, s, acts):
    out = [s]
    for a in acts:
        s = stepf(s, a)
        out.append(s)
    return out


def plan(rnd, stepf, s, H):
    nb = H // BLOCK
    best, bc = None, math.inf
    for _ in range(N_CAND):
        blocks = [int(rnd() * 5) for _ in range(nb)]
        m, c = s, 0.0
        for t in range(H):
            m = stepf(m, blocks[t // BLOCK])
            dx, dy = m[0] - GOAL[0], m[1] - GOAL[1]
            c += dx * dx + dy * dy
        if c < bc:
            bc, best = c, blocks
    return [b for b in best for _ in range(BLOCK)], bc


def episode(kind, rock, mode, seed):
    """kind: 'true', 'A', 'B'; mode: 'mpc' (replan every step, 30-step plans) or 'open' (one 40-step plan)."""
    rnd = mulberry32(1000 + seed)
    planf = stepper(kind, rock)
    real = lambda s, a: true_step(s, a, rock)
    s = START
    path = [s]
    if mode == "open":
        acts, bc = plan(rnd, planf, s, T_EP)
        pred = rollout(planf, s, acts)
        for a in acts:
            s = real(s, a)
            path.append(s)
        return path, pred
    for _t in range(T_EP):
        acts, bc = plan(rnd, planf, s, H_PLAN)
        s = real(s, acts[0])
        path.append(s)
    return path, None


def dist(s):
    return math.hypot(s[0] - GOAL[0], s[1] - GOAL[1])


def summary(kind, rock, mode, seeds=100):
    fin, mn, hit, pf = [], [], 0, []
    for sd in range(seeds):
        path, pred = episode(kind, rock, mode, sd)
        ds = [dist(p) for p in path]
        fin.append(ds[-1])
        mn.append(min(ds))
        hit += min(ds) <= GOAL_R
        if pred:
            pf.append(dist(pred[-1]))
    r = lambda a: round(sum(a) / len(a), 4)
    return {"final": r(fin), "min": r(mn), "reached": hit, "predFinal": r(pf) if pf else None}


PROGRAMS = {
    "right": [1] * 30,
    "upright": [3] * 10 + [1] * 20,
    "square": ([1] * 6 + [3] * 6 + [2] * 6 + [4] * 6 + [1] * 6),
}

def random_gap(rock, n=200):
    """Mean gap between imagined and true position over n random 30-step action programs (mulberry32(5000 + i))."""
    tf, mf = stepper("true", rock), stepper("A", rock)
    tot = [0.0] * 31
    for i in range(n):
        rnd = mulberry32(5000 + i)
        acts = [int(rnd() * 5) for _ in range(30)]
        a, b = rollout(tf, START, acts), rollout(mf, START, acts)
        for h in range(31):
            tot[h] += math.hypot(a[h][0] - b[h][0], a[h][1] - b[h][1])
    return [round(v / n, 4) for v in tot]


if __name__ == "__main__":
    out = {"programs": {}, "random_gap": {}, "episodes": {}, "seed0": {}}
    for rock in (False, True):
        key = "rock" if rock else "free"
        out["random_gap"][key] = random_gap(rock)
        for name, acts in PROGRAMS.items():
            tr = rollout(stepper("true", rock), START, acts)
            md = rollout(stepper("A", rock), START, acts)
            out["programs"][f"{key}-{name}"] = [round(math.hypot(a[0] - b[0], a[1] - b[1]), 6) for a, b in zip(tr, md)]
        for kind in ("true", "A", "B"):
            for mode in ("mpc", "open"):
                out["episodes"][f"{key}-{kind}-{mode}"] = summary(kind, rock, mode, 100)
                path, pred = episode(kind, rock, mode, 0)
                out["seed0"][f"{key}-{kind}-{mode}"] = {"end": list(path[-1]), "minDist": min(dist(p) for p in path)}
                print(key, kind, mode, out["episodes"][f"{key}-{kind}-{mode}"], flush=True)
    for k, v in out["random_gap"].items():
        print("random programs", k, [v[h] for h in (1, 5, 10, 15, 20, 30)])
    for k, v in out["programs"].items():
        print(k, [round(v[h], 3) for h in (1, 5, 10, 15, 20, 30)])
    json.dump(out, open("tests/data/P11.11-reference.json", "w"), separators=(",", ":"))
