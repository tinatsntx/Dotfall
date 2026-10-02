from pathlib import Path
import sys,json,wave
# Install dependencies using requirements.txt in your own Python environment.
import numpy as np
import onnxruntime as ort
from kokoro_onnx import Kokoro
root=Path(__file__).resolve().parent
options=ort.SessionOptions();options.intra_op_num_threads=4;options.inter_op_num_threads=1
session=ort.InferenceSession(str(root/'kokoro-v1.0.int8.onnx'),sess_options=options,providers=['CPUExecutionProvider'])
voice=Kokoro.from_session(session,str(root/'voices-v1.0.bin'))
chapters=[
 ('WHY I MADE\nDOTFALL','An OpenAI DevDay Side Quest entry.'),
 ('MY FIRST\nLITTLE GAME','GPT-6.1 Sol · extra-high reasoning'),
 ('ONE SHOT?\nNOT QUITE.','Three or four small rounds of edits.'),
 ('SLING.\nREBOUND.\nCASCADE.','A short, fun game.'),
 ('SMALL\nON PURPOSE.','Resisting the urge to keep adding.'),
 ('BUILT IN\nTHE CLOUD.','Published to ChatGPT Sites.'),
 ('IT WAS\nFUN.','Thanks for the opportunity!')
]
long=[
 (0,"I'm entering the OpenAI DevDay Side Quest sweepstakes for a chance to win an OpenAI prize."),
 (1,"I'd always wanted to make a little game, but I'd never created one before."),
 (1,"So I tried to one-shot it with GPT-6.1 Sol, using extra-high reasoning."),
 (2,"The first attempt didn't quite make it."),
 (2,"It took three or four small rounds of edits to get Dotfall to where it is now."),
 (3,"It's a short, fun game: pull back, release, bounce off the bumpers, and connect colors to start a cascade."),
 (4,"I could keep adding features, but I'm resisting that."),
 (4,"For this Side Quest, I wanted to make a small game, enjoy building it, and finish."),
 (5,"I built it in the cloud and published it to ChatGPT Sites."),
 (5,"At first, I thought I could use the same project for both the game and cloud challenges."),
 (5,"Then I saw the rule about entries, so I'm using this project for one Side Quest."),
 (6,"I've always thought making a little game would be fun."),
 (6,"It was! Thanks for the opportunity.")
]
short=[
 (0,"I'm entering the OpenAI DevDay Side Quest sweepstakes for a chance to win an OpenAI prize."),
 (1,"I'd never made a game. I tried to one-shot Dotfall with GPT-6.1 Sol, using extra-high reasoning."),
 (2,"It took three or four small edits."),
 (5,"I built it in the cloud and published it to ChatGPT Sites."),
 (4,"I'm entering it once and keeping it small."),
 (6,"It was fun. Thanks for the opportunity!")
]
def speak(text):
 spoken=text.replace('GPT-6.1 Sol','G P T six point one Soul').replace('ChatGPT','Chat G P T').replace('extra-high','extra high')
 return voice.create(spoken,voice='af_sarah',speed=1.04,lang='en-us')
def produce(name,segments):
 chunks=[];timeline=[];time=.28;sr=24000
 chunks.append(np.zeros(round(time*sr),np.float32))
 for index,(chapter,text) in enumerate(segments):
  audio,sr=speak(text)
  duration=len(audio)/sr
  timeline.append({'start':time,'end':time+duration,'chapter':chapter,'text':text,'headline':chapters[chapter][0],'detail':chapters[chapter][1]})
  chunks.extend([audio,np.zeros(round(.10*sr),np.float32)]);time+=duration+.10
  print(name,index+1,'of',len(segments),f'{duration:.2f}s',flush=True)
 chunks.append(np.zeros(round(1.2*sr),np.float32));time+=1.2
 mixed=np.concatenate(chunks);mixed*=.95/max(1,float(np.max(np.abs(mixed))))
 with wave.open(str(root/f'{name}-narration-raw.wav'),'wb') as output:
  output.setnchannels(1);output.setsampwidth(2);output.setframerate(sr);output.writeframes((mixed*32767).astype('<i2').tobytes())
 (root/f'{name}-timeline-raw.json').write_text(json.dumps({'duration':time,'segments':timeline},indent=2))
 print(name,'duration',round(time,2),flush=True)
produce('youtube',long)
produce('entry',short)
