"use strict";
// MTA subway GTFS stations R01 through R09. Intermediate points follow the elevated curve.
const stops = ["Astoria–Ditmars Blvd", "Astoria Blvd", "30 Av", "Broadway", "36 Av",
  "39 Av–Dutch Kills", "Queensboro Plaza"];
const route = [
  [-73.912034,40.775036],[-73.917843,40.770258],[-73.919982,40.768421],
  [-73.920436,40.767996],[-73.920795,40.767617],[-73.921479,40.766779],
  [-73.925508,40.761820],[-73.929575,40.756804],[-73.932755,40.752882],
  [-73.933570,40.751879],[-73.933836,40.751602],[-73.934101,40.751406],
  [-73.934573,40.751108],[-73.934871,40.750874],[-73.935135,40.750639],
  [-73.936459,40.749415],[-73.936617,40.749309],[-73.936776,40.749233],
  [-73.936937,40.749185],[-73.937100,40.749166],[-73.937265,40.749176],
  [-73.937431,40.749215],[-73.937599,40.749282],[-73.937683,40.749327],
  [-73.938177,40.749637],[-73.938674,40.749907],[-73.939174,40.750134],
  [-73.940202,40.750582]
];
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
const platforms=[0,1,5,6,7,8,route.length-1].map(i=>distances[i]);
function point(d){
  let i=1;
  while(i<route.length-1 && distances[i]<d) i++;
  const a=route[i-1], b=route[i];
  const t=(d-distances[i-1])/(distances[i]-distances[i-1]);
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}
const bearing=d=>heading(point(d-22),point(d+22));
const $=id=>document.getElementById(id);
const ride=$("ride"), sign=$("sign");
let distance=0, view="Left", map;
sign.textContent=stops[0];

function camera(){
  const aerial=view==="Aerial";
  const angle=bearing(distance)+({Left:-90,Right:90,Interior:-90,Front:0,Aerial:0})[view];
  const pitch=aerial?36:view==="Front"?81:74, altitude=aerial?260:13.5;
  // Mapbox's center is the ground target, not the passenger's position.
  const center=aerial?point(distance-63):offset(point(distance),angle,altitude*Math.tan(pitch*rad));
  const zoom=Math.log2(40075017*Math.cos(center[1]*rad)*innerHeight*1.5*Math.cos(pitch*rad)/(512*altitude));
  return {center,zoom,bearing:angle,pitch};
}
function draw(){
  if(!map) return;
  map.jumpTo(camera());
  const train=map.getSource("cars");
  if(train && view==="Aerial"){
    const cars=[];
    for(let i=0;i<8;i++) box(cars,distance-i*18-8.7,distance-i*18+8.7,0,3,10,13.6,"#d8dcdf");
    train.setData({type:"FeatureCollection",features:cars});
  }
}
for(const name of ["Front","Left","Right","Interior","Aerial"]){
  const button=document.createElement("button");
  button.textContent=name;
  button.setAttribute("aria-pressed",String(view===name));
  button.onclick=()=>{
    document.querySelector('nav [aria-pressed="true"]').setAttribute("aria-pressed","false");
    button.setAttribute("aria-pressed","true");
    document.body.dataset.view=view=name;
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
  for(const id of ["tracks","cars"]){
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
  function voice(type,hz,start,end){
    const volume=audio.createGain();
    volume.gain.value=0;
    volume.connect(output);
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
    source.stop(end);
    return {level:volume.gain,pitch:source.frequency};
  }
  function hit(time,type,hz,peak,length,attack=.008){
    const {level}=voice(type,hz,time,time+length);
    level.setValueAtTime(0,time);
    level.linearRampToValueAtTime(peak,time+attack);
    level.exponentialRampToValueAtTime(.0001,time+length);
  }
  // Give the audio thread time to receive both the new nodes and their envelopes.
  const cue=()=>audio.currentTime+.03;
  return {
    doors(closing){
      const now=cue();
      if(closing){
        hit(now,"sine",880,.16,.75);
        hit(now+.32,"sine",660,.16,.92);
      }
      hit(now,"noise",closing?1350:1900,.28,1.2,.12);
      hit(now,"noise",330,.32,1.25,.64);
      hit(now+1.2,"noise",190,.9,.23);
      hit(now+1.2,"sine",95,.12,.16);
    },
    roll(length,seconds){
      const now=cue(), end=now+seconds;
      // The train eases by cosine distance, so its speed follows a sine curve.
      const speed=Float32Array.from({length:65},(_,i)=>Math.sin(Math.PI*i/64));
      const motor=voice("triangle",70,now,end);
      motor.pitch.setValueCurveAtTime(speed.map(v=>70+165*v),now,seconds);
      motor.level.setValueCurveAtTime(speed.map(v=>.065*v),now,seconds);
      voice("noise",155,now,end).level.setValueCurveAtTime(speed,now,seconds);
      voice("noise",780,now,end).level.setValueCurveAtTime(speed.map(v=>.18*v),now,seconds);
      // Schedule paired wheel strikes on the audio clock, independent of rendering FPS.
      for(let d=9;d<length;d+=18){
        const at=now+seconds*Math.acos(1-2*d/length)/Math.PI;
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
function travel(i,sound){
  const start=platforms[i-1], length=platforms[i]-start;
  const duration=length*22+3000;
  sound?.roll(length,duration/1000);
  return new Promise(resolve=>{
    const begin=performance.now();
    function frame(now){
      const t=Math.min(1,Math.max(0,(now-begin)/duration));
      distance=start+length*(.5-.5*Math.cos(Math.PI*t));
      const arriving=distance>start+length/2;
      const delta=distance-(arriving?platforms[i]:start);
      sign.hidden=Math.abs(delta)>6;
      sign.textContent=stops[arriving?i:i-1];
      sign.style.transform=`translateX(${delta*14}vw)`;
      draw();
      if(t<1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}
async function depart(){
  ride.hidden=true;
  const sound=startSound();
  for(let i=1;i<stops.length;i++){
    $("phase").textContent="Doors closing";
    document.body.classList.add("closed");
    sound?.doors(true);
    await wait(1500);
    $("phase").textContent="Next stop · Southbound";
    $("station").textContent=stops[i];
    await travel(i,sound);
    document.body.classList.remove("closed");
    sound?.doors(false);
    $("phase").textContent="Now at";
    if(i<stops.length-1) await wait(3200);
  }
  if(sound) setTimeout(()=>sound.finish(),1500);
  $("phase").textContent="Transfer available";
  ride.className="transfer";
  ride.textContent="TRANSFER TO THE 7";
  ride.hidden=false;
  ride.onclick=()=>{
    ride.hidden=true;
    const badge=document.querySelector("header b");
    badge.textContent="7";
    badge.style.cssText="background:#8626a9;color:white";
    $("phase").textContent="7 platform · End of preview";
  };
}
ride.disabled=true;
try{
  mapboxgl.accessToken="__MAPBOX_PUBLIC_TOKEN__";
  map=new mapboxgl.Map({container:"map",style:"mapbox://styles/mapbox/satellite-v9",
    interactive:false,maxPitch:85,antialias:true,...camera()});
  map.on("error",()=>{$("error").textContent="Map data unavailable. Check your connection and reload.";});
  map.on("load",()=>{
    map.setFog({color:"#dde6ec","high-color":"#88b9e7","space-color":"#90bfea","star-intensity":0});
    scenery();
    draw();
    ride.onclick=depart;
    ride.disabled=false;
  });
  window.addEventListener("resize",draw);
}catch(err){
  $("error").textContent="Mapbox could not start. Enable WebGL and reload.";
  throw err;
}
