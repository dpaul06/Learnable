# P4.16 reference: the deep stack of the widget (src/widgets/neural-networks/gradientFlowFns.ts) in NumPy, with the same mulberry32
# generator and Box-Muller normals. Run: python3 tests/data/P4.16-reference.py  (writes tests/data/P4.16-expected.json)
import numpy as np, math, json
M32 = 0xFFFFFFFF
def mulberry32(seed):
    a = [seed & M32]
    def rnd():
        a[0] = (a[0] + 0x6d2b79f5) & M32
        t = a[0]
        t = ((t ^ (t >> 15)) * (t | 1)) & M32
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & M32)) & M32
        return ((t ^ (t >> 14)) & M32) / 4294967296
    return rnd
def normals(rnd, n):
    out = np.empty(n)
    for i in range(n):
        u1 = 1 - rnd(); u2 = rnd()
        out[i] = math.sqrt(-2 * math.log(u1)) * math.cos(2 * math.pi * u2)
    return out
N = 32; MAXL = 30
def raw_weights(seed, l):
    return normals(mulberry32(seed * 1000 + l), N * N).reshape(N, N)
def phi(act, z):
    if act == 'tanh': return np.tanh(z)
    if act == 'relu': return np.maximum(z, 0)
    return 1 / (1 + np.exp(-z))
def dphi(act, z, h):
    if act == 'tanh': return 1 - h * h
    if act == 'relu': return (z > 0) * 1.0
    return h * (1 - h)
def run(act, depth, gain, resid, seed):
    """Returns bars[l-1] = ||delta_l|| for l=1..depth, where delta_l = dL/dz_l (the gradient of layer l's bias)."""
    Ws = [raw_weights(seed, l) * gain / math.sqrt(N) for l in range(1, depth + 1)]
    h = normals(mulberry32(seed * 1000 + 500), N)
    zs = []; hs = []
    for W in Ws:
        z = W @ h
        a = phi(act, z)
        h = h + a if resid else a
        zs.append(z); hs.append(a)   # hs holds the branch output phi(z)
    g = normals(mulberry32(seed * 1000 + 700), N); g /= np.linalg.norm(g)
    bars = [0.0] * depth
    for l in range(depth - 1, -1, -1):
        d = g * dphi(act, zs[l], hs[l])
        bars[l] = float(np.linalg.norm(d))
        back = Ws[l].T @ d
        g = g + back if resid else back
    return bars
CASES = []
for seed in (1, 2):
    for act in ('sigmoid', 'tanh', 'relu'):
        for depth in (5, 20, 30):
            for gain in (0.5, 1.0, 1.4, 2.0, 3.0):
                for resid in (False, True):
                    CASES.append((act, depth, gain, resid, seed))
if __name__ == '__main__':
    out = {}
    for c in CASES:
        out['%s:%d:%g:%d:%d' % (c[0], c[1], c[2], c[3], c[4])] = run(*c)
    json.dump(out, open('tests/data/P4.16-expected.json', 'w'))
    print(len(out), 'cases written')
    for c in [('sigmoid',20,1.0,False,1),('sigmoid',30,1.0,False,1),('tanh',30,1.0,False,1),('relu',30,1.41,False,1),('relu',30,0.7,False,1),('relu',30,3.0,False,1),('relu',30,1.41,True,1),('sigmoid',30,1.0,True,1),('relu',30,0.5,True,1),('tanh',30,0.5,False,1),('sigmoid',30,3.0,False,1)]:
        b = run(*c); print(c, 'last %.3g first %.3g ratio %.3g' % (b[-1], b[0], b[0]/b[-1]))
