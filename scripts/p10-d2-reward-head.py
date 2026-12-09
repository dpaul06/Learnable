# P10.D2 Code tab: a reward model is a transformer body plus a linear head, read at the last real token.
# Run on a CPU (CUDA hidden) with SmolLM2-135M-Instruct (Apache-2.0). The head is untrained, so its scores mean nothing.
# The lines between the markers are the ones shown in the lesson (at most 33 characters each).
import os
os.environ["CUDA_VISIBLE_DEVICES"] = ""
# --- shown in the lesson ---
import torch
from transformers import (
    AutoTokenizer, AutoModel)

name = ("HuggingFaceTB/"
        "SmolLM2-135M-Instruct")
tok = AutoTokenizer \
    .from_pretrained(name)
body = AutoModel \
    .from_pretrained(name)
head = torch.nn.Linear(576, 1)

texts = [
  "What is 2+2?\nIt is 4.",
  "What is 2+2?\nIt is 5, I"
  " think, but who can say."]
enc = tok(texts, padding=True,
          return_tensors="pt")
out = body(**enc)
h = out.last_hidden_state
mask = enc["attention_mask"]
last = mask.sum(1) - 1
h_last = h[torch.arange(2), last]
r = head(h_last).squeeze(-1)
print(*h.shape, last.tolist())
print(*h_last.shape, *r.shape)
ps = head.parameters()
print(sum(p.numel() for p in ps))
