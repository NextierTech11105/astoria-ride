"use strict";
const test=require("node:test"), assert=require("node:assert"), fs=require("node:fs"), vm=require("node:vm"), path=require("node:path");
const context={console,TextDecoder}; vm.createContext(context);
const read=name=>fs.readFileSync(path.join(__dirname,name),"utf8");
// metro.js only needs a colour parser from three.js for tinting, which these tests don't use.
vm.runInContext(["tiles.js","subway.js","metro.js"].map(read).join("\n")+"\nglobalThis.game={toXZ,toLngLat,decodeTile,clipSegment,newWorld,bridgeHeight,BRIDGES,TRACKS,STATIONS,Train,spot,servicesAt};",context);
const {toXZ,toLngLat,decodeTile,clipSegment,newWorld,bridgeHeight,BRIDGES,TRACKS,STATIONS,Train,spot,servicesAt}=context.game;

test("map positions survive a round trip",()=>{
  const [lon,lat]=toLngLat(...toXZ([-73.9855,40.758]));
  assert.ok(Math.abs(lon+73.9855)<1e-7 && Math.abs(lat-40.758)<1e-7);
});
test("reads a vector tile",()=>{
  // One layer "road" with a line 0,0 → 2048,4096 and class=street.
  const s=t=>[t.length,...Buffer.from(t)], zz=n=>{ let v=n<0?-2*n-1:2*n; const o=[]; do{ o.push((v&127)|(v>127?128:0)); v>>=7; }while(v); return o; };
  const shape=[9,0,0,10,...zz(2048),...zz(4096)], feature=[18,2,0,0,24,2,34,shape.length,...shape];
  const value=[10,...s("street")], layer=[10,...s("road"),18,feature.length,...feature,26,...s("class"),34,value.length,...value,40,128,32,120,2];
  const {road}=decodeTile(Uint8Array.from([26,layer.length,...layer]).buffer,["road"]);
  assert.equal(road[0].p.class,"street");
  assert.equal(JSON.stringify(road[0].lines),"[[[0,0],[0.5,1]]]");
});
test("clips at tile edges",()=>{
  assert.equal(JSON.stringify(clipSegment([-5,5],[5,5],10)),"[[0,5],[5,5]]");
  assert.equal(clipSegment([-5,-5],[-1,20],10),null);
});
test("walls stop a walker from either side",()=>{
  const w=newWorld(), tile={touched:new Set()};
  w.put(tile,"wall",0,0,10,0,1.2,{tile,ax:0,az:0,bx:10,bz:0,nx:0,nz:-1,top:9});
  assert.ok(Math.abs(w.collide(5,-.1,.42).z+.42)<1e-6);
  assert.ok(w.collide(5,.1,.42).z<-.4);
  assert.equal(w.collide(5,-.1,.42,4).z,-.1);
});
test("bridges climb from the street and come back down",()=>{
  for(const b of BRIDGES){
    assert.ok(bridgeHeight(...b.path[0])<.5 && bridgeHeight(...b.path[2])<.5,b.name);
    assert.ok(bridgeHeight(...b.path[1])>25,b.name);
  }
});
test("every train stops at every platform on its line, both ways",()=>{
  for(const track of TRACKS) for(const dir of [1,-1]){
    const train=new Train(track,dir,0,0); let stops=0;
    for(let k=0;k<200000;k++){ const news=train.step(.1); if(news==="arrive"){ stops++; assert.ok(Math.abs(train.left)<1.5,`${track.r} overshot`); } if(news==="terminal") break; }
    assert.equal(stops,track.st.length,track.r);
  }
});
test("every station has a train to catch",()=>{
  assert.ok(Object.keys(STATIONS).length>=490);
  for(const id of Object.keys(STATIONS)) assert.ok(servicesAt(id).length,STATIONS[id].n);
});
test("track grades stay rideable",()=>{
  for(const track of TRACKS) for(let s=0;s<track.length;s+=20) assert.ok(Math.abs(spot(track,s+20)[1]-spot(track,s)[1])<4.5,`${track.r} at ${s}`);
});
test("still fits the first-person ride: same save, stops and cast",()=>{
  // index.html and city.html hand one rider back and forth. If this fails, bring N_STOPS or LEADS in open.js into line.
  const city=read("open.js"), main=read("../game/main.js"), data=read("../game/data.js"), cast=JSON.parse(read("../assets/cast.json"));
  const mine=JSON.parse(city.match(/N_STOPS=(\[[^\]]+\])/)[1]), leads=Object.fromEntries([...city.match(/LEADS=\{([^}]+)\}/)[1].matchAll(/(\w+):"(\w+)"/g)].map(m=>[m[1],m[2]]));
  for(const [name,text] of [["game/main.js",main],["open/open.js",city],["open/gta.js",read("gta.js")]]) assert.doesNotMatch(text,/astoria-ride-3d-v1|astoria-ride:cash|astoria-ride:world/,name+" goes around game/state.js to a save");
  assert.match(main,/from "\.\/state\.js"/); assert.match(read("../city.html"),/game\/state\.js\?fresh/);
  const from=data.indexOf("STOPS=["), theirs=[...data.slice(from,data.indexOf("\n];",from)).matchAll(/\bid:"(\w+)[NS]"/g)].map(m=>m[1]);
  assert.deepEqual(mine,theirs,"the ride's stops changed");
  for(const id of mine) assert.ok(STATIONS[id],"no such station in the city: "+id);
  const roles=[...data.slice(data.indexOf("ROLES={")).matchAll(/^  (\w+):\{name:/gm)].map(m=>m[1]);
  assert.deepEqual(Object.keys(leads).sort(),roles.sort(),"the ride's riders changed");
  for(const id of Object.values(leads)) assert.ok(cast.people.includes(id),"no such character: "+id);
  for(const clip of ["idle","phone","look","talk","walk","run","sit"]) assert.ok(cast.clips.includes(clip),"no such movement: "+clip);
});
test("the city's scripts share one scope without a name clash",()=>{
  const page=read("../city.html"), files=fs.readdirSync(__dirname).filter(f=>f.endsWith(".js") && f!=="check.js");
  for(const f of files) assert.ok(page.includes(f.replace(/\.js$/,"")),f+" is not loaded by city.html");
  assert.doesNotThrow(()=>new vm.Script(files.map(read).join("\n;\n")));
});

// ---------- One save, one wallet, one clock (game/state.js) ----------
const state=import("data:text/javascript,"+encodeURIComponent(fs.existsSync(path.join(__dirname,"../game/state.js"))?read("../game/state.js"):"export const openSave=()=>{ throw new Error('game/state.js is missing'); };"));
const shelf=(start={})=>{ const kept=new Map(Object.entries(start).map(([k,v])=>[k,typeof v==="string"?v:JSON.stringify(v)])); return {kept,getItem:k=>kept.has(k)?kept.get(k):null,setItem:(k,v)=>void kept.set(k,String(v))}; };
const WORLD="astoria-ride:world-v1", RIDE="astoria-ride-3d-v1", CASH="astoria-ride:cash";
const oldRide={role:"hustler",stop:7,start:2,S:{health:62,cash:85,heat:2,rep:3,items:["package"],done:[8,9],late:1,jobs:2}};

test("a new player starts at 5:38 PM with nothing saved",async()=>{
  const {openSave,clockText}=await state, w=openSave(shelf()).read();
  assert.equal(w.cash,0); assert.equal(w.ride,null); assert.equal(clockText(w.minutes),"5:38 PM");
});
test("both old wallets are added together, once",async()=>{
  const {openSave}=await state, s=shelf({[RIDE]:oldRide,[CASH]:"240"});
  assert.equal(openSave(s).read().cash,325); assert.equal(openSave(s).read().cash,325);
  openSave(s).update(w=>{ w.cash-=300; }); assert.equal(openSave(s).read().cash,25,"the old wallets came back");
  assert.equal(s.kept.get(CASH),"240"); assert.equal(s.kept.get(RIDE),JSON.stringify(oldRide),"an old save was changed");
});
test("an old ride keeps its stop, health, bag and jobs",async()=>{
  const {openSave,clockText}=await state, {ride}=openSave(shelf({[RIDE]:oldRide})).read(), {cash,...rest}=oldRide.S;
  assert.equal(clockText(openSave(shelf({[RIDE]:oldRide})).read().minutes),"6:03 PM");
  assert.deepEqual(ride,{role:"hustler",stop:7,start:2,S:rest},"cash belongs to the wallet, not the ride");
});
test("only the city wallet, or only the ride, imports too",async()=>{
  const {openSave}=await state;
  assert.equal(openSave(shelf({[CASH]:"90"})).read().cash,90); assert.equal(openSave(shelf({[RIDE]:oldRide})).read().cash,85);
});
test("a damaged save falls back to the old ones and is kept aside",async()=>{
  const {openSave}=await state, s=shelf({[WORLD]:"{oops",[CASH]:"40"});
  assert.equal(openSave(s).read().cash,40); assert.equal(s.kept.get(WORLD+":damaged"),"{oops");
  for(const bad of ["null","7","[]",'{"cash":"lots","minutes":null,"ride":{"role":4}}']){ const w=openSave(shelf({[WORLD]:bad})).read(); assert.equal(w.cash,0); assert.equal(w.ride,null); assert.equal(w.minutes,1058); }
  for(const bad of ["{",'{"S":5}',"null"]) assert.equal(openSave(shelf({[RIDE]:bad,[CASH]:"-9"})).read().cash,0);
});
test("two open tabs never overwrite each other's money",async()=>{
  const {openSave}=await state, s=shelf(), a=openSave(s), b=openSave(s);
  a.read(); b.read(); a.update(w=>{ w.cash+=50; }); b.update(w=>{ w.cash+=20; }); assert.equal(a.read().cash,70);
  assert.equal(a.update(w=>{ w.cash-=500; }).cash,0,"the wallet went below zero");
});
test("the game still runs when the browser refuses to save",async()=>{
  const {openSave}=await state, no=()=>{ throw new Error("blocked"); };
  for(const s of [{getItem:no,setItem:no},null]){ const save=openSave(s); save.update(w=>{ w.cash+=30; }); assert.equal(save.read().cash,30); }
});
test("the clock turns day, sunset and night, and only runs forward",async()=>{
  const {lookAt,skipAhead,nextEvening,nightAt,clockText}=await state, at=(h,m=0)=>h*60+m;
  assert.deepEqual([at(9),at(16,59),at(17),at(17,38),at(19,30),at(23),at(3),at(6),at(24+9)].map(lookAt),[2,2,0,0,1,1,1,0,2]);
  for(let m=0;m<2880;m+=7){ const next=skipAhead(m); assert.ok(next>m && next<m+1440); assert.notEqual(lookAt(next),lookAt(m)); }
  assert.equal(nextEvening(1058,1058),1058); assert.equal(nextEvening(1059,1058),1058+1440);
  assert.equal(clockText(0),"12:00 AM"); assert.equal(clockText(at(12,5)),"12:05 PM");
  // The ride's evening looks as it always did: 5:38 PM at Ditmars, full night three quarters of the way down.
  for(let p=0;p<=1;p+=.05) assert.ok(Math.abs(nightAt(1058+p*74)-Math.min(1,.08+p*1.15))<1e-9);
  assert.equal(nightAt(at(12)),0); assert.equal(nightAt(at(2)),1);
});
