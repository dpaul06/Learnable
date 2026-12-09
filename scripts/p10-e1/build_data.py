import json, sys, glob, os
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from data import *

S = "raw/"
W = "../../src/widgets/llm/"
snap = glob.glob(os.path.expanduser("~/.cache/huggingface/hub/models--HuggingFaceTB--SmolLM2-360M-Instruct/snapshots/*"))[0].split("/")[-1]


from scoring import *
import re


def load(t):
    raw = json.load(open(S + "raw_%s.json" % t))
    for k, v in raw.items():
        if t == "sent":
            m = re.match(r"i(\d)e(\w+)f(\d)c(\d)", k)
            instr, ex, fmt = int(m[1]), m[2], int(m[3])
            ok = []
            for (item, gold), o in zip(SENT_TEST, v["out"]):
                lines = set(build("sent", instr, ex, fmt, item=item).split("\n"))
                ok.append(score_sent(o, gold, lines))
            v["ok"] = ok
        elif t == "json":
            r = [score_json(o, g) for o, (_, g) in zip(v["out"], JSON_TEST)]
            v["valid"] = [a for a, b in r]
            v["ok"] = [b for a, b in r]
        elif t == "math":
            v["ok"] = [score_math(o, g) for o, (_, g) in zip(v["out"], MATH_TEST)]
    return raw


def compact(raw, with_valid=False):
    out = {}
    for k, v in raw.items():
        c = {"s": [list(x) for x in v["seg"]], "o": v["out"], "k": "".join(str(x) for x in v["ok"])}
        if with_valid:
            c["v"] = "".join(str(x) for x in v["valid"])
        out[k] = c
    return out


tasks = {
    "sent": {"items": [t for t, _ in SENT_TEST], "gold": [g for _, g in SENT_TEST], "configs": compact(load("sent"))},
    "json": {"items": [t for t, _ in JSON_TEST], "gold": [jdump(g) for _, g in JSON_TEST], "configs": compact(load("json"), True)},
    "math": {"items": [q for q, _ in MATH_TEST], "gold": [str(a) for _, a in MATH_TEST], "configs": compact(load("math"))},
}
meta = {
    "model": "HuggingFaceTB/SmolLM2-360M-Instruct",
    "snapshot": snap,
    "decoding": "greedy (argmax), no sampling, float32, CPU",
    "maxNew": {"sent": 40, "json": 100, "math": 128},
    "system": "default chat-template system message (see the lesson)",
}
json.dump({"meta": meta, "tasks": tasks}, open(W + "promptPlaygroundData.json", "w"), ensure_ascii=False, separators=(",", ":"))
tr = json.load(open(S + "raw_trace.json"))
traces = []
for c in tr:
    steps = []
    for s in c["steps"]:
        steps.append({"c": s["chosen"], "top": [[a, round(b, 6), d] for a, b, d in s["top"]], "mass": round(s["mass"], 6),
                      "na": s["nallowed"], "topm": [[a, round(b, 6)] for a, b in s["topm"] if round(b, 6) > 0]})
    traces.append({"id": c["id"], "name": c["name"], "user": c["user"], "free": c["free"], "steps": steps})
json.dump({"meta": {"vocab": 49152, "model": meta["model"]}, "traces": traces}, open(W + "promptMaskTraces.json", "w"), ensure_ascii=False, separators=(",", ":"))
print(os.path.getsize(W + "promptPlaygroundData.json"), os.path.getsize(W + "promptMaskTraces.json"))
