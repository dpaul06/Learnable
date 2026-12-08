"""Reference for the P10.A2 widget (src/widgets/llm/bpeEngine.ts): plain-Python BPE training (Sennrich et al. 2016,
Algorithm 1 with the same tie rule: highest count, ties to the pair seen first) and encoding.
Run:  python3 -I tests/data/P10.A2-reference.py > tests/data/P10.A2-reference.json
"""
import json, unicodedata, collections

END = '</w>'


def bytes_to_unicode():  # GPT-2's reversible byte -> printable character table (encoder.py)
    bs = list(range(ord('!'), ord('~') + 1)) + list(range(ord('¡'), ord('¬') + 1)) + list(range(ord('®'), ord('ÿ') + 1))
    cs = bs[:]
    n = 0
    for b in range(256):
        if b not in bs:
            bs.append(b)
            cs.append(256 + n)
            n += 1
    return {b: chr(c) for b, c in zip(bs, cs)}


B2U = bytes_to_unicode()


def cat(ch):
    c = unicodedata.category(ch)[0]
    return 'L' if c in 'LM' else 'N' if c == 'N' else 'O'


def runs_of(chunk):
    out, cur, cc = [], '', None
    for ch in chunk:
        k = cat(ch)
        if k != cc and cur:
            out.append(cur)
            cur = ''
        cur += ch
        cc = k
    if cur:
        out.append(cur)
    return out


def base_symbols(run, base):
    if base == 'bytes':
        return [B2U[b] for b in run.encode('utf-8')]
    return list(run)


def space_symbol(base):
    return B2U[32] if base == 'bytes' else '▁'


def pretokenize(text, marker, base):
    """List of runs (tuples of base symbols) in text order."""
    out = []
    for ci, chunk in enumerate(text.split()):
        rs = runs_of(chunk)
        for ri, r in enumerate(rs):
            syms = base_symbols(r, base)
            if marker == 'start' and ri == 0 and ci > 0:
                syms = [space_symbol(base)] + syms
            if marker == 'end' and ri == len(rs) - 1:
                syms = syms + [END]
            out.append(tuple(syms))
    return out


def get_stats(vocab):
    pairs = collections.defaultdict(int)  # a dict keeps first-seen order
    for syms, freq in vocab.items():
        for i in range(len(syms) - 1):
            pairs[syms[i], syms[i + 1]] += freq
    return pairs


def merge_word(syms, pair):
    out, i = [], 0
    while i < len(syms):
        if i < len(syms) - 1 and syms[i] == pair[0] and syms[i + 1] == pair[1]:
            out.append(syms[i] + syms[i + 1])
            i += 2
        else:
            out.append(syms[i])
            i += 1
    return tuple(out)


def train(text, marker, base, max_merges):
    runs = pretokenize(text, marker, base)
    vocab = collections.OrderedDict()
    for r in runs:
        vocab[r] = vocab.get(r, 0) + 1
    alphabet = []
    for r in vocab:
        for s in r:
            if s not in alphabet:
                alphabet.append(s)
    if base == 'bytes':  # all 256 byte symbols are starting symbols, seen or not (so nothing is ever unknown)
        for b in range(256):
            if B2U[b] not in alphabet:
                alphabet.append(B2U[b])
    mk = space_symbol(base) if marker == 'start' else END
    if mk not in alphabet:
        alphabet.append(mk)
    merges, tokens = [], [sum(len(r) * c for r, c in vocab.items())]
    for _ in range(max_merges):
        pairs = get_stats(vocab)
        if not pairs:
            break
        best = max(pairs, key=pairs.get)  # Algorithm 1: first maximum in first-seen order
        merges.append([best[0], best[1], pairs[best]])
        new = collections.OrderedDict()
        for r, c in vocab.items():
            m = merge_word(r, best)
            new[m] = new.get(m, 0) + c
        vocab = new
        tokens.append(sum(len(r) * c for r, c in vocab.items()))
    return runs, alphabet, merges, tokens


def encode_run(syms, merges, k):
    rank = {(a, b): i for i, (a, b, _) in enumerate(merges[:k])}
    syms = tuple(syms)
    while True:
        best, br = None, None
        for i in range(len(syms) - 1):
            r = rank.get((syms[i], syms[i + 1]))
            if r is not None and (br is None or r < br):
                best, br = (syms[i], syms[i + 1]), r
        if best is None:
            return list(syms)
        syms = merge_word(syms, best)


def encode(text, alphabet, merges, k, marker, base):
    out = []
    for r in pretokenize(text, marker, base):
        syms = tuple(s if s in alphabet else '<unk>' for s in r)
        out.append(encode_run(syms, merges, k))
    return out


PRESETS = {
    'sennrich': ('low low low low low lower lower newest newest newest newest newest newest widest widest widest', 'end', 'chars'),
    'paragraph': ('A tokenizer splits text into tokens. Tokenization is learned from text: the tokenizer counts pairs, merges the most common pair, and repeats. Frequent words become single tokens; rare words stay split.', 'start', 'chars'),
    'banana': ('banana bandana banana bandana banana', 'end', 'chars'),
    'accents': ('caf\u00e9 na\u00efve caf\u00e9 caf\u00e9 r\u00e9sum\u00e9 na\u00efve', 'start', 'bytes'),
}
NEW = ['lowest', 'a tokenizing text', 'new wider caf\u00e9', 'qu\u00e9 \u2603', '2024 tokens!']

if __name__ == '__main__':
    res = {}
    for name, (text, marker, base) in PRESETS.items():
        runs, alphabet, merges, tokens = train(text, marker, base, 500)
        k = min(8, len(merges))
        res[name] = {
            'text': text, 'marker': marker, 'base': base, 'alphabet': alphabet, 'merges': merges, 'tokens': tokens,
            'encode': {t: [encode(t, alphabet, merges, kk, marker, base) for kk in (0, k, len(merges))] for t in NEW},
        }
    print(json.dumps(res, ensure_ascii=False))
