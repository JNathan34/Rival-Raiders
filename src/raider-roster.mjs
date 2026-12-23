export const raiderCrew={
 rook:{name:'Rifleman',role:'Infantry'},
 knox:{name:'Minigunner',role:'Heavy infantry'},
 nyx:{name:'Sniper',role:'Long-range specialist'},
 sage:{name:'Medic',role:'Field support'},
 valka:{name:'Brute',role:'Melee fighter'},
 flint:{name:'Captain',role:'Gunboat Commander'}
};

export const raiderCompanions={
 skipper:{name:'Skipper',role:'Salvage Otter'},
 riff:{name:'Riff',role:'Courier Macaw'},
 ink:{name:'Ink',role:'Treasure Octopus'},
 clamp:{name:'Clamp',role:'Guard Crab'}
};

export const raiderPortraits={...raiderCrew,...raiderCompanions};
export const profilePortraits={...raiderPortraits,raider:{name:'Raider'}};
export const raiderAvatarPresets=new Set(Object.keys(profilePortraits));

export const troopBalanceRevision=4;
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
const balancedLandingTroops={
 infantry:{...previousLandingTroops.infantry,gold:20,speed:2.2,pace:'Moderate',range:4.7,reach:'Medium'},
 gunner:{...previousLandingTroops.gunner,gold:300,speed:2.3,pace:'Moderate',range:3.3,reach:'Short'},
 rocketeer:{...previousLandingTroops.rocketeer,gold:220,speed:1.8,pace:'Slow',range:7.2,reach:'Long'},
 grenadier:{...previousLandingTroops.grenadier,gold:8000,speed:2.5,pace:'Moderate',range:11.3,reach:'Very long'},
 valka:{...previousLandingTroops.valka,gold:800,speed:3.2,pace:'Fast',range:.9,reach:'Melee'},
 medic:{...previousLandingTroops.medic,gold:5000,speed:2.7,pace:'Moderate',range:4,reach:'Short'},
 nyx:{...previousLandingTroops.nyx,gold:17000,speed:2,pace:'Moderate',range:12,reach:'Very long'}
};
export const landingTroops={
 ...balancedLandingTroops,
 rocketeer:{...balancedLandingTroops.rocketeer,unlock:5},
 valka:{...balancedLandingTroops.valka,unlock:8},
 medic:{...balancedLandingTroops.medic,unlock:15},
 grenadier:{...balancedLandingTroops.grenadier,unlock:16}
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
 if(revision===2)return balancedLandingTroops;
 return landingTroops;
};

export function savedTroopUpgradeCap(type,hq){
 // Keep completed and in-progress research paid for under the old unlocks.
 if(!Object.hasOwn(landingTroops,type)||hq<Math.min(landingTroops[type].unlock,balancedLandingTroops[type].unlock))return 0;
 return Math.min(25,hq);
}

// Armory prices, research duration in minutes and experience earned, starting at level 2.
// Reference tables: https://bb.heiyu100.cn/en/ (Rifleman, Heavy, Zooka, Warrior, Medic, Grenadier).
const troopResearchTiers={
 infantry: [
   [9500,120,14],[19500,180,17],[42000,360,24],
   [83000,480,30],[140000,720,37],[236000,1020,43],
   [370000,1320,50],[540000,1440,52],[630000,1500,52],
   [710000,1680,55],[970000,1980,61],[1320000,2160,67],
   [1500000,2340,67],[1800000,2880,74],[2480000,3060,78],
   [2850000,3180,78],[3200000,3540,83],[3800000,3660,84],
   [4400000,3900,87],[5100000,4020,89],[5500000,4140,91],
   [6000000,4260,93],[6500000,4380,95],[7000000,4500,97],
 ],
 gunner: [
   [10400,180,17],[21800,240,20],[47000,420,26],
   [94000,540,33],[159000,840,38],[268000,1140,45],
   [420000,1500,52],[610000,1620,56],[720000,1680,56],
   [800000,1920,59],[1100000,2220,66],[1500000,2460,71],
   [1700000,2640,71],[2040000,3240,80],[2810000,3480,83],
   [3200000,3600,83],[3600000,4020,88],[4300000,4200,90],
   [5000000,4380,92],[5700000,4500,94],[6300000,4620,96],
   [7000000,4740,98],[7700000,4860,100],[8400000,4980,102],
 ],
 rocketeer: [
   [17100,240,20],[46000,480,30],[99000,660,34],
   [168000,960,42],[284000,1320,50],[450000,1800,57],
   [650000,1860,60],[760000,1980,60],[850000,2220,64],
   [1160000,2640,71],[1590000,2880,77],[1800000,3060,77],
   [2160000,3840,86],[2970000,4020,91],[3400000,4200,91],
   [3800000,4740,96],[4500000,4920,97],[5300000,5160,100],
   [6100000,5280,101],[6600000,5400,103],[7100000,5520,105],
   [7600000,5640,107],[8100000,5760,109],[8700000,5880,111],
 ],
 valka: [
   [155000,960,42],[294000,1320,50],[470000,1800,57],
   [680000,1860,60],[800000,1980,60],[900000,2220,64],
   [1230000,2640,71],[1680000,2880,77],[1900000,3060,77],
   [2280000,3840,86],[3140000,4080,91],[3600000,4200,91],
   [4000000,4560,96],[4500000,4740,96],[4800000,4920,97],
   [5600000,5160,100],[6400000,5280,101],[7000000,5400,103],
   [7500000,5520,105],[8000000,5640,107],[8500000,5760,109],
   [9000000,5880,111],[9500000,6000,113],[10000000,6120,115],
 ],
 medic: [
   [1680000,4200,83],[2740000,4380,91],[3300000,4500,91],
   [3400000,4620,91],[3800000,5220,102],[4500000,5340,106],
   [4800000,5400,106],[5300000,5700,112],[6100000,5760,114],
   [6400000,5820,114],[6600000,5880,116],[7100000,6000,118],
   [7500000,6120,120],[7900000,6240,122],[8300000,6360,124],
   [8600000,6480,126],[8900000,6600,128],[9200000,6720,130],
   [9600000,6840,132],
 ],
 grenadier: [
   [4000000,5280,93],[4600000,5640,99],[5200000,5940,99],
   [5500000,6000,100],[5900000,6120,100],[6500000,6300,103],
   [7000000,6480,103],[7400000,6540,105],[7800000,6660,105],
   [8100000,6720,107],[8700000,6840,107],[9100000,6960,109],
   [9500000,7080,109],[9900000,7200,111],[10300000,7320,113],
   [10700000,7440,115],[11100000,7560,117],[11500000,7680,119],
 ],
};

export function troopUpgradeTier(type,level){
 if(!Object.hasOwn(landingTroops,type)||!Number.isSafeInteger(level)||level<2||level>25)return null;
 const troop=landingTroops[type];
 const row=troopResearchTiers[type]?.[level-2];
 if(type!=='nyx'&&!row)return null;
 const [gold,minutes,xp]=row??[10*Math.round(Math.max(450,troop.gold*.3)*(level-1)**1.55/10),10+(level-2)*12,0];
 return {hq:Math.max(troop.unlock,level),barracks:Math.ceil(level/2),gold,minutes,xp};
}

export function troopResearchTarget(village,hq){
 const job=village?.troopResearch;
 if(!job||typeof job.type!=='string'||!Number.isSafeInteger(job.endsAt)||job.endsAt<1)return null;
 const current=village.troopLevels?.[job.type]??1;
 if(!Number.isSafeInteger(current)||current<1||current+1>savedTroopUpgradeCap(job.type,hq))return null;
 return {type:job.type,endsAt:job.endsAt,level:current+1};
}

export function readyTroopLevels(village,hq,now=Date.now()){
 const levels={};
 for(const type of Object.keys(landingTroops)){
  const stored=village?.troopLevels?.[type];
  const level=Number.isSafeInteger(stored)?Math.min(stored,savedTroopUpgradeCap(type,hq)):1;
  if(level>1)levels[type]=level;
 }
 const job=troopResearchTarget(village,hq);
 if(job?.endsAt<=now)levels[job.type]=job.level;
 return levels;
}

// Standard Warrior base-stat reference: BWIKI 土著勇士, updated 2026-11-03.
// https://wiki.biligame.com/boombeach/土著勇士
// HP, damage per second (one strike per second), displayed HP restored per hit.
// Only the levels available in Rival Raiders are included.
const bruteCombatStats=[
 [400,160,40],[424,169,42],[449,179,44],[475,189,46],[503,200,48],
 [533,212,50],[564,224,52],[597,237,54],[633,251,56],[670,266,58],
 [710,281,60],[751,297,62],[796,315,64],[843,333,66],[892,352,68],
 [945,373,70],[1001,394,72],[1060,417,74],[1123,441,76],[1189,467,78],
 [1257,495,80],[1327,525,82],[1399,557,84],[1473,590,86],[1550,625,88]
];

export function troopStatsAtLevel(type,level=1,revision=troopBalanceRevision){
 const troop=landingTroopRoster(revision)[type];
 if(revision>=4&&type==='valka'){
  const row=bruteCombatStats[level-1];
  return row?{...troop,health:row[0],damage:row[1],healOnHit:row[2]}:troop;
 }
 if(revision<2||level<=1)return troop;
 const scale=1+.1*(level-1);
 return {...troop,health:Math.round(troop.health*scale),damage:Math.round(troop.damage*scale),
  healing:Math.round((troop.healing??0)*scale),healOnHit:Math.round((troop.healOnHit??0)*scale)};
}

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

export function refillLandingCraft(craft,headquarters,now){
 const level=landingCraftLevel(craft,headquarters),target=landingCraftUpgradeTarget(craft,level);
 if(!target&&craft.buildEndsAt>now)return false;
 const capacityLevel=target&&craft.buildEndsAt<=now?target:level;
 const squad=craft.squad,preferred=squad?.type??craft.lastTroopType;
 const type=Object.hasOwn(landingTroops,preferred)&&landingTroops[preferred].unlock<=headquarters&&
   landingSquadCapacity(preferred,capacityLevel)>0?preferred:'infantry';
 const count=landingSquadCapacity(type,capacityLevel);
 if(squad?.type===type&&squad.count===count&&!craft.lastTroopType)return false;
 craft.squad={type,count,paid:squad?.type===type?squad.paid??0:0};
 delete craft.lastTroopType;
 return true;
}

// Refit to levels 2–16: wood, stone, iron, seconds and experience.
// Material costs and times: https://bb.heiyu100.cn/en/shuju269.html
export const gunboatUpgrades=[
 [180,0,0,3,1],[1240,0,0,3,7],[4500,0,0,900,13],[10000,0,0,1800,17],
 [19800,0,0,2700,19],[26400,4600,0,3600,20],[40000,7900,0,5400,22],[66000,14600,0,7200,26],
 [105000,24900,6600,14400,28],[166000,42000,13400,21600,34],[228000,82000,23800,36000,37],
 [350000,163000,43000,50400,40],[490000,297000,84000,64800,46],
 [690000,600000,166000,72000,54],[1200000,910000,330000,86400,64]
];
export const gunboatMaxLevel=gunboatUpgrades.length+1;
export const gunboatEnergy=level=>10+2*level;
export const gunboatModelMilestones=[1,2,4,6,8,10,13,16];
export const gunboatModelTier=level=>Math.max(1,gunboatModelMilestones.findLastIndex(minimum=>level>=minimum)+1);
export const gunboatUpgradeTarget=(boat,progress)=>
 Number.isFinite(boat?.buildEndsAt)&&boat.buildEndsAt>0&&boat.upgradeTo===boat.l+1&&
 boat.upgradeTo<=Math.min(progress+1,gunboatMaxLevel)?boat.upgradeTo:0;
export const readyGunboatLevel=(boat,progress,now=Date.now())=>
 boat?.buildEndsAt<=now&&gunboatUpgradeTarget(boat,progress)||boat?.l||1;
export const gunboatAbilities={
 artillery:{name:'Artillery',icon:'raidArtillery',hq:1,cost:3,reuse:2,radius:.49,unitRadius:1.5,flight:5,
  description:'Fires one shell that damages buildings and nearby friendly troops. The blast sets off mines.'},
 flare:{name:'Flare',icon:'raidFlare',hq:3,cost:2,reuse:1,radius:0,flight:5,
  description:'Directs your fighters to a point or marks a building to attack. Medics and Critters follow their own targets.'},
 medkit:{name:'Medkit',icon:'raidMedkit',hq:4,cost:6,reuse:3,radius:2.75,flight:6,
  description:'Restores health to troops in the marked area for 7.5 seconds. Critters are unaffected.'},
 shock:{name:'Shock Bomb',icon:'raidShock',hq:7,cost:7,reuse:5,radius:3.2,flight:6,
  description:'Temporarily disables defenses and stuns troops inside its blast, including your own.'},
 barrage:{name:'Barrage',icon:'raidBarrage',hq:10,cost:10,reuse:6,radius:1.49,unitRadius:1.8,spread:3,shots:15,flight:6,
  description:'Launches 15 rockets across an area. Each rocket can damage buildings and friendly troops and set off mines.'},
 smoke:{name:'Smoke Screen',icon:'raidSmoke',hq:14,cost:2,reuse:1,radius:4.3,flight:5,
  description:'Protects troops from damage and stops them attacking while they are under cover. Medics can still heal.'},
 critters:{name:'Critters',icon:'raidCritters',hq:19,cost:8,reuse:5,radius:0,flight:7,
  description:'Drops small robots that draw enemy fire, attack buildings, and can trigger mines.'}
};

// Effect values and Headquarters gates follow the reference Armory tables.
// Armory prices, research duration in minutes and experience from https://bb.heiyu100.cn/en/.
const gunboatResearchTiers={
 artillery: [
   [700],[777,4,10400,120,14],[862,5,20900,180,17],[957,6,44000,300,24],
   [1063,7,88000,420,28],[1180,8,150000,660,34],[1309,9,252000,900,40],[1453,10,400000,1140,45],
   [1613,11,580000,1320,48],[1791,11,680000,1320,48],[1988,12,760000,1440,51],[2206,13,1030000,1680,57],
   [2449,14,1410000,1980,62],[2718,14,1600000,1980,62],[3017,15,1920000,2520,70],[3349,16,2640000,2760,73],
   [3718,16,3040000,2760,73],[4127,17,3400000,3060,77],[4580,18,4000000,3180,79],[5084,19,4700000,3360,81],
   [5644,20,5400000,3420,83],[6264,21,5900000,3540,85],[6884,23,6400000,3660,85],[7504,24,6900000,3780,85],
   [8124,25,7400000,3900,85],
 ],
 flare: [
   [6],[8,4,6300,120,14],[11,8,105000,480,30],[15,11,350000,1020,43],
   [20,14,1080000,1560,54],[25,16,2600000,2100,64],[30,18,4200000,2460,69],
 ],
 medkit: [
   [7],[8,4,12100,180,17],[9,5,23800,240,20],[10,6,50000,420,26],
   [11,7,99000,540,33],[12,8,168000,840,38],[13,9,284000,1140,45],[14,10,450000,1500,52],
   [15,11,650000,1680,56],[16,11,760000,1680,56],[17,12,850000,1920,59],[19,13,1160000,2220,66],
   [21,14,1590000,2640,71],[23,14,1800000,2640,71],[25,15,2160000,3240,80],[27,16,2970000,3600,83],
   [29,16,3400000,3600,83],[31,17,3800000,4020,88],[34,18,4500000,4200,90],[37,19,5300000,4380,92],
   [40,20,6100000,4560,94],[43,21,6600000,4680,96],[46,23,7100000,4800,98],[49,24,7600000,4920,100],
   [52,25,8100000,5040,102],
 ],
 shock: [
   [5],[6,7,66000,480,30],[7,10,245000,1260,47],[8,13,880000,1800,60],
   [9,16,2180000,2940,76],[10,18,3700000,3420,81],[11,23,5500000,3900,87],
 ],
 barrage: [
   [190],[209,10,360000,1500,52],[230,11,640000,1680,56],[253,11,800000,1680,56],
   [278,12,900000,1920,59],[306,13,1230000,2220,66],[337,14,1680000,2640,71],[370,14,1900000,2640,71],
   [407,15,2280000,3240,80],[448,16,3140000,3600,83],[493,16,3600000,3600,83],[542,17,4000000,4020,88],
   [596,17,4500000,4020,88],[656,18,4800000,4200,90],[722,19,5600000,4380,92],[794,20,6400000,4500,93],
   [873,21,7000000,4620,95],[960,22,7500000,4740,97],[1047,23,8000000,4860,99],[1134,24,8500000,4980,101],
   [1221,25,9000000,5100,103],
 ],
 smoke: [
   [8],[9,15,1350000,1920,61],[10,16,1950000,2100,64],[11,16,2250000,2100,64],
   [12,17,3000000,2400,68],[13,18,3800000,2460,69],[14,24,4600000,2520,70],[15,25,5400000,2580,71],
 ],
 critters: [
   [6],[7,19,5300000,3000,70],[8,19,6600000,3360,74],[9,19,7000000,3600,77],
   [10,20,7400000,3960,81],[11,20,7800000,4320,84],[12,20,8000000,4680,88],[13,23,8400000,5040,92],
   [14,24,8800000,5400,96],[15,25,9200000,5760,96],
 ],
};
// Island structures use a smaller HP scale than the reference game.
export const gunboatBuildingDamageScale=.20;
export const gunboatCritterStats={health:400,damage:135,interval:.5,range:.9,speed:4};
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
 const [value,hq=gunboatAbilities[type].hq,gold=0,minutes=0,xp=0]=row;
 return {value,hq,gold,minutes,xp};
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
