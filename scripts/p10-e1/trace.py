"""Trace constrained decoding step by step. usage: trace.py  (writes raw_trace.json)"""
import sys, json
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import torch
torch.set_num_threads(3)
from gen import *
from data import *

OUT = "raw/raw_trace.json"
raw = json.load(open("raw/raw_json.json"))
rawS = json.load(open("raw/raw_sent.json"))
cases = []
# JSON: plain prompt, item index given by argv
ji = int(sys.argv[1])
si = int(sys.argv[2])
u = build("json", 0, "0", 0, item=JSON_TEST[ji][0])
text, stopped, n, steps = generate(render(u), 100, JSON_DFA, trace=True)
free = raw["i0e0f0c0"]["out"][ji]
cases.append({"id": "json", "name": "JSON, plain prompt", "user": u, "free": free, "steps": steps, "out": text})
u = build("sent", 0, "0", 0, item=SENT_TEST[si][0])
text, stopped, n, steps = generate(render(u), 40, SENT_DFA, trace=True)
free = rawS["i0e0f0c0"]["out"][si]
cases.append({"id": "sent", "name": "Sentiment label", "user": u, "free": free, "steps": steps, "out": text})
json.dump(cases, open(OUT, "w"))
for c in cases:
    print(c["id"], repr(c["out"]), repr(c["free"][:80]))
    for s in c["steps"]:
        print(" ", repr(s["chosen"]), round(s["mass"], 4), s["nallowed"], s["top"][0][0:3])
