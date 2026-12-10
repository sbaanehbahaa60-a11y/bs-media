import subprocess,sys,json,re,os
v=sys.argv[1]; voice=sys.argv[2]; frames=sys.argv[3]; out=sys.argv[4]; sfxdir=sys.argv[5]; music=sys.argv[6]
js=open(os.path.join(os.path.dirname(__file__) or '.','web',f'timing_{v}.js')).read()
C=json.loads(re.search(r'window.CUES=(\{.*?\});',js).group(1)); D=float(re.search(r'window.DUR=([\d.]+)',js).group(1))+0.6
ev=[('Soft Hit',0.0,.6)]
for k in ['gift','name','ch','q','clue']:
  if k in C: ev.append(('Whoosh 2',C[k],.35))
for k in ['p1','p2','p3','p4','p5']:
  if k in C: ev+= [('Whoosh 1',C[k]-0.05,.4),('Pop',C[k]+0.05,.45)]
for k in ['a1','a2','a3']:
  if k in C: ev.append(('Pop',C[k],.5))
if 'cmt' in C: ev+=[('Tick',C['cmt']+0.3+i*0.1,.15) for i in range(12)]
if 'conf' in C: ev+=[('Shutter',C['conf'],.4),('Soft Hit',C['conf'],.4)]
ins=['-framerate','30','-i',f'{frames}/%05d.jpg','-i',voice,'-i',music]
fc=[f'[1:a]aresample=48000,apad=whole_dur={D},volume=1.0,asplit=2[vo][sc]',f'[2:a]aresample=48000,atrim=0:{D},volume=0.32,afade=t=in:d=0.3,afade=t=out:st={D-1.5}:d=1.5[m0]','[m0][sc]sidechaincompress=threshold=0.03:ratio=5:attack=30:release=350[mus]']
mix=['[vo]','[mus]']
for i,(n,t,vol) in enumerate(ev):
  ins+=['-i',os.path.join(sfxdir,f'Synth {n}.wav')]; ms=int(max(0,t)*1000)
  fc.append(f'[{i+3}:a]aresample=48000,volume={vol},adelay={ms}|{ms}[s{i}]'); mix.append(f'[s{i}]')
fc.append(''.join(mix)+f'amix=inputs={len(mix)}:normalize=0:duration=first,loudnorm=I=-14:TP=-1.5,alimiter=limit=0.9[a]')
subprocess.run(['ffmpeg','-v','error','-y',*ins,'-filter_complex',';'.join(fc),'-map','0:v','-map','[a]','-t',str(D),'-c:v','libx264','-crf','19','-preset','slow','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart',out],check=True)
print(out)
