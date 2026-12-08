"""P9.8 reference values for the tree-search widget, written in plain Python and NumPy (not with the TypeScript).

Run from the repository root:  python3 tests/data/P9.8-reference.py   (writes tests/data/P9.8-reference.json, about 1 minute)
tests/P9.8.spec.ts compares src/widgets/rl/mctsFns.ts with it: the same seed must give the same tree after the same number of iterations.

Algorithm (UCT, Kocsis and Szepesvari 2006; Sutton and Barto, Sec. 8.11), tic-tac-toe, cells 0..8 in reading order, 1 = X, 2 = O:
  select  : from the root, while the node has no untried move and is not a finished game, go to the child with the largest
            W/N + c sqrt(ln N_parent / N_child) (ties: first in move order); W = wins for the player who moved into the child
            (win 1, draw 1/2, loss 0).
  expand  : one untried move, number floor(u * k) of the k untried moves in cell order (one draw u).
  simulate: uniformly random moves, number floor(u * k) of the k empty cells (one draw per move), until the game ends.
  backup  : every node on the path gets N += 1 and W += reward of its mover (not the root).
  play    : the most visited root move (ties: larger W/N, then first).
Flat mode: iteration i plays root move number (i mod k) and simulates; only the root's children keep statistics; the move played is the
  one with the largest W/N (ties: first).
All random numbers come from mulberry32(seed): the n-th output depends only on seed + n * 0x6d2b79f5, so a whole stream is one array.
"""
import json
import math
import os
import itertools
from functools import lru_cache

import numpy as np

M = 0xFFFFFFFF
LINES = [(0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6)]
PRESETS = {
    "fork": ((1, 0, 2, 0, 0, 1, 0, 0, 2), 1),
    "block": ((1, 2, 0, 0, 2, 0, 0, 0, 1), 1),
}
C = 1.41


def mulberry_stream(seed, n):
    a = (np.uint64(seed & M) + np.arange(1, n + 1, dtype=np.uint64) * np.uint64(0x6D2B79F5)) & np.uint64(M)
    t = a.astype(np.uint32)
    t = (((t ^ (t >> np.uint32(15))).astype(np.uint64) * (t | np.uint32(1)).astype(np.uint64)) & np.uint64(M)).astype(np.uint32)
    t2 = (((t ^ (t >> np.uint32(7))).astype(np.uint64) * (t | np.uint32(61)).astype(np.uint64)) & np.uint64(M)).astype(np.uint32)
    t = (t ^ ((t + t2) & np.uint32(M))).astype(np.uint32)
    t = (t ^ (t >> np.uint32(14))).astype(np.uint32)
    return (t.astype(np.float64) / 4294967296.0).tolist()


def winner(b):
    for x, y, z in LINES:
        if b[x] and b[x] == b[y] == b[z]:
            return b[x]
    return 0


def empties(b):
    return [i for i in range(9) if b[i] == 0]


def over(b):
    return winner(b) != 0 or not empties(b)


def put(b, m, p):
    return b[:m] + (p,) + b[m + 1:]


@lru_cache(None)
def minimax(b, p):  # value for X
    w = winner(b)
    if w:
        return 1 if w == 1 else -1
    em = empties(b)
    if not em:
        return 0
    vals = [minimax(put(b, m, p), 3 - p) for m in em]
    return max(vals) if p == 1 else min(vals)


def exact(b, p):
    return {m: (minimax(put(b, m, p), 3 - p) * (1 if p == 1 else -1)) for m in empties(b)}


class Node:
    def __init__(self, state, to_move, move, mover, parent):
        self.state, self.to_move, self.move, self.mover, self.parent = state, to_move, move, mover, parent
        self.terminal = over(state)
        self.untried = [] if self.terminal else empties(state)
        self.children, self.N, self.W = [], 0, 0.0


def reward(w, p):
    return 0.5 if w == 0 else (1.0 if w == p else 0.0)


def search(board, to_move, seed, mode, iters, checkpoints=(), log_first=0, c=C):
    u = mulberry_stream(seed, 8 * iters + 50)
    pos = 0
    root = Node(board, to_move, -1, 0, None)
    if mode == "flat":
        for m in root.untried:
            root.children.append(Node(put(board, m, to_move), 3 - to_move, m, to_move, root))
        root.untried = []
    chosen, log = {}, []
    for it in range(1, iters + 1):
        path, added = [root], None
        node = root
        if mode == "flat":
            node = root.children[(it - 1) % len(root.children)]
            path.append(node)
        else:
            while not node.terminal and not node.untried:
                node = max(node.children, key=lambda ch: ch.W / ch.N + c * math.sqrt(math.log(node.N) / ch.N))
                path.append(node)
            if not node.terminal:
                i = int(u[pos] * len(node.untried)); pos += 1
                m = node.untried.pop(i)
                ch = Node(put(node.state, m, node.to_move), 3 - node.to_move, m, node.to_move, node)
                node.children.append(ch)
                node, added = ch, m
                path.append(node)
        cells = []
        if node.terminal:
            w = winner(node.state)
        else:
            b, p = node.state, node.to_move
            while not over(b):
                em = empties(b)
                m = em[int(u[pos] * len(em))]; pos += 1
                cells.append(m)
                b, p = put(b, m, p), 3 - p
            w = winner(b)
        for nd in path:
            nd.N += 1
            if nd.parent is not None:
                nd.W += reward(w, nd.mover)
        if it <= log_first:
            log.append({"path": [nd.move for nd in path[1:]], "added": added, "rollout": cells, "winner": w})
        if it in checkpoints:
            chosen[it] = best_move(root, mode)
    return root, chosen, log


def best_move(root, mode):
    ch = [x for x in root.children if x.N > 0]
    if not ch:
        return None
    best = ch[0]
    for x in ch[1:]:
        if mode == "flat":
            if x.W / x.N > best.W / best.N:
                best = x
        elif x.N > best.N or (x.N == best.N and x.W / x.N > best.W / best.N):
            best = x
    return best.move


def depth2(root):
    return sorted([[ch.move, ch.N, ch.W, sorted([[g.move, g.N, g.W] for g in ch.children])] for ch in root.children])


def main():
    out = {"c": C, "presets": {}, "runs": {}, "rates": {}}
    checkpoints = (10, 30, 100, 300, 1000)
    for pid, (board, p) in PRESETS.items():
        ex = exact(board, p)
        out["presets"][pid] = {"board": list(board), "toMove": p, "exact": {str(m): v for m, v in ex.items()}}
        best_cells = [m for m, v in ex.items() if v == max(ex.values())]
        out["presets"][pid]["bestCells"] = best_cells
        for mode in ("uct", "flat"):
            for seed in (1, 2, 3):
                root, ch, log = search(board, p, seed, mode, 300, checkpoints=(10, 50, 200, 300), log_first=8)
                out["runs"][f"{pid}_{mode}_{seed}"] = {
                    "tree": depth2(root), "rootN": root.N, "chosen": {str(k): v for k, v in ch.items()},
                    "log": log, "preset": pid, "mode": mode, "seed": seed,
                }
            hits = {n: 0 for n in checkpoints}
            seeds = range(1, 501)
            for seed in seeds:
                _, ch, _ = search(board, p, seed, mode, 1000, checkpoints=checkpoints)
                for n in checkpoints:
                    hits[n] += ch[n] in best_cells
            out["rates"][f"{pid}_{mode}"] = {str(n): hits[n] / len(seeds) for n in checkpoints}
            print(pid, mode, out["rates"][f"{pid}_{mode}"], flush=True)
    # the exploration constant: share of 500 seeds whose most visited move is the best one, UCT only
    out["cvalues"] = {}
    for pid, (board, p) in PRESETS.items():
        best_cells = out["presets"][pid]["bestCells"]
        for cc in (0.0, 0.5, 1.41, 3.0):
            hits = {n: 0 for n in (100, 300, 1000)}
            for seed in range(1, 501):
                _, ch, _ = search(board, p, seed, "uct", 1000, checkpoints=(100, 300, 1000), c=cc)
                for n in hits:
                    hits[n] += ch[n] in best_cells
            out["cvalues"][f"{pid}_{cc}"] = {str(n): hits[n] / 500 for n in hits}
            print(pid, "c", cc, out["cvalues"][f"{pid}_{cc}"], flush=True)
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "P9.8-reference.json")
    with open(path, "w") as f:
        json.dump(out, f)
    print("wrote", path)


if __name__ == "__main__":
    main()
