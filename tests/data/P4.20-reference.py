# P4.20 reference: the deep stack of the widget (src/widgets/neural-networks/residualFlowFns.ts) in NumPy, with the same mulberry32
# generator and Box-Muller normals. Run: python3 tests/data/P4.20-reference.py  (writes tests/data/P4.20-expected.json)
import numpy as np, math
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
N=12; B=32; MAXL=24
def data(seed):
    X = normals(mulberry32(seed*1000+900), 2*B).reshape(2,B)
    y = np.sin(2*X[0]) + 0.5*X[1]**2 - 0.25   # made-up target
    return X, y
def init(seed, L, g, zero, bscale):
    E = normals(mulberry32(seed*1000+800), N*3).reshape(N,3)/math.sqrt(3)
    W1=[];W2=[]
    for l in range(1,L+1):
        a = normals(mulberry32(seed*1000+l), N*N).reshape(N,N)
        b = normals(mulberry32(seed*1000+100+l), N*N).reshape(N,N)
        W1.append(a*g*math.sqrt(2/N))
        W2.append(b*g*math.sqrt(1/N)*(1/math.sqrt(L) if bscale else 1)*(0 if zero else 1))
    r = normals(mulberry32(seed*1000+850), N)/math.sqrt(N)
    return dict(E=E,W1=W1,W2=W2,r=r)
def forward(P, X, skip):
    Xa = np.vstack([X, np.ones(X.shape[1])])
    h = P['E']@Xa
    hs=[h]; zs=[]; as_=[]
    for W1,W2 in zip(P['W1'],P['W2']):
        z = W1@h; a=np.maximum(z,0); f = W2@a
        h = h+f if skip else f
        zs.append(z); as_.append(a); hs.append(h)
    yhat = P['r']@h
    return Xa,hs,zs,as_,yhat
def loss_grads(P, X, y, skip):
    Xa,hs,zs,as_,yhat = forward(P,X,skip)
    Bn = X.shape[1]
    e = yhat-y
    L = np.mean(e**2)
    dy = 2*e/Bn
    G = np.outer(P['r'], dy)          # dL/dh_L  (N,B)
    gh=[None]*len(hs); gh[-1]=G
    gW1=[None]*len(zs); gW2=[None]*len(zs)
    gr = hs[-1]@dy
    for l in range(len(zs)-1,-1,-1):
        W1,W2=P['W1'][l],P['W2'][l]
        gW2[l] = G@as_[l].T
        da = W2.T@G
        dz = da*(zs[l]>0)
        gW1[l] = dz@hs[l].T
        back = W1.T@dz
        G = G+back if skip else back
        gh[l]=G
    gE = G@Xa.T
    return L, dict(E=gE,W1=gW1,W2=gW2,r=gr), [np.linalg.norm(v) for v in gh]
def train(seed,L,g,zero,bscale,skip,steps,lr):
    P=init(seed,L,g,zero,bscale); X,y=data(seed)
    losses=[]
    for t in range(steps+1):
        Lo,gr,_=loss_grads(P,X,y,skip)
        losses.append(Lo)
        if not np.isfinite(Lo) or Lo>1e6: break
        if t==steps: break
        P['E']-=lr*gr['E']; P['r']-=lr*gr['r']
        for l in range(L):
            P['W1'][l]-=lr*gr['W1'][l]; P['W2'][l]-=lr*gr['W2'][l]
    return losses
import json
if __name__ == '__main__':
    np.seterr(all='ignore')
    out = {'bars': {}, 'train': {}}
    for seed in (1, 2):
        for L in (4, 12, 24):
            for g in (0.5, 0.8, 1.0, 1.5):
                for skip in (0, 1):
                    for zero in (0, 1):
                        for bs in (0, 1):
                            if not skip and (zero or bs): continue
                            P = init(seed, L, g, bool(zero), bool(bs)); X, y = data(seed)
                            Lo, _, gh = loss_grads(P, X, y, bool(skip))
                            out['bars']['%d:%d:%g:%d:%d:%d' % (seed, L, g, skip, zero, bs)] = dict(loss=float(Lo), gh=[float(v) for v in gh])
    for (seed, L, g, skip, zero, bs, lr) in [(1,24,0.8,0,0,0,0.003),(1,24,0.8,1,0,0,0.003),(1,24,0.8,1,1,0,0.003),(1,24,0.8,1,0,1,0.003),
                                              (1,24,1.0,0,0,0,0.003),(1,24,1.0,1,1,0,0.003),(2,12,1.0,0,0,0,0.01),(2,12,1.0,1,0,1,0.01),(1,8,0.8,1,0,0,0.003)]:
        ls = train(seed, L, g, bool(zero), bool(bs), bool(skip), 300, lr)
        out['train']['%d:%d:%g:%d:%d:%d:%g' % (seed, L, g, skip, zero, bs, lr)] = dict(n=len(ls), losses=[float(v) for v in ls[::25]] + [float(ls[-1])], last=float(ls[-1]))
    json.dump(out, open('tests/data/P4.20-expected.json', 'w'))
    print(len(out['bars']), len(out['train']))
