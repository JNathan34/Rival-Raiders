import { HEADQUARTERS_PROGRESSION_REVISION, headquartersStages, headquartersStorage, headquartersAllowsResource, resourceProducerHeadquarters, goldStorageCapacity, landingCraftSlots, maxLandingCraft, savedHeadquartersCap, savedHeadquartersLevel, validHeadquartersUpgrade } from '../src/headquarters-progression.mjs';
import { landingTroopRoster, troopBalanceRevision, savedTroopUpgradeCap, troopResearchTarget, readyTroopLevels, landingSquadCapacity, landingCraftLevel, landingCraftMaxLevel, landingCraftUpgradeTarget, refillLandingCraft, gunboatAbilityCap, gunboatMaxLevel, gunboatResearchTarget, gunboatUpgradeTarget, readyGunboatAbilityLevels, readyGunboatLevel } from '../src/raider-roster.mjs';
import { createIslandRaid, createRaidMission, isRaidDecoration, raidLandingSquads, raidTimedTroopMultiplier, removeRaidCasualties, replayRaidOrders, sameRaidLoadout } from '../src/raid-engine.mjs';
import { mineRules, defenseResearchHeadquarters, defenseResearchTarget, sharedDefenseLevels } from '../src/mine-rules.mjs';
import { vaultTier } from '../src/defense-stats.mjs';
import { creditPlayerExperience, npcRaidMaterialRewards, victoryMedals } from '../src/player-progression.mjs';

const footprint = {
  hq: 3, cottage: 2, farm: 2, lumber: 2, quarry: 2, ironmine: 2, mine: 2, barracks: 2,
  tower: 1, cannon: 1, mortar: 1, machinegun: 1, flamethrower: 1, rocketlauncher: 2, emplauncher: 1,
  landmine: 1, antitankmine: 1, empmine: 1, wall: 1, goldstorage: 1, woodstorage: 1, stonestorage: 1,
  ironstorage: 1, bunker: 2, armycamp: 2, radar: 2, sculptor: 2, statuestorage: 1, market: 2, builderhut: 2,
  earthstatue: 1, waterstatue: 1, firestatue: 1, airstatue: 1, fountain: 2, flowerbed: 1, lantern: 1, gardenOak: 1, gardenPine: 1, gardenPalm: 1, gardenBlossom: 1, gardenCypress: 1, gardenBush: 1, gardenBoulder: 1,
};

const decorativeTrees = new Set(['gardenOak', 'gardenPine', 'gardenPalm', 'gardenBlossom', 'gardenCypress', 'gardenBush', 'gardenBoulder']);
const producers = { cottage: 'gold', mine: 'gold', lumber: 'wood', quarry: 'stone', ironmine: 'iron' };
const materials = ['gold', 'wood', 'stone', 'iron'];
const storage = {
  goldstorage: ['gold', ...goldStorageCapacity],
  woodstorage: ['wood', 25000, 50000, 100000, 150000, 200000, 300000, 500000],
  stonestorage: ['stone', 8000, 16000, 32000, 64000, 125000, 250000, 500000],
  ironstorage: ['iron', 8000, 16000, 32000, 64000, 125000, 250000],
};
const within = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const cell = /^(?:[1-5]?\d|6[0-3]),(?:[1-5]?\d|6[0-3])$/;
const isReady = (item, now) => !item.stored && (!item.buildEndsAt || item.buildEndsAt <= now || !!item.upgradeTo);
function levelAt(item, now) {
  return item.upgradeTo && item.buildEndsAt <= now ? item.upgradeTo : item.l;
}
export const displayedHeadquartersLevel = (level, revision) =>
  savedHeadquartersLevel(level, revision) ?? headquartersStages.at(-1);

export function headquartersProgressAt(village, headquarters, now) {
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
      !Array.isArray(village.landingCraft) || village.landingCraft.length > maxLandingCraft ||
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
    const tree = decorativeTrees.has(building.type);
    if (building.stored !== undefined && typeof building.stored !== 'boolean') return false;
    if (building.stored && (isHeadquarters || building.type.endsWith('statue') ||
        building.statue !== undefined || building.buildEndsAt !== undefined || building.upgradeTo !== undefined)) return false;
    if (tree && building.buildEndsAt !== undefined) return false;
    const cap = tree ? 1 : isHeadquarters ? savedHeadquartersCap(revision) : mineRules[building.type]?.damage.length ?? 25;
    const upgrade = building.upgradeTo;
    const upgradeFollows = isHeadquarters && revision >= HEADQUARTERS_PROGRESSION_REVISION
      ? validHeadquartersUpgrade(building.l, upgrade) : upgrade === building.l + 1;
    if (typeof building.id !== 'string' || !/^b\d{1,12}$/.test(building.id) || ids.has(building.id) ||
        !within(building.x, 0, 64 - size) || !within(building.y, 0, 64 - size) ||
        !within(building.l, 1, cap) || !within(building.storedYield ?? 0, 0, 1e7) ||
        (building.buildEndsAt !== undefined && !within(Math.floor(building.buildEndsAt), 1, Date.now() + 14 * 86400000)) ||
        (upgrade !== undefined && (!building.buildEndsAt || !upgradeFollows || upgrade > cap))) return false;
    ids.add(building.id);
    if (!building.stored) for (let x = building.x; x < building.x + size; x++) {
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
  const berthLimit = Math.max(4, landingCraftSlots.findLast(([level]) => level <= progress)?.[1] ?? 0);
  const boat=village.gunboat;
  if(boat!==undefined&&(!boat||!within(boat.l,1,Math.min(progress+1,gunboatMaxLevel))||
      (boat.buildEndsAt!==undefined&&(!within(boat.buildEndsAt,1,now+14*86400000)||!gunboatUpgradeTarget(boat,progress)))||
      (boat.upgradeTo!==undefined&&!gunboatUpgradeTarget(boat,progress))))return false;
  const levels=boat?.abilityLevels,research=boat?.abilityResearch;
  if(levels!==undefined&&(!levels||typeof levels!=='object'||Array.isArray(levels)||
      !Object.entries(levels).every(([type,rank])=>within(rank,1,gunboatAbilityCap(type,progress)))))return false;
  if(research!==undefined&&(!gunboatResearchTarget(boat,progress)||!within(research.endsAt,1,now+14*86400000)))return false;
  const troopLevels=village.troopLevels,troopResearch=village.troopResearch;
  if(troopLevels!==undefined&&(!troopLevels||typeof troopLevels!=='object'||Array.isArray(troopLevels)||
      !Object.entries(troopLevels).every(([type,rank])=>within(rank,1,savedTroopUpgradeCap(type,progress)))))return false;
  if(troopResearch!==undefined&&(!troopResearchTarget(village,progress)||!within(troopResearch.endsAt,1,now+14*86400000)))return false;
  const { defenseLevels, defenseResearch } = village;
  if(defenseLevels!==undefined&&(!defenseLevels||typeof defenseLevels!=='object'||Array.isArray(defenseLevels)||
      !Object.entries(defenseLevels).every(([type,rank])=>Number.isSafeInteger(rank)&&defenseResearchHeadquarters(type,rank))))return false;
  const defense=defenseResearchTarget(village);
  if(defenseResearch!==undefined&&(!defense||!within(defense.endsAt,1,now+14*86400000)||
      defenseResearchHeadquarters(defense.type,defense.level)>progress))return false;
  if([research,troopResearch,defense].filter(job=>job?.endsAt>now).length>1)return false;
  for (const craft of village.landingCraft) {
    if (!within(craft?.berth, 1, berthLimit) || berths.has(craft.berth)) return false;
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

export function scout(village, now, { raidUpgrades = false } = {}) {
  const headquarters = village.buildings.find(b => b.type === 'hq');
  const hq = headquartersProgressAt(village, headquarters, now);
  const defenseLevels = sharedDefenseLevels(village, now);
  return {
    hq,
    hqProgress: hq,
    defenseHealth: raidStatueMultiplier(village, 'defenseHealth'),
    defenseDamage: raidStatueMultiplier(village, 'defenseDamage'),
    coastalStart: village.coastalStart === true,
    paths: village.paths ?? [],
    buildings: village.buildings.filter(b => !b.stored && !isRaidDecoration(b.type) && b.type !== 'builderhut' && b.type !== 'armycamp').map(b => ({
      type: b.type, x: b.x, y: b.y, l: b.type === 'hq' ? hq : defenseLevels[b.type] ?? levelAt(b, now), r: b.r === 1 ? 1 : 0,
      building: !isReady(b, now),
      ...(raidUpgrades && b.upgradeTo && b.buildEndsAt > now ? {
        upgrade: {
          target: b.type === 'hq' ? displayedHeadquartersLevel(b.upgradeTo, village.buildingProgressionRevision) : b.upgradeTo,
          progress: Math.max(0, Math.min(1, 1 - (b.buildEndsAt - now) / Math.max(1, b.jobDuration || 1))),
        },
      } : {}),
    })),
  };
}

// Only public terrain details may travel with a replay. Include the paths as
// they were at departure, even if the owner later changes their layout.
export function islandScenery(village) {
  const paths = village.paths?.filter(key => typeof key === 'string' && cell.test(key));
  const pathStyles = Object.fromEntries((paths ?? []).filter(key => ['cobble', 'slabs', 'timber'].includes(village.pathStyles?.[key]))
    .map(key => [key, village.pathStyles[key]]));
  const cleared = new Set(village.cleared.filter(key => typeof key === 'string' && cell.test(key.replace(/^bush:/, ''))));
  const decor = [];
  for (const b of village.buildings) {
    if (b.stored) continue;
    if (isRaidDecoration(b.type)) decor.push({ type: b.type, x: b.x, y: b.y, l: b.l, r: b.r === 1 ? 1 : 0,
      ...(b.statue && { statue: { id: b.statue.id, element: b.statue.element, effect: b.statue.effect, tier: b.statue.tier } }) });
    if (b.type !== 'builderhut' && b.type !== 'armycamp') continue;
    const size = footprint[b.type];
    for (let x = b.x; x < b.x + size; x++)
      for (let y = b.y; y < b.y + size; y++) cleared.add(`${x},${y}`);
  }
  return { coastalStart: village.coastalStart === true, cleared: [...cleared], paths, pathStyles, decor,
    ...(within(village.landmarkSite, 0, 3) ? { landmarkSite: village.landmarkSite } : {}) };
}

export function scoutScene(village) {
  const appearanceJob = ({ buildEndsAt, jobDuration, upgradeTo }) => ({ buildEndsAt, jobDuration, upgradeTo });
  const { buildingProgressionRevision, troopBalance, defenseLevels, defenseResearch } = village;
  const { decor, ...terrain } = islandScenery(village);
  const buildings = [];
  for (const b of village.buildings) {
    if (b.stored || b.type === 'builderhut' || b.type === 'armycamp') continue;
    buildings.push({
      id: b.id, type: b.type, x: b.x, y: b.y, l: b.l, r: b.r,
      workFromStatLevel: b.workFromStatLevel, wallBuildGroup: b.wallBuildGroup,
      statue: b.statue && { id: b.statue.id, element: b.statue.element, effect: b.statue.effect, tier: b.statue.tier },
      ...appearanceJob(b),
    });
  }
  return {
    buildingProgressionRevision, troopBalance, ...terrain, defenseLevels, defenseResearch,
    buildings,
    landingCraft: (village.landingCraft ?? []).map(craft => ({
      berth: craft.berth, l: craft.l,
      squad: craft.squad && { type: craft.squad.type, count: craft.squad.count },
      ...appearanceJob(craft),
    })),
    gunboat: village.gunboat && { l: village.gunboat.l, ...appearanceJob(village.gunboat) },
  };
}

function raidStatueMultiplier(village, effect) {
  const bonus = [6, 13, 27];
  return 1 + village.buildings.reduce((sum, b) =>
    sum + (b.statue?.effect === effect && within(b.statue.tier, 0, 2) ? bonus[b.statue.tier] : 0), 0) / 100;
}

export const raidCost = level => 150 + 50 * (level - 1);
export const cooldownMs = 30 * 60 * 1000;

function bankCapacity(village, resource, baseCapacity, now) {
  let total = baseCapacity;
  for (const building of village.buildings) {
    if (!Object.hasOwn(storage, building.type) || !isReady(building, now)) continue;
    const table = storage[building.type];
    if (table[0] === resource) total += table[Math.min(levelAt(building, now), table.length - 1)];
  }
  return total;
}

export function friendGiftLoot(village, playerLevel, roll, now) {
  const progress = headquartersProgressAt(village, village.buildings.find(b => b.type === 'hq'), now);
  const capacity = headquartersStorage(progress);
  const materials = ['wood', 'stone', 'iron'].filter(resource => headquartersAllowsResource(resource, progress));
  const level = Math.min(80, playerLevel);
  const budget = 65 + level * 14 + level ** 1.5 * 3;
  const reward = { gold: Math.round(budget * (0.8 + roll[0] * 0.4)) };
  const [first] = materials.splice(Math.floor(roll[1] * materials.length), 1);
  reward[first] = Math.round(budget * (0.35 + roll[2] * 0.25));
  if (materials.length && roll[3] < 0.5) {
    const second = materials[Math.floor(roll[4] * materials.length)];
    reward[second] = Math.round(budget * (0.2 + roll[5] * 0.2));
  }
  const fits = Object.entries(reward).every(([key, amount]) =>
    village.res[key] + amount <= bankCapacity(village, key, capacity[key], now));
  return { reward, fits };
}

function takeLoot(attacker, defender, now, attackerProgress, limit, overflow = false) {
  const vault = defender.buildings.find(b => b.type === 'bunker' && isReady(b, now));
  const defenderProgress = headquartersProgressAt(defender, defender.buildings.find(b => b.type === 'hq'), now);
  const { gold: goldReserve, materials: materialReserve, protection } =
    vault ? vaultTier(levelAt(vault, now)) : { gold: 0, materials: 0, protection: 0 };
  const headquartersCapacity = headquartersStorage(attackerProgress);
  const loot = {};
  for (const resource of materials) {
    if (!headquartersAllowsResource(resource, attackerProgress) || !headquartersAllowsResource(resource, defenderProgress)) continue;
    const reserve = resource === 'gold' ? goldReserve : materialReserve;
    const sources = defender.buildings.filter(b => producers[b.type] === resource && b.storedYield && isReady(b, now) &&
      defenderProgress >= (resourceProducerHeadquarters[b.type] ?? 1));
    const outsideWallet = Math.max(0, defender.res[resource] - reserve);
    const bankExposed = Math.floor(outsideWallet * (100 - protection) / 100);
    const outside = outsideWallet + sources.reduce((sum, building) => sum + building.storedYield, 0);
    const exposed = Math.floor(outside * (100 - protection) / 100);
    let remaining = Math.min(Math.ceil(exposed * 0.15), exposed, 250 + attackerProgress * 150, limit ? limit[resource] ?? 0 : Infinity,
      overflow ? Infinity : Math.max(0, bankCapacity(attacker, resource, headquartersCapacity[resource], now) - attacker.res[resource]));
    if (!remaining) continue;
    loot[resource] = remaining;
    if (!overflow) attacker.res[resource] += remaining;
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

// Preview the same Vault and storage calculation used at settlement. A defender
// returning during a raid cannot lose deposits made after the attacker left.
export function raidLootPreview(attacker, defender, cost, now, overflow = false) {
  const progress = headquartersProgressAt(attacker, attacker.buildings.find(b => b.type === 'hq'), now);
  return takeLoot({ ...attacker, res: { ...attacker.res, gold: Math.max(0, attacker.res.gold - cost) } },
    { ...defender, res: { ...defender.res }, buildings: defender.buildings.map(b => ({ ...b })) }, now, progress, undefined, overflow);
}

export const currentPlayerVictoryLootMultiplier = 6;
const legacyPlayerVictoryLootMultiplier = 3;
function raidLootBonus(attacker, loot, now, level, rivalTier = 0, overflow = false, victoryMultiplier = legacyPlayerVictoryLootMultiplier) {
  const boostEnd = attacker.rewardBoosts?.resources;
  const boost = Number.isSafeInteger(boostEnd) && boostEnd > now ? 2 : 1;
  const bonus = {};
  if (!rivalTier && boost === 1) return bonus;
  const capacity = headquartersStorage(level);
  // The game funds a fixed, tier-based victory reward on top of the usual
  // Vault-adjusted loot, even when the defender has nothing to take.
  const npc = rivalTier ? npcRaidMaterialRewards(rivalTier, 1.16) : null;
  for (const resource of materials) {
    if (!headquartersAllowsResource(resource, level)) continue;
    const stolen = loot[resource] ?? 0;
    const fixedReward = npc ? npc[resource] * victoryMultiplier : 0;
    const total = stolen + fixedReward;
    const room = bankCapacity(attacker, resource, capacity[resource], now) - attacker.res[resource];
    const extra = overflow ? total * boost - stolen : Math.min(total * boost - stolen, Math.max(0, room));
    if (extra > 0) bonus[resource] = extra;
  }
  return bonus;
}

// The map shows the full possible payout, not just what the defender can lose.
export function playerRaidPayoutPreview(attacker, defender, cost, now, departed = null) {
  const level = headquartersProgressAt(attacker, attacker.buildings.find(b => b.type === 'hq'), now);
  const wallet = { ...attacker, res: { ...attacker.res, gold: Math.max(0, attacker.res.gold - cost) } };
  const target = { ...defender, res: { ...defender.res }, buildings: defender.buildings.map(b => ({ ...b })) };
  const loot = takeLoot(wallet, target, now, level, departed?.lootCap, true);
  const rivalTier = !departed || departed.victoryBonus === true
    ? departed?.victoryTier ?? headquartersProgressAt(defender, defender.buildings.find(b => b.type === 'hq'), now)
    : 0;
  // A resumed raid keeps the rate booked at departure. Receipts made before
  // the rate was recorded use the former 3x baseline.
  const rate = departed ? departed.victoryMultiplier : currentPlayerVictoryLootMultiplier;
  const bonus = raidLootBonus(wallet, loot, now, level, rivalTier, true, rate);
  return Object.fromEntries(materials.map(key => [key, (loot[key] ?? 0) + (bonus[key] ?? 0)]).filter(([, amount]) => amount > 0));
}

export function prepareRaid(attacker, base, now, { island = false } = {}) {
  const attackerHq = attacker.buildings.find(b => b.type === 'hq');
  const level = headquartersProgressAt(attacker, attackerHq, now);
  const cost = raidCost(base.hqProgress);
  const troopBalance = attacker.troopBalance ?? 0;
  const troopStats = landingTroopRoster(troopBalance);
  if (troopBalance === troopBalanceRevision)
    for (const craft of attacker.landingCraft) refillLandingCraft(craft, level, now);
  const squads = raidLandingSquads(attacker.landingCraft, level, now, troopBalance);
  if (!squads.some(squad => troopStats[squad.type].damage > 0)) return { error: 'Load an attacking squad onto a completed landing craft first.' };
  if (attacker.res.gold < cost) return { error: 'Your village needs more gold to launch this raid.' };
  const options = {
    ...(attacker.gunboat?{matchGunboatStats:true,gunboat:{hq:level,level:readyGunboatLevel(attacker.gunboat,level,now),
      abilityLevels:readyGunboatAbilityLevels(attacker.gunboat,level,now)}}:{}),
    hqProgress: base.hqProgress, defenseHealth: base.defenseHealth, defenseDamage: base.defenseDamage,
    troopBalance,troopLevels:readyTroopLevels(attacker,level,now),separateBerths:true,combatRevision:2,
    troopHealth: raidStatueMultiplier(attacker, 'troopHealth') * raidTimedTroopMultiplier(attacker, 'troopHealth', now),
    troopDamage: raidStatueMultiplier(attacker, 'troopDamage') * raidTimedTroopMultiplier(attacker, 'troopDamage', now),
  };
  const mission = island ? createIslandRaid(base, squads, options) : createRaidMission(base.buildings, squads, options);
  return { cost, mission };
}

export function settleRaid(attacker, defender, now, departure, orders) {
  const level = headquartersProgressAt(attacker, attacker.buildings.find(b => b.type === 'hq'), now);
  const currentSquads = raidLandingSquads(attacker.landingCraft, level, now, departure.mission.troopBalance ?? 0);
  const autoRefill = attacker.troopBalance === troopBalanceRevision;
  // Paid map orders always run against the server's departure copy. A new
  // automatic-refill crew fitted while disconnected belongs to the harbour.
  const unchanged = sameRaidLoadout(currentSquads, departure.mission.squads, autoRefill);
  const canRefit = departure.mode === 'chart' && autoRefill && departure.mission.troopBalance === troopBalanceRevision;
  if (!unchanged && !canRefit)
    return { error: 'Your landing craft changed after leaving the harbour.' };
  const result = replayRaidOrders(departure.mission, orders);
  if (!result) return { error: 'These deployment or targeting orders could not be applied.' };
  if (unchanged) {
    removeRaidCasualties(attacker.landingCraft, result.losses);
    if (autoRefill) for (const craft of attacker.landingCraft) refillLandingCraft(craft, level, now);
  }
  const useCargo = departure.mode === 'chart';
  const loot = result.won ? takeLoot(attacker, defender, now, level, departure.lootCap, useCargo) : {};
  const rivalTier = result.won && departure.mode === 'chart' && departure.victoryBonus === true
    ? departure.victoryTier ?? headquartersProgressAt(defender, defender.buildings.find(b => b.type === 'hq'), now)
    : 0;
  const bonusLoot = raidLootBonus(attacker, loot, now, level, rivalTier, useCargo, departure.victoryMultiplier);
  const cargo = {};
  if (useCargo && result.won) {
    const capacity = headquartersStorage(level);
    for (const resource of materials) {
      const total = (loot[resource] ?? 0) + (bonusLoot[resource] ?? 0);
      const credit = Math.min(total, Math.max(0, bankCapacity(attacker, resource, capacity[resource], now) - attacker.res[resource]));
      attacker.res[resource] += credit;
      if (total > credit) cargo[resource] = total - credit;
    }
    if (Object.keys(cargo).length) {
      attacker.archipelago ??= {};
      const hold = attacker.archipelago.battleCargo ??= {};
      for (const [resource, amount] of Object.entries(cargo)) hold[resource] = (hold[resource] ?? 0) + amount;
    }
  } else {
    for (const [resource, bonus] of Object.entries(bonusLoot)) attacker.res[resource] += bonus;
  }
  const xp = result.won ? creditPlayerExperience(attacker, 50) : 0;
  const target = departure.mission.buildings.find(b => b.type === 'hq');
  const medals = result.won ? victoryMedals(attacker, Math.ceil(target.l * 1.42), now) : 0;
  return { ...result, cost: departure.cost, loot, ...(Object.keys(bonusLoot).length ? { bonusLoot } : {}), ...(Object.keys(cargo).length ? { cargo } : {}), xp, medals };
}
