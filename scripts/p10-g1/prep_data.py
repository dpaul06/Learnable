import json, re, sys, numpy as np, pandas as pd
D='/tmp/claude-1000/s/324158313396/scratchpad/P10.G1/'
OUT=sys.argv[1]
names=[('HuggingFaceTB/SmolLM2-135M','smollm2-135m','SmolLM2-135M'),('HuggingFaceTB/SmolLM2-135M-Instruct','smollm2-135m-instruct','SmolLM2-135M-Instruct'),('HuggingFaceTB/SmolLM2-360M-Instruct','smollm2-360m-instruct','SmolLM2-360M-Instruct'),('gpt2','gpt2','GPT-2 small')]
te=pd.read_parquet(D+'data/arce_test.parquet'); tr=pd.read_parquet(D+'data/arce_train.parquet')
def ok(r): return len(r.choices['text'])==4 and list(r.choices['label'])==list('ABCD')
te=te[[ok(r) for r in te.itertuples()]].reset_index(drop=True)
tr=tr[[ok(r) for r in tr.itertuples()]].reset_index(drop=True)
outs={n[1]:json.load(open(D+'out_'+n[0].split('/')[-1]+'.json')) for n in names}
ref=outs['smollm2-135m']; idx=ref['idx']; N=len(idx)
items=[]
for i in idx:
    r=te.iloc[i]; items.append({'id':r.id,'q':r.question,'c':[str(x) for x in r.choices['text']],'a':'ABCD'.index(r.answerKey)})
# few-shot items: same rule as run_eval
want=list('BDACB'); shots=[]; used=set()
tr['len']=[len(r.question)+sum(len(c) for c in r.choices['text']) for r in tr.itertuples()]
for w in want:
    c=tr[(tr.answerKey==w)&(tr.len<230)&(~tr.index.isin(used))].iloc[3]; used.add(c.name)
    shots.append({'id':c.id,'q':c.question,'c':[str(x) for x in c.choices['text']],'a':'ABCD'.index(c.answerKey)})
r2=lambda v:[round(float(x),4) for x in v]
models=[]
for hf,mid,label in names:
    o=outs[mid]; assert o['idx']==idx
    m={'id':mid,'label':label,'cl':{},'mc':{},'gen':{}}
    for k in ('0','5'):
        m['cl'][k]=[r2([s[0] for s in row['sc']])+[int(s[1]) for s in row['sc']] for row in o['cloze'][k]]
        m['gen'][k]=[g['txt'] for g in o['gen'][k]]
    for key,rows in o['mc'].items():
        if key in ('0_orig','0_rev','5_orig','5_rev'):
            m['mc'][key.replace('_orig','o').replace('_rev','r').replace('_','')]=[r2(r['lp']) for r in rows]
    models.append(m)
json.dump({'source':'allenai/ai2_arc ARC-Easy (Clark et al. 2018, arXiv 1803.05457)','license':"CC BY-SA 4.0 (the ARC items only; they are not covered by this site's licences)",'n':N,'start':80,'items':items,'shots':shots,'models':models},open(OUT,'w'),ensure_ascii=False,separators=(',',':'))
# extra stats for the text (computed from FULL precision outputs)
stats={}
for hf,mid,label in names:
    o=outs[mid]; s={}
    def acc(x): return float(np.mean(x))
    for k in ('0','5'):
        rows=o['cloze'][k]
        sc=np.array([[x[0] for x in r['sc']] for r in rows]); tk=np.array([[x[1] for x in r['sc']] for r in rows]); ch=np.array([[len(c) for c in items[i]['c']] for i in range(N)]); a=np.array([r['a'] for r in rows])
        s[f'cloze{k}_sum']=acc(sc.argmax(1)==a); s[f'cloze{k}_tok']=acc((sc/tk).argmax(1)==a); s[f'cloze{k}_chr']=acc((sc/ch).argmax(1)==a)
        g=o['gen'][k]; s[f'gen{k}_strict']=acc([x['strict']==x['a'] for x in g]); s[f'gen{k}_len']=acc([x['lenient']==x['a'] for x in g])
        s[f'gen{k}_nostrict']=int(sum(x['strict']<0 for x in g)); s[f'gen{k}_nolen']=int(sum(x['lenient']<0 for x in g))
    for key,rows in o['mc'].items():
        lp=np.array([r['lp'] for r in rows]); a=np.array([r['a'] for r in rows])
        s['mc_'+key]=acc(lp.argmax(1)==a); s['mcshare_'+key]=[float(np.mean(lp.argmax(1)==j)) for j in range(4)]
        s['mcletter_'+key]=acc([r['top_is_letter'] for r in rows]) if 'top_is_letter' in rows[0] else None
    nll=np.array(o['nll']); s['ppl_tok']=float(np.exp(nll[:,0].sum()/nll[:,1].sum())); s['bpb']=float(nll[:,0].sum()/nll[:,2].sum()/np.log(2)); s['ntok']=int(nll[:,1].sum()); s['nbytes']=int(nll[:,2].sum())
    stats[mid]=s
json.dump(stats,open(D+'stats.json','w'),indent=1)
print(json.dumps(stats,indent=1))
