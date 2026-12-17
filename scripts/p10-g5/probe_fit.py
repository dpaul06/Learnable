import sys, json, numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
d = np.load(sys.argv[1] + '/probe_data.npz'); X, Y, T = d['X'], d['Y'], d['T']
n = len(Y); rng = np.random.default_rng(0)
cut = int(0.7 * n); tr = np.arange(n) < cut; te = ~tr
print('n', n, 'train', tr.sum(), 'test', te.sum(), 'in-quote rate', Y.mean(), 'test rate', Y[te].mean())
rate = Y[tr].mean()
cmap = {t: int(rng.random() < rate) for t in np.unique(T)}
C = np.array([cmap[t] for t in T])
res = []
for C_reg in [1.0, 0.01]:
    for layer in [0, 2, 4, 6, 8, 10, 12]:
        xs = StandardScaler().fit(X[tr, layer]).transform(X[:, layer])
        out = []
        for lab in (Y, C):
            clf = LogisticRegression(C=C_reg, max_iter=3000).fit(xs[tr], lab[tr])
            out.append((clf.score(xs[tr], lab[tr]), clf.score(xs[te], lab[te])))
        r = dict(C=C_reg, layer=layer, real_train=out[0][0], real_test=out[0][1], ctl_train=out[1][0], ctl_test=out[1][1])
        res.append(r)
        print(r, 'sel %.3f' % (out[0][1] - out[1][1]), flush=True)
json.dump(res, open(sys.argv[1] + '/probe_res.json', 'w'))
