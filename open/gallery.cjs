"use strict";
// Takes a picture tour of the game and builds a gallery page from it. Needs `npm i playwright` somewhere node can find it, and Chrome.
//   node open/gallery.cjs                 tours this folder; saves to Pictures/SubQUEST gallery in your home folder and opens it
//   node open/gallery.cjs <address>       tours a published site
//   --to=<folder>   save somewhere else        --window   show the browser while it works        --quiet   don't open the page
//   --page          rebuild the page from the pictures already in the folder
const {chromium}=require("playwright"), http=require("node:http"), fs=require("node:fs"), path=require("node:path"), os=require("node:os"), {spawn}=require("node:child_process");
const args=process.argv.slice(2), site=args.find(a=>/^https?:/.test(a)), windowed=args.includes("--window");
const out=path.resolve((args.find(a=>a.startsWith("--to="))||"").slice(5) || path.join(os.homedir(),"Pictures","SubQUEST gallery"));
const TYPES={".html":"text/html",".js":"text/javascript",".json":"application/json",".webmanifest":"application/manifest+json",".glb":"model/gltf-binary",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg"};
const serve=()=>new Promise(done=>{
  const root=path.join(__dirname,"..")+path.sep, server=http.createServer((ask,reply)=>{
    const file=path.join(root,decodeURIComponent(new URL(ask.url,"http://here").pathname));
    fs.readFile(file.startsWith(root)?file:"",(error,data)=>{ reply.writeHead(error?404:200,{"content-type":TYPES[path.extname(file)]||"application/octet-stream"}); reply.end(data); });
  });
  server.listen(0,"127.0.0.1",()=>done(`http://localhost:${server.address().port}/`));
});
const pictures=[], skipped=[];

// ---------- Steps that run inside the game page ----------
const inPage={
  // Runs the game forward while loading whatever map the new spot needs.
  settle:async seconds=>{ for(let i=0;i<12;i++){ await __city.load(4000); await new Promise(done=>setTimeout(done,120)); if(__city.mode!=="air") break; } __city.step(seconds); await __city.load(8000); },
  // Walks on until no tree or pole stands between the camera and the player.
  clearView:()=>{
    const c=__city;
    for(let tries=0;tries<6;tries++){
      const fx=Math.sin(c.P.a), fz=-Math.cos(c.P.a); let blocked=false;
      for(const cell of world.cells.values()) for(const p of cell.prop) if(p.kind==="tree" || p.kind==="lamp" || p.kind==="signal"){ const dx=p.x-c.P.x, dz=p.z-c.P.z, ahead=dx*fx+dz*fz, side=Math.abs(dz*fx-dx*fz); if(ahead>-7.5 && ahead<3 && side<1.7) blocked=true; }
      if(!blocked) return tries; c.press("w"); c.step(1.3); c.press("w",false);
    }
    return 6;
  },
  // Follows the street for a while.
  drive:seconds=>{
    const c=__city;
    for(let i=0;i<seconds*30 && c.G.car && c.mode==="drive";i++){
      const k=c.G.car, r=c.road(k.x+Math.sin(k.a)*12,k.z-Math.cos(k.a)*12); for(const key of ["w","a","d"]) c.press(key,false);
      if(r){ let turn=(Math.atan2(r.x-k.x,-(r.z-k.z))-k.a)%(Math.PI*2); if(turn>Math.PI) turn-=Math.PI*2; if(turn<-Math.PI) turn+=Math.PI*2; if(turn>.05) c.press("d"); if(turn<-.05) c.press("a"); }
      if(k.v<15) c.press("w"); c.step(1/30);
    }
    for(const key of ["w","a","d"]) c.press(key,false);
  },
  takeCar:()=>{ const c=__city, p=c.nearestCar(), r=c.road(p.x,p.z), side=-Math.sign((r.x-p.x)*Math.cos(p.angle)+(r.z-p.z)*Math.sin(p.angle))||1; c.place(p.x+Math.cos(p.angle)*side*1.8,p.z+Math.sin(p.angle)*side*1.8); c.take(); return c.G.car?.type; },
  // Stops the car with stars up, and waits until a cruiser is close.
  cornered:()=>{ const c=__city; c.crime(2.6); let near=1e9; for(let t=0;t<40;t+=.1){ if(c.G.car) c.G.car.v=0; c.step(.1); near=Math.min(1e9,...c.G.cops.map(k=>Math.hypot(k.x-c.P.x,k.z-c.P.z))); if(c.G.busted || near<11) break; }
    const k=c.G.cops.slice().sort((a,b)=>Math.hypot(a.x-c.P.x,a.z-c.P.z)-Math.hypot(b.x-c.P.x,b.z-c.P.z))[0];
    if(k && c.G.car && !c.G.busted){ cam.lookYaw=Math.atan2(k.x-c.G.car.x,-(k.z-c.G.car.z))-c.G.car.a; cam.idle=0; c.G.car.v=0; c.step(.3); }
    return [c.stars,c.G.cops.length,Math.round(near),c.G.busted]; },
  busted:()=>{ const c=__city; for(let t=0;t<10 && !c.G.busted;t+=.1){ if(c.G.car) c.G.car.v=0; c.step(.1); } return c.G.busted; },
  released:async()=>{ for(let i=0;i<160 && __city.G.busted;i++){ await __city.load(3000); await new Promise(done=>setTimeout(done,150)); } __city.step(1); await __city.load(6000); },
  // Down to a platform, and waits for the doors.
  platform:async(id,pick)=>{ const c=__city; c.G.heat=0; if(c.G.car) c.G.car.v=0; await c.down(id,pick); let t=0; while(c.train.state!=="open" && t++<90) c.step(1); c.step(1.5); await c.load(6000); return c.train.track.r; },
  view:name=>{ for(let i=0;i<3 && document.getElementById("viewBtn").textContent!==name;i++) document.getElementById("viewBtn").click(); },
  // The service at a station whose track climbs highest in the next 3 km: over a bridge if there is one.
  highest:id=>{ let best=[0,-99]; servicesAt(id).forEach((s,i)=>{ const at=s.track.st.find(([stop])=>stop===id)[1]; let top=-99; for(let d=0;d<3000;d+=60){ const along=at+d*s.dir; if(along<0 || along>s.track.length) break; top=Math.max(top,spot(s.track,along)[1]); } if(top>best[1]) best=[i,top]; }); return best; },
  // Rides until the train is high above the ground.
  climb:()=>{ const c=__city; c.board(); let t=0, top=-99; while(t++<420){ c.step(1); const y=c.train.at(0).y; top=Math.max(top,y); if(y>24) break; } return top; },
  upstairs:async()=>{ const c=__city; c.up(); for(let i=0;i<40 && c.mode!=="walk";i++){ await c.load(3000); await new Promise(done=>setTimeout(done,150)); } c.step(1.5); await c.load(6000); return c.mode; }
};
const call=(page,name,...values)=>page.evaluate(`(${inPage[name].toString()})(...${JSON.stringify(values)})`);

async function tour(browser,base,phone){
  const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1280,height:720},deviceScaleFactor:phone?2:1,hasTouch:phone,isMobile:phone,serviceWorkers:"block"}), page=await context.newPage();
  const snap=async(file,title,tags,note="")=>{
    await page.evaluate(()=>{ document.getElementById("toast").classList.remove("on"); if(window.__city) __city.draw(); });
    await page.screenshot({path:path.join(out,file),type:"jpeg",quality:90}); pictures.push({file,title,tags,note,phone}); console.log("  picture  "+title);
  };
  const scene=async(name,run)=>{ try{ await run(); }catch(error){ skipped.push(name); console.log("  skipped  "+name+": "+String(error.message||error).split("\n")[0].slice(0,140)); } };
  const tap=id=>page.evaluate(i=>document.getElementById(i).click(),id);

  await page.goto(base+"city.html?at=Times%20Square"); await page.waitForFunction(()=>window.__city && __city.people>=2,null,{timeout:120000});
  await page.evaluate(async()=>{ __city.hold(true); await __city.load(); }); await page.waitForFunction(()=>!document.getElementById("start").disabled,null,{timeout:60000});
  if(!phone) await scene("the start screen",()=>snap("01-start.jpg","Pick a place and drop in",["sky"]));
  await page.click("#start"); await page.waitForTimeout(500); await call(page,"settle",6);
  await page.evaluate(()=>{ __city.press("w"); __city.step(2.5); __city.press("w",false); }); await call(page,"clearView");
  await scene("the street",()=>snap(phone?"20-phone-street.jpg":"02-street.jpg","On the street at sunset",["foot"]));
  if(!phone){
    await scene("day",async()=>{ await tap("timeBtn"); await tap("timeBtn"); await snap("03-day.jpg","The same block by day",["foot"]); });
  }
  let car="";
  await scene("driving",async()=>{ car=await call(page,"takeCar"); if(!car) throw new Error("no car to take"); await call(page,"drive",9); await call(page,"settle",0); await snap(phone?"21-phone-drive.jpg":"04-drive.jpg","Any car is yours to take",["car"],car); });
  if(!phone){
    await scene("night",async()=>{ await tap("timeBtn"); await tap("timeBtn"); await call(page,"drive",4); await snap("05-night.jpg","The city at night",["car"]); });
    // The BUSTED sign shows for two seconds. Hold it until the picture is taken, however slow the machine.
    await page.evaluate(()=>{ window.realTimeout=window.setTimeout; window.setTimeout=(run,wait,...rest)=>wait===2100?(window.heldSign=run,0):window.realTimeout(run,wait,...rest); });
    await scene("the police",async()=>{
      const [stars,cruisers,metres,already]=await call(page,"cornered"); if(!cruisers) throw new Error("no cruiser came"); if(already) throw new Error("the arrest came first");
      console.log(`  (${cruisers} cruisers, nearest ${metres} m)`); await snap("06-police.jpg","The police close in",["heat"],stars+" stars");
    });
    await scene("an arrest",async()=>{
      if(!await call(page,"busted")) throw new Error("no arrest");
      await snap("07-busted.jpg","Sit still and you are busted",["heat"]);
      if(!await page.evaluate(()=>document.getElementById("big").classList.contains("on"))){ pictures.pop(); fs.rmSync(path.join(out,"07-busted.jpg"),{force:true}); throw new Error("the sign had gone before the picture"); }
    });
    await page.evaluate(()=>{ window.setTimeout=window.realTimeout; const go=window.heldSign; window.heldSign=null; if(go) go(); }); await call(page,"released");
    await scene("a job",async()=>{ await tap("timeBtn"); await page.evaluate(()=>{ __city.G.tried=0; __city.job(); __city.step(.3); }); await snap("08-job.jpg","Take a job, beat the clock, get paid",["foot"]); });
  }
  await scene("a platform",async()=>{ const line=await call(page,"platform","R16",0); await snap(phone?"22-phone-platform.jpg":"09-platform.jpg","Down the stairs, the police lose you",["rail"],line+" train at Times Sq-42 St"); });
  if(!phone){
    await scene("inside the train",async()=>{ await page.evaluate(()=>__city.board()); await call(page,"view","Inside"); await page.evaluate(()=>__city.step(3)); await snap("10-inside.jpg","Ride it like a passenger",["rail"]); });
    await scene("the cab",async()=>{ await call(page,"view","Cab"); await page.evaluate(()=>{ let t=0; while(__city.train.v<8 && t++<60) __city.step(1); __city.step(2); }); await snap("11-cab.jpg","Or from the front window",["rail"]); });
    await scene("a bridge",async()=>{ const [pick,top]=await call(page,"highest","Q01"); if(top<20) throw new Error("no high track from Canal St"); await call(page,"platform","Q01",pick); await call(page,"view","Chase"); const high=await call(page,"climb"); if(high<20) throw new Error("the train stayed low"); await page.evaluate(async()=>{ await __city.load(20000); __city.step(1); }); await snap("12-bridge.jpg","Over the river on the real line",["rail"]); });
    await scene("an elevated station",async()=>{ await tap("timeBtn"); await call(page,"platform","R04",0); await snap("13-elevated.jpg","30 Av, up on the el",["rail"]); });
    await scene("the stairs down to the street",async()=>{ if(await call(page,"upstairs")!=="walk") throw new Error("still on the platform"); await snap("14-under-the-el.jpg","Back out under the tracks",["foot"]); });
    await scene("the station board",async()=>{ await page.evaluate(()=>openBoard(kiosks.get("R04"))); await snap("15-board.jpg","Every station lists its trains",["menu"]); await page.evaluate(()=>document.getElementById("board").close()); });
    await scene("the map",async()=>{ await page.evaluate(()=>openAtlas()); await page.waitForTimeout(300); await snap("16-map.jpg","The whole system, and any address",["menu"]); await page.evaluate(()=>document.getElementById("atlas").close()); });
    // The first-person ride, when this copy has it.
    await scene("the N train ride",async()=>{
      const reply=await page.request.get(base+"index.html"); if(!reply.ok() || !/game\/main\.js/.test(await reply.text())) throw new Error("not on this copy");
      await page.goto(base+"index.html"); await page.waitForFunction(()=>window.__game,null,{timeout:180000}); await page.waitForTimeout(2500);
      await page.screenshot({path:path.join(out,"17-ride-menu.jpg"),type:"jpeg",quality:90}); pictures.push({file:"17-ride-menu.jpg",title:"The N train ride: pick your rider",tags:["ride"],note:"",phone:false}); console.log("  picture  The N train ride: pick your rider");
      await page.goto(base+"index.html?auto&role=hustler&stop=2"); await page.waitForFunction(()=>window.__game && __game.G.phase==="dwell",null,{timeout:180000}); await page.waitForTimeout(2500);
      await page.screenshot({path:path.join(out,"18-ride-first-person.jpg"),type:"jpeg",quality:90}); pictures.push({file:"18-ride-first-person.jpg",title:"First person, inside the N",tags:["ride"],note:"",phone:false}); console.log("  picture  First person, inside the N");
    });
  }
  await context.close();
}

// ---------- The page ----------
const TAGS={sky:["From the air","#00add0","#000"],foot:["On foot","#00933c","#fff"],car:["Driving","#ff6319","#000"],heat:["Police","#ee352e","#fff"],rail:["Subway","#fccc0a","#000"],menu:["Map and menus","#996633","#fff"],ride:["N train ride","#6cbe45","#000"],phone:["Phone","#0039a6","#fff"]};
const safe=text=>String(text).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
function write(base){
  const when=new Date().toLocaleString("en-US",{dateStyle:"long",timeStyle:"short"});
  // GALLERY_NOTE says so when the pictures are not of the real map.
  const note=process.env.GALLERY_NOTE||"", from=site?"the published game":"this computer's copy of the game, on live map data";
  const tag=t=>`<b style="background:${TAGS[t][1]};color:${TAGS[t][2]}">${TAGS[t][0]}</b>`;
  const wide=pictures.filter(p=>!p.phone), tall=pictures.filter(p=>p.phone);
  const stop=p=>`<figure class="stop"><figcaption><span>${safe(p.title)}${p.note?`<small>${safe(p.note)}</small>`:""}</span><span class="tags">${p.tags.map(tag).join("")}</span></figcaption><button><img src="${p.file}" alt="${safe(p.title)}" loading="lazy"></button></figure>`;
  const phones=tall.length?`<figure class="stop"><figcaption><span>The same game on a phone</span><span class="tags">${tag("phone")}</span></figcaption><div class="trio">${tall.map(p=>`<button><img src="${p.file}" alt="${safe(p.title)} on a phone" loading="lazy"></button>`).join("")}</div></figure>`:"";
  const page=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SubQUEST pictures</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#1b1d21;color:#fff;font:400 18px/1.45 "Helvetica Neue",Helvetica,Arial,sans-serif}
header{background:#000;padding:0 max(24px,calc(50vw - 590px)) 30px}
header::before{content:"";display:block;height:6px;background:#fff;margin:0 0 26px;position:relative;top:14px}
h1{font-size:clamp(44px,8vw,92px);line-height:.95;font-weight:700;letter-spacing:-.03em;margin:0 0 14px}
header p{margin:0;font-size:20px;max-width:60ch}
header .note{margin-top:14px;padding:10px 14px;background:#fccc0a;color:#000;font-weight:700;display:inline-block}
main{max-width:1180px;margin:0 auto;padding:44px 24px 20px 78px;position:relative}
main::before{content:"";position:absolute;left:36px;top:0;bottom:0;width:8px;background:#fccc0a}
.stop{margin:0 0 54px;position:relative}
.stop::before{content:"";position:absolute;left:-55px;top:8px;width:18px;height:18px;border-radius:50%;background:#fff;border:5px solid #000}
figcaption{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;justify-content:space-between;background:#000;border-top:4px solid #fff;padding:12px 16px 13px;font-size:24px;font-weight:700;letter-spacing:-.01em}
figcaption small{font-size:16px;font-weight:400;margin-left:14px}
.tags{display:flex;gap:8px}
.tags b{font-size:15px;font-weight:700;padding:4px 12px;border-radius:99px;white-space:nowrap}
button{display:block;width:100%;padding:0;border:0;background:#000;cursor:zoom-in}
button:focus-visible{outline:4px solid #fccc0a;outline-offset:3px}
img{display:block;width:100%;height:auto}
.trio{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;background:#000;padding:14px}
footer{max-width:1180px;margin:0 auto;padding:6px 24px 60px 78px;font-size:16px}
dialog{border:0;padding:0;background:#000;color:#fff;max-width:100vw;max-height:100vh;width:100vw;height:100vh}
dialog::backdrop{background:#000}
dialog img{width:100vw;height:calc(100vh - 58px);object-fit:contain}
dialog p{margin:0;height:58px;display:flex;align-items:center;justify-content:space-between;padding:0 20px;font-size:18px;font-weight:700}
dialog p button{width:auto;background:#fff;color:#000;font:700 16px "Helvetica Neue",Helvetica,Arial,sans-serif;padding:8px 16px;border-radius:99px;cursor:pointer}
@media (max-width:640px){main{padding-left:54px}main::before{left:20px}.stop::before{left:-47px}footer{padding-left:54px}figcaption{font-size:19px}}
</style>
<header><h1>SubQUEST pictures</h1><p>${pictures.length} pictures from the game as it plays today. Select one to fill the screen, then use the arrow keys.</p>${note?`<p class="note">${safe(note)}</p>`:""}</header>
<main>${wide.map(stop).join("")}${phones}</main>
<footer>Taken ${safe(when)} from ${safe(from)}, by <code>node open/gallery.cjs</code>.${skipped.length?" Not captured this time: "+safe(skipped.join(", "))+".":""}</footer>
<dialog id="big"><img alt=""><p><span></span><button>Close</button></p></dialog>
<script>
const big=document.getElementById("big"), shots=[...document.querySelectorAll("main img")]; let at=0;
const show=i=>{ at=(i+shots.length)%shots.length; big.querySelector("img").src=shots[at].src; big.querySelector("span").textContent=(at+1)+" of "+shots.length+"   "+shots[at].alt; };
shots.forEach((img,i)=>img.parentElement.onclick=()=>{ show(i); big.showModal(); });
big.querySelector("button").onclick=()=>big.close();
big.querySelector("img").onclick=()=>show(at+1);
addEventListener("keydown",e=>{ if(!big.open) return; if(e.key==="ArrowRight") show(at+1); if(e.key==="ArrowLeft") show(at-1); });
</script></html>`;
  fs.writeFileSync(path.join(out,"index.html"),page);
}

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  if(args.includes("--page")){ const last=JSON.parse(fs.readFileSync(path.join(out,"pictures.json"),"utf8")); pictures.push(...last.pictures); skipped.push(...last.skipped); write(""); console.log("Page rebuilt: "+path.join(out,"index.html")); process.exit(0); }
  const base=(site||await serve()).replace(/\/?$/,"/"); console.log("Touring "+base);
  const options={headless:!windowed,args:["--ignore-gpu-blocklist",...(process.env.SOFT_GPU?["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]:[])]};
  const browser=process.env.CHROME?await chromium.launch({...options,executablePath:process.env.CHROME}):await chromium.launch({...options,channel:"chrome"}).catch(()=>chromium.launch(options));
  await tour(browser,base,false); await tour(browser,base,true); await browser.close();
  if(!pictures.length){ console.error("No pictures were taken."); process.exit(1); }
  fs.writeFileSync(path.join(out,"pictures.json"),JSON.stringify({pictures,skipped},null,1));
  write(base); const page=path.join(out,"index.html");
  console.log(`${pictures.length} pictures${skipped.length?", "+skipped.length+" skipped":""}. Gallery: ${page}`);
  if(!args.includes("--quiet")) try{ spawn(process.platform==="win32"?"cmd":process.platform==="darwin"?"open":"xdg-open",process.platform==="win32"?["/c","start","",page]:[page],{detached:true,stdio:"ignore"}).on("error",()=>{}).unref(); }catch(error){ /* the path is printed above */ }
  process.exit(0);
})().catch(error=>{ console.error("Stopped: "+String(error.message||error).slice(0,400)); process.exit(1); });
