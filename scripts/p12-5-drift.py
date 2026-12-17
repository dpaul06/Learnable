"""P12.5: drift statistics on made-up data. Every number quoted in the lesson comes from here.

Writes src/widgets/engineering/driftData.json (used by the two widgets, the spec and the lesson text).
Synthetic: nothing here is real data. NumPy only; SciPy is used only to cross-check the KS p-value.
Run: python3 scripts/p12-5-drift.py
"""
import json
import math
import numpy as np

SEED = 1251
EPS = 1e-4  # share used in PSI for an empty bin
REF_N = 20000
SIZES = [200, 1000, 20000]
WEEKS = list(range(1, 13))
rng = np.random.default_rng(SEED)

# ---------- Part 1: one feature drifting week by week ----------
ref = rng.normal(50, 10, REF_N)
EDGES = np.quantile(ref, np.linspace(0, 1, 11)[1:-1])  # nine inner edges -> ten reference-decile bins
H_EDGES = np.arange(10, 91, 4)  # 20 plotting bins from 10 to 90, ends collect the tails


def shares(x):
    idx = np.searchsorted(EDGES, x, side='right')
    return np.bincount(idx, minlength=10) / len(x)


def psi(e, a):
    e = np.maximum(e, EPS); a = np.maximum(a, EPS)
    return float(np.sum((a - e) * np.log(a / e)))


def ks(x, y):
    z = np.sort(np.concatenate([x, y]))
    fx = np.searchsorted(np.sort(x), z, side='right') / len(x)
    fy = np.searchsorted(np.sort(y), z, side='right') / len(y)
    return float(np.max(np.abs(fx - fy)))


def ks_p(d, n, m):
    lam = d * math.sqrt(n * m / (n + m))
    if lam < 0.2:
        return 1.0
    s = sum(2 * (-1) ** (k - 1) * math.exp(-2 * k * k * lam * lam) for k in range(1, 101))
    return min(1.0, max(0.0, s))


def hist(x):
    h = np.histogram(np.clip(x, H_EDGES[0], H_EDGES[-1] - 1e-9), bins=H_EDGES)[0]
    return [round(float(v), 4) for v in h / len(x)]


PATTERNS = {
    'none': lambda w: 50.0,
    'incremental': lambda w: 50.0 + 0.5 * w,
    'sudden': lambda w: 50.0 if w <= 6 else 56.0,
    'seasonal': lambda w: 50.0 + 4.0 * math.sin(2 * math.pi * w / 12),
    'tiny': lambda w: 50.5,
}
e = shares(ref)
out = {'seed': SEED, 'eps': EPS, 'ref_n': REF_N, 'sizes': SIZES, 'weeks': WEEKS,
       'ref_mean': round(float(ref.mean()), 3), 'ref_sd': round(float(ref.std()), 3),
       'edges': [round(float(v), 3) for v in EDGES], 'ref_hist': hist(ref), 'h_edges': H_EDGES.tolist(),
       'ref_shares': [round(float(v), 4) for v in e], 'patterns': {}}
for name, f in PATTERNS.items():
    out['patterns'][name] = {}
    for n in SIZES:
        rows = []
        for w in WEEKS:
            x = rng.normal(f(w), 10, n)
            a = shares(x)
            d = ks(ref, x)
            rows.append({'w': w, 'mean': round(float(x.mean()), 3), 'shift': round(float((x.mean() - ref.mean()) / ref.std()), 4),
                         'psi': round(psi(e, a), 5), 'ks': round(d, 5), 'p': ks_p(d, REF_N, n), 'hist': hist(x)})
        out['patterns'][name][str(n)] = rows

# extra facts quoted in the lesson
def Phi(z): return 0.5 * (1 + math.erf(z / math.sqrt(2)))
def pop_psi(delta):
    from statistics import NormalDist
    nd = NormalDist()
    ed = [nd.inv_cdf(k / 10) for k in range(1, 10)]
    cdf = [0.0] + [Phi(x - delta) for x in ed] + [1.0]
    a = [cdf[i + 1] - cdf[i] for i in range(10)]
    return float(sum((x - 0.1) * math.log(x / 0.1) for x in a))
out['pop_psi'] = {str(d): round(pop_psi(d), 4) for d in (0.1, 0.2, 0.3, 0.5, 1.0)}
out['none_mean_psi'] = {str(n): round(float(np.mean([r['psi'] for r in out['patterns']['none'][str(n)]])), 5) for n in SIZES}

try:  # cross-check KS statistic and p-value with SciPy
    from scipy.stats import ks_2samp
    worst_d = worst_p = 0.0
    for name in out['patterns']:
        for n in SIZES:
            pass
    chk = np.random.default_rng(5)
    for n in SIZES:
        x = chk.normal(52, 10, n)
        r = ks_2samp(ref, x, method='asymp')
        worst_d = max(worst_d, abs(r.statistic - ks(ref, x)))
        worst_p = max(worst_p, abs(r.pvalue - ks_p(ks(ref, x), REF_N, n)))
    out['scipy_check'] = {'max_abs_diff_D': worst_d, 'max_abs_diff_p': float(worst_p)}
    # compare shipped p-values with SciPy on fresh draws of each size (SciPy applies a finite-sample correction)
    chk2 = np.random.default_rng(6)
    out['scipy_check']['by_size'] = {}
    for n in SIZES:
        w = 0.0
        for _ in range(200):
            x = chk2.normal(chk2.uniform(49, 53), 10, n)
            w = max(w, abs(ks_2samp(ref, x, method='asymp').pvalue - ks_p(ks(ref, x), REF_N, n)))
        out['scipy_check']['by_size'][str(n)] = round(float(w), 4)
except ImportError:
    pass

# ---------- Part 2: data drift against concept drift ----------
def label(x, lo, hi, g, flip=0.08):
    y = ((x > lo) & (x < hi)).astype(float)
    f = g.random(len(x)) < flip
    return np.where(f, 1 - y, y)


g = np.random.default_rng(SEED + 1)
xt = g.normal(0, 1, 5000)
yt = label(xt, 0, 2, g)
w, b = 0.0, 0.0
for _ in range(50):  # Newton steps for 1-D logistic regression
    p = 1 / (1 + np.exp(-(w * xt + b)))
    gr = np.array([np.mean((p - yt) * xt), np.mean(p - yt)])
    s = p * (1 - p)
    Hm = np.array([[np.mean(s * xt * xt), np.mean(s * xt)], [np.mean(s * xt), np.mean(s)]]) + 1e-9 * np.eye(2)
    w, b = np.array([w, b]) - np.linalg.solve(Hm, gr)
cut = float(-b / w)
pred = lambda x: (x > cut).astype(float)
e2 = np.quantile(xt, np.linspace(0, 1, 11)[1:-1])
B2 = np.arange(-4, 5.01, 0.5)


def sh2(x):
    return np.bincount(np.searchsorted(e2, x, side='right'), minlength=10) / len(x)


def h2(x):
    return [round(float(v), 4) for v in np.histogram(np.clip(x, B2[0], B2[-1] - 1e-9), bins=B2)[0] / len(x)]


SC = [
    ('none', 'Nothing changes', (0.0, 1.0), (0, 2)),
    ('harmless', 'Inputs move into familiar ground', (1.0, 0.5), (0, 2)),
    ('hurts', 'Inputs move past what the model knows', (2.0, 1.0), (0, 2)),
    ('concept', 'The rule moves, the inputs stay', (0.0, 1.0), (1, 3)),
]
sc_out = []
for key, title, (mu, sd), (lo, hi) in SC:
    x = g.normal(mu, sd, 5000)
    y = label(x, lo, hi, g)
    d = ks(xt, x)
    sc_out.append({'key': key, 'title': title, 'mu': mu, 'sd': sd, 'rule': [lo, hi], 'psi': round(psi(sh2(xt), sh2(x)), 5),
                   'ks': round(d, 5), 'pred_pos': round(float(pred(x).mean()), 4), 'true_pos': round(float(y.mean()), 4),
                   'acc': round(float((pred(x) == y).mean()), 4), 'hist': h2(x)})
out['concept'] = {'train_acc': round(float((pred(xt) == yt).mean()), 4), 'train_pred_pos': round(float(pred(xt).mean()), 4),
                  'train_true_pos': round(float(yt.mean()), 4), 'cut': round(cut, 4), 'w': round(float(w), 3), 'b': round(float(b), 3),
                  'b_edges': B2.tolist(), 'ref_hist': h2(xt), 'scenarios': sc_out}
json.dump(out, open('src/widgets/engineering/driftData.json', 'w'), separators=(',', ':'))
print('ok', cut, out.get('scipy_check'))
for s in sc_out:
    print({k: v for k, v in s.items() if k != 'hist'})
print(out['concept']['train_acc'], out['concept']['train_pred_pos'])
for name in out['patterns']:
    for n in SIZES:
        r = out['patterns'][name][str(n)]
        print(name, n, 'psi', [x['psi'] for x in r][::1][:12])
        print('   ks', [x['ks'] for x in r], 'p', ['%.3g' % x['p'] for x in r])
