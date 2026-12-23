const DAILY_QUEST_COUNT = 4;
const CIVIL_DAY_MS = 86_400_000;
const questMetrics = new Map();
const dailyQuestCatalog = new Map();
const questBuildingTypes = Object.keys(types).filter(activeBuildingType);
const questResources = { gold: 'gold', wood: 'wood', stone: 'stone', wheat: 'wheat', iron: 'iron' };
// Translate saved steps while keeping their targets, credited progress and claim state.
const retiredQuestSteps = new Map([
  ['new-armycamp', { former: 'build.armycamp', metric: 'build.defense', title: 'Raise a Defense' }],
  ['improve-armycamp', { former: 'upgrade.armycamp', metric: 'upgrade.defense', title: 'Upgrade a Defense' }],
  ['recruit-camp', { former: 'build.armycamp', metric: 'build.defense' }],
  ['expanded-garrison', { former: 'build.armycamp', metric: 'build.defense' }],
  ['garrison-improvements', { former: 'upgrade.armycamp', metric: 'upgrade.defense' }],
  ['new-forge', { former: 'build.forge', metric: 'build.army', title: 'Build for the Village Guard' }],
  ['improve-forge', { former: 'upgrade.forge', metric: 'upgrade.army', title: 'Refit a Support Building' }],
  ['new-statue', { former: 'build.statue', metric: 'build.lantern', title: 'Light a Village Path' }],
  ['improve-statue', { former: 'upgrade.statue', metric: 'build.flowerbed', title: 'Plant a Flower Border' }],
  ['new-builderhut', { former: 'build.builderhut', metric: 'build.economy', title: 'Build for the Economy' }],
  ['improve-builderhut', { former: 'upgrade.builderhut', metric: 'upgrade.economy', title: 'Upgrade the Economy' }],
  ['builder-district', { former: 'build.builderhut', metric: 'build.economy' }],
  ['guardian-path', { former: 'build.statue', metric: 'build.flowerbed' }],
  ['new-ironworks', { former: 'build.forge', metric: 'build.ironstorage' }],
  ['ironworks-refit', { former: 'upgrade.forge', metric: 'upgrade.ironstorage' }],
  ['foundry-shift', { former: 'upgrade.forge', metric: 'upgrade.ironstorage' }]
]);
const legacyQuestRewards = new Map([
  ['walls', { gold: 500, stone: 100, gems: 2 }],
  ['townhall', { gold: 1_000, wood: 250, gems: 3 }],
  ['forester', { gold: 600, wood: 120, gems: 3 }],
  ['frontier', { gold: 1_200, stone: 250, gems: 5 }]
]);

function migrateLegacyQuestRewards(raw, level, stats, claimed){
  if (Array.isArray(raw.pendingMilestones)) {
    return [...new Set(raw.pendingMilestones)].filter(id => legacyQuestRewards.has(id) && !claimed.includes(id));
  }
  if (Object.hasOwn(raw, 'dailyQuests')) return [];
  const earned = { walls: stats.wallsBuilt >= 5, townhall: level >= 2, forester: stats.treesCleared >= 3, frontier: stats.outskirtsCleared > 0 };
  return [...legacyQuestRewards.keys()].filter(id => earned[id] && !claimed.includes(id));
}

function pendingQuestRewards(){
  const total = {};
  for (const id of state.pendingMilestones) {
    for (const [key, amount] of Object.entries(legacyQuestRewards.get(id))) total[key] = (total[key] || 0) + amount;
  }
  return earnedResources(total);
}

for (const [key, name] of Object.entries(questResources)) {
  questMetrics.set(`gather.${key}`, { label: `Collect ${name}`, icon: key, volume: true });
}
for (const type of questBuildingTypes) {
  const building = types[type];
  if (building.yield) {
    questMetrics.set(`produce.${type}`, {
      label: `Collect ${questResources[building.yield]} from ${building.name} production`, icon: building.yield, volume: true
    });
  }
  if (type !== 'hq') questMetrics.set(`build.${type}`, { label: `${building.name} constructions`, icon: 'build' });
  if (buildingLevelCap(type) > 1) questMetrics.set(`upgrade.${type}`, { label: `${building.name} upgrades`, icon: 'upgrade' });
}
for (const [category, name] of Object.entries({ economy: 'Economy', defense: 'Defense', army: 'Military', decor: 'Decoration' })) {
  questMetrics.set(`build.${category}`, { label: `${name} constructions`, icon: 'build' });
  questMetrics.set(`upgrade.${category}`, { label: `${name} upgrades`, icon: 'upgrade' });
}
for (const [kind, label] of Object.entries({
  any: 'Clear obstacles', trees: 'Chop trees', boulders: 'Clear boulders', young: 'Chop young trees', mature: 'Chop mature trees',
  ancient: 'Chop ancient trees', oaks: 'Chop oaks', pines: 'Chop pines', outskirts: 'Chop trees at least 18 tiles from the island centre'
})) {
  questMetrics.set(`clear.${kind}`, { label, icon: kind === 'boulders' ? 'stone' : 'tree' });
}
questMetrics.set('trade.stone', { label: 'Trade for stone at the Market', icon: 'stone', volume: true });
questMetrics.set('trade.gold', { label: 'Earn gold through Market trades', icon: 'gold', volume: true });
questMetrics.set('train.guards', { label: 'Train village guards', icon: 'army' });

function defineDailyQuest(id, group, title, requirements) {
  dailyQuestCatalog.set(id, {
    id, group, title, icon: questMetrics.get(requirements[0][0]).icon,
    requirements: requirements.map(([metric, amount]) => ({ metric, amount }))
  });
}

for (const [id, title, metric, amount] of [
  ['gold-reserve', 'Fill the Treasury', 'gather.gold', 10_000],
  ['plank-delivery', 'Wood Delivery', 'gather.wood', 10_000],
  ['stone-supply', 'Supply the Masons', 'gather.stone', 1_500],
  ['wheat-harvest', 'The Wheat Harvest', 'gather.wheat', 5_000],
  ['iron-delivery', 'Iron for the Island', 'gather.iron', 5_000],
  ['mine-output', 'A Rich Vein', 'produce.mine', 6_000],
  ['quarry-output', 'Quarry Profits', 'produce.quarry', 4_000],
  ['sawmill-dispatch', 'Sawmill Dispatch', 'produce.lumber', 10_000],
  ['farm-output', 'Fresh from the Fields', 'produce.farm', 5_000],
  ['foundry-output', 'Fresh from the Smelter', 'produce.ironmine', 4_000],
  ['market-output', 'A Good Day for Trade', 'trade.gold', 4_000]
]) defineDailyQuest(id, 'gather', title, [[metric, amount]]);

for (const type of questBuildingTypes) {
  const { name, wall } = types[type];
  if (type !== 'hq') defineDailyQuest(`new-${type}`, 'building', wall ? 'Extend the Walls' : `Build · ${name}`, [[`build.${type}`, wall ? 5 : 1]]);
  if (buildingLevelCap(type) > 1) {
    defineDailyQuest(`improve-${type}`, 'building', wall ? 'Reinforce the Walls' : `Upgrade · ${name}`, [[`upgrade.${type}`, wall ? 4 : 1]]);
  }
}
for (const [id, title, metric, amount] of [
  ['economy-expansion', 'Grow the Economy', 'build.economy', 2],
  ['economy-improvements', 'Invest in Production', 'upgrade.economy', 2],
  ['defense-expansion', 'Raise the Defenses', 'build.defense', 3],
  ['defense-improvements', 'Strengthen the Defenses', 'upgrade.defense', 3],
  ['military-expansion', 'Room for Recruits', 'build.army', 2],
  ['military-improvements', 'Upgrade the Garrison', 'upgrade.army', 2],
  ['decoration-expansion', 'Dress Up the Village', 'build.decor', 3]
]) defineDailyQuest(id, 'building', title, [[metric, amount]]);

for (const [id, title, metric, amount] of [
  ['clear-grounds', 'Break New Ground', 'clear.any', 3],
  ['cut-back-woods', 'Clear the Treeline', 'clear.trees', 3],
  ['break-boulders', 'Break the Boulders', 'clear.boulders', 2],
  ['young-woods', 'Thin the Young Wood', 'clear.young', 3],
  ['mature-woods', 'Mature Timber', 'clear.mature', 2],
  ['ancient-woods', 'The Old Giants', 'clear.ancient', 1],
  ['oak-woods', 'The Oak Grove', 'clear.oaks', 2],
  ['pine-woods', 'Among the Pines', 'clear.pines', 2],
  ['far-woods', 'Beyond the Treeline', 'clear.outskirts', 2],
  ['stone-order', 'The Mason’s Order', 'trade.stone', 2_500],
  ['guard-recruits', 'Recruit the Watch', 'train.guards', 2]
]) defineDailyQuest(id, 'island', title, [[metric, amount]]);

// Each project has a different combination of actions drawn from normal island play.
for (const [id, title, ...requirements] of [
  ['trade-supplies', 'A Cargo of Coin and Timber', ['gather.gold', 5_000], ['gather.wood', 5_000]],
  ['builder-materials', 'Materials for the Builders', ['gather.wood', 4_000], ['gather.stone', 600]],
  ['harvest-festival', 'Harvest Festival', ['gather.wheat', 3_000], ['gather.gold', 3_000]],
  ['field-supplies', 'Supplies for the Fields', ['gather.wheat', 3_000], ['gather.wood', 3_000]],
  ['mason-pay', 'Pay the Masons', ['gather.gold', 4_000], ['gather.stone', 800]],
  ['farm-and-quarry', 'Work Before Supper', ['gather.wheat', 2_000], ['gather.stone', 600]],
  ['smith-pay', 'The Smith’s Wages', ['gather.gold', 5_000], ['gather.iron', 3_000]],
  ['iron-and-wood', 'Handles and Iron', ['gather.iron', 3_000], ['gather.wood', 3_000]],
  ['iron-and-stone', 'The Foundry Foundation', ['gather.iron', 2_500], ['gather.stone', 1_000]],
  ['iron-and-wheat', 'Feed the Foundry', ['gather.iron', 3_000], ['gather.wheat', 3_000]],
  ['mining-ledger', 'The Miners’ Ledger', ['produce.mine', 3_000], ['produce.quarry', 2_000]],
  ['trade-ledger', 'From Quarry to Counter', ['produce.quarry', 2_000], ['trade.gold', 2_000]],
  ['miners-lunch', 'Lunch for the Miners', ['produce.mine', 3_000], ['produce.farm', 2_500]],
  ['pit-props', 'Props for the Pit', ['produce.mine', 3_000], ['produce.lumber', 4_000]],
  ['veneer-and-ore', 'A Load for the Smith', ['produce.lumber', 3_000], ['produce.ironmine', 2_500]],
  ['ore-shipments', 'Double Ore Shipment', ['produce.mine', 3_000], ['produce.ironmine', 3_000]],
  ['saw-and-harvest', 'Mill and Meadow', ['produce.lumber', 4_000], ['produce.farm', 3_000]],
  ['trade-and-crops', 'The Market Harvest', ['trade.gold', 3_000], ['produce.farm', 2_000]],
  ['stone-and-sawmill', 'A Builder’s Delivery', ['trade.stone', 1_500], ['produce.lumber', 4_000]],
  ['trade-and-mine', 'Mine to Market', ['trade.stone', 1_000], ['produce.mine', 3_000]],
  ['timber-and-boulders', 'Timber and Boulder', ['clear.trees', 2], ['clear.boulders', 1]],
  ['young-and-mature', 'A Mixed Woodland', ['clear.young', 2], ['clear.mature', 1]],
  ['pine-and-oak', 'Two Kinds of Timber', ['clear.pines', 2], ['clear.oaks', 2]],
  ['outskirts-and-stone', 'Open the Outer Trail', ['clear.outskirts', 2], ['clear.boulders', 1]],
  ['ancient-and-young', 'New Growth, Old Roots', ['clear.ancient', 1], ['clear.young', 2]],
  ['mill-and-forest', 'From Forest to Mill', ['clear.trees', 2], ['produce.lumber', 2_000]],
  ['field-clearing', 'Clear for the Harvest', ['clear.trees', 2], ['produce.farm', 2_000]],
  ['gold-for-clearing', 'The Forester’s Purse', ['produce.mine', 2_000], ['clear.mature', 2]],
  ['stone-stockpile', 'Stone from Land and Sea', ['clear.boulders', 1], ['trade.stone', 1_500]],
  ['settler-homes', 'Make Room for Settlers', ['clear.trees', 2], ['build.cottage', 1]],
  ['farmstead', 'A New Farmstead', ['build.cottage', 1], ['build.farm', 1]],
  ['cottage-garden', 'A House and Garden', ['build.cottage', 1], ['build.flowerbed', 2]],
  ['lit-lanes', 'Light the New Lanes', ['build.cottage', 1], ['build.lantern', 2]],
  ['village-square', 'A Place to Gather', ['build.fountain', 1], ['build.lantern', 2]],
  ['garden-square', 'The Fountain Garden', ['build.fountain', 1], ['build.flowerbed', 2]],
  ['guardian-path', 'A Path in Bloom', ['build.flowerbed', 1], ['build.lantern', 2]],
  ['sawmill-yard', 'The Timber Yard', ['build.lumber', 1], ['build.woodstorage', 1]],
  ['quarry-yard', 'The Mason’s Yard', ['build.quarry', 1], ['build.stonestorage', 1]],
  ['mine-vault', 'From Mine to Vault', ['build.mine', 1], ['build.goldstorage', 1]],
  ['bunker-reserves', 'Below Ground', ['build.bunker', 1], ['build.stonestorage', 1]],
  ['new-ironworks', 'Open an Ore Depot', ['build.ironmine', 1], ['build.ironstorage', 1]],
  ['ironworks-refit', 'Refit the Ore Depot', ['upgrade.ironmine', 1], ['upgrade.ironstorage', 1]],
  ['builder-district', 'A Market District', ['build.economy', 1], ['build.market', 1]],
  ['upgrade-timber-yard', 'Modernise the Timber Yard', ['upgrade.lumber', 1], ['upgrade.woodstorage', 1]],
  ['upgrade-mason-yard', 'Modernise the Mason’s Yard', ['upgrade.quarry', 1], ['upgrade.stonestorage', 1]],
  ['upgrade-vault-route', 'Upgrade the Gold Route', ['upgrade.mine', 1], ['upgrade.goldstorage', 1]],
  ['upgrade-reserve', 'Strengthen the Reserve', ['upgrade.bunker', 1], ['upgrade.goldstorage', 1]],
  ['market-supplier', 'A Bigger Trading Post', ['upgrade.market', 1], ['trade.stone', 1_000]],
  ['farm-improvements', 'A Better Harvest', ['upgrade.farm', 1], ['produce.farm', 2_500]],
  ['new-mill-shift', 'A New Mill Shift', ['build.lumber', 1], ['produce.lumber', 2_000]],
  ['open-gold-vein', 'Open a New Vein', ['build.mine', 1], ['produce.mine', 2_500]],
  ['new-cut-face', 'A New Quarry Face', ['build.quarry', 1], ['clear.boulders', 1]],
  ['foundry-shift', 'Room for More Iron', ['upgrade.ironstorage', 1], ['produce.ironmine', 2_500]],
  ['watch-line', 'The Outer Watch', ['build.tower', 1], ['build.wall', 5]],
  ['cannon-line', 'The Cannon Line', ['build.cannon', 1], ['build.wall', 4]],
  ['defense-pair', 'Watch and Cannon', ['build.tower', 1], ['build.cannon', 1]],
  ['mortar-battery', 'The New Battery', ['build.cannon', 1], ['build.mortar', 1]],
  ['mortar-overwatch', 'Overwatch', ['build.tower', 1], ['build.mortar', 1]],
  ['refit-battery', 'Refit the Battery', ['upgrade.cannon', 1], ['upgrade.mortar', 1]],
  ['refit-watch', 'Refit the Watch', ['upgrade.tower', 1], ['upgrade.wall', 4]],
  ['clear-watch', 'A View from the Treeline', ['clear.outskirts', 1], ['build.tower', 1]],
  ['clear-walls', 'Space for a Wall', ['clear.young', 2], ['build.wall', 4]],
  ['recruit-barracks', 'Raise a New Company', ['build.barracks', 1], ['train.guards', 2]],
  ['recruit-camp', 'Staff the Defenses', ['build.defense', 1], ['train.guards', 2]],
  ['expanded-training', 'Expand Guard Training', ['upgrade.barracks', 1], ['train.guards', 3]],
  ['guard-rations', 'Rations for the Watch', ['produce.farm', 2_000], ['train.guards', 2]],
  ['guard-pay', 'Pay the Watch', ['trade.gold', 2_000], ['train.guards', 2]],
  ['guard-tower', 'Staff the Lookout', ['build.tower', 1], ['train.guards', 2]],
  ['expanded-garrison', 'Expand the Garrison', ['build.barracks', 1], ['build.defense', 1]],
  ['garrison-improvements', 'Refit the Garrison', ['upgrade.barracks', 1], ['upgrade.defense', 1]],
  ['hall-and-homes', 'A Growing Settlement', ['upgrade.hq', 1], ['build.cottage', 1]],
  ['hall-and-stores', 'A Greater Reserve', ['upgrade.hq', 1], ['upgrade.goldstorage', 1]],
  ['hall-and-watch', 'The Hall’s Lookout', ['upgrade.hq', 1], ['upgrade.tower', 1]]
]) defineDailyQuest(id, 'project', title, requirements);

function dailyQuestDay(now = Date.now()) {
  const date = new Date(now);
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / CIVIL_DAY_MS;
}

function dailyQuestResetAt(day) {
  const date = new Date(day * CIVIL_DAY_MS);
  return new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1).getTime();
}

function dailyQuestDefinition(id) {
  const current = dailyQuestCatalog.get(id);
  if (current) return current;
  const retired = retiredQuestSteps.get(id);
  if (retired?.title) {
    const { title, metric } = retired;
    return { id, title, group: 'building', icon: questMetrics.get(metric).icon, requirements: [{ metric }] };
  }
}

function normalizeDailyQuests(raw, now) {
  if (!Number.isInteger(raw?.day) || raw.day < 0 || raw.day > dailyQuestDay(now) + 1 ||
      !Number.isSafeInteger(raw.level) || raw.level < 1 || raw.quests?.length !== DAILY_QUEST_COUNT || !Array.isArray(raw.quests)) return null;
  const quests = [], offered = {};
  for (const id of dailyQuestCatalog.keys()) {
    const day = raw.offered?.[id];
    if (Number.isInteger(day) && day >= 0 && day <= raw.day) offered[id] = day;
  }
  const seen = new Set();
  for (const saved of raw.quests) {
    const definition = dailyQuestDefinition(saved?.id);
    if (!definition || seen.has(saved.id) || !Array.isArray(saved.steps) || saved.steps.length !== definition.requirements.length) return null;
    const retired = retiredQuestSteps.get(saved.id);
    const steps = [];
    for (const [index, { metric }] of definition.requirements.entries()) {
      const step = saved.steps[index];
      if (!step || !Number.isSafeInteger(step.target) || step.target < 1) return null;
      const formerMarketOutput = step.metric === 'produce.market' && metric === 'trade.gold';
      if (step.metric !== metric && !formerMarketOutput &&
          !(retired && retired.former === step.metric && retired.metric === metric)) return null;
      const progress = Number.isSafeInteger(step.progress) ? Math.min(step.target, Math.max(0, step.progress)) : 0;
      steps.push({ metric, target: step.target, progress });
    }
    const claimed = saved.claimed === true && steps.every(step => step.progress >= step.target);
    quests.push({ id: saved.id, steps, claimed });
    offered[saved.id] = raw.day;
    seen.add(saved.id);
  }
  return { day: raw.day, level: raw.level, quests, offered };
}

function clearanceQuestMetrics(node) {
  const metrics = ['clear.any'];
  if (node.type === 'shrub') return metrics;
  if (node.type === 'rock') return [...metrics, 'clear.boulders'];
  metrics.push('clear.trees', `clear.${node.size}`, node.type === 'pine' ? 'clear.pines' : 'clear.oaks');
  if (treeDistance(node) >= OUTSKIRTS_DISTANCE) metrics.push('clear.outskirts');
  return metrics;
}

function dailyQuestAvailability(level, now = Date.now()) {
  const limits = new Map(), counts = new Map();
  const headquarters = headquartersProgress();
  const add = (key, amount) => limits.set(key, (limits.get(key) || 0) + amount);
  // Budget continuous collection against the island's actual production, without requiring one giant withdrawal.
  const minutes = Math.min(720, 90 + (level - 1) * 9);
  for (const b of state.buildings) {
    const type = types[b.type];
    counts.set(b.type, (counts.get(b.type) || 0) + 1);
    if (type.yield && producerUnlocked(b.type)) {
      const output = productionRate(b.type, b.l) * minutes / 60;
      add(`produce.${b.type}`, output);
      add(`gather.${type.yield}`, output);
    }
    const quote = upgradeQuote(b.type, b.l);
    if (!quote.maxed && quote.requiredProgress <= headquarters) {
      add(`upgrade.${b.type}`, 1);
      add(`upgrade.${type.category}`, 1);
    }
  }
  for (const type of questBuildingTypes) {
    const { unlock, category } = types[type];
    if (type === 'hq' || unlock > headquarters) continue;
    const room = Math.min(buildingCountLimit(type, headquarters) - (counts.get(type) || 0), 1200 - state.buildings.length);
    if (room > 0) {
      add(`build.${type}`, room);
      add(`build.${category}`, room);
    }
  }
  const army = armyInfo();
  add('train.guards', Math.max(0, army.capacity - army.count));
  const goldBudget = state.res.gold + (limits.get('gather.gold') || 0);
  let forestWood = 0, boulderStone = 0;
  for (const node of nodeMap.values()) {
    if (!obstacleById(node.id)) continue;
    const { cost, reward } = obstacleInfo(node);
    if (cost.gold > goldBudget) continue;
    for (const metric of clearanceQuestMetrics(node)) add(metric, 1);
    forestWood += reward.wood || 0;
    boulderStone += reward.stone || 0;
  }
  add('gather.wood', Math.min(forestWood, Math.floor(goldBudget / 14)));
  add('gather.stone', Math.min(boulderStone, Math.floor(goldBudget / 650) * 35));
  const market = sandboxResources ? null : marketplaceBoard(now);
  if (market) {
    for (const { payment, price, reward, amount, remaining } of marketplaceOffers(market)) {
      const available = state.res[payment] + (limits.get(`gather.${payment}`) || 0);
      const output = Math.min(remaining, Math.floor(available / price)) * amount;
      if (reward === 'gold' || reward === 'stone') add(`trade.${reward}`, output);
      add(`gather.${reward}`, output);
    }
  }
  return limits;
}

function dailyQuestTarget(requirement, level, limit) {
  const volume = questMetrics.get(requirement.metric).volume;
  const multiplier = volume ? Math.min(160, 1 + ((level - 1) / 7) ** 2) : 1 + Math.min(2, (level - 1) / 30);
  const amount = Math.min(limit, Math.round(requirement.amount * multiplier));
  const step = volume && amount >= 100 ? 10 ** (Math.floor(Math.log10(amount)) - 1) : 1;
  return Math.floor(amount / step) * step;
}

function createDailyQuestBoard(day, previous, now) {
  const level = playerLevel(), limits = dailyQuestAvailability(level, now);
  const offered = { ...previous?.offered };
  const choices = [...dailyQuestCatalog.values()].flatMap((definition, index) => {
    const steps = definition.requirements.map(requirement => ({
      metric: requirement.metric, target: dailyQuestTarget(requirement, level, limits.get(requirement.metric) || 0), progress: 0
    }));
    if (steps.some(step => step.target < 1)) return [];
    return [{ id: definition.id, group: definition.group, steps, order: rand(day, index, 29) }];
  });
  choices.sort((a, b) => (offered[a.id] ?? -1) - (offered[b.id] ?? -1) || a.order - b.order);
  const fresh = choices.filter(quest => (offered[quest.id] ?? -1) < day - 1);
  const pool = fresh.length >= DAILY_QUEST_COUNT ? fresh : choices;
  const quests = [], metrics = new Set();
  function pick(group) {
    const options = group ? pool.filter(quest => quest.group === group) : pool;
    const chosen = options.find(quest => quest.steps.every(step => !metrics.has(step.metric))) || options[0];
    if (!chosen) return false;
    quests.push({ id: chosen.id, steps: chosen.steps, claimed: false });
    offered[chosen.id] = day;
    for (const step of chosen.steps) metrics.add(step.metric);
    pool.splice(pool.indexOf(chosen), 1);
    return true;
  }
  for (const group of ['gather', 'building', 'island', 'project']) pick(group);
  while (quests.length < DAILY_QUEST_COUNT && pick()) { /* Fill any unavailable category. */ }
  return { day, level, quests, offered };
}

function ensureDailyQuests(now = Date.now()) {
  const day = dailyQuestDay(now);
  if (!state.dailyQuests || state.dailyQuests.day < day) state.dailyQuests = createDailyQuestBoard(day, state.dailyQuests, now);
  return state.dailyQuests;
}

function recordDailyQuestProgress(amounts, at = Date.now()) {
  const board = ensureDailyQuests(at);
  if (board.day !== dailyQuestDay(at)) return;
  for (const quest of board.quests) {
    if (quest.claimed) continue;
    for (const step of quest.steps) step.progress = Math.min(step.target, step.progress + (amounts[step.metric] || 0));
  }
}

function recordBuildingQuestProgress(type, upgrading, count, at) {
  const action = upgrading ? 'upgrade' : 'build';
  recordDailyQuestProgress({ [`${action}.${type}`]: count, [`${action}.${types[type].category}`]: count }, at);
}

function dailyQuestReady(quest) {
  return !quest.claimed && quest.steps.every(step => step.progress >= step.target);
}

function dailyQuestReward(quest, level) {
  const materials = { gather: ['wood', 100], building: ['gold', 190], island: [resourceUnlocked('stone')?'stone':'wood', 85], project: ['gold', 240] };
  const [key, base] = materials[dailyQuestDefinition(quest.id).group];
  const scale = 1 + Math.min(18, (level - 1) / 5);
  const gems = 1 + Math.min(7, Math.floor((level - 1) / 12)) + quest.steps.length - 1;
  return earnedResources({ [key]: Math.round(base * scale / 10) * 10, gems });
}
