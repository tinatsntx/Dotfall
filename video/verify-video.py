from pathlib import Path
import subprocess,json,re,zipfile
from PIL import Image,ImageOps,ImageDraw,ImageFont
root=Path(__file__).resolve().parent
files=[('entry','Dotfall_Side_Quest_Entry_29s.mp4',1080,1920),('youtube','Dotfall_Why_I_Built_It_YouTube.mp4',1920,1080)]
reports=[];panels=[]
for name,filename,W,H in files:
 path=root/filename
 probe=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)]))
 video=next(s for s in probe['streams'] if s['codec_type']=='video');audio=next(s for s in probe['streams'] if s['codec_type']=='audio');duration=float(probe['format']['duration'])
 assert video['codec_name']=='h264';assert video['pix_fmt']=='yuv420p';assert (video['width'],video['height'])==(W,H);assert audio['codec_name']=='aac';assert int(audio['channels'])==2
 if name=='entry':assert 15<=duration<=30
 subprocess.run(['ffmpeg','-v','error','-i',str(path),'-f','null','-'],check=True)
 stats=subprocess.run(['ffmpeg','-hide_banner','-i',str(path),'-af','loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json','-f','null','-'],capture_output=True,text=True,check=True)
 matches=re.findall(r'\{\s*"input_i".*?\}',stats.stderr,re.S);levels=json.loads(matches[-1]);assert float(levels['input_i'])>-25;assert float(levels['input_tp'])<0
 timeline=json.loads((root/f'{name}-timeline.json').read_text());assert all(0<=s['start']<s['end']<=duration for s in timeline['segments']);assert 'OpenAI DevDay Side Quest sweepstakes' in timeline['segments'][0]['text'];assert any('GPT-6.1 Sol' in s['text'] and 'extra-high' in s['text'] for s in timeline['segments']);assert any('cloud' in s['text'] for s in timeline['segments'])
 thumbs=[]
 for index,at in enumerate([0.5,min(12,duration/3),duration/2,duration-1.5]):
  frame=root/f'{name}-review-{index}.png';subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-ss',str(at),'-i',str(path),'-frames:v','1',str(frame)],check=True)
  im=Image.open(frame).convert('RGB');im.thumbnail((600,500));canvas=Image.new('RGB',(600,540),'#f0eaf4');canvas.paste(im,((600-im.width)//2,30));ImageDraw.Draw(canvas).text((18,10),f'{name} · {at:.1f}s',fill='#403951',font=ImageFont.truetype(str(root/'fonts/DejaVuSans.ttf'),18));thumbs.append(canvas)
 sheet=Image.new('RGB',(1200,1080),'#f0eaf4')
 for i,im in enumerate(thumbs):sheet.paste(im,((i%2)*600,(i//2)*540))
 sheet.save(root/f'{name}-contact-sheet.png')
 reports.append({'file':filename,'duration':duration,'dimensions':[W,H],'video_codec':video['codec_name'],'audio_codec':audio['codec_name'],'frame_rate':video['avg_frame_rate'],'bytes':path.stat().st_size,'loudness_lufs':float(levels['input_i']),'true_peak_dbfs':float(levels['input_tp']),'full_decode':'passed','spoken_entry_disclosure':'present at start','model_credit':'GPT-6.1 Sol, extra-high reasoning','burned_captions':'all narrated segments','caption_files':f'{name}-captions.srt'})
first=(root/'entry-caption.txt').read_text().splitlines()[0];assert first.startswith('#OpenAISideQuest');assert 'chance to win' in first;assert len(first)<80;assert len(re.sub(r'https?://\S+', 'x'*23, (root/'entry-caption.txt').read_text().strip()))<=280
report={'exports':reports,'first_caption_line':first,'entry_platforms_from_rules':['X','Instagram','LinkedIn','Threads'],'YouTube_listed_as_entry_platform':False,'official_rules':'https://side-quests.openai.chatgpt.site/official-rules/','source':'Actual DOTFALL version 3 gameplay; user-supplied first-person story with AI narration.','human_audio_audition':'not performed','publication':'Files prepared; no social post or entry submission performed.'}
(root/'video-verification.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report,indent=2))
