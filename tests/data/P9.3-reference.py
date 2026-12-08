"""P9.3 reference values for dynamic programming on the shared gridworld, computed with NumPy (not with the TypeScript engine).

Run from the repository root:  python3 tests/data/P9.3-reference.py
Writes tests/data/P9.3-reference.json, which tests/P9.3.spec.ts compares with src/widgets/rl/valueDp.ts and the widget:
  sweeps[<kind>_<slip>_<step>_<gamma>][<n>]   the value function (16 numbers) after n two-array sweeps from v_0 = 0
  count[<kind>_<slip>_<step>_<gamma>]          sweeps until the biggest change is below 1e-4
  exact[...]                                   the exact value function (linear solve for the two policies, value iteration to 1e-13 for 'optimal')
  greedy[...]                                  for 'optimal': the greedy action(s) per cell for the exact v* (ties within 1e-9)
kind is random, arrows or optimal. Also writes the numbers quoted in the lesson (printed below).
"""
import json
import numpy as np

R, C, S = 4, 4, 16
START, GOAL, PIT, WALL = 12, 3, 7, 5
TERM = {GOAL, PIT}
DIRS = [(-1, 0), (0, 1), (1, 0), (0, -1)]
PLAN = ["RRR.", "U#U.", "URUL", "UUUU"]


def move(s, a):
    r, c = divmod(s, C)
    nr, nc = r + DIRS[a][0], c + DIRS[a][1]
    if not (0 <= nr < R and 0 <= nc < C) or nr * C + nc == WALL:
        return s
    return nr * C + nc


def model(slip, step):
    T = np.zeros((S, 4, S))
    for s in range(S):
        if s in TERM or s == WALL:
            continue
        for a in range(4):
            T[s, a, move(s, a)] += 1 - slip
            T[s, a, move(s, (a + 1) % 4)] += slip / 2
            T[s, a, move(s, (a + 3) % 4)] += slip / 2
    r = np.full(S, step)
    r[GOAL], r[PIT] = 1.0, -1.0
    return T, r


uniform = np.full((S, 4), 0.25)
arrows = np.zeros((S, 4))
for s in range(S):
    ch = PLAN[s // C][s % C]
    if ch in "URDL":
        arrows[s, "URDL".index(ch)] = 1
for s in list(TERM) + [WALL]:
    uniform[s] = 0


def sweep(kind, v, T, r, g):
    q = T @ (r + g * v)
    return q.max(axis=1) if kind == "optimal" else ((uniform if kind == "random" else arrows) * q).sum(axis=1)


out = {"sweeps": {}, "count": {}, "exact": {}, "greedy": {}}
for kind in ("random", "arrows", "optimal"):
    for slip in (0.0, 0.2):
        for step in (0.0, -0.04):
            for g in (0.5, 0.9, 0.99):
                T, r = model(slip, step)
                key = f"{kind}_{slip}_{step}_{g}"
                v = np.zeros(S)
                out["sweeps"][key] = {}
                count = None
                for n in range(1, 400):
                    nv = sweep(kind, v, T, r, g)
                    d = abs(nv - v).max()
                    v = nv
                    if n in (1, 2, 3, 6, 10, 25):
                        out["sweeps"][key][str(n)] = v.tolist()
                    if count is None and d < 1e-4:
                        count = n
                out["count"][key] = count
                if kind == "optimal":
                    for _ in range(5000):
                        v = sweep(kind, v, T, r, g)
                    ex = v
                else:
                    pi = uniform if kind == "random" else arrows
                    P = np.einsum("sa,sat->st", pi, T)
                    rp = np.einsum("sa,sat,t->s", pi, T, r)
                    ex = np.linalg.solve(np.eye(S) - g * P, rp)
                out["exact"][key] = ex.tolist()
                if kind == "optimal":
                    q = T @ (r + g * ex)
                    gr = []
                    for s in range(S):
                        if s in TERM or s == WALL:
                            gr.append([])
                        else:
                            gr.append([a for a in range(4) if q[s, a] >= q[s].max() - 1e-9])
                    out["greedy"][key] = gr

with open("tests/data/P9.3-reference.json", "w") as f:
    json.dump(out, f)

ex = out["exact"]
print("random start value (any slip), gamma .9:", round(ex["random_0.0_0.0_0.9"][START], 4), round(ex["random_0.2_0.0_0.9"][START], 4))
print("arrow start value slip 0 / 0.2:", round(ex["arrows_0.0_0.0_0.9"][START], 4), round(ex["arrows_0.2_0.0_0.9"][START], 4))
print("optimal start value (slip, step):", {k: round(v[START], 4) for k, v in ex.items() if k.startswith("optimal") and k.endswith("_0.9")})
print("sweeps to delta<1e-4 (gamma .9):", {k: v for k, v in out["count"].items() if k.endswith("_0.9") and "-0.04" not in k})
print("sweeps vs gamma, random slip .2:", [out["count"][f"random_0.2_0.0_{g}"] for g in (0.5, 0.9, 0.99)])
print("sweeps vs gamma, optimal slip .2:", [out["count"][f"optimal_0.2_0.0_{g}"] for g in (0.5, 0.9, 0.99)])
