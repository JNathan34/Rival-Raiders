import assert from 'node:assert/strict';
import test from 'node:test';
import { troopStatsAtLevel } from '../src/raider-roster.mjs';
import {
  createRaidMission, createRaidState, issueRaidOrder, raidBuildingEnergy, raidOrderLimit,
  inSupportZone, raidBeachEdge, raidTickLimit, replayRaidOrders, stepRaid,
  chartBeach, raidShoreFor, raidAbilityTarget, raidRampExit, raidLandingPointFor
} from '../src/raid-engine.mjs';

const hq={type:'hq',x:4.5,y:2,l:1};
const brute={type:'valka',berth:1,count:1,craftLevel:8};
const deploy={tick:0,kind:'deploy',lane:1,berth:1};
const gunboat={hq:25,level:16,abilityLevels:{}};
function mission(layout=[hq],squads=[brute],options={}){
  return createRaidMission(layout,squads,{
    charted:true,rally:true,matchGunboatStats:true,deploymentTicks:16,...options
  });
}
function runUntil(raid,done){
  while(!raid.result&&!done()&&raid.tick<raidTickLimit)stepRaid(raid);
  assert(done(),JSON.stringify(raid.result));
}

test('Brutes reach large buildings from every landing lane and fight through a wall',()=>{
  for(const lane of [0,1,2])for(const x of [1,4.5,8]){
    const layout=[{...hq,x}];
    for(let i=0;i<3;i++)layout.push({type:'wall',x:x+i,y:5,l:1});
    const m=mission(layout),order={...deploy,lane},raid=createRaidState(m);
    assert(issueRaidOrder(raid,order));
    runUntil(raid,()=>raid.result?.won);
    assert(raid.tick<raidTickLimit);
    assert.deepEqual(replayRaidOrders(m,[order]),raid.result);
    if(lane===1&&x===4.5)assert(raid.structures.slice(1).some(w=>w.health<=0));
  }
});

test('Brute base combat stats match levels 1, 13 and 25 and old snapshots keep original scaling',()=>{
  const values=(level,revision)=>{
    const {health,damage,healOnHit,interval,speed,range}=troopStatsAtLevel('valka',level,revision);
    return [health,damage,healOnHit,interval,speed,range];
  };
  assert.deepEqual(values(1),[400,160,40,1,3.2,.9]);
  assert.deepEqual(values(13),[796,315,64,1,3.2,.9]);
  assert.deepEqual(values(25),[1550,625,88,1,3.2,.9]);
  assert.deepEqual(values(13,3),[880,352,88,1,3.2,.9]);
});

test('fast melee Brutes recover health only when a hammer strike lands and never exceed max health',()=>{
  const m=mission([{...hq,l:10}]), raid=createRaidState(m);
  assert(issueRaidOrder(raid,deploy));
  runUntil(raid,()=>raid.troops.length>0);
  const troop=raid.troops[0], target=raid.headquarters;
  const start=target.health;
  assert(troop.range>0&&troop.range<=1,'short melee range');
  assert(troop.healOnHit>0);
  troop.health=troop.maxHealth-troop.healOnHit-5;
  const wounded=troop.health;
  stepRaid(raid);
  assert.equal(target.health,start,'out of melee range');
  assert.equal(troop.health,wounded,'no healing before contact');
  runUntil(raid,()=>target.health<start);
  assert.equal(troop.health,wounded+troop.healOnHit);
  troop.health=troop.maxHealth-1;
  const afterFirstHit=target.health;
  stepRaid(raid);
  assert.equal(target.health,afterFirstHit,'hammer cooldown is still active');
  assert.equal(troop.health,troop.maxHealth-1);
  runUntil(raid,()=>target.health<afterFirstHit);
  assert.equal(troop.health,troop.maxHealth);
});

test('an earlier recording keeps its original reach and timeout',()=>{
  const m=mission();
  assert.equal(replayRaidOrders(m,[deploy]).reason,'victory');
  delete m.combatRevision;
  assert.equal(replayRaidOrders(m,[deploy]).reason,'timeout');
});

test('each boat takes the nearest clear strip of beach, including both ends and crowded flags',()=>{
  const fleet=Array.from({length:8},(_,i)=>({...brute,berth:i+1}));
  for(const flags of [[45,1155,630,291,426,800,45,1155],Array(8).fill(599),[870,689,508,321,140,1051,1155,45]]){
    const m=mission([hq],fleet),raid=createRaidState(m),lanes=[];
    for(const [i,x] of flags.entries()){
      const order={...deploy,berth:8-i,x,y:Math.round((raidBeachEdge(x/100,m.shoreSeed)-.81)*100)};
      assert(issueRaidOrder(raid,order));
      const boat=raid.squads[7-i];
      const lane=Math.round(boat.landing.x*100);
      assert.equal(Math.round(boat.rally.x*100),x);
      assert(lane>=45&&lane<=1155&&lanes.every(p=>Math.abs(lane-p)>=91));
      if(i<2&&flags[0]!==flags[1])assert.equal(lane,x);
      lanes.push(lane);
    }
    assert.deepEqual(raid.squads.map(s=>Math.round(s.landing.x*100)).reverse(),lanes);
  }
});

test('new chart and resource raids use a straight beach for orders, ramps, targeting and replays',()=>{
  const corners=[[18,1108],[18,1285],[1155,1108],[1155,1285]];
  for(const resource of [true,false])for(const seed of [12,13,14]){
    const m=mission([hq],corners.map((_,i)=>({...brute,berth:i+1})),{seed,resource,straightBeach:true});
    const raid=createRaidState(m);
    assert(m.landings.every(p=>p.shore===13&&raidLandingPointFor(raid,p.x,p.y)));
    assert.notEqual(raidShoreFor(mission([hq],[brute],{seed}),5),raidShoreFor(m,5));
    assert(raidAbilityTarget(raid,80,130));
    assert(!raidAbilityTarget(raid,80,131));
    for(const [x,y] of [[17,1140],[1156,1140],[510,1107],[510,1286]]){
      assert(!issueRaidOrder(raid,{...deploy,x,y}));
    }
    const orders=corners.map(([x,y],i)=>({...deploy,x,y,berth:i+1}));
    for(const order of orders)assert(issueRaidOrder(raid,order));
    for(const squad of raid.squads){
      assert.equal(squad.landing.shore,chartBeach.shore);
      const exit=raidRampExit(squad,squad.landing,seed,0,raid);
      assert.equal(exit.cy,chartBeach.shore-.20);
    }
    runUntil(raid,()=>raid.squads.every(s=>s.rallied));
    runUntil(raid,()=>raid.result);
    assert(raid.result.won);
    assert.deepEqual(replayRaidOrders(m,orders),raid.result);
  }
});

test('the last strip of wet sand accepts a flag, while open water does not',()=>{
  const raid=createRaidState(mission([hq],[brute],{seed:12}));
  const x=227,waterline=Math.floor(raidBeachEdge(x/100,raid.shoreSeed)*100);
  assert(!issueRaidOrder(raid,{...deploy,x,y:waterline+1}));
  assert(issueRaidOrder(raid,{...deploy,x,y:waterline}));
  assert.equal(raid.squads[0].landing.x,x/100);
  assert.equal(raid.squads[0].rally.y,waterline/100);
  runUntil(raid,()=>raid.squads[0].rallied);
});

test('an early flare waits for the squad to rally and an expired one cannot divert it',()=>{
  for(const level of [1,7]){
    const m=mission([hq],[brute],{gunboat:{...gunboat,abilityLevels:{flare:level}},deploymentTicks:level===1?38:16});
    const raid=createRaidState(m),orders=[{tick:0,kind:'support',ability:'flare',x:90,y:83},{...deploy,x:240}];
    for(const order of orders)assert(issueRaidOrder(raid,order));
    runUntil(raid,()=>!!raid.flare);
    const signal=raid.flare;
    assert(!raid.squads[0].rallied);
    runUntil(raid,()=>raid.squads[0].rallied);
    const troop=raid.troops[0],flag=raid.squads[0].rally;
    assert(Math.hypot(troop.cx-flag.x,troop.cy-flag.y)<.2);
    assert.equal(!!raid.flare,level===7);
    if(level===7)runUntil(raid,()=>troop.reachedFlare===signal);
    else {stepRaid(raid);assert.equal(troop.targetId,0);}
    const stop={kind:'retreat',tick:raid.tick};
    assert(issueRaidOrder(raid,stop));
    assert.deepEqual(replayRaidOrders(m,[...orders,stop]),raid.result);
  }
});

test('artillery and shock use the actual shared corners of different-sized footprints',()=>{
  const plots=[{...hq,x:3,y:3},{type:'tower',x:6,y:5,l:2},{type:'cottage',x:4,y:6,l:2},
    {type:'rocketlauncher',x:6,y:6,l:1},{type:'tower',x:7,y:5,l:1}];
  for(const ability of ['artillery','shock']){
    const m=mission(plots,[brute],{gunboat});
    for(const b of m.buildings)b.health=b.maxHealth=5000;
    const raid=createRaidState(m);
    assert(issueRaidOrder(raid,{tick:0,kind:'support',ability,x:60,y:60}));
    runUntil(raid,()=>!raid.projectiles.length);
    const affected=raid.buildings.map(b=>ability==='shock'?inSupportZone(raid,'shock',b):b.health<b.maxHealth);
    assert.deepEqual(affected,[true,true,true,true,false]);
    if(ability==='artillery')assert.equal(new Set(raid.buildings.slice(0,4).map(b=>b.health)).size,1);
  }
});

test('a barrage spans the area, varies on recast and replays deterministically',()=>{
  const m=mission([hq],[brute],{gunboat}),order={tick:0,kind:'support',ability:'barrage',x:60,y:60};
  const salvo=()=>{
    const raid=createRaidState(m);
    assert(issueRaidOrder(raid,order));
    assert(issueRaidOrder(raid,order));
    return raid.projectiles.map(p=>[p.cx-6,p.cy-6,p.until]);
  };
  const shots=salvo(),first=shots.slice(0,15);
  assert.equal(shots.length,30);
  assert.deepEqual(shots,salvo());
  assert.notDeepEqual(first,shots.slice(15));
  const distances=first.map(([x,y])=>Math.hypot(x,y));
  assert(Math.max(...distances)<=3&&Math.min(...distances)<.3);
  assert(distances.filter(d=>d>2).length>=8);
  for(const axis of [0,1]){
    const offsets=first.map(p=>p[axis]);
    assert(Math.max(...offsets)-Math.min(...offsets)>4);
  }
});

test('smoke protects from incoming blasts, mines and friendly fire and releases a single volley',()=>{
  const raid=createRaidState(mission([hq,{type:'landmine',x:5.5,y:5.5,l:1}],[brute],{gunboat}));
  const fighter={type:'infantry',berth:0,health:50,maxHealth:50,cy:6,damage:1,range:4,attackTicks:10};
  raid.troops.push({...fighter,cx:5.84,delay:3},{...fighter,cx:6.16,delay:18});
  const shot={cx:6,cy:6,until:1};
  raid.projectiles.push({...shot,kind:'support',type:'artillery',value:1000},
    {...shot,type:'mortar',splash:2,damage:1000},
    {...shot,kind:'support',type:'smoke',value:1},
    {...shot,kind:'support',type:'smoke',until:4,value:1});
  const health=raid.headquarters.health;
  while(raid.tick<8){
    stepRaid(raid);
    assert.deepEqual(raid.troops.map(t=>t.health),[50,50]);
    assert.equal(raid.headquarters.health,health);
    assert.equal(raid.buildings[1].health,0);
  }
  stepRaid(raid);
  assert.equal(raid.headquarters.health,health-2);
  assert.deepEqual(raid.troops.map(t=>t.actionAt),[9,9]);
  raid.projectiles.push({...shot,until:10,type:'mortar',splash:2,damage:5});
  stepRaid(raid);
  assert.deepEqual(raid.troops.map(t=>t.health),[45,45]);
});

test('a winning hit ends combat before later impacts can cause extra casualties',()=>{
  for(const byGunboat of [false,true]){
    const raid=createRaidState(mission([hq],[brute],{gunboat}));
    assert(issueRaidOrder(raid,deploy));
    runUntil(raid,()=>raid.squads[0].rallied);
    const troop=raid.troops[0],{cx,cy}=raid.headquarters;
    Object.assign(troop,{cx,cy:cy+1.65,delay:0});
    raid.headquarters.health=1;
    const until=raid.tick+1;
    raid.projectiles.push({type:'mortar',until,cx,cy:troop.cy,damage:10000,splash:2});
    if(byGunboat)raid.projectiles.push({kind:'support',type:'artillery',until,cx,cy,value:10});
    const energy=raid.energy;
    stepRaid(raid);
    assert(raid.result?.won);
    assert.equal(raid.result.casualties,0);
    assert.equal(raid.energy,energy+raidBuildingEnergy);
    stepRaid(raid);
    assert.equal(raid.energy,energy+raidBuildingEnergy);
  }
});

test('a ground flare releases the old target and fighters engage near the new flag',()=>{
  const raid=createRaidState(mission([hq,{type:'tower',x:10,y:7,l:1}],[brute],{gunboat}));
  assert(issueRaidOrder(raid,deploy));
  runUntil(raid,()=>raid.squads[0].rallied);
  const troop=raid.troops[0];
  Object.assign(troop,{cx:10.5,cy:8.2,targetId:0,delay:0});
  raid.projectiles.push({kind:'support',type:'flare',cx:10.5,cy:8.2,value:6,until:raid.tick+1});
  stepRaid(raid);
  assert.equal(troop.targetId,1);
  assert(raid.buildings[1].health<raid.buildings[1].maxHealth);
  assert.equal(raid.headquarters.health,raid.headquarters.maxHealth);
});

test('ground and building flares guide a Brute around a row of buildings',()=>{
  const row=[3,5,7].map(x=>({type:'cottage',x,y:6,l:1}));
  for(const destination of [{x:60,y:49},{x:60,y:35,target:0}]){
    const raid=createRaidState(mission([hq,...row],[brute],{combatRevision:2,gunboat:{...gunboat,abilityLevels:{flare:7}}}));
    assert(issueRaidOrder(raid,deploy));
    runUntil(raid,()=>raid.squads[0].rallied);
    assert(issueRaidOrder(raid,{tick:raid.tick,kind:'support',ability:'flare',...destination}));
    const troop=raid.troops[0];
    runUntil(raid,()=>!!raid.flare);
    const expires=raid.flare.expires;
    runUntil(raid,()=>{
      assert(raid.tick<expires,'The signal expired before the troop arrived');
      assert(!(troop.cx>3&&troop.cx<9&&troop.cy>6&&troop.cy<8),'The route crossed a building');
      return destination.target===undefined?Math.hypot(troop.cx-6,troop.cy-4.9)<=.28:
        raid.headquarters.health<raid.headquarters.maxHealth;
    });
  }
});

test('a flare overrides in-range combat until each troop rallies, then fighters pick a new target',()=>{
  const raid=createRaidState(mission([hq,{type:'cottage',x:9,y:7,l:1},
    {type:'cottage',x:1,y:8,l:1}],[brute],{gunboat,straightBeach:true}));
  const fighter={type:'infantry',cx:2,cy:10,health:100,maxHealth:100,damage:1,range:12,
    pace:.23,attackTicks:4,delay:0,targetId:2};
  const medic={...fighter,type:'medic',cx:2.1,damage:0,heal:4};
  raid.troops.push(fighter,medic);
  assert(issueRaidOrder(raid,{tick:0,kind:'support',ability:'flare',x:92,y:98}));
  runUntil(raid,()=>!!raid.flare);
  const signal=raid.flare;
  // Long marches remain committed even after the visible marker burns out.
  signal.expires=raid.tick+2;
  const health=raid.buildings.map(b=>b.health);
  runUntil(raid,()=>{
    if(fighter.reachedFlare===signal)return true;
    assert.deepEqual(raid.buildings.map(b=>b.health),health);
    return false;
  });
  assert.equal(raid.flare,null);
  assert(Math.hypot(fighter.cx-signal.cx,fighter.cy-signal.cy)<=.29);
  assert.equal(fighter.targetId,1);
  assert(raid.buildings[1].health<health[1]);
  runUntil(raid,()=>medic.reachedFlare===signal);
  assert(Math.hypot(medic.cx-signal.cx,medic.cy-signal.cy)<=.30);
});

test('an archived rally-era building flare still requires reaching its footprint',()=>{
  const archived=mission([hq,{type:'cottage',x:8,y:7,l:1}],[brute],{gunboat,straightBeach:true});
  delete archived.buildingFlareLock;
  const raid=createRaidState(archived);
  const fighter={type:'infantry',cx:3,cy:9,health:100,maxHealth:100,damage:1,range:12,
    pace:.26,attackTicks:4,delay:10,targetId:0};
  raid.troops.push(fighter);
  assert(issueRaidOrder(raid,{tick:0,kind:'support',ability:'flare',x:15,y:108}));
  runUntil(raid,()=>!!raid.flare);
  const first=raid.flare;
  assert(issueRaidOrder(raid,{tick:raid.tick,kind:'support',ability:'flare',x:90,y:80,target:1}));
  runUntil(raid,()=>raid.flare!==first);
  const signal=raid.flare;
  raid.buildings.forEach(b=>b.health=b.maxHealth);
  runUntil(raid,()=>{
    if(fighter.reachedFlare===signal)return true;
    assert.equal(raid.buildings[1].health,raid.buildings[1].maxHealth);
    return false;
  });
  const {x,y,size}=raid.buildings[1];
  assert(fighter.cx>=x-.161&&fighter.cx<=x+size+.161&&fighter.cy>=y-.161&&fighter.cy<=y+size+.161);
  assert.equal(fighter.targetId,1);
});

test('a raid recorded before flare rally keeps ranged fire on a building flare',()=>{
  const layout=[hq,{type:'cottage',x:8,y:7,l:1}];
  for(const modern of [false,true]){
    const m=mission(layout,[brute],{gunboat,straightBeach:true});
    delete m.buildingFlareLock;
    if(!modern)delete m.flareRally;
    const raid=createRaidState(m),target=raid.buildings[1];
    raid.troops.push({type:'infantry',cx:5,cy:8,health:100,maxHealth:100,damage:1,range:10,pace:.16,attackTicks:2,delay:100});
    assert(issueRaidOrder(raid,{tick:0,kind:'support',ability:'flare',x:90,y:80,target:1}));
    runUntil(raid,()=>!!raid.flare);
    raid.troops[0].delay=0;
    stepRaid(raid);
    assert.equal(target.health<target.maxHealth,!modern);
  }
});

test('Medics prioritize fighters, can help a second Medic, and never heal themselves or critters',()=>{
  const raid=createRaidState(mission());
  const medic={type:'medic',cx:6,cy:8,health:30,maxHealth:50,heal:10,range:2,attackTicks:3,delay:0,damage:0};
  const partner={...medic,delay:20};
  const fighter={...partner,type:'infantry',damage:1,range:5};
  const critter={...fighter,critter:true};
  raid.troops.push(medic,partner,fighter,critter);
  stepRaid(raid);
  assert.deepEqual(raid.troops.map(t=>t.health),[30,30,40,30]);
  fighter.health=50;medic.delay=0;
  stepRaid(raid);
  assert.deepEqual(raid.troops.map(t=>t.health),[30,40,50,30]);
  partner.health=50;medic.delay=0;
  stepRaid(raid);
  assert.deepEqual(raid.troops.map(t=>t.health),[30,50,50,30]);
});

function lastChance(){
  const raid=createRaidState(mission([hq],[brute],{gunboat}));
  assert(issueRaidOrder(raid,deploy));
  runUntil(raid,()=>raid.squads[0].landed);
  raid.troops[0].health=0;
  stepRaid(raid);
  assert(raid.gunboatOnly&&!raid.result);
  return raid;
}

test('a final gunboat shot or critter drop can still win after the last fighter falls',()=>{
  for(const ability of ['artillery','critters']){
    const raid=lastChance();
    raid.headquarters.health=1;
    assert(issueRaidOrder(raid,{tick:raid.tick,kind:'support',ability,x:60,y:35}));
    raid.energy=0;
    runUntil(raid,()=>raid.result?.won);
    assert.equal(raid.result.casualties,1);
  }
});

test('finishing with no fighters records a defeat and a battle with no legal attacks ends automatically',()=>{
  const raid=lastChance();
  assert(issueRaidOrder(raid,{kind:'retreat',tick:raid.tick}));
  assert.equal(raid.result.reason,'defeat');
  const blocked=lastChance();
  blocked.orderCount=raidOrderLimit-1;
  stepRaid(blocked);
  assert.equal(blocked.result.reason,'defeat');
  const tanks=mission([hq],[{...brute,type:'tank',count:3}],{gunboat,troopBalance:0});
  const stranded=createRaidState(tanks);
  stranded.energy=3;
  assert(issueRaidOrder(stranded,{kind:'support',ability:'artillery',tick:0,x:5,y:5}));
  runUntil(stranded,()=>stranded.result?.reason==='defeat');
  assert(stranded.tick<20);
  assert.equal(stranded.result.casualties,0);
});

test('the last fighter falling cannot end the raid while a second boat is unloading',()=>{
  const raid=createRaidState(mission([hq],[brute,{...brute,berth:2}]));
  assert(issueRaidOrder(raid,deploy));
  runUntil(raid,()=>raid.squads[0].landed);
  assert(issueRaidOrder(raid,{...deploy,berth:2,tick:raid.tick}));
  raid.troops[0].health=0;
  runUntil(raid,()=>raid.result?.won);
  assert.equal(raid.result.casualties,1);
});

test('new Shock Bombs use a tighter impact radius while old recordings keep their reach',()=>{
  const m=mission([hq],[brute],{gunboat});
  const legacy=structuredClone(m);delete legacy.shockRadiusTiles;
  for(const [snapshot,expected,clipsEdge] of [[m,.725,false],[legacy,.928,true]]){
    const raid=createRaidState(snapshot);
    assert(issueRaidOrder(raid,{tick:0,kind:'support',ability:'shock',x:60,y:60}));
    runUntil(raid,()=>!raid.projectiles.length);
    const zone=raid.supportZones.find(z=>z.type==='shock'),drop=raid.effects.find(e=>e.kind==='supportDrop');
    assert.equal(zone.radius,expected);
    assert.equal(drop.radius,expected);
    assert.equal(inSupportZone(raid,'shock',{x:6.7,y:6,size:1,cx:7.2,cy:6.5}),true);
    assert.equal(inSupportZone(raid,'shock',{x:6.85,y:6,size:1,cx:7.35,cy:6.5}),clipsEdge);
  }
});

test('a directly aimed building flare cancels any ground rally and attacks the marked building from range',()=>{
  const m=mission([hq,{type:'cottage',x:8,y:7,l:1}],[brute],{gunboat,straightBeach:true});
  assert.equal(m.buildingFlareLock,true);
  const raid=createRaidState(m),target=raid.buildings[1];
  const fighter={type:'infantry',cx:2,cy:9,health:100,maxHealth:100,damage:1,range:12,
    pace:.26,attackTicks:4,delay:100,targetId:0};
  raid.troops.push(fighter);
  assert(issueRaidOrder(raid,{tick:0,kind:'support',ability:'flare',x:15,y:108}));
  runUntil(raid,()=>!!raid.flare);
  const ground=raid.flare;
  assert.equal(fighter.pendingFlare,ground);
  assert(issueRaidOrder(raid,{tick:raid.tick,kind:'support',ability:'flare',x:90,y:80,target:1}));
  runUntil(raid,()=>raid.flare!==ground);
  assert.equal(raid.flare.target,1);
  assert.equal(fighter.pendingFlare,undefined);
  assert(fighter.cx<target.x-1);
  fighter.delay=0;stepRaid(raid);
  assert(target.health<target.maxHealth);
  assert.equal(raid.headquarters.health,raid.headquarters.maxHealth);
  target.health=0;
  stepRaid(raid);
  assert.equal(raid.flare,null);
});
