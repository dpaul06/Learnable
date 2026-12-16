import torch, numpy as np
from transformers import AutoTokenizer, AutoModelForCausalLM
torch.set_num_threads(2)
texts={
'famous':"When in the Course of human events, it becomes necessary for one people to dissolve the political bands which have connected them with another, and to assume among the powers of the earth, the separate and equal station to which the Laws of Nature and of Nature's God entitle them, a decent respect to the opinions of mankind requires that they should declare the causes which impel them to the separation.",
'new':"On the third morning the ferry captain taught the new cook to mend nets with copper wire, and the cook, who had never seen the sea, wrote down every knot in a notebook that smelled of lemons and diesel, because nobody on the quay had ever stopped to explain anything to him.",
}
for name in ['gpt2','HuggingFaceTB/SmolLM2-135M']:
    tok=AutoTokenizer.from_pretrained(name); m=AutoModelForCausalLM.from_pretrained(name).eval()
    for k,t in texts.items():
        ids=tok(t,return_tensors='pt').input_ids
        bos=tok.bos_token_id if tok.bos_token_id is not None else tok.eos_token_id
        ids=torch.cat([torch.tensor([[bos]]),ids],1)
        with torch.no_grad(): lp=torch.log_softmax(m(ids).logits[0,:-1].float(),-1)
        t_lp=lp.gather(1,ids[0,1:,None])[:,0].numpy()
        n=len(t_lp); kk=max(1,int(round(0.2*n))); mk=np.sort(t_lp)[:kk].mean()
        print(name.split('/')[-1],k,'tokens',n,'mean lp %.3f'%t_lp.mean(),'min20%% lp %.3f'%mk,'k',kk)
