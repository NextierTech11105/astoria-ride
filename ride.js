"use strict";
const stops=service.map(stop=>stop[1]);
const rad = Math.PI / 180;
const distances = [0];
function heading(a,b) {
  return Math.atan2((b[0]-a[0])*84350,(b[1]-a[1])*111100)/rad;
}
function offset(p,angle,m) {
  return [p[0]+Math.sin(angle*rad)*m/84350,p[1]+Math.cos(angle*rad)*m/111100];
}
for(let i=1;i<route.length;i++){
  const a=route[i-1], b=route[i];
  distances.push(distances[i-1]+Math.hypot((b[0]-a[0])*84350,(b[1]-a[1])*111100));
}
const platforms=service.map(stop=>distances[stop[2]]);
// Approximate portals along the weekday N shape, not the station centers.
function zone(d){
  if(d<distances[117]) return "el";
  if(d<distances[339]) return "tunnel";
  if(d<distances[340]) return "bridge";
  if(d<distances[465]) return "tunnel";
  return d<distances[614]?"cut":"el";
}
function point(d){
  let i=1, hi=route.length-1;
  while(i<hi){
    const mid=(i+hi)>>1;
    if(distances[mid]<d) i=mid+1;
    else hi=mid;
  }
  const a=route[i-1], b=route[i];
  const t=(d-distances[i-1])/(distances[i]-distances[i-1]);
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}
const bearing=d=>heading(point(d-22),point(d+22));
// Mapbox's satellite style serves zoom 20+ tiles at window height. Each is about 30 m
// wide, so a moving train leaves it behind before it downloads and the ground goes
// black. Larger tiles stay in view long enough to arrive; any gap shows as asphalt.
const GROUND={version:8,
  sources:{satellite:{type:"raster",url:"mapbox://mapbox.satellite",tileSize:256,maxzoom:17}},
  layers:[{id:"asphalt",type:"background",paint:{"background-color":"#55574f"}},
    {id:"satellite",type:"raster",source:"satellite",paint:{"raster-fade-duration":0}}]};
const $=id=>document.getElementById(id);
const ride=$("ride"), sign=$("sign");
const detailed=typeof THREE!=="undefined" && typeof BLOCKS!=="undefined" && typeof streetScene==="function";
let distance=0, view="Left", map, passing=null, sound, classic=false;
let loaded=false, underground=false, ground=[];
sign.textContent=stops[0];

function camera(){
  const aerial=view==="Aerial";
  const angle=bearing(distance)+({Left:-90,Right:90,Interior:-90,Front:0,Aerial:0})[view];
  const pitch=aerial?(classic?1:36):view==="Front"?81:detailed?80:74;
  const altitude=aerial?(classic?320:260):13.5;
  // Mapbox's center is the ground target, not the passenger's position.
  const center=aerial?point(distance-63):offset(point(distance),angle,altitude*Math.tan(pitch*rad));
  const zoom=Math.log2(40075017*Math.cos(center[1]*rad)*innerHeight*1.5*Math.cos(pitch*rad)/(512*altitude));
  return {center,zoom,bearing:angle,pitch};
}
function draw(){
  if(!map) return;
  const below=detailed && view!=="Aerial" && zone(distance)==="tunnel";
  if(loaded && below!==underground){
    underground=below;
    document.body.classList.toggle("below",below);
    for(const id of ground) map.setLayoutProperty(id,"visibility",below?"none":"visible");
    map.setPaintProperty("asphalt","background-color",below?"#0b0c11":"#55574f");
    sound?.perspective();
  }
  map.jumpTo(camera());
  if(detailed) return;
  const train=map.getSource("cars");
  if(train && view==="Aerial"){
    const cars=[];
    for(let i=0;i<8;i++) box(cars,distance-i*18-8.7,distance-i*18+8.7,0,3,10,13.6,"#d8dcdf");
    train.setData({type:"FeatureCollection",features:cars});
  }
}
function setLook(){
  document.body.classList.toggle("classic",classic);
  for(const option of $("looks").children) option.setAttribute("aria-pressed",String((option.id==="classic")===classic));
  sound?.perspective();
  if(!loaded) return;
  const grey=["Rain","Mist","Cloudy","Snow"].includes(localWire.weather?.condition);
  map.setFog({color:night?"#43426a":classic?"#f797ad":grey?"#acbdc4":"#f5cba3","high-color":night?"#101637":classic?"#75429e":"#5984a4",
    "space-color":night?"#080e24":classic?"#382f72":"#577998","horizon-blend":.08,"star-intensity":night ? .4 : 0});
  draw();
}
for(const option of $("looks").children){
  option.onclick=()=>{classic=option.id==="classic";setLook();};
}
for(const name of ["Front","Left","Right","Interior","Aerial"]){
  const button=document.createElement("button");
  button.textContent=name;
  button.dataset.view=name;
  button.setAttribute("aria-pressed",String(view===name));
  button.onclick=()=>{
    document.querySelector('nav [aria-pressed="true"]').setAttribute("aria-pressed","false");
    button.setAttribute("aria-pressed","true");
    document.body.dataset.view=view=name;
    sound?.perspective();
    if(map?.getLayer("cars")) map.setLayoutProperty("cars","visibility",view==="Aerial"?"visible":"none");
    draw();
  };
  document.querySelector("nav").append(button);
}
function box(features,start,end,side,width,base,top,color){
  const corner=(d,s)=>offset(point(d),bearing(d)+90,side+s*width/2);
  const ring=[corner(start,-1),corner(end,-1),corner(end,1),corner(start,1)];
  ring.push(ring[0]);
  features.push({type:"Feature",properties:{base,top,color},geometry:{type:"Polygon",coordinates:[ring]}});
}
function scenery(){
  const features=[];
  for(let d=-150;d<platforms.at(-1)+160;d+=12){
    box(features,d,d+12,-3,10,8.8,9.6,"#40484a");
    for(const side of [-6.75,-5.25,-.75,.75]) box(features,d,d+12,side,.16,9.6,10,"#e6e0d2");
    if((d+150)%36===0) box(features,d,d+1,-3,1.6,0,8.8,"#344a48");
  }
  for(const d of platforms){
    box(features,d-78,d+78,-3,2.8,9.6,11,"#bcb8ae");
    box(features,d-78,d+78,-1.8,.38,11,11.06,"#ffbf0a");
    for(let x=-66;x<=66;x+=12) box(features,d+x,d+x+.32,-3,.32,11,15,"#254346");
  }
  for(const id of detailed?["tracks"]:["tracks","cars"]){
    map.addSource(id,{type:"geojson",maxzoom:20,tolerance:0,data:{type:"FeatureCollection",features:id==="cars"?[]:features}});
    map.addLayer({id,source:id,type:"fill-extrusion",layout:{visibility:id==="cars"&&view!=="Aerial"?"none":"visible"},
      paint:{"fill-extrusion-color":["get","color"],"fill-extrusion-base":["get","base"],"fill-extrusion-height":["get","top"]}});
  }
}
function startSound(){
  const toggle=$("sound");
  function unavailable(error){
    console.warn("Train audio unavailable",error);
    toggle.hidden=true;
    $("error").textContent="Sound unavailable in this browser. The ride will continue.";
  }
  let audio;
  try{
    audio=new (window.AudioContext || window.webkitAudioContext)();
  }catch(error){
    unavailable(error);
    return;
  }
  // Unlock audio on the Ride press, before the first door animation awaits.
  audio.resume().catch(unavailable);
  const output=audio.createGain();
  output.connect(audio.destination);
  const cabin=audio.createGain(), street=audio.createGain(), windows=audio.createBiquadFilter();
  const speaker=audio.createBiquadFilter();
  speaker.type="lowpass";
  speaker.connect(output);
  cabin.connect(speaker);
  windows.type="lowpass";
  street.connect(windows).connect(speaker);
  function perspective(){
    const now=audio.currentTime;
    speaker.frequency.setTargetAtTime(classic?2200:18000,now,.09);
    cabin.gain.setTargetAtTime(view==="Aerial" ? .31 : underground?1.2:1,now,.14);
    street.gain.setTargetAtTime(view==="Interior" ? .42 : view==="Aerial"?1.18:.85,now,.14);
    windows.frequency.setTargetAtTime(view==="Interior"?890:view==="Aerial"?6100:2750,now,.16);
  }
  perspective();
  toggle.hidden=false;
  toggle.onclick=()=>{
    const on=toggle.getAttribute("aria-pressed")!=="true";
    toggle.setAttribute("aria-pressed",String(on));
    toggle.title=on?"Mute train sounds":"Unmute train sounds";
    output.gain.setTargetAtTime(on?1:0,audio.currentTime,.012);
    if(on && audio.state!=="running") audio.resume().catch(unavailable);
  };

  const noise=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate);
  const samples=noise.getChannelData(0);
  for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
  function voice(type,hz,start,end,bus=cabin){
    const volume=audio.createGain();
    volume.gain.value=0;
    volume.connect(bus);
    let source;
    if(type==="noise"){
      source=audio.createBufferSource();
      source.buffer=noise;
      source.loop=true;
      const filter=audio.createBiquadFilter();
      filter.type="bandpass";
      filter.frequency.value=hz;
      source.connect(filter).connect(volume);
    }else{
      source=audio.createOscillator();
      source.type=type;
      source.frequency.value=hz;
      source.connect(volume);
    }
    source.start(start);
    if(end) source.stop(end);
    return {level:volume.gain,pitch:source.frequency};
  }
  function hit(time,type,hz,peak,length,attack=.008,bus=cabin){
    const {level}=voice(type,hz,time,time+length,bus);
    level.setValueAtTime(0,time);
    level.linearRampToValueAtTime(peak,time+attack);
    level.exponentialRampToValueAtTime(.0001,time+length);
  }
  // Give the audio thread time to receive both the new nodes and their envelopes.
  const cue=()=>audio.currentTime+.03;
  function pan(time,from,to,seconds){
    if(!audio.createStereoPanner) return street;
    const lane=audio.createStereoPanner();
    lane.pan.setValueAtTime(from,time);
    lane.pan.linearRampToValueAtTime(to,time+seconds);
    lane.connect(street);
    return lane;
  }
  const ambience=audio.createGain();
  ambience.connect(street);
  ambience.gain.value=night ? .5 : 1;
  for(const [hz,level] of [[270,.12],[1250,.034]]){
    const air=voice("noise",hz,cue(),null,ambience);
    air.level.setTargetAtTime(level,audio.currentTime,.5);
  }
  if(localWire.weather?.condition==="Rain") voice("noise",3400,cue(),null,ambience).level.value=.095;
  function outside(now,seconds,leg,opposing){
    const side=leg%2?1:-1;
    const traffic=pan(now,side*.8,-side*.8,5);
    hit(now,"noise",420,.25,5,2,traffic);
    if(leg===1 || leg===4 || (rush(hourAt(city.hours)) && leg===21)){
      for(const hz of [311,392]){
        hit(now+2,"triangle",hz,.032,.63,.12,traffic);
        hit(now+2.42,"triangle",hz,.023,.44,.07,traffic);
      }
    }
    if(leg===3){
      const siren=voice("sine",520,now,now+6,pan(now,-.85,.85,6));
      siren.pitch.setValueCurveAtTime([520,730,960,740,550,815,925,640],now,6);
      siren.level.setValueCurveAtTime([0,.004,.014,.01,.006,0],now,6);
    }
    if(opposing){
      const meet=now+seconds/2, other=pan(meet-1.55,.9,-.9,3.1);
      hit(meet-1.85,"noise",140,1.45,4,1.85,other);
      hit(meet-1.45,"noise",990,.53,3.3,1.38,other);
      for(let i=0;i<8;i++) hit(meet-.78+i*.22,"noise",520,.68,.21,.028,other);
    }
  }
  return {
    perspective,
    quiet(){ambience.gain.setTargetAtTime(0,audio.currentTime,.12);},
    mix(cuts,bars){
      const start=cue(), wave=classic?"square":"triangle";
      const has=cut=>cuts.includes(cut);
      for(let i=0;i<bars*16;i++){
        const step=i%16, t=start+i*.145;
        if(has("Clap") && step%8===4) hit(t,"noise",1260,.54,.19);
        if(has("Keys") && [0,3,6,10].includes(step)) hit(t,wave,[587,440,523,659][Math.floor(step/3)],.065,.29);
        if(has("Brass") && [2,9,12].includes(step)){
          hit(t,wave,step===9?349:294,.08,.32,.042);
          hit(t,wave,step===9?440:370,.05,.26,.04);
        }
        if(has("Bass") && [0,3,7,10,14].includes(step)) hit(t,wave,step<8?110:82,.14,.38);
        if(has("Kick") && [0,6,8,11].includes(step)){
          const kick=voice("sine",156,t,t+.27);
          kick.pitch.setValueAtTime(156,t);
          kick.pitch.exponentialRampToValueAtTime(46,t+.095);
          kick.level.setValueAtTime(.3,t);
          kick.level.exponentialRampToValueAtTime(.001,t+.26);
        }
        if(has("Hats") && i%2===0) hit(t,"noise",4750,.22,.12);
        if(has("Crowd") && [0,4,12].includes(step)){
          for(const hz of [220,222,330]) hit(t,wave,hz,.04,.36,.08);
          hit(t,"noise",870,.22,.27,.06);
        }
      }
      return bars*2320+380;
    },
    doors(closing){
      const now=cue();
      if(closing){
        hit(now,classic?"square":"sine",880,classic ? .09 : .16,.75);
        hit(now+.32,classic?"square":"sine",660,classic ? .09 : .16,.92);
      }
      hit(now,"noise",closing?1350:1900,.28,1.2,.12);
      hit(now,"noise",330,.32,1.25,.64);
      hit(now+1.2,"noise",190,.9,.23);
      hit(now+1.2,"sine",95,.12,.16);
    },
    roll(length,seconds,leg,opposing){
      const now=cue(), end=now+seconds;
      outside(now,seconds,leg,opposing);
      // The train eases by cosine distance, so its speed follows a sine curve.
      const speed=Float32Array.from({length:65},(_,i)=>Math.sin(Math.PI*i/64));
      const motor=voice("triangle",70,now,end);
      motor.pitch.setValueCurveAtTime(speed.map(v=>70+165*v),now,seconds);
      motor.level.setValueCurveAtTime(speed.map(v=>.065*v),now,seconds);
      voice("noise",155,now,end).level.setValueCurveAtTime(speed,now,seconds);
      voice("noise",780,now,end).level.setValueCurveAtTime(speed.map(v=>.18*v),now,seconds);
      // Schedule paired wheel strikes on the audio clock, independent of rendering FPS.
      const joints=Math.min(Math.round(length/18),Math.floor(seconds*4));
      for(let j=0;j<joints;j++){
        const at=now+seconds*Math.acos(1-2*(j+.5)/joints)/Math.PI;
        hit(at,"noise",390,.85,.14);
        hit(at+.078,"noise",580,.55,.11);
      }
      hit(end-2.4,"sine",1070,.022,2.4,1.5);
      hit(end-1.4,"noise",2100,.22,1.4,.55);
    },
    finish(){
      toggle.hidden=true;
      audio.close().catch(error=>console.warn("Unable to close train audio",error));
    }
  };
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function travel(i){
  const start=platforms[i-1], length=platforms[i]-start;
  const duration=Math.min(16000,5200+length*7.4);
  const opposing=detailed && [2,5,10,19,24].includes(i);
  sound?.roll(length,duration/1000,i,opposing);
  return new Promise(resolve=>{
    const begin=performance.now();
    function frame(now){
      const t=Math.min(1,Math.max(0,(now-begin)/duration));
      distance=start+length*(.5-.5*Math.cos(Math.PI*t));
      passing=opposing && t<1 ? start+length/2-63+(.5-t)*duration*.024 : null;
      $("progress").style.transform=`scaleX(${distance/platforms.at(-1)})`;
      const arriving=distance>start+length/2;
      const delta=distance-(arriving?platforms[i]:start);
      sign.hidden=Math.abs(delta)>6;
      sign.textContent=stops[arriving?i:i-1];
      sign.style.transform=`translateX(${-delta*17}vw)`;
      draw();
      if(t<1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}
function resetRide(){
  sound?.finish();
  sound=null;
  distance=0;
  passing=null;
  $("story").hidden=true;
  $("options").replaceChildren();
  $("progress").style.transform="scaleX(0)";
  $("phase").textContent="Southbound · Queens";
  $("station").textContent=sign.textContent=stops[0];
  $("bullet").textContent="N";
  $("bullet").classList.remove("seven");
  $("sound").setAttribute("aria-pressed","true");
  $("sound").title="Mute train sounds";
  sign.hidden=false;
  sign.style.transform="";
  document.querySelector('nav [data-view="Left"]').click();
  ride.hidden=false;
  ride.focus({preventScroll:true});
}
function endRun(run,i,ending){
  sound?.quiet();
  showRun(run,i,ending.title,ending.text);
  const again=document.createElement("button");
  again.textContent="Back to Astoria";
  again.onclick=resetRide;
  $("options").append(again);
  if(run.cuts.length && sound){
    const play=document.createElement("button");
    play.textContent="Play my mix";
    play.onclick=async()=>{
      play.disabled=true;
      play.textContent="Playing...";
      await wait(sound.mix(run.cuts,4));
      play.textContent="Play my mix";
      play.disabled=false;
    };
    $("options").append(play);
  }
}
async function depart(){
  ride.hidden=true;
  sound=startSound();
  const run=newRun();
  const wire={...localWire};
  showRun(run,0,STORY.title,`I'm ${player.name}. ${STORY.intro}`);
  for(let i=1;i<stops.length;i++){
    $("phase").textContent="Doors closing";
    document.body.classList.add("closed");
    sound?.doors(true);
    await wait(1500);
    $("phase").textContent="Next stop · Southbound";
    $("station").textContent=stops[i];
    await travel(i);
    document.body.classList.remove("closed");
    sound?.doors(false);
    $("phase").textContent="Now at";
    $("count").textContent=`${i+1} / ${service.length}`;
    await wait(1300);
    updateCity();
    if(i===stops.length-1){
      $("phase").textContent="Last stop · Brooklyn";
      if(run.cuts.length>=STORY.goal) city.shows++;
      updateCity();
      saveCity();
      return endRun(run,i,finale(run));
    }
    const id=service[i][0];
    const beat=localBeat(id,encounter(city,id),wire);
    if(beat.choices){
      const choice=await askRider(run,i,beat);
      const ending=decide(run,choice);
      ripple(city,choice);
      updateCity();
      saveCity();
      if(choice.transfer){
        $("bullet").textContent="7";
        $("bullet").classList.add("seven");
        $("phase").textContent="Transfer · N run ended";
      }
      if(ending) return endRun(run,i,ending);
      if(choice.cut) sound?.mix([choice.cut],1);
      showRun(run,i,choice.cut?`On tape · ${choice.cut}`:choice.label,choice.reply);
    }else{
      showRun(run,i,player.name+" · "+stops[i],beat.text);
    }
    await wait(1100);
  }
}
ride.disabled=true;
initRider();
$("wire").onclick=()=>$("bulletin").showModal();
$("closeWire").onclick=()=>$("bulletin").close();
readWire();
setInterval(readWire,30*60*1000);
try{
  mapboxgl.accessToken="__MAPBOX_PUBLIC_TOKEN__";
  map=new mapboxgl.Map({container:"map",style:GROUND,
    interactive:false,maxPitch:85,antialias:true,projection:"mercator",...camera()});
  map.on("error",()=>{$("error").textContent="Map data unavailable. Check your connection and reload.";});
  map.on("load",()=>{
    ground=map.getStyle().layers.filter(layer=>layer.type==="raster").map(layer=>layer.id);
    scenery();
    if(detailed) map.addLayer(streetScene());
    else $("error").textContent="3D scenery unavailable. Satellite mode is active.";
    loaded=true;
    setLook();
    ride.onclick=depart;
    ride.disabled=false;
  });
  window.addEventListener("resize",draw);
}catch(err){
  $("error").textContent="Mapbox could not start. Enable WebGL and reload.";
  throw err;
}
