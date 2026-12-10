"""P10.F2: recompute every number quoted in the lesson that is not read straight from a log. Run: python3 check_numbers.py"""
import json, math
import numpy as np

print('--- worked example (4 logits)')
v = np.array([8., 5., 4., 0.])
for T in [0.5, 1, 2, 4, 20]:
    e = np.exp(v / T - v.max() / T); p = e / e.sum()
    print(T, p.round(3), (-(p * np.log(p)).sum()).round(3))
print('ln 4 =', round(math.log(4), 3), ' ln 49152 =', round(math.log(49152), 2), ' ln 10 =', round(math.log(10), 3))

print('--- digits')
for k in 'AB':
    d = json.load(open(f'digits_{k}.json'))
    print(k, d['n_train'], d['student_hidden'], d['seeds'], d['teacher_train'])
    base = np.array(d['configs']['hard labels']['accs'])
    for n, c in d['configs'].items():
        a = np.array(c['accs']); diff = a - base
        se = diff.std(ddof=1) / math.sqrt(len(diff))
        print(f"  {n:30s} {a.mean()*100:6.2f} +- {a.std(ddof=1)*100:4.2f} agree {c['agree_mean']*100:6.2f}  diff {diff.mean()*100:+.2f} (se {se*100:.2f}) W{c['wins']} T{c['ties']} L{c['losses']}")

print('--- language models')
r = json.load(open('lm_results.json'))
print('top-10 share', round(1 - r['outside_top10_mean'], 3), ' top-5 share', round(1 - r['outside_top5_mean'], 3))
print('T1 entropy', round(r['T1']['entropy_mean'], 2), 'exp', round(math.exp(r['T1']['entropy_mean']), 1), 'top1', round(r['T1']['top1_mean'], 3))
print('T2 entropy', round(r['T2']['entropy_mean'], 2), 'T4', round(r['T4']['entropy_mean'], 2), ' top1 T2', round(r['T2']['top1_mean'], 3), 'T4', round(r['T4']['top1_mean'], 4))
print('soft CE of student at T1 = H + KL =', round(r['T1']['entropy_mean'] + r['T1']['kl_mean'], 3), ' KL', round(r['T1']['kl_mean'], 3))
print('perplexities of the true token: teacher', round(math.exp(r['teacher_nll_true_token']), 1), 'student', round(math.exp(r['student_nll_true_token']), 1))
for T, g in r['grad_norm'].items():
    print('grad rms T', T, '%.3g' % g['rms'], 'scaled %.4f' % g['rms_scaled'])
print('unscaled drop T1 -> T16', round(r['grad_norm']['1']['rms'] / r['grad_norm']['16']['rms']))
print('storage: 1e9 tokens x 49152 x 2 bytes =', 1e9 * 49152 * 2 / 1e12, 'TB;  top-10 as 16-bit index + 16-bit value =', 1e9 * 10 * 4 / 1e9, 'GB')

print('--- widget data')
w = json.load(open('../../src/widgets/llm/distillData.json'))
for p in w['positions']:
    print(p['label'], repr(p['context']), repr(p['actual']), 'hard', p['hard_loss'], 'teacher nll', p['teacher_nll_actual'])
    for row in p['rows']:
        if row['T'] in (1, 2, 4, 20):
            print('   T', row['T'], 'top', [round(x, 3) for x in row['p'][:3]], 'q', [round(x, 3) for x in row['q'][:3]], 'rest', row['p_rest'], 'H', row['entropy'], 'KL', row['kl'], 'T2KL', round(row['T'] ** 2 * row['kl'], 3))

print('--- exercises')
e = np.exp(np.array([4., 2., 0.])); print('ex1 T=1', (e / e.sum()).round(3))
e = np.exp(np.array([2., 1., 0.])); print('ex1 T=2', (e / e.sum()).round(3))
print('ex2', 0.5 * 16 * 0.05 + 0.5 * 0.8)

print('--- papers (arithmetic only)')
print('DistilBERT params 66/110 =', round(66 / 110, 3), ' time 410/668 =', round(410 / 668, 3), ' GLUE 77.0/79.5 =', round(77.0 / 79.5, 3))
print('MNIST errors: 146 -> 74 with T=20 soft targets, large net 67; share of the gap closed', round((146 - 74) / (146 - 67), 3))
print('3s: 133 of 1010 wrong ->', round(1 - 133 / 1010, 3), ' with bias +3.5: 14 of 1010 ->', round(1 - 14 / 1010, 3))
