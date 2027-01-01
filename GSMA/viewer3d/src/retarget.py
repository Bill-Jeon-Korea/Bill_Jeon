"""GSMA 분석 결과(2D/3D 관절 + 샤프트 각) → 리깅된 실사형 인물 모델의 뼈 회전 애니메이션(120Hz, 실제 시간)."""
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
# 단계별 투어 평균 회전(도): 단안 카메라가 과소평가하는 깊이 방향 회전을 보정하는 사전값
K=['P1','P2','P3','P4','P5','P6','P7','P8','P9','P10','P11','P12','P13']
SH =[4,-14,-40,-70,-84,-62,-30,22,36,50,74,108,122]
HIP=[2,-5,-16,-34,-44,-6,14,38,46,54,68,88,98]
FWD=[33,33,33,30,28,32,32,29,26,22,15,4,-4]
GZ =[.20,.20,.20,.08,-.10,.09,.17,.24,.22,.14,.04,-.08,-.14]     # 손 깊이(어깨 중심 기준, m)
ARM=[.975,.975,.975,.965,.95,.965,.975,.985,.985,.975,.90,.72,.55]
def solve(key,rig,clen,plane,female):
    s=pickle.load(open(W+f'sess/{key}.pkl','rb')); a,b=s['range']; fps=s['info']['fps']; k=float(s['k'] or 1); pf=fps*k
    ph={q:s['phases'][q]['frame'] for q in s['phases']}; f1=ph['P1']; WH=np.array([s['roi'][1]-s['roi'][0],s['info']['height']])
    tk=np.array([(ph[q]-f1)/pf for q in K],float)
    tk[11]=min(tk[11],tk[10]+.18); tk[12]=min(max(tk[12],tk[11]+.15),tk[10]+.50)
    for i in range(1,13): tk[i]=max(tk[i],tk[i-1]+.008)
    kf=lambda v:PchipInterpolator(np.r_[-9,tk,99],np.r_[v[0],v,v[-1]])
    t=np.arange(-.45,tk[12]+.7,1/HZ); n=len(t)
    fr=np.clip(f1+t*pf,a,b); F=np.arange(a,b+1)
    sg=max(.35*k,.5)
    L2=s['L2'][a:b+1,:,:2]*WH; L2=gf(L2,sg,axis=0,mode='nearest')
    rs=lambda X:PchipInterpolator(F,X,axis=0)(fr)
    T=s['T'][a:b+1].astype(float); ok=~np.isnan(T); T=np.interp(F,F[ok],T[ok]); T=rs(gf(T,.5*k if k>1.5 else .35,mode='nearest')); T=gf(T,.6)
    # --- 2D 를 m 로: 어드레스 몸통+다리 높이 비율
    Y=lambda j:-L2[:,j,1]; 
    P=rs(np.stack([L2[:,:,0],-L2[:,:,1]],-1)); P=gf(P,1.5,axis=0)
    i1=int(np.argmin(abs(t))); mid=lambda A,i,j:(A[:,i]+A[:,j])/2
    ank=mid(P,27,28)[i1]; ms2=mid(P,11,12); mh2=mid(P,23,24)
    g=lambda q:rig[q]['p']
    hipJ=(g('L Thigh')+g('R Thigh'))/2; shJ=(g('L UpperArm')+g('R UpperArm'))/2
    l1,l2=np.linalg.norm(g('L Calf')-g('L Thigh')),np.linalg.norm(g('L Foot')-g('L Calf'))
    u1,u2=np.linalg.norm(g('L Forearm')-g('L UpperArm')),np.linalg.norm(g('L Hand')-g('L Forearm')); AL=u1+u2
    ankH=g('L Foot')[1]
    sc=(l1+l2)*.985/np.median(np.linalg.norm(mh2-ank,axis=1)[max(0,i1-20):i1+5])   # 어드레스: 무릎 살짝 굽힘
    to=lambda A:(A-ank)*sc
    mh=to(mh2); ms=to(ms2); tors=np.linalg.norm(shJ-hipJ)
    sh,hp,fw=[np.radians(kf(v)(t)) for v in (SH,HIP,FWD)]
    # 옆 기울기(타깃 방향)는 영상에서 측정
    side=np.arctan2(ms[:,0]-mh[:,0],ms[:,1]-mh[:,1]); side=np.clip(gf(side,4),-.42,.2)
    gp=to((P[:,15]+P[:,16]+P[:,19]+P[:,20])/4)-ms         # 어깨 중심 기준 손 위치
    gp=gf(gp,1.5,axis=0)*(AL/(.56))
    # --- 발
    st=abs(P[i1,27,0]-P[i1,28,0])*sc; st=np.clip(st,.38,.56); toe=np.radians(22)
    af={'L':np.array([st/2,ankH,0.]),'R':np.array([-st/2,ankH,0.])}
    yaw0={'L':toe,'R':-np.radians(10)}
    lift=kf([0,0,0,0,0,2,10,26,34,42,52,70,78])(t); fy=kf([0,0,0,0,0,0,3,10,14,20,34,52,58])(t)
    ltoe=kf([0]*7+[0,2,4,8,16,18])(t)
    hipx=mh[:,0]-mh[i1,0]; hipx=np.clip(gf(hipx,3),-.08,.2); wf=kf([0]*9+[.1,.3,.85,1])(t); hipx=hipx*(1-wf)+(st/2-.055)*wf
    res={q:np.zeros((n,4)) for q in BONES}; root=np.zeros((n,3)); club=np.zeros((n,6))
    phi=np.radians(T+90); d2=np.stack([np.cos(phi),-np.sin(phi)],1)
    gz=kf(GZ)(t); ar=kf(ARM)(t); w12=kf([0]*10+[0,1,1])(t)
    ext=kf([0]*6+[.15,.75,.9,1,1,1,1])(t)
    bz=.80 if plane<55 else .68                            # 공 깊이(발목 기준)
    tb,ti=0.,tk[7]; 
    pre=[]  # 1차: 몸통/어깨
    D={}
    Ry=lambda q:R.from_euler('y',q).as_matrix(); 
    def spineR(i,f=1.): return R.from_euler('z',-side[i]*f).as_matrix()@R.from_euler('x',fw[i]*f).as_matrix()
    Rp=np.zeros((n,3,3)); Rc=np.zeros((n,3,3)); HC=np.zeros((n,3)); feet={}
    for sd in 'LR':
        foot=f'{sd} Foot'; base=g(foot); tip=g(f'{sd} Toe0'); off=np.array([0,0,tip[2]-base[2]+0.0]); tl=np.array([0,0.,np.hypot(*(tip-base)[[0,2]])])
        ya0=np.arctan2((tip-base)[0],(tip-base)[2]); A=np.zeros((n,3)); Rf=np.zeros((n,3,3)); Rt=np.zeros((n,3,3))
        for i in range(n):
            yw=yaw0[sd]+(np.radians(fy[i]) if sd=='R' else np.radians(ltoe[i])); pt=np.radians(lift[i]) if sd=='R' else 0
            Q=Ry(yw)@R.from_euler('x',pt).as_matrix(); Q0=Ry(yaw0[sd]); h=ankH-.03
            piv=af[sd]+Q0@np.array([0,-h,tl[2]])+(np.array([.09,0,.0])*wf[i] if sd=='R' else 0); A[i]=piv+Q@np.array([0,h,-tl[2]])
            Rf[i]=Q@Ry(-ya0); Rt[i]=Ry(yw)@Ry(-ya0)
        feet[sd]=(A,Rf,Rt)
    for i in range(n):
        Rp[i]=spineR(i,.55)@Ry(hp[i]); Rc[i]=spineR(i,1.)@Ry(sh[i])
        drop=.0; ztgt=-.10*np.cos(np.clip(hp[i],0,1.5))-.015
        x=hipx[i]+.0; H=np.array([x,0,ztgt])
        # 골반 높이: 두 다리가 닿는 범위에서 측정된 높이
        y=ankH+mh[i,1]*1.0; 
        for sd,sg_ in (('L',1),('R',-1)):
            hj=Rp[i]@(g(f'{sd} Thigh')-hipJ); an=feet[sd][0][i]; dx=H+hj-an; r=(l1+l2)*.992
            ymax=an[1]-hj[1]+np.sqrt(max(r*r-dx[0]**2-dx[2]**2,.01)); y=y+(ymax-.004-y)*ext[i] if sd=='L' else y; y=min(y,ymax)
        HC[i]=[x,y,ztgt]
    HC[:,1]=gf(HC[:,1],4)
    # 척추 체인으로 어깨 위치를 얻기 위한 FK
    def fk(i,extra=None):
        Rq={'Pelvis':Rp[i]}; pos={'Pelvis':HC[i]+Rp[i]@(g('Pelvis')-hipJ)}
        Sl=lambda u:(R.from_matrix(Rp[i])*R.from_rotvec((R.from_matrix(Rp[i]).inv()*R.from_matrix(Rc[i])).as_rotvec()*u)).as_matrix()
        for q,par,u in (('Spine','Pelvis',.25),('Spine1','Spine',.62),('Spine2','Spine1',1.),('Neck','Spine2',1.)):
            pos[q]=pos[par]+Rq[par]@(g(q)-g(par)); Rq[q]=Sl(u)
        for sd in 'LR':
            q=f'{sd} Clavicle'; pos[q]=pos['Neck']+Rq['Spine2']@(g(q)-g('Neck'))
        return Rq,pos
    FK=[fk(i) for i in range(n)]
    # 1차 손 위치
    G=np.zeros((n,3)); S0={sd:np.array([FK[i][1][f'{sd} Clavicle']+Rc[i]@(g(f'{sd} UpperArm')-g(f'{sd} Clavicle')) for i in range(n)]) for sd in 'LR'}
    sm=(S0['L']+S0['R'])/2
    G[:,:2]=sm[:,:2]+gp; G[:,2]=sm[:,2]+gz
    def project(G,it=3):
        for _ in range(it):
            d=G-S0['L']; D=np.linalg.norm(d,axis=1); tgt=np.where(t<tk[10],ar*AL+.085,np.clip(D,.30,1.02*AL)); G=S0['L']+d/D[:,None]*tgt[:,None]
            d=G-S0['R']; D=np.linalg.norm(d,axis=1); G=S0['R']+d/D[:,None]*np.clip(D,.26,AL+.085)[:,None]
        return G
    G=project(G); G=gf(G,2.,axis=0)
    # --- 클럽 방향: 헤드가 공을 지나는 스윙 평면 위에 놓이도록 깊이를 푼다
    L=clen-.10; c=1/np.tan(np.radians(plane)); ix=int(np.argmin(abs(t-ti)))
    bz=np.mean([G[j,2]+np.sqrt(max(L*L-(G[j,1]-.03)**2-.03**2,.05)) for j in (i1,ix)]); bz=float(np.clip(bz,.5,1.05)); V=np.zeros((n,3)); ball=np.array([0,.0214+.02*(plane<55),bz])
    for i in range(n):
        q=d2[i]; A=1+(q[1]*c)**2; k0=ball[2]-(G[i,1]-.03)*c-G[i,2]; B=-2*k0*q[1]*c; C=k0*k0-L*L
        disc=max(B*B-4*A*C,0); m=(-B+np.sqrt(disc))/(2*A); v=np.array([m*q[0],m*q[1],k0-m*q[1]*c]); V[i]=nrm(v)
        vb=nrm(np.array([q[0],q[1],-.55])); V[i]=nrm(V[i]*(1-w12[i])+vb*w12[i])
    V=nrm(gf(V,1.,axis=0))
    ii=int(np.argmin(abs(t-ti))); bx=np.clip((G[ii]+V[ii]*L)[0],af['L'][0]-.20,af['L'][0]-.02) if plane<55 else np.clip((G[ii]+V[ii]*L)[0],-.02,.12)
    ball[0]=bx
    wa=1-np.clip((t-tk[0])/(tk[2]-tk[0]),0,1); wa=wa*wa*(3-2*wa); wi=np.exp(-.5*((t-ti)/.014)**2)
    for i in range(n):
        for w,tg in ((wa[i],ball+[-.045,0.012,0]),(wi[i],ball+[-.02,.0,0])):
            if w>.002:
                u=tg-G[i]; over=np.linalg.norm(u)-L; 
                G[i]+=nrm(u)*over*w; V[i]=nrm(V[i]*(1-w)+nrm(tg-G[i])*w)
    # 바닥 뚫림 방지
    hy=(G+V*L)[:,1]; low=np.clip(.012-hy,0,None); 
    for i in np.where(low>0)[0]:
        v=V[i].copy(); v[1]+=low[i]/L; V[i]=nrm(v)
    # --- 손/팔
    restpalm={}
    for sd in 'LR':
        h=rig[f'{sd} Hand']['R']; inward=np.array([-1 if sd=='L' else 1,-1,0.]); restpalm[sd]=np.sign(h[:,1]@inward)
    el2={'L':to(P[:,13])-ms,'R':to(P[:,14])-ms}
    arms={}
    f0=nrm(G-S0['L']); cr=np.cross(V,f0); cr[:,0]+=.10*np.exp(-.5*((t-ti)/.03)**2)+.12*wa; 
    bk=nrm(gf(cr,2.5,axis=0))
    bk=nrm(bk-V*np.sum(bk*V,1,keepdims=True))
    NR={sd:np.zeros((n,3)) for sd in 'LR'}; TW={sd:np.zeros(n) for sd in 'LR'}
    FK0=FK
    for ps in range(3):
        FK=[fk(i) for i in range(n)]; arms={}
        for sd in 'LR':
            if ps==1: NR[sd]=nrm(gf(NR[sd],3.,axis=0))
            if ps==2:
                w=np.unwrap(TW[sd]); w-=2*np.pi*np.round(np.median(w)/(2*np.pi)); TW[sd]=np.clip(gf(w,3.),-2.6,2.6)
        for i in range(n):
            Rq,pos=FK[i]
            # 머리: 임팩트까지 공, 이후 타깃
            look=kf([0]*9+[0.05,.35,.95,1])(t[i]); hp_=pos['Neck']+Rc[i]@(g('Head')-g('Neck'))
            d=nrm(nrm(ball+np.array([-.05,0,-.1])-(hp_+[0,.1,.1]))*(1-look)+np.array([1,-.05,.25])*look)
            # 얼굴 정면 벡터를 공으로 그대로 향하면 과하게 숙여지므로 상체 기울기와 혼합
            up=nrm(spineR(i,.9)[:,1]*(1)); z=nrm(d*.42+nrm(np.cross(np.cross(up,d),up))*.68); x_=nrm(np.cross(up,z)); Hd=np.stack([x_,np.cross(z,x_),z],1)
            Rq['Head']=Hd; Rq['Neck']=(R.from_matrix(Rc[i])*R.from_rotvec((R.from_matrix(Rc[i]).inv()*R.from_matrix(Hd)).as_rotvec()*.45)).as_matrix()
            for sd in 'LR':
                o=1 if sd=='L' else -1; hc=f'{sd} Hand'; rr=rig[hc]['R']
                gpnt=G[i]+V[i]*(-.035 if sd=='L' else .05)
                palm=-bk[i] if sd=='L' else bk[i]; palm=nrm(palm-V[i]*(palm@V[i])) 
                zl=-V[i]*o                                     # 손 로컬 z: 새끼(+)↔검지(-) (왼손), 오른손은 반대
                yl=palm*restpalm[sd]; xl=nrm(np.cross(yl,zl)); 
                tilt=R.from_rotvec(yl*(np.radians(22)*(1 if sd=='L' else -1)*restpalm[sd]*TILT)).as_matrix(); xl=tilt@xl; zl=np.cross(xl,yl)
                Hm=np.stack([xl,yl,zl],1); wr=gpnt-Hm@np.array([.078,restpalm[sd]*.028,0.])
                cl=f'{sd} Clavicle'; s0=S0[sd][i]
                # 쇄골: 손 쪽으로 살짝
                rv=nrm(s0-pos[cl]); ax=np.cross(rv,nrm(wr-pos[cl])); an=np.linalg.norm(ax); ang=np.clip(an,0,1)*.22+np.clip((np.linalg.norm(wr-s0)-AL*.97)/.13,0,.6)*min(1,an*3)
                dc=R.from_rotvec(ax/(an+1e-9)*ang).as_matrix(); Rq[cl]=dc@Rc[i]; sp=pos[cl]+Rq[cl]@(g(f'{sd} UpperArm')-g(cl)); pos[f'{sd} UpperArm']=sp
                e2=el2[sd][i]; mid_=(sp+wr)/2
                down=Rc[i]@np.array([.25*o,-1,-.35]); pole=mid_+down*.5+np.array([(e2[0]+sm[i,0]-mid_[0]),(e2[1]+sm[i,1]-mid_[1]),0])*.35
                e,wr2=ik(sp,wr,u1,u2,pole); arms.setdefault(sd,[]).append(np.linalg.norm(wr-wr2))
                ux,fx=nrm(e-sp),nrm(wr2-e); nr=np.cross(ux,fx)+.06*nrm(np.cross(ux,nrm(wr2-sp)-.3*nrm(pole-mid_)))
                if ps: nr=NR[sd][i]; nr=nr-ux*(nr@ux)*.5-fx*(nr@fx)*.5; nr=nrm(nr)
                else: NR[sd][i]=nr; nr=nrm(nr)
                for q,dv in ((f'{sd} UpperArm',ux),(f'{sd} Forearm',fx)):
                    # 휴식 자세 굽힘축(로컬 z 부호는 굽히면 앞으로 오는 방향)
                    r0=rig[q]['R']; Q=basis(dv,np.cross(nr*BEND,dv)); Rq[q]=Q@r0.T  # 로컬 [x,y,z]=[dv,·,nr*BEND]
                fa=f'{sd} Forearm'; cur=Rq[fa]@rr; zproj=Hm[:,2]-fx*(Hm[:,2]@fx); zc=cur[:,2]-fx*(cur[:,2]@fx)
                tw=np.arctan2(np.cross(zc,zproj)@fx,zc@zproj); 
                if ps==2: tw=TW[sd][i]
                TW[sd][i]=tw; Rq[fa]=R.from_rotvec(fx*tw*.6).as_matrix()@Rq[fa]; arms.setdefault(sd+'t',[]).append(np.degrees(tw))
                Rq[hc]=Hm@rr.T
                # 다리
                hj=HC[i]+Rp[i]@(g(f'{sd} Thigh')-hipJ); A,Rf,Rt=feet[sd]; tv=Ry(yaw0[sd]+ (np.radians(fy[i])*.9 if sd=='R' else hp[i]*.25))@np.array([0,0,1.])
                kn,an2=ik(hj,A[i],l1,l2,(hj+A[i])/2+tv)
                for q,ch,dv in ((f'{sd} Thigh',f'{sd} Calf',kn-hj),(f'{sd} Calf',f'{sd} Foot',an2-kn)):
                    d0=nrm(g(ch)-g(q)); M0=basis_y(-d0,np.array([1.,0,0])); xx=np.cross(-nrm(dv),tv); M1=basis_y(-nrm(dv),xx); Rq[q]=M1@M0.T
                Rq[f'{sd} Foot']=Rf[i]; Rq[f'{sd} Toe0']=Rt[i]
            glob={q:Rq[q]@rig[q]['R'] for q in Rq}
            for q in BONES:
                p=rig[q]['par']; pm=glob[p] if p in glob else rig[p]['R']
                res[q][i]=R.from_matrix(pm.T@glob[q]).as_quat()
            root[i]=pos['Pelvis']; club[i]=np.r_[G[i],V[i]]
    for q in BONES:
        x=res[q]
        for i in range(1,n):
            if x[i]@x[i-1]<0: x[i]*=-1
        res[q]=nrm(gf(x,1.,axis=0))
    am=np.array(arms['L']); ar_=np.array(arms['R']); print('  miss t L',round(float(t[am.argmax()]),2),'R',round(float(t[ar_.argmax()]),2)); print(key,'F' if female else 'M','n',n,'tk',tk.round(2),'armmiss L/R cm %.1f %.1f'%(100*max(arms['L']),100*max(arms['R'])),'ball',ball.round(2),'twist',int(min(arms['Lt'])),int(max(arms['Lt'])),int(min(arms['Rt'])),int(max(arms['Rt'])))
    pm=rig[rig['Pelvis']['par']]['G']; rl=(np.linalg.inv(pm)@np.c_[root,np.ones(n)].T).T[:,:3]
    enc=lambda a,s:base64.b64encode(np.round(np.asarray(a)*s).astype('<i2').tobytes()).decode()
    return dict(n=n,hz=HZ,t0=round(float(t[0]),4),tp=[round(float(x),4) for x in tk],q=enc(np.stack([res[b] for b in BONES],1),32000),root=enc(rl,100),club=enc(club,8000),L=L,ball=ball.round(4).tolist())
TILT=1; BEND=-1
if __name__=='__main__':
    rigs={'male':loadrig(W+'glb/Male_Adult_08.glb'),'female':loadrig(W+'glb/Female_Adult_17.glb')}
    PL=[('aaron','Aaron Rai','male',1.13,50,'드라이버'),('tiger','Tiger Woods','male',1.13,50,'드라이버'),('ryu','류해란 (Haeran Ryu)','female',1.10,50,'드라이버'),('korda','Nelly Korda','female',.95,58,'아이언')]
    out={'bones':['Bip01 '+b for b in BONES]}
    for k,nm,sx,cl,pl,cn in PL:
        out[k]=dict(name=nm,gender=sx,club=cn,motion={m:solve(k,rigs[m],cl,pl,m=='female') for m in rigs})
        s=pickle.load(open(W+f'sess/{k}.pkl','rb')); out[k]['tempo']=round(float(s['tempo']),1); out[k]['k']=round(float(s['k']),1)
    json.dump(out,open(W+'vapp/motion.json','w'),ensure_ascii=False,separators=(',',':'))
