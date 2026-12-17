"""P11.1 reference numbers (NumPy). Writes tests/data/P11.1-reference.json and prints the numbers quoted in the lesson."""
import json, sys
import numpy as np

N = 10
E = [(0,1),(0,2),(1,2),(1,3),(2,3),(3,4),(4,5),(5,6),(5,7),(6,8),(7,8),(7,9),(8,9)]
X = np.array([[1,0],[.9,.1],[1,0],[.8,.2],[.9,.1],[.1,.9],[0,1],[.2,.8],[0,1],[.1,.9]])
a = np.array([3,-3,3,-3.])
A = np.zeros((N,N))
for i,j in E: A[i,j]=A[j,i]=1
At = A+np.eye(N); dt = At.sum(1)
lrelu = lambda x: np.where(x>0,x,.2*x)

def attention(H):
    S = np.full((N,N),-np.inf)
    for i in range(N):
        for j in range(N):
            if At[i,j]: S[i,j] = lrelu(a[:2]@H[i]+a[2:]@H[j])
    P = np.exp(S-S.max(1,keepdims=True)); return P/P.sum(1,keepdims=True)
def mat(mode,H):
    if mode=='sum': return At
    if mode=='mean': return At/dt[:,None]
    if mode=='gcn': return At/np.sqrt(np.outer(dt,dt))
    return attention(H)
share = lambda H: H[:,0]/H.sum(1)
def run(mode,K=30):
    H = X.copy(); Hs=[H]
    for _ in range(K): H = mat(mode,H)@H; Hs.append(H)
    return Hs

out = {'edges':E,'X':X.tolist(),'a':a.tolist(),'degTilde':dt.tolist()}
for m in ['sum','mean','gcn','att']:
    Hs = run(m)
    out[m] = {'H':[h.tolist() for h in Hs],'spread':[float(np.std(share(h))) for h in Hs],'maxEntry':[float(h.max()) for h in Hs]}
out['att0'] = attention(X).tolist()

# hops
def bfs(s):
    d=[-1]*N; d[s]=0; q=[s]
    while q:
        u=q.pop(0)
        for v in range(N):
            if A[u,v] and d[v]<0: d[v]=d[u]+1; q.append(v)
    return d
sp=[bfs(s) for s in range(N)]
out['hops']=sp
out['seenCounts']={str(s):[sum(1 for j in range(N) if sp[s][j]<=k) for k in range(8)] for s in range(N)}

# GCN limit: h_i / sqrt(d~_i) is the same for every node after 400 rounds
Hg = run('gcn', 400)[400]
ratio = Hg[:,0]/np.sqrt(dt)
out['gcnLimit'] = {'ratio': ratio.tolist(), 'max_dev': float(np.abs(ratio-ratio[0]).max())}
# receptive-field locality: changing one node changes no node farther than k hops, for all four rules, k = 1..3
def _run_from(mode, Xp, k):
    H = Xp.copy()
    for _ in range(k): H = mat(mode, H)@H
    return H
checked = 0
for m in ['sum','mean','gcn','att']:
    for k in (1,2,3):
        base = _run_from(m, X, k)
        for src in range(N):
            Xp = X.copy(); Xp[src] = [0.5,0.5]
            d = np.abs(_run_from(m, Xp, k)-base).max(1)
            for tgt in range(N):
                if sp[src][tgt] > k:
                    assert d[tgt] < 1e-12, (m,k,src,tgt)
                    checked += 1
out['locality'] = {'pairs_checked': checked, 'ok': True}
# worked example: triangle 0-1-2 with a tail 2-3
Aw = np.array([[0,1,1,0],[1,0,1,0],[1,1,0,1],[0,0,1,0.]]); Xw = np.array([[1,0],[0,1],[1,1],[2,0.]])
Wt = np.array([[1,-0.5],[0.5,1.]])
Atw = Aw+np.eye(4); dw = Atw.sum(1)
Ahat = Atw/np.sqrt(np.outer(dw,dw))
Hw = np.maximum(Ahat@Xw@Wt,0)
out['worked']={'dTilde':dw.tolist(),'Ahat':Ahat.tolist(),'AX':(Ahat@Xw).tolist(),'AXW':(Ahat@Xw@Wt).tolist(),'H1':Hw.tolist(),
  'mean_AX':((Atw/dw[:,None])@Xw).tolist(),'sum_AX':(Atw@Xw).tolist()}

# C6 versus two triangles
def cyc(n,off=0): return [(off+i,off+(i+1)%n) for i in range(n)]
def adj(n,edges):
    M=np.zeros((n,n))
    for i,j in edges: M[i,j]=M[j,i]=1
    return M
C6=adj(6,cyc(6)); T2=adj(6,cyc(3)+cyc(3,3))
rng=np.random.default_rng(0)
Ws=[rng.normal(0,1,(3,3)) for _ in range(3)]
def gin_like(M,rounds=3):
    H=np.ones((6,3))
    for r in range(rounds):
        H=np.tanh(((1+0.0)*H+M@H)@Ws[r])
    return H
Hc=gin_like(C6); Ht=gin_like(T2)
out['wl']={'same_rows':bool(np.allclose(Hc,Hc[0]) and np.allclose(Ht,Ht[0])),'same_vec':bool(np.allclose(Hc[0],Ht[0])),
  'readout_c6':Hc.sum(0).tolist(),'readout_t2':Ht.sum(0).tolist(),
  'tri_c6':float(np.trace(np.linalg.matrix_power(C6,3))/6),'tri_t2':float(np.trace(np.linalg.matrix_power(T2,3))/6),
  'deg_c6':C6.sum(1).tolist(),'deg_t2':T2.sum(1).tolist()}
# mean vs sum on multisets
ms={'a':np.array([1.0]),'b':np.array([3.0])}
out['multiset']={'mean_aa':float(np.mean([1,1])),'mean_a':float(np.mean([1])),'sum_aa':2.0,'sum_a':1.0,
  'mean_13':float(np.mean([1,3])),'mean_1133':float(np.mean([1,1,3,3])),'max_13':3.0,'max_113':3.0,'mean_2_2':2.0,'mean_13b':2.0}

# receptive field growth in a tree where every node has 3 neighbours
out['tree']={str(k):1+3*(2**k-1) for k in range(0,9)}
out['cora']={'w1':1433*16,'w2':16*7,'dense':2708*2708,'nz':2*5429}

# karate club margins
import networkx as nx
G=nx.karate_club_graph(); n=34
Ak=nx.to_numpy_array(G,nodelist=range(n)); Atk=Ak+np.eye(n); dk=Atk.sum(1); Ahk=Atk/np.sqrt(np.outer(dk,dk))
y=np.array([0 if G.nodes[i]['club']=='Mr. Hi' else 1 for i in range(n)])
km={}
for k in [0,1,2,5,10,20,40]:
    P=np.linalg.matrix_power(Ahk,k); U=P/np.linalg.norm(P,axis=1,keepdims=True)
    s0=U@U[0]; s33=U@U[33]; pred=(s33>s0).astype(int)
    km[str(k)]={'correct':int((pred==y).sum()),'maxdiff':float(np.abs(s33-s0).max())}
out['karate']={'edges':int(G.number_of_edges()),'nodes':n,'club0':int((y==0).sum()),'club1':int((y==1).sum()),'k':km}

# transformer as complete-graph attention (check equality)
rs=np.random.default_rng(1); T=5; d=4
Q=rs.normal(size=(T,d)); K=rs.normal(size=(T,d)); V=rs.normal(size=(T,d))
S=Q@K.T/np.sqrt(d); P=np.exp(S-S.max(1,keepdims=True)); P/=P.sum(1,keepdims=True); att=P@V
Mfull=np.ones((T,T)); S2=np.where(Mfull>0,S,-np.inf); P2=np.exp(S2-S2.max(1,keepdims=True)); P2/=P2.sum(1,keepdims=True)
out['transformer']={'equal':bool(np.allclose(att,P2@V)),'edges_complete':T*T,'edges_causal':T*(T+1)//2}

json.dump(out,open('tests/data/P11.1-reference.json','w'))
if '-q' not in sys.argv:
    print('worked dTilde',dw,'\nAhat\n',Ahat.round(4),'\nAhat X\n',(Ahat@Xw).round(4),'\nAXW\n',(Ahat@Xw@Wt).round(4),'\nH1\n',Hw.round(4))
    print('mean AX',((Atw/dw[:,None])@Xw).round(4).tolist(),'sum AX',(Atw@Xw).tolist())
    print('wl',out['wl']); print('tree',out['tree']); print('cora',out['cora']); print('karate',json.dumps(out['karate']))
    print('transformer',out['transformer'])
    print('gcn limit ratio',round(float(ratio[0]),5),'max deviation',out['gcnLimit']['max_dev'],'| locality pairs checked',checked)
    for m in ['sum','mean','gcn','att']:
        print(m,'spread',[round(out[m]['spread'][k],3) for k in (0,1,2,5,10,20,30)],'max',[round(out[m]['maxEntry'][k],1) for k in (0,1,2,3,5,10)])
    print('r1 node5',{m:np.round(run(m)[1][5],4).tolist() for m in ['sum','mean','gcn','att']})
    P=attention(X); print('att0 node4',P[4].round(3)[[3,4,5]],'node5',P[5].round(3)[[4,5,6,7]])
    print('node 0 seen',out['seenCounts']['0'],'node5',out['seenCounts']['5'],'node 9',out['seenCounts']['9'])
    print('after 30 att shares',share(run('att')[30]).round(3),'mean 30',share(run('mean')[30]).round(3))
