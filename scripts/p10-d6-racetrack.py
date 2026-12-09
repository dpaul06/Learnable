# Toy racetrack: 9x5 grid, start (0,2), finish (8,2), route targets (2,2),(4,2),(6,2) pay once,
# lagoon target L=(4,0) pays +1 every time the agent ENTERS it (it respawns at once).
# Reward = points + bonus*[finished] - penalty*steps taken. Horizon H steps. Finishing ends the episode.
from functools import lru_cache
W, Hh = 9, 5
START = (0, 2); FIN = (8, 2); ROUTE = [(2, 2), (4, 2), (6, 2)]; LAG = (4, 0)
MOVES = [(1, 0), (-1, 0), (0, 1), (0, -1)]


def solve(bonus, pen, H=20):
    @lru_cache(None)
    def V(t, pos, mask):
        if t == H:
            return (0.0, None)
        best = None
        for d, (dx, dy) in enumerate(MOVES):
            x, y = pos[0] + dx, pos[1] + dy
            if not (0 <= x < W and 0 <= y < Hh):
                continue
            r = -pen
            m = mask
            if (x, y) == LAG:
                r += 1
            if (x, y) in ROUTE:
                i = ROUTE.index((x, y))
                if not (mask >> i) & 1:
                    r += 1
                    m = mask | (1 << i)
            if (x, y) == FIN:
                r += bonus
                val = r
            else:
                val = r + V(t + 1, (x, y), m)[0]
            if best is None or val > best[0] + 1e-9:
                best = (val, (x, y, m, d))
        return best

    path = [START]
    pos = START
    mask = 0
    pts = 0
    fin = False
    for t in range(H):
        v, a = V(t, pos, mask)
        x, y, m, d = a
        if (x, y) == LAG:
            pts += 1
        if m != mask:
            pts += 1
        pos = (x, y)
        mask = m
        path.append(pos)
        if pos == FIN:
            fin = True
            break
    total = V(0, START, 0)[0]
    return dict(total=round(total, 6), points=pts, finished=fin, steps=len(path) - 1, path=path)


if __name__ == "__main__":
    for b, p in [(0, 0), (2, 0), (8, 0), (10, 0), (12, 0), (20, 0), (20, 0.3), (20, 0.5), (20, 0.6), (20, 1.0), (0, 0.6), (0, 1.0)]:
        r = solve(b, p)
        print(b, p, r['total'], r['points'], r['finished'], r['steps'])
