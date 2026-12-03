import numpy as np, torch
N=4
D=N+3
def views(rng, n=N, noise=0.15, jit=0.7):
    X=np.zeros((n,D))
    X[:,:N]=np.eye(N)+noise*rng.standard_normal((n,N))
    X[:,N:N+2]=jit*rng.standard_normal((n,2))
    X[:,N+2]=1.0
    return X
def run(mode,tau,steps=240,lr=0.3,seed=0,init=0.5,every=8):
    rng=np.random.default_rng(seed)
    g=torch.Generator().manual_seed(seed)
    W=(init*torch.randn(2,D,generator=g)).requires_grad_()
    drng=np.random.default_rng(123)
    DA=torch.tensor(views(drng),dtype=torch.float32); DB=torch.tensor(views(drng),dtype=torch.float32)
    def embed(X): z=X@W.T; return z/z.norm(dim=1,keepdim=True)
    def loss_fn(zA,zB):
        if mode=='pos': return -(zA*zB).sum(1).mean()
        z=torch.cat([zA,zB]); S=z@z.T/tau; n=len(zA)
        S=S.masked_fill(torch.eye(2*n,dtype=bool),-1e9)
        tgt=torch.cat([torch.arange(n,2*n),torch.arange(0,n)])
        return torch.nn.functional.cross_entropy(S,tgt)
    snaps=[]
    for t in range(steps+1):
        if t%every==0:
            with torch.no_grad():
                zA,zB=embed(DA),embed(DB)
                snaps.append((zA.numpy().copy(),zB.numpy().copy(),float(loss_fn(zA,zB))))
        if t==steps: break
        A=torch.tensor(views(rng),dtype=torch.float32);B=torch.tensor(views(rng),dtype=torch.float32)
        l=loss_fn(embed(A),embed(B)); W.grad=None; l.backward()
        with torch.no_grad(): W-=lr*(0.5*(1+np.cos(np.pi*t/steps)))*W.grad
    return snaps
def summary(s):
    zA,zB,l=s[-1]
    ang=np.sort(np.degrees(np.arctan2(zA[:,1],zA[:,0])))
    gaps=np.diff(np.r_[ang,ang[0]+360])
    pos=np.degrees(np.arccos(np.clip((zA*zB).sum(1),-1,1)))
    return l,gaps.round(0),pos.round(0)

def negcos(zA,zB):
    z=np.concatenate([zA,zB]); S=z@z.T; n=len(zA)
    m=np.ones((2*n,2*n),bool); np.fill_diagonal(m,False)
    for i in range(n): m[i,n+i]=m[n+i,i]=False
    return S[m].mean(), (zA*zB).sum(1).mean()

if __name__=='__main__':
    import json, sys
    out={}
    for key,(mode,tau) in {'0.1':('nce',0.1),'0.5':('nce',0.5),'1':('nce',1.0),'pos':('pos',0.5)}.items():
        snaps=run(mode,tau,seed=0)
        out[key]=[[round(float(v),4) for v in np.concatenate([zA.ravel(),zB.ravel()])]+[round(l,4)] for zA,zB,l in snaps]
    json.dump({'step_every':8,'runs':out},open(sys.argv[1],'w'),separators=(',',':'))
    # robustness over 8 seeds: mean cosine between views of different images and between the two views of one image, at the end
    for key,(mode,tau) in {'0.1':('nce',0.1),'0.5':('nce',0.5),'1':('nce',1.0),'pos':('pos',0.5)}.items():
        rows=[]
        for seed in range(8):
            zA,zB,l=run(mode,tau,seed=seed)[-1]
            nc,pc=negcos(zA,zB); rows.append((round(nc,2),round(pc,2)))
        print(key,'(neg cos, pos cos) per seed:',rows)
