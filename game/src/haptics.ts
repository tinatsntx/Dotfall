export class GameHaptics{
 enabled=true;available=typeof navigator.vibrate==='function';
 constructor(private changed:()=>void,private reduced:MediaQueryList){
  try{const setting=localStorage.getItem('dotfall.haptics.v1');this.enabled=setting===null?!reduced.matches:setting==='on';}catch{this.enabled=!reduced.matches;}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)this.cancel();});
 }
 pulse(pattern:number|number[]){
  if(!this.available||!this.enabled||document.hidden)return;
  try{if(!navigator.vibrate(pattern)){this.available=false;this.changed();}}catch{this.available=false;this.changed();}
 }
 cancel(){if(this.available)try{navigator.vibrate(0);}catch{}}
 toggle(){this.enabled=!this.enabled;try{localStorage.setItem('dotfall.haptics.v1',this.enabled?'on':'off');}catch{}if(this.enabled)this.pulse(12);else this.cancel();this.changed();}
}
