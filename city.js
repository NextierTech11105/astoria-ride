"use strict";

const HOUR_MS=60000;
function newCity(now=Date.now()){
  return {tick:Math.floor(now/HOUR_MS),hours:0,trust:0,purse:4,deals:0,shows:0};
}
function hourAt(hours){return (17+hours)%24;}
function rush(hour){return (hour>=7 && hour<10) || (hour>=16 && hour<20);}
function advanceCity(city,now=Date.now()){
  const tick=Math.floor(now/HOUR_MS);
  if(tick<=city.tick) return false;
  city.hours+=tick-city.tick;
  // Mika starts a fresh shift at 06:00. The last 24 ticks contain every shift
  // that could still affect today's purse, even after months away.
  for(let h=city.hours-Math.min(24,tick-city.tick)+1;h<=city.hours;h++){
    const hour=hourAt(h);
    if(hour===6) city.purse=2;
    else if(rush(hour)) city.purse=Math.min(9,city.purse+1);
    else if(hour%3===0) city.purse=Math.max(0,city.purse-1);
  }
  city.tick=tick;
  return true;
}

const MEETUPS={
  R04S:"Mika plays buckets at 30 Av. We've each got a tip jar. Pool the tips or pocket them?",
  R15S:"Mika's back with the theater crowd. Two jars again. This time we know each other's habits.",
  N06S:"Last set with Mika before the beach. The crowd wants a duet. Can we trust each other?"
};

// A repeated prisoner's dilemma. Lock Mika's move and both payoffs when the
// doors open, before the player acts. A clock change cannot move the goalposts.
function tipGame(city,id){
  const bonus=rush(hourAt(city.hours))?1:0;
  const shares=city.trust>=2 || (city.trust>=0 && city.purse>=3);
  const joint=3+bonus, solo=5+bonus;
  const clue=city.trust<0?"Mika's wary of me.":city.purse<3?"Mika's short on rent.":"Mika nods at my recorder.";
  return {
    title:`Two tip jars · Round ${city.deals+1}`,
    text:`${MEETUPS[id]} ${clue}`,
    choices:[
      {label:"Share mine",offer:`$0 or $${joint} · +trust`,trust:1,
        cash:shares?joint:0,partner:shares?joint:solo,
        reply:shares?`We both shared. We each made $${joint}. Mika wants to do this again.`:
          `Mika kept both takes. I got $0. I might get that trust back next time.`},
      {label:"Pocket mine",offer:`$1 or $${solo} · -trust`,trust:-2,
        cash:shares?solo:1,partner:shares?0:1,
        reply:shares?`Mika shared. I walked away with $${solo}. Mika walked away remembering my name.`:
          "We both held back. One dollar each, and the crowd walked away."}
    ]
  };
}
function encounter(city,id){
  if(MEETUPS[id]) return tipGame(city,id);
  const beat=STORY.stops[id];
  if(id==="R05S" && rush(hourAt(city.hours))){
    return {...beat,text:beat.text+" Rush hour doubles the tip.",
      choices:beat.choices.map(c=>c.friend==="Sol"?{...c,cash:c.cash*2}:c)};
  }
  if(id==="N07S" && city.trust>=2){
    return {...beat,choices:[
      {label:"Let Mika vouch for me",heat:-3,reply:"Mika remembers how I split the jar. One message and the rumor is dead."},
      ...beat.choices
    ]};
  }
  return beat;
}
function ripple(city,choice){
  if(choice.partner!==undefined){
    city.purse=Math.min(9,city.purse+choice.partner);
    city.deals++;
  }
  const change=choice.trust ?? (choice.friend?1:choice.heat>0?-1:0);
  city.trust=Math.max(-4,Math.min(4,city.trust+change));
  return change;
}
