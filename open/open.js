"use strict";
const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search);
const phone=matchMedia("(pointer:coarse)").matches;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), mix=(a,b,t)=>a+(b-a)*t;
const turnTo=(a,b)=>{ let d=(b-a)%(Math.PI*2); if(d>Math.PI) d-=Math.PI*2; if(d<-Math.PI) d+=Math.PI*2; return d; };
const world=newWorld();

// ---------- Mapbox tiles ----------
let TOKEN="__MAPBOX_PUBLIC_TOKEN__";
async function readyToken(){
  if(TOKEN.startsWith("pk.")) return;
  // Preview copies outside the Pages build borrow the public token the live game already ships.
  const page=await fetch("https://nextiertech11105.github.io/astoria-ride/ride.js");
  TOKEN=(await page.text()).match(/pk\.[\w-]+\.[\w-]+/)[0];
}
const tileURL=(zoom,x,y)=>`https://api.mapbox.com/v4/mapbox.mapbox-streets-v8/${zoom}/${x}/${y}.mvt?access_token=${TOKEN}`;
let fetchTile=async(zoom,x,y)=>{
  const reply=await fetch(tileURL(zoom,x,y));
  if(reply.status===404) return null;
  if(!reply.ok) throw new Error("Mapbox tile "+reply.status);
  return reply.arrayBuffer();
};
const LAYERS={near:["building","road","water","landuse"],far:["building"],ground:["road","water","landuse"]}, RANK={near:0,ground:1,far:2};
const shown=new Map(), waiting=[];
let building=null, tileTrouble=0, quietUntil=0, surfacing=false;
const focus={x:0,z:0};
// Every tile is a billed Mapbox request and none of them show from a tunnel. Underground the game loads only the
// blocks over a platform you are standing on, and the whole view a minute before a train reaches daylight.
function sight(){
  if(!under || surfacing || !train) return "all";
  if(mode==="station") return "near";
  for(let d=0;d<=1400;d+=70) if(spot(train.track,clamp(train.s(train.u+d),0,train.track.length))[1]>=-2.6) return "all";
  return "none";
}
function wantTiles(){
  const want=[], seen=sight();
  const [nx,nz]=tileAt(focus.x,focus.z,15), size=tileSpan(15);
  if(seen!=="none") for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){
    const [x,z]=tileCorner(nx+i,nz+j,15);
    const away=Math.hypot(clamp(focus.x,x,x+size)-focus.x,clamp(focus.z,z,z+size)-focus.z);
    if(away<(phone?430:620)) want.push([15,nx+i,nz+j,away,"near"]);
  }
  const [fx,fz]=tileAt(focus.x,focus.z,13);
  if(seen==="all") for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) want.push([13,fx+i,fz+j,900+Math.abs(i)+Math.abs(j),"ground"]);
  // The wide zooms leave most buildings out, so the skyline comes from full tiles, towers only.
  const ring=thin?1:phone?2:3;
  if(seen==="all") for(let i=-ring;i<=ring;i++) for(let j=-ring;j<=ring;j++) want.push([15,nx+i,nz+j,2000+Math.hypot(i,j),"far"]);
  want.sort((a,b)=>a[3]-b[3]);
  waiting.length=0;
  for(const [zoom,x,y,,kind] of want){
    const id=(kind==="far"?"far":zoom)+"/"+x+"/"+y;
    if(!shown.has(id)) shown.set(id,{id,zoom,x,y,kind,state:"queued"});
    const t=shown.get(id);
    if(t.state==="queued" || (t.state==="failed" && performance.now()>t.retry)) waiting.push(t);
  }
  for(const t of [...shown.values()]){
    const span=tileSpan(t.zoom), [x,z]=tileCorner(t.x,t.y,t.zoom);
    const away=Math.hypot(clamp(focus.x,x,x+span)-focus.x,clamp(focus.z,z,z+span)-focus.z);
    if(away>{near:1050,far:phone?2600:3600,ground:5200}[t.kind]) forget(t);
  }
  if(performance.now()<quietUntil) return;
  let busy=[...shown.values()].filter(t=>t.state==="loading").length;
  while(busy<4 && waiting.length){ load(waiting.shift()); busy++; }
}
async function load(t){
  t.state="loading";
  try{
    const data=await fetchTile(t.zoom,t.x,t.y);
    if(!shown.has(t.id)) return;
    t.layers=data?decodeTile(data,LAYERS[t.kind]):{};
    t.state="decoded"; tileTrouble=quietUntil=0;
  }catch(error){
    // Failures come in rounds of up to four; each round waits twice as long as the last, up to half a minute.
    const now=performance.now();
    console.warn(error);
    t.state="failed"; t.tries=(t.tries||0)+1; t.retry=now+Math.min(60000,2000*2**t.tries);
    if(now<quietUntil) return;
    quietUntil=now+Math.min(30000,1000*2**tileTrouble++);
    if(tileTrouble>2) problem(/ 40[13]$/.test(error.message)?"Mapbox refused the map key for this address.":"The map isn't loading. Check your connection; the city will keep trying.");
  }
}
document.addEventListener("visibilitychange",()=>{ frames=slow=0; last=performance.now(); }); // a tab in the background is not a slow machine
addEventListener("online",()=>{ tileTrouble=quietUntil=0; for(const t of shown.values()) t.retry=0; });
function problem(text){ $("problem").textContent=text; $("problem").hidden=false; setTimeout(()=>{$("problem").hidden=true;},7000); }
const tileReady=(x,z)=>shown.get("15/"+tileAt(x,z,15).join("/"))?.state==="ready";
function buildSome(budget){
  const end=performance.now()+budget;
  while(performance.now()<end){
    if(!building){
      const t=[...shown.values()].filter(t=>t.state==="decoded").sort((a,b)=>RANK[a.kind]-RANK[b.kind] || tileAway(a)-tileAway(b))[0];
      if(!t) return;
      building={t,steps:buildTile(world,t.layers,t.x,t.y,t.zoom,t.kind)};
      t.state="building";
    }
    const {t,steps}=building, step=steps.next();
    if(!step.done) continue;
    building=null;
    t.layers=null;
    if(!shown.has(t.id)){ if(t.kind==="near") world.drop(t.id); continue; }
    t.tile=step.value; t.state="ready";
    if(scene) hang(t);
    syncFar();
  }
}
const tileAway=t=>{ const s=tileSpan(t.zoom),[x,z]=tileCorner(t.x,t.y,t.zoom); return Math.hypot(x+s/2-focus.x,z+s/2-focus.z); };
function forget(t){
  shown.delete(t.id);
  if(t.kind==="near") world.drop(t.id);
  if(t.group){ streets.remove(t.group); t.group.traverse(o=>o.geometry?.dispose()); }
  syncFar();
}
// Far towers step aside once the detailed block is standing.
function syncFar(){
  for(const t of shown.values()) if(t.kind==="far" && t.group){
    for(const block of t.group.children) if(block.userData.near) block.visible=shown.get("15/"+block.userData.near)?.state!=="ready";
  }
}

// ---------- Look ----------
let finish=null, garage, folk, renderer, scene, camera, streets, below, sun, sky, ambient, env, mats, pmrem;
const TIMES=[
  {name:"Sunset",top:0x3f78b5,low:0xffc58c,glow:0xffa04f,sun:0xffc07a,power:3.3,dir:[-.80,.36,.30],up:0xe0e4ea,down:0x9a7f66,fill:2.0,fog:0xe9bd98,haze:.00062,lit:.42,expo:1.02,lamps:1},
  {name:"Night",top:0x050b1c,low:0x35406b,glow:0x5868a5,sun:0x8ea9e6,power:.65,dir:[.45,.7,-.35],up:0x5570a8,down:0x2c2a35,fill:1.7,fog:0x1f294a,haze:.00085,lit:1.5,expo:1.15,lamps:1},
  {name:"Day",top:0x2f7fd6,low:0xcfe6f7,glow:0xffffff,sun:0xfff3de,power:3.4,dir:[-.42,.82,.38],up:0xdcecff,down:0xa59b8d,fill:1.5,fog:0xc6dbea,haze:.00045,lit:0,expo:.92,lamps:0}
];
let clock=0, minutes=SaveGame.read().minutes, keptAt=minutes; // the picture on screen, the game clock, and when it was last saved
// A game hour passes every minute. Day, sunset and night follow the clock.
function passTime(more){
  minutes+=more;
  if(SaveGame.lookAt(minutes)!==clock){ setTime(SaveGame.lookAt(minutes)); setUnder.done=false; }
  if(minutes>keptAt+10) keepTime();
}
function keepTime(){ keptAt=minutes; SaveGame.update(w=>{ w.minutes=Math.max(w.minutes,minutes); }); }
addEventListener("pagehide",()=>{ if(started) keepTime(); });
document.addEventListener("visibilitychange",()=>{ if(started && document.hidden) keepTime(); });
// The browser can bring this page back from memory with an old wallet. Start from the save instead.
addEventListener("pageshow",e=>{ if(e.persisted) location.reload(); });
function startScene(){
  renderer=new T.WebGLRenderer({canvas:$("view"),antialias:true,powerPreference:"high-performance"});
  renderer.setPixelRatio(Math.min(devicePixelRatio,phone?1.3:1.75));
  shadows=!phone || query.get("shadows")==="on";
  renderer.shadowMap.enabled=shadows;
  renderer.shadowMap.type=T.PCFShadowMap; // the soft kind cost 20 ms more a frame on a Radeon Vega 8
  renderer.toneMapping=T.ACESFilmicToneMapping;
  scene=new T.Scene();
  camera=new T.PerspectiveCamera(62,1,.08,9000);
  streets=new T.Group(); below=new T.Group(); below.visible=false;
  scene.add(streets,below);
  scene.fog=new T.FogExp2(0xffffff,.001);
  ambient=new T.HemisphereLight(0xffffff,0x888888,1); ambient.position.set(0,1,0); scene.add(ambient);
  sun=new T.DirectionalLight(0xffffff,3);
  sun.castShadow=true;
  sun.shadow.mapSize.setScalar(phone?1024:2048);
  const s=sun.shadow.camera; s.left=s.bottom=-95; s.right=s.top=95; s.near=10; s.far=620;
  sun.shadow.bias=-.0006; sun.shadow.normalBias=.14;
  scene.add(sun,sun.target);
  sky=new T.Mesh(new T.SphereGeometry(7000,32,18),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,fog:false,
    uniforms:{top:{value:new T.Color()},low:{value:new T.Color()},glow:{value:new T.Color()},dir:{value:new T.Vector3()},stars:{value:0}},
    vertexShader:"varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:`varying vec3 d;uniform vec3 top,low,glow,dir;uniform float stars;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(low,top,pow(smoothstep(0.,.62,y),.62));
      float s=max(dot(v,normalize(dir)),0.);c+=glow*(pow(s,7.)*.33+pow(s,420.)*2.6);
      vec2 p=v.xz/(y+.13)*1.25;float f=n(p)*.5+n(p*2.1+3.)*.27+n(p*4.3)*.15+n(p*9.)*.08;
      float k=smoothstep(.50,.80,f)*smoothstep(.02,.22,y);c=mix(c,mix(low,glow,.42)*1.12,k*.62*(1.-stars*.6));
      c+=stars*step(.9975,h(floor(v.xz/(y+.3)*170.)))*smoothstep(.1,.4,y)*(1.-k);
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`}));
  sky.renderOrder=-10; sky.frustumCulled=false;
  scene.add(sky);
  pmrem=new T.PMREMGenerator(renderer);
  mats=materials();
  const plain=new T.Mesh(new T.PlaneGeometry(16000,16000).rotateX(-Math.PI/2),mats.far);
  plain.renderOrder=0; plain.name="plain"; streets.add(plain);
  setTime(SaveGame.lookAt(minutes));
  addEventListener("resize",fit); fit();
}
function fit(){
  renderer.setSize(innerWidth,innerHeight,false);
  camera.aspect=innerWidth/innerHeight;
  camera.fov=innerWidth<innerHeight?72:60;
  camera.updateProjectionMatrix();
  finish?.size();
}
function setTime(i){
  clock=i;
  const t=TIMES[i], u=sky.material.uniforms;
  u.top.value.set(t.top); u.low.value.set(t.low); u.glow.value.set(t.glow); u.dir.value.set(...t.dir); u.stars.value=t.name==="Night"?1:0;
  sun.color.set(t.sun); sun.intensity=t.power; ambient.color.set(t.up); ambient.groundColor.set(t.down);
  renderer.toneMappingExposure=t.expo;
  for(const m of [...mats.walls,mats.shop]) m.emissiveIntensity=t.lit;
  mats.bulb.color.set(t.lamps?0xffdc9a:0xd8d5cc);
  const probe=new T.Scene(), dome=sky.clone(); dome.position.set(0,0,0); probe.add(dome);
  env?.dispose(); env=pmrem.fromScene(probe,0,1,9000); scene.environment=null;
  for(const m of [mats.water,mats.walls[3],mats.train,mats.carPaint]){ m.envMap=env.texture; m.needsUpdate=true; }
  for(const m of mats.walls){ m.envMap=env.texture; m.envMapIntensity=.9; } mats.road.envMap=env.texture; garage?.reflect(env.texture);
}
function materials(){
  const ground=groundArt(), flat=(map,extra={})=>new T.MeshLambertMaterial({map,vertexColors:true,depthTest:false,depthWrite:false,...extra});
  const lam=(o={})=>new T.MeshLambertMaterial({vertexColors:true,...o});
  const pave=ground.pave.clone(); pave.repeat.set(1,1);
  const art=[0,1,2,3].map(facade), shop=shopfront();
  const farPave=ground.pave.clone(); farPave.repeat.set(2000,2000); farPave.needsUpdate=true;
  return {
    far:new T.MeshLambertMaterial({map:farPave,depthTest:false,depthWrite:false}),
    base:new T.MeshLambertMaterial({map:pave,depthTest:false,depthWrite:false}),
    park:flat(ground.grass), curb:flat(null), road:new T.MeshStandardMaterial({map:ground.road,vertexColors:true,roughness:.74,metalness:0,envMapIntensity:.30,depthTest:false,depthWrite:false}), path:flat(ground.path), paint:flat(null),
    water:new T.MeshStandardMaterial({map:ground.water,roughness:.16,metalness:.35,depthTest:false,depthWrite:false,envMapIntensity:.9}),
    deck:lam({map:ground.road}), wood:lam({map:ground.wood}), steel:lam(), roof:lam({map:ground.roof}),
    walls:art.map(({map,lit,gloss,bump})=>new T.MeshStandardMaterial({map,vertexColors:true,emissive:0xffffff,emissiveMap:lit,roughness:1,metalness:1,roughnessMap:gloss,metalnessMap:gloss,bumpMap:bump,bumpScale:2.2})),
    shop:new T.MeshLambertMaterial({map:shop.map,vertexColors:true,emissive:0xffffff,emissiveMap:shop.lit}),
    train:new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.5,side:T.DoubleSide}),
    glass:new T.MeshBasicMaterial({color:0x9fc3d2,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide}),
    glow:new T.MeshBasicMaterial({vertexColors:true}), bulb:new T.MeshBasicMaterial({color:0xffdc9a}),
    carPaint:new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.3}),
    tunnel:lam(), floor:lam({map:ground.pave}),
    tile:new T.MeshLambertMaterial({color:0xf5f0e4})
  };
}
// The flat ground is painted in order without depth, so every solid thing draws after it.
const SOLID=10, solid=o=>{ o.traverse(p=>{p.renderOrder=SOLID;}); return o; };
const ORDER={park:4,water:5,curb:6,road:7,path:7,paint:8};
function hang(t){
  const {meshes,x,z,size}=t.tile, group=t.group=new T.Group();
  group.position.set(x,0,z);
  const near=t.kind==="near";
  const add=(m,material,parent=group,order=10,cast=false)=>{
    if(!m.index.length) return;
    const part=new T.Mesh(geometry(m),material);
    part.renderOrder=order; part.castShadow=cast && near; part.receiveShadow=near;
    parent.add(part);
  };
  if(near){
    const g=new T.PlaneGeometry(size,size).rotateX(-Math.PI/2).translate(size/2,0,size/2), uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*Math.round(size/8),uv.getY(i)*Math.round(size/8));
    const base=new T.Mesh(g,mats.base); base.renderOrder=3; base.receiveShadow=true; group.add(base);
  }
  for(const [name,order] of Object.entries(ORDER)) add(meshes[name],mats[name],group,near?order:order/10+.2);
  for(const name of ["deck","wood","steel","roof","shop"]) add(meshes[name],mats[name],group,10,true);
  meshes.walls.forEach((m,i)=>add(m,mats.walls[i],group,10,true));
  for(const [key,far] of meshes.far){
    const block=new T.Group(); block.userData.near=key;
    far.walls.forEach((m,i)=>add(m,mats.walls[i],block)); add(far.roof,mats.roof,block);
    group.add(block);
  }
  t.tile.meshes=null;
  streets.add(group);
}

// ---------- Subway structures ----------
const elCells=new Map(), bores=new Map(), kiosks=new Map(), towers=[];
function trackArt(){ return {steel:mesh(),dark:mesh(),tile:mesh(),glow:mesh(),floor:mesh()}; }
function trackGroup(out){
  const g=new T.Group();
  for(const [name,mat] of [["steel",mats.steel],["dark",mats.tunnel],["tile",mats.tile],["glow",mats.glow],["floor",mats.floor]]){
    if(!out[name].index.length) continue;
    const m=new T.Mesh(geometry(out[name]),mat); m.castShadow=name==="steel"; m.receiveShadow=true; m.renderOrder=SOLID; g.add(m);
  }
  return g;
}
const nameArt=new Map();
function stationName(id,color){
  if(!nameArt.has(id)) nameArt.set(id,new T.MeshBasicMaterial({side:T.DoubleSide,map:paint(1024,160,(c,rect)=>{
    rect("#0a0c10",0,0,1024,160); rect("#fff",0,10,1024,7); rect(color,0,146,1024,14);
    c.fillStyle="#fff"; c.textAlign="center"; c.textBaseline="middle"; c.font="700 86px Helvetica,Arial"; c.fillText(stopName(id),512,82,980);
  },false)}));
  return nameArt.get(id);
}
function hangNames(group,track,id,at){
  const under=spot(track,at)[1]<-1;
  for(const along of [-60,-30,0,30,60]) for(const e of [-1,1]){
    const p=railAt(track,at+along), side=e*(under?8.0:6.98), c=Math.cos(p.angle), n=Math.sin(p.angle);
    const sign=new T.Mesh(new T.PlaneGeometry(6.4,1),stationName(id,track.c));
    sign.position.set(p.x+c*side,p.y+1.12+(under?2.55:1.95),p.z+n*side);
    sign.rotation.y=-p.angle+(e>0?-Math.PI/2:Math.PI/2);
    sign.renderOrder=SOLID; group.add(sign);
  }
}
let elWork=0;
function updateStructures(train){
  const R=phone?620:860;
  const ci=Math.floor(focus.x/EL_CELL), cj=Math.floor(focus.z/EL_CELL), span=Math.ceil(R/EL_CELL);
  let made=0;
  const order=[];
  for(let i=-span;i<=span;i++) for(let j=-span;j<=span;j++) order.push([ci+i,cj+j,Math.hypot(i,j)]);
  order.sort((a,b)=>a[2]-b[2]);
  for(const [i,j,d] of order){
    const key=i+","+j;
    if(d*EL_CELL>R || elCells.has(key) || !EL.has(key) || made>0) continue;
    const out=trackArt();
    for(const [track,a,b] of EL.get(key)) layTrack(out,track,a,b);
    const g=trackGroup(out);
    for(const [id,{track,s}] of EL_STOPS){
      const p=spot(track,s);
      if(Math.floor(p[0]/EL_CELL)===i && Math.floor(p[2]/EL_CELL)===j) hangNames(g,track,id,s);
    }
    streets.add(g); elCells.set(key,g); made++;
  }
  for(const [key,g] of elCells){
    const [i,j]=key.split(",").map(Number);
    if(Math.hypot((i+.5)*EL_CELL-focus.x,(j+.5)*EL_CELL-focus.z)>R+420){ streets.remove(g); g.traverse(o=>o.geometry?.dispose()); elCells.delete(key); }
  }
  // Tunnels exist only along the line being used.
  const keep=new Set();
  if(train){
    const track=train.track, s=train.s(), here=Math.floor(s/72);
    let fresh=0;
    for(const k of [0,1,-1,2,-2,3,-3,4]){
      const n=here+k*train.dir, a=n*72, key=track.index+":"+n;
      if(a<-144 || a>track.length+72) continue;
      keep.add(key);
      if(bores.has(key) || fresh>1) continue;
      let any=false;
      for(let q=a;q<=a+72;q+=12) if(spot(track,q)[1]<-1) any=true;
      const out=trackArt();
      if(any) layTrack(out,track,a,a+72);
      const g=trackGroup(out);
      for(const [id,at] of track.st) if(at>=a && at<a+72 && spot(track,at)[1]<-1) hangNames(g,track,id,at);
      below.add(g); bores.set(key,g); fresh++;
    }
  }
  for(const [key,g] of bores) if(!keep.has(key)){ below.remove(g); g.traverse(o=>o.geometry?.dispose()); bores.delete(key); }
  // Street entrances
  for(const [id,s] of Object.entries(STATIONS)){
    const away=Math.hypot(s.x-focus.x,s.z-focus.z);
    if(kiosks.has(id)){
      if(away>650){ streets.remove(kiosks.get(id).model); kiosks.delete(id); }
      continue;
    }
    if(away>430 || !tileReady(s.x,s.z)) continue;
    const spotAt=doorway(s.x,s.z), routes=routesAt(id);
    const model=entranceModel(s.n,routes,spot(...stationTrack(id))[1]>1);
    model.position.set(spotAt.x,0,spotAt.z); model.rotation.y=-spotAt.angle;
    streets.add(solid(model));
    kiosks.set(id,{id,...spotAt,model,name:s.n,routes});
  }
}
function stationTrack(id){
  for(const track of TRACKS){ const stop=track.st.find(([s])=>s===id); if(stop) return [track,stop[1]]; }
}
function doorway(x,z){
  let best=null;
  for(const [dx,dz] of [[0,0],[14,0],[-14,0],[0,14],[0,-14]]){
    const road=world.nearestRoad(x+dx,z+dz);
    if(!road) continue;
    const angle=Math.atan2(road.seg.bx-road.seg.ax,-(road.seg.bz-road.seg.az));
    for(const e of [-1,1]){
      const o=e*(road.seg.w/2+2.4), px=road.x+Math.cos(angle)*o, pz=road.z+Math.sin(angle)*o;
      let gap=9;
      for(const wall of world.at("wall",px,pz)) gap=Math.min(gap,world.distanceTo(wall,px,pz).d);
      const crossing=world.at("road",px,pz).some(s=>s!==road.seg && world.distanceTo(s,px,pz).d<s.w/2+1)?20:0;
      const score=Math.hypot(px-x,pz-z)*.2+crossing+(gap<2?12:0);
      if(!best || score<best.score) best={x:px,z:pz,angle,score};
    }
  }
  return best||{x,z,angle:0};
}
function buildTowers(){
  for(const b of BRIDGES){
    const m=mesh(), L=b.first+b.second, ends=[b.first-b.span/2,b.first+b.span/2];
    const at=(s,side)=>{
      const first=s<b.first, [ax,az]=b.path[first?0:1], [bx,bz]=b.path[first?1:2], t=first?s/b.first:(s-b.first)/b.second;
      const angle=Math.atan2(bx-ax,-(bz-az));
      return {x:ax+(bx-ax)*t+Math.cos(angle)*side,z:az+(bz-az)*t+Math.sin(angle)*side,angle};
    };
    const color=b.stone?[.66,.58,.48]:hexRgb(b.color), W=b.stone?15:19;
    for(const s of ends){
      const p=at(s,0);
      if(b.stone){
        for(const e of [-W,0,W]){ const q=at(s,e); block(m,q.x,0,q.z,7,b.tower-8,13,p.angle,color); }
        block(m,p.x,b.tower-22,p.z,W*2+7,22,13,p.angle,color); block(m,p.x,b.tower,p.z,W*2+10,3,16,p.angle,color);
        block(m,p.x,0,p.z,W*2+7,b.deck-4,15,p.angle,[.56,.50,.43]);
      }else{
        for(const e of [-W,W]){ const q=at(s,e); block(m,q.x,0,q.z,4,b.tower,7,p.angle,color); }
        for(let h=b.deck+14;h<b.tower;h+=17) block(m,p.x,h,p.z,W*2,3,4,p.angle,color);
        block(m,p.x,b.tower-4,p.z,W*2+5,5,8,p.angle,color); block(m,p.x,0,p.z,W*2+8,12,16,p.angle,[.58,.54,.48]);
      }
    }
    // Main cables sag to the deck at midspan, then run down to the anchorages.
    const cable=s=>{
      if(s>=ends[0] && s<=ends[1]){ const t=(s-b.first)/(b.span/2); return b.deck+4+(b.tower-b.deck-4)*t*t; }
      const side=s<ends[0]?(ends[0]-s)/(ends[0]*.55):(s-ends[1])/((L-ends[1])*.55);
      return side>1?null:mix(b.tower,b.deck*.55+3,side);
    };
    for(const e of [-W,W]) for(let s=0;s<L;s+=12){
      const y0=cable(s), y1=cable(s+12);
      if(y0===null || y1===null) continue;
      const p=at(s,e), q=at(s+12,e), len=Math.hypot(12,y1-y0);
      addShape(m,TUBE,0,0,0,0,0,0,color);
      const g=new T.CylinderGeometry(.38,.38,len,6).toNonIndexed(), up=new T.Vector3(q.x-p.x,y1-y0,q.z-p.z).normalize();
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),up)).translate((p.x+q.x)/2,(y0+y1)/2,(p.z+q.z)/2);
      const k=m.xyz.length/3;
      m.xyz.push(...g.attributes.position.array); m.nor.push(...g.attributes.normal.array);
      for(let i=0;i<g.attributes.position.count;i++){ m.uv.push(0,0); m.rgb.push(...(b.stone?[.45,.42,.38]:color)); m.index.push(k+i); }
      const deck=bridgeHeight(p.x,p.z);
      if(y0>deck+2) block(m,p.x,deck,p.z,.14,y0-deck,.14,0,[.55,.54,.52]);
    }
    const tower=new T.Mesh(geometry(m),mats.steel);
    tower.frustumCulled=false; tower.renderOrder=SOLID; streets.add(tower); towers.push(tower);
  }
}

// ---------- Crowds, traffic, props ----------
const M4=new T.Matrix4(), Q=new T.Quaternion(), E=new T.Euler(), V=new T.Vector3(), ONE=new T.Vector3(1,1,1), TINT=new T.Color();
class Herd{
  constructor(geo,mat,max,parent=scene,cast=true){
    this.mesh=new T.InstancedMesh(geo,mat,max); this.max=max; this.n=0;
    this.mesh.frustumCulled=false; this.mesh.renderOrder=SOLID; this.mesh.castShadow=cast; this.mesh.receiveShadow=cast;
    this.mesh.setColorAt(0,TINT.set(0xffffff)); parent.add(this.mesh);
  }
  clear(){ this.n=0; }
  add(x,y,z,angle,color=0xffffff,scale=1,pitch=0){
    if(this.n>=this.max) return;
    M4.compose(V.set(x,y,z),Q.setFromEuler(E.set(pitch,-angle,0,"YXZ")),typeof scale==="number"?ONE.set(scale,scale,scale):scale);
    this.mesh.setMatrixAt(this.n,M4); this.mesh.setColorAt(this.n++,TINT.set(color));
  }
  done(){ this.mesh.count=this.n; this.mesh.visible=this.n>0; this.mesh.instanceMatrix.needsUpdate=true; this.mesh.instanceColor.needsUpdate=true; }
}
const PAINT=[0xf2f3f4,0x14171b,0x8d9499,0xb9bfc4,0x20385c,0x7d1f24,0x33413b,0xd9d3c6], TAXI=0xffb800;
const COATS=[0x1b2230,0xa33b32,0x3f6b8c,0xe0a43a,0x5b6b4a,0xd8d3c8,0x27506b,0x8a5a3c,0x111418,0xc75d7e], SKINS=[0xffdfbc,0xf3bb8d,0xe69b6b,0xc07b53,0x905335,0x573321], LEAF=[0xb8a13c,0x7f9a42,0xd08a35,0x93a548,0xc26a30];
let herds, propSpot={x:1e9,z:1e9}, propTiles=0;
function startHerds(){
  const s=streetParts(phone), c=crowdParts(), train=subwayCar(), n=phone?.45:1;
  const vertex=new T.MeshLambertMaterial({vertexColors:true}), leaves=leafMaterial(), cap=k=>Math.round(k*n);
  const g=o=>geometry(o);
  const soft=paint(128,128,ctx=>{ const f=ctx.createRadialGradient(64,64,8,64,64,64); f.addColorStop(0,"rgba(0,0,0,.72)"); f.addColorStop(.55,"rgba(0,0,0,.42)"); f.addColorStop(1,"rgba(0,0,0,0)"); ctx.fillStyle=f; ctx.fillRect(0,0,128,128); },false);
  herds={
    shade:new Herd(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),phone?90:220,scene,false),
    parked:new Herd(g(s.car),mats.carPaint,cap(420),streets,false), trunk:new Herd(g(s.trunk),vertex,cap(420),streets), tree:new Herd(g(s.crown),leaves,cap(200),streets), treeFar:new Herd(g(s.crownFar),leaves,cap(420),streets,false), lamp:new Herd(g(s.lamp),vertex,cap(170),streets),
    bulb:new Herd(g(s.bulb),mats.bulb,cap(170),streets,false), signal:new Herd(g(s.signal),vertex,cap(110),streets), hydrant:new Herd(g(s.hydrant),vertex,cap(50),streets), bags:new Herd(g(s.bags),vertex,cap(60),streets),
    signalLight:new Herd(new T.SphereGeometry(.12,8,6),new T.MeshBasicMaterial(),cap(110)*2,streets,false),
    car:new Herd(g(s.car),mats.carPaint,60,streets), beam:new Herd(g(s.beam),mats.glow,60,streets,false),
    body:new Herd(c.body,vertex,150), skin:new Herd(c.skin,vertex,150), leg:new Herd(c.leg,vertex,300),
    train:new Herd(train.body,mats.train,72), trainLight:new Herd(train.light,mats.glow,72,scene,false), leafA:new Herd(train.leafA,mats.train,144,scene,false), leafB:new Herd(train.leafB,mats.train,144,scene,false), trainGlass:new Herd(train.glass,mats.glass,72,scene,false)
  };
}
function placeProps(){
  const ready=world.tiles.size;
  if(Math.hypot(P.x-propSpot.x,P.z-propSpot.z)<24 && ready===propTiles) return;
  propSpot={x:P.x,z:P.z}; propTiles=ready;
  const R=thin?85:phone?140:235, found=[];
  for(let x=P.x-R;x<=P.x+R+world.CELL;x+=world.CELL) for(let z=P.z-R;z<=P.z+R+world.CELL;z+=world.CELL)
    for(const p of world.at("prop",x,z)){ const d=Math.hypot(p.x-P.x,p.z-P.z); if(d<R) found.push([d,p]); }
  found.sort((a,b)=>a[0]-b[0]);
  for(const k of ["parked","trunk","tree","treeFar","lamp","bulb","signal","hydrant","bags"]) herds[k].clear();
  lights.length=0;
  closeCars.length=0;
  for(const [d,p] of found){
    if(p.kind==="car"){ if(p.taken) continue; if(d<(phone?26:40)) closeCars.push(p); else herds.parked.add(p.x,0,p.z,p.angle,paintOf(p.seed)); }
    else if(p.kind==="tree"){ const tall=.78+p.seed*.5; herds.trunk.add(p.x,0,p.z,p.angle,0xffffff,tall); herds[d<(phone?45:80) && herds.tree.n<herds.tree.max?"tree":"treeFar"].add(p.x,0,p.z,p.angle,LEAF[Math.floor(p.seed*89)%LEAF.length],tall); }
    else if(p.kind==="lamp"){ herds.lamp.add(p.x,0,p.z,p.angle); herds.bulb.add(p.x,0,p.z,p.angle); }
    else if(p.kind==="signal"){ herds.signal.add(p.x,0,p.z,p.angle); lights.push(p); }
    else herds[p.kind].add(p.x,0,p.z,p.angle);
  }
  for(const k of ["parked","trunk","tree","treeFar","lamp","bulb","signal","hydrant","bags"]) herds[k].done();
}
const lights=[], closeCars=[];
// Avenue directions share one phase, cross streets the other. Manhattan's grid leans 29 degrees.
const isAvenue=angle=>Math.abs(Math.cos(angle-.506))>.707;
function green(angle){ const t=(performance.now()/1000)%36; return isAvenue(angle)?t<16:t>=18 && t<34; }
const cars=[], walkers=[];
const drivable=e=>!e.gone && !SMALL.has(e.cls) && e.len>4;
function randomEdge(near,far,ok){
  const a=Math.random()*7, d=near+Math.random()*(far-near);
  const hit=world.nearestRoad(P.x+Math.cos(a)*d,P.z+Math.sin(a)*d,0,false,1);
  return hit && ok(hit.edge) && Math.hypot(hit.x-P.x,hit.z-P.z)>near*.7?hit.edge:null;
}
function nextEdge(node,from,ok,oneway){
  const choices=node.edges.filter(e=>e!==from && ok(e) && (!oneway || !e.oneway || e.a===node));
  return choices[Math.floor(Math.random()*choices.length)];
}
function dress(){ const color=Math.random()<.38?TAXI:PAINT[Math.floor(Math.random()*PAINT.length)]; return {color,type:typeOf(Math.random(),color)}; }
function traffic(dt){
  const max=phone?22:46;
  if(cars.length<max){
    const e=randomEdge(cars.length<max*.6?20:110,220,drivable);
    if(e){ const back=!e.oneway && Math.random()<.5; const s=Math.random()*e.len; if(!cars.some(c=>c.e===e && Math.abs(c.s-s)<9)) cars.push({e,back,s,v:6,...dress(),top:8+Math.random()*4,x:0,z:0,angle:null,wait:0}); }
  }
  garage.begin(); for(const p of closeCars){ const color=paintOf(p.seed); garage.put(typeOf(p.seed,color),p.x,0,p.z,p.angle,color); }
  for(let i=cars.length-1;i>=0;i--){
    const c=cars[i];
    if(!c.e || c.stun>0){ if(c.stun>0){ c.stun-=dt; if(c.e && c.stun<=0){ c.hit=false; } } if(Math.hypot(c.x-P.x,c.z-P.z)>270){ cars.splice(i,1); continue; } garage.put(c.type,c.x,c.y,c.z,c.angle,c.color); continue; }
    if(c.e.gone || Math.hypot(c.x-P.x,c.z-P.z)>270 && c.angle!==null || c.wait>45){ cars.splice(i,1); continue; }
    const left=c.e.len-c.s, end=c.back?c.e.a:c.e.b, busy=end.edges.length>2 && end.edges.some(e=>e!==c.e && drivable(e) && e.w>=9);
    let goal=c.top;
    if(busy){ const stop=left-9; if(stop>-1 && stop<26 && !green(c.angle||0)) goal=Math.min(goal,Math.max(0,stop)*.7); }
    const dx=Math.sin(c.angle||0), dz=-Math.cos(c.angle||0);
    const mind=(x,z,gap)=>{ const f=(x-c.x)*dx+(z-c.z)*dz, o=Math.abs((x-c.x)*-dz+(z-c.z)*dx); if(f>0 && f<24 && o<1.7) goal=Math.min(goal,Math.max(0,f-gap)*.8); };
    for(const o of cars) if(o!==c && o.angle!==null) mind(o.x,o.z,6.5);
    if((mode==="walk"||mode==="drive") && Math.abs(P.y-c.y)<2) mind(P.x,P.z,mode==="drive"?6.5:5); for(const k of G.cops) mind(k.x,k.z,7);
    c.v+=clamp(goal-c.v,-9*dt,3*dt); c.wait=c.v<.2?c.wait+dt:0;
    c.s+=Math.max(0,c.v)*dt;
    if(c.s>=c.e.len){
      const next=nextEdge(end,c.e,drivable,true);
      if(!next){ cars.splice(i,1); continue; }
      c.s-=c.e.len; c.back=next.b===end && next.a!==end; c.e=next;
    }
    const p=pointAt(c.e.pts,c.back?c.e.len-c.s:c.s), angle=p.angle+(c.back?Math.PI:0);
    const lane=c.e.oneway?(c.e.w>14?((c.color*7)%3-1)*3.1:0):Math.max(1.7,(c.e.w/2-2.2)/2);
    const tx=p.x+Math.cos(angle)*lane, tz=p.z+Math.sin(angle)*lane;
    if(c.angle===null){ c.x=tx; c.z=tz; c.angle=angle; }
    const ease=1-Math.exp(-dt*Math.max(3,c.v*.75));
    c.x+=(tx-c.x)*ease; c.z+=(tz-c.z)*ease; c.y=p.y; c.angle+=turnTo(c.angle,angle)*ease;
    garage.put(c.type,c.x,c.y,c.z,c.angle,c.color);
    if(mode==="walk" && c.v>2.5 && Math.abs(P.y-c.y)<1){
      const f=(P.x-c.x)*Math.sin(c.angle)-(P.z-c.z)*Math.cos(c.angle), o=(P.x-c.x)*Math.cos(c.angle)+(P.z-c.z)*Math.sin(c.angle);
      if(Math.abs(f)<2.7 && Math.abs(o)<1.2 && P.y<1.2){ P.kx=Math.sin(c.angle)*c.v+Math.cos(c.angle)*Math.sign(o)*3; P.kz=-Math.cos(c.angle)*c.v+Math.sin(c.angle)*Math.sign(o)*3; P.vy=3.4; c.v=0; toast("Watch the traffic!"); sound?.horn(); }
    }
  }
  herds.signalLight.clear();
  for(const p of lights){
    // The arm hangs 3.4 m to the left of the pole; its lamp faces oncoming cars.
    const c=Math.cos(p.angle), n=Math.sin(p.angle), go=green(p.angle);
    for(const e of [-1,1]) herds.signalLight.add(p.x-c*3.4+n*e*.17,go?4.72:5.3,p.z-n*3.4-c*e*.17,0,go?0x2bff88:0xff4a2e);
  }
  herds.signalLight.done();
}
const strollable=e=>!e.gone && !FAST.has(e.cls) && e.cls!=="service" && e.len>4 && !(e.bridge && e.cls!=="path" && e.cls!=="pedestrian");
const SEATED=new T.Vector3(1.05,.56,1.05);
function putPerson(x,y,z,angle,look,phase,stride,seated=false,fall=0){
  const tall=.92+look%7*.022, near=Math.hypot(x-camera.position.x,z-camera.position.z)<(phone?26:34), id=near && folk.pick(look);
  if(id && folk.put(id,x,y,z,angle,seated?"sit":stride>1?"run":stride?"walk":["idle","phone","look","talk"][look%4],stride?phase:(look%97)/40+performance.now()/4000,undefined,0,fall,.97+look%5*.015)) return;
  herds.body.add(x,y-(seated ? .42 : 0),z,angle,COATS[look%COATS.length],tall); herds.skin.add(x,y-(seated ? .42 : 0),z,angle,SKINS[look%SKINS.length],tall);
  for(const e of [-1,1]) herds.leg.add(x+Math.cos(angle)*e*.1,y+(seated ? .47 : .9)*tall,z+Math.sin(angle)*e*.1,angle,0xffffff,seated?SEATED:tall,seated?1.45:Math.sin(phase)*e*stride);
}
function people(dt){
  for(const h of [herds.body,herds.skin,herds.leg]) h.clear();
  folk.begin();
  if(me && folk.ready && (mode==="walk"||mode==="station")){ const v=P.v, run=v>3.4; folk.put(folk.lead,P.x,P.y,P.z,P.a,run?"walk":"idle",v>.05?P.phase:performance.now()/5000,run?"run":"walk",run?clamp((v-3.4)/1.6,0,1):clamp(v/1.3,0,1)); }
  if(mode==="station" || mode==="ride"){
    for(const p of platformCrowd){
      const q=railAt(trip.track,p.s), a=q.angle, side=p.side;
      if(Math.hypot(q.x-P.x,q.z-P.z)>150) continue;
      putPerson(q.x+Math.cos(a)*side,q.y+1.12,q.z+Math.sin(a)*side,a+(side>0?-1:1)*Math.PI/2+p.turn,p.look,0,0);
    }
    if(train) for(const r of riders){
      const car=carAt(train,r.car), c=Math.cos(car.angle), n=Math.sin(car.angle);
      putPerson(car.x+c*r.x-n*r.z,car.y+CAR.floor,car.z+n*r.x+c*r.z,car.angle+(r.x>0?-1:1)*Math.PI/2,r.look,0,0,r.seat);
    }
  }
  if(!under){
    const max=phone?26:64;
    for(let k=0;k<3 && walkers.length<max;k++){
      const e=randomEdge(walkers.length<max*.6?8:70,120,strollable);
      if(e) walkers.push({e,s:Math.random()*e.len,back:Math.random()<.5,side:Math.random()<.5?-1:1,v:1.1+Math.random()*.6,look:Math.floor(Math.random()*9999),phase:Math.random()*6,off:.9+Math.random()*2});
    }
    for(let i=walkers.length-1;i>=0;i--){
      const w=walkers[i];
      if(w.e.gone){ walkers.splice(i,1); continue; }
      if(w.down>0){ w.down-=dt; const t=w.down>4.6?(5-w.down)/.4:w.down<.7?w.down/.7:1; putPerson(w.x,0,w.z,w.a||0,w.look,0,0,false,-1.5*t); if(w.down<=0) w.v=4.8; continue; }
      w.s+=w.v*dt; w.phase+=folk.ready?w.v*dt/(w.v>3?STRIDE.run:STRIDE.walk):w.v*dt*4.3;
      if(w.s>=w.e.len){
        const end=w.back?w.e.a:w.e.b, next=nextEdge(end,w.e,strollable)||w.e;
        w.s=0; w.back=next.b===end; w.e=next;
      }
      const p=pointAt(w.e.pts,w.back?w.e.len-w.s:w.s), angle=p.angle+(w.back?Math.PI:0), small=SMALL.has(w.e.cls);
      const o=w.side*(small?w.off*.5:w.e.w/2+w.off);
      const tx=p.x+Math.cos(angle)*o, tz=p.z+Math.sin(angle)*o;
      if(w.x===undefined){ w.x=tx; w.z=tz; }
      const ease=1-Math.exp(-dt*3); w.x+=(tx-w.x)*ease; w.z+=(tz-w.z)*ease;
      if(Math.hypot(w.x-P.x,w.z-P.z)>150){ walkers.splice(i,1); continue; }
      w.a=angle; putPerson(w.x,p.y,w.z,angle,w.look,w.phase,w.v>3?1.5:.55);
    }
  }
  for(const h of [herds.body,herds.skin,herds.leg]) h.done();
  drawCrime(dt,performance.now()); garage.end(); folk.end();
}

// ---------- Trains ----------
let train=null, trip=null, platformCrowd=[], riders=[], others=[], otherScan=0;
const carAt=(t,i,lane)=>t.at(REACH-(i+.5)*18.2,lane);
function drawTrains(now,dt){
  for(const k of ["train","trainLight","leafA","leafB","trainGlass"]) herds[k].clear();
  const doorSide=1;
  if(train) for(let i=0;i<CARS;i++){
    const c=carAt(train,i);
    herds.train.add(c.x,c.y,c.z,c.angle,0xffffff,1,c.pitch); herds.trainLight.add(c.x,c.y,c.z,c.angle,0xffffff,1,c.pitch); herds.trainGlass.add(c.x,c.y,c.z,c.angle,0xffffff,1,c.pitch);
    const slide=train.doors*.62;
    for(const [h,s] of [["leafA",1],["leafB",-1]]) herds[h].add(c.x+Math.sin(c.angle)*slide*s,c.y,c.z-Math.cos(c.angle)*slide*s,c.angle,0xffffff,1,c.pitch);
  }
  // Everyone else's trains run on a fixed clock, so they pass whether or not you look.
  if(now>otherScan){
    otherScan=now+500; others=[];
    for(const track of TRACKS) for(const dir of [1,-1]){
      if(under && track!==trip?.track) continue;
      const gap=2600, count=Math.floor(track.length/gap);
      for(let k=0;k<count;k++){
        const u=(now/1000*13+k*gap+track.index*777)%(count*gap), s=dir>0?u:track.length-u, p=spot(track,s);
        const away=Math.hypot(p[0]-focus.x,p[2]-focus.z);
        if(away>(phone?420:640) || (!under && p[1]<-1)) continue;
        others.push({track,dir,k,count,gap,away,x:p[0],z:p[2],y:p[1]});
      }
    }
    others.sort((a,b)=>a.away-b.away);
    others=others.filter((o,i)=>!others.slice(0,i).some(q=>Math.hypot(q.x-o.x,q.z-o.z)<175 && q.dir===o.dir)).slice(0,5);
  }
  for(const o of others){
    const u=(now/1000*13+o.k*o.gap+o.track.index*777)%(o.count*o.gap);
    if(train && o.track.index!==undefined){
      const p=spot(o.track,o.dir>0?u:o.track.length-u), q=train.at();
      const same=Math.cos((railAt(o.track,o.dir>0?u:o.track.length-u).angle+(o.dir>0?0:Math.PI))-q.angle)>0;
      if(same && Math.hypot(p[0]-q.x,p[2]-q.z)<320) continue;
    }
    for(let i=0;i<CARS;i++){
      const uu=u+REACH-(i+.5)*18.2, p=railAt(o.track,o.dir>0?uu:o.track.length-uu), angle=p.angle+(o.dir>0?0:Math.PI);
      const x=p.x+Math.cos(angle)*LANE, z=p.z+Math.sin(angle)*LANE;
      if(!under && p.y<-2) continue;
      herds.train.add(x,p.y,z,angle,0xffffff,1,p.pitch*o.dir); herds.trainLight.add(x,p.y,z,angle,0xffffff,1,p.pitch*o.dir);
      for(const h of ["leafA","leafB"]) herds[h].add(x,p.y,z,angle,0xffffff,1,p.pitch*o.dir);
    }
  }
  for(const k of ["train","trainLight","leafA","leafB","trainGlass"]) herds[k].done();
}
function fillPlatform(t){
  platformCrowd=[]; riders=[];
  for(const [id,at] of t.track.st) for(let i=0;i<(phone?9:18);i++){
    const r=hash(at+i*37,i*91+t.track.index), q=hash(i*53,at+i);
    platformCrowd.push({s:at-68+r*136,side:(q<.7?1:-1)*(t.dir>0?1:-1)*(5.7+hash(i,at)*1.1),look:Math.floor(r*9999),turn:(q-.5)*1.6});
  }
  for(let car=0;car<3;car++) for(let i=0;i<(phone?6:11);i++){
    const r=hash(car*31+i,i*77+5), seat=i%4!==3;
    riders.push({car,x:seat?(i%2?1:-1)*(CAR.wide-.4):(r-.5)*.5,z:seat?[-8.1,-4.6,-4,-.5,0,.5,4.1,4.6,8.1][Math.floor(r*9)]:-7+r*14,look:Math.floor(r*9999),seat});
  }
}

// ---------- The rider ----------
const P={x:0,y:0,z:0,a:.5,v:0,vy:0,kx:0,kz:0,phase:0,lx:0,lz:0,car:0,air:false};
const cam={yaw:.5,pitch:.16,dist:4.4,idle:0,x:0,y:300,z:0,ready:false};
let mode="air", under=false, me, view="Chase", input={x:0,y:0,run:false,go:0}, dropping=null, orbit={x:0,z:0,name:""};
const LOOKS={skin:["#ffdfbc","#f3bb8d","#e69b6b","#c07b53","#905335","#573321","#a68add"],hair:["#19202c","#50352e","#934428","#e6b558","#dad8ce","#c65295","#348ab5"],
  jacket:["#12888f","#ef5b45","#f2b83c","#4f5fbf","#ec5c94","#41434b","#f0e5cc"],phones:["#ffd453","#6dfbe4","#fb7195","#faf8ee","#273346"]};
// ---------- The first-person N train (index.html) ----------
// Both games read one save, game/state.js: one wallet, one clock. Walking up from a platform opens city.html?stop=R04; walking back down into any
// N stop moves the save there, so the ride's own "Keep riding" button picks it up.
const LEADS={commuter:"f17",hustler:"m18",cop:"m12"};
const N_STOPS=["R01","R03","R04","R05","R06","R08","R09","R11","R13","R14","R15","R16","R17","R20","Q01","R31","R36","R41","N02","N03","N04","N05","N06","N07","N08","N09","N10","D43"];
function savedRide(){ const {ride}=SaveGame.read(); return ride && LEADS[ride.role]?ride:null; }
function boardRide(id){
  const stop=N_STOPS.indexOf(id), old=savedRide();
  SaveGame.update(w=>{
    w.minutes=Math.max(w.minutes,minutes); if(!old) w.cash=Math.max(w.cash,5);
    w.ride=old?{...old,stop,start:Math.min(old.start,stop)}:{role:"hustler",stop,start:stop,S:{}};
  });
  location.href="index.html";
}
function savedLook(){
  let p={};
  try{ p=JSON.parse(localStorage.getItem("astoria-ride:city-v1")||"{}").player||{}; }catch(error){ console.warn("No saved rider",error); }
  const pick=(k,d)=>LOOKS[k][p[k]]||LOOKS[k][d];
  return {skin:pick("skin",2),hair:pick("hair",0),jacket:pick("jacket",0),phones:pick("phones",0),style:Number.isInteger(p.style)?p.style:0,glasses:p.glasses===1};
}
function walk(dt){
  const size=Math.min(1,Math.hypot(input.x,input.y));
  const goal=size*(input.run?8.2:size>.86 && phone?5.6:3.3);
  P.v+=clamp(goal-P.v,-22*dt,14*dt);
  if(size>.08){
    const want=cam.yaw+Math.atan2(input.x,input.y);
    P.a+=turnTo(P.a,want)*Math.min(1,dt*11);
  }
  P.kx*=Math.exp(-dt*3); P.kz*=Math.exp(-dt*3);
  let dx=(Math.sin(P.a)*P.v+P.kx)*dt, dz=(-Math.cos(P.a)*P.v+P.kz)*dt;
  P.phase+=folk?.ready?P.v*dt/mix(STRIDE.walk,STRIDE.run,clamp((P.v-3.4)/1.6,0,1)):P.v*dt*(P.v>4?2.1:3.1);
  return [dx,dz,size];
}
function onStreet(dt){
  const [dx,dz]=walk(dt), steps=Math.ceil(Math.hypot(dx,dz)/.3)||1;
  for(let i=0;i<steps;i++){
    for(const [mx,mz] of [[dx/steps,0],[0,dz/steps]]){
      const hit=world.collide(P.x+mx,P.z+mz,.42,P.y);
      if(Math.hypot(hit.x-P.x,hit.z-P.z)>1.2) continue;
      if(world.surface(hit.x,hit.z,P.y,.1)===null) continue;
      P.x=hit.x; P.z=hit.z;
    }
  }
  aroundCars();
  const floor=world.surface(P.x,P.z,P.y,.3)??0;
  P.vy-=21*dt; P.y+=P.vy*dt;
  P.air=P.y>floor+.08;
  if(P.y<=floor || (P.vy<=0 && P.y-floor<.5 && !P.air)){ P.y=floor; P.vy=0; P.air=false; }
}
// Platform and train positions are kept relative to the track, so curves just work.
function onPlatform(dt){
  const [dx,dz]=walk(dt), t=trip, q=railAt(t.track,P.s);
  const c=Math.cos(q.angle), n=Math.sin(q.angle), side=t.dir>0?1:-1;
  let s=P.s+dx*n-dz*c, lat=P.lat+(dx*c+dz*n)*side;
  const at=t.track.st.find(([id])=>id===t.id)[1], outer=q.y<-1?7.7:6.6;
  s=clamp(s,at-74,at+74);
  const door=doorNear();
  const inner=door && train.doors>.8?3.2:4.05;
  lat=clamp(lat,inner,outer);
  P.s=s; P.lat=lat;
  const p=railAt(t.track,s);
  P.x=p.x+Math.cos(p.angle)*lat*side; P.z=p.z+Math.sin(p.angle)*lat*side; P.y=p.y+1.12;
  if(door && lat<3.5) board(door);
}
function doorNear(){
  if(!train || train.state!=="open" || train.stop.id!==trip.id) return null;
  let best=null;
  for(let i=0;i<CARS;i++) for(const d of CAR.doors){
    const gap=Math.abs(train.s(train.u+REACH-(i+.5)*18.2-d)-P.s);
    if(gap<.75 && (!best || gap<best.gap)) best={car:i,z:d,gap};
  }
  return best;
}
function board(door){
  if(!train || train.state!=="open") return;
  if(!door){
    let best=null;
    for(let i=0;i<CARS;i++) for(const d of CAR.doors){ const gap=Math.abs(train.s(train.u+REACH-(i+.5)*18.2-d)-P.s); if(!best || gap<best.gap) best={car:i,z:d,gap}; }
    door=best;
  }
  mode="ride"; P.car=door.car; P.lx=.35; P.lz=door.z; P.v=0;
  for(const r of riders) r.car=P.car+(r.car%3)-1<0?r.car%3:Math.min(CARS-1,P.car+(r.car%3)-1);
  cam.lookYaw=0; cam.lookPitch=0; cam.idle=9;
  toast("On board: "+train.track.r+" to "+stopName(train.end.id));
  setView(view); controls();
}
function alight(){
  if(!train || train.state!=="open") return;
  const id=train.stop.id;
  trip={track:train.track,dir:train.dir,id};
  P.s=train.s(train.u+REACH-(P.car+.5)*18.2-(mode==="ride"?P.lz:0)); P.lat=4.7; P.v=0;
  train.manual=false; mode="station"; view="Chase";
  const q=railAt(trip.track,P.s); P.a=cam.yaw=q.angle+(trip.dir>0?.35:Math.PI+.35); cam.pitch=.12; cam.ready=false;
  toast(stopName(id)); controls();
}
function inTrain(dt){
  const c=carAt(train,P.car);
  if(view==="Inside"){
    const size=Math.hypot(input.x,input.y);
    if(size>.1 && !train.manual){
      const a=cam.lookYaw+Math.atan2(input.x,input.y), v=1.7*Math.min(1,size)*dt;
      const open=train.state==="open" && train.doors>.8 && CAR.doors.some(d=>Math.abs(P.lz-d)<.6);
      P.lx=clamp(P.lx+Math.sin(a)*v,-.72,open?1.75:.72); P.lz=clamp(P.lz-Math.cos(a)*v,-8.3,8.3);
      if(open && P.lx>1.6) return alight();
    }
  }
  P.x=c.x+Math.cos(c.angle)*P.lx-Math.sin(c.angle)*P.lz; P.z=c.z+Math.sin(c.angle)*P.lx+Math.cos(c.angle)*P.lz; P.y=c.y+CAR.floor; P.a=c.angle;
}

// ---------- Camera ----------
function sightline(x0,y0,z0,x1,y1,z1){
  // How far back the camera can sit before a wall gets between it and the rider.
  let best=1;
  const len=Math.hypot(x1-x0,z1-z0), seen=new Set();
  for(let d=0;d<=len+world.CELL/2;d+=world.CELL/2) for(const w of world.at("wall",x0+(x1-x0)*Math.min(1,d/len),z0+(z1-z0)*Math.min(1,d/len))){
    if(seen.has(w)) continue; seen.add(w);
    const rx=x1-x0, rz=z1-z0, sx=w.bx-w.ax, sz=w.bz-w.az, k=rx*sz-rz*sx;
    if(Math.abs(k)<1e-6) continue;
    const t=((w.ax-x0)*sz-(w.az-z0)*sx)/k, u=((w.ax-x0)*rz-(w.az-z0)*rx)/k;
    if(t>0 && t<best && u>=0 && u<=1) best=t;
  }
  return best;
}
function aim(dt,now){
  cam.idle+=dt;
  if(mode==="drive" && cam.ready && cam.carX!==undefined){ const mx=G.car.x-cam.carX, mz=G.car.z-cam.carZ; if(Math.hypot(mx,mz)<12){ cam.x+=mx; cam.z+=mz; cam.look=[cam.look[0]+mx,cam.look[1],cam.look[2]+mz]; } }
  if(mode==="drive"){ cam.carX=G.car.x; cam.carZ=G.car.z; } else cam.carX=undefined;
  let to, look, snap=1-Math.exp(-dt*12);
  if(mode==="air"){
    const a=now/26000;
    to=[orbit.x+Math.cos(a)*560,300,orbit.z+Math.sin(a)*560]; look=[orbit.x,70,orbit.z]; snap=cam.ready?1-Math.exp(-dt*1.6):1;
  }else if(mode==="ride" && view!=="Inside"){
    const head=train.at(REACH), dark=head.y<-1;
    if(view==="Cab"){
      const p=train.at(REACH-1.0), a=p.angle+cam.lookYaw;
      to=[p.x+Math.cos(p.angle)*-.2,p.y+2.62,p.z+Math.sin(p.angle)*-.2]; look=[to[0]+Math.sin(a)*10,to[1]-.35+Math.sin(p.pitch)*10-Math.sin(cam.lookPitch)*10,to[2]-Math.cos(a)*10]; snap=1;
    }else if(dark){
      // Tunnels are tight, so the chase camera hangs just ahead of the roofline.
      const back=train.at(REACH-3), ahead=train.at(REACH+20,0);
      to=[back.x-Math.cos(back.angle)*2.4,back.y+4.05,back.z-Math.sin(back.angle)*2.4]; look=[ahead.x,ahead.y+2.2,ahead.z]; snap=1;
    }else{
      const a=head.angle+cam.lookYaw, r=30, up=9.5+cam.lookPitch*26, mid=train.at(REACH-12), o=Math.abs(cam.lookYaw)>.5?0:-3.4;
      to=[mid.x-Math.sin(a)*r+Math.cos(a)*o,mid.y+Math.max(4,up),mid.z+Math.cos(a)*r+Math.sin(a)*o];
      const front=train.at(REACH+(Math.abs(cam.lookYaw)>.5?-10:18)); look=[front.x,front.y+3,front.z]; snap=1-Math.exp(-dt*5);
    }
  }else if(mode==="drive"){
    const c=G.car, back=cam.idle>1.4 && Math.abs(c.v)>2; if(back) cam.lookYaw*=Math.exp(-dt*3);
    const a=c.a+(cam.lookYaw||0)+(c.v<-2?0:0), r=mix(5.9,7.4,clamp(Math.abs(c.v)/36,0,1))*(innerWidth<innerHeight?1.4:1), k=Math.max(.25,sightline(c.x,0,c.z,c.x-Math.sin(a)*r,0,c.z+Math.cos(a)*r)*.92), j=G.shake*.35;
    to=[c.x-Math.sin(a)*r*k+(Math.random()-.5)*j,c.y+1.0+(1.35+(cam.lookPitch||0)*4)*k+.5+(Math.random()-.5)*j,c.z+Math.cos(a)*r*k]; look=[c.x+Math.sin(a)*4,c.y+1.25,c.z-Math.cos(a)*4]; snap=1-Math.exp(-dt*9);
    camera.fov+=((innerWidth<innerHeight?72:58)+Math.abs(c.v)*.42-camera.fov)*Math.min(1,dt*4); camera.updateProjectionMatrix();
  }else if(mode==="ride"){
    const a=P.a+cam.lookYaw, eye=P.y+1.66;
    to=[P.x,eye,P.z]; look=[P.x+Math.sin(a)*10,eye-Math.sin(cam.lookPitch)*10,P.z-Math.cos(a)*10]; snap=1;
  }else{
    // Over-the-shoulder. It drifts back behind the rider when left alone.
    if(cam.idle>1.1 && P.v>1) cam.yaw+=turnTo(cam.yaw,P.a)*Math.min(1,dt*1.5);
    const head=[P.x,P.y+1.62,P.z], d=under?3.3:mix(3.9,5.6,clamp(P.v/8,0,1)), cp=Math.cos(cam.pitch);
    const sx=Math.cos(cam.yaw)*.55, sz=Math.sin(cam.yaw)*.55;
    let bx=head[0]+sx-Math.sin(cam.yaw)*d*cp, bz=head[2]+sz+Math.cos(cam.yaw)*d*cp;
    let k=mode==="walk"?sightline(head[0],0,head[2],bx,0,bz):1;
    if(mode==="station"){
      // Keep the lens off the platform walls and out of the track pit.
      const q=railAt(trip.track,P.s), lat=(bx-q.x)*Math.cos(q.angle)+(bz-q.z)*Math.sin(q.angle), mine=(P.x-q.x)*Math.cos(q.angle)+(P.z-q.z)*Math.sin(q.angle);
      const e=Math.sign(mine), a=lat*e, m=mine*e, wall=under?7.9:30;
      if(a>wall) k=clamp((wall-m)/(a-m),.12,1);
      if(a<3.95) k=clamp((m-3.95)/(m-a),.2,1);
    }
    k=k<1?Math.max(.12,k*.9):1;
    to=[head[0]+(bx-head[0])*k,Math.max(P.y+.25,head[1]+.12+Math.sin(cam.pitch)*d*k),head[2]+(bz-head[2])*k];
    if(under) to[1]=Math.min(to[1],P.y+3.2);
    look=[head[0]+sx*k,head[1],head[2]+sz*k]; snap=dropping?1:1-Math.exp(-dt*18);
    if(dropping){
      dropping.t=Math.min(1,dropping.t+dt/2.7);
      const e=1-(1-dropping.t)**3;
      to=to.map((v,i)=>mix(dropping.from[i],v,e)); look=look.map((v,i)=>mix(dropping.look[i],v,Math.min(1,e*1.15)));
      if(dropping.t>=1) dropping=null;
    }
  }
  cam.x+=(to[0]-cam.x)*snap; cam.y+=(to[1]-cam.y)*snap; cam.z+=(to[2]-cam.z)*snap;
  if(!cam.ready || Math.hypot(to[0]-cam.x,to[2]-cam.z)>400){ [cam.x,cam.y,cam.z]=to; cam.ready=true; cam.look=look; }
  if(mode==="walk" || mode==="station") cam.look=look; else cam.look=cam.look.map((v,i)=>v+(look[i]-v)*snap);
  camera.position.set(cam.x,cam.y,cam.z);
  camera.lookAt(...cam.look);
}
function setUnder(){
  const now=mode==="station"||mode==="ride"?(mode==="ride" && view!=="Inside"?train.at(REACH).y:P.y-1.12)<-2.6:false;
  if(now===under && setUnder.done) return;
  setUnder.done=true;
  under=now; streets.visible=!under; below.visible=under; otherScan=0;
  const t=TIMES[clock];
  sun.intensity=under?0:t.power; sun.castShadow=!under && shadows;
  ambient.intensity=under?2.0:t.fill;
  ambient.color.set(under?0xf4f3ee:t.up); ambient.groundColor.set(under?0x56565e:t.down);
  scene.background=under?new T.Color(0x101117):null;
  mats.train.envMapIntensity=under ? .12 : .75;
  scene.fog.color.set(under?0x15151c:t.fog); scene.fog.density=under ? .0085 : t.haze;
}
let shadows=true, thin=false; // thin is the last step down on a slow phone: shorter view, fewer things

// ---------- Going places ----------
const fade=on=>new Promise(done=>{ $("fade").classList.toggle("on",on); setTimeout(done,on?360:60); });
let landing=0;
async function dropAt(x,z,name,swoop=true){
  const ticket=++landing;
  G.car=null; G.cops.length=G.officers.length=0;
  train=trip=null; platformCrowd=[]; riders=[];
  // The map loads around the player, so move there while the screen is dark.
  if(!swoop){ await fade(true); P.x=x; P.z=z; P.y=0; }
  focus.x=x; focus.z=z; wantTiles();
  if(swoop){ orbit={x,z,name}; mode="air"; controls(); }
  const began=performance.now();
  let warned=false;
  while(!tileReady(x,z)){
    if(ticket!==landing) return;
    if(!warned && performance.now()-began>25000){
      // Nothing to stand on yet: wait in the air and drop in once the block arrives.
      warned=true; problem("This block is slow to load. You'll drop in as soon as it's here.");
      if(!swoop){ swoop=true; orbit={x,z,name}; mode="air"; controls(); await fade(false); }
    }
    await new Promise(r=>setTimeout(r,80));
  }
  if(ticket!==landing) return;
  const road=world.nearestRoad(x,z,0,true,8);
  let angle=0;
  if(road){
    angle=Math.atan2(road.seg.bx-road.seg.ax,-(road.seg.bz-road.seg.az));
    const o=road.seg.w/2+1.3, side=((x-road.x)*Math.cos(angle)+(z-road.z)*Math.sin(angle))>=0?1:-1;
    let spotAt=world.collide(road.x+Math.cos(angle)*o*side,road.z+Math.sin(angle)*o*side,.5);
    if(SMALL.has(road.seg.cls) || Math.hypot(spotAt.x-road.x,spotAt.z-road.z)>o+3) spotAt=road;
    P.x=spotAt.x; P.z=spotAt.z; P.y=road.y;
  }else{ P.x=x; P.z=z; P.y=0; }
  stand(angle,swoop);
  if(!swoop) await fade(false);
  if(name) toast(name);
}
function stand(angle,swoop){
  P.v=P.vy=P.kx=P.kz=0; P.a=cam.yaw=angle; cam.pitch=.13; cam.idle=0; mode="walk"; view="Chase"; cars.length=walkers.length=0; propSpot.x=1e9;
  if(swoop && cam.ready) dropping={t:0,from:[cam.x,cam.y,cam.z],look:[...cam.look]};
  else cam.ready=false;
  controls();
}
function openBoard(k){
  $("boardName").textContent=k.name;
  $("trains").replaceChildren(...servicesAt(k.id).map(service=>{
    const b=document.createElement("button"), dot=document.createElement("b"), text=document.createElement("span"), small=document.createElement("small");
    dot.textContent=service.track.r; dot.className=service.track.r.length>1?"long":""; dot.style.background=service.track.c; dot.style.color=service.track.t;
    const after=service.dir>0?service.track.st[service.index+1]:[...service.track.st].reverse()[service.index+1];
    text.textContent="To "+service.to; small.textContent="Next stop: "+stopName(after[0]); text.append(small);
    b.append(dot,text); b.onclick=()=>{ $("board").close(); goDown(k,service); };
    return b;
  }));
  const n=N_STOPS.indexOf(k.id);
  if(n>=0 && n<N_STOPS.length-1){
    const b=document.createElement("button"), dot=document.createElement("b"), text=document.createElement("span"), small=document.createElement("small");
    dot.textContent="N"; dot.style.background="#fccc0a"; dot.style.color="#111"; text.textContent="Survive the N, first person"; small.textContent="Riders, muggers and platform jobs to Coney Island"; text.append(small);
    b.append(dot,text); b.onclick=()=>boardRide(k.id); $("trains").prepend(b);
  }
  $("board").showModal();
}
async function goDown(k,{track,dir,index}){
  landing++;
  await fade(true); intoSubway();
  trip={track,dir,id:k.id};
  const at=track.st.find(([id])=>id===k.id)[1];
  train=new Train(track,dir,index,330); fillPlatform(train);
  P.s=at+(hash(at,3)-.5)*60; P.lat=5.4; P.v=0; mode="station"; view="Chase";
  const q=railAt(track,P.s); P.a=cam.yaw=q.angle+(dir>0?0:Math.PI)-.5; cam.pitch=.1; cam.ready=false;
  onPlatform(0); focus.x=P.x; focus.z=P.z;
  for(let i=0;i<6;i++) updateStructures(train);
  controls(); await fade(false);
}
const goUp=()=>climbOut(trip.id);
async function climbOut(id){
  const s=STATIONS[id];
  await fade(true);
  const began=performance.now(), ticket=++landing;
  surfacing=true; focus.x=s.x; focus.z=s.z; wantTiles();
  while(!tileReady(s.x,s.z) && performance.now()-began<20000) await new Promise(r=>setTimeout(r,60));
  surfacing=false;
  if(ticket!==landing) return;
  for(let i=0;i<4;i++) updateStructures(null);
  const door=kiosks.get(id)||doorway(s.x,s.z);
  train=trip=null; platformCrowd=[]; riders=[];
  P.y=0; const hit=world.collide(door.x-Math.sin(door.angle)*9.5,door.z+Math.cos(door.angle)*9.5,.5); P.x=hit.x; P.z=hit.z;
  stand(door.angle+Math.PI,false);
  await fade(false); toast(s.n);
}

// ---------- Screen ----------
let toastTimer;
function toast(text){ $("toast").textContent=text; $("toast").classList.add("on"); clearTimeout(toastTimer); toastTimer=setTimeout(()=>$("toast").classList.remove("on"),2300); }
function setView(v){ view=v; cam.lookYaw=cam.lookPitch=0; cam.idle=9; if(me) me.visible=mode!=="air" && !(mode==="ride"); controls(); }
let action=null, actionKey="";
function offer(key,text,run){
  if(key===actionKey) return;
  actionKey=key; action=run||null;
  $("action").hidden=!run;
  if(run){ const i=document.createElement("i"); i.textContent="E"; $("action").replaceChildren(...(phone?[]:[i]),document.createTextNode(text)); }
}
$("action").onclick=()=>action?.();
function pad(label,{hold,tap,cls=""}){
  const b=document.createElement("button"); b.className="pad "+cls; b.textContent=label;
  if(tap) b.onclick=tap;
  if(hold){
    const off=()=>{ b.classList.remove("held"); hold(false); };
    b.onpointerdown=e=>{ e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add("held"); hold(true); };
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=off;
  }
  return b;
}
function controls(){
  const playing=mode!=="air" || started;
  for(const id of ["top","mini","wallet"]) $(id).hidden=!started;
  $("speed").hidden=!(mode==="ride"||mode==="drive"); if(mode!=="drive" && camera){ camera.fov=innerWidth<innerHeight?72:60; camera.updateProjectionMatrix(); }
  $("viewBtn").hidden=mode!=="ride"; $("viewBtn").textContent=view;
  if(me) me.visible=mode==="walk"||mode==="station";
  const row=(...items)=>{ const d=document.createElement("div"); d.append(...items); return d; }, rows=[];
  if(mode==="ride"){
    if(train.manual) rows.push(row(pad("BRAKE",{hold:on=>{input.go=on?-1:0;}}),pad("GO",{cls:"go",hold:on=>{input.go=on?1:0;}})));
    rows.push(row(pad(train.manual?"Let it drive":"Drive it",{tap:drive}),pad("Horn",{tap:()=>sound?.trainHorn()})));
  }else if(mode==="drive"){
    if(phone) rows.push(row(pad("BRAKE",{hold:on=>{input.go=on?-1:0;}}),pad("GAS",{cls:"go",hold:on=>{input.go=on?1:0;}})));
    rows.push(row(...(phone?[pad("Drift",{hold:on=>{input.hand=on;}})]:[]),pad("Get out",{tap:leaveCar})));
  }else if(phone && (mode==="walk"||mode==="station")){
    rows.push(row(pad("Jump",{tap:jump}),pad("Run",{hold:on=>{input.run=on;}})));
  }
  $("pads").replaceChildren(...rows); $("pads").hidden=!rows.length;
  $("stick").hidden=!(phone && (mode==="walk"||mode==="drive"||mode==="station"||(mode==="ride"&&view==="Inside")));
  input.go=0; input.run=input.hand=false; offer("",null);
}
function drive(){
  if(mode!=="ride") return;
  train.manual=!train.manual; train.throttle=0;
  if(train.manual){ setView("Cab"); toast(phone?"You have the train. Hold GO, brake for the platform.":"You have the train. W to go, S to brake."); }
  else { if(train.left<-1){ train.next=Math.min(train.next+1,train.stops.length-1); } controls(); }
}
const jump=()=>{ if(mode==="walk" && !P.air){ P.vy=6.6; P.air=true; } };
const VIEWS=["Chase","Cab","Inside"];
$("viewBtn").onclick=()=>setView(VIEWS[(VIEWS.indexOf(view)+1)%3]);
$("timeBtn").onclick=()=>{ passTime(SaveGame.skipAhead(minutes)-minutes); setUnder(); hudAt=0; toast(TIMES[clock].name+" · "+SaveGame.clockText(minutes)); };
$("jobBtn").onclick=newJob;
$("soundBtn").onclick=()=>{ const on=$("soundBtn").getAttribute("aria-pressed")!=="true"; $("soundBtn").setAttribute("aria-pressed",String(on)); $("soundBtn").textContent=on?"Sound":"Muted"; sound?.mute(!on); };
let hudAt=0;
function hud(now){
  if(now<hudAt || !started) return;
  hudAt=now+160;
  const time=SaveGame.clockText(minutes); if($("timeBtn").textContent!==time) $("timeBtn").textContent=time;
  const st=stars(); $("stars").textContent="★".repeat(st)+"☆".repeat(5-st); $("stars").classList.toggle("hot",st>0); $("cash").textContent="$"+G.cash.toLocaleString();
  const jb=G.job; $("jobBtn").textContent=jb?"Drop job":"Get a job"; $("job").hidden=!jb; if(jb){ const d=Math.hypot(jb.at.x-P.x,jb.at.z-P.z), l=Math.max(0,Math.ceil(jb.left)); $("job").textContent=`${jb.title} · ${jb.to.n} · ${(d/1609).toFixed(1)} mi · ${Math.floor(l/60)}:${String(l%60).padStart(2,"0")} · $${jb.pay}`; }
  const badge=$("badge");
  const show=(r,back,ink,a,b)=>{ badge.textContent=r; badge.style.background=back; badge.style.color=ink; badge.style.fontSize=r.length>1?"14px":""; $("where").textContent=a; $("sub").textContent=b; };
  const feet=m=>m<160?Math.round(m*3.281/10)*10+" ft":(m/1609).toFixed(1)+" mi";
  if(mode==="walk"){
    const road=world.nearestRoad(P.x,P.z,P.y,false,1);
    let k=null;
    for(const s of kiosks.values()){ const d=Math.hypot(s.x-P.x,s.z-P.z); if(!k || d<k.d) k={...s,d}; }
    let cross="";
    if(road) for(const n of [road.edge.a,road.edge.b].sort((a,b)=>Math.hypot(a.x-P.x,a.z-P.z)-Math.hypot(b.x-P.x,b.z-P.z))){ const other=n.edges.find(e=>e.name && e.name!==road.edge.name); if(other){ cross=other.name; break; } }
    const r=k?.routes[0]||{r:"NY",c:"#ffd21f",t:"#0a0f16"};
    show(r.r,r.c,r.t,road?.edge.name?road.edge.name+(cross?" & "+cross:""):"New York City",k?`${k.name} station · ${feet(k.d)}`:"Open the map to find a station");
    const ride=carNear();
    if(k && k.d<6) offer("enter"+k.id,"Enter "+k.name,()=>openBoard(k)); else if(ride) offer(ride.moving?"jack":"take",ride.moving?"Jack this car":"Take this car",takeCar); else offer("",null);
  }else if(mode==="drive"){
    const road=world.nearestRoad(P.x,P.z,P.y,false,1), names={sedan:"Sedan",coupe:"Coupe",suv:"SUV",van:"Van",taxi:"Yellow cab",police:"Cruiser"};
    show("NY","#ffd21f","#0a0f16",road?.edge.name||"New York City",names[G.car.type]); $("mph").textContent=Math.round(Math.abs(G.car.v)*2.237); offer("",null);
  }else if(mode==="station"){
    const t=train.track, here=train.stop?.id===trip.id;
    show(t.r,t.c,t.t,stopName(trip.id),train.state==="open"&&here?"Train is here. Doors are open.":here?`${t.r} to ${stopName(train.end.id)} · ${Math.max(1,Math.round(train.left/14))} sec away`:"Next train is coming");
    if(train.state==="open" && here) offer("board","Get on the "+t.r,()=>board()); else offer("up","Go up to the street",goUp);
  }else if(mode==="ride"){
    const t=train.track, open=train.state==="open";
    show(t.r,t.c,t.t,stopName(train.stop.id),open?"Doors are open":`Next stop · ${feet(Math.max(0,train.left))} · to ${stopName(train.end.id)}`);
    $("mph").textContent=Math.round(train.v*2.237);
    if(open) offer("off"+train.stop.id,"Get off at "+stopName(train.stop.id),alight); else offer("",null);
  }else if(started) show("NY","#ffd21f","#0a0f16",orbit.name||"New York City","Dropping in…");
  minimap();
}
function minimap(){
  const canvas=$("mini").firstElementChild, c=canvas.getContext("2d"), S=canvas.width, R=mode==="ride"?420:mode==="drive"?270:190, k=S/2/R;
  const a=mode==="ride"?train.at().angle:mode==="drive"?G.car.a:cam.yaw;
  c.setTransform(1,0,0,1,0,0); c.fillStyle="#12222f"; c.fillRect(0,0,S,S);
  c.translate(S/2,S/2); c.rotate(-a); c.scale(k,k); c.translate(-P.x,-P.z); c.lineCap="round";
  const near=e=>Math.hypot(e.a.x-P.x,e.a.z-P.z)<R*1.6 || Math.hypot(e.b.x-P.x,e.b.z-P.z)<R*1.6;
  for(const tile of world.tiles.values()){
    if(tile.x>P.x+R*1.5 || tile.z>P.z+R*1.5 || tile.x+tile.size<P.x-R*1.5 || tile.z+tile.size<P.z-R*1.5) continue;
    c.fillStyle="#1f5a80"; c.beginPath();
    for(const poly of tile.water) for(const ring of poly) ring.forEach(([x,z],i)=>i?c.lineTo(x+tile.x,z+tile.z):c.moveTo(x+tile.x,z+tile.z));
    c.fill("evenodd");
    for(const [test,color,add] of [[e=>e.w<9,"#5f7485",0],[e=>e.w>=9,"#d6dfe6",1]]){
      c.strokeStyle=color;
      for(const w of [3,8,12,17]){ c.lineWidth=w*.75+add; c.beginPath(); for(const e of tile.edges) if(test(e) && (w===3?e.w<6:w===8?e.w>=6&&e.w<11:w===12?e.w>=11&&e.w<15:e.w>=15) && near(e)) e.pts.forEach((p,i)=>i?c.lineTo(p[0],p[2]):c.moveTo(p[0],p[2])); c.stroke(); }
    }
  }
  for(const track of TRACKS){
    if(mode==="ride" && track!==train.track) continue;
    c.strokeStyle=track.c; c.lineWidth=7/k/2; c.beginPath(); let on=false;
    for(let i=0;i<track.X.length;i++){ const hit=Math.abs(track.X[i]-P.x)<R*1.7 && Math.abs(track.Z[i]-P.z)<R*1.7; if(hit){ on?c.lineTo(track.X[i],track.Z[i]):c.moveTo(track.X[Math.max(0,i-1)],track.Z[Math.max(0,i-1)]); if(!on) c.lineTo(track.X[i],track.Z[i]); } on=hit; }
    c.stroke();
  }
  c.fillStyle="#2f7bff"; for(const o of G.cops){ c.beginPath(); c.arc(o.x,o.z,8/k,0,7); c.fill(); }
  if(G.job){ let dx=G.job.at.x-P.x, dz=G.job.at.z-P.z; const l=Math.hypot(dx,dz), lim=R*.86; if(l>lim){ dx*=lim/l; dz*=lim/l; } c.fillStyle="#ffd21f"; c.beginPath(); c.arc(P.x+dx,P.z+dz,11/k,0,7); c.fill(); }
  c.fillStyle="#fff"; for(const s of kiosks.values()){ c.beginPath(); c.arc(s.x,s.z,6/k,0,7); c.fill(); }
  c.setTransform(1,0,0,1,S/2,S/2); if(mode!=="ride" && mode!=="drive") c.rotate(turnTo(cam.yaw,P.a));
  c.fillStyle="#ffd21f"; c.strokeStyle="#0a0f16"; c.lineWidth=4; c.beginPath(); c.moveTo(0,-17); c.lineTo(12,13); c.lineTo(0,6); c.lineTo(-12,13); c.closePath(); c.stroke(); c.fill();
}

// ---------- Whole-city map ----------
const chart={x:0,z:0,k:.05,pick:null};
function openAtlas(){ $("atlas").showModal(); chart.x=P.x; chart.z=P.z; chart.k=.075; $("hits").replaceChildren(); paintAtlas(); }
function paintAtlas(){
  const canvas=$("chart"), r=canvas.getBoundingClientRect(), d=Math.min(2,devicePixelRatio), c=canvas.getContext("2d");
  if(canvas.width!==Math.round(r.width*d) || canvas.height!==Math.round(r.height*d)){ canvas.width=Math.round(r.width*d); canvas.height=Math.round(r.height*d); }
  c.setTransform(d,0,0,d,0,0); c.fillStyle="#0b1826"; c.fillRect(0,0,r.width,r.height);
  const X=x=>(x-chart.x)*chart.k+r.width/2, Y=z=>(z-chart.z)*chart.k+r.height/2;
  c.lineJoin=c.lineCap="round"; c.lineWidth=clamp(chart.k*60,2.5,8);
  for(const t of TRACKS){ c.strokeStyle=t.c; c.beginPath(); for(let i=0;i<t.X.length;i++) i?c.lineTo(X(t.X[i]),Y(t.Z[i])):c.moveTo(X(t.X[i]),Y(t.Z[i])); c.stroke(); }
  const boxes=[]; c.textBaseline="middle"; c.font="700 12px Helvetica,Arial";
  for(const s of Object.values(STATIONS)){
    const x=X(s.x), y=Y(s.z);
    if(x<-20 || y<-20 || x>r.width+20 || y>r.height+20) continue;
    c.fillStyle="#fff"; c.beginPath(); c.arc(x,y,clamp(chart.k*42,1.8,6),0,7); c.fill();
    if(chart.k<.055) continue;
    const w=c.measureText(s.n).width, box=[x+8,y-8,x+12+w,y+8];
    if(boxes.some(b=>b[0]<box[2] && b[2]>box[0] && b[1]<box[3] && b[3]>box[1])) continue;
    boxes.push(box); c.strokeStyle="#0b1826"; c.lineWidth=4; c.strokeText(s.n,x+9,y); c.fillText(s.n,x+9,y);
  }
  c.fillStyle="#ffd21f"; c.strokeStyle="#0a0f16"; c.lineWidth=3; c.beginPath(); c.arc(X(P.x),Y(P.z),9,0,7); c.fill(); c.stroke();
}
function choices(list){
  $("hits").replaceChildren(...list.map(({name,x,z})=>{ const b=document.createElement("button"); b.textContent="Go to "+name; b.onclick=()=>{ $("atlas").close(); dropAt(x,z,name); }; return b; }));
}
{
  const canvas=$("chart"), points=new Map(); let moved=0, spread=0;
  const local=e=>{ const r=canvas.getBoundingClientRect(); return [e.clientX-r.left,e.clientY-r.top,r]; };
  canvas.onpointerdown=e=>{ canvas.setPointerCapture(e.pointerId); points.set(e.pointerId,[e.clientX,e.clientY]); if(points.size===1) moved=0; spread=0; };
  canvas.onpointermove=e=>{
    const old=points.get(e.pointerId); if(!old) return;
    points.set(e.pointerId,[e.clientX,e.clientY]);
    if(points.size===2){ const [a,b]=[...points.values()], d=Math.hypot(a[0]-b[0],a[1]-b[1]); if(spread) chart.k=clamp(chart.k*d/spread,.012,.6); spread=d; moved=99; }
    else { chart.x-=(e.clientX-old[0])/chart.k; chart.z-=(e.clientY-old[1])/chart.k; moved+=Math.abs(e.clientX-old[0])+Math.abs(e.clientY-old[1]); }
    paintAtlas();
  };
  canvas.onpointerup=canvas.onpointercancel=e=>{
    points.delete(e.pointerId); spread=0;
    if(moved>8 || e.type==="pointercancel") return;
    const [px,py,r]=local(e), x=(px-r.width/2)/chart.k+chart.x, z=(py-r.height/2)/chart.k+chart.z;
    const near=Object.values(STATIONS).map(s=>({name:s.n,x:s.x,z:s.z,d:Math.hypot(s.x-x,s.z-z)})).sort((a,b)=>a.d-b.d)[0];
    choices([...(near.d*chart.k<40?[near]:[]),{name:"this spot",x,z}]);
  };
  canvas.onwheel=e=>{ e.preventDefault(); chart.k=clamp(chart.k*Math.exp(-e.deltaY*.0016),.012,.6); paintAtlas(); };
  $("mini").onclick=openAtlas;
  $("search").onsubmit=async e=>{
    e.preventDefault();
    const text=$("find").value.trim(); if(!text) return;
    const plain=s=>s.toLowerCase().replace(/[^a-z0-9]/g,"");
    const list=Object.values(STATIONS).filter(s=>plain(s.n).includes(plain(text))).slice(0,6).map(s=>({name:s.n,x:s.x,z:s.z}));
    try{
      const reply=await fetch(`https://api.mapbox.com/search/geocode/v6/forward?q=${encodeURIComponent(text)}&bbox=-74.26,40.49,-73.69,40.92&country=us&limit=4&access_token=${TOKEN}`);
      if(!reply.ok) throw new Error("Search "+reply.status);
      for(const f of (await reply.json()).features){ const [x,z]=toXZ(f.geometry.coordinates); list.push({name:f.properties.name,x,z}); }
    }catch(error){ console.warn(error); if(!list.length){ $("hits").textContent="Address search isn't answering. Station names still work."; return; } }
    if(!list.length){ $("hits").textContent="Nothing found in the five boroughs."; return; }
    chart.x=list[0].x; chart.z=list[0].z; chart.k=Math.max(chart.k,.12); choices(list); paintAtlas();
  };
}
for(const b of document.querySelectorAll(".close")) b.onclick=()=>b.closest("dialog").close();

// ---------- Hands ----------
const keys=new Set();
addEventListener("keydown",e=>{
  if(e.target.closest("input") || document.querySelector("dialog[open]")) return;
  const k=e.key.toLowerCase();
  if([" ","arrowup","arrowdown","arrowleft","arrowright"].includes(k)) e.preventDefault();
  if(e.repeat) return;
  keys.add(k);
  if(!started) return;
  if(k==="e" || k==="enter"){ if(mode==="drive") leaveCar(); else action?.(); }
  if(k==="j") newJob();
  if(k===" ") jump();
  if(k==="v" && mode==="ride") $("viewBtn").click();
  if(k==="m") openAtlas();
  if(k==="t") $("timeBtn").click();
  if(k==="f"){ if(mode==="walk") takeCar(); else if(mode==="drive") leaveCar(); else drive(); }
  if(k==="h" && mode==="ride") sound?.trainHorn();
});
addEventListener("keyup",e=>keys.delete(e.key.toLowerCase()));
addEventListener("blur",()=>keys.clear());
const touch={stick:null,look:null}, stage=$("view");
stage.addEventListener("pointerdown",e=>{
  if(!started) return;
  const left=e.pointerType==="touch" && e.clientX<innerWidth*.45 && e.clientY>innerHeight*.4 && !$("stick").hidden;
  if(left && !touch.stick) touch.stick={id:e.pointerId,x:e.clientX,y:e.clientY};
  else if(!touch.look) touch.look={id:e.pointerId,x:e.clientX,y:e.clientY};
  stage.setPointerCapture(e.pointerId);
});
stage.addEventListener("pointermove",e=>{
  if(touch.stick?.id===e.pointerId){
    let dx=(e.clientX-touch.stick.x)/52, dy=(e.clientY-touch.stick.y)/52; const l=Math.hypot(dx,dy); if(l>1){ dx/=l; dy/=l; }
    touch.stick.dx=dx; touch.stick.dy=dy; $("stick").firstElementChild.style.transform=`translate(${dx*38}px,${dy*38}px)`;
  }else if(touch.look?.id===e.pointerId){
    const dx=(e.clientX-touch.look.x)*.0058, dy=(e.clientY-touch.look.y)*.0046;
    touch.look.x=e.clientX; touch.look.y=e.clientY; cam.idle=0;
    if(mode==="ride"||mode==="drive"){ cam.lookYaw=(cam.lookYaw||0)+dx; cam.lookPitch=clamp((cam.lookPitch||0)+dy,-.8,.9); }
    else { cam.yaw+=dx; cam.pitch=clamp(cam.pitch+dy,-.3,1.15); }
  }
});
function lift(e){ if(touch.stick?.id===e.pointerId){ touch.stick=null; $("stick").firstElementChild.style.transform=""; } if(touch.look?.id===e.pointerId) touch.look=null; }
stage.addEventListener("pointerup",lift); stage.addEventListener("pointercancel",lift);
function readInput(){
  const k=n=>n.some(x=>keys.has(x))?1:0;
  input.x=k(["d","arrowright"])-k(["a","arrowleft"])+(touch.stick?.dx||0);
  input.y=k(["w","arrowup"])-k(["s","arrowdown"])-(touch.stick?.dy||0);
  if(!phone) input.run=keys.has("shift");
  if(train) train.throttle=train.manual?clamp(input.go+(view==="Inside"?0:input.y),-1,1):0;
}

// ---------- Sound ----------
let sound=null;
function startSound(){
  let audio;
  try{ audio=new (window.AudioContext||window.webkitAudioContext)(); audio.resume(); }
  catch(error){ console.warn("No audio",error); $("soundBtn").hidden=true; return null; }
  const out=audio.createGain(); out.gain.value=.8; out.connect(audio.destination);
  const buffer=audio.createBuffer(1,audio.sampleRate*2,audio.sampleRate), data=buffer.getChannelData(0); for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
  const hiss=(hz,q)=>{ const s=audio.createBufferSource(), f=audio.createBiquadFilter(), g=audio.createGain(); s.buffer=buffer; s.loop=true; f.type="bandpass"; f.frequency.value=hz; f.Q.value=q; g.gain.value=0; s.connect(f).connect(g).connect(out); s.start(); return g.gain; };
  const rumble=hiss(120,.7), rail=hiss(760,.9), town=hiss(330,.4);
  const motor=audio.createOscillator(), hum=audio.createGain(); motor.type="triangle"; hum.gain.value=0; motor.connect(hum).connect(out); motor.start();
  const tone=(hz,at,len,vol,type="sine")=>{ const o=audio.createOscillator(), g=audio.createGain(), t=audio.currentTime+.02+at; o.type=type; o.frequency.value=hz; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.015); g.gain.exponentialRampToValueAtTime(.0001,t+len); o.connect(g).connect(out); o.start(t); o.stop(t+len); };
  const engine=audio.createOscillator(), engineGain=audio.createGain(), muffle=audio.createBiquadFilter(); engine.type="sawtooth"; engineGain.gain.value=0; muffle.type="lowpass"; muffle.frequency.value=420; engine.connect(muffle).connect(engineGain).connect(out); engine.start();
  const wail=audio.createOscillator(), wailGain=audio.createGain(); wail.type="triangle"; wailGain.gain.value=0; wail.connect(wailGain).connect(out); wail.start();
  let step=0, joint=0;
  return {
    mute(off){ out.gain.setTargetAtTime(off?0:.8,audio.currentTime,.03); if(audio.state!=="running") audio.resume(); },
    siren(level){ const t=audio.currentTime; wailGain.gain.setTargetAtTime(Math.max(0,level)*.055,t,.1); wail.frequency.setTargetAtTime(900+Math.sin(t*2.2)*380,t,.05); },
    thud(){ tone(62,0,.26,.5,"triangle"); tone(180,0,.09,.2,"square"); },
    chime(){ tone(784,0,.7,.13); tone(622,.36,1,.13); },
    horn(){ for(const h of [392,494]) tone(h,0,.5,.06,"square"); },
    trainHorn(){ for(const h of [311,370,466]) tone(h,0,1.3,.06,"sawtooth"); },
    tick(dt){
      const now=audio.currentTime, near=train?Math.max(0,1-Math.hypot(train.at().x-P.x,train.at().z-P.z)/160):0, v=train?train.v/22:0, level=mode==="ride"?1:near;
      rumble.setTargetAtTime(level*(v*.9+.04),now,.1); rail.setTargetAtTime(level*v*(under ? .28 : .16),now,.1); town.setTargetAtTime(under ? .02 : .10,now,.3);
      motor.frequency.setTargetAtTime(58+v*210,now,.1); hum.gain.setTargetAtTime(level*v*.05,now,.1);
      const ev=mode==="drive"?Math.abs(G.car.v):0, gear=ev%11/11; engine.frequency.setTargetAtTime(42+gear*70+ev*1.3,now,.05); muffle.frequency.setTargetAtTime(300+ev*26,now,.08); engineGain.gain.setTargetAtTime(mode==="drive"?.10:0,now,.08);
      if(level>.3 && train.v>1){ joint+=train.v*dt; if(joint>18){ joint=0; for(const t of [0,.09]){ tone(95,t,.11,.16*level,"triangle"); tone(1900,t,.03,.02*level,"square"); } } }
      if((mode==="walk"||mode==="station") && P.v>.6 && !P.air && Math.floor(P.phase*2)!==step){ step=Math.floor(P.phase*2); tone(88,0,.07,.09,"triangle"); }
    }
  };
}

// ---------- Loop ----------
let last=0, started=false, slow=0, frames=0, tileCheck=0;
// A slow machine gives up the picture's most expensive parts first, one step at a time.
// Measured on a Radeon Vega 8: redrawing shadows 15 ms a frame, having them at all 27, the film finish 3 to 6.
const EASE=[
  ()=>renderer.getPixelRatio()>1 && (renderer.setPixelRatio(1),true),
  ()=>shadows && !(renderer.shadowMap.autoUpdate=false), // shadows are redrawn every third frame
  ()=>{ const had=shadows; shadows=sun.castShadow=false; return had; },
  ()=>!!finish && !(finish=null),
  ()=>{ renderer.setPixelRatio(.8); return true; },
  ()=>{ thin=true; propSpot.x=1e9; return true; }
];
const EASED="astoria-ride:ease";
let eased=0, behind=0, shadowTurn=0;
function easeOff(){
  while(eased<EASE.length) if(EASE[eased++]()){ fit(); break; }
  try{ localStorage.setItem(EASED,String(eased)); }catch(error){ console.warn("Picture setting won't be saved",error); }
}
// Dropping shadows or the film finish rebuilds every surface, a freeze of a second or more on a weak chip. So a graphics
// chip built into the processor starts without them. Otherwise start one step better than last time, so one bad day doesn't stick.
const WEAK=/Intel|SwiftShader|llvmpipe|Basic Render|Vega \d+ (Graphics|Mobile)|Radeon\(TM\) (R\d )?Graphics|Radeon \d{3}M/i;
function easeAtStart(){
  const gl=renderer.getContext(), info=gl.getExtension("WEBGL_debug_renderer_info"), chip=String(gl.getParameter(info?info.UNMASKED_RENDERER_WEBGL:gl.RENDERER));
  let to=0; try{ to=Math.min(EASE.length,Number(localStorage.getItem(EASED))||0)-1; }catch(error){ console.warn("No saved picture setting",error); }
  if(!phone && WEAK.test(chip) && !/Arc/.test(chip)) to=Math.max(to,4);
  while(eased<to) EASE[eased++]();
  fit();
}
function advance(dt,now){
  readInput();
  if(train){
    const news=train.step(dt);
    if(news==="closing"){ sound?.chime(); if(mode==="ride") toast("Stand clear of the closing doors"); }
    if(news==="missed" && mode==="ride") toast("You missed the platform. Next: "+stopName(train.stop.id));
    if(news==="arrive" && mode==="ride" && train.terminal) toast("Last stop. Everybody off.");
    if(news==="terminal"){
      const riding=mode==="ride", was=train;
      train=new Train(was.track,-was.dir,0,0); train.manual=was.manual; train.state="open"; train.doors=.5; train.v=0;
      if(riding){ P.car=CARS-1-P.car; P.lz=-P.lz; toast("Turning around: to "+stopName(train.end.id)); }
    }
    // Left behind on the platform: another train follows.
    if(mode==="station" && (train.stop.id!==trip.id) && train.u>train.stops.find(s=>s.id===trip.id).u+330){
      const i=train.stops.findIndex(s=>s.id===trip.id);
      if(i<train.stops.length-1) train=new Train(train.track,train.dir,i,420);
    }
  }
  if(mode==="walk" && !dropping) onStreet(dt);
  else if(mode==="drive"){ if(!G.busted) drive4(dt); }
  else if(mode==="station") onPlatform(dt);
  else if(mode==="ride") inTrain(dt);
  if(started && mode!=="air") passTime(dt);
  if(started && mode!=="air" && !dropping && !G.busted){ police(dt); runJob(dt); }
}
function tick(now){
  const raw=(now-last)/1000||.016, dt=Math.min(.05,raw); last=now;
  advance(dt,now);
  if(mode!=="air"){ focus.x=P.x; focus.z=P.z; }
  else { focus.x=orbit.x; focus.z=orbit.z; }
  if(now>tileCheck){ tileCheck=now+400; wantTiles(); updateStructures(train); }
  buildSome(mode==="air" || $("fade").classList.contains("on")?24:phone?4:6);
  render(now,dt);
  sound?.tick(dt); hud(now);
  // Too slow twice in a row, or very slow once: ease off. Under 4 a second the browser is holding back a covered window, not the machine.
  frames++; slow+=Math.min(2,raw);
  if(slow>2){
    const fps=frames/slow; frames=slow=0;
    behind=fps>4 && fps<(phone?27:36) && mode!=="air" && !document.hidden?behind+(fps<20?2:1):0;
    if(behind>1){ behind=0; easeOff(); }
  }
}
function render(now,dt){
  setUnder(); aim(dt,now); WIND.value=now/1000;
  herds.shade.clear();
  if(!under){ placeProps(); traffic(dt); } else garage.begin();
  people(dt); drawTrains(now,dt); herds.shade.done();
  if(folk.ready) me.visible=false; else me.visible=mode==="walk"||mode==="station";
  if(me.visible){ me.position.set(P.x,P.y,P.z); me.rotation.y=-P.a; me.userData.pose(P.phase,P.air?1.6:P.v>4.4?2:P.v/3.3); }
  const t=TIMES[clock], c=mode==="air"?orbit:P;
  sky.position.copy(camera.position); sky.visible=!under || (!!train && inCut(train.track,train.s()));
  const plain=streets.getObjectByName("plain"); plain.position.set(Math.round(camera.position.x/8)*8,0,Math.round(camera.position.z/8)*8);
  const len=Math.hypot(...t.dir), ahead=mode==="walk"||mode==="drive"?45:0;
  sun.target.position.set(Math.round((c.x+Math.sin(cam.yaw)*ahead)/2)*2,0,Math.round((c.z-Math.cos(cam.yaw)*ahead)/2)*2);
  sun.position.set(sun.target.position.x+t.dir[0]/len*300,t.dir[1]/len*300,sun.target.position.z+t.dir[2]/len*300);
  if(!renderer.shadowMap.autoUpdate) renderer.shadowMap.needsUpdate=shadowTurn++%3===0;
  if(finish) finish.render(scene,camera); else renderer.render(scene,camera);
}
const PLACES=[["Times Square",[-73.9855,40.7580]],["Astoria",[-73.9120,40.7746]],["Brooklyn Bridge",[-74.0021,40.7107]],["Coney Island",[-73.9810,40.5768]],["Yankee Stadium",[-73.9258,40.8279]],["Central Park",[-73.9735,40.7650]],["Flushing",[-73.8303,40.7596]]];
async function boot(){
  try{ startScene(); }
  catch(error){ console.error(error); $("problem").hidden=false; $("problem").textContent="This browser can't draw 3D. Turn on WebGL or open the game in Chrome or Safari."; return; }
  startHerds(); buildTowers();
  garage=new Garage(streets,phone?18:46); garage.reflect(env.texture);
  folk=new People(scene,phone?4:8,LEADS[savedRide()?.role]||"m18",phone); folk.load().catch(error=>console.warn("People didn't load; using simple figures",error));
  flash=new T.PointLight(0xff2020,20,26,1.8); flash.visible=true; scene.add(flash);
  if(query.get("finish")?query.get("finish")==="on":!phone){ finish=new Finish(renderer); finish.size(); }
  easeAtStart();
  me=solid(person(savedLook())); me.visible=false; scene.add(me);
  const from=STATIONS[query.get("stop")];
  if(from) PLACES.unshift([from.n,toLngLat(from.x,from.z)]);
  let choice=PLACES[Math.max(0,PLACES.findIndex(([n])=>n===query.get("at")))];
  const pick=place=>{ choice=place; const [x,z]=toXZ(place[1]); orbit={x,z,name:place[0]}; focus.x=x; focus.z=z; for(const b of $("chips").children) b.setAttribute("aria-pressed",String(b.textContent===place[0])); wantTiles(); };
  for(const place of PLACES){ const b=document.createElement("button"); b.textContent=place[0]; b.onclick=()=>pick(place); $("chips").append(b); }
  try{ await readyToken(); }catch(error){ console.error(error); problem("The map key didn't load. Reload the page."); }
  pick(choice);
  renderer.setAnimationLoop(tick);
  const ready=setInterval(()=>{ if(!tileReady(focus.x,focus.z)) return; clearInterval(ready); $("start").disabled=false; $("start").textContent=from?"STEP OUTSIDE":"DROP IN"; },150);
  $("start").onclick=()=>{ sound=startSound(); started=true; $("intro").hidden=true; const [x,z]=toXZ(choice[1]); if(from && choice===PLACES[0]) climbOut(query.get("stop")); else dropAt(x,z,choice[0]); };
}
// Hooks for scripted play-throughs (open/play.cjs), like the ride's window.__game.
let scripted=0;
window.__city={
  G,P,cars,walkers,STATIONS,N_STOPS,
  get mode(){ return mode; }, get train(){ return train; }, get stars(){ return stars(); }, get eased(){ return eased; }, get minutes(){ return minutes; }, get people(){ return folk?.kinds.size||0; },
  hold(on){ renderer.setAnimationLoop(on?null:tick); },
  press(key,on=true){ if(on) keys.add(key); else keys.delete(key); }, look(angle){ cam.yaw=angle; },
  // Runs the game forward without drawing it.
  step(seconds){
    for(let t=0;t<seconds;t+=1/30){
      scripted=Math.max(scripted,performance.now())+1000/30; advance(1/30,scripted);
      const c=mode==="air"?orbit:P; focus.x=c.x; focus.z=c.z; setUnder(); aim(1/30,scripted); herds.shade.clear(); if(under) garage.begin(); else traffic(1/30); people(1/30);
    }
  },
  // Loads and builds every tile the current spot asks for.
  async load(limit=60000){
    const end=performance.now()+limit;
    for(;;){ wantTiles(); updateStructures(train); buildSome(200); await new Promise(done=>setTimeout(done,15)); if([...shown.values()].every(t=>t.state==="ready") || performance.now()>end) break; }
    for(let i=0;i<30;i++) updateStructures(train);
    return [...shown.values()].filter(t=>t.state!=="ready").length;
  },
  draw(){ scripted=Math.max(scripted,performance.now())+33; renderer.info.autoReset=false; renderer.info.reset(); render(scripted,1/30); hudAt=0; hud(scripted+999); const r=renderer.info.render; renderer.info.autoReset=true; return {calls:r.calls,triangles:r.triangles}; },
  nearestCar(){ let best=null; for(const cell of world.cells.values()) for(const p of cell.prop) if(p.kind==="car" && !p.taken){ const d=Math.hypot(p.x-P.x,p.z-P.z); if(!best || d<best.d) best={d,p}; } return best?.p; },
  overlap(){ let deep=0; if(G.car) parkedCars(G.car.x,G.car.z,5,p=>{ deep=Math.max(deep,Math.hypot(...clearOf(G.car,p.x,p.z,p.angle))); }); return deep; },
  road(x,z){ return world.nearestRoad(x,z,0,false,1); },
  take:takeCar, leave:leaveCar, job:newJob, crime, board, alight, up:()=>goUp(),
  down(id,pick=0){ return goDown({id,name:STATIONS[id].n},servicesAt(id)[pick]); },
  place(x,z){ P.x=x; P.z=z; P.y=0; }
};
if(query.has("check")){ const s=document.createElement("script"); s.src="open/check.js"; document.body.append(s); }
else boot();
