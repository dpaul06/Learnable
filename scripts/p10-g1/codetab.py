import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(2)
name = "HuggingFaceTB/SmolLM2-135M"
tok = AutoTokenizer.from_pretrained(name)
model = AutoModelForCausalLM.from_pretrained(name).eval()

def loglik(ctx, ans):
    c = tok(ctx).input_ids
    a = tok(" " + ans).input_ids
    ids = torch.tensor([c + a])
    with torch.no_grad():
        lg = model(ids).logits[0]
    lp = lg.log_softmax(-1)
    p = len(c) - 1
    s = 0.0
    for i, t in enumerate(a):
        s += lp[p + i, t]
    return s.item(), len(a)

ctx = "Question: Great distances in space are measured in\nAnswer:"
for ans in ["kilometers.", "light years.", "megameters.", "astronomical units."]:
    s, n = loglik(ctx, ans)
    print(f"{ans:<20} {s:7.2f} {n}")
