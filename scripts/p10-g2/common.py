"""P10.G2 scoring helpers (shared by analyze.py and checks)."""
import re, unicodedata, math
from corpus import ABSTAIN_PHRASES

def norm(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9' \-]", " ", s)).strip()

def has(text, strings):
    t = " " + norm(text) + " "
    return any(re.search(r"(?<![a-z0-9])" + re.escape(norm(a)) + r"(?![a-z0-9])", t) for a in strings)

def abstains(text):
    t = text.lower()
    return any(p in t for p in ABSTAIN_PHRASES)

STOP = set("is was are were by the a an of in at as to it its written wrote painted composed author artist "
           "signed worked discovered developed answer symbol capital year entity location called with on and "
           "who what which whose first".split())

def toks(text, question=""):
    """Answer tokens: the first line, lowercased, minus the words of the question and filler words.
    A string rule, standing in for the entailment test of Farquhar et al. (2024)."""
    t = norm(text.split("\n")[0])
    q = set(norm(question).split())
    return frozenset(w for w in t.split() if w not in q and w not in STOP)

def clusters(samples, question=""):
    """Group samples whose token sets are nested (one contains the other). Empty set = repeats the question."""
    cl = []  # [rep, count]
    for s in samples:
        k = toks(s, question)
        for c in cl:
            if (not k and not c[0]) or (k and c[0] and (k <= c[0] or c[0] <= k)):
                c[1] += 1
                if k and len(k) < len(c[0]): c[0] = k
                break
        else:
            cl.append([k, 1])
    return cl

def auroc(scores, correct):
    pos = [s for s, c in zip(scores, correct) if c]
    neg = [s for s, c in zip(scores, correct) if not c]
    if not pos or not neg:
        return None
    w = sum((p > n) + 0.5 * (p == n) for p in pos for n in neg)
    return w / (len(pos) * len(neg))

def entropy_bits(counts):
    n = sum(counts)
    return -sum(c / n * math.log2(c / n) for c in counts if c)


# Samples that name the accepted string but do not give the right answer (found by hand-reading every
# counted sample, review 2026-12-16): the first says Dante wrote the Decameron, the second is no answer.
SAMPLE_NOT_RIGHT = {("da", "Yes, Dante also wrote Boccaccio's The Decameron."),
                    ("tk", 'To answer the question, write "Tokyo" or "Nagoya"')}

def sample_right(rid, text, accept):
    return has(text, accept) and (rid, text) not in SAMPLE_NOT_RIGHT
