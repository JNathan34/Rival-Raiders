export const legacyPortraits={raider:'Raider',wave:'Wave',fox:'Fox',lighthouse:'Lighthouse',sun:'Sun',star:'Star'};

export const raiderCrew={
 rook:{name:'Rifleman',role:'Infantry'},
 bram:{name:'Bram',role:'Tank Driver'},
 knox:{name:'Minigunner',role:'Heavy infantry'},
 nyx:{name:'Sniper',role:'Long-range specialist'},
 sage:{name:'Medic',role:'Field support'},
 valka:{name:'Brute',role:'Melee fighter'},
 pip:{name:'Pip',role:'Combat Engineer'},
 talon:{name:'Talon',role:'Scout'},
 kestrel:{name:'Kestrel',role:'Landing Craft Captain'},
 flint:{name:'Flint',role:'Gunboat Commander'},
 mara:{name:'Mara',role:'Fleet Admiral'},
 cove:{name:'Cove',role:'Combat Diver'}
};

export const raiderCompanions={
 skipper:{name:'Skipper',role:'Salvage Otter'},
 riff:{name:'Riff',role:'Courier Macaw'},
 ink:{name:'Ink',role:'Treasure Octopus'},
 clamp:{name:'Clamp',role:'Guard Crab'}
};

export const raiderPortraits={...raiderCrew,...raiderCompanions};
export const raiderAvatarPresets=new Set([...Object.keys(raiderPortraits),...Object.keys(legacyPortraits)]);

export const troopBalanceRevision=2;
// Kept for saved squads and raids that departed before the rebalance.
const previousLandingTroops={
 infantry:{...raiderCrew.rook,character:'rook',artwork:'Rifleman',unlock:1,space:1,gold:30,health:140,damage:30,interval:1,description:'A versatile infantry soldier who takes up one deck space.'},
 gunner:{...raiderCrew.knox,character:'knox',artwork:'Minigunner',unlock:2,space:4,gold:100,health:1000,damage:26,interval:.2,description:'Carries a rotary blaster and enough armour to hold the line.'},
 rocketeer:{name:'Rocketeer',role:'Bazooka specialist',artwork:'Bazooka',unlock:4,space:2,gold:145,health:50,damage:80,interval:2,description:'Carries a shoulder launcher for long-range support.'},
 grenadier:{name:'Grenadier',role:'Demolition support',artwork:'Grenadier',unlock:6,space:6,gold:185,health:450,damage:100,interval:2,description:'Tosses grenades that also damage structures near the target.'},
 valka:{...raiderCrew.valka,character:'valka',artwork:'Brute',unlock:7,space:3,gold:240,health:400,damage:160,interval:1,healOnHit:40,description:'Closes in with a battle hammer and recovers health with each hit.'},
 medic:{...raiderCrew.sage,character:'sage',artwork:'Medic',unlock:8,space:5,gold:210,health:500,damage:0,healing:20,interval:.6,description:'Heals wounded troops from behind the front line.'},
 nyx:{...raiderCrew.nyx,character:'nyx',artwork:'Sniper',unlock:21,space:8,gold:160,health:250,damage:1100,interval:2.2,description:'Delivers powerful precision shots from long range.'}
};

// Level-one damage and healing are rates per second. Ranges and speeds use
// reference tiles so the raid engine can scale them to its smaller field.
export const landingTroops={
 infantry:{...previousLandingTroops.infantry,gold:20,speed:2.2,pace:'Moderate',range:4.7,reach:'Medium'},
 gunner:{...previousLandingTroops.gunner,gold:300,speed:2.3,pace:'Moderate',range:3.3,reach:'Short'},
 rocketeer:{...previousLandingTroops.rocketeer,gold:220,speed:1.8,pace:'Slow',range:7.2,reach:'Long'},
 grenadier:{...previousLandingTroops.grenadier,gold:8000,speed:2.5,pace:'Moderate',range:11.3,reach:'Very long'},
 valka:{...previousLandingTroops.valka,gold:800,speed:3.2,pace:'Fast',range:.9,reach:'Melee'},
 medic:{...previousLandingTroops.medic,gold:5000,speed:2.7,pace:'Moderate',range:4,reach:'Short'},
 nyx:{...previousLandingTroops.nyx,gold:17000,speed:2,pace:'Moderate',range:12,reach:'Very long'}
};

// Versionless saves and departed raids still use the original deck sizes and damage per hit.
const legacyLandingTroops={
 infantry:{...previousLandingTroops.infantry,health:160,damage:28},
 gunner:{...previousLandingTroops.gunner,health:720,damage:43},
 rocketeer:{...previousLandingTroops.rocketeer,health:125,damage:110},
 grenadier:{...previousLandingTroops.grenadier,health:210,damage:76},
 valka:{...previousLandingTroops.valka,space:4,health:1050,damage:40},
 medic:{...previousLandingTroops.medic,health:205},
 nyx:{...previousLandingTroops.nyx,unlock:5,space:3,health:150,damage:118},
 talon:{unlock:4,space:1,gold:80,health:145,damage:38},
 engineer:{unlock:6,space:3,gold:180,health:230,damage:47},
 kestrel:{unlock:9,space:3,gold:260,health:440,damage:81},
 tank:{unlock:10,space:8,gold:750,health:1950,damage:145},
 cove:{unlock:12,space:4,gold:440,health:1050,damage:125},
 flint:{unlock:14,space:4,gold:610,health:980,damage:155},
 mara:{unlock:16,space:5,gold:840,health:1590,damage:186}
};
export const landingTroopRoster=(revision=troopBalanceRevision)=>{
 if(revision===0)return legacyLandingTroops;
 if(revision===1)return previousLandingTroops;
 return landingTroops;
};

export const landingCraftMaxLevel=25;
export const landingDeckCapacity=(level=1)=>level+4;
export const landingSquadCapacity=(type,level,revision=troopBalanceRevision)=>{
 const roster=landingTroopRoster(revision);
 return Object.hasOwn(roster,type)?Math.floor(landingDeckCapacity(level)/roster[type].space):0;
};

export const landingCraftLevel=(craft,legacyHeadquarters=1,revision=troopBalanceRevision)=>{
 if(Number.isInteger(craft?.l))return Math.max(1,Math.min(craft.l,landingCraftMaxLevel));
 const squad=craft?.squad;
 const roster=landingTroopRoster(revision);
 const troop=Object.hasOwn(roster,squad?.type)?roster[squad.type]:null;
 const spaces=troop&&Number.isSafeInteger(squad.count)?troop.space*squad.count:0;
 // Older saves had no craft levels. Preserve space already used by a paid squad.
 return Math.max(1,Math.min(spaces-4,legacyHeadquarters,landingCraftMaxLevel));
};

export const landingCraftUpgradeTarget=(craft,level)=>
 Number.isFinite(craft.buildEndsAt)&&craft.buildEndsAt>0&&level<landingCraftMaxLevel&&craft.upgradeTo===level+1
  ?craft.upgradeTo:0;

// Refit to levels 2–16: wood, stone, iron, minutes and experience.
export const gunboatUpgrades=[
 [180,0,0,2,1],[1240,0,0,30,7],[4500,0,0,105,13],[10000,0,0,180,17],
 [19800,0,0,225,19],[26400,4600,0,240,20],[40000,7900,0,300,22],[66000,14600,0,420,26],
 [105000,24900,6600,480,28],[166000,42000,13400,600,34],[228000,82000,23800,720,37],
 [350000,163000,43000,840,40],[490000,297000,84000,1080,46],
 [690000,600000,166000,1200,54],[1200000,910000,330000,1440,64]
];
export const gunboatMaxLevel=gunboatUpgrades.length+1;
export const gunboatEnergy=level=>10+2*level;
export const gunboatModelTier=level=>level>=9?3:level>=5?2:1;
export const gunboatUpgradeTarget=(boat,progress)=>
 Number.isFinite(boat?.buildEndsAt)&&boat.buildEndsAt>0&&boat.upgradeTo===boat.l+1&&
 boat.upgradeTo<=Math.min(progress+1,gunboatMaxLevel)?boat.upgradeTo:0;
export const readyGunboatLevel=(boat,progress,now=Date.now())=>
 boat?.buildEndsAt<=now&&gunboatUpgradeTarget(boat,progress)||boat?.l||1;
export const gunboatAbilities={
 artillery:{name:'Artillery',icon:'raidArtillery',hq:1,cost:3,reuse:2,radius:.49,unitRadius:1.5,flight:5,
  description:'Fires one shell that damages buildings and troops and sets off mines.'},
 flare:{name:'Flare',icon:'raidFlare',hq:3,cost:2,reuse:1,radius:0,flight:5,
  description:'Directs your troops to a point on the ground or marks a building for them to attack.'},
 medkit:{name:'Medkit',icon:'raidMedkit',hq:4,cost:6,reuse:3,radius:3.5,flight:6,
  description:'Heals your troops in the landing area for 7.5 seconds.'},
 shock:{name:'Shock Bomb',icon:'raidShock',hq:7,cost:7,reuse:5,radius:3.2,flight:6,
  description:'Temporarily disables defenses and stuns troops inside its blast, including your own.'},
 barrage:{name:'Barrage',icon:'raidBarrage',hq:10,cost:10,reuse:6,radius:1.49,unitRadius:1.8,spread:3,shots:15,flight:6,
  description:'Launches 15 rockets across an area. Each rocket can damage troops and buildings and set off mines.'},
 smoke:{name:'Smoke Screen',icon:'raidSmoke',hq:14,cost:2,reuse:1,radius:4.3,flight:5,
  description:'Conceals troops in the cloud. They can move but cannot attack until they leave it.'},
 critters:{name:'Critters',icon:'raidCritters',hq:19,cost:8,reuse:5,radius:0,flight:7,
  description:'Drops small robots that draw enemy fire, attack buildings, and can trigger mines.'}
};

// Effect values and Headquarters gates follow the reference Armory tables.
// Research gold and time are reduced to fit Rival Raiders' economy and pacing.
const gunboatResearchTiers={
 artillery: [
   [700],[777,4,1300,10],[862,5,2610,15],[957,6,5500,25],
   [1063,7,11000,35],[1180,8,18750,55],[1309,9,31500,75],[1453,10,50000,95],
   [1613,11,72500,110],[1791,11,85000,110],[1988,12,95000,120],[2206,13,128750,140],
   [2449,14,176250,165],[2718,14,200000,165],[3017,15,240000,210],[3349,16,330000,230],
   [3718,16,380000,230],[4127,17,425000,255],[4580,18,500000,265],[5084,19,587500,280],
   [5644,20,675000,285],[6264,21,737500,295],[6884,23,800000,305],[7504,24,862500,315],
   [8124,25,925000,325],
 ],
 flare: [
   [6],[8,4,790,10],[11,8,13130,40],[15,11,43750,85],
   [20,14,135000,130],[25,16,325000,175],[30,18,525000,205],
 ],
 medkit: [
   [7],[8,4,1510,15],[9,5,2980,20],[10,6,6250,35],
   [11,7,12380,45],[12,8,21000,70],[13,9,35500,95],[14,10,56250,125],
   [15,11,81250,140],[16,11,95000,140],[17,12,106250,160],[19,13,145000,185],
   [21,14,198750,220],[23,14,225000,220],[25,15,270000,270],[27,16,371250,300],
   [29,16,425000,300],[31,17,475000,335],[34,18,562500,350],[37,19,662500,365],
   [40,20,762500,380],[43,21,825000,390],[46,23,887500,400],[49,24,950000,410],
   [52,25,1012500,420],
 ],
 shock: [
   [5],[6,7,8250,40],[7,10,30630,105],[8,13,110000,150],
   [9,16,272500,245],[10,18,462500,285],[11,23,687500,325],
 ],
 barrage: [
   [190],[209,10,45000,125],[230,11,80000,140],[253,11,100000,140],
   [278,12,112500,160],[306,13,153750,185],[337,14,210000,220],[370,14,237500,220],
   [407,15,285000,270],[448,16,392500,300],[493,16,450000,300],[542,17,500000,335],
   [596,17,562500,335],[656,18,600000,350],[722,19,700000,365],[794,20,800000,375],
   [873,21,875000,385],[960,22,937500,395],[1047,23,1000000,405],[1134,24,1062500,415],
   [1221,25,1125000,425],
 ],
 smoke: [
   [8],[9,15,168750,160],[10,16,243750,175],[11,16,281250,175],
   [12,17,375000,200],[13,18,475000,205],[14,24,575000,210],[15,25,675000,215],
 ],
 critters: [
   [6],[7,19,662500,250],[8,19,825000,280],[9,19,875000,300],
   [10,20,925000,330],[11,20,975000,360],[12,20,1000000,390],[13,23,1050000,420],
   [14,24,1100000,450],[15,25,1150000,480],
 ],
};
export const gunboatDamageScale=.20;
export const gunboatMedkitPulses=25;
export const gunboatMedkitPulseSeconds=.3;

export function gunboatAbilityCap(type, hq){
 const tiers=Object.hasOwn(gunboatResearchTiers,type)&&gunboatResearchTiers[type];
 if(!tiers||hq<gunboatAbilities[type].hq)return 0;
 return tiers.filter(([,required])=>!required||required<=hq).length;
}
export function gunboatAbilityTier(type, level){
 const tiers=Object.hasOwn(gunboatResearchTiers,type)&&gunboatResearchTiers[type];
 const row=tiers?.[level-1];
 if(!row)return null;
 const [value,hq=gunboatAbilities[type].hq,gold=0,minutes=0]=row;
 return {value,hq,gold,minutes};
}
export function gunboatResearchTarget(boat,hq){
 const job=boat?.abilityResearch;
 if(!job||typeof job.type!=='string'||!Number.isSafeInteger(job.endsAt)||job.endsAt<1)return null;
 const level=(boat.abilityLevels?.[job.type]??1)+1;
 return level<=gunboatAbilityCap(job.type,hq)?{...job,level}:null;
}
export function readyGunboatAbilityLevels(boat,hq,now=Date.now()){
 const levels={};
 for(const type of Object.keys(gunboatAbilities)){
  const stored=boat?.abilityLevels?.[type];
  const level=Number.isSafeInteger(stored)?Math.min(stored,gunboatAbilityCap(type,hq)):0;
  if(level>1)levels[type]=level;
 }
 const job=gunboatResearchTarget(boat,hq);
 if(job?.endsAt<=now)levels[job.type]=job.level;
 return levels;
}
