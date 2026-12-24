"use strict";
// Track positions, train driving and track/station geometry for every line in subway.js.
const LANE=2.1, CARS=8, REACH=CARS*CAR_LONG()/2, EDGE=3.74;
function CAR_LONG(){ return 18.2; }
const TRACKS=LINES.map((l,index)=>{
  const X=[],Y=[],Z=[],S=[0];
  let x=0,z=0;
  for(let i=0;i<l.p.length;i+=3){
    x+=l.p[i]; z+=l.p[i+1];
    X.push(x/5); Z.push(z/5); Y.push(l.p[i+2]/10);
    const n=X.length-1;
    if(n) S.push(S[n-1]+Math.hypot(X[n]-X[n-1],Z[n]-Z[n-1]));
  }
  return {index,r:l.r,c:l.c,t:l.t,st:l.st,cut:l.cut,X,Y,Z,S,length:S.at(-1)};
});
function spot(track,s){
  const {X,Y,Z,S}=track;
  let lo=1, hi=S.length-1;
  while(lo<hi){ const m=(lo+hi)>>1; if(S[m]<s) lo=m+1; else hi=m; }
  const t=(s-S[lo-1])/(S[lo]-S[lo-1]||1), k=Math.max(0,Math.min(1,t));
  // Past either end the track carries on straight.
  return [X[lo-1]+(X[lo]-X[lo-1])*t,Y[lo-1]+(Y[lo]-Y[lo-1])*k,Z[lo-1]+(Z[lo]-Z[lo-1])*t];
}
function railAt(track,s,reach=7){
  const a=spot(track,s-reach), b=spot(track,s+reach), p=spot(track,s);
  return {x:(a[0]+b[0]+2*p[0])/4,y:p[1],z:(a[2]+b[2]+2*p[2])/4,angle:Math.atan2(b[0]-a[0],-(b[2]-a[2])),pitch:Math.atan2(b[1]-a[1],2*reach)};
}
const inCut=(track,s)=>track.cut.some(([a,b])=>s>=a && s<=b);
const nearStop=(track,s,gap=80)=>track.st.find(([,at])=>Math.abs(at-s)<gap);
const stopName=id=>STATIONS[id].n;

// u is distance travelled in the train's own direction; s is distance along the baked track.
class Train{
  constructor(track,dir,stopIndex,back=0){
    this.track=track; this.dir=dir;
    this.stops=(dir>0?track.st:[...track.st].reverse()).map(([id,s])=>({id,u:dir>0?s:track.length-s}));
    this.next=stopIndex;
    this.u=this.stops[stopIndex].u-back;
    this.v=back?Math.min(16,Math.sqrt(2*back)):0; this.doors=0; this.state="run"; this.timer=0; this.manual=false; this.throttle=0;
  }
  s(u=this.u){ return this.dir>0?u:this.track.length-u; }
  at(offset=0,lane=LANE){
    const p=railAt(this.track,this.s(this.u+offset)), angle=p.angle+(this.dir>0?0:Math.PI);
    return {x:p.x+Math.cos(angle)*lane,y:p.y,z:p.z+Math.sin(angle)*lane,angle,pitch:p.pitch*this.dir};
  }
  get stop(){ return this.stops[this.next]; }
  get end(){ return this.stops.at(-1); }
  get left(){ return this.stop?this.stop.u-this.u:0; }
  get terminal(){ return this.next>=this.stops.length-1; }
  open(){ this.v=0; this.state="open"; this.timer=0; return "arrive"; }
  step(dt){
    this.timer+=dt;
    if(this.state==="open"){
      this.doors=Math.min(1,this.doors+dt/1.1);
      if(this.manual?this.throttle>0 && this.timer>2:this.timer>9) { this.state="close"; this.timer=0; return "closing"; }
      return;
    }
    if(this.state==="close"){
      this.doors=Math.max(0,this.doors-dt/1.2);
      if(this.doors>0 || this.timer<1.6) return;
      this.state="run";
      if(this.terminal) return "terminal";
      this.next++;
      return "depart";
    }
    const below=spot(this.track,this.s())[1]<-2, limit=below?23:20;
    if(this.manual){
      this.v+=(this.throttle>0?1.35:this.throttle<0?-2.4:-.12)*dt;
      this.v=Math.max(0,Math.min(27,this.v));
      this.u+=this.v*dt;
      if(this.v<.05 && Math.abs(this.left)<16 && this.throttle<=0) return this.open();
      if(this.terminal && this.left<-24){ this.v=0; this.u=this.stop.u; return this.open(); }
      if(this.left<-24){ this.next++; return "missed"; }
      return;
    }
    const left=this.left;
    const goal=Math.min(limit,Math.sqrt(Math.max(0,2*1.15*left)));
    this.v+=Math.max(-2.6*dt,Math.min(1.25*dt,goal-this.v));
    this.v=Math.max(left>.4 ? .35 : 0,this.v);
    this.u+=this.v*dt;
    if(left<.35) return this.open();
  }
}

// One 6 m slice at a time: rails everywhere, then steel, tunnel or trench around them.
function layTrack(out,track,s0,s1){
  const STEP=6;
  for(let s=s0;s<s1-.1;s+=STEP){
    const p=railAt(track,s+STEP/2,STEP/2), {angle:a,y}=p, c=Math.cos(a), n=Math.sin(a), len=STEP+.25;
    const put=(m,side,h,w,tall,l,color,ahead=0)=>block(m,p.x+c*side+n*ahead,h,p.z+n*side-c*ahead,w,tall,l,a,color);
    const k=Math.round(s/STEP), stop=nearStop(track,s+3), below=y<-1, cut=below && inCut(track,s);
    for(const lane of [-LANE,LANE]){
      for(const e of [-.72,.72]) put(out.steel,lane+e,y-.14,.09,.14,len,[.72,.70,.68]);
      put(out.steel,lane+(lane>0?-1.25:1.25),y-.02,.16,.12,len,[.40,.38,.35]);
      for(let i=0;i<4;i++) put(out.steel,lane,y-.3,2.6,.16,.32,[.27,.21,.17],-2.2+i*1.5);
    }
    if(below){
      const half=stop?8.3:4.5, tall=cut?6.2:5.1;
      put(out.dark,0,y-.55,half*2,.25,len,[.20,.19,.19]);
      for(const e of [-1,1]){
        put(stop?out.tile:out.dark,e*(half+.15),y-.4,.3,tall+.4,len,stop?[1,1,1]:cut?[.62,.57,.50]:[.33,.31,.33]);
        if(!stop){
          put(out.dark,e*(half-.12),y+1.0,.2,.12,len,[.10,.10,.12]); put(out.dark,e*(half-.1),y+1.6,.14,.07,len,[.45,.24,.16]);
          if(k%2===0) put(out.dark,e*(half-.15),y-.4,.3,tall+.3,.35,[.26,.25,.27]);
          if(k%4===0 && !cut) put(out.glow,e*(half-.08),y+3.1,.1,.12,1.1,k%8?[1,.82,.52]:[.72,.88,1]);
        }
      }
      if(!cut){
        put(out.dark,0,y+tall,half*2+.6,.3,len,stop?[.42,.42,.44]:[.20,.19,.21]);
        if(k%2===0) put(out.dark,0,y+tall-.35,half*2,.35,.35,[.24,.24,.27]);
      }
      put(out.dark,0,y-.3,.28,tall+.2,.28,stop?[.13,.33,.27]:[.24,.22,.22]);
      if(cut) for(const e of [-1,1]) put(out.dark,e*(half+.1),y+tall,.6,.5,len,[.70,.66,.60]);
    }else{
      const high=y>13;
      if(y>1.2){
        put(out.steel,0,y-1.0,8.7,.35,.3,[.27,.36,.34]); put(out.steel,0,y-1.0,8.7,.35,.3,[.27,.36,.34],2.8);
        for(const e of [-1,1]){
          put(out.steel,e*4.25,y-1.45,.35,1.35,len,[.29,.40,.37]);
          put(out.steel,e*4.0,y-.12,.8,.07,len,[.46,.42,.36]);
          if(!stop){ put(out.steel,e*4.4,y+.95,.06,.06,len,[.60,.62,.58]); put(out.steel,e*4.4,y,.06,1,.06,[.50,.53,.50]); }
        }
        if(!high && k%3===0) for(const e of [-1,1]){
          put(out.steel,e*4.1,0,.55,y-1.4,.55,[.29,.41,.38]); put(out.steel,e*4.1,0,.95,.5,.95,[.62,.60,.56]);
          put(out.steel,0,y-2.1,8.6,.7,.5,[.27,.37,.35]);
        }
        if(high){
          for(const e of [-1,1]){ put(out.steel,e*4.6,y+5.6,.5,.5,len,[.38,.50,.60]); if(k%2===0) put(out.steel,e*4.6,y-1.4,.35,7.2,.35,[.38,.50,.60]); }
        }
      }else{
        put(out.steel,0,Math.min(0,y-1),9.4,Math.max(.4,y+.7),len,[.45,.43,.40]);
      }
    }
    if(!stop) continue;
    // Platforms on both sides, level with the train floor.
    const F=y+1.12, outer=below?8.15:7.1, mid=(EDGE+outer)/2, wide=outer-EDGE;
    for(const e of [-1,1]){
      put(below?out.floor:out.steel,e*mid,F-.3,wide,.3,len,below?[1,1,1]:[.72,.70,.66]);
      put(out.steel,e*(EDGE+.33),F,.62,.025,len,[1,.80,.08]);
      put(out.dark,e*(EDGE+.1),y-.4,.2,1.2,len,[.24,.23,.23]);
      if(below){
        if(k%2===0){ put(out.dark,e*5.0,F,.3,tallOf(y),.3,[.10,.30,.50]); }
        put(out.glow,e*5.9,y+4.75,.28,.08,3.6,[1,.99,.94]);
        put(out.steel,e*8.1,y+3.15,.12,.35,len,hexRgb(track.c)); 
        if(k%5===2) put(out.steel,e*7.45,F,.6,.48,2.1,[.60,.39,.22]);
      }else{
        put(out.steel,e*7.05,F,.1,1.35,len,[.80,.78,.70]); 
        put(out.steel,e*5.7,F+3.0,3.4,.14,len,[.22,.34,.35]); put(out.steel,e*4.05,F+2.75,.12,.35,len,[.24,.40,.38]);
        if(k%2===0) put(out.steel,e*6.4,F,.18,3.0,.18,[.24,.40,.38]);
        put(out.glow,e*5.6,F+2.93,.16,.05,2.2,[1,.95,.82]);
        if(k%3===0 && y>2) put(out.steel,e*6.6,0,.4,y+.8,.4,[.29,.41,.38]);
        if(k%5===2) put(out.steel,e*6.6,F,.6,.48,2.1,[.60,.39,.22]);
      }
    }
  }
}
const tallOf=y=>3.95;
const hexRgb=h=>{ const c=new THREE.Color(h); return [c.r,c.g,c.b]; };

// Many lines share a structure. Keep one copy of each stretch, filed by map cell.
const EL_CELL=240, EL=new Map(), EL_STOPS=new Map();
(function sortTracks(){
  const taken=new Map(), key=(x,z)=>Math.floor(x/12)+","+Math.floor(z/12);
  for(const track of TRACKS) for(let s=0;s<track.length;s+=36){
    const p=spot(track,s+18);
    if(p[1]<=-1) continue;
    const i=Math.floor(p[0]/12), j=Math.floor(p[2]/12);
    let twin=false;
    for(let a=i-1;a<=i+1 && !twin;a++) for(let b=j-1;b<=j+1 && !twin;b++) for(const q of taken.get(a+","+b)||[]){
      if(q.track!==track && Math.hypot(q.x-p[0],q.z-p[2])<19 && offLine(q.track,q.s,p)<7){ twin=true; break; }
    }
    if(twin) continue;
    const k=key(p[0],p[2]);
    if(!taken.has(k)) taken.set(k,[]);
    taken.get(k).push({x:p[0],z:p[2],track,s:s+18});
    const cell=Math.floor(p[0]/EL_CELL)+","+Math.floor(p[2]/EL_CELL);
    if(!EL.has(cell)) EL.set(cell,[]);
    EL.get(cell).push([track,s,Math.min(track.length,s+36)]);
  }
  function offLine(track,s,p){
    const a=railAt(track,s,10);
    return Math.abs((p[0]-a.x)*Math.cos(a.angle)+(p[2]-a.z)*Math.sin(a.angle));
  }
  for(const track of TRACKS) for(const [id,s] of track.st){
    if(EL_STOPS.has(id) || spot(track,s)[1]<=-1) continue;
    EL_STOPS.set(id,{track,s});
  }
})();
// Every train a rider can catch at a station, without repeats.
function servicesAt(id){
  const seen=new Map();
  for(const track of TRACKS){
    const i=track.st.findIndex(([stop])=>stop===id);
    if(i<0) continue;
    for(const dir of [1,-1]){
      const index=dir>0?i:track.st.length-1-i;
      if(index===track.st.length-1) continue;
      const to=stopName(track.st.at(dir>0?-1:0)[0]), key=track.r+to;
      if(!seen.has(key)) seen.set(key,{track,dir,index,to});
    }
  }
  return [...seen.values()];
}
const routesAt=id=>[...new Map(TRACKS.filter(t=>t.st.some(([s])=>s===id)).map(t=>[t.r,{r:t.r,c:t.c,t:t.t}])).values()];
