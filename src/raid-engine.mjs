import { landingTroopRoster, troopStatsAtLevel, troopBalanceRevision, landingSquadCapacity, landingCraftLevel, landingCraftUpgradeTarget, gunboatAbilities, gunboatAbilityTier, gunboatBuildingDamageScale, gunboatCritterStats, gunboatEnergy, gunboatMedkitPulses, gunboatMedkitPulseSeconds } from './raider-roster.mjs';
import { mineRules } from './mine-rules.mjs';
import { defenseStatsFor, islandStructureHealth, raidFieldDistance, raidFieldScale } from './defense-stats.mjs';
import { homePracticeTerrain } from './island-terrain.mjs';

const raidDecorations = new Set(['statue','earthstatue','waterstatue','firestatue','airstatue','fountain','flowerbed','lantern','gardenOak','gardenPine','gardenPalm','gardenBlossom','gardenCypress','gardenBush','gardenBoulder']);
export function isRaidDecoration(type){return raidDecorations.has(type);}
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
const rallyBeach = {left:.45,right:11.55,inland:1.72,seaward:-.16};
// Allow flags all the way to the visible waterline. The formation itself
// stays on dry land, even when the flag is at the edge of the surf.
const fullBeach = {...rallyBeach,seaward:0};
// New chart encounters keep the whole deployment rectangle clear of the
// last buildable row (y=11). Existing recordings retain their seeded coast.
export const chartBeach = {left:.18,right:11.55,shore:13,inland:1.92,seaward:-.15};
const landingBerthSpacing = 145; // Hundredths of a tile, matching deployment coordinates.
export const raidLandingBerths = Object.freeze(Array.from({length:8},(_,index)=>(98+landingBerthSpacing*index)/100));
export const raidApproachTicks = 10;
export const raidLandingVersion = 2;
const raidFormationVersion = 3;
const raidSupportVersion = 4;
export const raidRallyVersion = 5;
export const raidCrowdingRevision = 3;
export const raidFlowRevision = 4;
const flowsThroughFlag=raid=>raid.combatRevision>=raidFlowRevision;
const islandBattle=raid=>raid.practiceTerrain?.version===2;
const battleDistance=(raid,tiles)=>islandBattle(raid)?tiles*raid.practiceTerrain.scale:raidFieldDistance(tiles);
const rallyWalkScale = .64;
export const raidDeploymentBand = raid=>raid.straightBeach?chartBeach:raid.rulesVersion>=raidRallyVersion?
  (raid.combatRevision>=2?fullBeach:rallyBeach):raidLandingBand;
export const raidBuildingEnergy = 3;
export const raidMineRange = .65;
export const raidProject = (x,y) => [(x-y)*32,(x+y-12)*16];
export const raidDefenseRange = building=>building?.defense?.[1]??building?.mineTrigger??(building?.mine?raidMineRange:0);
export const raidDefenseMinimum = building=>building?.defense?.[4]??0;
export const raidDefenseDps = building=>building.defenseDps??
  Math.round(building.defense[0]/((building.defense[2]+1)*raidTickSeconds));
export const raidMineBlastRadius = building=>building?.mineSplash??(building?.mine ? .85 : 0);
export const raidBuildingScale = building=>building.mine||building.type==='wall'?1:building.type==='hq'?.70:.76;
const critterBaseHalfSize = building=>building.size*raidBuildingScale(building)*
  (building.type==='wall'?.5:building.type==='rocketlauncher'?.315:.4);
const critterStandOff=.11,critterSpacing=.174;

export function raidBeachEdge(x,seed=53,straight=false) {
  if(straight)return chartBeach.shore;
  const cove=seed%3===0?-.54*Math.cos((x-6)*.4):seed%3===1?.43*Math.cos((x-3)*.45):.44*Math.sin(x*.38);
  return 12.25+cove+0.32*Math.sin(x*.61+seed*.73)+0.19*Math.sin(x*1.12+seed*.24);
}

export function raidLandingZones(seed=53,straight=false) {
  return beachLanes.map(([name,x]) => {
    const shore=raidBeachEdge(x,seed,straight);
    return {name,x,y:shore-1.02,shore};
  });
}

export function raidLandingPoint(x,y,seed,{left,right,inland,seaward,shore=raidBeachEdge(x,seed)}=raidLandingBand) {
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<left||x>right||y<shore-inland||y>shore+seaward)return null;
  return {x,y,shore};
}

export function raidShoreFor(raid,x){
  const practice=raid.practiceTerrain;
  if(!practice)return raidBeachEdge(x,raid.shoreSeed,raid.straightBeach);
  const column=Math.max(0,Math.min(practice.n-1,Math.floor(x/practice.scale)));
  return practice.shore[column];
}
function practiceGroundAt(raid,x,y){
  const t=raid.practiceTerrain,ix=Math.floor(x/t.scale),iy=Math.floor(y/t.scale);
  return ix>=0&&iy>=0&&ix<t.n&&iy<t.n?Number(t.ground[ix*t.n+iy]):0;
}
// All columns of the new beach share the same four edges. Keep the former
// shoreline calculation for paid crossings and recordings made before it.
export function islandBeachLimits(raid,x){
  const {scale,front}=raid.practiceTerrain;
  if(front.rectangular)return front;
  const shore=raidShoreFor(raid,x);
  let top=front.top;
  while(top<shore&&practiceGroundAt(raid,x,top)===2)top+=scale;
  return {top,bottom:Math.min(front.bottom,shore-.1*scale)};
}
export function raidLandingPointFor(raid,x,y){
  if(!raid.practiceTerrain)return raidLandingPoint(x,y,raid.shoreSeed,raidDeploymentBand(raid));
  const {left,right}=raid.practiceTerrain.front,shore=raidShoreFor(raid,x);
  const {top,bottom}=islandBattle(raid)?islandBeachLimits(raid,x):raid.practiceTerrain.front;
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<left||x>right||y<top||y>bottom||shore<=0)return null;
  return {x,y,shore};
}

export function raidCraftBerthX(raid,squad) {
  if(raid.combatRevision>=2&&squad.landing)return squad.landing.x;
  const index=raid.squads.filter(other=>other.berth<squad.berth).length;
  return 6.05+(index-(raid.squads.length-1)/2)*.91;
}

// Work in the same hundredths of a tile as a recorded tap. Leave the boats
// already at the waterline in place, and keep room for the rest of the fleet.
function closestBeachBerth(raid,flagX){
  const front=islandBattle(raid)&&raid.practiceTerrain.front;
  const spacing=front?40:91,left=front?Math.ceil(front.left*100)+12:Math.round(rallyBeach.left*100);
  const right=front?Math.floor(front.right*100)-12:Math.round(rallyBeach.right*100);
  const used=raid.squads.filter(s=>s.deployed).map(s=>Math.round(s.landing.x*100)).sort((a,b)=>a-b);
  const remaining=raid.squads.length-used.length-1;
  const fits=x=>{
    let start=left,room=0;
    for(const end of [...used,x,right+spacing].sort((a,b)=>a-b)){
      room+=Math.floor((end-start)/spacing);
      start=end+spacing;
    }
    return room>=remaining;
  };
  const desired=Math.max(left,Math.min(right,Math.round(flagX*100)));
  for(let offset=0;offset<=right-left;offset++){
    for(const x of [desired-offset,desired+offset]){
      if(x<left||x>right||used.some(other=>Math.abs(x-other)<spacing))continue;
      if(fits(x))return x/100;
    }
  }
  return null;
}

export function raidLandingBerth(raid,point) {
  if(!raid.separateBerths||raid.rulesVersion<raidLandingVersion)return point;
  const reserved=new Set(raid.squads.filter(squad=>squad.deployed).map(squad=>squad.landing?.x));
  let positions=raidLandingBerths;
  if(raid.practiceTerrain){
    const {left,right}=raid.practiceTerrain.front,count=raid.squads.length;
    positions=Array.from({length:count},(_,i)=>left+(right-left)*(i+.5)/count);
  }else if(raid.squads.length<raidLandingBerths.length){
    // Smaller fleets can start at the exact tap. Each subsequent berth is
    // on the same grid, regardless of which craft was deployed first.
    const anchor=Math.round((reserved.values().next().value??point.x)*100);
    const limit=raidLandingBerths.length-1;
    positions=[];
    for(let i=-limit;i<=limit;i++){
      const x=(anchor+i*landingBerthSpacing)/100;
      if(x>=raidLandingBand.left&&x<=raidLandingBand.right)positions.push(x);
    }
  }
  let closest, distance=Infinity;
  for(const x of positions){
    const offset=Math.abs(x-point.x);
    if(reserved.has(x)||offset>=distance)continue;
    closest=x;
    distance=offset;
  }
  if(closest===undefined)return null;
  const shore=raidShoreFor(raid,closest), flagY=point.y+(shore-point.shore);
  return {x:closest,y:Math.min(flagY,shore-.22),shore,flagY};
}

export function raidRampExit(squad,landing,seed,index,practiceRaid=null) {
  const columns=squad.type==='tank'?1:Math.ceil(squad.count/8);
  const row=Math.floor(index/columns),width=Math.min(columns,squad.count-row*columns);
  const cx=landing.x+((width-1)/2-index%columns)*(practiceRaid&&islandBattle(practiceRaid)?.055:squad.rally?.12:.15);
  return {cx,cy:(practiceRaid?raidShoreFor(practiceRaid,cx):raidBeachEdge(cx,seed))-(squad.rally?.20:.32)*(practiceRaid?.practiceTerrain?.scale??1),tick:squad.arrivesAt+row};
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
  rocketlauncher: 2, goldstorage: 1, woodstorage: 1, stonestorage: 1, ironstorage: 1,
  bunker: 2, armycamp: 2, radar: 2, sculptor: 2, statuestorage: 1, market: 2,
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
      ? [{ berth, type: squad.type, count: squad.count, craftLevel:capacityLevel }] : [];
  });
}

export function sameRaidLoadout(current,departing,allowRefills=false) {
  if(allowRefills)return departing.every(squad=>current.some(loaded=>
    loaded.berth===squad.berth&&loaded.type===squad.type&&loaded.count>=squad.count));
  return current.length===departing.length&&current.every(({berth,type,count},index)=>{
    const squad=departing[index];
    return berth===squad.berth&&type===squad.type&&count===squad.count;
  });
}

export function raidTimedTroopMultiplier(village, stat, now) {
  const expiry = village?.rewardBoosts?.[stat];
  return Number.isSafeInteger(expiry) && expiry > now ? 2 : 1;
}

// These three modes deliberately differ only in how they are launched and
// settled. Every player island uses the same grid, stat conversions and AI.
export function createIslandRaid(base,squads,options={}){
  return createRaidMission(base.buildings,squads,{
    ...options,hqProgress:base.hqProgress,defenseHealth:base.defenseHealth,defenseDamage:base.defenseDamage,
    practiceTerrain:homePracticeTerrain(),separateBerths:true,rally:true,matchGunboatStats:true,
    supplies:false,deploymentTicks:16,combatRevision:raidFlowRevision
  });
}

export function createRaidMission(layout, squads, options = {}) {
  const {
    charted = false, tier = 1, resource = false, troopHealth = 1, troopDamage = 1,
    defenseHealth = 1, defenseDamage = 1, troopBalance = troopBalanceRevision,
  } = options;
  const buildings = layout.filter(b => !b.building && !b.stored && !isRaidDecoration(b.type));
  const left = Math.min(...buildings.map(b => b.x));
  const top = Math.min(...buildings.map(b => b.y));
  const field = Math.max(10, ...buildings.map(b => Math.max(b.x - left, b.y - top) + (footprint[b.type] || 1)));
  const scale = 9 / field;
  const threat = charted ? (resource ? 1.02 : tier === 1 ? 0.62 : 0.85) : 1;
  const shoreSeed=options.seed??53;
  const measure=tiles=>battleDistance(options,tiles);
  const island=islandBattle(options);
  const straightBeach=!!(charted&&options.straightBeach&&!options.practiceTerrain);
  const plots=buildings.map((b,id)=>{
    const size = footprint[b.type] || 1;
    const mag = options.practiceTerrain?.scale ?? (charted ? 1 : scale);
    const x = options.practiceTerrain ? b.x*mag : charted ? b.x : 1 + (b.x - left) * mag;
    const y = options.practiceTerrain ? b.y*mag : charted ? b.y : 1 + (b.y - top) * mag;
    const weapon = defenseStatsFor(b.type,b.l,defenseHealth,defenseDamage);
    const mine = mineRules[b.type];
    const mineLevel = mine ? Math.max(0,Math.min(b.l-1,mine.damage.length-1)) : 0;
    const level = 1.2 ** ((b.type === 'hq' ? options.hqProgress ?? b.l : b.l) - 1);
    const health = weapon?.health??(island&&!mine?islandStructureHealth(b.type,b.l,defenseHealth):
      Math.ceil((b.type === 'hq' ? charted ? 530 : 810 : b.type === 'wall' ? 110 : 100) * level * threat));
    const period=weapon?Math.round(weapon.interval/raidTickSeconds):0;
    const shots=b.type==='rocketlauncher'?rocketSalvoGaps.length:1;
    return {
      id, type: b.type, l: b.l, x, y, mag, size:size*mag, r:b.r===1?1:0,
      cx: x + size * mag / 2, cy: y + size * mag / 2, radius: size * mag * 0.44,
      health, maxHealth: health, delay: id % 5,
      ...(b.upgrade ? { upgrade: { ...b.upgrade } } : {}),
      ...(weapon&&!b.upgrade?{
        defenseDps:weapon.damage,defenseReach:weapon.reach,shockDuration:weapon.shockDuration,
        ...(b.type==='flamethrower'?{flameSweep:true}:{}),
        defense:[weapon.damage*period*raidTickSeconds/shots,measure(weapon.range),period-1,
          measure(weapon.splash??0),measure(weapon.minimum??0)]
      }:{}),
      ...(mine&&!b.upgrade?{mine:mine.damage[mineLevel],mineTrigger:island?measure(mine.trigger):mine.trigger,mineSplash:island?measure(mine.splash):mine.splash,
        mineFuse:Math.max(1,Math.round(mine.fuse/raidTickSeconds)),mineStun:mine.stun?.[mineLevel]??0}:{}),
    };
  });
  if(options.supplies)plots.push(...raidSupplyPlots(plots,shoreSeed,tier,charted?Math.min(6,4+Math.floor(tier/4)):3));
  return {
    rulesVersion:options.rally?raidRallyVersion:charted?raidSupportVersion:raidFormationVersion,
    // Saved battles without this revision retain the original combat and targeting rules.
    combatRevision:options.combatRevision===2?2:options.combatRevision===3?3:
      straightBeach||options.combatRevision===raidFlowRevision?raidFlowRevision:raidCrowdingRevision,
    flareRally:true, buildingFlareLock:true,
    squads, troopHealth, troopDamage, troopBalance, shoreSeed, landings:raidLandingZones(shoreSeed,straightBeach),
    ...(straightBeach?{straightBeach:true}:{}),
    ...(options.separateBerths!==false?{separateBerths:true}:{}),
    ...(options.deploymentTicks?{deploymentTicks:options.deploymentTicks}:{}),
    ...(options.troopLevels&&Object.keys(options.troopLevels).length?{troopLevels:{...options.troopLevels}}:{}),
    ...(options.gunboat?{gunboat:{...options.gunboat,abilityLevels:{...options.gunboat.abilityLevels}}}:{}),
    ...(options.gunboat&&options.matchGunboatStats?{gunboatBalance:2}:{}),
    // Freeze the tighter radius in new missions so existing replays keep their coverage.
    ...(options.gunboat?{shockRadiusTiles:2.5}:{}),
    buildings:plots,
    ...(options.practiceTerrain ? {practiceTerrain:options.practiceTerrain, landings:raidLandingZones(shoreSeed).map((lane,i)=>{
      const {left,right,top,bottom}=options.practiceTerrain.front;
      const x=left+(right-left)*(i+.5)/3;
      const shore=raidShoreFor({practiceTerrain:options.practiceTerrain},x);
      if(island){
        const limits=islandBeachLimits(options,x);
        return {...lane,x,y:Math.max(limits.top,Math.min(limits.bottom,shore-.45)),shore};
      }
      return {...lane,x,y:Math.max(top,Math.min(bottom,shore-.4)),shore};
    })} : {}),
  };
}

export function createRaidState(mission, animated = true) {
  // Painted paths and other island scenery belong to the renderer, not
  // combat state. Only the terrain mask and combat plots affect movement.
  const {scenery: _visualScenery, ...combat} = mission;
  const buildings = combat.buildings.map(b => ({ ...b }));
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
    ...combat, buildings, squads: combat.squads.map(s => ({ ...s })),
    // Islands have hundreds of optional wall segments. Engage the ones
    // blocking an objective, without chasing perimeter walls across the map.
    objectives: islandBattle(mission)?buildings.filter(b=>!b.mine&&b.type!=='wall'):null,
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
    ...(islandBattle(raid)?{summary:{
      seconds:Math.ceil(raid.tick*raidTickSeconds),
      hqPercent:Math.max(0,Math.ceil(100*raid.headquarters.health/raid.headquarters.maxHealth)),
      destroyed:raid.structures.filter(b=>b.health<=0&&b.type!=='wall').length,
      buildings:raid.structures.filter(b=>b.type!=='wall').length,
      defenses:raid.defenses.filter(b=>b.health>0&&!b.mine).length,
      triggered:raid.defenses.filter(b=>b.mine&&b.health<=0).length,
      stopped:raid.defenses.reduce((sum,b)=>sum+(b.stopped??0),0),
      damage:Math.round(raid.defenses.reduce((sum,b)=>sum+(b.damageDealt??0),0))
    }}:{})
  };
}

function creditDestructionEnergy(raid){
  if(!raid.gunboat)return;
  const destroyed=(raid.objectives??raid.structures).filter(building=>building.health<=0).length;
  raid.energy+=raidBuildingEnergy*(destroyed-raid.rewarded);
  raid.rewarded=destroyed;
}

export function raidAbilityCost(raid, ability) {
  const spec=typeof ability==='string'&&Object.hasOwn(gunboatAbilities,ability)&&gunboatAbilities[ability];
  return spec&&raid.gunboat?.hq>=spec.hq?spec.cost+spec.reuse*(raid.supportUses[ability]||0):Infinity;
}

export function raidAbilityTarget(raid,x,y) {
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>120||y<0)return false;
  return raid.practiceTerrain?!!practiceGroundAt(raid,x/10,y/10):y<=Math.floor(raidShoreFor(raid,x/10)*10);
}

export function raidDeploymentEnergy(raid,squad) {
  return raid.gunboat&&squad?.type==='tank'?squad.count*2:0;
}

const offensiveSupport=['artillery','barrage','critters'];

function checkRaidForces(raid,living,currentCombat){
  // Keep the last shot, a delayed landing or a critter drop alive. A tank
  // still aboard needs energy, which may have been spent before deployment.
  if(currentCombat)raid.gunboatOnly=false;
  if(!raid.troops.length&&!(currentCombat&&Object.keys(raid.supportUses).length))return;
  if(living.some(t=>t.health>0&&t.damage))return;
  const canOrder=!currentCombat||raid.orderCount<raidOrderLimit-1;
  const roster=landingTroopRoster(raid.troopBalance??0);
  if(raid.squads.some(s=>!s.landed&&roster[s.type].damage&&
     (s.deployed||canOrder&&raidDeploymentEnergy(raid,s)<=raid.energy)))return;
  if(raid.projectiles.some(shot=>shot.kind==='support'&&(!currentCombat||offensiveSupport.includes(shot.type))))return;
  if(canOrder&&offensiveSupport.some(type=>raidAbilityCost(raid,type)<=raid.energy)){
    if(currentCombat)raid.gunboatOnly=true;
    return;
  }
  endRaid(raid,'defeat');
}

const legacySupportRadius={artillery:.65,flare:.36,medkit:1.45,shock:1.52,barrage:.56,smoke:1.42,critters:.65};
export function raidSupportRadius(raid,type){
  const ability=gunboatAbilities[type];
  if(type==='shock'&&raid.shockRadiusTiles!==undefined)return battleDistance(raid,raid.shockRadiusTiles);
  if(type==='medkit'&&!flowsThroughFlag(raid)&&raid.gunboat?.abilityLevels)return battleDistance(raid,3.5);
  if(islandBattle(raid))return battleDistance(raid,ability.spread??ability.radius);
  if(raid.combatRevision>=2&&type==='barrage')return ability.spread;
  return raid.gunboat?.abilityLevels?raidFieldDistance(ability.spread??ability.radius):legacySupportRadius[type];
}
export const raidGunboatPosition = raid=>islandBattle(raid)?
  {cx:8.95,cy:12.7}:raid.rulesVersion>=raidRallyVersion?
  {cx:13.8,cy:raidShoreFor(raid,6.05)+4.3}:{cx:7.65,cy:raidShoreFor(raid,6.05)+7.5};

// Distribute a volley over the whole disk. Mix the order into the seed so
// consecutive casts vary, but the replay and multiplayer settlement agree.
function barrageScatter(raid,x,y){
  let seed=Math.imul(raid.tick+1,0x9e3779b1)^Math.imul(raid.shoreSeed,0x85ebca6b)^
    Math.imul(x*256+y,0x27d4eb2d)^Math.imul(raid.orderCount+1,0xc2b2ae35);
  const sample=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const spread=raidSupportRadius(raid,'barrage'),rotation=sample()*Math.PI*2;
  return i=>{
    // One near-centre hit and a staggered mix of inner and outer impacts.
    const angle=rotation+i*2.39996323+(sample()-.5)*1.1;
    const band=(i*7)%gunboatAbilities.barrage.shots;
    const radius=i?spread*Math.sqrt((band+sample())/gunboatAbilities.barrage.shots):sample()*(islandBattle(raid)?.04:.22);
    return [Math.cos(angle)*radius,Math.sin(angle)*radius];
  };
}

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
    const scatter=raid.combatRevision>=2?barrageScatter(raid,x,y):null;
    for(let i=0;i<spec.shots;i++){
      let dx,dy;
      if(scatter)[dx,dy]=scatter(i);
      else{
        const angle=i*2.39996323,radius=(modern?raidSupportRadius(raid,ability):1.55)*Math.sqrt(i/(spec.shots-1));
        dx=Math.cos(angle)*radius;dy=Math.sin(angle)*radius;
      }
      launch(point.cx+dx,point.cy+dy,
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
    let landing=lane;
    const rally=raid.rulesVersion>=raidRallyVersion&&raid.landings,band=raidDeploymentBand(raid);
    if(order.x!==undefined||order.y!==undefined){
      const x=order.x/100;
      if(!raid.landings||!Number.isInteger(order.x)||x<band.left||x>band.right)return false;
      const shore=raidShoreFor(raid,x);
      const y=order.y===undefined?(raid.practiceTerrain?lane.y:shore-1.02):order.y/100;
      if((raid.practiceTerrain||order.y!==undefined)&&((order.y!==undefined&&!Number.isInteger(order.y))||!raidLandingPointFor(raid,x,y)))return false;
      landing={x,y,shore};
      if(!rally&&(!raid.separateBerths||raid.rulesVersion<raidLandingVersion))
        squad.landing={...landing,y:Math.min(y,shore-.22),flagY:y};
    }
    if(rally){
      const x=raid.combatRevision>=2?closestBeachBerth(raid,landing.x):raidCraftBerthX(raid,squad);
      if(x===null)return false;
      const shore=raidShoreFor(raid,x);
      squad.rally=landing;
      squad.landing={x,y:shore-(islandBattle(raid)?.04:.20),shore};
    }else if(raid.separateBerths&&raid.rulesVersion>=raidLandingVersion){
      const berth=raidLandingBerth(raid,landing);
      if(!berth)return false;
      squad.landing=berth;
    }
    raid.energy-=cost;
    squad.deployed = true;
    squad.lane = order.lane;
    squad.deployedAt = raid.tick;
    squad.arrivesAt=raid.tick+(raid.landings?(raid.deploymentTicks??raidApproachTicks):0);
    if(!raid.landings)landRaidSquad(raid,squad,lane);
  } else if (order.kind === 'focus') {
    // Raids already recorded by the server can still replay their original orders.
    if (raid.rulesVersion || raid.gunboat || !Number.isInteger(order.target) || order.target === raid.focus || raid.buildings[order.target]?.health <= 0 ||
        !raid.buildings[order.target] || raid.buildings[order.target].mine) return false;
    raid.focus = order.target;
  } else if(order.kind==='support'){
    if(!castSupport(raid,order))return false;
    if(raid.gunboatOnly&&offensiveSupport.includes(order.ability))raid.gunboatOnly=false;
  } else if (order.kind === 'retreat') {
    if (!raid.squads.some(s=>s.deployed)&&!Object.keys(raid.supportUses).length) return false;
    endRaid(raid,raid.gunboatOnly?'defeat':'retreat');
  } else return false;
  raid.orderCount++;
  return true;
}

function rallyFormationPoint(raid,squad,index){
  const flag=squad.rally,spacing=islandBattle(raid)?.095:squad.type==='tank'?.64:.34;
  const columns=Math.min(7,Math.ceil(Math.sqrt(squad.count*1.5))),half=(columns-1)*spacing/2;
  const column=index%columns,row=Math.floor(index/columns);
  // Carry part of the boat's lateral offset through a shared flag.
  const offset=flowsThroughFlag(raid)?(squad.landing.x-flag.x)*.38:0;
  const x=Math.min(11.92-half,Math.max(.20+half,flag.x+offset))+(column-(columns-1)/2)*spacing;
  const rowY=flag.y-row*spacing;
  for(const dx of [0,-.22,.22,-.44,.44,-.80,.80,-1.14,1.14])for(const dy of [0,.24,-.24,.48,-.48,.72,-.72,-1.10,-1.50]){
    const cx=x+dx,cy=Math.min(rowY+dy,raidShoreFor(raid,cx)-.18);
    if(canMoveOnIsland(raid,cx,cy))return {cx,cy};
  }
  return {cx:flag.x,cy:flag.y};
}

function landRaidSquad(raid,squad,lane) {
  // Departures already saved with the original rules still land the whole squad together.
  const staged=raid.rulesVersion>=raidLandingVersion&&!!raid.landings;
  const first=squad.released??0;
  const revision=raid.troopBalance??0;
  const troop=troopStatsAtLevel(squad.type,raid.troopLevels?.[squad.type],revision),legacy=revision===0;
  const health=Math.round(troop.health*raid.troopHealth);
  const interval=legacy?1:troop.interval;
  const attackTicks=legacy?(squad.type==='tank'||squad.type==='grenadier'?8:squad.type==='gunner'?3:5):
    Math.round(interval/raidTickSeconds);
  const damage=troop.damage*interval*raid.troopDamage;
  const heal=legacy?55:(troop.healing??0)*interval;
  const healOnHit=legacy?0:(troop.healOnHit??0);
  const unit=islandBattle(raid)?raid.practiceTerrain.scale:raidFieldScale;
  const range=troop.range!==undefined?troop.range*unit:
    !legacy&&squad.type==='valka'?.9:(troopRange[squad.type]??1.75);
  const pace=(troop.speed!==undefined?troop.speed*unit*raidTickSeconds:.155*(variants[squad.type]??1))*
    (flowsThroughFlag(raid)?(islandBattle(raid)?.68:.52):
      raid.rulesVersion>=raidRallyVersion&&!islandBattle(raid)?rallyWalkScale:1);
  const columns=squad.type==='tank'?1:Math.min(squad.count,6);
  const spacing=squad.type==='tank'?.5:.23;
  let i=first;
  for(;i<squad.count;i++){
    const exit=staged?raidRampExit(squad,lane,raid.shoreSeed,i,raid):null;
    if(exit?.tick>raid.tick)break;
    const width=Math.min(columns,squad.count-Math.floor(i/columns)*columns);
    const offset=(i%columns-(width-1)/2)*spacing,row=Math.floor(i/columns)*spacing;
    const oldOffset=(i%4-1.5)*.29,oldRow=Math.floor(i/4)*.29;
    const cx=lane.x+(raid.landings?offset:oldOffset+oldRow);
    const cy=lane.y+(raid.landings?-row:-oldOffset+oldRow);
    const landingTarget=squad.rally&&!squad.rallied?rallyFormationPoint(raid,squad,i):
      exit&&!squad.rally?{cx,cy:Math.min(cy,raidShoreFor(raid,cx)-.18)}:null;
    const canForm=landingTarget&&(squad.rally||canMoveOnIsland(raid,landingTarget.cx,landingTarget.cy));
    raid.troops.push({
      berth:squad.berth,type:squad.type,
      cx:exit?.cx??cx,cy:exit?.cy??cy,
      ...(exit&&raid.effects?{fromX:exit.cx,fromY:exit.cy}:{}),
      ...(canForm?{landingTarget}:{}),
      ...(squad.rally?{beachLane:.28+(i+squad.berth)%4*.22}:{}),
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

function canMoveOnIsland(raid,x,y,critter=false){
  if(!raid.landings)return true;
  if(raid.practiceTerrain?!practiceGroundAt(raid,x,y):x<.12||x>12.05||y<.12||y>raidShoreFor(raid,x)-.1)return false;
  const cell=raid.ground.get(Math.floor(x)*32+Math.floor(y));
  if(critter)return !cell?.some(b=>{
    if(b.health<=0)return false;
    const limit=critterBaseHalfSize(b)+.065;
    return Math.abs(x-b.cx)<limit&&Math.abs(y-b.cy)<limit;
  });
  if(raid.combatRevision>=raidCrowdingRevision)return !cell?.some(b=>{
    if(b.health<=0)return false;
    const gap=islandBattle(raid)?.024:.11;
    if(b.type==='wall')return x>b.x-gap&&x<b.x+b.size+gap&&y>b.y-gap&&y<b.y+b.size+gap;
    const core=b.size*.30+(islandBattle(raid)?.018:.04);
    return (x-b.cx)**2+(y-b.cy)**2<core*core;
  });
  return !cell?.some(b=>b.health>0&&x>b.x-.11&&x<b.x+b.size+.11&&y>b.y-.11&&y<b.y+b.size+.11);
}

function advanceTroop(raid,troop, target, pace=troop.pace??.155) {
  const dx = target.cx - troop.cx, dy = target.cy - troop.cy;
  const length = Math.hypot(dx, dy);
  const critter=raid.gunboatBalance>=2&&troop.critter;
  if (length < (critter?.008:.05)) return;
  const speed = Math.min(length, pace);
  const vx=dx/length*speed,vy=dy/length*speed;
  if(canMoveOnIsland(raid,troop.cx+vx,troop.cy+vy,critter)){
    troop.cx+=vx;troop.cy+=vy;return;
  }
  const sign=troop.detour||1;
  for(const side of [sign,-sign])for(const turn of [1,1.56,2.18]){
    const angle=turn*side,c=Math.cos(angle),s=Math.sin(angle);
    const x=troop.cx+vx*c-vy*s,y=troop.cy+vx*s+vy*c;
    if(canMoveOnIsland(raid,x,y,critter)){
      troop.cx=x;troop.cy=y;troop.detour=side;return;
    }
  }
}

function groundDetour(raid,troop,target){
  const critter=raid.gunboatBalance>=2&&troop.critter;
  const spacing=critter?.2:.30,columns=Math.round(12/spacing),rows=Math.round(13.5/spacing);
  const start=Math.min(rows-1,Math.floor(troop.cy/spacing))*columns+Math.min(columns-1,Math.floor(troop.cx/spacing));
  const queue=[start],parents=new Map([[start,-1]]);
  let best=start,remaining=distance(troop,target);
  const point=index=>({cx:(index%columns+.5)*spacing,cy:(Math.floor(index/columns)+.5)*spacing});
  for(let i=0;i<queue.length;i++){
    const current=queue[i],x=current%columns,y=Math.floor(current/columns);
    if(current!==start){
      const gap=distance(point(current),target);
      if(gap<remaining){best=current;remaining=gap;}
      if(gap<(critter?.13:.30))break;
    }
    const origin=current===start?troop:point(current);
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const xx=x+dx,yy=y+dy,index=yy*columns+xx;
      if(xx<0||xx>=columns||yy<0||yy>=rows||parents.has(index))continue;
      const next=point(index);
      if(!canMoveOnIsland(raid,next.cx,next.cy,critter)||
        !canMoveOnIsland(raid,(origin.cx+next.cx)/2,(origin.cy+next.cy)/2,critter))continue;
      parents.set(index,current);queue.push(index);
    }
  }
  const path=[];
  while(best!==start){path.push(point(best));best=parents.get(best);}
  return path.reverse();
}

// All fighters following the same signal can share one search from its
// destination. Quarter-tile cells leave clearance on both sides of a wall.
const signalColumns=48,signalRows=54;
function signalCell({cx,cy}){
  return Math.max(0,Math.min(signalColumns-1,Math.floor(cx*4)))+
    signalColumns*Math.max(0,Math.min(signalRows-1,Math.floor(cy*4)));
}
function signalPoint(i){
  return {cx:(i%signalColumns+.5)/4,cy:(Math.floor(i/signalColumns)+.5)/4};
}
function signalRoutes(raid,signal){
  const links=new Int16Array(signalColumns*signalRows).fill(-1);
  const building=raid.buildings[signal.target],queue=[];
  let goal=-1,best=Infinity;
  for(let i=0;i<links.length;i++){
    const p=signalPoint(i);
    if(!canMoveOnIsland(raid,p.cx,p.cy)){links[i]=-2;continue;}
    const point=building?nearestBuildingEdge(p,building):signal;
    const gap=(p.cx-point.cx)**2+(p.cy-point.cy)**2;
    if(building&&gap<=.2**2)queue.push(i);
    if(gap<best){goal=i;best=gap;}
  }
  if(goal<0)return links;
  if(!queue.length)queue.push(goal);
  for(const i of queue)links[i]=i;
  for(let cursor=0;cursor<queue.length;cursor++){
    const i=queue[cursor],x=i%signalColumns;
    for(const j of [i-signalColumns,i+signalColumns,x?i-1:-1,x<signalColumns-1?i+1:-1]){
      if(links[j]!==-1)continue;
      if(raid.flareRally){
        const a=signalPoint(i),b=signalPoint(j);
        if(!canMoveOnIsland(raid,(a.cx+b.cx)/2,(a.cy+b.cy)/2))continue;
      }
      links[j]=i;
      queue.push(j);
    }
  }
  return links;
}
function clearSignalPath(raid,troop,point){
  // Test the positions the unit will actually occupy, including the short
  // final step. Fixed spacing can otherwise miss a corner on the first step.
  const steps=distance(troop,point)/Math.max(.01,troop.pace??.155);
  for(let i=1;i<steps;i++)if(!canMoveOnIsland(raid,
    troop.cx+(point.cx-troop.cx)*i/steps,troop.cy+(point.cy-troop.cy)*i/steps))return false;
  return canMoveOnIsland(raid,point.cx,point.cy);
}
function followSignal(raid,troop,signal){
  const move=point=>{
    const gap=distance(troop,point);
    if(gap<.005)return false;
    const fraction=Math.min(1,(troop.pace??.155)/gap);
    const cx=troop.cx+(point.cx-troop.cx)*fraction,cy=troop.cy+(point.cy-troop.cy)*fraction;
    if(!canMoveOnIsland(raid,cx,cy))return false;
    troop.cx=cx;troop.cy=cy;
    troop.signalWaypoint=point;
    return true;
  };
  if(troop.signalWaypoint&&move(troop.signalWaypoint))return true;
  if(signal.target===undefined&&clearSignalPath(raid,troop,signal))return move(signal);
  const links=raid.signalRoutes??=signalRoutes(raid,signal);
  let cell=signalCell(troop);
  // A sealed destination leaves the squad fighting on its side of the obstruction.
  if(links[cell]<0)return false;
  let point=signalPoint(cell);
  // Take the longest clear segment so movement stays smooth around corners.
  while(links[cell]!==cell){
    const next=signalPoint(links[cell]);
    if(!clearSignalPath(raid,troop,next))break;
    point=next;
    cell=links[cell];
  }
  return move(point);
}

function rallyAtFlare(raid,troop,signal){
  const building=raid.buildings[signal.target];
  const point=building?nearestBuildingEdge(troop,building):signal;
  // A flare on a building marks a rally at its footprint, not an attack
  // order. Ground flares use the actual marker, not weapon range.
  const arrival=building ? .16 : .28;
  if(distance(troop,point)<=arrival&&clearSignalPath(raid,troop,point))return true;
  if(followSignal(raid,troop,signal))return false;
  // The exact point can be on a wall or behind a sealed perimeter. Use the
  // closest reachable spot rather than leave the whole squad stuck.
  if(!troop.flareDetour)troop.flareDetour=groundDetour(raid,troop,point);
  const path=troop.flareDetour;
  while(path.length&&distance(troop,path[0])<=.045)path.shift();
  if(!path.length)return true;
  const {cx,cy}=troop;
  advanceTroop(raid,troop,path[0]);
  return cx===troop.cx&&cy===troop.cy;
}

function walkToRally(raid,troop,flag){
  const target=troop.landingTarget;
  const remaining=distance(troop,target);
  if(flowsThroughFlag(raid)){
    // Each soldier passes their own waypoint. Only abandon it if blocked by terrain.
    if(remaining<=Math.max(troop.pace,islandBattle(raid)?.075:.13)){
      delete troop.landingTarget;
      return;
    }
    if(remaining<(troop.rallyBest??Infinity)-.02){
      troop.rallyBest=remaining;troop.rallyWait=0;
    }else if(++troop.rallyWait>=12){
      delete troop.landingTarget;
      return;
    }
    advanceTroop(raid,troop,target);
    return;
  }
  if(islandBattle(raid)){
    // The narrow landing beach can border a wall or an occupied tile. A
    // blocked straggler must not hold the entire squad at the waterline.
    if(remaining<=.08||(troop.rallySteps??0)>=25){delete troop.landingTarget;return;}
    troop.rallySteps=(troop.rallySteps??0)+1;
    advanceTroop(raid,troop,target,troop.pace*1.12);
    return;
  }
  if(remaining<=.14){delete troop.landingTarget;return;}
  const path=troop.rallyPath;
  if(path?.length&&distance(troop,path[0])<.18){
    path.shift();
    troop.rallyBest=Infinity;
  }
  const gap=path?.length?distance(troop,path[0]):remaining;
  if(gap<(troop.rallyBest??Infinity)-.08){troop.rallyBest=gap;troop.rallyWait=0;}
  else troop.rallyWait=(troop.rallyWait??0)+1;
  if(troop.rallyWait>=18){
    if(remaining<=.27||(Math.hypot(troop.cx-flag.x,troop.cy-flag.y)<1.1&&remaining<=.65)){
      delete troop.landingTarget;
      return;
    }
    troop.rallyPath=groundDetour(raid,troop,target);
    troop.rallyBest=Infinity;
    troop.rallyWait=0;
  }
  const across=target.cx-troop.cx;
  const lead=troop.cx+Math.sign(across)*Math.min(.72,Math.abs(across));
  // Follow the beach around coves before turning into the formation at the flag.
  const next=troop.rallyPath?.[0]??(Math.abs(across)>.76?{cx:lead,cy:raidShoreFor(raid,lead)-troop.beachLane}:target);
  advanceTroop(raid,troop,next,troop.pace*1.12);
}

function findCritterContact(raid,troop,target,living){
  const half=critterBaseHalfSize(target),reach=half+critterStandOff;
  const occupied=living.filter(unit=>unit!==troop&&unit.critterContact?.target===target.id).map(unit=>unit.critterContact);
  const slots=Math.max(1,Math.floor(half*2/critterSpacing)+1);
  let contact,nearest=Infinity;
  for(const axis of [0,1])for(const side of [-1,1])for(let i=0;i<slots;i++){
    const offset=(i-(slots-1)/2)*critterSpacing;
    const cx=target.cx+(axis?offset:side*reach),cy=target.cy+(axis?side*reach:offset);
    const candidate={cx,cy,target:target.id,heading:axis?-side*Math.PI/2:side===1?Math.PI:0};
    const gap=distance(troop,candidate);
    if(gap>=nearest||occupied.some(point=>distance(point,candidate)<critterSpacing-.01)||
      !canMoveOnIsland(raid,cx,cy,true))continue;
    contact=candidate;nearest=gap;
  }
  return contact;
}

function critterLandingPoint(raid,cx,cy){
  if(canMoveOnIsland(raid,cx,cy,true))return {cx,cy};
  for(let radius=.16;radius<=2.4;radius+=.16)for(let i=0;i<16;i++){
    const angle=i*Math.PI/8,x=cx+Math.cos(angle)*radius,y=cy+Math.sin(angle)*radius;
    if(canMoveOnIsland(raid,x,y,true))return {cx:x,cy:y};
  }
  return {cx,cy};
}

function closeOnBuilding(raid,troop,target,contact,living,heldPositions){
  if(contact?.target!==target.id){
    troop.meleeReady=false;
    troop.critterContact=contact=findCritterContact(raid,troop,target,living);
    if(!contact){
      const alternatives=raid.structures.filter(building=>building!==target&&building.health>0)
        .sort((a,b)=>distance(troop,a)-distance(troop,b));
      for(const alternative of alternatives){
        contact=findCritterContact(raid,troop,alternative,living);
        if(contact){troop.critterContact=contact;break;}
      }
    }
    troop.critterPath=null;
    troop.critterWait=0;
    troop.critterProgress=Infinity;
  }
  if(!contact)return null;
  target=raid.buildings[contact.target];
  if(distance(troop,contact)<.09)heldPositions?.set(troop,null);
  if(distance(troop,contact)<=.014){
    troop.meleeReady=true;
    return target;
  }
  troop.meleeReady=false;
  const path=troop.critterPath;
  if(path?.length&&distance(troop,path[0])<.11){
    path.shift();
    troop.critterProgress=Infinity;
  }
  const gap=distance(troop,path?.[0]??contact);
  if(gap<troop.critterProgress-.012){
    troop.critterProgress=gap;
    troop.critterWait=0;
  }else if(++troop.critterWait===10){
    troop.critterPath=groundDetour(raid,troop,contact);
    troop.critterProgress=Infinity;
    troop.critterWait=0;
  }
  advanceTroop(raid,troop,troop.critterPath?.[0]??contact);
  return null;
}

function spreadRaidTroops(raid,living,heldPositions) {
  const troops=living.filter(troop=>troop.health>0);
  const tighter=raid.combatRevision>=raidCrowdingRevision;
  const radii=troops.map(troop=>(troop.type==='tank'?.46:troop.critter?raid.gunboatBalance>=2?.084:.15:
    troop.type==='gunner'||troop.type==='valka'?.31:.27)*(islandBattle(raid)?.19:tighter&&!troop.critter?.62:1));
  const budgets=raid.rulesVersion>=raidRallyVersion?troops.map(troop=>(troop.pace??.10)*(tighter&&!troop.critter?.19:.28)):null;
  function makeRoom(index,dx,dy){
    const troop=troops[index];
    if(troop.landingTarget&&!budgets)return;
    if(budgets){
      if(budgets[index]<=0)return;
      const factor=Math.min(1,budgets[index]/Math.hypot(dx,dy));
      dx*=factor;dy*=factor;
    }
    if(flowsThroughFlag(raid)&&!troop.critter){
      // Allow overtaking. A neighbour can nudge a walker sideways, never backwards.
      const vx=troop.moveX,vy=troop.moveY;
      const dot=dx*vx+dy*vy;
      if(dot<0){
        const projection=dot/(vx*vx+vy*vy);
        dx-=vx*projection;dy-=vy*projection;
      }
    }
    let x=troop.cx+dx,y=troop.cy+dy;
    const position=heldPositions.get(troop);
    if(position===null)return;
    if(position){
      const {target,reach}=position;
      const offsetX=x-target.cx,offsetY=y-target.cy;
      const length=Math.hypot(offsetX,offsetY);
      // Let a firing troop slide along its range limit while it makes room.
      if(length>reach){
        x=target.cx+offsetX*(reach-.001)/length;
        y=target.cy+offsetY*(reach-.001)/length;
      }
    }
    if(canMoveOnIsland(raid,x,y,raid.gunboatBalance>=2&&troop.critter)){
      if(budgets)budgets[index]-=Math.hypot(x-troop.cx,y-troop.cy);
      troop.cx=x;troop.cy=y;
    }
  }
  for(let i=0;i<troops.length;i++){
    const a=troops[i];
    for(let j=i+1;j<troops.length;j++){
      const b=troops[j],gap=radii[i]+radii[j];
      const dx=b.cx-a.cx,dy=b.cy-a.cy;
      const squared=dx*dx+dy*dy;
      if(squared>=gap*gap)continue;
      const length=Math.sqrt(squared);
      // Separate coincident pairs along the horizontal axis of the isometric view.
      const push=Math.min(.1,(gap-length)*.5);
      const x=length?dx/length*push:push*Math.SQRT1_2;
      const y=length?dy/length*push:-x;
      makeRoom(i,-x,-y);
      makeRoom(j,x,y);
    }
  }
}

function blockingWall(troop, target, walls, island) {
  if (!walls.size || target.type === 'wall') return target;
  const dx = target.cx - troop.cx, dy = target.cy - troop.cy;
  const length = dx ** 2 + dy ** 2;
  if (!length) return target;
  let blocker, nearest = Math.min(1, (troop.range + (island?.24:.75)) / Math.sqrt(length));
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
      if(island){
        // Clip the line of approach to the actual square wall. The larger
        // radius of an AI map would close even a one-tile gate on a home island.
        const half=wall.size/2+.024;
        if(!dx&&Math.abs(x)>half||!dy&&Math.abs(y)>half)continue;
        const ax=dx?(x-half)/dx:-Infinity,bx=dx?(x+half)/dx:Infinity;
        const ay=dy?(y-half)/dy:-Infinity,by=dy?(y+half)/dy:Infinity;
        const enter=Math.max(0,Math.min(ax,bx),Math.min(ay,by)),exit=Math.min(Math.max(ax,bx),Math.max(ay,by));
        if(enter<=exit&&enter<nearest){blocker=wall;nearest=enter;}
        continue;
      }
      const along = (dx * x + dy * y) / length;
      if (along > 0 && along < nearest && (x - along * dx) ** 2 + (y - along * dy) ** 2 < (wall.radius + 0.17) ** 2) {
        blocker = wall;
        nearest = along;
      }
    }
  }
  return blocker || target;
}

// Movement collides with the square foundation. Measuring a melee strike from
// the centre of its inscribed circle left even a flat HQ wall out of reach.
function nearestBuildingEdge(unit,building){
  return {
    cx:Math.max(building.x,Math.min(unit.cx,building.x+building.size)),
    cy:Math.max(building.y,Math.min(unit.cy,building.y+building.size))
  };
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

export function protectedBySmoke(raid,troop){
  return raid.combatRevision>=2&&inSupportZone(raid,'smoke',troop);
}
// Only count health actually removed from landed squads. Exclude overkill,
// friendly fire, smoke and summoned critters from the defence breakdown.
function recordDefenseHit(raid,building,troop,damage){
  if(!building||!islandBattle(raid)||!troop.berth||troop.health<=0)return;
  building.damageDealt=(building.damageDealt??0)+Math.min(troop.health,damage);
  if(troop.health<=damage)building.stopped=(building.stopped??0)+1;
}
function hitTroop(raid,troop,damage,type,shockTicks=type==='emplauncher'||type==='empmine'?6:0,building) {
  if(protectedBySmoke(raid,troop))return;
  const amount=damage*(type==='antitankmine'&&troop.type==='tank'?1.85:1);
  recordDefenseHit(raid,building,troop,amount);
  troop.health-=amount;
  if(shockTicks)troop.stunned=Math.max(troop.stunned||0,shockTicks);
}

function explodeMine(raid,mine,troops){
  mine.health=0;mine.destroyedAt=raid.tick;
  for(const troop of troops){
    if(troop.health<=0||distance(mine,troop)>mine.mineSplash||protectedBySmoke(raid,troop))continue;
    recordDefenseHit(raid,mine,troop,mine.mine);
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
  const matched=raid.gunboatBalance>=1;
  const radius=shot.type==='shock'&&raid.shockRadiusTiles!==undefined?raidSupportRadius(raid,'shock'):
    modern?battleDistance(raid,shot.type==='medkit'&&!flowsThroughFlag(raid)?3.5:spec.radius):legacySupportRadius[shot.type];
  if(shot.type==='artillery'||shot.type==='barrage'){
    const damage=modern?Math.round(shot.value*gunboatBuildingDamageScale):
      (shot.type==='artillery'?130:58)*1.12**(raid.gunboat.hq-1);
    const unitRadius=modern?battleDistance(raid,spec.unitRadius):radius;
    const troopDamage=modern?(matched?shot.value:damage):damage*.6;
    for(const b of raid.buildings){
      if(b.health<=0)continue;
      const touches=raid.combatRevision>=2?distance(shot,nearestBuildingEdge(shot,b))<=radius:distance(shot,b)<=radius+b.radius;
      if(!touches)continue;
      if(b.mineTrigger){explodeMine(raid,b,raid.troops);continue;}
      b.health-=b.mine?b.health:damage;
      if(b.health<=0)b.destroyedAt=raid.tick;
    }
    for(const troop of raid.troops){
      if(troop.health>0&&distance(shot,troop)<=unitRadius)
        hitTroop(raid,troop,troopDamage,shot.type);
    }
    raidEffect(raid,shot,shot,'impact',{weapon:shot.type,...(modern?{support:true,radius}:{})});
    return;
  }
  if(shot.type==='critters'){
    const count=shot.value??6;
    const stats=gunboatCritterStats;
    for(let i=0;i<count;i++){
      const angle=modern?i*2.39996323:i*Math.PI/3;
      const spread=modern?.20+.34*Math.sqrt(i/count):.3;
      const cx=Math.max(.15,Math.min(11.85,shot.cx+spread*Math.cos(angle)));
      const cy=Math.min(raidShoreFor(raid,cx)-.2,Math.max(.15,shot.cy+spread*Math.sin(angle)));
      const point=raid.gunboatBalance>=2?critterLandingPoint(raid,cx,cy):{cx,cy};
      raid.troops.push({berth:0,type:'infantry',critter:true,...point,health:110,maxHealth:110,
        damage:21,attackTicks:5,range:1.05,delay:i%3,heading:modern?angle:0,
        ...(raid.rulesVersion>=raidRallyVersion?{pace:.155*rallyWalkScale}:{}),
        ...(matched?{health:stats.health,maxHealth:stats.health,damage:stats.damage*stats.interval,
          attackTicks:stats.interval/raidTickSeconds,range:battleDistance(raid,stats.range),
          pace:battleDistance(raid,stats.speed)*raidTickSeconds*(islandBattle(raid)?1:rallyWalkScale)}:{}),
        ...(!modern?{expires:raid.tick+100}:{})});
    }
    if(modern)raidEffect(raid,shot,shot,'supportDrop',{weapon:shot.type,radius:.45});
    return;
  }
  const seconds=shot.type==='medkit'?gunboatMedkitPulses*gunboatMedkitPulseSeconds:shot.value;
  const duration=modern?Math.ceil(seconds/raidTickSeconds):{flare:35,medkit:30,shock:25,smoke:30}[shot.type];
  const zone={...shot,radius,starts:raid.tick,expires:raid.tick+duration};
  if(shot.type==='flare'){
    const locked=raid.buildingFlareLock&&shot.target!==undefined;
    if(locked&&!(raid.buildings[shot.target]?.health>0))return;
    raid.supportZones=raid.supportZones.filter(zone=>zone.type!=='flare');
    raid.flare=zone;
    raid.signalRoutes=null;
    // Pick a fresh target at the rally point instead of marching back across
    // the island to whatever the squad was fighting before the signal.
    if(raid.combatRevision>=1)for(const troop of raid.troops){
      if(!troop.critter&&(raid.flareRally||troop.damage)){
        delete troop.targetId;
        delete troop.signalWaypoint;
        if(raid.flareRally){
          if(locked)delete troop.pendingFlare;
          else troop.pendingFlare=zone;
          delete troop.flareDetour;
        }
      }
    }
  }
  raid.supportZones.push(zone);
  if(modern)raidEffect(raid,shot,shot,'supportDrop',{weapon:shot.type,radius});
}

export function inSupportZone(raid,type,unit){
  if(!raid.supportZones.length)return false;
  const footprint=raid.combatRevision>=2&&type==='shock'&&unit.size>0&&!unit.mine;
  return raid.supportZones.some(zone=>zone.type===type&&
    distance(zone,footprint?nearestBuildingEdge(zone,unit):unit)<=zone.radius);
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
  if(islandBattle(raid))building.shotsFired=(building.shotsFired??0)+1;
  if(building.mine)building.health=0;
  if(flight){
    raid.projectiles.push({x:building.cx,y:building.cy,cx:target.cx,cy:target.cy,from:raid.tick,
      until:raid.tick+flight,type,damage,splash,matchedStats,buildingId:building.id,heading:building.aim});
  }else{
    hitTroop(raid,target,damage,type,shockTicks,building);
    if(splash)for(const unit of living){
      if(unit!==target&&unit.health>0&&distance(target,unit)<splash)hitTroop(raid,unit,damage*(matchedStats?1:.45),type,shockTicks,building);
    }
  }
  const kind=building.mine?'mine':type==='flamethrower'?'flame':type==='emplauncher'?'shock':'defense';
  raidEffect(raid,building,target,kind,{buildingId:building.id,weapon:type,flight,heading:building.aim});
}

// Old missions carry their original defense snapshot and lack flameSweep.
function sweepFlames(raid, building, target, visible, range) {
  const ax=Math.cos(building.aim),ay=Math.sin(building.aim);
  for(const unit of visible){
    if(unit.health<=0)continue;
    const dx=unit.cx-building.cx,dy=unit.cy-building.cy;
    const d=Math.hypot(dx,dy);
    // A short 60-degree cone catches nearby groups but does not wrap behind.
    if(d>range||(unit!==target&&dx*ax+dy*ay<d*.8660254))continue;
    const multiplier=unit.type==='tank'?.33:unit.type==='gunner'?.75:
      ['infantry','valka','medic'].includes(unit.type)?1.65:1;
    hitTroop(raid,unit,building.defense[0]*multiplier,'flamethrower',0,building);
  }
  building.flameActive=true;
}

export function stepRaid(raid) {
  if (raid.result) return;
  raid.tick++;
  const currentCombat=raid.combatRevision>=1;
  const revisedCombat=raid.combatRevision>=2;
  if (raid.effects) raid.effects.length = 0;
  for(const squad of raid.squads)if(squad.deployed&&!squad.landed&&squad.arrivesAt<=raid.tick){
    landRaidSquad(raid,squad,squad.landing??raid.landings[squad.lane]);
  }
  const revisedSupport=raid.rulesVersion>=raidSupportVersion;
  if(raid.gunboat){
    if(revisedCombat){
      // Apply cover before any simultaneous impacts, independent of tap order.
      // Expired medkits still need their final healing pulse below.
      raid.supportZones=raid.supportZones.filter(z=>z.type!=='smoke'||z.expires>raid.tick);
      for(let i=raid.projectiles.length-1;i>=0;i--){
        const shot=raid.projectiles[i];
        if(shot.kind!=='support'||shot.type!=='smoke'||shot.until>raid.tick)continue;
        raid.projectiles.splice(i,1);
        supportImpact(raid,shot);
      }
    }
    for(let i=0;i<raid.projectiles.length;){
      const shot=raid.projectiles[i];
      if(shot.kind!=='support'||shot.until>raid.tick){i++;continue;}
      raid.projectiles.splice(i,1);
      supportImpact(raid,shot);
      if(currentCombat&&raid.headquarters?.health<=0){
        creditDestructionEnergy(raid);
        endRaid(raid,'victory');
        return;
      }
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
  const heldPositions=raid.rulesVersion>=raidFormationVersion?new Map():null;
  const rallySquads=new Map(raid.squads.filter(squad=>squad.rally).map(squad=>[squad.berth,squad]));
  // Older recordings let a flare skip the landing flag. New squads assemble
  // first, then respond to whichever signal is still burning when ready.
  if(raid.flare&&!revisedCombat)for(const squad of rallySquads.values())squad.rallied=true;
  const flareTarget=raid.buildings[raid.flare?.target];
  const lockedFlare=raid.buildingFlareLock&&flareTarget?.health>0;
  const groundSignal=raid.flare&&raid.flare.target===undefined?raid.flare:null;
  for (const troop of living) {
    if(flowsThroughFlag(raid)){troop.moveX=troop.cx;troop.moveY=troop.cy;}
    const underSmoke=(troop.damage||!revisedSupport)&&inSupportZone(raid,'smoke',troop);
    // Keep fighters ready through overlapping screens and while assembling.
    if(revisedCombat&&underSmoke)troop.delay=0;
    const followsFlare=!raid.flareRally&&(!raid.gunboat?.abilityLevels||troop.damage&&!troop.critter);
    let focus=(followsFlare&&flareTarget?.health>0||lockedFlare&&troop.damage&&!troop.critter)?flareTarget:raid.buildings[raid.focus];
    let groundFlare=followsFlare?groundSignal:null;
    if(raid.flareRally&&!lockedFlare&&!troop.critter&&raid.flare&&troop.reachedFlare!==raid.flare)
      troop.pendingFlare=raid.flare;
    if(troop.stunned){
      heldPositions?.set(troop,null);
      troop.stunned--;
      continue;
    }
    if (troop.delay > 0) troop.delay--;
    const squad=rallySquads.get(troop.berth);
    if(squad&&!squad.rallied){
      if(troop.landingTarget)walkToRally(raid,troop,squad.rally);
      if(troop.landingTarget)continue;
      if(!flowsThroughFlag(raid)){
        heldPositions?.set(troop,null);
        continue;
      }
    }
    if(squad)delete troop.landingTarget;
    else if(troop.landingTarget){
      if(!groundFlare&&!focus&&distance(troop,troop.landingTarget)>.12){
        const {cx,cy}=troop;
        advanceTroop(raid,troop,troop.landingTarget,Math.max(.28,troop.pace));
        if(troop.cx!==cx||troop.cy!==cy)continue;
      }
      delete troop.landingTarget;
    }
    if(underSmoke&&raid.gunboatBalance>=1&&!revisedCombat)troop.delay=0;
    if(troop.pendingFlare){
      const signal=troop.pendingFlare;
      if(!rallyAtFlare(raid,troop,signal))continue;
      troop.reachedFlare=signal;
      delete troop.pendingFlare;
      delete troop.signalWaypoint;
      delete troop.flareDetour;
      troop.targetId=troop.damage?closest(troop,raid.objectives??raid.structures)?.id:undefined;
      focus=null;
    }
    if((currentCombat||raid.gunboatBalance>=1)&&groundFlare&&
        (troop.reachedFlare===groundFlare||distance(troop,groundFlare)<=.28)){
      troop.reachedFlare=groundFlare;
      groundFlare=null;
    }
    if(groundFlare&&distance(troop,groundFlare)>.28){
      if(!currentCombat||!raid.landings){advanceTroop(raid,troop,groundFlare);continue;}
      if(followSignal(raid,troop,groundFlare))continue;
      troop.reachedFlare=groundFlare;
      groundFlare=null;
    }
    if(underSmoke&&!revisedCombat){
      if(currentCombat&&focus&&focus===flareTarget&&followSignal(raid,troop,raid.flare))continue;
      const destination=focus??closest(troop,raid.structures);
      if(destination&&!groundFlare&&!(raid.gunboatBalance>=2&&troop.meleeReady&&
        raid.buildings[troop.critterContact?.target]?.health>0))advanceTroop(raid,troop,destination);
      continue;
    }
    if (!troop.damage) {
      const allies = living.filter(t => t !== troop && t.damage && (!t.critter||!currentCombat&&!raid.gunboat?.abilityLevels));
      const patient = closest(troop, allies.filter(t => t.health < t.maxHealth)) ??
        (currentCombat?closest(troop,living.filter(t=>t!==troop&&t.type==='medic'&&t.health<t.maxHealth)):null);
      const target = patient || closest(troop, allies);
      if (!target) continue;
      if (distance(troop, target) > (patient ? troop.range : islandBattle(raid)?.68:1.4)) {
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
      intention = closest(troop, raid.objectives??raid.structures);
      troop.targetId = intention?.id;
    }
    if (!intention) break;
    let target = blockingWall(troop, intention, raid.walls, !!raid.objectives);
    if (target.health <= 0) continue;
    if(troop.critter&&raid.gunboatBalance>=2){
      const contact=troop.critterContact;
      if(contact&&raid.buildings[contact.target]?.health>0)target=raid.buildings[contact.target];
      target=closeOnBuilding(raid,troop,target,contact,living,heldPositions);
      if(!target)continue;
    }else{
      const melee=currentCombat&&troop.type==='valka';
      const aim=melee?nearestBuildingEdge(troop,target):target;
      const reach=melee?troop.range:troop.range+target.radius;
      if(distance(troop,aim)>reach){
        if(currentCombat&&target===flareTarget&&focus&&followSignal(raid,troop,raid.flare))continue;
        if(!groundFlare)advanceTroop(raid,troop,aim);
        continue;
      }
      heldPositions?.set(troop,{target:aim,reach});
    }
    // Move into range as usual, hold there under cover and attack together
    // on the first clear tick. Medics are still allowed to heal.
    if(underSmoke)continue;
    if (!(troop.delay>0)) {
      target.health -= troop.damage;
      troop.delay = troop.attackTicks+Math.min(0,troop.delay??0);
      if(troop.healOnHit)troop.health=Math.min(troop.maxHealth,troop.health+troop.healOnHit);
      if (troop.type === 'grenadier') {
        for (const building of raid.structures) {
          if (building !== target && building.health > 0 && distance(target, building) < (islandBattle(raid)?.56:1.25) + building.radius){
            building.health -= troop.damage * 0.35;
            if(building.health<=0)building.destroyedAt=raid.tick;
          }
        }
      }
      if(target.health<=0)target.destroyedAt=raid.tick;
      const effect=troop.critter?'headbutt':['rocketeer','tank','grenadier'].includes(troop.type)?'blast':troop.type==='valka'?'slam':'shot';
      troopAction(raid,troop,target,effect);
      if(currentCombat&&raid.headquarters?.health<=0){
        creditDestructionEnergy(raid);
        endRaid(raid,'victory');
        return;
      }
    }
  }
  for(const squad of rallySquads.values())if(!squad.rallied&&squad.landed&&
      !living.some(troop=>troop.berth===squad.berth&&troop.health>0&&troop.landingTarget))squad.rallied=true;
  if(flowsThroughFlag(raid))for(const t of living){
    t.moveX=t.cx-t.moveX;t.moveY=t.cy-t.moveY;
  }
  if(heldPositions)spreadRaidTroops(raid,living,heldPositions);
  for(let i=raid.projectiles.length-1;i>=0;i--){
    const shot=raid.projectiles[i];
    if(shot.kind==='support'||shot.until>raid.tick)continue;
    raid.projectiles.splice(i,1);
    for(const troop of living)if(troop.health>0){
      const distanceToImpact=distance(shot,troop);
      if(distanceToImpact<shot.splash)hitTroop(raid,troop,shot.damage*(shot.matchedStats||distanceToImpact<.42?1:.55),
        shot.type,undefined,raid.buildings[shot.buildingId]);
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
    if(building.flameSweep){
      building.tracking=!!inRange;
      building.flameActive=false;
      if(inRange){
        building.aim=Math.atan2(target.cy-building.cy,target.cx-building.cx);
        if(!inSupportZone(raid,'shock',building))sweepFlames(raid,building,target,visible,range);
      }
      continue;
    }
    if(inRange){
      building.aim=Math.atan2(target.cy-building.cy,target.cx-building.cx);
      if(raid.landings&&building.defense&&!building.tracking)building.delay=Math.max(building.delay,2);
    }
    building.tracking=!!inRange;
    if(building.delay>0){building.delay--;continue;}
    if(inRange&&!inSupportZone(raid,'shock',building))fireDefense(raid,building,target,living);
  }
  if(raid.gunboat){
    if(revisedSupport&&(!raid.flareRally||raid.buildingFlareLock)&&raid.flare?.target!==undefined&&raid.buildings[raid.flare.target]?.health<=0){
      raid.supportZones=raid.supportZones.filter(zone=>zone!==raid.flare);
      raid.flare=null;
    }
    creditDestructionEnergy(raid);
  }
  if (raid.headquarters?.health <= 0) endRaid(raid, 'victory');
  else checkRaidForces(raid,living,currentCombat);
  if (!raid.result&&raid.tick>=raidTickLimit)endRaid(raid,'timeout');
}

// Reconstruct only from a server-issued mission and validated commands. A
// browser checkpoint never supplies health, ammunition, positions or loot.
export function raidAtTick(mission, orders, tick, animated = true) {
  if (!Number.isInteger(tick) || tick < 0 || tick > raidTickLimit) return null;
  const roster=landingTroopRoster(mission.troopBalance??0);
  if (!Array.isArray(orders) || !orders.length || orders.length > raidOrderLimit ||
      !mission.squads.some(s => roster[s.type]?.damage)) return null;
  if (orders[0]?.tick !== 0 || (orders[0].kind!=='deploy'&&!(mission.gunboat&&orders[0].kind==='support'))) return null;
  const raid = createRaidState(mission, animated);
  for (const order of orders) {
    if (!order || !Number.isInteger(order.tick) || order.tick < raid.tick || order.tick >= raidTickLimit) return null;
    while (!raid.result && raid.tick < order.tick) stepRaid(raid);
    if (!issueRaidOrder(raid, order)) return null;
  }
  if (tick < raid.tick) return null;
  while (!raid.result && raid.tick < tick) stepRaid(raid);
  return raid;
}

export function replayRaidOrders(mission, orders) {
  return raidAtTick(mission, orders, raidTickLimit, false)?.result ?? null;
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
