const footprint = {
  hq: 3, cottage: 2, farm: 2, lumber: 2, quarry: 2, ironmine: 2, mine: 2, barracks: 2,
  tower: 1, cannon: 1, mortar: 1, machinegun: 1, flamethrower: 1, rocketlauncher: 2, emplauncher: 1,
  landmine: 1, antitankmine: 1, empmine: 1, wall: 1, goldstorage: 2, woodstorage: 2, stonestorage: 2,
  ironstorage: 2, bunker: 2, armycamp: 2, radar: 2, sculptor: 2, statuestorage: 2, market: 2, builderhut: 2,
  earthstatue: 1, waterstatue: 1, firestatue: 1, airstatue: 1, fountain: 2, flowerbed: 1, lantern: 1,
};

const troopStats = {
  infantry: { unlock: 1, space: 1, damage: 28, health: 160 },
  gunner: { unlock: 2, space: 3, damage: 43, health: 720 },
  rocketeer: { unlock: 4, space: 2, damage: 110, health: 125 },
  engineer: { unlock: 6, space: 2, damage: 47, health: 230 },
  medic: { unlock: 8, space: 2, damage: 0, health: 205 },
  tank: { unlock: 10, space: 5, damage: 145, health: 1950 },
};

const defenses = {
  tower: 40, cannon: 65, mortar: 85, machinegun: 50, flamethrower: 60,
  rocketlauncher: 140, emplauncher: 100, landmine: 7, antitankmine: 16, empmine: 18, wall: 3,
};

const producers = { cottage: 'gold', market: 'gold', mine: 'gold', lumber: 'wood', quarry: 'stone', ironmine: 'iron' };
const materials = ['gold', 'wood', 'stone', 'iron'];
const vaults = [
  [0, 0, 0], [5000, 5000, 20], [20000, 10000, 38], [70000, 40000, 58],
  [220000, 120000, 74], [600000, 300000, 84],
];
const storage = {
  goldstorage: ['gold', 15000, 25000, 40000, 80000, 150000, 250000, 500000],
  woodstorage: ['wood', 25000, 50000, 100000, 150000, 200000, 300000, 500000],
  stonestorage: ['stone', 8000, 16000, 32000, 64000, 125000, 250000, 500000],
  ironstorage: ['iron', 8000, 16000, 32000, 64000, 125000, 250000],
};
const within = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const cell = /^(?:[1-5]?\d|6[0-3]),(?:[1-5]?\d|6[0-3])$/;
const isReady = (item, now) => !item.buildEndsAt || item.buildEndsAt <= now || !!item.upgradeTo;
function levelAt(item, now) {
  return item.upgradeTo && item.buildEndsAt <= now ? item.upgradeTo : item.l;
}

export function validVillage(village) {
  if (village?.schema !== 11 || !village.res ||
      !Array.isArray(village.cleared) || village.cleared.length > 8192 ||
      !Array.isArray(village.buildings) || village.buildings.length > 1200 ||
      !Array.isArray(village.landingCraft) || village.landingCraft.length > 4 ||
      (village.paths !== undefined && (!Array.isArray(village.paths) || village.paths.length > 4096 ||
        !village.paths.every(path => typeof path === 'string' && cell.test(path))))) return false;
  if (![...materials, 'wheat', 'gems'].every(key => within(village.res[key], 0, 1e12))) return false;
  const occupied = new Set(), ids = new Set();
  let headquarters;
  for (const building of village.buildings) {
    if (!building || !Object.hasOwn(footprint, building.type)) return false;
    const size = footprint[building.type];
    if (typeof building.id !== 'string' || !/^b\d{1,12}$/.test(building.id) || ids.has(building.id) ||
        !within(building.x, 0, 64 - size) || !within(building.y, 0, 64 - size) ||
        !within(building.l, 1, 25) || !within(building.storedYield ?? 0, 0, 1e7) ||
        (building.buildEndsAt !== undefined && !within(Math.floor(building.buildEndsAt), 1, Date.now() + 14 * 86400000)) ||
        (building.upgradeTo !== undefined && (!building.buildEndsAt || building.upgradeTo !== building.l + 1 || building.upgradeTo > 25))) return false;
    ids.add(building.id);
    for (let x = building.x; x < building.x + size; x++) {
      for (let y = building.y; y < building.y + size; y++) {
        const position = x * 64 + y;
        if (occupied.has(position)) return false;
        occupied.add(position);
      }
    }
    if (building.type === 'hq') {
      if (headquarters || !isReady(building, Date.now())) return false;
      headquarters = building;
    }
  }
  if (!headquarters || headquarters.l !== village.level) return false;
  const berths = new Set(), capacity = 5 + Math.floor((village.level - 1) / 3);
  for (const craft of village.landingCraft) {
    if (!within(craft?.berth, 1, 4) || berths.has(craft.berth)) return false;
    berths.add(craft.berth);
    if (craft.buildEndsAt !== undefined && !within(Math.floor(craft.buildEndsAt), 1, Date.now() + 14 * 86400000)) return false;
    if (!craft.squad) continue;
    const { type, count, paid } = craft.squad;
    if (!Object.hasOwn(troopStats, type) || !within(count, 1, Math.floor(capacity / troopStats[type].space)) ||
        !within(paid ?? 0, 0, 1e7)) return false;
  }
  return true;
}

export function shortName(village) {
  return (typeof village.profile?.name === 'string' ? village.profile.name : '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, '')
    .trim().slice(0, 24).replace(/[\ud800-\udbff]$/u, '') || 'Oakhaven';
}

export function scout(village, now) {
  return {
    hq: levelAt(village.buildings.find(b => b.type === 'hq'), now),
    coastalStart: village.coastalStart === true,
    paths: village.paths ?? [],
    buildings: village.buildings.map(b => ({
      type: b.type, x: b.x, y: b.y, l: levelAt(b, now), r: b.r === 1 ? 1 : 0,
      building: !isReady(b, now),
    })),
  };
}

export const raidCost = level => 150 + 50 * (level - 1);
export const cooldownMs = 30 * 60 * 1000;

function bankCapacity(village, resource, now) {
  let total = resource === 'gold' ? 30000 : 20000;
  for (const building of village.buildings) {
    if (!isReady(building, now)) continue;
    const tier = levelAt(building, now);
    if (building.type === 'bunker') total += vaults[Math.min(tier, 5)][resource === 'gold' ? 0 : 1];
    if (!Object.hasOwn(storage, building.type)) continue;
    const table = storage[building.type];
    if (table[0] === resource) total += table[Math.min(tier, table.length - 1)];
  }
  return total;
}

function takeLoot(attacker, defender, now) {
  const vault = defender.buildings.find(b => b.type === 'bunker' && isReady(b, now));
  const [goldReserve, materialReserve, protection] = vaults[vault ? Math.min(levelAt(vault, now), 5) : 0];
  const loot = {};
  for (const resource of materials) {
    const unlock = resource === 'iron' ? 3 : resource === 'stone' ? 2 : 1;
    if (attacker.level < unlock) continue;
    const reserve = resource === 'gold' ? goldReserve : materialReserve;
    const sources = defender.buildings.filter(b => producers[b.type] === resource && b.storedYield && isReady(b, now));
    const outsideWallet = Math.max(0, defender.res[resource] - reserve);
    const bankExposed = Math.floor(outsideWallet * (100 - protection) / 100);
    const outside = outsideWallet + sources.reduce((sum, building) => sum + building.storedYield, 0);
    const exposed = Math.floor(outside * (100 - protection) / 100);
    let remaining = Math.min(Math.ceil(exposed * 0.15), exposed, 250 + attacker.level * 150,
      Math.max(0, bankCapacity(attacker, resource, now) - attacker.res[resource]));
    if (!remaining) continue;
    loot[resource] = remaining;
    attacker.res[resource] += remaining;
    const bankTake = Math.min(remaining, bankExposed);
    defender.res[resource] -= bankTake;
    remaining -= bankTake;
    let runningOutside = outsideWallet, previousExposure = bankExposed;
    for (const building of sources) {
      if (!remaining) break;
      runningOutside += building.storedYield;
      const exposure = Math.floor(runningOutside * (100 - protection) / 100);
      const take = Math.min(remaining, exposure - previousExposure);
      building.storedYield -= take;
      remaining -= take;
      previousExposure = exposure;
    }
  }
  return loot;
}

export function battle(attacker, defender, now) {
  const attackerHq = attacker.buildings.find(b => b.type === 'hq');
  const defenderHq = defender.buildings.find(b => b.type === 'hq');
  const level = levelAt(attackerHq, now);
  const cost = raidCost(levelAt(defenderHq, now));
  const squads = attacker.landingCraft.filter(craft => isReady(craft, now) && craft.squad &&
    troopStats[craft.squad.type].unlock <= level);
  if (!squads.some(craft => troopStats[craft.squad.type].damage > 0)) return { error: 'Load an attacking squad onto a completed landing craft first.' };
  if (attacker.res.gold < cost) return { error: 'Your village needs more gold to launch this raid.' };
  attacker.res.gold -= cost;

  const attack = squads.reduce((sum, { squad }) => {
    const troop = troopStats[squad.type];
    return sum + squad.count * (troop.damage + troop.health / 10);
  }, 0);
  const defense = defender.buildings.reduce((sum, building) => {
    if (!isReady(building, now)) return sum;
    const strength = Object.hasOwn(defenses, building.type) ? defenses[building.type] : 0;
    return sum + strength * 1.13 ** (levelAt(building, now) - 1);
  }, 70 * 1.13 ** (levelAt(defenderHq, now) - 1));
  const won = attack >= defense;
  let casualties = 0;
  if (!won) for (const craft of squads) {
    const previous = craft.squad.count;
    const lost = Math.ceil(previous / 4);
    casualties += lost;
    if (lost === previous) delete craft.squad;
    else {
      craft.squad.count -= lost;
      craft.squad.paid = Math.floor((craft.squad.paid || 0) * craft.squad.count / previous);
    }
  }
  const loot = won ? takeLoot(attacker, defender, now) : {};
  return { won, cost, loot, casualties };
}
