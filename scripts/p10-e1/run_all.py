"""Precompute the playground. usage: run_all.py <task> [threads]  (task: sent | json | math | samples | trace)"""
import sys, json, re, time, itertools, os
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import torch
task = sys.argv[1]
torch.set_num_threads(int(sys.argv[2]) if len(sys.argv) > 2 else 2)
from gen import *
from data import *

OUT = "raw/raw_%s.json" % task


def last_number(text):
    m = re.findall(r"-?\d+(?:\.\d+)?", text)
    return float(m[-1]) if m else None


def score_math(text, gold):
    v = last_number(text)
    return int(v is not None and abs(v - gold) < 1e-9)


def score_sent(text, gold):
    low = text.lower()
    p, n = low.find("positive"), low.find("negative")
    cand = [(i, w) for i, w in ((p, "positive"), (n, "negative")) if i >= 0]
    if not cand:
        return 0
    return int(min(cand)[1] == gold)


def parse_json(text):
    a, b = text.find("{"), text.rfind("}")
    if a < 0 or b < a:
        return None
    try:
        return json.loads(text[a:b + 1])
    except Exception:
        return None


def score_json(text, gold):
    d = parse_json(text)
    valid = int(d is not None and isinstance(d, dict))
    ok = int(valid and d == gold)
    return valid, ok


res = {}
if os.path.exists(OUT):
    res = json.load(open(OUT))


def save():
    json.dump(res, open(OUT, "w"))


t0 = time.time()
if task == "sent":
    for instr, ex, fmt, con in itertools.product([0, 1], ["0", "1", "3a", "3b", "3p"], [0, 1], [0, 1]):
        key = "i%de%sf%dc%d" % (instr, ex, fmt, con)
        if key in res:
            continue
        outs, oks, toks = [], [], []
        for item, gold in SENT_TEST:
            u = build("sent", instr, ex, fmt, item=item)
            text, stopped, n = generate(render(u), 40, SENT_DFA if con else None)
            outs.append(text); oks.append(score_sent(text, gold)); toks.append(n)
        res[key] = {"seg": segments("sent", instr, ex, fmt), "out": outs, "ok": oks, "ntok": toks}
        save(); print(key, sum(oks), len(oks), round(time.time() - t0), flush=True)
elif task == "json":
    for instr, ex, fmt, con in itertools.product([0, 1], ["0", "1", "3"], [0, 1], [0, 1]):
        key = "i%de%sf%dc%d" % (instr, ex, fmt, con)
        if key in res:
            continue
        outs, oks, vals, toks = [], [], [], []
        for item, gold in JSON_TEST:
            u = build("json", instr, ex, fmt, item=item)
            text, stopped, n = generate(render(u), 100, JSON_DFA if con else None)
            v, o = score_json(text, gold)
            outs.append(text); oks.append(o); vals.append(v); toks.append(n)
        res[key] = {"seg": segments("json", instr, ex, fmt), "out": outs, "ok": oks, "valid": vals, "ntok": toks}
        save(); print(key, sum(oks), sum(vals), len(oks), round(time.time() - t0), flush=True)
elif task == "math":
    combos = [(0, "0", "none"), (0, "0", "phrase"), (1, "0", "none"), (1, "0", "phrase"),
              (1, "1", "none"), (1, "1", "phrase"), (1, "1", "steps"),
              (1, "3", "none"), (1, "3", "phrase"), (1, "3", "steps"),
              (0, "3", "none"), (0, "3", "steps"), (0, "1", "none"), (0, "1", "steps"), (0, "1", "phrase"), (0, "3", "phrase")]
    for instr, ex, reason in combos:
        key = "i%de%sr%s" % (instr, ex, reason)
        if key in res:
            continue
        outs, oks, toks = [], [], []
        for q, gold in MATH_TEST:
            u = build("math", instr, ex, reason=reason, item=q)
            text, stopped, n = generate(render(u), 128)
            outs.append(text); oks.append(score_math(text, gold)); toks.append(n)
        res[key] = {"seg": segments("math", instr, ex, reason=reason), "out": outs, "ok": oks, "ntok": toks}
        save(); print(key, sum(oks), len(oks), round(time.time() - t0), flush=True)
elif task == "samples":
    for instr, ex, reason in [(1, "3", "steps"), (1, "0", "phrase")]:
        key = "i%de%sr%s" % (instr, ex, reason)
        if key in res:
            continue
        rows = []
        for qi, (q, gold) in enumerate(MATH_TEST):
            u = build("math", instr, ex, reason=reason, item=q)
            ans, txt = [], []
            for s in range(10):
                t = sample_chain(render(u), 128, 0.7, 1000 * qi + s)
                v = last_number(t)
                ans.append(v); txt.append(t)
            rows.append({"gold": gold, "answers": ans, "texts": txt})
        res[key] = rows
        save(); print(key, round(time.time() - t0), flush=True)
elif task == "samples_sent":
    rows = []
    for qi, (item, gold) in enumerate(SENT_TEST):
        u = build("sent", 1, "0", 0, item=item)
        lines = set(u.split("\n"))
        ans, txt = [], []
        for s in range(10):
            t = sample_chain(render(u), 40, 0.7, 1000 * qi + s)
            low = t.lower()
            p, n = low.find("positive"), low.find("negative")
            c = [(i, w) for i, w in ((p, "p"), (n, "n")) if i >= 0]
            ans.append(min(c)[1] if c else "x")
            txt.append(t)
        rows.append({"gold": gold, "answers": ans, "texts": txt})
    res["i1e0"] = rows
    save()
print("done", task, round(time.time() - t0))
