#!/usr/bin/env python3
"""Lesson P9.5 (Deep Q-Networks): every number and recorded episode on the page.

Trains DQN on "Catch" (a 6 x 5 screen; a ball falls one row per step; the paddle
on the bottom row moves left / stays / right; +1 if it is under the ball when the
ball reaches the bottom row, -1 otherwise). Writes

  src/widgets/rl/data/catch-dqn.json   (seed 0 run: learning curve + replays at stages)
  tests/data/P9.5-reference.json       (ablation over seeds, Q overestimation, game facts)

Run from the repository root:  python3 scripts/p9-5-catch-dqn.py
CPU only, about 5 minutes with 6 processes.  Seeded: the output is reproducible
on the same PyTorch version (2.9.1 here).
"""
import json, os, sys, time
import multiprocessing as mp
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F

torch.set_num_threads(1)
H, W = 6, 5            # screen: 6 rows, 5 columns
GAMMA = 0.9
EPISODES = 1000
EVAL_EVERY = 25
CAP = 2000             # replay capacity (transitions)
BATCH = 32
START = 250            # transitions collected before learning starts
EPS_STEPS = 2500       # epsilon: 1 -> 0.1 linearly over the first 2500 steps
EPS_END = 0.1
C = 200                # target network copy every C updates (steps)
STAGES = [0, 100, 150, 200, 1000]   # snapshots shown on the page
SHOW_STARTS = [(0, 4), (4, 0), (2, 2), (1, 3), (3, 1)]  # (ball column, paddle column)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


# ---------------------------------------------------------------- the game
def obs(ball_r, ball_c, pad):
    x = np.zeros((H, W), np.float32)
    x[ball_r, ball_c] = 1
    x[H - 1, pad] = 1
    return x.reshape(-1)


def step_env(ball_r, ball_c, pad, a):
    """a: 0 left, 1 stay, 2 right. Returns new ball row, paddle, reward, done."""
    pad = min(W - 1, max(0, pad + a - 1))
    ball_r += 1
    done = ball_r == H - 1
    r = (1.0 if ball_c == pad else -1.0) if done else 0.0
    return ball_r, pad, r, done


def make_net():
    return nn.Sequential(nn.Linear(H * W, 64), nn.ReLU(), nn.Linear(64, 64), nn.ReLU(), nn.Linear(64, 3))


ALL_STARTS = [(b, p) for b in range(W) for p in range(W)]


def play_greedy(q, ball, pad):
    """Greedy episode; returns list of steps and the return."""
    steps, br, tot = [], 0, 0.0
    done = False
    while not done:
        with torch.no_grad():
            qv = q(torch.tensor(obs(br, ball, pad))).numpy()
        a = int(qv.argmax())
        nbr, npad, r, done = step_env(br, ball, pad, a)
        steps.append({"row": br, "pad": pad, "q": [round(float(v), 2) for v in qv], "a": a, "r": r})
        br, pad, tot = nbr, npad, tot + r
    return steps, tot


def evaluate(q):
    """Mean greedy return over all 25 (ball column, paddle column) starts."""
    return sum(play_greedy(q, b, p)[1] for b, p in ALL_STARTS) / 25


def mean_max_q_start(q):
    x = torch.tensor(np.array([obs(0, b, p) for b, p in ALL_STARTS]))
    with torch.no_grad():
        return float(q(x).max(1).values.mean())


# ---------------------------------------------------------------- training
def run(cfg):
    """cfg: dict(seed, mode, lr, double, snapshots). mode in naive, replay, target,
    recent32, dqn. Returns curve (score every EVAL_EVERY episodes), mean max Q at the
    start screens, and optional network snapshots."""
    seed, mode, lr = cfg["seed"], cfg["mode"], cfg["lr"]
    double = cfg.get("double", False)
    rng = np.random.default_rng(seed)
    torch.manual_seed(seed)
    q, qt = make_net(), make_net()
    qt.load_state_dict(q.state_dict())
    opt = torch.optim.Adam(q.parameters(), lr=lr)
    use_target = mode in ("target", "dqn")
    S = np.zeros((CAP, H * W), np.float32); S2 = np.zeros_like(S)
    A = np.zeros(CAP, np.int64); R = np.zeros(CAP, np.float32); D = np.zeros(CAP, np.float32)
    n = 0          # transitions stored in total
    step = 0
    curve, qcurve, snaps = [evaluate(q)], [mean_max_q_start(q)], {}
    if 0 in cfg.get("snapshots", []):
        snaps[0] = [p.detach().clone() for p in q.parameters()]
    for ep in range(1, EPISODES + 1):
        ball, pad, br = int(rng.integers(W)), int(rng.integers(W)), 0
        done = False
        while not done:
            o = obs(br, ball, pad)
            eps = max(EPS_END, 1 - (1 - EPS_END) * step / EPS_STEPS)
            if rng.random() < eps:
                a = int(rng.integers(3))
            else:
                with torch.no_grad():
                    a = int(q(torch.tensor(o)).argmax())
            nbr, npad, r, done = step_env(br, ball, pad, a)
            i = n % CAP
            S[i], A[i], R[i], S2[i], D[i] = o, a, r, obs(nbr, ball, npad), float(done)
            n += 1; step += 1
            br, pad = nbr, npad
            size = min(n, CAP)
            if mode in ("replay", "dqn"):
                idx = rng.integers(0, size, BATCH) if n >= START else None
            elif mode == "recent32":
                idx = np.array([(n - 1 - k) % CAP for k in range(min(BATCH, n))]) if n >= START else None
            else:  # naive, target: the newest transition only
                idx = np.array([i])
            if idx is not None:
                s, s2 = torch.tensor(S[idx]), torch.tensor(S2[idx])
                a_, r_, d_ = torch.tensor(A[idx]), torch.tensor(R[idx]), torch.tensor(D[idx])
                with torch.no_grad():
                    net = qt if use_target else q
                    if double:
                        nxt = net(s2).gather(1, q(s2).argmax(1, keepdim=True))[:, 0]
                    else:
                        nxt = net(s2).max(1).values
                    y = r_ + GAMMA * (1 - d_) * nxt
                pred = q(s).gather(1, a_[:, None])[:, 0]
                loss = F.smooth_l1_loss(pred, y)     # Huber loss: gradient clipped to [-1, 1]
                opt.zero_grad(); loss.backward(); opt.step()
            if use_target and step % C == 0:
                qt.load_state_dict(q.state_dict())
        if ep % EVAL_EVERY == 0:
            curve.append(evaluate(q)); qcurve.append(mean_max_q_start(q))
        if ep in cfg.get("snapshots", []):
            snaps[ep] = [p.detach().clone() for p in q.parameters()]
    return {"cfg": {k: v for k, v in cfg.items() if k != "snapshots"}, "curve": curve, "qcurve": qcurve,
            "snaps": snaps, "steps": step}


def load(params):
    q = make_net()
    with torch.no_grad():
        for p, v in zip(q.parameters(), params):
            p.copy_(v)
    return q


def main():
    t0 = time.time()
    # 1. the run shown on the page: DQN (replay + target network), seed 0, Adam step size 0.001
    main_run = run({"seed": 0, "mode": "dqn", "lr": 1e-3, "snapshots": STAGES})
    xs = [EVAL_EVERY * k for k in range(len(main_run["curve"]))]
    stages = []
    for ep in STAGES:
        q = load(main_run["snaps"][ep])
        steps_done = ep * (H - 1)
        eps = max(EPS_END, 1 - (1 - EPS_END) * steps_done / EPS_STEPS)
        eps_list = []
        for b, p in SHOW_STARTS:
            st, tot = play_greedy(q, b, p)
            eps_list.append({"ball": b, "pad": p, "ret": tot, "steps": st})
        stages.append({"episode": ep, "score": round(evaluate(q), 4), "meanMaxQ": round(mean_max_q_start(q), 3),
                       "epsilon": round(eps, 3), "episodes": eps_list})
    out = {"game": {"H": H, "W": W, "gamma": GAMMA, "starts": 25, "trueStartValue": round(GAMMA ** (H - 2), 4)},
           "hyper": {"episodes": EPISODES, "capacity": CAP, "batch": BATCH, "replayStart": START,
                     "epsilonSteps": EPS_STEPS, "epsilonEnd": EPS_END, "targetEvery": C, "lr": 1e-3, "optimizer": "Adam"},
           "curve": {"x": xs, "score": [round(v, 4) for v in main_run["curve"]],
                     "meanMaxQ": [round(v, 4) for v in main_run["qcurve"]]},
           "stages": stages}
    path = os.path.join(ROOT, "src/widgets/rl/data/catch-dqn.json")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w") as f:
        json.dump(out, f, separators=(",", ":"))
    print("wrote", path, os.path.getsize(path), "bytes", round(time.time() - t0), "s")
    for s in stages:
        print("stage", s["episode"], "score", s["score"], "mean max Q", s["meanMaxQ"], "eps", s["epsilon"],
              "returns", [e["ret"] for e in s["episodes"]])

    # 2. ablation over seeds
    modes = ["naive", "replay", "target", "recent32", "dqn"]
    jobs = [{"seed": s, "mode": m, "lr": lr} for lr in (1e-3, 1e-2) for m in modes for s in range(10)]
    jobs += [{"seed": s, "mode": "dqn", "lr": 1e-3, "double": True} for s in range(10)]
    with mp.get_context("spawn").Pool(6) as pool:
        res = pool.map(run, jobs)
    summ = {}
    for r in res:
        c = r["cfg"]
        key = f'{c["mode"]}{"+double" if c.get("double") else ""}@lr={c["lr"]}'
        summ.setdefault(key, []).append(r)
    ref = {"true_start_value": round(GAMMA ** (H - 2), 4), "x": xs, "configs": {}}
    for key, rs in summ.items():
        sc = np.array([r["curve"] for r in rs]); qc = np.array([r["qcurve"] for r in rs])
        at = lambda ep: xs.index(ep)
        ref["configs"][key] = {
            "mean_score": {str(ep): round(float(sc[:, at(ep)].mean()), 3) for ep in (100, 200, 300, 500, 1000)},
            "seeds_ge_0.9": {str(ep): int((sc[:, at(ep)] >= 0.9).sum()) for ep in (200, 300, 500, 1000)},
            "worst_score_after_500": round(float(sc[:, at(500):].min()), 3),
            "min_final": round(float(sc[:, -1].min()), 3),
            "mean_max_q_start_final": round(float(qc[:, -1].mean()), 3),
            "max_q_start_after_300": round(float(qc[:, at(300):].max()), 3),
            "per_seed_final": [round(float(v), 2) for v in sc[:, -1]],
            "per_seed_q_final": [round(float(v), 3) for v in qc[:, -1]],
        }
    path2 = os.path.join(ROOT, "tests/data/P9.5-reference.json")
    with open(path2, "w") as f:
        json.dump(ref, f, indent=1)
    print("wrote", path2, round(time.time() - t0), "s")
    for key, v in ref["configs"].items():
        print(key, "mean", v["mean_score"], "ge0.9", v["seeds_ge_0.9"], "worst>500", v["worst_score_after_500"],
              "Qfinal", v["mean_max_q_start_final"])


if __name__ == "__main__":
    main()
