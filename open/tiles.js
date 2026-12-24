"use strict";
// Reads Mapbox Streets v8 vector tiles and turns them into streets, buildings, water and
// bridges in metres. East is +x, south is +z, up is +y, measured from Ditmars Blvd.
// Nothing in this file needs WebGL, so node and the ?check page can run it.
const HOME=[-73.912034,40.775036];
const mercX=lon=>(lon+180)/360;
const mercY=lat=>.5-Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))/(2*Math.PI);
const WORLD=40075016.686*Math.cos(40.75*Math.PI/180);
const OX=mercX(HOME[0]), OY=mercY(HOME[1]);
const toXZ=([lon,lat])=>[(mercX(lon)-OX)*WORLD,(mercY(lat)-OY)*WORLD];
const toLngLat=(x,z)=>{
  const mx=x/WORLD+OX, my=z/WORLD+OY;
  return [mx*360-180,Math.atan(Math.sinh(Math.PI*(1-2*my)))*180/Math.PI];
};
const tileSpan=zoom=>WORLD/2**zoom;
function tileAt(x,z,zoom){
  const n=2**zoom;
  return [Math.floor((x/WORLD+OX)*n),Math.floor((z/WORLD+OY)*n)];
}
const tileCorner=(tx,ty,zoom)=>[(tx/2**zoom-OX)*WORLD,(ty/2**zoom-OY)*WORLD];

function decodeTile(buffer,wanted){
  const bytes=new Uint8Array(buffer), data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const utf8=new TextDecoder();
  let at=0;
  function varint(){
    let value=0, scale=1, b;
    do{ b=bytes[at++]; value+=(b&127)*scale; scale*=128; }while(b>127);
    return value;
  }
  function each(end,visit){
    while(at<end){
      const tag=varint(), type=tag&7;
      const size=type===2?varint():0, next=at+size;
      if(visit(tag>>3,type,next)===true) continue;
      if(type===2) at=next;
      else if(type===0) varint();
      else at+=type===1?8:4;
    }
  }
  const layers={};
  each(bytes.length,(field,type,end)=>{
    if(field!==3) return;
    let name="", extent=4096;
    const raw=[], keys=[], values=[];
    each(end,(f,t,stop)=>{
      if(f===1) name=utf8.decode(bytes.subarray(at,stop));
      else if(f===2) raw.push([at,stop]);
      else if(f===3) keys.push(utf8.decode(bytes.subarray(at,stop)));
      else if(f===4){
        let value=null;
        each(stop,(k,w,last)=>{
          if(k===1){ value=utf8.decode(bytes.subarray(at,last)); return; }
          if(k===2){ value=data.getFloat32(at,true); return; }
          if(k===3){ value=data.getFloat64(at,true); return; }
          value=varint();
          if(k===6) value=value%2?-(value+1)/2:value/2;
          if(k===7) value=!!value;
          return true;
        });
        values.push(value);
      }else if(f===5){ extent=varint(); return true; }
    });
    if(!wanted.includes(name)) return;
    layers[name]=raw.map(([start,stop])=>{
      at=start;
      const p={};
      let type=0, lines=[];
      each(stop,(f,t,last)=>{
        if(f===3){ type=varint(); return true; }
        if(f===2) while(at<last){ const k=varint(); p[keys[k]]=values[varint()]; }
        if(f===4){
          let x=0, y=0, line;
          while(at<last){
            const command=varint(), kind=command&7;
            for(let n=command>>3;n>0;n--){
              if(kind===7) continue;
              const dx=varint(), dy=varint();
              x+=dx%2?-(dx+1)/2:dx/2;
              y+=dy%2?-(dy+1)/2:dy/2;
              if(kind===1) lines.push(line=[]);
              line.push([x/extent,y/extent]);
            }
          }
        }
        if(t===2){ at=last; return true; }
      });
      return {type,p,lines};
    });
    at=end;
  });
  return layers;
}
function ringArea(ring){
  let sum=0;
  for(let i=0;i<ring.length;i++){
    const a=ring[i], b=ring[(i+1)%ring.length];
    sum+=a[0]*b[1]-b[0]*a[1];
  }
  return sum/2;
}
function polygons(rings){
  const out=[];
  for(const ring of rings){
    if(ring.length<3) continue;
    if(ringArea(ring)>0 || !out.length) out.push([ring]);
    else out.at(-1).push(ring);
  }
  return out;
}
// Neighbouring tiles overlap slightly. Cutting at the shared edge avoids doubled walls
// and makes streets meet at the same point on both sides.
function clipSegment(a,b,size){
  let t0=0, t1=1;
  const dx=b[0]-a[0], dz=b[1]-a[1];
  for(const [p,q] of [[-dx,a[0]],[dx,size-a[0]],[-dz,a[1]],[dz,size-a[1]]]){
    if(p===0){ if(q<0) return null; }
    else if(p<0) t0=Math.max(t0,q/p);
    else t1=Math.min(t1,q/p);
  }
  if(t0>=t1) return null;
  return [t0>0?[a[0]+dx*t0,a[1]+dz*t0]:a,t1<1?[a[0]+dx*t1,a[1]+dz*t1]:b];
}
function clipLine(line,size){
  const out=[];
  let run;
  for(let i=1;i<line.length;i++){
    const cut=clipSegment(line[i-1],line[i],size);
    if(!cut){ run=null; continue; }
    if(!run || run.at(-1)[0]!==cut[0][0] || run.at(-1)[1]!==cut[0][1]) out.push(run=[cut[0]]);
    run.push(cut[1]);
  }
  return out;
}

// Mapbox marks a road as a bridge but not how high it is. The East River crossings get a
// profile: street level at each end, climbing to the deck. End points were traced from
// the bridge footpaths in the map (city.html?check=lines); heights are approximate.
const BRIDGES=[
  {name:"Brooklyn Bridge",ends:[[-74.00066,40.70913],[-73.99201,40.70229]],middle:[-73.9969,40.7061],span:486,deck:30,tower:80,stone:true},
  {name:"Manhattan Bridge",ends:[[-73.99441,40.71443],[-73.98625,40.69981]],middle:[-73.9908,40.7075],span:448,deck:41,tower:98,color:0x3f77a8},
  {name:"Williamsburg Bridge",ends:[[-73.98426,40.71713],[-73.96050,40.71028]],middle:[-73.9722,40.7135],span:488,deck:41,tower:95,color:0x8b9396},
  {name:"Queensboro Bridge",ends:[[-73.96300,40.76030],[-73.94171,40.75142]],middle:[-73.9545,40.7568],span:620,deck:40,tower:100,color:0xa99c84}
].map(b=>{
  const a=toXZ(b.ends[0]), c=toXZ(b.ends[1]), n=toXZ(b.middle), dx=c[0]-a[0], dz=c[1]-a[1];
  const t=((n[0]-a[0])*dx+(n[1]-a[1])*dz)/(dx*dx+dz*dz), m=[a[0]+dx*t,a[1]+dz*t], long=Math.hypot(dx,dz);
  return {...b,path:[a,m,c],first:long*t,second:long*(1-t)};
});
const ease=t=>{ t=Math.max(0,Math.min(1,t)); return t*t*(3-2*t); };
function along(bridge,x,z){
  let best={off:Infinity,s:0};
  for(let i=0;i<2;i++){
    const [ax,az]=bridge.path[i], [bx,bz]=bridge.path[i+1];
    const dx=bx-ax, dz=bz-az, size=dx*dx+dz*dz;
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/size));
    const off=Math.hypot(ax+dx*t-x,az+dz*t-z);
    if(off<best.off) best={off,s:(i?bridge.first:0)+t*Math.sqrt(size)};
  }
  return best;
}
function bridgeHeight(x,z){
  for(const b of BRIDGES){
    const {off,s}=along(b,x,z);
    if(off>90) continue;
    const near=b.first-b.span/2, far=b.second-b.span/2;
    // Ramps that peel away come down as they leave the bridge.
    return b.deck*(s<b.first?ease(s/near):ease((b.first+b.second-s)/far))*ease((90-off)/50);
  }
  return 0;
}

const WIDTH={motorway:15,trunk:15,primary:17,secondary:16,tertiary:12,street:9.5,street_limited:8,
  motorway_link:7,trunk_link:7,primary_link:7,secondary_link:7,tertiary_link:7,
  service:4.5,pedestrian:6,track:3,path:3};
const SMALL=new Set(["service","pedestrian","track","path"]);
const FAST=new Set(["motorway","motorway_link","trunk"]);
const GREEN=new Set(["park","grass","cemetery","pitch","wood","scrub","agriculture"]);
const hash=(a,b)=>{ let h=Math.imul(a|0,374761393)+Math.imul(b|0,668265263); h=Math.imul(h^h>>>13,1274126177); return ((h^h>>>16)>>>0)/4294967296; };

// One street network for every loaded tile, plus lookups for walls, decks and water.
function newWorld(){
  const CELL=24, cells=new Map(), nodes=new Map(), tiles=new Map();
  const cellKey=(x,z)=>Math.floor(x/CELL)+","+Math.floor(z/CELL);
  let serial=0;
  function put(tile,kind,x0,z0,x1,z1,pad,item){
    const loX=Math.floor((Math.min(x0,x1)-pad)/CELL), hiX=Math.floor((Math.max(x0,x1)+pad)/CELL);
    const loZ=Math.floor((Math.min(z0,z1)-pad)/CELL), hiZ=Math.floor((Math.max(z0,z1)+pad)/CELL);
    for(let i=loX;i<=hiX;i++) for(let j=loZ;j<=hiZ;j++){
      const key=i+","+j;
      let cell=cells.get(key);
      if(!cell) cells.set(key,cell={wall:[],road:[],prop:[]});
      cell[kind].push(item);
      tile.touched.add(key);
    }
  }
  const at=(kind,x,z)=>cells.get(cellKey(x,z))?.[kind]||[];
  function node(x,y,z){
    const i=Math.floor(x/3), j=Math.floor(z/3);
    for(let a=i-1;a<=i+1;a++) for(let b=j-1;b<=j+1;b++) for(const n of nodes.get(a+","+b)||[]){
      if(Math.hypot(n.x-x,n.z-z)<2.4 && Math.abs(n.y-y)<3) return n;
    }
    const n={id:++serial,x,y,z,edges:[]};
    const key=i+","+j;
    if(!nodes.has(key)) nodes.set(key,[]);
    nodes.get(key).push(n);
    return n;
  }
  function distanceTo(seg,x,z){
    const dx=seg.bx-seg.ax, dz=seg.bz-seg.az;
    const t=Math.max(0,Math.min(1,((x-seg.ax)*dx+(z-seg.az)*dz)/(dx*dx+dz*dz||1)));
    return {t,x:seg.ax+dx*t,z:seg.az+dz*t,d:Math.hypot(seg.ax+dx*t-x,seg.az+dz*t-z)};
  }
  function drop(id){
    const tile=tiles.get(id);
    if(!tile) return;
    tiles.delete(id);
    for(const key of tile.touched){
      const cell=cells.get(key);
      for(const kind of ["wall","road","prop"]) cell[kind]=cell[kind].filter(item=>item.tile!==tile);
      if(!cell.wall.length && !cell.road.length && !cell.prop.length) cells.delete(key);
    }
    for(const edge of tile.edges){
      edge.gone=true;
      for(const n of [edge.a,edge.b]){
        n.edges=n.edges.filter(e=>e!==edge);
        if(n.edges.length) continue;
        const key=Math.floor(n.x/3)+","+Math.floor(n.z/3);
        const rest=(nodes.get(key)||[]).filter(m=>m!==n);
        if(rest.length) nodes.set(key,rest); else nodes.delete(key);
      }
    }
  }
  function inWater(x,z){
    for(const tile of tiles.values()){
      if(x<tile.x || z<tile.z || x>=tile.x+tile.size || z>=tile.z+tile.size) continue;
      let inside=false;
      for(const poly of tile.water) for(const ring of poly){
        for(let i=0,j=ring.length-1;i<ring.length;j=i++){
          const [xi,zi]=ring[i], [xj,zj]=ring[j];
          if((zi>z-tile.z)!==(zj>z-tile.z) && x-tile.x<(xj-xi)*(z-tile.z-zi)/(zj-zi)+xi) inside=!inside;
        }
      }
      return inside;
    }
    return false;
  }
  // Highest surface the rider can step onto from height y; null means a drop or water.
  function surface(x,z,y,reach=0){
    let best=null;
    for(const seg of at("road",x,z)){
      if(!seg.bridge) continue;
      const hit=distanceTo(seg,x,z);
      if(hit.d>seg.w/2+reach) continue;
      const h=seg.ay+(seg.by-seg.ay)*hit.t;
      if(h<=y+1.4 && h>=y-2.4 && (best===null || h>best)) best=h;
    }
    if(best!==null) return best;
    return y<2.4 && !inWater(x,z)?0:null;
  }
  // Pushes a circle out of building walls. Runs a few passes for corners.
  function collide(x,z,radius,y=0){
    let touched=false;
    for(let pass=0;pass<3;pass++){
      let moved=false;
      for(const wall of at("wall",x,z)){
        if(y>2.5 || wall.top<y+.5) continue; // only bridge decks are this high; buildings pass beneath
        const hit=distanceTo(wall,x,z);
        const side=(x-wall.ax)*wall.nx+(z-wall.az)*wall.nz;
        if(hit.d>=radius) continue;
        const out=side>=-radius && hit.d<1e-4?[wall.nx,wall.nz]:side<0 && hit.t>0 && hit.t<1?[-(x-hit.x)/hit.d,-(z-hit.z)/hit.d]:[(x-hit.x)/hit.d,(z-hit.z)/hit.d];
        const push=side<0 && hit.t>0 && hit.t<1?radius+hit.d:radius-hit.d;
        x+=out[0]*push; z+=out[1]*push;
        touched=moved=true;
      }
      if(!moved) break;
    }
    return {x,z,touched};
  }
  function nearestRoad(x,z,y=0,ridable=true,reach=3){
    let best=null;
    const i=Math.floor(x/CELL), j=Math.floor(z/CELL), seen=new Set();
    for(let ring=0;ring<=reach && !(best && best.d<ring*CELL-CELL);ring++){
      for(let a=i-ring;a<=i+ring;a++) for(let b=j-ring;b<=j+ring;b++){
        if(Math.max(Math.abs(a-i),Math.abs(b-j))!==ring) continue;
        for(const seg of cells.get(a+","+b)?.road||[]){
          if(seen.has(seg)) continue;
          seen.add(seg);
          if(!seg.edge || (ridable && FAST.has(seg.cls))) continue;
          const hit=distanceTo(seg,x,z), h=seg.ay+(seg.by-seg.ay)*hit.t;
          const score=hit.d+Math.abs(h-y)*3;
          if(!best || score<best.score) best={...hit,score,y:h,seg,edge:seg.edge};
        }
      }
    }
    return best;
  }
  return {CELL,cells,nodes,tiles,at,put,node,distanceTo,drop,inWater,surface,collide,nearestRoad};
}

// Shortest legal-ish way for a bike over the loaded streets. Without a reachable goal it
// returns the way to the closest street end, and the caller asks again as tiles arrive.
function findWay(world,from,goal,fromHeading){
  const start=world.nearestRoad(from.x,from.z,from.y);
  if(!start) return null;
  const cost=e=>e.len*(e.cls==="path"||e.bikeLane?.8:SMALL.has(e.cls)?1.25:1);
  const guess=n=>Math.hypot(n.x-goal.x,n.z-goal.z)*.8;
  const best=new Map(), heap=[];
  function push(f,item){
    heap.push([f,item]);
    let i=heap.length-1;
    while(i && heap[(i-1)>>1][0]>heap[i][0]){ const p=(i-1)>>1; [heap[p],heap[i]]=[heap[i],heap[p]]; i=p; }
  }
  function pop(){
    const top=heap[0], last=heap.pop();
    if(heap.length){
      heap[0]=last;
      for(let i=0;;){
        let c=2*i+1;
        if(c>=heap.length) break;
        if(c+1<heap.length && heap[c+1][0]<heap[c][0]) c++;
        if(heap[c][0]>=heap[i][0]) break;
        [heap[c],heap[i]]=[heap[i],heap[c]]; i=c;
      }
    }
    return top[1];
  }
  function visit(n,g,edge,prev){
    const old=best.get(n);
    if(old && old.g<=g) return;
    best.set(n,{g,edge,prev});
    push(g+guess(n),n);
  }
  const e=start.edge;
  for(const [n,back] of [[e.a,true],[e.b,false]]){
    const away=Math.hypot(n.x-start.x,n.z-start.z);
    const turn=fromHeading===undefined?0:(1-Math.cos(Math.atan2(n.x-from.x,-(n.z-from.z))-fromHeading))*12;
    visit(n,away*(back && e.oneway?2.5:1)+turn,e,null);
  }
  const target=world.nearestRoad(goal.x,goal.z,0);
  let closest=null, closestGuess=Infinity, found=null;
  const done=new Set();
  while(heap.length){
    const n=pop();
    if(done.has(n)) continue;
    done.add(n);
    const h=guess(n);
    if(h<closestGuess){ closestGuess=h; closest=n; }
    if(target && (n===target.edge.a || n===target.edge.b)){ found=n; break; }
    const {g}=best.get(n);
    for(const edge of n.edges){
      if(FAST.has(edge.cls)) continue;
      const forward=edge.a===n;
      visit(forward?edge.b:edge.a,g+cost(edge)*(!forward && edge.oneway?2.5:1),edge,n);
    }
  }
  const points=[];
  for(let n=found||closest;n;){
    const step=best.get(n);
    if(!step.prev){ points.push([n.x,n.y,n.z]); break; }
    const pts=step.edge.a===n?step.edge.pts:[...step.edge.pts].reverse();
    points.push(...pts.slice(0,-1));
    n=step.prev;
  }
  points.push([start.x,start.y,start.z]);
  points.reverse();
  if(found && target.d<60) points.push([target.x,target.y,target.z]);
  return {points,complete:!!found};
}
