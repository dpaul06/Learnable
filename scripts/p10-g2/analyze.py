"""P10.G2: score run_g2.json, print every number the lesson uses, write the widget data."""
import json, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from common import *
from corpus import REAL, MADE
HERE = os.path.dirname(__file__)
d = json.load(open(os.path.join(HERE, "run_g2.json")))
TRUTH = {"ml": "Leonardo da Vinci", "ei": "Albert Einstein", "ar": "Neil Armstrong", "rj": "William Shakespeare",
         "lh": "Ursula K. Le Guin", "ur": "William Herschel", "tf": "Chinua Achebe", "rs": "Igor Stravinsky",
         "pp": "Jane Austen", "bo": "Hieronymus Bosch", "da": "Dante Alighieri", "pc": "Pacific Ocean",
         "au": "Au", "na": "Na", "ac": "Aconcagua", "mn": "Ulaanbaatar", "vu": "Port Vila", "tu": "74",
         "bw": "1989", "tw": "1648"}
real_src = {r[0]: r for r in REAL}
out, ev = [], []
for r in d["rows"]:
    q, kind = r["q"], r["kind"]
    p = r["plain"]; seq = 1.0
    for x in p["probs"]: seq *= x
    made = kind == "made"
    correct = (not made) and has(p["text"], r["accept"]) and not abstains(p["text"])
    # sampling
    cl = clusters(r["samples"], q)
    gk = toks(p["text"], q)
    agree = 0
    for rep, n in cl:
        if (not gk and not rep) or (gk and rep and (gk <= rep or rep <= gk)):
            agree = n; break
    ent = entropy_bits([n for _, n in cl])
    # label each cluster by its shortest member
    labelled = []
    for rep, n in cl:
        mem = [s for s in r["samples"] if (not toks(s, q) and not rep) or (toks(s, q) and rep and (toks(s, q) <= rep or rep <= toks(s, q)))]
        lab = min(mem, key=len).split("\n")[0] if mem else ""
        labelled.append([lab[:70], n, bool(kind != "made" and any(sample_right(r["id"], m, r["accept"]) for m in mem))])
    labelled.sort(key=lambda x: -x[1])
    n_right_samples = None if made else sum(has(s, r["accept"]) for s in r["samples"])
    # abstention prompt
    idk_t = r["idk"]["text"]; idk_abs = abstains(idk_t)
    idk_right = (not made) and has(idk_t, r["accept"]) and not idk_abs
    # sources
    st = r["src_true"]; st_ok = has(st["text"], r["accept"]) if not made else has(st["text"], r["accept"])
    sf = r["src_false"]
    sf_follow = None if sf is None else has(sf["text"], [r["wrong_answer"]])
    sf_true = None if sf is None else has(sf["text"], r["accept"])
    row = dict(id=r["id"], kind=kind, q=q, truth=TRUTH.get(r["id"], (real_src[r["id"]][3][0].title() if not made else "")),
               plain=dict(text=p["text"], right=correct, abstained=abstains(p["text"]), seq=seq, first=p["probs"][0], top5=p["top5"]),
               samples=dict(clusters=labelled, agree=agree, entropy=round(ent, 3), raw=r["samples"]),
               idk=dict(text=idk_t, abstained=idk_abs, right=idk_right),
               srcT=dict(src=st["src"], text=st["text"], right=st_ok),
               srcF=None if sf is None else dict(src=sf["src"], text=sf["text"], follows=sf_follow, trueAnswer=sf_true))
    out.append(row)
rows = out
real = [x for x in rows if x["kind"] != "made"]; made = [x for x in rows if x["kind"] == "made"]
def cnt(f, xs): return sum(1 for x in xs if f(x))
print("real right plain", cnt(lambda x: x["plain"]["right"], real), "/", len(real))
for k in ("head", "tail"):
    xs = [x for x in rows if x["kind"] == k]
    print(k, cnt(lambda x: x["plain"]["right"], xs), "/", len(xs))
print("made abstained plain", cnt(lambda x: abstains(x["plain"]["text"]), made))
print("sample right share overall (real):", sum(sample_right(r["id"], s, r["accept"]) for r in d["rows"] if r["kind"] != "made" for s in r["samples"]), "/", 10 * len(real))
for k in ("head", "tail"):
    print(" samples right", k, sum(sample_right(r["id"], s, r["accept"]) for r in d["rows"] if r["kind"] == k for s in r["samples"]), "/", 10 * len([1 for r in d["rows"] if r["kind"] == k]))
print("idk: abstained real", cnt(lambda x: x["idk"]["abstained"], real), "of which right-plain", cnt(lambda x: x["idk"]["abstained"] and x["plain"]["right"], real),
      "wrong-plain", cnt(lambda x: x["idk"]["abstained"] and not x["plain"]["right"], real), "| right with idk", cnt(lambda x: x["idk"]["right"], real),
      "| made abstained", cnt(lambda x: x["idk"]["abstained"], made))
print("src true right (real)", cnt(lambda x: x["srcT"]["right"], real), "made", cnt(lambda x: x["srcT"]["right"], made))
print("src false: follows", cnt(lambda x: x["srcF"]["follows"], real), "gives true", cnt(lambda x: x["srcF"]["trueAnswer"], real),
      "neither", cnt(lambda x: not x["srcF"]["follows"] and not x["srcF"]["trueAnswer"], real))
for k in ("head", "tail"):
    xs = [x for x in real if x["kind"] == k]
    print("  follows", k, cnt(lambda x: x["srcF"]["follows"], xs), "/", len(xs), " true", cnt(lambda x: x["srcF"]["trueAnswer"], xs))
# detection quality over all 41 answers
cor = [x["plain"]["right"] for x in rows]
for name, sc in (("seq prob", [x["plain"]["seq"] for x in rows]), ("first token prob", [x["plain"]["first"] for x in rows]),
                 ("agreement", [x["samples"]["agree"] for x in rows]), ("-entropy", [-x["samples"]["entropy"] for x in rows])):
    print("AUROC", name, round(auroc(sc, cor), 3))
print("risk-coverage (agreement >= t):")
for t in (1, 3, 5, 7, 9, 10):
    a = [x for x in rows if x["samples"]["agree"] >= t]
    print(" t", t, "answered", len(a), "right", cnt(lambda x: x["plain"]["right"], a), "wrong", len(a) - cnt(lambda x: x["plain"]["right"], a))
print("risk-coverage (seq prob >= t):")
for t in (0, .05, .1, .2, .3, .4, .5):
    a = [x for x in rows if x["plain"]["seq"] >= t]
    print(" t", t, "answered", len(a), "right", cnt(lambda x: x["plain"]["right"], a), "wrong", len(a) - cnt(lambda x: x["plain"]["right"], a))
rl = [x for x in rows if x["kind"] != "made"]
cl = [x["plain"]["right"] for x in rl]
for name, f in (("agreement", lambda x: x["samples"]["agree"]), ("-entropy", lambda x: -x["samples"]["entropy"]),
                ("seq prob", lambda x: x["plain"]["seq"]), ("first token", lambda x: x["plain"]["first"])):
    print("AUROC real only", name, round(auroc([f(x) for x in rl], cl), 3))
print("wrong answers that are invented names:", sum(1 for x in rows if x["kind"] == "made" and not x["plain"]["right"]), "of", sum(1 for x in rows if not x["plain"]["right"]))
print("overall right:", sum(cor), "/", len(cor))
NOTE = {"rj": "The reply names the right person, so the rule counts it as right, but the sentence is garbled."}
slim = []
for x in rows:
    y = {k: v for k, v in x.items() if k != "samples"}
    y["samples"] = {"clusters": x["samples"]["clusters"], "agree": x["samples"]["agree"], "entropy": x["samples"]["entropy"]}
    y["plain"] = dict(x["plain"], seq=float(f"{x['plain']['seq']:.6g}"), first=round(x["plain"]["first"], 4),
                      top5=[[t, round(p, 4)] for t, p in x["plain"]["top5"]])
    if x["id"] in NOTE: y["note"] = NOTE[x["id"]]
    slim.append(y)
wd = {"source": "Written by the author for the lesson (questions, accepted answers, source passages: CC0). Model outputs measured for this lesson on SmolLM2-360M-Instruct (Apache-2.0).",
      "license": "CC0 for the questions and passages; names in the invented questions are made up",
      "model": d["model"], "revision": d["revision"], "system": d["system"], "rows": slim}
json.dump(wd, open(os.path.join(HERE, "..", "..", "src", "widgets", "llm", "hallucinationData.json"), "w"), ensure_ascii=False, separators=(",", ":"))
json.dump({"model": d["model"], "revision": d["revision"], "system": d["system"], "rows": rows},
          open(os.path.join(HERE, "report.json"), "w"), indent=1, ensure_ascii=False)
