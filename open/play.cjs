"use strict";
// Plays Open City by script and reports PASS or FAIL. Needs `npm i playwright` somewhere node can find it, and Chrome.
//   node open/play.cjs                 plays this folder; it serves the files itself
//   node open/play.cjs <address>       plays a published site
//   --window   opens a real window on the real graphics card and measures the frame rate
//   --fps      measures the frame rate without opening a window
//   --phone    phone size, touch controls and the phone's lighter picture
//   --shots    saves pictures where you run it
const {chromium}=require("playwright"), http=require("node:http"), fs=require("node:fs"), path=require("node:path");
const site=process.argv.slice(2).find(a=>/^https?:/.test(a)), shots=process.argv.includes("--shots"), windowed=process.argv.includes("--window"), phone=process.argv.includes("--phone"), timed=windowed||process.argv.includes("--fps");
let failed=0;
const check=(name,ok,detail="")=>{ if(!ok) failed++; console.log(`${ok?"PASS":"FAIL"}  ${name}${detail?"  ("+detail+")":""}`); };
const TYPES={".html":"text/html",".js":"text/javascript",".json":"application/json",".webmanifest":"application/manifest+json",".glb":"model/gltf-binary",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg"};
const serve=()=>new Promise(done=>{
  const root=path.join(__dirname,"..")+path.sep, server=http.createServer((ask,reply)=>{
    const file=path.join(root,decodeURIComponent(new URL(ask.url,"http://here").pathname));
    fs.readFile(file.startsWith(root)?file:"",(error,data)=>{ reply.writeHead(error?404:200,{"content-type":TYPES[path.extname(file)]||"application/octet-stream"}); reply.end(data); });
  });
  server.listen(0,"127.0.0.1",()=>done(`http://localhost:${server.address().port}/`));
});
(async()=>{
  const base=(site||await serve()).replace(/\/?$/,"/"); console.log("Playing "+base);
  const options={headless:!windowed,args:["--ignore-gpu-blocklist","--disable-backgrounding-occluded-windows","--disable-renderer-backgrounding","--disable-features=CalculateNativeWinOcclusion",...(process.env.SOFT_GPU?["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[])]};
  // The Chrome already on this machine; Playwright's own browser if there is none.
  const browser=process.env.CHROME?await chromium.launch({...options,executablePath:process.env.CHROME}):await chromium.launch({...options,channel:"chrome"}).catch(()=>chromium.launch(options));
  const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1100,height:640},hasTouch:phone,isMobile:phone,serviceWorkers:"block"}), page=await context.newPage(), errors=[];
  page.on("pageerror",e=>errors.push(e.message)); page.on("console",m=>{ if(m.type()==="error" && !/404/.test(m.text())) errors.push(m.text().slice(0,200)); });
  const shot=async name=>{ if(shots){ await page.evaluate(()=>{ document.getElementById("toast").classList.remove("on"); __city.draw(); }); await page.screenshot({path:`open-city-${name}.jpg`,type:"jpeg",quality:85}); } };
  // Frames drawn in five seconds of ordinary play, once a slow machine has had time to ease the picture off. No police meanwhile, or they arrest a car left standing.
  const smooth=async where=>{
    if(!timed) return;
    const [fps,eased]=await page.evaluate(async()=>{ const G=__city.G; G.heat=0; G.cops.length=G.officers.length=0; __city.hold(false); for(let was=-1,i=0;i<5 && was!==__city.eased;i++){ was=__city.eased; await new Promise(done=>setTimeout(done,4500)); } let n=0; const end=performance.now()+5000; await new Promise(done=>{ const count=()=>{ n++; if(performance.now()<end) requestAnimationFrame(count); else done(); }; requestAnimationFrame(count); }); __city.hold(true); return [n/5,__city.eased]; });
    check(`${where} runs at 30 frames a second or better`,fps>=30,`${Math.round(fps)} fps, ${eased} of 6 picture steps given up`);
  };
  await page.goto(base+"city.html?at=Times%20Square"); await page.waitForFunction(()=>window.__city && __city.people>=2,null,{timeout:120000});
  await page.evaluate(()=>__city.hold(true));
  check("the map loads and builds",await page.evaluate(()=>__city.load())===0);
  await page.waitForFunction(()=>!document.getElementById("start").disabled,null,{timeout:60000}); await page.click("#start");
  await page.waitForTimeout(500); await page.evaluate(async()=>{ await __city.load(); __city.step(5); await __city.load(); });
  check("drops onto the street",await page.evaluate(()=>__city.mode)==="walk"); await shot("street"); await smooth("the street");

  const walked=await page.evaluate(()=>{
    const c=__city, p=c.nearestCar(), r=c.road(p.x,p.z), side=-Math.sign((r.x-p.x)*Math.cos(p.angle)+(r.z-p.z)*Math.sin(p.angle))||1;
    c.place(p.x+Math.cos(p.angle)*side*2.4,p.z+Math.sin(p.angle)*side*2.4); c.look(Math.atan2(p.x-c.P.x,-(p.z-c.P.z))); c.press("w"); c.step(2); c.press("w",false);
    const dx=c.P.x-p.x, dz=c.P.z-p.z, s=Math.abs(dx*Math.cos(p.angle)+dz*Math.sin(p.angle)), f=Math.abs(dx*Math.sin(p.angle)-dz*Math.cos(p.angle));
    c.place(p.x+Math.cos(p.angle)*side*1.8,p.z+Math.sin(p.angle)*side*1.8); return s>1.15 || f>2.55;
  });
  check("cars are solid on foot",walked);
  const drive=await page.evaluate(()=>{
    const c=__city; c.take(); if(!c.G.car) return {type:""};
    let deep=0, top=0; for(let i=0;i<900;i++){ const k=c.G.car, r=c.road(k.x+Math.sin(k.a)*12,k.z-Math.cos(k.a)*12); for(const q of ["w","a","d"]) c.press(q,false);
      if(r){ let w=(Math.atan2(r.x-k.x,-(r.z-k.z))-k.a)%(Math.PI*2); if(w>Math.PI) w-=Math.PI*2; if(w<-Math.PI) w+=Math.PI*2; if(w>.05) c.press("d"); if(w<-.05) c.press("a"); } if(k.v<17) c.press("w");
      c.step(1/30); if(c.mode!=="drive") break; top=Math.max(top,k.v); deep=Math.max(deep,c.overlap()); }
    for(const q of ["w","a","d"]) c.press(q,false); return {type:c.G.car?.type,deep,top};
  });
  check("takes a car and drives 30 seconds",!!drive.type && drive.top>8,`${drive.type}, top ${Math.round(drive.top*2.237)} mph`); check("never sinks into a parked car",drive.deep<.35,`${(drive.deep||0).toFixed(2)} m`); await shot("drive"); await smooth("driving");
  const job=await page.evaluate(()=>{ const c=__city, before=c.G.cash; c.G.tried=0; c.job(); if(!c.G.job) return "no job offered"; const pay=c.G.job.pay; c.G.job.at={x:c.P.x+3,z:c.P.z}; if(c.G.car) c.G.car.v=0; c.step(.2); return c.G.cash===before+pay && !c.G.job?"":"cash did not change"; });
  check("a job pays out",!job,job);
  const bust=await page.evaluate(()=>{ const c=__city, k=c.G.car; c.crime(2); k.v=0; c.G.cops[0]={x:k.x-Math.sin(k.a)*5,y:k.y,z:k.z+Math.cos(k.a)*5,a:k.a,v:0,way:null,i:0,think:0,stuck:0}; let t=0; for(;t<8 && !c.G.busted;t+=.1){ if(c.G.car) c.G.car.v=0; c.step(.1); } return c.G.busted?t:0; });
  check("the police arrest you if you sit still",bust>0,bust?bust.toFixed(1)+" s":"");
  await page.evaluate(async()=>{ for(let i=0;i<60 && __city.G.busted;i++){ await __city.load(3000); await new Promise(done=>setTimeout(done,150)); } __city.step(.5); });
  check("and let you go near a station",await page.evaluate(()=>__city.mode==="walk" && __city.stars===0));
  const ride=await page.evaluate(async()=>{
    const c=__city; c.crime(2.4); c.step(.3); const hot=c.stars; await c.down("R16",0); const cold=c.stars; let t=0; while(c.train.state!=="open" && t++<60) c.step(1); c.step(2); c.board(); const on=c.mode; t=0;
    const first=c.train.stop.id; while((c.train.stop.id===first || c.train.state!=="open") && t++<240) c.step(1); c.step(2); const next=c.train.stop.id; c.alight(); return {hot,cold,on,moved:next!==first,off:c.mode};
  });
  check("the subway shakes the police",ride.hot>0 && ride.cold===0,`${ride.hot} stars to ${ride.cold}`); check("rides a real train one stop",ride.on==="ride" && ride.moved && ride.off==="station"); await shot("platform"); await smooth("the platform");

  const look=await page.evaluate(()=>{ const c=__city, seen=[], from=c.minutes; c.step(10); const ran=c.minutes-from; for(let i=0;i<3;i++){ document.getElementById("timeBtn").click(); c.draw(); seen.push(document.getElementById("timeBtn").textContent); } return {ran,seen}; });
  check("the clock runs, and the time button skips day, sunset and night",Math.abs(look.ran-10)<.5 && ["8:00 PM","9:00 AM","5:38 PM"].every(t=>look.seen.includes(t)),look.seen.join(", "));
  const kept=await page.evaluate(()=>({cash:__city.G.cash,minutes:SaveGame.read().minutes}));

  const docked=await (await page.request.get(base+"index.html")).text();
  if(!/id="cityLink"/.test(docked)) console.log("SKIP  stairs between the ride and the city: open/dock.patch is not applied yet");
  else{
    await page.goto(base+"index.html?auto&role=hustler&stop=2"); await page.waitForFunction(()=>window.__game && __game.G.phase==="dwell",null,{timeout:180000});
    const aboard=await page.evaluate(()=>({cash:__game.S.cash,clock:document.getElementById("clock").textContent,minutes:JSON.parse(localStorage.getItem("astoria-ride:world-v1")).minutes}));
    check("street money and time come along on the train",kept.cash>5 && aboard.cash===kept.cash && aboard.minutes>=kept.minutes,`$${kept.cash} on the street, $${aboard.cash} aboard at ${aboard.clock}`);
    await page.evaluate(()=>{ __game.S.cash+=7; });
    await page.evaluate(()=>{ __game.G.dwell=90; __game.tp(5.25,-26.2,0); }); await page.waitForFunction(()=>__game.G.act?.id==="street",null,{timeout:60000}); await page.keyboard.down("e");
    await page.waitForURL(/city\.html\?stop=R04/,{timeout:60000}); check("the platform stairs lead to the street",true);
    await page.waitForFunction(()=>window.__city && __city.people>=2,null,{timeout:120000}); await page.evaluate(async()=>{ __city.hold(true); await __city.load(); }); await page.waitForFunction(()=>!document.getElementById("start").disabled,null,{timeout:60000}); await page.click("#start");
    await page.evaluate(async()=>{ for(let i=0;i<14;i++){ await __city.load(4000); await new Promise(done=>setTimeout(done,120)); } __city.step(1); }); check("and out at 30 Av",await page.evaluate(()=>__city.mode==="walk" && Math.hypot(__city.P.x-__city.STATIONS.R04.x,__city.P.z-__city.STATIONS.R04.z)<90)); await shot("30av");
    const back=await page.evaluate(()=>({cash:__city.G.cash,minutes:__city.minutes})); check("train money and time come back to the street",back.cash===kept.cash+7 && back.minutes>=aboard.minutes,`$${back.cash}`);
    // Someone who last played before the two saves became one.
    await page.goto(base+"manifest.webmanifest"); await page.evaluate(()=>{ localStorage.clear(); localStorage.setItem("astoria-ride:cash","240"); localStorage.setItem("astoria-ride-3d-v1",JSON.stringify({role:"hustler",stop:7,start:2,S:{health:62,cash:85,heat:2,rep:3,items:["package"],done:[8,9],late:1,jobs:2}})); });
    await page.goto(base+"index.html"); await page.waitForFunction(()=>window.__game?.G.phase==="menu",null,{timeout:180000}); const keep=await page.textContent("#contBtn"); await page.evaluate(()=>document.getElementById("contBtn").click());
    const moved=await page.evaluate(()=>({...__game.S,items:[...__game.S.items],stop:__game.G.stop,clock:document.getElementById("clock").textContent,again:JSON.parse(localStorage.getItem("astoria-ride:world-v1")).cash}));
    check("an old player keeps the ride and both wallets",moved.cash===325 && moved.again===325 && moved.stop===7 && moved.health===62 && moved.items[0]==="package",`${keep}, $${moved.cash}`);
  }
  check("no errors in the console",!errors.length,errors.slice(0,3).join(" | "));
  await browser.close(); console.log(failed?`${failed} FAILED`:"ALL PASSED"); process.exit(failed?1:0);
})().catch(error=>{ console.error("FAIL  "+error.message.slice(0,500)); process.exit(1); });
