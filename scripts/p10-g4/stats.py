"""P10.G4: prints the numbers quoted in the lesson from src/widgets/llm/headExplorer.json (run from the repository root)."""
import json, numpy as np
d = json.load(open('src/widgets/llm/headExplorer.json'))
S = d['scores']; meta = d['meta']
A = meta['alpha']; IDX = {c: i for i, c in enumerate(A)}
N = lambda l, h: l * 12 + h
nm = lambda i: f'{i//12}.{i%12}'
def att(tx, head, i, j):
    T = len(tx['tokens']); blk = T*(T+1)//2
    return IDX[tx['att'][head*blk + i*(i+1)//2 + j]] / 63
def comp(kind, src, dst):
    k = (src*144+dst)*3
    c = d['comp'][kind]
    return (IDX[c[k]]*4096 + IDX[c[k+1]]*64 + IDX[c[k+2]]) / 262143 * meta['compScale']
print('meta', {k: v for k, v in meta.items() if k != 'alpha'})
tex = {t['id']: t for t in d['texts']}
for t in d['texts']: print(t['id'], len(t['tokens']), list(enumerate(t['tokens'])))
for key in ['ind', 'dup', 'prev', 'copy', 'patchIoi', 'ablRepMean', 'ablRepZero', 'ablIoiMean', 'ablIoiZero']:
    print(key, {nm(N(*hh)): S[key][N(*hh)] for hh in [(5,5),(6,9),(5,1),(7,10),(7,2),(4,11),(0,1),(3,0),(9,9),(9,6),(10,0),(10,7),(11,10)] if S[key][N(*hh)] is not None})
for key in ['ind', 'dup', 'prev', 'copy', 'patchIoi', 'ablRepMean', 'ablRepZero']:
    print(key, 'top', [(nm(i), v) for v, i in sorted(((S[key][i], i) for i in range(144) if S[key][i] is not None), reverse=True)[:8]])
for key in ['ablIoiMean', 'ablIoiZero']:
    print(key, 'lowest', [(nm(i), v) for v, i in sorted((S[key][i], i) for i in range(144) if S[key][i] is not None)[:8]], 'highest', [(nm(i), v) for v, i in sorted(((S[key][i], i) for i in range(144) if S[key][i] is not None), reverse=True)[:6]])
print('copy >0.9:', sum(v > 0.9 for v in S['copy']), 'toStart >0.5:', sum(v > 0.5 for v in S['toStart']))
print('value ratio median', np.median(S['startValueRatio']), 'share <0.5', np.mean(np.array(S['startValueRatio']) < 0.5))
fx = tex['fox']; print('5.5 at 6 on 3:', att(fx, N(5,5), 6, 3))
print('5.5 q17 ->6', att(tex['random'], N(5,5), 17, 6))
for kind in 'KQV':
    for tgt in [(5,5),(6,9),(5,1),(7,10),(7,2)]:
        t = N(*tgt)
        col = sorted(((comp(kind, s, t), nm(s)) for s in range(tgt[0]*12)), reverse=True)
        print(kind, tgt, 'n earlier', tgt[0]*12, 'top3', [(n, round(v, 3)) for v, n in col[:3]], '4.11 rank', [n for _, n in col].index('4.11') + 1, round(comp(kind, N(4,11), t), 3))
