import json,re,numpy as np
from math import sqrt
d=json.load(open('src/widgets/llm/benchEvalData.json'))
items=d['items']; N=d['n']
def wilson(k,n,z=1.96):
    p=k/n; dd=1+z*z/n; c=(p+z*z/(2*n))/dd; h=z*sqrt(p*(1-p)/n+z*z/(4*n*n))/dd; return c-h,c+h
def strict(s):
    m=re.match(r"^\s*([ABCD])(?![A-Za-z0-9])",s); return 'ABCD'.index(m.group(1)) if m else -1
def lenient(s):
    m=re.search(r"(?<![A-Za-z0-9])([ABCD])(?![A-Za-z0-9])",s); return 'ABCD'.index(m.group(1)) if m else -1
acc={}; flags={}
for m in d['models']:
    A={}
    for k in ('0','5'):
        rows=np.array(m['cl'][k]); lp=rows[:,:4]; tk=rows[:,4:]; ch=np.array([[len(c) for c in it['c']] for it in items]); a=np.array([it['a'] for it in items])
        for rule,s in (('sum',lp),('token',lp/tk),('char',lp/ch)):
            f=(s.argmax(1)==a); A[f'cloze-{k}-o-{rule}']=f
        for o in ('o','r'):
            lpm=np.array(m['mc'][k+o]); aa=a if o=='o' else 3-a
            A[f'letters-{k}-{o}-logit']=(lpm.argmax(1)==aa)
        g=m['gen'][k]
        A[f'letters-{k}-o-strict']=np.array([strict(x)==it['a'] for x,it in zip(g,items)])
        A[f'letters-{k}-o-lenient']=np.array([lenient(x)==it['a'] for x,it in zip(g,items)])
    acc[m['id']]={kk:float(v.mean()) for kk,v in A.items()}; flags[m['id']]=A
for mid,A in acc.items():
    v=list(A.values()); print(mid,'min %.3f max %.3f'%(min(v),max(v)), [k for k in A if A[k]==min(v)][0], [k for k in A if A[k]==max(v)][0])
    print('  ',{k:round(x,3) for k,x in A.items()})
b=acc['smollm2-135m']; k=int(round(b['cloze-0-o-sum']*N)); print('wilson 130/200',wilson(130,200),'100/200',wilson(100,200),'letters 51/200',wilson(51,200))
# paired: base cloze0 sum vs instruct135 cloze0 sum
F=flags
def disc(a,b):
    x=F[a[0]][a[1]]; y=F[b[0]][b[1]]; return int((x&~y).sum()),int((~x&y).sum())
print('base vs inst cloze0 sum',disc(('smollm2-135m','cloze-0-o-sum'),('smollm2-135m-instruct','cloze-0-o-sum')))
print('tok vs char within base',disc(('smollm2-135m','cloze-0-o-token'),('smollm2-135m','cloze-0-o-char')))
print('360m vs 135m-inst cloze0',disc(('smollm2-360m-instruct','cloze-0-o-sum'),('smollm2-135m-instruct','cloze-0-o-sum')))
print('360 vs 135base cloze0',disc(('smollm2-360m-instruct','cloze-0-o-sum'),('smollm2-135m','cloze-0-o-sum')))
print('gpt2 vs 135inst',disc(('gpt2','cloze-0-o-sum'),('smollm2-135m-instruct','cloze-0-o-sum')))
