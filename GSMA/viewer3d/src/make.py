"""4명 × 남녀 모델 동작 생성 → vapp/motion.json"""
import os; os.environ["OMP_NUM_THREADS"]=os.environ["OPENBLAS_NUM_THREADS"]="1"
import json,sys,pickle; from fit import *; import retarget as RT
from concurrent.futures import ProcessPoolExecutor
PL=[('aaron','Aaron Rai','male',1.13,50,'드라이버'),('tiger','Tiger Woods','male',1.13,50,'드라이버'),('ryu','류해란 (Haeran Ryu)','female',1.10,50,'드라이버'),('korda','Nelly Korda','female',.95,58,'아이언')]
MD={'male':'Male_Adult_08','female':'Female_Adult_17'}
def one(a):
    k,m=a; p=[x for x in PL if x[0]==k][0]; o=fit(k,Rig(W+f'glb/{MD[m]}.glb'),p[3],p[4]); pickle.dump({q:o[q] for q in ('X','M','ball','A','head','face','r','tag')},open(f'/tmp/fit_{k}_{m}.pkl','wb')); return k,m,export(o)
def prior():   # Tiger 2면 측정 결과를 단계별 몸통 사전값으로
    o=fit('tiger',Rig(W+'glb/Male_Adult_08.glb'),1.13,50); t=o['M']['t']; at=lambda c:[float(np.interp(x,t,gf(o['X'][:,c],2))) for x in o['M']['tk']]
    u=np.interp(t,np.r_[o['M']['tk'][0]-1,o['M']['tk'],o['M']['tk'][-1]+1],np.arange(-1,14)); z={q:gf(o['S'][q][:,2],1.5) for q in ('uL','uR','fL','fR','hand')}
    pickle.dump(dict(zu=u,z=z,ch=[list(np.array(at(6+j))/D2R) for j in range(3)],pe=[list(np.array(at(3+j))/D2R) for j in range(3)],pz=at(2)),open(PRIOR,'wb'))
if __name__=='__main__':
    prior(); J=[(p[0],m) for p in PL for m in MD]; out={'bones':['Bip01 '+b for b in RT.BONES]}
    with ProcessPoolExecutor(4) as ex: R=list(ex.map(one,J))
    for k,nm,sx,cl,pl,cn in PL:
        s=pickle.load(open(W+f'sess/{k}.pkl','rb')); out[k]=dict(name=nm,gender=sx,club=cn,motion={m:e for a,m,e in R if a==k},tempo=round(float(s['tempo']),1),k=round(float(s['k']),1))
    json.dump(out,open(W+'vapp/motion.json','w'),ensure_ascii=False,separators=(',',':'))
