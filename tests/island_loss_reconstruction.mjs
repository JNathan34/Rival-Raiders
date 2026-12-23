import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRaidMission, replayRaidOrders } from '../src/raid-engine.mjs';

const source=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8');
const chart=source('archipelago.js').match(/function snapshotIslandLoss[\s\S]+?(?=function updateArchipelagoProduction)/)[0];
const rules=source('activity-log-rules.js').match(/function normalizeIslandLossSnapshot[\s\S]+/)[0];
const camp={id:'copperwake',name:'Copperwake',kind:'ai',seed:53,tier:8};
const outpost={id:'quarry',name:'Quarry',kind:'resource',resource:'stone',seed:21,tier:12};
const layout=()=>[{type:'hq',x:5,y:3,l:10},{type:'tower',x:5,y:8,l:4},{type:'flamethrower',x:7,y:6,l:5}];
function fixture(first=camp){
  const record={tier:first.tier,owned:true,lastRaidAt:0,nextRaidAt:1000,layout:layout()};
  const state={archipelago:{camps:first===camp?{[camp.id]:record}:{},nextTakeoverAt:1000},activityLog:[]};
  const sandbox=vm.createContext({state,chartSites:new Map([[camp.id,camp],[outpost.id,outpost]]),
    types:{hq:{size:3},tower:{size:1},flamethrower:{size:1}},archipelagoLayout:layout,archipelagoDefenseStrength:()=>({}),
    createRaidMission,replayRaidOrders,protectedIslandCount:0,campDay:86400000,takeoverDeadline:()=>1000,
    campRaidRoll:()=>1,advanceIslandStock:()=>{},campGoldRate:()=>1,advanceOutpost:(s,r)=>{r.layout[1].l=5;}});
  return {state,record,api:vm.runInContext(chart+'\n'+rules+
    '\n;({advanceRivalRaids,islandLossSnapshot,reconstructIslandLoss,normalizeActivityLog})',sandbox)};
}
test('a timed camp loss saves a reproducible reconstruction without changing game state in playback',()=>{
  const {state,record,api}=fixture();
  api.advanceRivalRaids([{kind:'camp',site:camp,record}],1000);
  assert.equal(record.owned,false);
  const entry=state.activityLog[0];
  assert.equal(entry.outcome,'lost');
  assert.equal(entry.replay,undefined);
  assert.equal(entry.reconstruction.tier,8);
  const saved=JSON.stringify(state);
  const first=api.reconstructIslandLoss(entry);
  assert(first);
  assert(replayRaidOrders(first.mission,first.orders).won);
  assert.deepEqual(first,api.reconstructIslandLoss(entry));
  assert.equal(JSON.stringify(state),saved);
  const {reconstruction,...old}=entry;
  assert(api.islandLossSnapshot(old),'the retained exact loss timestamp allows a labelled approximation');
  record.lastRaidAt++;
  assert.equal(api.islandLossSnapshot(old),null);
});
test('a timed outpost loss snapshots the grown edited buildings before ownership is dropped',()=>{
  const {state,record,api}=fixture(outpost);
  record.layout[1].x=6;
  api.advanceRivalRaids([{kind:'outpost',site:outpost,record}],1000);
  const entry=state.activityLog[0],replay=api.reconstructIslandLoss(entry);
  record.layout[1].x=8;
  assert.equal(entry.reconstruction.layout[1][1],6);
  assert.equal(entry.reconstruction.layout[1][3],5);
  assert.equal(replay.mission.buildings[1].x,6);
  assert(replayRaidOrders(replay.mission,replay.orders).won);
});
