import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';

import { localWorker } from './worker-test-harness.mjs';
import { prepareRaid, scout as scoutVillage, settleRaid, validVillage } from '../multiplayer/game-rules.mjs';
import { createRaidMission, createRaidState, issueRaidOrder, raidAbilityCost, raidApproachTicks, raidBeachEdge, raidBuildingEnergy, raidDefenseDps, raidDefenseMinimum, raidLandingSquads, raidRampExit, replayRaidOrders, stepRaid } from '../src/raid-engine.mjs';

const beachOrders = [{ tick:0, kind:'deploy', berth:1, lane:1 }];

const worker = await localWorker('frontier-multiplayer-test');
const url = worker.origin;
const fixture = JSON.parse(await readFile(new URL('./fixtures/v11-starter-village.json', import.meta.url), 'utf8'));
const playSessions = new Map();
function village(name, attacking) {
  const source = structuredClone(fixture);
  source.profile.name = name;
  source.buildings = source.buildings.filter(b => ['hq', 'lumber', 'tower', 'radar', 'goldstorage', 'cottage'].includes(b.type));
  source.res.gold = attacking ? 650 : 6500;
  source.res.wood = attacking ? 100 : 1500;
  source.res.iron = 500;
  source.paths = ['21,49', '21,50'];
  source.landingCraft = attacking ? [{ berth: 1, squad: { type: 'infantry', count: 5, paid: 150 } }] : [];
  return source;
}
async function request(path, { key, body, method = 'GET', status = 200, cookie = false } = {}) {
  const headers = { Origin: url };
  if (key) headers.Cookie = key;
  if (playSessions.has(key)) headers['X-Play-Session'] = playSessions.get(key);
  if (body) headers['Content-Type'] = 'application/json';
  const response = await worker.fetch(url + '/api/' + path, { method, headers, body: body && JSON.stringify(body) });
  const data = await response.json();
  assert.equal(response.status, status, path + (data.error ? ' — ' + data.error : ''));
  return cookie ? { ...data, cookie: response.headers.get('Set-Cookie') } : data;
}
async function account(village, status = 200) {
  const { nonce } = await request('auth/google/challenge', { method: 'POST', body: {} });
  const credential = await worker.credential(randomUUID(), nonce);
  const result = await request('auth/google', { method: 'POST', body: { village, nonce, credential }, status, cookie: true });
  if (status !== 200) return;
  const key = result.cookie.split(';', 1)[0];
  playSessions.set(key, result.playSession);
  return { ...result, key };
}

try {
  const levelOne=[
    ['infantry',140,30,5],['gunner',1000,5.2,1],['rocketeer',50,160,10],
    ['grenadier',450,200,10],['valka',400,160,5],['medic',500,0,3],['nyx',250,2420,11]
  ];
  for(const [type,health,damage,interval] of levelOne){
    const raid=createRaidState(createRaidMission([{type:'hq',l:1,x:4,y:2}],[{berth:1,type,count:1}],{charted:true}));
    assert(issueRaidOrder(raid,beachOrders[0]));
    for(let tick=0;tick<raidApproachTicks;tick++)stepRaid(raid);
    assert.equal(raid.troops[0].maxHealth,health,type);
    assert.equal(raid.troops[0].damage,damage,type);
    assert.equal(raid.troops[0].attackTicks,interval,type);
    if(type==='medic')assert.equal(raid.troops[0].heal,12);
    if(type==='valka')assert.equal(raid.troops[0].healOnHit,40);
  }
  function deployedGunner(troopBalance) {
    const mission=createRaidMission([{type:'hq',l:1,x:4,y:2}],
      [{berth:1,type:'gunner',count:1}],{charted:true,troopBalance});
    const raid=createRaidState(mission);
    assert(issueRaidOrder(raid,beachOrders[0]));
    for(let tick=0;tick<raidApproachTicks;tick++)stepRaid(raid);
    return raid.troops[0];
  }
  assert.equal(deployedGunner(1).range,2.25);
  assert(deployedGunner(2).range<deployedGunner(1).range/2);
  assert(deployedGunner(2).pace<deployedGunner(1).pace);
  const landingMission=createRaidMission([{type:'hq',l:1,x:4,y:2}],
    [{berth:1,type:'infantry',count:5}],{charted:true});
  const beach=raidBeachEdge(6,53),deepLanding={...beachOrders[0],x:600,y:Math.round((beach-1.9)*100)};
  const landingRaid=createRaidState(landingMission),originalRaid=createRaidState({...landingMission,rulesVersion:1});
  for(const raid of [landingRaid,originalRaid]){
    assert(issueRaidOrder(raid,deepLanding));
    while(raid.tick<raidApproachTicks-1)stepRaid(raid);
    assert.equal(raid.troops.length,0);
    stepRaid(raid);
  }
  assert.equal(originalRaid.troops.length,5);
  assert(originalRaid.squads[0].landed);
  const landingSquad=landingRaid.squads[0];
  assert.equal(landingRaid.troops.length,1);
  assert(!landingSquad.landed);
  const [firstTroop]=landingRaid.troops;
  const ramp=raidRampExit(landingSquad,landingSquad.landing,landingRaid.shoreSeed,0);
  assert.equal(firstTroop.fromX,ramp.cx);
  assert.equal(firstTroop.fromY,ramp.cy);
  assert(firstTroop.cy<ramp.cy&&firstTroop.cy>landingSquad.landing.y);
  for(let size=2;size<=5;size++){
    stepRaid(landingRaid);
    assert.equal(landingRaid.troops.length,size);
  }
  assert(landingSquad.landed);
  const retreatFromBeach={tick:landingRaid.tick,kind:'retreat'};
  assert(issueRaidOrder(landingRaid,retreatFromBeach));
  assert.deepEqual(replayRaidOrders(landingMission,[deepLanding,retreatFromBeach]),landingRaid.result);

  const balancedVillage=village('New roster',true);
  balancedVillage.troopBalance=1;
  balancedVillage.level=balancedVillage.buildings.find(b=>b.type==='hq').l=2;
  balancedVillage.landingCraft=[{berth:1,l:1,squad:{type:'gunner',count:1,paid:100}}];
  assert(validVillage(balancedVillage));
  balancedVillage.landingCraft[0].squad.count=4;
  assert(!validVillage(balancedVillage));
  balancedVillage.landingCraft[0].squad={type:'talon',count:1,paid:80};
  assert(!validVillage(balancedVillage));
  delete balancedVillage.troopBalance;
  assert(validVillage(balancedVillage));

  const compactUpgrade=village('Compact Headquarters upgrade',false);
  const hall=compactUpgrade.buildings.find(b=>b.type==='hq'),checkAt=Date.now();
  compactUpgrade.buildingProgressionRevision=3;
  compactUpgrade.level=12;
  Object.assign(hall,{l:12,upgradeTo:13,buildEndsAt:checkAt+60000});
  assert(validVillage(compactUpgrade));
  assert.equal(scoutVillage(compactUpgrade,checkAt).hq,14);
  compactUpgrade.buildingProgressionRevision=4;
  compactUpgrade.level=14;
  Object.assign(hall,{l:14,upgradeTo:17});
  assert(validVillage(compactUpgrade));
  assert.equal(scoutVillage(compactUpgrade,checkAt).hq,14);
  assert.equal(scoutVillage(compactUpgrade,hall.buildEndsAt).hq,17);
  hall.upgradeTo=21;
  assert(!validVillage(compactUpgrade));

  const trapLayout=[{type:'hq',l:1,x:4,y:1}];
  const trapSquads=[{berth:1,type:'infantry',count:2}];
  for(const [type,damage,trigger,blast,stun] of [
    ['landmine',44,.55,3,0],['antitankmine',1130,.45,1.35,0],['empmine',42,.55,3,33]
  ]){
    const trapMission=createRaidMission([...trapLayout,{type,l:2,x:5,y:6}],trapSquads,{charted:true});
    const raid=createRaidState(trapMission),mine=raid.buildings[1];
    assert.equal(mine.mine,damage);
    assert.equal(mine.mineTrigger,trigger);
    assert.equal(mine.mineSplash,blast);
    assert(!raid.structures.includes(mine));
    assert(!Array.from(raid.ground.values()).some(cell=>cell.includes(mine)));
    const troop=offset=>({type:'gunner',berth:1,cx:mine.cx+offset,cy:mine.cy,
      range:100,delay:1000,damage:1,health:3000,maxHealth:3000});
    const triggerTroop=troop(trigger+.05),splashTroop=troop(blast-.01),outside=troop(blast+.01);
    raid.troops.push(triggerTroop,splashTroop,outside);
    stepRaid(raid);
    assert.equal(mine.detonatesAt,undefined);
    triggerTroop.cx=mine.cx+trigger-.05;
    stepRaid(raid);
    assert.equal(mine.detonatesAt,2+mine.mineFuse);
    assert.equal(triggerTroop.health,3000);
    for(let i=0;i<mine.mineFuse;i++)stepRaid(raid);
    assert.equal(mine.health,0);
    assert.equal(triggerTroop.health,3000-damage);
    assert.equal(splashTroop.health,3000-damage);
    assert.equal(splashTroop.stunned||0,stun);
    assert.equal(outside.health,3000);
    assert.deepEqual(raid.effects.find(effect=>effect.kind==='mine'),{
      x:mine.cx,y:mine.cy,toX:mine.cx,toY:mine.cy,kind:'mine',weapon:type,radius:blast
    });
    stepRaid(raid);
    assert(!raid.effects.some(effect=>effect.kind==='mine'));
  }
  const walkWith=type=>createRaidState(createRaidMission(type?
    [...trapLayout,{type,l:1,x:5,y:7}]:trapLayout,trapSquads,{charted:true}));
  const safe=walkWith(null),trapped=walkWith('landmine');
  for(const raid of [safe,trapped]){
    raid.troops.push({type:'infantry',berth:1,cx:5.5,cy:8.85,range:1,delay:1000,damage:1,health:200,maxHealth:200});
    stepRaid(raid);
  }
  assert.equal(trapped.buildings[1].detonatesAt,undefined);
  for(let i=0;i<7;i++)for(const raid of [safe,trapped])stepRaid(raid);
  assert.equal(trapped.troops[0].targetId,trapped.headquarters.id);
  assert.deepEqual(trapped.troops.map(({cx,cy})=>[cx,cy]),safe.troops.map(({cx,cy})=>[cx,cy]));
  assert(trapped.buildings[1].detonatesAt>trapped.tick);

  for(const charted of [true,false]){
    const mission=createRaidMission([
      ...trapLayout,
      {type:'tower',l:3,x:3,y:6},
      {type:'machinegun',l:2,x:6,y:6},
      {type:'mortar',l:2,x:9,y:6}
    ],trapSquads,{charted});
    assert.deepEqual(mission.buildings.slice(1).map(defense=>[defense.health,raidDefenseDps(defense)]),
      [[2010,48],[1740,14],[2180,14]]);
    assert.equal(mission.buildings[1].defenseReach,'Medium');
  }

  const grenadiers = [{ berth:1, squad:{ type:'grenadier', count:1, paid:185 } }];
  assert.equal(raidLandingSquads(grenadiers, 5).length, 0);
  const rangeMission = createRaidMission([
    { type:'hq', l:1, x:4, y:4 },
    { type:'tower', l:3, x:8, y:9 },
    { type:'farm', l:1, x:9, y:9 },
  ], raidLandingSquads(grenadiers, 6), { charted:true });
  const rangeTest = createRaidState(rangeMission);
  assert(issueRaidOrder(rangeTest, beachOrders[0]));
  const directOrder={ tick:0, kind:'focus', target:1 };
  assert(!issueRaidOrder(rangeTest,directOrder));
  const oldRaid=createRaidState({...rangeMission,rulesVersion:undefined});
  assert(issueRaidOrder(oldRaid,beachOrders[0]));
  assert(issueRaidOrder(oldRaid,directOrder));
  for (let tick=0; tick<raidApproachTicks-1; tick++) stepRaid(rangeTest);
  assert.equal(rangeTest.troops.length,0);
  assert.equal(rangeTest.buildings[1].firedAt,undefined);
  stepRaid(rangeTest);
  assert.equal(rangeTest.troops.length,1);
  assert(rangeTest.troops[0].cy<raidBeachEdge(rangeTest.troops[0].cx));
  for (let tick=0; tick<12; tick++) stepRaid(rangeTest);
  assert(rangeTest.buildings[1].health < rangeTest.buildings[1].maxHealth);
  assert(rangeTest.buildings[2].health < rangeTest.buildings[2].maxHealth);
  assert(rangeTest.troops[0].health<rangeTest.troops[0].maxHealth);
  assert(Number.isFinite(rangeTest.buildings[1].aim));
  assert.equal(rangeTest.headquarters.health, rangeTest.headquarters.maxHealth);
  const barrage=createRaidState(createRaidMission([
    {type:'hq',l:1,x:5,y:2},
    {type:'mortar',l:1,x:6,y:8}
  ],[{berth:1,type:'infantry',count:4}],{charted:true}));
  assert(issueRaidOrder(barrage,beachOrders[0]));
  for(let tick=1;tick<raidApproachTicks;tick++)stepRaid(barrage);
  assert.equal(barrage.buildings[1].firedAt,undefined);
  assert.equal(barrage.projectiles.length,0);
  for(let tick=0;tick<4&&!barrage.projectiles.length;tick++)stepRaid(barrage);
  const shellInFlight=barrage.projectiles[0];
  assert(shellInFlight);
  const aimedTroop=barrage.troops.find(t=>t.cx===shellInFlight.cx&&t.cy===shellInFlight.cy);
  assert(aimedTroop);
  assert(barrage.troops.every(t=>t.health===t.maxHealth));
  aimedTroop.stunned=shellInFlight.until-barrage.tick;
  while(barrage.tick<shellInFlight.until)stepRaid(barrage);
  assert(aimedTroop.health<aimedTroop.maxHealth);

  for(const type of ['mortar','machinegun']){
    const raid=createRaidState(createRaidMission([
      {type:'hq',l:1,x:1,y:1},{type,l:4,x:6,y:6}
    ],[],{charted:true}));
    const defense=raid.buildings[1],minimum=raidDefenseMinimum(defense);
    assert(minimum>0);
    const unit={cx:defense.cx+minimum/2,cy:defense.cy,health:500,damage:1,stunned:100};
    raid.troops.push(unit);
    for(let tick=0;tick<5;tick++)stepRaid(raid);
    assert.equal(defense.firedAt,undefined,type+' blind spot');
    const far={...unit,cx:defense.cx+minimum+.3};
    raid.troops.push(far);
    for(let tick=0;tick<4;tick++)stepRaid(raid);
    assert(defense.firedAt>0,type+' tracks a farther troop even with a closer one in its blind spot');
    if(type==='mortar')assert.equal(raid.projectiles[0].cx,far.cx);
    else assert(far.health<unit.health);
  }

  const supportMission=createRaidMission([
    {type:'hq',l:1,x:4,y:4},{type:'farm',l:1,x:8,y:9}
  ],[{berth:1,type:'infantry',count:5}],{charted:true,gunboat:{level:1,hq:1}});
  const support=createRaidState(supportMission);
  const shell={tick:0,kind:'support',ability:'artillery',x:90,y:100};
  for(const [ability,hq] of Object.entries({artillery:1,flare:3,medkit:4,shock:7,barrage:10,smoke:14,critters:19})){
    const at=level=>createRaidState({...supportMission,gunboat:{level:16,hq:level,abilityLevels:{[ability]:3}}});
    const before=at(hq-1),unlocked=at(hq),order={...shell,ability};
    assert.equal(raidAbilityCost(before,ability),Infinity,ability);
    assert(!issueRaidOrder(before,order),ability);
    assert(Number.isFinite(raidAbilityCost(unlocked,ability)),ability);
    assert(issueRaidOrder(unlocked,order),ability);
  }
  assert.equal(support.energy,12);
  assert(!issueRaidOrder(support,{...shell,ability:'flare'}));
  assert(!issueRaidOrder(support,{...shell,ability:['artillery']}));
  assert(!issueRaidOrder(support,{...shell,y:135}));
  assert(!issueRaidOrder(support,{tick:0,kind:'focus',target:1}));
  assert(issueRaidOrder(support,shell));
  assert.equal(support.energy,9);
  assert.equal(raidAbilityCost(support,'artillery'),5);
  for(let tick=0;tick<5;tick++)stepRaid(support);
  assert.equal(support.energy,12);
  assert(support.buildings[1].health<=0);
  assert.equal(support.troops.length,0);
  const retreat={tick:5,kind:'retreat'};
  assert(issueRaidOrder(support,retreat));
  assert.deepEqual(replayRaidOrders(supportMission,[shell,retreat]),support.result);
  assert.equal(replayRaidOrders(supportMission,[shell,shell,shell,retreat]),null);

  const researchLayout=[{type:'hq',l:1,x:1,y:1},{type:'tower',l:1,x:5,y:5}];
  const weaponState=(type,level)=>createRaidState(createRaidMission(researchLayout,trapSquads,
    {charted:true,gunboat:{hq:25,level:16,abilityLevels:{[type]:level}}}));
  for(const [type,rank,value,duration] of [
    ['artillery',2,777,0],['flare',2,8,40],['medkit',2,8,38],['shock',2,6,30],
    ['barrage',2,209,0],['smoke',2,9,45],['critters',2,7,0]
  ]){
    const raid=weaponState(type,rank),tower=raid.buildings[1],fullHealth=tower.health;
    const point=type==='artillery'||type==='barrage'?55:80;
    const target=type==='flare'?tower.id:undefined;
    const x=target===undefined?point:55,y=x;
    assert(issueRaidOrder(raid,{tick:0,kind:'support',ability:type,x,y,target}));
    assert.equal(raid.projectiles.length,type==='barrage'?15:1);
    const shot=raid.projectiles[0];
    assert.equal(shot.value,value);
    assert(shot.y>shot.cy&&shot.until>shot.from);
    if(type==='barrage')assert(raid.projectiles.at(-1).from>shot.from+20);
    const patient={berth:1,type:'infantry',cx:8,cy:8,health:100,maxHealth:1000,damage:1,stunned:100};
    if(type==='medkit')raid.troops.push(patient);
    while(raid.tick<shot.until-1)stepRaid(raid);
    assert.equal(tower.health,fullHealth);
    assert.equal(raid.supportZones.length,0);
    stepRaid(raid);
    if(duration){
      const zone=raid.supportZones.find(zone=>zone.type===type);
      assert(zone);
      assert.equal(zone.expires-zone.starts,duration);
    }
    if(type==='artillery'||type==='barrage')assert.equal(fullHealth-tower.health,type==='artillery'?155:42);
    if(type==='critters')assert.equal(raid.troops.filter(t=>t.critter).length,7);
    if(type==='medkit'){
      while(raid.supportZones.length)stepRaid(raid);
      assert.equal(patient.health,300);
    }
  }
  const legacySupport=createRaidState({...supportMission,gunboat:{hq:1,level:1}});
  assert(issueRaidOrder(legacySupport,shell));
  assert.equal(legacySupport.projectiles[0].value,undefined);
  for(let tick=0;tick<5;tick++)stepRaid(legacySupport);
  assert.equal(legacySupport.buildings[1].maxHealth-legacySupport.buildings[1].health,130);

  const supplyMission=createRaidMission([
    {type:'hq',l:1,x:4,y:2},{type:'tower',l:1,x:6,y:5}
  ],[{berth:1,type:'infantry',count:5}],{charted:true,seed:53,supplies:true,gunboat:{level:1,hq:1}});
  const stores=supplyMission.buildings.filter(b=>b.type==='raidSupplies');
  assert.equal(stores.length,4);
  assert.equal(new Set(stores.map(b=>b.l)).size,3);
  assert(stores.every(b=>!b.defense&&!b.mine&&b.health>0&&b.y+b.size<raidBeachEdge(b.cx,53)-2.2));
  for(const store of stores)assert(supplyMission.buildings.every(b=>store===b||
    b.x>=store.x+store.size||b.x+b.size<=store.x||b.y>=store.y+store.size||b.y+b.size<=store.y));
  const supplyRaid=createRaidState(supplyMission),store=stores[0];
  assert(supplyRaid.defenses.every(b=>b.type!=='raidSupplies'));
  const hit={...shell,x:Math.round(store.cx*10),y:Math.round(store.cy*10)};
  assert(issueRaidOrder(supplyRaid,hit));
  for(let tick=0;tick<5;tick++)stepRaid(supplyRaid);
  assert(supplyRaid.buildings[store.id].health<=0);
  assert.equal(supplyRaid.energy,12-3+raidBuildingEnergy);
  assert.equal(supplyRaid.result,null);
  stepRaid(supplyRaid);
  assert.equal(supplyRaid.energy,12);
  const landing={tick:6,kind:'deploy',berth:1,lane:0,x:325,y:Math.round((raidBeachEdge(3.25,53)+.15)*100)};
  assert(!issueRaidOrder(supplyRaid,{...landing,x:25}));
  assert(!issueRaidOrder(supplyRaid,{...landing,y:9999}));
  assert(!issueRaidOrder(supplyRaid,{...landing,x:undefined}));
  assert(issueRaidOrder(supplyRaid,landing));
  assert.equal(supplyRaid.squads[0].landing.x,3.25);
  assert.equal(supplyRaid.squads[0].landing.flagY,landing.y/100);
  assert(supplyRaid.squads[0].landing.y<raidBeachEdge(3.25,53));
  assert.equal(replayRaidOrders(supplyMission,[hit,landing,{tick:16,kind:'retreat'}]).reason,'retreat');

  const fleet=createRaidState({...supportMission,troopBalance:0,gunboat:{level:16,hq:19},squads:[{berth:1,type:'tank',count:2}]});
  assert(issueRaidOrder(fleet,beachOrders[0]));
  assert.equal(fleet.energy,38);
  for(const ability of ['flare','medkit','shock','barrage','smoke','critters'])
    assert(issueRaidOrder(fleet,{...shell,ability,x:60,y:100}),ability);
  assert.equal(fleet.energy,3);
  assert.equal(raidAbilityCost(fleet,'shock'),12);
  for(let tick=0;tick<12;tick++)stepRaid(fleet);
  assert.equal(fleet.troops.filter(unit=>unit.critter).length,6);
  assert.deepEqual(fleet.supportZones.map(zone=>zone.type).sort(),['flare','medkit','shock','smoke']);

  const crewRaid = village('Crew Raid', true);
  crewRaid.landingCraft[0].squad = { type:'nyx', count:2, paid:320 };
  const rival = village('Crew Raid Defender', false);
  const now = Date.now();
  const gunboatUpgrade = village('Gunboat Upgrade', true);
  gunboatUpgrade.gunboat={l:1,upgradeTo:2,buildEndsAt:now+120000,jobDuration:120000};
  assert(validVillage(gunboatUpgrade));
  assert.equal(prepareRaid(gunboatUpgrade,scoutVillage(rival,now),now).mission.gunboat.level,1);
  assert.equal(prepareRaid(gunboatUpgrade,scoutVillage(rival,now),now+120000).mission.gunboat.level,2);
  gunboatUpgrade.gunboat.upgradeTo=3;
  assert.equal(validVillage(gunboatUpgrade),false);
  const researchVillage=village('Gunboat Research',true);
  researchVillage.level=researchVillage.buildings.find(b=>b.type==='hq').l=4;
  researchVillage.gunboat={l:2,abilityLevels:{flare:2},abilityResearch:{type:'artillery',endsAt:now+60000}};
  assert(validVillage(researchVillage));
  assert.deepEqual(prepareRaid(researchVillage,scoutVillage(rival,now),now).mission.gunboat.abilityLevels,{flare:2});
  assert.deepEqual(prepareRaid(researchVillage,scoutVillage(rival,now),now+60000).mission.gunboat.abilityLevels,
    {artillery:2,flare:2});
  researchVillage.gunboat.abilityLevels.shock=2;
  assert(!validVillage(researchVillage));
  const craftUpgrade = village('Craft Upgrade', true);
  craftUpgrade.level = craftUpgrade.buildings.find(building=>building.type==='hq').l = 2;
  craftUpgrade.landingCraft[0] = {berth:1,l:1,upgradeTo:2,buildEndsAt:now+3000,
    squad:{type:'infantry',count:5,paid:150}};
  craftUpgrade.landingCraft.push({berth:2,l:1});
  assert(validVillage(craftUpgrade));
  assert.equal(raidLandingSquads(craftUpgrade.landingCraft,2,now)[0].count,5);
  craftUpgrade.landingCraft[0].squad.count=6;
  assert.equal(validVillage(craftUpgrade),false);
  assert.deepEqual(raidLandingSquads(craftUpgrade.landingCraft,2,now),[]);
  assert.equal(raidLandingSquads(craftUpgrade.landingCraft,2,now+3001)[0].count,6);
  craftUpgrade.landingCraft[0].upgradeTo=3;
  assert.equal(validVillage(craftUpgrade),false);
  assert.match(prepareRaid(crewRaid, scoutVillage(rival, now), now).error, /Load an attacking squad/);
  crewRaid.level = crewRaid.buildings.find(b => b.type === 'hq').l = 5;
  assert(validVillage(crewRaid));
  const mission = prepareRaid(crewRaid, scoutVillage(rival, now), now);
  for(const withStorage of [false,true]){
    const raider=structuredClone(crewRaid),target=structuredClone(rival);
    raider.buildings=raider.buildings.filter(b=>b.type==='hq');
    raider.buildings.push({id:'b910',type:'bunker',l:5,x:36,y:36});
    if(withStorage)raider.buildings.push({id:'b911',type:'goldstorage',l:1,x:38,y:36});
    raider.res.gold=29985+(withStorage?15000:0);
    const raid=settleRaid(raider,target,now,mission,beachOrders);
    assert.equal(raid.won,true);
    assert.equal(raid.loot.gold,15);
    assert.equal(raider.res.gold,withStorage?45000:30000);
  }
  assert.equal(settleRaid(crewRaid, rival, now, mission, beachOrders).won, true);
  await request('health');
  await request('session', { status: 401 });
  const handoff = await account(village('Handoff Test', false));
  await request('profile', { key: handoff.key, method:'PUT', body:{ username:'HandoffTest', avatarPreset:'raider' } });
  const save = (body, status=200) => request('save', {key:handoff.key, method:'PUT', body, status});
  const marketplace = {day:Math.floor(Date.now()/86_400_000),level:1,hq:2,marketLevel:1,used:[0,0,0]};
  const firstWrite = {...handoff.village, marketplace, cloudWrite:randomUUID()};
  const secondWrite = {...firstWrite, marketplace:{...marketplace,used:[1,0,0]},
    res:{...firstWrite.res,gold:firstWrite.res.gold+70},cloudWrite:randomUUID()};
  await save({revision:1,village:{...firstWrite,marketplace:{...marketplace,used:[4,0,0]}}},400);
  assert.equal((await save({revision:1, village:firstWrite})).player.revision, 2);
  const departure = {revision:1, village:secondWrite, previousWrite:firstWrite.cloudWrite};
  assert.equal((await save(departure)).player.revision, 3);
  assert.equal((await save(departure)).player.revision, 3);
  const thirdWrite = {...secondWrite, cloudWrite:randomUUID()};
  const latestWrite = {...thirdWrite, res:{...thirdWrite.res, wood:1800}, cloudWrite:randomUUID()};
  assert.equal((await save({revision:3, village:latestWrite, previousWrite:thirdWrite.cloudWrite})).player.revision, 4);
  await save({revision:3, village:thirdWrite}, 409);
  await save({revision:3, village:{...latestWrite, cloudWrite:randomUUID()}, previousWrite:thirdWrite.cloudWrite}, 409);
  assert.deepEqual((await request('session', {key:handoff.key})).village, latestWrite);
  const invalid = village('Invalid', false);
  invalid.buildings.push({ ...invalid.buildings[0], id: 'b999' });
  await account(invalid, 400);
  const first = village('Harbour Test', true);
  const second = village('Cliff Test', false);
  second.playerXp = 245;
  first.buildings.find(b => b.type === 'tower').l = 6;
  first.gunboat={l:2};
  const attacker = await account(first), defender = await account(second);
  const { key } = attacker, other = defender.key;
  const friendRoute = 'friends/' + defender.player.id;
  const ownRoute = 'friends/' + attacker.player.id;
  const requestId = randomUUID();
  await request(friendRoute + '/base', { key, status: 403 });
  await request('profiles?q=co', { status: 401 });
  assert.equal((await request('profile', { key })).profile, null);
  const suffix = randomUUID().slice(0, 7);
  const username = 'Copper_' + suffix;
  const canvas = createCanvas(192, 192);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#287a9e';
  ctx.fillRect(0, 0, 192, 192);
  const image = canvas.toBuffer('image/jpeg');
  const body = { username, avatar: image.toString('base64') };
  const setProfile = (key, body, status = 200) => request('profile', { key, body, status, method: 'PUT' });
  const availability = (key, value, status = 200) =>
    request('profile/username?username=' + encodeURIComponent(value), { key, status });
  await availability(undefined, username, 401);
  await availability(key, 'Not a username', 400);
  assert.deepEqual(await availability(key, username), { available: true });
  await setProfile(other, { ...body, avatar: Buffer.from('<svg/>').toString('base64') }, 400);
  await setProfile(other, { ...body, username: 'Not a username' }, 400);
  await setProfile(other, { username, avatarPreset: 'unknown' }, 400);
  await setProfile(other, { ...body, avatarPreset: 'fox' }, 400);
  const { profile } = await setProfile(other, body);
  assert.equal(profile.username, username);
  assert.deepEqual(await availability(key, username.toUpperCase()), { available: false });
  assert.deepEqual(await availability(other, username.toUpperCase()), { available: true });
  await setProfile(key, { ...body, username: username.toUpperCase() }, 409);
  assert.equal((await request('island', { key })).profileRequired, true);
  await setProfile(key, { username: 'Harbour_' + suffix, avatarPreset: 'raider' });
  await request(friendRoute + '/base', { key, status: 404 });
  assert.deepEqual((await request('profiles?q=@COPPER_' + suffix.toUpperCase(), { key })).players, [
    { id: defender.player.id, username, avatar: profile.avatar, avatarPreset: null, name: 'Cliff Test',
      hq: second.level, playerLevel: 3, status: null },
  ]);
  assert.deepEqual((await request('profiles?q=' + username, { key: other })).players, []);
  assert.deepEqual(await request('profiles/' + defender.player.id, { key }), {
    profile, status: null, village: {name:'Cliff Test',hq:second.level,playerLevel:3,buildings:second.buildings.length},
  });
  const avatarResponse = await worker.fetch(url + profile.avatar);
  assert.equal(avatarResponse.headers.get('Content-Type'), 'image/jpeg');
  assert.deepEqual(Buffer.from(await avatarResponse.arrayBuffer()), image);
  const kept = await setProfile(other, { username });
  assert.equal(kept.profile.avatar, profile.avatar);
  await request('friends', { key, method: 'POST', body: { playerId: defender.player.id } });
  assert.equal((await request('profiles?q=' + username, { key })).players[0].status, 'sent');
  assert.equal((await request('friends', { key: other })).friends[0].status, 'received');
  await request(friendRoute + '/accept', { key, method: 'POST', status: 404 });
  await request(friendRoute + '/base', { key, status: 404 });
  await request(ownRoute + '/accept', { key: other, method: 'POST' });
  assert.equal((await request('friends', { key })).friends[0].status, 'accepted');
  assert.equal((await request('friends', { key })).friends[0].profile.username, username);
  assert.equal((await request('friends', { key })).friends[0].playerLevel, 3);
  assert.equal((await request('profiles/' + defender.player.id, { key })).status, 'accepted');
  const preset = await setProfile(other, { username, avatarPreset: 'fox' });
  assert.equal(preset.profile.avatar, null);
  assert.equal(preset.profile.avatarPreset, 'fox');
  assert.equal((await worker.fetch(url + profile.avatar)).status, 404);
  assert.equal((await request('friends', { key })).friends[0].profile.avatarPreset, 'fox');
  assert.equal((await setProfile(other, { username })).profile.avatarPreset, 'fox');
  for (const avatarPreset of ['nyx', 'clamp']) {
    const chosen = await setProfile(other, { username, avatarPreset });
    assert.equal(chosen.profile.avatarPreset, avatarPreset);
    assert.equal(chosen.profile.avatar, null);
    assert.equal((await request('friends', { key })).friends[0].profile.avatarPreset, avatarPreset);
    assert.equal((await request('profiles?q=' + username, { key })).players[0].avatarPreset, avatarPreset);
    assert.deepEqual((await request('profiles/' + defender.player.id, { key })).profile, chosen.profile);
    assert.equal((await setProfile(other, { username })).profile.avatarPreset, avatarPreset);
  }
  const replaced = await setProfile(other, body);
  assert.equal(replaced.profile.avatarPreset, null);
  assert.match(replaced.profile.avatar, /\/api\/profile-avatar\//);
  assert.equal((await setProfile(other, { username, avatar: null })).profile.avatar, null);

  const scout = await request(friendRoute + '/base', { key });
  assert.deepEqual(scout.base.paths, second.paths);
  assert.deepEqual(scout.base.buildings.map(b => [b.type, b.x, b.y, b.l]), second.buildings.map(b => [b.type, b.x, b.y, b.l]));
  assert.equal('village' in scout, false);
  assert.equal('res' in scout.base, false);

  first.profile.name = 'Second Device';
  const sync = await request('save', { key, method: 'PUT', body: { revision: 1, village: first } });
  assert.equal(sync.player.revision, 2);
  await request('save', { key, method: 'PUT', body: { revision: 1, village: first }, status: 409 });
  const reconnected = await request('session', { key });
  assert.deepEqual(reconnected.village, first);
  assert.equal((await request('revision', { key })).player.revision, 2);

  // An autosave with a changed balance should keep an otherwise identical chart valid.
  second.res.gold += 100;
  await request('save', { key: other, method: 'PUT', body: { revision: 1, village: second } });
  const switchTo = body => request('island', { key, method: 'PUT', body });
  const seed = village('Creative Island', false);
  seed.buildings = seed.buildings.filter(b => b.type === 'hq');
  seed.paths = [];
  const creative = await switchTo({ island: 'creative', seed });
  assert.equal(creative.island, 'creative');
  assert.equal(creative.player.revision, 1);
  assert.deepEqual(creative.village, seed);
  const creativeProgress = { ...seed, paths: ['21,49'], cloudWrite: randomUUID() };
  const creativeSave = { island: 'creative', revision: 1, village: creativeProgress };
  assert.equal((await request('save', { key, method: 'PUT', body: creativeSave })).player.revision, 2);
  assert.equal((await switchTo({ island: 'creative', seed })).player.revision, 2);
  assert.deepEqual((await request('island', { key })).village, creativeProgress);
  assert.deepEqual(await request('island/revision', { key }), { island: 'creative', playSession: attacker.playSession,
    player: { ...creative.player, revision: 2 } });
  await request('save', { key, method: 'PUT', body: { revision: 2, village: first }, status: 409 });
  assert.deepEqual((await request('session', { key })).village, first);
  const survivalScout = await request(ownRoute + '/base', { key: other });
  assert.deepEqual(survivalScout.base.paths, first.paths);
  await request(friendRoute + '/raid', { key, method: 'POST', body: { id: requestId, revision: 2, chart: scout.chart }, status: 403 });
  const survival = await switchTo({ island: 'survival' });
  assert.equal(survival.island, 'survival');
  assert.equal(survival.player.revision, 2);
  assert.deepEqual(survival.village, first);
  await request('save', { key, method: 'PUT', body: creativeSave, status: 409 });
  assert.deepEqual((await switchTo({ island: 'creative' })).village, creativeProgress);
  await request('reward-codes/redeem', { key, method:'POST',
    body:{ code:'WELCOME', requestId:randomUUID(), revision:2 }, status:403 });
  await switchTo({ island: 'survival' });

  await request(friendRoute + '/raid-start', { key, method: 'POST', body: { id: requestId, revision: 2, chart: 'invalid' }, status: 412 });
  await request(friendRoute + '/raid', { key, method: 'POST', body: { id: requestId, revision: 2, orders: beachOrders }, status: 422 });
  const launch = { id: requestId, revision: 2, chart: scout.chart, supplies: true };
  const [raidDeparture, repeatedDeparture] = await Promise.all([
    request(friendRoute + '/raid-start', { key, method:'POST', body:launch }),
    request(friendRoute + '/raid-start', { key, method:'POST', body:launch }),
  ]);
  assert.deepEqual(raidDeparture.mission, repeatedDeparture.mission);
  assert.deepEqual(raidDeparture.mission.gunboat,{level:2,hq:1,abilityLevels:{}});
  assert.equal(raidDeparture.mission.buildings.filter(b=>b.type==='raidSupplies').length,3);
  assert.equal(raidDeparture.village.res.gold, first.res.gold - 150);
  const prelandingShot={tick:0,kind:'support',ability:'artillery',x:5,y:115};
  const payload = { id: requestId, revision: 3, orders: [prelandingShot,...beachOrders] };
  await request(friendRoute + '/raid', { key, method: 'POST', body: { ...payload, orders: undefined }, status: 422 });
  await request(friendRoute + '/raid', { key, method: 'POST', body: { ...payload, orders: [...beachOrders, ...beachOrders] }, status: 422 });
  await request(friendRoute + '/raid', { key, method:'POST', body: {
    ...payload,orders:[{...prelandingShot,ability:'shock'},...beachOrders]
  },status:422 });
  const [attack, simultaneousRetry] = await Promise.all([
    request(friendRoute + '/raid', { key, method: 'POST', body: payload }),
    request(friendRoute + '/raid', { key, method: 'POST', body: payload }),
  ]);
  assert.deepEqual(simultaneousRetry.result, attack.result);
  assert.equal(attack.result.won, true);
  assert.equal(attack.result.cost, 150);
  assert.equal(attack.result.loot.iron, undefined);
  assert.ok(attack.result.loot.gold > 0);

  assert.equal((await request('session', { key })).village.res.gold, first.res.gold - 150 + attack.result.loot.gold);
  const defeated = await request('session', { key: other });
  assert.equal(defeated.village.res.gold, second.res.gold - attack.result.loot.gold);
  assert.equal(defeated.player.revision, 3);
  await request('save', { key: other, method: 'PUT', body: { revision: 2, village: second }, status: 409 });
  const duplicate = await request(friendRoute + '/raid', { key, method: 'POST', body: payload });
  assert.deepEqual(duplicate.result, attack.result);
  assert.equal(duplicate.player.revision, 4);
  await request(friendRoute + '/raid-start', { key, method: 'POST', body: { ...launch, id: randomUUID(), revision: 4 }, status: 429 });

  // In the reverse direction one infantry member lands near the Watchtower and loses.
  defeated.village.landingCraft = [{ berth: 1, squad: { type: 'infantry', count: 1, paid: 30 } }];
  await request('save', { key: other, method: 'PUT', body: { revision: 3, village: defeated.village } });
  const reverseScout = await request(ownRoute + '/base', { key: other });
  const watchtower = reverseScout.base.buildings.filter(b => !b.building).findIndex(b => b.type === 'tower');
  const reverseId = randomUUID();
  await request(ownRoute + '/raid-start', { key: other, method:'POST', body: {
    id:reverseId, revision:4, chart:reverseScout.chart,
  } });
  await request(ownRoute + '/raid', { key: other, method:'POST', status:422, body: {
    id:reverseId, revision:5, orders:[...beachOrders,{tick:0,kind:'focus',target:watchtower}],
  } });
  const reverse = await request(ownRoute + '/raid', { key: other, method: 'POST', body: {
    id: reverseId, revision: 5, orders: [{...beachOrders[0],lane:2,x:1010,y:Math.round((raidBeachEdge(10.1,53)-1.1)*100)}],
  } });
  assert.equal(reverse.result.won, false);
  assert.equal(reverse.result.casualties, 1);
  assert.equal(reverse.village.landingCraft[0].squad, undefined);
  assert.equal(reverse.village.landingCraft[0].lastTroopType, 'infantry');
  assert.equal((await request('session', { key: other })).village.landingCraft[0].lastTroopType, 'infantry');
  assert.equal((await request('session', { key })).player.revision, 4);
  assert.equal((await request('raids', { key })).raids.length, 2);

  const legacy = reverse.village;
  legacy.buildingProgressionRevision = 2;
  legacy.level = legacy.buildings.find(b => b.type === 'hq').l = 25;
  legacy.landingCraft[0].squad = { type: 'infantry', count: 13, paid: 390 };
  const legacySync = await request('save', { key: other, method: 'PUT', body: { revision: reverse.player.revision, village: legacy } });
  const legacyScout = await request(friendRoute + '/base', { key });
  assert.equal(legacyScout.base.hq, 25);
  assert.equal(legacyScout.base.hqProgress, 25);
  assert.equal(legacyScout.base.buildings.find(b => b.type === 'hq').l, 25);
  assert.equal((await request('friends', { key })).friends[0].hq, 25);

  legacy.buildingProgressionRevision = 3;
  legacy.level = legacy.buildings.find(b => b.type === 'hq').l = 15;
  await request('save', { key: other, method: 'PUT', body: { revision: legacySync.player.revision, village: legacy } });
  assert.deepEqual(await request(friendRoute + '/base', { key }), legacyScout);
  const compactSync=await request('session', { key: other });
  legacy.buildingProgressionRevision = 4;
  legacy.level = legacy.buildings.find(b => b.type === 'hq').l = 25;
  await request('save', { key: other, method: 'PUT', body: { revision: compactSync.player.revision, village: legacy } });
  assert.deepEqual(await request(friendRoute + '/base', { key }), legacyScout);
  assert.equal((await request('session', { key: other })).village.landingCraft[0].squad.count, 13);

  await request(friendRoute, { key, method: 'DELETE' });
  await request(friendRoute + '/base', { key, status: 404 });

  const rename = async (username,status=200) => request('profile', { key:handoff.key, method:'PUT', status, body:{ username } });
  const renamed = await rename('HandoffCaptain');
  const month = 30 * 86400000;
  assert(renamed.usernameChangeAvailableAt >= Date.now()+month-5000);
  assert.equal((await rename('HandoffSkipper',409)).code,'USERNAME_CHANGE_COOLDOWN');
  assert.equal((await rename('HANDOFFCAPTAIN',409)).code,'USERNAME_CHANGE_COOLDOWN');
  const avatarOnly = await request('profile', { key:handoff.key, method:'PUT',
    body:{ username:'HandoffCaptain', avatarPreset:'wave' } });
  assert.equal(avatarOnly.profile.avatarPreset,'wave');
  assert.equal(avatarOnly.usernameChangeAvailableAt,renamed.usernameChangeAvailableAt);
  await worker.DB.prepare('UPDATE player_profiles SET username_changed_at = ? WHERE player_id = ?')
    .bind(Date.now()-month,handoff.player.id).run();
  assert.equal((await rename('HandoffSkipper')).profile.username,'HandoffSkipper');

  const redeem = (body,status=200) => request('reward-codes/redeem', { key:handoff.key, method:'POST', body, status });
  const rewardRequest = { code:' welcome ', requestId:randomUUID(), revision:4 };
  await redeem({ ...rewardRequest, code:'UNKNOWN' },404);
  await redeem({ ...rewardRequest, code:'RAIDERS', revision:3 },409);
  const claims = await Promise.all([redeem(rewardRequest),redeem(rewardRequest)]);
  assert.deepEqual(claims.map(claim=>claim.reward),[{gold:500,wood:200},{gold:500,wood:200}]);
  assert.equal(claims.filter(claim=>claim.replayed).length,1);
  assert(claims.every(claim=>claim.player.revision===5));
  assert.equal((await redeem({ ...rewardRequest, requestId:randomUUID(), revision:5 },409)).code,'CODE_ALREADY_REDEEMED');
  const crystals = await redeem({ code:'RAIDERS', requestId:randomUUID(), revision:5 });
  assert.deepEqual(crystals.reward,{gems:10});
  const beforeSupplyDrop={
    ...latestWrite.res,gold:latestWrite.res.gold+500,wood:latestWrite.res.wood+200,gems:latestWrite.res.gems+10,
  };
  assert.deepEqual((await request('island',{key:handoff.key})).village.res,beforeSupplyDrop);
  const expired=await redeem({code:'supply100k',requestId:randomUUID(),revision:6},404);
  assert.equal(expired.error,'That code is invalid or has expired.');
  assert.deepEqual((await request('island',{key:handoff.key})).village.res,beforeSupplyDrop);
  assert.equal((await worker.DB.prepare('SELECT count(*) AS total FROM reward_code_claims WHERE player_id = ?')
    .bind(handoff.player.id).first()).total,2);

  const pendingRevision=(await request('island',{key:handoff.key})).player.revision;
  const resourcesAfterSpend={gold:101000,wood:200000,stone:110000,iron:80000,wheat:120000,gems:99738};
  const originalIsland=(await request('island',{key:handoff.key})).village;
  const spentIsland={...originalIsland,res:resourcesAfterSpend,cloudWrite:randomUUID()};
  await save({village:spentIsland,revision:pendingRevision});
  const unaffected=await request('island',{key:other});
  await worker.DB.prepare(`INSERT INTO reward_code_claims (player_id, code, request_id, rewards)
    SELECT ?, code, ?, rewards FROM reward_codes WHERE code = 'SUPPLY100K'`).bind(handoff.player.id,randomUUID()).run();
  const migration=await readFile(new URL('../multiplayer/migrations/0013_revoke_supply_drop_reward.sql',import.meta.url),'utf8');
  const [,recordRemoval,applyRemoval]=migration.trim().split(';');
  await worker.DB.batch([worker.DB.prepare(recordRemoval),worker.DB.prepare(applyRemoval)]);
  const revoked=await request('island',{key:handoff.key});
  assert.equal(revoked.player.revision,pendingRevision+2);
  const {cloudWrite,...islandBefore}=originalIsland;
  assert.deepEqual(revoked.village,{...islandBefore,res:{gold:1000,wood:100000,stone:10000,iron:0,wheat:20000,gems:0}});
  assert.deepEqual(await request('island',{key:other}),unaffected);
  const receipt=await worker.DB.prepare('SELECT amounts FROM reward_code_revocations WHERE player_id = ? AND code = ?')
    .bind(handoff.player.id,'SUPPLY100K').first();
  assert.deepEqual(JSON.parse(receipt.amounts),{gold:100000,wood:100000,stone:100000,iron:80000,wheat:100000,gems:99738});
  await worker.DB.prepare(applyRemoval).run();
  assert.deepEqual(await request('island',{key:handoff.key}),revoked);
  console.log('PASS Creative and Survival saves, profiles, raids and atomic reward code redemption');
} finally {
  await worker.dispose();
}
