// SubQUEST: a first-person ride on the N. The train never moves; the world slides past it.
import * as THREE from "three";
import {makeEnv,makeMaterials,clamp,lerp} from "./gfx.js";
import {buildTrain,halfWidthAt,doorNear,TRAIN_END,CAR} from "./car.js";
import {buildWorld,PLAT} from "./world.js";
import {loadCast,Person} from "./people.js";
import {STOPS,DIST,CRIME,CRIME_NOTE,danger,crowd,hopSegs,ADS,ROLES,SPOTS,MISSIONS,ending,gameOver} from "./data.js";
import {Sound} from "./audio.js";
import {openSave,clockText,nextEvening,nightAt,EVENING,LINE_MIN,LATE_MIN} from "./state.js";

const $=id=>document.getElementById(id);
const Q=new URLSearchParams(location.search),AUTO=Q.has("auto");
const R=Math.random,pick=a=>a[(R()*a.length)|0];
const LAST=STOPS.length-1;
let store=null;try{store=localStorage;}catch{}
const saved=openSave(store);
const canvas=$("c");

// ---------- renderer and scene ----------
const COARSE=matchMedia("(pointer:coarse)").matches;
const renderer=new THREE.WebGLRenderer({canvas,antialias:!COARSE,powerPreference:"high-performance"});
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.0;
const PR_MAX=Math.min(devicePixelRatio||1,1.5);let pr=Math.min(PR_MAX,1.25);
const scene=new THREE.Scene();
const camera=new THREE.PerspectiveCamera(74,1,.07,2300);camera.rotation.order="YXZ";
function resize(){
  renderer.setPixelRatio(pr);renderer.setSize(innerWidth,innerHeight,false);
  camera.aspect=innerWidth/innerHeight;camera.fov=camera.aspect<1?86:74;camera.updateProjectionMatrix();
}
addEventListener("resize",resize);resize();
scene.environment=makeEnv(renderer);
scene.fog=new THREE.Fog(0x050505,20,200);scene.background=new THREE.Color(0x050505);
const M=makeMaterials();
const train=buildTrain(M,ADS,STOPS.map(s=>s.name));scene.add(train.group);
const world=buildWorld(scene,M,ADS);world.lastIndex=LAST;
const platRoot=new THREE.Group();scene.add(platRoot);
const hemi=new THREE.HemisphereLight(0xe6ecff,0x40382f,.45);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffc79a,1);sun.position.set(70,45,-30);scene.add(sun);
// Three point lights in all, always present so shaders never recompile: two in the car, one on the platform.
const carLights=[0,1].map(()=>{const l=new THREE.PointLight(0xf3f6ff,7,12,1.5);train.group.add(l);return l;});
const statLight=new THREE.PointLight(0xeaf2ff,0,30,1.5);platRoot.add(statLight);
const warm=new THREE.Color(0xffc79a),moon=new THREE.Color(0x8fa8d8),fogC=new THREE.Color();

const markGeo=new THREE.OctahedronGeometry(.11),markMat=new THREE.MeshBasicMaterial({color:0xfccc0a,fog:false});
const marks=[],props=[];
function marker(parent,x,y,z){const m=new THREE.Mesh(markGeo,markMat);m.position.set(x,y,z);m.userData.y=y;parent.add(m);marks.push(m);return m;}
function unmark(m){if(!m) return;m.removeFromParent();const i=marks.indexOf(m);if(i>=0) marks.splice(i,1);}

// ---------- state ----------
const G={phase:"load",role:"commuter",stop:0,start:0,t:0,T:20,D:300,dist:0,speed:0,tspeed:0,dwell:0,ct:0,ot:0,mt:0,night:.1,out:1,
  ev:null,mis:null,misNext:null,calm:1,swapped:false,said:false,time:0,paused:false,skinned:-1,first:true,over:false,
  act:null,seatHint:null,holdT:0,holdId:"",choice:null,tick:0,heatStop:0};
let S={health:100,cash:15,heat:0,rep:0,items:new Set(),done:[],late:0,jobs:0};
let from={cash:0,minutes:EVENING,stop:0,late:0};   // the wallet and the clock at the last checkpoint
let cast=null,rid=0,locked=false;
const P={x:0,z:1.4,yaw:-1.15,pitch:-.02,eye:1.62,seat:null,zone:"train",bob:0,phone:false,shake:0,moving:0,stun:0};
const sound=new Sound();
const fwd=()=>({x:-Math.sin(P.yaw),z:-Math.cos(P.yaw)});
const playing=()=>!["load","menu","over","end"].includes(G.phase);
const timers=[];
const after=(s,fn)=>timers.push({s,fn});
const hopT=i=>clamp(14+DIST[i]/95,18,52),hopD=i=>Math.round(hopT(i)*15);
const speak=n=>n.replace(/–/g,", ").replace(/\//g," ").replace(/\bAv\b/g,"Avenue").replace(/\bSt\b/g,"Street").replace(/\bBlvd\b/g,"Boulevard")
  .replace(/\bPkwy\b/g,"Parkway").replace(/\bSq\b/g,"Square").replace(/\bHwy\b/g,"Highway").replace(/\bCtr\b/g,"Center");

// ---------- small UI helpers ----------
function toast(msg,kind=""){
  const box=$("toasts"),d=document.createElement("div");d.className="toast "+kind;d.textContent=msg;box.append(d);
  while(box.children.length>3) box.firstChild.remove();
  setTimeout(()=>d.classList.add("out"),4300);setTimeout(()=>d.remove(),4900);
}
let senseT=0,dialogT=0;
function sense(msg,sec=5){const e=$("sense");e.textContent=msg;e.classList.remove("hide");senseT=sec;}
function say(who,line,sec){
  if(who&&line.toLowerCase().startsWith(who.toLowerCase()+": ")) line=line.slice(who.length+2);   // the name is already the label
  const e=$("dialog"),b=document.createElement("b");b.textContent=who;e.replaceChildren(b,document.createTextNode(line));
  e.classList.remove("hide");dialogT=sec||clamp(line.length*.065,4,10);
}
function ask(q,options,cb,timeout=0,onTimeout=null){
  G.choice={options,cb,t:timeout,T:timeout,onTimeout};
  const e=$("choice"),p=document.createElement("p");p.textContent=q;e.replaceChildren(p);
  options.forEach((o,i)=>{const b=document.createElement("button"),k=document.createElement("span");k.className="k";k.textContent=i+1;b.append(k,o);b.onclick=()=>answer(i);e.append(b);});
  if(timeout){const tm=document.createElement("div");tm.className="tm";tm.id="choiceTm";e.append(tm);}
  e.classList.remove("hide");
}
function answer(i){const c=G.choice;if(!c||i>=c.options.length) return;closeAsk();c.cb(i);}
function closeAsk(){G.choice=null;$("choice").classList.add("hide");}
function flash(){const f=$("flash");f.style.transition="none";f.style.opacity=1;requestAnimationFrame(()=>{f.style.transition="opacity .9s";f.style.opacity=0;});}
function give(out={},quiet){
  const parts=[],stat=ROLES[G.role].stat.toLowerCase();
  if(out.cash){S.cash=Math.max(0,S.cash+out.cash);parts.push((out.cash>0?"+$":"-$")+Math.abs(out.cash));if(out.cash>0) sound.cash();}
  if(out.health){S.health=clamp(S.health+out.health,0,100);parts.push((out.health>0?"+":"")+out.health+" health");}
  if(out.heat){S.heat=clamp(S.heat+out.heat,0,5);parts.push((out.heat>0?"+":"")+out.heat+" heat");G.heatStop=G.stop;}
  if(out.rep){S.rep+=out.rep;parts.push((out.rep>0?"+":"")+out.rep+" "+stat);}
  hudStats();
  const bad=out.health<0||out.heat>0||out.rep<0||(out.cash<0&&!(out.health>0||out.rep>0));
  if(!quiet&&parts.length) toast(parts.join(" · "),bad?"bad":"good");
  if(S.health<=0) lose("health"); else if(S.heat>=5) lose("heat");
}
function hurt(n,msg){P.shake=.55;P.stun=.5;sound.hit();flash();if(msg) toast(msg,"bad");give({health:-n},true);}
function hudStats(){
  $("hp").style.width=S.health+"%";$("hp").style.background=S.health>50?"var(--green)":S.health>25?"var(--y)":"var(--red)";
  $("cash").textContent="$"+S.cash;
  [...$("heat").children].forEach((e,i)=>e.classList.toggle("on",i<S.heat));
  $("rep").textContent=S.rep;
  $("items").textContent=S.items.size?"Carrying: "+[...S.items].join(", "):"";
}
const srcStop=item=>{const m=MISSIONS.find(m=>m.role===G.role&&m.gives===item);return m?m.stop:-1;};
const jobAt=i=>MISSIONS.findIndex((m,k)=>m.role===G.role&&m.stop===i&&!S.done.includes(k)&&!(m.needs&&!S.items.has(m.needs)&&srcStop(m.needs)<G.start));
function hudStop(){
  const riding=G.phase==="ride",i=Math.min(riding?G.stop+1:G.stop,LAST),s=STOPS[i];
  $("nextLabel").textContent=riding?"Next stop":(i===LAST?"Last stop":"Now at");
  $("nextName").textContent=s.name;
  $("nextSub").textContent=`${s.hood} · stop ${i+1} of ${STOPS.length}`;
  [...$("line").children].forEach((e,k)=>{e.className=k<G.stop?"done":k===G.stop?"now":"";if(k>=G.stop&&jobAt(k)>=0) e.classList.add("job");});
  phoneFill();
}
const rideMinutes=(stop=G.stop+(G.phase==="ride"?G.dist/G.D:0))=>from.minutes+(stop-from.stop)/LAST*LINE_MIN+(S.late-from.late)*LATE_MIN;
let clockTxt="";
function hudClock(){
  const txt=clockText(Math.round(rideMinutes()));
  if(txt!==clockTxt){clockTxt=txt;$("clock").textContent=txt;}
}
function phoneFill(){
  const riding=G.phase==="ride",i=Math.min(riding?G.stop+1:G.stop,LAST),s=STOPS[i],c=CRIME[i];
  const now=(G.mis&&G.mis.st!=="done"&&G.mis.m)||(G.misNext&&G.misNext.m);
  let msg="No messages. Ride the line.";
  if(now) msg=`${now.title}: ${now.text}`;
  else{const nx=MISSIONS.find((m,k)=>m.role===G.role&&m.stop>G.stop&&jobAt(m.stop)===k);if(nx) msg=`Next job: ${nx.title}, at ${STOPS[nx.stop].name}.`;}
  $("phMission").textContent=msg;
  $("phStopLab").textContent=riding?"Next stop":"This stop";
  $("phStop").textContent=s.name;$("phFact").textContent=s.fact;
  $("phCrime").innerHTML=["Theft","Assault","Robbery","Harassment"].map((n,k)=>`<tr><td>${n}</td><td>${c[k]}</td></tr>`).join("");
  $("phNote").textContent=CRIME_NOTE;
  $("phTips").textContent=ROLES[G.role].tips.join(" ");
}
let wire=null;
const headline=()=>{const it=wire&&wire.items&&wire.items[0];return it?`${String(it.topic).toUpperCase()} · ${it.source}`:"Quiet night on the N";};
function wireFill(){
  const box=$("phWire");box.replaceChildren();
  const link=(url,text)=>{if(!/^https:\/\//.test(url||"")) return;const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.textContent=text;box.append(a);};
  if(!wire){box.textContent="Feed offline right now.";return;}
  const w=wire.weather;
  if(w&&w.condition){const t=`${w.condition}${w.fahrenheit!=null?" · "+w.fahrenheit+"°F":""}`;$("wx").textContent=t;link(w.url,`NWS LaGuardia · ${t}`);}
  for(const it of (wire.items||[]).slice(0,5)) link(it.url,`${it.source} · ${it.topic} · ${String(it.date).slice(0,10)}`);
  if(!box.children.length) box.textContent="Nothing new on the wire.";
}
fetch(window.Capacitor?"https://nextiertech11105.github.io/astoria-ride/pulse.json":"pulse.json",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(d=>{wire=d;wireFill();}).catch(()=>wireFill());

// ---------- people ----------
const riders=[];
const STAND=["idle","idle","look","phone","phone"];
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=(R()*(i+1))|0;[a[i],a[j]]=[a[j],a[i]];}return a;}
function person(name,parent,x,z,yaw,o){
  const p=new Person(cast,name);p.place(x,z,yaw);parent.add(p.root);
  const r=Object.assign({p,id:rid++,zone:parent===platRoot?"plat":"train",kind:"rider",slot:null,seated:false,aware:R()<.5},o);
  riders.push(r);return r;
}
function drop(r){
  if(r.slot&&r.slot.taken===r) r.slot.taken=null;
  unmark(r.mark);r.p.model.traverse(o=>{if(o.isSkinnedMesh) o.skeleton.dispose();});r.p.dispose();
  const i=riders.indexOf(r);if(i>=0) riders.splice(i,1);
}
const playerCar=()=>train.cars[clamp(Math.round(P.z/CAR.PITCH),-1,1)+1];
function seatRider(car,slot){
  const seated=car.seats.includes(slot);
  const r=person(pick(cast.names),train.group,slot.x,car.z+slot.z,slot.yaw,{slot,seated,car});
  slot.taken=r;r.p.rest=seated?"sit":pick(STAND);r.p.play(r.p.rest,0);return r;
}
function fillTrain(i){
  for(const r of riders.filter(r=>r.zone==="train")) drop(r);
  const mine=playerCar();
  for(const car of train.cars){
    for(const s of [...car.seats,...car.stands]) if(s.taken!=="player") s.taken=null;
    const n=Math.round(crowd(i)*(car===mine?11:4)+R());
    const seats=shuffle(car.seats.filter(s=>!s.taken)),stands=shuffle(car.stands.slice());
    for(let k=0;k<n;k++){
      const slot=(R()<.7?seats.pop():stands.pop())||seats.pop();if(!slot) break;
      if(Math.hypot(slot.x-P.x,car.z+slot.z-P.z)<1.15) continue;
      seatRider(car,slot);
    }
  }
}
function onPlat(x,z){
  if(x<PLAT.X0+.28||x>PLAT.X1-.3||Math.abs(z)>PLAT.HZ-.6) return false;
  if(x>4.55&&z>12.25&&z<16.15) return false;
  for(const zc of [-6.5,7.6]) if(x>PLAT.X1-1.05&&Math.abs(z-zc)<1.4) return false;
  const k=world.stationKind;
  if(k!=="el"&&x>4.1&&z<-26.2) return false;
  if(k==="el"&&z<-30.1) return false;
  if(k==="sub"){if(x>2.4&&x<3.12){const m=(((z+27.9)%4.65)+4.65)%4.65;if(m<.36||m>4.29) return false;}}
  else if(x>4.24&&x<4.94&&Math.abs(z)<18.5){const m=(((z+18)%6)+6)%6;if(m<.34||m>5.66) return false;}
  return true;
}
function clearPlat(){
  for(const r of riders.filter(r=>r.zone==="plat")) drop(r);
  for(const m of props.splice(0)) m.removeFromParent();
  for(const m of marks.slice()) if(m.parent===platRoot) unmark(m);
}
function spawnPlat(i){
  const n=2+Math.round(crowd(i)*4+R());
  for(let k=0;k<n;k++){
    const c=pick(train.cars),d=pick(CAR.DOORS),x=2.15+R()*1.5,z=c.z+d+(R()-.5)*2.6;
    if(!onPlat(x,z)) continue;
    const r=person(pick(cast.names),platRoot,x,z,-Math.PI/2+(R()-.5)*.9,{kind:"waiting"});
    r.p.rest=pick(STAND);r.p.play(r.p.rest,0);
  }
  return prepMission(i);
}
function doorOf(z){
  let best=null,bd=1e9;
  for(const c of train.cars) for(const d of CAR.DOORS){const dz=Math.abs(c.z+d-z);if(dz<bd){bd=dz;best={c,z:c.z+d};}}
  return best;
}
function leave(r){
  if(r.kind!=="rider"||r.zone!=="train") return;
  if(r.slot&&r.slot.taken===r) r.slot.taken=null;
  r.slot=null;r.seated=false;r.kind="leaving";r.p.rest="idle";
  const pos=r.p.pos,dz=doorOf(pos.z).z+(R()-.5)*.5,sx=Math.sign(pos.x)||1,sp=1.25+R()*.3;
  r.p.go([[sx*.3,pos.z],[.25,dz],[1.1,dz]],sp,()=>{
    platRoot.add(r.p.root);r.zone="plat";
    const el=world.stationKind==="el";r.climb=!el;
    r.p.go([[2.3,dz],[3.3+R()*1.1,dz-2.5-R()*2],[4.95+R()*.5,-25.4],[5.3,el?-29.8:-30.4]],sp,()=>drop(r));
  });
}
function board(r){
  if(r.kind!=="waiting") return false;
  const pos=r.p.pos,d=doorOf(pos.z),car=d.c;
  const free=[...car.seats,...car.stands].filter(s=>!s.taken);if(!free.length) return false;
  free.sort((a,b)=>Math.abs(car.z+a.z-d.z)-Math.abs(car.z+b.z-d.z));
  const slot=free[(R()*Math.min(5,free.length))|0],seated=car.seats.includes(slot),sz=car.z+slot.z,dz=d.z+(R()-.5)*.5;
  slot.taken=r;r.slot=slot;r.car=car;r.kind="boarding";
  r.p.go([[2.0,dz],[1.1,dz]],1.3,()=>{
    train.group.add(r.p.root);r.zone="train";
    r.p.rest=seated?"sit":pick(STAND);
    r.p.go(seated?[[.25,dz],[Math.sign(slot.x)*.3,sz],[slot.x,sz]]:[[.25,dz],[slot.x,sz]],1.2,()=>{
      r.kind="rider";r.seated=seated;r.p.root.rotation.y=slot.yaw;
      if(r.plain) sense("The man who just got on has not looked at his phone once.",6);
    });
  });
  return true;
}
function turnover(){
  const mine=playerCar();
  for(const car of train.cars){
    const here=shuffle(riders.filter(r=>r.zone==="train"&&r.kind==="rider"&&r.car===car&&r.slot));
    const off=Math.min(here.length,(car===mine?1:0)+((R()*2.2)|0));
    here.slice(0,off).forEach((r,k)=>after(k*.7+R()*.5,()=>{if(G.phase==="dwell") leave(r);}));
  }
  for(const r of riders.filter(r=>r.zone==="train"&&r.kind==="rider"&&!r.slot)) after(.3+R(),()=>{if(G.phase==="dwell") leave(r);});
  const waiting=shuffle(riders.filter(r=>r.kind==="waiting"));
  const have=riders.filter(r=>r.zone==="train").length,want=Math.round(crowd(G.stop)*19);
  const on=clamp(want-have+2,1,Math.max(1,waiting.length-1));
  waiting.slice(0,on).forEach((r,k)=>{
    if(k===0&&G.role==="hustler"&&S.heat>=3&&!riders.some(o=>o.plain)) r.plain=true;
    after(2.2+k*.6,()=>{if(G.phase==="dwell"&&G.dwell>4) board(r);});
  });
}
function finishTransit(){
  for(const r of riders.slice()){
    if(r.kind==="leaving"&&r.zone==="train") drop(r);
    else if(r.kind==="boarding"&&r.zone==="plat"){if(r.slot) r.slot.taken=null;r.slot=null;r.kind="waiting";r.p.then=null;r.p.rest="idle";r.p.stop();}
  }
}

// ---------- jobs on the platform ----------
function prepMission(i){
  const k=jobAt(i);if(k<0) return null;
  const m=MISSIONS[k],J={m,k,st:"open",npc:null,mark:null,x:0,z:0};
  if(m.type==="catch") return J;
  const [x,z]=SPOTS[m.spot];J.x=x;J.z=z;
  if(m.type==="buy"){J.x=4.3;J.mark=marker(platRoot,4.7,2.72,14.2);}
  else if(m.prop){
    J.mark=marker(platRoot,x,1.3,z);
    if(/bag/i.test(m.who)){const b=new THREE.Mesh(new THREE.BoxGeometry(.5,.32,.28),M.dark);b.position.set(x,.16,z);platRoot.add(b);props.push(b);}
  }else{
    J.npc=person(pick(cast.names),platRoot,x,z,-Math.PI/2,{kind:"mission"});
    J.npc.p.rest=pick(["idle","look","phone"]);J.npc.p.play(J.npc.p.rest,0);
    J.npc.mark=marker(J.npc.p.root,0,2.02,0);
  }
  return J;
}
function startRunner(J){
  const m=J.m,z0=clamp(Math.max(P.z-4.5,-9),-9,22);
  J.npc=person(pick(cast.names),platRoot,3.1,z0,Math.PI,{kind:"mission"});
  J.npc.mark=marker(J.npc.p.root,0,2.02,0);
  J.npc.p.go([[4.6,-24.4],[5.2,-26.1]],m.speed,()=>{if(J.st==="open") failMission(J);});
  toast(`${m.title}: ${m.text}`);sound.buzz();
}
function jobVerb(m){
  if(m.verb) return m.verb;
  if(m.type==="buy") return `${m.title} · $${m.cost}`;
  if(m.type==="catch") return G.role==="cop"?"Stop him":G.role==="hustler"?"Bump into him":"Hand back the wallet";
  return "Talk to "+(/^(A|An|Two|The) /.test(m.who)?m.who[0].toLowerCase()+m.who.slice(1):m.who);
}
function endMission(J,ok){
  J.st="done";S.done.push(J.k);if(ok){S.jobs=(S.jobs||0)+1;sound.good();}
  unmark(J.mark);if(J.npc){unmark(J.npc.mark);J.npc.mark=null;}
  hudStop();hudStats();
}
function failMission(J){
  toast(J.m.miss||"Too late.","bad");sound.bad();J.st="done";S.done.push(J.k);
  if(J.npc){drop(J.npc);J.npc=null;}
  hudStop();
}
function doMission(J){
  const m=J.m;
  if(m.type==="talk"){
    if(m.needs&&!S.items.has(m.needs)){say(m.who,m.miss||"Nothing for you here.");give(m.missOut||{});endMission(J,false);return;}
    if(m.needs) S.items.delete(m.needs);
    if(m.gives) S.items.add(m.gives);
    say(m.who,m.line);give(m.out);endMission(J,true);
  }else if(m.type==="buy"){
    if(S.cash<m.cost){toast(`It's $${m.cost}. You're short.`,"bad");return;}
    say(m.who,m.line);give({...m.out,cash:-m.cost});endMission(J,true);
  }else if(m.type==="catch"){
    J.npc.p.then=null;J.npc.p.rest="talk";J.npc.p.stop();say(m.who,m.line);give(m.out);endMission(J,true);
  }else{
    J.st="asking";
    ask(m.ask,m.options.map(o=>o.label),i=>{
      let o=m.options[i];
      if(o.cost&&S.cash<o.cost){toast("You're short.","bad");o=m.options[1];}
      if(o.flag) S[o.flag]=true;
      say(m.who,o.line);give({...o.out,...(o.cost?{cash:(o.out.cash||0)-o.cost}:{})});endMission(J,true);
    });
  }
}
function buyCoffee(){
  if(S.cash<3) toast("Coffee is $3. You're short.","bad");
  else if(S.health>=100) toast("You're wired enough already.");
  else give({cash:-3,health:25});
}
// Up the stairs to Open City (city.html). The ride is saved first, and any N stop in the city leads back to it.
function goUp(){save();document.exitPointerLock?.();location.href=`city.html?stop=${STOPS[G.stop].id.slice(0,-1)}`;}

// ---------- where the player can stand ----------
const trainHere=()=>Math.abs(train.group.position.z)<.02;
const platHere=()=>world.station.visible&&Math.abs(world.station.position.z)<.02;
const hw=z=>{const h=halfWidthAt(z);return h<1?Math.min(h,.62):h;};
function canStand(x,z){
  const th=trainHere();
  if(th&&Math.abs(z)<=TRAIN_END&&Math.abs(x)<=hw(z)) return true;
  if(!platHere()) return false;
  if(th&&train.open>.9&&x>0&&x<PLAT.X0+.32&&Math.abs(z)<TRAIN_END&&doorNear(z,.5)!==null) return true;
  return onPlat(x,z);
}
function nearSeat(){
  if(P.zone!=="train"||P.seat||!trainHere()) return null;
  const car=playerCar(),f=fwd();let best=null,bs=.5;
  for(const s of car.seats){
    if(s.taken) continue;
    const dz=Math.abs(car.z+s.z-P.z);if(dz>.5||Math.abs(s.x-P.x)>1.75) continue;
    const sc=dz-.3*f.x*Math.sign(s.x);if(sc<bs){bs=sc;best=s;}
  }
  return best?{s:best,car}:null;
}
function toggleSit(){
  if(!playing()||G.paused) return;
  if(P.seat){stand();return;}
  const n=nearSeat();if(!n) return;
  P.seat=n.s;n.s.taken="player";P.x=n.s.x*.93;P.z=n.car.z+n.s.z;
}
function stand(){if(!P.seat) return;const s=P.seat;s.taken=null;P.seat=null;P.x=Math.sign(s.x)*.55;}

// ---------- input ----------
const keys={},stick={x:0,y:0,id:null,ox:0,oy:0};
let touchMode=false,runToggle=false,lookId=null,lx=0,ly=0,drag=false,wheelT=0,wheelDir=0;
function lock(){if(AUTO||touchMode) return;try{const p=canvas.requestPointerLock();if(p&&p.catch) p.catch(()=>{});}catch{}}
function pressUse(){if(G.paused||!playing()) return;if(G.act&&!G.act.hold) G.act.fn();}
function togglePhone(){if(!playing()) return;P.phone=!P.phone;$("phone").classList.toggle("open",P.phone);if(P.phone) phoneFill();}
function toggleMute(){sound.mute(!sound.muted);toast(sound.muted?"Sound off":"Sound on");}
function pause(on){
  if(on&&!playing()) return;
  G.paused=on;wheelT=0;$("pause").classList.toggle("hide",!on);
  if(sound.on){try{sound.a[on?"suspend":"resume"]();}catch{}}
  if(on) document.exitPointerLock?.(); else lock();
}
addEventListener("keydown",e=>{
  if((e.code==="Tab"||e.code==="Space")&&playing()&&!G.paused) e.preventDefault();
  if(e.repeat) return;
  keys[e.code]=true;
  if(!playing()) return;
  if(e.code==="Escape"){if(!document.pointerLockElement) pause(!G.paused);return;}
  if(G.paused) return;
  if(e.code==="KeyE") pressUse();
  else if(e.code==="Space"||e.code==="KeyC") toggleSit();
  else if(e.code==="Tab"||e.code==="KeyP") togglePhone();
  else if(e.code==="KeyM") toggleMute();
  else if(/^(Digit|Numpad)[1-3]$/.test(e.code)) answer(+e.code.slice(-1)-1);
});
addEventListener("keyup",e=>{keys[e.code]=false;});
addEventListener("blur",()=>{for(const k in keys) keys[k]=false;wheelT=0;});
document.addEventListener("mousemove",e=>{
  if(G.paused||!playing()) return;
  if(document.pointerLockElement===canvas||drag){P.yaw-=e.movementX*.0023;P.pitch=clamp(P.pitch-e.movementY*.0023,-1.25,1.25);}
});
canvas.addEventListener("mousedown",()=>{
  if(!playing()) return;
  if(touchMode&&!COARSE){touchMode=false;runToggle=false;document.body.classList.remove("touch");$("touch").classList.add("hide");$("tRun").classList.remove("on");}   // a real mouse press on a touch laptop
  if(touchMode) return;
  drag=true;if(!document.pointerLockElement) lock();
});
addEventListener("mouseup",()=>{drag=false;});
// Roll the mouse wheel to walk: away from you goes forward, toward you backs up. Keep rolling to keep walking.
addEventListener("wheel",e=>{
  if(!playing()||G.paused||e.ctrlKey) return;
  e.preventDefault();
  const dy=(e.deltaY||(e.shiftKey?e.deltaX:0))*(e.deltaMode===1?33:e.deltaMode===2?400:1),px=Math.abs(dy);   // Shift turns the wheel sideways in most browsers
  if(px<1) return;
  if(P.phone){$("phone").scrollTop+=dy;return;}   // with the phone out, the wheel reads the phone
  const d=dy<0?1:-1;
  if(d!==wheelDir){wheelDir=d;wheelT=0;}
  wheelT=Math.min(wheelT+clamp(px/100,.12,1)*.45,1.4);
},{passive:false});
document.addEventListener("pointerlockerror",()=>{if(playing()&&!G.paused&&!touchMode) toast("Click the view to look around.");});
document.addEventListener("visibilitychange",()=>{if(document.hidden&&playing()&&!G.paused&&!AUTO) pause(true);});
document.addEventListener("pointerlockchange",()=>{
  if(document.pointerLockElement===canvas){locked=true;return;}
  if(locked&&playing()&&!G.paused) pause(true);
  locked=false;
});
function setTouch(){
  if(touchMode) return;touchMode=true;document.body.classList.add("touch");
  if(playing()) $("touch").classList.remove("hide");
}
if(COARSE) setTouch();
// On a phone browser, go full screen and sideways when the ride starts. The installed app already is.
function goFull(){
  if(!touchMode||window.Capacitor) return;
  try{
    const el=document.documentElement,p=el.requestFullscreen&&el.requestFullscreen({navigationUI:"hide"});
    if(p&&p.then) p.then(()=>{const o=screen.orientation;if(o&&o.lock) o.lock("landscape").catch(()=>{});}).catch(()=>{});
  }catch{}
}
canvas.addEventListener("touchstart",e=>{
  setTouch();e.preventDefault();
  for(const t of e.changedTouches){
    if(t.clientX<innerWidth*.42&&stick.id===null){stick.id=t.identifier;stick.ox=t.clientX;stick.oy=t.clientY;}
    else if(lookId===null){lookId=t.identifier;lx=t.clientX;ly=t.clientY;}
  }
},{passive:false});
canvas.addEventListener("touchmove",e=>{
  e.preventDefault();
  for(const t of e.changedTouches){
    if(t.identifier===stick.id){
      const dx=clamp((t.clientX-stick.ox)/48,-1,1),dy=clamp((t.clientY-stick.oy)/48,-1,1);
      stick.x=dx;stick.y=-dy;$("knob").style.transform=`translate(${dx*30}px,${dy*30}px)`;
    }else if(t.identifier===lookId){
      P.yaw-=(t.clientX-lx)*.0055;P.pitch=clamp(P.pitch-(t.clientY-ly)*.0055,-1.25,1.25);lx=t.clientX;ly=t.clientY;
    }
  }
},{passive:false});
function touchEnd(e){
  for(const t of e.changedTouches){
    if(t.identifier===stick.id){stick.id=null;stick.x=stick.y=0;$("knob").style.transform="";}
    if(t.identifier===lookId) lookId=null;
  }
}
canvas.addEventListener("touchend",touchEnd);canvas.addEventListener("touchcancel",touchEnd);
function tbtn(id,down,up){
  const b=$(id);
  b.addEventListener("touchstart",e=>{e.preventDefault();setTouch();down(b);},{passive:false});
  b.addEventListener("touchend",e=>{e.preventDefault();up&&up(b);},{passive:false});
  b.addEventListener("mousedown",()=>down(b));b.addEventListener("mouseup",()=>up&&up(b));
}
tbtn("tUse",()=>{keys.KeyE=true;pressUse();},()=>{keys.KeyE=false;});
tbtn("tSit",()=>toggleSit());
tbtn("tPhone",()=>togglePhone());
tbtn("tRun",b=>{runToggle=!runToggle;b.classList.toggle("on",runToggle);});
$("resumeBtn").onclick=()=>pause(false);
$("pauseBtn").onclick=()=>pause(true);
$("phClose").onclick=()=>{if(P.phone) togglePhone();};
$("muteBtn").onclick=()=>{toggleMute();$("muteBtn").textContent=sound.muted?"Sound: off":"Sound: on";};
$("quitBtn").onclick=()=>{pause(false);document.exitPointerLock?.();showMenu();};

function movePlayer(dt){
  if(P.stun>0) P.stun-=dt;
  let f=stick.y,s=stick.x;
  if(keys.KeyW||keys.ArrowUp) f+=1;if(keys.KeyS||keys.ArrowDown) f-=1;
  if(keys.KeyD||keys.ArrowRight) s+=1;if(keys.KeyA||keys.ArrowLeft) s-=1;
  if(wheelT>0){wheelT-=dt;f=clamp(f+wheelDir,-1,1);}
  let mag=Math.hypot(f,s);
  if(P.seat){if(mag>.4) stand(); else{P.moving=0;return;}}
  if(mag>1){f/=mag;s/=mag;mag=1;}
  const run=(keys.ShiftLeft||keys.ShiftRight||runToggle)&&f>.2;
  const sp=(P.zone==="plat"?(run?4.7:2.4):(run?3.5:1.9))*(P.stun>0?.35:1);
  const sn=Math.sin(P.yaw),cs=Math.cos(P.yaw);
  const nx=P.x+(-sn*f+cs*s)*sp*dt,nz=P.z+(-cs*f-sn*s)*sp*dt;
  if(canStand(nx,nz)){P.x=nx;P.z=nz;} else if(canStand(nx,P.z)) P.x=nx; else if(canStand(P.x,nz)) P.z=nz;
  // other people take up room
  for(const r of riders){
    if(r.seated||r.zone!==P.zone) continue;
    const dx=P.x-r.p.pos.x,dz=P.z-r.p.pos.z,d=Math.hypot(dx,dz);
    if(d<.42&&d>.001){const k=(.42-d)/d,px=P.x+dx*k,pz=P.z+dz*k;if(canStand(px,pz)){P.x=px;P.z=pz;}}
  }
  P.zone=P.x<1.52&&Math.abs(P.z)<=TRAIN_END&&trainHere()?"train":"plat";
  P.moving=mag>.05?sp*mag:0;
}

// ---------- trouble on the train ----------
const LENS={
  pick:{commuter:"Someone is standing right behind you.",hustler:"Amateur hour. Somebody is fishing your back pocket.",cop:"A hand is working your back pocket. Turn around."},
  spotted:{commuter:"You turn and look straight at him. He shrugs and drifts down the car.",hustler:"You give him the look. He knows the trade and moves on."},
  rage:{commuter:"A man is shouting at nobody. Don't stare. Give him room.",hustler:"A screamer. Bad for business. Give him room.",cop:"Agitated man in your car. Walk up slow and talk. Do not run at him."},
  mug:{commuter:"“Wallet. Now.”",hustler:"“Wallet. Now.”",cop:"“Wallet. Now.” He has no idea who he picked."}
};
const distTo=r=>Math.hypot(r.p.pos.x-P.x,r.p.pos.z-P.z);
function facingP(r){const dx=r.p.pos.x-P.x,dz=r.p.pos.z-P.z,d=Math.hypot(dx,dz)||1,f=fwd();return (dx*f.x+dz*f.z)/d;}
function actorIn(){
  const side=P.z>0?-1:1;
  let z=clamp(P.z+side*13,-TRAIN_END+1.2,TRAIN_END-1.2);
  if(Math.abs(z-P.z)<8) z=clamp(P.z-side*13,-TRAIN_END+1.2,TRAIN_END-1.2);
  const r=person(pick(cast.names),train.group,0,z,z>P.z?Math.PI:0,{kind:"actor"});
  r.p.rest="idle";r.p.play("idle",0);return r;
}
function steer(ev,r,x,z,speed,every=.35){
  ev.re=(ev.re||0)-ev.dt;if(ev.re>0) return;ev.re=every;
  z=clamp(z,-TRAIN_END+.6,TRAIN_END-.6);const lim=Math.max(.2,hw(z)-.12);
  r.p.go([[clamp(x,-lim,lim),z]],speed);
}
function retire(r){
  if(!r||!riders.includes(r)) return;
  r.kind="rider";r.asked=true;r.p.rest="idle";
  const away=r.p.pos.z>=P.z?1:-1;
  r.p.go([[0,clamp(r.p.pos.z+away*(6+R()*4),-TRAIN_END+1,TRAIN_END-1)]],1.3);
}
function endEvent(){
  const ev=G.ev;if(!ev) return;
  if(ev.type==="mug"&&G.choice) closeAsk();
  if(ev.a&&ev.a.kind==="actor") retire(ev.a);
  G.ev=null;
}
function steal(){
  const n=Math.min(S.cash,10+((R()*16)|0));let msg;
  if(n>0){msg=`Your pocket feels light. $${n} is gone.`;give({cash:-n},true);}
  else if(S.items.size){const it=[...S.items][0];S.items.delete(it);msg=`Your bag is open. The ${it} is gone.`;}
  else msg="A hand was in your pocket. There was nothing to take.";
  sound.bad();toast(msg,"bad");if(G.role==="cop") give({rep:-1});hudStats();
}
const carSpan=z=>{const c=clamp(Math.round(z/CAR.PITCH),-1,1)*CAR.PITCH;return [c-CAR.HL+.8,c+CAR.HL-.8];};
const EV={
  pick:{
    start(ev){
      ev.a=actorIn();ev.lift=0;ev.seen=0;ev.sat=0;ev.st="work";
      if(G.role==="cop"){
        const mine=playerCar(),v=riders.filter(r=>r.zone==="train"&&r.kind==="rider"&&!r.seated&&r.car===mine&&r.slot);
        if(v.length&&R()<.65){
          ev.v=pick(v);ev.st="tovictim";
          const q=ev.v.p.pos,tz=q.z+(ev.a.p.pos.z>q.z?.55:-.55);
          ev.a.p.go([[0,tz],[q.x*.72,tz]],1.3,()=>{ev.st="act";ev.actT=0;ev.a.p.rest="look";ev.a.p.play("look");});
        }
      }
    },
    update(ev,dt){
      const a=ev.a,p=a.p,d=distTo(a);
      if(ev.st==="tovictim") return;
      if(ev.st==="act"){
        ev.actT+=dt;p.face(ev.v.p.pos.x,ev.v.p.pos.z,dt);
        if(ev.actT>7){ev.st="flee";ev.fleeT=0;toast("“My wallet!” A rider is patting her pockets.");retire(a);a.kind="actor";}
        return;
      }
      if(ev.st==="flee"){ev.fleeT+=dt;if(ev.fleeT>6){toast("He is gone into the next car. You missed it.","bad");give({rep:-1});a.kind="rider";G.ev=null;}return;}
      if(ev.st==="made"){ev.madeT-=dt;p.face(P.x,P.z,dt);if(ev.madeT<=0){toast("He walks off while you think about it.");endEvent();}return;}
      // working on the player
      if(P.seat){ev.sat+=dt;if(ev.sat>5){endEvent();return;}}
      const f=fwd(),tx=P.x-f.x*.8,tz=P.z-f.z*.8;
      if(Math.hypot(p.pos.x-tx,p.pos.z-tz)>.22) steer(ev,a,tx,tz,d>2.5?1.6:1.15); else if(!p.moving) p.face(P.x,P.z,dt);
      const behind=d<1.12&&facingP(a)<-.2&&!P.seat;
      ev.lift=behind?ev.lift+dt*(P.phone?2:1):Math.max(0,ev.lift-dt*.6);
      ev.seen=d<2.4&&facingP(a)>.8?ev.seen+dt:Math.max(0,ev.seen-dt*2);
      if(ev.lift>.9&&!ev.hinted){ev.hinted=true;sense(LENS.pick[G.role]);}
      if(ev.seen>.6&&(ev.lift>.25||d<1.5)){
        if(G.role==="cop"){ev.st="made";ev.madeT=5;p.stop();sense("You caught his hand in your pocket. Collar him.",5);}
        else{toast(LENS.spotted[G.role],"good");give({rep:1});endEvent();}
        return;
      }
      if(ev.lift>=3.2){steal();endEvent();return;}
      if(ev.t>24||G.T-G.t<3.5) endEvent();
    },
    act(ev,see){
      if(G.role!=="cop"||!["act","flee","made"].includes(ev.st)) return null;
      const q=ev.a.p.pos;if(see(q.x,q.z,2.0,.3)<0) return null;
      return {id:"collar",label:"Collar him",fn:()=>{
        ev.a.p.then=null;ev.a.p.rest="idle";ev.a.p.stop();ev.a.kind="rider";ev.a.asked=true;G.ev=null;
        toast("You saw it. Cuffs on. He gets off with you at the next stop.","good");give({rep:2});
      }};
    }
  },
  rage:{
    start(ev){ev.a=actorIn();ev.aggro=0;ev.stare=0;ev.next=3;ev.st="enter";sense(LENS.rage[G.role],7);},
    update(ev,dt){
      const a=ev.a,p=a.p,d=distTo(a),[z0,z1]=carSpan(p.pos.z),same=P.z>z0-1.2&&P.z<z1+1.2;
      if(ev.st==="enter"){
        const tz=P.z+Math.sign(p.pos.z-P.z||1)*5.5;
        if(d<5.8||Math.abs(p.pos.z-tz)<.5){ev.st="rant";p.rest="angry";p.stop();}
        else steer(ev,a,0,tz,1.4,.6);
        return;
      }
      if(ev.st==="rant"){
        ev.next-=dt;
        if(ev.next<=0&&!p.moving){ev.next=5+R()*3;if(d>3.8&&same) p.go([[(R()-.5)*.6,clamp(p.pos.z+Math.sign(P.z-p.pos.z)*2.2,z0,z1)]],1.1);}
        ev.stare=facingP(a)>.93&&d<8?ev.stare+dt:0;
        let up=0;if(d<3.2) up+=.22;if(ev.stare>1.2&&G.role!=="cop") up+=.3;if(P.moving>3&&d<4.5) up+=1.6;
        ev.aggro=clamp(ev.aggro+(up||-.1)*dt,0,1);
        if(ev.aggro>.45&&!ev.warn){ev.warn=true;sense("He is looking right at you now.",4);}
        if(ev.aggro>=1){ev.st="charge";ev.ct=0;sound.bad();}
        return;
      }
      if(ev.st==="charge"){
        ev.ct+=dt;steer(ev,a,P.x,clamp(P.z,z0,z1),3.3,.2);
        if(d<.9){hurt(28,"He swings. You take it on the jaw.");ev.hit=true;endEvent();}
        else if(ev.ct>4.5){ev.st="rant";ev.aggro=.3;ev.warn=false;p.rest="angry";p.stop();toast("He loses interest and goes back to shouting.");}
      }
    },
    act(ev,see){
      if(G.role!=="cop"||ev.st!=="rant") return null;
      const q=ev.a.p.pos;if(see(q.x,q.z,2.4,.5)<0) return null;
      return {id:"calm",label:"Talk him down",hold:2.5,fn:()=>{toast("You keep your voice low. He sits down, breathing hard.","good");give({rep:2});ev.hit=true;endEvent();}};
    }
  },
  mug:{
    start(ev){ev.a=actorIn();ev.st="come";},
    update(ev,dt){
      const a=ev.a,p=a.p,d=distTo(a);
      const done=()=>{endEvent();};
      if(ev.st==="come"){
        if(G.T-G.t<6){done();return;}
        if(d<1.5){
          p.stop();ev.st="demand";sound.bad();
          const n=Math.min(S.cash,40),opts=[`Hand over the cash ($${n})`,"Run for the next car"];
          if(G.role==="cop") opts.push("“Police. Don't move.”"); else if(G.role==="hustler"&&S.rep>=2) opts.push("“You know who I work for?”");
          ask(LENS.mug[G.role],opts,i=>{
            if(i===0){
              if(n>0){give({cash:-n},true);toast(`He takes $${n} and backs away.`,"bad");}else hurt(10,"“Nothing?” He shoves you into the pole.");
              done();
            }else if(i===1){ev.st="chase";ev.ct=0;sense("Run. Get to the next car.",4);}
            else if(G.role==="cop"){toast("He freezes. You cuff him to the pole until the next stop.","good");give({rep:2});a.asked=true;done();}
            else{toast("He looks at you again and thinks better of it.","good");give({rep:1});done();}
          },6,()=>{hurt(30,"Too slow. He hits you and takes what he finds.");const k=Math.min(S.cash,25);if(k) give({cash:-k},true);done();});
        }else steer(ev,a,P.x,P.z,1.7,.3);
        return;
      }
      if(ev.st==="demand"){p.face(P.x,P.z,dt);if(d>3.2&&G.choice) answer(1);return;}
      if(ev.st==="chase"){
        ev.ct+=dt;if(ev.ct>.6) steer(ev,a,P.x,P.z,3.4,.2);
        if(d<.95&&ev.ct>.6){hurt(30,"He catches your jacket and swings.");const k=Math.min(S.cash,25);if(k){give({cash:-k},true);toast(`He takes $${k}.`,"bad");}done();}
        else if(ev.ct>5.5||d>9){toast("You lose him between the cars.","good");give({rep:1});done();}
      }
    }
  },
  show:{
    start(ev){ev.a=actorIn();ev.st="come";ev.d=0;ev.beat=0;const tz=doorOf(P.z+Math.sign(ev.a.p.pos.z-P.z||1)*3.6).z;
      ev.a.p.go([[0,tz]],1.5,()=>{ev.st="dance";ev.a.p.rest="dance";ev.a.p.play("dance");toast("“Showtime, ladies and gentlemen!”");});},
    update(ev,dt){
      if(ev.st!=="dance") return;
      ev.d+=dt;ev.beat-=dt;
      if(ev.beat<=0){ev.beat=.47;sound.tone(ev.k++%4===2?147:98,.13,.22,"sine");sound.click(.25);}
      if(ev.d>13){
        const more=G.T-G.t>16&&R()<.5;endEvent();
        if(more) G.ev={type:"pick",t:-1.5,on:false,k:0};
      }
    },
    act(ev,see){
      if(ev.st!=="dance"||ev.tipped) return null;
      const q=ev.a.p.pos;if(see(q.x,q.z,2.4,.3)<0) return null;
      return {id:"tip",label:"Tip $1",fn:()=>{if(S.cash<1){toast("You're broke.");return;}ev.tipped=true;toast("He nods without missing a beat.");give({cash:-1,rep:1});}};
    }
  }
};
function planEvent(){
  G.ev=null;
  const force=Q.get("ev");
  if(force&&EV[force]){G.ev={type:force,t:-2,on:false,k:0};return;}
  if(G.T<19||G.stop<1) return;
  if(G.calm>0){G.calm--;return;}
  const i=G.stop+1,c=CRIME[i];
  if(R()>.4+.5*danger(i)) return;
  const w={pick:5+c[0],rage:5+c[1]+c[3],mug:G.stop>=6?2+c[2]*4:0,show:7};
  let tot=0;for(const k in w) tot+=w[k];
  let x=R()*tot,type="show";
  for(const k in w){x-=w[k];if(x<=0){type=k;break;}}
  G.ev={type,t:-(3+R()*3),on:false,k:0};
  G.calm=R()<.45?1:0;
}
function updateEvent(dt){
  const ev=G.ev;if(!ev||G.phase!=="ride") return;
  ev.t+=dt;ev.dt=dt;
  if(!ev.on){
    if(ev.t<0) return;
    if(P.zone!=="train"){G.ev=null;return;}
    ev.on=true;EV[ev.type].start(ev);return;
  }
  EV[ev.type].update(ev,dt);
}
function witness(o){
  const dx=P.x-o.p.pos.x,dz=P.z-o.p.pos.z,d=Math.hypot(dx,dz);
  if(o.p.clip==="phone"||o.p.moving) return false;
  if(o.seated) return o.aware&&d<1.7;
  if(d>5) return false;
  const y=o.p.root.rotation.y;return (Math.sin(y)*dx+Math.cos(y)*dz)/d>.6;
}
function lift(r){
  r.lifted=true;
  const cop=riders.find(o=>o.plain&&o.zone==="train"&&distTo(o)<9);
  const seen=riders.some(o=>o!==r&&o.zone==="train"&&o.kind==="rider"&&witness(o));
  if(cop){toast("Plainclothes. He watched the whole thing.","bad");give({heat:2,rep:-1});}
  else if(seen){toast("“Hey!” Somebody saw your hand.","bad");give({heat:1});}
  else{toast("Clean lift. Nobody looked up.","good");give({cash:12+((R()*27)|0),rep:1});}
}
function question(r){r.asked=true;toast("He did nothing. Someone is filming you now.","bad");give({heat:1,rep:-1});}

// What the E key does right now.
function resolveAct(){
  let act=null;const f=fwd();
  const see=(x,z,maxD,minDot=.25)=>{const dx=x-P.x,dz=z-P.z,d=Math.hypot(dx,dz);return d<maxD&&(d<.55||(dx*f.x+dz*f.z)/d>minDot)?d:-1;};
  const J=G.mis;
  if(P.zone==="plat"&&platHere()){
    if(J&&J.st==="open"&&(J.npc||J.m.type!=="catch")){
      const tx=J.npc?J.npc.p.pos.x:J.x,tz=J.npc?J.npc.p.pos.z:J.z;
      if(see(tx,tz,J.m.type==="catch"?1.7:2.1,0)>=0) act={id:"job",label:jobVerb(J.m),fn:()=>doMission(J)};
    }
    if(!act&&!(J&&J.st==="open"&&J.m.type==="buy")&&see(4.6,14.2,2.0,0)>=0) act={id:"coffee",label:"Coffee · $3",fn:buyCoffee};
    if(!act&&!window.Capacitor&&G.stop<LAST&&Math.hypot(P.x-5.25,P.z+26.3)<2.1) act={id:"street",label:"Go up to the street",hold:.7,fn:goUp};
  }
  if(!act&&P.zone==="train"&&G.ev&&G.ev.on&&EV[G.ev.type].act) act=EV[G.ev.type].act(G.ev,see);
  if(!act&&P.zone==="train"&&!P.seat&&G.role!=="commuter"&&(G.phase==="ride"||G.phase==="dwell")){
    let best=null,bd=9;
    for(const r of riders){
      if(r.zone!=="train"||r.kind!=="rider"||r.seated||r.p.moving) continue;
      const d=see(r.p.pos.x,r.p.pos.z,G.role==="cop"?1.5:1.2,G.role==="cop"?.8:.3);if(d<0||d>bd) continue;
      if(G.role==="hustler"){
        if(r.lifted) continue;
        const y=r.p.root.rotation.y;if(Math.sin(y)*(P.x-r.p.pos.x)+Math.cos(y)*(P.z-r.p.pos.z)>.15) continue;
      }else if(r.asked) continue;
      best=r;bd=d;
    }
    if(best) act=G.role==="hustler"?{id:"lift"+best.id,label:"Lift the wallet",hold:2.2,fn:()=>lift(best)}:{id:"q"+best.id,label:"Stop and question",fn:()=>question(best)};
  }
  G.act=act;G.seatHint=nearSeat();
}

// ---------- the ride ----------
function setupHop(i){
  const last=i>=LAST;
  G.T=last?30:hopT(i);G.D=last?600:hopD(i);G.dist=0;
  world.setHop(last?[["el",-1e5,1e5]]:hopSegs(i,G.D),G.D);
  world.stationH=0;
  if(G.skinned!==i){world.skinStation(STOPS[i],i,headline());G.skinned=i;}
}
function distAt(t,T,D){
  const a=5.5,b=7,v=D/(T-(a+b)/2);
  if(t<=0) return 0;if(t>=T) return D;
  if(t<a) return v*t*t/(2*a);
  if(t>T-b){const r=T-t;return D-v*r*r/(2*b);}
  return v*a/2+v*(t-a);
}
function depart(){
  finishTransit();
  if(G.mis&&G.mis.st!=="done") S.done.push(G.mis.k);
  if(G.choice) closeAsk();
  G.mis=null;G.phase="ride";G.t=0;G.swapped=false;G.said=false;
  const nx=STOPS[G.stop+1];
  sound.say(G.first?`This is a Coney Island bound N train. The next stop is ${speak(nx.name)}.`:`The next stop is ${speak(nx.name)}.`);
  G.first=false;
  planEvent();
  const k=jobAt(G.stop+1);
  if(k>=0){const m=MISSIONS[k];after(2.5,()=>{sound.buzz();toast(`Message · ${m.title}: ${m.text}`);});}
  hudStop();
}
function arrive(){
  if(G.ev&&G.ev.on&&G.ev.type==="rage"&&!G.ev.hit&&G.role!=="cop"){toast("You kept your cool. He never touched you.","good");give({rep:1});}
  endEvent();
  G.stop++;G.speed=0;
  if(!G.swapped){clearPlat();world.skinStation(STOPS[G.stop],G.stop,headline());G.skinned=G.stop;G.misNext=spawnPlat(G.stop);}
  setupHop(G.stop);
  G.mis=G.misNext;G.misNext=null;
  if(G.stop-G.heatStop>=3&&S.heat>0){S.heat--;G.heatStop=G.stop;hudStats();}
  for(const r of riders.filter(r=>r.plain&&r.zone==="train")) if(R()<.4) r.plain=false;
  save();
  G.phase="opening";G.ot=-.6;G.dwell=G.mis?46:15;
  hudStop();
  if(G.mis&&G.mis.m.type!=="catch"){const m=G.mis.m;toast(`${m.title}: ${m.text}`);}
}
function missed(){
  G.phase="missed";G.mt=0;S.late++;finishTransit();
  toast("The doors close without you. The next N is right behind.","bad");
}
function nudge(){if(P.x>1.2&&P.x<1.9&&Math.abs(P.z)<TRAIN_END) P.x=P.x<1.55?1.18:1.92;}
function phases(dt){
  if(G.phase==="menu"){P.yaw+=dt*.04;return;}
  if(G.phase==="opening"){
    G.ot+=dt;train.setDoors(clamp(G.ot/1.2,0,1));
    if(G.ot>=1.2){
      G.phase="dwell";turnover();
      if(G.mis&&G.mis.st==="open"&&G.mis.m.type==="catch"&&!G.mis.npc) startRunner(G.mis);
      if(G.stop===LAST){G.dwell=1e9;after(3,win);}
    }
  }else if(G.phase==="dwell"){
    G.dwell-=dt;
    if(G.dwell<=0){G.phase="closing";G.ct=0;sound.chime();sound.say("Stand clear of the closing doors, please.");}
  }else if(G.phase==="closing"){
    G.ct+=dt;
    if(G.ct>2.4){
      const k=clamp(1-(G.ct-2.4)/1.3,0,1);train.setDoors(k);if(k<.9) nudge();
      if(k===0){P.zone=P.x<1.52&&Math.abs(P.z)<=TRAIN_END?"train":"plat";if(P.zone==="train") depart(); else missed();}
    }
  }else if(G.phase==="ride"){
    G.t+=dt;const d=distAt(G.t,G.T,G.D);G.speed=(d-G.dist)/Math.max(dt,1e-4);G.dist=d;
    if(!G.swapped&&G.dist>Math.min(130,G.D*.45)){
      G.swapped=true;clearPlat();
      world.skinStation(STOPS[G.stop+1],G.stop+1,headline());G.skinned=G.stop+1;world.stationH=G.D;
      G.misNext=spawnPlat(G.stop+1);
    }
    if(!G.said&&G.T-G.t<7){G.said=true;sound.say(`This is ${speak(STOPS[G.stop+1].name)}.`);sound.brake();}
    if(G.t>=G.T) arrive();
  }else if(G.phase==="missed"){
    G.mt+=dt;const t=G.mt;
    if(t<12){train.group.position.z=-.85*t*t;G.tspeed=1.7*t;}
    else if(t<21){if(train.group.position.z>-3000){train.group.position.z=-4000;fillTrain(G.stop);}G.tspeed=0;}
    else if(t<30){const u=(t-21)/9;train.group.position.z=120*(1-u)*(1-u);G.tspeed=26*(1-u);}
    else{train.group.position.z=0;G.tspeed=0;G.phase="opening";G.ot=0;G.dwell=18;}
  }
}
function win(){
  if(G.over||!playing()) return;
  G.phase="end";const [t,x]=ending(G.role,S);
  checkpoint(null);
  sound.good();showEnd(t,x,false);
}
function lose(why){
  if(G.over||!playing()) return;
  G.over=true;G.phase="over";closeAsk();
  const at=STOPS[Math.min(G.stop+(G.dist>G.D/2?1:0),LAST)].name,[t,x]=gameOver(G.role,why,at);
  showEnd(t,x,true);
}
function showEnd(title,text,lost){
  document.exitPointerLock?.();
  $("endTitle").textContent=title;$("endText").textContent=text;
  const rows=[["STOPS",`${G.stop-G.start} of ${LAST-G.start}`],["CASH","$"+S.cash],[ROLES[G.role].stat,S.rep],["JOBS",S.jobs||0]];
  $("endStats").innerHTML=rows.map(([a,b])=>`<div>${a}<b>${b}</b></div>`).join("");
  const sv=lost?loadSave():null;
  $("retryBtn").textContent=sv?`Try again from ${STOPS[sv.stop].name}`:"Ride it again";
  $("retryBtn").onclick=()=>{sound.start();if(sv){sv.S.health=Math.max(sv.S.health,45);sv.S.heat=Math.min(sv.S.heat,3);newGame(sv.role,sv.stop,sv);}else newGame(G.role,G.start);};
  $("end").classList.remove("hide");$("phone").classList.remove("open");P.phone=false;
}
// Cash and time count from one stop to the next. Lose, or close the page between stops, and both go back to the last stop.
function checkpoint(ride){
  const at=rideMinutes(G.stop),earned=S.cash-from.cash,w=saved.update(w=>{w.cash+=earned;w.minutes=Math.max(w.minutes,at);w.ride=ride;});
  S.cash=w.cash;from={cash:w.cash,minutes:w.minutes,stop:G.stop,late:S.late};
}
function save(){const {cash,...rest}=S;checkpoint({role:G.role,stop:G.stop,start:G.start,S:{...rest,items:[...S.items]}});}
function loadSave(){const w=saved.read(),r=w.ride;return r&&ROLES[r.role]&&r.stop<LAST?{...r,S:{...r.S,cash:w.cash}}:null;}
// The browser can bring this page back from memory with an old wallet. Start from the save instead.
addEventListener("pageshow",e=>{if(e.persisted) location.reload();});

function newGame(role,stop,sv){
  timers.length=0;
  Object.assign(G,{role,start:sv?sv.start:stop,stop,over:false,ev:null,calm:1,first:true,paused:false,mis:null,misNext:null,heatStop:stop,act:null,skinned:-1,speed:0,tspeed:0});
  closeAsk();
  S=sv?{...sv.S,items:new Set(sv.S.items),done:sv.S.done.slice()}:{health:100,cash:ROLES[role].cash,heat:0,rep:0,items:new Set(),done:[],late:0,jobs:0};
  const w=saved.read();
  if(!sv) S.cash=Math.max(w.cash,S.cash);   // your own money, or the rider's pocket money if that is more
  from={cash:w.cash,minutes:sv?w.minutes:nextEvening(w.minutes,EVENING+stop/LAST*LINE_MIN),stop,late:S.late};
  const lateFloat=!sv&&role==="commuter"&&srcStop("cash float")>=0&&srcStop("cash float")<stop;
  if(lateFloat) S.items.add("cash float");
  for(const r of riders.slice()) drop(r);
  clearPlat();
  for(const c of train.cars) for(const s of [...c.seats,...c.stands]) s.taken=null;
  Object.assign(P,{x:0,z:1.4,yaw:-1.15,pitch:-.02,seat:null,zone:"train",phone:false,stun:0,shake:0});
  train.group.position.z=0;train.setDoors(0);
  setupHop(stop);fillTrain(stop);G.mis=spawnPlat(stop);
  for(const id of ["menu","end","pause"]) $(id).classList.add("hide");
  $("hud").classList.remove("hide");$("phone").classList.remove("open");
  if(touchMode) $("touch").classList.remove("hide");
  $("repLabel").textContent=ROLES[role].stat;
  $("sense").classList.add("hide");$("dialog").classList.add("hide");$("toasts").replaceChildren();
  G.phase="opening";G.ot=-1.4;G.dwell=G.mis?46:22;
  hudStats();hudStop();
  if(!sv) say(`${ROLES[role].name} · ${ROLES[role].title}`,ROLES[role].intro,11);
  else toast(`Back on at ${STOPS[stop].name}.`);
  if(lateFloat) after(9,()=>toast("Tonight's cash float is already in your bag. Do not lose it."));
  if(touchMode&&innerHeight>innerWidth) after(3,()=>toast("Turn your phone sideways for a wider view."));
  if(G.mis&&G.mis.m.type!=="catch") after(sv?1:8,()=>{if(G.mis&&G.mis.st==="open") toast(`${G.mis.m.title}: ${G.mis.m.text}`);});
  save();lock();
}
function showMenu(){
  G.phase="menu";G.paused=false;timers.length=0;
  [...$("roles").children].forEach((b,i)=>b.setAttribute("aria-pressed",Object.keys(ROLES)[i]===G.role));   // the lit card is the rider Start will launch
  for(const id of ["hud","touch","end","pause"]) $(id).classList.add("hide");
  $("phone").classList.remove("open");
  const sv=loadSave(),c=$("contBtn");
  c.classList.toggle("hide",!sv);
  if(sv){c.textContent=`Keep riding: ${ROLES[sv.role].name} at ${STOPS[sv.stop].name}`;c.onclick=()=>{sound.start();goFull();newGame(sv.role,sv.stop,sv);};}
  $("menu").classList.remove("hide");
}
function buildMenu(){
  const box=$("roles");
  for(const k in ROLES){
    const r=ROLES[k],b=document.createElement("button");b.className="role";b.setAttribute("aria-pressed",k===G.role);
    b.innerHTML=`<i></i><div><b>${r.name}<span>${r.title}</span></b><p>${r.pitch} ${r.intro}</p></div>`;
    b.onclick=()=>{G.role=k;[...box.children].forEach(c=>c.setAttribute("aria-pressed",c===b));};
    box.append(b);
  }
  const sel=$("boardAt");
  for(const i of [0,6,11,15,18]){const o=document.createElement("option");o.value=i;o.textContent=`${STOPS[i].name} · ${i?LAST-i+" stops to go":"the whole line, 27 stops"}`;sel.append(o);}
  $("startBtn").onclick=()=>{sound.start();goFull();newGame(G.role,+sel.value);};
  if(window.Capacitor){$("classicLink").remove();$("cityLink").remove();}
  $("againBtn").onclick=showMenu;
  const line=$("line");for(let i=0;i<STOPS.length;i++) line.append(document.createElement("i"));
}

// ---------- per frame ----------
function env(dt){
  G.night=Math.round(nightAt(rideMinutes())*40)/40;
  const info=world.update(G.dist,G.night);
  platRoot.position.z=world.station.position.z;
  G.out+=((info.outside?1:0)-G.out)*Math.min(1,dt*2.5);
  const o=G.out;
  fogC.setRGB(.004,.004,.005).lerp(world.fogColor,o);
  scene.fog.color.copy(fogC);scene.background.copy(fogC);
  scene.fog.near=lerp(14,70,o);scene.fog.far=lerp(150,640,o);
  for(const m of world.sky) m.visible=o>.03;
  sun.intensity=o*world.outLight*1.7;sun.color.copy(warm).lerp(moon,G.night);
  hemi.intensity=lerp(.3,.36+.3*world.outLight,o);
  const lz=clamp(P.z-train.group.position.z,-TRAIN_END+4,TRAIN_END-4);
  carLights[0].position.set(0,1.9,lz-3.4);carLights[1].position.set(0,1.9,lz+3.4);
  const sk=world.stationKind==="sub";
  statLight.position.set(3.7,2.8,clamp(P.z-platRoot.position.z,-PLAT.HZ+5,PLAT.HZ-5));
  statLight.intensity=world.stationNear?(sk?44:30):0;statLight.color.setHex(sk?0xfff0d2:0xeaf2ff);
  const sp=G.phase==="ride"?G.speed:G.phase==="missed"?G.tspeed*.5:0;
  sound.ride(sp,!info.outside,dt);
}
function people(dt){
  const f=fwd();G.tick++;
  for(const r of riders){
    const p=r.p,root=p.root;
    const dx=root.position.x-P.x,dz=root.position.z+(r.zone==="plat"?platRoot.position.z:train.group.position.z)-P.z,d=Math.hypot(dx,dz);
    const vis=d<75&&(d<2.5||(dx*f.x+dz*f.z)/d>-.3);
    root.visible=vis;
    if(r.climb&&r.zone==="plat") root.position.y=root.position.x>4.4?clamp((-26.6-root.position.z)/.36,0,11)*.3:0;
    if(!vis&&!p.moving) continue;
    if(d>18&&!p.moving){if((G.tick+r.id)%3) continue;p.update(dt*3);}
    else p.update(dt);
  }
  for(const m of marks){m.rotation.y+=dt*2;m.position.y=m.userData.y+Math.sin(G.time*3)*.05;}
}
function cam(dt){
  P.eye+=((P.seat?1.2:1.62)-P.eye)*Math.min(1,dt*7);
  if(P.moving>0) P.bob+=dt*P.moving*3.2;
  const bob=P.moving>0?Math.sin(P.bob*2)*.02:0,t=G.time;
  const sp=G.phase==="ride"&&P.zone==="train"?Math.min(1,G.speed/22):0;
  P.shake=Math.max(0,P.shake-dt);const sh=P.shake*P.shake*.45;
  camera.position.set(P.x+sp*(Math.sin(t*1.9)*.006+Math.sin(t*7.3)*.0025),P.eye+bob+sp*Math.sin(t*11.7)*.0035,P.z);
  camera.rotation.set(P.pitch+(R()-.5)*sh,P.yaw+(R()-.5)*sh,sp*Math.sin(t*1.3)*.006+(R()-.5)*sh);
}
const shown={};
function set(id,txt){if(shown[id]===txt) return;shown[id]=txt;const e=$(id);e.textContent=txt;e.classList.toggle("hide",!txt&&id!=="doors");}
const mmss=s=>`0:${String(Math.max(0,Math.ceil(s))).padStart(2,"0")}`;
let promptKey="";
function hud(dt){
  let d="";
  if(G.phase==="dwell"&&G.stop<LAST) d=`Doors close in ${mmss(G.dwell)}`;
  else if(G.phase==="closing") d="Stand clear of the closing doors";
  else if(G.phase==="missed") d=G.mt<21?`Next N train in ${mmss(21-G.mt)}`:"Train arriving";
  set("doors",d);
  if(senseT>0){senseT-=dt;if(senseT<=0) $("sense").classList.add("hide");}
  if(dialogT>0){dialogT-=dt;if(dialogT<=0) $("dialog").classList.add("hide");}
  const c=G.choice;
  if(c&&c.T){
    c.t-=dt;const e=$("choiceTm");if(e) e.style.width=clamp(c.t/c.T,0,1)*100+"%";
    if(c.t<=0){closeAsk();c.onTimeout&&c.onTimeout();}
  }
  const a=G.act,pe=$("prompt");
  let key="",kn="",label="";
  if(a){kn=touchMode?"USE":"E";label=(a.hold?"Hold: ":"")+a.label;}
  else if(P.seat){kn=touchMode?"SIT":"Space";label="Stand up";}
  else if(G.seatHint){kn=touchMode?"SIT":"Space";label="Sit";}
  key=kn+label;
  if(key!==promptKey){
    promptKey=key;pe.classList.toggle("hide",!key);
    if(key){const k=document.createElement("span");k.className="k";k.textContent=kn;const u=document.createElement("u");u.id="holdBar";pe.replaceChildren(k,label,u);}
  }
  if(a&&a.hold){const u=$("holdBar");if(u) u.style.width=clamp(G.holdT/a.hold,0,1)*100+"%";}
  hudClock();
}
function update(dt){
  G.time+=dt;
  for(let i=timers.length-1;i>=0;i--){const t=timers[i];t.s-=dt;if(t.s<=0){timers.splice(i,1);t.fn();}}
  phases(dt);
  if(playing()){
    movePlayer(dt);updateEvent(dt);
    const J=G.mis;
    if(J&&J.st==="asking"&&Math.hypot(J.x-P.x,J.z-P.z)>4.5){closeAsk();J.st="open";}
    resolveAct();
    const a=G.act;
    if(a&&a.hold&&keys.KeyE){
      if(G.holdId!==a.id){G.holdId=a.id;G.holdT=0;}
      G.holdT+=dt;if(G.holdT>=a.hold){G.holdT=0;keys.KeyE=false;a.fn();}
    }else G.holdT=0;
  }
  people(dt);env(dt);cam(dt);
  if(playing()) hud(dt);
}
let last=performance.now(),fAcc=0,fN=0,fps=60,low=0,high=0;
function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(.05,(now-last)/1000);last=now;
  fAcc+=dt;fN++;
  if(fAcc>=1){
    fps=fN/fAcc;fAcc=0;fN=0;
    if(fps<28){low++;high=0;}else if(fps>50){high++;low=0;}else{low=0;high=0;}
    if(low>=2&&pr>.55){pr=Math.max(.55,pr-.15);resize();low=0;}
    else if(high>=4&&pr<PR_MAX-.01){pr=Math.min(PR_MAX,pr+.1);resize();high=0;}
  }
  if(!G.paused&&G.phase!=="load") update(dt);
  renderer.render(scene,camera);
}

// ---------- boot ----------
window.__game={G,P,riders,world,train,renderer,camera,sound,get S(){return S;},
  tp(x,z,yaw,pitch=0){if(P.seat) stand();P.x=x;P.z=z;P.yaw=yaw;P.pitch=pitch;P.zone=x<1.52?"train":"plat";},
  skip(){if(G.phase==="ride") G.t=G.T-.3; else if(G.phase==="dwell") G.dwell=.05;},
  event(type){G.ev={type,t:-.5,on:false,k:0};},
  start:newGame,
  stat(){return {phase:G.phase,stop:G.stop,fps:Math.round(fps),pr,riders:riders.length,calls:renderer.info.render.calls,tris:renderer.info.render.triangles,x:+P.x.toFixed(2),z:+P.z.toFixed(2),ev:G.ev&&G.ev.type+":"+(G.ev.st||"wait"),S:{...S,items:[...S.items]}};}};
(async()=>{
  try{
    cast=await loadCast(v=>{$("loadbar").style.width=Math.round(v*100)+"%";});
  }catch(e){
    $("loadmsg").textContent="The train did not load. Refresh the page to try again.";console.error(e);return;
  }
  buildMenu();
  setupHop(0);fillTrain(0);G.mis=spawnPlat(0);train.setDoors(1);
  G.phase="menu";
  requestAnimationFrame(frame);
  $("loading").classList.add("hide");
  if(AUTO) newGame(ROLES[Q.get("role")]?Q.get("role"):"commuter",clamp(+Q.get("stop")||0,0,LAST-1));
  else showMenu();
})();
