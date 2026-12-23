const assert=require('node:assert/strict');
const path=require('node:path');
const test=require('node:test');
const {loadGame}=require('./local_game_harness.cjs');
const game=path.resolve(__dirname,'../dist/frontier-gameplay-v11.html');
const events=()=>new Promise(resolve=>setImmediate(resolve));

test('the starter chest leaves the centre of Breaker Camp tappable as the chart zooms',()=>{
  const now=1800000000000;
  const g=loadGame(game,{now,width:844,height:390,dpr:1});
  g.warm(320);
  const point=selector=>g.document.querySelector(selector).style.translate.split(' ').map(parseFloat);
  g.ids.get('overviewButton').click();
  for(const deltaY of [0,220,160,-380]){
    if(deltaY)g.ids.get('chartCanvas').dispatchEvent({type:'wheel',deltaY,clientX:422,clientY:195,preventDefault(){}});
    g.frame(g.now()-now+17);
    const [x,y]=point('[data-chart-target="breaker"]'),[cx,cy]=point('[data-chart-chest="rocks-home"]');
    // The invisible part of the chest button is also part of its 44px square.
    assert(Math.abs(x-cx)>22||Math.abs(y-cy)>22,'The chest would intercept the camp tap');
  }
});

// Use the packaged battle controls and hold only the departure save. This
// exercises taps arriving before the first command receives confirmation.
function startBattle(lastStand=false){
  const g=loadGame(game,{now:1800000000000,width:1280,height:800,dpr:1});
  g.warm(320);
  g.run(`{
    const site=chartSites.get('copperwake');
    const mission=createRaidMission([{type:'hq',x:4.5,y:2,l:1}],
      [1,2,3,4].map(berth=>({berth,type:'infantry',count:5,craftLevel:1})),
      {charted:true,rally:true,seed:site.seed,gunboat:{hq:25,level:4,abilityLevels:{}}});
    if(${lastStand}){
      mission.squads=[{berth:1,type:'infantry',count:1,craftLevel:1}];
      mission.buildings.push({id:1,type:'tower',x:5,y:7,cx:6,cy:8,size:2,mag:1,radius:.9,l:2,
        health:10000,maxHealth:10000,defense:[9999,8,4,0,0]});
    }
    window.launches=0;
    BattleView.open(site,mission,{cost:100,start(){
      window.launches++;
      return new Promise((resolve,reject)=>{window.confirmLaunch=resolve;window.cancelLaunch=reject;});
    },finish(result,orders){window.savedOrders=orders;return result;},back(){}});
  }`);
  const surface=g.ids.get('battleCanvas');
  function tap(x,y,drag=0){
    const w=surface.clientWidth,h=surface.clientHeight;
    const zoom=Math.min(w/(lastStand?1040:1240),h/(lastStand?575:630))*1.07;
    const event={button:0,pointerId:1,clientX:w*.51+(x-y)*32*zoom,clientY:h*(lastStand?.43:.40)+(x+y-12)*16*zoom};
    surface.dispatchEvent({...event,type:'pointerdown'});
    surface.dispatchEvent({...event,type:'pointerup',clientX:event.clientX+drag});
  }
  const click=selector=>g.document.querySelector(selector).click();
  async function finish(duringBattle){
    g.run('window.confirmLaunch()');
    await events();
    duringBattle?.();
    click('#battleRetreat');
    await events();
    return JSON.parse(g.run('JSON.stringify(window.savedOrders)'));
  }
  return {g,click,tap,finish};
}

test('rapid flags survive one slow departure, retain their lanes and cannot spend twice',async()=>{
  const {g,click,tap,finish}=startBattle();
  const y=g.run("raidBeachEdge(6,chartSites.get('copperwake').seed)-1");
  tap(6,y,90);
  assert.equal(g.run('window.launches'),0,'a swipe without a move event must not start a raid');
  click('#battleCraft [data-berth="3"]');
  for(const x of [5.8,6,6.2,6.4,6.6])tap(x,y);
  assert.equal(g.run('window.launches'),1);
  const orders=await finish();
  assert.deepEqual(orders.slice(0,-1).map(o=>[o.berth,o.x,o.tick]),[[3,580,0],[1,600,0],[2,620,0],[4,640,0]]);
  assert.equal(orders.at(-1).kind,'retreat');
});

test('after the last landing the hint clears and the ability prompt still works',async()=>{
  const {g,click,tap,finish}=startBattle();
  const y=g.run("raidBeachEdge(6,chartSites.get('copperwake').seed)-1");
  const hint=()=>g.ids.get('battleHint').textContent;
  g.context.performance={now:()=>g.now()-1800000000000};
  for(const x of [5.8,6,6.2,6.4])tap(x,y);
  await finish(()=>{
    assert.match(hint(),/rally/);
    for(let i=0;i<22;i++)g.frame(g.context.performance.now()+200);
    assert(!g.run('BattleView.finished()'));
    assert.equal(hint(),'');
    click('[data-ability="artillery"]');
    assert.match(hint(),/Choose a target/);
    click('[data-ability="artillery"]');
    assert.equal(hint(),'');
  });
});

test('losing the last fighter leaves Finish and the gunboat available without a warning',async()=>{
  const {g,tap,finish}=startBattle(true);
  g.context.performance={now:()=>g.now()-1800000000000};
  tap(6,g.run("raidBeachEdge(6,chartSites.get('copperwake').seed)-1"));
  await finish(()=>{
    for(let i=0;i<35&&g.ids.get('battleRetreatLabel').textContent!=='Finish';i++)
      g.frame(g.context.performance.now()+200);
    assert.equal(g.ids.get('battleRetreatLabel').textContent,'Finish');
    assert.equal(g.ids.get('battleHint').textContent,'');
    assert(!g.document.querySelector('[data-ability="artillery"]').disabled);
  });
});

test('the packaged Flare button sends troops to a ground marker before they attack',async()=>{
  const {g,click,tap,finish}=startBattle();
  const y=g.run("raidBeachEdge(6,chartSites.get('copperwake').seed)-1");
  tap(6,y);
  const orders=await finish(()=>{
    click('[data-ability="flare"]');
    tap(9,8);
  });
  assert.deepEqual(orders.slice(0,-1).map(o=>[o.kind,o.ability,o.x,o.y]),
    [['deploy',undefined,600,Math.round(y*100)],['support','flare',90,80]]);
  g.context.flareOrders=orders.slice(0,-1);
  const result=g.run(`(()=>{
    const site=chartSites.get('copperwake');
    const mission=createRaidMission([{type:'hq',x:4.5,y:2,l:1},{type:'cottage',x:8,y:6,l:1}],
      [{berth:1,type:'infantry',count:5,craftLevel:1}],
      {charted:true,rally:true,seed:site.seed,gunboat:{hq:25,level:4,abilityLevels:{}}});
    let sawMarch=false,sawAttack=false;
    for(let tick=1;tick<180&&!sawAttack;tick++){
      const r=raidAtTick(mission,flareOrders,tick);
      if(!r)continue;
      if(r.troops.some(t=>t.pendingFlare&&!t.reachedFlare)){
        sawMarch=true;
        if(!r.troops.some(t=>t.reachedFlare)&&r.buildings.some(b=>b.health<b.maxHealth))return false;
      }
      if(r.buildings[1].health<r.buildings[1].maxHealth)
        sawAttack=r.troops.some(t=>t.reachedFlare&&t.targetId===1);
    }
    return sawMarch&&sawAttack;
  })()`);
  assert.equal(result,true);
});

test('island recordings validate and draw their own beach without changing the home shore',()=>{
  const g=loadGame(game,{now:1800000000000,width:844,height:390,dpr:1});
  g.warm(320);
  const checks=g.run(`(()=>{
    const site={id:'island',kind:'rival',seed:53,name:'Test island'};
    const mission=createIslandRaid({buildings:[{type:'hq',x:31,y:41,l:1}],hqProgress:1},
      [{berth:1,type:'infantry',count:5,craftLevel:1}]);
    const orders=[{kind:'deploy',berth:1,lane:1,tick:0}];
    const sand=art=>{
      const [x,y]=iso(13.5,61.5),c=art.terrain;
      const [r,g]=c.getContext('2d').getImageData(Math.floor((x-art.left)*c.width/art.width),
        Math.floor((y-art.top)*c.height/art.height),1,1).data;
      return r>200&&g>175;
    };
    const record=()=>activityReplay({site,mission,orders});
    const current=record()&&sand(IslandBattles.replayArt(mission));
    mission.practiceTerrain=homePracticeTerrain(false);
    const historical=!!record()&&!sand(IslandBattles.replayArt(mission));
    mission.practiceTerrain.front.rectangular=true;
    const mismatched=record()===null;
    return {current,historical,mismatched,home:sand(captureHomePracticeArt())};
  })()`);
  assert.deepEqual({...checks},{current:true,historical:true,mismatched:true,home:true});
});

test('raids start at normal speed and artillery can hit the edge of a building without snapping',async()=>{
  const {g,click,tap,finish}=startBattle();
  assert.equal(g.ids.get('battleSpeedLabel').textContent,'1×');
  const price=()=>g.document.querySelector('[data-ability="artillery"] .ability-price');
  assert(!g.document.querySelector('.ability-level'));
  assert(price().querySelector('.fi-icon'));
  assert.equal(price().querySelector('.energy-cost').textContent,'3');
  tap(6,3.5);
  assert(g.ids.get('battleBuildingLabel').hidden);
  assert.equal(g.run('window.launches'),0);
  tap(1,1);
  assert(g.ids.get('battleBuildingLabel').hidden);
  click('[data-ability="artillery"]');
  tap(5.6,3.1);
  tap(5.7,3.2);
  const orders=await finish(()=>{
    assert.equal(price().querySelector('.energy-cost').textContent,'7');
    for(const speed of ['2×','3×','1×']){
      click('#battleSpeed');
      assert.equal(g.ids.get('battleSpeedLabel').textContent,speed);
    }
  });
  assert.deepEqual(orders.slice(0,-1).map(o=>[o.ability,o.x,o.y]),[['artillery',56,31],['artillery',57,32]]);
});

test('an unsuccessful launch drops the queue and later casts keep their tapped ground positions',async()=>{
  const {g,click,tap,finish}=startBattle();
  click('[data-ability="smoke"]');
  tap(4,4);tap(4.1,4.1);
  g.run("window.cancelLaunch(new Error('Connection lost'))");
  await events();
  assert.equal(g.ids.get('battleHint').textContent,'Connection lost');
  assert.equal(g.ids.get('battleEnergy').textContent,'18');
  tap(5.6,3.1);tap(5.7,3.2);
  const orders=await finish();
  assert.equal(g.run('window.launches'),2);
  assert.deepEqual(orders.slice(0,-1).map(o=>[o.ability,o.x,o.y]),[['smoke',56,31],['smoke',57,32]]);
  assert.equal(g.ids.get('battleEnergy').textContent,'13');
});

test('the packaged Flare button locks on a directly tapped building but not nearby ground',async()=>{
  const {g,click,tap,finish}=startBattle();
  const beach=g.run("raidBeachEdge(6,chartSites.get('copperwake').seed)-1");
  tap(6,beach);
  const orders=await finish(()=>{
    click('[data-ability="flare"]');tap(6,3.5);
    tap(6,8);
  });
  const flares=orders.filter(o=>o.kind==='support'&&o.ability==='flare');
  assert.equal(flares.length,2);
  assert.deepEqual([flares[0].target,flares[0].x,flares[0].y],[0,60,35]);
  assert.deepEqual([flares[1].target,flares[1].x,flares[1].y],[undefined,60,80]);
});
