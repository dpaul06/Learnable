#!/usr/bin/env python3
"""Builds notebooks/P9.5-deep-q-networks.ipynb and runs every code cell locally, keeping the real outputs.

Run from the repository root:  python3 scripts/p9-5-build-notebook.py
(CPU only, about 3 minutes. No Jupyter needed: the cells are executed with exec() in one namespace, stdout and
Matplotlib figures are stored as notebook outputs.)  The training code is the same as in scripts/p9-5-catch-dqn.py,
so the seed-0 run printed here has the numbers of the lesson page.
"""
import base64, contextlib, io, json, os, sys, time
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "notebooks", "P9.5-deep-q-networks.ipynb")
cells = []


def md(text):
    cells.append(("markdown", text.strip("\n")))


def code(text):
    cells.append(("code", text.strip("\n")))


md(r"""
# P9.5: Deep Q-Networks

Notebook for the lesson [Deep Q-Networks](https://learnable.d4dummies.com/rl/deep-q-networks/) on Learnable. It trains a small deep Q-network on **Catch**, a game with a 6 by 5 pixel screen, in PyTorch. No paid service, no GPU and no Gymnasium are needed: the game is written here in a few lines, and the whole notebook takes a few minutes on a CPU.

The game: a ball falls one row per step from the top of the screen. A one-cell paddle on the bottom row can move left, stay or move right. When the ball reaches the bottom row the game ends with reward $+1$ if the paddle is under it and $-1$ otherwise. A game is 5 steps. The network sees only the 30 pixels (ball and paddle as 1s) and the reward.

You will: play the game, build the Q-network and the replay buffer, train with replay and a target network, then switch each trick off to see what it does, and try Double DQN.
""")

code(r"""
import time, random
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F
import matplotlib.pyplot as plt

torch.set_num_threads(1)
print("torch", torch.__version__)
""")

md(r"""
## 1. The game

`obs` draws the screen as 30 numbers. `step_env` moves the paddle (action 0 = left, 1 = stay, 2 = right), drops the ball one row and pays the reward when the ball reaches the bottom row. Catch is deterministic: the whole game is set by the start column of the ball and of the paddle, so there are only $5 \times 5 = 25$ possible games.
""")

code(r"""
H, W = 6, 5            # screen: 6 rows, 5 columns
GAMMA = 0.9

def obs(ball_r, ball_c, pad):
    x = np.zeros((H, W), np.float32)
    x[ball_r, ball_c] = 1
    x[H - 1, pad] = 1
    return x.reshape(-1)

def step_env(ball_r, ball_c, pad, a):
    pad = min(W - 1, max(0, pad + a - 1))
    ball_r += 1
    done = ball_r == H - 1
    r = (1.0 if ball_c == pad else -1.0) if done else 0.0
    return ball_r, pad, r, done

def show(ball_r, ball_c, pad):
    rows = [["."] * W for _ in range(H)]
    rows[ball_r][ball_c] = "o"
    rows[H - 1][pad] = "#" if ball_r < H - 1 or ball_c != pad else "@"
    return ["".join(r) for r in rows]

# one game with random moves
rng0 = random.Random(1)
ball_c, pad, ball_r, done = 3, 0, 0, False
while not done:
    a = rng0.randrange(3)
    print("\n".join(show(ball_r, ball_c, pad)))
    print("action:", ["left", "stay", "right"][a], "\n")
    ball_r, pad, r, done = step_env(ball_r, ball_c, pad, a)
print("final reward:", r)
""")

md(r"""
## 2. The Q-network and the replay buffer

The network takes the 30 pixels and outputs **three numbers**, one $Q(s,a)$ per action, so one forward pass gives every action value. The replay buffer stores transitions $(s, a, r, s', \text{done})$ in a ring of fixed size (the oldest are overwritten) and returns a uniformly random minibatch.
""")

code(r"""
def make_net():
    return nn.Sequential(nn.Linear(H * W, 64), nn.ReLU(),
                         nn.Linear(64, 64), nn.ReLU(),
                         nn.Linear(64, 3))

net = make_net()
print(net)
print("parameters:", sum(p.numel() for p in net.parameters()))
print("Q(s, .) of an empty screen:", net(torch.zeros(H * W)).detach().numpy().round(3))
""")

md(r"""
## 3. Training: the DQN update

`train` is the full algorithm. The `mode` switches the two tricks (and two controls) on and off:

- `"dqn"`: replay buffer **and** target network (the real thing),
- `"replay"`: replay, no target network (targets come from the online network),
- `"target"`: target network, no replay (train on the newest transition only),
- `"naive"`: neither,
- `"recent32"`: no randomness, train on the 32 newest transitions (same batch size as replay, but the samples are neighbours).

The loss is the Huber loss, whose gradient is the error clipped to $[-1,1]$. `torch.no_grad()` around the target is what makes it a *semi*-gradient: the target is a constant.
""")

code(r"""
CAP, BATCH, START = 2000, 32, 250       # buffer size, minibatch, transitions before learning starts
EPS_STEPS, EPS_END = 2500, 0.1          # epsilon: 1 -> 0.1 linearly over 2500 steps
C = 200                                 # copy the target network every C steps
ALL_STARTS = [(b, p) for b in range(W) for p in range(W)]

def q_values(q, ball_r, ball_c, pad):
    with torch.no_grad():
        return q(torch.tensor(obs(ball_r, ball_c, pad))).numpy()

def evaluate(q):
    # greedy play from all 25 starts; mean return
    total = 0.0
    for b, p in ALL_STARTS:
        ball_r, pad, done = 0, p, False
        while not done:
            a = int(q_values(q, ball_r, b, pad).argmax())
            ball_r, pad, r, done = step_env(ball_r, b, pad, a)
        total += r
    return total / 25

def mean_max_q_start(q):
    x = torch.tensor(np.array([obs(0, b, p) for b, p in ALL_STARTS]))
    with torch.no_grad():
        return float(q(x).max(1).values.mean())

def train(mode="dqn", seed=0, lr=1e-3, episodes=1000, double=False, log=25):
    rng = np.random.default_rng(seed)
    torch.manual_seed(seed)
    q, q_target = make_net(), make_net()
    q_target.load_state_dict(q.state_dict())
    opt = torch.optim.Adam(q.parameters(), lr=lr)
    use_target = mode in ("target", "dqn")
    S = np.zeros((CAP, H * W), np.float32); S2 = np.zeros_like(S)
    A = np.zeros(CAP, np.int64); R = np.zeros(CAP, np.float32); D = np.zeros(CAP, np.float32)
    n = step = 0
    curve, qcurve = [evaluate(q)], [mean_max_q_start(q)]
    for ep in range(1, episodes + 1):
        ball_c, pad, ball_r = int(rng.integers(W)), int(rng.integers(W)), 0
        done = False
        while not done:
            o = obs(ball_r, ball_c, pad)
            eps = max(EPS_END, 1 - (1 - EPS_END) * step / EPS_STEPS)
            if rng.random() < eps:
                a = int(rng.integers(3))                    # explore
            else:
                a = int(q_values(q, ball_r, ball_c, pad).argmax())
            ball_r2, pad2, r, done = step_env(ball_r, ball_c, pad, a)
            i = n % CAP                                     # store the transition
            S[i], A[i], R[i], S2[i], D[i] = o, a, r, obs(ball_r2, ball_c, pad2), float(done)
            n += 1; step += 1
            ball_r, pad = ball_r2, pad2
            size = min(n, CAP)
            if mode in ("replay", "dqn"):
                idx = rng.integers(0, size, BATCH) if n >= START else None
            elif mode == "recent32":
                idx = np.array([(n - 1 - k) % CAP for k in range(min(BATCH, n))]) if n >= START else None
            else:                                           # naive, target: newest transition
                idx = np.array([i])
            if idx is not None:
                s, s2 = torch.tensor(S[idx]), torch.tensor(S2[idx])
                a_, r_, d_ = torch.tensor(A[idx]), torch.tensor(R[idx]), torch.tensor(D[idx])
                with torch.no_grad():                       # the target is a constant
                    net_y = q_target if use_target else q
                    if double:                              # Double DQN: online net picks, target net scores
                        nxt = net_y(s2).gather(1, q(s2).argmax(1, keepdim=True))[:, 0]
                    else:
                        nxt = net_y(s2).max(1).values
                    y = r_ + GAMMA * (1 - d_) * nxt         # (1 - done): no bootstrap at the end
                pred = q(s).gather(1, a_[:, None])[:, 0]    # Q(s, a; w)
                loss = F.smooth_l1_loss(pred, y)            # Huber loss
                opt.zero_grad(); loss.backward(); opt.step()
            if use_target and step % C == 0:
                q_target.load_state_dict(q.state_dict())
        if ep % log == 0:
            curve.append(evaluate(q)); qcurve.append(mean_max_q_start(q))
    return q, curve, qcurve
""")

md(r"""
## 4. Train the real DQN

Seed 0, replay buffer and target network, Adam with step size 0.001, 1000 games (5000 steps). The score is the mean return of **greedy** play over the 25 possible games, from $-1$ (always missing) to $+1$ (always catching). The page of the lesson shows this run.
""")

code(r"""
t0 = time.time()
q_main, curve, qcurve = train("dqn", seed=0)
print(f"{time.time() - t0:.0f} s")
for ep in (0, 100, 150, 200, 300, 500, 1000):
    k = ep // 25
    print(f"ep {ep:4d}  score {curve[k]:5.2f}  Q {qcurve[k]:.3f}")
""")

code(r"""
xs = [25 * k for k in range(len(curve))]
fig, ax = plt.subplots(1, 2, figsize=(9, 3.2))
ax[0].plot(xs, curve, color="tab:blue")
ax[0].set_xlabel("training episodes"); ax[0].set_ylabel("greedy score"); ax[0].set_ylim(-1.05, 1.05)
ax[0].set_title("Score (25 starts)")
ax[1].plot(xs, qcurve, color="tab:blue", label="mean of max Q at the start screens")
ax[1].axhline(GAMMA ** 4, color="gray", ls="--", label="true value 0.9^4 = 0.656")
ax[1].set_xlabel("training episodes"); ax[1].legend(fontsize=8)
ax[1].set_title("Predicted value at the start")
plt.tight_layout(); plt.show()
""")

md(r"""
Two things to notice. The score reaches 1 long before the predicted values are right: to choose well, the network only needs the right *ranking* of the three actions, not accurate values. And the predicted value ends slightly above the true value $0.9^4 = 0.656$.

## 5. Watch the trained network play

Each step prints the screen, the three Q values and the action with the largest one. Here the ball starts on the far left and the paddle on the far right: the paddle needs four of the five moves.
""")

code(r"""
def watch(q, ball_c, pad):
    ball_r, done = 0, False
    while not done:
        qv = q_values(q, ball_r, ball_c, pad)
        a = int(qv.argmax())
        print("\n".join(show(ball_r, ball_c, pad)))
        print("Q (left, stay, right):", qv.round(2), "->", ["left", "stay", "right"][a], "\n")
        ball_r, pad, r, done = step_env(ball_r, ball_c, pad, a)
    print("reward:", r)

watch(q_main, 0, 4)
""")

md(r"""
## 6. What do the two tricks do?

Now the controls. Adam with step size 0.01 (larger than before, so the instability shows up sooner), 300 games, 3 seeds per setting. The lesson page uses 10 seeds and gets: naive $-0.48$, replay only $1.00$, target only $-0.30$, 32 newest transitions $-0.22$, replay and target $1.00$ (mean greedy score after 300 games). With only 3 seeds your numbers will differ a little.
""")

code(r"""
t0 = time.time()
for mode in ["naive", "replay", "target", "recent32", "dqn"]:
    scores = [train(mode, seed=s, lr=1e-2, episodes=300)[1][-1] for s in range(3)]
    print(f"{mode:9s} scores per seed {np.round(scores, 2)}  mean {np.mean(scores):5.2f}")
print(f"{time.time() - t0:.0f} s")
""")

md(r"""
## 7. Double DQN

The only change is the target: the online network *chooses* the best next action and the target network *scores* it. Catch has a known answer to compare with: with $\gamma = 0.9$ and the ball catchable from every start, the true value at the first screen is $0.9^4 = 0.6561$. The table shows the mean over the 25 start screens of $\max_a Q$ after 1000 games, 3 seeds.
""")

code(r"""
t0 = time.time()
for double in (False, True):
    qs = [train("dqn", seed=s, double=double)[2][-1] for s in range(3)]
    print("Double DQN" if double else "DQN       ", np.round(qs, 3), "mean", round(float(np.mean(qs)), 3))
print("true value", round(GAMMA ** 4, 4))
print(f"{time.time() - t0:.0f} s")
""")

md(r"""
## Things to try

- Set `C` to 1, 20 or 2000 and rerun section 4: how does the target-copy period change speed and stability?
- Make the buffer small (`CAP = 100`): what happens to the score, and why?
- Change `GAMMA` to 0.99 and compare the predicted values with the true ones.
- Make the game harder: a bigger `H` or `W`, or reward only $+1$ for catching (no $-1$).
- Remove `(1 - d_)` from the target and see what the network learns for the last step of a game.
""")


# ---------------------------------------------------------------- build and run
def run():
    ns = {}
    nb_cells, count = [], 0
    for kind, src in cells:
        lines = src.split("\n")
        source = [l + "\n" for l in lines[:-1]] + [lines[-1]]
        if kind == "markdown":
            nb_cells.append({"cell_type": "markdown", "metadata": {}, "source": source})
            continue
        count += 1
        buf = io.StringIO()
        t0 = time.time()
        with contextlib.redirect_stdout(buf):
            exec(compile(src, f"<cell {count}>", "exec"), ns)
        outputs = []
        text = buf.getvalue()
        if text:
            tl = text.split("\n")
            outputs.append({"output_type": "stream", "name": "stdout",
                            "text": [l + "\n" for l in tl[:-1]] + ([tl[-1]] if tl[-1] else [])})
        for num in plt.get_fignums():
            fig = plt.figure(num)
            b = io.BytesIO()
            fig.savefig(b, format="png", dpi=90)
            outputs.append({"output_type": "display_data", "metadata": {},
                            "data": {"image/png": base64.b64encode(b.getvalue()).decode(), "text/plain": ["<Figure>"]}})
            plt.close(fig)
        print(f"cell {count}: {time.time() - t0:.1f} s", file=sys.stderr)
        nb_cells.append({"cell_type": "code", "metadata": {}, "execution_count": count, "source": source, "outputs": outputs})
    nb = {"cells": nb_cells,
          "metadata": {"kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
                       "language_info": {"name": "python"}, "colab": {"provenance": []}},
          "nbformat": 4, "nbformat_minor": 4}
    with open(OUT, "w") as f:
        json.dump(nb, f, indent=1)
    print("wrote", OUT, os.path.getsize(OUT), "bytes", file=sys.stderr)


if __name__ == "__main__":
    run()
