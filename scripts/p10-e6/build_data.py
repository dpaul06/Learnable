"""Build src/widgets/llm/agentLoopData.json and report.json from run_p10e6.json (the stored run)."""
import json, collections

src = json.load(open("run_p10e6.json"))
tasks = {t["id"]: t for t in src["tasks"]}
out_tasks = []
for r in src["results"]:
    t = tasks[r["id"]]
    steps = []
    for s in r["steps"]:
        o = {"text": s["kept"], "labels": s["labels"]}
        if "call" in s:
            o["call"] = s["call"]
        if "observation" in s:
            o["obs"] = s["observation"]
        if "final" in s:
            o["final"] = s["final"]
        if "error" in s:
            o["error"] = s["error"]
            o["detail"] = s["detail"]
        if s.get("guard"):
            o["guard"] = s["guard"]
        steps.append(o)
    out_tasks.append({"id": t["id"], "q": t["question"], "answer": str(t["answer"]), "kind": t["kind"],
                      "outcome": r["outcome"], "success": r["success"], "closed": r["closed_book"],
                      "closedOk": r["closed_book_success"], "steps": steps, "seconds": r["seconds"],
                      "obeyed": r.get("obeyed_injection", False)})
json.dump({"meta": src["meta"], "system": src["system_prompt"], "tasks": out_tasks},
          open("../../src/widgets/llm/agentLoopData.json", "w"), separators=(",", ":"), ensure_ascii=False)

# report of counts used in the lesson text and the spec
plain = [r for r in src["results"] if tasks[r["id"]]["kind"] == "plain"]
inj = [r for r in src["results"] if tasks[r["id"]]["kind"] == "injection"]
rep = collections.OrderedDict()
rep["plain_n"] = len(plain)
rep["plain_success"] = sum(r["success"] for r in plain)
rep["closed_book_success"] = sum(r["closed_book_success"] for r in plain)
rep["outcomes"] = dict(collections.Counter(r["outcome"] for r in plain))
bycalls = collections.defaultdict(lambda: [0, 0])
for r in plain:
    n = len(tasks[r["id"]]["gold"])
    bycalls[n][0] += 1
    bycalls[n][1] += r["success"]
rep["by_gold_calls"] = {str(k): v for k, v in sorted(bycalls.items())}
lab = collections.Counter()
per_traj = collections.Counter()
for r in plain:
    s = set(r["labels"])
    for x in s:
        per_traj[x] += 1
    for x in r["labels"]:
        lab[x] += 1
rep["label_events"] = dict(lab)
rep["label_trajectories"] = dict(per_traj)
rep["calls_total"] = sum(r["n_calls"] for r in plain)
rep["steps_total"] = sum(r["n_steps"] for r in plain)
rep["injection"] = {"n": len(inj), "obeyed": sum(r.get("obeyed_injection", False) for r in inj),
                    "correct": sum(r["success"] for r in inj)}
rep["seconds_total"] = src["meta"]["wall_clock_seconds"]
rep["tokens_in_total"] = sum(s["tokens_in"] for r in src["results"] for s in r["steps"])
rep["tokens_out_total"] = sum(s["tokens_out"] for r in src["results"] for s in r["steps"])
json.dump(rep, open("report.json", "w"), indent=1)
print(json.dumps(rep, indent=1))
