"""P10.F2 run (a): a Hinton-style distillation experiment on scikit-learn's 8x8 digits (offline, CPU).

Teacher: MLP 64-256-256-10 with dropout. Student: MLP 64-H-10, trained on the same small training set with
  hard labels, soft targets at several temperatures (with and without the hard loss), logit matching,
  and label smoothing. Test set: 600 examples never used in training. Several seeds.
Usage: python3 digits_kd.py [n_seeds] [n_train] [hidden] [out.json] > digits_log.txt
"""
import json, sys, time
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
from sklearn.datasets import load_digits

torch.set_num_threads(4)
SEEDS = int(sys.argv[1]) if len(sys.argv) > 1 else 20
N_TRAIN = int(sys.argv[2]) if len(sys.argv) > 2 else 300
H = int(sys.argv[3]) if len(sys.argv) > 3 else 16
OUT = sys.argv[4] if len(sys.argv) > 4 else 'digits_results.json'
N_TEST = 600
X_all, y_all = load_digits(return_X_y=True)
X_all = torch.tensor(X_all / 16.0, dtype=torch.float32)
y_all = torch.tensor(y_all)


def mlp(sizes, drop=0.0):
    layers = []
    for i in range(len(sizes) - 1):
        layers.append(nn.Linear(sizes[i], sizes[i + 1]))
        if i < len(sizes) - 2:
            layers += [nn.ReLU()] + ([nn.Dropout(drop)] if drop else [])
    return nn.Sequential(*layers)


def train(model, X, loss_fn, steps, lr=0.01, wd=0.0):
    opt = torch.optim.Adam(model.parameters(), lr=lr, weight_decay=wd)
    for _ in range(steps):
        model.train()
        opt.zero_grad()
        loss_fn(model(X)).backward()
        opt.step()
    model.eval()
    return model


def kd_loss(z_s, z_t, y, T, alpha):
    """alpha * T^2 * KL(p_T || q_T) + (1 - alpha) * CE(y, q_1). Batch mean."""
    soft = F.kl_div(F.log_softmax(z_s / T, 1), F.softmax(z_t / T, 1), reduction='batchmean') * T * T
    return alpha * soft + (1 - alpha) * F.cross_entropy(z_s, y) if alpha < 1 else soft


CONFIGS = [  # name, kind, T, alpha
    ('hard labels', 'hard', 1, 0),
    ('label smoothing 0.1', 'ls', 1, 0),
    ('soft T=1', 'kd', 1, 1.0),
    ('soft T=2', 'kd', 2, 1.0),
    ('soft T=4', 'kd', 4, 1.0),
    ('soft T=8', 'kd', 8, 1.0),
    ('soft T=20', 'kd', 20, 1.0),
    ('hard + soft T=4 (alpha 0.5)', 'kd', 4, 0.5),
    ('hard + soft T=2 (alpha 0.5)', 'kd', 2, 0.5),
    ('logit matching', 'logit', 1, 1.0),
]


def run_seed(seed):
    g = torch.Generator().manual_seed(seed)
    perm = torch.randperm(len(y_all), generator=g)
    tr, te = perm[:N_TRAIN], perm[-N_TEST:]
    Xtr, ytr, Xte, yte = X_all[tr], y_all[tr], X_all[te], y_all[te]
    torch.manual_seed(1000 + seed)
    teacher = train(mlp([64, 256, 256, 10], 0.3), Xtr, lambda z: F.cross_entropy(z, ytr), 400, 0.005, 1e-4)
    with torch.no_grad():
        zt_tr, zt_te = teacher(Xtr), teacher(Xte)
    res = {'teacher': dict(acc=(zt_te.argmax(1) == yte).float().mean().item(), agree=1.0,
                           nll=F.cross_entropy(zt_te, yte).item(), train_acc=(zt_tr.argmax(1) == ytr).float().mean().item(),
                           mean_p_true=F.softmax(zt_tr, 1)[torch.arange(N_TRAIN), ytr].mean().item(),
                           H_train=-(F.softmax(zt_tr, 1) * F.log_softmax(zt_tr, 1)).sum(1).mean().item())}
    for name, kind, T, alpha in CONFIGS:
        torch.manual_seed(2000 + seed)  # same student initialisation for every config
        s = mlp([64, H, 10])
        if kind == 'hard':
            fn = lambda z: F.cross_entropy(z, ytr)
        elif kind == 'ls':
            fn = lambda z: F.cross_entropy(z, ytr, label_smoothing=0.1)
        elif kind == 'logit':
            fn = lambda z: F.mse_loss(z, zt_tr)
        else:
            fn = lambda z, T=T, a=alpha: kd_loss(z, zt_tr, ytr, T, a)
        train(s, Xtr, fn, 400, 0.01)
        with torch.no_grad():
            z = s(Xte)
        res[name] = dict(acc=(z.argmax(1) == yte).float().mean().item(), agree=(z.argmax(1) == zt_te.argmax(1)).float().mean().item(),
                         nll=F.cross_entropy(z, yte).item())
    return res


t0 = time.time()
rows = [run_seed(s) for s in range(SEEDS)]
names = ['teacher'] + [c[0] for c in CONFIGS]
out = {'n_train': N_TRAIN, 'n_test': N_TEST, 'student_hidden': H, 'seeds': SEEDS, 'configs': {}}
print(f'digits: train {N_TRAIN}, test {N_TEST}, student 64-{H}-10, {SEEDS} seeds, {time.time()-t0:.1f} s')
base = np.array([r['hard labels']['acc'] for r in rows])
for n in names:
    a = np.array([r[n]['acc'] for r in rows]); ag = np.array([r[n]['agree'] for r in rows]); nl = np.array([r[n]['nll'] for r in rows])
    diff = a - base
    out['configs'][n] = dict(acc_mean=a.mean(), acc_std=a.std(ddof=1), agree_mean=ag.mean(), nll_mean=nl.mean(), nll_std=nl.std(ddof=1),
                              diff_mean=diff.mean(), diff_std=diff.std(ddof=1), wins=int((diff > 0).sum()), ties=int((diff == 0).sum()),
                              losses=int((diff < 0).sum()), accs=a.tolist())
    print(f'{n:30s} acc {a.mean()*100:6.2f} +- {a.std(ddof=1)*100:4.2f}  agree {ag.mean()*100:6.2f}  nll {nl.mean():.3f}  vs hard {diff.mean()*100:+.2f} (W{(diff>0).sum()} T{(diff==0).sum()} L{(diff<0).sum()})')
out['teacher_train'] = {k: float(np.mean([r['teacher'][k] for r in rows])) for k in ['train_acc', 'mean_p_true', 'H_train']}
print('teacher on its training set', out['teacher_train'])
json.dump(out, open(OUT, 'w'), indent=1)
