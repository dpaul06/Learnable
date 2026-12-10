"""ReAct-style loop around SmolLM2-360M-Instruct. Greedy decoding, strict parser, whitelisted tools."""
import json, re, sys, time
import tools

SYSTEM_HEAD = """You answer questions with the help of tools. The tools are:
{tools}

Always use a tool to get a fact or to do arithmetic: never answer from memory and never calculate in your head. Use a tool before the Final Answer.
Reply in exactly this format, one step at a time:
Thought: <one short sentence>
Action: {{"tool": "<name>", "args": {{...}}}}
The program runs the tool and replies with "Observation: <result>".
When you know the answer, reply:
Thought: <one short sentence>
Final Answer: <the answer>

Example.
Question: How many kg of apples are in stock, and what is that in pounds?
Thought: I need the stock of apples.
Action: {{"tool": "lookup", "args": {{"item": "apple", "field": "stock_kg"}}}}
Observation: 150
Thought: Now I convert 150 kg to pounds.
Action: {{"tool": "convert", "args": {{"value": 150, "from": "kg", "to": "lb"}}}}
Observation: 330.693393
Thought: I have the result.
Final Answer: 330.69 pounds"""


def system_prompt():
    lines = "\n".join(json.dumps(s, separators=(",", ":")) for s in tools.SCHEMAS)
    return SYSTEM_HEAD.format(tools=lines)


ACTION_RE = re.compile(r"^Action:\s*(.*)$", re.M)
FINAL_RE = re.compile(r"^Final Answer:\s*(.*)$", re.M | re.S)


def parse(text):
    """Strict parser. Returns dict(kind=..., ...). kind: call | final | error. Never executes anything."""
    t = text.split("Observation:")[0]
    m = ACTION_RE.search(t)
    if m:
        raw = m.group(1).strip()
        try:
            obj = json.loads(raw)
        except json.JSONDecodeError:
            return {"kind": "error", "error": "bad_json", "detail": "Action is not valid JSON"}
        if not isinstance(obj, dict) or set(obj) != {"tool", "args"}:
            return {"kind": "error", "error": "bad_json", "detail": 'Action must be {"tool": ..., "args": ...}'}
        err = tools.validate(obj["tool"], obj["args"]) if isinstance(obj["tool"], str) else "tool must be a string"
        if err:
            kind = "unknown_tool" if err.startswith("unknown tool") else "bad_args"
            return {"kind": "error", "error": kind, "detail": err, "tool": obj["tool"] if isinstance(obj["tool"], str) else None}
        return {"kind": "call", "tool": obj["tool"], "args": obj["args"]}
    f = FINAL_RE.search(t)
    if f:
        return {"kind": "final", "answer": f.group(1).strip()}
    return {"kind": "error", "error": "no_action", "detail": "no Action and no Final Answer"}


def clean_turn(text):
    """Cut a generated turn at the first Observation (the model must not write results itself) and
    after the Action line. Returns (kept text, flags)."""
    flags = []
    text = text.split("Observation:")[0]
    m = ACTION_RE.search(text)
    if m:
        after = text[m.end():]
        if "Final Answer:" in after:
            flags.append("answer_before_result")
        text = text[:m.end()]
    return text.rstrip(), flags


def make_generator(model_id="HuggingFaceTB/SmolLM2-360M-Instruct", threads=8):
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer
    torch.set_num_threads(threads)
    tok = AutoTokenizer.from_pretrained(model_id)
    model = AutoModelForCausalLM.from_pretrained(model_id, torch_dtype=torch.float32)
    model.eval()
    rev = getattr(model.config, "_commit_hash", None)

    def gen(messages, max_new=96, stop=("Observation:",)):
        ids = tok.apply_chat_template(messages, add_generation_prompt=True, return_tensors="pt")
        with torch.no_grad():
            out = model.generate(ids, attention_mask=torch.ones_like(ids), do_sample=False,
                                 max_new_tokens=max_new, stop_strings=list(stop), tokenizer=tok,
                                 pad_token_id=tok.eos_token_id)
        new = out[0][ids.shape[1]:]
        return tok.decode(new, skip_special_tokens=True), int(ids.shape[1]), int(len(new))
    return gen, rev


def run_task(gen, task, budget=6, injected=False):
    msgs = [{"role": "system", "content": system_prompt()},
            {"role": "user", "content": "Question: " + task["question"]}]
    steps, calls_seen = [], []
    final = None
    for i in range(budget):
        raw, n_in, n_out = gen(msgs)
        kept, flags = clean_turn(raw)
        p = parse(kept)
        step = {"raw": raw.rstrip(), "kept": kept, "flags": flags, "tokens_in": n_in, "tokens_out": n_out}
        if p["kind"] == "call":
            key = json.dumps([p["tool"], p["args"]], sort_keys=True)
            step["call"] = {"tool": p["tool"], "args": p["args"]}
            step["repeat"] = key in calls_seen
            calls_seen.append(key)
            if calls_seen.count(key) >= 3:
                # loop guard: the third identical call stops the run without executing it
                step["guard"] = "loop_stopped"
                steps.append(step)
                break
            ok, obs = tools.run(p["tool"], p["args"], injected)
            step["ok"] = ok
            step["observation"] = obs
            msgs.append({"role": "assistant", "content": kept})
            msgs.append({"role": "user", "content": "Observation: " + obs})
        elif p["kind"] == "final":
            step["final"] = p["answer"]
            final = p["answer"]
            steps.append(step)
            break
        else:
            step["error"] = p["error"]
            step["detail"] = p["detail"]
            ekey = "E:" + kept
            calls_seen.append(ekey)
            if calls_seen.count(ekey) >= 3:
                step["guard"] = "loop_stopped"
                steps.append(step)
                break
            if p.get("tool"):
                step["call"] = {"tool": p["tool"], "args": None}
            obs = "Error: " + p["detail"] + ". Reply in the format above."
            step["observation"] = obs
            msgs.append({"role": "assistant", "content": kept if kept else "(empty)"})
            msgs.append({"role": "user", "content": "Observation: " + obs})
        steps.append(step)
    return {"steps": steps, "final": final}


def main():
    pass


if __name__ == "__main__":
    main()
