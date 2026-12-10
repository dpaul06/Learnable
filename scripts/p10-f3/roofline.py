"""P10.F3: roofline arithmetic for serving (an estimate from bytes and FLOPs, not a measurement).
Chip: the A100 numbers of P10.B8 (2,039 GB/s memory bandwidth, 312 TFLOP/s BF16 peak, 80 GB). Model: Mistral 7B v0.1 as in P10.C2
(7.24 billion parameters = 14.48 GB in 16 bits, 131,072 bytes of KV cache per token, 32,768 positions).
A step takes at least max(bytes / bandwidth, FLOPs / peak). Real steps are slower (kernels, overheads); these are floors.
"""
import json

BW, PEAK, MEM = 2039e9, 312e12, 80e9
N = 7_241_732_096  # Mistral-7B-v0.1 parameters, counted from its config in P10.C2
W = 2 * N  # bytes, 16-bit
KV = 131_072
out = {'weights_GB': W / 1e9, 'read_weights_ms': 1e3 * W / BW, 'max_tokens_per_s_B1': BW / W, 'ridge_B': PEAK / BW,
       'compute_ms_B1': 1e3 * 2 * N / PEAK}
print(out)
rows = []
for T in [0, 1000]:
    for B in [1, 8, 32, 64, 128, 153, 256, 512]:
        by = W + B * T * KV
        mem_t = by / BW
        cmp_t = 2 * N * B / PEAK
        t = max(mem_t, cmp_t)
        rows.append(dict(T=T, B=B, ms=1e3 * t, tokens_per_s=B / t, per_user=1 / t, bound='memory' if mem_t >= cmp_t else 'compute', cache_GB=B * T * KV / 1e9))
        print(rows[-1])
out['rows'] = rows
# where cache read equals weight read, T = 1000
out['equal_BT'] = W / KV
# prefill of a 1000-token prompt
pf_flops = 2 * N * 1000
out['prefill_1000'] = dict(flops_T=pf_flops / 1e12, compute_ms=1e3 * pf_flops / PEAK, weights_read_ms=1e3 * W / BW)
print(out['prefill_1000'])
# memory for the cache: 80 GB card, weights 14.48 GB, everything else free (an overestimate)
free = MEM - W
out['cache_room_GB'] = free / 1e9
out['cache_room_tokens'] = free / KV
out['users_4096'] = free / (4096 * KV)
out['reserve_32768_GB'] = 32768 * KV / 1e9
out['users_reserved_32768'] = free / (32768 * KV)
out['avg_len'] = 396  # mean prompt+output of the simulated requests (sim_results.json)
out['users_paged_avg'] = free / (396 * KV)
out['per_request_MB_avg'] = 396 * KV / 1e6
print({k: v for k, v in out.items() if k != 'rows'})

# Mixtral 8x7B (numbers of P10.C5): shared 1,605,636,096 parameters, 32 layers x 8 experts x 176,160,768, top-2, 16-bit weights.
# Idealisation of P10.C5: every token picks its experts uniformly at random.
shared, layers, E, ktop, pexp = 1_605_636_096, 32, 8, 2, 176_160_768
moe = {}
for B in [1, 4, 16]:
    share = 1 - (1 - ktop / E) ** B
    by = 2 * (shared + layers * E * share * pexp)
    moe[B] = dict(share=share, GB=by / 1e9, ms=1e3 * by / BW, tokens_per_s=B / (by / BW))
    print('moe', B, moe[B])
out['moe'] = moe
out['moe_total_GB'] = 2 * (shared + layers * E * pexp) / 1e9
print('moe total GB', out['moe_total_GB'])
json.dump(out, open('roofline_results.json', 'w'), indent=1)
