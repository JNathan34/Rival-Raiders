import {troopStatsAtLevel} from '../src/raider-roster.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createIslandRaid,createRaidState,raidDefenseRange,stepRaid} from '../src/raid-engine.mjs';

const mission=()=>createIslandRaid({hqProgress:9,buildings:[
  {type:'hq',x:31,y:41,l:9},{type:'flamethrower',x:24,y:37,l:1}
]},[{type:'infantry',count:1,berth:1,craftLevel:1}]);

test('a new Furnace sweeps nearby light troops and does less damage to armour',()=>{
  const raid=createRaidState(mission()),furnace=raid.defenses[0],range=raidDefenseRange(furnace);
  function troop(type,x,y){
    const t={type,health:100,maxHealth:100,cx:furnace.cx+range*x,cy:furnace.cy+range*y,stunned:10};
    raid.troops.push(t);
    return t;
  }
  const light=troop('infantry',.70,0),armour=troop('tank',.72,.10);
  const behind=troop('infantry',-.85,0),outOfRange=troop('infantry',1.01,0);
  stepRaid(raid);
  assert.equal(furnace.aim,0);
  assert.equal(furnace.flameActive,true);
  assert.equal(furnace.defenseDps,14.4);
  assert(light.health<96&&armour.health>98&&armour.health<100);
  assert.equal(outOfRange.health,100);
  assert.equal(behind.health,100);
  stepRaid(raid);
  assert(light.health<92);
  light.health=armour.health=0;
  stepRaid(raid);
  assert(Math.abs(furnace.aim-Math.PI)<.01);
  assert(behind.health<100);
  behind.health=0;
  stepRaid(raid);
  assert.equal(furnace.flameActive,false);
});

test('the Furnace hits a rifleman at maximum firing distance without reaching a rocketeer',()=>{
  const raid=createRaidState(mission()),furnace=raid.defenses[0];
  const {scale}=raid.practiceTerrain;
  function atFiringDistance(type){
    const reach=troopStatsAtLevel(type,1,raid.troopBalance).range*scale+furnace.radius;
    return {type,health:100,maxHealth:100,cx:furnace.cx+reach,cy:furnace.cy,stunned:10};
  }
  const rifleman=atFiringDistance('infantry'),rocketeer=atFiringDistance('rocketeer');
  assert.equal(raidDefenseRange(furnace),5.25*scale);
  raid.troops=[rifleman,rocketeer];
  stepRaid(raid);
  assert(rifleman.health<100);
  assert.equal(rocketeer.health,100);
});

test('recorded Furnace missions still use their recorded legacy volley',()=>{
  const snapshot=mission(),saved=snapshot.buildings.find(b=>b.type==='flamethrower');
  delete saved.flameSweep;
  saved.defense=[14.4,2,0,.3,0];
  const raid=createRaidState(snapshot),furnace=raid.defenses[0];
  const troop={type:'infantry',health:100,maxHealth:100,cx:furnace.cx+1,cy:furnace.cy,stunned:8};
  raid.troops=[troop];
  for(let i=0;i<3;i++)stepRaid(raid);
  assert.equal(troop.health,85.6);
  assert.equal(furnace.flameActive,undefined);
});
