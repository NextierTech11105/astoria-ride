"use strict";
// Builds one map tile as plain arrays, a slice at a time, so riding stays smooth while the
// next blocks load. bike.js turns the arrays into meshes.
function mesh(){ return {xyz:[],nor:[],uv:[],rgb:[],index:[]}; }
function vertex(m,x,y,z,nx,ny,nz,u,v,c){
  m.xyz.push(x,y,z); m.nor.push(nx,ny,nz); m.uv.push(u,v); m.rgb.push(c[0],c[1],c[2]);
}
function flatPolygon(m,rings,y,color,size){
  const contour=rings[0].map(p=>new THREE.Vector2(p[0],p[1]));
  const holes=rings.slice(1).map(r=>r.map(p=>new THREE.Vector2(p[0],p[1])));
  const start=m.xyz.length/3, all=[contour,...holes].flat(), triangles=[];
  for(const p of all) vertex(m,p.x,y,p.y,0,1,0,p.x/size,p.y/size,color);
  for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(contour,holes)){
    const A=all[a], B=all[b], C=all[c];
    if(!A || !B || !C) continue;
    const up=(B.y-A.y)*(C.x-A.x)-(B.x-A.x)*(C.y-A.y);
    m.index.push(start+a,start+(up>0?b:c),start+(up>0?c:b));
    triangles.push([A,B,C,Math.abs(up)/2]);
  }
  return triangles;
}
function ribbon(m,pts,w,color,scale=8,shift=0,lift=0){
  const start=m.xyz.length/3, n=pts.length;
  let run=0;
  for(let i=0;i<n;i++){
    const p=pts[i], a=pts[Math.max(0,i-1)], b=pts[Math.min(n-1,i+1)];
    let dx=b[0]-a[0], dz=b[2]-a[2], len=Math.hypot(dx,dz)||1;
    let nx=-dz/len, nz=dx/len, grow=1;
    if(i>0 && i<n-1){
      const l=Math.hypot(p[0]-a[0],p[2]-a[2])||1;
      grow=Math.min(1.8,1/Math.max(.4,Math.abs(-(p[2]-a[2])/l*nx+(p[0]-a[0])/l*nz)));
    }
    if(i) run+=Math.hypot(p[0]-a[0],p[2]-a[2]);
    for(const side of [-1,1]){
      const o=(shift+side*w/2)*grow;
      vertex(m,p[0]+nx*o,p[1]+lift,p[2]+nz*o,0,1,0,side*w/2/scale,run/scale,color);
    }
    if(i) m.index.push(start+2*i-2,start+2*i-1,start+2*i,start+2*i-1,start+2*i+1,start+2*i);
  }
}
function disc(m,x,z,r,color){
  const start=m.xyz.length/3;
  vertex(m,x,0,z,0,1,0,0,0,color);
  for(let i=0;i<10;i++) vertex(m,x+Math.cos(i*.628318)*r,0,z+Math.sin(i*.628318)*r,0,1,0,0,0,color);
  for(let i=0;i<10;i++) m.index.push(start,start+1+(i+1)%10,start+1+i);
}
function block(m,x,y,z,w,h,l,angle,color){
  // Box standing on y, turned so its length runs along angle (0 = north).
  const s=Math.sin(angle), c=Math.cos(angle);
  const put=(a,b)=>[x+c*a+s*b,z+s*a-c*b];
  const q=[put(-w/2,-l/2),put(w/2,-l/2),put(w/2,l/2),put(-w/2,l/2)];
  for(let i=0;i<4;i++){
    const a=q[i], b=q[(i+1)%4], k=m.xyz.length/3;
    const len=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
    const nx=-(b[1]-a[1])/len, nz=(b[0]-a[0])/len;
    for(const [p,yy] of [[a,y],[b,y],[b,y+h],[a,y+h]]) vertex(m,p[0],yy,p[1],nx,0,nz,0,0,color);
    m.index.push(k,k+1,k+2,k,k+2,k+3);
  }
  for(const [yy,ny] of [[y+h,1],[y,-1]]){
    const k=m.xyz.length/3;
    for(const p of q) vertex(m,p[0],yy,p[1],0,ny,0,0,0,color);
    if(ny>0) m.index.push(k,k+1,k+2,k,k+2,k+3);
    else m.index.push(k,k+2,k+1,k,k+3,k+2);
  }
}
function pointAt(pts,s){
  for(let i=1;i<pts.length;i++){
    const a=pts[i-1], b=pts[i], len=Math.hypot(b[0]-a[0],b[2]-a[2]);
    if(s<=len || i===pts.length-1){
      const t=len?Math.max(0,Math.min(1,s/len)):0;
      return {x:a[0]+(b[0]-a[0])*t,y:a[1]+(b[1]-a[1])*t,z:a[2]+(b[2]-a[2])*t,angle:Math.atan2(b[0]-a[0],-(b[2]-a[2]))};
    }
    s-=len;
  }
}
const lengthOf=pts=>pts.reduce((sum,p,i)=>i?sum+Math.hypot(p[0]-pts[i-1][0],p[2]-pts[i-1][2]):0,0);
function slice(pts,from,to){
  const out=[], a=pointAt(pts,from), b=pointAt(pts,to);
  out.push([a.x,a.y,a.z]);
  let run=0;
  for(let i=1;i<pts.length;i++){
    run+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][2]-pts[i-1][2]);
    if(run>from+.05 && run<to-.05) out.push(pts[i]);
  }
  out.push([b.x,b.y,b.z]);
  return out;
}

const PALETTE=[[.80,.50,.40],[.86,.79,.66],[.60,.45,.39],[.66,.76,.84],[.79,.75,.70],[.72,.42,.35],[.90,.86,.78]];
// kind: "near" is a full block, "far" is only its towers for the skyline, "ground" is distant land and water.
function* buildTile(world,layers,tx,ty,zoom,kind="near"){
  const size=tileSpan(zoom), [ox,oz]=tileCorner(tx,ty,zoom);
  const near=kind==="near";
  const tile={id:zoom+"/"+tx+"/"+ty,x:ox,z:oz,size,touched:new Set(),edges:[],water:[],stats:{buildings:0,roads:0,bridges:0,rail:0,nodes:0}};
  const scale=lines=>lines.map(l=>l.map(p=>[p[0]*size,p[1]*size]));
  const out={park:mesh(),water:mesh(),curb:mesh(),road:mesh(),path:mesh(),paint:mesh(),deck:mesh(),wood:mesh(),steel:mesh(),roof:mesh(),shop:mesh(),
    walls:[mesh(),mesh(),mesh(),mesh()],far:new Map()};
  tile.meshes=out;
  const WHITE=[1,1,1];
  if(kind==="far"){ yield* buildings(); return tile; }

  for(const f of layers.water||[]) if(f.type===3) for(const poly of polygons(scale(f.lines))){
    tile.water.push(poly);
    flatPolygon(out.water,poly,0,WHITE,60);
  }
  yield;
  const lawns=[];
  for(const f of layers.landuse||[]) if(f.type===3 && GREEN.has(f.p.class)) for(const poly of polygons(scale(f.lines))){
    const shade=f.p.class==="pitch"?[.82,1.05,.8]:WHITE;
    const triangles=flatPolygon(out.park,poly,0,shade,14);
    if(near && f.p.class!=="pitch") lawns.push(...triangles);
  }
  yield;

  // Streets
  const lines=[];
  for(const f of layers.road||[]){
    if(f.type!==2 || f.p.structure==="tunnel") continue;
    // Subway tracks come from the MTA shapes in subway.js, not from the map.
    if(f.p.type==="subway") continue;
    const rail=f.p.class==="major_rail" || f.p.class==="minor_rail";
    const w=WIDTH[f.p.class];
    if(!w && !rail) continue;
    if(f.p.class==="path" && ["sidewalk","crossing","steps","corridor"].includes(f.p.type)) continue;
    if(!near && (rail || SMALL.has(f.p.class) || f.p.class==="street" || f.p.class==="street_limited")) continue;
    const bridge=f.p.structure==="bridge";
    for(const part of scale(f.lines)) for(const flat of clipLine(part,size)){
      if(lengthOf(flat.map(p=>[p[0],0,p[1]]))<.3) continue;
      let pts;
      if(bridge){
        // Long straight spans need points along the climb.
        pts=[];
        for(let i=0;i<flat.length;i++){
          if(i){
            const a=flat[i-1], b=flat[i], n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/14);
            for(let k=1;k<n;k++) pts.push([a[0]+(b[0]-a[0])*k/n,0,a[1]+(b[1]-a[1])*k/n]);
          }
          pts.push([flat[i][0],0,flat[i][1]]);
        }
        for(const p of pts) p[1]=bridgeHeight(p[0]+ox,p[2]+oz);
      }else pts=flat.map(p=>[p[0],0,p[1]]);
      const high=pts.some(p=>p[1]>.05);
      if(rail){
        if(!bridge) continue;
        tile.stats.rail++;
        const h=high?0:9.2, el=pts.map(p=>[p[0],p[1]+h,p[2]]);
        ribbon(out.steel,el,8,[.42,.46,.46],8);
        ribbon(out.steel,el,8,[.20,.23,.24],8,0,-1.1);
        const len=lengthOf(el);
        for(let s=3;s<len;s+=high?9:14){
          const p=pointAt(el,s), c=Math.cos(p.angle), n=Math.sin(p.angle);
          for(const e of [-4,4]) block(out.steel,p.x+c*e,p.y-1.3,p.z+n*e,.35,1.4,high?9:14.1,p.angle,[.30,.40,.38]);
          if(high) continue;
          for(const e of [-3.8,3.8]) block(out.steel,p.x+c*e,0,p.z+n*e,.55,h-1.1,.55,p.angle,[.32,.43,.40]);
          block(out.steel,p.x,h-1.7,p.z,8.6,.6,.5,p.angle,[.30,.40,.38]);
        }
        continue;
      }
      lines.push({pts,w,cls:f.p.class,type:f.p.type,name:f.p.name||"",oneway:f.p.oneway==="true",bikeLane:f.p.bike_lane && f.p.bike_lane!=="no"?f.p.bike_lane:"",bridge,high,cuts:[],len:lengthOf(pts)});
    }
  }
  tile.stats.roads=lines.length;
  yield;
  if(!near){
    for(const l of lines) ribbon(out.road,l.pts,l.w,WHITE,10);
    return tile;
  }

  // Find where streets cross, for corners, crosswalks, signals and the routing graph.
  const grid=new Map(), G=60;
  const segs=[];
  for(const l of lines){
    let run=0;
    for(let i=1;i<l.pts.length;i++){
      const a=l.pts[i-1], b=l.pts[i], len=Math.hypot(b[0]-a[0],b[2]-a[2]);
      const seg={l,a,b,s:run,len,i};
      run+=len;
      segs.push(seg);
      for(let x=Math.floor((Math.min(a[0],b[0])-1)/G);x<=Math.floor((Math.max(a[0],b[0])+1)/G);x++)
        for(let z=Math.floor((Math.min(a[2],b[2])-1)/G);z<=Math.floor((Math.max(a[2],b[2])+1)/G);z++){
          const key=x+","+z;
          if(!grid.has(key)) grid.set(key,[]);
          grid.get(key).push(seg);
        }
    }
  }
  yield;
  let work=0;
  const seenPairs=new Set();
  segs.forEach((s,i)=>{s.id=i;});
  for(const cell of grid.values()){
    for(let i=0;i<cell.length;i++) for(let j=i+1;j<cell.length;j++){
      const p=cell[i], q=cell[j];
      if(p.l===q.l && Math.abs(p.i-q.i)<2) continue;
      if(!p.len || !q.len) continue;
      const key=p.id*1e6+q.id;
      if(seenPairs.has(key)) continue;
      seenPairs.add(key);
      const rx=(p.b[0]-p.a[0])/p.len, rz=(p.b[2]-p.a[2])/p.len;
      const sx=(q.b[0]-q.a[0])/q.len, sz=(q.b[2]-q.a[2])/q.len;
      const dx=q.a[0]-p.a[0], dz=q.a[2]-p.a[2];
      const cross=rx*sz-rz*sx;
      let t,u;
      if(Math.abs(cross)<.08){
        // End to end: only the shared point matters.
        t=u=null;
        for(const [pe,pt] of [[p.a,0],[p.b,p.len]]) for(const [qe,qt] of [[q.a,0],[q.b,q.len]]){
          if(Math.hypot(pe[0]-qe[0],pe[2]-qe[2])<1){ t=pt; u=qt; }
        }
        if(t===null) continue;
      }else{
        t=(dx*sz-dz*sx)/cross; u=(dx*rz-dz*rx)/cross;
        const slack=1;
        if(t<-slack || u<-slack || t>p.len+slack || u>q.len+slack) continue;
        t=Math.max(0,Math.min(p.len,t)); u=Math.max(0,Math.min(q.len,u));
      }
      const hp=p.a[1]+(p.b[1]-p.a[1])*t/p.len, hq=q.a[1]+(q.b[1]-q.a[1])*u/q.len;
      if(Math.abs(hp-hq)>1.6) continue;
      const x=p.a[0]+rx*t, z=p.a[2]+rz*t, angle=Math.abs(cross);
      p.l.cuts.push({s:p.s+t,x,y:hp,z,w:q.l.w,cls:q.l.cls,angle});
      q.l.cuts.push({s:q.s+u,x,y:hq,z,w:p.l.w,cls:p.l.cls,angle});
    }
    if(++work%12===0) yield;
  }

  const YELLOW=[1,.72,.12], PALE=[.95,.95,.92], LANE=[.22,.62,.36];
  const signals=new Map();
  for(const l of lines){
    const small=SMALL.has(l.cls);
    if(l.high){
      const wood=l.cls==="path"||l.cls==="pedestrian";
      ribbon(wood?out.wood:out.deck,l.pts,l.w,WHITE,wood?3:10);
      ribbon(out.steel,l.pts.map(p=>[p[0],p[1]-.9,p[2]]),l.w+.8,[.25,.27,.29],8);
      for(let i=1;i<l.pts.length;i++){
        const a=l.pts[i-1], b=l.pts[i];
        if(Math.max(a[1],b[1])<.5) continue;
        const angle=Math.atan2(b[0]-a[0],-(b[2]-a[2])), c=Math.cos(angle), n=Math.sin(angle), len=Math.hypot(b[0]-a[0],b[2]-a[2]);
        for(const e of [-1,1]){
          const x=(a[0]+b[0])/2+c*e*(l.w/2+.12), z=(a[2]+b[2])/2+n*e*(l.w/2+.12), y=(a[1]+b[1])/2;
          block(out.steel,x,y+1.08,z,.1,.1,len+.2,angle,[.62,.58,.50]);
          block(out.steel,x,y+.55,z,.05,.06,len+.2,angle,[.5,.5,.48]);
          block(out.steel,x,y-.9,z,.3,1,len+.2,angle,[.33,.38,.42]);
          block(out.steel,a[0]+c*e*(l.w/2+.12),a[1],a[2]+n*e*(l.w/2+.12),.1,1.15,.1,angle,[.55,.53,.48]);
        }
      }
    }else{
      const park=l.cls==="path"||l.cls==="track"||l.cls==="pedestrian";
      if(!park) ribbon(out.curb,l.pts,l.w+.7,[.93,.91,.87],8);
      ribbon(park?out.path:out.road,l.pts,l.w,WHITE,park?5:10);
      if(!park) for(const p of [l.pts[0],l.pts.at(-1)]) if(p[0]>1 && p[2]>1 && p[0]<size-1 && p[2]<size-1) disc(out.road,p[0],p[2],l.w/2,WHITE);
    }
    l.cuts.sort((a,b)=>a.s-b.s);
    if(!small){
      // Lane paint stops at corners; crosswalks sit just outside them.
      const corners=l.cuts.filter(c=>c.angle>.4 && !["service","path","track","pedestrian"].includes(c.cls)).map(c=>({...c,half:c.w/2/Math.max(.5,c.angle)}));
      const lift=l.high ? .03 : 0;
      let from=0;
      for(const c of [...corners,{s:l.len,half:-3.2}]){
        const to=c.s-c.half-3.2;
        if(to-from>3){
          const run=slice(l.pts,from,to);
          if(!l.oneway && !FAST.has(l.cls)) for(const o of [-.17,.17]) ribbon(out.paint,run,.12,YELLOW,8,o,lift);
          const lanes=Math.max(1,Math.round((l.w-4.6)/3.2)), room=l.w-4.6;
          for(let k=1;k<lanes;k++){
            const o=-room/2+room*k/lanes;
            if(!l.oneway && Math.abs(o)<1) continue;
            for(let s=from;s<to-3;s+=9) ribbon(out.paint,slice(l.pts,s,s+3),.13,PALE,8,o,lift);
          }
          if(l.bikeLane && !FAST.has(l.cls)){
            const side=l.bikeLane==="left"?-1:1;
            ribbon(out.paint,run,1.6,LANE,8,side*(l.w/2-3),lift);
            for(const o of [-.85,.85]) ribbon(out.paint,run,.12,PALE,8,side*(l.w/2-3)+o,lift);
          }
        }
        from=Math.max(from,c.s+c.half+3.2);
        if(c.x===undefined || l.high) continue;
        for(const dir of [-1,1]){
          const s=c.s+dir*(c.half+1.7);
          if(s<1 || s>l.len-1 || corners.some(o=>o!==c && Math.abs(o.s-c.s)>4 && Math.abs(o.s-s)<o.half)) continue;
          const p=pointAt(l.pts,s), k=Math.cos(p.angle), n=Math.sin(p.angle);
          for(let o=-l.w/2+.7;o<l.w/2-.3;o+=1.15){
            const x=p.x+k*o, z=p.z+n*o;
            ribbon(out.paint,[[x-n*1.4,0,z+k*1.4],[x+n*1.4,0,z-k*1.4]],.52,PALE);
          }
        }
        const spot=Math.round(c.x/14)+","+Math.round(c.z/14);
        if(!signals.has(spot) && (l.w>=11 || c.w>=11)) signals.set(spot,{x:c.x,z:c.z,w:l.w,c:c.w,angle:pointAt(l.pts,c.s).angle});
      }
    }
    // Routing graph edges between crossings
    const marks=[0,...l.cuts.map(c=>c.s),l.len].filter((s,i,all)=>!i || s-all[i-1]>1.5 || i===all.length-1);
    if(marks.length>2 && marks.at(-1)-marks.at(-2)<=1.5) marks.splice(-2,1);
    for(let i=1;i<marks.length;i++){
      const pts=slice(l.pts,marks[i-1],marks[i]).map(p=>[p[0]+ox,p[1],p[2]+oz]);
      const a=world.node(...pts[0]), b=world.node(...pts.at(-1));
      if(a===b) continue;
      const edge={a,b,pts,len:lengthOf(pts),cls:l.cls,w:l.w,name:l.name,oneway:l.oneway,bikeLane:l.bikeLane,bridge:l.bridge,tile};
      a.edges.push(edge); b.edges.push(edge);
      tile.edges.push(edge);
      for(let k=1;k<pts.length;k++){
        const p=pts[k-1], q=pts[k];
        world.put(tile,"road",p[0],p[2],q[0],q[2],l.w/2+1,{tile,edge,cls:l.cls,w:l.w,bridge:l.bridge,name:l.name,ax:p[0],ay:p[1],az:p[2],bx:q[0],by:q[1],bz:q[2]});
      }
    }
    if(++work%25===0) yield;
  }
  yield* buildings();
  yield* props();
  world.tiles.set(tile.id,tile);
  tile.stats.nodes=new Set(tile.edges.flatMap(e=>[e.a,e.b])).size;
  return tile;

  function* buildings(){
    let count=0;
    for(const f of layers.building||[]){
      if(f.type!==3 || f.p.extrude!=="true" || f.p.underground==="true") continue;
      const height=Math.max(3,f.p.height||6), base=f.p.min_height||0;
      if(!near && height<26) continue;
      for(const rings of polygons(scale(f.lines))){
        const ring=rings[0], cx=ring.reduce((s,p)=>s+p[0],0)/ring.length, cz=ring.reduce((s,p)=>s+p[1],0)/ring.length;
        // Same building, same look, in every tile that holds part of it.
        const seed=f.id??Math.round(height*10), r=hash(seed+Math.round((cx+ox)/40),Math.round((cz+oz)/40));
        const style=height>75?(r<.62?3:1):height>32?(r<.3?3:r<.65?1:0):Math.floor(r*3);
        const tone=.82+hash(seed,7)*.34;
        const pick=PALETTE[style===3?3:style===0?(r<.17?5:0):style===1?(r<.5?1:6):(r<.8?2:4)];
        const color=pick.map(c=>Math.min(1.15,c*tone));
        let target=out;
        if(!near){
          const key=tileAt(cx+ox,cz+oz,15).join("/");
          if(!out.far.has(key)) out.far.set(key,{walls:[mesh(),mesh(),mesh(),mesh()],roof:mesh()});
          target=out.far.get(key);
        }
        const wall=target.walls[style], shopFront=near && base<1 && height>6.5 && hash(seed,3)<(height>32?.8:.5);
        for(const loop of rings) for(let i=0;i<loop.length;i++){
          const cut=clipSegment(loop[i],loop[(i+1)%loop.length],size);
          if(!cut) continue;
          const [a,b]=cut, dx=b[0]-a[0], dz=b[1]-a[1], len=Math.hypot(dx,dz);
          if(len<.05) continue;
          const nx=dz/len, nz=-dx/len, u=Math.floor(hash(seed,i)*8)/8;
          const face=(m,y0,y1,u0,u1,v0,v1,shadeLow)=>{
            const k=m.xyz.length/3, low=color.map(c=>c*shadeLow);
            const tint=m===out.shop?[1,1,1]:color, dark=m===out.shop?[.9,.9,.9]:low;
            // From the street, a wall runs right to left, so signs read from b to a.
            vertex(m,a[0],y0,a[1],nx,0,nz,u1,v0,dark);
            vertex(m,b[0],y0,b[1],nx,0,nz,u0,v0,dark);
            vertex(m,b[0],y1,b[1],nx,0,nz,u0,v1,tint);
            vertex(m,a[0],y1,a[1],nx,0,nz,u1,v1,tint);
            m.index.push(k,k+2,k+1,k,k+3,k+2);
          };
          const floors=(height-base)/3.4, bays=Math.max(1,Math.round(len/3.1))/4;
          let y=base;
          if(shopFront && len>4.5){
            const n=Math.max(1,Math.round(len/5.2));
            face(out.shop,0,4.1,u,u+n/8,0,1,1);
            y=4.1;
          }
          face(wall,y,height,u,u+(len<1.6?.02:bays),(y-base)/13.6,floors/4,y>1 || !near ? .92 : .66);
          if(near && base<2.2){
            world.put(tile,"wall",a[0]+ox,a[1]+oz,b[0]+ox,b[1]+oz,1.2,{tile,ax:a[0]+ox,az:a[1]+oz,bx:b[0]+ox,bz:b[1]+oz,nx,nz,top:height});
          }
        }
        const top=style===3?[.56,.60,.64]:[.70*tone,.66*tone,.60*tone];
        const triangles=flatPolygon(target.roof,rings,height,top,10);
        if(cx>=0 && cz>=0 && cx<size && cz<size) tile.stats.buildings++;
        if(!near || cx<0 || cz<0 || cx>=size || cz>=size || !triangles.length) continue;
        const big=triangles.reduce((m,t)=>t[3]>m[3]?t:m);
        if(big[3]<14) continue;
        const x=(big[0].x+big[1].x+big[2].x)/3, z=(big[0].y+big[1].y+big[2].y)/3;
        if(height>14 && big[3]>45 && r<.42){
          // Rooftop water tank
          for(const i of [-1,1]) for(const j of [-1,1]) block(out.steel,x+i*1.2,height,z+j*1.2,.2,2.8,.2,0,[.24,.22,.21]);
          for(const [w,y,h] of [[3.6,2.8,3.6],[2.6,6.4,.6],[1.3,7,.5]]) for(const turn of [0,.7854]) block(out.steel,x,height+y,z,w,h,w,turn,h>1?[.52,.36,.26]:[.35,.31,.29]);
        }else{
          block(out.steel,x,height,z,2.6,1.3,2,r*3,[.66,.67,.66]);
          if(r<.5) block(out.steel,x+2.4,height,z+1,2.2,2.5,2.8,0,[.60,.50,.43]);
        }
      }
      if(++count%(near?45:200)===0) yield;
    }
  }
  function* props(){
    const prop=(kind,x,z,angle,seed)=>{
      const X=x+ox, Z=z+oz;
      world.put(tile,"prop",X,Z,X,Z,0,{tile,kind,x:X,z:Z,y:0,angle,seed});
    };
    const clear=(x,z,gap)=>{
      const X=x+ox, Z=z+oz;
      for(const wall of world.at("wall",X,Z)) if(world.distanceTo(wall,X,Z).d<gap) return false;
      for(const seg of world.at("road",X,Z)) if(!seg.bridge && world.distanceTo(seg,X,Z).d<seg.w/2+.5) return false;
      return true;
    };
    for(const l of lines){
      if(SMALL.has(l.cls) || FAST.has(l.cls) || l.high || l.bridge) continue;
      const corners=l.cuts.filter(c=>c.angle>.3);
      const open=(s,gap)=>s>gap && s<l.len-gap && corners.every(c=>Math.abs(c.s-s)>c.w/2+gap);
      for(const side of [-1,1]){
        const laneSide=l.bikeLane && (l.bikeLane==="left"?-1:1)===side;
        for(let s=4;s<l.len-4;s+=6.1){
          const r=hash(Math.round(s*10+ox),Math.round(l.pts[0][0]*7+side));
          const p=pointAt(l.pts,s), c=Math.cos(p.angle), n=Math.sin(p.angle);
          if(l.w>8 && r<.8 && open(s,7)){
            const o=side*(l.w/2-1.15);
            prop("car",p.x+c*o,p.z+n*o,p.angle+(l.oneway||side>0?0:Math.PI),r);
          }
          const edge=side*(l.w/2+1.5), x=p.x+c*edge, z=p.z+n*edge;
          const k=Math.round(s/6.1);
          if(k%2===0 && r>.3 && open(s,6)){ if(clear(x,z,1.6)) prop("tree",x,z,r*6,r); }
          else if(k%5===3 && open(s,4)){ if(clear(x,z,.5)) prop("lamp",x-c*side*.7,z-n*side*.7,p.angle+(side>0?-Math.PI/2:Math.PI/2),r); }
          else if(r<.09 && clear(x,z,.6)) prop(r<.045?"bags":"hydrant",x,z,p.angle,r);
        }
      }
      if(++work%20===0) yield;
    }
    for(const s of signals.values()){
      if(s.x<0 || s.z<0 || s.x>=size || s.z>=size) continue;
      const c=Math.cos(s.angle), n=Math.sin(s.angle);
      for(const [i,j,turn] of [[1,1,0],[-1,-1,Math.PI]]){
        const a=i*(s.w/2+.9), b=j*(s.c/2+.9);
        prop("signal",s.x+c*a+n*b,s.z+n*a-c*b,s.angle+turn,0);
      }
    }
    yield;
    for(const [a,b,c,area] of lawns){
      const n=Math.min(1500,area/85);
      for(let i=0;i<Math.floor(n+hash(a.x*9,b.y*9));i++){
        let u=hash(a.x*31+i*17,c.y*13+i), v=hash(b.x*11-i,a.y*37+i*7);
        if(u+v>1){ u=1-u; v=1-v; }
        const x=a.x+(b.x-a.x)*u+(c.x-a.x)*v, z=a.y+(b.y-a.y)*u+(c.y-a.y)*v;
        if(x<0 || z<0 || x>=size || z>=size) continue;
        if(clear(x,z,2.5)) prop("tree",x,z,u*6,v);
        if(++work%300===0) yield;
      }
    }
  }
}
