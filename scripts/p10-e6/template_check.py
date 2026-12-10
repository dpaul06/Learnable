"""What does SmolLM2-360M-Instruct's chat template do with tools? Prints facts used in the lesson."""
import json
from transformers import AutoTokenizer
import agent, tools

tok = AutoTokenizer.from_pretrained("HuggingFaceTB/SmolLM2-360M-Instruct")
tpl = tok.chat_template
print("template mentions tools:", "tools" in tpl, "| tool_call:", "tool_call" in tpl)
msgs = [{"role": "user", "content": "Hi"}]
a = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
b = tok.apply_chat_template(msgs, tools=[{"type": "function", "function": tools.SCHEMAS[0]}], tokenize=False,
                            add_generation_prompt=True)
print("same text with and without tools argument:", a == b)
print(repr(a))
m = [{"role": "system", "content": agent.system_prompt()}, {"role": "user", "content": "Question: What is 347 * 29?"}]
ids = tok.apply_chat_template(m, add_generation_prompt=True)
print("first-turn prompt tokens:", len(ids))
print("system words:", len(agent.system_prompt().split()))
