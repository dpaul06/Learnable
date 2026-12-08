"""P10.A3: precompute real tokenizations for the lesson widgets.

Run:  python3 tests/data/P10.A3-tokenize.py  <dir with qwen/ and mistral/ tokenizer.json>  <output.json>

Tokenizers (all public, none gated):
  gpt2, cl100k_base, o200k_base : tiktoken 0.12.0 (encodings published by OpenAI; MIT-licensed library)
  Mistral-7B-v0.1 tokenizer.json : huggingface.co/mistralai/Mistral-7B-v0.1, Apache-2.0
  Qwen2.5-0.5B tokenizer.json    : huggingface.co/Qwen/Qwen2.5-0.5B, Apache-2.0
The sentences are written for this lesson (own text, translations by the author).
Output token entries: a string when the token's bytes are valid UTF-8, else {"b": "<hex bytes>"}.
"""
import json
import re
import sys

import tiktoken
from tokenizers import Tokenizer

TK_DIR, OUT = sys.argv[1], sys.argv[2]

LANGS = [
    ("en", "English", "Latin", "The children are playing in the park because the weather is nice today."),
    ("es", "Spanish", "Latin", "Los niños juegan en el parque porque hoy hace buen tiempo."),
    ("fr", "French", "Latin", "Les enfants jouent dans le parc parce qu'il fait beau aujourd'hui."),
    ("de", "German", "Latin", "Die Kinder spielen im Park, weil heute schönes Wetter ist."),
    ("tr", "Turkish", "Latin", "Çocuklar parkta oynuyor çünkü bugün hava güzel."),
    ("vi", "Vietnamese", "Latin", "Bọn trẻ đang chơi trong công viên vì hôm nay trời đẹp."),
    ("sw", "Swahili", "Latin", "Watoto wanacheza kwenye bustani kwa sababu leo hali ya hewa ni nzuri."),
    ("ru", "Russian", "Cyrillic", "Дети играют в парке, потому что сегодня хорошая погода."),
    ("ar", "Arabic", "Arabic", "الأطفال يلعبون في الحديقة لأن الطقس جميل اليوم."),
    ("hi", "Hindi", "Devanagari", "बच्चे पार्क में खेल रहे हैं क्योंकि आज मौसम अच्छा है।"),
    ("bn", "Bengali", "Bengali", "আজ আবহাওয়া ভালো, তাই শিশুরা পার্কে খেলছে।"),
    ("ta", "Tamil", "Tamil", "குழந்தைகள் பூங்காவில் விளையாடுகிறார்கள், ஏனென்றால் இன்று வானிலை நன்றாக இருக்கிறது."),
    ("th", "Thai", "Thai", "เด็ก ๆ กำลังเล่นอยู่ในสวนสาธารณะเพราะวันนี้อากาศดี"),
    ("zh", "Chinese", "Han", "孩子们在公园里玩，因为今天天气很好。"),
    ("ja", "Japanese", "Han and kana", "今日は天気が良いので、子供たちは公園で遊んでいます。"),
    ("ko", "Korean", "Hangul", "오늘은 날씨가 좋아서 아이들이 공원에서 놀고 있습니다."),
]

QUIRKS = [
    ("numbers", "Numbers", [
        "42", "2024", "12345", "1234567", "3.14159", "1,234,567", "9.11 and 9.9", "100 + 25 = 125",
    ]),
    ("spaces", "Spaces and capitals", [
        "hello", " hello", "Hello", " Hello", "HELLO", "hello world", "hello  world",
        "The capital of France is", "The capital of France is ",
    ]),
    ("spelling", "Spelling", [
        "strawberry", " strawberry", "Strawberry", "s t r a w b e r r y", "yrrebwarts",
        "strawbery", "antidisestablishmentarianism",
    ]),
    ("code", "Code and whitespace", [
        "def f(x):\n    return x + 1", "if x:\n        y = 1", "\t\treturn x", "x=1;y=2",
    ]),
    ("unicode", "Accents and emoji", [
        "caf\u00e9", "cafe\u0301", "na\u00efve", "\U0001F600", "\U0001F468\u200d\U0001F469\u200d\U0001F467",
    ]),
    ("rare", "Rare tokens", [
        " SolidGoldMagikarp", " Solid Gold Magikarp",
    ]),
]

TOKS = [
    ("gpt2", "GPT-2", "tiktoken gpt2"),
    ("cl100k", "cl100k", "tiktoken cl100k_base"),
    ("o200k", "o200k", "tiktoken o200k_base"),
    ("mistral", "Mistral", "Mistral-7B-v0.1"),
    ("qwen", "Qwen2.5", "Qwen2.5-0.5B"),
]

tt = {"gpt2": tiktoken.get_encoding("gpt2"), "cl100k": tiktoken.get_encoding("cl100k_base"),
      "o200k": tiktoken.get_encoding("o200k_base")}
hf = {"mistral": Tokenizer.from_file(TK_DIR + "/mistral/tokenizer.json"),
      "qwen": Tokenizer.from_file(TK_DIR + "/qwen/tokenizer.json")}


def bytes_to_unicode():
    bs = list(range(ord("!"), ord("~") + 1)) + list(range(0xA1, 0xAC + 1)) + list(range(0xAE, 0xFF + 1))
    cs = bs[:]
    n = 0
    for b in range(256):
        if b not in bs:
            bs.append(b)
            cs.append(256 + n)
            n += 1
    return dict(zip(bs, [chr(c) for c in cs]))


INV = {v: k for k, v in bytes_to_unicode().items()}


def pieces(tid, text):
    """Return (list of token bytes, list of ids)."""
    if tid in tt:
        ids = tt[tid].encode(text)
        return [tt[tid].decode_single_token_bytes(i) for i in ids], ids
    enc = hf[tid].encode(text, add_special_tokens=False)
    out = []
    for p in enc.tokens:
        if tid == "qwen":
            out.append(bytes(INV[c] for c in p))
        else:
            m = re.fullmatch(r"<0x([0-9A-F]{2})>", p)
            out.append(bytes([int(m.group(1), 16)]) if m else p.replace("\u2581", " ").encode("utf-8"))
    return out, enc.ids


def disp(b):
    try:
        return b.decode("utf-8")
    except UnicodeDecodeError:
        return {"b": b.hex()}


def tokenize(text, with_ids):
    res = {}
    for tid, _, _ in TOKS:
        bs, ids = pieces(tid, text)
        d = {"t": [disp(b) for b in bs]}
        if with_ids:
            d["i"] = list(ids)
        res[tid] = d
    return res


def vocab_size(tid):
    if tid in tt:
        return tt[tid].n_vocab
    return hf[tid].get_vocab_size()


data = {
    "tokenizers": [{"id": a, "label": b, "source": c, "vocab": vocab_size(a)} for a, b, c in TOKS],
    "languages": [
        {"code": c, "name": n, "script": s, "text": t, "chars": len(t), "bytes": len(t.encode("utf-8")),
         "tok": tokenize(t, False)}
        for c, n, s, t in LANGS
    ],
    "quirks": [
        {"id": g, "title": title, "items": [{"text": t, "tok": tokenize(t, True)} for t in items]}
        for g, title, items in QUIRKS
    ],
}
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
print("written", OUT)
