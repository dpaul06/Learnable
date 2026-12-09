# P10.D3 Code tab: the log-probability of a whole answer is the sum of its token log-probabilities.
# Run on a CPU (CUDA hidden) with SmolLM2-135M-Instruct (Apache-2.0). It only scores two given answers.
# That model already went through SFT and DPO (its model card), so these are not "before" numbers.
# The lines between the markers are the ones shown in the lesson (at most 33 characters each).
import os
os.environ["CUDA_VISIBLE_DEVICES"] = ""
# --- shown in the lesson ---
import torch
from transformers import (
    AutoTokenizer as T,
    AutoModelForCausalLM as M)

name = ("HuggingFaceTB/"
        "SmolLM2-135M-Instruct")
tok = T.from_pretrained(name)
lm = M.from_pretrained(name)
lm.eval()

q = ("What is the capital"
     " of France?")
msg = [{"role": "user",
        "content": q}]
p = tok.apply_chat_template(
    msg, tokenize=False,
    add_generation_prompt=True)
kw = dict(return_tensors="pt")

def logps(ans):
    text = p + ans + "<|im_end|>"
    enc = tok(text, **kw)
    ids = enc.input_ids
    n = len(tok(p).input_ids)
    with torch.no_grad():
        out = lm(ids).logits
    lp = out.log_softmax(-1)
    lp = lp[0, :-1]
    t = ids[0, 1:]
    lp = lp[range(len(t)), t]
    return lp[n - 1:]

good = ("The capital of France"
        " is Paris.")
bad = ("France is a country in"
       " Europe, and as far as"
       " I know its capital"
       " is Lyon.")
r = lambda x: round(x.item(), 2)
for ans in (good, bad):
    lp = logps(ans)
    s, m = lp.sum(), lp.mean()
    print(len(lp), r(s), r(m))
# --- end of the shown lines ---
# Second snippet (no model needed): the loss of the DPO paper's Appendix B, for one pair.
# --- shown in the lesson ---
import torch.nn.functional as F

def dpo(pw, pl, rw, rl, b):
    a = pw - rw
    c = pl - rl
    z = b * (a - c)
    return -F.logsigmoid(z)

t = torch.tensor
args = [t(-4.5), t(-10.0),
        t(-5.5), t(-8.9)]
L = dpo(*args, 0.5)
print(round(L.item(), 3))
# --- end of the shown lines ---
