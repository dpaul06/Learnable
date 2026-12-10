"""Shared helpers for P10.E5: chunkers, evidence, scoring."""
import re
from corpus import DOCS, QA, REJECT


def norm_ws(t):
    return re.sub(r"\s+", " ", t).strip()


def sentences(text):
    # split after . ? ! followed by space; the corpus has no abbreviations
    return [s for s in re.split(r"(?<=[.!?])\s+", norm_ws(text)) if s]


def nwords(t):
    return len(t.split())


def chunk_fixed(size, overlap):
    """Windows of `size` words, stepping size-overlap, inside each document."""
    out = []
    for di, (title, text) in enumerate(DOCS):
        w = norm_ws(text).split()
        step = size - overlap
        start = 0
        while True:
            out.append((di, " ".join(w[start:start + size])))
            if start + size >= len(w):
                break
            start += step
    return out


def chunk_sentences(max_words):
    """Whole sentences, packed greedily up to max_words, never across documents."""
    out = []
    for di, (title, text) in enumerate(DOCS):
        cur = []
        for s in sentences(text):
            if cur and nwords(" ".join(cur + [s])) > max_words:
                out.append((di, " ".join(cur)))
                cur = []
            cur.append(s)
        if cur:
            out.append((di, " ".join(cur)))
    return out


def chunk_paragraphs():
    out = []
    for di, (title, text) in enumerate(DOCS):
        for p in text.split("\n\n"):
            out.append((di, norm_ws(p)))
    return out


CHUNKERS = {
    "fixed 30, no overlap": lambda: chunk_fixed(30, 0),
    "fixed 30, overlap 10": lambda: chunk_fixed(30, 10),
    "fixed 60, no overlap": lambda: chunk_fixed(60, 0),
    "fixed 60, overlap 15": lambda: chunk_fixed(60, 15),
    "fixed 120, no overlap": lambda: chunk_fixed(120, 0),
    "fixed 120, overlap 30": lambda: chunk_fixed(120, 30),
    "sentences up to 60": lambda: chunk_sentences(60),
    "paragraphs": chunk_paragraphs,
}


def evidence_sentence(qi):
    q, answers, span, di = QA[qi]
    for s in sentences(DOCS[di][1]):
        if norm_ws(span) in s:
            return s
    raise ValueError(f"evidence span not found: {span}")


def relevant(chunk_text, qi):
    """A chunk is relevant when it holds the whole evidence sentence."""
    return evidence_sentence(qi) in chunk_text


def contains_answer(text, qi):
    t = text.lower()
    for bad in REJECT.get(qi, []):
        if re.search(r"\b" + bad + r"s?\b", t):
            return False
    for a in QA[qi][1]:
        if re.search(r"(?<![\w.,])" + re.escape(a.lower()) + r"(?![\w])", t):
            return True
    return False
