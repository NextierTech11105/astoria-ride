"use strict";

// Only reviewed topic tags and outbound links for Instagram. No login, scraped media or captions.
const reviewed=[
  {kind:"social",source:"We Heart Astoria · Instagram",topic:"market",date:"2026-12-18",
    url:"https://www.instagram.com/weheartastoria/reel/DhGw-OMSb0u/"},
  {kind:"social",source:"MTA Alerts · unofficial Bluesky",topic:"transit",date:"2026-12-21T13:59:01Z",
    url:"https://bsky.app/profile/mtaalerts.bsky.social/post/3n56p3cbz6s2z"}
];
const neighborhood={
  market:["Market day","A vintage seller boards with a crate of seven-inch records. One has my initials on it."],
  music:["Show night","A pop-up band is heading for a tiny stage. Their opener just canceled."],
  food:["Café crowd","A café crew is passing a tip jar to keep a neighborhood stage open. They need a beat."],
  build:["Changing skyline","A crew in work boots taps out the rhythm of a construction site. A filmmaker wants the sound."],
  park:["Park crew","A cleanup crew has a sack of bottles that sounds like a wind chime. They need a soundtrack."],
  transit:["Platform jam","The platform crowd turns a long wait into an impromptu dance floor. A circle opens up."]
};
const archive={source:"iLoveAstoria · winter archive",date:"2015-01-18",url:"https://www.instagram.com/iloveastoria/p/yBIDdSOJsB/"};
const localWire={news:null,social:null,weather:null};
function fresh(date,hours){
  const age=Date.now()-Date.parse(date);
  return age>=0 && age<hours*3600000;
}
function sourceLink(item,label){
  const address=new URL(item.url);
  if(address.protocol!=="https:" || !["www.instagram.com","bsky.app","mastodon.social","qns.com","givemeastoria.com","api.weather.gov"].includes(address.hostname)) throw new Error("Unknown Astoria wire source");
  const link=document.createElement("a");
  link.href=item.url;
  link.target="_blank";
  link.rel="noopener noreferrer";
  link.textContent=`${label} · ${item.date.slice(0,10)}`;
  $("sources").append(link);
}
function applyWire(data){
  const rows=[...data.items,...reviewed]
    .filter(row=>neighborhood[row.topic] && fresh(row.date,row.kind==="social"?168:336))
    .sort((a,b)=>Date.parse(b.date)-Date.parse(a.date));
  const weather=data.weather && fresh(data.weather.date,4)?data.weather:null;
  localWire.news=rows.find(row=>row.kind==="news")||null;
  const posts=rows.filter(row=>row.kind==="social");
  localWire.social=posts.length?posts[city.deals%posts.length]:null;
  localWire.weather=weather;
  document.body.dataset.weather=weather?.condition||"";
  const conditions=weather?[weather.condition,weather.fahrenheit===null?"":weather.fahrenheit+"°F"].join(" "):"";
  $("wire").textContent=conditions?`Astoria wire · ${conditions}`:"Astoria wire";
  $("checked").textContent=data.checked?`Checked ${new Date(data.checked).toLocaleString()} · ${data.unavailable.length?`Unavailable: ${data.unavailable.join(", ")}`:"Feeds checked"}`:"Feed offline · reviewed links only";
  $("sources").replaceChildren();
  if(weather) sourceLink(weather,`NWS LaGuardia · ${conditions}`);
  const seen=new Set();
  for(const item of rows){
    if(seen.has(item.url)) continue;
    seen.add(item.url);
    sourceLink(item,`${item.source} · ${neighborhood[item.topic][0]}`);
  }
  sourceLink(archive,archive.source);
  if(loaded) setLook();
}
async function readWire(){
  try{
    const response=await fetch("pulse.json",{cache:"no-store"});
    if(!response.ok) throw new Error(`Astoria wire HTTP ${response.status}`);
    const data=await response.json();
    if(!Array.isArray(data.items) || !fresh(data.checked,6)) throw new Error("Missing or stale Astoria wire");
    applyWire(data);
  }catch(error){
    console.warn("Astoria wire unavailable",error);
    applyWire({items:[]});
  }
}
function localBeat(id,beat,wire){
  if(id==="R03S" && wire.news){
    const intro={food:"The car smells like coffee.",build:"The jackhammers outside have a rhythm.",music:"Everyone's carrying a guitar.",market:"Shopping bags crowd the aisle.",transit:"The platform is packed.",park:"A park crew boards with muddy boots."};
    return {...beat,text:`${intro[wire.news.topic]} ${beat.text}`};
  }
  if(id==="R06S" && (wire.social || wire.news)){
    const [title,text]=neighborhood[(wire.social||wire.news).topic];
    return {title:`Astoria wire · ${title}`,text,choices:[
      {label:"Lend them a beat",energy:-1,friend:"Local",reply:"They put me on the neighborhood bill. A Times Square booker wants to talk."},
      {label:"Take a quick tip",cash:3,reply:"Three bucks buys me a little breathing room. I keep my name off the bill."}
    ]};
  }
  if(id==="R08S" && classic) return {...beat,text:"An old Astoria winter photo is taped to a film case. A parrot is ruining the crew's recording of the train doors."};
  return beat;
}
