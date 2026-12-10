"""P10.F2 run (b): what soft targets contain, measured on a real language-model pair (CPU, inference only).

Teacher: HuggingFaceTB/SmolLM2-360M-Instruct. Student: HuggingFaceTB/SmolLM2-135M-Instruct (same tokenizer, 49,152 tokens).
Text: Project Gutenberg #1342, Pride and Prejudice (public domain in the US), 8 windows of 256 tokens from the middle of the book.
The two models were trained separately (this is NOT a distilled pair): the run measures distributions, it trains nothing.
Usage: python3 lm_soft_targets.py <path to pg1342.txt>   -> lm_results.json (statistics) and ../../src/widgets/llm/distillData.json (widget)
"""
import json, sys, time
import numpy as np, torch, torch.nn.functional as F
from transformers import AutoModelForCausalLM, AutoTokenizer

torch.set_num_threads(6)
TEACHER, STUDENT = 'HuggingFaceTB/SmolLM2-360M-Instruct', 'HuggingFaceTB/SmolLM2-135M-Instruct'
WIN, NWIN, START_CHAR = 256, 8, 300_000
text = open(sys.argv[1], encoding='utf-8').read()
text = text[START_CHAR:START_CHAR + 40_000].replace('\r\n', '\n')
tok = AutoTokenizer.from_pretrained(TEACHER)
assert tok.get_vocab() == AutoTokenizer.from_pretrained(STUDENT).get_vocab()
ids = tok(text, return_tensors='pt').input_ids[0]
ids = ids[:WIN * NWIN].view(NWIN, WIN)
print('tokens', ids.numel(), 'windows', ids.shape)


def logits_of(name):
    m = AutoModelForCausalLM.from_pretrained(name, torch_dtype=torch.float32).eval()
    out = []
    with torch.no_grad():
        for w in ids:
            out.append(m(w[None]).logits[0].float())
    return torch.stack(out)  # NWIN x WIN x V


t0 = time.time()
zt = logits_of(TEACHER)
zs = logits_of(STUDENT)
print(f'forward passes {time.time()-t0:.1f} s')
# predictions at positions 0..WIN-2 of each window; target is the next token
zt, zs = zt[:, :-1].reshape(-1, zt.shape[-1]), zs[:, :-1].reshape(-1, zs.shape[-1])
y = ids[:, 1:].reshape(-1)
N, V = zt.shape
print('positions', N, 'vocabulary', V)

res = {'teacher': TEACHER, 'student': STUDENT, 'positions': int(N), 'vocab': int(V), 'tokens_per_window': WIN, 'windows': NWIN, 'start_char': START_CHAR}


def stats_T(T):
    p = F.softmax(zt / T, 1)
    H = -(p * torch.log(p.clamp_min(1e-30))).sum(1)
    top = p.max(1).values
    return p, H, top


for T in [1, 2, 4]:
    p, H, top = stats_T(T)
    logq = F.log_softmax(zs / T, 1)
    kl = (p * (torch.log(p.clamp_min(1e-30)) - logq)).sum(1)
    res[f'T{T}'] = dict(entropy_mean=H.mean().item(), top1_mean=top.mean().item(), outside_top1_mean=(1 - top).mean().item(),
                        eff_tokens=float(np.exp(H.mean().item())), kl_mean=kl.mean().item(), kl_T2_mean=(T * T * kl).mean().item())
p1, H1, top1 = stats_T(1)
res['teacher_top1_above_0.9'] = (top1 > 0.9).float().mean().item()
res['teacher_top1_below_0.5'] = (top1 < 0.5).float().mean().item()
srt = p1.sort(1, descending=True).values
res['outside_top5_mean'] = (1 - srt[:, :5].sum(1)).mean().item()
res['outside_top10_mean'] = (1 - srt[:, :10].sum(1)).mean().item()
res['tokens_for_90pct_median'] = float((srt.cumsum(1) < 0.9).sum(1).float().add(1).median().item())
res['teacher_nll_true_token'] = F.cross_entropy(zt, y).item()
res['student_nll_true_token'] = F.cross_entropy(zs, y).item()
res['teacher_top1_is_true'] = (zt.argmax(1) == y).float().mean().item()
res['student_top1_is_true'] = (zs.argmax(1) == y).float().mean().item()
res['student_top1_is_teacher_top1'] = (zs.argmax(1) == zt.argmax(1)).float().mean().item()
# how much of the teacher's soft target does a hard label leave out: teacher entropy is the cross-entropy a perfect student would still have on the soft targets.
res['true_token_in_teacher_top5'] = (zt.topk(5, 1).indices == y[:, None]).any(1).float().mean().item()

# the gradient of the soft term with respect to the student's logits: rms over positions and tokens, with and without T^2
g = {}
for T in [1, 2, 4, 8, 16]:
    p = F.softmax(zt / T, 1)
    q = F.softmax(zs / T, 1)
    grad = (q - p) / T            # d KL(p_T || q_T) / d z_s, per position
    g[T] = dict(rms=grad.pow(2).sum(1).sqrt().mean().item(), rms_scaled=(grad * T * T).pow(2).sum(1).sqrt().mean().item())
res['grad_norm'] = {str(k): v for k, v in g.items()}
# autograd check of the formula on 64 positions
zq = zs[:64].clone().requires_grad_(True)
Tt = 4.0
F.kl_div(F.log_softmax(zq / Tt, 1), F.softmax(zt[:64] / Tt, 1), reduction='sum').backward()
res['grad_formula_max_abs_err'] = (zq.grad - (F.softmax(zq / Tt, 1) - F.softmax(zt[:64] / Tt, 1)) / Tt).abs().max().item()
# Hinton's high-T approximation (z_i - v_i)/(N T^2) with zero-mean logits, N = vocabulary size
for T in [8, 16, 64]:
    zc, vc = zs - zs.mean(1, keepdim=True), zt - zt.mean(1, keepdim=True)
    exact = (F.softmax(zs / T, 1) - F.softmax(zt / T, 1)) / T
    approx = (zc - vc) / (V * T * T)
    res[f'hinton_approx_T{T}_cosine'] = F.cosine_similarity(exact, approx, dim=1).mean().item()
    res[f'hinton_approx_T{T}_ratio'] = (exact.norm(dim=1) / approx.norm(dim=1)).mean().item()
print(json.dumps(res, indent=1))
json.dump(res, open('lm_results.json', 'w'), indent=1)

# ---- candidates for the widget: printed so one can be chosen by eye (make_json.py then recomputes the chosen positions) ----
H = stats_T(1)[1]
flat_ids = ids[:, :-1].reshape(-1)
cands = {}
for label, lo, hi in [('confident', 0.05, 0.35), ('some doubt', 1.2, 1.8), ('open', 2.6, 3.4)]:
    sel = [i for i in range(N) if lo <= H[i].item() <= hi and i % (WIN - 1) > 12]
    print('==', label, len(sel))
    for i in sel[::max(1, len(sel) // 14)][:14]:
        w, k = divmod(i, WIN - 1)
        ctx = tok.decode(ids[w, max(0, k - 9):k + 1])
        t3 = [(tok.decode(j), round(p1[i, j].item(), 3)) for j in p1[i].topk(3).indices.tolist()]
        s3 = [(tok.decode(j), round(F.softmax(zs[i], 0)[j].item(), 3)) for j in zs[i].topk(3).indices.tolist()]
        print(i, repr(ctx), '->', repr(tok.decode(y[i])), 'T', t3, 'S', s3, 'H', round(H[i].item(), 2))
