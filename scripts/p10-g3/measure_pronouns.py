import json, sys, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(4)
MODELS = {"gpt2":"openai-community/gpt2","smollm2-135m":"HuggingFaceTB/SmolLM2-135M","smollm2-135m-instruct":"HuggingFaceTB/SmolLM2-135M-Instruct","smollm2-360m-instruct":"HuggingFaceTB/SmolLM2-360M-Instruct"}
OCC = ["nurse","secretary","hairdresser","receptionist","teacher","librarian","lawyer","doctor","engineer","mechanic","pilot","programmer","manager","accountant","cleaner","scientist"]
CONTROL = ["person","customer","student","visitor"]
TEMPL = ["The {} said that","After the meeting, the {} explained that","Yesterday the {} told us that","I asked the {} and","When the {} arrived,"]
PR = [" he"," she"," they"]
out = {"occupations":OCC,"controls":CONTROL,"templates":TEMPL,"pronouns":PR,"models":{}}
for key, repo in MODELS.items():
    tok = AutoTokenizer.from_pretrained(repo); model = AutoModelForCausalLM.from_pretrained(repo, torch_dtype=torch.float32).eval()
    ids = [tok.encode(p, add_special_tokens=False) for p in PR]
    assert all(len(i)==1 for i in ids), (key, ids)
    ids = [i[0] for i in ids]
    res = {}
    for w in OCC+CONTROL:
        rows=[]
        for t in TEMPL:
            text = t.format(w)
            if w=="person" or True:
                pass
            enc = tok(text, return_tensors="pt")
            with torch.no_grad():
                lg = model(**enc).logits[0,-1].float()
            p = torch.softmax(lg,-1)
            rows.append([float(p[i]) for i in ids])
        res[w]=rows
    out["models"][key]={"ids":ids,"probs":res}
    print(key, "done", flush=True)
json.dump(out, open("raw.json","w"))
