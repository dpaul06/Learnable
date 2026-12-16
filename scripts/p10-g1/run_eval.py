import sys, json, re, time, numpy as np, pandas as pd, torch
from transformers import AutoTokenizer, AutoModelForCausalLM
import os; torch.set_num_threads(int(os.environ.get('NT','4')))
name, N = sys.argv[1], int(sys.argv[2])
D='/tmp/claude-1000/s/324158313396/scratchpad/P10.G1/'
tok=AutoTokenizer.from_pretrained(name); model=AutoModelForCausalLM.from_pretrained(name, torch_dtype=torch.float32).eval()
te=pd.read_parquet(D+'data/arce_test.parquet'); tr=pd.read_parquet(D+'data/arce_train.parquet')
def ok(r): return len(r.choices['text'])==4 and list(r.choices['label'])==list('ABCD')
te=te[[ok(r) for r in te.itertuples()]].reset_index(drop=True)
tr=tr[[ok(r) for r in tr.itertuples()]].reset_index(drop=True)
rng=np.random.RandomState(0)
idx=rng.permutation(len(te))[:300][:N]
# few-shot: five short train items with answer letters B D A C B
want=list('BDACB'); shots=[]; used=set()
tr['len']=[len(r.question)+sum(len(c) for c in r.choices['text']) for r in tr.itertuples()]
for w in want:
    c=tr[(tr.answerKey==w)&(tr.len<230)&(~tr.index.isin(used))].iloc[3]
    used.add(c.name); shots.append(c)
def items(df,i,order):
    r=df.iloc[i]; ch=list(r.choices['text']); k='ABCD'.index(r.answerKey)
    perm=list(range(4)) if order=='orig' else ([3,2,1,0] if order=='rev' else [(j+int(order[3:]))%4 for j in range(4)])
    # perm[j] = original index shown at position j
    ch2=[ch[p] for p in perm]; return r.question, ch2, perm.index(k)
def fmt_mc(q,ch,ans=None):
    s=f"Question: {q}\n"+"".join(f"{'ABCD'[j]}. {c}\n" for j,c in enumerate(ch))+"Answer:"
    return s+(f" {'ABCD'[ans]}\n\n" if ans is not None else "")
def fmt_cl(q,a=None): return f"Question: {q}\nAnswer:"+(f" {a}\n\n" if a is not None else "")
def prefix(kind,k):
    if k==0: return ""
    out=""
    for s in shots[:5]:
        ch=list(s.choices['text']); a='ABCD'.index(s.answerKey)
        out+= fmt_mc(s.question,ch,a) if kind=='mc' else fmt_cl(s.question,ch[a])
    return out
HEAD="The following are multiple choice questions about science.\n\n"
letter_ids=[tok.encode(" "+l,add_special_tokens=False) for l in 'ABCD']
assert all(len(x)==1 for x in letter_ids), letter_ids
letter_ids=[x[0] for x in letter_ids]
@torch.no_grad()
def next_logp(text):
    ids=tok(text,return_tensors='pt').input_ids
    lp=torch.log_softmax(model(ids).logits[0,-1].float(),-1); return lp
@torch.no_grad()
def cloze(ctx,conts):
    res=[]
    cids=tok(ctx,add_special_tokens=False).input_ids
    for c in conts:
        xi=tok(" "+c,add_special_tokens=False).input_ids
        ids=torch.tensor([cids+xi]); lp=torch.log_softmax(model(ids).logits[0].float(),-1)
        t=lp[len(cids)-1:-1].gather(1,torch.tensor(xi)[:,None])[:,0]
        res.append((float(t.sum()),len(xi),len((" "+c).encode())))
    return res
@torch.no_grad()
def gen(text,n=8):
    ids=tok(text,return_tensors='pt').input_ids
    o=model.generate(ids,max_new_tokens=n,do_sample=False,pad_token_id=tok.eos_token_id or 0)
    return tok.decode(o[0,ids.shape[1]:],skip_special_tokens=True)
def strict(s):
    m=re.match(r"^\s*([ABCD])(?![A-Za-z0-9])",s); return 'ABCD'.index(m.group(1)) if m else -1
def lenient(s):
    m=re.search(r"(?<![A-Za-z0-9])([ABCD])(?![A-Za-z0-9])",s); return 'ABCD'.index(m.group(1)) if m else -1
out={'model':name,'n':len(idx),'idx':[int(i) for i in idx],'ids':[te.iloc[i].id for i in idx],'cloze':{},'mc':{}}
t0=time.time()
for k in (0,5):
    pre=prefix('cl',k); rows=[]
    for i in idx:
        q,ch,a=items(te,i,'orig'); rows.append((cloze(pre+fmt_cl(q),ch),a))
        if len(rows)%50==0: print('  cl',k,len(rows),time.time()-t0,flush=True)
    out['cloze'][str(k)]=[{'sc':[list(map(float,x)) for x in r],'a':a} for r,a in rows]
    print(name,'cloze',k,time.time()-t0,flush=True)
for k in (0,5):
  for order in (('orig','rev','rot1','rot2','rot3') if k==0 else ('orig','rev')):
    pre=prefix('mc',k); rows=[]
    for i in idx:
        q,ch,a=items(te,i,order); p=next_logp(pre+fmt_mc(q,ch))
        l=p[letter_ids]; top=int(p.argmax())
        rows.append({'lp':[float(x) for x in l],'a':a,'top_is_letter':top in letter_ids,'top':tok.decode([top])})
    out['mc'][f'{k}_{order}']=rows
    print(name,'mc',k,order,time.time()-t0,flush=True)
# header variant (instruction line), zero-shot, orig
rows=[]
for i in idx:
    q,ch,a=items(te,i,'orig'); p=next_logp(HEAD+fmt_mc(q,ch)); rows.append({'lp':[float(x) for x in p[letter_ids]],'a':a})
out['mc']['0_head']=rows
# generation, orig order
gens={}
for k in (0,5):
    rows=[]
    for i in idx:
        q,ch,a=items(te,i,'orig'); s=gen(prefix('mc',k)+fmt_mc(q,ch))
        rows.append({'txt':s,'a':a,'strict':strict(s),'lenient':lenient(s)})
    gens[str(k)]=rows; print(name,'gen',k,time.time()-t0,flush=True)
out['gen']=gens
# full-text NLL for ppl / bits per byte, on "Question: q\nAnswer: correct"
nll=[]
for i in idx:
    q,ch,a=items(te,i,'orig'); txt=fmt_cl(q,ch[a]).rstrip("\n")
    ids=tok(txt,return_tensors='pt').input_ids
    if tok.bos_token_id is not None and ids[0,0]!=tok.bos_token_id: ids=torch.cat([torch.tensor([[tok.bos_token_id]]),ids],1)
    elif tok.bos_token_id is None: ids=torch.cat([torch.tensor([[tok.eos_token_id]]),ids],1)
    with torch.no_grad(): lg=model(ids).logits[0,:-1].float()
    l=torch.nn.functional.cross_entropy(lg,ids[0,1:],reduction='sum')
    nll.append([float(l),int(ids.shape[1]-1),len(txt.encode())])
out['nll']=nll
json.dump(out,open(D+'out_'+name.split('/')[-1]+'.json','w'))
print('done',time.time()-t0)
