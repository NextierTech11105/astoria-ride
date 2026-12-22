"use strict";

const saveKey="astoria-ride:city-v1";
const city=newCity();
const player={name:"Rae",skin:2,style:0,hair:0,jacket:0,phones:0,glasses:0};
const looks={
  skin:["#ffdfbc","#f3bb8d","#e69b6b","#c07b53","#905335","#573321","#a68add"],
  hair:["#19202c","#50352e","#934428","#e6b558","#dad8ce","#c65295","#348ab5"],
  jacket:["#12888f","#ef5b45","#f2b83c","#4f5fbf","#ec5c94","#41434b","#f0e5cc"],
  phones:["#ffd453","#6dfbe4","#fb7195","#faf8ee","#273346"]
};
const styles=[
  ["M10 62Q7 47 18 43C3 15 22 5 32 5s28 8 16 38q13 3 12 19Z","M16 19Q26 4 41 12l8 13-19-6-9 9-4 8Z"],
  ["M14 32Q8 6 32 6T50 32Z","M18 22l2-12 9-4 13 2 4 14-14-4Z"],
  ["M11 31Q3 23 11 16Q10 5 23 6Q32-3 41 5Q55 2 55 16Q64 24 54 32L46 38H16Z","M16 16Q25 5 46 15L48 28Q41 24 36 18Q28 25 16 27Z"],
  ["M12 56L15 21Q32-8 49 20L54 56H42V28H22V56Z","M17 21Q32 0 47 21L48 40H44L42 19L36 28V17L24 25V21L18 39Z"],
  ["M20 11Q15-1 33 1Q47 0 44 10Q55 15 46 33H16Q10 14 20 11Z","M14 21Q26 3 46 15L46 26L32 18L17 27Z"],
  ["",""]
];
let canSave=true, night=false;
function storageWarning(error){
  canSave=false;
  console.warn("City storage unavailable",error);
  $("privacy").textContent="Storage unavailable. Changes last for this visit only.";
}
function loadCity(){
  try{
    const data=localStorage.getItem(saveKey);
    if(!data) return;
    const saved=JSON.parse(data);
    for(const key of Object.keys(city)){
      if(!Number.isSafeInteger(saved.city[key])) throw new Error("Invalid city data");
    }
    const p=saved.player;
    if(typeof p.name!=="string" || !p.name.trim() || p.name.length>16) throw new Error("Invalid nickname");
    for(const key of Object.keys(player)){
      if(key==="name") continue;
      const count=key==="style"?styles.length:key==="glasses"?2:looks[key].length;
      if(!Number.isInteger(p[key]) || p[key]<0 || p[key]>=count) throw new Error("Invalid appearance");
    }
    for(const key of Object.keys(city)) city[key]=saved.city[key];
    for(const key of Object.keys(player)) player[key]=p[key];
  }catch(error){
    storageWarning(error);
  }
}
function saveCity(){
  if(!canSave) return;
  try{
    localStorage.setItem(saveKey,JSON.stringify({player,city}));
  }catch(error){
    storageWarning(error);
  }
}
function updateCity(){
  if(advanceCity(city)) saveCity();
  const hour=hourAt(city.hours), dark=hour>=20 || hour<6;
  const shift=rush(hour)?"Rush":dark?"Night":"Day";
  $("clock").textContent=canSave?`${hour}:00 · ${shift}`:"Session only";
  $("reputation").textContent=`Day ${Math.floor(city.hours/24)+1} · ${hour}:00 · ${shift} · Trust ${city.trust>0?"+":""}${city.trust}`;
  $("history").textContent=`${city.deals} tip deals · ${city.shows} shows · Trust ${city.trust}`;
  if(dark!==night){
    night=dark;
    document.body.classList.toggle("night",night);
    setLook();
  }
}
function paintAvatar(p){
  for(const [key,colors] of Object.entries(looks)){
    document.documentElement.style.setProperty("--"+key,colors[p[key]]);
  }
  $("backHair").setAttribute("d",styles[p.style][0]);
  $("frontHair").setAttribute("d",styles[p.style][1]);
  $("shades").style.display=p.glasses?"":"none";
}
function initRider(){
  loadCity();
  const form=$("edit"), dialog=$("creator");
  const fields=[...form.querySelectorAll("select")];
  function draft(){
    const p={name:$("nickname").value.trim()};
    for(const field of fields) p[field.name]=field.selectedIndex;
    return p;
  }
  function refresh(){
    paintAvatar(player);
    $("alias").textContent=player.name;
    $("hero").textContent=player.name;
    updateCity();
  }
  $("avatar").onclick=()=>{
    $("nickname").value=player.name;
    for(const field of fields) field.selectedIndex=player[field.name];
    dialog.showModal();
  };
  form.oninput=()=>paintAvatar(draft());
  $("shuffle").onclick=()=>{
    for(const field of fields) field.selectedIndex=Math.floor(Math.random()*field.options.length);
    paintAvatar(draft());
  };
  $("cancel").onclick=()=>dialog.close();
  dialog.onclose=refresh;
  form.onsubmit=event=>{
    event.preventDefault();
    const next=draft();
    if(!next.name){
      $("nickname").setCustomValidity("Choose a nickname.");
      $("nickname").reportValidity();
      return;
    }
    Object.assign(player,next);
    saveCity();
    dialog.close();
  };
  $("nickname").oninput=()=>$("nickname").setCustomValidity("");
  refresh();
  saveCity();
  setInterval(updateCity,10000);
  document.addEventListener("visibilitychange",updateCity);
}
