"""Numbers of the Unigram worked example in P10.A2 (run from the repository root: python3 -I tests/data/P10.A2-check-unigram.py).
Six words with counts, a 16-piece seed vocabulary (10 letters + walk, talk, alk, ed, ing, ng), one EM round from equal
probabilities, the six segmentations of "talked", and the fall in the best-segmentation log-probability of the corpus when
a piece is removed with the other probabilities left as they are."""
import math, collections

words = {'walk': 6, 'walked': 3, 'walking': 4, 'talk': 5, 'talked': 2, 'talking': 5}
chars = sorted(set(''.join(words)))
seed = chars + ['walk', 'talk', 'alk', 'ed', 'ing', 'ng']


def segs(w, vocab):
    out = []

    def rec(i, cur):
        if i == len(w):
            out.append(tuple(cur))
            return
        for j in range(i + 1, len(w) + 1):
            if w[i:j] in vocab:
                rec(j, cur + [w[i:j]])
    rec(0, [])
    return out


def em(vocab, iters):
    p = {v: 1 / len(vocab) for v in vocab}
    allsegs = {w: segs(w, vocab) for w in words}
    for _ in range(iters):
        cnt = collections.defaultdict(float)
        for w, c in words.items():
            ps = [math.prod(p[x] for x in s) for s in allsegs[w]]
            z = sum(ps)
            for s, q in zip(allsegs[w], ps):
                for x in s:
                    cnt[x] += c * q / z
        tot = sum(cnt.values())
        p = {v: cnt.get(v, 0) / tot for v in vocab}
    return p


def viterbi(w, p):
    best = {0: (0.0, [])}
    for j in range(1, len(w) + 1):
        cand = [(best[i][0] + math.log(p[w[i:j]]), best[i][1] + [w[i:j]])
                for i in range(j) if i in best and w[i:j] in p and p[w[i:j]] > 0]
        if cand:
            best[j] = max(cand)
    return best[len(w)]


def loglik(p):
    return sum(c * viterbi(w, p)[0] for w, c in words.items())


p = em(set(seed), 1)
print('seed size', len(seed), 'words', sum(words.values()))
print('probabilities after one EM round:', {k: round(v, 4) for k, v in sorted(p.items(), key=lambda t: -t[1])})
for s in segs('talked', set(seed)):
    print(s, f'{math.prod(p[x] for x in s):.3e}')
print('Viterbi talked', viterbi('talked', p)[1], 'walking', viterbi('walking', p)[1])
L = loglik(p)
print('best-segmentation log-probability of the corpus', round(L, 3))
for v in seed:
    if len(v) > 1:
        q = {x: y for x, y in p.items() if x != v}
        print('remove', v, 'loss', round(L - loglik(q), 3))
print('0.273 * 0.114 =', round(0.273 * 0.114, 4))
