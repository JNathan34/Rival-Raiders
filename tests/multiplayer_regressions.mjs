import { troopBalanceRevision } from '../src/raider-roster.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';

import { localWorker } from './worker-test-harness.mjs';
import { prepareRaid, scout as scoutVillage, scoutScene, settleRaid, validVillage } from '../multiplayer/game-rules.mjs';
import { createRaidMission, createRaidState, issueRaidOrder, raidAbilityCost, raidApproachTicks, raidBeachEdge, raidBuildingEnergy, raidDefenseDps, raidDefenseMinimum, raidLandingBerths, raidLandingSquads, raidRampExit, replayRaidOrders, sameRaidLoadout, stepRaid } from '../src/raid-engine.mjs';

import { playerXpThreshold } from '../src/player-progression.mjs';

const beachOrders = [{ tick:0, kind:'deploy', berth:1, lane:1 }];

const worker = await localWorker('frontier-multiplayer-test');
const url = worker.origin;
const fixture = JSON.parse(await readFile(new URL('./fixtures/v11-starter-village.json', import.meta.url), 'utf8'));
{
  const base = structuredClone(fixture);
  const kinds = ['goldstorage', 'woodstorage', 'stonestorage', 'ironstorage', 'statuestorage'];
  const stores = kinds.map((type, index) => ({ id: 'b' + (990 + index), type, l: 1, x: 10 + index, y: 10 }));
  base.buildings.push(...stores);
  assert(validVillage(base), 'Adjacent one-tile storages save successfully');
  const layout = [base.buildings.find(b => b.type === 'hq'), ...stores];
  const { buildings } = createRaidMission(layout, []);
  for (const b of buildings.filter(b => kinds.includes(b.type))) {
    assert.equal(b.size, b.mag);
    assert.equal(b.cx, b.x + b.mag / 2);
    assert.equal(b.cy, b.y + b.mag / 2);
  }
  stores[1].x = stores[0].x;
  assert.equal(validVillage(base), false, 'Two storage buildings cannot occupy the same tile');
}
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
  const sharedDefenses = structuredClone(fixture), researchTime = Date.now() + 300_000;
  sharedDefenses.level = sharedDefenses.buildings.find(b => b.type === 'hq').l = 4;
  sharedDefenses.buildings.push({ id: 'b900', type: 'landmine', x: 0, y: 0, l: 1 },
    { id: 'b901', type: 'landmine', x: 0, y: 1, l: 2 });
  sharedDefenses.defenseLevels = { landmine: 2 };
  sharedDefenses.defenseResearch = { type: 'landmine', endsAt: researchTime };
  assert(validVillage(sharedDefenses));
  const ranks = now => scoutVillage(sharedDefenses, now).buildings.filter(b => b.type === 'landmine').map(b => b.l);
  assert.deepEqual(ranks(researchTime - 1), [2, 2]);
  assert.deepEqual(ranks(researchTime), [3, 3]);
  assert(!validVillage({ ...sharedDefenses, defenseLevels: { tower: 2 } }));
  assert(!validVillage({ ...sharedDefenses, troopResearch: { type: 'infantry', endsAt: researchTime } }));

  const legacyLodge = structuredClone(fixture);
  legacyLodge.buildings.push({ id: 'b900', type: 'builderhut', x: 0, y: 0, l: 1 });
  assert(validVillage(legacyLodge));
  assert(!scoutVillage(legacyLodge, Date.now()).buildings.some(b => b.type === 'builderhut'));
  const legacyScene = scoutScene(legacyLodge);
  assert(!legacyScene.buildings.some(b => b.type === 'builderhut'));
  assert(['0,0', '0,1', '1,0', '1,1'].every(tile => legacyScene.cleared.includes(tile)));

  const release = JSON.parse(await readFile(new URL('../dist/game-version.json', import.meta.url), 'utf8'));
  const assetEnvironment = { ...worker.env, ASSETS: { fetch: async request => {
    assert.equal(new URL(request.url).pathname, '/game-version.json');
    return Response.json(release);
  } } };
  const releaseResponse = await worker.fetch(url + '/api/version', undefined, assetEnvironment);
  assert.equal(releaseResponse.status, 200);
  assert.equal(releaseResponse.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await releaseResponse.json(), release);
  const nextRelease = { version: release.version[0] === 'a' ? 'b'.repeat(64) : 'a'.repeat(64) };
  assetEnvironment.ASSETS.fetch = async () => Response.json(nextRelease);
  const nextResponse = await worker.fetch(url + '/api/version', undefined, assetEnvironment);
  assert.deepEqual(await nextResponse.json(), nextRelease);
  assetEnvironment.ASSETS.fetch = async () => Response.json({ version: 'invalid' });
  const brokenManifest = await worker.fetch(url + '/api/version', undefined, assetEnvironment);
  assert.equal(brokenManifest.status, 503);
  assert.equal(brokenManifest.headers.get('Cache-Control'), 'no-store');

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
    [{berth:1,type:'infantry',count:5}],{charted:true,deploymentTicks:16});
  const beach=raidBeachEdge(6,53),deepLanding={...beachOrders[0],x:600,y:Math.round((beach-1.9)*100)};
  const landingRaid=createRaidState(landingMission);
  const originalRaid=createRaidState({...landingMission,rulesVersion:1,deploymentTicks:undefined});
  for(const [raid,delay] of [[landingRaid,16],[originalRaid,raidApproachTicks]]){
    assert(issueRaidOrder(raid,deepLanding));
    assert.equal(raid.squads[0].arrivesAt,delay);
    while(raid.tick<delay-1)stepRaid(raid);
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

  const fleetMission=createRaidMission([{type:'hq',l:5,x:4.5,y:3}],
    raidLandingBerths.map((_,i)=>({berth:i+1,type:'infantry',count:5,craftLevel:25})),{charted:true});
  const fleetOrders=fleetMission.squads.map(({berth},i)=>({...beachOrders[0],berth,...(i%2?{x:605}:{})}));
  const dockedFleet=createRaidState(fleetMission),legacyFleet=createRaidState({...fleetMission,separateBerths:undefined});
  for(const command of fleetOrders){
    assert(issueRaidOrder(dockedFleet,command));
    assert(issueRaidOrder(legacyFleet,command));
  }
  assert.deepEqual(dockedFleet.squads.map(s=>s.landing.x).sort((a,b)=>a-b),[...raidLandingBerths]);
  assert.equal(legacyFleet.squads[1].landing.x,6.05);
  while(dockedFleet.tick<18)stepRaid(dockedFleet);
  assert(dockedFleet.squads.every(s=>s.landed));
  assert.equal(dockedFleet.troops.length,40);
  const fleetRetreat={tick:dockedFleet.tick,kind:'retreat'};
  assert(issueRaidOrder(dockedFleet,fleetRetreat));
  assert.deepEqual(replayRaidOrders(fleetMission,[...fleetOrders,fleetRetreat]),dockedFleet.result);

  const beachFleet=createRaidMission([{type:'hq',l:15,x:4,y:3}],
    raidLandingBerths.map((_,index)=>({berth:index+1,type:'infantry',count:29,craftLevel:25})),
    {charted:true,rally:true,seed:53,deploymentTicks:16});
  beachFleet.buildings[0].maxHealth=beachFleet.buildings[0].health=100000;
  const beachRaid=createRaidState(beachFleet);
  const rallyOrders=[1.28,10.46,11.45,.47,7.09,3.44,7.71,5.52].map((x,index)=>({
    ...beachOrders[0],berth:index+1,x:Math.round(x*100),y:Math.round((raidBeachEdge(x,53)-.48-index%4*.31)*100)
  }));
  for(const command of rallyOrders)assert(issueRaidOrder(beachRaid,command));
  assert.deepEqual(beachRaid.squads.map(squad=>[Math.round(squad.rally.x*100),Math.round(squad.rally.y*100)]),
    rallyOrders.map(({x,y})=>[x,y]));
  const docks=beachRaid.squads.map(squad=>squad.landing.x);
  assert.deepEqual(docks,[1.28,10.46,11.45,2.19,7.09,3.44,8,5.52]);
  const clear=docks=>docks.every((x,i)=>docks.slice(i+1).every(other=>Math.abs(other-x)>.90));
  assert(clear(docks));
  const changedFlags=createRaidState(beachFleet);
  for(const command of rallyOrders)assert(issueRaidOrder(changedFlags,{...command,x:rallyOrders[0].x,y:rallyOrders[0].y}));
  const clustered=changedFlags.squads.map(squad=>squad.landing.x);
  assert(clear(clustered));
  assert.equal(clustered[0],1.28);
  assert(Math.max(...clustered)-Math.min(...clustered)<6.4);
  const recorded=createRaidState({...beachFleet,combatRevision:1});
  for(const command of rallyOrders)assert(issueRaidOrder(recorded,command));
  assert.deepEqual(recorded.squads.map(squad=>Math.round(squad.landing.x*1000)),[2865,3775,4685,5595,6505,7415,8325,9235]);
  while(!beachRaid.result&&beachRaid.tick<220&&!beachRaid.squads.every(squad=>squad.rallied)){
    const waiting=new Set(beachRaid.squads.filter(squad=>!squad.rallied).map(squad=>squad.berth));
    stepRaid(beachRaid);
    assert(!beachRaid.troops.some(troop=>waiting.has(troop.berth)&&troop.actionAt===beachRaid.tick));
  }
  assert(beachRaid.squads.every(squad=>squad.landed&&squad.rallied),'Every squad assembles around its flag');
  assert.equal(beachRaid.troops.length,232);
  assert(Math.abs(beachRaid.troops[0].pace/landingRaid.troops[0].pace-.64)<1e-9);
  const rallyRetreat={tick:beachRaid.tick,kind:'retreat'};
  assert(issueRaidOrder(beachRaid,rallyRetreat));
  assert.deepEqual(replayRaidOrders(beachFleet,[...rallyOrders,rallyRetreat]),beachRaid.result);

  const obstructedBeach=createRaidMission([
    {type:'hq',l:1,x:4,y:2},{type:'cottage',l:1,x:6,y:9.1},{type:'tower',l:1,x:3,y:10.2}
  ],beachFleet.squads.slice(0,2),{charted:true,rally:true,seed:441});
  obstructedBeach.buildings[0].maxHealth=obstructedBeach.buildings[0].health=100000;
  obstructedBeach.buildings[2].defense[0]=0;
  const detourRaid=createRaidState(obstructedBeach);
  for(const [index,x] of [11.42,.61].entries()){
    assert(issueRaidOrder(detourRaid,{...beachOrders[0],berth:index+1,
      x:Math.round(x*100),y:Math.round((raidBeachEdge(x,441)-1.25)*100)}));
  }
  while(!detourRaid.result&&detourRaid.tick<250&&detourRaid.squads.some(squad=>!squad.rallied))stepRaid(detourRaid);
  assert(detourRaid.squads.every(squad=>squad.rallied),'Squads can rally across a beach blocked by buildings');

  const formationMission=createRaidMission([{type:'hq',l:5,x:4.5,y:4}],
    [1,2,3].map(berth=>({berth,type:'infantry',count:7})),{charted:true,troopDamage:.05,separateBerths:false});
  const formationOrders=formationMission.squads.map(({berth},index)=>({
    ...beachOrders[0],berth,x:605+index*30,y:1118
  }));
  const spaced=createRaidState(formationMission);
  const originalFormation=createRaidState({...formationMission,rulesVersion:2});
  for(const raid of [spaced,originalFormation]){
    for(const order of formationOrders)assert(issueRaidOrder(raid,order));
    while(raid.tick<95)stepRaid(raid);
    assert.equal(raid.troops.length,21);
    assert(raid.headquarters.health<raid.headquarters.maxHealth);
  }
  const overlaps=raid=>raid.troops.some((a,i)=>raid.troops.slice(i+1).some(b=>
    Math.hypot(a.cx-b.cx,a.cy-b.cy)<.25));
  assert(overlaps(originalFormation));
  assert(!overlaps(spaced));
  const formationRetreat={tick:spaced.tick,kind:'retreat'};
  assert(issueRaidOrder(spaced,formationRetreat));
  assert.deepEqual(replayRaidOrders(formationMission,[...formationOrders,formationRetreat]),spaced.result);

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

  const grenadiers = [{ berth:1, l:2, squad:{ type:'grenadier', count:1, paid:185 } }];
  assert.equal(raidLandingSquads(grenadiers, 15).length, 0);
  assert.equal(raidLandingSquads(grenadiers, 6, Date.now(), 2).length, 1);
  const rangeMission = createRaidMission([
    { type:'hq', l:1, x:4, y:4 },
    { type:'tower', l:3, x:8, y:10 },
    { type:'farm', l:1, x:9, y:10 },
  ], raidLandingSquads(grenadiers, 16), { charted:true });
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
    {type:'mortar',l:1,x:6,y:9}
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
  const weaponState=(type,level,matchGunboatStats=false)=>createRaidState(createRaidMission(researchLayout,trapSquads,
    {charted:true,matchGunboatStats,gunboat:{hq:25,level:16,abilityLevels:{[type]:level}}}));
  for(const matched of [false,true])for(const [type,rank,value,duration] of [
    ['artillery',2,777,0],['flare',2,8,40],['medkit',2,8,38],['shock',2,6,30],
    ['barrage',2,209,0],['smoke',2,9,45],['critters',2,7,0]
  ]){
    const raid=weaponState(type,rank,matched),tower=raid.buildings[1],fullHealth=tower.health;
    tower.delay=100;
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
    if(type==='medkit'||type==='shock'||type==='artillery'||type==='barrage'){
      Object.assign(patient,{cx:shot.cx,cy:shot.cy});
      if(type==='shock')Object.assign(patient,{stunned:0,delay:99,pace:0});
      if(type==='artillery'||type==='barrage')patient.health=1000;
      raid.troops.push(patient);
    }
    while(raid.tick<shot.until-1)stepRaid(raid);
    assert.equal(tower.health,fullHealth);
    assert.equal(raid.supportZones.length,0);
    stepRaid(raid);
    if(duration){
      const zone=raid.supportZones.find(zone=>zone.type===type);
      assert(zone);
      assert.equal(zone.expires-zone.starts,duration);
    }
    if(type==='artillery'||type==='barrage'){
      const damage=type==='artillery'?155:42;
      assert.equal(fullHealth-tower.health,damage);
      assert.equal(patient.health,1000-(matched?value:damage));
    }
    if(type==='shock'){
      assert.equal(patient.health,100);
      assert.equal(patient.delay,99-(shot.until-1));
    }
    if(type==='critters'){
      const critters=raid.troops.filter(t=>t.critter);
      assert.equal(critters.length,7);
      assert(critters.every(t=>t.health===(matched?400:110)
        &&t.damage===(matched?67.5:21)&&t.attackTicks===(matched?2.5:5)));
    }
    if(type==='medkit'){
      while(raid.supportZones.length)stepRaid(raid);
      assert.equal(patient.health,300);
    }
  }
  const rallyFlare=weaponState('flare',1,true);
  rallyFlare.buildings[1].delay=100;
  const atFlare={berth:1,type:'infantry',cx:8,cy:8,health:100,maxHealth:100,damage:10,range:.7,pace:.12};
  rallyFlare.troops.push(atFlare);
  assert(issueRaidOrder(rallyFlare,{tick:0,kind:'support',ability:'flare',x:80,y:80}));
  atFlare.stunned=5;
  for(let i=0;i<5;i++)stepRaid(rallyFlare);
  assert.equal(rallyFlare.flare.expires-rallyFlare.flare.starts,30);
  for(let i=0;i<10;i++)stepRaid(rallyFlare);
  assert(atFlare.cx<7.5,'Troops resume their attack after reaching a ground flare');
  assert(rallyFlare.flare,'The signal remains live for troops still on their way');

  const critterRaid=weaponState('critters',10,true);
  const critterTower=critterRaid.buildings[1];
  critterTower.health=critterTower.maxHealth=100000;
  critterTower.defense[0]=0;
  // Aim directly at a building. Critters should emerge on solid ground around it.
  assert(issueRaidOrder(critterRaid,{tick:0,kind:'support',ability:'critters',x:55,y:55}));
  const planted=new Map(),hits=new Map();
  for(let tick=0;tick<130;tick++){
    stepRaid(critterRaid);
    for(const unit of critterRaid.troops){
      const point=[unit.cx,unit.cy];
      if(planted.has(unit))assert.deepEqual(point,planted.get(unit));
      if(unit.actionAt!==critterRaid.tick)continue;
      assert.equal(unit.critterContact.target,critterTower.id);
      const edge=Math.max(Math.abs(unit.cx-critterTower.cx),Math.abs(unit.cy-critterTower.cy));
      assert(edge>.40&&edge<.43,'Critters hit at the base of the tower');
      planted.set(unit,point);
      hits.set(unit,(hits.get(unit)??0)+1);
    }
  }
  assert.equal(planted.size,15);
  assert.equal(new Set([...planted.values()].map(String)).size,15,'Critters reserve separate spots');
  assert([...hits.values()].every(count=>count>4),'Critters keep headbutting with their feet planted');

  const smoke=weaponState('smoke',1,true);
  assert(issueRaidOrder(smoke,{tick:0,kind:'support',ability:'smoke',x:80,y:80}));
  while(!smoke.supportZones.length)stepRaid(smoke);
  const rifleman={berth:1,type:'infantry',cx:8,cy:8,health:50,maxHealth:100,damage:1,range:0,pace:0,delay:5};
  const medic={berth:2,type:'medic',cx:8.1,cy:8,health:100,maxHealth:100,damage:0,range:2,heal:12,attackTicks:5};
  smoke.troops.push(rifleman,medic);
  stepRaid(smoke);
  assert.equal(rifleman.health,62,'Medics can heal allies in a smoke screen');
  assert.equal(rifleman.delay,0,'Smoke resets combat cooldown for the troops it covers');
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
  delete researchVillage.gunboat.abilityLevels.shock;
  researchVillage.troopBalance=2;
  researchVillage.troopResearch={type:'infantry',endsAt:now+60000};
  assert(!validVillage(researchVillage),'only one open research job');
  delete researchVillage.gunboat.abilityResearch;
  assert(validVillage(researchVillage));
  const target=scoutVillage(rival,now);
  const beforeTroopUpgrade=prepareRaid(researchVillage,target,now).mission;
  const afterTroopUpgrade=prepareRaid(researchVillage,target,now+60000).mission;
  assert.equal(beforeTroopUpgrade.troopLevels,undefined);
  assert.deepEqual(afterTroopUpgrade.troopLevels,{infantry:2});
  for(const [mission,hp,damage] of [[beforeTroopUpgrade,140,30],[afterTroopUpgrade,154,33]]){
    const raid=createRaidState(mission,false);
    assert(issueRaidOrder(raid,beachOrders[0]));
    for(let tick=0;tick<raidApproachTicks;tick++)stepRaid(raid);
    assert.equal(raid.troops[0].maxHealth,hp);
    assert.equal(raid.troops[0].damage,damage);
  }
  delete researchVillage.troopResearch;
  researchVillage.troopLevels={infantry:5};
  assert(!validVillage(researchVillage),'troop level cannot exceed its HQ gate');
  const craftUpgrade = village('Craft Upgrade', true);
  craftUpgrade.level = craftUpgrade.buildings.find(building=>building.type==='hq').l = 2;
  craftUpgrade.landingCraft[0] = {berth:1,l:1,upgradeTo:2,buildEndsAt:now+3000,
    squad:{type:'infantry',count:5,paid:150}};
  craftUpgrade.landingCraft.push({berth:2,l:1});
  assert(validVillage(craftUpgrade));
  const departing=raidLandingSquads(craftUpgrade.landingCraft,2,now);
  assert.deepEqual(departing,[{berth:1,type:'infantry',count:5,craftLevel:1}]);
  const completed=raidLandingSquads(craftUpgrade.landingCraft,2,now+3001);
  assert.equal(completed[0].craftLevel,2);
  assert(sameRaidLoadout(completed,departing));
  assert(sameRaidLoadout(completed,[{berth:1,type:'infantry',count:5}]));
  craftUpgrade.landingCraft[0].squad.count=6;
  assert.equal(validVillage(craftUpgrade),false);
  assert.deepEqual(raidLandingSquads(craftUpgrade.landingCraft,2,now),[]);
  const increased=raidLandingSquads(craftUpgrade.landingCraft,2,now+3001);
  assert.equal(increased[0].count,6);
  assert(!sameRaidLoadout(increased,departing));
  assert(sameRaidLoadout([...increased,{berth:2,type:'infantry',count:5}],departing,true));
  assert(!sameRaidLoadout([{...increased[0],type:'gunner'}],departing,true));
  craftUpgrade.landingCraft[0].upgradeTo=3;
  assert.equal(validVillage(craftUpgrade),false);

  const refillRaider=village('Automatic troop refills',true);
  refillRaider.troopBalance=troopBalanceRevision;
  refillRaider.level=refillRaider.buildings.find(building=>building.type==='hq').l=2;
  refillRaider.landingCraft=[{berth:1,l:1,lastTroopType:'gunner'}];
  const refillBase=scoutVillage(rival,now);
  const refillDeparture=prepareRaid(refillRaider,refillBase,now);
  assert.deepEqual(refillDeparture.mission.squads,[{berth:1,type:'gunner',count:1,craftLevel:1}]);
  // A lethal, long-range tower guarantees a casualty independently of the landing lane.
  const tower=refillDeparture.mission.buildings.find(plot=>plot.type==='tower');
  tower.defense=[2000,30,1,0,0];
  const refillGold=refillRaider.res.gold;
  const refillResult=settleRaid(refillRaider,structuredClone(rival),now,refillDeparture,beachOrders);
  assert.equal(refillResult.casualties,1);
  assert.deepEqual(refillRaider.landingCraft[0].squad,{type:'gunner',count:1,paid:0});
  assert.equal(refillRaider.res.gold,refillGold);
  assert.match(prepareRaid(crewRaid, scoutVillage(rival, now), now).error, /Load an attacking squad/);
  crewRaid.level = crewRaid.buildings.find(b => b.type === 'hq').l = 5;
  assert(validVillage(crewRaid));
  const mission = prepareRaid(crewRaid, scoutVillage(rival, now), now);
  for(const [withStorage,hq,changedAt,cap] of [[false,5,null,20000],[true,5,null,35000],
    [true,11,now+100,35000],[true,11,now-100,36000],[false,25,null,200000]]){
    const raider=structuredClone(crewRaid),target=structuredClone(rival);
    raider.buildings=raider.buildings.filter(b=>b.type==='hq');
    raider.level=raider.buildings[0].l=hq;
    if(changedAt)Object.assign(raider.buildings[0],{upgradeTo:12,buildEndsAt:changedAt});
    raider.buildings.push({id:'b910',type:'bunker',l:5,x:36,y:36});
    if(withStorage)raider.buildings.push({id:'b911',type:'goldstorage',l:1,x:38,y:36});
    raider.res.gold=cap-15;
    const raid=settleRaid(raider,target,now,mission,beachOrders);
    assert.equal(raid.won,true);
    assert.equal(raid.loot.gold,15);
    assert.equal(raider.res.gold,cap);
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
  second.playerXp = 265;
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
  await setProfile(other, { ...body, avatarPreset: 'raider' }, 400);
  const { profile } = await setProfile(other, body);
  assert.equal(profile.username, username);
  assert.deepEqual(await availability(key, username.toUpperCase()), { available: false });
  assert.deepEqual(await availability(other, username.toUpperCase()), { available: true });
  await setProfile(key, { ...body, username: username.toUpperCase() }, 409);
  assert.equal((await request('island', { key })).profileRequired, true);
  await setProfile(key, { username: 'Harbour_' + suffix, avatarPreset: 'raider' });
  await request(friendRoute + '/base', { key, status: 404 });
  await request(friendRoute + '/base?view=island', { key, status: 404 });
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
  const received = (await request('friends', { key: other })).friends[0];
  assert.equal(received.status, 'received');
  assert.ok(received.requestNotice);
  assert.deepEqual(await request('friends/notifications', { key }), { requests: 0, messages: {}, gifts: 0 });
  assert.deepEqual(await request('friends/notifications', { key: other }), { requests: 1, messages: {}, gifts: 0 });
  const viewed = { requests: { [attacker.player.id]: received.requestNotice } };
  await request('friends/requests/seen', { key: other, method: 'POST', body: viewed });
  assert.deepEqual(await request('friends/notifications', { key: other }), { requests: 0, messages: {}, gifts: 0 });
  const seen = (await request('friends', { key: other })).friends[0];
  assert.equal(seen.status, 'received');
  assert.equal(seen.requestNotice, null);
  await request(friendRoute + '/decline', { key, method: 'POST', status: 404 });
  await request(ownRoute + '/decline', { key: other, method: 'POST' });
  assert.deepEqual((await request('friends', { key })).friends, []);
  assert.deepEqual((await request('friends', { key: other })).friends, []);
  await request('friends', { key, method: 'POST', body: { playerId: defender.player.id } });
  await request('friends/requests/seen', { key: other, method: 'POST', body: viewed });
  assert.deepEqual(await request('friends/notifications', { key: other }), { requests: 1, messages: {}, gifts: 0 });
  await request(friendRoute + '/accept', { key, method: 'POST', status: 404 });
  await request(friendRoute + '/base', { key, status: 404 });
  const directPath = friendRoute + '/chat', reverseDirectPath = ownRoute + '/chat';
  const directBody = { requestId: randomUUID(), message: 'Hello from Oakhaven!' };
  await request(directPath, { status: 401 });
  await request(directPath, { key, status: 403 });
  await request(reverseDirectPath, { key: other, method: 'POST', body: directBody, status: 403 });
  await request(ownRoute + '/accept', { key: other, method: 'POST' });
  await request(ownRoute + '/decline', { key: other, method: 'POST', status: 404 });
  assert.equal((await request('friends', { key })).friends[0].status, 'accepted');
  assert.equal((await request('friends', { key })).friends[0].profile.username, username);
  assert.equal((await request('friends', { key })).friends[0].playerLevel, 3);
  assert.equal((await request('profiles/' + defender.player.id, { key })).status, 'accepted');
  assert.deepEqual(await request(directPath, { key }), { messages: [] });
  await request(directPath, { key, method: 'POST', body: { ...directBody, message: ' '.repeat(6) }, status: 400 });
  const { messageId: firstDm } = await request(directPath, { key, method: 'POST', body: directBody, status: 201 });
  assert.deepEqual(await request(directPath, { key, method: 'POST', body: directBody }), { messageId: firstDm });
  await request(directPath, { key, method: 'POST', body: { ...directBody, message: 'Different retry content' }, status: 409 });
  assert.equal((await request('friends', { key })).friends[0].unread, false);
  const followUp = { requestId: randomUUID(), message: 'Do you want to raid later?' };
  const { messageId: followUpId } = await request(directPath, { key, method: 'POST', body: followUp, status: 201 });
  const conversation = (await request('friends', { key: other })).friends[0];
  assert.equal(conversation.unread, true);
  assert.equal(conversation.unreadCount, 2);
  assert.deepEqual(await request('friends/notifications', { key: other }), { requests: 0, messages: { [attacker.player.id]: 2 }, gifts: 0 });
  const receivedDm = (await request(reverseDirectPath, { key: other })).messages;
  assert.deepEqual(receivedDm.map(({ id, body, senderId }) => [id, body, senderId]),
    [[firstDm, directBody.message, attacker.player.id], [followUpId, followUp.message, attacker.player.id]]);
  await request(directPath + '/read', { key, method: 'POST', body: { messageId: firstDm }, status: 404 });
  await request(reverseDirectPath + '/read', { key: other, method: 'POST', body: { messageId: firstDm } });
  assert.equal((await request('friends', { key: other })).friends[0].unreadCount, 1);
  await request(reverseDirectPath + '/read', { key: other, method: 'POST', body: { messageId: followUpId } });
  assert.equal((await request('friends', { key: other })).friends[0].unread, false);
  const reply = { requestId: randomUUID(), message: 'Welcome aboard! 🌊' };
  const { messageId: replyId } = await request(reverseDirectPath, { key: other, method: 'POST', body: reply, status: 201 });
  assert.equal((await request('friends', { key })).friends[0].unread, true);
  assert.deepEqual((await request(directPath + '?after=' + followUpId, { key })).messages.map(m => m.body), [reply.message]);
  await request(directPath + '/read', { key, method: 'POST', body: { messageId: replyId } });
  const { messageId: secondDm } = await request(directPath, { key, method: 'POST', body: { requestId: randomUUID(), message: 'Ready to raid?' }, status: 201 });
  await request(reverseDirectPath + '/read', { key: other, method: 'POST', body: { messageId: secondDm } });
  await request(reverseDirectPath + '/read', { key: other, method: 'POST', body: { messageId: firstDm } });
  assert.equal((await request('friends', { key: other })).friends[0].unread, false);
  const preset = await setProfile(other, { username, avatarPreset: 'raider' });
  assert.equal(preset.profile.avatar, null);
  assert.equal(preset.profile.avatarPreset, 'raider');
  assert.equal((await worker.fetch(url + profile.avatar)).status, 404);
  assert.equal((await request('friends', { key })).friends[0].profile.avatarPreset, 'raider');
  assert.equal((await setProfile(other, { username })).profile.avatarPreset, 'raider');
  for (const avatarPreset of ['wave', 'fox', 'lighthouse', 'sun', 'star']) {
    await setProfile(other, { username, avatarPreset }, 400);
    await worker.DB.prepare('UPDATE player_profiles SET avatar_preset = ? WHERE player_id = ?')
      .bind(avatarPreset, defender.player.id).run();
    assert.equal((await request('profile', { key: other })).profile.avatarPreset, 'rook');
  }
  for (const avatarPreset of ['nyx', 'clamp', 'flint']) {
    const chosen = await setProfile(other, { username, avatarPreset });
    assert.equal(chosen.profile.avatarPreset, avatarPreset);
    assert.equal(chosen.profile.avatar, null);
    assert.equal((await request('friends', { key })).friends[0].profile.avatarPreset, avatarPreset);
    assert.equal((await request('profiles?q=' + username, { key })).players[0].avatarPreset, avatarPreset);
    assert.deepEqual((await request('profiles/' + defender.player.id, { key })).profile, chosen.profile);
    assert.equal((await setProfile(other, { username })).profile.avatarPreset, avatarPreset);
  }
  for (const avatarPreset of ['bram', 'cove', 'kestrel', 'mara', 'pip', 'talon']) {
    await setProfile(other, { username, avatarPreset }, 400);
    await worker.DB.prepare('UPDATE player_profiles SET character_portrait = ? WHERE player_id = ?')
      .bind(avatarPreset, defender.player.id).run();
    assert.equal((await request('profile', { key: other })).profile.avatarPreset, 'rook');
    assert.equal((await request('friends', { key })).friends[0].profile.avatarPreset, 'rook');
  }
  assert.equal((await request('profiles/' + defender.player.id, { key })).profile.avatarPreset, 'rook');
  assert.equal((await request('profiles?q=' + username, { key })).players[0].avatarPreset, 'rook');
  const replaced = await setProfile(other, body);
  assert.equal(replaced.profile.avatarPreset, null);
  assert.match(replaced.profile.avatar, /\/api\/profile-avatar\//);
  assert.equal((await setProfile(other, { username, avatar: null })).profile.avatar, null);

  const scout = await request(friendRoute + '/base', { key });
  assert.equal(scout.mode, 'practice');
  assert.equal(scout.cost, 0);
  assert.equal(scout.chart, undefined);
  assert.deepEqual(scout.base.paths, second.paths);
  assert.deepEqual(scout.base.buildings.map(b => [b.type, b.x, b.y, b.l]), second.buildings.map(b => [b.type, b.x, b.y, b.l]));
  assert.equal('village' in scout, false);
  assert.equal('res' in scout.base, false);
  const {scene,...legacyBase}=await request(friendRoute + '/base?view=island', { key });
  assert.deepEqual(legacyBase,scout,'The rendered island cannot change the raid chart or its signature');
  assert.deepEqual(scene.buildings.map(b=>[b.id,b.type,b.x,b.y,b.l]),second.buildings.map(b=>[b.id,b.type,b.x,b.y,b.l]));
  assert.deepEqual(scene.paths,second.paths);
  assert.deepEqual(scene.cleared,second.cleared);
  assert.deepEqual(scene.landingCraft.map(craft=>[craft.berth,craft.l]),second.landingCraft.map(craft=>[craft.berth,craft.l]));
  assert.equal('res' in scene,false);
  assert(scene.buildings.every(b=>!('storedYield' in b)&&!('jobCost' in b)));
  assert(scene.landingCraft.every(craft=>!craft.squad||!('paid' in craft.squad)));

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
  await request('chart/opponent/' + defender.player.id + '/raid', { key, method: 'POST', body: { id: requestId, revision: 2 }, status: 403 });
  const survival = await switchTo({ island: 'survival' });
  assert.equal(survival.island, 'survival');
  assert.equal(survival.player.revision, 2);
  assert.deepEqual(survival.village, first);
  await request('save', { key, method: 'PUT', body: creativeSave, status: 409 });
  assert.deepEqual((await switchTo({ island: 'creative' })).village, creativeProgress);
  await request('reward-codes/redeem', { key, method:'POST',
    body:{ code:'WELCOME', requestId:randomUUID(), revision:2 }, status:403 });
  await switchTo({ island: 'survival' });

  const raidClan = randomUUID();
  await worker.DB.batch([
    worker.DB.prepare(`INSERT INTO clans (id, name, description, emblem, member_limit, created_at, raid_wins)
      VALUES (?, 'Raid Crew', '', 'shield', 10, 0, 9)`).bind(raidClan),
    worker.DB.prepare(`INSERT INTO clan_memberships (player_id, clan_id, role, joined_at)
      VALUES (?, ?, 'leader', 0), (?, ?, 'member', 0)`).bind(attacker.player.id, raidClan, defender.player.id, raidClan),
  ]);
  const rivalPath = 'chart/opponent/' + defender.player.id, reversePath = 'chart/opponent/' + attacker.player.id;
  // Only these two players are recently active in this scenario.
  await worker.DB.prepare('UPDATE google_sessions SET play_seen_at = 0 WHERE player_id NOT IN (?, ?)').bind(attacker.player.id,defender.player.id).run();
  const idle = id => worker.DB.prepare('UPDATE google_sessions SET play_seen_at = ? WHERE player_id = ?').bind(Date.now()-180000,id).run();
  await idle(defender.player.id);
  assert.equal((await request('chart/opponent', {key})).opponent.id, defender.player.id);
  assert.equal((await request('chart/opponent', {key:other})).opponent.id, attacker.player.id);
  const match = await request(rivalPath + '/base', {key});
  assert.deepEqual(match.base, scout.base);
  assert.equal(match.mode, 'chart');
  for(const path of ['raid','raid-start']) {
    const retired = await request(`${friendRoute}/${path}`, {key,method:'POST',body:{id:requestId,revision:2,chart:match.chart},status:410});
    assert.equal(retired.code, 'FRIEND_PRACTICE_ONLY');
  }
  await request(rivalPath + '/raid-start', { key, method: 'POST', body: { id: requestId, revision: 2, chart: 'invalid' }, status: 412 });
  await request(rivalPath + '/raid', { key, method: 'POST', body: { id: requestId, revision: 2, orders: beachOrders }, status: 422 });
  const launch = { id: requestId, revision: 2, chart: match.chart, supplies: true };
  const [raidDeparture, repeatedDeparture] = await Promise.all([
    request(rivalPath + '/raid-start', { key, method:'POST', body:launch }),
    request(rivalPath + '/raid-start', { key, method:'POST', body:launch }),
  ]);
  assert.deepEqual(raidDeparture.mission, repeatedDeparture.mission);
  assert.deepEqual(raidDeparture.mission.gunboat,{level:2,hq:1,abilityLevels:{}});
  assert.equal(raidDeparture.mission.practiceTerrain.version,2);
  assert.equal(raidDeparture.mission.buildings.filter(b=>b.type==='raidSupplies').length,0);
  assert.equal(raidDeparture.village.res.gold, first.res.gold - 150);
  assert.equal(raidDeparture.mission.buildings.find(b=>b.type==='hq').health,2400);
  const towerPlot=raidDeparture.mission.buildings.find(b=>b.type==='tower');
  const prelandingShot={tick:0,kind:'support',ability:'artillery',x:Math.round(towerPlot.cx*10),y:Math.round(towerPlot.cy*10)};
  // Use the new west flank to clear the tower's range. The centre of this
  // wider beach now puts a small five-person squad directly under the tower.
  const westLanding = { ...beachOrders[0], lane:0, x:350, y:1136 };
  assert(raidDeparture.mission.practiceTerrain.front.rectangular);
  const payload = { id: requestId, revision: 3, orders: [prelandingShot,westLanding] };
  await request(rivalPath + '/raid', { key, method: 'POST', body: { ...payload, orders: undefined }, status: 422 });
  await request(rivalPath + '/raid', { key, method: 'POST', body: { ...payload, orders: [...beachOrders, ...beachOrders] }, status: 422 });
  await request(rivalPath + '/raid', { key, method:'POST', body: {
    ...payload,orders:[{...prelandingShot,ability:'shock'},...beachOrders]
  },status:422 });
  const [attack, simultaneousRetry] = await Promise.all([
    request(rivalPath + '/raid', { key, method: 'POST', body: payload }),
    request(rivalPath + '/raid', { key, method: 'POST', body: payload }),
  ]);
  assert.deepEqual(simultaneousRetry.result, attack.result);
  assert.equal(attack.result.won, true);
  assert.equal(attack.result.cost, 150);
  assert.equal(attack.result.xp, 50);
  assert.equal(attack.result.loot.iron, undefined);
  assert.ok(attack.result.loot.gold > 0);
  assert(!Object.hasOwn(attack.result, 'replay'));
  const attackLog = await request('raids/activity', { key });
  const defenseLog = await request('raids/activity', { key: other });
  const activity = attackLog.entries[0];
  assert.equal(activity.direction, 'attack');
  assert.equal(activity.outcome, 'victory');
  assert.equal(activity.replayAvailable, true);
  assert.equal(defenseLog.entries[0].direction, 'defense');
  assert.equal(defenseLog.entries[0].outcome, 'lost');
  assert.equal(defenseLog.entries[0].id, activity.id);
  const replayPath = 'raids/' + activity.id + '/replay';
  const watchedByAttacker = await request(replayPath, { key });
  const watchedByDefender = await request(replayPath, { key: other });
  assert.deepEqual(watchedByAttacker, watchedByDefender);
  assert.deepEqual(watchedByAttacker.mission, raidDeparture.mission);
  assert.deepEqual(watchedByAttacker.orders, payload.orders);
  assert.equal(watchedByAttacker.site.seed, raidDeparture.mission.shoreSeed);
  const sendReplay = (path,key,id,remote,status=201,requestId=randomUUID()) =>
    request(path+'/replay',{key,method:'POST',body:{id,remote,requestId},status});
  const shareId=randomUUID();
  const shared=await sendReplay(reverseDirectPath,other,activity.id,true,201,shareId);
  assert.deepEqual(await sendReplay(reverseDirectPath,other,activity.id,true,200,shareId),shared);
  assert.deepEqual(Object.keys(shared),['messageId']);
  const card=(await request(directPath,{key})).messages.at(-1);
  assert.equal(card.id,shared.messageId);
  assert.equal(card.replay,1);
  const watchCard=directPath+'/replay?messageId='+card.id;
  const privateRaid=await request(watchCard,{key});
  assert.deepEqual(privateRaid.mission,watchedByAttacker.mission);
  assert.equal(privateRaid.site.id,'shared');
  await request(watchCard,{status:401});
  const solo=village('Solo replay',true);
  solo.activityLog=[{id:'solo',kind:'battle',replay:{...watchedByAttacker,site:{id:'breaker',name:'Breaker Camp',kind:'ai',seed:27}}}];
  const soloAccount=await account(solo);
  await setProfile(soloAccount.key,{username:'islandwatch'});
  await sendReplay(ownRoute+'/chat',soloAccount.key,'solo',false,403);
  await request('friends',{key:soloAccount.key,method:'POST',body:{playerId:attacker.player.id}});
  const soloRoute='friends/'+soloAccount.player.id;
  await request(soloRoute+'/accept',{key,method:'POST'});
  await request(ownRoute+'/chat/replay?messageId='+card.id,{key:soloAccount.key,status:404});
  await sendReplay(ownRoute+'/chat',soloAccount.key,activity.id,true,404);
  await sendReplay(directPath,key,'solo',false,404);
  const island=await sendReplay(ownRoute+'/chat',soloAccount.key,'solo',false);
  const watchIsland=soloRoute+'/chat/replay?messageId='+island.messageId;
  assert.equal((await request(watchIsland,{key})).site.name,'Breaker Camp');
  await worker.DB.prepare('UPDATE shared_replays SET expires_at=0 WHERE owner_id=?').bind(soloAccount.player.id).run();
  await request(watchIsland,{key,status:404});
  await request(soloRoute,{key,method:'DELETE'});
  await request('raids/999999999999/replay', { key, status: 404 });

  assert.equal((await request('session', { key })).village.res.gold, first.res.gold - 150 + attack.result.loot.gold + attack.result.bonusLoot.gold);
  const defeated = await request('session', { key: other });
  assert.equal(defeated.village.res.gold, second.res.gold - attack.result.loot.gold);
  assert.equal(defeated.player.revision, 3);
  await request('save', { key: other, method: 'PUT', body: { revision: 2, village: second }, status: 409 });
  const duplicate = await request(rivalPath + '/raid', { key, method: 'POST', body: payload });
  assert.deepEqual(duplicate.result, attack.result);
  assert.equal(duplicate.village.medals?.total ?? 0, attack.result.medals);
  assert.equal(duplicate.village.playerXp, (first.playerXp ?? 0) + 50);
  assert.equal(duplicate.player.revision, 4);
  await request(rivalPath + '/raid-start', { key, method: 'POST', body: { ...launch, revision: 4 }, status: 409 });

  // Under the calibrated range the centre landing stays outside the Watchtower.
  // The solo squad still loses on time, but comes home intact.
  defeated.village.landingCraft = [{ berth: 1, squad: { type: 'infantry', count: 1, paid: 30 } }];
  await request('save', { key: other, method: 'PUT', body: { revision: 3, village: defeated.village } });
  await idle(attacker.player.id);
  const reverseScout = await request(reversePath + '/base', { key: other });
  const watchtower = reverseScout.base.buildings.filter(b => !b.building).findIndex(b => b.type === 'tower');
  const reverseId = randomUUID();
  await request(reversePath + '/raid-start', { key: other, method:'POST', body: {
    id:reverseId, revision:4, chart:reverseScout.chart,
  } });
  await request(reversePath + '/raid', { key: other, method:'POST', status:422, body: {
    id:reverseId, revision:5, orders:[...beachOrders,{tick:0,kind:'focus',target:watchtower}],
  } });
  const reverse = await request(reversePath + '/raid', { key: other, method: 'POST', body: {
    id: reverseId, revision: 5, orders: beachOrders,
  } });
  assert.equal(reverse.result.won, false);
  assert.equal(reverse.result.xp, 0);
  assert.equal(reverse.village.playerXp, second.playerXp);
  assert.equal(reverse.result.casualties, 0);
  assert.equal(reverse.village.landingCraft[0].squad.type, 'infantry');
  assert.equal(reverse.village.landingCraft[0].squad.count, 1);
  assert.deepEqual((await request('session', { key: other })).village.landingCraft[0].squad,
    reverse.village.landingCraft[0].squad);
  assert.equal((await request('session', { key })).player.revision, 4);
  assert.equal((await request('raids', { key })).raids.length, 2);
  const leveledClan = (await request('clans', { key })).clan;
  assert.equal(leveledClan.raidWins, 10);
  assert.equal(leveledClan.level, 2);
  await worker.DB.prepare('DELETE FROM clans WHERE id = ?').bind(raidClan).run();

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
  await request(watchCard,{key,status:404});
  await request(directPath, { key, status: 403 });
  await request(reverseDirectPath, { key: other, method: 'POST', body: { requestId: randomUUID(), message: 'Friend removed' }, status: 403 });
  await request(reverseDirectPath + '/read', { key: other, method: 'POST', body: { messageId: secondDm }, status: 403 });
  await request('friends', { key, method: 'POST', body: { playerId: defender.player.id } });
  await request(directPath, { key, status: 403 });
  await request(ownRoute + '/accept', { key: other, method: 'POST' });
  assert.deepEqual((await request(directPath, { key })).messages.map(message => message.id), [firstDm, followUpId, replyId, secondDm, card.id]);
  await request(friendRoute, { key, method: 'DELETE' });
  console.log('PASS friend request notices and declines, unread message counts, retries and friendship revocation');

  const rename = async (username,status=200) => request('profile', { key:handoff.key, method:'PUT', status, body:{ username } });
  const renamed = await rename('HandoffCaptain');
  const month = 30 * 86400000;
  assert(renamed.usernameChangeAvailableAt >= Date.now()+month-5000);
  assert.equal((await rename('HandoffSkipper',409)).code,'USERNAME_CHANGE_COOLDOWN');
  assert.equal((await rename('HANDOFFCAPTAIN',409)).code,'USERNAME_CHANGE_COOLDOWN');
  const avatarOnly = await request('profile', { key:handoff.key, method:'PUT',
    body:{ username:'HandoffCaptain', avatarPreset:'flint' } });
  assert.equal(avatarOnly.profile.avatarPreset,'flint');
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

  const giftSender = await account(village('Gift Sender', true));
  const recipientVillage = { ...village('Gift Recipient', true), playerXp: playerXpThreshold(20) };
  const giftRecipient = await account(recipientVillage);
  await setProfile(giftSender.key, { username: 'gift_sender' });
  await setProfile(giftRecipient.key, { username: 'gift_recipient' });
  const getIsland = player => request('island', { key: player.key });
  const giftsFor = async player => (await request('friends/gifts', { key: player.key })).gifts;
  const giftSentToday = async player => (await request('friends', { key: player.key })).friends[0].giftSentToday;
  const sendGift = (sender, recipient, status = 200) =>
    request('friends/' + recipient.player.id + '/gift', { key: sender.key, method: 'POST', status });
  const openGift = (recipient, gift, body, status = 200) =>
    request('friends/gifts/' + gift.id + '/open', { key: recipient.key, method: 'POST', body, status });
  const senderBefore = await getIsland(giftSender);
  const recipientBefore = await getIsland(giftRecipient);
  await sendGift(giftSender, giftRecipient, 403);
  await request('friends', { key: giftSender.key, method: 'POST', body: { playerId: giftRecipient.player.id } });
  await sendGift(giftSender, giftRecipient, 403);
  assert.equal(await giftSentToday(giftSender), undefined);
  await request('friends/' + giftSender.player.id + '/accept', { key: giftRecipient.key, method: 'POST' });
  assert.equal(await giftSentToday(giftSender), false);
  const sends = await Promise.all([sendGift(giftSender, giftRecipient), sendGift(giftSender, giftRecipient)]);
  assert.equal(sends.filter(send => send.sent).length, 1);
  assert.deepEqual(await getIsland(giftSender), senderBefore);
  assert.deepEqual(await getIsland(giftRecipient), recipientBefore);
  const [gift] = await giftsFor(giftRecipient);
  assert.equal(gift.username, 'gift_sender');
  assert.equal((await request('friends/notifications', { key: giftRecipient.key })).gifts, 1);
  assert.equal((await request('profiles/' + giftRecipient.player.id, { key: giftSender.key })).giftSentToday, true);
  assert.equal(await giftSentToday(giftSender), true);
  assert.equal(await giftSentToday(giftRecipient), false);
  const previewPath = 'friends/gifts/' + gift.id + '/preview';
  await request(previewPath, { key: giftSender.key, status: 404 });
  const { reward: expectedReward } = await request(previewPath, { key: giftRecipient.key });
  assert.deepEqual(await getIsland(giftRecipient), recipientBefore);
  assert.deepEqual(await giftsFor(giftRecipient), [gift]);
  const giftRequest = { requestId: randomUUID(), revision: recipientBefore.player.revision, expectedReward };
  const changedQuote = { ...giftRequest, expectedReward: { ...expectedReward, gold: 1 } };
  assert.equal((await openGift(giftRecipient, gift, changedQuote, 409)).code, 'GIFT_REWARD_CHANGED');
  assert.deepEqual(await getIsland(giftRecipient), recipientBefore);
  await openGift(giftSender, gift, giftRequest, 404);
  await worker.DB.prepare("UPDATE players SET village = json_set(village, '$.res.gold', 100000000) WHERE id = ?")
    .bind(giftRecipient.player.id).run();
  assert.equal((await openGift(giftRecipient, gift, giftRequest, 422)).code, 'GIFT_STORAGE_FULL');
  assert.deepEqual(await giftsFor(giftRecipient), [gift]);
  await worker.DB.prepare('UPDATE players SET village = ? WHERE id = ?')
    .bind(JSON.stringify(recipientBefore.village), giftRecipient.player.id).run();
  const opens = await Promise.all([openGift(giftRecipient, gift, giftRequest), openGift(giftRecipient, gift, giftRequest)]);
  const [{ reward }] = opens;
  assert.equal(opens.filter(open => open.replayed).length, 1);
  assert.deepEqual(reward, expectedReward);
  assert.deepEqual(opens[1].reward, reward);
  assert.deepEqual(Object.keys(reward).sort(), ['gold', 'wood']);
  for (const [resource, quantity] of Object.entries(reward)) {
    assert.equal((await getIsland(giftRecipient)).village.res[resource], recipientBefore.village.res[resource] + quantity);
  }
  assert.equal((await openGift(giftRecipient, gift, { ...giftRequest, requestId: randomUUID() }, 409)).code, 'GIFT_ALREADY_OPENED');
  assert.equal((await request(previewPath, { key: giftRecipient.key, status: 409 })).code, 'GIFT_ALREADY_OPENED');
  assert.deepEqual(await giftsFor(giftRecipient), []);
  assert.equal((await request('friends/notifications', { key: giftRecipient.key })).gifts, 0);
  assert.deepEqual(await sendGift(giftRecipient, giftSender), { sent: true });
  const [returnGift] = await giftsFor(giftSender);
  const beginner = await openGift(giftSender, returnGift, { revision: senderBefore.player.revision, requestId: randomUUID() });
  assert(reward.gold > beginner.reward.gold * 3 && reward.wood > beginner.reward.wood * 3);
  await worker.DB.prepare('UPDATE friend_gifts SET gift_day = gift_day - 1 WHERE id = ?').bind(gift.id).run();
  assert.equal(await giftSentToday(giftSender), false);
  assert.deepEqual(await sendGift(giftSender, giftRecipient), { sent: true });
  console.log('PASS Free daily friend gifts, recipient-level loot, storage, notices and atomic opening');

  async function clanAccount(index, hq = 6) {
    const home = village('Clan Test', false);
    home.level = home.buildings.find(building => building.type === 'hq').l = hq;
    const player = await account(home);
    await setProfile(player.key, { username: 'clanplayer_' + index });
    return player;
  }
  const low = await clanAccount(0, 5);
  const owner = await clanAccount(1);
  const crew = [];
  for (let i = 2; i <= 11; i++) crew.push(await clanAccount(i));
  const draft = { name: 'The Breakers', description: 'Island chat', emblem: 'wave', memberLimit: 10 };
  const create = (key, body, status = 201) => request('clans', { key, method: 'POST', body, status });
  await request('clans', { status: 401 });
  assert.deepEqual(await request('clans', { key: low.key }), { locked: true });
  await create(low.key, draft, 403);
  const creativeClanIsland = village('Creative Clan Test', false);
  creativeClanIsland.level = creativeClanIsland.buildings.find(building => building.type === 'hq').l = 9;
  const creativeClanRequest = { method: 'PUT', body: { island: 'creative', seed: creativeClanIsland } };
  assert.equal((await request('island', { key: low.key, ...creativeClanRequest })).clanUnlockAt, null);
  await create(low.key, draft, 403);
  assert.equal((await request('island', { key: owner.key, ...creativeClanRequest })).clanUnlockAt, 0);
  await create(owner.key, { ...draft, memberLimit: 25 }, 400);
  await create(owner.key, { ...draft, emblem: 'toString' }, 400);
  const { clanId } = await create(owner.key, draft);
  const clanPath = 'clans/' + clanId;
  await create(owner.key, draft, 409);
  await request(clanPath + '/join', { key: low.key, method: 'POST', status: 403 });
  assert.deepEqual((await request('clans?q=BREAKERS', { key: crew[0].key })).clans, [
    { id: clanId, ...draft, avatarVersion: null, memberCount: 1, visibility: 'public', level: 1 },
  ]);
  for (const memberLimit of [20, 30, 40, 50, 10]) {
    await request(clanPath, { key: owner.key, method: 'PUT', body: { ...draft, memberLimit } });
    assert.equal((await request('clans', { key: owner.key })).clan.memberLimit, memberLimit);
  }
  for (const player of crew.slice(0, 8)) await request(clanPath + '/join', { key: player.key, method: 'POST' });
  const racing = crew.slice(8);
  const joinRace = await Promise.all(racing.map(player => worker.fetch(url + '/api/' + clanPath + '/join', {
    method: 'POST', headers: { Origin: url, Cookie: player.key, 'X-Play-Session': playSessions.get(player.key) },
  })));
  assert.deepEqual(joinRace.map(response => response.status).sort(), [200, 409]);
  const outsider = racing[joinRace.findIndex(response => response.status === 409)];
  const winner = racing[joinRace.findIndex(response => response.status === 200)];
  const membership = await request('clans', { key: owner.key });
  assert.equal(membership.clan.memberCount, 10);
  assert.equal(membership.members.length, 10);
  await request(clanPath, { key: crew[0].key, method: 'PUT', body: draft, status: 403 });
  await request(clanPath + '/chat', { key: outsider.key, status: 403 });
  const message = { requestId: randomUUID(), message: 'Hello from the crew! 🛶' };
  await request(clanPath + '/chat', { key: outsider.key, method: 'POST', body: message, status: 403 });
  const { messageId } = await request(clanPath + '/chat', { key: owner.key, method: 'POST', body: message, status: 201 });
  assert.deepEqual(await request(clanPath + '/chat', { key: owner.key, method: 'POST', body: message }), { messageId });
  await request(clanPath + '/chat', { key: owner.key, method: 'POST', body: { ...message, message: 'Changed' }, status: 409 });
  const chat = await request(clanPath + '/chat', { key: crew[0].key });
  assert.equal(chat.messages.length, 1);
  assert.equal(chat.messages[0].body, message.message);
  assert.equal(chat.messages[0].username, 'clanplayer_1');
  assert.deepEqual(await request(clanPath + '/chat?after=' + messageId, { key: crew[0].key }), { messages: [] });
  const joinCode = (key, code, status = 200) => request('clans/join-private', { key, method: 'POST', body: { code }, status });
  await request(clanPath, { key: owner.key, method: 'PUT', body: { ...draft, visibility: 'private' } });
  const privateClan = (await request('clans', { key: owner.key })).clan;
  assert.equal(privateClan.visibility, 'private');
  assert.match(privateClan.joinCode, /^[23456789A-HJ-NP-Z]{10}$/);
  assert.equal((await request('clans', { key: crew[0].key })).clan.joinCode, null);
  assert.deepEqual((await request('clans?q=BREAKERS', { key: outsider.key })).clans, []);
  const ownerView = await request('clans?browse=1', { key: owner.key });
  assert.equal(ownerView.clan.id, clanId);
  assert(!Object.hasOwn(ownerView, 'clans'));
  const memberView = await request('clans?browse=1&q=breakers', { key: crew[0].key });
  assert.equal(memberView.clan.id, clanId);
  assert(!Object.hasOwn(memberView, 'clans'));
  await request(clanPath + '/join', { key: outsider.key, method: 'POST', status: 404 });
  await joinCode(outsider.key, '', 400);
  const wrongCode = (privateClan.joinCode[0] === 'A' ? 'B' : 'A') + privateClan.joinCode.slice(1);
  await joinCode(outsider.key, wrongCode, 404);
  await joinCode(low.key, privateClan.joinCode, 403);
  await joinCode(outsider.key, privateClan.joinCode, 409);
  await request(clanPath, { key: owner.key, method: 'PUT', body: { ...draft, memberLimit: 20 } });
  assert.deepEqual(await joinCode(outsider.key, privateClan.joinCode.toLowerCase()), { clanId });
  assert.deepEqual(await joinCode(outsider.key, privateClan.joinCode), { clanId });
  await request(clanPath, { key: owner.key, method: 'PUT', body: draft, status: 409 });
  await request(clanPath + '/membership', { key: outsider.key, method: 'DELETE' });
  await request(clanPath, { key: owner.key, method: 'PUT', body: { ...draft, visibility: 'public' } });
  assert.equal((await request('clans', { key: owner.key })).clan.joinCode, null);
  assert.equal((await request('clans?q=BREAKERS', { key: outsider.key })).clans[0].id, clanId);
  await joinCode(outsider.key, privateClan.joinCode, 404);
  await request(clanPath + '/members/' + winner.player.id, { key: crew[0].key, method: 'DELETE', status: 403 });
  await request(clanPath + '/members/' + winner.player.id, { key: owner.key, method: 'DELETE' });
  await request(clanPath + '/chat', { key: winner.key, status: 403 });
  await request(clanPath + '/membership', { key: owner.key, method: 'DELETE' });
  await request(clanPath + '/chat', { key: owner.key, status: 403 });
  assert.equal((await request('clans', { key: crew[0].key })).clan.role, 'leader');
  for (const player of crew.slice(0, 8)) await request(clanPath + '/membership', { key: player.key, method: 'DELETE' });
  assert.deepEqual((await request('clans?q=BREAKERS', { key: owner.key })).clans, []);
  assert.equal(await worker.DB.prepare('SELECT count(*) AS total FROM clan_messages WHERE clan_id = ?').bind(clanId).first('total'), 0);
  const privateDraft = { ...draft, name: 'Hidden Harbour', visibility: 'private' };
  const hiddenClan = await create(owner.key, privateDraft);
  const code = (await request('clans', { key: owner.key })).clan.joinCode;
  assert.deepEqual(await joinCode(outsider.key, code), hiddenClan);
  console.log('PASS Clan levels, public browsing, private invites, capacity races, chat and leadership');
} finally {
  await worker.dispose();
}
