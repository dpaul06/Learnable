"""Reference values for tests/P9.2.spec.ts: the same bandit models as src/widgets/rl/banditFns.ts, written with NumPy.

Run:  python3 tests/data/P9.2-reference.py   (writes tests/data/P9.2-reference.json)

The generator is mulberry32. Its n-th output depends only on seed + n * 0x6d2b79f5 (mod 2^32), so a whole stream is one NumPy expression.
"""
import json
import math
import numpy as np

M = 0xFFFFFFFF


def mulberry_stream(seed, n):
    """The first n outputs of mulberry32(seed) as float64 in [0, 1)."""
    a = (np.uint64(seed & M) + np.arange(1, n + 1, dtype=np.uint64) * np.uint64(0x6D2B79F5)) & np.uint64(M)
    a = a.astype(np.uint32)
    t = a
    t = (((t ^ (t >> np.uint32(15))).astype(np.uint64) * (t | np.uint32(1)).astype(np.uint64)) & np.uint64(M)).astype(np.uint32)
    t2 = (((t ^ (t >> np.uint32(7))).astype(np.uint64) * (t | np.uint32(61)).astype(np.uint64)) & np.uint64(M)).astype(np.uint32)
    t = (t ^ ((t + t2) & np.uint32(M))).astype(np.uint32)
    t = (t ^ (t >> np.uint32(14))).astype(np.uint32)
    return t.astype(np.float64) / 4294967296.0


def mix(a, b):
    return (a * 2654435761 + b * 40503) & M


def normal(u1, u2):
    return math.sqrt(-2 * math.log(1 - u1)) * math.cos(2 * math.pi * u2)


def make_bandit(seed, k):
    u = mulberry_stream(mix(seed, 0), 2 * k)
    return [normal(u[2 * a], u[2 * a + 1]) for a in range(k)]


def run_agent(q, method, eps, c, seed, steps):
    k = len(q)
    best = int(np.argmax(q))
    Q = np.full(k, 5.0 if method == 'optimistic' else 0.0)
    N = np.zeros(k)
    u = mulberry_stream(seed, 4 * steps)
    rewards, actions, explored = [], [], []
    for t in range(steps):
        uE, uA, u1, u2 = u[4 * t:4 * t + 4]
        if method == 'ucb':
            score = np.where(N == 0, np.inf, Q + c * np.sqrt(math.log(t + 1) / np.maximum(N, 1)))
        else:
            score = Q.copy()
        ties = np.flatnonzero(score == score.max())
        action = int(ties[int(math.floor(uA * len(ties)))])
        ex = False
        if method == 'eps' and eps > 0 and uE < eps:
            action = int(math.floor(uA * k))
            ex = True
        r = q[action] + normal(u1, u2)
        N[action] += 1
        alpha = 0.1 if method == 'optimistic' else 1.0 / N[action]
        Q[action] += alpha * (r - Q[action])
        rewards.append(r)
        actions.append(action)
        explored.append(ex)
    return dict(best=best, rewards=rewards, actions=actions, explored=explored, Q=Q.tolist(), N=N.tolist())


def testbed(seed, steps, k, runs, eps, c):
    methods = ['greedy', 'eps', 'optimistic', 'ucb']
    out = {m: dict(reward=np.zeros(steps), optimal=np.zeros(steps), regret=np.zeros(steps)) for m in methods}
    for i in range(runs):
        bseed = mix(seed, 1000 + i)
        q = make_bandit(bseed, k)
        for mi, m in enumerate(methods):
            r = run_agent(q, m, eps, c, mix(bseed, mi + 1), steps)
            acts = np.array(r['actions'])
            out[m]['reward'] += np.array(r['rewards'])
            out[m]['optimal'] += (acts == r['best'])
            out[m]['regret'] += np.cumsum(max(q) - np.array(q)[acts])
    return {m: {kk: (v / runs).tolist() for kk, v in d.items()} for m, d in out.items()}


def game(seed, k, arms):
    q = make_bandit(seed, k)
    u = mulberry_stream(mix(seed, 99), 2 * len(arms))
    rewards = [q[a] + normal(u[2 * j], u[2 * j + 1]) for j, a in enumerate(arms)]
    return dict(q=q, rewards=rewards)


if __name__ == '__main__':
    ref = {}
    ref['stream'] = mulberry_stream(12345, 5).tolist()
    ref['bandit'] = {str(s): make_bandit(s, 10) for s in (1, 7)}
    q7 = make_bandit(7, 10)
    ref['agents'] = {}
    for m, eps, c in [('greedy', 0, 2), ('eps', 0.1, 2), ('optimistic', 0, 2), ('ucb', 0, 2), ('ucb', 0, 0.5)]:
        r = run_agent(q7, m, eps, c, mix(7, 3), 300)
        ref['agents'][f'{m}-{eps}-{c}'] = r
    ref['testbed'] = dict(seed=3, steps=200, k=10, runs=12, eps=0.1, c=2, curves=testbed(3, 200, 10, 12, 0.1, 2))
    ref['game'] = dict(seed=7, k=5, arms=[0, 1, 2, 3, 4, 2, 2, 0], **game(7, 5, [0, 1, 2, 3, 4, 2, 2, 0]))
    with open('tests/data/P9.2-reference.json', 'w') as f:
        json.dump(ref, f)
    print('written', len(json.dumps(ref)), 'bytes')
