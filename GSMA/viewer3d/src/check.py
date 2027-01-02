"""내보낸 동작(motion.json 형식)의 뼈 회전만 보고 팔 관절 각도를 역산해 인체 가동 범위를 벗어난 비율을 검사. usage: check.py file…"""
import json,sys,base64
from fit import *
import retarget as RT
LIMC=dict(elbow=(-5,150),twist=(-95,75),pron=(-90,85),wflex=(-75,80),wdev=(-30,40),adduct=(None,.80),ext=(None,.65),elev=(-12,40),prot=(-28,38))
def angles(m,rig):
    n=m['n']; Q=np.frombuffer(base64.b64decode(m['q']),'<i2').reshape(n,len(RT.BONES),4)/32000; r=rig.r; G={}
    for i,b in enumerate(RT.BONES): p=r[b]['par']; G[b]=(G[p] if p in G else np.broadcast_to(r[p]['R'],(n,3,3)))@Rt.from_quat(Q[:,i]).as_matrix()
    D={b:G[b]@r[b]['R'].T for b in G}; out={}
    for sd in 'LR':
        z=rig.A[sd]; f=mirR if sd=='R' else (lambda x:x); C=f(D['Spine2']); T=np.swapaxes; cl=f(D[f'{sd} Clavicle']); U=f(D[f'{sd} UpperArm'])@z['U0']; F=f(D[f'{sd} Forearm'])@z['F0']; H=f(D[f'{sd} Hand'])@z['H0']
        u,h=U[...,0],U[...,1]; fd=F[...,0]; dot=lambda a,b:(a*b).sum(-1); hxu=np.cross(h,u)
        bend=np.arccos(np.clip(dot(u,fd),-1,1))/D2R; hinge=np.arctan2(dot(fd,hxu),dot(fd,u))/D2R; off=np.arcsin(np.clip(dot(fd,h),-1,1))/D2R   # 경첩축 밖으로 꺾인 각
        E=T(cl,-1,-2)@U@UREF.T; tw=twist(E)/D2R; uc=mv(T(C,-1,-2),u)
        h2=nrm(h-fd*dot(h,fd)[:,None]); Hn0=np.stack([fd,h2,np.cross(fd,h2)],-1); W_=T(Hn0,-1,-2)@H
        # 손 = Rx(회내) Rz(굴곡) Ry(-편위)
        e=Rt.from_matrix(W_).as_euler('XZY')/D2R; Lc=T(C,-1,-2)@cl; pr=-np.arctan2(-Lc[:,2,0],Lc[:,0,0])/D2R; ev=np.arcsin(np.clip(Lc[:,1,0],-1,1))/D2R
        out[sd]=dict(elbow=hinge,off=off,twist=tw,pron=e[:,0],wflex=e[:,1],wdev=-e[:,2],adduct=-uc[:,0],ext=-uc[:,2],elev=ev,prot=pr)
    return out
if __name__=='__main__':
    rigs={'male':Rig(W+'glb/Male_Adult_08.glb'),'female':Rig(W+'glb/Female_Adult_17.glb')}
    for fn in sys.argv[1:]:
        s=open(fn).read(); s=s[s.index('{'):s.rindex('}')+1]; D=json.loads(s); print('==',fn)
        for k in ('aaron','tiger','ryu','korda'):
            for sx in rigs:
                A=angles(D[k]['motion'][sx],rigs[sx]); n=D[k]['motion'][sx]['n']; bad=np.zeros(n,bool); why=[]
                for sd in 'LR':
                    for q,v in A[sd].items():
                        if q=='off': b=abs(v)>12
                        else: lo,hi=LIMC[q]; b=(v>hi)|((v<lo) if lo is not None else False)
                        if b.any(): why.append(f'{sd}.{q} {100*b.mean():.0f}%({v.min():.0f}~{v.max():.0f})' if q not in('adduct','ext') else f'{sd}.{q} {100*b.mean():.0f}%')
                        bad|=b
                sp=max(np.abs(np.gradient(np.unwrap(A[sd][q]*D2R)/D2R)).max()*HZ for sd in 'LR' for q in ('elbow','twist','pron'))
                print(f'{k:6s}{sx:7s} 범위 밖 프레임 {100*bad.mean():4.0f}%  최대 관절속도 {sp:6.0f}°/s ',' '.join(why))
