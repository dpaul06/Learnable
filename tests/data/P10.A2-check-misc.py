import json, math
from tokenizers import Tokenizer
bt = Tokenizer.from_file('/home/dhiman/.cache/huggingface/hub/models--google-bert--bert-base-uncased/snapshots/86b5e0934494bd15c9632b12f734a8a67f723594/tokenizer.json')
v = bt.get_vocab()
print('unused', sum(1 for k in v if k.startswith('[unused')), 'total', len(v))
print('non-special non-unused', len(v) - sum(1 for k in v if k.startswith('[unused')) - 5)

# WordPiece greedy longest match first (lesson's toy vocabulary)
def wp(word, vocab, max_chars=100):
    if len(word) > max_chars: return ['[UNK]']
    out, i = [], 0
    while i < len(word):
        j = len(word)
        while j > i:
            piece = word[i:j] if i == 0 else '##' + word[i:j]
            if piece in vocab: out.append(piece); break
            j -= 1
        else:
            return ['[UNK]']
        i = j
    return out
V = {'un', '##aff', '##able', '##a', '##ble', '##f', '##fa', 'play', '##ing', '##s', 'u', '##n'}
for w in ['unaffable', 'playing', 'plays', 'unaffluent', 'una']:
    print(w, wp(w, V))
# check with real bert vocab against the library
import random
vv = set(v)
words = ['unaffable', 'embeddings', 'tokenization', 'unfriendliness', 'xylophone', 'playing', 'zzzzqx', 'antidisestablishmentarianism']
for w in words:
    print(w, wp(w, vv), bt.encode(w, add_special_tokens=False).tokens, wp(w, vv) == bt.encode(w, add_special_tokens=False).tokens)

# GPT-2 small parameter count and embedding share
import torch
from transformers import GPT2Config, GPT2LMHeadModel
cfg = GPT2Config()
print(cfg.vocab_size, cfg.n_embd, cfg.n_layer, cfg.n_head, cfg.n_positions)
with torch.device('meta'):
    m = GPT2LMHeadModel(cfg)
tot = sum(p.numel() for p in m.parameters())
wte = m.transformer.wte.weight.numel()
print('total', tot, 'wte', wte, 'share', wte / tot, 'tied', m.lm_head.weight is m.transformer.wte.weight)
print(50257 * 768, 100277 * 768, 200019 * 768, 30522 * 768)

# P7.11 relation
print(3.4573 / (math.log(2) * 2.085))
