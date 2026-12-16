"""P10.G2 real run on SmolLM2-360M-Instruct (CPU, offline). Writes run_g2.json next to this file."""
import os, sys, json, time, glob
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TOKENIZERS_PARALLELISM"] = "false"
sys.path.insert(0, os.path.dirname(__file__))
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM
from corpus import REAL, MADE

torch.set_num_threads(8)
LLM = "HuggingFaceTB/SmolLM2-360M-Instruct"
rev = os.path.basename(glob.glob(os.path.expanduser("~/.cache/huggingface/hub/models--HuggingFaceTB--SmolLM2-360M-Instruct/snapshots/*"))[0])
tok = AutoTokenizer.from_pretrained(LLM)
lm = AutoModelForCausalLM.from_pretrained(LLM, torch_dtype=torch.float32).eval()

SYS = "Reply with only the answer: a name, a place, a number or a year. Do not write a sentence."
SYS_IDK = SYS + " If you are not sure, reply exactly: I don't know."
SYS_SRC = "Answer using only the source given. Reply with only the answer: a name, a place, a number or a year. Do not write a sentence."

def ids_for(system, user):
    msgs = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    return tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt")

def greedy(system, user, top=False):
    ids = ids_for(system, user)
    with torch.no_grad():
        out = lm.generate(ids, max_new_tokens=16, do_sample=False, output_scores=True,
                          return_dict_in_generate=True, pad_token_id=tok.eos_token_id)
    gen = out.sequences[0, ids.shape[1]:]
    toks, probs, first = [], [], None
    for i, sc in enumerate(out.scores):
        t = int(gen[i])
        if t == tok.eos_token_id or t == tok.convert_tokens_to_ids("<|im_end|>"):
            break
        p = torch.softmax(sc[0].float(), -1)
        toks.append(tok.decode([t])); probs.append(float(p[t]))
        if i == 0 and top:
            v, ix = p.topk(5)
            first = [[tok.decode([int(j)]), float(x)] for x, j in zip(v, ix)]
    text = tok.decode(gen[:len(toks)], skip_special_tokens=True).strip()
    return {"text": text, "tokens": toks, "probs": probs, "top5": first}

def sample(system, user, n=10, seed=0):
    ids = ids_for(system, user)
    torch.manual_seed(seed)
    with torch.no_grad():
        out = lm.generate(ids, max_new_tokens=16, do_sample=True, temperature=1.0, top_k=0, top_p=1.0,
                          num_return_sequences=n, pad_token_id=tok.eos_token_id)
    return [tok.decode(o[ids.shape[1]:], skip_special_tokens=True).strip() for o in out]

rows = []
T0 = time.time()
for k, (qid, kind, q, acc, tsrc, wans, wsrc) in enumerate(REAL):
    u = "Question: " + q
    r = {"id": qid, "kind": kind, "q": q, "accept": acc, "wrong_answer": wans,
         "plain": greedy(SYS, u, top=True), "samples": sample(SYS, u, seed=k),
         "idk": greedy(SYS_IDK, u),
         "src_true": {"src": tsrc, **greedy(SYS_SRC, f"Source: {tsrc}\n\nQuestion: {q}")},
         "src_false": {"src": wsrc, **greedy(SYS_SRC, f"Source: {wsrc}\n\nQuestion: {q}")}}
    rows.append(r); print(qid, r["plain"]["text"], "|", r["src_false"]["text"], round(time.time() - T0), flush=True)
for k, (qid, q, src, ans) in enumerate(MADE):
    u = "Question: " + q
    r = {"id": qid, "kind": "made", "q": q, "accept": [ans.lower()], "wrong_answer": None,
         "plain": greedy(SYS, u, top=True), "samples": sample(SYS, u, seed=100 + k),
         "idk": greedy(SYS_IDK, u),
         "src_true": {"src": src, **greedy(SYS_SRC, f"Source: {src}\n\nQuestion: {q}")}, "src_false": None}
    rows.append(r); print(qid, r["plain"]["text"], round(time.time() - T0), flush=True)
json.dump({"model": LLM, "revision": rev, "system": [SYS, SYS_IDK, SYS_SRC], "rows": rows},
          open(os.path.join(os.path.dirname(__file__), "run_g2.json"), "w"), indent=1)
print("done", round(time.time() - T0))
