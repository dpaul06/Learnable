"""
P9.11 reference: every number of the lesson "RL for language models (bridge)" and of the toy widget (src/widgets/rl/lmKlToy.ts).
Pure Python floats (no NumPy), so the loops add numbers in the same order as the TypeScript and agree with it to ~1e-12.

The toy: vocabulary {ok, good, great, wow}; a response is two tokens; the reference policy is a hand-made table;
the policy is the reference plus one adjustable bias per position (8 numbers): pi(. | context, position t) = softmax(log pi_ref(. | context) + delta_t).
The reward model scores a response by the sum of token scores u (it over-rewards "wow"); the hand-made "true quality" is the sum of q.
Training: REINFORCE with a batch-mean baseline, per-token KL penalty (reward of token t = -beta log(pi/pi_ref), plus the reward
model score on the last token), no discounting, batch 32, step size 1.0. Random numbers: mulberry32, two draws per response.

Usage: python3 tests/data/P9.11-reference.py  (writes tests/data/P9.11-reference.json)
"""
import json
import math
import os

TOKENS = ["ok", "good", "great", "wow"]
REF0 = [0.40, 0.35, 0.20, 0.05]
REF1 = [[0.45, 0.35, 0.15, 0.05], [0.30, 0.40, 0.25, 0.05], [0.25, 0.35, 0.30, 0.10], [0.35, 0.30, 0.25, 0.10]]
U = [0.0, 1.0, 2.0, 2.5]    # reward-model score per token
Q = [0.0, 1.0, 2.0, -2.0]   # hand-made "true quality" per token
LR, BATCH, STEPS = 1.0, 32, 300
BETAS = [0.0, 0.1, 0.2, 0.5, 1.0, 2.0, 5.0]
SEEDS = list(range(1, 21))
M = 0xFFFFFFFF


class Mulberry32:
    def __init__(self, seed):
        self.a = seed & M

    def __call__(self):
        self.a = (self.a + 0x6D2B79F5) & M
        t = self.a
        t = ((t ^ (t >> 15)) * (t | 1)) & M
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & M)) & M
        return ((t ^ (t >> 14)) & M) / 4294967296.0


def softmax(l):
    m = max(l)
    e = [math.exp(x - m) for x in l]
    s = 0.0
    for x in e:
        s += x
    return [x / s for x in e]


LOG0 = [math.log(p) for p in REF0]
LOG1 = [[math.log(p) for p in row] for row in REF1]


def reward(a, b):
    return U[a] + U[b]


def truth(a, b):
    return Q[a] + Q[b]


def policy(d0, d1):
    p0 = softmax([LOG0[i] + d0[i] for i in range(4)])
    p1 = [softmax([LOG1[a][i] + d1[i] for i in range(4)]) for a in range(4)]
    return p0, p1


def joint(p0, p1):
    return [[p0[a] * p1[a][b] for b in range(4)] for a in range(4)]


J_REF = joint(REF0, REF1)


def metrics(P, beta):
    er = et = kl = h = 0.0
    for a in range(4):
        for b in range(4):
            p = P[a][b]
            er += p * reward(a, b)
            et += p * truth(a, b)
            if p > 0:
                kl += p * math.log(p / J_REF[a][b])
                h -= p * math.log(p)
    return {"reward": er, "truth": et, "kl": kl, "entropy": h, "ww": P[3][3], "objective": er - beta * kl}


def closed_form(beta):
    """pi*(y) proportional to pi_ref(y) exp(r(y)/beta)."""
    rmax = max(reward(a, b) for a in range(4) for b in range(4))
    w = [[J_REF[a][b] * math.exp((reward(a, b) - rmax) / beta) for b in range(4)] for a in range(4)]
    z = sum(sum(r) for r in w)
    return [[x / z for x in r] for r in w]


def sample(rng, p):
    u = rng()
    c = 0.0
    for i in range(3):
        c += p[i]
        if u < c:
            return i
    return 3


class Trainer:
    def __init__(self, beta, seed):
        self.beta = beta
        self.rng = Mulberry32(seed)
        self.d0 = [0.0] * 4
        self.d1 = [0.0] * 4
        self.step_no = 0

    def step(self):
        beta = self.beta
        p0, p1 = policy(self.d0, self.d1)
        S = []
        for _ in range(BATCH):
            a = sample(self.rng, p0)
            b = sample(self.rng, p1[a])
            S.append((a, b))
        G0, G1 = [], []
        for a, b in S:
            k0 = math.log(p0[a] / REF0[a])
            k1 = math.log(p1[a][b] / REF1[a][b])
            g1 = reward(a, b) - beta * k1
            G1.append(g1)
            G0.append(g1 - beta * k0)
        b0 = sum(G0) / BATCH
        b1 = sum(G1) / BATCH
        g0v = [0.0] * 4
        g1v = [0.0] * 4
        for (a, b), x0, x1 in zip(S, G0, G1):
            for i in range(4):
                g0v[i] += (x0 - b0) * ((1.0 if i == a else 0.0) - p0[i])
                g1v[i] += (x1 - b1) * ((1.0 if i == b else 0.0) - p1[a][i])
        for i in range(4):
            self.d0[i] += LR * g0v[i] / BATCH
            self.d1[i] += LR * g1v[i] / BATCH
        self.step_no += 1

    def metrics(self):
        p0, p1 = policy(self.d0, self.d1)
        return metrics(joint(p0, p1), self.beta)


def mean_se(xs):
    n = len(xs)
    m = sum(xs) / n
    sd = math.sqrt(sum((x - m) ** 2 for x in xs) / (n - 1))
    return {"mean": m, "se": sd / math.sqrt(n), "sd": sd}


def sigmoid(x):
    return 1.0 / (1.0 + math.exp(-x))


def main():
    out = {"tokens": TOKENS, "ref0": REF0, "ref1": REF1, "u": U, "q": Q, "lr": LR, "batch": BATCH, "steps": STEPS}
    out["reference_metrics"] = metrics(J_REF, 0.0)

    # closed form for each beta
    cf = {}
    for beta in BETAS[1:]:
        P = closed_form(beta)
        cf[str(beta)] = metrics(P, beta)
        z = sum(J_REF[a][b] * math.exp(reward(a, b) / beta) for a in range(4) for b in range(4))
        cf[str(beta)]["beta_log_z"] = beta * math.log(z)
        cf[str(beta)]["probs"] = P
    out["closed_form"] = cf

    # a check of the identity J(pi) = beta log Z - beta KL(pi || pi*) for the reference policy at beta = 1
    beta = 1.0
    P = closed_form(beta)
    z = sum(J_REF[a][b] * math.exp(reward(a, b) / beta) for a in range(4) for b in range(4))
    kl_star = sum(J_REF[a][b] * math.log(J_REF[a][b] / P[a][b]) for a in range(4) for b in range(4))
    out["identity_beta1"] = {
        "J_ref_policy": metrics(J_REF, 1.0)["objective"],
        "beta_log_z_minus_beta_kl": beta * math.log(z) - beta * kl_star,
        "KL_ref_to_star": kl_star,
    }

    # trajectories of one seed (seed 1), for tests of the TypeScript engine
    traj = {}
    for beta in BETAS:
        t = Trainer(beta, 1)
        rows = {}
        for k in range(1, STEPS + 1):
            t.step()
            if k in (1, 10, 100, 300):
                m = t.metrics()
                m["d0"] = list(t.d0)
                m["d1"] = list(t.d1)
                rows[str(k)] = m
        traj[str(beta)] = rows
    out["seed1"] = traj

    # twenty seeds, final metrics at STEPS
    agg = {}
    runs = {}
    for beta in BETAS:
        finals = []
        for s in SEEDS:
            t = Trainer(beta, s)
            for _ in range(STEPS):
                t.step()
            finals.append(t.metrics())
        runs[str(beta)] = finals
        agg[str(beta)] = {k: mean_se([f[k] for f in finals]) for k in finals[0]}
        agg[str(beta)]["seeds_with_ww_above_half"] = sum(1 for f in finals if f["ww"] > 0.5)
    out["seeds20"] = agg
    out["n_seeds"] = len(SEEDS)

    # text numbers
    L = {}
    # Bradley-Terry
    L["bt_diff1_prob"] = sigmoid(1.0)
    L["bt_diff1_loss"] = -math.log(sigmoid(1.0))
    L["bt_reversed_loss"] = -math.log(sigmoid(-1.0))
    L["bt_shift_same"] = sigmoid((2.0 + 7.0) - (1.0 + 7.0))
    # per-token KL reward example (policy now vs reference), beta 0.5, reward-model score 5.0 for wow wow
    k0 = math.log(0.20 / 0.05)
    k1 = math.log(0.30 / 0.10)
    L["ex_k0"] = k0
    L["ex_k1"] = k1
    L["ex_penalty_beta0.5"] = 0.5 * (k0 + k1)
    L["ex_total_beta0.5"] = 5.0 - 0.5 * (k0 + k1)
    L["ex_seq_ratio"] = (0.20 * 0.30) / (0.05 * 0.10)
    L["ex_seq_log_ratio"] = math.log((0.20 * 0.30) / (0.05 * 0.10))
    # entropy and KL to uniform for (0.5, 0.25, 0.25)
    p = [0.5, 0.25, 0.25]
    H = -sum(x * math.log(x) for x in p)
    klu = sum(x * math.log(x / (1 / 3)) for x in p)
    L["H_3"] = H
    L["ln3"] = math.log(3)
    L["kl_uniform_3"] = klu
    L["H_plus_kl"] = H + klu
    # closed form at beta = 1 for the first token alone (reference 0.40, 0.35, 0.20, 0.05, scores u)
    for beta in (1.0, 0.5):
        w = [REF0[i] * math.exp(U[i] / beta) for i in range(4)]
        z = sum(w)
        L["first_token_star_beta%s" % beta] = [x / z for x in w]
    # chance of seeing "wow wow" in one batch from the reference
    L["ww_ref"] = J_REF[3][3]
    L["ww_in_batch32"] = 1 - (1 - J_REF[3][3]) ** BATCH
    # max reward and where
    L["max_reward"] = max(reward(a, b) for a in range(4) for b in range(4))
    L["max_truth"] = max(truth(a, b) for a in range(4) for b in range(4))
    L["ww_reward"] = reward(3, 3)
    L["ww_truth"] = truth(3, 3)
    L["gg_reward"] = reward(2, 2)
    L["gg_truth"] = truth(2, 2)
    # soft-optimal policy over three actions Q = (2,1,0), uniform reference, alpha = beta = 1 (P9.9 style)
    qv = [2.0, 1.0, 0.0]
    w = [math.exp(x) for x in qv]
    z = sum(w)
    L["soft_policy_alpha1"] = [x / z for x in w]
    out["lesson"] = L

    # the output of the lesson's NumPy cell (same numbers, formatted the same way)
    lines = ["beta  reward    KL     J b*lnZ"]
    for beta in (5, 1, 0.5, 0.2):
        P = closed_form(beta)
        rw = sum(P[a][b] * reward(a, b) for a in range(4) for b in range(4))
        kk = sum(P[a][b] * math.log(P[a][b] / J_REF[a][b]) for a in range(4) for b in range(4))
        z = sum(J_REF[a][b] * math.exp(reward(a, b) / beta) for a in range(4) for b in range(4))
        lines.append(f"{beta:<5}{rw:7.2f}{kk:6.2f}" + f"{rw - beta * kk:6.2f}{beta * math.log(z):6.2f}")
    out["cell_output"] = "\n".join(lines)

    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "P9.11-reference.json")
    with open(path, "w") as f:
        json.dump(out, f, indent=1)

    def fm(x):
        return "%.3f" % x

    print("reference", {k: fm(v) for k, v in out["reference_metrics"].items()})
    for b in BETAS[1:]:
        print("closed form beta", b, {k: fm(v) for k, v in cf[str(b)].items() if k != "probs"})
    for b in BETAS:
        a = agg[str(b)]
        print("20 seeds beta", b, {k: (fm(v["mean"]) + " +- " + fm(v["se"])) for k, v in a.items() if isinstance(v, dict)}, "ww>0.5:", a["seeds_with_ww_above_half"])
    print("identity", out["identity_beta1"])
    print({k: v for k, v in L.items()})


if __name__ == "__main__":
    main()
