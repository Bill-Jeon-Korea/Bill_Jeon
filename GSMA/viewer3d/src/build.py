import base64,json,subprocess,shutil,os
V='/home/user/work/vapp/'; O='/home/user/work/repo/GSMA/viewer3d/'
b=lambda p:base64.b64encode(open(p,'rb').read()).decode()
A={f[:-4]:f'data:image/{"png" if f.endswith("png") else "jpeg"};base64,'+b(V+'a/'+f) for f in sorted(os.listdir(V+'a'))}
bg={'bg':A.pop('bg')}
A['glb_male']=b('/home/user/work/glb/Male_Adult_08.glb'); A['glb_female']=b('/home/user/work/glb/Female_Adult_17.glb'); A['hdr']=b('/home/user/work/hdri/lyth_1k.hdr')
open(O+'assets_people.js','w').write('window.GSMA_ASSETS='+json.dumps(A)+';'); open(O+'assets_course.js','w').write('Object.assign(window.GSMA_ASSETS,'+json.dumps(bg)+');')
open(O+'motion.js','w').write('window.GSMA_MOTION='+open(V+'motion.json').read()+';')
subprocess.run(['npx','esbuild','main.js','--bundle','--minify','--format=iife','--target=es2021','--legal-comments=none','--outfile='+O+'viewer.js'],cwd=V,check=True)
