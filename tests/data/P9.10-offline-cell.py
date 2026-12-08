import numpy as np, random

g, SLIP = 0.9, 0.2
GOAL, PIT, WALL, S0 = 3, 7, 5, 12
D = [(-1, 0), (0, 1), (1, 0), (0, -1)]
# arrows of P9.1 in each cell
PLAN = "RRR.U#U.URULUUUU"

def move(s, a):
    r, c = divmod(s, 4)
    r, c = r + D[a][0], c + D[a][1]
    if 0 <= r < 4 and 0 <= c < 4:
      if 4*r + c != WALL:
        return 4*r + c
    return s

# one draw: slip left, right or none
def slid(a, u):
    if u < SLIP/2: return (a + 1) % 4
    if u < SLIP: return (a + 3) % 4
    return a

def plan(s):
    return "URDL".find(PLAN[s]) % 4

# Behaviour policy: follow PLAN, but
# with chance eps act at random.
# "first", if given, replaces PLAN
# in the start cell.
def pick(s, u1, u2, eps, first):
    if u1 < eps: return int(4*u2)
    if s == S0 and first is not None:
      return first
    return plan(s)

def collect(seed, episodes=50,
              eps=0.3, first=None):
    rnd = random.Random(seed)
    data = []
    for _ in range(episodes):
      s = S0
      while s not in (GOAL, PIT):
        u1 = rnd.random()
        u2 = rnd.random()
        u3 = rnd.random()
        a = pick(s, u1, u2, eps, first)
        s2 = move(s, slid(a, u3))
        r = float(s2 == GOAL)
        r -= float(s2 == PIT)
        data.append((s, a, r, s2))
        s = s2
    return data

# counts N(s,a,s') and reward sums
def summarise(data):
    N = np.zeros((16, 4, 16))
    Rs = np.zeros((16, 4))
    for s, a, r, s2 in data:
      N[s, a, s2] += 1
      Rs[s, a] += r
    return N, Rs, N.sum(2)

# the real world: only used to grade
P = np.zeros((4, 16, 16))
Rt = np.zeros((16, 4))
for s in range(16):
    if s in (GOAL, PIT, WALL): continue
    for a in range(4):
      for b, p in ((a, 1 - SLIP),
                   ((a+1) % 4, SLIP/2),
                   ((a+3) % 4, SLIP/2)):
        s2 = move(s, b)
        P[a, s, s2] += p
        r = float(s2 == GOAL)
        r -= float(s2 == PIT)
        Rt[s, a] += p*r

# exact v(S0); pi[s, a] = probability
def value_of(pi):
    dead = (GOAL, PIT, WALL)
    live = np.array([s not in dead
                    for s in range(16)])
    M, b = np.eye(16), np.zeros(16)
    for s in range(16):
      if live[s]:
        nxt = pi[s] @ P[:, s]
        M[s] -= g * nxt * live
        b[s] = pi[s] @ Rt[s]
    return np.linalg.solve(M, b)[S0]

# a deterministic policy as probs
def det(pol):
    return np.eye(4)[pol]

def behaviour(eps, first=None):
    pol = [plan(s) for s in range(16)]
    if first is not None:
      pol[S0] = first
    return eps/4 + (1 - eps)*det(pol)

free = [s for s in range(16)
          if s not in (GOAL, PIT, WALL)]

def load(seed, **kw):
    global N, Rs, n
    data = collect(seed, **kw)
    N, Rs, n = summarise(data)
    return data

data = load(1)
print(len(data), "transitions")
print((n > 0).sum(), "of",
        4*len(free), "pairs (s,a) seen")
mix = behaviour(0.3)
print("data policy's value",
        round(value_of(mix), 2))
# --- cell 2
# exact expectile: values x, weights w
def expectile(x, w, tau):
    o = np.argsort(x)
    x, w = x[o], w[o]
    for j in range(len(x)):
      lo = slice(0, j+1)
      hi = slice(j+1, None)
      den = (1-tau)*w[lo].sum()
      den += tau*w[hi].sum()
      num = (1-tau)*(w[lo]*x[lo]).sum()
      num += tau*(w[hi]*x[hi]).sum()
      nx = np.inf
      if j+1 < len(x): nx = x[j+1]
      if num/den <= nx: return num/den
    return x[-1]

def fit(how, tau=0.5, start=None):
    Q = np.zeros((16, 4))
    if start is not None:
      Q = start.copy()
    seen, cnt = n > 0, np.maximum(n, 1)
    V = np.zeros(16)
    for _ in range(200):
      for s in free:
        ok = seen[s]
        q, k = Q[s][ok], n[s][ok]
        if how == "naive":
          V[s] = Q[s].max()   # all 4
        elif not seen[s].any():
          V[s] = -1   # no data: worst
        elif how == "max":
          V[s] = q.max()   # in data
        else:
          V[s] = expectile(q, k, tau)
      T = (Rs + g*(N@V))/cnt
      Q = np.where(seen, T, Q)
    return Q

def act(Q, only_seen):
    def best(s):
      ok = [a for a in range(4)
            if n[s, a] or not only_seen]
      key = lambda a: (Q[s, a], -a)
      return max(ok, key=key, default=0)
    return [best(s) if s in free else 0
            for s in range(16)]

# guesses for unseen actions
def guess(seed, sigma):
    r = random.Random(100000 + seed)
    gs = lambda: r.gauss(0, sigma)
    return np.array(
      [[gs() for _ in range(4)]
       for _ in range(16)])

# the value expected at the start
def believes(Q, how, tau):
    if how == "naive":
      return Q[S0].max()
    seen = n[S0] > 0
    q = Q[S0][seen]
    if how == "max": return q.max()
    k = n[S0][seen]
    return expectile(q, k, tau)

ROWS = [("naive max", "naive", 0),
          ("data actions max", "max",0),
          ("IQL tau 0.5", "iql", .5),
          ("IQL tau 0.7", "iql", .7),
          ("IQL tau 0.9", "iql", .9)]

def report(seed, label, **kw):
    load(seed, **kw)
    eps = kw.get("eps", 0.3)
    first = kw.get("first")
    mix = behaviour(eps, first)
    print(label, "- data policy",
          round(value_of(mix), 2))
    print(f"{'method':16s}"
          f"{'expects':>7}{'gets':>7}")
    for name, how, tau in ROWS:
      G = None
      if how == "naive":
        G = guess(seed, .5)
      Q = fit(how, tau, G)
      pol = act(Q, how != "naive")
      e = believes(Q, how, tau)
      v = value_of(det(pol))
      print(f"{name:16s}"
            f"{e:7.2f}{v:7.2f}")
    bc = [int(n[s].argmax())
          for s in range(16)]
    v = value_of(det(bc))
    print(f"{'copy most common':16s}"
          f"{'-':>7s}{v:7.2f}")

report(1, "dataset A")
report(1, "dataset B",
         episodes=25, eps=0.4, first=1)
