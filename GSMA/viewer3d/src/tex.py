"""Rocketbox 텍스처 → 골프웨어 색상 변형 + 웹용 JPG/PNG"""
import json,struct,numpy as np,colorsys
from PIL import Image,ImageDraw,ImageFilter
A='/home/user/work/assets/rocketbox/Assets/Avatars/Adults/'; O='/home/user/work/vapp/a/'; S=2048
def prim(f):
    b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; g=json.loads(b[20:20+n]); B=b[20+n+8:]
    def acc(i):
        a=g['accessors'][i]; v=g['bufferViews'][a['bufferView']]; dt={5126:'<f4',5123:'<u2',5121:'u1',5125:'<u4'}[a['componentType']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
        return np.frombuffer(B,dt,a['count']*c,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,c)
    jn=[g['nodes'][j]['name'] for j in g['skins'][0]['joints']]; out={}
    for m in g['meshes']:
        for p in m['primitives']:
            at=p['attributes']; out[g['materials'][p['material']]['name']]=(acc(at['TEXCOORD_0']),acc(at['JOINTS_0']),acc(at['WEIGHTS_0']),acc(p['indices']).ravel().reshape(-1,3),acc(at['POSITION']))
    return out,jn
def mask(pr,jn,names,thr=.5,grow=5):
    uv,J,Wt,idx,_=pr; sel=np.array([any(x in n for x in names) for n in jn]); w=(sel[J]*Wt).sum(1); im=Image.new('L',(S,S)); d=ImageDraw.Draw(im)
    for t in idx:
        if w[t].mean()>thr: d.polygon([tuple(x) for x in uv[t]*S],fill=255)
    return np.asarray(im.filter(ImageFilter.MaxFilter(grow)).filter(ImageFilter.GaussianBlur(1.5)))[...,None]/255.
ld=lambda f,m='RGB':np.asarray(Image.open(f).convert(m).resize((S,S),Image.LANCZOS)).astype(float)/255
def recol(img,m,col,ref,contrast=1.,lo=0):   # 밝기(주름)는 유지하고 색만 교체
    l=(img@[.3,.59,.11])[...,None]; s=np.clip((l/ref)**contrast,lo,1.6); return img*(1-m)+np.clip(np.array(col)*s,0,1)*m
def save(a,n,q=86): Image.fromarray((np.clip(a,0,1)*255).round().astype('u1')).save(O+n,quality=q,subsampling=0 if 'head' in n else 2)
hsv=lambda a:np.asarray(Image.fromarray((a*255).astype('u1')).convert('HSV')).astype(float)/255
soft=lambda m,r=2:np.asarray(Image.fromarray((np.asarray(m,float)*255).astype('u1')).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(r)))[...,None]/255.
yy,xx=np.mgrid[0:S,0:S]/S
# 남성
pr,jn=prim('/home/user/work/glb/Male_Adult_08.glb'); T=A+'Male_Adult_08/Textures/m014_'
body=ld(T+'body_color.tga'); h=hsv(body); bm=pr['m014_body']
blue=soft((h[...,0]>.5)&(h[...,0]<.72)&(h[...,2]>.33)&(h[...,1]>.08)|((xx>.31)&(xx<.69)&(yy<.94)&(h[...,2]>.12)))
foot=mask(bm,jn,['Foot','Toe']); glove=soft((xx>.765)&(yy>.818)|((xx>.74)&(yy>.93)))*(1-foot)
pants=soft((((xx<.305)|(xx>.695))&(yy<.462))*1.)*(1-mask(bm,jn,['UpperArm','Forearm','Clavicle','Spine2'],.3,21)); foot=foot*(1-pants)
shirt=blue*(1-pants)*(1-foot); skinm=mask(bm,jn,['Hand','Finger','Forearm'],.5)
base=recol(body,glove,(.93,.93,.92),.58,.75); base=recol(base,foot,(.80,.80,.79),.16,.55,.25)
np.save('/tmp/shirt.npy',shirt)
V={'aaron':((.085,.09,.105),(.80,.78,.73)),'tiger':((.70,.055,.07),(.085,.09,.11))}
for k,(sc,pc) in V.items():
    b=recol(base,shirt*(1-glove),sc,.66,1.25); b=recol(b,pants,pc,.15 if k!='aaron' else .155,.45 if k=='aaron' else .8); save(b,f'body_{k}.jpg')
save(ld(T+'head_color.tga'),'head_male.jpg',90)
def rest(T,tag):
    save(ld(T+'body_normal.tga'),f'bn_{tag}.jpg',84); save(ld(T+'head_normal.tga'),f'hn_{tag}.jpg',86)
    for p,q in (('body','bs'),('head','hs')):
        s=ld(T+p+'_specular.tga')@[.3,.59,.11]; r=np.clip(.92-.75*s,.3,.95); save(np.stack([np.ones_like(r),r,np.zeros_like(r)],-1)[::2,::2],f'{q}_{tag}.jpg',82); print(tag,p,'spec',s.mean().round(3),s.max().round(2))
    o=Image.open(T+'opacity_color.tga').convert('RGBA'); o.resize((1024,1024),Image.LANCZOS).save(O+f'op_{tag}.png'); return np.asarray(o.resize((1024,1024),Image.LANCZOS)).astype(float)/255
rest(T,'male')
# 여성
pr,jn=prim('/home/user/work/glb/Female_Adult_17.glb'); T=A+'Female_Adult_17/Textures/f006_'; bm=pr['f006_body']
body=ld(T+'body_color.tga'); h=hsv(body); glove=soft(((xx>.80)&(yy<.27)))
foot=soft((yy<.295)&(((xx>.21)&(xx<.337))|((xx>.663)&(xx<.785)))&((h[...,1]<.36)|(h[...,2]<.45)),3)
top=(((xx>.335)&(xx<.665))|((xx>.275)&(xx<.725)&(yy>.26)&(yy<.535)))&~((xx>.335)&(xx<.54)&(yy>.855))
neck=(xx>.42)&(xx<.58)&(yy>.42)&(yy<.54)&(h[...,0]<.1)&(h[...,1]>.25)
green=soft((top&~neck)*1.); jeans=soft((((xx<.337)|(xx>.663))&(yy>.55))*1.)
br=soft(((xx>.925)&(xx<.965)&(yy>.3)&(yy<.49)&(h[...,0]>.8))*1.,3)
skinc=body[int(.4*S),int(.9*S)]; body=body*(1-br)+skinc*br
base=recol(body,glove,(.94,.94,.93),.70,.8); base=recol(base,foot,(.86,.86,.86),.30,.5,.55); wr=soft(((yy>.855)&(xx>.34)&(xx<.54)&(h[...,0]>.8))*1.); base=recol(base,wr,(.1,.1,.1),.3)
V={'ryu':((.52,.76,.84),(.88,.88,.87)),'korda':((.16,.24,.62),(.90,.90,.90))}
for k,(sc,pc) in V.items():
    b=recol(base,green*(1-glove),sc,.47,1.); b=recol(b,jeans,pc,.62,.35); save(b,f'body_{k}.jpg')
hd=ld(T+'head_color.tga'); save(hd,'head_korda.jpg',90); op=rest(T,'female')
m=Image.new('L',(S,S)); d=ImageDraw.Draw(m); p=lambda L:[(x*S,y*S) for x,y in L]
d.polygon(p([(0,0),(1,0),(1,.44),(.82,.44),(.775,.36),(.75,.28),(.69,.24),(.66,.15),(.58,.11),(.5,.095),(.42,.11),(.34,.15),(.31,.24),(.25,.28),(.225,.36),(.18,.44),(0,.44)]),fill=255)
d.polygon(p([(.49,1),(.49,.87),(.53,.80),(.60,.775),(.70,.81),(.77,.70),(.83,.62),(1,.6),(1,1)]),fill=255); m=np.asarray(m.filter(ImageFilter.GaussianBlur(14)))[...,None]/255.
l=(hd@[.3,.59,.11])[...,None]; save(hd*(1-m)+np.array([.20,.145,.115])*np.clip(l/.55,0,1.7)**1.2*m,'head_ryu.jpg',90)
l=(op[...,:3]@[.3,.59,.11])[...,None]; o2=np.concatenate([np.clip(np.array([.20,.145,.115])*(l/.55)**1.2,0,1),op[...,3:]],-1); Image.fromarray((o2*255).astype('u1')).save(O+'op_ryu.png')
Image.MAX_IMAGE_PIXELS=None
bg=Image.open('/home/user/work/hdri/t_lythwood_field.jpg').convert('RGB'); bg.save(O+'bg.jpg',quality=84)
