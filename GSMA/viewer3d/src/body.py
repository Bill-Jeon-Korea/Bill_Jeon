"""인체 관절 모형(각도 단위 파라미터) – 왼팔 기준으로 정의하고 오른팔은 좌우 대칭으로 계산. 모든 함수는 (N,...) 배치 연산."""
import numpy as np
from retarget import loadrig,nrm
D2R=np.pi/180
def _st(r): return np.stack([np.stack(x,-1) for x in r],-2)
def rx(a): c,s,o,z=np.cos(a),np.sin(a),np.ones_like(a),np.zeros_like(a); return _st([[o,z,z],[z,c,-s],[z,s,c]])
def ry(a): c,s,o,z=np.cos(a),np.sin(a),np.ones_like(a),np.zeros_like(a); return _st([[c,z,s],[z,o,z],[-s,z,c]])
def rz(a): c,s,o,z=np.cos(a),np.sin(a),np.ones_like(a),np.zeros_like(a); return _st([[c,-s,z],[s,c,z],[z,z,o]])
def rod(v):   # 회전벡터 → 행렬
    th=np.sqrt((v*v).sum(-1)+1e-16); k=v/th[...,None]; c,s=np.cos(th),np.sin(th); C=1-c; x,y,z=k[...,0],k[...,1],k[...,2]
    return _st([[c+x*x*C,x*y*C-z*s,x*z*C+y*s],[y*x*C+z*s,c+y*y*C,y*z*C-x*s],[z*x*C-y*s,z*y*C+x*s,c+z*z*C]])
def rotax(k,a): return rod(np.asarray(k)*np.asarray(a)[...,None])
def logm(R):  # 행렬 → 회전벡터 (각도 < 180)
    c=np.clip((R[...,0,0]+R[...,1,1]+R[...,2,2]-1)/2,-1,1); th=np.arccos(c); w=np.stack([R[...,2,1]-R[...,1,2],R[...,0,2]-R[...,2,0],R[...,1,0]-R[...,0,1]],-1)
    return w*(th/(2*np.sin(th)+1e-9))[...,None]
mv=lambda R,v:np.einsum('...ij,...j->...i',R,v)
MIR=np.diag([-1.,1,1])
mirR=lambda R:MIR@R@MIR
mirv=lambda v:v*np.array([-1.,1,1])
# 파라미터 배치 (라디안 / m)
NP=27; PEL=slice(0,3); PR=slice(3,6); CH=slice(6,9); ARMP={'L':9,'R':18}   # +0 쇄골 전방, +1 쇄골 거상, +2..4 어깨 회전벡터, +5 팔꿈치 굽힘, +6 회내, +7 손목 굴곡(+)/신전(-), +8 척측(+)/요측(-)
# 그립: 손 좌표(x=손가락, y=손바닥, z=새끼손가락 쪽)
GTH={'L':64*D2R,'R':62*D2R}; GPOS={'L':-.033,'R':.044}; FACE=12*D2R
D0=np.array([0.,-.7071068,.7071068]); H0=np.array([-1.,0,0])     # 기준 자세: 팔을 앞쪽 아래 45°, 팔꿈치 축은 안쪽
class Rig:
    def __init__(s,f):
        r=s.r=loadrig(f); g=s.g=lambda q:r[q]['p']
        s.hipJ=(g('L Thigh')+g('R Thigh'))/2; s.shJ=(g('L UpperArm')+g('R UpperArm'))/2
        s.u1=np.linalg.norm(g('L Forearm')-g('L UpperArm')); s.u2=np.linalg.norm(g('L Hand')-g('L Forearm')); s.AL=s.u1+s.u2
        s.l1=np.linalg.norm(g('L Calf')-g('L Thigh')); s.l2=np.linalg.norm(g('L Foot')-g('L Calf'))
        s.A={}
        for sd in 'LR':
            m=(lambda v:v) if sd=='L' else mirv
            cl,ua,fa,ha=[m(g(f'{sd} {q}')) for q in ('Clavicle','UpperArm','Forearm','Hand')]
            M=r[f'{sd} Hand']['R'] if sd=='L' else MIR@r[f'{sd} Hand']['R']
            ud,fd=nrm(ua*0+fa-ua),nrm(ha-fa); h=nrm(np.cross(ud,fd)); 
            if h@H0<0: h=-h
            x=M[:,0]; y=M[:,1]*np.sign(M[:,1]@np.array([-1,-1,0.]))
            s.A[sd]=dict(cl=cl,ua=ua,U0=np.stack([ud,h,np.cross(ud,h)],1),F0=np.stack([fd,h,np.cross(fd,h)],1),H0=np.stack([x,y,np.cross(x,y)],1),flex0=np.arccos(ud@fd))
UREF=np.stack([D0,H0,np.cross(D0,H0)],1)
def trunkR(p): return rz(-p[...,2])@rx(p[...,1])@ry(p[...,0])      # [회전, 숙임, 옆기울기]
def spine(rig,X):
    g=rig.g; Rp,Rc=trunkR(X[:,PR]),trunkR(X[:,CH]); d=logm(np.swapaxes(Rp,-1,-2)@Rc); Sl=lambda u:Rp@rod(d*u)
    R={'Pelvis':Rp,'Spine':Sl(.25),'Spine1':Sl(.62),'Spine2':Rc}; P={'Pelvis':X[:,PEL]+mv(Rp,g('Pelvis')-rig.hipJ)}
    for q,pa in (('Spine','Pelvis'),('Spine1','Spine'),('Spine2','Spine1'),('Neck','Spine2')): P[q]=P[pa]+mv(R[pa],g(q)-g(pa))
    return R,P,Rc
def arm(rig,X,sd,Rc,neck):
    """왼팔 좌표계(오른팔은 거울상)로 계산해 반환: 각 관절 위치와 뼈 좌표축"""
    a=rig.A[sd]; k=ARMP[sd]; q=X[:,k:k+9]; m=sd=='R'; C=mirR(Rc) if m else Rc; nk=mirv(neck) if m else neck
    pc=nk+mv(C,a['cl']-(mirv(rig.g('Neck')) if m else rig.g('Neck')))
    Rcl=C@ry(-q[:,0])@rz(q[:,1]); sh=pc+mv(Rcl,a['ua']-a['cl']); E=rod(q[:,2:5]); U=Rcl@E@UREF
    f=q[:,5]; u,h,w=U[...,0],U[...,1],U[...,2]; hxu=np.cross(h,u); fd=np.cos(f)[:,None]*u+np.sin(f)[:,None]*hxu
    F=np.stack([fd,h,np.cross(fd,h)],-1); el=sh+u*rig.u1; wr=el+fd*rig.u2
    Hn=rotax(fd,q[:,6])@F; Hd=Hn@rz(q[:,7])@ry(-q[:,8])                # 로컬 z(척골쪽) 축 굴곡, y(손바닥) 축 편위
    th=GTH[sd]; vl=np.array([np.cos(th),0,-np.sin(th)]); v=mv(Hd,vl); gp=wr+mv(Hd,np.array([.080,.028,0.])); palm=Hd[...,1]
    o=dict(Rcl=Rcl,U=U,F=F,H=Hd,Hn=Hn,sh=sh,el=el,wr=wr,v=v,g=gp-v*GPOS[sd],palm=palm,udc=mv(np.swapaxes(C,-1,-2),u),E=E)
    if m:
        for n in ('sh','el','wr','v','g','palm'): o[n]=mirv(o[n])
    return o
def twist(E):  # 상완 축회전(기준 자세 대비): + = 내회전
    c=np.sqrt(np.clip(1+E[...,0,0]+E[...,1,1]+E[...,2,2],1e-9,None))/2; v=np.stack([E[...,2,1]-E[...,1,2],E[...,0,2]-E[...,2,0],E[...,1,0]-E[...,0,1]],-1)/(4*c[...,None]); return 2*np.arctan2(v@D0,c)
