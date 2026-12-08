import numpy as np, random

g, SLIP = 0.9, 0.2
GOAL, PIT, WALL, S0 = 3, 7, 5, 12
D = [(-1, 0), (0, 1), (1, 0), (0, -1)]
PLAN = "RRR.U#U.URULUUUU"   # arrows of P9.1

def move(s, a):
    r, c = divmod(s, 4)
    r, c = r + D[a][0], c + D[a][1]
    if 0 <= r < 4 and 0 <= c < 4:
        if 4*r + c != WALL:
            return 4*r + c
    return s

def slid(a, u):   # one draw: slip or not
    if u < SLIP/2: return (a + 1) % 4
    return (a + 3) % 4 if u < SLIP else a

def plan(s):
    return "URDL".find(PLAN[s]) % 4

def collect(seed, episodes=50, eps=0.3):
    rnd, data = random.Random(seed), []
    for _ in range(episodes):
        s = S0
        while s not in (GOAL, PIT):
            u1, u2, u3 = (rnd.random() for _ in range(3))
            a = int(4*u2) if u1 < eps else plan(s)
            s2 = move(s, slid(a, u3))
            r = float(s2 == GOAL) - float(s2 == PIT)
            data.append((s, a, r, s2))
            s = s2
    return data

def summarise(data):   # counts N(s,a,s'), reward sums
    N = np.zeros((16, 4, 16))
    Rs = np.zeros((16, 4))
    for s, a, r, s2 in data:
        N[s, a, s2] += 1
        Rs[s, a] += r
    return N, Rs, N.sum(2)

# the real world, only used to grade a policy
P = np.zeros((4, 16, 16))
Rt = np.zeros((16, 4))
for s in range(16):
    if s in (GOAL, PIT, WALL): continue
    for a in range(4):
        for b, p in ((a, 1-SLIP), ((a+1) % 4, SLIP/2),
                     ((a+3) % 4, SLIP/2)):
            s2 = move(s, b)
            P[a, s, s2] += p
            Rt[s, a] += p*(float(s2 == GOAL) - float(s2 == PIT))

def value_of(pi):   # exact v(S0); pi[s, a] = probability
    live = np.array([s not in (GOAL, PIT, WALL)
                     for s in range(16)])
    M, b = np.eye(16), np.zeros(16)
    for s in range(16):
        if live[s]:
            nxt = np.einsum("a,at->t", pi[s], P[:, s])
            M[s] -= g * nxt * live
            b[s] = pi[s] @ Rt[s]
    return np.linalg.solve(M, b)[S0]

def det(pol):   # deterministic policy as probabilities
    return np.eye(4)[pol]

SEED = 1
data = collect(SEED)
N, Rs, n = summarise(data)
free = [s for s in range(16)
        if s not in (GOAL, PIT, WALL)]
print(len(data), "transitions")
print((n > 0).sum(), "of", 4*len(free), "pairs (s,a) seen")
mix = 0.3/4 + 0.7*det([plan(s) for s in range(16)])
print("data policy's value", round(value_of(mix), 2))
# --- cell 2
def expectile(x, w, tau):   # exact; values x, weights w
    o = np.argsort(x)
    x, w = x[o], w[o]
    for j in range(len(x)):
        lo, hi = slice(0, j + 1), slice(j + 1, None)
        den = (1-tau)*w[lo].sum() + tau*w[hi].sum()
        num = (1-tau)*(w[lo]*x[lo]).sum()
        num += tau*(w[hi]*x[hi]).sum()
        if num/den <= (x[j + 1] if j + 1 < len(x) else np.inf):
            return num/den
    return x[-1]

def fit(how, tau=0.5, guess=None, sweeps=200):
    Q = np.zeros((16, 4)) if guess is None else guess.copy()
    seen, cnt, V = n > 0, np.maximum(n, 1), np.zeros(16)
    for _ in range(sweeps):
        for s in free:
            if how == "naive":
                V[s] = Q[s].max()      # all 4 actions
            elif not seen[s].any():
                V[s] = -1              # no data: worst
            elif how == "max":
                V[s] = Q[s][seen[s]].max()   # in data
            else:
                V[s] = expectile(Q[s][seen[s]],
                                 n[s][seen[s]], tau)
        Q = np.where(seen, (Rs + g*(N @ V))/cnt, Q)
    return Q

def act(Q, only_seen):
    def pick(s):
        ok = [a for a in range(4)
              if n[s, a] > 0 or not only_seen]
        return max(ok, key=lambda a: (Q[s, a], -a),
                   default=0)
    return [pick(s) if s in free else 0
            for s in range(16)]

def guess(seed, sigma):   # a network's guess for
    r = random.Random(100000 + seed)   # unseen actions
    return np.array([[r.gauss(0, sigma)
                      for _ in range(4)]
                     for _ in range(16)])

def believes(Q, how, tau):   # expected value at start
    if how == "naive": return Q[S0].max()
    seen = n[S0] > 0
    if how == "max": return Q[S0][seen].max()
    return expectile(Q[S0][seen], n[S0][seen], tau)

# ---- report
print("method             expects  gets")
for name, how, tau in [("naive max", "naive", 0),
                       ("data actions max", "max", 0),
                       ("IQL tau 0.5", "iql", .5),
                       ("IQL tau 0.7", "iql", .7),
                       ("IQL tau 0.9", "iql", .9)]:
    G = guess(SEED, 0.5) if how == "naive" else None
    Q = fit(how, tau, G)
    pol = act(Q, how != "naive")
    print(f"{name:17s} {believes(Q, how, tau):6.2f}"
          f" {value_of(det(pol)):6.2f}")
bc = [int(n[s].argmax()) for s in range(16)]
print(f"{'copy most common':17s} {'-':>6s}"
      f" {value_of(det(bc)):6.2f}")
