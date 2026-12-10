"""Print the run (a) results as the tables the lesson quotes."""
import json, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
r = json.load(open('sd_results.json'))
print('plain greedy s/token', r['plain_greedy_s_per_token'], 'plain sample', r['plain_sample_s_per_token'])
print('k greedy: tok/pass formula wall/tok speedup | sample: tok/pass formula wall/tok speedup | same, accept/draft g s')
for k in range(1, 7):
    g = r['greedy'][str(k)]
    s = r['sample'][str(k)]
    print(k, round(g['tokens_per_pass'], 3), round(r['formula']['greedy'][str(k)], 3), round(g['wall_per_token'], 4),
          round(r['plain_greedy_s_per_token'] / g['wall_per_token'], 2), '|', round(s['tokens_per_pass'], 3),
          round(r['formula']['sample'][str(k)], 3), round(s['wall_per_token'], 4),
          round(r['plain_sample_s_per_token'] / s['wall_per_token'], 2), '|', g['same'], round(g['accept_per_draft'], 3), round(s['accept_per_draft'], 3))
print(r['alpha'])
print({k: round(v['t_tgt'] / v['rounds'], 4) for k, v in r['greedy'].items()})
print({k: round(v['t_dft'] / v['rounds'], 4) for k, v in r['greedy'].items()})
print(r['pass_time_s'], r['c_ratio'])
print(r['sample']['4']['per_prompt'])
print(r['prompts'], r['threads'], r['seconds_total'])
