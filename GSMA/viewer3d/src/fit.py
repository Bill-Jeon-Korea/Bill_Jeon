"""영상 2D 관절 + 샤프트 각 → 인체 가동 범위·그립·충돌 제약을 지키는 전신 동작을 시간축 전체에서 한 번에 최적화(Gauss-Newton)."""
import pickle,sys,numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d as gf, median_filter as mf
from scipy.linalg import solveh_banded
from body import *
W='/home/user/work/'; HZ=120
K=['P1','P2','P3','P4','P5','P6','P7','P8','P9','P10','P11','P12','P13']
# 몸통 사전값(도) – 첫 적합(Tiger, 2면)용 일반값. 이후 선수들은 Tiger 2면 측정 결과를 사용
GEN=dict(ch=[[-3,-22,-45,-65,-98,-30,-18,12,22,38,68,112,125],[36,36,36,34,33,36,36,34,32,28,18,2,-5],[-5,-5,-4,-1,0,-10,-14,-16,-16,-14,-8,-4,-2]],
         pe=[[-4,-18,-28,-34,-36,-12,0,32,38,44,56,82,100],[18,18,18,17,16,18,18,14,12,10,5,0,-3],[0]*13])
PRIOR=W+'rtm/trunk_prior.pkl'
LIM=dict(prot=(-22,32),elev=(-8,34),tw=(-85,62),elb=(3,145),pron=(-80,72),wf=(-62,48),dev=(-24,34))   # 도
# 피니시 구간 샤프트의 깊이 성분(타깃 수직, +=공 쪽): Tiger 는 후방 화면, 나머지는 보이는 샤프트 길이에서 계산
VZ=dict(tiger=[(1.225,-.5),(1.304,.1),(1.387,.66),(1.47,.78),(1.52,.70),(3,.70)],aaron=[(1.45,-.45),(1.53,.2),(1.63,.90),(1.73,.97),(1.87,.92),(2.27,.90),(2.5,.84),(4,.84)],
        ryu=[(1.25,-.45),(1.333,.2),(1.40,.57),(1.47,.71),(1.53,.76),(1.6,.66),(1.73,.62),(4,.68)],korda=[(1.235,-.45),(1.31,.2),(1.36,.38),(1.40,.45),(1.44,.68),(1.52,.82),(1.59,.82),(1.66,.75),(4,.75)])
# 류해란 피니시 샤프트 각은 자동 추적이 ~33도 어긋나 프레임에서 직접 읽은 값으로 교체
TFIX=dict(ryu=[(94,-253),(96,-290),(98,-347),(100,-387),(102,-403),(106,-408),(110,-401),(118,-395)])
def times(s):
    f1=s['phases']['P1']['frame']; pf=s['info']['fps']*float(s['k'] or 1); tk=np.array([(s['phases'][q]['frame']-f1)/pf for q in K],float)
    tk[11]=min(tk[11],tk[10]+.18); tk[12]=min(max(tk[12],tk[11]+.15),tk[10]+.50)
    for i in range(1,13): tk[i]=max(tk[i],tk[i-1]+.008)
    return tk,f1,pf
def prep(key,rig):
    s=pickle.load(open(W+f'sess/{key}.pkl','rb')); tk,f1,pf=times(s); k=float(s['k'] or 1); a,b=s['range']
    t=np.arange(-.45,tk[12]+.7,1/HZ); fr=f1+t*pf
    def load(n,lag=None):
        d=pickle.load(open(W+f'rtm/{n}.pkl','rb')); F=np.array(sorted(d)); F=F[F<=b]; J=np.array([d[f][:23] for f in F]); st=F[1]-F[0]
        xy=J[:,:,:2].copy(); xy[:,:,1]*=-1; sc=J[:,:,3]
        if k>1.5: xy=mf(xy,(5,1,1),mode='nearest')
        xy=gf(xy,max(.4*k/st,.45),axis=0,mode='nearest'); q=np.clip(fr+(0 if lag is None else np.interp(fr,*lag)),F[0],F[-1])
        return PchipInterpolator(F,xy,axis=0)(q),np.clip(PchipInterpolator(F,gf(sc,1,axis=0),axis=0)(q),.05,1)
    A,SA=load('tiger_f' if key=='tiger' else key); D=None
    if key=='tiger': D,SD=load('tiger_d',([0,530,580,765],[1,1,10,10]))
    i1=int(np.argmin(abs(t))); ad=slice(max(0,i1-20),i1+6)
    L=lambda P,i,j:P[:,i]-P[:,j]; N=lambda v:np.linalg.norm(v,axis=-1)
    mid=lambda P,i,j:(P[:,i]+P[:,j])/2
    leg=np.median(N(mid(A,11,12)-mid(A,15,16))[ad]); sc=(rig.l1+rig.l2)*.985/leg      # px → 모델 m
    M=dict(t=t,tk=tk,fr=fr,sc=sc)
    if D is not None:
        sd_=((A[:,5:13,1]-A[:,15:16,1])*(D[:,5:13,1]-D[:,15:16,1])).sum()/((D[:,5:13,1]-D[:,15:16,1])**2).sum(); D=D*sd_
    def seg(i,j):      # 선수 본인의 실제 길이(px): Tiger 는 2면, 나머지는 정면 길이의 상위값
        f=L(A,i,j)
        if D is not None: g=L(D,i,j); l=np.sqrt(f[:,0]**2+g[:,0]**2+((f[:,1]+g[:,1])/2)**2); return np.median(l)
        return np.percentile(N(f),96)
    LU=max((seg(5,7)+seg(6,8))/2,1); LF=(seg(7,9)+seg(8,10))/2; WS=np.median(N(L(A,5,6))[ad])/np.cos(np.radians(4)); WH=np.median(N(L(A,11,12))[ad])/np.cos(np.radians(8))
    TT=np.median(N(mid(A,5,6)-mid(A,11,12))[ad])/np.cos(np.radians(36))
    if D is not None:
        q=lambda i,j,w:np.median(np.sqrt(L(A,i,j)[w,0]**2+L(D,i,j)[w,0]**2+L(A,i,j)[w,1]**2)); WS=q(5,6,slice(None)); WH=q(11,12,slice(None))
        f=mid(A,5,6)-mid(A,11,12); g=mid(D,5,6)-mid(D,11,12); TT=np.median(np.sqrt(f[:,0]**2+g[:,0]**2+f[:,1]**2))
    M['len']=dict(LU=LU,LF=LF,WS=WS,WH=WH,TT=TT,leg=leg)
    def dirs(P,S):
        o={}
        for n,i,j,l in (('uL',7,5,LU),('uR',8,6,LU),('fL',9,7,LF),('fR',10,8,LF),('sh',5,6,WS),('hp',11,12,WH)): o[n]=(L(P,i,j)/l,np.minimum(S[:,i],S[:,j]))
        o['tor']=((mid(P,5,6)-mid(P,11,12))/TT,S[:,5]*0+.7)
        o['hand']=((mid(P,9,10)-mid(P,5,6))/(LU+LF),np.minimum(S[:,9],S[:,10])); return o
    M['F']=dirs(A,SA); M['D']=dirs(D,SD) if D is not None else None
    la=A[:,15]; hm=mid(A,11,12)-la; M['hipx']=gf(hm[:,0]*sc,1.5); M['hipy']=hm[:,1]*sc; M['st']=float(np.clip(np.median((A[:,15]-A[:,16])[ad,0])*sc,.38,.56))
    if D is not None: z=gf((mid(D,11,12)-D[:,15])[:,0]*sc,2); M['hipz']=z-np.median(z[ad])
    T=s['T'][a:b+1].astype(float); Fq=np.arange(a,b+1); ok=~np.isnan(T); T=np.interp(Fq,Fq[ok],T[ok]); 
    if key in TFIX: z=np.array(TFIX[key],float); w=Fq>=z[0,0]; T[w]=PchipInterpolator(z[:,0],z[:,1])(np.minimum(Fq[w],z[-1,0]))
    T=PchipInterpolator(Fq,gf(T,.5*k if k>1.5 else .35,mode='nearest'))(np.clip(fr,a,b)); T=gf(T,.6)
    phi=np.radians(T+90); M['d2']=np.stack([np.cos(phi),-np.sin(phi)],1); return M
def fit(key,rig,clen,plane,it=45,prior=None,verbose=False):
    M=prep(key,rig); t,tk=M['t'],M['tk']; n=len(t); kf=lambda v:PchipInterpolator(np.r_[-9,tk,99],np.r_[v[0],v,v[-1]])(t); L=clen-.10
    pr=pickle.load(open(PRIOR,'rb')) if prior is None and key!='tiger' else GEN
    CHP=np.stack([kf(v) for v in pr['ch']],1)*D2R; PEP=np.stack([kf(v) for v in pr['pe']],1)*D2R
    PZ=kf(pr['pz']) if 'pz' in pr else np.clip(M['hipz'],-.06,.14)-.10
    SIGT=(14,7,7) if pr is GEN else (9,5,5)
    import retarget; 
    # --- 발
    st=M['st']; g=rig.g; ankH=g('L Foot')[1]; feet=retarget.feet(rig.r,st,kf,n,ankH)
    hipx=st/2+M['hipx']; hy=ankH+M['hipy']
    i1=int(np.argmin(abs(t))); ti=tk[7]; ii=int(np.argmin(abs(t-ti)))
    wa=1-np.clip((t-tk[0])/(.35*(tk[1]-tk[0])+1e-3),0,1); wa=wa*wa*(3-2*wa); wi=np.exp(-.5*((t-ti)/.005)**2); HV=np.stack([(40. if plane<55 else 34.)*(t-ti),22.*(t-ti)**2*(t>ti)+18.*(t-ti)**2*(t<ti),0*t],1)   # 임팩트 순간 헤드는 멈추지 않고 타깃 방향으로 통과
    early=1-kf([0]*9+[.4,1,1,1]); late=kf([0]*10+[0,1,1]); pln=1-kf([0]*10+[0.2,1,1])
    bzg=np.radians(plane); nP=np.array([0,np.cos(bzg),np.sin(bzg)])
    X=np.zeros((n,NP)); X[:,0]=hipx; X[:,1]=hy-.02; X[:,2]=PZ; X[:,PR]=PEP; X[:,CH]=CHP
    for sd in 'LR': k=ARMP[sd]; X[:,k+5]=15*D2R+(kf([5,8,20,60,90,70,60,30,15,10,10,60,80])*D2R if sd=='R' else kf([0]*10+[5,60,90])*D2R); X[:,k+7]=(-25*D2R if sd=='R' else 0)
    drv=plane<55; HO=np.array([[-.047,-.012,-.052],[-.066,-.028,-.052]]) if drv else np.array([[-.027,-.006,-.040],[-.034,-.008,-.040]])   # 호젤 끝 ↔ 공 중심
    ball=np.array([0.,.03,.75]); useball=0.
    hinge=lambda x,lo,hi:np.maximum(x-hi,0)-np.maximum(lo-x,0)
    Tx=g('L UpperArm')[0]
    vt=np.c_[M['d2'],-M['d2'][:,1]/np.tan(bzg)]; vt/=np.linalg.norm(vt,axis=1,keepdims=True); q=np.array([(tk[10],float(np.interp(tk[10],t,vt[:,2])))]+VZ[key]); w=t>tk[10]; z=PchipInterpolator(q[:,0],q[:,1])(t[w]); vt[w]=np.c_[np.sqrt(1-z*z)[:,None]*M['d2'][w],z]      # 샤프트 3D 목표: 영상의 샤프트 각 + 스윙 평면
    sf=M['F']; dd=M['D']; st_={}
    # 정면 화면만 있는 선수: 팔·손의 깊이는 Tiger 2면 측정값(단계별로 시간 맞춤)을 약한 사전값으로 사용
    ZP=None; SZ=dict(uL=.16,uR=.20,fL=.18,fR=.20,hand=.10); v_z=lambda a:a[:,2]
    if 'z' in pr: u=np.interp(t,np.r_[tk[0]-1,tk,tk[-1]+1],np.arange(-1,14)); ZP={q:np.interp(u,pr['zu'],c) for q,c in pr['z'].items()}
    def resid(X,rw=None):
        RT,P,Rc=spine(rig,X); A={sd:arm(rig,X,sd,Rc,P['Neck']) for sd in 'LR'}; l,r=A['L'],A['R']; out=[]; tag=[]
        def add(nm,v,sg): v=v if v.ndim==2 else v[:,None]; out.append(v/(sg if np.ndim(sg)==0 else np.asarray(sg)[:,None])); tag.extend([nm]*v.shape[1])
        sm=(l['sh']+r['sh'])/2; S=dict(uL=(l['el']-l['sh'])/rig.u1,uR=(r['el']-r['sh'])/rig.u1,fL=(l['wr']-l['el'])/rig.u2,fR=(r['wr']-r['el'])/rig.u2,sh=(l['sh']-r['sh'])/(2*Tx),hp=mv(RT['Pelvis'],np.array([1.,0,0])),
            tor=(sm-X[:,PEL])/np.linalg.norm(rig.shJ-rig.hipJ),hand=((l['wr']+r['wr'])/2-sm)/rig.AL)
        sg=dict(uL=.09,uR=.09,fL=.09,fR=.09,sh=.10,hp=.14,tor=.05,hand=.06)
        for q in S:
            m,c=sf[q]; w=np.clip(c/.6,.25,1); v=S[q][:,:2]-m
            if q=='tor': v=v*np.array([1,.4])
            add('F_'+q,v,sg[q]/w)
            if dd is not None:
                m,c=dd[q]; w=np.clip(c/.6,.2,1); v=S[q][:,[2,1]]-m; 
                if q=='tor': v=v*np.array([1,.4])
                add('D_'+q,v,1.25*sg[q]/w)
            if ZP is not None and q in ZP: add('Z_'+q,v_z(S[q])-ZP[q],SZ[q])
        add('pel',X[:,0]-hipx,.015); add('pel',X[:,1]-(hy-.01),.03); add('pel',X[:,2]-PZ,.02 if dd is not None else .03)
        for j in range(3): add('prior',X[:,6+j]-CHP[:,j],SIGT[j]*D2R); add('prior',X[:,3+j]-PEP[:,j],(SIGT[j])*D2R)
        xf=X[:,6]-X[:,3]; add('lim',hinge(xf,-62*D2R,55*D2R),1.5*D2R); add('lim',hinge(X[:,3]-feet['L'][3],-75*D2R,50*D2R),2*D2R)   # 고관절 회전 한계(왼발 기준)
        v=l['v']; d2=M['d2']; ln=np.sqrt(v[:,0]**2+v[:,1]**2+1e-6); add('shaft',v[:,:2]-ln[:,None]*d2,.035); add('plane',v-vt,.13)
        add('grip',r['g']-l['g'],.0035); add('gripv',r['v']-v,.05); add('gripp',r['palm']+l['palm']-v*((r['palm']+l['palm'])*v).sum(1,keepdims=True),.22)
        hd=l['g']+v*L; add('floor',np.minimum(hd[:,1]-.02,0),.01)
        w=useball; tg=ball+HO[0]
        add('ball',(hd-(ball+HO[1]))*wa[:,None],.006 if w else 1e3); add('ball',(hd-tg-HV)*wi[:,None]*np.array([.3,1,1]),.006 if w else 1e3)
        if not w: add('ball',(hd[:,1]-.03)*(wa+wi),.01)
        pl=-l['palm']; pl=pl-v*(pl*v).sum(1,keepdims=True); pl=pl/np.linalg.norm(pl,axis=1,keepdims=True); fc=np.cos(FACE)*pl+np.sin(FACE)*np.cross(v,pl)
        add('face',(fc[:,1:]*np.array([.5,1.]))*(wa+wi)[:,None],.10)
        for sd,a in A.items():
            k=ARMP[sd]; q=X[:,k:k+9]; tw=twist(a['E']); u=a['udc']
            for v_,lo in ((q[:,0],'prot'),(q[:,1],'elev'),(tw,'tw'),(q[:,5],'elb'),(q[:,6],'pron'),(q[:,7],'wf'),(q[:,8],'dev')): add('lim_'+sd+lo,hinge(v_,LIM[lo][0]*D2R,LIM[lo][1]*D2R),1.2*D2R)
            add('lim_'+sd+'add',np.maximum(-u[:,0]-.74,0),.025); add('lim_'+sd+'ext',np.maximum(-u[:,2]-.55,0),.025)
            el_=np.arcsin(np.clip(u[:,1],-.999,.999))+np.pi/2             # 상완 거상각 → 견갑 리듬
            add('rhy',q[:,1]-np.maximum(el_-50*D2R,0)*.30,7*D2R); add('rhy',q[:,0]-(-u[:,0])*(20*D2R),8*D2R)
            add('post',tw,45*D2R); add('post',q[:,6],45*D2R); add('post',q[:,7]-(-22*D2R if sd=='R' else 0),22*D2R); add('post',q[:,8]-5*D2R,25*D2R)
            if sd=='L': add('post',(q[:,5]-9*D2R),9*D2R/np.maximum(early,.03))
            # 몸통/머리 관통 방지
            C=Rc; ct=(P['Spine2']+P['Spine1'])/2
            for p,w_ in ((a['sh']*.35+a['el']*.65,1),(a['el'],1),((a['el']+a['wr'])/2,1),(a['wr'],1),(a['g'],1)):
                z=mv(np.swapaxes(C,-1,-2),p-ct); ax_,az_=(.80*Tx+.035,.105+.04); s_=np.sqrt((z[:,0]/ax_)**2+((z[:,2]-.01)/az_)**2+1e-9); hh=np.clip((.20-z[:,1])/.08,0,1)
                add('coll',np.maximum(1-s_,0)*hh*az_,.008)
                hc=P['Neck']+mv(C,np.array([0,.16,.03])); z=p-hc; add('coll',np.maximum(.152-np.sqrt((z*z).sum(1)+1e-9),0),.01)
                z=p-(P['Neck']+mv(C,np.array([0,.03,0.]))); add('coll',np.maximum(.105-np.sqrt((z*z).sum(1)+1e-9),0)*(w_ if p is not a['el'] else 1),.01)
            hj=X[:,PEL]+mv(RT['Pelvis'],g(f'{sd} Thigh')-rig.hipJ); add('leg',np.maximum(np.linalg.norm(hj-feet[sd][0],axis=1)-.990*(rig.l1+rig.l2),0),.004)
        r_=np.concatenate(out,1); st_['S']=S
        return r_,tag,A,hd,fc
    # 가속도 평활: 다운스윙~팔로스루는 실제로 빠르므로 허용치를 크게
    ac=gf(kf([1,1,1,1,1.6,5,6,7,7,6,4.5,2,1]),3); base=np.r_[[.0006]*3,[.16*D2R]*3,[.16*D2R]*3,([.14*D2R]*2+[.30*D2R]*3+[.30*D2R]*2+[.28*D2R]*2)*2]; 
    sg=ac[:,None]*base[None]
    ws2=1/sg[1:-1]**2
    bw=3*NP-1
    def normal(J,r,X):
        N=n*NP; AB=np.zeros((bw+1,N)); gvec=np.einsum('nmi,nm->ni',J,r); H=np.einsum('nmi,nmj->nij',J,J)
        for i in range(NP):
            for j in range(i,NP): AB[bw-(j-i),np.arange(n)*NP+j]+=H[:,i,j]
        a2=X[:-2]-2*X[1:-1]+X[2:]; c=(1,-2,1)
        for p in range(3):
            gvec[p:n-2+p]+=c[p]*ws2*a2
            for q in range(p,3):
                col=(np.arange(n-2)+q)[:,None]*NP+np.arange(NP); AB[bw-(q-p)*NP].reshape(-1)[col]+=c[p]*c[q]*ws2
        return AB,gvec,(ws2*a2*a2).sum()
    lam=1e-1; prev=None
    def cost(X,rob=True):
        r,tag,*_=resid(X); rr=r.copy()
        return r,tag
    RB=None
    def weights(r,tag):    # 2D 측정은 로버스트(Cauchy), 나머지는 제곱
        w=np.ones_like(r); m=np.array([q[:2] in('F_','D_') for q in tag]); w[:,m]=1/np.sqrt(1+(r[:,m]/2.5)**2); return w
    def total(r,tag,X):
        m=np.array([q[:2] in('F_','D_') for q in tag]); a2=X[:-2]-2*X[1:-1]+X[2:]; return (r[:,~m]**2).sum()+(2.5**2*np.log1p((r[:,m]/2.5)**2)).sum()+(ws2*a2*a2).sum()
    for z in range(it):
        if z==it//2:   # 공 위치 확정 후 임팩트/어드레스 정렬
            hd=resid(X)[3]; bx=np.interp(ti,t,hd[:,0])-HO[0,0]; lo,hi=(st/2-.14,st/2+.06) if plane<55 else (st/2-.22,st/2-.04)
            ball=np.array([np.clip(bx,lo,hi)-0*st,.0214+.02*(plane<55),(hd[i1,2]+hd[ii,2])/2-HO[0,2]]); useball=1.; lam=1e-1
        r,tag=cost(X); w=weights(r,tag); c0=total(r,tag,X); J=np.zeros((n,r.shape[1],NP)); h=1e-5
        for j in range(NP): Y=X.copy(); Y[:,j]+=h; J[:,:,j]=(resid(Y)[0]-r)/h
        AB,gv,_=normal(J*w[...,None],r*w,X); done=False
        for _ in range(8):
            B=AB.copy(); B[bw]+=lam*(AB[bw]*.02+1.); dx=-solveh_banded(B,gv.ravel(),check_finite=False).reshape(n,NP); m=np.abs(dx).max(); dx*=min(1,.5/m)
            c1=total(*cost(X+dx)[:1],tag,X+dx)
            if c1<c0: X=X+dx; lam=max(lam*.3,1e-6); done=True; break
            lam*=6
        if verbose and z%5==0: print(z,round(c0),round(c1),lam,round(float(m),3))
        if (not done or c0-c1<1e-4*c0) and z>it//2+6: break
        if (not done) and z<it//2-1: lam=1e-1
    r,tag,A,hd,fc=resid(X); tag=np.array(tag)
    if verbose:
        for q in dict.fromkeys(tag): v=r[:,tag==q]; print(f'{q:10s} rms {np.sqrt((v**2).mean()):6.2f} max {abs(v).max():7.2f} @t {t[np.abs(v).max(1).argmax()]:.2f}')
    return dict(key=key,S=st_['S'],rig=rig,X=X,M=M,ball=ball,feet=feet,A=A,head=hd,face=fc,L=L,r=r,tag=tag)

# ---------- 모델 뼈 회전으로 내보내기 ----------
from scipy.spatial.transform import Rotation as Rt
def export(o):
    import retarget as RT,base64
    rig=o['rig']; X=o['X']; M=o['M']; t=M['t']; n=len(t); r=rig.r; g=rig.g; tk=M['tk']; kf=lambda v:PchipInterpolator(np.r_[-9,tk,99],np.r_[v[0],v,v[-1]])(t)
    R,P,Rc=spine(rig,X); G={q:R[q] for q in ('Pelvis','Spine','Spine1','Spine2')}
    for sd in 'LR':
        a=o['A'][sd]; z=rig.A[sd]; k=ARMP[sd]; f=mirR if sd=='R' else (lambda m:m)
        G[f'{sd} Clavicle']=f(a['Rcl']); G[f'{sd} UpperArm']=f(a['U']@z['U0'].T); G[f'{sd} Forearm']=f(rotax(a['F'][...,0],X[:,k+6]*.5)@a['F']@z['F0'].T); G[f'{sd} Hand']=f(a['H']@z['H0'].T)
    # 머리: 공 → 타깃. 목 회전은 가슴 대비 68도, 기울기 45도 이내
    look=kf([0]*9+[0.0,.25,.9,1])[:,None]; hp=P['Neck']+mv(Rc,g('Head')-g('Neck')); ball=o['ball']
    d=nrm(nrm(ball+np.array([-.05,0,-.1])-(hp+[0,.1,.1]))*(1-look)+np.array([1,-.05,.25])*look); ub=trunkR(X[:,CH]*np.array([0,.9,.6]))[...,1]
    z=nrm(d*.45+nrm(np.cross(np.cross(ub,d),ub))*.65); x=nrm(np.cross(ub,z)); Hd=np.stack([x,np.cross(z,x),z],-1)
    rel=logm(np.swapaxes(Rc,-1,-2)@Hd); yaw=np.abs(rel[:,1]); lim=68*D2R; sc=np.where(yaw>lim,(lim+12*D2R*np.tanh((yaw-lim)/(40*D2R)))/np.maximum(yaw,1e-6),1); rel=gf(rel*np.stack([np.ones(n),sc,np.ones(n)],1),3,axis=0)
    G['Head']=Rc@rod(rel); G['Neck']=Rc@rod(rel*.45); o['neck']=rel
    for sd in 'LR':
        hj=X[:,PEL]+mv(R['Pelvis'],g(f'{sd} Thigh')-rig.hipJ); A,Rf,Rtoe,yw=o['feet'][sd]; ya=yw+np.clip(.4*(X[:,3]-yw),-20*D2R,20*D2R); tv=np.stack([np.sin(ya),0*ya,np.cos(ya)],1); T=np.zeros((n,3,3)); C=np.zeros((n,3,3))
        for i in range(n):
            kn,an=RT.ik(hj[i],A[i],rig.l1,rig.l2,(hj[i]+A[i])/2+tv[i])
            for q,ch,dv,out in ((f'{sd} Thigh',f'{sd} Calf',kn-hj[i],T),(f'{sd} Calf',f'{sd} Foot',an-kn,C)):
                d0=nrm(g(ch)-g(q)); M0=RT.basis_y(-d0,np.array([1.,0,0])); out[i]=RT.basis_y(-nrm(dv),np.cross(-nrm(dv),tv[i]))@M0.T
        G[f'{sd} Thigh']=T; G[f'{sd} Calf']=C; G[f'{sd} Foot']=Rf; G[f'{sd} Toe0']=Rtoe
    glob={q:G[q]@r[q]['R'] for q in G}; Q=[]
    for q in RT.BONES:
        p=r[q]['par']; pm=glob[p] if p in glob else np.broadcast_to(r[p]['R'],(n,3,3)); x=Rt.from_matrix(np.swapaxes(pm,-1,-2)@glob[q]).as_quat()
        for i in range(1,n):
            if x[i]@x[i-1]<0: x[i]*=-1
        Q.append(x)
    pm=r[r['Pelvis']['par']]['G']; rl=(np.linalg.inv(pm)@np.c_[P['Pelvis'],np.ones(n)].T).T[:,:3]; l=o['A']['L']
    enc=lambda a,s:base64.b64encode(np.round(np.asarray(a)*s).astype('<i2').tobytes()).decode()
    return dict(n=n,hz=HZ,t0=round(float(t[0]),4),tp=[round(float(x),4) for x in tk],q=enc(np.stack(Q,1),32000),root=enc(rl,100),club=enc(np.c_[l['g'],l['v'],o['face']],8000),L=o['L'],ball=ball.round(4).tolist())
