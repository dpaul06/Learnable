import collections
words = {'low': 5, 'lower': 2, 'newest': 6, 'widest': 3}
split = {w: [w[0]] + ['##' + c for c in w[1:]] for w in words}
cnt = collections.Counter()
pc = collections.Counter()
for w, c in words.items():
    s = split[w]
    for x in s:
        cnt[x] += c
    for a, b in zip(s, s[1:]):
        pc[(a, b)] += c
sc = {p: n / (cnt[p[0]] * cnt[p[1]]) for p, n in pc.items()}
for p, n in sorted(pc.items(), key=lambda t: -sc[t[0]]):
    print(p, n, cnt[p[0]], cnt[p[1]], round(sc[p], 4))
print('symbol counts', dict(cnt))
