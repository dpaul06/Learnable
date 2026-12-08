# P10.B7: combines the recorded runs (out_<name>.json from p10-b7-stability-lab.py) into src/widgets/llm/stabilityData.json.
# Usage: P10B7_DIR=<folder with the out_*.json files> python3 p10-b7-make-json.py <output.json>
import os
import json, math, sys
import numpy as np

SP = "" if False else (os.environ.get('P10B7_DIR', '.') + '/')
BIN = 10
STEPS = 1500


def load(name):
    return json.load(open(SP + f"out_{name}.json"))


def binned(vals, how, n=STEPS, bin=BIN):
    out = []
    BIN_ = bin
    for i in range(0, n, BIN_):
        chunk = vals[i:i + BIN_]
        chunk = [c for c in chunk if c is not None]
        if len(chunk) < 1 or (i + BIN_ > len(vals) and i >= len(vals)):
            out.append(None)
            continue
        if i + BIN_ > len(vals):  # partial bin of a stopped run: drop it
            out.append(None)
            continue
        out.append(how(chunk))
    return out


def lr_series(cfg):
    lr, warm = cfg["lr"], cfg["warm"]
    return [lr * min(1, (it + 1) / warm) if warm else lr for it in range(cfg["steps"])]


def rnd(v, k=3):
    return None if v is None else round(float(v), k)


def run_entry(r, label, diag, n=STEPS, bin=BIN):
    loss = r["loss"][:n]
    stopped = None
    if loss and loss[-1] is None:
        stopped = len(loss) - 1
        loss = loss[:-1]
    finite = [x for x in loss]
    L = binned(finite, lambda c: sum(c) / len(c), n, bin)
    G = binned(r["gnorm"][:len(finite)], max, n, bin)
    if diag == "lr":
        D = binned(lr_series(r["cfg"])[:len(finite)], lambda c: c[-1], n, bin)
        D = [rnd(v, 6) for v in D]
    elif diag == "maxattn":
        D = binned(r["maxattn"][:len(finite)], max, n, bin)
    elif diag == "logz2":
        D = binned(r["logz2"][:len(finite)], lambda c: sum(c) / len(c), n, bin)
    else:
        D = [None] * len(L)
    fl = None if stopped is not None else float(np.mean(finite[-100:]))
    return dict(
        label=label,
        series=dict(loss=[rnd(v) for v in L], diag=[rnd(v, 4) if diag != "lr" else v for v in D], gnorm=[rnd(v, 2) for v in G]),
        finalLoss=rnd(fl),
        peakLoss=rnd(max(finite)),
        peakDiag=rnd(max([x for x in D if x is not None] or [0]), 4),
        stoppedAt=stopped,
        clipFrac=rnd(float(np.mean([g > 1.0 for g in r["gnorm"]])), 3),
    )


def main():
    A, B, C1, C2, C3, D1, D2, D3, D4 = [load(n) for n in ("A", "B", "C1", "C2", "C3", "D1", "D2", "D3", "D4")]
    sc = []
    def rise(r):
        l = r["loss"][:60]
        return max(l[t] - l[t - 1] for t in range(1, 60))
    f4, x4 = D4["3e-2-b999"], D4["3e-2-b999-clip"]
    sc.append(dict(
        id="spike", causeShort='One step with a gradient norm of 5.4 (its neighbours: about 1) at a learning rate of 0.03.', fixShort="Clip the global norm at 1.0: the clipped run's larger gradient (28.6) raised the loss by only 0.21.", short="Spike", title="Spike that recovers: one bad step, then back on the path",
        cause="At a learning rate of 0.03, one step with an unusually large gradient (norm %.1f, against about 1 for the steps around it) threw the weights somewhere bad, and the next step brought the loss back. Zoomed in: the first 60 steps, one point per step." % max(f4["gnorm"][:60]),
        fix="Clip the global norm at 1.0. The clipped run also met a large gradient, at step 7 (norm %.1f, five times larger), and its step had length 1: the loss rose by only %.2f. The two runs met their large gradients at different steps, so this shows what the cap does and is not a controlled test." % (max(x4["gnorm"][:60]), rise(x4)),
        published="The PaLM team saw about 20 such events in its largest model, lasting far longer than one step, with clipping at 1.0 switched on, and restarted from a checkpoint about 100 steps earlier, skipping 200 to 500 batches. We did not get a spike of that kind at this size.",
        diagKey="", diagLabel="", diagLog=False, view=dict(steps=60, bin=1),
        stat=dict(label="Largest one-step rise in loss", fail=round(rise(f4), 2), fixed=round(rise(x4), 2)),
        fail=run_entry(f4, "no clipping", "", 60, 1), fixed=run_entry(x4, "clip at 1.0", "", 60, 1)))
    sc.append(dict(
        id="slow-start", causeShort='Learning rate 0.01 from step 1: Adam moves every weight by about the learning rate at once.', fixShort='Linear warmup over 100 steps.', short="Slow start", title="Slow start: the loss falls, but far too slowly",
        cause="The learning rate is high (0.01) from the first step. Adam moves every weight by about the learning rate on step 1 (half the size of a typical starting weight), so the early steps are too large for a model that has learned nothing yet.",
        fix="Linear warmup: raise the learning rate from near zero to its peak over the first 100 steps.",
        published="Warmup is standard in the large published recipes: GPT-3 warms up over the first 375 million tokens and OPT-175B over 2,000 steps. The explanations that have support are Adam's noisy early second-moment estimate (Liu et al., 2019) and, for post-LN, large gradients near the output at initialisation (Xiong et al., 2020).",
        diagKey="lr", diagLabel="Learning rate", diagLog=False,
        fail=run_entry(D1["pre1e-2w0"], "no warmup", "lr"), fixed=run_entry(D1["pre1e-2w100"], "100-step warmup", "lr")))
    sc.append(dict(
        id="stalled", causeShort='Post-LN, learning rate 0.01, no warmup: the loss sits at the level of a character-frequency model.', fixShort='A 100-step warmup.', short="Stuck at the start", title="Stall: the loss stops at a level a character-count model would reach",
        cause="A post-LN model (the 2017 layout) with a learning rate of 0.01 and no warmup. After the first steps the loss stays near the level of a model that only knows how often each character occurs.",
        fix="The same 100-step warmup. Xiong et al. (2020) show that post-LN models have large gradients near the output at initialisation; pre-LN models do not.",
        published="Xiong et al. (2020) prove this for post-LN Transformers at initialisation and report that pre-LN models can be trained without warmup with comparable results.",
        diagKey="lr", diagLabel="Learning rate", diagLog=False,
        fail=run_entry(D2["post1e-2w0"], "no warmup, post-LN", "lr"), fixed=run_entry(D2["post1e-2w100"], "100-step warmup, post-LN", "lr")))
    sc.append(dict(
        id="attention-growth", causeShort='At learning rate 0.1 the attention scores reach the tens of thousands and the softmax becomes one-hot.', fixShort='QK-norm, which caps the scores.', short="Attention growth", title="Attention-logit growth: the scores explode and the loss stalls",
        cause="At a learning rate of 0.1 the query and key weights grow, and the attention scores (scaled dot products of queries and keys) reach the thousands. The softmax becomes one-hot and almost no gradient passes.",
        fix="QK-norm: apply LayerNorm to the queries and keys before the dot product, which caps the scores.",
        published="Dehghani et al. (2023) saw an 8-billion-parameter vision transformer diverge after a few thousand steps, with attention scores above 50,000, and stopped it with QK-norm. Wortsman et al. (2023) reproduced the effect in small models.",
        diagKey="maxattn", diagLabel="Largest attention score", diagLog=True,
        fail=run_entry(B["1e-1"], "no QK-norm", "maxattn"), fixed=run_entry(B["1e-1qk"], "QK-norm", "maxattn")))
    sc.append(dict(
        id="nan", causeShort='Float16 overflows above 65,504, and at learning rate 0.1 the activations get that large.', fixShort='bfloat16, which has the range of float32.', short="NaN", title="NaN: the run stops at one step",
        cause="Float16 cannot store numbers above 65,504; a larger result becomes infinite and then NaN. At a learning rate of 0.1 the activations grew to tens of thousands and more (the largest value leaving a block was between 22,000 and 142,000 in the last two steps). That is the most likely reason for the NaN; we did not trace the exact operation.",
        fix="Run the same model with bfloat16, which has the range of float32 (P10.B5). Loss scaling and keeping some operations in float32 are the other tools of that lesson.",
        published="BLOOM's team saw irreversible divergences in 104-billion-parameter runs in float16 and trained the final model in bfloat16 (Le Scao et al., 2022). OPT-175B's logbook shows a dynamic loss scalar that crashed to 0 around its divergences (Zhang et al., 2022).",
        diagKey="", diagLabel="", diagLog=False,
        fail=run_entry(D3["fp16-1e-1qk"], "float16", ""), fixed=run_entry(D3["bf16-1e-1qk"], "bfloat16", "")))
    sc.append(dict(
        id="logit-drift", causeShort='Nothing in the loss holds log Z down: log² Z averages about 50. No failure in this short run.', fixShort='Z-loss: 1e-4 · log² Z.', short="Logit drift", title="Quiet drift: the output level log Z is nowhere near 0",
        cause="Adding a constant to all logits changes neither the probabilities nor the loss, so nothing in the loss holds the level of the logits down. In this model without weight decay, log² Z averages about 50 (so log Z is about 7). This run did not fail in our short training: the tile shows the quantity z-loss controls.",
        fix="Z-loss: add 1e-4 · log² Z to the loss (PaLM's coefficient).",
        published="PaLM used this penalty and found it increased stability. Wortsman et al. (2023) describe output-logit divergence in models without weight decay, resolved by z-loss. ST-MoE's router z-loss is a different penalty on the router's logits.",
        diagKey="logz2", diagLabel="log Z squared", diagLog=True,
        fail=run_entry(C3["wd0-qk-1e-1"], "no z-loss", "logz2"), fixed=run_entry(C3["wd0-qk-1e-1-z"], "z-loss 1e-4", "logz2")))
    data = dict(bin=BIN, steps=STEPS, model="4 layers, width 128, 4 heads, characters as tokens", scenarios=sc, references={})
    return data


if __name__ == "__main__":
    d = main()
    json.dump(d, open(sys.argv[1], "w"), separators=(",", ":"))
    for s in d["scenarios"]:
        print(s["id"], "fail", s["fail"]["finalLoss"], s["fail"]["peakLoss"], s["fail"]["peakDiag"], s["fail"]["stoppedAt"], "| fix", s["fixed"]["finalLoss"], s["fixed"]["peakDiag"], "clip>1", s["fail"]["clipFrac"], s["fixed"]["clipFrac"])
