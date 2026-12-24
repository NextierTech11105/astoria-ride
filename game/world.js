// Everything outside the train: tunnels, the elevated line, the Manhattan Bridge, the open cut, stations, sky.
// The train never moves. The world slides past it: an object at hop distance h sits at z = dist - h.
import * as THREE from "three";
import {Batch,rng,tex,liveTex,bullet,fitText,posterTex,clamp,lerp} from "./gfx.js";

export const PLAT={X0:1.56,X1:6.2,HZ:31,EXIT:{x:5.3,z:-28.4},KIOSK:{x:4.55,z:14.2}};
const FAR=1e5;

function facade(seed,base,lit){
  // One tile is 12 m wide and 13 m tall: four 3 m bays, four 3.25 m floors. Sizes below are multiples of those.
  const r=rng(seed),W=512,H=512,cols=4,rows=4,cw=W/cols,ch=H/rows;
  const wins=[];for(let i=0;i<cols*rows;i++) wins.push({v:r(),tone:r(),blind:r()});
  const box=i=>{const x=(i%cols)*cw,y=((i/cols)|0)*ch;return [x+cw*.27,y+ch*.24,cw*.46,ch*.52];};
  const map=tex(W,H,g=>{
    g.fillStyle=base;g.fillRect(0,0,W,H);
    for(let y=0;y<H;y+=6){g.fillStyle=`rgba(0,0,0,${.05+r()*.08})`;g.fillRect(0,y,W,1);}
    for(let i=0;i<5200;i++){g.fillStyle=`rgba(${r()<.5?0:255},${r()<.5?0:255},${r()<.5?0:255},.04)`;g.fillRect(r()*W,r()*H,3,2);}
    for(let y=0;y<rows;y++){g.fillStyle="rgba(255,255,255,.12)";g.fillRect(0,y*ch,W,5);g.fillStyle="rgba(0,0,0,.3)";g.fillRect(0,y*ch+5,W,3);}
    wins.forEach((w,i)=>{
      const [wx,wy,ww,wh]=box(i),on=w.v<lit;
      g.fillStyle="#d2ccbf";g.fillRect(wx-5,wy-5,ww+10,wh+10);
      g.fillStyle=on?(w.tone<.25?"#c9dcf5":w.tone<.6?"#f2d49c":"#ecc27a"):"#11161d";g.fillRect(wx,wy,ww,wh);
      if(on){g.fillStyle="rgba(120,80,40,.35)";g.fillRect(wx,wy,ww*(.2+w.blind*.5),wh);}
      else{g.fillStyle="rgba(120,150,190,.2)";g.fillRect(wx,wy,ww,wh*.45);}
      g.fillStyle="#d2ccbf";g.fillRect(wx,wy+wh*.5-2,ww,4);g.fillRect(wx+ww/2-2,wy,4,wh);
      g.fillStyle="#b3ad9f";g.fillRect(wx-9,wy+wh+5,ww+18,7);
      g.fillStyle="rgba(0,0,0,.32)";g.fillRect(wx-9,wy+wh+12,ww+18,4);
      if(w.blind>.84){g.fillStyle="#8d9296";g.fillRect(wx+ww*.18,wy+wh*.62,ww*.64,wh*.34);g.fillStyle="rgba(0,0,0,.35)";for(let k=0;k<5;k++) g.fillRect(wx+ww*.22,wy+wh*.66+k*5,ww*.56,2);}
    });
  });
  const em=tex(W,H,g=>{
    g.fillStyle="#000";g.fillRect(0,0,W,H);
    wins.forEach((w,i)=>{
      if(w.v>=lit) return;
      const [wx,wy,ww,wh]=box(i);
      g.fillStyle=w.tone<.25?"#9fc4ff":w.tone<.6?"#ffd9a0":"#ffc070";g.fillRect(wx,wy,ww,wh);
      g.fillStyle="rgba(0,0,0,.5)";g.fillRect(wx,wy,ww*(.2+w.blind*.5),wh);
    });
  });
  return {map,em};
}

class Field{
  // Instanced things along the track, recycled as the train moves.
  constructor(parent,geo,mat,n,span,lead,place,kinds){
    this.mesh=new THREE.InstancedMesh(geo,mat,n);this.mesh.frustumCulled=false;parent.add(this.mesh);
    this.n=n;this.span=span;this.lead=lead;this.place=place;this.kinds=kinds;
    this.z=new Float32Array(n);this.d=[];
    for(let i=0;i<n;i++){this.z[i]=-lead+span*(i+.5)/n;this.d.push(place(i));}
    this.m=new THREE.Matrix4();this.q=new THREE.Quaternion();this.e=new THREE.Euler();this.p=new THREE.Vector3();this.s=new THREE.Vector3();
  }
  update(dz,dist,world){
    const {n,z,d,m,q,e,p,s,span,lead}=this;
    for(let i=0;i<n;i++){
      z[i]+=dz;
      if(z[i]>span-lead){z[i]-=span;d[i]=this.place(i);}
      const o=d[i],show=world.kindOK(dist-z[i],this.kinds,o.wall);
      p.set(o.x,o.y,z[i]);e.set(o.rx||0,o.ry||0,0);q.setFromEuler(e);
      if(show) s.set(o.sx||1,o.sy||1,o.sz||1); else s.set(0,0,0);
      m.compose(p,q,s);this.mesh.setMatrixAt(i,m);
    }
    this.mesh.instanceMatrix.needsUpdate=true;
  }
}

function buildStation(kind,M,L,posters){
  const g=new THREE.Group(),B=new Batch(),{X0,X1,HZ}=PLAT;
  const sub=kind==="sub",roofed=kind!=="sub";
  B.box(M.concrete,X0,X1,-1.25,0,-HZ,HZ,.45);
  B.box(M.yellow,X0+.04,X0+.64,0,.012,-HZ,HZ,3.2);
  B.box(M.trim,X0,X0+.04,-.06,.014,-HZ,HZ);
  const band=new THREE.MeshLambertMaterial({color:0x2d5f8a});
  const wallTop=sub?3.3:kind==="cut"?5:2.35,wallMat=sub?M.tile:kind==="cut"?M.brickwall:M.canopy;
  if(sub){
    B.box(M.tile,X1,X1+.25,0,3.3,-HZ,HZ,1.1);
    B.box(band,X1-.012,X1,2.42,2.58,-HZ,HZ);
    B.box(M.concrete,-6.45,X1+.25,3.3,3.7,-HZ-.3,HZ+.3,.3);
    B.box(M.tile,-6.18,-6.12,-1.25,3.3,-HZ,HZ,1.1);
    B.box(band,-6.12,-6.105,2.42,2.58,-HZ,HZ);
    for(const e of [-1,1]) B.box(M.tunnel,1.95,X1+.25,-1.25,3.3,e*HZ,e*(HZ+.3),.25);
    for(let z=-27.9;z<=28;z+=4.65){
      B.box(M.concrete,1.7,X1,3.05,3.3,z-.2,z+.2,.4);
      B.box(M.light,3.5,3.62,3.0,3.05,z+1.6,z+3.0);
    }
  }else{
    if(kind==="cut") B.box(M.brickwall,X1,X1+.4,-1.25,5,-HZ,HZ,.25);
    else{
      B.box(M.canopy,X1,X1+.06,0,2.35,-21,21);
      for(let z=-20.5;z<=20.6;z+=2.05) B.box(M.green,X1-.05,X1,0,2.4,z-.04,z+.04);
      for(const [z0,z1] of [[-HZ,-21],[21,HZ]]){
        B.box(M.green,X1-.04,X1+.02,1.05,1.12,z0,z1);B.box(M.green,X1-.04,X1+.02,.55,.6,z0,z1);
        for(let z=z0;z<=z1+.01;z+=1.25) B.box(M.green,X1-.05,X1+.03,0,1.12,z-.03,z+.03);
      }
      B.box(M.green,X0+.3,X1,-1.25,-.9,-HZ,HZ);
    }
    B.box(M.canopy,1.2,X1+.35,3.22,3.3,-21,21);
    B.box(M.green,1.2,1.28,3.0,3.3,-21,21);
    for(let z=-18;z<=18.1;z+=6){
      B.box(M.green,4.5,4.68,0,3.22,z-.09,z+.09);
      B.box(M.green,1.3,X1+.3,3.08,3.22,z-.07,z+.07);
      B.box(M.light,2.9,3.02,3.02,3.07,z+2.2,z+3.6);
    }
  }
  // columns with the stop name facing the train
  const colMat=sub?M.green:M.black;
  if(sub) for(let z=-27.9,i=0;z<=28;z+=4.65,i++){
    B.box(colMat,2.66,2.86,0,3.05,z-.1,z+.1);
    if(i%2===0) B.quad(L.colM,.19,.9,2.655,1.95,z,-Math.PI/2,0);
  }
  // big name signs on the wall, facing the train
  for(const z of [-20.6,-10.3,0,10.3,20.6]){
    if(!sub && Math.abs(z)>19) continue;
    B.quad(L.tabletM,2.5,.52,X1-.016,sub?1.9:1.75,z,-Math.PI/2,0);
  }
  // hanging direction signs, readable from both ends of the platform
  for(const z of [-12,12]){
    B.box(M.black,3.05,5.65,2.52,2.96,z-.03,z+.03);
    B.quad(L.hangM,2.56,.4,4.35,2.74,z+.034,0,0);
    B.quad(L.hangM,2.56,.4,4.35,2.74,z-.034,Math.PI,0);
    for(const x of [3.2,5.5]) B.box(M.black,x-.015,x+.015,2.96,3.25,z-.015,z+.015);
  }
  // benches and bins
  for(const zc of [-6.5,7.6]){
    B.box(M.wood,X1-.78,X1-.22,.42,.48,zc-1.15,zc+1.15,2);
    B.box(M.wood,X1-.28,X1-.22,.48,.95,zc-1.15,zc+1.15,2);
    for(const z of [zc-1.05,zc,zc+1.05]) B.box(M.black,X1-.76,X1-.24,0,.42,z-.03,z+.03);
  }
  for(const z of [3.4,-17.5]){const c=new THREE.CylinderGeometry(.27,.24,.92,12);c.translate(X1-.5,.46,z);B.push(M.black,c);}
  // ad posters: placeholders until a sponsor is dropped in
  [[-15,0],[-2.6,1],[21.5,2]].forEach(([z,i])=>{
    if(!sub && Math.abs(z)>19) return;
    const y=sub?1.38:1.22,h=sub?1.8:1.62;
    B.box(M.trim,X1-.03,X1-.012,y-h/2-.05,y+h/2+.05,z-.66,z+.66);
    B.quad(posters[i],1.2,h,X1-.034,y,z,-Math.PI/2,0);
  });
  // the newsstand
  const kz0=12.6,kz1=15.8,kx=4.9;
  B.box(M.green,kx,X1,0,.95,kz0,kz1);B.box(M.green,kx,X1,2.02,2.5,kz0,kz1);
  B.box(M.green,kx,X1,.95,2.02,kz0,kz0+.08);B.box(M.green,kx,X1,.95,2.02,kz1-.08,kz1);
  B.box(M.wood,kx-.16,kx+.05,.95,1.0,kz0,kz1,2);
  B.quad(L.kioskM,kz1-kz0-.16,1.02,kx+.42,1.485,(kz0+kz1)/2,-Math.PI/2,0);
  B.quad(L.kioskTopM,kz1-kz0,.42,kx-.006,2.26,(kz0+kz1)/2,-Math.PI/2,0);
  // the way out
  const ez=-HZ+.2;
  if(kind==="el"){
    B.quad(M.rubber,1.5,3.6,5.3,.014,-28.6,0,0,[0,0,1,1],-Math.PI/2);
    for(const x of [4.5,6.1]) {B.box(M.green,x-.03,x+.03,0,1.05,-30.4,-26.8);}
    B.box(M.green,4.5,6.1,0,1.05,-30.43,-30.37);
  }else{
    for(let k=0;k<11;k++) B.box(M.concrete,4.45,X1,k*.3,k*.3+.3,-26.6-k*.36-.36,-26.6-k*.36,.5);
    B.box(wallMat,4.33,4.45,0,wallTop,-30.8,-26.6,sub?1.1:.25);
    B.rod(M.pole,.025,"z",-30.6,-26.6,4.52,1.0);
  }
  B.box(M.black,4.4,6.15,2.5,2.9,-26.03,-25.97);
  B.quad(L.exitM,1.7,.38,5.28,2.7,-25.966,0,0);
  B.build(g);
  g.userData={kind,band};
  return g;
}

export function buildWorld(scene,M,adList){
  const world={group:new THREE.Group(),dist:0,D:600,segs:[["el",-FAR,FAR]],night:0};
  scene.add(world.group);
  const R=rng(99);

  // ---------- sky, stars, skyline ----------
  const skyU={top:{value:new THREE.Color()},mid:{value:new THREE.Color()},bot:{value:new THREE.Color()}};
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1800,24,12),new THREE.ShaderMaterial({
    uniforms:skyU,side:THREE.BackSide,depthWrite:false,fog:false,
    vertexShader:"varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:"uniform vec3 top,mid,bot;varying vec3 d;void main(){float h=d.y;vec3 c=h>0.?mix(mid,top,pow(clamp(h*1.7,0.,1.),.6)):mix(mid,bot,clamp(-h*5.,0.,1.));float glow=pow(max(0.,dot(normalize(vec3(d.x,0.,d.z)),vec3(.92,0.,.39))),6.)*clamp(1.-abs(h)*3.2,0.,1.);gl_FragColor=vec4(c+mid*glow*.55,1.);}"
  }));
  sky.renderOrder=-10;scene.add(sky);
  const starGeo=new THREE.BufferGeometry(),sp=[];
  for(let i=0;i<700;i++){const a=R()*6.283,y=.08+R()*.9,rr=Math.sqrt(1-y*y);sp.push(Math.cos(a)*rr*1700,y*1700,Math.sin(a)*rr*1700);}
  starGeo.setAttribute("position",new THREE.Float32BufferAttribute(sp,3));
  const stars=new THREE.Points(starGeo,new THREE.PointsMaterial({color:0xffffff,size:2.2,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false}));
  stars.renderOrder=-9;scene.add(stars);
  const skylineTex=tex(2048,256,(g,w,h)=>{
    const r=rng(5);
    for(let pass=0;pass<2;pass++){
      let x=0;
      while(x<w){
        const bw=14+r()*46,tall=r()<.12,bh=(pass?30:55)+r()*(pass?70:90)+(tall?60+r()*70:0);
        g.fillStyle=pass?"#1a2230":"#273246";g.fillRect(x,h-bh,bw,bh);
        if(tall && r()<.6){g.fillRect(x+bw*.42,h-bh-22,bw*.16,22);}
        for(let yy=h-bh+5;yy<h-4;yy+=6) for(let xx=x+3;xx<x+bw-3;xx+=5) if(r()<(pass?.34:.2)){g.fillStyle=r()<.2?"#bcd6ff":"#ffd99a";g.fillRect(xx,yy,2,3);}
        x+=bw+(r()<.2?r()*14:1);
      }
    }
  },{wrap:true,repeat:[3,1]});
  const skyline=new THREE.Mesh(new THREE.CylinderGeometry(1200,1200,330,48,1,true),new THREE.MeshBasicMaterial({map:skylineTex,transparent:true,side:THREE.BackSide,fog:false,depthWrite:false}));
  skyline.position.y=95;skyline.renderOrder=-8;scene.add(skyline);
  world.sky=[sky,stars,skyline];

  // ---------- ground the train runs over ----------
  const G=world.group;
  M.ties.map.repeat.set(1,400/3.84);
  const track=new THREE.Mesh(new THREE.PlaneGeometry(4,400),M.ties);track.rotation.x=-Math.PI/2;track.position.set(-4,-1.24,0);G.add(track);
  const bedMat=new THREE.MeshLambertMaterial({color:0x121110});
  const bed=new THREE.Mesh(new THREE.PlaneGeometry(13,400),bedMat);bed.rotation.x=-Math.PI/2;bed.position.set(-2,-1.27,0);G.add(bed);
  M.asphalt.map.repeat.set(1,60);
  const street=new THREE.Mesh(new THREE.PlaneGeometry(34,720),M.asphalt);street.rotation.x=-Math.PI/2;street.position.set(-2.5,-9.2,-100);G.add(street);
  const lot=new THREE.Mesh(new THREE.PlaneGeometry(420,720),new THREE.MeshLambertMaterial({color:0x17181a}));lot.position.z=-.08;street.add(lot);
  const water=new THREE.Mesh(new THREE.PlaneGeometry(3000,3000),new THREE.MeshStandardMaterial({color:0x0b1622,roughness:.18,metalness:.6,envMapIntensity:.5}));
  water.rotation.x=-Math.PI/2;water.position.y=-44;G.add(water);
  // el and bridge side rails (static, the posts scroll)
  const railB=new Batch();
  for(const x of [-6.7,2.5]){railB.box(M.green,x-.03,x+.03,-.2,-.13,-200,200);railB.box(M.green,x-.03,x+.03,-.75,-.69,-200,200);}
  railB.box(M.green,-6.9,2.7,-1.6,-1.3,-200,200);
  const rails=new THREE.Group();railB.build(rails);G.add(rails);
  const chordB=new Batch();
  for(const x of [-7.4,3.3]){chordB.box(M.steelDark,x-.25,x+.25,8.7,9.3,-200,200);chordB.box(M.steelDark,x-.25,x+.25,-1.9,-1.3,-200,200);}
  const chords=new THREE.Group();chordB.build(chords);G.add(chords);

  // ---------- recycled instances ----------
  const fields=[];
  const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d);
  const add=(geo,mat,n,span,lead,place,kinds)=>{const f=new Field(G,geo,mat,n,span,lead,place,kinds);fields.push(f);return f;};
  add(box(.24,4.65,.24),M.steelDark,92,142.6,100,()=>({x:-2.05,y:1.07}),["tunnel"]);
  const lamp=new THREE.MeshBasicMaterial({color:new THREE.Color(3,2.5,1.8)});
  add(box(.08,.22,.34),lamp,14,210,150,i=>({x:-6.12,y:1.7+(i%3)*.2}),["tunnel"]);
  add(box(.08,.22,.34),lamp,14,210,150,()=>({x:1.9,y:2.3,wall:true}),["tunnel"]);
  const blue=new THREE.MeshBasicMaterial({color:new THREE.Color(.5,1.2,3.4)});
  add(box(.1,.14,.14),blue,3,330,200,()=>({x:1.88,y:1.5,wall:true}),["tunnel"]);
  add(box(.07,1.1,.07),M.green,150,180,120,i=>({x:i%2?-6.7:2.5,y:-.72}),["el","bridge"]);
  add(box(.4,11.2,.4),M.steelDark,44,165,110,i=>({x:i%2?-7.4:3.3,y:3.7}),["bridge"]);
  add(box(.3,13.4,.3),M.steelDark,44,165,110,i=>({x:i%2?-7.4:3.3,y:3.7,rx:(((i/2)|0)%2?1:-1)*.59}),["bridge"]);
  add(box(18,1.3,9),M.concrete,4,460,330,()=>({x:-2,y:6.1}),["cut"]);
  add(box(.2,1.6,.2),M.black,60,240,170,i=>({x:i%2?-6.5:2.75,y:5.3}),["cut"]);
  // buildings: a few fixed shapes, each instanced
  const TYPES=[[12,9.75,15,"#6b4a3d",.3],[15,16.25,21,"#7c6f62",.42],[12,6.5,15,"#8a5a44",.25],[18,19.5,21,"#5c5f66",.5],[21,32.5,27,"#4a5560",.62],[15,13,18,"#70584a",.36]];
  const roof=new THREE.MeshLambertMaterial({color:0x1b1c1e});
  world.facades=[];
  TYPES.forEach(([w,h,d,col,lit],t)=>{
    const f=facade(31+t*7,col,lit);
    const geo=box(w,h,d),uv=geo.attributes.uv,nrm=geo.attributes.normal;
    for(let i=0;i<uv.count;i++){const alongZ=Math.abs(nrm.getX(i))>.5;uv.setXY(i,uv.getX(i)*(alongZ?d:w)/12,uv.getY(i)*h/13);}
    const side=new THREE.MeshLambertMaterial({map:f.map,emissiveMap:f.em,emissive:0xffffff,emissiveIntensity:.2});
    world.facades.push(side);
    const tall=h>18;
    add(geo,[side,side,roof,roof,side,side],tall?12:16,tall?520:400,tall?400:300,i=>{
      const s=i%2?-1:1,cut=world.mainKind==="cut";
      const near=tall?34+R()*46:(cut?15:8.5)+R()*7;
      return {x:s*(near+w/2)-(s<0?5:0),y:(cut?1.5:-9.2)+h/2,ry:R()<.5?0:Math.PI};
    },["el","cut"]);
  });
  // water towers on a few roofs
  const tank=new THREE.CylinderGeometry(1.5,1.5,3.2,10);
  add(tank,new THREE.MeshLambertMaterial({color:0x4a3b2c}),8,640,420,i=>({x:(i%2?-1:1)*(16+R()*10)-(i%2?5:0),y:6.5+R()*5}),["el"]);

  // ---------- tunnel and cut walls, laid out per hop ----------
  const piece=(mat)=>{const m=new THREE.Mesh(new THREE.BufferGeometry(),mat);m.visible=false;m.frustumCulled=false;G.add(m);return m;};
  function lay(mesh,a,b,build){
    a=Math.max(a,-700);b=Math.min(b,world.D+700);
    if(b-a<1){mesh.visible=false;return;}
    mesh.geometry.dispose();mesh.geometry=build(b-a);mesh.userData.mid=(a+b)/2;mesh.visible=true;
  }
  const wallGeo=(x,top,face)=>len=>{
    const g=new THREE.PlaneGeometry(len,top+1.25),uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*len/5,uv.getY(i)*(top+1.25)/5);
    g.rotateY(face*Math.PI/2);g.translate(x,(top-1.25)/2,0);return g;
  };
  const ceilGeo=len=>{
    const g=new THREE.PlaneGeometry(8.15,len),uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*1.6,uv.getY(i)*len/5);
    g.rotateX(Math.PI/2);g.translate(-2.125,3.4,0);return g;
  };
  const trough=(mat,top,roofed)=>({mat,top,roofed,left:piece(mat),ceil:roofed?piece(mat):null,right:[piece(mat),piece(mat),piece(mat)]});
  const troughs={tunnel:[trough(M.tunnel,3.4,true),trough(M.tunnel,3.4,true)],cut:[trough(M.brickwall,4.6,false)]};
  const portals=[0,1].map(()=>{
    const g=new THREE.Group(),B=new Batch();
    B.box(M.concrete,-11,-6.2,-1.3,7,-.8,.8,.3);B.box(M.concrete,1.95,6,-1.3,7,-.8,.8,.3);B.box(M.concrete,-11,6,3.4,7,-.8,.8,.3);
    B.build(g);g.visible=false;G.add(g);return g;
  });

  // ---------- stations ----------
  const L={};
  L.tablet=liveTex(1024,212,(g,w,h,name,kind,col)=>{
    if(kind==="sub"){
      g.fillStyle="#e9e4d4";g.fillRect(0,0,w,h);g.fillStyle=col;g.fillRect(10,10,w-20,h-20);
      g.strokeStyle="#e9e4d4";g.lineWidth=6;g.strokeRect(22,22,w-44,h-44);
      g.fillStyle="#f4efdf";fitText(g,name.toUpperCase(),w/2,h/2+4,w-90,120,700,"center");
      g.fillStyle="rgba(0,0,0,.13)";for(let x=0;x<w;x+=13) g.fillRect(x,0,1,h);for(let y=0;y<h;y+=13) g.fillRect(0,y,w,1);
    }else{
      g.fillStyle="#0c0d0f";g.fillRect(0,0,w,h);g.fillStyle="#fff";g.fillRect(0,0,w,10);
      fitText(g,name,w/2,h/2+8,w-80,118,700,"center");
    }
  });
  L.col=liveTex(64,300,(g,w,h,name)=>{
    g.fillStyle="#0c0d0f";g.fillRect(0,0,w,h);g.fillStyle="#fff";g.fillRect(0,0,w,5);
    g.save();g.translate(w/2+2,h/2);g.rotate(Math.PI/2);fitText(g,name.replace(/–.*/,""),0,0,h-24,40,700,"center");g.restore();
  });
  L.hang=liveTex(1024,160,(g,w,h,name,kind,col,last)=>{
    g.fillStyle="#0c0d0f";g.fillRect(0,0,w,h);g.fillStyle="#fff";g.fillRect(0,0,w,8);
    bullet(g,74,h/2+4,52);
    g.fillStyle="#fff";fitText(g,last?"Last stop · Coney Island":"Coney Island–Stillwell Av",150,h/2-18,w-170,58,700);
    g.fillStyle="#c9cdd1";fitText(g,last?"Boardwalk, Wonder Wheel, the ocean":"Downtown & Brooklyn",150,h/2+40,w-170,36,500);
  });
  L.exit=liveTex(680,152,(g,w,h,name,kind,col,last,hood)=>{
    g.fillStyle="#0c0d0f";g.fillRect(0,0,w,h);g.fillStyle="#b3261e";g.fillRect(0,0,150,h);
    g.fillStyle="#fff";fitText(g,"Exit",75,h/2,130,62,700,"center");
    fitText(g,hood||name,172,h/2,w-190,54,600);
  });
  L.kiosk=liveTex(1024,340,(g,w,h,name,kind,col,last,hood,head)=>{
    const r=rng(name.length*13+7);
    g.fillStyle="#201a14";g.fillRect(0,0,w,h);
    const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,"rgba(255,214,150,.5)");gr.addColorStop(1,"rgba(255,214,150,.08)");g.fillStyle=gr;g.fillRect(0,0,w,h);
    for(let row=0;row<3;row++) for(let i=0;i<17;i++){
      const x=14+i*59,y=14+row*104,hue=(r()*360)|0;
      g.fillStyle=`hsl(${hue},${40+r()*40}%,${30+r()*35}%)`;g.fillRect(x,y,52,88);
      g.fillStyle="rgba(255,255,255,.85)";g.fillRect(x+6,y+8,40,9);g.fillStyle="rgba(0,0,0,.35)";g.fillRect(x+6,y+26,40,38);
    }
    g.fillStyle="#f4efdf";g.fillRect(w*.3,h*.3,w*.4,h*.4);g.fillStyle="#111";
    fitText(g,"TODAY ON THE WIRE",w*.5,h*.38,w*.36,24,800,"center");
    fitText(g,head||"Quiet night on the N",w*.5,h*.54,w*.37,40,700,"center");
  });
  L.kioskTop=liveTex(768,100,(g,w,h)=>{g.fillStyle="#173326";g.fillRect(0,0,w,h);g.fillStyle="#f3e6b8";fitText(g,"NEWS  ·  COFFEE  ·  METROCARDS",w/2,h/2+2,w-40,50,800,"center");});
  const liveMat=(t,em=0)=>new THREE.MeshLambertMaterial({map:t,emissive:0xffffff,emissiveMap:em?t:null,emissiveIntensity:em});
  L.tabletM=liveMat(L.tablet);L.colM=liveMat(L.col);L.hangM=liveMat(L.hang,.25);L.exitM=liveMat(L.exit,.5);L.kioskM=liveMat(L.kiosk,.9);L.kioskTopM=liveMat(L.kioskTop,.4);
  const posters=adList.slice(8,11).map(ad=>new THREE.MeshLambertMaterial({map:posterTex(ad)}));
  const stations={sub:buildStation("sub",M,L,posters),el:buildStation("el",M,L,posters),cut:buildStation("cut",M,L,posters)};
  for(const k in stations){stations[k].visible=false;G.add(stations[k]);}
  world.station=stations.el;world.stationH=0;
  const BAND=["#2d5f8a","#7a2f2a","#2f6b4a","#6a4a86","#8a6a2a","#285e6e","#7a3d5c"];
  world.skinStation=(stop,index,headline)=>{
    const col=BAND[index%BAND.length],last=index===world.lastIndex;
    for(const t of [L.tablet,L.col,L.hang,L.exit,L.kiosk]) t.redraw(stop.name,stop.kind,col,last,stop.hood,headline);
    L.kioskTop.redraw();
    for(const k in stations) stations[k].visible=false;
    world.station=stations[stop.kind];world.station.visible=true;
    world.station.userData.band.color.set(col);
    world.stationKind=stop.kind;
  };

  // ---------- per hop ----------
  world.kindAt=h=>{for(const s of world.segs) if(h>=s[1] && h<s[2]) return s[0];return world.segs[0][0];};
  world.kindOK=(h,kinds,wall)=>{
    if(!kinds.includes(world.kindAt(h))) return false;
    if(wall){const D=world.D,Z=PLAT.HZ+2;if(Math.abs(h)<Z || Math.abs(h-D)<Z) return false;}
    return true;
  };
  world.setHop=(segs,D)=>{
    world.segs=segs;world.D=D;world.dist=0;
    const count={};for(const s of segs) count[s[0]]=(count[s[0]]||0)+(s[2]-Math.max(s[1],0));
    world.mainKind=Object.keys(count).sort((a,b)=>count[b]-count[a])[0];
    const Z=PLAT.HZ;let pi=0;
    for(const p of portals) p.visible=false;
    for(const kind of ["tunnel","cut"]){
      const mine=segs.filter(s=>s[0]===kind);
      troughs[kind].forEach((t,i)=>{
        const s=mine[i];
        if(!s){t.left.visible=false;if(t.ceil) t.ceil.visible=false;for(const r of t.right) r.visible=false;return;}
        const [,a,b]=s;
        lay(t.left,a,b,wallGeo(-6.2,t.top,1));
        if(t.ceil) lay(t.ceil,a,b,ceilGeo);
        const spans=[[-FAR,-Z],[Z,D-Z],[D+Z,FAR]];
        t.right.forEach((r,k)=>lay(r,Math.max(a,spans[k][0]),Math.min(b,spans[k][1]),wallGeo(kind==="cut"?2.3:1.95,t.top,-1)));
        if(kind==="tunnel") for(const edge of [a,b]) if(Math.abs(edge)<FAR/2 && pi<2){const p=portals[pi++];p.userData.h=edge;p.visible=true;}
      });
    }
    const has=k=>segs.some(s=>s[0]===k);
    street.visible=has("el");water.visible=has("bridge");
    rails.visible=has("el")||has("bridge");chords.visible=has("bridge");
  };
  world.update=(dist,night)=>{
    const dz=dist-world.dist;world.dist=dist;
    M.ties.map.offset.y+=dz/3.84;
    if(street.visible) M.asphalt.map.offset.y+=dz/12;
    for(const f of fields) f.update(dz,dist,world);
    for(const kind in troughs) for(const t of troughs[kind]) for(const m of [t.left,t.ceil,...t.right]) if(m && m.visible) m.position.z=dist-m.userData.mid;
    for(const p of portals) if(p.visible) p.position.z=dist-p.userData.h;
    world.station.position.z=dist-world.stationH;
    world.stationNear=Math.abs(world.station.position.z)<95;
    const k=world.kindAt(dist),out=k!=="tunnel";
    const around=[world.kindAt(dist-150),k,world.kindAt(dist+150)];
    rails.visible=around.includes("el")||around.includes("bridge");
    chords.visible=around.includes("bridge");
    street.visible=around.includes("el");water.visible=around.includes("bridge");
    if(night!==world.night){world.night=night;world.paint();}
    return {kind:k,outside:out};
  };
  const cTop=new THREE.Color(),cMid=new THREE.Color(),cBot=new THREE.Color();
  world.fogColor=new THREE.Color();
  world.paint=()=>{
    const n=world.night;
    cTop.set(0x2c4f86).lerp(new THREE.Color(0x04060c),n);
    cMid.set(0xf0925a).lerp(new THREE.Color(0x232a3c),Math.min(1,n*1.25));
    cBot.set(0x3b3140).lerp(new THREE.Color(0x0a0c11),n);
    skyU.top.value.copy(cTop);skyU.mid.value.copy(cMid);skyU.bot.value.copy(cBot);
    stars.material.opacity=clamp((n-.35)*1.6,0,1);
    skyline.material.color.setScalar(lerp(1,.8,n));
    for(const f of world.facades) f.emissiveIntensity=lerp(.25,1.25,n);
    world.fogColor.copy(cMid).lerp(cBot,.5);
    world.outLight=lerp(1,.22,n);
  };
  world.paint();
  return world;
}
