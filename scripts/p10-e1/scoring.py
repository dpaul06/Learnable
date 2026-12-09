import re, json
from data import *


def last_number(text):
    m = re.findall(r"-?\d+(?:\.\d+)?", text)
    return float(m[-1]) if m else None


def score_math(text, gold):
    v = last_number(text)
    return int(v is not None and abs(v - gold) < 1e-9)


def score_sent(text, gold, prompt_lines):
    first = text.split("\n")[0]
    if first.strip() and first in prompt_lines:
        return 0  # the reply repeats a line of the prompt instead of answering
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
