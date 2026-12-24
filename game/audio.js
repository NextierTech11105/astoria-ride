// All sound is synthesized: train rumble, rail clicks, door chime, hits, cash, plus the browser's own voice for announcements.
const nativeVoice=()=>(window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.TextToSpeech)||null;
export class Sound{
  constructor(){this.on=false;this.muted=false;this.clack=0;}
  start(){
    if(this.on) return;
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC) return;
    const a=this.a=new AC();this.on=true;
    this.master=a.createGain();this.master.gain.value=.55;this.master.connect(a.destination);
    const len=a.sampleRate*2,buf=a.createBuffer(1,len,a.sampleRate),d=buf.getChannelData(0);
    let last=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=last*3.2;}
    this.noise=buf;
    const src=a.createBufferSource();src.buffer=buf;src.loop=true;
    this.lp=a.createBiquadFilter();this.lp.type="lowpass";this.lp.frequency.value=120;
    this.rumble=a.createGain();this.rumble.gain.value=0;
    src.connect(this.lp).connect(this.rumble).connect(this.master);src.start();
    const hs=a.createBufferSource();hs.buffer=buf;hs.loop=true;hs.playbackRate.value=3.5;
    const bp=a.createBiquadFilter();bp.type="bandpass";bp.frequency.value=2600;bp.Q.value=.6;
    this.hiss=a.createGain();this.hiss.gain.value=0;
    hs.connect(bp).connect(this.hiss).connect(this.master);hs.start();
  }
  mute(m){
    this.muted=m;if(this.on) this.master.gain.value=m?0:.55;
    if(m){try{window.speechSynthesis?.cancel();nativeVoice()?.stop();}catch{}}
  }
  // Called every frame with speed in m/s and whether the train is in a tunnel.
  ride(speed,tunnel,dt){
    if(!this.on) return;
    const t=this.a.currentTime,s=Math.min(1,speed/22);
    this.rumble.gain.setTargetAtTime(s*(tunnel?.85:.6),t,.15);
    this.lp.frequency.setTargetAtTime(90+s*(tunnel?520:340),t,.2);
    this.hiss.gain.setTargetAtTime(s*s*(tunnel?.07:.035),t,.2);
    if(speed>1.5){this.clack-=dt*speed;if(this.clack<=0){this.clack=11.9;this.click(.5*s+.15);setTimeout(()=>this.click(.4*s+.1),1400/Math.max(4,speed));}}
  }
  click(v){
    if(!this.on) return;
    const a=this.a,t=a.currentTime,s=a.createBufferSource(),g=a.createGain(),f=a.createBiquadFilter();
    s.buffer=this.noise;s.playbackRate.value=2.2;f.type="lowpass";f.frequency.value=380;
    g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+.09);
    s.connect(f).connect(g).connect(this.master);s.start(t,Math.random(),.1);
  }
  tone(freq,dur,v=.2,type="sine",when=0,slide=0){
    if(!this.on) return;
    const a=this.a,t=a.currentTime+when,o=a.createOscillator(),g=a.createGain();
    o.type=type;o.frequency.setValueAtTime(freq,t);if(slide) o.frequency.exponentialRampToValueAtTime(freq*slide,t+dur);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.015);g.gain.exponentialRampToValueAtTime(.001,t+dur);
    o.connect(g).connect(this.master);o.start(t);o.stop(t+dur+.05);
  }
  chime(){this.tone(830,.55,.22,"sine",0);this.tone(660,.8,.22,"sine",.42);}
  cash(){this.tone(1320,.12,.14,"triangle",0);this.tone(1760,.2,.14,"triangle",.09);}
  good(){[523,659,784,1047].forEach((f,i)=>this.tone(f,.22,.13,"triangle",i*.09));}
  bad(){this.tone(220,.35,.2,"sawtooth",0,.5);}
  buzz(){this.tone(180,.09,.14,"square",0);this.tone(180,.09,.14,"square",.16);}
  hit(){
    if(!this.on) return;
    this.tone(90,.25,.5,"sine",0,.4);this.click(.9);
  }
  heart(){this.tone(58,.14,.42,"sine",0);this.tone(52,.16,.34,"sine",.2);}
  brake(){this.tone(2100,1.6,.035,"sawtooth",0,.72);}
  say(text){
    if(this.muted) return;
    // Inside the Android or iOS app the web view has no speech of its own: use the phone's voice.
    const nv=nativeVoice();
    if(nv){try{nv.speak({text,lang:"en-US",rate:1,pitch:.95,volume:.9}).catch(()=>{});}catch{}return;}
    if(!window.speechSynthesis) return;
    try{
      const u=new SpeechSynthesisUtterance(text);u.rate=1.02;u.pitch=.95;u.volume=.9;
      const v=speechSynthesis.getVoices().find(v=>/en[-_]US/i.test(v.lang));if(v) u.voice=v;
      speechSynthesis.cancel();speechSynthesis.speak(u);
    }catch{}
  }
}
