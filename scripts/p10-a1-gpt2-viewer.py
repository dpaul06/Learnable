"""P10.A1: precompute GPT-2 small next-token distributions for the token probability viewer.
Run on the CPU:  python3 scripts/p10-a1-gpt2-viewer.py
Model: openai-community/gpt2 (124,439,808 parameters, MIT licence), float32, no sampling, no randomness.
Writes src/widgets/llm/tokenProbData.json (a tree of depth DEPTH with BRANCH children per node, plus a
greedy spine of SPINE tokens), and prints the numbers quoted in the lesson."""
import json, math, torch
from transformers import AutoModelForCausalLM, AutoTokenizer

DEPTH, BRANCH, SPINE, TOPK = 4, 4, 16, 8
torch.set_num_threads(4)
tok = AutoTokenizer.from_pretrained('openai-community/gpt2')
model = AutoModelForCausalLM.from_pretrained('openai-community/gpt2').eval()

PROMPTS = [
    ('capital', 'The capital of France is'),
    ('story', 'Once upon a time'),
    ('qa', 'Q: What is the capital of France?\nA:'),
    ('instruction', 'Explain the moon landing to a 6 year old.'),
    ('code', 'def add(a, b):\n    return'),
    ('sum', '2 + 2 ='),
]
cache = {}


def dist(ids):
    key = tuple(ids)
    if key not in cache:
        with torch.no_grad():
            lg = model(torch.tensor([list(ids)])).logits[0, -1].double()
        lp = lg.log_softmax(-1)
        p = lp.exp()
        h = float(-(p * lp).sum())
        v, i = p.topk(TOPK)
        cache[key] = (i.tolist(), v.tolist(), h)
    return cache[key]


vocab, out = {}, []


def add_vocab(i):
    vocab[str(i)] = tok.decode([i])


def node(ids, path):
    i, v, h = dist(ids + path)
    for j in i:
        add_vocab(j)
    return {'i': i, 'p': [round(x, 5) for x in v], 'h': round(h, 4)}


for pid, text in PROMPTS:
    ids = tok(text).input_ids
    nodes = {}

    def visit(path, depth):
        nodes[','.join(map(str, path))] = node(ids, path)
        if depth < DEPTH:
            for j in nodes[','.join(map(str, path))]['i'][:BRANCH]:
                visit(path + [j], depth + 1)

    visit([], 0)
    path = []
    for _ in range(SPINE):          # greedy spine
        key = ','.join(map(str, path))
        if key not in nodes:
            nodes[key] = node(ids, path)
        path = path + [nodes[key]['i'][0]]
    nodes[','.join(map(str, path))] = node(ids, path)
    for j in ids:
        add_vocab(j)
    out.append({'id': pid, 'text': text, 'ids': ids, 'nodes': nodes})
    root = nodes['']
    print(pid, repr(text), 'prompt tokens', [tok.decode([j]) for j in ids])
    print('  top8', [(tok.decode([a]), round(b, 4)) for a, b in zip(root['i'], root['p'])],
          'top8 mass', round(sum(root['p']), 4), 'H', root['h'], 'exp(H)', round(math.exp(root['h']), 1))
    sp, k = [], ''
    for _ in range(SPINE):
        sp.append(nodes[k]['i'][0])
        k = ','.join(map(str, sp))
    print('  greedy:', repr(tok.decode(sp)))

json.dump({'model': 'openai-community/gpt2', 'vocabSize': 50257, 'topk': TOPK, 'depth': DEPTH, 'branch': BRANCH,
           'spine': SPINE, 'vocab': vocab, 'prompts': out},
          open('src/widgets/llm/tokenProbData.json', 'w'), separators=(',', ':'), ensure_ascii=False)
print('nodes', sum(len(p['nodes']) for p in out), 'forward passes', len(cache))
