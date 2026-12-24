"use strict";
// Rebuilds open/subway.js from the MTA's schedule data. Run it when the MTA changes a line, then run the tests.
//   npm pack mta-gtfs-static mta-subway-stations     (in an empty folder)
//   tar -xzf each file, then unzip gtfs_json.zip into a folder
//   node open/bake.cjs <folder with routes.json, stops.json, trips.json, stop_times.json, shapes.json> <stations.json> [data label]
const fs=require("fs"), path=require("path"), vm=require("vm");
const [,,folder,stationFile,label="npm mta-gtfs-static 0.0.202612240453"]=process.argv;
if(!folder || !stationFile){ console.error("usage: node open/bake.cjs <gtfs json folder> <stations.json> [data label]"); process.exit(1); }
const city={console,TextDecoder}; vm.createContext(city);
vm.runInContext(fs.readFileSync(path.join(__dirname,"tiles.js"),"utf8")+";globalThis.shared={toXZ,bridgeHeight,along,BRIDGES}",city);
const {toXZ,bridgeHeight,along,BRIDGES}=city.shared, read=name=>JSON.parse(fs.readFileSync(path.join(folder,name+".json"),"utf8"));

const routes=read("routes"), stops=Object.fromEntries(read("stops").map(s=>[s.stop_id,s])), kinds={};
for(const s of Object.values(JSON.parse(fs.readFileSync(stationFile,"utf8")))){ const id=s["GTFS Stop ID"]||s.gtfsStopId||s.gtfs_stop_id||s.gtfs_id||s.id; if(id) kinds[id]=s.Structure||s.structure; }
// Weekday trips, grouped by the path they follow.
const count=new Map(), sample=new Map();
for(const t of read("trips")) if(/Weekday/i.test(t.service_id) && t.shape_id){ const k=t.route_id+"|"+t.shape_id; count.set(k,(count.get(k)||0)+1); if(!sample.has(k)) sample.set(k,t); }
const wanted=new Map([...sample].map(([k,t])=>[t.trip_id,k])), calls=new Map();
for(const s of read("stop_times")){ const k=wanted.get(s.trip_id); if(!k) continue; if(!calls.has(k)) calls.set(k,[]); calls.get(k).push([+s.stop_sequence,s.stop_id]); }
const shapes=new Map();
for(const p of read("shapes")){ if(!shapes.has(p.shape_id)) shapes.set(p.shape_id,[]); shapes.get(p.shape_id).push([+p.shape_pt_sequence,+p.shape_pt_lon,+p.shape_pt_lat]); }

// Drops points that sit within `slack` metres of a straight line.
function simplify(p,slack){
  const keep=new Uint8Array(p.length), todo=[[0,p.length-1]]; keep[0]=keep[p.length-1]=1;
  while(todo.length){
    const [a,b]=todo.pop(), dx=p[b][0]-p[a][0], dz=p[b][1]-p[a][1], L=dx*dx+dz*dz; let far=0, at=-1;
    for(let i=a+1;i<b;i++){ const t=L?Math.max(0,Math.min(1,((p[i][0]-p[a][0])*dx+(p[i][1]-p[a][1])*dz)/L)):0, d=Math.hypot(p[a][0]+dx*t-p[i][0],p[a][1]+dz*t-p[i][1]); if(d>far){ far=d; at=i; } }
    if(far>slack){ keep[at]=1; todo.push([a,at],[at,b]); }
  }
  return p.filter((_,i)=>keep[i]);
}
const EXPRESS_TWINS=new Set(["6X","7X","FX"]), LEVEL={Subway:-9,"Open Cut":-9,Elevated:9.6,Viaduct:9.6,Embankment:9.6,"At Grade":.4};
const CROSSES={B:BRIDGES[1],D:BRIDGES[1],N:BRIDGES[1],Q:BRIDGES[1],J:BRIDGES[2],M:BRIDGES[2],Z:BRIDGES[2]};
const lines=[], stations={}, parent=id=>stops[id].parent_station||id;

for(const r of routes){
  if(EXPRESS_TWINS.has(r.route_id)) continue;
  // The busiest path first, then up to two more that reach stops it misses.
  const paths=[...count].filter(([k])=>k.startsWith(r.route_id+"|")).map(([k,n])=>({n,t:sample.get(k),ids:(calls.get(k)||[]).sort((a,b)=>a[0]-b[0]).map(c=>parent(c[1]))})).filter(c=>c.t.direction_id==="1" && shapes.has(c.t.shape_id)).sort((a,b)=>b.n-a.n);
  const served=new Set(), picked=[];
  for(const c of paths){ const fresh=c.ids.filter(i=>!served.has(i)).length; if(picked.length && (fresh<2 || c.n<9)) continue; picked.push(c); c.ids.forEach(i=>served.add(i)); if(picked.length===3) break; }
  for(const c of picked){
    const bends=simplify(shapes.get(c.t.shape_id).sort((a,b)=>a[0]-b[0]).map(p=>toXZ([p[1],p[2]])),1.2);
    // A point at least every 60 m, so the height can change along straights.
    const pts=[bends[0]];
    for(let i=1;i<bends.length;i++){ const a=bends[i-1], b=bends[i], n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/60)); for(let k=1;k<=n;k++) pts.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]); }
    const dist=[0]; for(let i=1;i<pts.length;i++) dist.push(dist[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
    const total=dist.at(-1);
    // Where each stop sits along the track.
    let from=0;
    const st=c.ids.map(id=>{
      const [x,z]=toXZ([+stops[id].stop_lon,+stops[id].stop_lat]); let best=[1e9,0];
      for(let i=1;i<pts.length;i++){
        if(dist[i]<from) continue;
        const a=pts[i-1], b=pts[i], L=dist[i]-dist[i-1], t=L?Math.max(0,Math.min(1,((x-a[0])*(b[0]-a[0])+(z-a[1])*(b[1]-a[1]))/L/L)):0, d=Math.hypot(a[0]+(b[0]-a[0])*t-x,a[1]+(b[1]-a[1])*t-z);
        if(d<best[0]-.01 && dist[i]<from+9000) best=[d,dist[i-1]+L*t];
      }
      from=best[1]+30; if(best[0]>60) console.log("check this stop, it sits",Math.round(best[0]),"m off its track:",r.route_id,stops[id].stop_name); if(!kinds[id]) console.log("no structure listed, assuming tunnel:",id,stops[id].stop_name);
      stations[id]={n:stops[id].stop_name,x:Math.round(x),z:Math.round(z),k:kinds[id]||"Subway"};
      return [id,best[1]];
    });
    st[0][1]=Math.max(st[0][1],Math.min(80,total)); st.at(-1)[1]=Math.min(st.at(-1)[1],total);
    // Level at stations, ramps between them, up and over on the bridges.
    const level=i=>LEVEL[stations[st[i][0]].k]??-9, over=CROSSES[r.route_id];
    const ys=dist.map((d,i)=>{
      let j=0; while(j<st.length-1 && st[j+1][1]<d) j++;
      const next=Math.min(j+1,st.length-1), a=level(j), b=level(next), s0=st[j][1], s1=st[next][1]; let y=a;
      if(a!==b && s1>s0){ const mid=(s0+s1)/2, half=Math.min(190,Math.max(40,(s1-s0)/2-85)); y=a+(b-a)*Math.max(0,Math.min(1,(d-mid+half)/(2*half))); }
      if(over){ const {off,s}=along(over,...pts[i]); if(off<60) y=Math.max(y,y+(bridgeHeight(...pts[i])-7-y)*Math.min(1,Math.min(s,over.first+over.second-s)/170)); }
      return y;
    });
    // Nothing steeper than 6.5%.
    for(let round=0;round<4000;round++){ let steep=0; for(let i=1;i<ys.length;i++){ const most=Math.max(.05,(dist[i]-dist[i-1])*.065), g=ys[i]-ys[i-1]; if(Math.abs(g)>most+.01){ const o=(Math.abs(g)-most)/2*Math.sign(g); ys[i]-=o; ys[i-1]+=o; steep++; } } if(!steep) break; }
    const cuts=[];
    st.forEach((s,i)=>{ if(stations[s[0]].k!=="Open Cut") return; const p=st[i-1], n=st[i+1], cut=[Math.round(p?(p[1]+s[1])/2:0),Math.round(n?(n[1]+s[1])/2:total)]; if(cuts.length && cuts.at(-1)[1]>=cut[0]-2) cuts.at(-1)[1]=cut[1]; else cuts.push(cut); });
    const steps=[]; let px=0, pz=0; pts.forEach((p,i)=>{ const x=Math.round(p[0]*5), z=Math.round(p[1]*5); steps.push(x-px,z-pz,Math.round(ys[i]*10)); px=x; pz=z; });
    lines.push({r:r.route_id==="SI"?"SIR":["GS","FS","H"].includes(r.route_id)?"S":r.route_id,c:"#"+(r.route_color||"6d6e71"),t:"#"+(r.route_text_color||"ffffff"),st:st.map(s=>[s[0],Math.round(s[1])]),cut:cuts,p:steps});
    console.log(r.route_id.padEnd(3),String(st.length).padStart(2),"stops",(total/1000).toFixed(1).padStart(5),"km ",stations[st[0][0]].n,"to",stations[st.at(-1)[0]].n);
  }
}
const text='"use strict";\n// MTA subway GTFS ('+label+'), weekday patterns; station structure from the MTA station list.\n// p holds x,z steps in 1/5 m and rail height in 1/10 m, from Ditmars Blvd.\nconst STATIONS='+JSON.stringify(stations)+';\nconst LINES=[\n'+lines.map(l=>JSON.stringify(l)).join(",\n")+'\n];\n';
fs.writeFileSync(path.join(__dirname,"subway.js"),text);
console.log(lines.length,"patterns,",Object.keys(stations).length,"stations,",text.length,"bytes");
