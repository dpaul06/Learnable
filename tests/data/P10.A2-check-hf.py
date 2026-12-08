import importlib.util, json, collections, random
from tokenizers import Tokenizer, models, trainers, pre_tokenizers
spec = importlib.util.spec_from_file_location('ref', 'tests/data/P10.A2-reference.py'); ref = importlib.util.module_from_spec(spec); spec.loader.exec_module(ref)

def hf_merges(text, n_merges, n_alpha):
    tok = Tokenizer(models.BPE(unk_token='<unk>'))
    tok.pre_tokenizer = pre_tokenizers.Metaspace(replacement='▁', prepend_scheme='never')
    tr = trainers.BpeTrainer(vocab_size=n_alpha + n_merges + 1, min_frequency=1, special_tokens=['<unk>'], show_progress=False)
    tok.train_from_iterator([text], tr)
    return [m if isinstance(m, str) else ' '.join(m) for m in json.loads(tok.to_str())['model']['merges']], tok

def tie_aware(text, n=60):
    runs, alpha, merges, toks = ref.train(text, 'start', 'chars', n)
    hf, tok = hf_merges(text, len(merges), len(alpha))
    vocab = collections.OrderedDict()
    for r in runs: vocab[r] = vocab.get(r, 0) + 1
    ok = True; ties = 0; identical = 0
    for i, m in enumerate(hf):
        a, b = m.split(' ')
        pairs = ref.get_stats(vocab)
        best = max(pairs.values())
        if pairs.get((a, b), 0) != best: ok = False
        if sum(1 for v in pairs.values() if v == best) > 1: ties += 1
        if i < len(merges) and merges[i][:2] == [a, b]: identical += 1
        vocab = collections.OrderedDict((ref.merge_word(r, (a, b)), c) for r, c in vocab.items())
    return ok, ties, identical, len(hf), len(merges)

texts = {
  'paragraph': 'the cat sat on the mat the cat saw the dog the dog sat on the log and the cat sat on the dog',
  'sennrich': 'low ' * 5 + 'lower ' * 2 + 'newest ' * 6 + 'widest ' * 3,
  'banana': 'banana bandana banana bandana banana',
}
for k, t in texts.items():
    print(k, 'HF merge always has the maximal count:, steps with ties, identical merges, total HF, total mine:', tie_aware(t))

# tie-free corpus: distinct counts 1..n for random words -> merges should be identical when no ties arise
rnd = random.Random(7)
tf = 0; same = 0; tried = 0
for t in range(200):
    words = list({''.join(rnd.choice('abcd') for _ in range(rnd.randint(2, 6))) for _ in range(6)})
    text = ' '.join(w + ' ' for i, w in enumerate(words) for _ in range(2 ** i))
    ok, ties, ident, nh, nm = tie_aware(text, 30)
    tried += 1
    assert ok
    if ties == 0:
        tf += 1
        if ident == nh == nm: same += 1
print('random corpora:', tried, 'HF merge always maximal in all; corpora with no tie at any step:', tf, 'of which identical to mine:', same)
