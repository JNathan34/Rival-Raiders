import { HEADQUARTERS_PROGRESSION_REVISION, headquartersStages, savedHeadquartersCap, savedHeadquartersLevel, validHeadquartersUpgrade } from '../src/headquarters-progression.mjs';
import { landingTroopRoster, troopBalanceRevision, landingSquadCapacity, landingCraftLevel, landingCraftMaxLevel, landingCraftUpgradeTarget, gunboatAbilityCap, gunboatMaxLevel, gunboatResearchTarget, gunboatUpgradeTarget, readyGunboatAbilityLevels, readyGunboatLevel } from '../src/raider-roster.mjs';
import { createRaidMission, raidLandingSquads, removeRaidCasualties, replayRaidOrders } from '../src/raid-engine.mjs';
import { mineRules } from '../src/mine-rules.mjs';

const footprint = {
  hq: 3, cottage: 2, farm: 2, lumber: 2, quarry: 2, ironmine: 2, mine: 2, barracks: 2,
  tower: 1, cannon: 1, mortar: 1, machinegun: 1, flamethrower: 1, rocketlauncher: 2, emplauncher: 1,
  landmine: 1, antitankmine: 1, empmine: 1, wall: 1, goldstorage: 2, woodstorage: 2, stonestorage: 2,
  ironstorage: 2, bunker: 2, armycamp: 2, radar: 2, sculptor: 2, statuestorage: 2, market: 2, builderhut: 2,
  earthstatue: 1, waterstatue: 1, firestatue: 1, airstatue: 1, fountain: 2, flowerbed: 1, lantern: 1,
};

const producers = { cottage: 'gold', mine: 'gold', lumber: 'wood', quarry: 'stone', ironmine: 'iron' };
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
export const displayedHeadquartersLevel = (level, revision) =>
  savedHeadquartersLevel(level, revision) ?? headquartersStages.at(-1);

function headquartersProgressAt(village, headquarters, now) {
  const level = levelAt(headquarters, now);
  const revision = village.buildingProgressionRevision;
  const progress = displayedHeadquartersLevel(level, revision);
  if (revision === 3 && level === headquarters.l && headquarters.upgradeTo &&
      within(headquarters.workFromStatLevel, progress, displayedHeadquartersLevel(headquarters.upgradeTo, revision) - 1)) {
    return headquarters.workFromStatLevel;
  }
  return progress;
}

export function validVillage(village, creative = false) {
  const troopBalance = village?.troopBalance ?? 0;
  if (!within(troopBalance, 0, troopBalanceRevision)) return false;
  if (village?.schema !== 11 || !village.res ||
      !Array.isArray(village.cleared) || village.cleared.length > 8192 ||
      !Array.isArray(village.buildings) || village.buildings.length > 1200 ||
      !Array.isArray(village.landingCraft) || village.landingCraft.length > 4 ||
      (village.paths !== undefined && (!Array.isArray(village.paths) || village.paths.length > 4096 ||
        !village.paths.every(path => typeof path === 'string' && cell.test(path))))) return false;
  if (![...materials, 'wheat', 'gems'].every(key => within(village.res[key], 0, 1e12))) return false;
  const market = village.marketplace;
  if (market != null && (!within(market.day, 0, Math.floor(Date.now() / 86_400_000) + 1) ||
      !within(market.level, 1, Number.MAX_SAFE_INTEGER) || !within(market.hq, 1, 25) ||
      !within(market.marketLevel, 1, 5) || !Array.isArray(market.used) || market.used.length !== 3 ||
      (market.seen !== undefined && typeof market.seen !== 'boolean') ||
      !market.used.every((count, slot) => within(count, 0, market.marketLevel + (slot === 0 ? 2 : 1))))) return false;
  const occupied = new Set(), ids = new Set();
  let headquarters;
  const revision = village.buildingProgressionRevision;
  for (const building of village.buildings) {
    if (!building || !Object.hasOwn(footprint, building.type)) return false;
    const size = footprint[building.type];
    const isHeadquarters = building.type === 'hq';
    const cap = isHeadquarters ? savedHeadquartersCap(revision) : mineRules[building.type]?.damage.length ?? 25;
    const upgrade = building.upgradeTo;
    const upgradeFollows = isHeadquarters && revision >= HEADQUARTERS_PROGRESSION_REVISION
      ? validHeadquartersUpgrade(building.l, upgrade) : upgrade === building.l + 1;
    if (typeof building.id !== 'string' || !/^b\d{1,12}$/.test(building.id) || ids.has(building.id) ||
        !within(building.x, 0, 64 - size) || !within(building.y, 0, 64 - size) ||
        !within(building.l, 1, cap) || !within(building.storedYield ?? 0, 0, 1e7) ||
        (building.buildEndsAt !== undefined && !within(Math.floor(building.buildEndsAt), 1, Date.now() + 14 * 86400000)) ||
        (upgrade !== undefined && (!building.buildEndsAt || !upgradeFollows || upgrade > cap))) return false;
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
  const berths = new Set();
  const now = Date.now();
  const progress = creative ? headquartersStages.at(-1) : headquartersProgressAt(village, headquarters, now);
  const boat=village.gunboat;
  if(boat!==undefined&&(!boat||!within(boat.l,1,Math.min(progress+1,gunboatMaxLevel))||
      (boat.buildEndsAt!==undefined&&(!within(boat.buildEndsAt,1,now+14*86400000)||!gunboatUpgradeTarget(boat,progress)))||
      (boat.upgradeTo!==undefined&&!gunboatUpgradeTarget(boat,progress))))return false;
  const levels=boat?.abilityLevels,research=boat?.abilityResearch;
  if(levels!==undefined&&(!levels||typeof levels!=='object'||Array.isArray(levels)||
      !Object.entries(levels).every(([type,rank])=>within(rank,1,gunboatAbilityCap(type,progress)))))return false;
  if(research!==undefined&&(!gunboatResearchTarget(boat,progress)||!within(research.endsAt,1,now+14*86400000)))return false;
  for (const craft of village.landingCraft) {
    if (!within(craft?.berth, 1, 4) || berths.has(craft.berth)) return false;
    if (craft.lastTroopType !== undefined &&
        (typeof craft.lastTroopType !== 'string' || !Object.hasOwn(landingTroopRoster(troopBalance), craft.lastTroopType))) return false;
    berths.add(craft.berth);
    if (craft.l !== undefined && !within(craft.l, 1, Math.min(progress, landingCraftMaxLevel))) return false;
    if (craft.buildEndsAt !== undefined && !within(Math.floor(craft.buildEndsAt), 1, now + 14 * 86400000)) return false;
    const level = landingCraftLevel(craft, progress, troopBalance);
    const target = landingCraftUpgradeTarget(craft, level);
    if (craft.upgradeTo !== undefined && (!target || target > progress || craft.l === undefined)) return false;
    if (!craft.squad) continue;
    const { type, count, paid } = craft.squad;
    const readyLevel = target && craft.buildEndsAt <= now ? target : level;
    if (!within(count, 1, landingSquadCapacity(type, readyLevel, troopBalance)) ||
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
  const headquarters = village.buildings.find(b => b.type === 'hq');
  const hq = headquartersProgressAt(village, headquarters, now);
  return {
    hq,
    hqProgress: hq,
    defenseHealth: raidStatueMultiplier(village, 'defenseHealth'),
    defenseDamage: raidStatueMultiplier(village, 'defenseDamage'),
    coastalStart: village.coastalStart === true,
    paths: village.paths ?? [],
    buildings: village.buildings.map(b => ({
      type: b.type, x: b.x, y: b.y, l: b.type === 'hq' ? hq : levelAt(b, now), r: b.r === 1 ? 1 : 0,
      building: !isReady(b, now),
    })),
  };
}

function raidStatueMultiplier(village, effect) {
  const bonus = [6, 13, 27];
  return 1 + village.buildings.reduce((sum, b) =>
    sum + (b.statue?.effect === effect && within(b.statue.tier, 0, 2) ? bonus[b.statue.tier] : 0), 0) / 100;
}

export const raidCost = level => 150 + 50 * (level - 1);
export const cooldownMs = 30 * 60 * 1000;

function bankCapacity(village, resource, now) {
  let total = resource === 'gold' ? 30000 : 20000;
  for (const building of village.buildings) {
    if (!Object.hasOwn(storage, building.type) || !isReady(building, now)) continue;
    const table = storage[building.type];
    if (table[0] === resource) total += table[Math.min(levelAt(building, now), table.length - 1)];
  }
  return total;
}

function takeLoot(attacker, defender, now, attackerProgress) {
  const vault = defender.buildings.find(b => b.type === 'bunker' && isReady(b, now));
  const [goldReserve, materialReserve, protection] = vaults[vault ? Math.min(levelAt(vault, now), 5) : 0];
  const loot = {};
  for (const resource of materials) {
    const unlock = resource === 'iron' ? 3 : resource === 'stone' ? 2 : 1;
    if (attackerProgress < unlock || resource === 'stone' && !attacker.archipelago?.materials?.stone &&
        !attacker.buildings.some(b => b.type === 'quarry' && isReady(b, now)) ||
        resource === 'iron' && !attacker.archipelago?.materials?.iron &&
        !attacker.buildings.some(b => b.type === 'ironmine' && isReady(b, now))) continue;
    const reserve = resource === 'gold' ? goldReserve : materialReserve;
    const sources = defender.buildings.filter(b => producers[b.type] === resource && b.storedYield && isReady(b, now));
    const outsideWallet = Math.max(0, defender.res[resource] - reserve);
    const bankExposed = Math.floor(outsideWallet * (100 - protection) / 100);
    const outside = outsideWallet + sources.reduce((sum, building) => sum + building.storedYield, 0);
    const exposed = Math.floor(outside * (100 - protection) / 100);
    let remaining = Math.min(Math.ceil(exposed * 0.15), exposed, 250 + attackerProgress * 150,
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

export function prepareRaid(attacker, base, now, supplies = false) {
  const attackerHq = attacker.buildings.find(b => b.type === 'hq');
  const level = headquartersProgressAt(attacker, attackerHq, now);
  const cost = raidCost(base.hqProgress);
  const troopBalance = attacker.troopBalance ?? 0;
  const troopStats = landingTroopRoster(troopBalance);
  const squads = raidLandingSquads(attacker.landingCraft, level, now, troopBalance);
  if (!squads.some(squad => troopStats[squad.type].damage > 0)) return { error: 'Load an attacking squad onto a completed landing craft first.' };
  if (attacker.res.gold < cost) return { error: 'Your village needs more gold to launch this raid.' };
  const mission = createRaidMission(base.buildings, squads, {
    ...(attacker.gunboat?{supplies,gunboat:{hq:level,level:readyGunboatLevel(attacker.gunboat,level,now),
      abilityLevels:readyGunboatAbilityLevels(attacker.gunboat,level,now)}}:{}),
    hqProgress: base.hqProgress, defenseHealth: base.defenseHealth, defenseDamage: base.defenseDamage,
    troopBalance,
    troopHealth: raidStatueMultiplier(attacker, 'troopHealth'),
    troopDamage: raidStatueMultiplier(attacker, 'troopDamage'),
  });
  return { cost, mission };
}

export function settleRaid(attacker, defender, now, departure, orders) {
  const level = headquartersProgressAt(attacker, attacker.buildings.find(b => b.type === 'hq'), now);
  const currentSquads = raidLandingSquads(attacker.landingCraft, level, now, departure.mission.troopBalance ?? 0);
  if (JSON.stringify(currentSquads) !== JSON.stringify(departure.mission.squads))
    return { error: 'Your landing craft changed after leaving the harbour.' };
  const result = replayRaidOrders(departure.mission, orders);
  if (!result) return { error: 'These deployment or targeting orders could not be applied.' };
  removeRaidCasualties(attacker.landingCraft, result.losses);
  const loot = result.won ? takeLoot(attacker, defender, now, level) : {};
  return { ...result, cost: departure.cost, loot };
}
