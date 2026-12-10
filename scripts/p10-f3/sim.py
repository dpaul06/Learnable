"""P10.F3 run (b): a SIMULATION (not a benchmark) of batching and KV-cache allocation.

Model of time: one iteration = one decode step in which every running request writes one token. The cost of an iteration is
treated as the same whatever the batch (a memory-bound step, P10.B8), prefill is ignored (it is one extra iteration of work
for each request and does not change the comparisons). Request lengths are drawn from an invented distribution, stated here:
  prompt tokens  ~ lognormal(median 150, sigma 0.9), clipped to 8..1500
  output tokens  ~ lognormal(median 120, sigma 0.9), clipped to 1..1000   (the request ends after this many tokens)
This is not data from any real service. Fixed seed.
"""
import json, math
import numpy as np

rng = np.random.default_rng(2024)


def draw(n):
    p = np.clip(np.exp(rng.normal(math.log(150), 0.9, n)), 8, 1500).astype(int)
    o = np.clip(np.exp(rng.normal(math.log(120), 0.9, n)), 1, 1000).astype(int)
    return p, o


N = 4000
P, O = draw(N)
res = dict(n_requests=N, prompt=dict(mean=float(P.mean()), median=float(np.median(P)), p95=float(np.percentile(P, 95)), max=int(P.max())),
           output=dict(mean=float(O.mean()), median=float(np.median(O)), p95=float(np.percentile(O, 95)), max=int(O.max())))


# ---- 1. static against continuous batching, B slots, all requests waiting at time 0
def static(O, B):
    its = 0
    comp = []
    for i in range(0, len(O), B):
        g = O[i:i + B]
        m = int(g.max())
        its += m
        comp += [(its - m) + m] * len(g)  # every request in the batch returns when the batch ends
    return its, comp


def continuous(O, B):
    queue = list(range(len(O)))[::-1]
    run = {}  # slot -> remaining
    t = 0
    comp = [0] * len(O)
    tokens = 0
    slots = [None] * B
    rem = [0] * B
    while queue or any(s is not None for s in slots):
        for j in range(B):
            if slots[j] is None and queue:
                r = queue.pop()
                slots[j] = r
                rem[j] = int(O[r])
        t += 1
        for j in range(B):
            if slots[j] is not None:
                tokens += 1
                rem[j] -= 1
                if rem[j] == 0:
                    comp[slots[j]] = t
                    slots[j] = None
    return t, comp, tokens


res['batching'] = {}
for B in [8, 32]:
    its_s, comp_s = static(O, B)
    its_c, comp_c, tok = continuous(O, B)
    tot = int(O.sum())
    # time each request spends in service (from the moment its slot starts to the moment it returns)
    svc_static = float(np.mean(np.concatenate([[O[i:i + B].max()] * len(O[i:i + B]) for i in range(0, N, B)])))
    res['batching'][B] = dict(tokens=tot, static_iterations=its_s, continuous_iterations=its_c,
                              static_tokens_per_iteration=tot / its_s, continuous_tokens_per_iteration=tot / its_c,
                              static_slot_utilisation=tot / (its_s * B), continuous_slot_utilisation=tot / (its_c * B),
                              speedup=its_s / its_c, mean_service_static=svc_static, mean_service_continuous=float(O.mean()),
                              mean_output=float(O.mean()), mean_max_output_in_batch=svc_static)
    print('batching B', B, res['batching'][B])

# ---- the 8-request, 8-slot... small example for the widget: 4 slots, 10 requests
small_O = [6, 2, 9, 3, 4, 8, 2, 5, 3, 7]
for B in [4]:
    its_s, _ = static(np.array(small_O), B)
    its_c, _, _ = continuous(np.array(small_O), B)
    res['small'] = dict(O=small_O, B=B, static=its_s, continuous=its_c, tokens=sum(small_O))
    print('small', res['small'])


# ---- 2. memory: contiguous reservation against paged blocks, continuous batching with a memory capacity
WATERMARK = 0  # blocks kept free when admitting (set below)


def run_memory(P, O, cap_tokens, mode, reserve=2048, block=16, max_batch=256, horizon=None):
    """mode 'contiguous': reserve `reserve` tokens when a request starts. mode 'paged': blocks of `block` tokens, taken as needed;
    a request is admitted if its prompt blocks fit; if a block is needed and none is free, the newest request is sent back (its work is lost)."""
    n = len(O)
    queue = list(range(n))[::-1]
    active = []  # dicts
    t = 0
    done = 0
    gen_tokens = 0
    sum_batch = sum_alloc = sum_used = 0
    preempt = 0
    free_blocks = cap_tokens // block
    free_tokens = cap_tokens
    its = 0
    while done < n:
        # admit
        while queue and len(active) < max_batch:
            r = queue[-1]
            if mode == 'contiguous':
                if free_tokens < reserve:
                    break
                free_tokens -= reserve
                active.append(dict(r=r, len=int(P[r]), rem=int(O[r]), blocks=0))
            else:
                need = math.ceil(P[r] / block)
                if free_blocks < need + WATERMARK:
                    break
                free_blocks -= need
                active.append(dict(r=r, len=int(P[r]), rem=int(O[r]), blocks=need))
            queue.pop()
        # one decode iteration for every active request
        i = 0
        newly = []
        for a in list(active):
            if a not in active:
                continue
            if mode == 'paged' and a['len'] % block == 0 and a['len'] // block == a['blocks']:
                # the next token needs a new block
                if free_blocks == 0:
                    # preempt the newest request (lose its work), keep going
                    v = active[-1]
                    active.remove(v)
                    free_blocks += v['blocks']
                    queue.append(v['r'])
                    preempt += 1
                    if v is a:
                        continue
                    if free_blocks == 0:
                        continue
                free_blocks -= 1
                a['blocks'] += 1
            a['len'] += 1
            a['rem'] -= 1
            gen_tokens += 1
            if a['rem'] == 0:
                newly.append(a)
        for a in newly:
            active.remove(a)
            done += 1
            if mode == 'contiguous':
                free_tokens += reserve
            else:
                free_blocks += a['blocks']
        its += 1
        if its > 50 * n:
            break
        # statistics, only while the queue is not empty (steady state)
        if queue:
            used = sum(a['len'] for a in active)
            alloc = (reserve * len(active)) if mode == 'contiguous' else block * sum(a['blocks'] for a in active)
            sum_batch += len(active)
            sum_alloc += alloc
            sum_used += used
            t += 1
    return dict(iterations=its, tokens_written=gen_tokens, tokens_per_iteration=int(O.sum()) / its,
                mean_batch=sum_batch / max(t, 1), memory_holding_tokens=sum_used / max(sum_alloc, 1),
                memory_wasted=1 - sum_used / max(sum_alloc, 1), mean_allocated_share=sum_alloc / max(t, 1) / cap_tokens, preemptions=preempt)


res['memory'] = {}
n_mem = 1500
for cap in [32768, 65536]:
    c = run_memory(P[:n_mem], O[:n_mem], cap, 'contiguous')
    WATERMARK = int(0.05 * cap // 16)
    pg = run_memory(P[:n_mem], O[:n_mem], cap, 'paged')
    res['memory'][cap] = dict(contiguous=c, paged=pg, ratio=c['iterations'] / pg['iterations'])
    print('memory cap', cap, '\n contiguous', c, '\n paged', pg)

# ---- 3. block arithmetic: parallel sampling with copy-on-write, and prefix sharing
def blocks(n, b=16):
    return math.ceil(n / b)


plen, gen, nseq, b = 300, 100, 4, 16
copy = nseq * blocks(plen + gen, b)
# shared: the full blocks of the prompt are shared; the partly filled last prompt block is copied when first written
full = plen // b
shared = full + nseq * (blocks(plen + gen, b) - full)
res['cow'] = dict(prompt=plen, generated=gen, n=nseq, block=b, blocks_copied=copy, blocks_shared=shared, saving=1 - shared / copy,
                  tokens_copied=copy * b, tokens_shared=shared * b)
print('cow', res['cow'])

# ---- 4. waste from the last block only: mean over the lengths of the simulated requests
L = P + O
res['last_block_waste'] = {str(bs): float(np.mean(np.ceil(L / bs) * bs - L) / np.mean(np.ceil(L / bs) * bs)) for bs in [1, 16, 128]}
res['reserve_waste_2048'] = float(1 - np.mean(L) / 2048)
res['mean_total_len'] = float(np.mean(L))
print('waste', res['last_block_waste'], res['reserve_waste_2048'], res['mean_total_len'])
json.dump(res, open('sim_results.json', 'w'), indent=1)
