// The N line, Astoria to Coney Island: stops, real distances, the real crime picture, roles, missions, ad slots.

// kind: el = elevated, sub = underground, cut = open cut below street level.
export const STOPS=[
  {id:"R01S",name:"Astoria–Ditmars Blvd",kind:"el",hood:"Ditmars, Astoria",fact:"Last stop of the Astoria Line, which opened in 1917."},
  {id:"R03S",name:"Astoria Blvd",kind:"el",hood:"Astoria",fact:"The platform sits over the Grand Central Parkway by the RFK Bridge approach."},
  {id:"R04S",name:"30 Av",kind:"el",hood:"Astoria",fact:"30th Avenue is one of Astoria's main food streets."},
  {id:"R05S",name:"Broadway",kind:"el",hood:"Astoria",fact:"Walk west on Broadway and you reach Socrates Sculpture Park on the river."},
  {id:"R06S",name:"36 Av",kind:"el",hood:"Astoria",fact:"Kaufman Astoria Studios and the Museum of the Moving Image are a few blocks east."},
  {id:"R08S",name:"39 Av–Dutch Kills",kind:"el",hood:"Dutch Kills",fact:"Dutch Kills is named for a branch of Newtown Creek."},
  {id:"R09S",name:"Queensboro Plaza",kind:"el",hood:"Long Island City",fact:"Two levels. The N and the 7 meet here across the platform."},
  {id:"R11S",name:"Lexington Av/59 St",kind:"sub",hood:"Midtown East",fact:"The train just crossed under the East River in the 60th Street Tunnel."},
  {id:"R13S",name:"5 Av/59 St",kind:"sub",hood:"Midtown",fact:"Upstairs: the southeast corner of Central Park."},
  {id:"R14S",name:"57 St–7 Av",kind:"sub",hood:"Midtown",fact:"Carnegie Hall is on the corner upstairs."},
  {id:"R15S",name:"49 St",kind:"sub",hood:"Theater District",fact:"The walls here are bright red-orange glazed brick from a 1970s rebuild."},
  {id:"R16S",name:"Times Sq–42 St",kind:"sub",hood:"Times Square",fact:"The busiest station complex in the system."},
  {id:"R17S",name:"34 St–Herald Sq",kind:"sub",hood:"Herald Square",fact:"Macy's flagship store is upstairs."},
  {id:"R20S",name:"14 St–Union Sq",kind:"sub",hood:"Union Square",fact:"The Greenmarket sets up in the park upstairs four days a week."},
  {id:"Q01S",name:"Canal St",kind:"sub",hood:"Chinatown",fact:"From here the N climbs onto the Manhattan Bridge."},
  {id:"R31S",name:"Atlantic Av–Barclays Ctr",kind:"sub",hood:"Downtown Brooklyn",fact:"Brooklyn's biggest transfer hub, under the arena."},
  {id:"R36S",name:"36 St",kind:"sub",hood:"Sunset Park",fact:"Green-Wood Cemetery covers the hill above Fourth Avenue."},
  {id:"R41S",name:"59 St",kind:"sub",hood:"Sunset Park",fact:"The N leaves Fourth Avenue here for the Sea Beach Line."},
  {id:"N02S",name:"8 Av",kind:"cut",hood:"Sunset Park",fact:"Brooklyn's Chinatown runs along 8th Avenue."},
  {id:"N03S",name:"Fort Hamilton Pkwy",kind:"cut",hood:"Borough Park",fact:"The Sea Beach Line runs in an open cut below the street."},
  {id:"N04S",name:"New Utrecht Av",kind:"cut",hood:"Bensonhurst",fact:"The D train crosses overhead at 62 St."},
  {id:"N05S",name:"18 Av",kind:"cut",hood:"Bensonhurst",fact:"18th Avenue is also signed Cristoforo Colombo Boulevard."},
  {id:"N06S",name:"20 Av",kind:"cut",hood:"Bensonhurst",fact:"This line opened as a subway in 1915."},
  {id:"N07S",name:"Bay Pkwy",kind:"cut",hood:"Bensonhurst",fact:"Bay Parkway runs down to the water at Bensonhurst Park."},
  {id:"N08S",name:"Kings Hwy",kind:"cut",hood:"Gravesend",fact:"Kings Highway is one of the oldest roads in Brooklyn."},
  {id:"N09S",name:"Avenue U",kind:"cut",hood:"Gravesend",fact:"Gravesend was founded in the 1640s by Lady Deborah Moody."},
  {id:"N10S",name:"86 St",kind:"cut",hood:"Gravesend",fact:"Last stop before the yard and the ocean."},
  {id:"D43S",name:"Coney Island–Stillwell Av",kind:"el",hood:"Coney Island",fact:"Eight tracks under a solar roof. The boardwalk is two blocks away."}
];
// Real track distance between stops, meters (MTA GTFS shape).
export const DIST=[722,495,647,654,512,869,2651,577,791,605,625,577,1553,2223,4458,3805,1951,1306,675,1064,690,581,699,886,724,533,1742];

// NYPD complaints on subway property within 230 m of each stop: [theft, assault, robbery, harassment].
export const CRIME=[[3,0,0,1],[0,0,0,0],[2,3,0,5],[0,0,0,0],[5,3,1,1],[0,4,0,0],[9,9,0,3],[6,19,3,9],[1,0,0,1],[8,14,3,7],[20,5,0,2],[37,59,5,20],[21,25,2,12],[19,59,3,31],[21,17,2,7],[9,35,3,11],[10,14,1,2],[21,8,5,4],[0,0,0,0],[0,1,0,1],[1,7,2,1],[1,4,0,0],[0,2,1,0],[2,4,0,0],[1,1,0,1],[0,1,0,3],[0,0,3,0],[29,20,4,8]];
export const CRIME_NOTE="NYPD complaints on subway property within 230 m of this stop, reported Jan 1 to Sep 30, 2026. Big hubs count every line in the complex. Source: NYC Open Data, NYPD Complaint Data Current (5uac-w243), read Dec 24, 2026.";
export const danger=i=>{const c=CRIME[i];return Math.max(.06,Math.min(1,(c[0]+c[1]+2*c[2]+.5*c[3])/90));};
export const crowd=i=>[.3,.35,.45,.5,.5,.5,.65,.8,.8,.85,.9,1,.95,.9,.8,.7,.55,.5,.4,.35,.35,.3,.3,.25,.22,.2,.18,.15][i];

export function hopSegs(i,D){
  const E=1e5;
  if(i<=5) return [["el",-E,E]];
  if(i===6) return [["el",-E,.4*D],["tunnel",.4*D,E]];
  if(i===14) return [["tunnel",-E,.2*D],["bridge",.2*D,.72*D],["tunnel",.72*D,E]];
  if(i<=16) return [["tunnel",-E,E]];
  if(i===17) return [["tunnel",-E,.45*D],["cut",.45*D,E]];
  if(i<=25) return [["cut",-E,E]];
  return [["cut",-E,.5*D],["el",.5*D,E]];
}

// Ad slots. "open:true" marks a placeholder a sponsor can take: change head, sub and colors here.
export const ADS=[
  {head:"YOUR AD HERE",sub:"Car card · every rider on the N sees it",bg:"#fccc0a",fg:"#111",open:true},
  {head:"Keep your phone in a front pocket.",sub:"Rider tip",bg:"#0f2d4a",fg:"#fff"},
  {head:"AD SPACE OPEN",sub:"28 stops, Astoria to Coney Island",bg:"#b3261e",fg:"#fff",open:true},
  {head:"Eyes up between stops.",sub:"Most pockets get picked while you scroll.",bg:"#14321f",fg:"#e9f5e1"},
  {head:"Sol's Bakery · 30 Av",sub:"Guava rolls until they're gone.",bg:"#f3e6c8",fg:"#3a2412"},
  {head:"YOUR BRAND HERE",sub:"Platform posters and car cards",bg:"#22252b",fg:"#fccc0a",open:true},
  {head:"The Global Circus",sub:"Coney Island boardwalk. Tonight.",bg:"#5b2a86",fg:"#ffe9a8"},
  {head:"If it feels wrong, change cars.",sub:"Rider tip",bg:"#e6e2d6",fg:"#111"},
  {head:"YOUR AD HERE",sub:"Platform poster",bg:"#fccc0a",fg:"#111",open:true},
  {head:"Luz. Suitcase drums. Times Sq.",sub:"Fridays after six",bg:"#1d2433",fg:"#ffd27a"},
  {head:"AD SPACE OPEN",sub:"This wall, every stop",bg:"#f1efe8",fg:"#b3261e",open:true}
];

export const ROLES={
  commuter:{name:"Rae",title:"The Commuter",stat:"KARMA",cash:15,
    pitch:"Just trying to get to work.",
    intro:"Night shift on the Coney Island boardwalk. Fifteen dollars, a phone, 28 stops. Get there with your wallet, your health and whatever the boss hands you.",
    tips:["Don't stare at a rider who is shouting. Keep your distance.","If someone stands too close behind you, turn and look at them.","Feels wrong? Walk through the end door to the next car."]},
  hustler:{name:"Dex",title:"The Hustler",stat:"REP",cash:5,
    pitch:"The train is your office.",
    intro:"You owe Lou $200 by Stillwell Av. Run his errands, work the platforms, lift a wallet when nobody is looking. Five heat and the ride is over.",
    tips:["Stand behind a standing rider and hold E to lift a wallet.","If another rider is facing you, they will see it.","Heat brings a plainclothes cop onto your car."]},
  cop:{name:"Ortiz",title:"The Cop",stat:"TRUST",cash:20,
    pitch:"Ride the line and keep it quiet.",
    intro:"Transit Bureau, plainclothes, one tour from Astoria to Coney Island. Stop what you actually see. Grab the wrong rider and the complaints add up.",
    tips:["A pickpocket stands too close to one rider and keeps looking around.","Press E on a rider only when you have seen the act.","Walk up to a shouting rider. Running at him starts a fight."]}
};

// Platform spots a mission can use.
export const SPOTS={bench:[4.75,-5.3],mid:[4.2,2.4],far:[4.7,21.6],kiosk:[4.25,14.2],stairs:[4.9,-21.5]};

// type: talk (walk up, press E), choice (pick an answer), catch (reach the runner before the stairs), buy (newsstand).
export const MISSIONS=[
  // ---- commuter ----
  {role:"commuter",stop:2,type:"talk",who:"Sol",spot:"bench",title:"The pastry box",
    text:"Ma: Sol has Tía's pastry box on the 30 Av platform. Grab it for me?",
    line:"Sol: “For your aunt. It leans, so carry it flat.”",gives:"pastry box",out:{rep:1}},
  {role:"commuter",stop:6,type:"talk",who:"Dee",spot:"mid",title:"Hand-off at the Plaza",needs:"pastry box",
    text:"Ma: Your cousin Dee is waiting at Queensboro Plaza for the box.",
    line:"Dee: “Tía is going to cry. Here, for the ride.”",out:{cash:12,rep:1},
    miss:"Dee: “No box? Tía is going to cry for a different reason.”",missOut:{rep:-1}},
  {role:"commuter",stop:9,type:"choice",who:"A visitor",spot:"mid",title:"Which way?",
    text:"Someone at 57 St–7 Av looks lost.",ask:"“Excuse me. Which way to Carnegie Hall?”",
    options:[{label:"“Up these stairs. It's on this corner.”",out:{cash:5,rep:1},line:"She tips you five dollars and thanks you in two languages."},
      {label:"“Stay on to Times Square.”",out:{rep:-1},line:"She rides the wrong way. Carnegie Hall was right upstairs."}]},
  {role:"commuter",stop:11,type:"talk",who:"Kim",spot:"far",title:"The cash float",
    text:"Boss: Kim has tonight's cash float at Times Sq. Bring it to Coney Island. Do not lose it.",
    line:"Kim: “Count it later. Zip your bag.”",gives:"cash float",out:{}},
  {role:"commuter",stop:13,type:"choice",who:"A kid",spot:"bench",title:"Dead phone",
    text:"A kid on the Union Sq platform keeps looking at you.",ask:"“My phone died. Can I call my mom on yours?”",
    options:[{label:"Hand him the phone",out:{rep:1},flag:"tip",line:"He calls, says he's fine, hands it back. “Watch the one who stands too close.”"},
      {label:"“Sorry, no.”",out:{},line:"He nods and asks the next person."}]},
  {role:"commuter",stop:15,type:"buy",who:"The newsstand",spot:"kiosk",title:"Coffee",cost:3,
    text:"The newsstand at Atlantic Av has hot coffee. Three dollars.",line:"Hot, sweet and too strong. You feel like a person again.",out:{health:25}},
  {role:"commuter",stop:17,type:"choice",who:"A man in a long coat",spot:"mid",title:"Sealed box",
    text:"A man at 59 St opens his coat as you pass.",ask:"“New phone. Sealed box. Twenty dollars.”",
    options:[{label:"Buy it ($20)",cost:20,out:{rep:-1},line:"Inside the box: a bar of soap wrapped in tape."},
      {label:"“No thanks.”",out:{rep:1},line:"“Your loss.” He is already looking past you."}]},
  {role:"commuter",stop:23,type:"catch",who:"The man who dropped it",title:"Dropped wallet",speed:1.7,
    text:"A wallet falls out of a man's pocket as he hurries off at Bay Pkwy. Catch him before the stairs.",
    line:"“You ran for me? Here. Get a hot dog on the boardwalk.”",out:{cash:10,rep:2},miss:"He is up the stairs and gone. You leave the wallet with the booth."},
  // ---- hustler ----
  {role:"hustler",stop:1,type:"talk",who:"Nico",spot:"mid",title:"Lou's package",
    text:"Lou: Nico has a package at Astoria Blvd. It goes to Canal St. Do not open it.",
    line:"Nico: “Canal. Guy named Vic. Don't be late.”",gives:"package",out:{}},
  {role:"hustler",stop:3,type:"catch",who:"The mark",title:"Fat wallet",speed:1.5,
    text:"Lou: A guy with a fat wallet gets off at Broadway. Lift it before he reaches the stairs.",
    line:"You bump him, say sorry, and walk away forty dollars heavier.",out:{cash:40,heat:1},miss:"He's up the stairs. Forty dollars walks away."},
  {role:"hustler",stop:7,type:"choice",who:"A tourist",spot:"mid",title:"Day pass",
    text:"A tourist at Lexington Av is asking everyone for help.",ask:"“Is this the train to the Statue of Liberty?”",
    options:[{label:"Sell him a “day pass” ($20)",out:{cash:20,heat:1,rep:-1},line:"He pays for a card with nothing on it. Somebody saw."},
      {label:"“You want the R or W to Whitehall Street.”",out:{rep:1},line:"He shakes your hand like you saved his trip."}]},
  {role:"hustler",stop:11,type:"choice",who:"A card crew",spot:"far",title:"Three-card monte",
    text:"A card crew at Times Sq needs a shill.",ask:"“One minute. You win twice, you walk. Thirty dollars.”",
    options:[{label:"Play the shill",out:{cash:30,heat:1},line:"You win twice, loudly. A crowd forms. So does a cop."},
      {label:"Keep walking",out:{},line:"You don't need the heat."}]},
  {role:"hustler",stop:14,type:"talk",who:"Vic",spot:"stairs",title:"Canal St drop",needs:"package",
    text:"Lou: Vic is by the stairs at Canal St. Hand him the package.",
    line:"Vic weighs it in one hand and pays without a word.",out:{cash:80,rep:1},
    miss:"Vic: “Lou said a package.” He walks.",missOut:{rep:-2}},
  {role:"hustler",stop:16,type:"choice",who:"Two guys",spot:"mid",title:"Their platform",
    text:"Two guys are waiting for you at 36 St.",ask:"“This platform is ours. Twenty to work it.”",
    options:[{label:"Pay the twenty",cost:20,out:{},line:"They step aside. Cheap, this time."},
      {label:"Refuse",out:{health:-25,rep:1},line:"You leave with a split lip and your twenty."}]},
  {role:"hustler",stop:21,type:"talk",who:"The bench",spot:"bench",title:"Under the bench",prop:true,verb:"Check under the bench",
    text:"Lou: There's an envelope taped under the bench at 18 Av. It's yours.",
    line:"Thirty-five dollars and a note: “Don't be short.”",out:{cash:35}},
  // ---- cop ----
  {role:"cop",stop:2,type:"catch",who:"Grey hoodie",title:"Grand larceny",speed:2.0,
    text:"Radio: Grand larceny suspect getting off at 30 Av. Stop him before the stairs.",
    line:"“Police. Stop.” He does. A patrol car takes it from here.",out:{rep:2},miss:"He is gone up the stairs. Radio it in."},
  {role:"cop",stop:6,type:"choice",who:"A small boy",spot:"bench",title:"Alone on the platform",
    text:"A child is alone by the bench at Queensboro Plaza.",ask:"“I can't find my dad.”",
    options:[{label:"Stay with him and radio it in",out:{rep:2},line:"His father comes running down the platform two minutes later."},
      {label:"“Wait right there.”",out:{rep:-2,heat:1},line:"You get back on. A rider films the boy crying."}]},
  {role:"cop",stop:9,type:"choice",who:"A sleeping man",spot:"bench",title:"Shoes off",
    text:"A man is asleep across the bench at 57 St–7 Av.",ask:"He doesn't hear you walk up.",
    options:[{label:"Wake him gently. Ask if he's OK.",out:{rep:1},line:"Double shift. He thanks you for asking."},
      {label:"Write him a summons",out:{rep:-1,heat:1},line:"He pays with money he doesn't have. A rider films it."}]},
  {role:"cop",stop:11,type:"catch",who:"Phone snatcher",title:"Snatch and run",speed:2.5,
    text:"Radio: Phone snatch on the Times Sq platform. He's running for the stairs.",
    line:"You catch his sleeve at the stairs. The phone goes back to its owner.",out:{rep:2},miss:"He beats you to the stairs."},
  {role:"cop",stop:13,type:"choice",who:"Two riders",spot:"mid",title:"Spilled coffee",
    text:"Two riders are shouting at each other at Union Sq.",ask:"Coffee on a white shirt. Both of them are yelling.",
    options:[{label:"Step between them and talk it down",out:{rep:2},line:"One apology and a napkin. They both get on the train."},
      {label:"Cuff the loud one",out:{rep:-1,heat:1},line:"Wrong one. The other man threw the cup."}]},
  {role:"cop",stop:15,type:"talk",who:"The bag",spot:"far",title:"Unattended bag",prop:true,verb:"Check the bag",
    text:"Radio: Unattended bag near the far end at Atlantic Av. Check it.",
    line:"Gym clothes and a library book. The owner comes running back for it.",out:{rep:1}},
  {role:"cop",stop:24,type:"catch",who:"The pickpocket",title:"Working the stairs",speed:2.2,
    text:"Radio: A pickpocket is working the stairs at Kings Hwy. Blue jacket.",
    line:"Three wallets in his coat. None of them his.",out:{rep:2},miss:"Lost him in the stairwell."}
];

export function ending(role,S){
  if(role==="commuter"){
    if(S.items.has("cash float")) return ["Clocked in · Coney Island","You hand over the float with four minutes to spare. The boardwalk lights come on. Twenty-eight stops, and you kept everything that mattered."];
    return ["Made it · no float","You rode the whole line, but the cash float never made it. The boss takes it out of this week. Next ride, watch your pockets between stops."];
  }
  if(role==="hustler"){
    if(S.cash>=200) return ["Paid up · Stillwell Av","Lou counts it twice and nods. You're square. The train is still your office tomorrow."];
    return ["Short · Stillwell Av",`You made the run $${200-S.cash} short. Lou gives you until Friday. Ride it again.`];
  }
  if(S.rep>=8) return ["Good tour","A quiet debrief at Stillwell Av. You stopped what you saw and left everyone else alone. That is the whole job."];
  return ["Tour over","You rode the line end to end. The sergeant wanted more from it. There is always tomorrow's tour."];
}
export function gameOver(role,why,stop){
  if(why==="health") return ["Off the train",`You come to on a bench at ${stop} with an EMT asking what day it is. The ride ends here.`];
  if(role==="hustler") return ["Busted",`Two plainclothes cops walk you off at ${stop}. Lou will hear about it.`];
  if(role==="cop") return ["Pulled off the line",`Five complaints in one tour. The sergeant meets you at ${stop}.`];
  return ["Asked to leave",`Too much trouble for one ride. The conductor puts you off at ${stop}.`];
}
