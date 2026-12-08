# P10.B7: trains the small character GPT of the stability lesson with one failing setting at a time and records loss curves.
# Usage: P10B7_DIR=<folder with pg100.txt> python3 p10-b7-stability-lab.py <name> '<list of dict(name=..., lr=..., ...)>' [diag]
# The curves in src/widgets/llm/stabilityData.json come from runs of this script (one seed each) combined by p10-b7-make-json.py.
import os
D_ = os.environ.get('P10B7_DIR', '.')
import re, math, time, json, unicodedata, sys
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F
dev = "cuda"
raw = open(D_ + "/pg100.txt", "rb").read().decode("utf-8").replace("\r\n", "\n")
start = raw.index("\n", raw.index("*** START OF")) + 1
text = raw[start:raw.index("*** END OF")]
plain = {"’": "'", "‘": "'", "“": '"', "”": '"', "—": "-", "…": "...", "æ": "ae", "Æ": "AE", "œ": "oe", "\t": " "}
for a, b in plain.items():
    text = text.replace(a, b)
text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
text = re.sub(r"[ ]{2,}\d+[ ]*$", "", text, flags=re.M)
text = re.sub(r"\n{3,}", "\n\n", text).strip() + "\n"
chars = sorted(set(text))
V = len(chars)
stoi = {c: i for i, c in enumerate(chars)}
data = torch.tensor([stoi[c] for c in text], dtype=torch.long)
cut = int(0.9 * len(data))
tr, va = data[:cut].to(dev), data[cut:].to(dev)
T = 64


def get_batch(d, B, g):
    ix = torch.randint(len(d) - T, (B,), generator=g).to(d.device)
    ar = torch.arange(T, device=d.device)
    return d[ix[:, None] + ar], d[ix[:, None] + 1 + ar]


class Attn(nn.Module):
    def __init__(s, d, h, qkn):
        super().__init__()
        s.h = h
        s.qkv = nn.Linear(d, 3 * d)
        s.proj = nn.Linear(d, d)
        s.qkn = qkn
        if qkn:
            s.qn = nn.LayerNorm(d // h)
            s.kn = nn.LayerNorm(d // h)
        s.register_buffer("mask", torch.zeros(T, T).masked_fill(~torch.tril(torch.ones(T, T, dtype=torch.bool)), float("-inf")))
        s.maxlogit = 0.0

    def forward(s, x):
        N, T_, d = x.shape
        q, k, v = s.qkv(x).split(d, dim=2)
        q, k, v = (t.view(N, T_, s.h, d // s.h).transpose(1, 2) for t in (q, k, v))
        if s.qkn:
            q, k = s.qn(q), s.kn(k)
        sc = q @ k.transpose(-2, -1) / math.sqrt(d // s.h)
        s.maxlogit = sc.detach().float().masked_fill(s.mask[:T_, :T_] == float("-inf"), 0).abs().max()
        att = F.softmax(sc.float() + s.mask[:T_, :T_], dim=-1).to(v.dtype)
        return s.proj((att @ v).transpose(1, 2).reshape(N, T_, d))


class Block(nn.Module):
    def __init__(s, d, h, qkn, post):
        super().__init__()
        s.post = post
        s.ln1, s.ln2 = nn.LayerNorm(d), nn.LayerNorm(d)
        s.attn = Attn(d, h, qkn)
        s.ffn = nn.Sequential(nn.Linear(d, 4 * d), nn.GELU(approximate="tanh"), nn.Linear(4 * d, d))

    def forward(s, x):
        if s.post:
            x = s.ln1(x + s.attn(x))
            return s.ln2(x + s.ffn(x))
        x = x + s.attn(s.ln1(x))
        return x + s.ffn(s.ln2(x))


class GPT(nn.Module):
    def __init__(s, d=128, h=4, L=4, qkn=False, post=False):
        super().__init__()
        s.tok = nn.Embedding(V, d)
        s.pos = nn.Embedding(T, d)
        s.blocks = nn.Sequential(*[Block(d, h, qkn, post) for _ in range(L)])
        s.ln_f = nn.Identity() if post else nn.LayerNorm(d)
        s.head = nn.Linear(d, V, bias=False)  # untied
        s.apply(s._init)

    @staticmethod
    def _init(m):
        if isinstance(m, (nn.Linear, nn.Embedding)):
            nn.init.normal_(m.weight, std=0.02)
        if isinstance(m, nn.Linear) and m.bias is not None:
            nn.init.zeros_(m.bias)

    def forward(s, ids):
        x = s.tok(ids) + s.pos(torch.arange(ids.shape[1], device=ids.device))
        return s.head(s.ln_f(s.blocks(x)))


@torch.no_grad()
def estimate(m, d, n=20):
    m.eval()
    g = torch.Generator().manual_seed(123)
    t = 0
    for _ in range(n):
        x, y = get_batch(d, 64, g)
        lg = m(x).float()
        t += F.cross_entropy(lg.reshape(-1, V), y.reshape(-1)).item()
    m.train()
    return t / n


DIAG = False
LAST = []


def run(name, steps=1500, lr=3e-3, warm=0, clip=None, zloss=0.0, qkn=False, post=False, d=128, L=4, B=64,
        seed=0, beta2=0.95, eps=1e-8, wd=0.1, evalevery=100, half=None):
    torch.manual_seed(seed)
    m = GPT(d, 4, L, qkn, post).to(dev)
    opt = torch.optim.AdamW(m.parameters(), lr=lr, betas=(0.9, beta2), eps=eps, weight_decay=wd)
    g = torch.Generator().manual_seed(seed + 1)
    if DIAG:
        def hook(mod, inp, out):
            LAST.append(out.detach().float().abs().max().item())
            del LAST[:-8]
        for b in m.blocks:
            b.register_forward_hook(hook)
    loss_l, gn_l, ma_l, ml_l, lz_l = [], [], [], [], []
    ev = []
    t0 = time.time()
    for it in range(steps):
        cur = lr * min(1, (it + 1) / warm) if warm else lr
        for gp in opt.param_groups:
            gp["lr"] = cur
        x, y = get_batch(tr, B, g)
        if half in ("fp16", "bf16"):
            with torch.autocast("cuda", dtype=torch.float16 if half == "fp16" else torch.bfloat16):
                lg = m(x)
        else:
            lg = m(x)
        lg = lg.float()
        lp = torch.logsumexp(lg, -1)
        ce = F.cross_entropy(lg.reshape(-1, V), y.reshape(-1))
        loss = ce + zloss * (lp ** 2).mean()
        opt.zero_grad(set_to_none=True)
        loss.backward()
        gn = torch.nn.utils.clip_grad_norm_(m.parameters(), clip if clip else 1e9)
        if not math.isfinite(ce.item()):
            loss_l.append(None)
            if DIAG:
                print("first non-finite at step", it, "last block maxabs", [round(v, 1) for v in LAST], flush=True)
            break
        opt.step()
        loss_l.append(ce.item())
        gn_l.append(gn.item())
        ma_l.append(max(float(b.attn.maxlogit) for b in m.blocks))
        ml_l.append(lg.detach().abs().max().item())
        lz_l.append((lp ** 2).mean().item())
        if it % evalevery == 0:
            ev.append([it, estimate(m, va)])
    print(name, "steps", len(loss_l), "final", loss_l[-1], "max", max(x for x in loss_l if x is not None), "maxattn", round(max(ma_l), 1), "maxlogit", round(max(ml_l), 1), "time", round(time.time() - t0), flush=True)
    return dict(name=name, cfg=dict(steps=steps, lr=lr, warm=warm, clip=clip, zloss=zloss, qkn=qkn, post=post, d=d, L=L, B=B, seed=seed, beta2=beta2, eps=eps, half=half),
                loss=loss_l, gnorm=gn_l, maxattn=ma_l, maxlogit=ml_l, logz2=lz_l, val=ev)


if __name__ == "__main__":
    which = sys.argv[1]
    DIAG = len(sys.argv) > 3
    out = {}
    sweep = eval(sys.argv[2])
    for i, kw in enumerate(sweep):
        out[kw.get("name", str(i))] = run(**kw)
    json.dump(out, open(D_ + f"/out_{which}.json", "w"))
