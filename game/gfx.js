// Shared drawing helpers: seeded random, canvas textures, merged geometry batches, materials.
import * as THREE from "three";
import {mergeGeometries} from "three/addons/BufferGeometryUtils.js";

export function rng(seed){
  let a=seed>>>0;
  return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
}
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};

export function tex(w,h,draw,{repeat,srgb=true,aniso=8,wrap=true}={}){
  const c=document.createElement("canvas");c.width=w;c.height=h;
  draw(c.getContext("2d"),w,h);
  const t=new THREE.CanvasTexture(c);
  t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
  if(wrap) t.wrapS=t.wrapT=THREE.RepeatWrapping;
  if(repeat) t.repeat.set(repeat[0],repeat[1]);
  t.anisotropy=aniso;
  return t;
}
function speckle(g,w,h,n,colors,r,size=1.6){
  for(let i=0;i<n;i++){g.fillStyle=colors[(r()*colors.length)|0];const s=.4+r()*size;g.fillRect(r()*w,r()*h,s,s);}
}
function grime(g,w,h,r,n,alpha){
  for(let i=0;i<n;i++){
    const x=r()*w,y=r()*h,rad=20+r()*90,gr=g.createRadialGradient(x,y,0,x,y,rad);
    gr.addColorStop(0,`rgba(0,0,0,${alpha*r()})`);gr.addColorStop(1,"rgba(0,0,0,0)");
    g.fillStyle=gr;g.fillRect(x-rad,y-rad,rad*2,rad*2);
  }
}

// World-space UVs so every box of one material tiles the same way.
function worldUV(geo,s){
  const p=geo.attributes.position,n=geo.attributes.normal,uv=geo.attributes.uv;
  for(let i=0;i<p.count;i++){
    const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i));
    if(ax>.5) uv.setXY(i,p.getZ(i)*s,p.getY(i)*s);
    else if(ay>.5) uv.setXY(i,p.getX(i)*s,p.getZ(i)*s);
    else uv.setXY(i,p.getX(i)*s,p.getY(i)*s);
  }
}
export class Batch{
  constructor(){this.lists=new Map();}
  push(mat,geo){let l=this.lists.get(mat);if(!l) this.lists.set(mat,l=[]);l.push(geo);return geo;}
  box(mat,x0,x1,y0,y1,z0,z1,uvScale=1){
    const g=new THREE.BoxGeometry(Math.abs(x1-x0)||.001,Math.abs(y1-y0)||.001,Math.abs(z1-z0)||.001);
    g.translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2);
    if(uvScale) worldUV(g,uvScale);
    return this.push(mat,g);
  }
  // Cylinder between two points on one axis. axis: "y" or "z" or "x".
  rod(mat,r,axis,a,b,u,v,seg=8){
    const g=new THREE.CylinderGeometry(r,r,Math.abs(b-a),seg,1,false);
    if(axis==="z"){g.rotateX(Math.PI/2);g.translate(u,v,(a+b)/2);}
    else if(axis==="x"){g.rotateZ(Math.PI/2);g.translate((a+b)/2,u,v);}
    else g.translate(u,(a+b)/2,v);
    return this.push(mat,g);
  }
  // Quad with its own UV rectangle. rot = [rx,ry,rz] applied Y then Z then X.
  quad(mat,w,h,x,y,z,ry=0,rz=0,uv=[0,0,1,1],rx=0){
    const g=new THREE.PlaneGeometry(w,h);
    const a=g.attributes.uv;
    for(let i=0;i<a.count;i++) a.setXY(i,uv[0]+a.getX(i)*(uv[2]-uv[0]),uv[1]+a.getY(i)*(uv[3]-uv[1]));
    if(rx) g.rotateX(rx);
    if(ry) g.rotateY(ry);
    if(rz) g.rotateZ(rz);
    g.translate(x,y,z);
    return this.push(mat,g);
  }
  build(parent,{shadow=false}={}){
    const out=[];
    for(const [mat,list] of this.lists){
      const geo=mergeGeometries(list,false);
      for(const g of list) g.dispose();
      const mesh=new THREE.Mesh(geo,mat);
      mesh.matrixAutoUpdate=false;mesh.updateMatrix();
      if(mat.transparent) mesh.renderOrder=2;
      parent.add(mesh);out.push(mesh);
    }
    this.lists.clear();
    return out;
  }
}

export function makeEnv(renderer){
  // A tiny lit room so steel and glass have something to reflect.
  const s=new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(20,10,20),new THREE.MeshBasicMaterial({color:0x4b5158,side:THREE.BackSide})));
  const strip=new THREE.MeshBasicMaterial({color:0xffffff});
  for(const x of [-3,3]){const m=new THREE.Mesh(new THREE.BoxGeometry(.9,.1,16),strip);m.position.set(x,4.9,0);s.add(m);}
  const warm=new THREE.MeshBasicMaterial({color:0xffc27a});
  for(const z of [-9.9,9.9]){const m=new THREE.Mesh(new THREE.BoxGeometry(8,2,.1),warm);m.position.set(0,0,z);s.add(m);}
  const cool=new THREE.MeshBasicMaterial({color:0x6f8fb5});
  for(const x of [-9.9,9.9]){const m=new THREE.Mesh(new THREE.BoxGeometry(.1,3,12),cool);m.position.set(x,1,0);s.add(m);}
  const pm=new THREE.PMREMGenerator(renderer);
  const t=pm.fromScene(s,.03).texture;
  pm.dispose();
  return t;
}

export function makeMaterials(){
  const r=rng(7);
  const T={};
  T.steel=tex(256,256,(g,w,h)=>{
    g.fillStyle="#b4b9bf";g.fillRect(0,0,w,h);
    for(let i=0;i<900;i++){const y=r()*h,l=30+r()*200,x=r()*w;g.fillStyle=`rgba(${r()<.5?255:60},${r()<.5?255:70},${r()<.5?255:80},${.03+r()*.05})`;g.fillRect(x,y,l,1);}
  });
  T.floor=tex(256,256,(g,w,h)=>{
    g.fillStyle="#2b2e31";g.fillRect(0,0,w,h);
    speckle(g,w,h,5200,["#484c50","#1c1e20","#5d6165","#3a3d40","#77705f"],r);
    grime(g,w,h,r,10,.35);
  });
  T.wall=tex(256,256,(g,w,h)=>{
    g.fillStyle="#d2d0c6";g.fillRect(0,0,w,h);
    speckle(g,w,h,1500,["#c7c5ba","#dbd9d0","#bdbbb0"],r,2);
    grime(g,w,h,r,6,.12);
  });
  T.corr=tex(64,128,(g,w,h)=>{
    for(let y=0;y<h;y++){const v=196+13*Math.sin(y/h*Math.PI*2*4);g.fillStyle=`rgb(${v|0},${v+2|0},${v+5|0})`;g.fillRect(0,y,w,1);}
    for(let i=0;i<160;i++){g.fillStyle=`rgba(40,40,40,${r()*.05})`;g.fillRect(r()*w,0,1+r()*2,h);}
  });
  T.concrete=tex(512,512,(g,w,h)=>{
    g.fillStyle="#77756f";g.fillRect(0,0,w,h);
    speckle(g,w,h,16000,["#6a6862","#84827b","#5d5b56","#8f8d85"],r,2.2);
    grime(g,w,h,r,26,.3);
    g.strokeStyle="rgba(30,30,28,.55)";g.lineWidth=2;
    for(let i=0;i<=2;i++){g.beginPath();g.moveTo(0,i*256);g.lineTo(w,i*256);g.stroke();g.beginPath();g.moveTo(i*256,0);g.lineTo(i*256,h);g.stroke();}
    for(let i=0;i<14;i++){g.fillStyle=`rgba(20,20,20,${.25+r()*.3})`;g.beginPath();g.ellipse(r()*w,r()*h,3+r()*7,2+r()*5,r()*3,0,7);g.fill();}
  });
  T.tile=tex(256,256,(g,w,h)=>{
    g.fillStyle="#8d8a80";g.fillRect(0,0,w,h);
    const tw=32,th=16;
    for(let y=0;y<h;y+=th) for(let x=-tw;x<w;x+=tw){
      const o=((y/th)&1)*tw/2,v=214+((r()*26)|0);
      g.fillStyle=`rgb(${v},${v-2},${v-10})`;g.fillRect(x+o+1,y+1,tw-2,th-2);
    }
    grime(g,w,h,r,9,.22);
  });
  T.tunnel=tex(512,512,(g,w,h)=>{
    g.fillStyle="#24211e";g.fillRect(0,0,w,h);
    speckle(g,w,h,9000,["#2e2a26","#1a1816","#3a352f","#151312"],r,2.5);
    grime(g,w,h,r,30,.5);
    for(let i=0;i<34;i++){const x=r()*w;g.fillStyle=`rgba(${70+r()*40|0},${50+r()*20|0},30,${.1+r()*.18})`;g.fillRect(x,r()*h*.4,2+r()*5,h*(.2+r()*.6));}
    // cable runs and a painted band
    g.fillStyle="#0c0c0c";for(const y of [150,162,174,300]) g.fillRect(0,y,w,5);
    g.fillStyle="rgba(190,180,150,.16)";g.fillRect(0,360,w,22);
    for(let x=0;x<w;x+=128){g.fillStyle="#101010";g.fillRect(x,146,6,36);}
  });
  T.ties=tex(256,256,(g,w,h)=>{
    g.fillStyle="#1d1b19";g.fillRect(0,0,w,h);
    speckle(g,w,h,7000,["#2a2724","#14120f","#38332e","#0d0c0b"],r,2.4);
    for(let y=8;y<h;y+=32){g.fillStyle="#3b3027";g.fillRect(40,y,176,13);g.fillStyle="rgba(0,0,0,.35)";g.fillRect(40,y+11,176,2);}
    for(const x of [78,172]){g.fillStyle="#777c80";g.fillRect(x,0,6,h);g.fillStyle="#c8cdd1";g.fillRect(x+2,0,2,h);}
    g.fillStyle="#4a3a22";g.fillRect(226,0,8,h);g.fillStyle="#6b5a3a";g.fillRect(228,0,3,h);
  });
  T.yellow=tex(64,64,(g,w,h)=>{
    g.fillStyle="#d9a80f";g.fillRect(0,0,w,h);
    for(let y=8;y<h;y+=16) for(let x=8;x<w;x+=16){g.fillStyle="#f3c62a";g.beginPath();g.arc(x,y,4.4,0,7);g.fill();g.fillStyle="rgba(80,50,0,.35)";g.beginPath();g.arc(x+1.4,y+1.6,4.4,0,7);g.fill();g.fillStyle="#f7d245";g.beginPath();g.arc(x,y,3.6,0,7);g.fill();}
    grime(g,w,h,r,3,.25);
  });
  T.wood=tex(128,128,(g,w,h)=>{
    g.fillStyle="#6b4a2c";g.fillRect(0,0,w,h);
    for(let i=0;i<260;i++){g.fillStyle=`rgba(${r()<.5?30:140},${r()<.5?18:100},${r()<.5?8:60},${.05+r()*.1})`;g.fillRect(0,r()*h,w,1+r()*2);}
    g.fillStyle="rgba(0,0,0,.5)";for(let y=0;y<h;y+=32) g.fillRect(0,y,w,2);
  });
  T.asphalt=tex(256,256,(g,w,h)=>{
    g.fillStyle="#232427";g.fillRect(0,0,w,h);
    speckle(g,w,h,6000,["#2c2d31","#1a1b1d","#35363a"],r,2);
    g.fillStyle="#b9b08a";for(let y=0;y<h;y+=64) g.fillRect(126,y,4,34);
    g.fillStyle="#8d8d8d";g.fillRect(20,0,3,h);g.fillRect(233,0,3,h);
  });
  T.brickwall=tex(256,256,(g,w,h)=>{
    g.fillStyle="#5a5753";g.fillRect(0,0,w,h);
    speckle(g,w,h,7000,["#666360","#4b4946","#6f6c68","#3f3d3b"],r,2.4);
    grime(g,w,h,r,18,.4);
    g.strokeStyle="rgba(20,20,20,.5)";g.lineWidth=2;for(let y=0;y<h;y+=64){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();}
    for(let i=0;i<12;i++){g.fillStyle=`rgba(${40+r()*120|0},${60+r()*90|0},${60+r()*110|0},.18)`;g.fillRect(r()*w,90+r()*110,30+r()*60,14+r()*26);}
  });
  // Real reflective steel only where it shows (poles, doors, car skin, glass). Everything big and matte is a
  // cheap Lambert surface, and lamps are unlit, so a phone can run it.
  const std=(o)=>new THREE.MeshStandardMaterial(o);
  const lam=(o)=>new THREE.MeshLambertMaterial(o);
  const lit=(r,g,b)=>new THREE.MeshBasicMaterial({color:new THREE.Color(r,g,b)});
  const M={T};
  M.steel=std({map:T.steel,color:0xe2e5e8,metalness:.72,roughness:.42});
  M.pole=std({color:0xe6e8ea,metalness:1,roughness:.16});
  M.ext=std({map:T.corr,color:0xdfe2e5,metalness:.7,roughness:.46});
  M.glass=std({color:0x1a2a2c,transparent:true,opacity:.2,roughness:.04,metalness:.1,envMapIntensity:1.6,depthWrite:false});
  M.floor=lam({map:T.floor});
  M.wall=lam({map:T.wall});
  M.ceil=lit(.62,.61,.58);
  M.seat=lam({color:0x3f76b6});
  M.dark=lam({color:0x14161a});
  M.rubber=lam({color:0x08090a});
  M.under=lam({color:0x0b0c0d});
  M.light=lit(2.6,2.7,2.9);
  M.concrete=lam({map:T.concrete});
  M.tile=lam({map:T.tile});
  M.tunnel=lam({map:T.tunnel,side:THREE.DoubleSide});
  M.ties=lam({map:T.ties});
  M.yellow=lam({map:T.yellow});
  M.wood=lam({map:T.wood});
  M.asphalt=lam({map:T.asphalt});
  M.brickwall=lam({map:T.brickwall,side:THREE.DoubleSide});
  M.green=lam({color:0x285c43});
  M.black=lam({color:0x0d0e10});
  M.red=lam({color:0x7c1f1a});
  M.canopy=lam({color:0x55645f,side:THREE.DoubleSide});
  M.trim=lam({color:0x8a8f94});
  M.steelDark=lam({color:0x2b2f34});
  return M;
}

// ---------- drawn signs ----------
const FONT='"Helvetica Neue",Helvetica,Arial,sans-serif';
export function bullet(g,x,y,rad){
  g.fillStyle="#fccc0a";g.beginPath();g.arc(x,y,rad,0,7);g.fill();
  g.fillStyle="#111";g.font=`700 ${rad*1.45}px ${FONT}`;g.textAlign="center";g.textBaseline="middle";g.fillText("N",x,y+rad*.06);
}
export function fitText(g,text,x,y,maxW,size,weight=700,align="left"){
  g.textAlign=align;g.textBaseline="middle";
  let s=size;do{g.font=`${weight} ${s}px ${FONT}`;s-=2;}while(g.measureText(text).width>maxW && s>8);
  g.fillText(text,x,y);
}
// A canvas texture that can be redrawn when the stop changes.
export function liveTex(w,h,draw){
  const c=document.createElement("canvas");c.width=w;c.height=h;
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
  t.redraw=(...a)=>{const g=c.getContext("2d");g.clearRect(0,0,w,h);draw(g,w,h,...a);t.needsUpdate=true;};
  return t;
}
export const AD_COLS=4,AD_ROWS=2;
export function adAtlas(ads){
  // Eight car cards. Ads come from data.js so a real sponsor can replace a placeholder later.
  return tex(2048,512,(g,w,h)=>{
    const cw=w/AD_COLS,ch=h/AD_ROWS;
    ads.slice(0,8).forEach((ad,i)=>{
      const x=(i%AD_COLS)*cw,y=((i/AD_COLS)|0)*ch;
      g.fillStyle=ad.bg;g.fillRect(x,y,cw,ch);
      g.fillStyle=ad.fg;
      fitText(g,ad.head,x+26,y+ch*.36,cw-52,64,800);
      g.globalAlpha=.85;fitText(g,ad.sub,x+26,y+ch*.68,cw-52,30,500);g.globalAlpha=1;
      if(ad.open){g.strokeStyle=ad.fg;g.setLineDash([14,10]);g.lineWidth=4;g.strokeRect(x+10,y+10,cw-20,ch-20);g.setLineDash([]);}
      g.fillStyle="rgba(0,0,0,.25)";g.fillRect(x,y,cw,3);g.fillRect(x,y,3,ch);
    });
  },{wrap:false});
}
export function posterTex(ad){
  return tex(512,768,(g,w,h)=>{
    g.fillStyle=ad.bg;g.fillRect(0,0,w,h);
    g.fillStyle=ad.fg;
    const words=ad.head.split(" ");let line="",y=h*.3;g.font=`800 78px ${FONT}`;g.textAlign="left";g.textBaseline="middle";
    for(const wd of words){if(g.measureText(line+wd).width>w-80){g.fillText(line,40,y);y+=88;line="";}line+=wd+" ";}
    g.fillText(line,40,y);
    g.globalAlpha=.85;fitText(g,ad.sub,40,h*.82,w-80,34,500);g.globalAlpha=1;
    if(ad.open){g.strokeStyle=ad.fg;g.setLineDash([18,12]);g.lineWidth=6;g.strokeRect(18,18,w-36,h-36);g.setLineDash([]);}
  },{wrap:false});
}
export function stripMapTex(names){
  return tex(2048,128,(g,w,h)=>{
    g.fillStyle="#0f1113";g.fillRect(0,0,w,h);
    bullet(g,50,h/2,30);
    const x0=110,x1=w-40,n=names.length;
    g.strokeStyle="#fccc0a";g.lineWidth=8;g.beginPath();g.moveTo(x0,40);g.lineTo(x1,40);g.stroke();
    names.forEach((nm,i)=>{
      const x=x0+(x1-x0)*i/(n-1);
      g.fillStyle="#fff";g.beginPath();g.arc(x,40,9,0,7);g.fill();
      g.save();g.translate(x-4,60);g.rotate(.5);g.fillStyle="#dfe3e6";g.font=`600 17px ${FONT}`;g.textAlign="left";g.textBaseline="middle";g.fillText(nm.replace("–"," ").slice(0,13),0,0);g.restore();
    });
  },{wrap:false});
}
export function ledTex(text){
  return tex(512,64,(g,w,h)=>{
    g.fillStyle="#050505";g.fillRect(0,0,w,h);
    bullet(g,34,h/2,24);
    g.fillStyle="#ffb21a";fitText(g,text,74,h/2+2,w-90,40,700);
    g.fillStyle="rgba(0,0,0,.35)";for(let y=0;y<h;y+=4) g.fillRect(0,y,w,1);
  },{wrap:false});
}
