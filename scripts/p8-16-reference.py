"""P8.16 reference for src/widgets/generative/watermarkFns.ts: the same toy watermark in Python + NumPy.
Writes tests/data/P8.16-reference.json (green lists, one sample, detection rates over 200 seeded samples, and the exact
long-run green fraction of the watermarked Markov chain computed with NumPy linear algebra)."""
import json, math
import numpy as np

M = 0xFFFFFFFF
V, START, KEY = 48, 0, 0x5BD1E995


def mulberry32(seed):
    a = [seed & M]

    def nxt():
        a[0] = (a[0] + 0x6D2B79F5) & M
        t = a[0]
        t = ((t ^ (t >> 15)) * (t | 1)) & M
        t = t ^ ((t + (((t ^ (t >> 7)) * (t | 61)) & M)) & M)
        return ((t ^ (t >> 14)) & M) / 4294967296

    return nxt


def base_probs(dist):
    w = [(i + 5) ** -0.6 if dist == "varied" else (i + 1) ** -2.5 for i in range(V)]
    s = sum(w)
    return [x / s for x in w]


def green_table(gamma):
    n = round(gamma * V)
    g = np.zeros((V, V), dtype=np.uint8)
    for prev in range(V):
        rng = mulberry32((((prev + 1) * 2654435761) & M) ^ KEY)
        perm = list(range(V))
        for i in range(V - 1, 0, -1):
            j = int(math.floor(rng() * (i + 1)))
            perm[i], perm[j] = perm[j], perm[i]
        for k in range(n):
            g[prev, perm[k]] = 1
    return g


def cumulative(dist, gamma, delta):
    base = base_probs(dist)
    g = green_table(gamma)
    cum = np.zeros((V, V))
    for prev in range(V):
        w = [base[k] * (math.exp(delta) if g[prev, k] else 1.0) for k in range(V)]
        tot = sum(w)
        acc = 0.0
        for k in range(V):
            acc += w[k] / tot
            cum[prev, k] = acc
        cum[prev, V - 1] = 1.0
    return cum


def draw(cum, prev, u):
    k = 0
    while k < V - 1 and cum[prev, k] < u:
        k += 1
    return k


def generate(T, cum, seed):
    rng = mulberry32(seed)
    out, prev = [], START
    for _ in range(T):
        k = draw(cum, prev, rng())
        out.append(k)
        prev = k
    return out


def edit(tokens, frac, plain, seed):
    T = len(tokens)
    n = round(frac * T)
    rng = mulberry32((seed ^ 0x9E3779B9) & M)
    idx = list(range(T))
    for i in range(T - 1, 0, -1):
        j = int(math.floor(rng() * (i + 1)))
        idx[i], idx[j] = idx[j], idx[i]
    out = list(tokens)
    for k in range(n):
        out[idx[k]] = draw(plain, 0, rng())
    return out


def score(tokens, gamma):
    g = green_table(gamma)
    T = len(tokens)
    green = sum(int(g[START if t == 0 else tokens[t - 1], tokens[t]]) for t in range(T))
    return green, (green - gamma * T) / math.sqrt(T * gamma * (1 - gamma))


def rate(T, delta, e, gamma, dist, base_seed, trials=200):
    cum, plain = cumulative(dist, gamma, delta), cumulative(dist, gamma, 0)
    hit, zs = 0, 0.0
    for k in range(trials):
        seed = base_seed * 1000 + k
        _, z = score(edit(generate(T, cum, seed), e, plain, seed), gamma)
        hit += z > 4
        zs += z
    return hit, zs / trials


def long_run_green_fraction(dist, gamma, delta):
    """Exact stationary green fraction of the watermarked Markov chain (next token depends on the previous one)."""
    cum = cumulative(dist, gamma, delta)
    P = np.diff(np.concatenate([np.zeros((V, 1)), cum], axis=1), axis=1)
    g = green_table(gamma).astype(float)
    w, vec = np.linalg.eig(P.T)
    pi = np.real(vec[:, np.argmax(np.real(w))])
    pi = pi / pi.sum()
    return float((pi[:, None] * P * g).sum())


out = {"green": {}, "sample": {}, "rates": [], "longrun": []}
for gamma in (0.25, 0.5):
    out["green"][str(gamma)] = {str(p): [int(i) for i in np.flatnonzero(green_table(gamma)[p])] for p in (0, 1, 2, 17, 47)}
cum, plain = cumulative("varied", 0.5, 2.0), cumulative("varied", 0.5, 0.0)
raw = generate(60, cum, 12345)
ed = edit(raw, 0.2, plain, 12345)
out["sample"] = {"raw": raw, "edited": ed, "raw_score": score(raw, 0.5), "edited_score": score(ed, 0.5)}
for (T, delta, e, gamma, dist) in [(100, 2.0, 0.0, 0.5, "varied"), (100, 2.0, 0.3, 0.5, "varied"), (50, 2.0, 0.0, 0.5, "varied"),
                                    (200, 1.0, 0.0, 0.5, "varied"), (100, 2.0, 0.0, 0.5, "predictable"), (100, 2.0, 0.0, 0.25, "varied"),
                                    (100, 0.0, 0.0, 0.5, "varied"), (400, 2.0, 0.5, 0.5, "varied")]:
    hit, mz = rate(T, delta, e, gamma, dist, 7)
    out["rates"].append({"T": T, "delta": delta, "edit": e, "gamma": gamma, "dist": dist, "seed": 7, "hit": int(hit), "meanZ": mz})
for (delta, gamma, dist) in [(2.0, 0.5, "varied"), (1.0, 0.5, "varied"), (2.0, 0.5, "predictable"), (2.0, 0.25, "varied"), (0.0, 0.5, "varied")]:
    out["longrun"].append({"delta": delta, "gamma": gamma, "dist": dist, "frac": long_run_green_fraction(dist, gamma, delta)})
json.dump(out, open("tests/data/P8.16-reference.json", "w"))
print(json.dumps(out["rates"], indent=0))
print(out["longrun"])
print(out["sample"]["raw_score"], out["sample"]["edited_score"])
