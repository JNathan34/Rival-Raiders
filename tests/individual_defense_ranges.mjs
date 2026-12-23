import test from 'node:test';
import assert from 'node:assert/strict';
import { defenseStatsFor, raidFieldDistance } from '../src/defense-stats.mjs';
import { createIslandRaid, createRaidMission, createRaidState, raidDefenseMinimum, raidDefenseRange } from '../src/raid-engine.mjs';

const expected={
  tower:[8.75,0],machinegun:[6.4,1.6],mortar:[8.5,3],cannon:[7.4,0],
  flamethrower:[5.25,0],rocketlauncher:[15.5,5],emplauncher:[11.75,2.75]
};
const layout=[{type:'hq',x:6,y:7,l:2},...Object.keys(expected).map((type,i)=>({type,x:2+i,y:4,l:2}))];
const base={buildings:layout,hqProgress:2,defenseHealth:1,defenseDamage:1};
const tolerance=(actual,wanted)=>assert.ok(Math.abs(actual-wanted)<1e-10,`${actual} != ${wanted}`);

test('all seven home, NPC, outpost and player attack ranges share the individual weapon profiles',()=>{
  const modes=[
    ['practice/PvP',createIslandRaid(base,[],{}),null],
    ['NPC',createRaidMission(layout,[],{charted:true,straightBeach:true,tier:2}),raidFieldDistance],
    ['resource outpost',createRaidMission(layout,[],{charted:true,resource:true,straightBeach:true}),raidFieldDistance],
    ['legacy layout format',createRaidMission(layout,[],{}),raidFieldDistance]
  ];
  for(const [type,[outer,inner]] of Object.entries(expected)){
    for(const level of [1,5,50]){
      const home=defenseStatsFor(type,level);
      assert.equal(home.range,outer,type);
      assert.equal(home.minimum??0,inner,type);
    }
    for(const [name,mission,convert] of modes){
      const plot=mission.buildings.find(b=>b.type===type);
      assert.ok(plot?.defense,`${name}: missing ${type}`);
      const scale=convert??(value=>value*mission.practiceTerrain.scale);
      tolerance(raidDefenseRange(plot),scale(outer));
      tolerance(raidDefenseMinimum(plot),scale(inner));
    }
  }
});

test('recorded weapon ranges are read from the saved mission, not recalculated',()=>{
  const mission=createIslandRaid(base,[],{});
  const stored=structuredClone(mission);
  const plot=stored.buildings.find(b=>b.type==='mortar');
  plot.defense[1]=9*stored.practiceTerrain.scale;
  plot.defense[4]=3.1*stored.practiceTerrain.scale;
  const replay=createRaidState(stored,false).buildings.find(b=>b.type==='mortar');
  tolerance(raidDefenseRange(replay),9*stored.practiceTerrain.scale);
  tolerance(raidDefenseMinimum(replay),3.1*stored.practiceTerrain.scale);
});
