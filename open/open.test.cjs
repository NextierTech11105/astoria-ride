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
  // index.html and city.html hand one rider back and forth. If this fails, bring RIDE_SAVE, N_STOPS or LEADS in open.js into line.
  const city=read("open.js"), main=read("../game/main.js"), data=read("../game/data.js"), cast=JSON.parse(read("../assets/cast.json"));
  const save=city.match(/RIDE_SAVE="([^"]+)"/)[1], mine=JSON.parse(city.match(/N_STOPS=(\[[^\]]+\])/)[1]), leads=Object.fromEntries([...city.match(/LEADS=\{([^}]+)\}/)[1].matchAll(/(\w+):"(\w+)"/g)].map(m=>[m[1],m[2]]));
  assert.ok(main.includes(`SAVE="${save}"`),"the ride saves under another name");
  assert.match(main,/JSON\.stringify\(\{role:G\.role,stop:G\.stop,start:G\.start,S:/,"the ride's save has another shape");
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
