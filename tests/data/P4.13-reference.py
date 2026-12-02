"""P4.13 reference: the optimizer race widget's trajectories, computed with NumPy.

Run:  python3 tests/data/P4.13-reference.py > tests/data/P4.13-expected.json
tests/P4.13.spec.ts runs the widget's TypeScript on the same settings and compares every position.
Update rules are the PyTorch forms (torch.optim.SGD, Adagrad, RMSprop, Adam, AdamW), see the lesson.
"""
import json
import numpy as np

M32 = 0xFFFFFFFF


def mulberry32(seed):
    a = [seed & M32]

    def nxt():
        a[0] = (a[0] + 0x6D2B79F5) & M32
        t = a[0]
        t = ((t ^ (t >> 15)) * (t | 1)) & M32
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & M32)) & M32
        return ((t ^ (t >> 14)) & M32) / 4294967296

    return nxt


def normal_pairs(seed, n):
    """n noise vectors of length 2 (Box-Muller), the same for every optimizer."""
    r = mulberry32(seed)
    out = []
    for _ in range(n):
        u1 = max(r(), 1e-12)
        u2 = r()
        rad = np.sqrt(-2 * np.log(u1))
        out.append((rad * np.cos(2 * np.pi * u2), rad * np.sin(2 * np.pi * u2)))
    return np.array(out)


def sig(z):
    return 1 / (1 + np.exp(-z))


SURFACES = {
    "ravine": dict(
        f=lambda p: p[0] ** 2 + 100 * p[1] ** 2,
        g=lambda p: np.array([2 * p[0], 200 * p[1]]),
        start=(-3.5, 1.0), steps=120, sigma=6.0,
        lr=dict(sgd=0.0095, momentum=0.0095, nesterov=0.005, adagrad=1.0, rmsprop=0.1, adam=0.1, adamw=0.1)),
    "banana": dict(
        f=lambda p: (1 - p[0]) ** 2 + 10 * (p[1] - p[0] ** 2) ** 2,
        g=lambda p: np.array([-2 * (1 - p[0]) - 40 * p[0] * (p[1] - p[0] ** 2), 20 * (p[1] - p[0] ** 2)]),
        start=(-1.2, 1.0), steps=250, sigma=2.0,
        lr=dict(sgd=0.01, momentum=0.003, nesterov=0.003, adagrad=0.5, rmsprop=0.03, adam=0.1, adamw=0.1)),
    "saddle": dict(
        f=lambda p: 0.5 * p[0] ** 2 + 0.25 * p[1] ** 4 - 0.5 * p[1] ** 2,
        g=lambda p: np.array([p[0], p[1] ** 3 - p[1]]),
        start=(-1.5, 0.01), steps=80, sigma=0.3,
        lr=dict(sgd=0.1, momentum=0.05, nesterov=0.05, adagrad=0.3, rmsprop=0.05, adam=0.05, adamw=0.05)),
    "plateau": dict(
        f=lambda p: 3 * sig(3 * (p[0] - 1)) + 0.003 * (p[0] + 2) ** 2 + 0.5 * p[1] ** 2,
        g=lambda p: np.array([9 * sig(3 * (p[0] - 1)) * (1 - sig(3 * (p[0] - 1))) + 0.006 * (p[0] + 2), p[1]]),
        start=(3.5, 1.0), steps=150, sigma=0.3,
        lr=dict(sgd=0.3, momentum=0.05, nesterov=0.05, adagrad=0.5, rmsprop=0.05, adam=0.05, adamw=0.05)),
}
ORDER = ["sgd", "momentum", "nesterov", "adagrad", "rmsprop", "adam", "adamw"]
BETA, RHO, B1, B2, EPS_ADAGRAD, EPS_RMS, EPS_ADAM, WD = 0.9, 0.9, 0.9, 0.999, 1e-10, 1e-8, 1e-8, 0.05
SEED = 13


def run(surface, name, lr, noise, wd=WD):
    S = SURFACES[surface]
    p = np.array(S["start"], float)
    steps = S["steps"]
    z = normal_pairs(SEED, steps) * S["sigma"] if noise else np.zeros((steps, 2))
    v = np.zeros(2); s = np.zeros(2); m = np.zeros(2); G = np.zeros(2)
    path = [p.copy()]
    for t in range(1, steps + 1):
        g = S["g"](p) + z[t - 1]
        if name == "sgd":
            p = p - lr * g
        elif name == "momentum":
            v = BETA * v + g
            p = p - lr * v
        elif name == "nesterov":
            v = BETA * v + g
            p = p - lr * (g + BETA * v)
        elif name == "adagrad":
            G = G + g * g
            p = p - lr * g / (np.sqrt(G) + EPS_ADAGRAD)
        elif name == "rmsprop":
            s = RHO * s + (1 - RHO) * g * g
            p = p - lr * g / (np.sqrt(s) + EPS_RMS)
        else:
            if name == "adamw":
                p = p * (1 - lr * wd)
            m = B1 * m + (1 - B1) * g
            s = B2 * s + (1 - B2) * g * g
            p = p - lr * (m / (1 - B1 ** t)) / (np.sqrt(s / (1 - B2 ** t)) + EPS_ADAM)
        if not np.all(np.isfinite(p)) or np.abs(p).max() > 1e6:
            break  # left the map: the widget stops the trail here
        path.append(p.copy())
    return np.array(path)


if __name__ == "__main__":
    out = []
    for surface, S in SURFACES.items():
        for noise in (False, True):
            trails = {n: run(surface, n, S["lr"][n], noise).tolist() for n in ORDER}
            out.append(dict(surface=surface, noise=noise, steps=S["steps"], lr=S["lr"], wd=WD, seed=SEED,
                            sigma=S["sigma"], trails=trails))
    print(json.dumps(out))
