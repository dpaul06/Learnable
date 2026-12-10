"""P10.F3 run (a): speculative decoding with a real draft/target pair on a CPU.

Usage: python3 run_sd.py   -> sd_results.json (everything the lesson quotes) and a log on stdout.
Draft SmolLM2-135M-Instruct, target SmolLM2-360M-Instruct, float32, 6 threads, batch size 1, no GPU.
"""
import json, time, sys
import numpy as np, torch
from sd_lib import *

N_NEW = 48
KS = [1, 2, 3, 4, 5, 6]
SAMPLE_SEEDS = [0, 1]
tok, tgt, dft = load()


def chat(text):
    return tok.apply_chat_template([{'role': 'user', 'content': text}], add_generation_prompt=True, tokenize=False)


PROMPTS = {
    'austen': "It is a truth universally acknowledged, that a single man in possession of a good fortune,",
    'melville': "Call me Ishmael. Some years ago, never mind how long precisely, having little or no money in my purse,",
    'carroll': "Alice was beginning to get very tired of sitting by her sister on the bank, and of having nothing to do:",
    'lincoln': "Four score and seven years ago our fathers brought forth on this continent, a new nation,",
    'chat_france': chat("What is the capital of France, and why is it famous?"),
    'chat_guitar': chat("Give three tips for learning to play the guitar."),
}
ids = {n: tok(t, return_tensors='pt', add_special_tokens=False).input_ids[0].tolist() for n, t in PROMPTS.items()}
res = dict(models=dict(target=TARGET, draft=DRAFT), n_new=N_NEW, prompts={n: len(v) for n, v in ids.items()}, threads=torch.get_num_threads())
t_start = time.time()

# 1. plain target decoding (greedy and sampled): reference outputs and time
ref, plain_t = {}, {}
for n, p in ids.items():
    ref[n], plain_t[n] = plain_greedy(tgt, p, N_NEW)
    print('plain greedy', n, round(plain_t[n], 2), 's', flush=True)
res['plain_greedy_s'] = plain_t
res['plain_greedy_s_per_token'] = float(np.sum(list(plain_t.values())) / (N_NEW * len(ids)))

# 2. greedy verification: output must equal the target's greedy output
g = {}
for k in KS:
    emitted, rounds, tt, td, same = 0, 0, 0.0, 0.0, 0
    accs, drafted, accepted = [], 0, 0
    wall = 0.0
    for n, p in ids.items():
        t0 = time.perf_counter()
        out, st = spec_generate(tgt, dft, p, N_NEW, k, 'greedy', np.random.default_rng(0))
        wall += time.perf_counter() - t0
        same += int(out[:N_NEW] == ref[n])
        emitted += sum(r['emitted'] for r in st['rounds'])
        rounds += len(st['rounds'])
        tt += st['t_tgt']
        td += st['t_dft']
        for r in st['rounds']:
            drafted += len(r['drafts'])
            accepted += r['acc']
    g[k] = dict(same=same, of=len(ids), emitted=emitted, rounds=rounds, tokens_per_pass=emitted / rounds,
                accept_per_draft=accepted / drafted, t_tgt=tt, t_dft=td, wall=wall,
                wall_per_token=wall / emitted)
    print('greedy k', k, g[k], flush=True)
res['greedy'] = g

# 3. exact rejection sampling at temperature 1
s = {}
for k in KS:
    emitted, rounds, tt, td, wall = 0, 0, 0.0, 0.0, 0.0
    drafted = accepted = 0
    per_prompt = {}
    for n, p in ids.items():
        pe = pr = 0
        for seed in SAMPLE_SEEDS:
            t0 = time.perf_counter()
            out, st = spec_generate(tgt, dft, p, N_NEW, k, 'sample', np.random.default_rng(1000 * k + seed))
            wall += time.perf_counter() - t0
            e = sum(r['emitted'] for r in st['rounds'])
            emitted += e
            rounds += len(st['rounds'])
            pe += e
            pr += len(st['rounds'])
            tt += st['t_tgt']
            td += st['t_dft']
            for r in st['rounds']:
                drafted += len(r['drafts'])
                accepted += r['acc']
        per_prompt[n] = pe / pr
    s[k] = dict(emitted=emitted, rounds=rounds, tokens_per_pass=emitted / rounds, accept_per_draft=accepted / drafted,
                t_tgt=tt, t_dft=td, wall=wall, wall_per_token=wall / emitted, per_prompt=per_prompt)
    print('sample k', k, s[k], flush=True)
res['sample'] = s

# 4. plain sampling time per token (same prompts, two seeds), for the speedup column
t_plain = 0.0
cnt = 0
for n, p in ids.items():
    for seed in SAMPLE_SEEDS:
        rng = np.random.default_rng(77 + seed)
        cache = DynamicCache()
        feed = list(p)
        t0 = time.perf_counter()
        for _ in range(N_NEW):
            pr = fwd(tgt, cache, feed)[-1]
            feed = [sample(pr, rng)]
        t_plain += time.perf_counter() - t0
        cnt += N_NEW
res['plain_sample_s_per_token'] = t_plain / cnt
print('plain sample s/token', res['plain_sample_s_per_token'], flush=True)

# 5. alpha = mean over positions of beta = sum_x min(p(x), q(x)), measured on text sampled from the target (T=1) and on its greedy text
alpha = {}
for mode in ['sample', 'greedy']:
    betas, agree, ent_p = [], [], []
    for n, p in ids.items():
        for seed in ([0, 1] if mode == 'sample' else [0]):
            if mode == 'sample':
                rng = np.random.default_rng(500 + seed)
                cache = DynamicCache()
                feed, cont = list(p), []
                for _ in range(N_NEW):
                    pr = fwd(tgt, cache, feed)[-1]
                    d = sample(pr, rng)
                    cont.append(d)
                    feed = [d]
            else:
                cont = ref[n]
            full = p + cont
            P = fwd(tgt, DynamicCache(), full)[len(p) - 1:-1]  # distributions that predicted cont[0..]
            Q = fwd(dft, DynamicCache(), full)[len(p) - 1:-1]
            betas += list(np.minimum(P, Q).sum(1))
            agree += list(P.argmax(1) == Q.argmax(1))
            ent_p += list(-(P * np.log(np.maximum(P, 1e-300))).sum(1))
    alpha[mode] = dict(beta_mean=float(np.mean(betas)), beta_sd=float(np.std(betas)), argmax_agree=float(np.mean(agree)),
                       n=len(betas), mean_entropy_target=float(np.mean(ent_p)))
    print('alpha', mode, alpha[mode], flush=True)
res['alpha'] = alpha


def pred(a, k):
    return (1 - a ** (k + 1)) / (1 - a)


res['formula'] = {mode: {k: pred(alpha[mode]['beta_mean' if mode == 'sample' else 'argmax_agree'], k) for k in KS} for mode in ['sample', 'greedy']}
print('formula', res['formula'], flush=True)

# 6. cost ratio c: time of one draft step against one target step, with a cache of ~150 tokens
def step_time(model, n_ctx, n_feed, reps=9):
    p = ids['austen'] * 3
    p = (p * 5)[:n_ctx]
    ts = []
    for _ in range(reps):
        cache = DynamicCache()
        fwd(model, cache, p)
        t0 = time.perf_counter()
        fwd(model, cache, [p[0]] * n_feed)
        ts.append(time.perf_counter() - t0)
    return float(np.median(ts))


cost = {}
for name, m in [('target', tgt), ('draft', dft)]:
    cost[name] = {str(nf): step_time(m, 150, nf) for nf in [1, 2, 4, 7, 16, 32]}
res['pass_time_s'] = cost
res['c_ratio'] = cost['draft']['1'] / cost['target']['1']
print('pass times', cost, 'c', res['c_ratio'], flush=True)
res['seconds_total'] = time.time() - t_start
json.dump(res, open('sd_results.json', 'w'), indent=1)
print('done', res['seconds_total'])
