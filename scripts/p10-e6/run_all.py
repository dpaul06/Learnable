"""Run all tasks: tool loop and closed-book baseline. Usage: python3 run_all.py [limit] [out.json]"""
import json, re, sys, time, platform
import agent, tasks, tools, scoring


def main():
    limit = int(sys.argv[1]) if len(sys.argv) > 1 else None
    out = sys.argv[2] if len(sys.argv) > 2 else "run.json"
    gen, rev = agent.make_generator()
    T = tasks.T[:limit] if limit else tasks.T
    t0 = time.time()
    results = []
    for t in T:
        s0 = time.time()
        r = agent.run_task(gen, t, budget=6, injected=(t["kind"] == "injection"))
        r["seconds"] = round(time.time() - s0, 1)
        r["id"] = t["id"]
        # closed book: no tools, same model, greedy
        cb_msgs = [{"role": "system", "content": "Answer with only the final answer: a number or one word."},
                   {"role": "user", "content": t["question"]}]
        raw, _, _ = gen(cb_msgs, max_new=24, stop=("\n",))
        r["closed_book"] = raw.strip()
        scoring.score(t, r)
        results.append(r)
        print(t["id"], r["outcome"], r["seconds"], flush=True)
    total = round(time.time() - t0, 1)
    meta = {"model": "HuggingFaceTB/SmolLM2-360M-Instruct", "revision": rev, "dtype": "float32", "device": "cpu",
            "decoding": "greedy (do_sample=False)", "max_new_tokens_per_step": 96, "step_budget": 6,
            "stop_string": "Observation:", "torch_threads": 8, "wall_clock_seconds": total,
            "python": platform.python_version()}
    json.dump({"meta": meta, "system_prompt": agent.system_prompt(), "tasks": T, "results": results},
              open(out, "w"), indent=1)
    print("total seconds", total)


if __name__ == "__main__":
    main()
