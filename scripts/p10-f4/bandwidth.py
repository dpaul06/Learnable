"""P10.F4: how fast can this CPU read memory? One machine, one run of each method.

Method: arrays far larger than the 16 MiB L3 cache (512 MiB of float32), so every
pass must go to main memory. Report the best of 7 repeats (the least disturbed one)
and the median.
  - numpy sum:   one thread reads the array (bytes read / time)
  - numpy copy:  one thread reads one array and writes another (reads + writes counted)
  - torch sum:   the same read with torch's thread pool (8 threads here)
Writes results to bandwidth_results.json.
"""
import json
import platform
import statistics
import time

import numpy as np
import torch

N = 128 * 1024 * 1024  # float32 elements: 512 MiB
REPS = 7


def timeit(fn):
    ts = []
    for _ in range(REPS):
        t = time.perf_counter()
        fn()
        ts.append(time.perf_counter() - t)
    return ts


a = np.ones(N, dtype=np.float32)
b = np.empty_like(a)
nbytes = a.nbytes
out = {"array_bytes": nbytes, "reps": REPS, "python": platform.python_version()}

a.sum(); np.copyto(b, a)  # warm up (page faults)
for name, fn, moved in [
    ("numpy_sum_read", lambda: a.sum(), nbytes),
    ("numpy_copy_read_plus_write", lambda: np.copyto(b, a), 2 * nbytes),
]:
    ts = timeit(fn)
    out[name] = {
        "best_GBps": moved / min(ts) / 1e9,
        "median_GBps": moved / statistics.median(ts) / 1e9,
    }

t = torch.from_numpy(a)
for threads in (1, 2, 4, 8, 16):
    torch.set_num_threads(threads)
    t.sum()
    ts = timeit(lambda: t.sum())
    out[f"torch_sum_read_{threads}threads"] = {
        "best_GBps": nbytes / min(ts) / 1e9,
        "median_GBps": nbytes / statistics.median(ts) / 1e9,
    }

for k, v in out.items():
    if isinstance(v, dict):
        print(f"{k:32s} best {v['best_GBps']:6.1f}  median {v['median_GBps']:6.1f} GB/s")
json.dump(out, open("scripts/p10-f4/bandwidth_results.json", "w"), indent=1)
