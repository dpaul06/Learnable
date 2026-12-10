"""P10.E5 real run: retrieve with all-MiniLM-L6-v2, rerank and answer with SmolLM2-360M-Instruct.

CPU only, greedy decoding, offline. Writes run_rag.json next to this file.
"""
import os, sys, json, time, glob
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TOKENIZERS_PARALLELISM"] = "false"
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
import torch
from sentence_transformers import SentenceTransformer
from transformers import AutoTokenizer, AutoModelForCausalLM
from common import *

torch.set_num_threads(8)
HERE = os.path.dirname(__file__)
T0 = time.time()
timing = {}

MAIN = "sentences up to 60"
FRAG = "fixed 30, no overlap"
LLM = "HuggingFaceTB/SmolLM2-360M-Instruct"
EMB = "sentence-transformers/all-MiniLM-L6-v2"


def snap(repo):
    d = glob.glob(os.path.expanduser("~/.cache/huggingface/hub/models--" + repo.replace("/", "--") + "/snapshots/*"))
    return os.path.basename(d[0])


rev = {LLM: snap(LLM), EMB: snap(EMB)}

# ---------- retrieval ----------
emb = SentenceTransformer(EMB, device="cpu")
Q = [q[0] for q in QA]
qv = emb.encode(Q, normalize_embeddings=True)
stores = {}
for name in (MAIN, FRAG):
    chunks = CHUNKERS[name]()
    cv = emb.encode([t for _, t in chunks], normalize_embeddings=True)
    stores[name] = (chunks, qv @ cv.T)
timing["retrieval_s"] = round(time.time() - T0, 1)

# ---------- model ----------
tok = AutoTokenizer.from_pretrained(LLM)
lm = AutoModelForCausalLM.from_pretrained(LLM, torch_dtype=torch.float32)
lm.eval()

SYS_RAG = ("You answer questions using only the context given. Reply with a short answer. "
           "If the context does not contain the answer, reply exactly: I don't know.")
SYS_CLOSED = "Reply with a short answer."


def build_prompt(question, chunk_texts):
    if chunk_texts is None:
        return SYS_CLOSED, "Question: " + question
    ctx = "\n".join(f"[{i + 1}] {t}" for i, t in enumerate(chunk_texts))
    return SYS_RAG, f"Context:\n{ctx}\n\nQuestion: {question}"


def generate(system, user, max_new=40):
    msgs = [{"role": "system", "content": system}, {"role": "user", "content": user}]
    ids = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt")
    with torch.no_grad():
        out = lm.generate(ids, max_new_tokens=max_new, do_sample=False,
                          pad_token_id=tok.eos_token_id)
    return tok.decode(out[0, ids.shape[1]:], skip_special_tokens=True).strip(), int(ids.shape[1])


YES = [tok.encode(w, add_special_tokens=False)[0] for w in ("yes", "Yes")]
NO = [tok.encode(w, add_special_tokens=False)[0] for w in ("no", "No")]


def judge_score(question, passage):
    msgs = [{"role": "system", "content": "You judge whether a passage answers a question."},
            {"role": "user", "content": f"Passage: {passage}\n\nQuestion: {question}\n\n"
                                        "Does the passage contain the answer to the question? Reply with yes or no."}]
    ids = tok.apply_chat_template(msgs, add_generation_prompt=True, return_tensors="pt")
    with torch.no_grad():
        lg = lm(ids).logits[0, -1].float()
    lp = torch.log_softmax(lg, -1)
    return float(torch.logsumexp(lp[YES], 0) - torch.logsumexp(lp[NO], 0))


rows = []
tg = time.time()
tr = 0.0
for qi, (question, answers, span, di) in enumerate(QA):
    chunks, S = stores[MAIN]
    order = list(np.argsort(-S[qi], kind="stable"))
    rel_flags = [relevant(chunks[j][1], qi) for j in order]
    gold_idx = [j for j, f in zip(order, rel_flags) if f]
    gold = gold_idx[0]
    top10 = order[:10]
    # rerank the top 10 with the small LLM as a yes/no judge
    t1 = time.time()
    jscores = {int(j): judge_score(question, chunks[j][1]) for j in top10}
    tr += time.time() - t1
    rerank = sorted(top10, key=lambda j: -jscores[int(j)])
    nongold = [j for j in order if j not in gold_idx]

    def ctx(ids_):
        return [chunks[j][1] for j in ids_]

    conds = {
        "closed": None,
        "gold": [gold],
        "top1": order[:1],
        "top3": order[:3],
        "top5": order[:5],
        "miss3": nongold[:3],
        "rerank3": rerank[:3],
        "pos1": [gold] + nongold[:4],
        "pos3": nongold[:2] + [gold] + nongold[2:4],
        "pos5": nongold[:4] + [gold],
    }
    # fragment run: fixed 30, no overlap, top 3
    fchunks, FS = stores[FRAG]
    forder = list(np.argsort(-FS[qi], kind="stable"))
    frag_ids = forder[:3]

    row = {"q": qi, "question": question, "answers": answers, "doc": di,
           "gold_chunk": int(gold),
           "top10": [{"id": int(j), "cos": round(float(S[qi, j]), 4), "judge": round(jscores[int(j)], 3),
                      "relevant": bool(relevant(chunks[j][1], qi))} for j in top10],
           "rerank3": [int(j) for j in rerank[:3]],
           "conds": {}}
    for cname, ids_ in conds.items():
        if ids_ is None:
            sysm, usr = build_prompt(question, None)
            used = []
        else:
            used = [int(j) for j in ids_]
            sysm, usr = build_prompt(question, ctx(ids_))
        t2 = time.time()
        ans, ntok = generate(sysm, usr)
        incontext = (ids_ is not None) and any(contains_answer(chunks[j][1], qi) and relevant(chunks[j][1], qi) for j in ids_)
        row["conds"][cname] = {"chunks": used, "user": usr, "answer": ans, "prompt_tokens": ntok,
                               "correct": contains_answer(ans, qi),
                               "has_gold": bool(ids_ is not None and any(relevant(chunks[j][1], qi) for j in ids_)),
                               "sec": round(time.time() - t2, 2)}
    # fragments (own store)
    sysm, usr = build_prompt(question, [fchunks[j][1] for j in frag_ids])
    ans, ntok = generate(sysm, usr)
    row["conds"]["frag3"] = {"chunks": [int(j) for j in frag_ids], "user": usr, "answer": ans, "prompt_tokens": ntok,
                             "correct": contains_answer(ans, qi),
                             "has_gold": any(relevant(fchunks[j][1], qi) for j in frag_ids), "sec": 0}
    rows.append(row)
    print(qi, {k: (v["correct"]) for k, v in row["conds"].items()}, flush=True)

timing["generation_and_rerank_s"] = round(time.time() - tg, 1)
timing["rerank_only_s"] = round(tr, 1)
timing["total_s"] = round(time.time() - T0, 1)
chunks_main = [{"doc": d, "text": t} for d, t in stores[MAIN][0]]
chunks_frag = [{"doc": d, "text": t} for d, t in stores[FRAG][0]]
json.dump({"settings": {"llm": LLM, "embedder": EMB, "revisions": rev, "decoding": "greedy, max_new_tokens 40, fp32, CPU, 8 threads",
                        "system_rag": SYS_RAG, "system_closed": SYS_CLOSED, "main_chunker": MAIN, "frag_chunker": FRAG,
                        "torch": torch.__version__},
           "timing": timing, "rows": rows, "chunks_main": chunks_main, "chunks_frag": chunks_frag},
          open(os.path.join(HERE, "run_rag.json"), "w"), indent=1)
print(timing)
