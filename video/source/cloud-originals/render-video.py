from pathlib import Path
import json,subprocess,math
from PIL import Image,ImageDraw,ImageFont
root=Path('/workspace/dotfall-video')
regular='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
ink='#403951';muted='#8d7b9b';purple='#8f76a7'
def font(size,strong=False):return ImageFont.truetype(bold if strong else regular,size)
def wrap(draw,text,f,width):
 result=[]
 for paragraph in text.split('\n'):
  line=''
  for word in paragraph.split():
   candidate=(line+' '+word).strip()
   if line and draw.textlength(candidate,font=f)>width:result.append(line);line=word
   else:line=candidate
  result.append(line)
 return result
def write_lines(draw,text,x,y,f,width,spacing,color=ink):
 lines=wrap(draw,text,f,width)
 for line in lines:draw.text((x,y),line,font=f,fill=color);y+=spacing
 return y,len(lines)
def overlay(seg,vertical):
 w,h=(1080,1920) if vertical else (1920,1080)
 image=Image.new('RGBA',(w,h),(0,0,0,0));d=ImageDraw.Draw(image)
 if vertical:
  d.rounded_rectangle((64,62,1016,130),radius=23,fill='#eae2f1')
  d.text((88,80),'#OpenAISideQuest',font=font(27,True),fill=purple)
  d.text((475,82),'Entry for a chance to win',font=font(24),fill=ink)
  d.text((73,143),'DOTFALL',font=font(96,True),fill=ink)
  d.text((79,256),'GPT-6.1 Sol · extra-high reasoning',font=font(30),fill=purple)
  label=seg['headline'].replace('\n',' ')
  d.text((80,302),label,font=font(24,True),fill=muted)
  d.rounded_rectangle((62,1624,1018,1870),radius=30,fill='#fffbff',outline='#ded2e7',width=2)
  bodyfont=font(40);lines=wrap(d,seg['text'],bodyfont,876)
  lineheight=51;y=1624+(246-len(lines)*lineheight)/2-3
  for line in lines:d.text((100,y),line,font=bodyfont,fill=ink);y+=lineheight
  assert y<=1870,('caption overflow',seg['text'])
  d.text((80,1884),'Actual gameplay · AI narration of my story',font=font(23),fill=muted)
 else:
  d.rounded_rectangle((738,59,1818,127),radius=22,fill='#eae2f1')
  d.text((762,79),'#OpenAISideQuest',font=font(27,True),fill=purple)
  d.text((1117,81),'Sweepstakes entry for a chance to win',font=font(24),fill=ink)
  end,_=write_lines(d,seg['headline'],750,201,font(84,True),1070,104)
  write_lines(d,seg['detail'],754,max(552,end+30),font(34),1010,49,color=muted)
  d.rounded_rectangle((736,785,1830,1005),radius=28,fill='#fffbff',outline='#ded2e7',width=2)
  bodyfont=font(36);lines=wrap(d,seg['text'],bodyfont,1020);lineheight=46;y=785+(220-len(lines)*lineheight)/2-4
  for line in lines:d.text((774,y),line,font=bodyfont,fill=ink);y+=lineheight
  assert y<=1005,('caption overflow',seg['text'])
  d.text((751,1031),'DOTFALL  ·  GPT-6.1 Sol / extra-high reasoning  ·  AI narration',font=font(22),fill=muted)
 return image
def timestamp(value):
 ms=round(value*1000);return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02},{ms%1000:03}'
def prepare(name,vertical):
 timeline=json.loads((root/f'{name}-timeline-raw.json').read_text())
 if vertical:
  factor=timeline['duration']/29.0
  subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(root/f'{name}-narration-raw.wav'),'-af',f'atempo={factor:.8f}','-ar','48000',str(root/f'{name}-narration.wav')],check=True)
  for seg in timeline['segments']:seg['start']/=factor;seg['end']/=factor
  timeline['duration']=29.0
 else:
  subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(root/f'{name}-narration-raw.wav'),'-ar','48000',str(root/f'{name}-narration.wav')],check=True)
 timeline['duration']=math.ceil(timeline['duration']*30)/30
 (root/f'{name}-timeline.json').write_text(json.dumps(timeline,indent=2))
 overlays=[];srt=[]
 for index,seg in enumerate(timeline['segments']):
  path=root/f'{name}-overlay-{index:02}.png';overlay(seg,vertical).save(path)
  start=0 if index==0 else seg['start']
  end=timeline['segments'][index+1]['start'] if index+1<len(timeline['segments']) else timeline['duration']
  overlays.extend([f"file '{path}'",f'duration {end-start:.8f}'])
  srt.append(f"{index+1}\n{timestamp(seg['start'])} --> {timestamp(seg['end'])}\n{seg['text']}\n")
 overlays.append(f"file '{path}'")
 (root/f'{name}-overlays.txt').write_text('\n'.join(overlays)+'\n')
 (root/f'{name}-captions.srt').write_text('\n'.join(srt))
 arena=json.loads((root/'arena.json').read_text());cx=math.floor(arena['x']-5);cy=math.floor(arena['y']-35);cw=math.ceil(arena['width']+10);ch=math.ceil(arena['height']+45)
 # Even crop dimensions preserve chroma alignment.
 cw+=cw%2;ch+=ch%2
 W,H=(1080,1920) if vertical else (1920,1080)
 gw,gh=(780,1250) if vertical else (540,930)
 x,y=(150,355) if vertical else (95,72)
 duration=timeline['duration']
 filters=f'[0:v]crop={cw}:{ch}:{cx}:{cy},scale={gw}:{gh}:force_original_aspect_ratio=decrease,pad={gw}:{gh}:(ow-iw)/2:(oh-ih)/2:color=0xf7f4ed,fps=30[game];color=c=0xf7f4ed:s={W}x{H}:r=30:d={duration}[bg];[bg][game]overlay={x}:{y}[base];[1:v]format=rgba,fps=30[story];[base][story]overlay=0:0:eof_action=repeat[v];[2:a]aformat=channel_layouts=stereo[voice];[3:a]volume=0.13,aformat=channel_layouts=stereo,afade=t=out:st={duration-1.1}:d=1.1[music];[voice][music]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]'
 output=root/('Dotfall_Side_Quest_Entry_29s.mp4' if vertical else 'Dotfall_Why_I_Built_It_YouTube.mp4')
 command=['ffmpeg','-hide_banner','-loglevel','warning','-y','-stream_loop','-1','-i',str(root/'gameplay.webm'),'-f','concat','-safe','0','-i',str(root/f'{name}-overlays.txt'),'-i',str(root/f'{name}-narration.wav'),'-stream_loop','-1','-i','/workspace/dotfall-game/src/little-orbit.mp3','-filter_complex_threads','2','-filter_complex',filters,'-map','[v]','-map','[a]','-t',str(duration),'-c:v','libx264','-preset','veryfast','-crf','20','-threads','4','-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart',str(output)]
 print('Rendering',output.name,duration,'seconds',flush=True);subprocess.run(command,check=True);print('Finished',output.name,output.stat().st_size,'bytes',flush=True)
prepare('entry',True)
prepare('youtube',False)
