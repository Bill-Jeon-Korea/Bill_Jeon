# RTMW3D(Apache-2.0)로 전신 3D 키포인트 추출. usage: run.py name path x0 x1 f0 f1 step
import cv2,sys,numpy as np,onnxruntime as ort,pickle,time
n,path,x0,x1,f0,f1,st=sys.argv[1:]; x0,x1,f0,f1,st=map(int,(x0,x1,f0,f1,st))
so=ort.SessionOptions(); so.intra_op_num_threads=1 if len(sys.argv)<0 else 2
S=ort.InferenceSession('rtmw3d-x.onnx',so,providers=['CPUExecutionProvider']); nm=S.get_inputs()[0].name
c=cv2.VideoCapture(path); out={}; i=0; box=None; t=time.time()
def infer(im,box):
    cx,cy=(box[0]+box[2])/2,(box[1]+box[3])/2; w,h=(box[2]-box[0])*1.25,(box[3]-box[1])*1.25
    if w>h*.75: h=w/.75
    else: w=h*.75
    A=np.array([[288/w,0,144-cx*288/w],[0,384/h,192-cy*384/h]],float); q=cv2.warpAffine(im,A,(288,384))
    q=(q.astype(np.float32)-[123.675,116.28,103.53])/[58.395,57.12,57.375]       # rtmlib 과 같이 BGR 입력
    X,Y,Z=S.run(None,{nm:q.transpose(2,0,1)[None].astype(np.float32)})
    px,py,pz=(a[0].argmax(-1)/2 for a in (X,Y,Z)); sc=np.minimum(X[0].max(-1),Y[0].max(-1))
    return np.stack([px/288*w+cx-w/2,py/384*h+cy-h/2,(pz/192-1)*2.1744869,sc],-1)
while True:
    ok,f=c.read()
    if not ok or i>f1: break
    if i>=f0 and (i-f0)%st==0:
        im=f[:,x0:x1]; H,W=im.shape[:2]
        if box is None:
            k=infer(im,(0,0,W,H)); k=infer(im,(k[:23,0].min()-20,k[:23,1].min()-30,k[:23,0].max()+20,k[:23,1].max()+20))
        else: k=infer(im,box)
        b=k[:23]; box=(b[:,0].min()-15,b[:,1].min()-40,b[:,0].max()+15,b[:,1].max()+15); out[i]=k
    i+=1
pickle.dump(out,open(n+'.pkl','wb')); print(n,len(out),round(time.time()-t,1))
