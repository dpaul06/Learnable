"""P9.4 reference values for the Q-learning widget, written with plain Python and NumPy (not with the TypeScript).

Run from the repository root:  python3 tests/data/P9.4-reference.py   (writes tests/data/P9.4-reference.json)
tests/P9.4.spec.ts compares src/widgets/rl/qlearnFns.ts with it: after N seeded steps both must hold the same Q table.

Agent (one step): epsilon-greedy choice uses two numbers from the policy stream (u_explore, u_action); the environment uses one number
per step (the gridworld's slip draw). Q-learning chooses A at the start of each step; Sarsa chooses A' right after seeing S' (so it
can use Q(S', A')) and keeps it as the next action. The two streams are separate, so both algorithms consume them in the same order.
The streams are mulberry32 (n-th output depends only on seed + n * 0x6d2b79f5, so a whole stream is one array).
Seeds: the environment stream is mulberry32(2 * seed - 1), the policy stream mulberry32(2 * seed).
"""
import json
import numpy as np

R, C = 4, 4
START, GOAL, PIT, WALL = 12, 3, 7, 5
DIRS = [(-1, 0), (0, 1), (1, 0), (0, -1)]
MAX_STEPS = 100
M = 0xFFFFFFFF


def mulberry_stream(seed, n):
    a = (np.uint64(seed & M) + np.arange(1, n + 1, dtype=np.uint64) * np.uint64(0x6D2B79F5)) & np.uint64(M)
    t = a.astype(np.uint32)
    t = (((t ^ (t >> np.uint32(15))).astype(np.uint64) * (t | np.uint32(1)).astype(np.uint64)) & np.uint64(M)).astype(np.uint32)
    t2 = (((t ^ (t >> np.uint32(7))).astype(np.uint64) * (t | np.uint32(61)).astype(np.uint64)) & np.uint64(M)).astype(np.uint32)
    t = (t ^ ((t + t2) & np.uint32(M))).astype(np.uint32)
    t = (t ^ (t >> np.uint32(14))).astype(np.uint32)
    return t.astype(np.float64) / 4294967296.0


def move(s, a):
    r, c = divmod(s, C)
    nr, nc = r + DIRS[a][0], c + DIRS[a][1]
    if not (0 <= nr < R and 0 <= nc < C) or nr * C + nc == WALL:
        return s
    return nr * C + nc


def reward_of(s2):
    return 1.0 if s2 == GOAL else -1.0 if s2 == PIT else 0.0


def env_step(s, a, slip, u):
    d = (a + 1) % 4 if u < slip / 2 else (a + 3) % 4 if u < slip else a
    s2 = move(s, d)
    return s2, reward_of(s2), s2 in (GOAL, PIT)


def dynamics(s, a, slip):
    """List of (next state, probability) with merged outcomes, as p(s' | s, a)."""
    out = {}
    for d, p in ((a, 1 - slip), ((a + 1) % 4, slip / 2), ((a + 3) % 4, slip / 2)):
        if p > 0:
            out[move(s, d)] = out.get(move(s, d), 0.0) + p
    return list(out.items())


def optimal_q(slip, gamma, tol=1e-13):
    """q* by value iteration (no time limit); Q-learning is the sampled version of this."""
    Q = np.zeros((16, 4))
    while True:
        old = Q.copy()
        for s in range(16):
            if s in (GOAL, PIT, WALL):
                continue
            for a in range(4):
                Q[s, a] = sum(p * (reward_of(s2) + (0.0 if s2 in (GOAL, PIT) else gamma * old[s2].max())) for s2, p in dynamics(s, a, slip))
        if np.abs(Q - old).max() < tol:
            return Q


def egreedy(Q, s, eps, u1, u2):
    if u1 < eps:
        return min(3, int(np.floor(u2 * 4)))
    ties = np.flatnonzero(Q[s] == Q[s].max())
    return int(ties[min(len(ties) - 1, int(np.floor(u2 * len(ties))))])


class Learner:
    def __init__(self, seed, algo='q', alpha=0.5, eps=0.1, gamma=0.9, slip=0.0, n=60000, limit=MAX_STEPS):
        self.env = mulberry_stream(2 * seed - 1, n)
        self.pol = mulberry_stream(2 * seed, 2 * n)
        self.ie = self.ip = 0
        self.Q = np.zeros((16, 4))
        self.algo, self.alpha, self.eps, self.gamma, self.slip, self.limit = algo, alpha, eps, gamma, slip, limit
        self.s, self.t, self.pending = START, 0, None
        self.returns, self.rewards = [], []
        self.steps = 0

    def choose(self, s):
        u1, u2 = self.pol[self.ip], self.pol[self.ip + 1]
        self.ip += 2
        return egreedy(self.Q, s, self.eps, u1, u2)

    def step(self):
        s = self.s
        a = self.pending if self.pending is not None else self.choose(s)
        u = self.env[self.ie]
        self.ie += 1
        s2, r, term = env_step(s, a, self.slip, u)
        self.t += 1
        trunc = (not term) and self.t >= self.limit
        a2 = None
        if self.algo == 'sarsa' and not term:
            a2 = self.choose(s2)
        if term:
            target = r
        elif self.algo == 'q':
            target = r + self.gamma * self.Q[s2].max()
        else:
            target = r + self.gamma * self.Q[s2, a2]
        delta = target - self.Q[s, a]
        self.Q[s, a] = self.Q[s, a] + self.alpha * delta
        self.rewards.append(r)
        self.steps += 1
        if term or trunc:
            g = 0.0
            for x in reversed(self.rewards):  # G = R + gamma G, as in the TypeScript
                g = x + self.gamma * g
            self.returns.append(g)
            self.rewards, self.s, self.t, self.pending = [], START, 0, None
        else:
            self.s, self.pending = s2, a2
        return dict(s=s, a=a, r=r, s2=s2, target=target, delta=delta)


def arrows(Q):
    return ''.join('URDL'[int(Q[s].argmax())] if s not in (GOAL, PIT, WALL) else '.' for s in range(16))


RUNS = {
    'q_a0.5_e0.1_s0': ('q', 0.0, 0.5, 0.1, 0.9, 1, 3000),
    'sarsa_a0.5_e0.1_s0': ('sarsa', 0.0, 0.5, 0.1, 0.9, 1, 3000),
    'q_a0.1_e0.3_slip': ('q', 0.2, 0.1, 0.3, 0.9, 3, 5000),
    'sarsa_a0.1_e0.3_slip': ('sarsa', 0.2, 0.1, 0.3, 0.9, 3, 5000),
    'q_a1_e1_g0.5': ('q', 0.0, 1.0, 1.0, 0.5, 2, 2000),
    'sarsa_limit10': ('sarsa', 0.2, 0.3, 0.5, 0.9, 4, 3000, 10),
}

if __name__ == '__main__':
    out = {'vstar': {}, 'runs': {}}
    for slip in (0.0, 0.2):
        for gamma in (0.9, 0.5):
            Q = optimal_q(slip, gamma)
            out['vstar'][f'{slip}_{gamma}'] = dict(start=float(Q[START].max()), Q=Q.tolist())
            print('v*(start)', slip, gamma, round(Q[START].max(), 4))
    for key, (algo, slip, alpha, eps, gamma, seed, n, *lim) in RUNS.items():
        L = Learner(seed, algo, alpha, eps, gamma, slip, limit=lim[0] if lim else MAX_STEPS)
        first = [L.step() for _ in range(40)]
        snap = {'steps40': L.Q.tolist()}  # the widget test presses Step 40 times and compares its table
        for i in range(n - 40):
            L.step()
            if 'episodes3' not in snap and len(L.returns) == 3:
                snap['episodes3'] = L.Q.tolist()  # ... and presses Episode 3 times (the three episodes of seed 1 take 9 + 33 + 79 steps)
        if len(L.returns) >= 3 and 'episodes3' not in snap:
            snap['episodes3'] = None
        out['runs'][key] = dict(algo=algo, slip=slip, limit=lim[0] if lim else MAX_STEPS, alpha=alpha, eps=eps, gamma=gamma, seed=seed, steps=n,
                                first=[{k: (float(v) if k in ('target', 'delta', 'r') else int(v)) for k, v in f.items()} for f in first],
                                Q=L.Q.tolist(), snap=snap, episodes=len(L.returns), returns=[float(x) for x in L.returns[:60]],
                                lastReturns=float(np.mean(L.returns[-50:])))
        print(key, len(L.returns), arrows(L.Q), round(float(np.mean(L.returns[-50:])), 3))
    json.dump(out, open('tests/data/P9.4-reference.json', 'w'))
