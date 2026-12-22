"use strict";
// MTA subway GTFS stations R01 through R09. Intermediate points follow the elevated curve.
const stops = ["Astoria–Ditmars Blvd", "Astoria Blvd", "30 Av", "Broadway", "36 Av",
  "39 Av–Dutch Kills", "Queensboro Plaza"];
const route = [
  [-73.912034,40.775036],[-73.917843,40.770258],[-73.919982,40.768421],
  [-73.920436,40.767996],[-73.920795,40.767617],[-73.921479,40.766779],
  [-73.925508,40.761820],[-73.929575,40.756804],[-73.932755,40.752882],
  [-73.933570,40.751879],[-73.933836,40.751602],[-73.934101,40.751406],
  [-73.934573,40.751108],[-73.934871,40.750874],[-73.935135,40.750639],
  [-73.936459,40.749415],[-73.936617,40.749309],[-73.936776,40.749233],
  [-73.936937,40.749185],[-73.937100,40.749166],[-73.937265,40.749176],
  [-73.937431,40.749215],[-73.937599,40.749282],[-73.937683,40.749327],
  [-73.938177,40.749637],[-73.938674,40.749907],[-73.939174,40.750134],
  [-73.940202,40.750582]
];
const rad = Math.PI / 180;
const distances = [0];
function heading(a,b) {
  return Math.atan2((b[0]-a[0])*84350,(b[1]-a[1])*111100)/rad;
}
function offset(p,angle,m) {
  return [p[0]+Math.sin(angle*rad)*m/84350,p[1]+Math.cos(angle*rad)*m/111100];
}
for(let i=1;i<route.length;i++){
  const a=route[i-1], b=route[i];
  distances.push(distances[i-1]+Math.hypot((b[0]-a[0])*84350,(b[1]-a[1])*111100));
}
const platforms=[0,1,5,6,7,8,route.length-1].map(i=>distances[i]);
function point(d){
  let i=1;
  while(i<route.length-1 && distances[i]<d) i++;
  const a=route[i-1], b=route[i];
  const t=(d-distances[i-1])/(distances[i]-distances[i-1]);
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}
const bearing=d=>heading(point(d-22),point(d+22));
const $=id=>document.getElementById(id);
const ride=$("ride"), sign=$("sign");
let distance=0, view="Left", map;
sign.textContent=stops[0];

function camera(){
  const aerial=view==="Aerial";
  const angle=bearing(distance)+({Left:-90,Right:90,Interior:-90,Front:0,Aerial:0})[view];
  const pitch=aerial?54:81, altitude=aerial?135:13.5;
  // Mapbox's center is the ground target, not the passenger's position.
  const center=offset(point(distance),angle,altitude*Math.tan(pitch*rad));
  const zoom=Math.log2(40075017*Math.cos(center[1]*rad)*innerHeight*1.5*Math.cos(pitch*rad)/(512*altitude));
  return {center,zoom,bearing:angle,pitch};
}
function draw(){
  if(!map) return;
  map.jumpTo(camera());
  const train=map.getSource("cars");
  if(train && view==="Aerial"){
    const cars=[];
    for(let i=0;i<8;i++) box(cars,distance-i*18-8.7,distance-i*18+8.7,0,3,10,13.6,"#d8dcdf");
    train.setData({type:"FeatureCollection",features:cars});
  }
}
for(const name of ["Front","Left","Right","Interior","Aerial"]){
  const button=document.createElement("button");
  button.textContent=name;
  button.setAttribute("aria-pressed",String(view===name));
  button.onclick=()=>{
    document.querySelector('nav [aria-pressed="true"]').setAttribute("aria-pressed","false");
    button.setAttribute("aria-pressed","true");
    document.body.dataset.view=view=name;
    if(map?.getLayer("cars")) map.setLayoutProperty("cars","visibility",view==="Aerial"?"visible":"none");
    draw();
  };
  document.querySelector("nav").append(button);
}
function box(features,start,end,side,width,base,top,color){
  const corner=(d,s)=>offset(point(d),bearing(d)+90,side+s*width/2);
  const ring=[corner(start,-1),corner(end,-1),corner(end,1),corner(start,1)];
  ring.push(ring[0]);
  features.push({type:"Feature",properties:{base,top,color},geometry:{type:"Polygon",coordinates:[ring]}});
}
function scenery(){
  const features=[];
  for(let d=-150;d<platforms.at(-1)+160;d+=12){
    box(features,d,d+12,-3,10,8.8,9.6,"#40484a");
    for(const side of [-6.75,-5.25,-.75,.75]) box(features,d,d+12,side,.16,9.6,10,"#e6e0d2");
    if((d+150)%36===0) box(features,d,d+1,-3,1.6,0,8.8,"#344a48");
  }
  for(const d of platforms){
    box(features,d-78,d+78,-3,2.8,9.6,11,"#bcb8ae");
    box(features,d-78,d+78,-1.8,.38,11,11.06,"#ffbf0a");
    for(let x=-66;x<=66;x+=12) box(features,d+x,d+x+.32,-3,.32,11,15,"#254346");
  }
  for(const id of ["tracks","cars"]){
    map.addSource(id,{type:"geojson",maxzoom:20,tolerance:0,data:{type:"FeatureCollection",features:id==="cars"?[]:features}});
    map.addLayer({id,source:id,type:"fill-extrusion",layout:{visibility:id==="cars"&&view!=="Aerial"?"none":"visible"},
      paint:{"fill-extrusion-color":["get","color"],"fill-extrusion-base":["get","base"],"fill-extrusion-height":["get","top"]}});
  }
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function travel(i){
  const start=platforms[i-1], length=platforms[i]-start;
  return new Promise(resolve=>{
    const begin=performance.now();
    function frame(now){
      const t=Math.min(1,Math.max(0,(now-begin)/(length*22+3000)));
      distance=start+length*(.5-.5*Math.cos(Math.PI*t));
      const arriving=distance>start+length/2;
      const delta=distance-(arriving?platforms[i]:start);
      sign.hidden=Math.abs(delta)>6;
      sign.textContent=stops[arriving?i:i-1];
      sign.style.transform=`translateX(${delta*14}vw)`;
      draw();
      if(t<1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}
async function depart(){
  ride.hidden=true;
  for(let i=1;i<stops.length;i++){
    $("phase").textContent="Doors closing";
    document.body.classList.add("closed");
    await wait(1500);
    $("phase").textContent="Next stop · Southbound";
    $("station").textContent=stops[i];
    await travel(i);
    document.body.classList.remove("closed");
    $("phase").textContent="Now at";
    if(i<stops.length-1) await wait(3200);
  }
  $("phase").textContent="Transfer available";
  ride.className="transfer";
  ride.textContent="TRANSFER TO THE 7";
  ride.hidden=false;
  ride.onclick=()=>{
    ride.hidden=true;
    const badge=document.querySelector("header b");
    badge.textContent="7";
    badge.style.cssText="background:#8626a9;color:white";
    $("phase").textContent="7 platform · End of preview";
  };
}
ride.disabled=true;
try{
  mapboxgl.accessToken="__MAPBOX_PUBLIC_TOKEN__";
  map=new mapboxgl.Map({container:"map",style:"mapbox://styles/mapbox/satellite-streets-v12",
    interactive:false,maxPitch:85,antialias:true,...camera()});
  map.on("error",()=>{$("error").textContent="Map data unavailable. Check your connection and reload.";});
  map.on("load",()=>{
    for(const layer of map.getStyle().layers){
      if(layer.type==="symbol") map.setLayoutProperty(layer.id,"visibility","none");
    }
    map.setFog({color:"#dde6ec","high-color":"#88b9e7","space-color":"#90bfea","star-intensity":0});
    map.addLayer({id:"buildings",type:"fill-extrusion",source:"composite","source-layer":"building",
      filter:["==","extrude","true"],paint:{"fill-extrusion-height":["get","height"],
        "fill-extrusion-base":["get","min_height"],"fill-extrusion-color":["interpolate",["linear"],["get","height"],0,"#d9c6ae",16,"#b48169",42,"#a0b3be"]}});
    scenery();
    draw();
    ride.onclick=depart;
    ride.disabled=false;
  });
  window.addEventListener("resize",draw);
}catch(err){
  $("error").textContent="Mapbox could not start. Enable WebGL and reload.";
  throw err;
}
