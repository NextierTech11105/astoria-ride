"use strict";

const STORY={
  title:"The Global Circus",
  intro:"One shot to open the Global Circus on the Coney Island boardwalk. I need four sounds. Zero energy or five heat and I'm off the train.",
  energy:8, heat:5, cash:9, goal:4,
  // A stop without choices plays as a first-person beat between encounters.
  stops:{
    R03S:{
      title:"The suitcase drummer",
      text:"Luz is playing a beat on a hard-shell suitcase. She sees my recorder. “You got a budget, superstar?”",
      choices:[
        {label:"Split the credit",cash:-3,cut:"Clap",friend:"Luz",reply:"Luz saves my number under “PAYING CUSTOMER.” She has a gig in Times Square."},
        {label:"Start a clap battle",heat:2,cut:"Clap",cash:2,reply:"I get a clap, two bucks and a whole car chanting “QUIET CAR.” There is no quiet car."},
        {label:"Take the empty seat",energy:1,reply:"I close my eyes. I can still feel the beat in my shoes."}
      ]
    },
    R05S:{
      title:"A tower of pastry boxes",
      text:"Sol can't see over the boxes. The top one is sliding toward a very expensive-looking cello.",
      choices:[
        {label:"Catch it and help out",energy:-2,cash:5,friend:"Sol",reply:"Sol tips me and texts his cousin at 59 St in Brooklyn. Apparently I'm on the bread list."},
        {label:"Buy a guava roll",cash:-3,energy:3,reply:"I take the top box off his hands. Pastry flakes all over the sampler."},
        {label:"Yell “TIMBER!”",heat:1,reply:"The cellist makes the save. Nobody appreciates my contribution."}
      ]
    },
    R06S:{text:"A film crew boards with a fake tree. Someone gives it a seat before I can sit down."},
    R08S:{
      title:"One more take",
      text:"The sound guy needs a clean recording of the doors. His mic is picking up a parrot that keeps saying “stand clear.”",
      choices:[
        {label:"Trade recordings",energy:-1,cut:"Keys",reply:"I swap a clean chime for a perfect three-note parrot hook."},
        {label:"Do the parrot voice",cash:4,heat:2,reply:"Four dollars for voice acting. One real parrot with a serious grudge."},
        {label:"Let the crew work",heat:-1,reply:"I coil a cable out of the way. The crew makes room for me."}
      ]
    },
    R09S:{
      title:"Two trains. One gig.",
      text:"Across the platform, a DJ on the 7 offers me a paid set in Jackson Heights. Take it and my Coney Island run ends here.",
      choices:[
        {label:"Stay on the N",energy:1,reply:"I text back: “Save me a spot next Friday.” Manhattan, here I come."},
        {label:"Transfer to the 7",cash:20,transfer:true,reply:"I take the sure gig. By sundown I've got a crowd in Jackson Heights, but the N rolls on without me."}
      ]
    },
    R11S:{text:"Under the East River my phone loses signal. For a few seconds nobody in New York can ask me for anything."},
    R13S:{
      title:"The wrong black bag",
      text:"I'm holding a bag full of tap shoes. Somewhere in this car a dancer has my sampler.",
      choices:[
        {label:"Find the dancer",energy:-1,heat:-1,friend:"Jo",reply:"Jo spots me first. We swap bags and she promises me a favor at Atlantic."},
        {label:"Call out the mix-up",heat:1,reply:"The right bag comes back. So do six other identical black bags."}
      ]
    },
    R14S:{
      title:"The horn section",
      text:"A trumpeter offers me one note between rehearsals. “Soft costs five. Loud costs nothing.”",
      choices:[
        {label:"Pay for the soft note",cash:-5,cut:"Brass",reply:"That note hangs in the air like the last light in a diner."},
        {label:"Go loud",heat:2,cut:"Brass",reply:"I get my horn stab. Everyone else gets it, too."},
        {label:"Give my ears a break",energy:1,reply:"I put my headphones on without plugging them in. Perfect."}
      ]
    },
    R16S:{
      title:"Showtime",
      text:"A crowd wants a thirty-second remix. The emcee gives me the look that means the next move is mine.",
      choices:[
        {label:"Duet with Luz",requires:"Luz",cash:8,heat:-2,friend:"Duo",reply:"Luz takes the downbeat. I take the offbeat. The crowd takes our number."},
        {label:"Solo for tips",energy:-2,cash:6,heat:1,reply:"My solo makes six bucks. My left sneaker is now a percussion instrument."},
        {label:"Disappear into the crowd",heat:-2,reply:"I blend in with a tour group. For a minute I'm apparently from Lisbon."},
        {label:"Take the local booking",requires:"Local",cash:9,heat:-1,reply:"The Astoria favor turned into a paid set. My phone won't stop buzzing."}
      ]
    },
    R17S:{text:"Two garment bags and a mannequin get on at Herald Square. The mannequin has better headphones than I do."},
    R20S:{
      title:"Market day",
      text:"A cook offers a trade. Hold her herbs while she ties a shoelace, or buy the last hot dumplings.",
      choices:[
        {label:"Hold the herbs",energy:-1,cash:4,reply:"I smell like basil and I'm four dollars richer."},
        {label:"Split the dumplings",cash:-4,energy:3,heat:-1,reply:"Nobody stays mad at the person passing out dumplings."},
        {label:"Rest by the window",energy:1,reply:"I listen to the tunnel hum a low E."}
      ]
    },
    Q01S:{
      title:"Canal Street subwoofer",
      text:"A bass player tunes up as we approach the bridge. “Give me a reason to haul this thing all the way to the beach.”",
      choices:[
        {label:"Hire the bass player",cash:-6,cut:"Bass",friend:"Dee",reply:"Dee's in. The first bass note shakes a receipt out of the ceiling."},
        {label:"Carry the amp",energy:-2,cut:"Bass",reply:"The amp weighs as much as my apartment. The bass line is worth it."},
        {label:"Save my strength",energy:1,reply:"The train climbs into daylight. The whole city opens up on the Manhattan Bridge."}
      ]
    },
    R31S:{
      title:"The arena spillover",
      text:"A hundred sneakers are stomping in time on the platform. I have one shot at that kick drum.",
      choices:[
        {label:"Ask Jo to lead",requires:"Jo",cut:"Kick",heat:-1,reply:"Jo taps a count-in. A hundred shoes land together. My meters go bright red."},
        {label:"Conduct the crowd",cut:"Kick",energy:-1,heat:2,reply:"They nail the kick. The conductor asks which one of us is running this train."},
        {label:"Back away smiling",heat:-1,reply:"I concede the podium. The actual conductor seems relieved."}
      ]
    },
    R36S:{text:"Somebody rolls a birthday cake down the aisle on an office chair. The candles are battery powered."},
    R41S:{
      title:"Bread connection",
      text:"The bakery cart is on its last run. My stomach is doing a pretty convincing drum solo.",
      choices:[
        {label:"Use Sol's bread list",requires:"Sol",energy:4,heat:-1,reply:"There's a warm loaf with my name on it. Helping with those boxes paid twice."},
        {label:"Buy a sandwich",cash:-4,energy:3,reply:"Pepper and egg. I could get used to touring."},
        {label:"Help unload the cart",energy:-1,cash:5,reply:"One quick shift. I get five bucks and a very firm handshake."}
      ]
    },
    N02S:{text:"Sunlight hits the windows again. Out in the open cut, even the rattle of the train sounds different."},
    N03S:{
      title:"An offer on my phone",
      text:"A promoter offers cash for exclusive use of my newest sound. If I sell, I can't play it tonight.",
      choices:[
        {label:"Sell my latest cut",sell:true,cash:9,reply:"The money lands. There's a very noticeable hole in my set."},
        {label:"Keep the rights",heat:-1,reply:"I put the phone away. Nobody owns tonight but us."}
      ]
    },
    N04S:{
      title:"The overhead shuffle",
      text:"The D rattles across the tracks above us. A drummer with a ring of keys offers to play along.",
      choices:[
        {label:"Record the key ring",energy:-2,cut:"Hats",reply:"Instant hi-hats. Three keys and one tiny bottle opener."},
        {label:"Tip for a take",cash:-4,cut:"Hats",reply:"The last take is so clean I can hear the little car key click."},
        {label:"Sit this one out",energy:1,reply:"I stretch my legs and count the stops left."}
      ]
    },
    N05S:{text:"At 18 Av a chess match moves from one end of the bench to the other without losing a single pawn."},
    N07S:{
      title:"The boardwalk rumor",
      text:"A message goes around that I've got backstage passes. I do not have backstage passes.",
      choices:[
        {label:"Let Dee clear it up",requires:"Dee",heat:-3,energy:1,reply:"Dee calls the stage manager. Nobody argues with the bass player."},
        {label:"Explain it in person",heat:-2,energy:-1,reply:"Eight conversations later, the only thing I'm promising is music."},
        {label:"Lean into the hype",heat:2,cash:6,reply:"People buy my stickers. The stage manager would very much like a word."}
      ]
    },
    N08S:{text:"The car is half empty now. Every time a door opens I catch a little more salt in the air."},
    N09S:{
      title:"One last voice",
      text:"A whole softball team wants to sing my name. The coach says I get one take.",
      choices:[
        {label:"Buy the team ice pops",cash:-5,cut:"Crowd",reply:"They sing it in three-part harmony. I owe the coach a copy."},
        {label:"Lead the chant",energy:-1,heat:1,cut:"Crowd",reply:"They shout my name so loud the next car joins in."},
        {label:"Take a breath",energy:2,reply:"I need enough left in me to climb those last stairs."}
      ]
    },
    N10S:{
      title:"Last call before the ocean",
      text:"The stage manager texts. “One person on the poster. Who do I put down?”",
      choices:[
        {label:"Bring the whole crew",cash:-4,friend:"Crew",reply:"I pay for a bigger poster. Everyone who made a sound gets a line."},
        {label:"Go solo",reply:"I send my name. My thumbs are shaking. One stop left."}
      ]
    }
  }
};

function newRun(){
  return {energy:STORY.energy,cash:STORY.cash,heat:0,cuts:[],friends:new Set()};
}
function available(run,choice){
  return (!choice.requires || run.friends.has(choice.requires)) && (!choice.sell || run.cuts.length>0);
}
function decide(run,choice){
  if(!available(run,choice) || run.cash+(choice.cash||0)<0) throw new Error("Unavailable choice");
  run.cash+=choice.cash||0;
  run.energy=Math.max(0,Math.min(STORY.energy,run.energy+(choice.energy||0)));
  run.heat=Math.max(0,Math.min(STORY.heat,run.heat+(choice.heat||0)));
  if(choice.cut) run.cuts.push(choice.cut);
  if(choice.sell) run.cuts.pop();
  if(choice.friend) run.friends.add(choice.friend);
  if(choice.transfer) return {title:"Side gig · 7 train",text:choice.reply};
  if(!run.energy) return {title:"Out of steam",text:"I need a bench and a snack more than a stage. My run ends here. Save some energy next ride."};
  if(run.heat>=STORY.heat) return {title:"Too much heat",text:"Five complaints. The conductor asks me to step off. My gig goes to the guy with the parrot."};
  return null;
}
function finale(run){
  if(run.cuts.length<STORY.goal) return {title:"Survived · Sound check",text:"I made it to the ocean, but the stage manager needs four sounds. Tonight I get a seat in the crowd."};
  if(run.friends.has("Crew") && (run.friends.has("Duo") || run.friends.has("Dee"))){
    return {title:"Headliners · The Global Circus",text:"We turn a train car into a band. The crowd keeps singing after the lights go out. We just got booked for the summer."};
  }
  return {title:"Opening act · Coney Island",text:"I made the full run. The boardwalk speakers come alive with a track I built on the N. That's New York on the tape."};
}

function showRun(run,i,title,text){
  $("story").hidden=false;
  $("hero").textContent=player.name;
  $("count").textContent=`${i+1} / ${service.length}`;
  $("energy").textContent=`${run.energy}/${STORY.energy}`;
  $("cash").textContent=`$${run.cash}`;
  $("heat").textContent=`${run.heat}/${STORY.heat}`;
  $("tape").textContent=run.cuts.length;
  $("energy").classList.toggle("danger",run.energy<3);
  $("heat").classList.toggle("danger",run.heat>2);
  $("tape").classList.toggle("complete",run.cuts.length>=STORY.goal);
  $("headline").textContent=title;
  $("line").textContent=text;
  $("options").replaceChildren();
  $("story").scrollTop=0;
}
function askRider(run,i,beat){
  showRun(run,i,beat.title,beat.text);
  return new Promise(resolve=>{
    for(const c of beat.choices.filter(c=>available(run,c))){
      const button=document.createElement("button");
      const change=document.createElement("small");
      const cost=run.cash+(c.cash||0)<0;
      button.disabled=cost;
      button.textContent=c.label;
      if(c.transfer) button.className="transfer";
      const parts=[];
      if(c.cash) parts.push(`${c.cash>0?"+":"-"}$${Math.abs(c.cash)}`);
      if(c.energy) parts.push(`${c.energy>0?"+":""}${c.energy} energy`);
      if(c.heat) parts.push(`${c.heat>0?"+":""}${c.heat} heat`);
      if(c.cut) parts.push("+"+c.cut);
      if(c.sell) parts.push("-"+run.cuts.at(-1));
      if(c.transfer) parts.push("Leave N");
      if(c.friend) parts.push("Ally");
      change.textContent=cost?`Need $${-c.cash}`:c.offer||parts.join(" · ")||"No cost";
      button.append(change);
      button.onclick=()=>{ $("options").replaceChildren(); resolve(c); };
      $("options").append(button);
    }
  });
}
