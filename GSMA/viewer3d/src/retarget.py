"""리그(GLB) 읽기, 다리 IK, 발 궤적 등 fit.py 가 쓰는 공통 함수"""
import json,struct,pickle,sys,base64,numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d as gf
from scipy.spatial.transform import Rotation as R
W='/home/user/work/'; HZ=120
BONES=['Pelvis','Spine','Spine1','Spine2','Neck','Head','L Clavicle','L UpperArm','L Forearm','L Hand','R Clavicle','R UpperArm','R Forearm','R Hand',
 'L Thigh','L Calf','L Foot','L Toe0','R Thigh','R Calf','R Foot','R Toe0']
nrm=lambda v:v/(np.linalg.norm(v,axis=-1,keepdims=True)+1e-9)
def loadrig(f):
    b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+n]); N=g['nodes']; out={}
    def walk(i,M,par):
        x=N[i]; L=np.eye(4); L[:3,:3]=R.from_quat(x.get('rotation',[0,0,0,1])).as_matrix()*np.array(x.get('scale',[1,1,1])); L[:3,3]=x.get('translation',[0,0,0])
        G=M@L; nm=x['name'].replace('Bip01 ',''); out[nm]=dict(G=G,par=par)
        for c in x.get('children',[]): walk(c,G,nm)
    for r in g['scenes'][0]['nodes']: walk(r,np.eye(4),None)
    for o in out.values():
        m=o['G'][:3,:3]; o['s']=np.linalg.norm(m,axis=0); o['R']=m/o['s']; o['p']=o['G'][:3,3]
    return out
def basis(x,y):  # x 우선, y 직교화 → 열 [x,y,z]
    x=nrm(x); y=nrm(y-x*(x@y)); return np.stack([x,y,np.cross(x,y)],1)
def basis_y(y,x):
    y=nrm(y); x=nrm(x-y*(x@y)); return np.stack([x,y,np.cross(x,y)],1)
def ik(a,t,l1,l2,pole):
    d=t-a; D=np.linalg.norm(d); D2=min(D,(l1+l2)*0.9985); u=d/(D+1e-9)
    c=(l1*l1+D2*D2-l2*l2)/(2*l1*D2); c=np.clip(c,-1,1); s=np.sqrt(1-c*c)
    p=pole-a; p=p-u*(p@u); p=nrm(p); return a+u*c*l1+p*s*l1, a+u*D2
def feet(r,st,kf,n,ankH):
    """발 궤적: 왼발 고정(피니시에 바깥으로 살짝 회전), 오른발은 발끝 축으로 뒤꿈치가 들림. 타깃 방향 x 원점 = 두 발 중앙"""
    Ry=lambda q:R.from_euler('y',q).as_matrix(); g=lambda q:r[q]['p']; toe=np.radians(22); yaw0={'L':toe,'R':-np.radians(10)}
    lift=kf([0,0,0,0,0,2,10,26,34,42,52,70,78]); fy=kf([0,0,0,0,0,0,3,10,14,20,34,52,58]); ltoe=kf([0]*7+[0,2,5,11,22,25]); wf=kf([0]*9+[.1,.3,.85,1]); out={}
    for sd in 'LR':
        base=g(f'{sd} Foot'); tip=g(f'{sd} Toe0'); tl=np.array([0,0.,np.hypot(*(tip-base)[[0,2]])]); ya0=np.arctan2((tip-base)[0],(tip-base)[2]); A=np.zeros((n,3)); Rf=np.zeros((n,3,3)); Rt=np.zeros((n,3,3)); yw_=np.zeros(n); af=np.array([st/2*(1 if sd=='L' else -1),ankH,0.])
        for i in range(n):
            yw=yaw0[sd]+(np.radians(fy[i]) if sd=='R' else np.radians(ltoe[i])); pt=np.radians(lift[i]) if sd=='R' else 0
            Q=Ry(yw)@R.from_euler('x',pt).as_matrix(); Q0=Ry(yaw0[sd]); h=ankH-.03
            piv=af+Q0@np.array([0,-h,tl[2]])+(np.array([.09,0,.0])*wf[i] if sd=='R' else 0); A[i]=piv+Q@np.array([0,h,-tl[2]])
            Rf[i]=Q@Ry(-ya0); Rt[i]=Ry(yw)@Ry(-ya0); yw_[i]=yw
        out[sd]=(A,Rf,Rt,yw_)
    return out
