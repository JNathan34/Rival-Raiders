import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadGame } from './local_game_harness.cjs';
import { validVillage } from '../multiplayer/game-rules.mjs';
import { createIslandRaid, createRaidMission } from '../src/raid-engine.mjs';

const original=JSON.parse(readFileSync(new URL('./fixtures/v11-starter-village.json',import.meta.url),'utf8'));
const html=fileURLToPath(new URL('../dist/frontier-gameplay-v11.html',import.meta.url));

test('Existing Residences keep their position and occupy all four tiles',()=>{
  const game=loadGame(html,{dpr:1,saved:{'frontier-strategy-v11':JSON.stringify(original)}});
  const home=original.buildings.find(b=>b.type==='cottage');
  assert.equal(game.run('types.cottage.size'),2);
  const restored=JSON.parse(game.run('JSON.stringify(state)')).buildings.find(b=>b.id===home.id);
  for(const field of ['x','y','l','storedYield'])assert.equal(restored[field]??0,home[field]??0);
  for (const dx of [0,1]) for(const dy of [0,1]) {
    assert.equal(game.run('at('+(home.x+dx)+','+(home.y+dy)+').id'),home.id);
  }
  assert(game.run("Math.max(...mesh('cottage',1).flatMap(f=>f.p.map(p=>p[0])))")>1);
});

test('The server rejects overlapping 2x2 Residences; raids use the same footprint',()=>{
  const village=structuredClone(original);
  const kind='cottage',mid=20;
  const newHomes=[{id:'b901',type:kind,x:mid,y:mid,l:1},{id:'b902',type:kind,x:mid+1,y:mid,l:1}];
  village.buildings.push(...newHomes);
  assert(!validVillage(village));
  newHomes[1].x=mid+2;
  assert(validVillage(village));
  for(const mission of [createRaidMission(village.buildings,[]), createIslandRaid(village,[])]){
    for(const plot of mission.buildings.filter(b=>b.type===kind)){
      assert.equal(plot.size,2*plot.mag);
      assert.equal(plot.cx,plot.x+plot.mag);
    }
  }
});
