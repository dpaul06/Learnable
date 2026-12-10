import sys
sys.path.insert(0, ".")
from common import *

print(len(QA), "questions;", sum(nwords(t) for _, t in DOCS), "words")
for q in range(len(QA)):
    ev = evidence_sentence(q)
    n = sum(1 for di, (t, x) in enumerate(DOCS) for s in sentences(x) if contains_answer(s, q))
    print(q, "evidence words", nwords(ev), "sentences containing the answer string:", n)
for k, f in CHUNKERS.items():
    c = f()
    print(k, len(c), round(sum(nwords(t) for _, t in c) / len(c), 1))
