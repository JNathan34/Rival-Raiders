const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const harbourSource = fs.readFileSync(path.join(__dirname, '../src/harbour.js'), 'utf8');
const chartSource = fs.readFileSync(path.join(__dirname, '../src/archipelago.js'), 'utf8');
const marker = harbourSource.match(/function drawResourceBoatMarker\(boat\)\{[\s\S]*?(?=\r?\nfunction resourceBoatHit\()/)[0];
const eligibility = chartSource.match(/const minimumBoatLoad=500;[\s\S]*?(?=\r?\nfunction collectIslandCargo\()/)[0];
const refresh = harbourSource.match(/let delivery=null,shownResourceBoat=null;[\s\S]*?(?=\r?\nfunction resourceBoatActor\()/)[0];
const caps={gold:10000,wood:10000,stone:3000,iron:10000};
function eligibilityAt(totals, balances, battleCargo){
  const scope={state:{archipelago:{battleCargo},res:balances},resourceCaps:()=>caps,islandCargo:()=>({totals}),
    islandCharactersMove:()=>false,smoothStep:x=>x,resourceBoatBerth:{x:1,y:1},modelSprite:()=>({}),
    projectModel:()=>[0,0],harbourCraftMotion:()=>({lift:0}),iso:()=>[0,0],buildingVisualScale:1,
    harbourJobMarkerScale:()=>1};
  const boat=vm.runInNewContext(eligibility+'\n'+refresh+'\nrefreshDelivery(0,10000);',scope);
  return [Array.from(boat.keys),Array.from(boat.markerKeys)];
}
function paint(markerKeys) {
  const background=[],rim=[],symbols=[];
  const c={
    save(){},restore(){},translate(){},scale(){},beginPath(){},moveTo(){},lineTo(){},
    quadraticCurveTo(){},closePath(){},
    fill(){background.push(this.fillStyle);},stroke(){rim.push(this.strokeStyle);},
  };
  const draw=vm.runInNewContext(marker+'\ndrawResourceBoatMarker;',{
    c,drawResourceSymbol:(_,key)=>symbols.push(key),
  });
  draw({markerKeys,shift:0,marker:{x:0,y:0,scale:1,width:64}});
  return {background,rim,symbols};
}

test('3000 blocked stone docks the boat but six gold and wood do not show a bubble',()=>{
  const [aboard,shown]=eligibilityAt({gold:6,wood:6,stone:3000},{gold:0,wood:0,stone:3000,iron:0});
  assert.deepEqual(aboard,['gold','wood','stone']);
  assert.deepEqual(shown,[]);
  assert.deepEqual(paint(shown),{background:[],rim:[],symbols:[]});
});
test('only resources with 500 available to collect get a symbol',()=>{
  const cargo={gold:499,wood:501,stone:3000,iron:500};
  const [,shown]=eligibilityAt(cargo,{gold:0,wood:9501,stone:3000,iron:9500});
  assert.deepEqual(shown,['iron']);
  assert.deepEqual(paint(shown),{background:['#fff3ca'],rim:['#694215'],symbols:['iron']});
  assert.deepEqual(eligibilityAt(cargo,{gold:0,wood:9500,stone:2500,iron:9500})[1],['wood','stone','iron']);
});

test('small battle overflow can be collected from the hull without a distracting marker',()=>{
  assert.deepEqual(eligibilityAt({gold:120},{gold:9900},{gold:120}),[['gold'],[]]);
});
test('battle cargo only unloads into available room and is restored if the save fails',()=>{
  const state={res:{gold:985},archipelago:{battleCargo:{gold:120}}};
  let writable=false;
  const collect=chartSource.match(/function collectIslandCargo\(onlySite=null\)\{[\s\S]*?(?=\r?\nfunction collectIslandStock\()/)[0];
  const scope={state,updateArchipelagoProduction(){},save:()=>writable,addResources({gold}){
    const amount=Math.min(1000-state.res.gold,gold);state.res.gold+=amount;return {gold:amount};
  },islandCargo:()=>({sources:[],totals:{gold:state.archipelago.battleCargo.gold},battle:state.archipelago.battleCargo})};
  const unload=vm.runInNewContext(collect+'\ncollectIslandCargo',scope);
  assert.equal(unload(),null);
  assert.equal(state.res.gold,985);
  assert.equal(state.archipelago.battleCargo.gold,120);
  writable=true;
  assert.equal(unload().gold,15);
  assert.equal(state.res.gold,1000);
  assert.equal(state.archipelago.battleCargo.gold,105);
});

test('NPC victory fills storage, puts the remainder aboard, and credits it only once',()=>{
  const state={res:{gold:950},elemental:{stones:{}},archipelago:{outposts:{},defeated:[],camps:{},battleCargo:{gold:20}}};
  const receipt={};
  let writable=false;
  const resolve=chartSource.slice(chartSource.indexOf('function resolveArchipelagoBattle('),
    chartSource.indexOf('function upgradeOutpostBuilding('));
  const scope={state,chartSites:new Map([['camp',{kind:'ai',tier:2}]]),archipelagoSiteVisible:()=>true,
    deepCopy:structuredClone,creditPlayerExperience:()=>5,firstArchipelagoVictoryXp:()=>5,sandboxResources:false,
    archipelagoReward:()=>({gold:2000}),victoryMedals:()=>1,scheduleCampRaid:()=>0,raidPowerStones:()=>null,
    rivalTargets:()=>[],takeoverDeadline:()=>0,save:()=>writable,addResources({gold}){
      const credit=Math.min(1000-state.res.gold,gold);state.res.gold+=credit;return {gold:credit};
    }};
  const battle=vm.runInNewContext(resolve+'\nresolveArchipelagoBattle',scope);
  assert(!battle('camp',true,0,false,null,receipt));
  assert.equal(state.res.gold,950);
  assert.equal(state.archipelago.battleCargo.gold,20);
  writable=true;
  assert(battle('camp',true,0,false,null,receipt));
  assert.equal(state.res.gold,1000);
  assert.equal(receipt.loot.gold,2000);
  assert.equal(receipt.cargo.gold,1950);
  assert.equal(state.archipelago.battleCargo.gold,1970);
  assert(!battle('camp',true,0,false,null,{}));
  assert.equal(state.archipelago.battleCargo.gold,1970);
});
