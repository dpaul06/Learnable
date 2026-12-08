"""P9.7 reference values for the actor-critic and PPO lesson, written with plain Python and NumPy (not with the TypeScript).

Run from the repository root:  python3 tests/data/P9.7-reference.py   (writes tests/data/P9.7-reference.json)
tests/P9.7.spec.ts compares src/widgets/rl/acFns.ts, ppoFns.ts and the widgets with it. The JSON also holds the printed output of the three
code cells of the lesson (CELL_GAE, CELL_BV, CELL_PPO: the lesson shows exactly these outputs and these code strings), the exact numbers quoted in
the text, and the 20-seed comparisons of the widget.

Agents (S&B Section 13.4 and 13.5 boxes), tabular, on the shared gridworld of P9.1: softmax over a 16 x 4 table of preferences, a table critic,
one policy number per step (inverse cdf), one environment number per step (the slip draw); an episode stops at a terminal state or after 100 steps.
  one-step actor-critic, after every step:  delta = R + gamma v(S') - v(S) (v(terminal) = 0; a cut-off still bootstraps);
      v(S) += alpha_w delta;  theta(S) += alpha_theta I delta (e_A - pi(.|S));  I *= gamma
  REINFORCE with baseline, after the episode, t = 0..T-1 in order:  delta = G_t - v(S_t); v(S_t) += alpha_w delta;
      theta(S_t) += alpha_theta gamma^t delta (e_A - pi(.|S_t))
Streams are mulberry32; seeds: environment 2 seed - 1, policy 2 seed.  The REINFORCE-with-baseline agent is the one of lesson P9.6 (it gives the
same numbers as that lesson's widget for slip 0, alpha_theta 0.5, alpha_w 0.1: last-50 average 0.539 +- 0.004, checked below).
"""
import io
import json
import math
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


def v_star_start(slip, gamma, tol=1e-13):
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
    m = max(h)
    e = [math.exp(x - m) for x in h]
    z = sum(e)
    return [x / z for x in e]


def run(algo, seed, a_th=0.5, a_w=0.5, slip=0.2, gamma=0.9, episodes=300, limit=100):
    env = mulberry_stream(2 * seed - 1, 100000).tolist()
    pol = mulberry_stream(2 * seed, 100000).tolist()
    ie = ip = 0
    th = [[0.0] * 4 for _ in range(16)]
    v = [0.0] * 16
    rets = []
    for _ in range(episodes):
        s, I = START, 1.0
        S, A, R = [], [], []
        for _t in range(limit):
            p = softmax(th[s])
            u = pol[ip]
            ip += 1
            a, c = 3, 0.0
            for k in range(4):
                c += p[k]
                if u < c:
                    a = k
                    break
            s2, r, term = env_step(s, a, slip, env[ie])
            ie += 1
            S.append(s); A.append(a); R.append(r)
            if algo == 'ac':
                d = r + (0.0 if term else gamma * v[s2]) - v[s]
                v[s] += a_w * d
                for k in range(4):
                    th[s][k] += a_th * I * d * ((1.0 if k == a else 0.0) - p[k])
                I *= gamma
            s = s2
            if term:
                break
        if algo == 'reinforce':
            G, Gs = 0.0, [0.0] * len(R)
            for t in range(len(R) - 1, -1, -1):
                G = R[t] + gamma * G
                Gs[t] = G
            for t in range(len(R)):
                st = S[t]
                d = Gs[t] - v[st]
                v[st] += a_w * d
                p = softmax(th[st])
                for k in range(4):
                    th[st][k] += a_th * (gamma ** t) * d * ((1.0 if k == A[t] else 0.0) - p[k])
        g = 0.0
        for x in reversed(R):
            g = x + gamma * g
        rets.append(g)
    return rets


def summary(algo, **kw):
    allr = np.array([run(algo, k, **kw) for k in range(1, 21)])
    f = allr[:, :100].mean(axis=1)
    l = allr[:, -50:].mean(axis=1)
    se = lambda x: float(x.std(ddof=1) / math.sqrt(len(x)))
    return dict(first=float(f.mean()), first_se=se(f), last=float(l.mean()), last_se=se(l), seed_sd_last=float(l.std(ddof=1)))


CELL_GAE = '''import numpy as np

gamma = 0.9
# the last 4 steps of a trip
rewards = np.array([0, 0, 0, 1.0])
# the critic; terminal = 0
v = np.array([.5, .7, .8, .9, 0.])
delta = rewards + gamma*v[1:] - v[:-1]
print("TD errors   ", delta.round(3))

for lam in (0.0, 0.5, 1.0):
    adv, acc = np.zeros(4), 0.0
    for t in reversed(range(4)):
        acc = delta[t] + gamma*lam*acc
        adv[t] = acc
    print("GAE", lam, adv.round(3))

# the returns of the trip
G = gamma ** np.arange(3, -1, -1)
gv = (G - v[:4]).round(3)
print("G - v(S_t)  ", gv)'''

CELL_BV = '''import numpy as np

GOAL, PIT, WALL = 3, 7, 5
MV = [(-1,0), (0,1), (1,0), (0,-1)]
# the arrows of P9.1
PLAN = "RRR.U#U.URULUUUU"
slip, gamma = 0.2, 0.9
end = (GOAL, PIT, WALL)

def move(s, a):
    r, c = divmod(s, 4)
    r, c = r + MV[a][0], c + MV[a][1]
    ok = 0 <= r < 4 and 0 <= c < 4
    ok = ok and r * 4 + c != WALL
    return r * 4 + c if ok else s

nxt = np.array([[move(s, d)
                 for d in range(4)]
                for s in range(16)])
R = np.zeros(16)
R[GOAL], R[PIT] = 1, -1
# 70% the arrow, 10% each other
pi = np.full((16, 4), 0.1)
for s, ch in enumerate(PLAN):
    if ch in "URDL":
        pi[s, "URDL".index(ch)] = 0.7

def outcomes(s, a):
    h = slip / 2
    for d, p in ((a, 1 - slip),
                 ((a + 1) % 4, h),
                 ((a + 3) % 4, h)):
        yield nxt[s, d], p

def backup(s, a, v):
    return sum(
        p * (R[s2] + gamma * v[s2]
             * (s2 not in end))
        for s2, p in outcomes(s, a))

v = np.zeros(16)
for _ in range(500):   # exact v_pi
    for s in range(16):
        if s not in end:
            v[s] = sum(
                pi[s, a]*backup(s,a,v)
                for a in range(4))
s0 = 10                # cell (2, 2)
q = np.array([backup(s0, a, v)
              for a in range(4)])
A = (q - v[s0]).round(3)
print("A(s,a)  ", A)

rng = np.random.default_rng(0)
err = rng.normal(0, 0.1, 16)
err[list(end)] = 0

def turn(s, a):  # one move, slip
    u = rng.random(len(s))
    d = np.where(u < slip, a + 3, a)
    d = np.where(u < slip/2, a + 1, d)
    return nxt[s, d % 4]

def sample(a0, vh, n=40000):
    s2 = turn(np.full(n, s0), a0)
    r = R[s2]
    stop = (GOAL, PIT)
    alive = ~np.isin(s2, stop)
    G = r.copy()
    disc = np.full(n, gamma)
    cur = s2.copy()
    def w(x, y):
        return np.where(alive, x, y)
    while alive.any():
        c = pi[cur].cumsum(1)
        u = rng.random(n)[:, None]
        a = (u > c).sum(1).clip(0, 3)
        nx = turn(cur, a)
        G += w(disc * R[nx], 0)
        disc = w(disc * gamma, disc)
        cur = w(nx, cur)
        alive &= ~np.isin(nx, stop)
    ns = ~np.isin(s2, stop)
    td = r + gamma * vh[s2] * ns
    td = td - vh[s0]
    return G - vh[s0], td

labs = ("MC", "TD")
for tag, vh in (("ex", v),
                ("nz", v + err)):
    out = [sample(a, vh)
           for a in range(4)]
    for k, lab in enumerate(labs):
        x = [o[k] for o in out]
        m = [y.mean() for y in x]
        m = np.round(m, 3)
        print(tag, "m", lab, m)
        if tag == "ex":
            sd = [y.std() for y in x]
            sd = np.round(sd, 3)
            print(tag, "sd", lab, sd)'''

CELL_PPO = '''import numpy as np

rng = np.random.default_rng(0)
pi_old = np.array([0.5, 0.25, 0.25])
# A = reward - J, rewards 2, 1, 0
adv_of = np.array([.75, -.25, -1.25])
acts = rng.choice(3, 64, p=pi_old)
adv = adv_of[acts]       # one batch

def sm(h):
    return np.exp(h) / np.exp(h).sum()

def train(clip, eps=0.2, epochs=100,
          lr=0.5):
    h = np.log(pi_old)
    for _ in range(epochs):
        p = sm(h)
        r = p[acts] / pi_old[acts]
        on = np.ones(64, bool)
        if clip:
            on = np.where(adv > 0,
                          r < 1 + eps,
                          r > 1 - eps)
        w = on * adv * r
        e = np.eye(3)[acts] - p
        h = h + lr * (w @ e) / 64
    p = sm(h)
    return p, p / pi_old

for clip in (False, True):
    p, ratio = train(clip)
    print("clipped:" if clip
          else "no clip:")
    print("pi   ", p.round(3))
    print("ratio", ratio.round(2))'''


def capture(code):
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        exec(code, {})
    return buf.getvalue()


def lclip(r, A, eps):
    return min(r * A, min(max(r, 1 - eps), 1 + eps) * A)


if __name__ == '__main__':
    out = {}
    out['cells'] = {name: capture(code) for name, code in (('gae', CELL_GAE), ('bv', CELL_BV), ('ppo', CELL_PPO))}
    out['cell_code'] = {'gae': CELL_GAE, 'bv': CELL_BV, 'ppo': CELL_PPO}
    # agent traces for the TypeScript comparison
    traces = {}
    for key, (algo, seed, a_th, a_w, slip) in {
        'ac_s1': ('ac', 1, 0.5, 0.5, 0.2), 'rf_s1': ('reinforce', 1, 0.5, 0.5, 0.2),
        'ac_s2_slip0': ('ac', 2, 0.3, 0.2, 0.0), 'rf_s2_slip0': ('reinforce', 2, 0.3, 0.2, 0.0),
    }.items():
        r = run(algo, seed, a_th, a_w, slip, episodes=120)
        traces[key] = dict(algo=algo, seed=seed, alphaTheta=a_th, alphaW=a_w, slip=slip, returns=r, episodes=120)
    out['traces'] = traces
    # 20-seed summaries (widget defaults and the other settings of the text)
    summ = {}
    for slip in (0.0, 0.2):
        for a_w in (0.05, 0.1, 0.5):
            for a_th in (0.25, 0.5, 1.0):
                key = f'slip{slip}_aw{a_w}_ath{a_th}'
                summ[key] = {algo: summary(algo, a_th=a_th, a_w=a_w, slip=slip) for algo in ('reinforce', 'ac')}
    out['summaries'] = summ
    out['vstar'] = {'slip0': v_star_start(0.0, 0.9), 'slip0.2': v_star_start(0.2, 0.9)}
    # PPO and GAE numbers quoted in the text
    out['clip'] = {f'{r}_{A}': lclip(r, A, 0.2) for r in (0.5, 0.8, 1.0, 1.2, 1.5) for A in (2, -2)}
    json.dump(out, open('tests/data/P9.7-reference.json', 'w'), indent=1)
    print(out['cells']['gae'], out['cells']['bv'], out['cells']['ppo'])
    for k, v in summ.items():
        print(k, {a: (round(x['first'], 3), round(x['last'], 3), round(x['last_se'], 3)) for a, x in v.items()})
    print(out['vstar'])
