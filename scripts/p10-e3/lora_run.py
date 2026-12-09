"""P10.E3: LoRA by hand on SmolLM2-135M (CPU only).
Usage: python3 lora_run.py <mode> <steps> [lr] [alpha] [out]
mode: base | full | lora<r>   (e.g. lora4). Writes a JSON file with settings, loss curves and timings.
The task is invented by this script (not real data): 48 made-up weather stations, each with a keeper,
an altitude, a founding year and an instrument. A line states 3 or 4 of the facts in one of 4 templates."""
import sys, json, time, math, random
import numpy as np, torch, torch.nn as nn
from transformers import AutoModelForCausalLM, AutoTokenizer

torch.set_num_threads(8)
MODE, STEPS = sys.argv[1], int(sys.argv[2])
LR = float(sys.argv[3]) if len(sys.argv) > 3 else 1e-3
ALPHA = float(sys.argv[4]) if len(sys.argv) > 4 else 16.0
OUT = sys.argv[5] if len(sys.argv) > 5 else f"/tmp/run_{MODE}.json"
BATCH, VAL_LINES, EVAL_EVERY = 8, 64, 10
REPO = "HuggingFaceTB/SmolLM2-135M"

# ---------------- the invented world -----------------
w = random.Random(1234)
syl = ["or", "la", "ven", "mi", "ka", "tur", "se", "dan", "ri", "lo", "ba", "nu", "el", "ta", "go", "fi"]


def name():
    return (w.choice(syl) + w.choice(syl)).capitalize() + " " + (w.choice(syl) + w.choice(syl) + w.choice(syl)).capitalize()


codes = []
while len(codes) < 48:
    c = w.choice("ABCDEFGHJKLMNPRSTVWZ") + str(w.randint(1, 9))
    if c not in codes:
        codes.append(c)
INSTR = ["a mercury barometer", "a rain gauge", "a wind vane", "a sun recorder", "a snow pole", "a frost plate"]
STATIONS = [dict(code=c, keeper=name(), alt=w.randint(120, 980), year=w.randint(1901, 1989), instr=w.choice(INSTR)) for c in codes]
TEMPL = [
    "Station {code} is kept by {keeper}. It stands at {alt} m and opened in {year}.",
    "{keeper} keeps station {code}, which opened in {year} and stands at {alt} m.",
    "Station {code} stands at {alt} m. It uses {instr} and was kept by {keeper}.",
    "Opened in {year}, station {code} uses {instr} and stands at {alt} m.",
]


def line(rng):
    s = rng.choice(STATIONS)
    t = rng.randrange(len(TEMPL))
    return TEMPL[t].format(**s)


tok = AutoTokenizer.from_pretrained(REPO)
EOS = tok.eos_token_id


def encode(txt):
    return [EOS] + tok(txt)["input_ids"]  # eos (id 0) is the start marker; it is not scored


def batch_of(lines):
    ids = [encode(l) for l in lines]
    n = max(map(len, ids))
    x = torch.full((len(ids), n), EOS)
    m = torch.zeros(len(ids), n)
    att = torch.zeros(len(ids), n, dtype=torch.long)
    for i, s in enumerate(ids):
        x[i, :len(s)] = torch.tensor(s)
        m[i, 1:len(s)] = 1
        att[i, :len(s)] = 1
    return x, m, att


def loss_fn(model, x, m, att):
    logits = model(input_ids=x, attention_mask=att).logits
    lp = torch.log_softmax(logits[:, :-1].float(), -1).gather(-1, x[:, 1:, None])[..., 0]
    mm = m[:, 1:]
    return -(lp * mm).sum() / mm.sum()


vrng = random.Random(99)
VAL = [line(vrng) for _ in range(VAL_LINES)]
vx, vm, va = batch_of(VAL)
n_val_tokens = int(vm.sum())
# floor: a model that knows the whole table still has to guess the station (1 in 48) and the template (1 in 4)
floor_per_token = (math.log(48) + math.log(4)) * VAL_LINES / n_val_tokens


class LoRALinear(nn.Module):
    def __init__(self, base, r, alpha):
        super().__init__()
        self.base, self.r, self.scale = base, r, alpha / r
        d_out, d_in = base.weight.shape
        self.A = nn.Parameter(torch.randn(r, d_in) / math.sqrt(d_in))  # Gaussian
        self.B = nn.Parameter(torch.zeros(d_out, r))  # zero, so BA = 0 at the start

    def forward(self, x):
        return self.base(x) + self.scale * ((x @ self.A.T) @ self.B.T)

    def delta(self):
        return self.scale * (self.B @ self.A)


torch.manual_seed(0)
model = AutoModelForCausalLM.from_pretrained(REPO, torch_dtype=torch.float32)
model.config.use_cache = False
total = sum(p.numel() for p in model.parameters())
loras = []
if MODE.startswith("lora"):
    r = int(MODE[4:])
    for p in model.parameters():
        p.requires_grad = False
    for layer in model.model.layers:
        for parent, names in ((layer.self_attn, ["q_proj", "k_proj", "v_proj", "o_proj"]),
                              (layer.mlp, ["gate_proj", "up_proj", "down_proj"])):
            for n in names:
                m_ = LoRALinear(getattr(parent, n), r, ALPHA)
                setattr(parent, n, m_)
                loras.append(m_)
    params = [p for p in model.parameters() if p.requires_grad]
elif MODE == "full":
    params = list(model.parameters())
else:
    params = []
trainable = sum(p.numel() for p in params)
W0 = {n: p.detach().clone() for n, p in model.named_parameters()} if MODE == "full" else None
opt = torch.optim.AdamW(params, lr=LR, weight_decay=0.0) if params else None
sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1.0, (s + 1) / 10) * max(0.1, 1 - s / STEPS)) if opt else None


@torch.no_grad()
def val():
    model.eval()
    l = float(loss_fn(model, vx, vm, va))
    model.train()
    return l


rng = random.Random(7)
curve_val, curve_train = [(0, val())], []
print(MODE, "trainable", trainable, "of", total, "val0", curve_val[0][1], "floor~", floor_per_token, flush=True)
t0 = time.time()
model.train()
for step in range(1, STEPS + 1 if opt else 1):
    x, m, att = batch_of([line(rng) for _ in range(BATCH)])
    l = loss_fn(model, x, m, att)
    opt.zero_grad()
    l.backward()
    torch.nn.utils.clip_grad_norm_(params, 1.0)
    opt.step()
    sched.step()
    curve_train.append((step, float(l.detach())))
    if step % EVAL_EVERY == 0:
        curve_val.append((step, val()))
        print(step, round(float(l), 3), round(curve_val[-1][1], 3), round(time.time() - t0), "s", flush=True)
secs = time.time() - t0
res = dict(mode=MODE, steps=STEPS if opt else 0, lr=LR, alpha=ALPHA if loras else None, batch=BATCH, trainable=trainable,
           total=total, seconds=round(secs, 1), val_lines=VAL_LINES, val_tokens=n_val_tokens, floor_per_token=floor_per_token,
           val=curve_val, train=curve_train, torch=torch.__version__, threads=torch.get_num_threads())
if loras:
    mats = [mm.delta().detach() for mm in loras]
    res["max_rank_of_delta"] = max(int((lambda s: (s > 1e-4 * s[0]).sum())(torch.linalg.svdvals(d))) for d in mats)
    res["n_lora_matrices"] = len(loras)
    model.eval()
    with torch.no_grad():
        lg1 = model(input_ids=vx[:8], attention_mask=va[:8]).logits
        for mm in loras:
            mm.base.weight += mm.delta()
            mm.B.data.zero_()  # only the merged weight is left
        lg2 = model(input_ids=vx[:8], attention_mask=va[:8]).logits
    res["merge_max_abs_logit_diff"] = float((lg1 - lg2).abs().max())
    res["merge_max_abs_logit"] = float(lg1.abs().max())
    res["adapter_bytes_fp32"] = trainable * 4
if MODE == "full":
    sv = {}
    for n, p in model.named_parameters():
        if p.ndim == 2 and "embed" not in n:
            sv[n] = torch.linalg.svdvals(p.detach() - W0[n])
    for rr in (1, 4, 16):
        res[f"full_delta_rel_err_rank{rr}"] = float(np.mean([float(torch.sqrt((s[rr:] ** 2).sum() / (s ** 2).sum())) for s in sv.values()]))
    res["n_matrices_checked"] = len(sv)
json.dump(res, open(OUT, "w"))
print("done", round(secs), "s", {k: v for k, v in res.items() if k not in ("val", "train")}, flush=True)
