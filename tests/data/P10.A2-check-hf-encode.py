import importlib.util, random
from tokenizers import Tokenizer, models, pre_tokenizers
spec = importlib.util.spec_from_file_location('ref', 'tests/data/P10.A2-reference.py'); ref = importlib.util.module_from_spec(spec); spec.loader.exec_module(ref)

text = 'the cat sat on the mat the cat saw the dog the dog sat on the log and the cat sat on the dog'
runs, alpha, merges, toks = ref.train(text, 'start', 'chars', 100)
vocab = {'<unk>': 0}
for s in alpha: vocab.setdefault(s, len(vocab))
for a, b, c in merges: vocab.setdefault(a + b, len(vocab))
tok = Tokenizer(models.BPE(vocab, [(a, b) for a, b, c in merges], unk_token='<unk>'))
tok.pre_tokenizer = pre_tokenizers.Metaspace(replacement='▁', prepend_scheme='never')
rnd = random.Random(3)
words = ['the', 'cat', 'catalog', 'dog', 'dogs', 'sat', 'satin', 'log', 'ton', 'on', 'and', 'mat', 'xylophone', 'theme']
bad = 0; total = 0
for t in range(500):
    s = ' '.join(rnd.choice(words) for _ in range(rnd.randint(1, 6)))
    for k in (len(merges),):
        mine = [x for run in ref.encode(s, alpha, merges, k, 'start', 'chars') for x in run]
        hf = tok.encode(s).tokens
        total += 1
        if mine != hf: bad += 1; print('DIFF', repr(s), mine, hf)
print('strings', total, 'differences', bad)
