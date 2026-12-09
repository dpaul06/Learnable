import torch, json, re, time, sys
from transformers import AutoTokenizer, AutoModelForCausalLM

MODEL = "HuggingFaceTB/SmolLM2-135M-Instruct"
tok = AutoTokenizer.from_pretrained(MODEL)
model = AutoModelForCausalLM.from_pretrained(MODEL, torch_dtype=torch.float32).eval()
EOS = tok.eos_token_id
V = model.config.vocab_size
NTOK = len(tok)
VOCAB_STR = [tok.decode([i]) if i < NTOK else "" for i in range(V)]


# ---- character-level DFA used for constrained decoding ----
class Seq:
    """A sequence of literal strings and 'one or more of these characters' classes."""
    def __init__(self, segs):
        self.segs = segs
        self.start = (0, 0)

    def step(self, st, ch):
        i, k = st
        n = len(self.segs)
        if i >= n:
            return None
        kind, val = self.segs[i]
        if kind == "lit":
            if ch != val[k]:
                return None
            return (i + 1, 0) if k + 1 == len(val) else (i, k + 1)
        # class segment
        if ch in val:
            return (i, 1)
        if k == 1:
            return self.step((i + 1, 0), ch)
        return None

    def accepting(self, st):
        i, k = st
        n = len(self.segs)
        if i == n:
            return True
        # a class segment that is the last one and has >=1 char
        return False


class Trie:
    def __init__(self, words):
        self.words = words
        self.start = ""

    def step(self, st, ch):
        s = st + ch
        return s if any(w.startswith(s) for w in self.words) else None

    def accepting(self, st):
        return st in self.words


SENT_DFA = Trie([" positive", " negative", "positive", "negative"])
LETTERS = set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ -")
DIGITS = set("0123456789")
JSON_DFA = Seq([("lit", '{"name": "'), ("cls", LETTERS), ("lit", '", "age": '),
                ("cls", DIGITS), ("lit", "}")])

_cache = {}


def allowed_tokens(dfa, st):
    key = (id(dfa), st)
    if key in _cache:
        return _cache[key]
    ok = {}
    for tid in range(NTOK):
        s = VOCAB_STR[tid]
        if not s or tid == EOS or tid < 5:
            continue
        cur = st
        for ch in s:
            cur = dfa.step(cur, ch)
            if cur is None:
                break
        if cur is not None:
            ok[tid] = cur
    _cache[key] = ok
    return ok


@torch.no_grad()
def generate(prompt_text, max_new, dfa=None, trace=False):
    ids = tok(prompt_text, return_tensors="pt").input_ids
    out = model(ids, use_cache=True)
    past = out.past_key_values
    logits = out.logits[0, -1]
    st = dfa.start if dfa else None
    gen = []
    steps = []
    stopped = False
    for _ in range(max_new):
        lg = logits.clone()
        if dfa:
            ok = allowed_tokens(dfa, st)
            accept = dfa.accepting(st)
            mask = torch.full_like(lg, float("-inf"))
            if ok:
                idx = torch.tensor(list(ok.keys()))
                mask[idx] = 0.0
            if accept:
                mask[EOS] = 0.0
            masked = lg + mask
        else:
            masked = lg
        nxt = int(masked.argmax())
        if trace:
            p = torch.softmax(lg, -1)
            top = torch.topk(p, 5)
            allowed_mass = float(p[mask > -1].sum()) if dfa else 1.0
            pm = torch.softmax(masked, -1)
            topm = torch.topk(pm, 5)
            steps.append({
                "chosen": VOCAB_STR[nxt] if nxt != EOS else "<end>",
                "top": [(VOCAB_STR[int(i)] if int(i) != EOS else "<end>", float(v), int(mask[int(i)] > -1) if dfa else 1) for v, i in zip(top.values, top.indices)],
                "mass": allowed_mass,
                "nallowed": int((mask > -1).sum()) if dfa else V,
                "topm": [(VOCAB_STR[int(i)] if int(i) != EOS else "<end>", float(v)) for v, i in zip(topm.values, topm.indices)],
            })
        if nxt == EOS:
            stopped = True
            break
        gen.append(nxt)
        if dfa:
            for ch in VOCAB_STR[nxt]:
                st = dfa.step(st, ch)
        out = model(torch.tensor([[nxt]]), past_key_values=past, use_cache=True)
        past = out.past_key_values
        logits = out.logits[0, -1]
    text = tok.decode(gen)
    return (text, stopped, len(gen), steps) if trace else (text, stopped, len(gen))


def render(user):
    return tok.apply_chat_template([{"role": "user", "content": user}], tokenize=False, add_generation_prompt=True)


@torch.no_grad()
def sample_chain(prompt_text, max_new, temperature, seed):
    g = torch.Generator().manual_seed(seed)
    ids = tok(prompt_text, return_tensors="pt").input_ids
    out = model(ids, use_cache=True)
    past = out.past_key_values
    logits = out.logits[0, -1]
    gen = []
    for _ in range(max_new):
        p = torch.softmax(logits / temperature, -1)
        nxt = int(torch.multinomial(p, 1, generator=g))
        if nxt == EOS:
            break
        gen.append(nxt)
        out = model(torch.tensor([[nxt]]), past_key_values=past, use_cache=True)
        past = out.past_key_values
        logits = out.logits[0, -1]
    return tok.decode(gen)
