"""P9.6 reference values for the policy-gradient lesson, written with plain Python and NumPy (not with the TypeScript).

Run from the repository root:  python3 tests/data/P9.6-reference.py   (writes tests/data/P9.6-reference.json)
tests/P9.6.spec.ts compares src/widgets/rl/pgFns.ts with it: after the same seeded episodes both must hold the same preferences.
It also holds the three code cells of the lesson (CELL_A, CELL_B, CELL_D: their printed output is stored in the JSON and shown in the lesson),
the exact numbers quoted in the text, and the 20-seed comparisons of the widget.

Agent (REINFORCE, S&B Section 13.3 and 13.4 boxes): softmax over one-hot preferences, one policy number per step (inverse cdf),
one environment number per step (the gridworld's slip draw; the corridor is deterministic). After each episode, one update pass
over t = 0..T-1 in order, theta changing inside the pass:  delta = G_t - b(S_t); V(S_t) += alpha_w delta (baseline only);
theta += alpha gamma^t delta (e_A - pi(.|S_t)).  Streams are mulberry32; seeds: environment 2 seed - 1, policy 2 seed.
"""
import io
import json
import contextlib
import numpy as np

START, GOAL, PIT, WALL = 12, 3, 7, 5
DIRS = [(-1, 0), (0, 1), (1, 0), (0, -1)]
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
    r, c = divmod(s, 4)
    nr, nc = r + DIRS[a][0], c + DIRS[a][1]
    if not (0 <= nr < 4 and 0 <= nc < 4) or nr * 4 + nc == WALL:
        return s
    return nr * 4 + nc


def reward_of(s2):
    return 1.0 if s2 == GOAL else -1.0 if s2 == PIT else 0.0


def env_step(s, a, slip, u):
    d = (a + 1) % 4 if u < slip / 2 else (a + 3) % 4 if u < slip else a
    s2 = move(s, d)
    return s2, reward_of(s2), s2 in (GOAL, PIT)


def dynamics(s, a, slip):
    out = {}
    for d, p in ((a, 1 - slip), ((a + 1) % 4, slip / 2), ((a + 3) % 4, slip / 2)):
        if p > 0:
            out[move(s, d)] = out.get(move(s, d), 0.0) + p
    return list(out.items())


def optimal_v_start(slip, gamma, tol=1e-13):
    Q = np.zeros((16, 4))
    while True:
        old = Q.copy()
        for s in range(16):
            if s in (GOAL, PIT, WALL):
                continue
            for a in range(4):
                Q[s, a] = sum(p * (reward_of(s2) + (0.0 if s2 in (GOAL, PIT) else gamma * old[s2].max())) for s2, p in dynamics(s, a, slip))
        if np.abs(Q - old).max() < tol:
            return Q[START].max()


def softmax(h):
    e = np.exp(h - h.max())
    return e / e.sum()


def exact_j_grid(theta, slip, gamma):
    v = np.zeros(16)
    pis = [softmax(theta[s]) if s not in (GOAL, PIT, WALL) else None for s in range(16)]
    for _ in range(5000):
        old = v.copy()
        for s in range(16):
            if pis[s] is None:
                continue
            v[s] = sum(pis[s][a] * sum(p * (reward_of(s2) + (0.0 if s2 in (GOAL, PIT) else gamma * v[s2])) for s2, p in dynamics(s, a, slip)) for a in range(4))
        if np.abs(v - old).max() < 1e-12:
            break
    return v[START]


def corridor_J(p):
    q = 1 - p
    A = np.array([[p, -p, 0.0], [-p, 1.0, -q], [0.0, -q, 1.0]])
    return np.linalg.solve(A, -np.ones(3))[0]


class Agent:
    def __init__(self, world, seed, alpha, alpha_w, baseline, gamma, slip, limit, n=400000):
        self.world, self.alpha, self.alpha_w, self.baseline, self.gamma, self.slip, self.limit = world, alpha, alpha_w, baseline, gamma, slip, limit
        self.env = mulberry_stream(2 * seed - 1, n)
        self.pol = mulberry_stream(2 * seed, n)
        self.ie = self.ip = 0
        if world == 'grid':
            self.theta = np.zeros(64)
            self.V = np.zeros(16)
        else:
            self.theta = np.array([0.0, np.log(19.0)])
            self.V = np.zeros(1)
        self.returns = []
        self.steps = 0

    def idx(self, s, a):
        return s * 4 + a if self.world == 'grid' else a

    def pi(self, s):
        n = 4 if self.world == 'grid' else 2
        return softmax(np.array([self.theta[self.idx(s, a)] for a in range(n)]))

    def episode(self):
        w = self.world
        s = START if w == 'grid' else 0
        moves = []
        while True:
            p = self.pi(s)
            u = self.pol[self.ip]
            self.ip += 1
            c, a = 0.0, len(p) - 1
            for k in range(len(p)):
                c += p[k]
                if u < c:
                    a = k
                    break
            if w == 'grid':
                u2 = self.env[self.ie]
                self.ie += 1
                s2, r, done = env_step(s, a, self.slip, u2)
            else:
                d = 1 - a if s == 1 else a
                s2 = s + 1 if d == 0 else max(0, s - 1)
                r, done = -1.0, s2 == 3
            moves.append((s, a, r))
            self.steps += 1
            s = s2
            if done or len(moves) >= self.limit:
                break
        T = len(moves)
        G = [0.0] * T
        g = 0.0
        for t in range(T - 1, -1, -1):
            g = moves[t][2] + self.gamma * g
            G[t] = g
        rows = []
        disc = 1.0
        for t in range(T):
            s, a, r = moves[t]
            vi = s if w == 'grid' else 0
            b = self.V[vi] if self.baseline else 0.0
            delta = G[t] - b
            if self.baseline:
                self.V[vi] += self.alpha_w * delta
            pi = self.pi(s)
            scale = self.alpha * disc * delta
            for c in range(len(pi)):
                self.theta[self.idx(s, c)] += scale * ((1.0 if c == a else 0.0) - pi[c])
            rows.append(dict(t=t + 1, s=s, a=a, r=r, G=G[t], b=b, delta=delta, scale=scale))
            disc *= self.gamma
        self.returns.append(G[0])
        return rows


def make(world, seed, alpha, baseline, slip=0.0):
    if world == 'grid':
        return Agent('grid', seed, alpha, 0.1, baseline, 0.9, slip, 100)
    return Agent('corridor', seed, alpha, 2.0 ** -6, baseline, 1.0, 0.0, 1000)


RUNS = {
    'grid_a0.5_none_s1': ('grid', 1, 0.5, False, 0.0, 60),
    'grid_a0.5_base_s1': ('grid', 1, 0.5, True, 0.0, 60),
    'grid_a0.5_none_slip_s2': ('grid', 2, 0.5, False, 0.2, 60),
    'corr_a2-12_none_s1': ('corridor', 1, 2.0 ** -12, False, 0.0, 80),
    'corr_a2-10_base_s1': ('corridor', 1, 2.0 ** -10, True, 0.0, 80),
}


def compare(world, seeds, episodes, alpha_off, alpha_on, slip=0.0, window=50):
    out = {}
    for key, base, alpha in (('none', False, alpha_off), ('baseline', True, alpha_on)):
        last, first, js, theta_sd = [], [], [], []
        for seed in range(1, seeds + 1):
            ag = make(world, seed, alpha, base, slip)
            for _ in range(episodes):
                ag.episode()
            last.append(float(np.mean(ag.returns[-window:])))
            first.append(float(np.mean(ag.returns[:window])))
            if world == 'grid':
                js.append(float(exact_j_grid(ag.theta.reshape(16, 4), slip, 0.9)))
            else:
                js.append(float(corridor_J(ag.pi(0)[0])))
        n = len(last)
        sd = float(np.std(last, ddof=1))
        out[key] = dict(alpha=alpha, first_mean=float(np.mean(first)), last_mean=float(np.mean(last)), last_sd=sd, last_se=sd / n ** 0.5,
                        J_mean=float(np.mean(js)), J_se=float(np.std(js, ddof=1) / n ** 0.5), last=last, J=js)
    return out


# ---- the code cells of the lesson (verbatim) ----
CELL_A = r'''
import numpy as np

def J(p):
    """Value of the start of the short corridor when every state picks 'right' with probability p."""
    q = 1 - p
    A = np.array([[p, -p, 0.0], [-p, 1.0, -q], [0.0, -q, 1.0]])
    return np.linalg.solve(A, -np.ones(3))[0]

for p in (0.05, 0.5, 0.95):
    print(f"p(right) = {p:.2f}: J = {J(p):.1f}")
ps = np.linspace(0.001, 0.999, 999)
best = ps[np.argmax([J(p) for p in ps])]
print(f"best p = {best:.3f}, J = {J(best):.2f}")
print(f"2 - sqrt 2 = {2 - 2 ** 0.5:.4f}")
'''

CELL_B = r'''
import numpy as np

pi = np.array([0.5, 0.25, 0.25])      # the policy
reward = np.array([2.0, 1.0, 0.0])    # reward of each action
exact = pi * (reward - pi @ reward)   # exact gradient of J
print("exact", exact.round(4))

def estimate(b, shift):
    """Mean and variance of (R - b)(e_A - pi) over A ~ pi."""
    g = np.array([(reward[a] + shift - b) * (np.eye(3)[a] - pi) for a in range(3)])
    mean = pi @ g
    return mean, (pi[:, None] * (g - mean) ** 2).sum()

means = []
for shift in (0.0, 10.0):
    print(f"all rewards + {shift:g}")
    for b in (0.0, pi @ (reward + shift)):
        mean, var = estimate(b, shift)
        means.append(mean)
        print(f"b = {b:5.2f}: variance {var:6.2f}")
print("all four means equal exact:", np.allclose(means, exact))
'''

CELL_D = r'''
import math, random

def run(seed, alpha, base, n=400):
    rng = random.Random(seed)
    th, w, out = [0.0, math.log(19)], 0.0, []   # p(right) = 0.05
    for _ in range(n):
        s, acts = 0, []
        while s != 3 and len(acts) < 1000:
            p = 1 / (1 + math.exp(th[1] - th[0]))
            a = 0 if rng.random() < p else 1
            acts.append(a)
            d = 1 - a if s == 1 else a   # state 1: switched
            s = s + 1 if d == 0 else max(0, s - 1)
        T = len(acts)
        for t, a in enumerate(acts):
            delta = -(T - t) - (w if base else 0.0)   # G - baseline
            w += base * 2 ** -6 * delta
            p = 1 / (1 + math.exp(th[1] - th[0]))
            for c, pc in enumerate((p, 1 - p)):
                th[c] += alpha * delta * ((c == a) - pc)
        out.append(-T)
    return out

print("return, episodes 351-400, 20 seeds")
print("setting           mean +- SE  stuck")
for name, alpha, base in (("no base 2^-12", 2 ** -12, False), ("no base 2^-11", 2 ** -11, False),
                          ("base    2^-10", 2 ** -10, True), ("base    2^-9", 2 ** -9, True)):
    last = [sum(run(k, alpha, base)[-50:]) / 50 for k in range(1, 21)]
    m = sum(last) / 20
    se = (sum((x - m) ** 2 for x in last) / 19 / 20) ** 0.5
    print(f"{name:15s}{m:8.1f} +- {se:5.1f}{sum(x < -30 for x in last):6d}")
print("best possible: -11.7")
'''


def run_cell(src):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        exec(src, {})
    return buf.getvalue()


def main():
    out = {'runs': {}}
    for key, (world, seed, alpha, base, slip, n) in RUNS.items():
        ag = make(world, seed, alpha, base, slip)
        first = None
        for i in range(n):
            rows = ag.episode()
            if i == 0:
                first = rows
        out['runs'][key] = dict(world=world, seed=seed, alpha=alpha, baseline=base, slip=slip, episodes=n, theta=ag.theta.tolist(), V=ag.V.tolist(),
                                returns=ag.returns, first=first, steps=ag.steps)
    # numbers quoted in the lesson
    out['corridor'] = {str(p): corridor_J(p) for p in (0.05, 0.1, 0.25, 0.5, 0.5857864376, 0.7, 0.9, 0.95)}
    out['corridor_opt'] = dict(p=2 - 2 ** 0.5, J=-(6 + 4 * 2 ** 0.5))
    out['vstar'] = {'0': optimal_v_start(0.0, 0.9), '0.2': optimal_v_start(0.2, 0.9)}
    out['cmp'] = dict(
        grid=compare('grid', 20, 300, 0.5, 0.5),
        grid_slip=compare('grid', 20, 300, 0.5, 0.5, 0.2),
        corridor=compare('corridor', 20, 400, 2.0 ** -12, 2.0 ** -10),
    )
    out['cells'] = {'A': run_cell(CELL_A), 'B': run_cell(CELL_B), 'D': run_cell(CELL_D)}
    with open('tests/data/P9.6-reference.json', 'w') as f:
        json.dump(out, f)
    print(out['cells']['A'])
    print(out['cells']['B'])
    print(out['cells']['D'])
    for k, v in out['cmp'].items():
        for kk, vv in v.items():
            print(k, kk, {a: round(b, 4) for a, b in vv.items() if not isinstance(b, list)})
    print(out['corridor'], out['vstar'])


if __name__ == '__main__':
    main()
