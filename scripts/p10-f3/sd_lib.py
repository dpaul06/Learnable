"""P10.F3 speculative decoding, from scratch, CPU, batch size 1.

Draft: HuggingFaceTB/SmolLM2-135M-Instruct. Target: HuggingFaceTB/SmolLM2-360M-Instruct (same 49,152-token vocabulary).
Both greedy verification and the exact rejection-sampling rule (Leviathan et al. 2023, Chen et al. 2023).
"""
import time
import numpy as np, torch
from transformers import AutoModelForCausalLM, AutoTokenizer, DynamicCache

torch.set_num_threads(6)
TARGET = 'HuggingFaceTB/SmolLM2-360M-Instruct'
DRAFT = 'HuggingFaceTB/SmolLM2-135M-Instruct'


def load():
    tok = AutoTokenizer.from_pretrained(TARGET)
    assert tok.get_vocab() == AutoTokenizer.from_pretrained(DRAFT).get_vocab()
    tgt = AutoModelForCausalLM.from_pretrained(TARGET, torch_dtype=torch.float32).eval()
    dft = AutoModelForCausalLM.from_pretrained(DRAFT, torch_dtype=torch.float32).eval()
    return tok, tgt, dft


@torch.no_grad()
def fwd(model, cache, toks):
    """Feed toks (list of ids) after the cache; return probabilities (len(toks) x V, float64 numpy) at temperature 1."""
    x = torch.tensor([toks])
    out = model(x, past_key_values=cache, use_cache=True)
    return torch.softmax(out.logits[0].double(), -1).numpy()


def sample(p, rng):
    return int(rng.choice(len(p), p=p / p.sum()))


def spec_generate(tgt, dft, prompt, n_new, k, mode, rng, trace=None):
    """Generate at least n_new tokens (the last round may overshoot). mode 'greedy' or 'sample'.
    Returns (new tokens, stats) with one record per round (= one target pass)."""
    ctx = list(prompt)
    tc, dc = DynamicCache(), DynamicCache()
    n_t = 0
    n_d = 0
    t_tgt = t_dft = 0.0
    rounds = []
    while len(ctx) - len(prompt) < n_new:
        old = len(ctx)
        t0 = time.perf_counter()
        qs, ds = [], []
        feed = ctx[n_d:]
        for i in range(k):
            q = fwd(dft, dc, feed)[-1]
            d = int(q.argmax()) if mode == 'greedy' else sample(q, rng)
            qs.append(q)
            ds.append(d)
            feed = [d]
        n_d = old + k - 1  # the draft cache holds ctx and d_1..d_{k-1}
        t_dft += time.perf_counter() - t0
        t0 = time.perf_counter()
        ps = fwd(tgt, tc, ctx[n_t:] + ds)[-(k + 1):]
        t_tgt += time.perf_counter() - t0
        acc = 0
        rec = []
        fix = None
        for i in range(k):
            p, q, d = ps[i], qs[i], ds[i]
            if mode == 'greedy':
                top = int(p.argmax())
                ok = d == top
                rec.append(dict(d=d, p=float(p[d]), q=float(q[d]), top=top, ok=ok))
                if ok:
                    acc += 1
                    continue
                fix = top
                break
            u = float(rng.random())
            ratio = min(1.0, float(p[d] / q[d]))
            ok = u < ratio
            rec.append(dict(d=d, p=float(p[d]), q=float(q[d]), u=u, ok=ok))
            if ok:
                acc += 1
                continue
            r = np.maximum(p - q, 0.0)
            fix = sample(r, rng)
            break
        if fix is None:  # all k accepted: one extra token from the target's last distribution
            p = ps[k]
            fix = int(p.argmax()) if mode == 'greedy' else sample(p, rng)
            kind = 'bonus'
        else:
            kind = 'fix'
        ctx += ds[:acc] + [fix]
        n_t = old + acc
        tc.crop(n_t)
        n_d = min(n_d, old + acc)
        dc.crop(n_d)
        rounds.append(dict(acc=acc, emitted=acc + 1, drafts=rec, extra=fix, kind=kind, drafted=list(ds)))
        if trace is not None:
            trace.append(rounds[-1])
    return ctx[len(prompt):], dict(rounds=rounds, t_tgt=t_tgt, t_dft=t_dft)


def plain_greedy(model, prompt, n_new):
    cache = DynamicCache()
    feed = list(prompt)
    out = []
    t0 = time.perf_counter()
    for _ in range(n_new):
        p = fwd(model, cache, feed)[-1]
        d = int(p.argmax())
        out.append(d)
        feed = [d]
    return out, time.perf_counter() - t0
