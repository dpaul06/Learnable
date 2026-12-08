"""P9.10 reference values, written with plain Python and NumPy (not with the TypeScript).

Run from the repository root:  python3 tests/data/P9.10-reference.py   (writes tests/data/P9.10-reference.json)

Part A (behaviour cloning and DAgger on the shared gridworld) mirrors src/widgets/rl/imitationFns.ts:
  expert = optimal deterministic policy (greedy in q*, ties to the lowest action number);
  learner = table of counts of the expert's action per state: most frequent action (ties: lowest number), or a uniform random action
  floor(4 u1) in a state with no data. Every step uses two draws of ONE mulberry32 stream, in this order: u1 (policy), ue (slip).
  Behaviour cloning = N0 expert episodes. DAgger iteration = 2 learner episodes with the current table, label every visited state with
  the expert's action, add the labels, refit. Evaluation: 200 episodes with its own stream mulberry32(7919 seed + 13).
Part B (offline Q-learning, IQL-style expectiles) is the code of the lesson's Python cell, run for many datasets.
Part C: the T^2 epsilon toy, the expectile example and the CQL penalty example.
"""
import json
import math
import random

import numpy as np

R, C = 4, 4
START, GOAL, PIT, WALL = 12, 3, 7, 5
DIRS = [(-1, 0), (0, 1), (1, 0), (0, -1)]
GAMMA = 0.9
MAX_STEPS = 100
TERM = (GOAL, PIT, WALL)


def imul(a, b):
    return (a * b) & 0xFFFFFFFF


class Mulberry32:
    def __init__(self, seed):
        self.a = seed & 0xFFFFFFFF

    def __call__(self):
        self.a = (self.a + 0x6D2B79F5) & 0xFFFFFFFF
        t = self.a
        t = imul(t ^ (t >> 15), t | 1)
        t ^= (t + imul(t ^ (t >> 7), t | 61)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296


def move(s, a):
    r, c = divmod(s, C)
    nr, nc = r + DIRS[a][0], c + DIRS[a][1]
    if not (0 <= nr < R and 0 <= nc < C) or nr * C + nc == WALL:
        return s
    return nr * C + nc


def reward_of(s2):
    return 1.0 if s2 == GOAL else -1.0 if s2 == PIT else 0.0


def dynamics(s, a, slip):
    out = {}
    for d, p in ((a, 1 - slip), ((a + 1) % 4, slip / 2), ((a + 3) % 4, slip / 2)):
        if p > 0:
            n = move(s, d)
            out[n] = out.get(n, 0.0) + p
    return list(out.items())


def optimal_q(slip, gamma=GAMMA):
    Q = np.zeros((16, 4))
    for _ in range(5000):
        old = Q.copy()
        for s in range(16):
            if s in TERM:
                continue
            for a in range(4):
                Q[s, a] = sum(p * (reward_of(n) + (0 if n in (GOAL, PIT) else gamma * old[n].max())) for n, p in dynamics(s, a, slip))
        if abs(Q - old).max() < 1e-13:
            break
    return Q


def expert_policy(slip):
    Q = optimal_q(slip)
    pol = []
    for s in range(16):
        if s in TERM:
            pol.append(0)
            continue
        best = Q[s].max()
        pol.append(next(a for a in range(4) if Q[s, a] >= best - 1e-9))
    return pol


def discounted(rs):
    g = 0.0
    for r in reversed(rs):
        g = r + GAMMA * g
    return g


def learner_action(counts, s, u1):
    if counts[s].sum() == 0:
        return min(3, int(u1 * 4))
    best = 0
    for a in range(1, 4):
        if counts[s, a] > counts[s, best]:
            best = a
    return best


def rollout(policy, slip, rng, counts=None):
    s = START
    states, actions, rewards, unseen = [s], [], [], []
    end = 'limit'
    for _ in range(MAX_STEPS):
        u1 = rng()
        ue = rng()
        a = policy(s, u1)
        unseen.append(bool(counts is not None and counts[s].sum() == 0))
        d = (a + 1) % 4 if ue < slip / 2 else (a + 3) % 4 if ue < slip else a
        s2 = move(s, d)
        actions.append(a)
        rewards.append(reward_of(s2))
        states.append(s2)
        s = s2
        if s == GOAL:
            end = 'goal'
            break
        if s == PIT:
            end = 'pit'
            break
    return dict(states=states, actions=actions, rewards=rewards, end=end, ret=discounted(rewards), unseen=unseen)


def evaluate(counts, seed, slip, n=200):
    rng = Mulberry32(seed * 7919 + 13)
    goal = pit = limit = 0
    ret = 0.0
    un = steps = 0
    for _ in range(n):
        r = rollout(lambda s, u: learner_action(counts, s, u), slip, rng, counts)
        goal += r['end'] == 'goal'
        pit += r['end'] == 'pit'
        limit += r['end'] == 'limit'
        ret += r['ret']
        steps += len(r['unseen'])
        un += sum(r['unseen'])
    return dict(goal=goal / n, pit=pit / n, limit=limit / n, ret=ret / n, unseen=un / steps if steps else 0.0)


class Run:
    def __init__(self, seed, slip, n0, demo_slip=0.0):
        self.seed, self.slip = seed, slip
        self.expert = expert_policy(slip)
        self.rng = Mulberry32(seed)
        self.counts = np.zeros((16, 4))
        self.iteration = 0
        for _ in range(n0):
            self.label(rollout(lambda s, u: self.expert[s], demo_slip, self.rng))

    def label(self, r):
        for t in range(len(r['actions'])):
            s = r['states'][t]
            self.counts[s, self.expert[s]] += 1

    def dagger(self, m=2):
        rolls = [rollout(lambda s, u: learner_action(self.counts, s, u), self.slip, self.rng, self.counts) for _ in range(m)]
        for r in rolls:
            self.label(r)
        self.iteration += 1
        return rolls

    def stats(self):
        return evaluate(self.counts, self.seed, self.slip)


def mean_se(xs):
    xs = np.asarray(xs, float)
    return float(xs.mean()), float(xs.std(ddof=1) / math.sqrt(len(xs)))


def compare(n0, slip, n_seeds, iters, demo_slip=0.0):
    acc = [[] for _ in range(iters + 1)]
    for seed in range(1, n_seeds + 1):
        run = Run(seed, slip, n0, demo_slip)
        for k in range(iters + 1):
            if k > 0:
                run.dagger()
            st = run.stats()
            st['labelled'] = float(run.counts.sum())
            acc[k].append(st)
    out = []
    for rows in acc:
        out.append({key: (mean_se([r[key] for r in rows]) if key != 'labelled' else float(np.mean([r[key] for r in rows])))
                    for key in ('goal', 'pit', 'ret', 'unseen', 'labelled')})
    return out


def ideal_clone(slip, n_seeds):
    """A table that has the expert's action in EVERY state (what the learner would be with unlimited coverage)."""
    expert = expert_policy(slip)
    counts = np.zeros((16, 4))
    for s in range(16):
        if s not in TERM:
            counts[s, expert[s]] = 1
    rows = [evaluate(counts, seed, slip) for seed in range(1, n_seeds + 1)]
    return {key: mean_se([r[key] for r in rows]) for key in ('goal', 'pit', 'ret')}


def part_a():
    out = {'expert': {str(sl): expert_policy(sl) for sl in (0.0, 0.2)}}
    # one fully described run: seed 1, slip 0.2, one expert episode, five DAgger iterations
    run = Run(5, 0.2, 1, 0.0)
    runs = {'seed': 5, 'slip': 0.2, 'n0': 1, 'demo_slip': 0.0, 'counts_bc': run.counts.tolist(), 'stats': [run.stats()], 'labelled': [float(run.counts.sum())]}
    first = run.dagger()
    runs['first_dagger'] = [dict(states=r['states'], actions=r['actions'], end=r['end'], unseen=r['unseen']) for r in first]
    runs['stats'].append(run.stats())
    runs['labelled'].append(float(run.counts.sum()))
    for _ in range(4):
        run.dagger()
        runs['stats'].append(run.stats())
        runs['labelled'].append(float(run.counts.sum()))
    runs['counts_final'] = run.counts.tolist()
    out['run1'] = runs
    # keys: n0_slip_demos, demos 'clean' (recorded without slip: the default of the widget) or 'slip' (recorded with the test slip)
    out['compare'] = {}
    for n0, sl, dm in ((1, 0.2, 0.0), (3, 0.2, 0.0), (10, 0.2, 0.0), (11, 0.2, 0.0), (1, 0.2, 0.2), (3, 0.2, 0.2), (10, 0.2, 0.2), (11, 0.2, 0.2), (1, 0.0, 0.0)):
        out['compare'][f'{n0}_{sl}_{"clean" if dm == 0 else "slip"}'] = compare(n0, sl, 100, 5, dm)
    out['compare20'] = {f'{n0}_{sl}_{"clean" if dm == 0 else "slip"}': compare(n0, sl, 20, 5, dm)
                        for n0, sl, dm in ((1, 0.2, 0.0), (3, 0.2, 0.0), (10, 0.2, 0.0), (1, 0.2, 0.2), (3, 0.2, 0.2), (10, 0.2, 0.2), (1, 0.0, 0.0))}
    out['ideal'] = {str(sl): ideal_clone(sl, 100) for sl in (0.0, 0.2)}
    out['qstar_start'] = {str(sl): float(optimal_q(sl)[START].max()) for sl in (0.0, 0.2)}
    return out


# ----------------------------------------------------------------------------------------------------------- Part B

import contextlib
import io
import os

CELL_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'P9.10-offline-cell.py')


def load_cell():
    """Run the lesson's two Python cells (tests/data/P9.10-offline-cell.py, exactly the text of the page) and return its namespace and printed report."""
    code = open(CELL_PATH).read()
    ns = {}
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        exec(compile(code, CELL_PATH, 'exec'), ns)
    return ns, buf.getvalue()


def max_min_count(ns, k, n_seeds):
    """'Max over data actions', but an action counts as seen only if it appears at least k times at that state (k = 1 is the lesson's method)."""
    free, g = ns['free'], ns['g']
    vals = []
    for seed in range(1, n_seeds + 1):
        N, Rs, n = ns['summarise'](ns['collect'](seed))
        seen, cnt, V, Q = n >= k, np.maximum(n, 1), np.zeros(16), np.zeros((16, 4))
        for _ in range(200):
            for s in free:
                V[s] = Q[s][seen[s]].max() if seen[s].any() else -1
            Q = np.where(n > 0, (Rs + g * (N @ V)) / cnt, Q)
        pol = [max((a for a in range(4) if n[s, a] >= k), key=lambda a: (Q[s, a], -a), default=0) if s in free else 0 for s in range(16)]
        vals.append(float(ns['value_of'](ns['det'](pol))))
    return mean_se(vals)


def part_b(n_seeds=500):
    ns, report = load_cell()
    out = {'report_seed1': report}
    plan = ns['plan']
    out['behaviour_value'] = float(ns['value_of'](ns['behaviour'](0.3)))
    out['plan_value'] = float(ns['value_of'](ns['det']([plan(s) for s in range(16)])))
    out['qstar_start'] = float(optimal_q(0.2)[START].max())
    methods = [('naive', 'naive', 0.0), ('max', 'max', 0.0), ('iql0.5', 'iql', 0.5), ('iql0.7', 'iql', 0.7), ('iql0.9', 'iql', 0.9)]

    def one(seed, sigma=0.5, which=methods, episodes=50, eps=0.3, first=None):
        data = ns['collect'](seed, episodes, eps, first)
        ns['N'], ns['Rs'], ns['n'] = ns['summarise'](data)
        n = ns['n']
        res = {'transitions': len(data), 'pairs_seen': int((n > 0).sum()), 'states_seen': int((n.sum(1) > 0).sum())}
        for name, how, tau in which:
            Q = ns['fit'](how, tau, ns['guess'](seed, sigma) if how == 'naive' else None)
            pol = ns['act'](Q, how != 'naive')
            res[name] = dict(pred=float(ns['believes'](Q, how, tau)), true=float(ns['value_of'](ns['det'](pol))))
            if how == 'naive':
                free = ns['free']
                res['naive_unseen'] = sum(1 for s in free if n[s].sum() > 0 and n[s, pol[s]] == 0) / sum(1 for s in free if n[s].sum() > 0)
        bc = [int(n[s].argmax()) for s in range(16)]
        res['bc'] = dict(true=float(ns['value_of'](ns['det'](bc))))
        return res

    rows = [one(sd) for sd in range(1, n_seeds + 1)]
    # dataset B (the second dataset of the lesson's cell): 25 episodes, 40% random actions, the plan's U at the start replaced by R
    B_KW = dict(episodes=25, eps=0.4, first=1)
    out['B2'] = {'behaviour_value': float(ns['value_of'](ns['behaviour'](0.4, 1))), 'settings': B_KW}
    rows2 = [one(sd, **B_KW) for sd in range(1, n_seeds + 1)]
    out['B2']['mean'] = {k: {f: mean_se([r[k][f] for r in rows2]) for f in ('pred', 'true')} for k, _, _ in methods}
    out['B2']['mean']['bc'] = {'true': mean_se([r['bc']['true'] for r in rows2])}
    out['B2']['pairs_seen'] = mean_se([r['pairs_seen'] for r in rows2])
    out['B2']['transitions'] = mean_se([r['transitions'] for r in rows2])
    out['B2']['naive_unseen_share'] = mean_se([r['naive_unseen'] for r in rows2])
    out['B2']['share_naive_worse_than_data'] = float(np.mean([r['naive']['true'] < out['B2']['behaviour_value'] for r in rows2]))
    out['B2']['share_copy_worse_than_max'] = float(np.mean([r['bc']['true'] < r['max']['true'] - 1e-9 for r in rows2]))
    out['B2']['share_copy_better_than_max'] = float(np.mean([r['bc']['true'] > r['max']['true'] + 1e-9 for r in rows2]))
    out['B2']['seed1'] = rows2[0]
    out['share_copy_worse_than_max'] = float(np.mean([r['bc']['true'] < r['max']['true'] - 1e-9 for r in rows]))
    out['mean'] = {k: {f: mean_se([r[k][f] for r in rows]) for f in ('pred', 'true')} for k, _, _ in methods}
    out['mean']['bc'] = {'true': mean_se([r['bc']['true'] for r in rows])}
    out['pairs_seen'] = mean_se([r['pairs_seen'] for r in rows])
    out['transitions'] = mean_se([r['transitions'] for r in rows])
    out['states_seen'] = mean_se([r['states_seen'] for r in rows])
    out['naive_unseen_share'] = mean_se([r['naive_unseen'] for r in rows])
    out['share_naive_worse_than_data'] = float(np.mean([r['naive']['true'] < out['behaviour_value'] for r in rows]))
    # how the picture depends on the data: other settings of the behaviour policy (100 datasets each)
    out['variants'] = {}
    for name, kw in (('50ep_eps0.5_R', dict(episodes=50, eps=0.5, first=1)), ('25ep_eps0.4_plan', dict(episodes=25, eps=0.4, first=None))):
        rr = [one(sd, which=methods[:2], **kw) for sd in range(1, n_seeds + 1)]
        out['variants'][name] = {'behaviour_value': float(ns['value_of'](ns['behaviour'](kw['eps'], kw['first']))),
                                 'naive': mean_se([r['naive']['true'] for r in rr]), 'max': mean_se([r['max']['true'] for r in rr]),
                                 'bc': mean_se([r['bc']['true'] for r in rr])}
    out['seed1'] = rows[0]
    out['seed1_10eps'] = one(1, episodes=10)
    out['max_min2'] = max_min_count(ns, 2, n_seeds)
    out['sigma'] = {}
    for sg in (0.0, 0.2, 0.5, 1.0):
        rr = [one(sd, sigma=sg, which=methods[:1]) for sd in range(1, n_seeds + 1)]
        out['sigma'][str(sg)] = {f: mean_se([r['naive'][f] for r in rr]) for f in ('pred', 'true')}
    return out


# ----------------------------------------------------------------------------------------------------------- Part C


def part_c():
    expectile = load_cell()[0]['expectile']
    out = {}
    # the compounding toy: per step the clone errs with probability eps; after the first mistake it can never get back (cost 1 per step)
    toy = {}
    for T, eps in ((10, 0.01), (100, 0.001), (100, 0.01)):
        stay = sum(1 - (1 - eps) ** t for t in range(1, T + 1))
        toy[f'{T}_{eps}'] = dict(never_recovers=stay, recovers=T * eps, bound=T * T * eps)
    out['toy'] = toy
    # expectile of (1, 2, 3, 10) with equal weights
    xs = [1, 2, 3, 10]
    out['expectile'] = {str(t): float(expectile(np.array(xs, float), np.ones(4), t)) for t in (0.1, 0.5, 0.7, 0.9, 0.99)}
    out['mean_xs'] = float(np.mean(xs))
    # a CQL penalty example: one state, three actions, data only has action 0, current Q = (0.5, 0.2, 0.9)
    Q = np.array([0.5, 0.2, 0.9])
    sm = np.exp(Q) / np.exp(Q).sum()
    out['cql'] = dict(Q=Q.tolist(), logsumexp=float(np.log(np.exp(Q).sum())), penalty=float(np.log(np.exp(Q).sum()) - Q[0]),
                      softmax=sm.tolist(), grad=(sm - np.array([1.0, 0, 0])).tolist())
    return out


if __name__ == '__main__':
    result = {'A': part_a(), 'B': part_b(), 'C': part_c()}
    with open('tests/data/P9.10-reference.json', 'w') as f:
        json.dump(result, f)
    print(json.dumps(result['C'], indent=1))
    print(json.dumps(result['B'], indent=1))
    for k, v in result['A']['compare'].items():
        print(k, [(round(x['goal'][0], 3), round(x['pit'][0], 3), round(x['ret'][0], 3), round(x['ret'][1], 4), round(x['unseen'][0], 3), round(x['labelled'], 1)) for x in v])
    print(result['A']['ideal'], result['A']['qstar_start'])
