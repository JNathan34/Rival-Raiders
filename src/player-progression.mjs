export function playerLevelFromXp(xp) {
  return Number.isSafeInteger(xp) && xp >= 0 ? 1 + Math.floor(xp / playerXpPerLevel) : 1;
}

const playerXpPerLevel = 100;
