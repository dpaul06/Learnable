"""P9.9 reference values for the continuous-control lesson, written with plain Python and NumPy (not with the TypeScript).

Run from the repository root:  python3 tests/data/P9.9-reference.py   (writes tests/data/P9.9-reference.json)
tests/P9.9.spec.ts compares src/widgets/rl/continuousLandscape.ts with it, and the lesson's numbers are quoted from it.
It holds: the action-count arithmetic, the one-step deterministic-policy-gradient example, the landscape of the widget
(true Q, two critics with hand-placed errors, their minimum) with actor trajectories, the maximum-entropy bandit numbers,
the soft backup, the tanh log-probability correction, the entropy target, and the code cell CELL (its output is stored and shown).
"""
import io
import json
import math
import contextlib
import numpy as np


def g(a, m, s):
    return np.exp(-((a - m) ** 2) / (2 * s * s))


# ---- widget landscape (must equal src/widgets/rl/continuousLandscape.ts) --------------------------------------
def q_true(a):
    return 1.0 * g(a, -0.55, 0.25) + 0.7 * g(a, 0.5, 0.25)


def q1(a):
    return q_true(a) + 0.9 * g(a, 0.8, 0.12) + 0.08 * np.sin(4 * a + 1)


def q2(a):
    return q_true(a) + 0.9 * g(a, -0.1, 0.12) + 0.08 * np.sin(4 * a + 4)


def q_min(a):
    return np.minimum(q1(a), q2(a))


FUNCS = {"exact": q_true, "single": q1, "twin": q_min}
H_FD = 1e-4


def grad(f, a):
    return (f(a + H_FD) - f(a - H_FD)) / (2 * H_FD)


def climb(mode, a0, eta, steps):
    f = FUNCS[mode]
    a = a0
    path = [a]
    for _ in range(steps):
        a = min(1.0, max(-1.0, a + eta * grad(f, a)))
        path.append(a)
    return path


def landscape_report():
    out = {}
    grid = np.linspace(-1, 1, 20001)
    out["true_argmax"] = float(grid[np.argmax(q_true(grid))])
    out["true_max"] = float(q_true(grid).max())
    out["single_argmax"] = float(grid[np.argmax(q1(grid))])
    out["single_max"] = float(q1(grid).max())
    out["twin_argmax"] = float(grid[np.argmax(q_min(grid))])
    out["twin_max"] = float(q_min(grid).max())
    runs = {}
    for name, (mode, a0, eta, steps) in {
        "exact_from_0.4": ("exact", 0.4, 0.02, 60),
        "single_from_0.4": ("single", 0.4, 0.02, 60),
        "twin_from_0.4": ("twin", 0.4, 0.02, 60),
        "exact_from_-0.2": ("exact", -0.2, 0.02, 60),
        "single_from_-0.2": ("single", -0.2, 0.02, 60),
        "twin_from_-0.2": ("twin", -0.2, 0.02, 60),
        "single_from_0.4_eta0.2": ("single", 0.4, 0.2, 60),
        "exact_from_0.4_eta0.2": ("exact", 0.4, 0.2, 60),
    }.items():
        p = climb(mode, a0, eta, steps)
        a = p[-1]
        runs[name] = {
            "mode": mode, "a0": a0, "eta": eta, "steps": steps,
            "final": float(a), "first3": [float(x) for x in p[:4]],
            "critic_value": float(FUNCS[mode](a)), "true_value": float(q_true(a)),
        }
    out["runs"] = runs
    out["sample_points"] = {str(a): {"true": float(q_true(a)), "q1": float(q1(a)), "q2": float(q2(a)), "min": float(q_min(a)),
                                      "grad_q1": float(grad(q1, a))} for a in (-0.5, 0.0, 0.5, 0.8)}
    return out


# ---- text numbers ----------------------------------------------------------------------------------------------
def text_numbers():
    t = {}
    t["actions_6x10"] = 10 ** 6
    t["actions_6x20"] = 20 ** 6
    t["actions_7x10"] = 10 ** 7
    # DPG chain rule: Q(s,a) = -(a-0.6)^2, mu = theta*s, s = 2, theta = 0.1, eta = 0.1
    s, th, eta = 2.0, 0.1, 0.1
    a = th * s
    dq = -2 * (a - 0.6)
    dth = dq * s
    th2 = th + eta * dth
    t["dpg"] = {"a": a, "dQ_da": dq, "dmu_dtheta": s, "grad_theta": dth, "theta_new": th2, "a_new": th2 * s,
                "Q_before": -(a - 0.6) ** 2, "Q_after": -(th2 * s - 0.6) ** 2}
    # soft Bellman for DDPG/TD3 target example
    r, gamma = 0.5, 0.9
    q1p, q2p = 5.2, 4.7
    t["td3_target"] = {"min": min(q1p, q2p), "y_min": r + gamma * min(q1p, q2p), "y_q1": r + gamma * q1p}
    # target smoothing
    mu_p, eps_raw, c = 0.30, 0.71, 0.5
    eps = max(-c, min(c, eps_raw))
    t["smoothing"] = {"mu_prime": mu_p, "eps_raw": eps_raw, "eps_clipped": eps, "a_tilde": mu_p + eps}
    # Maximum-entropy bandit: Q = (2, 1, 0), policy (0.5, 0.25, 0.25)
    Q = np.array([2.0, 1.0, 0.0])
    pi = np.array([0.5, 0.25, 0.25])
    H = float(-(pi * np.log(pi)).sum())
    t["bandit"] = {"V_hard": float(pi @ Q), "H_nats": H}
    for al in (0.1, 0.2, 1.0, 10.0):
        t["bandit"][f"V_soft_alpha{al}_given_pi"] = float(pi @ Q + al * H)
        z = np.exp(Q / al - (Q / al).max())
        p = z / z.sum()
        V = al * (np.log(z.sum()) + (Q / al).max())
        Hp = float(-(p * np.log(p)).sum())
        t["bandit"][f"opt_alpha{al}"] = {"pi": [float(x) for x in p], "V": float(V), "H": Hp, "check_V": float(p @ Q + al * Hp)}
    # two equal Q: both kept
    t["two_equal"] = {"alpha1_pi": [float(x) for x in np.exp([1, 1, 0]) / np.exp([1, 1, 0]).sum()]}
    # soft backup: r = 0.5, gamma 0.9, Q'(s',a') = 2.0, density pi(a'|s') = 0.25 (log = -1.386), alpha = 0.2
    al = 0.2
    y = 0.5 + 0.9 * (2.0 - al * math.log(0.25))
    t["soft_backup"] = {"logpi": math.log(0.25), "y": y, "y_hard": 0.5 + 0.9 * 2.0}
    # tanh correction: mu = 0.3, sigma = 0.5, eps = 0.8 -> u = 0.7
    mu, sg, e = 0.3, 0.5, 0.8
    u = mu + sg * e
    a = math.tanh(u)
    logmu = -0.5 * math.log(2 * math.pi) - math.log(sg) - 0.5 * e * e
    corr = math.log(1 - a * a)
    t["tanh"] = {"u": u, "a": a, "log_mu_u": logmu, "log_1_minus_tanh2": corr, "log_pi_a": logmu - corr,
                 "one_minus_tanh2": 1 - a * a}
    # two dims: u2 = -1.0 -> correction adds
    u2 = -1.0
    t["tanh"]["u2_term"] = math.log(1 - math.tanh(u2) ** 2)
    # entropy of a Gaussian: 0.5 ln(2 pi e sigma^2)
    t["gauss_entropy"] = {"sigma1": 0.5 * math.log(2 * math.pi * math.e),
                          "sigma0.2": 0.5 * math.log(2 * math.pi * math.e * 0.04),
                          "sigma_for_minus1": math.exp(-1 - 0.5 * math.log(2 * math.pi * math.e))}
    # temperature update direction: J(alpha) = alpha (H - Hbar); dJ/dalpha = H - Hbar
    t["alpha_grad"] = {"H": 0.5, "Hbar": -1.0, "dJ_dalpha": 1.5, "H2": -2.0, "dJ_dalpha2": -1.0}
    # numbers of the lesson text, quiz and exercises
    se = lambda al, lp: 0.5 + 0.9 * (2 - al * lp)
    t["lesson"] = {
        "td3_min": 1 + 0.5 * min(3.0, 2.6), "td3_max": 1 + 0.5 * 3.0, "td3_mean": 1 + 0.5 * 2.8, "td3_nodisc": 1 + 2.6,
        "V_star_alpha0.5": 0.5 * math.log(math.exp(4) + math.exp(2) + 1),
        "ex1_soft_value": 1.25 + 0.5 * H,
        "backup_pi0.25": se(0.2, math.log(0.25)), "backup_pi0.5": se(0.2, math.log(0.5)), "backup_density4": se(0.2, math.log(4)),
        "quiz_chain": 0.1 * 0.4 * (-1.5), "ex3_grad": -3 - (-1),
    }
    return t


# ---- the code cell ---------------------------------------------------------------------------------------------
CELL = r'''import numpy as np

def bump(a, m):
    z = (a - m) ** 2 / 0.125
    return np.exp(-z)

def reward(a):
    # true value of each action
    lo = bump(a, -0.5)
    hi = 0.7 * bump(a, 0.5)
    return lo + hi

grid = np.linspace(-1, 1, 201)
centres = np.linspace(-1, 1, 15)
width = 2 * 0.12 ** 2

def feats(a):
    d = np.atleast_1d(a)[:, None]
    d = (d - centres) ** 2
    return np.exp(-d / width)

def fit(a, r):
    X = feats(a)
    A = X.T @ X + 0.01 * np.eye(15)
    return np.linalg.solve(A, X.T @ r)

def actor(ws):
    # best action of the min critic
    q = [feats(grid) @ w for w in ws]
    best = np.argmax(np.min(q, 0))
    return grid[best]

def one_seed(seed):
    rng = np.random.default_rng(seed)
    a = rng.uniform(-1, 1, 40)
    noise = rng.normal(0, 0.3, 40)
    r = reward(a) + noise
    i = rng.permutation(40)
    w1 = fit(a[i[:20]], r[i[:20]])
    w2 = fit(a[i[20:]], r[i[20:]])
    a1 = actor([w1])
    q1 = (feats(a1) @ w1)[0]
    q2 = (feats(a1) @ w2)[0]
    t1 = reward(a1)
    a2 = actor([w1, w2])
    m2 = min((feats(a2) @ w)[0]
             for w in (w1, w2))
    return (q1 - t1, min(q1, q2) - t1,
            t1, reward(a2),
            m2 - reward(a2))

n = 300
rows = np.array([one_seed(s)
                 for s in range(n)])

S = "{:+.3f}"

def show(name, k, f="{:.3f}"):
    x = rows[:, k]
    se = x.std(ddof=1) / np.sqrt(n)
    print(name, f.format(x.mean()),
          "+-", f"{se:.3f}")

print("300 seeds, 40 samples each")
print("estimate minus true value:")
show("critic 1, own best :", 0, S)
show("min, critic 1's best:", 1, S)
show("min, min's own best :", 4, S)
print("true value of the action")
show("best of critic 1:", 2)
show("best of the min :", 3)
print("best possible: 1.000")
'''


def run_cell():
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        exec(CELL, {"__name__": "cell"})
    return buf.getvalue()


if __name__ == "__main__":
    out = {"landscape": landscape_report(), "text": text_numbers()}
    cell_out = run_cell()
    out["cell"] = {"code": CELL, "output": cell_out}
    json.dump(out, open("tests/data/P9.9-reference.json", "w"), indent=1)
    print(cell_out)
    print(json.dumps(out["landscape"], indent=1)[:3500])
    print(json.dumps(out["text"], indent=1))
