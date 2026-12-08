"""P9.1 reference values for the shared gridworld, computed with NumPy (not with the TypeScript engine).

Run from the repository root:  python3 tests/data/P9.1-reference.py
Writes tests/data/P9.1-reference.json, which tests/P9.1.spec.ts compares with src/widgets/rl/gridworld.ts:
  P_slip_<slip>[s][a][s2]            transition probabilities p(s2 | s, a), states numbered 4*row + col
  exact<Policy><Undisc|Disc>_<slip>_<step reward>   expected return from the start cell, by dynamic programming with the 100-step limit
Without the step limit the random policy's undiscounted return is -0.4505 (printed below); with it, -0.4249.
"""
import json
import numpy as np

R, C = 4, 4
START, GOAL, PIT, WALL = (3, 0), (0, 3), (1, 3), (1, 1)
DIRS = [(-1, 0), (0, 1), (1, 0), (0, -1)]  # up, right, down, left
GAMMA, TMAX = 0.9, 100
idx = lambda r, c: r * C + c
S = R * C
G, PT, W = idx(*GOAL), idx(*PIT), idx(*WALL)
TERM = {G, PT}
PLAN = ["RRR.", "U#U.", "URUL", "UUUU"]  # the lesson's arrow policy


def move(s, a):
    r, c = divmod(s, C)
    nr, nc = r + DIRS[a][0], c + DIRS[a][1]
    if not (0 <= nr < R and 0 <= nc < C) or (nr, nc) == WALL:
        return s
    return idx(nr, nc)


def reward(s2, step):
    return 1.0 if s2 == G else -1.0 if s2 == PT else step


def transitions(slip):
    T = np.zeros((S, 4, S))
    for s in range(S):
        if s in TERM or s == W:
            continue  # no outcomes for terminal and wall cells
        for a in range(4):
            T[s, a, move(s, a)] += 1 - slip
            T[s, a, move(s, (a + 1) % 4)] += slip / 2
            T[s, a, move(s, (a + 3) % 4)] += slip / 2
    return T


def exact(policy, slip, step=0.0, gamma=GAMMA, tmax=TMAX):
    T = transitions(slip)
    r = np.array([reward(s, step) for s in range(S)])
    cont = np.array([0.0 if s in TERM else 1.0 for s in range(S)])
    v = np.zeros(S)
    for _ in range(tmax):
        nv = np.zeros(S)
        for s in range(S):
            if s in TERM or s == W:
                continue
            nv[s] = sum(policy[s, a] * (T[s, a] @ (r + gamma * cont * v)) for a in range(4))
        v = nv
    return v[idx(*START)]


uniform = np.full((S, 4), 0.25)
arrows = np.zeros((S, 4))
for r_ in range(R):
    for c_ in range(C):
        if PLAN[r_][c_] in "URDL":
            arrows[idx(r_, c_), "URDL".index(PLAN[r_][c_])] = 1

out = {"start": idx(*START)}
for slip in (0.0, 0.2):
    out[f"P_slip_{slip}"] = transitions(slip).round(12).tolist()
    for step in (0.0, -0.04):
        out[f"exactRandomUndisc_{slip}_{step}"] = exact(uniform, slip, step, 1.0)
        out[f"exactRandomDisc_{slip}_{step}"] = exact(uniform, slip, step)
        out[f"exactPlanUndisc_{slip}_{step}"] = exact(arrows, slip, step, 1.0)
        out[f"exactPlanDisc_{slip}_{step}"] = exact(arrows, slip, step)

with open("tests/data/P9.1-reference.json", "w") as f:
    json.dump(out, f)

print("random, undiscounted, with the 100-step limit :", round(out["exactRandomUndisc_0.0_0.0"], 4))
print("random, undiscounted, no step limit           :", round(exact(uniform, 0.0, 0.0, 1.0, 20000), 4))
print("arrow policy, slip 0 / 0.2, discounted        :", round(out["exactPlanDisc_0.0_0.0"], 5), round(out["exactPlanDisc_0.2_0.0"], 5))
print("arrow policy, slip 0, step reward -0.04, discounted:", round(out["exactPlanDisc_0.0_-0.04"], 4))
