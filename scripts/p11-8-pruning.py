"""Builds the data of lesson P11.8 (pruning and model compression): src/widgets/electives/pruneData.json.

Run from the repository root:  python3 scripts/p11-8-pruning.py        (about 6 minutes on a laptop CPU)
Needs only NumPy. Reads public/data/digits-8x8.txt (the 1,797 8x8 digits of P4.10; UCI data, CC BY 4.0).

A 64-64-32-10 ReLU network (6,464 weights, 106 biases) is trained on 1,257 digits (same split as P4.10: 1,257 train,
270 validation, 270 test) with Adam (30 epochs, lr 0.002, batches of 64). Weights are pruned, biases are not.
For each of 20 seeds (seed = the initial weights) the script records the test accuracy, as the NUMBER CORRECT out of 270,
for six ways of reaching each sparsity 1 - 0.8^k (k = 0 to 21; each step removes 20 percent of the weights left):
  oneshot      prune the trained dense network once (global magnitude), no retraining
  oneshot_ft   the same mask, then 30 more epochs of training from the trained weights (same settings as the first run)
  iter_ft      Han-style loop: prune 20 percent, train 30 epochs from the current weights, repeat (weights are never reset)
  imp          iterative magnitude pruning with rewinding (Frankle and Carbin): prune 20 percent of the weights left (by
               magnitude, after training), reset the surviving weights to their ORIGINAL initial values, train 30 epochs
  reinit       the mask found by imp, but a NEW random initialisation, train 30 epochs
  random       a random mask with the same number of weights in each layer as imp, original initial values, train 30 epochs
Extra (not drawn): random_global (random mask over all weights at once), oneshot_layer (prune the same share of every layer).
For seed 0 it also stores what the pictures need (the dense first-layer weights, global thresholds, per-layer counts, and
how many first-layer connections each of the 64 pixels keeps under three masks).
"""
import json, time
import numpy as np

SIZES = [64, 64, 32, 10]
E, LR, EF, LRF, BS = 30, 2e-3, 30, 2e-3, 64  # fine-tuning uses the same budget and rate as training
K = 21
NSEED = 20

lines = open('public/data/digits-8x8.txt').read().split()
y = np.array([int(l[0]) for l in lines])
X = np.array([[int(c, 17) for c in l[1:]] for l in lines]) / 16.0
perm = np.random.default_rng(0).permutation(len(y))
tr, va, te = perm[:1257], perm[1257:1527], perm[1527:]
Xtr, ytr, Xva, yva, Xte, yte = X[tr], y[tr], X[va], y[va], X[te], y[te]


def init(seed):
    r = np.random.default_rng(seed)
    return [r.normal(0, np.sqrt(2 / a), (b, a)) for a, b in zip(SIZES[:-1], SIZES[1:])]


def zeros_b():
    return [np.zeros(s) for s in SIZES[1:]]


def forward(Ws, bs, x):
    hs = [x]
    h = x
    for i, (W, b) in enumerate(zip(Ws, bs)):
        z = h @ W.T + b
        h = np.maximum(z, 0) if i < 2 else z
        hs.append(h)
    return hs


def correct(Ws, bs, x, t):
    return int((forward(Ws, bs, x)[-1].argmax(1) == t).sum())


def train(Ws, bs, masks, epochs, lr, order_seed):
    Ws = [W * m for W, m in zip(Ws, masks)]
    bs = [b.copy() for b in bs]
    r = np.random.default_rng(order_seed)
    P = Ws + bs
    m1 = [np.zeros_like(p) for p in P]
    m2 = [np.zeros_like(p) for p in P]
    step = 0
    for _ in range(epochs):
        order = r.permutation(len(ytr))
        for s in range(0, len(order), BS):
            ii = order[s:s + BS]
            hs = forward(Ws, bs, Xtr[ii])
            z = hs[-1]
            e = np.exp(z - z.max(1, keepdims=True))
            d = e / e.sum(1, keepdims=True)
            d[np.arange(len(ii)), ytr[ii]] -= 1
            d /= len(ii)
            gW, gb = [None] * 3, [None] * 3
            for i in (2, 1, 0):
                gW[i] = (d.T @ hs[i]) * masks[i]
                gb[i] = d.sum(0)
                if i > 0:
                    d = (d @ Ws[i]) * (hs[i] > 0)
            step += 1
            for k, g in enumerate(gW + gb):
                m1[k] = 0.9 * m1[k] + 0.1 * g
                m2[k] = 0.999 * m2[k] + 0.001 * g * g
                P[k] -= lr * (m1[k] / (1 - 0.9 ** step)) / (np.sqrt(m2[k] / (1 - 0.999 ** step)) + 1e-8)
            for i in range(3):
                Ws[i] *= masks[i]
    return Ws, bs


def prune_global(Ws, masks, n_remove):
    """Remove the n_remove smallest-magnitude weights among those still alive (global magnitude pruning)."""
    if n_remove == 0:
        return [m.copy() for m in masks]
    mag = np.concatenate([np.abs(W[m > 0]) for W, m in zip(Ws, masks)])
    thr = np.sort(mag)[n_remove - 1]
    return [m * (np.abs(W) > thr) for W, m in zip(Ws, masks)]


def prune_layer(Ws, frac):
    out = []
    for W in Ws:
        n = int(round(frac * W.size))
        thr = np.sort(np.abs(W).ravel())[n - 1] if n else -1
        out.append((np.abs(W) > thr).astype(float))
    return out


def random_mask(shapes, counts, r):
    return [np.isin(np.arange(int(np.prod(s))), r.permutation(int(np.prod(s)))[:c]).reshape(s).astype(float)
            for s, c in zip(shapes, counts)]


shapes = [(b, a) for a, b in zip(SIZES[:-1], SIZES[1:])]
N = sum(a * b for a, b in shapes)
alive_counts = [N]
for _ in range(K):
    a = alive_counts[-1]
    alive_counts.append(a - int(round(0.2 * a)))
METHODS = ['oneshot', 'oneshot_ft', 'iter_ft', 'imp', 'reinit', 'random', 'random_global', 'oneshot_layer']
acc = {m: [[0] * (K + 1) for _ in range(NSEED)] for m in METHODS}
dense_test, dense_val, dense_train = [], [], []
extra = {}
t0 = time.time()
for seed in range(NSEED):
    W0, b0 = init(seed), zeros_b()
    full = [np.ones(s) for s in shapes]
    Wd, bd = train(W0, b0, full, E, LR, seed)
    dense_test.append(correct(Wd, bd, Xte, yte))
    dense_val.append(correct(Wd, bd, Xva, yva))
    dense_train.append(correct(Wd, bd, Xtr, ytr))
    m_it, W_it, b_it = full, Wd, bd
    m_imp, W_imp, b_imp = full, Wd, bd
    r = np.random.default_rng(10_000 + seed)
    mags = np.sort(np.concatenate([np.abs(W).ravel() for W in Wd]))
    if seed == 0:
        extra = {'thr': [], 'layer_oneshot': [], 'layer_imp': [], 'px_oneshot': [], 'px_imp': [], 'px_random': [],
                 'dense_w1': np.round(Wd[0], 6).tolist()}
    for k in range(K + 1):
        n_alive = alive_counts[k]
        if k == 0:
            m_os = full
            m_imp = full
            m_rand = full
            m_rg = full
            m_ol = full
            acc['imp'][seed][0] = dense_test[-1]
            acc['reinit'][seed][0] = None
            acc['iter_ft'][seed][0] = dense_test[-1]
        else:
            n_remove = alive_counts[k - 1] - n_alive
            thr = mags[N - n_alive - 1]
            m_os = [(np.abs(W) > thr).astype(float) for W in Wd]
            m_it = prune_global(W_it, m_it, n_remove)
            W_it, b_it = train(W_it, b_it, m_it, EF, LRF, seed + 100 * k)
            acc['iter_ft'][seed][k] = correct(W_it, b_it, Xte, yte)
            m_imp = prune_global(W_imp, m_imp, n_remove)
            W_imp, b_imp = train(W0, b0, m_imp, E, LR, seed)
            acc['imp'][seed][k] = correct(W_imp, b_imp, Xte, yte)
            counts = [int(m.sum()) for m in m_imp]
            m_rand = random_mask(shapes, counts, r)
            pick = r.permutation(N)[:n_alive]
            flat = np.zeros(N)
            flat[pick] = 1
            m_rg, o = [], 0
            for s in shapes:
                m_rg.append(flat[o:o + int(np.prod(s))].reshape(s))
                o += int(np.prod(s))
            m_ol = prune_layer(Wd, 1 - n_alive / N)
        assert sum(int(m.sum()) for m in m_os) == n_alive, (k, sum(int(m.sum()) for m in m_os), n_alive)
        assert sum(int(m.sum()) for m in m_imp) == n_alive
        acc['oneshot'][seed][k] = correct([W * m for W, m in zip(Wd, m_os)], bd, Xte, yte)
        Wf, bf = train(Wd, bd, m_os, EF, LRF, seed + 100 * k)
        acc['oneshot_ft'][seed][k] = correct(Wf, bf, Xte, yte)
        if k > 0:
            Wn, bn = train(init(seed + 5000), zeros_b(), m_imp, E, LR, seed)
            acc['reinit'][seed][k] = correct(Wn, bn, Xte, yte)
        else:
            acc['reinit'][seed][k] = dense_test[-1]
        Wr, br = train(W0, b0, m_rand, E, LR, seed)
        acc['random'][seed][k] = correct(Wr, br, Xte, yte)
        Wg, bg = train(W0, b0, m_rg, E, LR, seed)
        acc['random_global'][seed][k] = correct(Wg, bg, Xte, yte)
        acc['oneshot_layer'][seed][k] = correct([W * m for W, m in zip(Wd, m_ol)], bd, Xte, yte)
        if seed == 0:
            extra['thr'].append(round(float(mags[N - n_alive - 1]), 6) if k else 0.0)
            extra['layer_oneshot'].append([int(m.sum()) for m in m_os])
            extra['layer_imp'].append([int(m.sum()) for m in m_imp])
            px = lambda ms: [int(v) for v in ms[0].sum(0)]
            extra['px_oneshot'].append(px(m_os))
            extra['px_imp'].append(px(m_imp))
            extra['px_random'].append(px(m_rand))
    print('seed', seed, round(time.time() - t0), flush=True)

mag_edges = np.linspace(-3, 0.5, 36)  # log10 |w| bins of the dense seed-0 network
dense0 = np.abs(np.concatenate([W.ravel() for W in train(init(0), zeros_b(), [np.ones(s) for s in shapes], E, LR, 0)[0]]))
hist = np.histogram(np.log10(np.maximum(dense0, 1e-3)), bins=mag_edges)[0].tolist()
out = {
    'about': 'Written by scripts/p11-8-pruning.py. Counts are the number of the 270 test digits classified correctly.',
    'license': 'Digit images: UCI Optical Recognition of Handwritten Digits (Alpaydin and Kaynak), CC BY 4.0, as bundled with scikit-learn; this file holds only counts, masks and weights computed from them.',
    'sizes': SIZES, 'n_weights': N, 'layer_sizes': [a * b for a, b in shapes], 'n_test': len(yte), 'n_seeds': NSEED,
    'settings': {'epochs': E, 'lr': LR, 'batch': BS, 'finetune_epochs': EF, 'finetune_lr': LRF, 'prune_rate': 0.2},
    'alive': alive_counts,
    'dense': {'test': dense_test, 'val': dense_val, 'train': dense_train},
    'acc': acc,
    'seed0': extra,
    'hist_log10_edges': [round(float(e), 3) for e in mag_edges],
    'hist': hist,
}
json.dump(out, open('src/widgets/electives/pruneData.json', 'w'), separators=(',', ':'))
print('dense test', np.mean(dense_test) / 270, 'val', np.mean(dense_val) / 270, 'train', np.mean(dense_train) / 1257)
