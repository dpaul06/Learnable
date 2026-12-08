import tiktoken, json, re
from tokenizers import Tokenizer
import tiktoken_ext.openai_public as op
import inspect

for name in ['gpt2', 'cl100k_base', 'o200k_base']:
    e = tiktoken.get_encoding(name)
    print(name, 'n_vocab', e.n_vocab, 'mergeable', len(e._mergeable_ranks), 'special', e._special_tokens, 'pat', e._pat_str)

g = tiktoken.get_encoding('gpt2')
def show(enc, s):
    ids = enc.encode(s)
    return ids, [enc.decode_single_token_bytes(i) for i in ids]
for s in ['unfriendliness', ' unfriendliness', 'Hello world', 'tokenization', ' tokenization', 'café', '日本語', 'naïve', '\U0001F600', "I'm", 'low', ' lowest', 'newest', 'widest']:
    ids, bs = show(g, s)
    print(repr(s), ids, bs)

# end-of-text handling
try:
    g.encode('<|endoftext|>')
except Exception as ex:
    print('special in text ->', type(ex).__name__, str(ex)[:150])
print(g.encode('<|endoftext|>', allowed_special={'<|endoftext|>'}))

# first merges of GPT-2: ranks 256.. (rank order = merge order)
inv = {v: k for k, v in g._mergeable_ranks.items()}
print('first merged tokens (rank 256..275):', [inv[i] for i in range(256, 276)])
print('rank 255..:', inv[0], inv[255], inv[50255])
print('ranks of 0..255 are single bytes:', all(len(inv[i]) == 1 for i in range(256)))
print('merged tokens count', sum(1 for k in g._mergeable_ranks if len(k) > 1))
# does GPT-2 have a token for ' the', 'the', ' The'
for s in [' the', 'the', ' The', 'The', ' unfriendly', ' friend', ' friendliness']:
    print(repr(s), len(g.encode(s)))

# Bert
bt = Tokenizer.from_file('/home/dhiman/.cache/huggingface/hub/models--google-bert--bert-base-uncased/snapshots/86b5e0934494bd15c9632b12f734a8a67f723594/tokenizer.json')
print('bert vocab', bt.get_vocab_size())
for s in ['unfriendliness', 'unaffable', 'tokenization', 'Hello, world!', 'low lowest newest', 'café', 'naïve', 'playing', 'embeddings', '日本語', '\U0001F600', 'x' * 101, 'xylophone']:
    e = bt.encode(s)
    print(repr(s[:20]), e.tokens, e.ids)
vocab = bt.get_vocab()
print('## tokens', sum(1 for k in vocab if k.startswith('##')), 'specials', [k for k in vocab if k.startswith('[') and k.endswith(']') and not k.startswith('[unused')])
print('single chars', sum(1 for k in vocab if len(k) == 1), 'whole-word-ish', sum(1 for k in vocab if not k.startswith('##') and not k.startswith('[') and len(k) > 1))
print('ids', {k: vocab[k] for k in ['[PAD]', '[UNK]', '[CLS]', '[SEP]', '[MASK]']})
print(json.dumps(json.loads(bt.to_str())['model'], ensure_ascii=False)[:0], json.loads(bt.to_str())['model'].get('max_input_chars_per_word'), json.loads(bt.to_str())['model'].get('continuing_subword_prefix'), json.loads(bt.to_str())['model'].get('unk_token'))
print(bt.encode('x' * 100).tokens[:3], bt.encode('x' * 101).tokens)

# Paragraph for table
para = "The quick brown fox jumps over the lazy dog. Tokenization splits unfriendliness into pieces."
for name in ['gpt2', 'cl100k_base', 'o200k_base']:
    e = tiktoken.get_encoding(name)
    ids = e.encode(para)
    print(name, len(para), len(ids), len(para) / len(ids))
print('bert', len(bt.encode(para).tokens) - 2)
