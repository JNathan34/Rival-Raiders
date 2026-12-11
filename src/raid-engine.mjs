import { landingTroopRoster, troopBalanceRevision, landingSquadCapacity, landingCraftLevel, landingCraftUpgradeTarget, gunboatAbilities, gunboatAbilityTier, gunboatDamageScale, gunboatEnergy, gunboatMedkitPulses, gunboatMedkitPulseSeconds } from './raider-roster.mjs';
import { mineRules } from './mine-rules.mjs';
import { defenseStatsFor, raidFieldDistance, raidFieldScale } from './defense-stats.mjs';

export const raidTickSeconds = 0.2;
export const raidTickLimit = 600;
export const raidOrderLimit = 96;
const previousLandingLanes = [
  { name: 'West beach', x: 3, y: 11.7 },
  { name: 'Main beach', x: 8.5, y: 12.2 },
  { name: 'East beach', x: 11.7, y: 8.5 },
];
const beachLanes = [['West beach',2.25],['Main beach',6.05],['East beach',9.85]];
export const raidLandingBand = {left:.85,right:11.2,inland:2.2,seaward:.4};
export const raidApproachTicks = 10;
export const raidLandingVersion = 2;
export const raidBuildingEnergy = 3;
export const raidMineRange = .65;
export const raidProject = (x,y) => [(x-y)*32,(x+y-12)*16];
export const raidDefenseRange = building=>building?.defense?.[1]??building?.mineTrigger??(building?.mine?raidMineRange:0);
export const raidDefenseMinimum = building=>building?.defense?.[4]??0;
export const raidDefenseDps = building=>building.defenseDps??
  Math.round(building.defense[0]/((building.defense[2]+1)*raidTickSeconds));
export const raidMineBlastRadius = building=>building?.mineSplash??(building?.mine ? .85 : 0);

export function raidBeachEdge(x,seed=53) {
  const cove=seed%3===0?-.54*Math.cos((x-6)*.4):seed%3===1?.43*Math.cos((x-3)*.45):.44*Math.sin(x*.38);
  return 12.25+cove+0.32*Math.sin(x*.61+seed*.73)+0.19*Math.sin(x*1.12+seed*.24);
}

export function raidLandingZones(seed=53) {
  return beachLanes.map(([name,x]) => {
    const shore=raidBeachEdge(x,seed);
    return {name,x,y:shore-1.02,shore};
  });
}

export function raidLandingPoint(x,y,seed) {
  const {left,right,inland,seaward}=raidLandingBand;
  const shore=raidBeachEdge(x,seed);
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<left||x>right||y<shore-inland||y>shore+seaward)return null;
  return {x,y,shore};
}

export function raidRampExit(squad,landing,seed,index) {
  const columns=squad.type==='tank'?1:Math.ceil(squad.count/8);
  const row=Math.floor(index/columns),width=Math.min(columns,squad.count-row*columns);
  const cx=landing.x+((width-1)/2-index%columns)*.15;
  return {cx,cy:raidBeachEdge(cx,seed)-.32,tick:squad.arrivesAt+row};
}

function raidSupplyPlots(buildings,seed,tier,count){
  const sites=[[2.4,6.8],[7.7,5.2],[8.7,7.4],[5.3,9.1],[6.3,5.7],[3.6,4.9],
    [9.4,4.3],[3.1,8.4],[7.5,8.8],[5.5,7.3],[4.2,5.9],[8.8,3.6],[2.5,3.6],[9.5,9.2]];
  const shift=Math.abs(seed)%sites.length,plots=[];
  const size=1.05,margin=.23,health=100+Math.min(80,Math.max(0,tier-1)*11);
  for(let i=0;i<sites.length&&plots.length<count;i++){
    const [across,y]=sites[(i*5+shift)%sites.length];
    const x=seed%2?across:12-size-across;
    if(y+size+.2>raidBeachEdge(x+size/2,seed)-raidLandingBand.inland)continue;
    if([...buildings,...plots].some(b=>x<b.x+b.size+margin&&x+size+margin>b.x&&y<b.y+b.size+margin&&y+size+margin>b.y))continue;
    plots.push({
      id:buildings.length+plots.length,type:'raidSupplies',l:1+(shift+plots.length)%3,
      x,y,size,mag:1,r:0,cx:x+size/2,cy:y+size/2,radius:size*.44,health,maxHealth:health
    });
  }
  return plots;
}

// The raid clock approximates 0.35 s between rockets, then waits 5 s after the salvo.
const rocketSalvoGaps = [2,2,1,2,2,25];
const troopRange = { tank: 3.1, nyx: 3.5, rocketeer: 3.15, grenadier: 2.65, gunner: 2.25, medic: 2.35, talon: 2.05, flint: 3, mara: 2.9 };
const variants = { tank: 0.61, valka: 0.74, talon: 1.45, cove: 0.82 };
const footprint = {
  hq: 3, cottage: 2, farm: 2, lumber: 2, quarry: 2, ironmine: 2, mine: 2, barracks: 2,
  rocketlauncher: 2, goldstorage: 2, woodstorage: 2, stonestorage: 2, ironstorage: 2,
  bunker: 2, armycamp: 2, radar: 2, sculptor: 2, statuestorage: 2, market: 2,
  builderhut: 2, fountain: 2,
};
const distance = (a, b) => Math.hypot(a.cx - b.cx, a.cy - b.cy);

export function raidLandingSquads(crafts, progress, now = Date.now(), revision = troopBalanceRevision) {
  const roster = landingTroopRoster(revision);
  return crafts.flatMap(craft => {
    const { berth, buildEndsAt, squad } = craft;
    const level = landingCraftLevel(craft, progress, revision);
    const target = landingCraftUpgradeTarget(craft, level);
    const capacityLevel = target && buildEndsAt <= now ? target : level;
    const troop = Object.hasOwn(roster, squad?.type) && roster[squad.type];
    return troop && squad.count > 0 && squad.count <= landingSquadCapacity(squad.type,capacityLevel,revision) &&
      troop.unlock <= progress && !(!target && buildEndsAt > now)
      ? [{ berth, type: squad.type, count: squad.count }] : [];
  });
}

export function createRaidMission(layout, squads, options = {}) {
  const {
    charted = false, tier = 1, resource = false, troopHealth = 1, troopDamage = 1,
    defenseHealth = 1, defenseDamage = 1, troopBalance = troopBalanceRevision,
  } = options;
  const buildings = layout.filter(b => !b.building && !b.stored);
  const left = Math.min(...buildings.map(b => b.x));
  const top = Math.min(...buildings.map(b => b.y));
  const field = Math.max(10, ...buildings.map(b => Math.max(b.x - left, b.y - top) + (footprint[b.type] || 1)));
  const scale = 9 / field;
  const threat = charted ? (resource ? 1.02 : tier === 1 ? 0.62 : 0.85) : 1;
  const shoreSeed=options.seed??53;
  const plots=buildings.map((b,id)=>{
    const size = footprint[b.type] || 1;
    const mag = charted ? 1 : scale;
    const x = charted ? b.x : 1 + (b.x - left) * mag;
    const y = charted ? b.y : 1 + (b.y - top) * mag;
    const weapon = defenseStatsFor(b.type,b.l,defenseHealth,defenseDamage);
    const mine = mineRules[b.type];
    const mineLevel = mine ? Math.max(0,Math.min(b.l-1,mine.damage.length-1)) : 0;
    const level = 1.2 ** ((b.type === 'hq' ? options.hqProgress ?? b.l : b.l) - 1);
    const health = weapon?.health??Math.ceil((b.type === 'hq' ? charted ? 530 : 810 : b.type === 'wall' ? 110 : 100) *
      level * threat);
    const period=weapon?Math.round(weapon.interval/raidTickSeconds):0;
    const shots=b.type==='rocketlauncher'?rocketSalvoGaps.length:1;
    return {
      id, type: b.type, l: b.l, x, y, mag, size:size*mag, r:b.r===1?1:0,
      cx: x + size * mag / 2, cy: y + size * mag / 2, radius: size * mag * 0.44,
      health, maxHealth: health, delay: id % 5,
      ...(weapon?{
        defenseDps:weapon.damage,defenseReach:weapon.reach,shockDuration:weapon.shockDuration,
        defense:[weapon.damage*period*raidTickSeconds/shots,raidFieldDistance(weapon.range),period-1,
          raidFieldDistance(weapon.splash??0),raidFieldDistance(weapon.minimum??0)]
      }:{}),
      ...(mine?{mine:mine.damage[mineLevel],mineTrigger:mine.trigger,mineSplash:mine.splash,
        mineFuse:Math.max(1,Math.round(mine.fuse/raidTickSeconds)),mineStun:mine.stun?.[mineLevel]??0}:{}),
    };
  });
  if(options.supplies)plots.push(...raidSupplyPlots(plots,shoreSeed,tier,charted?Math.min(6,4+Math.floor(tier/4)):3));
  return {
    rulesVersion:raidLandingVersion, squads, troopHealth, troopDamage, troopBalance, shoreSeed, landings:raidLandingZones(shoreSeed),
    ...(options.gunboat?{gunboat:{...options.gunboat,abilityLevels:{...options.gunboat.abilityLevels}}}:{}),
    buildings:plots,
  };
}

export function createRaidState(mission, animated = true) {
  const buildings = mission.buildings.map(b => ({ ...b }));
  const walls = new Map(), ground = new Map();
  if(mission.landings)for(const building of buildings){
    if(building.mine||building.type==='raidSupplies')continue;
    for(let x=Math.floor(building.x-.14);x<=Math.floor(building.x+building.size+.14);x++){
      for(let y=Math.floor(building.y-.14);y<=Math.floor(building.y+building.size+.14);y++){
        const key=x*32+y,cell=ground.get(key)??[];
        cell.push(building);ground.set(key,cell);
      }
    }
  }
  for (const wall of buildings.filter(b => b.type === 'wall')) {
    const key = Math.floor(wall.cx) * 32 + Math.floor(wall.cy);
    const plot = walls.get(key) ?? [];
    plot.push(wall);
    walls.set(key, plot);
  }
  return {
    ...mission, buildings, squads: mission.squads.map(s => ({ ...s })),
    structures: buildings.filter(b => !b.mine), defenses: buildings.filter(b => b.defense || b.mine), walls,ground,
    headquarters: buildings.find(b => b.type === 'hq'),
    troops: [], projectiles:[], effects: animated ? [] : null, tick: 0, focus: null, result: null, orderCount: 0,
    energy:mission.gunboat?gunboatEnergy(mission.gunboat.level):0, supportUses:{}, supportZones:[], rewarded:0,
  };
}

function endRaid(raid, reason) {
  const losses = {};
  for (const troop of raid.troops) {
    if (troop.berth && troop.health <= 0) losses[troop.berth] = (losses[troop.berth] || 0) + 1;
  }
  raid.result = {
    won: reason === 'victory', reason, losses,
    casualties: Object.values(losses).reduce((total, amount) => total + amount, 0),
  };
}

export function raidAbilityCost(raid, ability) {
  const spec=typeof ability==='string'&&Object.hasOwn(gunboatAbilities,ability)&&gunboatAbilities[ability];
  return spec&&raid.gunboat?.hq>=spec.hq?spec.cost+spec.reuse*(raid.supportUses[ability]||0):Infinity;
}

export function raidAbilityTarget(raid,x,y) {
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>120||y<0)return false;
  return y<=Math.floor(raidBeachEdge(x/10,raid.shoreSeed)*10);
}

export function raidDeploymentEnergy(raid,squad) {
  return raid.gunboat&&squad?.type==='tank'?squad.count*2:0;
}

const legacySupportRadius={artillery:.65,flare:.36,medkit:1.45,shock:1.52,barrage:.56,smoke:1.42,critters:.65};
export function raidSupportRadius(raid,type){
  const ability=gunboatAbilities[type];
  return raid.gunboat?.abilityLevels?raidFieldDistance(ability.spread??ability.radius):legacySupportRadius[type];
}
export const raidGunboatPosition = raid=>({cx:7.65,cy:raidBeachEdge(6.05,raid.shoreSeed)+7.5});

function castSupport(raid,{ability,x,y,target}){
  const cost=raidAbilityCost(raid,ability);
  if(cost>raid.energy||!raidAbilityTarget(raid,x,y))return false;
  const building=raid.buildings[target];
  if(target!==undefined&&(ability!=='flare'||!Number.isInteger(target)||!building||
      building.mine||building.health<=0||Math.hypot(building.cx-x/10,building.cy-y/10)>building.radius+.2))return false;
  raid.energy-=cost;
  raid.supportUses[ability]=(raid.supportUses[ability]||0)+1;
  const point={cx:building?.cx??x/10,cy:building?.cy??y/10};
  const origin=raidGunboatPosition(raid);
  const spec=gunboatAbilities[ability],modern=!!raid.gunboat.abilityLevels;
  const value=modern?gunboatAbilityTier(ability,raid.gunboat.abilityLevels[ability]??1).value:undefined;
  const launch=(cx,cy,delay)=>raid.projectiles.push({
    x:origin.cx,y:origin.cy,cx,cy,from:raid.tick+delay,until:raid.tick+delay+(modern?spec.flight:5),
    kind:'support',type:ability,target,...(modern?{value}:{})
  });
  if(ability==='barrage'){
    for(let i=0;i<spec.shots;i++){
      const angle=i*2.39996323,radius=(modern?raidSupportRadius(raid,ability):1.55)*Math.sqrt(i/(spec.shots-1));
      launch(point.cx+Math.cos(angle)*radius,point.cy+Math.sin(angle)*radius,
        modern?Math.round(i*.3/raidTickSeconds):Math.floor(i/2));
    }
  }else launch(point.cx,point.cy,0);
  return true;
}

export function issueRaidOrder(raid, order) {
  if (raid.result || !order || order.tick !== raid.tick || raid.orderCount >= raidOrderLimit) return false;
  if (order.kind !== 'retreat' && raid.orderCount === raidOrderLimit - 1) return false;
  if (order.kind === 'deploy') {
    const squad = raid.squads.find(s => s.berth === order.berth);
    const lane = (raid.landings??previousLandingLanes)[order.lane];
    const cost=raidDeploymentEnergy(raid,squad);
    if (!squad || squad.deployed || !Number.isInteger(order.lane) || !lane || cost>raid.energy) return false;
    if(order.x!==undefined||order.y!==undefined){
      const x=order.x/100;
      if(!raid.landings||!Number.isInteger(order.x)||x<raidLandingBand.left||x>raidLandingBand.right)return false;
      const shore=raidBeachEdge(x,raid.shoreSeed);
      const y=order.y===undefined?shore-1.02:order.y/100;
      if(order.y!==undefined&&(!Number.isInteger(order.y)||!raidLandingPoint(x,y,raid.shoreSeed)))return false;
      squad.landing={x,y:Math.min(y,shore-.22),shore,flagY:y};
    }
    raid.energy-=cost;
    squad.deployed = true;
    squad.lane = order.lane;
    squad.deployedAt = raid.tick;
    squad.arrivesAt=raid.tick+(raid.landings?raidApproachTicks:0);
    if(!raid.landings)landRaidSquad(raid,squad,lane);
  } else if (order.kind === 'focus') {
    // Raids already recorded by the server can still replay their original orders.
    if (raid.rulesVersion || raid.gunboat || !Number.isInteger(order.target) || order.target === raid.focus || raid.buildings[order.target]?.health <= 0 ||
        !raid.buildings[order.target] || raid.buildings[order.target].mine) return false;
    raid.focus = order.target;
  } else if(order.kind==='support'){
    if(!castSupport(raid,order))return false;
  } else if (order.kind === 'retreat') {
    if (!raid.squads.some(s=>s.deployed)&&!Object.keys(raid.supportUses).length) return false;
    endRaid(raid, 'retreat');
  } else return false;
  raid.orderCount++;
  return true;
}

function landRaidSquad(raid,squad,lane) {
  // Departures already saved with the original rules still land the whole squad together.
  const staged=raid.rulesVersion>=raidLandingVersion&&!!raid.landings;
  const first=squad.released??0;
  const revision=raid.troopBalance??0;
  const troop=landingTroopRoster(revision)[squad.type],legacy=revision===0;
  const health=Math.round(troop.health*raid.troopHealth);
  const interval=legacy?1:troop.interval;
  const attackTicks=legacy?(squad.type==='tank'||squad.type==='grenadier'?8:squad.type==='gunner'?3:5):
    Math.round(interval/raidTickSeconds);
  const damage=troop.damage*interval*raid.troopDamage;
  const heal=legacy?55:(troop.healing??0)*interval;
  const healOnHit=legacy?0:(troop.healOnHit??0);
  const range=troop.range!==undefined?troop.range*raidFieldScale:
    !legacy&&squad.type==='valka'?.9:(troopRange[squad.type]??1.75);
  const pace=troop.speed!==undefined?troop.speed*raidFieldScale*raidTickSeconds:
    .155*(variants[squad.type]??1);
  const columns=squad.type==='tank'?1:Math.min(squad.count,6);
  const spacing=squad.type==='tank'?.5:.23;
  let i=first;
  for(;i<squad.count;i++){
    const exit=staged?raidRampExit(squad,lane,raid.shoreSeed,i):null;
    if(exit?.tick>raid.tick)break;
    const width=Math.min(columns,squad.count-Math.floor(i/columns)*columns);
    const offset=(i%columns-(width-1)/2)*spacing,row=Math.floor(i/columns)*spacing;
    const oldOffset=(i%4-1.5)*.29,oldRow=Math.floor(i/4)*.29;
    const cx=lane.x+(raid.landings?offset:oldOffset+oldRow);
    const cy=lane.y+(raid.landings?-row:-oldOffset+oldRow);
    const landingTarget=exit?{cx,cy:Math.min(cy,raidBeachEdge(cx,raid.shoreSeed)-.18)}:null;
    const canForm=landingTarget&&canMoveOnIsland(raid,landingTarget.cx,landingTarget.cy);
    raid.troops.push({
      berth:squad.berth,type:squad.type,
      cx:exit?.cx??cx,cy:exit?.cy??cy,
      ...(exit&&raid.effects?{fromX:exit.cx,fromY:exit.cy}:{}),
      ...(canForm?{landingTarget}:{}),
      maxHealth:health,health,damage,attackTicks,heal,healOnHit,
      range,pace,delay:i%4,heading:-Math.PI/2,
    });
  }
  squad.released=i;
  squad.landed=i===squad.count;
  if(!first&&i)raidEffect(raid,{cx:lane.x,cy:lane.shore??lane.y},{cx:lane.x,cy:lane.y},'landing');
}

function closest(origin, choices, minRange=0) {
  let nearest, minimum = Infinity;
  const deadZone = minRange ** 2;
  for (const choice of choices) {
    if (choice.health <= 0) continue;
    const d = (origin.cx - choice.cx) ** 2 + (origin.cy - choice.cy) ** 2;
    if (d >= deadZone && d < minimum) { nearest = choice; minimum = d; }
  }
  return nearest;
}

function canMoveOnIsland(raid,x,y){
  if(!raid.landings)return true;
  if(x<.12||x>12.05||y<.12||y>raidBeachEdge(x,raid.shoreSeed)-.1)return false;
  const cell=raid.ground.get(Math.floor(x)*32+Math.floor(y));
  return !cell?.some(b=>b.health>0&&x>b.x-.11&&x<b.x+b.size+.11&&y>b.y-.11&&y<b.y+b.size+.11);
}

function advanceTroop(raid,troop, target, pace=troop.pace??.155) {
  const dx = target.cx - troop.cx, dy = target.cy - troop.cy;
  const length = Math.hypot(dx, dy);
  if (length < 0.05) return;
  const speed = Math.min(length, pace);
  const vx=dx/length*speed,vy=dy/length*speed;
  if(canMoveOnIsland(raid,troop.cx+vx,troop.cy+vy)){
    troop.cx+=vx;troop.cy+=vy;return;
  }
  const sign=troop.detour||1;
  for(const side of [sign,-sign])for(const turn of [1,1.56,2.18]){
    const angle=turn*side,c=Math.cos(angle),s=Math.sin(angle);
    const x=troop.cx+vx*c-vy*s,y=troop.cy+vx*s+vy*c;
    if(canMoveOnIsland(raid,x,y)){
      troop.cx=x;troop.cy=y;troop.detour=side;return;
    }
  }
}

function blockingWall(troop, target, walls) {
  if (!walls.size || target.type === 'wall') return target;
  const dx = target.cx - troop.cx, dy = target.cy - troop.cy;
  const length = dx ** 2 + dy ** 2;
  if (!length) return target;
  let blocker, nearest = Math.min(1, (troop.range + 0.75) / Math.sqrt(length));
  const x0 = Math.floor(Math.min(troop.cx, troop.cx + nearest * dx) - 0.65);
  const x1 = Math.floor(Math.max(troop.cx, troop.cx + nearest * dx) + 0.65);
  const y0 = Math.floor(Math.min(troop.cy, troop.cy + nearest * dy) - 0.65);
  const y1 = Math.floor(Math.max(troop.cy, troop.cy + nearest * dy) + 0.65);
  for (let bx = x0; bx <= x1; bx++) for (let by = y0; by <= y1; by++) {
    const plot = walls.get(bx * 32 + by);
    if (!plot) continue;
    for (const wall of plot) {
      if (wall.health <= 0) continue;
      const x = wall.cx - troop.cx, y = wall.cy - troop.cy;
      const along = (dx * x + dy * y) / length;
      if (along > 0 && along < nearest && (x - along * dx) ** 2 + (y - along * dy) ** 2 < (wall.radius + 0.17) ** 2) {
        blocker = wall;
        nearest = along;
      }
    }
  }
  return blocker || target;
}

function raidEffect(raid, from, to, kind, extra={}) {
  if (!raid.effects || raid.effects.length >= 72) return;
  raid.effects.push({ x: from.cx, y: from.cy, toX: to.cx, toY: to.cy, kind,...extra });
}

function troopAction(raid,troop,target,kind){
  if(!raid.effects)return;
  troop.actionAt=raid.tick;
  troop.actionPeriod=troop.delay;
  troop.actionHeading=Math.atan2(target.cy-troop.cy,target.cx-troop.cx);
  raidEffect(raid,troop,target,kind);
}

function hitTroop(troop,damage,type,shockTicks=type==='emplauncher'||type==='empmine'?6:0) {
  troop.health-=damage*(type==='antitankmine'&&troop.type==='tank'?1.85:1);
  if(shockTicks)troop.stunned=Math.max(troop.stunned||0,shockTicks);
}

function explodeMine(raid,mine,troops){
  mine.health=0;mine.destroyedAt=raid.tick;
  for(const troop of troops){
    if(troop.health<=0||distance(mine,troop)>mine.mineSplash)continue;
    troop.health-=mine.mine;
    if(mine.mineStun)troop.stunned=Math.max(troop.stunned||0,Math.round(mine.mineStun/raidTickSeconds));
  }
  raidEffect(raid,mine,mine,'mine',{weapon:mine.type,radius:mine.mineSplash});
}

function stepMine(raid,mine,living){
  if(mine.detonatesAt===undefined&&living.some(troop=>troop.health>0&&distance(mine,troop)<=mine.mineTrigger))
    mine.detonatesAt=raid.tick+mine.mineFuse;
  if(mine.detonatesAt<=raid.tick)explodeMine(raid,mine,living);
}

function supportImpact(raid,shot){
  const spec=gunboatAbilities[shot.type],modern=shot.value!==undefined;
  const radius=modern?raidFieldDistance(spec.radius):legacySupportRadius[shot.type];
  if(shot.type==='artillery'||shot.type==='barrage'){
    const damage=modern?Math.round(shot.value*gunboatDamageScale):
      (shot.type==='artillery'?130:58)*1.12**(raid.gunboat.hq-1);
    const unitRadius=modern?raidFieldDistance(spec.unitRadius):radius;
    for(const b of raid.buildings){
      if(b.health<=0||distance(shot,b)>radius+b.radius)continue;
      if(b.mineTrigger){explodeMine(raid,b,raid.troops);continue;}
      b.health-=b.mine?b.health:damage;
      if(b.health<=0)b.destroyedAt=raid.tick;
    }
    for(const troop of raid.troops){
      if(troop.health>0&&distance(shot,troop)<=unitRadius)
        hitTroop(troop,modern?damage:damage*.6,shot.type);
    }
    raidEffect(raid,shot,shot,'impact',{weapon:shot.type,...(modern?{support:true,radius}:{})});
    return;
  }
  if(shot.type==='critters'){
    const count=shot.value??6;
    for(let i=0;i<count;i++){
      const angle=modern?i*2.39996323:i*Math.PI/3;
      const spread=modern?.20+.34*Math.sqrt(i/count):.3;
      const cx=Math.max(.15,Math.min(11.85,shot.cx+spread*Math.cos(angle)));
      const cy=Math.min(raidBeachEdge(cx,raid.shoreSeed)-.2,Math.max(.15,shot.cy+spread*Math.sin(angle)));
      raid.troops.push({berth:0,type:'infantry',critter:true,cx,cy,health:110,maxHealth:110,
        damage:21,attackTicks:5,range:1.05,delay:i%3,heading:modern?angle:0,
        ...(!modern?{expires:raid.tick+100}:{})});
    }
    if(modern)raidEffect(raid,shot,shot,'supportDrop',{weapon:shot.type,radius:.45});
    return;
  }
  const seconds=shot.type==='medkit'?gunboatMedkitPulses*gunboatMedkitPulseSeconds:shot.value;
  const duration=modern?Math.ceil(seconds/raidTickSeconds):{flare:35,medkit:30,shock:25,smoke:30}[shot.type];
  const zone={...shot,radius,starts:raid.tick,expires:raid.tick+duration};
  if(shot.type==='flare'){
    raid.supportZones=raid.supportZones.filter(zone=>zone.type!=='flare');
    raid.flare=zone;
  }
  raid.supportZones.push(zone);
  if(modern)raidEffect(raid,shot,shot,'supportDrop',{weapon:shot.type,radius});
}

function inSupportZone(raid,type,unit){
  return raid.supportZones.some(zone=>zone.type===type&&distance(zone,unit)<=zone.radius);
}

function fireDefense(raid,building,target,living) {
  const [damage,,reload,splash]=building.defense||[building.mine,0.65,0,0.85];
  const type=building.type;
  const matchedStats=building.defenseDps!==undefined;
  const shockTicks=matchedStats?Math.round(building.shockDuration/raidTickSeconds):undefined;
  // Mortars and rockets aim at a point on the ground. Moving troops can leave the impact area.
  const flight=raid.landings?(type==='mortar'?6:type==='rocketlauncher'?4:0):0;
  if(matchedStats&&type==='rocketlauncher'){
    const shot=building.salvoShot??0;
    building.delay=rocketSalvoGaps[shot]-1;
    building.salvoShot=(shot+1)%rocketSalvoGaps.length;
  }else building.delay=reload;
  building.firedAt=raid.tick;
  if(building.mine)building.health=0;
  if(flight){
    raid.projectiles.push({x:building.cx,y:building.cy,cx:target.cx,cy:target.cy,from:raid.tick,
      until:raid.tick+flight,type,damage,splash,matchedStats,buildingId:building.id,heading:building.aim});
  }else{
    hitTroop(target,damage,type,shockTicks);
    if(splash)for(const unit of living){
      if(unit!==target&&unit.health>0&&distance(target,unit)<splash)hitTroop(unit,damage*(matchedStats?1:.45),type,shockTicks);
    }
  }
  const kind=building.mine?'mine':type==='flamethrower'?'flame':type==='emplauncher'?'shock':'defense';
  raidEffect(raid,building,target,kind,{buildingId:building.id,weapon:type,flight,heading:building.aim});
}

export function stepRaid(raid) {
  if (raid.result) return;
  raid.tick++;
  if (raid.effects) raid.effects.length = 0;
  for(const squad of raid.squads)if(squad.deployed&&!squad.landed&&squad.arrivesAt<=raid.tick){
    landRaidSquad(raid,squad,squad.landing??raid.landings[squad.lane]);
  }
  if(raid.gunboat){
    for(let i=0;i<raid.projectiles.length;){
      const shot=raid.projectiles[i];
      if(shot.kind!=='support'||shot.until>raid.tick){i++;continue;}
      raid.projectiles.splice(i,1);
      supportImpact(raid,shot);
    }
    // Heal on each due pulse. The final pulse can occur on the expiry tick.
    const medkits=raid.supportZones.filter(zone=>zone.type==='medkit'&&zone.value!==undefined);
    for(const zone of medkits){
      const pulse=tick=>Math.floor(Math.max(0,tick-zone.starts)*raidTickSeconds/gunboatMedkitPulseSeconds+1e-8);
      if(pulse(raid.tick)===pulse(raid.tick-1))continue;
      for(const troop of raid.troops)
        if(!troop.critter&&troop.health>0&&distance(zone,troop)<=zone.radius)
          troop.health=Math.min(troop.maxHealth,troop.health+zone.value);
    }
    raid.supportZones=raid.supportZones.filter(zone=>zone.expires>raid.tick);
    if(raid.flare?.expires<=raid.tick)raid.flare=null;
    for(const troop of raid.troops){
      if(troop.expires<=raid.tick)troop.health=0;
      if(!raid.gunboat.abilityLevels&&troop.health>0&&inSupportZone(raid,'medkit',troop))
        troop.health=Math.min(troop.maxHealth,troop.health+18);
      if(troop.health>0&&inSupportZone(raid,'shock',troop))troop.stunned=Math.max(troop.stunned||0,1);
    }
  }
  const living = raid.troops.filter(t => t.health > 0);
  const flareTarget=raid.buildings[raid.flare?.target];
  const groundSignal=raid.flare&&raid.flare.target===undefined?raid.flare:null;
  for (const troop of living) {
    const followsFlare=!raid.gunboat?.abilityLevels||troop.damage&&!troop.critter;
    const focus=followsFlare&&flareTarget?.health>0?flareTarget:raid.buildings[raid.focus];
    const groundFlare=followsFlare?groundSignal:null;
    if(troop.stunned){troop.stunned--;continue;}
    if (troop.delay > 0) troop.delay--;
    if(troop.landingTarget){
      if(!groundFlare&&!focus&&distance(troop,troop.landingTarget)>.12){
        const {cx,cy}=troop;
        advanceTroop(raid,troop,troop.landingTarget,Math.max(.28,troop.pace));
        if(troop.cx!==cx||troop.cy!==cy)continue;
      }
      delete troop.landingTarget;
    }
    if(groundFlare&&distance(troop,groundFlare)>.28){
      advanceTroop(raid,troop,groundFlare);
      continue;
    }
    if(inSupportZone(raid,'smoke',troop)){
      const destination=focus??closest(troop,raid.structures);
      if(destination&&!groundFlare)advanceTroop(raid,troop,destination);
      continue;
    }
    if (!troop.damage) {
      const allies = living.filter(t => t !== troop && t.damage && (!raid.gunboat?.abilityLevels||!t.critter));
      const patient = closest(troop, allies.filter(t => t.health < t.maxHealth));
      const target = patient || closest(troop, allies);
      if (!target) continue;
      if (distance(troop, target) > (patient ? troop.range : 1.4)) {
        if(!groundFlare)advanceTroop(raid,troop, target);
      }
      else if (patient && !troop.delay) {
        patient.health = Math.min(patient.maxHealth, patient.health + troop.heal);
        troop.delay = troop.attackTicks;
        troopAction(raid,troop,patient,'heal');
      }
      continue;
    }
    let intention = focus?.health > 0 ? focus : raid.buildings[troop.targetId];
    if (!intention || intention.health <= 0) {
      intention = closest(troop, raid.structures);
      troop.targetId = intention?.id;
    }
    if (!intention) break;
    const target = blockingWall(troop, intention, raid.walls);
    if (target.health <= 0) continue;
    if (distance(troop, target) > troop.range + target.radius) {
      if(!groundFlare)advanceTroop(raid,troop,target);
    }
    else if (!troop.delay) {
      target.health -= troop.damage;
      troop.delay = troop.attackTicks;
      if(troop.healOnHit)troop.health=Math.min(troop.maxHealth,troop.health+troop.healOnHit);
      if (troop.type === 'grenadier') {
        for (const building of raid.structures) {
          if (building !== target && building.health > 0 && distance(target, building) < 1.25 + building.radius){
            building.health -= troop.damage * 0.35;
            if(building.health<=0)building.destroyedAt=raid.tick;
          }
        }
      }
      if(target.health<=0)target.destroyedAt=raid.tick;
      const effect=['rocketeer','tank','grenadier'].includes(troop.type)?'blast':troop.type==='valka'?'slam':'shot';
      troopAction(raid,troop,target,effect);
    }
  }
  for(let i=raid.projectiles.length-1;i>=0;i--){
    const shot=raid.projectiles[i];
    if(shot.kind==='support'||shot.until>raid.tick)continue;
    raid.projectiles.splice(i,1);
    for(const troop of living)if(troop.health>0){
      const distanceToImpact=distance(shot,troop);
      if(distanceToImpact<shot.splash)hitTroop(troop,shot.damage*(shot.matchedStats||distanceToImpact<.42?1:.55),shot.type);
    }
    raidEffect(raid,shot,shot,'impact',{weapon:shot.type});
  }
  const visible=living.filter(t=>t.health>0&&!inSupportZone(raid,'smoke',t));
  for (const building of raid.defenses) {
    if (building.health <= 0) continue;
    if(building.mineTrigger){stepMine(raid,building,living);continue;}
    const target = closest(building, visible, raidDefenseMinimum(building));
    const range=raidDefenseRange(building);
    const inRange=target&&distance(building,target)<=range;
    if(inRange){
      building.aim=Math.atan2(target.cy-building.cy,target.cx-building.cx);
      if(raid.landings&&building.defense&&!building.tracking)building.delay=Math.max(building.delay,2);
    }
    building.tracking=!!inRange;
    if(building.delay>0){building.delay--;continue;}
    if(inRange&&!inSupportZone(raid,'shock',building))fireDefense(raid,building,target,living);
  }
  if(raid.gunboat){
    const destroyed=raid.structures.filter(building=>building.health<=0).length;
    raid.energy+=raidBuildingEnergy*(destroyed-raid.rewarded);
    raid.rewarded=destroyed;
  }
  if (raid.headquarters?.health <= 0) endRaid(raid, 'victory');
  else if (raid.troops.length && !living.some(t => t.health > 0 && t.damage) &&
      !raid.squads.some(s => !s.landed && landingTroopRoster(raid.troopBalance??0)[s.type].damage && (s.deployed||raidDeploymentEnergy(raid,s)<=raid.energy)) &&
      !raid.projectiles.some(shot=>shot.kind==='support') &&
      !['artillery','barrage','critters'].some(ability=>raidAbilityCost(raid,ability)<=raid.energy)) endRaid(raid, 'defeat');
  else if (raid.tick >= raidTickLimit) endRaid(raid, 'timeout');
}

export function replayRaidOrders(mission, orders) {
  const roster=landingTroopRoster(mission.troopBalance??0);
  if (!Array.isArray(orders) || !orders.length || orders.length > raidOrderLimit ||
      !mission.squads.some(s => roster[s.type]?.damage)) return null;
  if (orders[0]?.tick !== 0 || (orders[0].kind!=='deploy'&&!(mission.gunboat&&orders[0].kind==='support'))) return null;
  const raid = createRaidState(mission, false);
  for (const order of orders) {
    if (!order || !Number.isInteger(order.tick) || order.tick < raid.tick || order.tick >= raidTickLimit) return null;
    while (!raid.result && raid.tick < order.tick) stepRaid(raid);
    if (!issueRaidOrder(raid, order)) return null;
  }
  while (!raid.result) stepRaid(raid);
  return raid.result;
}

export function removeRaidCasualties(crafts, losses) {
  for (const craft of crafts) {
    const lost = losses[craft.berth];
    if (!lost || !craft.squad) continue;
    const previous = craft.squad.count;
    if (lost >= previous) {
      craft.lastTroopType = craft.squad.type;
      delete craft.squad;
    } else {
      craft.squad.count -= lost;
      craft.squad.paid = Math.floor((craft.squad.paid || 0) * craft.squad.count / previous);
    }
  }
}
