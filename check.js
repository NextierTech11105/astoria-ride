"use strict";
// city.html?check — robot walkers on live map data. Prints a report instead of starting the game.
(async()=>{
  document.body.innerHTML='<main style="position:fixed;inset:0;overflow:auto;padding:14px;touch-action:auto;user-select:text"><h1 style="margin:0">City check</h1><pre id="report" style="white-space:pre-wrap;font:13px/1.45 monospace"></pre><div id="plans"></div></main>';
  const say=text=>{ document.getElementById("report").textContent+=text+"\n"; };
  try{ await readyToken(); }catch(error){ return say("FAILED token: "+error.message); }
  let trouble=0;
  if(query.get("check")!=="lines") for(const [name,at] of [...PLACES,["Queensboro Plaza",[-73.9402,40.7508]]]){
    const [x,z]=toXZ(at), [tx,ty]=tileAt(x,z,15), began=performance.now();
    try{
      const raw=await fetchTile(15,tx,ty), layers=decodeTile(raw,LAYERS), local=newWorld();
      const steps=buildTile(local,layers,tx,ty,15); let step,longest=0;
      for(;;){ const t=performance.now(); step=steps.next(); longest=Math.max(longest,performance.now()-t); if(step.done) break; }
      const tile=step.value, tri=Object.values(tile.meshes).flat().filter(m=>m.index).reduce((n,m)=>n+m.index.length/3,0);
      const far=decodeTile(await fetchTile(13,...tileAt(x,z,13)),["building"]).building||[];
      const props={}; for(const key of tile.touched) for(const p of local.cells.get(key).prop) props[p.kind]=(props[p.kind]||0)+1;
      const rails={}; for(const f of layers.road||[]) if(/rail/.test(f.p.class)) rails[f.p.type+"/"+f.p.structure]=(rails[f.p.type+"/"+f.p.structure]||0)+1;
      say(`${name}: ${Math.round(raw.byteLength/1024)} KB, ${tile.stats.buildings} buildings, tallest ${Math.max(...(layers.building||[]).map(f=>f.p.height||0))} m, ${tile.stats.roads} streets, ${tile.stats.nodes} corners, ${Math.round(tri/1000)}k triangles, longest slice ${Math.round(longest)} ms, total ${Math.round(performance.now()-began)} ms`);
      say(`  far towers ${far.filter(f=>f.p.height>=24).length} | props ${JSON.stringify(props)} | rail ${JSON.stringify(rails)}`);
      // Walkers head for random corners by the street network, pushing against real walls.
      let stuck=0, wet=0, walked=0, arrived=0; const edges=tile.edges.filter(e=>!FAST.has(e.cls) && !e.bridge), spots=[];
      for(let robot=0;robot<12;robot++){
        const a=edges[Math.floor(hash(robot,tx)*edges.length)], b=edges[Math.floor(hash(ty,robot*7)*edges.length)];
        const p={x:a.pts[0][0],y:0,z:a.pts[0][2]}, way=findWay(local,p,{x:b.pts[0][0],z:b.pts[0][2]});
        if(!way) continue;
        let i=1, still=0;
        for(let k=0;k<6000 && i<way.points.length;k++){
          const g=way.points[i], d=Math.hypot(g[0]-p.x,g[2]-p.z);
          if(d<1.2){ i++; continue; }
          const v=Math.min(.35,d), hit=local.collide(p.x+(g[0]-p.x)/d*v,p.z+(g[2]-p.z)/d*v,.42), moved=Math.hypot(hit.x-p.x,hit.z-p.z);
          const floor=local.surface(hit.x,hit.z,p.y,.3); if(floor===null){ wet++; spots.push([p.x,p.z]); break; }
          still=moved<.08?still+1:0; if(still>25){ stuck++; spots.push([p.x,p.z]); break; }
          walked+=moved; p.x=hit.x; p.z=hit.z; p.y=floor;
        }
        if(i>=way.points.length) arrived++;
      }
      trouble+=stuck+wet;
      say(`  robots: ${arrived}/12 arrived, ${stuck} stuck, ${wet} at water or a drop, ${(walked/1000).toFixed(1)} km walked${spots.length?" | at "+spots.map(s=>toLngLat(...s).map(v=>v.toFixed(5)).join(",")).join(" "):""}`);
      plan(name,tile,layers);
    }catch(error){ trouble++; say(`${name}: FAILED ${error.stack||error}`); }
  }
  for(const zoom of [13,14]) for(const name of ["Times Square","Astoria"]){
    const raw=await fetchTile(zoom,...tileAt(...toXZ(PLACES.find(p=>p[0]===name)[1]),zoom)), list=decodeTile(raw,["building"]).building||[];
    say(`Skyline z${zoom} ${name}: ${Math.round(raw.byteLength/1024)} KB, ${list.length} buildings, ${list.filter(f=>f.p.height>=24).length} over 24 m`);
  }
  // Walk each East River bridge end to end on its real path.
  for(const b of BRIDGES){
    const local=newWorld(), done=new Set();
    for(let s=0;s<=1;s+=.05) for(const [q,r] of [[0,1],[1,2]]){
      const x=b.path[q][0]+(b.path[r][0]-b.path[q][0])*s, z=b.path[q][1]+(b.path[r][1]-b.path[q][1])*s, [tx,ty]=tileAt(x,z,15), id=tx+"/"+ty;
      if(done.has(id)) continue; done.add(id);
      const steps=buildTile(local,decodeTile(await fetchTile(15,tx,ty),LAYERS),tx,ty,15); while(!steps.next().done);
    }
    const landings=[];
    for(const list of local.nodes.values()) for(const n of list){
      const {off,s}=along(b,n.x,n.z); if(off>70) continue;
      if(n.edges.some(e=>e.bridge) && n.edges.some(e=>!e.bridge)) landings.push(`${Math.round(s)}m h${n.y.toFixed(1)} ${n.edges.find(e=>e.bridge).cls}`);
    }
    say(`${b.name}: length ${Math.round(b.first+b.second)} m, landings ${landings.sort((a,c)=>parseInt(a)-parseInt(c)).join(", ")}`);
    if(query.get("check")==="lines"){
      // The longest unbroken footpath over the river, end to end.
      const far=start=>{ const seen=new Map([[start,[0,null,null]]]), heap=[start]; let best=start;
        while(heap.length){ heap.sort((p,q)=>seen.get(p)[0]-seen.get(q)[0]); const n=heap.shift(); if(seen.get(n)[0]>seen.get(best)[0]) best=n;
          for(const e of n.edges) if(e.bridge && !FAST.has(e.cls)){ const m=e.a===n?e.b:e.a, d=seen.get(n)[0]+e.len; if(!seen.has(m)){ seen.set(m,[d,n,e]); heap.push(m); } } }
        return [best,seen]; };
      let best=null;
      const mid=toXZ(b.middle), all=[...local.nodes.values()].flat().filter(n=>Math.hypot(n.x-mid[0],n.z-mid[1])<420 && n.edges.some(e=>e.bridge && !FAST.has(e.cls)));
      for(const n of all){ const [p]=far(n), [q,seen]=far(p); if(!best || seen.get(q)[0]>best[1].get(best[0])[0]) best=[q,seen]; if(best[1].get(best[0])[0]>1500) break; }
      if(!best){ say("LINE "+b.name+" none"); continue; }
      const pts=[]; for(let n=best[0];n;){ const [,prev,e]=best[1].get(n); if(!prev){ pts.push([n.x,n.y,n.z]); break; } pts.push(...(e.a===n?e.pts:[...e.pts].reverse())); n=prev; }
      const thin=[]; for(const p of pts){ const l=thin.at(-1); if(!l || Math.hypot(p[0]-l[0],p[2]-l[2])>70) thin.push(p); } thin.push(pts.at(-1));
      say("LINE "+b.name+" "+Math.round(best[1].get(best[0])[0])+"m "+thin.map(p=>toLngLat(p[0],p[2]).map(v=>v.toFixed(5)).join(",")).join(" "));
      continue;
    }
    const paths=[]; for(const t of local.tiles.values()) for(const e of t.edges) if(e.bridge && ["path","pedestrian"].includes(e.cls)) for(const p of [e.pts[0],e.pts.at(-1)]){ const {off,s}=along(b,p[0],p[2]); if(off<60) paths.push([Math.round(s),Math.round(off),p[1].toFixed(1)]); }
    paths.sort((a,c)=>a[0]-c[0]); say(`  footpath from ${paths[0]} to ${paths.at(-1)} (${paths.length} points)`);
    const [ax,az]=b.path[0], [cx,cz]=b.path[2], way=findWay(local,{x:ax,y:0,z:az},{x:cx,z:cz});
    const p={x:way.points[0][0],y:0,z:way.points[0][2]}; let i=1,k=0,top=0,why="";
    for(;k<40000 && i<way.points.length;k++){
      const g=way.points[i], d=Math.hypot(g[0]-p.x,g[2]-p.z); if(d<1.2){ i++; continue; }
      const v=Math.min(.35,d), hit=local.collide(p.x+(g[0]-p.x)/d*v,p.z+(g[2]-p.z)/d*v,.42), floor=local.surface(hit.x,hit.z,p.y,.3);
      if(floor===null){ why="blocked"; break; } if(Math.hypot(hit.x-p.x,hit.z-p.z)<.02){ why="wall"; break; }
      p.x=hit.x; p.z=hit.z; p.y=floor; top=Math.max(top,floor);
    }
    const here=along(b,p.x,p.z);
    say(`  walk ${way.complete?"route found":"NO ROUTE"}, ${i>=way.points.length?"arrived":"stopped "+why} at ${Math.round(here.s)} m off ${Math.round(here.off)}, highest ${top.toFixed(0)} m, now h${p.y.toFixed(1)}`);
    if(!way.complete || i<way.points.length) trouble++;
  }
  // Every train on every line runs one full trip under the automatic driver.
  let trips=0, late=0;
  for(const track of TRACKS) for(const dir of [1,-1]){
    const t=new Train(track,dir,0,0); let stops=0, over=0;
    for(let k=0;k<400000;k++){ const news=t.step(.1); if(news==="arrive"){ stops++; over=Math.max(over,Math.abs(t.left)); } if(news==="terminal") break; }
    trips++; if(stops!==track.st.length || over>1.5){ late++; say(`  ${track.r} dir ${dir}: ${stops}/${track.st.length} stops, worst stop ${over.toFixed(1)} m`); }
  }
  say(`Trains: ${trips-late}/${trips} full trips stopped at every platform.`);
  say(trouble+late?`FINISHED with ${trouble+late} problems`:"FINISHED clean");
  function plan(name,tile,layers){
    const c=document.createElement("canvas"), S=560; c.width=c.height=S; c.style.cssText="width:100%;max-width:560px;display:block;margin:4px 0 16px"; const g=c.getContext("2d"), k=S/tile.size;
    g.fillStyle="#b9b4ab"; g.fillRect(0,0,S,S);
    const fill=(polys,color)=>{ g.fillStyle=color; g.beginPath(); for(const poly of polys) for(const r of poly) r.forEach(([x,z],i)=>i?g.lineTo(x*k,z*k):g.moveTo(x*k,z*k)); g.fill("evenodd"); };
    const scaled=f=>polygons(f.lines.map(l=>l.map(p=>[p[0]*tile.size,p[1]*tile.size])));
    for(const f of layers.landuse||[]) if(GREEN.has(f.p.class)) fill(scaled(f),"#7c9c50");
    fill(tile.water,"#3d6e86");
    g.lineCap="round"; for(const e of tile.edges){ g.strokeStyle=e.bridge?"#b26b2f":SMALL.has(e.cls)?"#8f8878":"#4c4d50"; g.lineWidth=e.w*k; g.beginPath(); e.pts.forEach((p,i)=>i?g.lineTo((p[0]-tile.x)*k,(p[2]-tile.z)*k):g.moveTo((p[0]-tile.x)*k,(p[2]-tile.z)*k)); g.stroke(); }
    for(const f of layers.building||[]) if(f.p.extrude==="true"){ const v=Math.min(1,(f.p.height||5)/160); fill(scaled(f),`rgb(${150+v*105},${80+v*130},${60+v*140})`); }
    for(const t of TRACKS){ g.strokeStyle=t.c; g.lineWidth=3; g.beginPath(); t.X.forEach((x,i)=>i?g.lineTo((x-tile.x)*k,(t.Z[i]-tile.z)*k):g.moveTo((x-tile.x)*k,(t.Z[i]-tile.z)*k)); g.stroke(); }
    const h=document.createElement("strong"); h.textContent=name; document.getElementById("plans").append(h,c);
  }
})();
