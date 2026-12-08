import re, collections, random, sys, importlib.util, json
spec = importlib.util.spec_from_file_location('ref', 'tests/data/P10.A2-reference.py'); ref = importlib.util.module_from_spec(spec); spec.loader.exec_module(ref)

# --- Sennrich et al. 2016, Algorithm 1, verbatim ---
def get_stats(vocab):
  pairs = collections.defaultdict(int)
  for word, freq in vocab.items():
    symbols = word.split()
    for i in range(len(symbols)-1):
      pairs[symbols[i],symbols[i+1]] += freq
  return pairs
def merge_vocab(pair, v_in):
  v_out = {}
  bigram = re.escape(' '.join(pair))
  p = re.compile(r'(?<!\S)' + bigram + r'(?!\S)')
  for word in v_in:
    w_out = p.sub(''.join(pair), word)
    v_out[w_out] = v_in[word]
  return v_out
def sennrich(vocab, n):
  out = []
  for i in range(n):
    pairs = get_stats(vocab)
    if not pairs: break
    best = max(pairs, key=pairs.get)
    vocab = merge_vocab(best, vocab)
    out.append(best)
  return out

vocab = {'l o w </w>' : 5, 'l o w e r </w>' : 2, 'n e w e s t </w>':6, 'w i d e s t </w>':3}
paper = sennrich(vocab, 15)
print('Algorithm 1 verbatim, 15 merges:', paper)
text = 'low '*5 + 'lower '*2 + 'newest '*6 + 'widest '*3
runs, alpha, merges, toks = ref.train(text, "end", "chars", 15)
mine = [(a, b) for a, b, c in merges]
print('mine equal:', mine == paper, merges[:10])
# random corpora: same merges as the verbatim code (end marker, chars)
rnd = random.Random(1); bad = 0; N = 300
for t in range(N):
  words = [''.join(rnd.choice('abcde') for _ in range(rnd.randint(1, 7))) for _ in range(rnd.randint(1, 12))]
  text = ' '.join(rnd.choice(words) for _ in range(rnd.randint(1, 40)))
  v = collections.OrderedDict()
  for w in text.split():
    k = ' '.join(list(w)) + ' </w>'; v[k] = v.get(k, 0) + 1
  want = sennrich(dict(v), 60)
  runs, alpha, merges, toks = ref.train(text, 'end', 'chars', 60)
  got = [(a, b) for a, b, c in merges]
  if got != want: bad += 1
  # encoding by min-rank loop == merging in order
  for k in (0, 3, len(merges)):
    for r in set(runs):
      s = r
      for a, b, c in merges[:k]: s = ref.merge_word(s, (a, b))
      assert ref.encode_run(r, merges, k) == list(s), (r, k)
print('random corpora differing from Algorithm 1:', bad, 'of', N)
dup = 0
for t in range(N):
  text = ' '.join(''.join(rnd.choice('abc') for _ in range(rnd.randint(2, 8))) for _ in range(rnd.randint(3, 20)))
  runs, alpha, merges, toks = ref.train(text, 'end', 'chars', 200)
  syms = [a+b for a, b, c in merges]
  if len(set(syms)) != len(syms): dup += 1
print('corpora where two merges make the same string:', dup, 'of', N)
