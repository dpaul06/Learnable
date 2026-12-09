# P10.D4 Code tab: a small model as a judge, asked in both orders.
# Run on a CPU (CUDA hidden) with SmolLM2-135M-Instruct (Apache-2.0). Benign questions only.
# The model is far too small to be a good judge: the point is the shape of the output.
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
ids = [tok(x).input_ids[0]
       for x in ("A", "B")]
tmpl = dict(
    tokenize=False,
    add_generation_prompt=True)
kw = dict(return_tensors="pt")

def p_first(q, x, y):
    ask = (f"Question: {q}\n"
           f"(A) {x}\n(B) {y}\n"
           "Which answer is "
           "better, A or B?")
    msg = [{"role": "user",
            "content": ask}]
    s = tok.apply_chat_template(
        msg, **tmpl)
    s += "The better answer is ("
    enc = tok(s, **kw)
    with torch.no_grad():
        out = lm(**enc).logits
    out = out[0, -1]
    two = out[ids].softmax(-1)
    return two[0].item()

# --- end shown ---
data = [
    ("What is 2 + 2?", "4.", "5."),
    ("What is the capital of France?", "Paris.", "Berlin."),
    ("Which planet do we live on?", "Earth.", "Mars."),
    ("What colour is the sky on a clear day?", "Blue.", "Green."),
    ("How many days are in a week?", "Seven.", "Nine."),
    ("What do bees make?", "Honey.", "Bread."),
]
# --- shown in the lesson ---
# data: six (question, good, bad)
# triples, e.g. ("2 + 2?",
#   "4.", "5.")
r = lambda x: round(x, 2)
for q, good, bad in data:
    a = p_first(q, good, bad)
    b = 1 - p_first(q, bad, good)
    m = (a + b) / 2
    print(r(a), r(b), r(m))
