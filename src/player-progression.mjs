// Keep earned XP intact. Each level costs more until the late-game ceiling.
const playerXpStart = 100;
const playerXpStep = 65;
const playerXpStepCap = 1200;
const playerXpGrowingLevels = Math.ceil((playerXpStepCap - playerXpStart) / playerXpStep);

export function playerXpThreshold(level) {
  const paidLevels = Math.max(0, Math.floor(level) - 1);
  const growing = Math.min(paidLevels, playerXpGrowingLevels);
  return growing * playerXpStart + playerXpStep * growing * (growing - 1) / 2
    + (paidLevels - growing) * playerXpStepCap;
}

export function playerLevelFromXp(xp) {
  if (!Number.isSafeInteger(xp) || xp < 0) return 1;
  const lateLevel = playerXpGrowingLevels + 1;
  const lateStart = playerXpThreshold(lateLevel);
  if (xp >= lateStart) return lateLevel + Math.floor((xp - lateStart) / playerXpStepCap);
  let low = 1, high = lateLevel;
  while (low + 1 < high) {
    const target = Math.floor((low + high) / 2);
    if (playerXpThreshold(target) <= xp) low = target;
    else high = target;
  }
  return low;
}

export function playerXpProgress(raw) {
  const xp = Number.isSafeInteger(raw) && raw >= 0 ? raw : 0;
  const level = playerLevelFromXp(xp);
  const initial = playerXpThreshold(level), next = playerXpThreshold(level + 1);
  return { level, xp, earned: xp - initial, needed: next - initial, left: next - xp };
}

export const medalGroups = [
  ['Private',0,10,20],['Corporal',40,60,80],['Sergeant',100,120,140],
  ['Cadet',170,200,230],['Lieutenant',260,290,320],['Captain',350,380,410],
  ['Major',450,490,530],['Colonel',600,670,740],['Brigadier',820,900,1000],
  ['General',1100,1200,1300],['Marshal',1400,1500,1600],['Legend',1725,1850,2000]
];
export const medalRanks = medalGroups.flatMap(([name,...levels]) =>
  levels.map((threshold,i)=>[threshold,name+' '+['I','II','III'][i]]));
export const medalsPerChest = 5;
export const dailyCrateLimit = 8;
export function medalProgress(raw, now = Date.now()) {
  const count = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
  const total = count(raw?.total);
  const resetAt=count(raw?.resetAt)>now?raw.resetAt:0;
  const today=resetAt?Math.min(dailyCrateLimit,count(raw.today)):0;
  return {total,progress:Math.min(total,medalsPerChest,count(raw?.progress)),claims:count(raw?.claims),today,resetAt};
}
export function medalRank(total) {
  return medalRanks.findLastIndex(([threshold]) => total >= threshold);
}
export function victoryMedalCount(difficulty) {
  return difficulty >= 28 ? 3 : difficulty >= 12 ? 2 : 1;
}
export function victoryMedals(village, difficulty, now) {
  const medals = victoryMedalCount(difficulty);
  const record = medalProgress(village.medals,now);
  record.total = Math.min(Number.MAX_SAFE_INTEGER,record.total+medals);
  if(record.today<dailyCrateLimit)record.progress = Math.min(medalsPerChest,record.progress+medals);
  village.medals = record;
  return medals;
}

// Shared baseline for NPC camps and the minimum paid player-raid payout.
export function npcRaidGoldCost(tier) {
  return 80 + tier * 75;
}
export function npcRaidMaterialRewards(tier, multiplier = 1, roll = 1) {
  const amount = base => Math.round(base * multiplier * roll / 10) * 10;
  return {
    gold: amount(105 + tier * tier * 42 + 2 * npcRaidGoldCost(tier)),
    wood: amount(80 + tier * tier * 29),
    stone: amount(40 + tier * tier * 18),
    iron: amount(20 + tier * tier * 9),
  };
}

export function creditPlayerExperience(village, amount) {
  const before = Number.isSafeInteger(village.playerXp) && village.playerXp >= 0 ? village.playerXp : 0;
  village.playerXp = Math.min(Number.MAX_SAFE_INTEGER, before + amount);
  return village.playerXp - before;
}
