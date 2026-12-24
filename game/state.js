// One save for the whole game: one wallet, one clock, one ride. Both pages use it: the ride imports it, city.html hands it to open/*.js as SaveGame.
//   cash     whole dollars, spent and earned on the train and on the street
//   minutes  game minutes since midnight of day one. It only runs forward.
//   ride     the N train checkpoint {role, stop, start, S}, or null. Its cash is the wallet's.
const KEY="astoria-ride:world-v1", OLD_RIDE="astoria-ride-3d-v1", OLD_CASH="astoria-ride:cash";
export const DAY=1440, EVENING=17*60+38;   // the ride has always left Ditmars at 5:38 PM
export const LINE_MIN=74, LATE_MIN=6;       // game minutes from Ditmars to Coney Island, 27 stops on, and for each missed train

const whole=(v,otherwise)=>Number.isFinite(v)&&v>=0?Math.round(v):otherwise;
const parse=text=>{ try{ return JSON.parse(text); }catch{ return undefined; } };
function ride(r){
  if(!r || typeof r.role!=="string" || !Number.isInteger(r.stop) || r.stop<0 || !r.S || typeof r.S!=="object") return null;
  const S={health:whole(r.S.health,100),heat:whole(r.S.heat,0),rep:Number.isFinite(r.S.rep)?r.S.rep:0,items:Array.isArray(r.S.items)?r.S.items:[],done:Array.isArray(r.S.done)?r.S.done:[],late:whole(r.S.late,0),jobs:whole(r.S.jobs,0)};
  return {role:r.role,stop:r.stop,start:Number.isInteger(r.start)?r.start:r.stop,S};
}
const tidy=w=>({version:1,cash:whole(w.cash,0),minutes:Number.isFinite(w.minutes)&&w.minutes>=0?w.minutes:EVENING,ride:ride(w.ride)});

// `store` is localStorage. Everything is read fresh and written at once, so two open tabs can't undo each other.
export function openSave(store){
  let kept=null;   // this visit's copy, for a browser that refuses to save
  const get=key=>{ try{ return store.getItem(key); }catch{ return null; } };
  const put=(key,text)=>{ try{ store.setItem(key,text); return true; }catch(error){ console.warn("This visit won't be saved",error); return false; } };
  const write=w=>{ kept=put(KEY,JSON.stringify(w))?null:w; return w; };
  function read(){
    if(kept) return structuredClone(kept);
    const text=get(KEY), saved=text===null?undefined:parse(text);
    if(saved && typeof saved==="object" && !Array.isArray(saved)) return tidy(saved);
    if(text!==null) put(KEY+":damaged",text);
    // First visit since the two games had a save each: bring both over. The old saves stay where they are.
    const old=parse(get(OLD_RIDE)), was=ride(old);
    return write(tidy({cash:whole(was?old.S.cash:0,0)+whole(Number(get(OLD_CASH)),0),minutes:was?EVENING+was.stop/27*LINE_MIN+was.S.late*LATE_MIN:EVENING,ride:was}));
  }
  return {read, update(change){ const w=read(); change(w); w.cash=Math.max(0,w.cash); return write(tidy(w)); }};
}

export function clockText(minutes){
  const m=Math.floor(minutes)%DAY, h=Math.floor(m/60);
  return `${(h+11)%12+1}:${String(m%60).padStart(2,"0")} ${h<12?"AM":"PM"}`;
}
// Open City's three pictures, by their place in TIMES (open/open.js): 0 sunset, which also serves sunrise, 1 night, 2 day.
export function lookAt(minutes){
  const m=minutes%DAY;
  return m>=7*60&&m<17*60?2:m>=17*60&&m<19*60+30||m>=5*60+30&&m<7*60?0:1;
}
const next=(minutes,at)=>{ const t=minutes-minutes%DAY+at; return t>minutes?t:t+DAY; };
// Waiting for the next picture: evening to 8 PM, night and sunrise to 9 AM, day to 5:38 PM.
export function skipAhead(minutes){
  const look=lookAt(minutes);
  return next(minutes,look===2?EVENING:look===0&&minutes%DAY>=17*60?20*60:9*60);
}
// A new ride is always an evening shift: the clock moves on to the next one.
export const nextEvening=(minutes,at)=>minutes<=at?at:next(minutes-1e-6,at);
// How dark the ride is, 0 to 1. It falls through the evening and lifts between 5:00 and 6:30 AM.
export function nightAt(minutes){
  const m=minutes%DAY;
  return Math.max(0,Math.min(1,m<12*60?1-(m-5*60)/90:.08+(m-EVENING)/74*1.15));
}
