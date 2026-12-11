// Health and damage per second for each displayed Rival Raiders level.
// Reference tables: https://boombeach.fandom.com/wiki/Category:Defensive_Buildings
// The raid clock groups rapid attacks and scales distances to the smaller battlefield.
export const raidFieldScale = .29;
export const raidFieldDistance = tiles => Math.round(tiles * raidFieldScale * 1000) / 1000;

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
  flamethrower:{range:6.5,reach:'Short',interval:.2,splash:1,levels:[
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
  return { ...weapon, health: Math.round(health * healthMultiplier),
    damage: Math.round(damage * damageMultiplier * 10) / 10, shockDuration };
}
