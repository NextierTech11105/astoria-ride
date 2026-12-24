"use strict";
// The crime layer: take any car, drive it, draw heat, lose the police, run jobs for cash.
const G={cash:0,heat:0,calm:0,seen:0,cops:[],officers:[],job:null,car:null,busted:false,held:0,spawn:0,shake:0,tried:0};
try{ G.cash=Math.max(0,Number(localStorage.getItem("astoria-ride:cash"))||0); }catch(error){ console.warn("Cash won't be saved",error); }
const stars=()=>Math.min(5,Math.ceil(G.heat-.001));
function earn(n){ G.cash=Math.max(0,Math.round(G.cash+n)); try{ localStorage.setItem("astoria-ride:cash",String(G.cash)); }catch(error){ console.warn(error); } }
function crime(n){ const was=stars(); G.heat=Math.min(5,G.heat+n); G.calm=0; if(stars()>was && stars()===1) toast("The police are on to you"); }

function parkedCars(x,z,reach,run){
  const seen=new Set();
  for(const dx of [-reach,reach]) for(const dz of [-reach,reach]) for(const p of world.at("prop",x+dx,z+dz)) if(p.kind==="car" && !p.taken && !seen.has(p)){ seen.add(p); run(p); }
}
// Each car is two discs, nose and tail. Returns how far c must move to clear a car standing at x,z facing a.
function clearOf(c,x,z,a){
  let px=0, pz=0;
  for(const i of [-1.3,1.3]) for(const j of [-1.3,1.3]){
    const dx=c.x+Math.sin(c.a)*i+px-x-Math.sin(a)*j, dz=c.z-Math.cos(c.a)*i+pz-z+Math.cos(a)*j, d=Math.hypot(dx,dz);
    if(d<1.92 && d>1e-4){ px+=dx/d*(1.92-d); pz+=dz/d*(1.92-d); }
  }
  return [px,pz];
}
// Keeps someone on foot from walking through a car.
function aroundCars(){
  const push=(x,z,a)=>{
    const dx=P.x-x, dz=P.z-z, f=dx*Math.sin(a)-dz*Math.cos(a), s=dx*Math.cos(a)+dz*Math.sin(a), overF=2.7-Math.abs(f), overS=1.27-Math.abs(s);
    if(overF<=0 || overS<=0) return;
    const mf=overS<overF?0:Math.sign(f||1)*overF, ms=overS<overF?Math.sign(s||1)*overS:0, hit=world.collide(P.x+Math.sin(a)*mf+Math.cos(a)*ms,P.z-Math.cos(a)*mf+Math.sin(a)*ms,.42,P.y);
    P.x=hit.x; P.z=hit.z;
  };
  if(P.y>1.1) return;
  parkedCars(P.x,P.z,3,p=>push(p.x,p.z,p.angle));
  for(const c of [...cars,...G.cops]) if(Math.hypot(c.x-P.x,c.z-P.z)<4 && Math.abs((c.y||0)-P.y)<1.5) push(c.x,c.z,c.angle??c.a);
}
function carNear(){
  let best=null;
  parkedCars(P.x,P.z,3.4,p=>{ const d=Math.hypot(p.x-P.x,p.z-P.z); if(d<3.3 && (!best || d<best.d)) best={d,parked:p}; });
  for(const c of cars){ const d=Math.hypot(c.x-P.x,c.z-P.z); if(d<3.6 && Math.abs(c.y-P.y)<2 && (!best || d<best.d)) best={d,moving:c}; }
  return best;
}
const paintOf=seed=>seed<.09?TAXI:PAINT[Math.floor(seed*97)%PAINT.length];
const typeOf=(seed,color)=>color===TAXI?"taxi":TYPES[Math.floor(seed*613)%TYPES.length];
function takeCar(){
  const near=carNear(); if(!near || mode!=="walk") return;
  if(near.parked){
    // It pulls out of the parking line toward the middle of the street.
    const p=near.parked, road=world.nearestRoad(p.x,p.z,0,false,1), side=road?Math.sign((road.x-p.x)*Math.cos(p.angle)+(road.z-p.z)*Math.sin(p.angle)):0;
    p.taken=true; propSpot.x=1e9; const color=paintOf(p.seed); G.car={x:p.x+Math.cos(p.angle)*side*2.1,y:0,z:p.z+Math.sin(p.angle)*side*2.1,a:p.angle,dir:p.angle,v:0,steer:0,type:typeOf(p.seed,color),color}; crime(G.cops.length?.5:.25);
  }
  else{
    const c=near.moving; cars.splice(cars.indexOf(c),1); G.car={x:c.x,y:c.y,z:c.z,a:c.angle,dir:c.angle,v:0,steer:0,type:c.type,color:c.color}; crime(1);
    // The driver gets out and runs.
    const e=world.nearestRoad(c.x,c.z,c.y,false,1)?.edge; if(e) walkers.push({e,s:e.len/2,back:Math.random()<.5,side:-1,v:4.6,look:Math.floor(Math.random()*999),phase:0,off:1.4,x:c.x-Math.cos(c.angle)*1.7,z:c.z-Math.sin(c.angle)*1.7});
  }
  mode="drive"; cam.idle=9; cam.lookYaw=0; cam.lookPitch=0; sound?.thud(); controls();
}
function leaveCar(){
  if(mode!=="drive" || Math.abs(G.car.v)>4) return;
  const c=G.car; let out=null;
  for(const e of [-1,1]){ const x=c.x+Math.cos(c.a)*1.75*e, z=c.z+Math.sin(c.a)*1.75*e, hit=world.collide(x,z,.42,c.y); if(Math.hypot(hit.x-x,hit.z-z)<.3 && world.surface(hit.x,hit.z,c.y,.3)!==null){ out=hit; break; } }
  out=out||{x:c.x,z:c.z}; P.x=out.x; P.z=out.z; P.y=c.y; P.v=0; P.a=c.a; cam.yaw=c.a; cam.pitch=.13;
  cars.push({e:null,parkedAt:performance.now(),x:c.x,y:c.y,z:c.z,angle:c.a,v:0,type:c.type,color:c.color,wait:0}); G.car=null; mode="walk"; controls();
}
function drive4(dt){
  const c=G.car, gas=clamp(input.y+(input.go||0),-1,1), brake=keys.has(" ")||input.hand, fast=Math.abs(c.v), sport=c.type==="coupe"?1.25:c.type==="van"?.75:1;
  if(gas>0) c.v+=(c.v<0?20:9.5*sport*Math.max(0,1-c.v/(39*sport)))*gas*dt; else if(gas<0) c.v+=(c.v>.5?21:6.5*Math.max(0,1+c.v/9))*gas*dt; else c.v-=Math.sign(c.v)*Math.min(fast,1.5*dt);
  if(brake) c.v-=Math.sign(c.v)*Math.min(fast,11*dt);
  c.steer+=(input.x*.58/(1+fast*.055)-c.steer)*Math.min(1,dt*7);
  c.a+=c.v/2.75*Math.tan(c.steer)*dt*(brake?1.35:1);
  // The car travels where its momentum points; grip pulls that back in line with the nose.
  c.dir+=turnTo(c.dir,c.a)*(1-Math.exp(-dt*(brake?1.9:fast>20?5.5:9)));
  const steps=Math.ceil(fast*dt/.4)||1;
  for(let i=0;i<steps;i++){
    const nx=c.x+Math.sin(c.dir)*c.v*dt/steps, nz=c.z-Math.cos(c.dir)*c.v*dt/steps; let px=0,pz=0;
    for(const o of [1.45,0,-1.45]){ const x=nx+Math.sin(c.a)*o, z=nz-Math.cos(c.a)*o, h=world.collide(x,z,.93,c.y); px+=h.x-x; pz+=h.z-z; if(h.touched && o) c.a+=o*(Math.cos(c.a)*(h.x-x)+Math.sin(c.a)*(h.z-z))*.10; }
    const deep=Math.hypot(px,pz);
    if(deep>2.5 || world.surface(nx+px,nz+pz,c.y,.4)===null){ hitWall(c); break; }
    c.x=nx+px; c.z=nz+pz;
    if(deep>.02){ const against=-(px*Math.sin(c.dir)-pz*Math.cos(c.dir))/deep*Math.sign(c.v); if(against>.55) hitWall(c); else c.v*=1-.02*deep; }
  }
  c.y+=((world.surface(c.x,c.z,c.y,.4)??c.y)-c.y)*Math.min(1,dt*14);
  for(const o of cars){
    if(o.angle===null || Math.hypot(o.x-c.x,o.z-c.z)>5.2 || Math.abs(o.y-c.y)>2) continue;
    const [px,pz]=clearOf(c,o.x,o.z,o.angle); if(!px && !pz) continue;
    c.x+=px*.5; c.z+=pz*.5; o.x-=px*.5; o.z-=pz*.5; o.v=0; o.stun=3;
    if(fast>5){ if(!o.hit){ crime(.3); sound?.thud(); G.shake=.3; } o.hit=true; c.v*=.55; }
  }
  parkedCars(c.x,c.z,5.2,p=>{
    const [px,pz]=clearOf(c,p.x,p.z,p.angle), deep=Math.hypot(px,pz); if(!deep || Math.abs(c.y)>1.5) return;
    c.x+=px; c.z+=pz; const against=-(px*Math.sin(c.dir)-pz*Math.cos(c.dir))/deep*Math.sign(c.v);
    if(against>.6){ if(fast>7) crime(.12); hitWall(c); } else c.v*=.985;
  });
  for(const w of walkers){ if(w.down>0 || w.x===undefined || Math.abs(c.y)>2) continue; const dx=w.x-c.x, dz=w.z-c.z, f=dx*Math.sin(c.a)-dz*Math.cos(c.a), s=Math.abs(dx*Math.cos(c.a)+dz*Math.sin(c.a));
    if(Math.abs(f)<2.6 && s<1.15 && fast>3){ w.down=5; crime(.9); sound?.thud(); } else if(f*Math.sign(c.v)>0 && Math.abs(f)<14 && s<2.4 && fast>7){ w.v=5.5; w.off=Math.min(4,w.off+dt*5); } }
  P.x=c.x; P.z=c.z; P.y=c.y; P.v=fast; P.a=c.a;
}
function hitWall(c){ const v=Math.abs(c.v); if(v>4){ sound?.thud(); G.shake=Math.min(.6,v/28); } c.v*=-.22; }

function police(dt){
  const n=stars();
  const eyes=G.cops.some(k=>Math.hypot(k.x-P.x,k.z-P.z)<85);
  G.calm=eyes?0:G.calm+dt; if(G.calm>9 && G.heat>0){ G.heat=Math.max(0,G.heat-dt*.16); if(G.heat===0) toast("You lost them"); }
  G.spawn-=dt;
  if(n && mode!=="ride" && mode!=="station" && G.cops.length<Math.min(5,n+(n>2?1:0)) && G.spawn<0){
    G.spawn=3.2; const e=randomEdge(90,190,x=>drivable(x) && !x.high); if(e){ const p=pointAt(e.pts,e.len/2); G.cops.push({x:p.x,y:p.y,z:p.z,a:p.angle,v:10,way:null,i:0,think:0,stuck:0}); }
  }
  for(let i=G.cops.length-1;i>=0;i--){
    const k=G.cops[i], far=Math.hypot(P.x-k.x,P.z-k.z);
    if(far>330 || (!n && far>60) || k.stuck>7){ G.cops.splice(i,1); continue; }
    k.think-=dt; const clearRun=far<32 && sightline(k.x,0,k.z,P.x,0,P.z)>=1;
    if(k.think<0){ k.think=1.1+Math.random()*.5; const w=findWay(world,k,P); k.way=w?.points; k.i=1; }
    let aimAt=[P.x,P.z]; if(!clearRun && k.way){ while(k.i<k.way.length-1 && Math.hypot(k.way[k.i][0]-k.x,k.way[k.i][2]-k.z)<7) k.i++; const w=k.way[k.i]; if(w) aimAt=[w[0],w[2]]; }
    const turn=turnTo(k.a,Math.atan2(aimAt[0]-k.x,-(aimAt[1]-k.z))), top=n?(mode==="drive"?21+n*3.2:14):0, goal=far<(mode==="drive"?3.4:9)?0:top*Math.max(.25,1-Math.abs(turn)*.55);
    k.v+=clamp(goal-k.v,-20*dt,9*dt); k.a+=clamp(turn,-1,1)*Math.min(1,k.v/6)*2.6*dt;
    const h=world.collide(k.x+Math.sin(k.a)*k.v*dt,k.z-Math.cos(k.a)*k.v*dt,1.0,k.y), y=world.surface(h.x,h.z,k.y,.4);
    if(h.touched) k.v*=.93; if(y===null) k.v=0; else { k.stuck=Math.hypot(h.x-k.x,h.z-k.z)<.02 && far>14?k.stuck+dt:0; k.x=h.x; k.z=h.z; k.y=y; }
    for(const o of G.cops) if(o!==k){ const dx=k.x-o.x, dz=k.z-o.z, d=Math.hypot(dx,dz)||1; if(d<4){ k.x+=dx/d*(4-d)*.4; k.z+=dz/d*(4-d)*.4; } }
    if(mode==="drive" && far<3.2){ const c=G.car; c.v*=1-dt*1.8; const d=far||1; k.x-=(P.x-k.x)/d*(3.2-far); k.z-=(P.z-k.z)/d*(3.2-far); if(k.v>9){ G.shake=.25; sound?.thud(); k.v*=.5; } }
    if(n && mode==="walk" && far<16 && !k.out){ k.out=true; G.officers.push({x:k.x+Math.cos(k.a)*1.6,z:k.z+Math.sin(k.a)*1.6,y:k.y,a:k.a,phase:0,car:k}); }
  }
  for(let i=G.officers.length-1;i>=0;i--){ const o=G.officers[i], d=Math.hypot(P.x-o.x,P.z-o.z); if(!n || d>75 || mode!=="walk"){ o.car.out=false; G.officers.splice(i,1); continue; }
    o.a=Math.atan2(P.x-o.x,-(P.z-o.z)); const v=Math.min(6.4,d*3), h=world.collide(o.x+Math.sin(o.a)*v*dt,o.z-Math.cos(o.a)*v*dt,.4,o.y); o.x=h.x; o.z=h.z; o.phase+=v*dt/2.36; if(d<1.15) return caught(); }
  const boxed=mode==="drive" && G.cops.some(k=>Math.hypot(k.x-P.x,k.z-P.z)<5) && Math.abs(G.car.v)<1.4; G.held=boxed?G.held+dt:0; if(G.held>2.6) caught();
}
async function caught(){
  if(G.busted) return; G.busted=true; landing++; const fine=Math.min(G.cash,Math.max(50,Math.round(G.cash*.15))); $("big").textContent="BUSTED"; $("big").classList.add("on"); await new Promise(r=>setTimeout(r,2100));
  earn(-fine); clearHeat(); G.car=null; if(G.job) endJob(false,"");
  const s=Object.values(STATIONS).reduce((a,b)=>Math.hypot(b.x-P.x,b.z-P.z)<Math.hypot(a.x-P.x,a.z-P.z)?b:a); $("big").classList.remove("on"); mode="walk"; await dropAt(s.x+12,s.z,"Released near "+s.n+". Fine: $"+fine,false); G.busted=false;
}
function clearHeat(){ G.heat=0; G.calm=0; G.held=0; G.cops.length=G.officers.length=0; }
function intoSubway(){ if(stars()){ clearHeat(); toast("You lost them in the subway"); } }

const JOBS=[["Hot package","Get it there any way you can.","any",9,1.0],["Wheels to order","Bring any car. Don't arrive on foot.","car",12,1.35],["Crosstown runner","Take the subway. Streets are being watched.","train",7.5,1.15]];
function newJob(){
  if(G.job){ endJob(false,"Job dropped"); return; }
  const [title,text,need,pace,rate]=JOBS[G.tried++%JOBS.length], list=Object.entries(STATIONS).map(([id,s])=>({id,...s,d:Math.hypot(s.x-P.x,s.z-P.z)})).filter(s=>s.d>(need==="train"?1800:700) && s.d<(need==="train"?6500:2600));
  const to=list[Math.floor(Math.random()*list.length)]; if(!to) return;
  let at={x:to.x,z:to.z}; G.job={title,text,need,to,at,left:Math.round(to.d/pace+(need==="train"?210:50)),pay:Math.round(to.d/10*rate)*10}; toast(`${title}: ${to.n}. ${text}`); hudAt=0;
}
function endJob(won,text){ if(won){ earn(G.job.pay); $("big").textContent="JOB DONE  $"+G.job.pay; $("big").classList.add("on"); setTimeout(()=>$("big").classList.remove("on"),2300); sound?.chime(); } else if(text) toast(text); G.job=null; hudAt=0; }
function runJob(dt){
  const j=G.job; if(!j) return; j.left-=dt; if(j.left<=0) return endJob(false,"Too slow. Job failed.");
  const d=Math.hypot(j.at.x-P.x,j.at.z-P.z);
  if(j.need==="train"?(mode==="station" && trip.id===j.to.id && j.rode):d<22 && (j.need==="car"?mode==="drive" && Math.abs(G.car.v)<4:mode==="walk"||mode==="drive")) endJob(true);
  if(mode==="ride") j.rode=true;
}
let beam=null;
function drawCrime(dt,now){
  G.shake=Math.max(0,G.shake-dt*1.4);
  if(G.car) garage.put(G.car.type,G.car.x,G.car.y,G.car.z,G.car.a,G.car.color,clamp(-(G.car.v-(G.car.pv??G.car.v))*.03,-.03,.03)); if(G.car) G.car.pv=mix(G.car.pv??G.car.v,G.car.v,.2);
  for(const k of G.cops) garage.put("police",k.x,k.y,k.z,k.a,0xf4f6f8);
  if(folk.ready) for(const o of G.officers) folk.put("cop",o.x,o.y,o.z,o.a,"run",o.phase);
  const blink=Math.floor(now/140)%2; flash.visible=G.cops.length>0 && !under; if(flash.visible){ const k=G.cops.reduce((a,b)=>Math.hypot(b.x-P.x,b.z-P.z)<Math.hypot(a.x-P.x,a.z-P.z)?b:a); flash.position.set(k.x,k.y+2.1,k.z); flash.color.set(blink?0xff1a22:0x1f55ff); }
  if(!beam){ beam=new T.Mesh(new T.CylinderGeometry(7,7,120,28,1,true),new T.MeshBasicMaterial({color:0xffd21f,transparent:true,opacity:.28,side:T.DoubleSide,depthWrite:false,fog:false})); beam.renderOrder=20; streets.add(beam); }
  beam.visible=!!G.job; if(G.job) beam.position.set(G.job.at.x,60,G.job.at.z);
  sound?.siren(under?0:G.cops.reduce((m,k)=>Math.max(m,1-Math.hypot(k.x-P.x,k.z-P.z)/170),0));
}
let flash;
