"""Precomputes the data of lesson P10.D1 (From base model to assistant): src/widgets/llm/sftData.json.

Run from the repository root:  python3 scripts/p10-d1-smollm2-outputs.py
Needs transformers and torch, and the two models in the Hugging Face cache (CPU only, about 1 minute):
  HuggingFaceTB/SmolLM2-135M and HuggingFaceTB/SmolLM2-135M-Instruct (Apache-2.0).

For 8 benign prompts it records greedy continuations (at most 60 new tokens) of
  baseRaw   the base model given the raw prompt
  instTmpl  the instruct model given the prompt wrapped by its own chat template
  baseTmpl  the base model given the templated text
  instRaw   the instruct model given the raw prompt
and, for one short conversation, the loss of every token under both models.
Texts are stored as the models produced them (cut only at the 60-token limit).
"""
import glob
import json
import os

os.environ["CUDA_VISIBLE_DEVICES"] = ""
import torch
import transformers
from transformers import AutoModelForCausalLM, AutoTokenizer

torch.set_num_threads(4)
HUB = os.path.expanduser("~/.cache/huggingface/hub")
OUT = "src/widgets/llm/sftData.json"
N = 60
EOS = [0, 2]  # <|endoftext|> and <|im_end|>


def snap(name):
    return glob.glob(f"{HUB}/models--HuggingFaceTB--{name}/snapshots/*")[0]


bp, ip = snap("SmolLM2-135M"), snap("SmolLM2-135M-Instruct")
tb, ti = AutoTokenizer.from_pretrained(bp), AutoTokenizer.from_pretrained(ip)
mb = AutoModelForCausalLM.from_pretrained(bp, dtype=torch.float32).eval()
mi = AutoModelForCausalLM.from_pretrained(ip, dtype=torch.float32).eval()

PROMPTS = [
    ("question", "A question", "What is the capital of France?"),
    ("haiku", "An instruction", "Write a haiku about autumn rain."),
    ("list", "A list request", "List three fruits that are red."),
    ("document", "A document start", "The French Revolution began in 1789 when"),
    ("oneline", "An explanation", "Explain in one sentence why the sky is blue."),
    ("sum", "A sum", "What is 12 + 15?"),
    ("translate", "A translation", 'Translate "Good morning" into French.'),
    ("code", "A code request", "Write a Python function that adds two numbers."),
]


def show(tok):
    """Byte-level BPE symbols to readable text (the prompts are ASCII)."""
    s = tok.replace("Ġ", " ").replace("Ċ", "\n")
    assert all(ord(c) < 128 for c in s), tok
    return s


def toks(tokenizer, text):
    t = tokenizer.convert_ids_to_tokens(tokenizer(text)["input_ids"])
    return [{"s": show(x), "sp": x in ("<|im_start|>", "<|im_end|>", "<|endoftext|>")} for x in t]


def gen(model, tok, text):
    ids = tok(text, return_tensors="pt")
    with torch.no_grad():
        out = model.generate(**ids, max_new_tokens=N, do_sample=False, num_beams=1,
                             pad_token_id=0, eos_token_id=EOS)
    new = out[0, ids["input_ids"].shape[1]:].tolist()
    stopped = bool(new) and new[-1] in EOS
    body = new[:-1] if stopped else new
    return {"text": tok.decode(body), "n": len(new),
            "stop": tok.convert_ids_to_tokens(new[-1]) if stopped else None}


prompts = []
for key, label, p in PROMPTS:
    tmpl = ti.apply_chat_template([{"role": "user", "content": p}], tokenize=False,
                                  add_generation_prompt=True)
    prompts.append({
        "key": key, "label": label, "raw": p, "templated": tmpl,
        "tokTmpl": toks(ti, tmpl), "tokRaw": toks(ti, p),
        "out": {"baseRaw": gen(mb, tb, p), "instTmpl": gen(mi, ti, tmpl),
                "baseTmpl": gen(mb, tb, tmpl), "instRaw": gen(mi, ti, p)},
    })

conv = [{"role": "user", "content": "What is the capital of France?"},
        {"role": "assistant", "content": "The capital of France is Paris."}]
full = ti.apply_chat_template(conv, tokenize=False)
pre = ti.apply_chat_template(conv[:1], tokenize=False, add_generation_prompt=True)
assert full.startswith(pre)
ids = ti(full, return_tensors="pt")["input_ids"]


def losses(model):
    with torch.no_grad():
        lp = torch.log_softmax(model(ids).logits[0, :-1].float(), -1)
    t = ids[0, 1:]
    return [round(v, 4) for v in (-lp[torch.arange(len(t)), t]).tolist()]


tl = toks(ti, full)
n_prompt = len(ti(pre)["input_ids"])
assert tl[n_prompt + 7]["s"] == "<|im_end|>"
data = {
    "meta": {
        "maxNew": N, "transformers": transformers.__version__, "torch": torch.__version__,
        "baseRevision": os.path.basename(bp), "instRevision": os.path.basename(ip),
        "template": json.load(open(ip + "/tokenizer_config.json"))["chat_template"],
    },
    "prompts": prompts,
    # lossBase[i] and lossInst[i] are the losses (nats) of tokens[i + 1] given tokens[:i + 1]
    "loss": {"text": full, "tokens": tl, "nPrompt": n_prompt, "respEnd": n_prompt + 8,
             "lossBase": losses(mb), "lossInst": losses(mi)},
}
with open(OUT, "w") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
print("wrote", OUT, os.path.getsize(OUT), "bytes")
