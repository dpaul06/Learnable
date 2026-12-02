# P4.12 reference: the deep stack of the widget (src/widgets/neural-networks/initFns.ts) in NumPy, with the same mulberry32 generator,
# Box-Muller normals and modified Gram-Schmidt. Run: python3 tests/data/P4.12-reference.py  (writes tests/data/P4.12-expected.json)
import numpy as np, math, json
M32=0xFFFFFFFF
def mulberry32(seed):
    a=[seed & M32]
    def rnd():
        a[0]=(a[0]+0x6d2b79f5)&M32
        t=a[0]
        t=((t ^ (t>>15)) * (t|1)) & M32
        t ^= (t + (((t ^ (t>>7)) * (t|61)) & M32)) & M32
        return ((t ^ (t>>14)) & M32)/4294967296
    return rnd
def normals(rnd,n):
    out=np.empty(n)
    for i in range(n):
        u1=1-rnd(); u2=rnd()
        out[i]=math.sqrt(-2*math.log(u1))*math.cos(2*math.pi*u2)
    return out
def uniforms(rnd,n):
    return np.array([rnd() for _ in range(n)])
W_=64; L_=10; B_=128
def mgs(A):
    # modified Gram-Schmidt on columns -> Q with orthonormal columns
    n=A.shape[0]; Q=A.copy()
    for j in range(n):
        for k in range(j):
            Q[:,j]-= (Q[:,k]@Q[:,j])*Q[:,k]
        Q[:,j]/=np.linalg.norm(Q[:,j])
    return Q
ACTS=['tanh','relu','sigmoid']
INITS=['zero','small','large','lecun','xavier','he','torch','orth1','orth2']
def make_W(init,seed,l):
    n=W_
    rnd=mulberry32(seed*1000+l)
    if init=='zero': return np.zeros((n,n))
    if init=='small': return 0.01*normals(rnd,n*n).reshape(n,n)
    if init=='large': return normals(rnd,n*n).reshape(n,n)
    if init=='lecun': return math.sqrt(1/n)*normals(rnd,n*n).reshape(n,n)
    if init=='he': return math.sqrt(2/n)*normals(rnd,n*n).reshape(n,n)
    if init=='xavier':
        a=math.sqrt(6/(2*n)); return ((2*uniforms(rnd,n*n)-1)*a).reshape(n,n)
    if init=='torch':
        a=1/math.sqrt(n); return ((2*uniforms(rnd,n*n)-1)*a).reshape(n,n)
    if init in('orth1','orth2'):
        g=1.0 if init=='orth1' else math.sqrt(2)
        return g*mgs(normals(rnd,n*n).reshape(n,n))
def f(act,z):
    if act=='tanh': return np.tanh(z)
    if act=='relu': return np.maximum(z,0)
    return 1/(1+np.exp(-z))
def df(act,z,a):
    if act=='tanh': return 1-a*a
    if act=='relu': return (z>0)*1.0
    return a*(1-a)
def run(act,init,seed):
    n=W_
    x=normals(mulberry32(seed*1000+500),B_*n).reshape(B_,n)
    Ws=[make_W(init,seed,l) for l in range(1,L_+1)]
    a=x; zs=[];as_=[]
    for W in Ws:
        z=a@W.T  # W[out,in]
        a=f(act,z); zs.append(z); as_.append(a)
    g=normals(mulberry32(seed*1000+700),B_*n).reshape(B_,n)
    gz=[None]*L_
    for l in range(L_-1,-1,-1):
        gzl=g*df(act,zs[l],as_[l]); gz[l]=gzl
        g=gzl@Ws[l]
    return dict(a=[float(v.std()) for v in as_], g=[float(v.std()) for v in gz], x=float(x.std()),
                z=[float(v.std()) for v in zs], arms=[float(np.sqrt((v**2).mean())) for v in as_])
if __name__ == '__main__':
    out = {}
    for seed in (1, 2):
        for act in ACTS:
            for init in INITS:
                r = run(act, init, seed)
                out[f'{act}:{init}:{seed}'] = {'a': r['a'], 'g': r['g']}
    json.dump(out, open('tests/data/P4.12-expected.json', 'w'))
    print(len(out), 'cases written')
