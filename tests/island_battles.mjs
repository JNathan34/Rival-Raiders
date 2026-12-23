import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { homePracticeTerrain, land } from '../src/island-terrain.mjs';
import {
  createIslandRaid, createRaidState, isRaidDecoration, raidSupportRadius, inSupportZone, islandBeachLimits, issueRaidOrder, raidAtTick, raidLandingPointFor,
  raidTickLimit, replayRaidOrders, stepRaid
} from '../src/raid-engine.mjs';
import { landingSquadCapacity, troopBalanceRevision } from '../src/raider-roster.mjs';
import { prepareRaid, scout, islandScenery, raidLootPreview, settleRaid, validVillage } from '../multiplayer/game-rules.mjs';

const starter=JSON.parse(await readFile(new URL('fixtures/v11-starter-village.json',import.meta.url),'utf8'));
const hq={type:'hq',x:31,y:41,l:1};
const infantry=(berth=1,craftLevel=1)=>({type:'infantry',berth,craftLevel,count:landingSquadCapacity('infantry',craftLevel)});
const deploy=(berth=1,lane=1,tick=0)=>({kind:'deploy',tick,berth,lane});
const island=(buildings=[hq],squads=[infantry()],options={})=>createIslandRaid({
  buildings,hqProgress:buildings.find(b=>b.type==='hq').l
},squads,options);

test('every accepted landing point is sand on the 64 × 64 village, including the edges',()=>{
  const mission=island(),terrain=mission.practiceTerrain;
  const {n,scale,ground,front}=terrain;
  assert.deepEqual(terrain,homePracticeTerrain());
  assert.equal(n,64);
  assert.equal(ground.length,n*n);
  assert.equal(front.left/scale,14);
  assert.equal(front.right/scale,44);
  assert.equal(front.rectangular,true);
  for(let x=0;x<n;x++)for(let y=0;y<n;y++)assert.equal(Number(ground[x*n+y]),land(x,y));
  for(let i=Math.ceil(front.left*100);i<=Math.floor(front.right*100);i++){
    const x=i/100,{top,bottom}=islandBeachLimits(mission,x);
    assert.deepEqual([top,bottom],[front.top,front.bottom]);
    assert(top<bottom);
    assert.equal(raidLandingPointFor(mission,x,top-.01),null);
    assert.equal(raidLandingPointFor(mission,x,bottom+.01),null);
    for(let y=top;y<=bottom;y+=.025){
      assert(raidLandingPointFor(mission,x,y));
      assert.equal(land(Math.floor(x/scale),Math.floor(y/scale)),1);
    }
  }
  for(const p of mission.landings)assert(raidLandingPointFor(mission,p.x,p.y));
  // The old left limit was 450. Check the four corners, the new wing and
  // the previously tapered right side at the precision of a recorded order.
  for(const [x,y] of [[263,1069],[263,1176],[825,1069],[825,1176],[432,1100],[825,1160]]){
    assert(issueRaidOrder(createRaidState(mission),{...deploy(),x,y}));
  }
  for(const [x,y] of [[0,0],[NaN,20],[262,1100],[826,1100],[600,1068],[600,1177],[600,1000],[600,1180]]){
    assert.equal(issueRaidOrder(createRaidState(mission),{...deploy(),x,y}),false);
  }
});

test('the wider coast preserves every buildable cell and old deployments use the recorded shoreline',()=>{
  const original=homePracticeTerrain(false),today=homePracticeTerrain();
  assert.deepEqual(original.front,{left:4.5,right:8.25,top:10.3125,bottom:11.625});
  for(let i=0;i<original.ground.length;i++){
    if(original.ground[i]!==today.ground[i])assert.equal(original.ground[i]+today.ground[i],'01');
  }
  const old={...island(),practiceTerrain:original},current=island();
  const oldFlag={...deploy(),x:450,y:1040},newFlag={...deploy(),x:300,y:1130};
  assert(raidAtTick(old,[oldFlag],44));
  assert.equal(raidAtTick(current,[oldFlag],44),null);
  assert.equal(raidAtTick(old,[newFlag],44),null);
  assert(raidAtTick(current,[newFlag],44));
});

test('one to eight craft can share a rally flag without moving earlier landings or entering water',()=>{
  for(let n=1;n<=8;n++)for(const x of [263,450,603,761,825]){
    const m=island([{...hq,y:12,l:25}],Array.from({length:n},(_,i)=>infantry(i+1,8)));
    const raid=createRaidState(m),berths=[];
    const {top,bottom}=islandBeachLimits(m,x/100),y=Math.round((top+bottom)*50);
    for(let i=n;i>0;i--){
      assert(issueRaidOrder(raid,{...deploy(i),x,y}),n+' craft at '+x);
      const s=raid.squads[i-1];
      assert.equal(s.rally.x,x/100);
      assert(berths.every(b=>Math.abs(b-s.landing.x)>=.3999));
      berths.push(s.landing.x);
      assert.deepEqual(raid.squads.filter(b=>b.deployed).map(b=>b.landing.x).reverse(),berths);
    }
    assert.equal(issueRaidOrder(raid,deploy(1)),false);
    // At the new walking speed the last boat can start 16 tiles from an end flag.
    for(let i=0;i<65;i++){
      stepRaid(raid);
      for(const t of raid.troops)assert(land(Math.floor(t.cx/.1875),Math.floor(t.cy/.1875)));
    }
    assert(raid.squads.every(s=>s.rallied));
    assert.equal(raid.troops.length,12*n);
  }
});

test('early arrivals pass through the flag while others approach and overlapping squads fan out',()=>{
  const m=island([{...hq,y:12,l:25}],Array.from({length:4},(_,i)=>infantry(i+1,8)));
  const orders=m.squads.map(s=>({...deploy(s.berth),x:603,y:1123}));
  const r=createRaidState(m);
  orders.forEach(o=>assert(issueRaidOrder(r,o)));
  let passed=false;
  for(let i=0;i<50;i++){
    stepRaid(r);
    for(const t of r.troops){
      if(!t.landingTarget&&!r.squads[t.berth-1].rallied&&t.fromY-t.cy>.02)passed=true;
    }
  }
  assert(passed);
  const cells=new Set(r.troops.map(t=>Math.round(t.cx*10)+','+Math.round(t.cy*10)));
  assert(cells.size>30);
  const old=raidAtTick({...m,combatRevision:3},orders,50);
  assert(r.troops[0].pace<old.troops[0].pace*.7);
  assert.deepEqual(raidAtTick(m,orders,50).troops,r.troops);
});

test('the Medkit covers exactly its shown radius and old recordings retain their healing area',()=>{
  const m=island([hq],[infantry()],{gunboat:{level:1,hq:10,abilityLevels:{medkit:3}}});
  for(const [combatRevision,tiles] of [[m.combatRevision,2.75],[3,3.5]]){
    const r=createRaidState({...m,combatRevision});
    assert(issueRaidOrder(r,{kind:'support',tick:0,ability:'medkit',x:60,y:90}));
    for(let i=0;i<6;i++)stepRaid(r);
    const zone=r.supportZones[0];
    assert.equal(zone.radius,tiles*m.practiceTerrain.scale);
    assert.equal(raidSupportRadius(r,'medkit'),zone.radius);
    for(const offset of [-.001,.001])
      assert.equal(inSupportZone(r,'medkit',{cx:zone.cx+zone.radius+offset,cy:zone.cy}),offset<0);
  }
});

test('a full 232-person fleet reaches a distant HQ without waiting forever at the beach',()=>{
  const squads=Array.from({length:8},(_,i)=>infantry(i+1,25));
  const m=island([{...hq,l:25,x:27,y:8}],squads,{troopLevels:{infantry:25}});
  const orders=squads.map(({berth})=>deploy(berth,0,berth-1));
  const raid=raidAtTick(m,orders,raidTickLimit,false);
  assert.equal(raid.troops.length,232);
  assert(raid.squads.every(s=>s.rallied));
  assert(raid.result.won);
  assert.equal(raid.result.summary.hqPercent,0);
  assert(raid.result.summary.seconds<90);
});

test('island walls block the actual line of approach and leave a one-tile entrance open',()=>{
  for(const gap of [true,false]){
    const walls=[30,31,32,33,34].filter(x=>!gap||x!==32).map(x=>({type:'wall',x,y:48,l:1}));
    const mission=island([hq,...walls],[{...infantry(),count:1}],{gunboat:{level:1,hq:1,abilityLevels:{}}});
    const raid=raidAtTick(mission,[{...deploy(),x:609,y:1100}],raidTickLimit);
    assert.equal(raid.headquarters.maxHealth,2400);
    assert(raid.result.won);
    assert.equal(raid.result.summary.buildings,1);
    assert.deepEqual(raid.buildings.filter(b=>b.type==='wall'&&b.health<650).map(b=>b.x/.1875),gap?[]:[32]);
    assert.equal(raid.rewarded,1,'only the HQ supplies energy, even with a closed gate');
    assert.equal(raid.energy,15);
  }
});

test('late deployments, reloading and a retreat replay the original mission exactly',()=>{
  const m=island([{...hq,l:12},{type:'tower',x:28,y:47,l:3},{type:'landmine',x:32,y:51,l:1}],
    [infantry(1,8),infantry(2,8)],{gunboat:{level:6,hq:12,abilityLevels:{}}});
  const before=structuredClone(m);
  const orders=[deploy(),deploy(2,0,18)],continued=raidAtTick(m,orders,39);
  assert(continued);
  assert.equal(continued.tick,39);
  const retreat={tick:42,kind:'retreat'};
  while(continued.tick<42)stepRaid(continued);
  assert(issueRaidOrder(continued,retreat));
  const result=replayRaidOrders(m,[...orders,retreat]);
  assert.equal(result.reason,'retreat');
  assert.deepEqual(result,continued.result);
  assert(result.summary.damage>0);
  assert.equal(result.summary.stopped,result.casualties);
  assert.equal(result.summary.seconds,9);
  assert.deepEqual(m,before);
  for(const tick of [-1,1.1,16,601,Infinity])assert.equal(raidAtTick(m,orders,tick),null);
  assert.equal(raidAtTick(m,[deploy(),deploy()],5),null);
  assert.equal(raidAtTick(m,[deploy(1,1,1)],12),null);
  assert.equal(raidAtTick(m,[{...deploy(),x:0,y:0}],8),null);
});

test('defence statistics do not count overkill or friendly fire as damage',()=>{
  const cannon={type:'cannon',x:32,y:50,l:15};
  const m=island([hq,cannon],[{...infantry(),count:1}]);
  const r=raidAtTick(m,[deploy()],raidTickLimit);
  assert.equal(r.result.reason,'defeat');
  assert.equal(r.result.summary.damage,r.troops[0].maxHealth);
  assert.equal(r.result.summary.stopped,1);
  assert.equal(r.defenses[0].stopped,1);
  const focused=island([hq],[infantry()],{gunboat:{level:5,hq:8,abilityLevels:{}}});
  const friendlyFire=raidAtTick(focused,[deploy()],28);
  const t=friendlyFire.troops[0];
  assert(issueRaidOrder(friendlyFire,{kind:'support',ability:'artillery',tick:28,x:Math.round(t.cx*10),y:Math.round(t.cy*10)}));
  while(!friendlyFire.result)stepRaid(friendlyFire);
  assert.equal(friendlyFire.result.summary.damage,0);
  assert.equal(friendlyFire.result.summary.stopped,0);
});

test('a cloud raid uses identical positions, levels and terrain, without leaking a village into its scenery',()=>{
  const now=Date.now();
  const attacker=structuredClone(starter),defender=structuredClone(starter);
  attacker.troopBalance=troopBalanceRevision;
  attacker.landingCraft=[{berth:1,l:1,squad:{type:'infantry',count:5,paid:0}}];
  defender.buildings.push({id:'b100',type:'tower',x:29,y:47,l:1,buildEndsAt:now+60000},
    {id:'b101',type:'gardenOak',x:32,y:42,l:1,r:0});
  defender.paths=['21,49','21,50'];
  defender.pathStyles={'21,49':'cobble','21,50':'timber','33,51':'private'};
  defender.baseLayouts=[{private:true}];
  const base=scout(defender,now),before=structuredClone(defender);
  const departure=prepareRaid(attacker,base,now,{island:true});
  const local=createIslandRaid(base,departure.mission.squads,{troopLevels:departure.mission.troopLevels});
  assert.deepEqual(defender,before);
  assert.deepEqual(departure.mission.buildings,local.buildings);
  assert.deepEqual(departure.mission.practiceTerrain,local.practiceTerrain);
  assert.equal(local.buildings.length,starter.buildings.length);
  const scenery=islandScenery(defender);
  assert.deepEqual(scenery.decor,[{type:'gardenOak',x:32,y:42,l:1,r:0}]);
  assert.deepEqual(scenery.pathStyles,{'21,49':'cobble','21,50':'timber'});
  for(const key of ['res','profile','playerXp','baseLayouts','cloudWrite','landingCraft','activityLog'])
    assert(!Object.hasOwn(scenery,key));
  const orders=[deploy(),{tick:18,kind:'retreat'}];
  const settled=settleRaid(attacker,defender,now,departure,orders);
  assert.deepEqual(settled.summary,replayRaidOrders(local,orders).summary);
  assert.deepEqual(settled.loot,{});
  assert.deepEqual(defender,before);
});

test('exposure preview is read-only and the maximum transfer is fixed at departure',()=>{
  const attacker=structuredClone(starter),defender=structuredClone(starter),now=Date.now();
  attacker.troopBalance=troopBalanceRevision;attacker.res.gold=600;
  attacker.landingCraft=[{berth:1,l:1,squad:{type:'infantry',count:5,paid:0}}];
  defender.buildings=[hq];defender.res.gold=1000;
  const departure=prepareRaid(attacker,scout(defender,now),now,{island:true});
  const before=structuredClone([attacker,defender]);
  departure.lootCap=raidLootPreview(attacker,defender,departure.cost,now);
  assert.equal(departure.lootCap.gold,150);
  assert.deepEqual([attacker,defender],before);
  attacker.res.gold-=departure.cost;
  defender.res.gold+=5000;
  const result=settleRaid(attacker,defender,now,departure,[deploy()]);
  assert(result.won);
  assert.equal(result.loot.gold,150);
  assert.equal(defender.res.gold,5850);
  assert.equal(attacker.res.gold,600);
});

test('decorations cannot change a raid, while stored decorations never appear in island scenery',()=>{
  const types=['gardenOak','gardenPine','gardenPalm','gardenBlossom','gardenCypress','gardenBush','gardenBoulder',
    'flowerbed','fountain','lantern','earthstatue','waterstatue','firestatue','airstatue'];
  assert(types.every(isRaidDecoration));
  const plain=island([hq]);
  const decorated=types.map((type,i)=>({type,id:'b'+(100+i),x:20+i,y:23,l:1}));
  const stored={type:'flowerbed',id:'b900',x:hq.x,y:hq.y,l:1,stored:true};
  const busy={type:'tower',id:'b901',x:19,y:23,l:1,building:true};
  const attacker=[deploy(),{kind:'retreat',tick:45}];
  const mission=island([hq,...decorated,stored,busy]);
  assert.deepEqual(mission,plain);
  assert.deepEqual(replayRaidOrders(mission,attacker),replayRaidOrders(plain,attacker));
  const village=structuredClone(starter);
  village.buildings.push(stored);
  assert(validVillage(village));
  assert(!islandScenery(village).decor.some(d=>d.type==='flowerbed'));
  const field={...village,buildings:[...village.buildings,...decorated]};
  assert.deepEqual(islandScenery(field).decor.map(d=>d.type),types);
  assert(!scout(field,Date.now()).buildings.some(d=>isRaidDecoration(d.type)));
});

test('paid raid snapshots show unfinished upgrades at old health without active weapons',()=>{
  const now=Date.now(),village=structuredClone(starter);
  village.buildings=[{...hq}, {type:'tower',x:30,y:39,l:1,upgradeTo:2,
    jobDuration:10_000,buildEndsAt:now+5_000}];
  const current=scout(village,now,{raidUpgrades:true});
  const practice=scout(village,now);
  const job=current.buildings.find(b=>b.type==='tower');
  assert.deepEqual(job.upgrade,{target:2,progress:.5});
  assert.equal(job.l,1);
  const build=base=>createIslandRaid(base,[infantry()]);
  const original=build(practice).buildings.find(b=>b.type==='tower');
  const mission=build(current),disabled=mission.buildings.find(b=>b.type==='tower');
  assert(original.defense);
  assert.equal(disabled.maxHealth,original.maxHealth);
  assert.equal(disabled.defense,undefined);
  assert(!createRaidState(mission).defenses.some(b=>b.type==='tower'));
  assert.deepEqual(JSON.parse(JSON.stringify(mission)).buildings.find(b=>b.type==='tower').upgrade,job.upgrade);
  const finished=build(scout(village,now+5_000,{raidUpgrades:true})).buildings.find(b=>b.type==='tower');
  assert.equal(finished.l,2);
  assert(finished.defense);
  assert(finished.maxHealth>disabled.maxHealth);
});

test('painted paths never affect troop movement, combat, or targeting',()=>{
  const clear=island([{...hq,x:31,y:33,l:2},
    {type:'wall',x:31,y:47,l:1},{type:'wall',x:33,y:47,l:1}],
    [{...infantry(),count:5},{type:'gunner',berth:2,craftLevel:8,count:2}],
    {gunboat:{level:4,hq:8,abilityLevels:{}},troopDamage:4});
  const paths=Array.from({length:23},(_,i)=>'32,'+(i+31));
  const painted={...clear,scenery:{paths,pathStyles:Object.fromEntries(paths.map((key,i)=>[key,i%2?'cobble':'slabs']))}};
  const orders=[{...deploy(),x:610,y:1120},{...deploy(2),x:610,y:1120}];
  const a=createRaidState(clear),b=createRaidState(painted);
  assert(!Object.hasOwn(b,'scenery'));
  for(const order of orders){assert(issueRaidOrder(a,order));assert(issueRaidOrder(b,order));}
  let crossed=false;
  while(!a.result&&a.tick<raidTickLimit){
    stepRaid(a);stepRaid(b);
    assert.deepEqual(b.troops,a.troops);
    if(b.troops.some(t=>paths.includes(Math.floor(t.cx/.1875)+','+Math.floor(t.cy/.1875))))crossed=true;
  }
  assert(crossed,'the squad crosses the painted route');
  assert(a.result.won);
  assert.deepEqual(b.result,a.result);
});
