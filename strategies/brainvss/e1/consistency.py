"""brainVSS E1: are the decoder's contexts the training records'? Walk the gold moves of 5 fresh-f messages through decode.py
and compare the open-gate logits with the training forward's (max abs difference per word).  python consistency.py <run dir>"""
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '../../../lib'))
from local_paths import LOCAL_DATA  # noqa: E402  (lib/local_paths.py: the local data and runs folders)
import sys, json, torch, numpy as np
sys.path.insert(0, 'strategies/rvss/model'); sys.path.insert(0, 'strategies/brainvss/e1')
import train as T, importlib.util
_sp=importlib.util.spec_from_file_location('e1decode','strategies/brainvss/e1/decode.py'); Dc=importlib.util.module_from_spec(_sp); _sp.loader.exec_module(Dc)
from model import E1, Data, word_stars, gap_stars
from prep import K, C_KIND, C_LAB, C_STOK, C_MSG
from core import State
torch.set_num_threads(2)
E=LOCAL_DATA + '/brainvss/e1'; md=sys.argv[1]
ck=torch.load(md+'/model.pt', map_location='cpu', weights_only=False); a=ck['args']
EV=Data(E+'/v3/fresh-f'); W=torch.as_tensor(word_stars(EV.vocab,1024)); G=torch.as_tensor(gap_stars(EV.gvocab,1024))
m=E1(1024,W,G,holder=a.get('holder',False),stack=a.get('stack',False)); m.load_state_dict({k:v for k,v in ck['state'].items() if k not in ('W','G')}, strict=False); m.eval()
R=Dc.Reader(md); R.branch_lim=3
post={}
for l in open(LOCAL_DATA + '/rvss/model/stations-fresh-f.jsonl'):
    o=json.loads(l); post[o['key']]=o['post']
gold=[json.loads(l) for l in open(LOCAL_DATA + '/brainvss/b1/fresh-f.jsonl')]
diffs=[]
for mi in range(5):
    o=gold[mi]
    with torch.no_grad():
        b=EV.batch(np.array([mi]),'cpu'); out=T.forward(m,b,want_cos=False)
    rec=b['rec']; kind=rec[:,C_KIND]
    tr={int(rec[i,C_STOK]): out['gates'][i,1:6] for i in range(len(rec)) if kind[i]==K['OPEN'] and rec[i,C_LAB]==0}
    R.prepare(o['words'],o['gaps'],post.get('\u0001'.join(o['words'])))
    H=Dc.Hyp(); H.S=State(o['words'],o['gaps']); H.moves=[]; H.openidx={}; H.kind={}; H.logp=0; H.nopen=0; H.done=False; H.raw=0
    for mv in o['moves']:
        S=H.S
        if mv['op']=='place':
            _,g=R.run([R.ctx(H,S.top().h,('w',S.p),'PLACE')])
            if S.p in tr: diffs.append(float((g[0,1:6]-tr[S.p]).abs().max()))
        if mv['op']=='close':   # the decoder needs the closed star's kind
            h=S.top().h; mem=R.members(H,h); aY=R.sub_min(S,h)
            terms=torch.stack([m.R[Dc.KI[x[2]]]*m.Zs(torch.tensor([x[0]-aY]))[0]*x[3] for x in mem]).sum(0,keepdim=True)
            piY=R.m.const_kind(terms)[0]; t=S.node(h).t
            H.kind[h]=(piY, R.m.T[Dc.TYP.index(t)]*(piY.to(torch.complex64)@R.KC), piY@R.m.thPC)
        S.apply(mv)
print('max |open logit diff| per word:', np.round(diffs,4))
