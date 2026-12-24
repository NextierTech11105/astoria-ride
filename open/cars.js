"use strict";
// Car bodies lofted from side, plan and roof curves, with cut wheel arches, glass and lights.
function curve(points,z){
  let i=1; while(i<points.length-1 && points[i][0]<z) i++;
  const a=points[Math.max(0,i-2)], b=points[i-1], c=points[i], d=points[Math.min(points.length-1,i+1)];
  const t=Math.max(0,Math.min(1,(z-b[0])/(c[0]-b[0]||1))), v=k=>k[1], span=c[0]-b[0];
  const m0=(v(c)-v(a))/((c[0]-a[0])||1)*span, m1=(v(d)-v(b))/((d[0]-b[0])||1)*span, t2=t*t, t3=t2*t;
  return (2*t3-3*t2+1)*v(b)+(t3-2*t2+t)*m0+(-2*t3+3*t2)*v(c)+(t3-t2)*m1;
}
const SHAPES={
  sedan:{deck:[[-2.36,.60],[-2.2,.71],[-1.6,.84],[-.95,.94],[0,.97],[1.2,.99],[1.75,1.02],[2.2,.99],[2.36,.84]],plan:[[-2.36,.62],[-2.2,.80],[-1.6,.905],[0,.93],[1.6,.91],[2.2,.83],[2.36,.68]],roof:[[-1.02,.94],[-.62,1.18],[-.2,1.385],[.35,1.44],[.95,1.39],[1.4,1.2],[1.8,1.02]],top:.66,wheels:[-1.43,1.42],r:.335,pillars:[.27]},
  coupe:{deck:[[-2.3,.52],[-2.1,.64],[-1.5,.76],[-.85,.85],[0,.88],[1.1,.95],[1.7,.99],[2.1,.95],[2.25,.78]],plan:[[-2.3,.64],[-2.1,.84],[-1.5,.95],[-.2,.93],[1.4,.98],[2.05,.90],[2.25,.74]],roof:[[-.9,.85],[-.45,1.06],[0,1.22],[.45,1.255],[1.0,1.19],[1.5,1.05],[1.8,.98]],top:.62,wheels:[-1.38,1.36],r:.35,pillars:[.62]},
  suv:{deck:[[-2.4,.74],[-2.25,.92],[-1.7,1.05],[-1.05,1.12],[0,1.13],[1.6,1.15],[2.3,1.15],[2.42,.98]],plan:[[-2.4,.72],[-2.2,.88],[-1.6,.965],[0,.98],[1.7,.97],[2.25,.92],[2.42,.80]],roof:[[-1.15,1.12],[-.8,1.36],[-.35,1.65],[.3,1.73],[1.3,1.72],[2.0,1.62],[2.36,1.15]],top:.74,wheels:[-1.47,1.46],r:.385,pillars:[.12,1.18]},
  van:{deck:[[-2.7,.80],[-2.55,1.0],[-2.1,1.18],[-1.7,1.25],[0,1.27],[2.5,1.27],[2.68,1.2]],plan:[[-2.7,.78],[-2.5,.93],[-1.9,1.0],[0,1.02],[2.4,1.02],[2.68,.98]],roof:[[-2.0,1.24],[-1.5,1.7],[-1.1,2.12],[-.5,2.3],[1.4,2.32],[2.45,2.28],[2.66,1.25]],top:.90,wheels:[-1.75,1.6],r:.38,pillars:[-.9],blind:-.75}
};
function carModel(spec,extra){
  const paint=mesh(), trim=mesh(), glass=mesh(), light=mesh(), L0=spec.deck[0][0], L1=spec.deck.at(-1)[0], N=70, W=[1,1,1];
  const ring=z=>{
    let low=.23; for(const w of spec.wheels){ const R=spec.r+.075, d=Math.abs(z-w); if(d<R) low=Math.max(low,spec.r+Math.sqrt(R*R-d*d)); }
    const top=curve(spec.deck,z), w=curve(spec.plan,z), y=t=>low+(top-low)*t, end=Math.min(1,Math.min(z-L0,L1-z)/.16); if(low<.3) low+=(1-end)*.1;
    return [[w*.93,low],[w*.985,y(.24)],[w,y(.5)],[w*.985,y(.72)],[w*.955,y(.88)],[w*.87,y(.985)],[w*.5,top+.022],[0,top+.03]];
  };
  const zs=[]; for(let i=0;i<=N;i++) zs.push(L0+(L1-L0)*i/N);
  for(const w of spec.wheels) for(const e of [-1,1]) zs.push(w+e*(spec.r+.074),w+e*(spec.r+.0755));
  zs.sort((a,b)=>a-b);
  const skin=(m,rows,close)=>{ const base=m.xyz.length/3, n=rows[0].length; for(const r of rows) for(const [x,y,z] of r) vertex(m,x,y,z,0,1,0,0,0,W);
    for(let i=1;i<rows.length;i++) for(let k=1;k<n;k++){ const a=base+(i-1)*n+k-1, b=a+1, c=a+n, d=c+1; m.index.push(a,c,b,b,c,d); }
    return base; };
  const rows=zs.map(z=>{ const r=ring(z); return [...r.map(([x,y])=>[-x,y,z]),...r.slice(0,-1).reverse().map(([x,y])=>[x,y,z])]; });
  skin(paint,rows);
  for(const [r,flip] of [[rows[0],0],[rows.at(-1),1]]){ const base=paint.xyz.length/3; for(const p of r) vertex(paint,...p,0,0,flip?1:-1,0,0,W); for(let i=1;i<r.length-1;i++) paint.index.push(base,base+(flip?i+1:i),base+(flip?i:i+1)); }
  // Greenhouse: glass where the roofline slopes or the side stands up, paint for roof and pillars.
  const g0=spec.roof[0][0], g1=spec.roof.at(-1)[0], M=36, up=[];
  for(let i=0;i<=M;i++){ const z=g0+(g1-g0)*i/M, low=curve(spec.deck,z)-.012, h=Math.max(low+.004,curve(spec.roof,z)), w=curve(spec.plan,z), k=Math.min(1,(h-low)/.3), t=mix2(w*.86,spec.top,k);
    up.push({z,h,p:[[w*.87,low],[mix2(w*.87,t,.55),low+(h-low)*.5],[t,low+(h-low)*.84],[t*.88,low+(h-low)*.965],[t*.5,h],[0,h+.012*k]]}); }
  for(let i=1;i<=M;i++){ const a=up[i-1], b=up[i], slope=Math.abs((b.h-a.h)/(b.z-a.z)), mid=(a.z+b.z)/2;
    for(let k=1;k<6;k++) for(const e of [-1,1]){
      const side=k<3, pillar=spec.pillars.some(p=>Math.abs(mid-p)<.055) || (spec.blind!==undefined && mid>spec.blind), sloped=slope>.33;
      const m=(side && !pillar && a.h-a.p[0][1]>.12) || (k>3 && sloped && mid<(spec.blind??99))?glass:paint;
      const q=[a.p[k-1],a.p[k],b.p[k],b.p[k-1]].map(([x,y],j)=>[e*x,y,j<2?a.z:b.z]), base=m.xyz.length/3;
      for(const v of q) vertex(m,...v,0,1,0,0,0,m===glass?[.05,.07,.09]:W);
      m.index.push(...(e>0?[0,1,2,0,2,3]:[0,2,1,0,3,2]).map(v=>v+base));
    } }
  const black=[.035,.037,.04], grey=[.16,.17,.18], rim=[.62,.63,.65];
  block(trim,0,.2,0,1.5,.12,(L1-L0)-.5,0,black);
  for(const z of spec.wheels) for(const e of [-1,1]){
    const x=e*(curve(spec.plan,z)-.13), r=spec.r;
    addShape(trim,TUBE,x-e*.13,r+.02,z,r+.07,.34,r+.07,black,0,Math.PI/2);
    addShape(trim,new T.TorusGeometry(r-.075,.085,8,22).rotateY(Math.PI/2),x,r,z,1.25,1,1,[.05,.05,.055]);
    addShape(trim,TUBE,x+e*.045,r,z,r-.12,.10,r-.12,grey,0,Math.PI/2);
    for(let s=0;s<5;s++){ const a=s*Math.PI*.4; addShape(trim,new T.BoxGeometry(1,1,1),x+e*.10,r+Math.cos(a)*(r-.12)*.5,z+Math.sin(a)*(r-.12)*.5,.03,r-.12,.055,rim,a); }
    addShape(trim,new T.TorusGeometry(r-.115,.016,6,22).rotateY(Math.PI/2),x+e*.10,r,z,1,1,1,rim);
  }
  for(const z of [-.78,...spec.pillars.map(p=>p+.02),1.12]) if(z>g0-.1 && z<g1) for(const e of [-1,1]){ const r=ring(z), base=trim.xyz.length/3; for(let k=0;k<6;k++) for(const d of [-.005,.005]) vertex(trim,e*(r[k][0]+.003),r[k][1],z+d,e,0,0,0,0,black); for(let k=1;k<6;k++) trim.index.push(...(e>0?[0,2,1,1,2,3]:[0,1,2,1,3,2]).map(v=>v+base+(k-1)*2)); }
  const nose=curve(spec.deck,L0+.06), tail=curve(spec.deck,L1-.06);
  for(const e of [-1,1]){
    block(light,e*.53,nose-.14,L0+.05,.32,.10,.20,e*.26,[1,.97,.88]); block(light,e*.58,tail-.18,L1-.055,.34,.11,.20,-e*.24,[.95,.04,.03]);
    addShape(paint,SMOOTH,e*(curve(spec.plan,g0+.35)+.07),curve(spec.deck,g0+.35)+.06,g0+.35,.10,.065,.055,W);
  }
  block(trim,0,.38,L0+.02,1.0,.17,.09,0,black); block(trim,0,.30,L1-.03,1.2,.14,.10,0,black); block(trim,0,.52,L1+.0,.34,.13,.03,0,[.85,.82,.60]);
  extra?.({paint,trim,glass,light,spec});
  const smooth=m=>{ const g=geometry(m); g.computeVertexNormals(); return g; };
  return {paint:smooth(paint),trim:geometry(trim),glass:smooth(glass),light:geometry(light)};
}
const mix2=(a,b,t)=>a+(b-a)*t;
const FLEET={sedan:{},coupe:{},suv:{},van:{},
  taxi:{shape:"sedan",extra:({light,trim})=>{ block(trim,0,1.44,.3,.62,.05,.2,0,[.1,.1,.1]); block(light,0,1.49,.3,.56,.13,.16,0,[1,.86,.42]); }},
  police:{shape:"sedan",extra:({light,trim})=>{ block(trim,0,1.44,.3,1.12,.05,.26,0,[.08,.08,.09]); block(light,-.34,1.48,.3,.44,.11,.22,0,[1,.04,.05]); block(light,.34,1.48,.3,.44,.11,.22,0,[.06,.22,1]); block(trim,0,1.48,.3,.2,.10,.2,0,[.8,.8,.82]);
    for(const e of [-1,1]) block(trim,e*.936,.58,.22,.012,.12,2.1,0,[.05,.16,.50]); block(trim,0,.30,-2.40,.9,.34,.06,0,[.1,.1,.1]); }}};
const TYPES=["sedan","suv","coupe","sedan","van","suv"];
const UNDER_CAR=new T.Vector3(2.5,1,5.3);
class Garage{
  constructor(parent,max){
    this.max=max; this.paint=new T.MeshPhysicalMaterial({roughness:.36,metalness:.42,clearcoat:1,clearcoatRoughness:.07,vertexColors:true});
    this.glass=new T.MeshStandardMaterial({vertexColors:true,roughness:.05,metalness:.85,side:T.DoubleSide}); this.trim=new T.MeshStandardMaterial({vertexColors:true,roughness:.6,metalness:.25}); this.light=new T.MeshBasicMaterial({vertexColors:true});
    this.sets={};
    for(const [name,{shape,extra}] of Object.entries(FLEET)){ const m=carModel(SHAPES[shape||name],extra); this.sets[name]=Object.fromEntries(["paint","trim","glass","light"].map(k=>[k,new Herd(m[k],this[k],max,parent,k!=="light")])); }
    this.each(h=>{ h.mesh.renderOrder=10; });
    // The body alone throws the shadow; wheels and glass sit inside it.
    for(const s of Object.values(this.sets)) s.trim.mesh.castShadow=s.glass.mesh.castShadow=false;
  }
  each(run){ for(const s of Object.values(this.sets)) for(const h of Object.values(s)) run(h); }
  reflect(env){ for(const m of [this.paint,this.glass,this.trim]){ m.envMap=env; m.needsUpdate=true; } }
  begin(){ this.each(h=>h.clear()); }
  put(type,x,y,z,angle,color,pitch=0){ const s=this.sets[type]; if(s.paint.n>=this.max) return false; s.paint.add(x,y,z,angle,color,1,pitch); herds.shade.add(x,y+.03,z,angle,0xffffff,UNDER_CAR); for(const k of ["trim","glass","light"]) s[k].add(x,y,z,angle,0xffffff,1,pitch); return true; }
  end(){ this.each(h=>h.done()); }
}
