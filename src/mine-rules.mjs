// Placement counts and trap stats follow the Boom Beach tables through HQ 25.
// Armory prices, timers and experience from https://bb.heiyu100.cn/en/.
// Trigger radii fit the mine footprints on Rival Raiders' smaller raid maps.
export const mineRules={
  landmine:{
    unlock:2,cost:{wood:20},slots:[[2,3],[4,6],[6,9],[8,12],[11,15],[14,18],[17,21],[20,24]],
    trigger:.55,splash:3,fuse:1,
    damage:[40,44,48,53,59,64,71,78,86,94,104,114,126,138,152,167,184,202,222,245,269,296,326,358,392],
    hq:[2,4,4,4,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,23,24,25],
    minutes:[0.5,60,60,120,180,300,360,480,540,540,600,780,900,900,1140,1260,1260,1380,1440,1500,1560,1680,1800,1920,2040],
    upgradeGold:[0,5300,13600,29900,60000,123000,169000,261000,360000,370000,470000,870000,1190000,1220000,1880000,2550000,3050000,3600000,3600000,3700000,3800000,4000000,4200000,4400000,4600000],
    upgradeXp:[0,10,14,17,20,24,30,33,36,36,37,42,45,45,50,53,53,57,58,60,62,64,66,68,70]
  },
  antitankmine:{
    unlock:10,cost:{wood:20},slots:[[10,1],[12,2],[14,3],[16,4],[18,5],[20,6],[22,7],[23,8],[24,9],[25,10]],
    trigger:.45,splash:1.35,fuse:.25,
    damage:[1000,1130,1270,1422,1586,1763,1954,2160,2383,2623,2883,3164,3467,3794,4148,4530,4942,5388,5870,6390,6950],
    hq:[10,10,11,11,12,13,13,14,15,16,16,17,17,18,19,20,21,22,23,24,25],
    minutes:[1,660,780,780,840,1080,1260,1260,1560,1740,1740,1980,1980,2040,2160,2160,2280,2400,2520,2640,2760],
    upgradeGold:[0,94000,193000,266000,276000,286000,370000,690000,950000,980000,1520000,2070000,2130000,2560000,3000000,3080000,3300000,3700000,4280000,5040000,5980000],
    upgradeXp:[0,40,43,43,45,50,54,54,61,64,64,68,68,69,71,72,74,76,78,80,82]
  },
  empmine:{
    unlock:21,cost:{iron:50000},slots:[[21,3],[23,4],[24,5],[25,6]],
    trigger:.55,splash:3,fuse:.25,stun:[6,6.5,7,7.5,8,8.5,9,9.5],
    damage:[38,42,46,51,56,61,66,71],
    hq:[21,21,21,22,22,23,23,25],
    minutes:[2,1260,1380,1500,1620,1740,1860,1980],
    upgradeGold:[0,2920000,3200000,3600000,3800000,4000000,4400000,4600000],
    upgradeXp:[0,45,47,49,51,53,55,57]
  }
};

export const barracksDefenseTypes=['wall',...Object.keys(mineRules)];
export const wallResearchHeadquarters=[1,1,3,5,8,11,14,17];
export const isBarracksDefense=type=>type==='wall'||Object.hasOwn(mineRules,type);
export function defenseResearchHeadquarters(type,level){
  const tiers=type==='wall'?wallResearchHeadquarters:Object.hasOwn(mineRules,type)?mineRules[type].hq:null;
  return tiers?.[level-1];
}
export function defenseResearchTarget(village){
  const job=village.defenseResearch;
  if(!job||!isBarracksDefense(job.type)||!Number.isSafeInteger(job.endsAt)||job.endsAt<1)return null;
  const current=village.defenseLevels?.[job.type]??1;
  if(!Number.isSafeInteger(current)||current<1)return null;
  const level=current+1;
  return defenseResearchHeadquarters(job.type,level)?{type:job.type,endsAt:job.endsAt,level}:null;
}
export function sharedDefenseLevels(village,now=0){
  const levels={};
  for(const type of barracksDefenseTypes){
    const level=village.defenseLevels?.[type];
    if(Number.isInteger(level)&&level>1&&defenseResearchHeadquarters(type,level))levels[type]=level;
  }
  for(const b of village.buildings){
    if(!isBarracksDefense(b.type))continue;
    const cap=b.type==='wall'?wallResearchHeadquarters.length:mineRules[b.type].hq.length;
    const level=Math.min(cap,b.upgradeTo&&b.buildEndsAt<=now?b.upgradeTo:b.l);
    if(level>(levels[b.type]??1))levels[b.type]=level;
  }
  const job=defenseResearchTarget(village);
  if(job?.endsAt<=now)levels[job.type]=Math.max(levels[job.type]??1,job.level);
  return levels;
}
