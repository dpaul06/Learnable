"""P10.F3: recompute every number of the lesson that is arithmetic (the logs of the real runs are in the other files)."""
import json, math, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
R = json.load(open('roofline_results.json'))
S = json.load(open('sd_results.json'))
M = json.load(open('sim_results.json'))
KV = 131072
N = 7_241_732_096

print('== roofline (A100 80GB, Mistral 7B v0.1, 16 bit)')
print('weights GB', round(R['weights_GB'], 2), 'read ms', round(R['read_weights_ms'], 2), 'tokens/s B=1', round(R['max_tokens_per_s_B1']), 'ridge', round(R['ridge_B']), 'compute ms B=1', round(R['compute_ms_B1'], 3))
print('arithmetic busy share at B=1:', round(100 * R['compute_ms_B1'] / R['read_weights_ms'], 2), '%')
for r in R['rows']:
    if r['T'] == 1000 and r['B'] in (1, 8, 32, 64, 256):
        print('T=1000 B', r['B'], 'ms', round(r['ms'], 1), 'tok/s', round(r['tokens_per_s']), 'per user', round(r['per_user']), r['bound'], 'cache GB', round(r['cache_GB'], 2))
print('64 users vs 1:', round(5705.47 / 139.52, 1), 'x tokens;', 'per user', round(89.148 / 139.519, 2))
print('prefill 1000 tokens: FLOP T', round(R['prefill_1000']['flops_T'], 2), 'ms at peak', round(R['prefill_1000']['compute_ms'], 1), 'weights read ms', round(R['prefill_1000']['weights_read_ms'], 1))
print('cache room GB', round(R['cache_room_GB'], 1), 'tokens', round(R['cache_room_tokens']), 'users of 4096', round(R['users_4096'], 1), 'reserve 32768 GB', round(R['reserve_32768_GB'], 2), 'users', round(R['users_reserved_32768'], 1))
print('avg 396 tokens: MB', round(R['per_request_MB_avg'], 1), 'users', round(R['users_paged_avg']))
print('4096 tokens MB', 4096 * KV / 1e6, '32768 GB', 32768 * KV / 1e9)
print('MoE', {k: (round(v['share'], 3), round(v['GB'], 1), round(v['ms'], 1), round(v['tokens_per_s'])) for k, v in R['moe'].items()}, 'total GB', round(R['moe_total_GB'], 1))
print('prefix 1000 tokens: cache MB', 1000 * KV / 1e6, 'prefill floor ms', round(1e3 * 2 * N * 1000 / 312e12, 1))
print('static single-user B=1 per step 7.10 ms; hardware lesson rounding 14 GB ->', round(14 / 2039 * 1000, 1), 'ms', round(2039 / 14), 'tok/s')

print('== speculative decoding (CPU run)')
ag, as_ = S['alpha']['greedy']['argmax_agree'], S['alpha']['sample']['beta_mean']
c = S['c_ratio']
print('alpha greedy (argmax agree)', round(ag, 3), 'alpha sample (mean beta)', round(as_, 3), 'c', round(c, 3), 'draft ms', round(1e3 * S['pass_time_s']['draft']['1'], 1), 'target ms', round(1e3 * S['pass_time_s']['target']['1'], 1))
f = lambda a, k: (1 - a ** (k + 1)) / (1 - a)
for k in range(1, 7):
    g, s = S['greedy'][str(k)], S['sample'][str(k)]
    print(k, 'greedy meas', round(g['tokens_per_pass'], 2), 'formula', round(f(ag, k), 2), 'S formula', round(f(ag, k) / (1 + c * k), 2), 'CPU speedup', round(S['plain_greedy_s_per_token'] / g['wall_per_token'], 2),
          '| sample meas', round(s['tokens_per_pass'], 2), 'formula', round(f(as_, k), 2), 'CPU speedup', round(S['plain_sample_s_per_token'] / s['wall_per_token'], 2), '| same', g['same'], 'of', g['of'])
print('plain target greedy ms/token', round(1e3 * S['plain_greedy_s_per_token'], 1), 'tokens/s', round(1 / S['plain_greedy_s_per_token'], 1))
print('target pass ms by tokens fed', {k: round(1e3 * v, 1) for k, v in S['pass_time_s']['target'].items()})
print('greedy: target seconds per round', {k: round(v['t_tgt'] / v['rounds'], 3) for k, v in S['greedy'].items()})
print('sum of greedy identical outputs', sum(v['same'] for v in S['greedy'].values()), 'of', sum(v['of'] for v in S['greedy'].values()))
print('tokens generated per run (n_new)', S['n_new'], 'prompts', len(S['prompts']))
print('greedy tokens total k=1..6', {k: v['emitted'] for k, v in S['greedy'].items()})
print('target greedy acceptance per draft', {k: round(v['accept_per_draft'], 3) for k, v in S['greedy'].items()})
print('Leviathan example alpha=0.8, c=0.05, k=5:', round(f(0.8, 5), 2), round(f(0.8, 5) / 1.25, 2), '| k=1', round(f(0.8, 1), 2))
print('best k alpha 0.8 c 0.05', max(range(1, 30), key=lambda k: f(0.8, k) / (1 + 0.05 * k)), '| c 0.5', max(range(1, 30), key=lambda k: f(0.8, k) / (1 + 0.5 * k)), round(max(f(0.8, k) / (1 + 0.5 * k) for k in range(1, 30)), 2))
print('alpha 0.5 k=3', round(f(0.5, 3), 4), '| exercise alpha 0.6 k=4 c 0.1', round(f(0.6, 4), 3), round(f(0.6, 4) / 1.4, 3), '| k=infinity alpha 0.8', 1 / (1 - 0.8))
print('3-token example: beta', 0.2 + 0.3 + 0.2, 'P(A)', 0.2 * 1 + 0.3 * 1, 'P(B)', 0.5 * 0.6, 'P(C)', 0.3 * (0.2 / 0.3))

print('== exercises')
by = 2 * N + 16 * 2000 * KV
print('B=16 T=2000: bytes GB', round(by / 1e9, 2), 'ms', round(1e3 * by / 2039e9, 2), 'tok/s', round(16 / (by / 2039e9)), 'compute ms', round(1e3 * 2 * N * 16 / 312e12, 2))
lens = [37, 50, 16]
bl = [math.ceil(n / 16) for n in lens]
print('blocks', bl, sum(bl), 'slots', sum(bl) * 16, 'used', sum(lens), 'waste', sum(bl) * 16 - sum(lens), round(100 * (sum(bl) * 16 - sum(lens)) / (sum(bl) * 16), 1), '% ; reserve 2048 x3 =', 3 * 2048, 'used share', round(100 * sum(lens) / 6144, 1))

print('== simulation')
print('requests', M['n_requests'], 'prompt', {k: round(v, 1) for k, v in M['prompt'].items()}, 'output', {k: round(v, 1) for k, v in M['output'].items()})
for B, b in M['batching'].items():
    print('batching B', B, 'static its', b['static_iterations'], 'cont its', b['continuous_iterations'], 'speedup', round(b['speedup'], 2), 'util', round(100 * b['static_slot_utilisation'], 1), round(100 * b['continuous_slot_utilisation'], 1), 'mean max-output in static batch', round(b['mean_service_static'], 1), 'mean output', round(b['mean_output'], 1))
print('small', M['small'], 'util static', round(100 * 49 / 96, 1), 'cont', round(100 * 49 / 64, 1))
for cap, m in M['memory'].items():
    print('memory cap', cap, 'cont its', m['contiguous']['iterations'], 'paged its', m['paged']['iterations'], 'ratio', round(m['ratio'], 2), 'mean batch', round(m['contiguous']['mean_batch'], 1), round(m['paged']['mean_batch'], 1),
          'holding', round(100 * m['contiguous']['memory_holding_tokens'], 1), round(100 * m['paged']['memory_holding_tokens'], 1), 'preempt', m['paged']['preemptions'], 'tokens/it', round(m['contiguous']['tokens_per_iteration'], 1), round(m['paged']['tokens_per_iteration'], 1))
print('cow', M['cow'])
print('mean total length', M['mean_total_len'], 'reserve waste 2048', round(M['reserve_waste_2048'], 3), 'last block waste', M['last_block_waste'])
mm = 4 * 32
print('memory widget: used 45; reserve slots', mm, round(100 * 45 / mm, 1), '% ; paged blocks', [math.ceil(n / 4) for n in (13, 7, 21, 4)], sum(math.ceil(n / 4) for n in (13, 7, 21, 4)) * 4, round(100 * 45 / (13 * 4), 1))
