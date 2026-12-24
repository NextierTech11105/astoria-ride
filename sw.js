// Keeps the game on the phone so it opens without a signal. The build stamp below is set when the site is published.
const BUILD="__BUILD__",CACHE="astoria-ride-"+BUILD;
const CORE=["./","index.html","manifest.webmanifest","icons/icon-192.png",
  "game/main.js","game/state.js","game/data.js","game/audio.js","game/world.js","game/gfx.js","game/car.js","game/people.js",
  "vendor/three/three.module.min.js","vendor/three/GLTFLoader.js","vendor/three/BufferGeometryUtils.js","vendor/three/SkeletonUtils.js",
  "assets/cast.json"];
self.addEventListener("install",e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(CACHE);
    await c.addAll(CORE.map(u=>new Request(u,{cache:"reload"})));
    // The riders and their moves are the big files: fetch them in the background, one failure never blocks the install.
    try{
      const cast=await (await fetch("assets/cast.json",{cache:"reload"})).json();
      const big=[...cast.people.map(n=>`assets/people/${n}.glb`),...cast.clips.map(n=>`assets/anim/${n}.glb`)];
      await Promise.all(big.map(u=>c.add(u).catch(()=>{})));
    }catch{}
    await self.skipWaiting();
  })());
});
self.addEventListener("activate",e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys()) if(k.startsWith("astoria-ride-")&&k!==CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch",e=>{
  const r=e.request;if(r.method!=="GET") return;
  const u=new URL(r.url);if(u.origin!==location.origin) return;
  if(u.pathname.endsWith("pulse.json")||u.pathname.endsWith("classic.html")||u.pathname.includes("/open/")||u.searchParams.has("fresh")) return;   // always from the network
  const page=r.mode==="navigate";
  if(page){
    if(!(u.pathname.endsWith("/")||u.pathname.endsWith("/index.html"))) return;   // only the game page is kept for offline
    // The page is answered from the same build as its scripts. A newer build installs behind it and the page reloads into it.
    e.respondWith(caches.open(CACHE).then(c=>c.match("index.html")).then(m=>m||fetch(r)).catch(()=>caches.match("index.html")));
    return;
  }
  e.respondWith(caches.match(r,{ignoreSearch:true}).then(m=>m||fetch(r).then(res=>{
    if(res.ok&&res.type==="basic"){const copy=res.clone();caches.open(CACHE).then(c=>c.put(r,copy));}
    return res;
  })));
});
