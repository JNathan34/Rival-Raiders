// Health and damage per second for each displayed Rival Raiders level.
// Reference tables: https://boombeach.fandom.com/wiki/Category:Defensive_Buildings
// The raid clock groups rapid attacks and scales distances to the smaller battlefield.
export const raidFieldScale = .29;
export const raidFieldDistance = tiles => Math.round(tiles * raidFieldScale * 1000) / 1000;

// Keep the relative Boom Beach reference ranges, but calibrate weapon rings
// to Rival Raiders’ fitted ~9-unit combat core within its ~12-unit field.
// Apply to both firing boundaries. Projectiles and mines use their own scales.
const defenseRangeScale = 9 / 12;
const calibratedRange = tiles => Math.round(tiles * defenseRangeScale * 1000) / 1000;

const defenseTiers = {
  tower:{range:12,reach:'Medium',interval:1.4,levels:[
    [1700,40],[1850,44],[2010,48],[2190,53],[2380,59],
    [2600,64],[2800,71],[3100,78],[3300,86],[3600,94],
    [4000,104],[4300,114],[4700,126],[5100,138],[5500,152]
  ]},
  machinegun:{range:9,reach:'Short',interval:.2,minimum:2.5,splash:.6,levels:[
    [1600,12],[1740,14],[1890,15],[2060,18],[2240,20],
    [2440,22],[2700,25],[2900,29],[3100,32],[3400,36],
    [3700,41],[4000,47],[4400,53],[4800,59],[5200,67]
  ]},
  mortar:{range:12,reach:'Medium',interval:5,minimum:4,splash:1.2,levels:[
    [2000,13],[2180,14],[2370,16],[2600,17],[2800,19],
    [3000,21],[3300,23],[3600,25],[3900,28],[4300,31],
    [4600,34],[5100,37],[5500,41],[6000,45],[6500,49]
  ]},
  cannon:{range:10,reach:'Medium',interval:3,levels:[
    [2000,140],[2180,154],[2370,169],[2600,186],[2800,205],
    [3000,225],[3300,248],[3600,273],[3900,300],[4300,330],
    [4600,363],[5100,399],[5500,439],[6000,483],[6500,532]
  ]},
  flamethrower:{range:6.5,reach:'Short',interval:.2,splash:0,levels:[
    [2300,72],[2500,79.2],[2700,87.6],[3000,96],[3200,105.6],
    [3500,116.4],[3800,127.2],[4200,140.4],[4500,154.8],[4900,169.2],
    [5300,187.2],[5800,205.2],[6300,225.6]
  ]},
  rocketlauncher:{range:25,reach:'Very long',interval:6.75,minimum:8,splash:1.8,levels:[
    [4000,20],[4400,22],[4800,24],[5200,27],[5700,29],
    [6300,32],[6900,35],[7500,39],[8200,43],[9000,47],
    [9800,52],[10700,57],[11800,63],[12980,69],[14180,75]
  ]},
  emplauncher:{range:18,reach:'Long',interval:5,minimum:4,splash:3,levels:[
    [7000,12,1.4],[7700,13,1.6],[8470,14,1.8],[9300,15,2],[10200,17,2.2],
    [11300,19,2.4],[12400,21,2.6],[13600,23,2.8],[15000,26,3],[16500,29,3.2]
  ]},
};

export function defenseStatsFor(type, level = 1, healthMultiplier = 1, damageMultiplier = 1) {
  if (!Object.hasOwn(defenseTiers, type)) return null;
  const {levels, ...weapon} = defenseTiers[type];
  const index = Math.max(0, Math.min(level - 1, levels.length - 1));
  const [health, damage, shockDuration = 0] = levels[index];
  return { ...weapon, range: calibratedRange(weapon.range),
    ...(weapon.minimum ? { minimum: calibratedRange(weapon.minimum) } : {}), health: Math.round(health * healthMultiplier),
    damage: Math.round(damage * damageMultiplier * (type==='flamethrower'?.2:1) * 10) / 10, shockDuration };
}

// Use displayed building levels for combat. Compressed model and production
// tiers can span several levels and would make high-level stores tougher than HQ.
const vaultLevels=[
 {health:1600,gold:5000,materials:5000,protection:20},
 {health:2000,gold:20000,materials:10000,protection:38},
 {health:2500,gold:70000,materials:40000,protection:58},
 {health:3200,gold:220000,materials:120000,protection:74},
 {health:4100,gold:600000,materials:300000,protection:84}
];
export function vaultTier(level){return vaultLevels[Math.max(1,Math.min(level,vaultLevels.length))-1];}

const extractionTypes=new Set(['lumber','quarry','ironmine']);
// Display levels 1–11 use the shared extraction curve. Frontier adds two upper tiers.
const extractionLevels=[
 {health:1500,capacity:500,rate:120},
 {health:1800,capacity:1450,rate:210},
 {health:2200,capacity:3500,rate:360},
 {health:2600,capacity:7500,rate:580},
 {health:3100,capacity:14700,rate:900},
 {health:3700,capacity:26800,rate:1320},
 {health:4400,capacity:45000,rate:1800},
 {health:5300,capacity:70000,rate:2400},
 {health:6300,capacity:100000,rate:3000},
 {health:7500,capacity:130000,rate:3500},
 {health:9000,capacity:150000,rate:4000},
 {health:10200,capacity:180000,rate:4500},
 {health:11500,capacity:215000,rate:5000}
];
function extractionTier(type,level){return extractionTypes.has(type)?extractionLevels[Math.max(1,Math.min(level,extractionLevels.length))-1]:null;}

const islandHealthAtLevelOne = {
  hq:2400, cottage:650, farm:500, mine:900, barracks:1200, wall:650,
  goldstorage:1700, woodstorage:1300, stonestorage:1500, ironstorage:1600,
  radar:1000, sculptor:1250, statuestorage:2000, market:850, fountain:800, flowerbed:200, lantern:250,
  earthstatue:600, waterstatue:600, firestatue:600, airstatue:600,
  gardenOak:200, gardenPine:200, gardenPalm:200, gardenBlossom:200, gardenCypress:200, gardenBush:200, gardenBoulder:200,
  windmill:800, forge:1300, statue:900
};
export function islandStructureHealth(type,level,defenseHealth=1){
  if(type==='bunker')return vaultTier(level).health;
  const extraction=extractionTier(type,level);
  if(extraction)return extraction.health;
  const base=islandHealthAtLevelOne[type]??500;
  // Preserve the early 28% upgrades. HQ continues well beyond the other
  // buildings, so ease its growth after level five to fit a two-minute raid.
  const later=type==='hq'?Math.max(0,level-5):0;
  const growth=1.28**(level-1-later)*1.16**later;
  return Math.round(base*growth*(type==='wall'?defenseHealth:1));
}
