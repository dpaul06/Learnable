"""P12.1: the made-up late-delivery case. Every number quoted in the lesson comes from here.

Writes src/widgets/engineering/lifecycleData.json (small summary used by the widgets and the spec).
Synthetic: nothing here is real data. Run: python3 scripts/p12-1-case.py
"""
import json
import numpy as np

SEED = 1201
WEEKS, PER_WEEK = 24, 1000
C_FN, C_FP, C_TP = 8, 1, 1  # cost of a missed late order, a needless alert, an alert on a truly late order
rng = np.random.default_rng(SEED)


def make_week(w, intervene_scores=None):
    n = PER_WEEK
    live = w > 20
    dist = np.clip(rng.gamma(3.0, 1.1, n), 0.3, 15.0)
    peak = (rng.random(n) < 0.45).astype(float)
    rain = (rng.random(n) < (0.45 if live else 0.20)).astype(float)
    queue = rng.poisson(4, n) + 3 * peak
    zone_b = (rng.random(n) < 0.15).astype(float)
    closure = ((dist >= 4.0) & live).astype(float)  # new road closure from week 21, never recorded as a feature
    logit = (-4.9 + 0.28 * dist + 0.8 * rain + 0.55 * peak + 0.10 * queue
             + 0.55 * zone_b * dist + 0.9 * closure)
    p = 1 / (1 + np.exp(-logit))
    late = (rng.random(n) < p).astype(float)
    wait = np.clip(rng.normal(3 + 6 * late, 2.5), 0, None)  # minutes the courier waited: known only AFTER pickup
    return dict(week=np.full(n, w), dist=dist, peak=peak, rain=rain, queue=queue, zone_b=zone_b,
                late=late, wait=wait)


weeks = [make_week(w) for w in range(1, WEEKS + 1)]
D = {k: np.concatenate([wk[k] for wk in weeks]) for k in weeks[0]}
wk = D['week']


def fit_logit(X, y, l2=1.0, iters=30):
    mu, sd = X.mean(0), X.std(0) + 1e-9
    Z = np.c_[np.ones(len(X)), (X - mu) / sd]
    b = np.zeros(Z.shape[1])
    R = l2 * np.eye(Z.shape[1]); R[0, 0] = 0
    for _ in range(iters):
        p = 1 / (1 + np.exp(-Z @ b))
        g = Z.T @ (p - y) + R @ b
        H = (Z * (p * (1 - p))[:, None]).T @ Z + R
        b = b - np.linalg.solve(H, g)
    return mu, sd, b


def score(model, X):
    mu, sd, b = model
    return 1 / (1 + np.exp(-(np.c_[np.ones(len(X)), (X - mu) / sd] @ b)))


def auc(s, y):
    order = np.argsort(s, kind='mergesort'); ranks = np.empty(len(s)); ranks[order] = np.arange(1, len(s) + 1)
    # average ranks for ties
    _, inv, cnt = np.unique(s, return_inverse=True, return_counts=True)
    cs = np.cumsum(cnt); avg = (cs - (cnt - 1) / 2.0)
    ranks = avg[inv]
    n1 = y.sum(); n0 = len(y) - n1
    return (ranks[y == 1].sum() - n1 * (n1 + 1) / 2) / (n1 * n0)


def table(flag, y):
    tp = int(((flag == 1) & (y == 1)).sum()); fp = int(((flag == 1) & (y == 0)).sum())
    fn = int(((flag == 0) & (y == 1)).sum()); tn = int(((flag == 0) & (y == 0)).sum())
    return tp, fp, fn, tn


def cost_per_1000(t, c_fn=C_FN):
    tp, fp, fn, tn = t
    return 1000 * (C_TP * tp + C_FP * fp + c_fn * fn) / (tp + fp + fn + tn)


def prf(t):
    tp, fp, fn, tn = t
    return tp / max(tp + fp, 1), tp / max(tp + fn, 1)


def mask(a, b): return (wk >= a) & (wk <= b)


FEAT1 = ['dist', 'peak', 'rain', 'queue']
X1 = np.c_[[D[f] for f in FEAT1]].T
y = D['late']
tr, va, te, lv = mask(1, 12), mask(13, 16), mask(17, 20), mask(21, 24)
out = {'seed': SEED, 'weeks': WEEKS, 'per_week': PER_WEEK, 'costs': {'fn': C_FN, 'fp': C_FP, 'tp': C_TP}}

# --- framing: base rates and the two no-model policies
rate = {n: float(y[m].mean()) for n, m in [('train', tr), ('val', va), ('test', te), ('live', lv)]}
out['late_rate'] = rate
none_cost = {n: 1000 * C_FN * rate[n] for n in rate}
all_cost = {n: 1000 * C_TP * rate[n] + 1000 * C_FP * (1 - rate[n]) for n in rate}
out['cost_flag_none'] = none_cost
out['cost_flag_all'] = all_cost
out['n'] = {n: int(m.sum()) for n, m in [('train', tr), ('val', va), ('test', te), ('live', lv)]}
out['n_late'] = {n: int(y[m].sum()) for n, m in [('train', tr), ('val', va), ('test', te), ('live', lv)]}

# --- baseline rule: flag if distance >= K km (K = 4 here) (threshold picked on training weeks)
best = None
for k in [3, 4, 5, 6, 7, 8]:
    c = cost_per_1000(table((D['dist'][tr] >= k).astype(int), y[tr]))
    if best is None or c < best[0]: best = (c, k)
K = best[1]
out['rule_km'] = K
rt = {n: table((D['dist'][m] >= K).astype(int), y[m]) for n, m in [('val', va), ('test', te), ('live', lv)]}
out['rule'] = {n: {'tab': t, 'cost': cost_per_1000(t), 'prec': prf(t)[0], 'rec': prf(t)[1]} for n, t in rt.items()}
out['rule_train_costs'] = {k: cost_per_1000(table((D['dist'][tr] >= k).astype(int), y[tr])) for k in [3, 4, 5, 6, 7, 8]}

# --- model v1
m1 = fit_logit(X1[tr], y[tr])
s1 = score(m1, X1)
out['v1'] = {'auc_val': auc(s1[va], y[va]), 'auc_test': auc(s1[te], y[te]), 'auc_live': auc(s1[lv], y[lv]),
             'auc_rule_test': auc(D['dist'][te], y[te])}

# --- threshold on validation weeks, by cost
TS = [round(0.05 * i, 2) for i in range(1, 17)]


def best_t(s, m, c_fn):
    r = [(cost_per_1000(table((s[m] >= t).astype(int), y[m]), c_fn), t) for t in TS]
    return min(r)


out['v1']['grid_val'] = {str(t): list(table((s1[va] >= t).astype(int), y[va])) for t in TS}
out['v1']['best_t_by_ratio'] = {str(r): best_t(s1, va, r)[1] for r in (1, 2, 4, 8, 16, 32)}
T1 = best_t(s1, va, C_FN)[1]
out['v1']['t'] = T1
out['v1']['val_cost'] = best_t(s1, va, C_FN)[0]
tt = table((s1[te] >= T1).astype(int), y[te]); out['v1']['test'] = {'tab': tt, 'cost': cost_per_1000(tt), 'prec': prf(tt)[0], 'rec': prf(tt)[1]}
tl = table((s1[lv] >= T1).astype(int), y[lv]); out['v1']['live_noint'] = {'tab': tl, 'cost': cost_per_1000(tl), 'prec': prf(tl)[0], 'rec': prf(tl)[1]}
# a threshold of 0.5 (the default) on test weeks
t5 = table((s1[te] >= 0.5).astype(int), y[te]); out['v1']['test_at_half'] = {'tab': t5, 'cost': cost_per_1000(t5), 'prec': prf(t5)[0], 'rec': prf(t5)[1]}

# --- error analysis on validation weeks: slices at the chosen threshold
def slice_stats(m, name, sel):
    mm = m & sel
    t = table((s1[mm] >= T1).astype(int), y[mm])
    return {'n': int(mm.sum()), 'late_rate': float(y[mm].mean()), 'rec': prf(t)[1], 'prec': prf(t)[0], 'cost': cost_per_1000(t), 'tab': t}

out['slices_val'] = {
    'all': slice_stats(va, 'all', np.ones(len(y), bool)),
    'zone_a': slice_stats(va, 'a', D['zone_b'] == 0), 'zone_b': slice_stats(va, 'b', D['zone_b'] == 1),
    'rain': slice_stats(va, 'r', D['rain'] == 1), 'dry': slice_stats(va, 'd', D['rain'] == 0),
    'peak': slice_stats(va, 'p', D['peak'] == 1), 'offpeak': slice_stats(va, 'o', D['peak'] == 0),
}

# --- model v2: add zone and the distance x zone product
X2 = np.c_[X1, D['zone_b'], D['zone_b'] * D['dist']]
m2 = fit_logit(X2[tr], y[tr]); s2 = score(m2, X2)
T2 = best_t(s2, va, C_FN)[1]
t2 = table((s2[te] >= T2).astype(int), y[te])
tl2 = table((s2[lv] >= T2).astype(int), y[lv])
out['v2'] = {'auc_val': auc(s2[va], y[va]), 'auc_test': auc(s2[te], y[te]), 'auc_live': auc(s2[lv], y[lv]), 't': T2,
             'val_cost': best_t(s2, va, C_FN)[0],
             'test': {'tab': t2, 'cost': cost_per_1000(t2), 'prec': prf(t2)[0], 'rec': prf(t2)[1]},
             'live_noint': {'tab': tl2, 'cost': cost_per_1000(tl2), 'prec': prf(tl2)[0], 'rec': prf(tl2)[1]}}
zb = te & (D['zone_b'] == 1)
out['v2']['zone_b_test'] = {'v1_rec': prf(table((s1[zb] >= T1).astype(int), y[zb]))[1], 'v2_rec': prf(table((s2[zb] >= T2).astype(int), y[zb]))[1], 'n': int(zb.sum())}
out['v2']['grid_val'] = {str(t): list(table((s2[va] >= t).astype(int), y[va])) for t in TS}
out['v2']['best_t_by_ratio'] = {str(r): best_t(s2, va, r)[1] for r in (1, 2, 4, 8, 16, 32)}

# --- the leak: courier wait is recorded at pickup, after the order is placed
X3 = np.c_[X2, D['wait']]
m3 = fit_logit(X3[tr], y[tr]); s3 = score(m3, X3)
X3_live_real = X3.copy(); X3_live_real[:, -1] = np.median(D['wait'][tr])  # at order time the wait is unknown
s3_real = score(m3, X3_live_real)
T3 = best_t(s3, va, C_FN)[1]
c3_off = cost_per_1000(table((s3[te] >= T3).astype(int), y[te]))
c3_real = cost_per_1000(table((s3_real[te] >= T3).astype(int), y[te]))
out['leak'] = {'auc_test_with_wait': auc(s3[te], y[te]), 'auc_test_wait_unknown': auc(s3_real[te], y[te]),
               'auc_test_honest_v2': out['v2']['auc_test'], 't': T3, 'cost_offline': c3_off, 'cost_real': c3_real,
               'flag_rate_real': float((s3_real[te] >= T3).mean()), 'flag_rate_offline': float((s3[te] >= T3).mean())}

# --- online: the shadow week and the live weeks with the alert acting (rescue)
flag_live = (s2[lv] >= T2)
y_live = y[lv]
acting = wk[lv] >= 22  # week 21 is a shadow week: the model scores, nobody acts
rescued = flag_live & (y_live == 1) & acting
y_obs = y_live.copy(); y_obs[rescued] = 0
tl_true = table(flag_live.astype(int), y_live)  # alerts, judged against what would have happened
out['live'] = {'n_flagged': int(flag_live.sum()), 'would_be_late_flagged': int((flag_live & (y_live == 1)).sum()),
               'observed_late_flagged': int((flag_live & (y_obs == 1)).sum()), 'n_flagged_acting': int((flag_live & acting).sum()),
               'would_be_late_acting': int((flag_live & acting & (y_live == 1)).sum()), 'observed_late_acting': int((flag_live & acting & (y_obs == 1)).sum()),
               'would_be_late_rate_flagged': float(y_live[flag_live].mean()), 'observed_rate_flagged': float(y_obs[flag_live].mean()),
               'observed_rate_flagged_acting': float(y_obs[flag_live & acting].mean()),
               'obs_rate_all_live': float(y_obs.mean()), 'true_rate_live': float(y_live.mean()),
               'cost_with_model': cost_per_1000(tl_true), 'cost_none': 1000 * C_FN * float(y_live.mean()),
               'cost_flag_all': all_cost['live'], 'rule_cost': out['rule']['live']['cost'],
               'rec': prf(tl_true)[1], 'prec': prf(tl_true)[0], 'tab': tl_true}
# per-week live cost and recall, to show the gap after the closure
out['live_weeks'] = []
for w in range(13, 25):
    mw = wk == w
    t = table((s2[mw] >= T2).astype(int), y[mw])
    out['live_weeks'].append({'week': w, 'cost': cost_per_1000(t), 'rec': prf(t)[1], 'prec': prf(t)[0], 'late_rate': float(y[mw].mean()), 'mean_pred': float(s2[mw].mean())})
cl = lv & (D['dist'] >= 4)
out['closure_slice'] = {'n': int(cl.sum()), 'rec': prf(table((s2[cl] >= T2).astype(int), y[cl]))[1], 'late_rate': float(y[cl].mean())}
ncl = lv & (D['dist'] < 4)
out['closure_slice']['short_rec'] = prf(table((s2[ncl] >= T2).astype(int), y[ncl]))[1]
out['closure_slice']['short_late_rate'] = float(y[ncl].mean())

# --- the feedback loop: retrain on what was observed in weeks 1-24 vs on the true outcomes, test on weeks 25-28 (fresh, no alerts)
y_all_obs = y.copy(); y_all_obs[np.where(lv)[0][rescued]] = 0
trn = mask(13, 24)  # retrain on the latest 12 weeks
mo = fit_logit(X2[trn], y_all_obs[trn]); mt = fit_logit(X2[trn], y[trn])
future = [make_week(w) for w in (25, 26)]  # weeks 25-26: fresh orders, closure still in place
FD = {k: np.concatenate([f[k] for f in future]) for k in future[0]}
FX = np.c_[[FD[f] for f in FEAT1]].T; FX = np.c_[FX, FD['zone_b'], FD['zone_b'] * FD['dist']]
so, st = score(mo, FX), score(mt, FX)
fy = FD['late']
out['loop'] = {'auc_obs': auc(so, fy), 'auc_true': auc(st, fy),
               'mean_score_top_decile_obs': float(np.sort(so)[-200:].mean()), 'mean_score_top_decile_true': float(np.sort(st)[-200:].mean()),
               'flag_rate_obs': float((so >= T2).mean()), 'flag_rate_true': float((st >= T2).mean()),
               'late_rate_future': float(fy.mean()), 'n_future': int(len(fy)),
               'cost_obs': cost_per_1000(table((so >= T2).astype(int), fy)), 'cost_true': cost_per_1000(table((st >= T2).astype(int), fy)),
               'late_rate_top_tenth_true': float(y[trn][np.argsort(-s2[trn])[:int(trn.sum() * 0.1)]].mean()),
               'late_rate_top_tenth_observed': float(y_all_obs[trn][np.argsort(-s2[trn])[:int(trn.sum() * 0.1)]].mean())}
out['loop']['coef_dist_obs'] = float(mo[2][1] / mo[1][0]); out['loop']['coef_dist_true'] = float(mt[2][1] / mt[1][0])


# --- uncertainty: bootstrap the 4,000 test orders (model 2 at its chosen threshold vs the rule)
brng = np.random.default_rng(99)
idx_te = np.where(te)[0]
fl2 = (s2[idx_te] >= T2).astype(int); flr = (D['dist'][idx_te] >= K).astype(int); yt = y[idx_te]
c2b, crb, db = [], [], []
for _ in range(2000):
    ix = brng.integers(0, len(idx_te), len(idx_te))
    a = cost_per_1000(table(fl2[ix], yt[ix])); b = cost_per_1000(table(flr[ix], yt[ix]))
    c2b.append(a); crb.append(b); db.append(b - a)
q = lambda v: [float(np.percentile(v, 2.5)), float(np.percentile(v, 97.5))]
out['boot'] = {'model2_ci': q(c2b), 'rule_ci': q(crb), 'diff_ci': q(db), 'diff_gt0': float((np.array(db) > 0).mean())}
out['target'] = {'bar_pct': 20, 'max_cost': 0.8 * out['rule']['test']['cost'],
                 'v1_below_rule_pct': 100 * (1 - out['v1']['test']['cost'] / out['rule']['test']['cost']),
                 'v2_below_rule_pct': 100 * (1 - out['v2']['test']['cost'] / out['rule']['test']['cost'])}


# --- development decisions are made on the VALIDATION weeks; the test weeks are opened once, for Model 2 and the rule
tv = {}
tv['rule'] = rt['val']
tv['rule_cost'] = cost_per_1000(rt['val']); tv['rule_rec'] = prf(rt['val'])[1]; tv['rule_prec'] = prf(rt['val'])[0]
tv['rule_auc'] = auc(D['dist'][va], y[va])
t1v = table((s1[va] >= T1).astype(int), y[va])
tv['v1_cost'] = cost_per_1000(t1v); tv['v1_auc'] = auc(s1[va], y[va]); tv['v1_below_rule_pct'] = 100 * (1 - tv['v1_cost'] / tv['rule_cost'])
tv['v2_cost'] = cost_per_1000(table((s2[va] >= T2).astype(int), y[va])); tv['v2_auc'] = auc(s2[va], y[va])
tv['bar_val'] = 0.8 * tv['rule_cost']
zbv = va & (D['zone_b'] == 1)
tv['zone_b_val'] = {'n': int(zbv.sum()), 'v1_rec': prf(table((s1[zbv] >= T1).astype(int), y[zbv]))[1], 'v2_rec': prf(table((s2[zbv] >= T2).astype(int), y[zbv]))[1]}
tv['none_cost'] = 1000 * C_FN * float(y[va].mean())
tv['leak'] = {'auc_with_wait': auc(s3[va], y[va]), 'auc_wait_unknown': auc(s3_real[va], y[va]), 't': best_t(s3, va, C_FN)[1]}
T3v = tv['leak']['t']
tv['leak']['cost_offline'] = cost_per_1000(table((s3[va] >= T3v).astype(int), y[va]))
tv['leak']['cost_real'] = cost_per_1000(table((s3_real[va] >= T3v).astype(int), y[va]))
tv['leak']['flag_off'] = float((s3[va] >= T3v).mean()); tv['leak']['flag_real'] = float((s3_real[va] >= T3v).mean())
out['dev'] = tv

# --- live: costs over the three ACTING weeks (22 to 24); week 21 is shadow (nobody acts)
ac = mask(22, 24)
fl_ac = (s2[ac] >= T2).astype(int); y_ac = y[ac]
tac = table(fl_ac, y_ac); trl = table((D['dist'][ac] >= K).astype(int), y_ac)
out['acting'] = {'n': int(ac.sum()), 'late_rate': float(y_ac.mean()), 'model_cost': cost_per_1000(tac), 'rule_cost': cost_per_1000(trl),
                 'none_cost': 1000 * C_FN * float(y_ac.mean()), 'model_tab': tac, 'rule_tab': trl,
                 'rule_rec': prf(trl)[1], 'model_rec': prf(tac)[1], 'long_late_rate': float(y[ac & (D['dist'] >= 4)].mean())}
sh = mask(21, 21)
tsh = table((s2[sh] >= T2).astype(int), y[sh])
out['shadow'] = {'n': int(sh.sum()), 'late_rate': float(y[sh].mean()), 'tab': tsh, 'cost_if_acted': cost_per_1000(tsh), 'cost_no_one_acts': 1000 * C_FN * float(y[sh].mean())}

# --- what moved in the live weeks: expected late rate of the generator on a large sample, one change at a time
def expected_rate(rain_p, closure, n=400000, seed=5):
    r = np.random.default_rng(seed)
    dist = np.clip(r.gamma(3.0, 1.1, n), 0.3, 15.0)
    peak = (r.random(n) < 0.45).astype(float); rain = (r.random(n) < rain_p).astype(float)
    queue = r.poisson(4, n) + 3 * peak; zone_b = (r.random(n) < 0.15).astype(float)
    cl = ((dist >= 4.0) & closure).astype(float)
    lg = -4.9 + 0.28 * dist + 0.8 * rain + 0.55 * peak + 0.10 * queue + 0.55 * zone_b * dist + 0.9 * cl
    return float((1 / (1 + np.exp(-lg))).mean())
base = expected_rate(0.20, False)
out['shift'] = {'base': base, 'rain_only': expected_rate(0.45, False), 'closure_only': expected_rate(0.20, True), 'both': expected_rate(0.45, True)}

# --- a tiny table for the lesson's NumPy cell: validation confusion counts at 8 thresholds for model v2
CELL_T = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6]
out['cell'] = {str(t): list(table((s2[va] >= t).astype(int), y[va])) for t in CELL_T}

# --- model card sketch numbers: data sizes
out['sizes'] = {'train_n': int(tr.sum()), 'val_n': int(va.sum()), 'test_n': int(te.sum()), 'live_n': int(lv.sum())}

def clean(o):
    if isinstance(o, dict): return {k: clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)): return [clean(v) for v in o]
    if isinstance(o, (np.floating,)): return float(o)
    if isinstance(o, (np.integer,)): return int(o)
    return o

out['_licence'] = 'Synthetic data generated by scripts/p12-1-case.py (seed 1201); no third-party data. CC0.'
out = clean(out)
with open('src/widgets/engineering/lifecycleData.json', 'w') as f:
    json.dump(out, f, indent=1, sort_keys=True)
print(json.dumps({k: v for k, v in out.items() if k not in ('v1', 'v2', 'cell')}, indent=1)[:6000])
for k in ('v1', 'v2'):
    print(k, {a: b for a, b in out[k].items() if a not in ('grid_val',)})
