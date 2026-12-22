const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const game=vm.createContext({});
for(const file of ["route.js","story.js","city.js"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,file),"utf8"),game);
}
const {STORY,service,route,newRun,available,decide,finale,encounter,ripple,newCity,advanceCity,HOUR_MS}=vm.runInContext(
  "({STORY,service,route,newRun,available,decide,finale,encounter,ripple,newCity,advanceCity,HOUR_MS})",game
);
const pick=(stop,index)=>STORY.stops[stop].choices[index];

test("the entire ride can be played through to a crew show at Coney Island",()=>{
  const run=newRun(), city=newCity(0);
  const picks={R03S:0,R04S:0,R05S:0,R08S:0,R09S:0,R13S:0,R14S:0,R15S:0,R16S:0,R20S:1,Q01S:0,
    R31S:0,R41S:0,N03S:1,N04S:0,N06S:0,N07S:0,N09S:1,N10S:0};
  for(let i=1;i<service.length;i++){
    const [id,,index]=service[i];
    assert(index>service[i-1][2] && route[index]);
    if(i===service.length-1) break;
    const beat=encounter(city,id);
    assert(beat?.text,id);
    if(beat.choices){
      const choice=beat.choices[picks[id]];
      assert.equal(decide(run,choice),null,id);
      ripple(city,choice);
    }
  }
  assert.equal(service.at(-1)[2],route.length-1);
  assert.match(finale(run).title,/Headliners/);
});

test("a first choice changes the same tip deal and the next ride remembers a betrayal",()=>{
  const paid=newCity(0), battled=newCity(0);
  ripple(paid,pick("R03S",0));
  ripple(battled,pick("R03S",1));
  const offered=encounter(paid,"R04S").choices;
  assert( offered[0].cash>encounter(battled,"R04S").choices[0].cash );
  ripple(paid,offered[1]);
  assert.equal(encounter(paid,"R04S").choices[0].cash,0);
  assert(offered[0].cash>0);
});

test("catching up after a long absence matches continuous play and never double ticks",()=>{
  const paused=newCity(0), active=newCity(0);
  for(let i=1;i<=777;i++) advanceCity(active,i*HOUR_MS);
  assert(advanceCity(paused,777*HOUR_MS));
  assert.deepEqual(paused,active);
  assert(!advanceCity(paused,777*HOUR_MS));
  assert(!advanceCity(paused,5*HOUR_MS));
  assert.deepEqual(paused,active);
});

test("credit in Queens changes the Times Square options; another run starts clean",()=>{
  const run=newRun(), duet=pick("R16S",0);
  assert.throws(()=>decide(run,duet),/Unavailable/);
  decide(run,pick("R03S",0));
  assert(available(run,duet));
  assert(!available(newRun(),duet));
  run.cash=0;
  assert.throws(()=>decide(run,pick("Q01S",0)),/Unavailable/);
  assert.equal(run.cuts.join(),"Clap");
});

test("selling a sound changes the finale and cannot sell an empty tape",()=>{
  const run=newRun(), sale=pick("N03S",0);
  assert(!available(run,sale));
  run.cuts.push("Kick","Clap","Keys","Brass");
  assert.match(finale(run).title,/Opening act/);
  decide(run,sale);
  assert.equal(run.cuts.join(),"Kick,Clap,Keys");
  assert.match(finale(run).title,/Sound check/);
});

// The Astoria wire runs in the browser. Give it a fixed clock and a tiny DOM stand-in.
function wireAt(iso,fetchResult){
  const now=Date.parse(iso), els={};
  const node=()=>({textContent:"",children:[],append(...n){this.children.push(...n);},replaceChildren(...n){this.children=n;}});
  class Clock extends Date{static now(){return now;}}
  const ctx=vm.createContext({URL,Date:Clock,console:{warn(){}},city:{deals:0},loaded:false,setLook(){},classic:false,
    $:id=>els[id]??=node(),document:{createElement:()=>({}),body:{dataset:{}}},fetch:async()=>fetchResult});
  vm.runInContext(fs.readFileSync(path.join(__dirname,"wire.js"),"utf8"),ctx);
  const api=vm.runInContext("({applyWire,readWire,localBeat,localWire})",ctx);
  return {...api,els,body:ctx.document.body,hoursAgo:h=>new Date(now-h*3600000).toISOString()};
}
const beatOf=id=>encounter(newCity(0),id);

test("a fresh wire sets the scene in Queens and opens the 36 Av favor",()=>{
  const w=wireAt("2026-12-22T17:00:00Z");
  w.applyWire({checked:w.hoursAgo(1),unavailable:["Mastodon · #Astoria"],
    items:[{kind:"news",source:"QNS",topic:"build",date:w.hoursAgo(20),url:"https://qns.com/2026/12/permits/"}],
    weather:{condition:"Rain",fahrenheit:44,date:w.hoursAgo(1),url:"https://api.weather.gov/stations/KLGA/observations/x"}});
  assert.equal(w.localWire.news.topic,"build");
  assert.equal(w.body.dataset.weather,"Rain");
  assert.match(w.els.wire.textContent,/Rain 44°F/);
  assert.match(w.els.checked.textContent,/Unavailable: Mastodon/);
  assert.match(w.localBeat("R03S",beatOf("R03S"),w.localWire).text,/^The jackhammers outside have a rhythm\. Luz/);
  const favor=w.localBeat("R06S",beatOf("R06S"),w.localWire);
  assert.deepEqual(Array.from(favor.choices,c=>c.label),["Lend them a beat","Take a quick tip"]);
  const run=newRun();
  decide(run,favor.choices[0]);
  assert(available(run,pick("R16S",3)),"the favor unlocks the paid local booking at Times Square");
});

test("stale news, social and weather drop out; the base story still plays",()=>{
  const w=wireAt("2027-02-01T17:00:00Z");
  w.applyWire({checked:w.hoursAgo(1),unavailable:[],
    items:[{kind:"news",source:"QNS",topic:"food",date:w.hoursAgo(15*24),url:"https://qns.com/old/"},
      {kind:"social",source:"Mastodon · #Astoria",topic:"music",date:w.hoursAgo(8*24),url:"https://mastodon.social/tags/astoria"}],
    weather:{condition:"Snow",fahrenheit:30,date:w.hoursAgo(5),url:"https://api.weather.gov/stations/KLGA/observations/x"}});
  assert.equal(w.localWire.news,null);
  assert.equal(w.localWire.social,null,"reviewed Instagram and Bluesky links expire after seven days too");
  assert.equal(w.localWire.weather,null);
  assert.equal(w.body.dataset.weather,"");
  assert.equal(w.localBeat("R03S",beatOf("R03S"),w.localWire),beatOf("R03S"));
  assert.equal(w.localBeat("R06S",beatOf("R06S"),w.localWire).choices,undefined);
  assert(!available(newRun(),pick("R16S",3)),"no favor, no local booking");
});

test("a missing or stale feed build falls back to reviewed links only",async()=>{
  for(const response of [{ok:false,status:404},
    {ok:true,json:async()=>({checked:"2026-12-22T09:00:00Z",unavailable:[],weather:null,
      items:[{kind:"news",source:"QNS",topic:"park",date:"2026-12-22T08:00:00Z",url:"https://qns.com/p/"}]})}]){
    const w=wireAt("2026-12-22T17:00:00Z",response);
    await w.readWire();
    assert.equal(w.els.checked.textContent,"Feed offline · reviewed links only");
    assert.equal(w.localWire.news,null);
    assert.equal(w.localWire.social.source,"MTA Alerts · unofficial Bluesky","newest reviewed link still sets a fictional scene");
  }
});

test("the wire refuses links outside its known sources",()=>{
  const w=wireAt("2026-12-22T17:00:00Z");
  assert.throws(()=>w.applyWire({checked:w.hoursAgo(1),unavailable:[],weather:null,
    items:[{kind:"news",source:"Elsewhere",topic:"food",date:w.hoursAgo(2),url:"https://example.com/x"}]}),/Unknown Astoria wire source/);
});

test("heat, exhaustion and the 7 are different early endings",()=>{
  const run=newRun();
  assert.equal(decide(run,pick("R03S",1)),null);
  assert.equal(decide(run,pick("R05S",2)),null);
  assert.match(decide(run,pick("R08S",1)).title,/heat/);
  const tired=newRun();
  tired.energy=1;
  assert.match(decide(tired,pick("R05S",0)).title,/steam/);
  assert.match(decide(newRun(),pick("R09S",1)).title,/7 train/);
});
