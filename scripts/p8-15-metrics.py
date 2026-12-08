# Writes the data as JSON; src/widgets/generative/metricsData.ts is that JSON as `export default`. Run from the repo root to regenerate.
import numpy as np, json
MUS=np.array([[-2.2,1.6],[2.4,1.3],[0.1,-2.3]])
COVS=np.array([[[0.6,0.25],[0.25,0.4]],[[0.35,-0.1],[-0.1,0.7]],[[0.9,0.0],[0.0,0.25]]])
LS=np.array([np.linalg.cholesky(c) for c in COVS])
H=0.35
def make():
    rng=np.random.default_rng(15)
    def draw(n):
        z=rng.standard_normal((n,2)); k=np.arange(n)%3
        return np.round(MUS[k]+np.einsum('nij,nj->ni',LS[k],z),3)
    train=draw(300); test=draw(300)
    z=np.round(rng.standard_normal((300,2)),3)
    return train,test,z
def gen(z,m,s,shift,train=None,copy=False):
    if copy: return train.copy()
    k=np.arange(len(z))%m
    return MUS[k]+s*np.einsum('nij,nj->ni',LS[k],z)+np.array([shift,0.0])
def fd(a,b):
    m1,m2=a.mean(0),b.mean(0); A=np.cov(a.T); B=np.cov(b.T)
    w,v=np.linalg.eigh(A); sA=(v*np.sqrt(np.clip(w,0,None)))@v.T
    e=np.linalg.eigvalsh(sA@B@sA); tr=np.sqrt(np.clip(e,0,None)).sum()
    return ((m1-m2)**2).sum()+np.trace(A)+np.trace(B)-2*tr
def fd_closed(a,b):
    m1,m2=a.mean(0),b.mean(0); A=np.cov(a.T); B=np.cov(b.T)
    t=np.trace(A@B)+2*np.sqrt(np.linalg.det(A)*np.linalg.det(B))
    return ((m1-m2)**2).sum()+np.trace(A)+np.trace(B)-2*np.sqrt(t)
def pr(real,g,k=3):
    def radii(X):
        D=np.linalg.norm(X[:,None]-X[None],axis=2); D.sort(1); return D[:,k]
    def inside(P,X,r):
        D=np.linalg.norm(P[:,None]-X[None],axis=2); return (D<=r[None]).any(1).mean()
    return inside(g,real,radii(real)), inside(real,g,radii(g))
def toyis(x):
    ll=[]
    for k in range(3):
        d=x-MUS[k]; Ci=np.linalg.inv(COVS[k]); q=np.einsum('ni,ij,nj->n',d,Ci,d)
        ll.append(-0.5*q-0.5*np.log(np.linalg.det(COVS[k])))
    ll=np.array(ll).T; ll-=ll.max(1,keepdims=True); p=np.exp(ll); p/=p.sum(1,keepdims=True)
    py=p.mean(0); kl=(p*np.log(np.clip(p,1e-300,None)/py)).sum(1)
    return np.exp(kl.mean())
def kde_bpd(g,test,h=H):
    d2=((test[:,None]-g[None])**2).sum(2)
    lp=-d2/(2*h*h)-np.log(2*np.pi*h*h)
    mx=lp.max(1); ll=mx+np.log(np.exp(lp-mx[:,None]).sum(1))-np.log(len(g))
    return -ll.mean()/(2*np.log(2)), ll.mean()
def nn_med(g,train):
    D=np.linalg.norm(g[:,None]-train[None],axis=2); return np.median(D.min(1))
def allm(g,train,test):
    p,r=pr(test,g); b,_=kde_bpd(g,test)
    return dict(fd=fd(test,g),prec=p,rec=r,IS=toyis(g),bpd=b,nn=nn_med(g,train))
if __name__=="__main__":
    train,test,z=make()
    print("real train vs test baseline", {k:round(float(v),3) for k,v in allm(train,train,test).items()}, "IS test",toyis(test), "nn test",nn_med(test,train))
    presets={"honest":(3,1,0,False),"shifted":(3,1,1.5,False),"narrow":(3,0.25,0,False),"dropped":(2,1,0,False),"drop2":(1,1,0,False),"wide":(3,1.8,0,False),"copy":(3,1,0,True)}
    for n,(m,s,sh,c) in presets.items():
        print(n,{k:round(float(v),3) for k,v in allm(gen(z,m,s,sh,train,c),train,test).items()})
    g=gen(z,3,1,1.5,train); print(fd(test,g),fd_closed(test,g))
    json.dump(dict(mus=MUS.tolist(),covs=COVS.tolist(),train=train.tolist(),test=test.tolist(),z=z.tolist()),open("metricsData.json","w"),separators=(',',':'))
