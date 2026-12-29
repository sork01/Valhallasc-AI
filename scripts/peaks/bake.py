# bake.py : paints the nine mountains in the lab's browser and writes client/assets/peaks/*.webp (box)
import json,os,base64,urllib.request as u
R=os.path.expanduser('~/dev/valhalla-dev/')
def do(**a): return json.loads(u.urlopen(u.Request('http://127.0.0.1:7788',json.dumps(a).encode()),timeout=110).read().decode())
print(do(cmd='open',page='A',dpr=1)); do(cmd='eval',page='A',js=open(R+'scripts/peaks/paint.js').read()+';1')
d=json.loads(do(cmd='eval',page='A',js='bakePeaks()')); os.makedirs(R+'client/assets/peaks',exist_ok=True)
for k,b in d.items(): b=base64.b64decode(b); open(R+f'client/assets/peaks/{k}.webp','wb').write(b); print(k,len(b)//1024,'KB')
