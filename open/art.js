"use strict";
// Everything drawn by hand: textures, the subway car, people, cars, trees and street furniture.
const T=THREE;
function paint(w,h,draw,repeat=true){
  const canvas=document.createElement("canvas");
  canvas.width=w; canvas.height=h;
  const c=canvas.getContext("2d");
  const rect=(color,x,y,a,b)=>{ c.fillStyle=color; c.fillRect(x,y,a,b); };
  draw(c,rect);
  const map=new T.CanvasTexture(canvas);
  if(repeat) map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;
  return map;
}
let artSeed=99;
const rnd=()=>((artSeed=Math.imul(1664525,artSeed)+1013904223>>>0)/4294967296);
function speckle(rect,n,w,h,...colors){ for(let i=0;i<n;i++) rect(colors[i%colors.length],rnd()*w,rnd()*h,1+rnd()*3,1+rnd()*3); }

// Each facade has a second, black texture that holds only its lit windows.
function facade(kind){
  const S=512, lights=[], panes=[];
  const map=paint(S,S,(c,rect)=>{
    rect(kind===3?"#c9d6de":"#ffffff",0,0,S,S);
    if(kind===0) for(let y=0;y<S;y+=6) for(let x=(y%12?-8:0);x<S;x+=16) rect(rnd()<.5?"#e9dcd4":rnd()<.5?"#d9c8bf":"#fff7f0",x,y,15,5);
    if(kind===1) for(let y=0;y<S;y+=32) for(let x=(y%64?-32:0);x<S;x+=64){ rect(rnd()<.5?"#f3efe8":"#e8e2d8",x,y,63,31); }
    if(kind===2){ speckle(rect,5000,S,S,"#0000000d","#ffffff30"); for(let y=0;y<S;y+=128) rect("#00000022",0,y,S,3); }
    for(let row=0;row<4;row++) for(let col=0;col<4;col++){
      const X=col*128, Y=row*128;
      if(kind===3){
        const g=c.createLinearGradient(X,Y,X+60,Y+128);
        g.addColorStop(0,["#a9cbe0","#86aac4","#c5dcea"][Math.floor(rnd()*3)]); g.addColorStop(1,"#48657c");
        c.fillStyle=g; c.fillRect(X+3,Y+5,122,98);
        panes.push([X+3,Y+5,122,98]);
        rect("#5d7180",X+3,Y+104,122,20); rect("#eef4f7",X,Y,3,128); rect("#e0e8ec",X+62,Y,2,128);
        if(rnd()<.26) lights.push([X+5,Y+7,120,94]);
        continue;
      }
      const wide=kind===1?74:62, x=X+(128-wide)/2, y=Y+24, tall=80;
      rect("#0000002e",x-7,y-9,wide+14,tall+20);
      rect("#fffaf0",x-6,y-10,wide+12,9);
      rect("#f7efe2",x-8,y+tall,wide+16,8);
      const g=c.createLinearGradient(x,y,x+20,y+tall);
      g.addColorStop(0,"#9dbccd"); g.addColorStop(.45,"#4b6476"); g.addColorStop(1,"#1d2a36");
      c.fillStyle=g; c.fillRect(x,y,wide,tall); panes.push([x,y,wide,tall]);
      if(rnd()<.6) rect("#efe6d3cc",x,y,wide,14+rnd()*34);
      rect("#23272b",x+wide/2-2,y,4,tall); rect("#23272b",x,y+tall/2-2,wide,4);
      if(rnd()<.5) lights.push([x+2,y+2,wide-4,tall-4]);
      if(rnd()<.2){ rect("#c9c6bd",x+8,y+tall-24,40,24); for(let k=0;k<5;k++) rect("#7c7d7a",x+11,y+tall-21+k*4,34,2); }
      if(kind===0 && col%2===0){ // fire escape
        rect("#241f1f",X+20,y+tall+6,150,5); rect("#241f1f",X+20,y+tall-26,150,3);
        for(let k=0;k<150;k+=9) rect("#241f1f",X+20+k,y+tall-26,2,34);
      }
    }
  });
  // Green is roughness, blue is metalness: glass mirrors the sky, masonry doesn't.
  const gloss=paint(S,S,(c,rect)=>{ rect("#00e600",0,0,S,S); for(const p of panes) rect("#0018c8",...p); }), bump=paint(S,S,(c,rect)=>{ rect("#c8c8c8",0,0,S,S); if(kind===0) for(let y=0;y<S;y+=6) rect("#a0a0a0",0,y+5,S,1); for(const p of panes) rect("#202020",...p); });
  gloss.colorSpace=bump.colorSpace=T.NoColorSpace;
  const lit=paint(S,S,(c,rect)=>{ rect("#000",0,0,S,S); for(const l of lights) rect(["#ffcf87","#ffe0ad","#ffb765","#dfe9ff"][Math.floor(rnd()*4)],...l); });
  return {map,lit,gloss,bump};
}
const SHOPS=[["DELI & GRILL","#c8262c","#fff"],["PIZZA","#0b7a3b","#fff"],["LAUNDROMAT","#1857a8","#fff"],["COFFEE","#3b2518","#ffe6bf"],
  ["PHARMACY","#0a8f8f","#fff"],["99¢ PLUS","#ffcf1a","#b3121a"],["BARBER","#14161b","#fff"],["NAILS & SPA","#ea5b8c","#fff"]];
function shopfront(){
  const lights=[];
  const map=paint(2048,256,(c,rect)=>{
    SHOPS.forEach(([name,back,ink],i)=>{
      const x=i*256;
      rect("#39332f",x,0,256,256); rect(back,x+4,8,248,54);
      c.fillStyle=ink; c.font="900 32px Arial"; c.textAlign="center"; c.fillText(name,x+128,47,236);
      for(let k=0;k<8;k++) rect(k%2?"#f8f4e8":back,x+4+k*31,64,31,26);
      const g=c.createLinearGradient(0,92,0,226); g.addColorStop(0,"#ffe3ac"); g.addColorStop(1,"#8a5e39");
      c.fillStyle=g; c.fillRect(x+12,94,150,128); c.fillRect(x+178,94,64,162);
      for(let k=0;k<18;k++) rect(["#d43f36","#f0b52d","#3f8f58","#3d6fb5","#fff"][k%5],x+18+(k%9)*16,150+Math.floor(k/9)*36,12,24);
      rect("#1b1b1d",x+84,94,4,128); rect("#1b1b1d",x+178,94,4,162); rect("#1b1b1d",x+238,94,4,162); rect("#ddd",x+230,176,4,22);
      rect("#66605a",x+4,224,166,32);
      lights.push([x+12,94,150,128],[x+182,94,56,162],[x+4,8,248,54]);
    });
  });
  const lit=paint(2048,256,(c,rect)=>{ rect("#000",0,0,2048,256); lights.forEach((l,i)=>rect(i%3===2?"#5a4632":"#ffc878",...l)); });
  return {map,lit};
}
function groundArt(){
  return {
    pave:paint(512,512,(c,rect)=>{ rect("#b9b4ab",0,0,512,512); speckle(rect,9000,512,512,"#0000000f","#ffffff1c"); for(let i=0;i<512;i+=64){ rect("#0000002b",i,0,2,512); rect("#0000002b",0,i,512,2); } }),
    road:paint(512,512,(c,rect)=>{ rect("#6d6d70",0,0,512,512); speckle(rect,16000,512,512,"#0000001f","#ffffff12","#00000016"); for(let i=0;i<6;i++){ c.strokeStyle="#45464899"; c.lineWidth=3; c.beginPath(); let x=rnd()*512,y=rnd()*512; c.moveTo(x,y); for(let k=0;k<6;k++){ x+=rnd()*80-40; y+=rnd()*80-20; c.lineTo(x,y); } c.stroke(); } rect("#5b5b5f",330,90,70,120); c.fillStyle="#4e4f52"; c.beginPath(); c.arc(140,370,22,0,7); c.fill(); }),
    grass:paint(512,512,(c,rect)=>{ rect("#6f8f45",0,0,512,512); speckle(rect,16000,512,512,"#4f713055","#93ab5a55","#c98f3a44"); }),
    path:paint(256,256,(c,rect)=>{ rect("#a89f8c",0,0,256,256); speckle(rect,4000,256,256,"#00000014","#ffffff20"); }),
    water:paint(512,512,(c,rect)=>{ rect("#3d6e86",0,0,512,512); for(let i=0;i<900;i++) rect(rnd()<.5?"#6da0b433":"#22516b44",rnd()*512,rnd()*512,20+rnd()*60,2); }),
    wood:paint(256,256,(c,rect)=>{ for(let y=0;y<256;y+=16){ rect(["#8c7a65","#7d6c5a","#988671"][Math.floor(rnd()*3)],0,y,256,15); rect("#3b332b",0,y+15,256,1); } }),
    roof:paint(256,256,(c,rect)=>{ rect("#d6d2ca",0,0,256,256); speckle(rect,5000,256,256,"#0000001a","#ffffff22"); for(let i=0;i<256;i+=64) rect("#00000022",i,0,2,256); })
  };
}
function bullet(route,back,ink,size=128){
  return paint(size,size,(c)=>{
    c.fillStyle=back; c.beginPath(); c.arc(size/2,size/2,size*.47,0,7); c.fill();
    c.fillStyle=ink; c.textAlign="center"; c.textBaseline="middle"; c.font=`900 ${size*(route.length>1?.4:.62)}px Helvetica,Arial`; c.fillText(route,size/2,size*.54);
  },false);
}
function geometry(m){
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute(m.xyz,3));
  g.setAttribute("normal",new T.Float32BufferAttribute(m.nor,3));
  g.setAttribute("uv",new T.Float32BufferAttribute(m.uv,2));
  g.setAttribute("color",new T.Float32BufferAttribute(m.rgb,3));
  g.setIndex(m.index);
  return g;
}
function addShape(m,shape,x,y,z,sx,sy,sz,color,rx=0,rz=0,jitter=0){
  const g=shape.index?shape.toNonIndexed():shape, p=g.attributes.position, n=g.attributes.normal;
  const matrix=new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,0,rz)),new T.Vector3(sx,sy,sz));
  const normal=new T.Matrix3().getNormalMatrix(matrix), v=new T.Vector3(), k=m.xyz.length/3;
  for(let i=0;i<p.count;i++){
    v.fromBufferAttribute(p,i);
    const s=jitter?1+(hash(Math.round(v.x*50),Math.round(v.y*50+v.z*170))-.5)*jitter:1;
    v.multiplyScalar(s).applyMatrix4(matrix); m.xyz.push(v.x,v.y,v.z);
    v.fromBufferAttribute(n,i).applyMatrix3(normal).normalize(); m.nor.push(v.x,v.y,v.z);
    m.uv.push(0,0); m.rgb.push(...color); m.index.push(k+i);
  }
}
const BALL=new T.IcosahedronGeometry(1,1), TUBE=new T.CylinderGeometry(1,1,1,10), SMOOTH=new T.SphereGeometry(1,14,10);

// The car runs along -z. Real window and door openings, so the city shows through.
const CAR={long:18.2,half:8.85,wide:1.47,floor:1.12,roof:3.5,doors:[-6.5,-2.2,2.2,6.5]};
function subwayCar(){
  const body=mesh(), light=mesh(), leafA=mesh(), leafB=mesh(), glass=mesh();
  const steel=[.50,.53,.56], dark=[.13,.15,.18], blue=[.10,.25,.50], inside=[.66,.68,.68], floor=[.30,.32,.36], seat=[.95,.62,.12], seat2=[.88,.42,.10];
  const {half,wide,floor:F,roof:R,doors}=CAR;
  block(body,0,F-.12,0,wide*2,.12,half*2,0,floor);
  block(body,0,R,0,wide*2-.16,.14,half*2,0,[.46,.48,.50]);
  block(body,0,R+.14,0,wide*2-.9,.12,half*2-.6,0,[.40,.42,.44]);
  for(const z of [-5.5,5.5]) block(body,0,R+.2,z,1.7,.22,3,0,[.5,.52,.54]);
  block(body,0,.5,0,2.2,.45,half*2-2,0,dark);
  for(const z of [-6.2,6.2]){ block(body,0,.25,z,2.3,.5,2.8,0,[.09,.10,.11]); for(const e of [-1,1]) for(const d of [-1,1]) addShape(body,TUBE,e*.75,.42,z+d,.42,.12,.42,[.42,.42,.43],0,Math.PI/2); }
  const gaps=[];
  for(let i=0;i<=doors.length;i++){
    const a=i?doors[i-1]+.72:-half, b=i<doors.length?doors[i]-.72:half;
    gaps.push([a,b]);
  }
  for(const e of [-1,1]){
    const x=e*(wide-.04);
    block(body,x,R-.45,0,.08,.45,half*2,0,steel);
    block(body,x+e*.045,R-.40,0,.02,.09,half*2,0,blue);
    for(const [a,b] of gaps){
      const mid=(a+b)/2, len=b-a;
      block(body,x,F-.1,mid,.08,1.02,len,0,steel);
      for(let k=0;k<4;k++) block(body,x+e*.045,F+.05+k*.13,mid,.015,.03,len,0,[.36,.38,.41]);
      block(body,x,F+.9,a+.1,.08,1.1,.2,0,steel); block(body,x,F+.9,b-.1,.08,1.1,.2,0,steel);
      if(len>2.4) block(body,x,F+.9,mid,.08,1.1,.16,0,steel);
      block(glass,x,F+.92,mid,.02,1.02,len-.3,0,[.5,.65,.72]);
      if(len>1.6){
        const n=Math.floor((len-.3)/.5);
        for(let k=0;k<n;k++){ const z=mid-(n-1)*.25+k*.5, c=k%3===2?seat2:seat; block(body,e*(wide-.36),F+.38,z,.5,.09,.46,0,c); block(body,e*(wide-.13),F+.45,z,.08,.46,.46,0,c); }
        block(body,e*(wide-.33),F,mid,.4,.38,len-.4,0,[.55,.57,.58]);
        for(const z of [a+.24,b-.24]) addShape(body,TUBE,e*(wide-.62),F+1.05,z,.02,2.1,.02,[.93,.94,.95]);
      }
    }
    for(const d of doors) for(const [leaf,s] of [[leafA,-1],[leafB,1]]){
      const z=d+s*.36;
      block(leaf,x,F-.02,z,.05,.95,.71,0,[.46,.49,.52]); block(leaf,x,F+1.85,z,.05,.22,.71,0,[.46,.49,.52]);
      block(leaf,x,F+.93,z-.3,.05,.93,.1,0,[.46,.49,.52]); block(leaf,x,F+.93,z+.3,.05,.93,.1,0,[.46,.49,.52]);
    }
    block(light,e*.62,R-.07,0,.2,.05,half*2-.8,0,[1,.98,.92]);
    block(body,e*(wide-.16),R-.5,0,.05,.34,half*2-1,0,[.80,.62,.14]);
  }
  block(body,0,R-.03,0,wide*2-.1,.03,half*2-.1,0,inside);
  for(const d of doors) addShape(body,TUBE,0,F+1.15,d,.022,2.3,.022,[.95,.96,.97]);
  for(const e of [-1,1]){
    const z=e*(half-.04);
    block(body,0,F-.4,z,wide*2,1.3,.08,0,steel); block(body,0,R-.55,z,wide*2,.55,.08,0,dark);
    for(const x of [-wide+.12,-.42,.42,wide-.12]) block(body,x,F+.9,z,.18,1.1,.08,0,dark);
    block(glass,0,F+.92,z,wide*2-.2,1.02,.02,0,[.4,.55,.62]);
    for(const x of [-1,1]) block(light,x,F+.35,z+e*.05,.3,.16,.03,0,e<0?[1,.98,.86]:[1,.10,.06]);
  }
  return {body:geometry(body),light:geometry(light),leafA:geometry(leafA),leafB:geometry(leafB),glass:geometry(glass)};
}

// A person with swinging limbs. The rider's colours come from the saved avatar.
function person(look){
  const mat=c=>new T.MeshStandardMaterial({color:c,roughness:.78});
  const skin=mat(look.skin), jacket=mat(look.jacket), hair=mat(look.hair), pants=mat("#1f2a3b"), shoe=mat("#f4f2ea"), phones=mat(look.phones), pack=mat("#e8b11e");
  const g=new T.Group(), limbs={};
  const part=(parent,geo,m,x,y,z,sx=1,sy=1,sz=1)=>{ const p=new T.Mesh(geo,m); p.position.set(x,y,z); p.scale.set(sx,sy,sz); p.castShadow=true; parent.add(p); return p; };
  const torso=new T.Group(); torso.position.y=.92; g.add(torso);
  part(torso,new T.CapsuleGeometry(.19,.30,6,14),jacket,0,.27,0,1.08,1,.74);
  part(torso,new T.CapsuleGeometry(.155,.08,4,12),pants,0,0,0,1.06,1,.85);
  part(torso,new T.CylinderGeometry(.10,.14,.11,12),jacket,0,.555,0);
  part(torso,new T.CapsuleGeometry(.13,.20,5,12),pack,0,.30,.17,1,1,.62);
  part(torso,new T.CylinderGeometry(.052,.06,.12,10),skin,0,.60,0);
  const head=new T.Group(); head.position.y=.75; torso.add(head);
  part(head,SMOOTH,skin,0,0,0,.105,.132,.12); part(head,SMOOTH,skin,0,-.01,-.118,.017,.022,.02);
  if(look.style!==5){
    part(head,new T.SphereGeometry(1,16,10,0,7,0,1.75),hair,0,.018,.014,.118,.138,.13);
    if(look.style===3 || look.style===0) part(head,new T.CapsuleGeometry(.09,.14,4,10),hair,0,-.09,.07,1,1,.6);
    if(look.style===4) part(head,SMOOTH,hair,0,.17,.03,.06,.06,.06);
    if(look.style===2) for(let i=0;i<9;i++) part(head,SMOOTH,hair,Math.cos(i*.7)*.10,.07+(i%3)*.03,Math.sin(i*.7)*.09+.02,.055,.055,.055);
  }
  if(look.glasses) part(head,new T.BoxGeometry(.2,.045,.03),mat("#0c1018"),0,.02,-.11);
  part(head,new T.TorusGeometry(.128,.012,8,18,Math.PI),phones,0,.02,.01);
  for(const e of [-1,1]) part(head,SMOOTH,phones,e*.115,0,.01,.03,.05,.045);
  for(const e of [-1,1]){
    const arm=new T.Group(); arm.position.set(e*.235,.47,0); torso.add(arm);
    part(arm,new T.CapsuleGeometry(.056,.2,4,10),jacket,0,-.13,0);
    const fore=new T.Group(); fore.position.y=-.28; arm.add(fore);
    part(fore,new T.CapsuleGeometry(.047,.18,4,10),jacket,0,-.11,0); part(fore,SMOOTH,skin,0,-.265,0,.04,.055,.045);
    const leg=new T.Group(); leg.position.set(e*.092,.90,0); g.add(leg);
    part(leg,new T.CapsuleGeometry(.082,.28,4,10),pants,0,-.19,0);
    const shin=new T.Group(); shin.position.y=-.42; leg.add(shin);
    part(shin,new T.CapsuleGeometry(.062,.28,4,10),pants,0,-.19,0); part(shin,new T.CapsuleGeometry(.055,.13,4,10),shoe,0,-.42,-.045).rotation.x=Math.PI/2;
    limbs[e<0?"L":"R"]={arm,fore,leg,shin};
  }
  // speed 0 stands, 1 walks, 2 runs
  g.userData.pose=(phase,speed,seated)=>{
    const swing=speed<.05?0:.34+.24*speed, idle=Math.sin(performance.now()/900)*.02;
    for(const [k,sign] of [["L",1],["R",-1]]){
      const w=Math.sin(phase)*sign, l=limbs[k];
      l.leg.rotation.x=seated?1.5:w*swing*1.15; l.shin.rotation.x=seated?-1.5:-Math.max(0,-Math.cos(phase)*sign)*swing*1.7;
      l.arm.rotation.x=seated ? .5 : -w*swing*1.1+idle; l.fore.rotation.x=seated ? .7 : .15+(speed>1.2?1.2:swing*.7);
      l.arm.rotation.z=k==="L"?-.08:.08;
    }
    torso.rotation.x=-(speed>1.2 ? .20 : speed*.05); torso.position.y=.92+Math.abs(Math.cos(phase))*swing*.05;
  };
  g.userData.pose(0,0);
  return g;
}
function crowdParts(){
  const body=mesh(), skin=mesh(), leg=mesh();
  addShape(body,new T.CapsuleGeometry(.2,.32,3,8),0,1.2,0,1.1,1,.75,[1,1,1]);
  for(const e of [-1,1]) addShape(body,new T.CapsuleGeometry(.055,.42,2,6),e*.26,1.12,0,1,1,1,[.88,.88,.88],0,e*.1);
  addShape(skin,SMOOTH,0,1.66,0,.105,.135,.12,[1,1,1]); addShape(skin,SMOOTH,0,1.70,.02,.112,.12,.118,[.16,.12,.10]);
  addShape(leg,new T.CapsuleGeometry(.075,.62,2,6),0,-.42,0,1,1,1,[.16,.19,.26]); addShape(leg,SMOOTH,0,-.83,-.05,.07,.05,.13,[.08,.08,.09]);
  return {body:geometry(body),skin:geometry(skin),leg:geometry(leg)};
}
// Trees: a trunk, and a crown of cards that each show a spray of leaves. The spray is grey so every tree tints its own.
const WIND={value:0};
function leafMaterial(){
  const map=paint(256,256,c=>{
    for(let i=0;i<250;i++){
      const a=hash(i,41)*Math.PI*2, r=Math.sqrt(hash(i,42))*106, l=12+hash(i,43)*9, w=l*(.5+hash(i,44)*.25), g=Math.round(168+hash(i,45)*40+i*.18);
      c.save(); c.translate(128+Math.cos(a)*r,128+Math.sin(a)*r); c.rotate(hash(i,46)*Math.PI*2);
      c.fillStyle=`rgb(${g},${g},${Math.round(g*.9)})`; c.beginPath(); c.moveTo(-l,0); c.quadraticCurveTo(0,-w,l,0); c.quadraticCurveTo(0,w,-l,0); c.fill();
      c.strokeStyle="rgba(0,0,0,.2)"; c.beginPath(); c.moveTo(-l,0); c.lineTo(l*.8,0); c.stroke(); c.restore();
    }
  },false);
  const m=new T.MeshLambertMaterial({map,alphaTest:.4,side:T.DoubleSide,vertexColors:true});
  m.onBeforeCompile=s=>{
    s.uniforms.wind=WIND;
    s.vertexShader="uniform float wind;\n"+s.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\ntransformed.xz+=vec2(sin(wind*1.3+instanceMatrix[3].x+position.y*1.7),cos(wind+instanceMatrix[3].z+position.x*1.3))*.045;");
    // Both faces of a card take the light that the outside of the crown would.
    s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_begin>",T.ShaderChunk.normal_fragment_begin.replace("gl_FrontFacing ? 1.0 : - 1.0","1.0"))
      // A card seen edge-on is a spike, so it steps aside for the cards behind it.
      .replace("#include <alphatest_fragment>","#include <alphatest_fragment>\nif(abs(dot(normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))),normalize(vViewPosition)))<.34) discard;");
  };
  return m;
}
function leafCrown(clumps,each,size){
  const m=mesh(), turn=new T.Quaternion(), e=new T.Euler(), v=new T.Vector3();
  for(let b=0;b<clumps;b++){
    const way=b*2.4+.6, out=b?1.0+hash(b,31)*.65:0, bx=Math.cos(way)*out, bz=Math.sin(way)*out, by=b?4.0+(b*.618%1)*1.9:5.7, wide=1.0+hash(b,32)*.4;
    for(let i=0;i<each;i++){
      const up=1-2*(i+.5)/each, r=Math.sqrt(1-up*up), a=i*2.39996+b, x=bx+Math.cos(a)*r*wide*.8, y=by+up*wide*.65, z=bz+Math.sin(a)*r*wide*.8, s=size*(.8+hash(i,b+7)*.45)/2, k=m.xyz.length/3;
      turn.setFromEuler(e.set((hash(i,b+11)-.5)*1.9,a+hash(i,b+13)*1.5,hash(i,b+17)*6.28,"YXZ"));
      for(const [p,q] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        v.set(p*s,q*s,0).applyQuaternion(turn); v.x+=x; v.y+=y; v.z+=z; m.xyz.push(v.x,v.y,v.z); m.uv.push((p+1)/2,(q+1)/2);
        // Darker low down and deep inside, brighter toward the top.
        const deep=Math.min(1,Math.hypot(v.x,(v.y-4.9)*.9,v.z)/2.4), l=(.52+.48*deep)*Math.min(1.25,.74+(v.y-3)*.14); m.rgb.push(l,l,l);
        v.y-=4.6; v.normalize(); v.y+=.3; v.normalize(); m.nor.push(v.x,v.y,v.z);
      }
      m.index.push(k,k+1,k+2,k,k+2,k+3);
    }
  }
  return m;
}
function streetParts(light){
  const car=mesh(), W=[1,1,1], black=[.07,.08,.09], glass=[.13,.18,.23];
  block(car,0,.32,0,1.82,.52,4.6,0,W); block(car,0,.84,-1.55,1.74,.12,1.3,0,W); block(car,0,.84,1.75,1.74,.14,.95,0,W);
  block(car,0,.84,.18,1.62,.50,2.45,0,glass); block(car,0,1.34,.24,1.46,.07,1.75,0,W);
  for(const z of [-.62,.28,1.02]) for(const e of [-1,1]) block(car,e*.8,.84,z,.06,.5,.08,0,W);
  for(const e of [-1,1]) for(const z of [-1.42,1.42]){ addShape(car,TUBE,e*.86,.34,z,.34,.2,.34,black,0,Math.PI/2); addShape(car,TUBE,e*.95,.34,z,.17,.04,.17,[.7,.71,.73],0,Math.PI/2); }
  const beam=mesh(); for(const e of [-1,1]){ block(beam,e*.66,.6,-2.31,.34,.13,.03,0,[1,.97,.84]); block(beam,e*.68,.64,2.31,.32,.13,.03,0,[1,.08,.05]); }
  const bark=[.27,.23,.20], trunk=mesh(); addShape(trunk,new T.CylinderGeometry(.62,1,1,7),0,1.6,0,.15,3.3,.15,bark);
  for(const [a,lean,long] of [[.4,.62,2.0],[2.5,.5,2.3],[4.4,.7,1.8],[5.6,.25,2.5]]) addShape(trunk,new T.CylinderGeometry(.45,1,1,5),Math.sin(a)*Math.sin(lean)*long/2,3.05+Math.cos(lean)*long/2,Math.cos(a)*Math.sin(lean)*long/2,.07,long,.07,bark,Math.cos(a)*lean,-Math.sin(a)*lean);
  const crown=light?leafCrown(5,6,1.95):leafCrown(7,9,1.6), crownFar=leafCrown(4,5,2.35);
  const lamp=mesh(); addShape(lamp,TUBE,0,3.6,0,.07,7.2,.07,[.24,.28,.27]); block(lamp,0,7.05,-1.1,.08,.08,2.3,0,[.24,.28,.27]); block(lamp,0,0,0,.35,.7,.35,0,[.20,.24,.23]);
  const bulb=mesh(); block(bulb,0,6.94,-2.1,.3,.09,.7,0,[1,.86,.58]);
  const pole=mesh(); addShape(pole,TUBE,0,2.7,0,.08,5.4,.08,[.25,.30,.27]); block(pole,-2,5.2,0,4,.08,.08,0,[.25,.30,.27]);
  block(pole,-3.4,4.5,0,.36,1.05,.3,0,[.93,.70,.08]); block(pole,.0,2.2,-.22,.4,.42,.2,0,[.12,.13,.14]);
  const hydrant=mesh(); addShape(hydrant,TUBE,0,.35,0,.13,.7,.13,[.16,.17,.18]); addShape(hydrant,SMOOTH,0,.72,0,.15,.12,.15,[.75,.76,.76]);
  const bags=mesh(); for(const [x,z,k] of [[0,0,.40],[.78,.10,.34],[-.70,.16,.36]]){ addShape(bags,SMOOTH,x,k*.62,z,k*1.05,k*.72,k*.95,[.055,.055,.065],0,0,.16); addShape(bags,new T.ConeGeometry(1,1,7),x,k*1.42,z,k*.22,k*.42,k*.22,[.09,.09,.10]); }
  return {car,beam,trunk,crown,crownFar,lamp,bulb,signal:pole,hydrant,bags};
}
function entranceModel(name,routes,elevated){
  const g=new T.Group(), m=mesh(), green=[.08,.32,.21];
  for(const e of [-1,1]){
    block(m,e*1.25,0,0,.12,.28,5,0,[.55,.55,.52]); block(m,e*1.25,1.02,0,.08,.08,5,0,green);
    for(let z=-2.4;z<=2.4;z+=.24) block(m,e*1.25,.28,z,.035,.76,.035,0,green);
    addShape(m,TUBE,e*1.25,1.3,2.5,.07,2.6,.07,green);
  }
  block(m,0,0,-2.5,2.6,1.1,.1,0,green);
  if(elevated){ for(let i=0;i<14;i++) block(m,0,0,2.2-i*.36,2.3,.2+i*.2,.36,0,[.48,.49,.48]); }
  else { block(m,0,.02,0,2.36,.02,4.9,0,[.02,.02,.03]); for(let i=0;i<9;i++) block(m,0,.04-i*.002,2.2-i*.42,2.2,.015,.1,0,[.9-i*.09,.72-i*.07,.12]); }
  const solid=new T.Mesh(geometry(m),new T.MeshStandardMaterial({vertexColors:true,roughness:.7})); solid.castShadow=true; g.add(solid);
  for(const e of [-1,1]){ const globe=new T.Mesh(SMOOTH,new T.MeshBasicMaterial({color:0x54f08c})); globe.position.set(e*1.25,2.75,2.5); globe.scale.setScalar(.21); g.add(globe); }
  const map=paint(1024,256,(c,rect)=>{
    rect("#0b0c0e",0,0,1024,256); rect("#ffffff",0,14,1024,8);
    c.fillStyle="#fff"; c.font="700 84px Helvetica,Arial"; c.textBaseline="middle"; c.fillText(name,30,88,964);
    routes.slice(0,9).forEach((r,i)=>{ c.fillStyle=r.c; c.beginPath(); c.arc(80+i*108,192,46,0,7); c.fill(); c.fillStyle=r.t; c.textAlign="center"; c.font=`900 ${r.r.length>1?36:62}px Helvetica,Arial`; c.fillText(r.r,80+i*108,196); c.textAlign="left"; });
  },false);
  for(const e of [1,-1]){ const sign=new T.Mesh(new T.PlaneGeometry(2.6,.65),new T.MeshBasicMaterial({map})); sign.position.set(0,2.15,2.5+e*.03); if(e<0) sign.rotation.y=Math.PI; g.add(sign); }
  const beacon=new T.Sprite(new T.SpriteMaterial({map:bullet(routes[0].r,routes[0].c,routes[0].t),depthTest:true,fog:false})); beacon.position.set(0,4.4,2.2); beacon.scale.setScalar(1.5); g.add(beacon);
  return g;
}
