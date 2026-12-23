#!/usr/bin/env node
/* Functional review of the packaged, unmodified HTML with real game UI code.
 * DOM-lite verifies controls, markup, focus algorithms and state transitions.
 * Canvas images and static markup exports are not browser/CSS screenshots. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {loadGame}=require('./local_game_harness.cjs');
const root=path.resolve(__dirname,'..'),file=path.resolve(process.argv[2]||path.join(root,'dist/frontier-gameplay-v11.html'));
const html=fs.readFileSync(file,'utf8'),css=html.match(/<style>([\s\S]*?)<\/style>/)?.[1]||'',NOW=1800000000000;
const output=path.join(root,'tests/ui-snapshots');fs.mkdirSync(output,{recursive:true});
const existingVillage={'frontier-strategy-v11':JSON.stringify(require('./fixtures/v11-starter-village.json'))};
const results=[];let g=loadGame(file,{now:NOW,width:1280,height:800,dpr:1,saved:existingVillage});
const json=(s,game=g)=>JSON.parse(game.run('JSON.stringify('+s+')'));
const q=(s,game=g)=>{const e=game.document.querySelector(s);assert(e,'Missing DOM control '+s);return e};
const click=(s,game=g)=>q(s,game).click();
function test(name,fn){try{const detail=fn();results.push({name,ok:true,detail});console.log('PASS',name)}catch(e){results.push({name,ok:false,error:e.stack});console.error('FAIL',name,e.message)}}
function settle(frames=1,game=g){for(let i=0;i<frames;i++)game.frame(game.now()-NOW+17)}
function reset(){g.run("UI.closeModal();UI.hideSelection();resourceFlights.length=0;editSession=null;state=deepCopy(__uiBaseline);state.lastTick=Date.now();for(const b of state.buildings)b.lastProducedAt=Date.now();activeB=activeNode=null;cancelPlacement(false);syncLookups();markWorld();centerCamera();UI.updateHUD();UI.updatePlacement();UI.updateEditToolbar()")}
function assertFocus(expected){
  // A DOM node links to the whole document, including embedded art. Only
  // print the controls involved if a focus assertion fails.
  const name=node=>node?.id||node?.dataset?.uiAction||node?.tagName;
  assert(g.document.activeElement===expected,'Focus on '+name(g.document.activeElement)+', expected '+name(expected));
}
function displayedBalance(key){return Number(q('#'+key).textContent.replace(/,/g,''));}
function confirm(){const buttons=g.ids.get('dialogFooter').querySelectorAll('[data-modal-index]');assert(buttons.length>=2,'Missing confirmation controls');buttons.at(-1).click()}
function freeTile(type='tower',ignore='null'){return json(`(()=>{for(let y=24;y<40;y++)for(let x=24;x<40;x++)if(canPlace('${type}',x,y,${ignore})&&(!${ignore}||x!==${ignore}.x||y!==${ignore}.y))return[x,y];return null})()`)}
function snapshot(name,game=g){const img=game.composite().toDataURL('image/png');let body=game.serializeBody().replace(/<canvas\b[^>]*>[\s\S]*?<\/canvas>/g,'');body=body.replace('<body','<body data-static-ui-proof="true"');body=body.replace(/(<body[^>]*>)/,'$1<img alt="Native Canvas world at capture time" src="'+img+'" style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none">');const note='<!-- Static export of actual live UI DOM + actual CSS and native Canvas world. No browser screenshot was available. -->';fs.writeFileSync(path.join(output,name+'.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Frontier Islands UI markup proof · '+name+'</title><style>'+css+'</style></head>'+note+body+'</html>')}

test('a fresh village opens with its completed starter buildings and no tutorial',()=>{
  const fresh=loadGame(file,{now:NOW,dpr:1});
  assert.deepEqual(json('state.buildings.map(b=>b.type).sort()',fresh),['cottage','hq','lumber','tower']);
  assert(fresh.run('state.buildings.every(b=>b.l===1&&!b.buildEndsAt&&canPlace(b.type,b.x,b.y,b))'));
  assert.deepEqual(json('[state.res.gold,state.res.wood,builderInfo().used,archipelagoRadarLevel(),resourceCaps().gold]',fresh),[650,500,0,0,10000]);
  assert.equal(fresh.run('state.res.gems'),10);
  assert.deepEqual(json('state.landingCraft',fresh),[{berth:1,l:1,squad:{type:'infantry',count:5,paid:0}}]);
  assert.equal(q('#gems',fresh).textContent,'10');
  assert.equal(fresh.run('types.hq.name'),'Headquarters');
  assert.equal(fresh.document.querySelector('#watchtowerTutorial'),null);
  const reopened=loadGame(file,{now:NOW+13000,dpr:1,saved:Object.fromEntries(fresh.storage)});
  assert.deepEqual(json('state.buildings.map(b=>b.type)',reopened),json('state.buildings.map(b=>b.type)',fresh));
  assert.equal(reopened.run('state.playerXp'),0);
  assert.deepEqual(json('state.landingCraft',reopened),[{berth:1,l:1,squad:{type:'infantry',count:5,paid:0}}]);
  reopened.warm(320);
  click('#overviewButton',reopened);
  assert.match(q('#chartRadar',reopened).textContent,/Build a Radar in Support/);
  assert.deepEqual(reopened.document.querySelectorAll('.chart-pin[data-chart-target]:not([data-kind="fog"])').map(pin=>pin.dataset.chartTarget),
    ['home','copperwake','breaker','driftwood']);
  for(const key of ['stone','iron','wheat'])assert(q('#'+key+'Card',reopened).hidden);
  assert.equal(q('[data-radar-region="north"]',reopened).textContent,'Radar level 1 required');
  assert(!reopened.document.querySelector('[data-chart-target="north"]'));
  click('#centreButton',reopened);
  click('#buildButton',reopened);
  assert.equal(q('[data-category="economy"]',reopened).getAttribute('aria-pressed'),'true');
  for(const type of ['cottage','lumber']){
    assert(!reopened.document.querySelector('[data-build="'+type+'"]'),type);
  }
  assert(!reopened.document.querySelector('[data-build="quarry"]'));
  assert.match(q('[data-build="goldstorage"]',reopened).textContent,/Requires HQ level 3/);
  assert(!q('[data-build="farm"]',reopened).classList.contains('is-unavailable'));
  reopened.run("state.level=getBuilding('b3').l=2;UI.updateHUD()");
  const residence=q('[data-build="cottage"]',reopened);
  assert(!residence.disabled&&!residence.classList.contains('is-unavailable'));
  click('[data-category="army"]',reopened);
  assert(!q('[data-build="radar"]',reopened).disabled);
});

test('early boulders allow paid clearing while explaining that stone is locked',()=>{
  const game=loadGame(file,{now:NOW,dpr:1,saved:existingVillage});
  game.warm(320);
  const button='#spotActions [data-ui-action="clearTree"]';
  game.run("state.level=getBuilding('b3').l=1;state.res.gold=650;state.res.stone=0;globalThis.__checkedRock=[...nodeMap.values()].find(n=>n.type==='rock'&&obstacleById(n.id));UI.selectObstacle(__checkedRock)");
  assert.match(q('#spotLabel small',game).textContent,/650 gold to remove.*No stone until HQ level 6/);
  assert(!q(button,game).disabled);
  click(button,game);
  assert.deepEqual(json('[state.res.gold,state.res.stone,clearedLookup.has(__checkedRock.id)]',game),[0,0,true]);
  game.run("state.level=getBuilding('b3').l=6;state.res.gold=650;globalThis.__checkedRock=[...nodeMap.values()].find(n=>n.type==='rock'&&obstacleById(n.id));UI.selectObstacle(__checkedRock)");
  const payout=game.run('obstacleInfo(__checkedRock).reward.stone');
  assert(payout>0);
  assert.match(q('#spotLabel small',game).textContent,/650 gold to remove.*\+\d+ stone/);
  click(button,game);
  assert.deepEqual(json('[state.res.gold,state.res.stone,clearedLookup.has(__checkedRock.id)]',game),[0,payout,true]);
  const colors=json("organicCobble({'30,30':'cobble'},new Set(['30,30'])).beds.map(({color})=>color)",game);
  for(const color of colors){
    const channels=color.slice(1).match(/../g).map(channel=>parseInt(channel,16));
    assert(Math.min(...channels)>=215&&Math.max(...channels)-Math.min(...channels)<=6,color);
  }

});

test('a saved level 9 Radar renders and loads with the highest authored model',()=>{
  const village=structuredClone(require('./fixtures/v11-starter-village.json'));
  village.level=village.buildings.find(b=>b.type==='hq').l=9;
  village.buildings.push({id:'b24',type:'radar',x:22,y:42,l:9});
  const game=loadGame(file,{now:NOW,dpr:1,saved:{'frontier-strategy-v11':JSON.stringify(village)}});
  game.warm(320);
  assert(game.run('worldReady&&archipelagoRadarLevel()===9'));
  assert(game.run("art('radar',9).startsWith('data:image/png')"));
});

test('packaged desktop HTML warms and binds every HUD control to actual SVG icons',()=>{const warm=g.warm(320);g.run('__uiBaseline=deepCopy(state)');assert(g.run('worldReady'));assert(g.ids.get('loading').hidden);for(const id of ['gold','wood','stone','gems','buildButton','settingsButton','objectivesButton','overviewButton','centreButton'])assert(g.ids.has(id),id);assert.equal(g.ids.get('gold').textContent,'6,584');assert.equal(g.document.querySelectorAll('[data-icon]').length,0);for(const id of ['buildButton','overviewButton','centreButton'])assert(g.ids.get(id).querySelector('svg'),id);assert(!g.ids.get('expandButton'));assert(!g.ids.get('territoryPill'));snapshot('desktop-hud');return warm});

test('the village unlocks Clans only after the Headquarters upgrade has finished',()=>{
  reset();
  const clan=q('#clansButton');
  assert(!clan.hidden&&clan.dataset.locked==='true');
  assert(!q('#gemsCard').querySelector('.resource-track'));
  g.run("state.level=getBuilding('b3').l=5;Object.assign(getBuilding('b3'),{upgradeTo:6,buildEndsAt:Date.now()+5000});UI.updateHUD()");
  assert(!clan.hidden&&clan.dataset.locked==='true');
  g.tick(5000);
  assert.equal(g.run('headquartersProgress()'),6);
  assert(!clan.hidden&&clan.dataset.locked==='false');
  reset();
});

test('the first mobile tap requests fullscreen during loading and each return can try again',()=>{
  const phone=loadGame(file,{now:NOW,width:390,height:844,dpr:1,touch:true,saved:existingVillage});
  assert(!phone.ids.has('fullscreenButton')&&!g.ids.has('fullscreenButton'));
  assert(phone.run('gameViewport.sideways'));
  assert(phone.run("document.documentElement.classList.contains('sideways-game')"));
  assert(!g.run("document.documentElement.classList.contains('sideways-game')"));
  assert(!phone.run('worldReady'));
  assert(!phone.ids.get('loading').hidden);
  phone.run(`
    const fullscreenRequests=[];
    window.screen={orientation:{lock(mode){fullscreenRequests.push(mode);return Promise.resolve()}}};
    document.fullscreenEnabled=true;
    navigator.userActivation={isActive:false};
    document.documentElement.requestFullscreen=({navigationUI})=>{
      fullscreenRequests.push(navigationUI);
      throw new Error('Fullscreen denied');
    };
    document.dispatchEvent({type:'pointerup',isTrusted:true,pointerType:'touch'});
    navigator.userActivation.isActive=true;
    document.dispatchEvent({type:'pointerup',isTrusted:false,pointerType:'touch'});
    document.dispatchEvent({type:'pointerup',isTrusted:true,pointerType:'mouse'});
  `);
  assert.deepEqual(json('fullscreenRequests',phone),[]);
  phone.run(`
    document.dispatchEvent({type:'pointerup',isTrusted:true,pointerType:'touch'});
    document.dispatchEvent({type:'touchend',isTrusted:true});
    document.dispatchEvent({type:'click',isTrusted:true,pointerType:'touch'});
  `);
  assert.deepEqual(json('fullscreenRequests',phone),['hide']);
  assert(phone.run('gameViewport.sideways'));
  phone.run(`
    document.hidden=true;
    document.dispatchEvent({type:'visibilitychange'});
    document.hidden=false;
    document.dispatchEvent({type:'visibilitychange'});
    document.documentElement.requestFullscreen=({navigationUI})=>{
      fullscreenRequests.push(navigationUI);
      document.fullscreenElement=document.documentElement;
      innerWidth=844;innerHeight=390;
      document.dispatchEvent({type:'fullscreenchange'});
      return Promise.resolve();
    };
    document.dispatchEvent({type:'click',isTrusted:true});
  `);
  assert.deepEqual(json('fullscreenRequests',phone),['hide','hide','landscape']);
  assert(!phone.run('gameViewport.sideways'));
  assert(!phone.run("document.documentElement.classList.contains('sideways-game')"));
  phone.warm(320);
  assert(phone.ids.get('loading').hidden);
  assert.deepEqual(json('fullscreenRequests',phone),['hide','hide','landscape']);
});

test('landing craft construction, info, upgrade and crew have distinct actions',()=>{
  reset();
  const wood=g.run('state.res.wood'),length=g.run('state.buildings.length');
  click('#buildButton');
  click('[data-category="army"]');
  const card=q('[data-build="landingCraft"]');
  assert(card.textContent.includes('Berths 0 / 2'));
  assert(card.textContent.includes('2m'));
  settle(6);
  assert(card.querySelector('img').src.startsWith('data:image/png'));
  card.click();
  assert.equal(g.run('state.res.wood'),wood);
  assert(q('[data-ui-action="instantCraft"]'));
  click('[data-ui-action="buildCraft"]');
  assert.equal(g.run('state.res.wood'),wood-550);
  assert.equal(g.run('state.buildings.length'),length);
  assert(!g.run('UI.isModalOpen()'));
  assert.equal(g.run('selection'),null);
  assert(q('#placementBar').hidden);
  assert.equal(g.run('builderInfo().used'),1);
  assert(g.run('landingCraftAt(1).buildEndsAt>Date.now()'));
  g.run('UI.selectLandingCraft(1)');
  assert(!g.run('UI.isModalOpen()'));
  assert.deepEqual(q('#spotActions').querySelectorAll('button').map(control=>control.dataset.uiAction),['finishLandingCraft','cancelJob']);
  click('#spotActions [data-ui-action="finishLandingCraft"]');
  assert.equal(q('#paneltitle').textContent,'Finish Landing Craft now?');
  assert(q('#panelbody').textContent.includes('Time remaining'));
  click('#close');
  g.tick(g.run('landingCraftSeconds*1000'));
  const actions=Array.from(q('#spotActions').querySelectorAll('button'),button=>button.dataset.uiAction);
  assert.deepEqual(actions,['craftInfo','craftUpgradePreview','craftCrew']);
  const crewButton='#spotActions [data-ui-action="craftCrew"]';
  assert.equal(q(crewButton).getAttribute('aria-label'),'Change Troops');
  assert(q(crewButton+' .fi-addTroops'));
  click('#spotActions [data-ui-action="craftInfo"]');
  assert(q('.vessel-info-panel .building-stage img'));
  assert.equal(q('.vessel-info-panel .building-preview-label').textContent,'Level 1');
  assert.equal(q('.vessel-info-panel .building-stats tbody').textContent.trim(),'Troop capacity5 / 5');
  assert.match(q('.vessel-info-panel .building-description').textContent,/ferries one squad.*add deck space/);
  click('#close');
  click('#spotActions [data-ui-action="craftUpgradePreview"]');
  assert.equal(q('#paneltitle').textContent,'Upgrade Landing Craft to Level 2');
  assert.equal(q('.craft-upgrade-layout img').src,g.run("art('landingCraft',2)"));
  assert(q('#panelbody').textContent.includes('Troop capacity'));
  assert(!q('#panelbody').querySelector('[data-ui-action="craftCrew"]'));
  assert(!q('#panelbody').querySelector('.troop-choice'));
  click('#close');
  click('#spotActions [data-ui-action="craftCrew"]');
  assert(!q('#panelbody').querySelector('[data-ui-action="craftUpgradePreview"]'));
  assert(!q('#panelbody').querySelector('[data-ui-action="upgradeCraft"]'));
  assert.equal(q('#paneltitle').textContent,'Choose Troops');
  assert(q('#dialogIcon').hidden);
  assert.deepEqual([...g.document.querySelectorAll('.troop-choice strong')].map(n=>n.textContent),
    ['Rifleman','Minigunner','Rocketeer','Grenadier','Brute','Medic','Sniper']);
  assert(!q('#panelbody').querySelector('.troop-manifest'));
  assert.deepEqual(json('state.landingCraft'),[{berth:1,l:1,squad:{type:'infantry',count:5,paid:0}}]);
  assert.equal(g.document.querySelectorAll('.troop-choice-portrait.troop-character-art').length,7);
  assert.equal(q('[data-ui-action="loadSquad"][data-ui-arg="grenadier"] img').src,g.run("troopArtwork.Grenadier.icons"));
  const loadType=type=>q('[data-ui-action="loadSquad"][data-ui-arg="'+type+'"]');
  assert.equal(loadType('infantry').value,'5');
  assert.equal(loadType('gunner').value,'1');
  assert.equal(loadType('rocketeer').value,'2');
  assert(loadType('nyx').disabled);
  assert(loadType('nyx').textContent.includes('Headquarters level '+g.run('headquartersTier(21)')));
  click('[data-ui-action="troopInfo"][data-ui-arg="gunner"]');
  assert.equal(q('#paneltitle').textContent,'Minigunner');
  assert.equal(q('.troop-detail-art').src,g.run("troopArtwork.Minigunner.previews"));
  const stats=Object.fromEntries(q('.troop-detail').querySelectorAll('tr').map(row=>
    [row.querySelector('th').textContent.trim(),row.querySelector('td').textContent.trim()]));
  assert.deepEqual(stats,{
    Health:'1,000','Unit size':'4 spaces',
    'Movement speed':'Moderate',Range:'Short','Damage / sec':'26'
  });
  click('[data-ui-action="troopPicker"]');
  assert.equal(q('#paneltitle').textContent,'Choose Troops');
  assert(!q('#panelbody').querySelector('.troop-manifest'));
  assert(!q('#panelbody').querySelector('[data-ui-action="unloadSquad"]'));
  assert(loadType('infantry').disabled);
  assert(loadType('infantry').textContent.includes('Already loaded'));
  g.run("state.level=getBuilding('b3').l=2;state.res.gold=0;UI.updateHUD()");
  assert(loadType('gunner').textContent.includes('Change troops'));
  assert(loadType('gunner').textContent.includes('Free'));
  loadType('gunner').click();
  assert(!g.run('UI.isModalOpen()'));
  assert.deepEqual(json('landingCraftAt(1).squad'),{type:'gunner',count:1,paid:0});
  assert.equal(g.run('state.res.gold'),0);
  assert.equal(g.run('state.troops'),0);
});

test('landing craft recover their chosen troops automatically with no gold',()=>{
  reset();
  g.run(`state.level=getBuilding('b3').l=4;state.res.gold=0;
    state.landingCraft=[
      {berth:1,l:1,squad:{type:'gunner',count:1,paid:0}},
      {berth:2,l:1,squad:{type:'infantry',count:5,paid:0}},
      {berth:3,l:1}
    ];
    removeRaidCasualties(state.landingCraft,{1:1,2:2});
    advanceSimulation();UI.updateHUD()`);
  assert.deepEqual(json('state.landingCraft'),[
    {berth:1,l:1,squad:{type:'gunner',count:1,paid:0}},
    {berth:2,l:1,squad:{type:'infantry',count:5,paid:0}},
    {berth:3,l:1,squad:{type:'infantry',count:5,paid:0}}
  ]);
  assert.equal(g.run('state.res.gold'),0);
  assert(!g.document.querySelector('#reinforceHome, #reinforceMap'));
});

test('Creative places buildings, upgrades and launches landing craft without an order dialog',()=>{
  reset();
  g.run('sandboxResources=true;UI.updateHUD()');
  try{
    const wallet=json('state.res'),count=g.run('state.buildings.length');
    click('#buildButton');
    assert(q('[data-build="farm"]').textContent.includes('Instant'));
    click('[data-build="farm"]');
    assert(!g.document.querySelector('#placementBar [data-ui-action="confirm"]'));
    assert(!g.document.querySelector('#placementBar [data-ui-action="instantPlacement"]'));
    g.run("const hq=getBuilding('b3');");
    g.clickGrid(g.run('hq.x'),g.run('hq.y'));
    assert.equal(g.run('state.buildings.length'),count);
    assert.equal(g.run('selection'),'farm');
    const plot=freeTile('farm');assert(plot);
    g.clickGrid(...plot);
    assert.equal(g.run('selection'),null);
    assert.deepEqual(json('state.buildings.at(-1).type'),'farm');
    assert.equal(g.run('state.buildings.at(-1).buildEndsAt'),undefined);
    click('[data-ui-action="buildingUpgrade"]');
    assert(!g.run('UI.isModalOpen()'));
    assert.equal(g.run('state.buildings.at(-1).l'),2);
    assert.equal(g.run('state.buildings.at(-1).buildEndsAt'),undefined);
    click('#buildButton');
    click('[data-category="army"]');
    click('[data-build="landingCraft"]');
    assert(!g.run('UI.isModalOpen()'));
    assert.deepEqual(json('state.landingCraft'),[{berth:1,l:1,squad:{type:'infantry',count:5,paid:0}}]);
    assert.equal(g.run('builderInfo().used'),0);
    assert.deepEqual(json('state.res'),wallet);
  }finally{g.run('sandboxResources=false;');reset();}
});

test('timed vessel upgrades return to the harbour and open the finish dialog from the stopwatch',()=>{
  for(const [berth,name] of [[1,'Landing Craft'],['gunboat','Gunboat']]){
    reset();
    g.run("state.level=getBuilding('b3').l=2;state.res.wood=10000;state.landingCraft=[{berth:1,l:1}];state.gunboat={l:1};UI.selectLandingCraft("+JSON.stringify(berth)+")");
    const gems=g.run('state.res.gems');
    const preview=q('#spotActions [data-ui-action="craftUpgradePreview"]');
    preview.focus();
    preview.click();
    assert.equal(q('#paneltitle').textContent,'Upgrade '+name+' to Level 2');
    click('[data-ui-action="upgradeCraft"]');
    const job='vesselAt('+JSON.stringify(berth)+')';
    assert(g.run(job+'.buildEndsAt>Date.now()'));
    assert.equal(g.run(job+'.upgradeTo'),2);
    assert.equal(g.run('builderInfo().used'),1);
    assert.equal(g.run('state.res.gems'),gems);
    assert(!g.run('UI.isModalOpen()'));
    const timer=q('#spotActions [data-ui-action="finishLandingCraft"]');
    assertFocus(timer);
    assert.equal(timer.getAttribute('aria-label'),'Time remaining');
    assert(timer.querySelector('.fi-clock'));
    timer.click();
    assert.equal(q('#paneltitle').textContent,'Finish '+name+' now?');
    assert.match(q('.job-dialog').textContent,/Time remaining/);
    click('#dialogFooter [data-modal-index="0"]');
    assert(!g.run('UI.isModalOpen()'));
    assert(g.run(job+'.buildEndsAt>Date.now()'));
  }
});

test('Gunboat upgrade previews show the next hull at a refit milestone',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=25;state.gunboat.l=15;UI.selectLandingCraft('gunboat')");
  click('#spotActions [data-ui-action="craftUpgradePreview"]');
  assert.equal(q('#paneltitle').textContent,'Upgrade Gunboat to Level 16');
  const image=q('.craft-construction img');
  assert.equal(image.getAttribute('alt'),'Gunboat level 16');
  assert.equal(image.src,g.run("art('harbourBoat',gunboatModelTier(16))"));
  assert.notEqual(image.src,g.run("art('harbourBoat',gunboatModelTier(15))"));
});

test('Gunboat shows the supplied ability art, level effects and research requirements',()=>{
  reset();
  g.run("getBuilding('b3').l=state.level=4; state.res.gold=14000; UI.selectLandingCraft('gunboat')");
  click('#spotActions [data-ui-action="craftInfo"]');
  assert.equal(g.document.querySelectorAll('.gunboat-ability-grid button').length,7);
  assert.equal(q('.vessel-info-panel .building-stats tbody').textContent.trim(),'Starting energy12');
  assert.equal(q('.vessel-info-panel .building-stats .fi-raidEnergy use').getAttribute('href'),'#material-icon-raidEnergy');
  assert.equal(q('.battle-energy .fi-raidEnergy use').getAttribute('href'),'#material-icon-raidEnergy');
  assert.match(q('.vessel-info-panel .building-description').textContent,/flares.*Headquarters.*3 energy/);
  const menu=q('#vesselAbilityMenu');
  assert.equal(menu.hasAttribute('open'),false);
  menu.open=true;
  const flare=q('[data-ui-action="gunboatAbility"][data-ui-arg="flare"]');
  assert.match(flare.querySelector('img').src,/^data:image\/webp/);
  assert.match(q('[data-ui-action="gunboatAbility"][data-ui-arg="artillery"] img').src,/^data:image\/webp/);
  flare.click();
  assert.match(q('.gunboat-detail').textContent,/Level 16 sLevel 28 s/);
  assert.equal(g.document.querySelectorAll('.gunboat-level-table tbody tr').length,7);
  assert(!g.document.querySelector('[data-ui-action="researchGunboatAbility"]'));
  click('[data-ui-action="barracksAbility"][data-ui-arg="flare"]');
  click('[data-ui-action="researchGunboatAbility"]');
  assert.match(q('#panelbody .job-head').textContent,/Researching level 2/);
  click('#close');
  click('#spotActions [data-ui-action="craftInfo"]');
  const shock=q('[data-ui-action="gunboatAbility"][data-ui-arg="shock"]');
  assert(shock.classList.contains('locked'));
  assert.equal(shock.querySelector('small').textContent.trim(),'Unlocks at HQ 7');
  click('[data-ui-action="gunboatAbility"][data-ui-arg="shock"]');
  assert.match(q('#panelbody').textContent,/Requires Headquarters level 7/);
  assert.match(q('.gunboat-detail').textContent,/Level 1 preview/);
  assert(!g.document.querySelector('[data-ui-action="researchGunboatAbility"]'));
  click('#close');
  assert(!g.document.querySelector('#spotActions [data-ui-action="craftUpgradePreview"]'));
  g.run('advanceSimulation(state.gunboat.abilityResearch.endsAt);UI.updateHUD()');
  click('#spotActions [data-ui-action="craftUpgradePreview"]');
  assert.equal(q('.craft-upgrade-layout .building-stats .fi-raidEnergy use').getAttribute('href'),'#material-icon-raidEnergy');
  click('#close');
});

test('Barracks front arrow tracks construction independently from the research prompt',()=>{
  reset();
  g.run("getBuilding('b3').l=state.level=6; getBuilding('b7').l=1");
  const markers=(gold,wood)=>json(`(()=>{
    Object.assign(state.res,{gold:${gold},wood:${wood}});
    UI.updateHUD();
    const b=getBuilding('b7'),paint=paintUpgradeSign;
    let sign=null;
    try{
      paintUpgradeSign=(x,y,status)=>{sign=status;return paint(x,y,status);};
      drawUpgradeSign(b,builderInfo().free);
    }finally{paintUpgradeSign=paint;}
    return [sign,UI.barracksUpgradeLabel(b.id)??null];
  })()`);
  assert.deepEqual(markers(0,0),['unaffordable',null]);
  assert.deepEqual(markers(1000,1000),['ready',null]);
  assert.deepEqual(markers(5300,1000),['ready','Upgrade']);
  g.run("UI.selectBuilding(getBuilding('b7'))");
  assert.equal(q('#spotActions [data-ui-action="barracks"]').dataset.uiArg,'defenses');
  g.run('UI.hideSelection();activeB=null');
  assert.deepEqual(markers(9500,0),['unaffordable','Upgrade']);
  assert.deepEqual(markers(1000,0),['unaffordable',null]);
  reset();
});

test('Barracks prompts for affordable abilities and switches to troops when eligible',()=>{
  reset();
  g.run(`getBuilding('b3').l=state.level=6;getBuilding('b7').l=1;state.res.gold=27410;
    state.troopLevels={infantry:2,gunner:2,rocketeer:2};UI.updateHUD()`);
  assert(g.run("gunboatResearchInfo('artillery').allowed"));
  assert(g.run('UI.barracksUpgradeReady("b7")'));
  g.run("UI.selectBuilding(getBuilding('b7'))");
  assert.equal(q('#spotActions [data-ui-action="barracks"]').dataset.uiArg,'abilities');
  assert.equal(g.run("troopResearchInfo('infantry').reason"),'Requires Barracks level 2');
  g.run("getBuilding('b7').l=2;state.res.gold=19499;UI.updateHUD()");
  assert(g.run('UI.barracksUpgradeReady("b7")'));
  assert(!g.run("troopResearchInfo('infantry').allowed"));
  g.run("state.res.gold++;UI.updateHUD();UI.selectBuilding(getBuilding('b7'))");
  assert(g.run('UI.barracksUpgradeReady("b7")'));
  click('#spotActions [data-ui-action="barracks"]');
  click('.barracks-card-main[data-ui-arg="infantry"]');
  assert(!q('[data-ui-action="researchTroop"]').disabled);
  click('#close');
});

test('Barracks opens a troop and ability roster and shares one research queue',()=>{
  reset();
  g.run("getBuilding('b3').l=state.level=4;state.res.gold=26000;state.landingCraft=[{berth:1,l:1}];UI.selectBuilding(getBuilding('b7'))");
  assert.deepEqual(g.document.querySelectorAll('#spotActions .spot-button').map(button=>button.dataset.uiAction),
    ['buildingInfo','buildingUpgrade','barracks']);
  assert(q('#spotActions [data-ui-action="barracks"] .fi-barracksResearch'));
  g.run('UI.updateHUD()');
  assert(g.run('UI.barracksUpgradeReady("b7")'));
  click('#spotActions [data-ui-action="barracks"]');
  assert.equal(q('#paneltitle').textContent,'Barracks');
  assert(q('#dialogIcon').hidden);
  assert.doesNotMatch(q('#panelbody').textContent,/Train guard/i);
  assert.match(q('.barracks-card-main[data-ui-action="barracksTroop"][data-ui-arg="infantry"]').textContent,/Level 1/);
  click('.barracks-card-info[data-ui-action="barracksTroop"][data-ui-arg="infantry"]');
  assert.equal(q('#paneltitle').textContent,'Rifleman');
  assert.doesNotMatch(q('#panelbody .building-stats').textContent,/154/);
  assert(!g.document.querySelector('[data-ui-action="researchTroop"]'));
  assert(!g.document.querySelector('#barracksTraining'));
  assert.doesNotMatch(q('#panelbody').textContent,/Train in landing craft|Training cost/);
  click('.barracks-detail-nav [data-ui-action="barracksTroop"][value="upgrade"]');
  assert.equal(q('#paneltitle').textContent,'Upgrade Rifleman to Level 2');
  assert.match(q('#panelbody .building-stats').textContent,/140.*154/);
  assert.match(q('#panelbody .work-price').textContent,/9,500.*2h.*14 XP/s);
  click('[data-ui-action="researchTroop"]');
  assert.match(q('#panelbody .job-head').textContent,/Researching level 2/);
  assert.match(q('#spotLabel').textContent,/Researching 2h/);
  assert(!g.document.querySelector('#spotActions [data-ui-action="buildingUpgrade"]'));
  assert.equal(q('#spotLabel .spot-research-icon').src,g.run('troopArtwork.Rifleman.icons'));
  assert.equal(q('#spotLabel .spot-research-icon').getAttribute('alt'),'Rifleman');
  assert(!g.run('UI.barracksUpgradeReady("b7")'));
  click('#panelbody [data-ui-action="barracks"][data-ui-arg="troops"]');
  assert.match(q('#panelbody .job-head').textContent,/Rifleman · Level 2/);
  click('#panelbody [data-ui-action="barracks"][data-ui-arg="abilities"]');
  click('[data-ui-action="barracksAbility"][data-ui-arg="artillery"]');
  assert(q('[data-ui-action="researchGunboatAbility"]').disabled);
  g.run("advanceSimulation(state.troopResearch.endsAt);UI.updateHUD()");
  assert(!g.document.querySelector('#spotLabel .spot-research-icon'));
  assert(q('#spotActions [data-ui-action="buildingUpgrade"]'));
  assert(!q('[data-ui-action="researchGunboatAbility"]').disabled);
  click('[data-ui-action="researchGunboatAbility"]');
  assert.equal(q('#spotLabel .spot-research-icon').src,g.run('gunboatArtwork.artillery'));
  g.run('advanceSimulation(state.gunboat.abilityResearch.endsAt);UI.updateHUD()');
  click('#panelbody [data-ui-action="barracks"][data-ui-arg="abilities"]');
  click('#panelbody [data-ui-action="barracks"][data-ui-arg="defenses"]');
  assert.deepEqual(g.document.querySelectorAll('.barracks-card-main[data-ui-action="barracksDefense"]').map(button=>button.dataset.uiArg),
    ['wall','landmine','antitankmine','empmine']);
  for(const type of ['landmine','antitankmine','empmine']){
    const card=`.barracks-card-main[data-ui-action="barracksDefense"][data-ui-arg="${type}"]`;
    const artwork=g.run(`mineArtwork.${type}`);
    assert.equal(q(card+' img').src,artwork);
    click(card);
    assert.equal(q('.barracks-detail-art img').src,artwork);
    click('.barracks-detail-nav [data-ui-action="barracks"][data-ui-arg="defenses"]');
  }
  click('[data-ui-action="barracksDefense"][data-ui-arg="wall"]');
  assert.equal(q('#paneltitle').textContent,'Upgrade Wall to Level 2');
  assert.equal(q('.barracks-detail-art img').src,g.run('wallArtwork[1]'));
  assert.equal(q('.barracks-detail-art strong').textContent,'Level 2');
  click('[data-ui-action="researchDefense"]');
  assert.equal(g.run('state.defenseResearch.type'),'wall');
  assert.equal(q('#spotLabel .spot-research-icon').src,g.run('wallArtwork[1]'));
  assert.equal(g.run('builderInfo().used'),0);
  g.run('advanceSimulation(state.defenseResearch.endsAt);UI.updateHUD()');
  assert(g.run("state.buildings.filter(b=>b.type==='wall').every(b=>b.l===2)"));
  click('#close');
  g.run("UI.showCatalog('defense')");
  assert.equal(q('[data-build="wall"] .build-art img').src,g.run('wallArtwork[1]'));
  click('#close');
  g.run("UI.selectBuilding(getBuilding('b15'))");
  assert(!g.document.querySelector('#spotActions [data-ui-action="buildingUpgrade"]'));
  reset();
});

test('Creative gunboat research and raid abilities follow its completed Headquarters level',()=>{
  reset();
  try{
    g.run(`sandboxResources=true; getBuilding('b3').l=state.level=1;
      state.gunboat={l:16,abilityLevels:{artillery:3,flare:3}};
      state.landingCraft=[{berth:1,l:1,squad:{type:'infantry',count:5}}];
      UI.updateHUD(); UI.selectLandingCraft('gunboat');`);
    click('#spotActions [data-ui-action="craftInfo"]');
    assert.deepEqual(q('#vesselAbilityMenu').querySelectorAll('button:not(.locked)').map(card=>card.dataset.uiArg),['artillery']);
    assert.equal(g.run("gunboatResearchInfo('artillery').level"),1);
    assert.equal(g.run("gunboatResearchInfo('flare').allowed"),false);
    click('#close');
    click('#overviewButton');
    click('[data-chart-target="copperwake"]');
    click('[data-chart-action="attack"]');
    assert(!q('#battlefield').hidden);
    assert.deepEqual(q('#battleAbilities').querySelectorAll('button').map(card=>card.dataset.ability),['artillery']);
    g.run("BattleView.close(); ArchipelagoView.close(); getBuilding('b3').l=state.level=4; UI.updateHUD();");
    assert.equal(g.run("gunboatResearchInfo('artillery').level"),2);
    click('#overviewButton');
    click('[data-chart-target="copperwake"]');
    click('[data-chart-action="attack"]');
    assert.deepEqual(q('#battleAbilities').querySelectorAll('button').map(card=>card.dataset.ability),['artillery','flare','medkit']);
    assert.equal(g.run('state.gunboat.abilityLevels.artillery'),3);
  }finally{
    g.run('BattleView.close(); ArchipelagoView.close(); sandboxResources=false;');
    reset();
  }
});

test('rank previews and supply crates offer every unlocked resource regardless of previous claims',()=>{
  for(const [level,keys] of [[5,['gold','wood','gems']],[6,['gold','wood','stone','wheat','gems']],[9,['gold','wood','stone','iron','wheat','gems']]]){
    reset();
    g.run('state.level=getBuilding("b3").l='+level+';state.medals={total:17,progress:5,claims:3,today:0,resetAt:0};state.res.stone=state.res.iron=0;UI.updateHUD()');
    click('#overviewButton');
    try{
      click('#chartRank');
      for(const card of q('#rankCards').querySelectorAll('.rank-card')){
        assert.deepEqual(card.querySelectorAll('.rank-reward').map(row=>row.querySelector('span').textContent.toLowerCase()),keys);
      }
      click('#close');
      assert.equal(q('#chestProgress').textContent,'Claim');
      assert(!g.document.querySelector('.medal-slots'));
      click('#medalChest');
      assert(q('#dialogPanel').classList.contains('crate-panel'));
      assert.equal(q('#panelbody').querySelectorAll('.crate-choice button').length,keys.length);
      assert.deepEqual(q('#panelbody').querySelectorAll('[data-prize]').map(b=>b.dataset.prize),keys);
      if(level<9)assert(!g.run("claimMedalChest('iron',3)"));
      const key=level===9?'iron':level===6?'stone':'gems';
      const before=g.run('state.res.'+key);
      click('[data-prize="'+key+'"]');
      assert(g.run('state.res.'+key)>before);
      assert.equal(g.run('state.medals.claims'),4);
      assert(q('#chestProgress .medal-slots'));
    }finally{click('#centreButton');}
  }
});

test('map ranks preview rewards and the medal chest pays one choice',()=>{
  reset();
  g.run('state.medals={total:17,progress:5,claims:0,readyAt:0};UI.updateHUD()');
  click('#overviewButton');
  try{
    assert.equal(q('#mapRank').textContent,'Private II');
    assert.equal(q('#mapMedals').textContent,'17');
    assert.equal(q('#mapTroops').querySelectorAll('li').length,g.run('raidLandingSquads(state.landingCraft,constructionHeadquarters()).length'));
    click('#chartActivityButton');
    assert(q('#dialogPanel').classList.contains('activity-panel'));
    click('#close');
    click('#chartRank');
    assert(q('#rankBack').disabled);
    for(let i=0;i<11;i++)click('#rankForward');
    assert(q('#rankForward').disabled);
    assert.match(q('#rankCards').textContent,/Legend III/);
    click('#rankBack');
    assert.match(q('#rankCards').textContent,/Marshal II/);
    click('#close');
    const gems=g.run('state.res.gems');
    click('#medalChest');
    assert.equal(q('#panelbody').querySelectorAll('[data-prize]').length,3);
    click('[data-prize="gems"]');
    assert.equal(g.run('state.res.gems'),gems+3);
    assert.equal(g.run('state.medals.total'),17);
    click('#medalChest');
    assert(!g.run('UI.isModalOpen()'));
    assert.equal(q('#crateCount').textContent,'1/8');
    assert.match(q('#crateHint').textContent,/Earn five medals/);
  }finally{g.run('UI.closeModal();ArchipelagoView.close()');}
});

test('the map opens the archipelago and Home restores village controls',()=>{
  reset();
  assert(g.ids.get('archipelago').hidden);
  click('#overviewButton');
  assert(!g.ids.get('archipelago').hidden);
  assert.equal(g.ids.get('overviewButton').getAttribute('aria-expanded'),'true');
  assert(!q('#cameraControls').hidden);
  assert(!g.document.querySelector('#reinforceMap'));
  assert.deepEqual(Array.from(q('#cameraControls').querySelectorAll('button:not([hidden])'),button=>button.id),['centreButton']);
  assert(!g.ids.has('chartZoom'));
  assert.equal(g.document.querySelectorAll('#goldCard').length,1);
  click('#goldCard');
  assert.equal(g.ids.get('paneltitle').textContent,'Gold stores');
  assert(q('#archipelago').inert);
  click('#close');
  assert(!q('#archipelago').inert);
  assert(q('[data-chart-target="home"]'));
  assert.equal(q('[data-radar-region="north"]').textContent,'Radar level 1 required');
  assert(!g.document.querySelector('[data-chart-target="north"]'));
  g.run("state.buildings.push({id:'b999',type:'radar',l:1,x:23,y:48});state.res.gold=299;UI.updateHUD()");
  assert(!g.document.querySelector('[data-radar-region="north"]'));
  const price=q('[data-chart-target="north"] .chart-fog-price');
  assert.equal(price.textContent,'300');
  assert(price.querySelector('svg'));
  click('[data-chart-target="north"]');
  const explore='[data-chart-action="reveal"]';
  assert(q(explore).disabled);
  assert.equal(q(explore).getAttribute('aria-description'),'Not enough gold');
  assert(q('#chartDetails').classList.contains('chart-explore-card'));
  assert.match(q(explore).textContent,/^Explore\s*300$/);
  assert.equal(q('#chartDetails').querySelectorAll('button').length,1);
  assert(!q('#chartDetails').querySelector('.chart-detail-head, .chart-detail-copy'));
  const beforeDismiss=json('[state.res.gold,state.archipelago.opened]');
  click('[data-chart-target="north"]');
  assert(q('#chartDetails').hidden);
  assert.equal(q('[data-chart-target="north"]').getAttribute('aria-pressed'),'false');
  click('[data-chart-target="north"]');
  // DOM-lite does not dispatch the document capture phase before the button handler.
  g.document.dispatchEvent({type:'click',target:q('#goldCard')});
  click('#goldCard');
  assert(q('#chartDetails').hidden);
  assert.equal(q('#paneltitle').textContent,'Gold stores');
  assert.deepEqual(json('[state.res.gold,state.archipelago.opened]'),beforeDismiss);
  click('#close');
  click('[data-chart-target="north"]');
  click('[data-chart-target="copperwake"]');
  assert(q('#chartDetails').classList.contains('chart-island-card'));
  assert(q('.chart-raid-reward-list'));
  assert(!q('#chartDetails').querySelector('.chart-dismiss'));
  assert(!q('#chartDetails').querySelector('.chart-detail-head'));
  assert(!q('#chartDetails').querySelector('.chart-detail-copy'));
  assert.equal(q('[data-chart-target="copperwake"] .chart-pin-level').textContent,'1');
  assert(q('[data-chart-action="attack"]').disabled);
  click('[data-chart-action="scout"]');
  assert(!q('#scoutHud').hidden);
  assert(q('#chartActivityButton').hidden);
  assert(q('#chartRadar').hidden);
  assert.equal(q('#chartTitle').textContent,'Copperwake');
  assert(q('#cameraControls').hidden);
  assert(q('#chartDetails').hidden);
  assert(q('#scoutRewards').textContent.includes('Victory rewards'));
  assert.equal(q('#scoutRewards .medal-preview').textContent.trim(),'1 medal');
  assert(q('#scoutBlocker').textContent.includes('Load attacking troops'));
  click('#chartBack');assert(q('#scoutHud').hidden);
  assert(!q('#chartActivityButton').hidden);
  assert(!q('#cameraControls').hidden);
  click('[data-chart-target="north"]');
  assert(q(explore).disabled);
  assert.equal(q(explore).getAttribute('aria-description'),'Not enough gold');
  g.run('state.res.gold=300;UI.updateHUD()');
  assert(!q(explore).disabled);
  click(explore);
  assert(g.run("state.archipelago.opened.includes('north')"));
  assert.equal(g.run('state.res.gold'),0);
  assert(q('#chartDetails').hidden);
  click('#centreButton');
  assert(g.ids.get('archipelago').hidden);
  click('#settingsButton');
  assert(q('[data-settings-section="island"] [data-ui-action="editIsland"]'));
  assert.equal(g.document.querySelectorAll('[data-settings-section="island"] [data-ui-action="switchIsland"]').length,2);
  assert(!g.document.querySelector('[data-ui-action="accountProfile"]'));
  assert(!g.document.querySelector('[data-ui-action="accountLogout"]'));
});

test('friend presents open as 3D scenes and reveal rewards after the resources emerge',()=>{
  const previousClock=g.context.performance;
  g.context.performance={now:()=>g.now()-NOW};
  const canvas=g.document.createElement('canvas'),loot=g.document.createElement('div');
  g.document.body.append(canvas,loot);
  try{
    const start=g.now()-NOW;
    g.run('GiftOpening').play(canvas,loot,{gold:348,wood:207,iron:39});
    assert(loot.classList.contains('friend-gift-revealing'));
    const closed=canvas.toBuffer('image/png');
    g.frame(start+620);
    assert(loot.classList.contains('friend-gift-revealing'));
    const opening=canvas.toBuffer('image/png');
    assert.notDeepEqual(opening,closed);
    g.frame(start+1450);
    assert(!loot.classList.contains('friend-gift-revealing'));
    assert.notDeepEqual(canvas.toBuffer('image/png'),opening);
  }finally{
    canvas.remove();loot.remove();g.context.performance=previousClock;
  }
});

test('opening a map chest removes its marker and credits the displayed gem reward',()=>{
  reset();
  click('#overviewButton');
  const before=g.run('state.res.gems'),reward=g.run("chartRocks.get('rocks-home').gems");
  const target='[data-chart-chest="rocks-home"]';
  assert.equal(q(target).getAttribute('aria-label'),'Open treasure chest');
  assert(q(target+' .fi-chartTreasure .chart-treasure-lid'));
  click(target);
  assert.equal(g.run('state.res.gems'),before+reward);
  assert(q('.chart-chest-opening .chart-treasure-lid'));
  const flight=json("resourceFlights.find(f=>f.type==='gems'&&f.viewport)");
  assert.equal(flight.count,reward);
  assert.equal(q('#gems').textContent,before.toLocaleString());
  const arrival=flight.started+flight.duration;
  g.run(`drawResourceEffects(${arrival+1},true);drawResourceEffects(${arrival+450},true)`);
  assert.equal(q('#gems').textContent,(before+reward).toLocaleString());
  assert.equal(g.document.querySelector(target),null);
  g.tick(1201);
  assert(!g.document.querySelector('.chart-chest-opening'));
  assert.match(q('#chartStatus').textContent,new RegExp(reward+' gems? collected'));
  click('#centreButton');
});

test('camp and village cards show output and leave all gold for the boat',()=>{
  reset();
  g.run(`state.res.gold=0;state.res.wood=0;resolveArchipelagoBattle('breaker',true,Date.now(),false,archipelagoEncounter(chartSites.get('breaker'),6,10));
    state.archipelago.camps.breaker.stock=93;state.res.gold=resourceCaps().gold-11;UI.updateHUD()`);
  const button='[data-chart-action="collectCamp"]';
  try{
    click('#overviewButton');
    click('[data-chart-target="breaker"]');
    for(const id of ['breaker','driftwood']){
      const pin=q('[data-chart-target="'+id+'"]');
      assert(!pin.querySelector('.chart-pin-icon'));
      const name=g.run("chartSites.get('"+id+"').name");
      assert(pin.getAttribute('aria-label').startsWith(name));
      if(id==='breaker')assert.equal(pin.querySelector('.chart-pin-name'),null);
      else assert.equal(pin.querySelector('.chart-pin-name').textContent,name);
    }
    assert(q('[data-chart-action="boat"]').disabled);
    g.run('state.archipelago.villages.driftwood.stock=407;state.res.gold=resourceCaps().gold-500;UI.updateHUD()');
    assert(!q('[data-chart-action="boat"]').disabled);
    g.run('state.archipelago.villages.driftwood.stock=0;state.res.gold=resourceCaps().gold-11;UI.updateHUD()');
    assert(q('[data-chart-action="boat"]').disabled);
    assert.equal(q('#campGoldStock').textContent,'93');
    assert(q('#chartDetails').textContent.includes(String(g.run('campGoldRate(state.archipelago.camps.breaker)'))));
    assert(!g.document.querySelector(button));
    g.run('state.archipelago.villages.driftwood.stock=87');
    click('[data-chart-target="driftwood"]');
    assert.equal(q('#campGoldStock').textContent,'87');
    assert(!g.document.querySelector('[data-chart-action="collectVillage"]'));
    assert.equal(g.run('islandCargo().totals.gold'),180);
  }finally{g.run('ArchipelagoView.close()');}
});

test('a battle replay pauses and follows recorded orders without changing the village',()=>{
  reset();
  const previousClock=g.context.performance;
  g.context.performance={now:()=>g.now()-NOW};
  const resources=json('state.res');
  const stored=[...g.storage];
  try{
    assert(g.run(`(()=>{
      const site=chartSites.get('copperwake');
      const mission=createRaidMission(archipelagoLayout(site),[{berth:1,type:'infantry',count:5}],
        {charted:true,seed:site.seed});
      mission.troopDamage=.01;mission.troopHealth=1000;
      const orders=[{kind:'deploy',berth:1,lane:1,tick:0},{kind:'retreat',tick:110}];
      window.replayReturned=false;
      return BattleView.replay(site,mission,orders,{back:()=>{window.replayReturned=true;}});
    })()`));
    assert.equal(q('#battleObjective').textContent,'Battle replay');
    assert(q('#battleTray').hidden);
    const frame=()=>g.frame(g.now()-NOW+34);
    assert(!q('#battleReplayBar').hidden&&q('#battleClock').hidden);
    assert.equal(q('#battleReplayDuration').textContent,'0:22');
    const seek=q('#battleReplaySeek'),play=q('#battleReplayPlay');
    click('#battleReplayPlay');
    for(let i=0;i<30;i++)frame();
    assert.equal(seek.value,'0');
    assert.equal(play.textContent,'Play');
    click('#battleReplayForward');
    assert.equal(seek.value,'50');
    click('#battleReplayForward');
    assert.equal(seek.value,'100');
    click('#battleReplayBack');
    assert.equal(seek.value,'50');
    seek.value='109';seek.oninput();
    assert.equal(q('#battleReplayElapsed').textContent,'0:21');
    assert(!g.run('BattleView.finished()'));
    click('#battleReplayForward');
    assert(g.run('BattleView.finished()'));
    assert.match(q('#battleResult h2').textContent,/Retreated/);
    assert.equal(play.textContent,'Restart');
    click('#battleReplayPlay');
    assert.equal(seek.value,'0');
    assert(q('#battleResult').hidden);
    const speed=q('#battleReplayRate');
    speed.value='3';speed.onchange();
    for(let i=0;i<12;i++)frame();
    assert(Number(seek.value)>=5);
    seek.value='110';seek.oninput();
    click('#battleResult button');
    assert(g.run('window.replayReturned&&!BattleView.opened()'));
    assert.deepEqual(json('state.res'),resources);
    assert.deepEqual([...g.storage],stored);
  }finally{
    g.run('BattleView.close()');
    g.context.performance=previousClock;
  }
});

test('a destroyed Headquarters collapses before the battle result appears',()=>{
  reset();
  const previousClock=g.context.performance;
  g.context.performance={now:()=>g.now()-NOW};
  g.run(`{
    const site=chartSites.get('copperwake');
    const mission=createRaidMission([{type:'hq',l:1,x:4,y:3}],[{berth:1,type:'infantry',count:5}],
      {charted:true,seed:site.seed,gunboat:{hq:4,level:3,abilityLevels:{artillery:1}}});
    mission.buildings[0].health=1;
    const ctx=document.getElementById('battleCanvas').getContext('2d');
    window.battleCanvasScale=ctx.scale;
    window.collapseSeen=false;
    ctx.scale=function(x,y){
      if(x>1&&x<=1.08&&y<.85)window.collapseSeen=true;
      return window.battleCanvasScale.call(this,x,y);
    };
    BattleView.replay(site,mission,[{kind:'support',ability:'artillery',tick:0,x:55,y:45}]);
  }`);
  try{
    for(let i=0;i<100&&!g.run('window.collapseSeen')&&!g.run('BattleView.finished()');i++)g.frame(g.now()-NOW+34);
    assert(g.run('window.collapseSeen'));
    assert(q('#battleResult').hidden);
    for(let i=0;i<30&&!g.run('BattleView.finished()');i++)g.frame(g.now()-NOW+34);
    assert(g.run('BattleView.finished()'));
    assert.match(q('#battleResult h2').textContent,/Victory/);
  }finally{
    g.run("document.getElementById('battleCanvas').getContext('2d').scale=window.battleCanvasScale;BattleView.close()");
    g.context.performance=previousClock;
  }
});

test('starter squads can win the first Radar raids from the map or Scout view',()=>{
  reset();
  g.run(`state.archipelago.opened=['north','east','west'];
    state.landingCraft=[1,2].map(berth=>({berth,l:1,squad:{type:'infantry',count:landingSquadCapacity('infantry',1),paid:0}}));
    const battleOpenForRadarTest=BattleView.open;
    BattleView.open=(site,mission)=>{window.radarTestMission=mission;};`);
  try{
    click('#overviewButton');
    const saltburn="chartSites.get('north-1')";
    const plover=g.run("archipelagoSites.find(site=>site.name==='Plover Rock'&&site.kind==='ai').id");
    assert(!g.run(`archipelagoLayout(${saltburn}).some(plot=>plot.type==='wall')`));
    assert(!g.run(`archipelagoLayout(chartSites.get('${plover}')).some(plot=>plot.type==='cannon')`));
    const layout=()=>json(`window.radarTestMission.buildings.filter(plot=>plot.defense).map(plot=>[plot.type,plot.l,plot.defenseDps,plot.maxHealth])`);
    for(const id of ['north-0','north-1','east-0',plover]){
      click(`[data-chart-target="${id}"]`);
      click('[data-chart-action="attack"]');
      assert(g.run('window.radarTestMission.rulesVersion===raidRallyVersion'));
      assert(g.run(`window.radarTestMission.landings.some((_,lane)=>replayRaidOrders(window.radarTestMission,
        [1,2].map(berth=>({kind:'deploy',berth,lane,tick:0})))?.won)`),id);
    }
    click('[data-chart-target="north-1"]');
    click('[data-chart-action="attack"]');
    const defenses=layout();
    click('[data-chart-action="scout"]');
    click('#scoutActions [data-chart-action="attack"]');
    assert.deepEqual(layout(),defenses);
    assert.deepEqual(json("archipelagoDefenseStrength(chartSites.get('greycap'))"),{});
    assert.deepEqual(json("archipelagoDefenseStrength({kind:'ai',tier:11})"),{});
  }finally{
    g.run('BattleView.open=battleOpenForRadarTest;ArchipelagoView.close()');
  }
});

test('radar, island and home markers allow a pan without selecting the pin',()=>{
  reset();g.run("state.buildings.push({id:'b999',type:'radar',l:1,x:23,y:48});state.res.gold=299;UI.updateHUD()");
  click('#overviewButton');settle();
  const surface=q('#chartCanvas'),home=q('[data-chart-target="home"]');
  const point={pointerId:3,button:0,pointerType:'touch',clientY:350};
  try{
    for(const id of ['north','copperwake','home']){
      const pin=q('[data-chart-target="'+id+'"]'),before=home.style.translate;
      pin.dispatchEvent({...point,type:'pointerdown',clientX:500});
      surface.dispatchEvent({...point,type:'pointermove',clientX:540});
      surface.dispatchEvent({...point,type:'pointerup',clientX:540});
      settle();
      assert.notEqual(home.style.translate,before);
      assert(q('#chartDetails').hidden);
    }
    q('[data-chart-target="north"]').dispatchEvent({...point,type:'pointerdown',clientX:500});
    surface.dispatchEvent({...point,type:'pointerup',clientX:501});
    assert(!q('#chartDetails').hidden);
  }finally{click('#centreButton');}
});

test('dragging or pinching the map dismisses an open Explore popup',()=>{
  reset();g.run("state.buildings.push({id:'b999',type:'radar',l:1,x:23,y:48});state.res.gold=299;UI.updateHUD()");
  click('#overviewButton');settle();
  const marker=q('[data-chart-target="north"]'),surface=q('#chartCanvas'),panel=q('#chartDetails');
  const gold=g.run('state.res.gold');
  const pointer=(type,pointerType,pointerId,clientX,clientY)=>
    surface.dispatchEvent({type,pointerType,pointerId,button:0,clientX,clientY});
  try{
    for(const device of ['mouse','touch']){
      marker.click();
      assert(!panel.hidden);
      pointer('pointerdown',device,1,520,400);
      pointer('pointermove',device,1,522,400);
      assert(!panel.hidden,'A small finger or mouse movement still counts as a tap');
      pointer('pointermove',device,1,550,400);
      assert(panel.hidden,'The popup closes while panning');
      assert.equal(marker.getAttribute('aria-pressed'),'false');
      pointer('pointerup',device,1,550,400);
    }
    marker.click();
    pointer('pointerdown','touch',1,510,400);
    pointer('pointerdown','touch',2,710,400);
    pointer('pointermove','touch',2,750,400);
    assert(panel.hidden);
    pointer('pointerup','touch',2,750,400);
    pointer('pointerup','touch',1,510,400);
    marker.click();
    assert(!panel.hidden,'The region can still be selected after moving the map');
    assert.equal(g.run('state.res.gold'),gold);
    assert(!g.run("state.archipelago.opened.includes('north')"));
  }finally{click('#centreButton');}
});

test('map water follows the same camera as the islands through zoom and pinch',()=>{
  reset();
  const result=json(`(()=>{
    const cv=document.createElement('canvas'),ctx=cv.getContext('2d');
    const w=641,h=399,cam={x:-81.75,y:45.25,zoom:.58};
    const fills=[],fillRect=ctx.fillRect.bind(ctx);
    ctx.fillRect=(x,y,width,height)=>{
      const {a,d,e,f}=ctx.getTransform();
      fills.push([a,d,e,f,x*a+e,y*d+f,width*a,height*d]);
      fillRect(x,y,width,height);
    };
    const chartView={x:w/2-cam.x*cam.zoom,y:h/2-cam.y*cam.zoom,zoom:cam.zoom};
    ArchipelagoArt.drawChart(ctx,w,h,cam);
    ArchipelagoArt.drawWater(ctx,w,h,chartView,false);
    const chartFill=fills[1];fills.length=0;
    const site=chartSites.get('copperwake'),scoutCam={x:19,y:-42,zoom:1.9};
    const view=ArchipelagoArt.scoutTransform(w,h,scoutCam);
    ArchipelagoArt.drawWater(ctx,w,h,view,true);
    return {fills:[chartFill,fills[1]],expected:[
      [cam.zoom/2,cam.zoom/2,w/2-cam.x*cam.zoom,h/2-cam.y*cam.zoom,0,0,w,h],
      [view.zoom/2,view.zoom/2,view.x,view.y,0,0,w,h]
    ]};
  })()`);
  const near=(actual,expected)=>assert(Math.abs(actual-expected)<.0001,`${actual} != ${expected}`);
  for(const i of [0,1])result.fills[i].forEach((value,j)=>near(value,result.expected[i][j]));

  const art=g.run('ArchipelagoArt'),draw=art.drawChart,frames=[];
  art.drawChart=(ctx,w,h,cam,...rest)=>{frames.push({w,h,...cam});draw(ctx,w,h,cam,...rest);};
  try{
    click('#overviewButton');settle();
    const initial=frames.at(-1),x=initial.w/2,y=initial.h/2;
    const surface=q('#chartCanvas');
    const touch=(type,id,clientX,clientY)=>surface.dispatchEvent({type,pointerId:id,pointerType:'touch',button:0,clientX,clientY});
    touch('pointerdown',1,x-70,y-10);touch('pointerdown',2,x+70,y+10);
    touch('pointermove',1,x-105,y+10);touch('pointermove',2,x+95,y+40);
    touch('pointerup',2,x+95,y+40);touch('pointerup',1,x-105,y+10);
    settle();
    const next=frames.at(-1);
    near(next.zoom/initial.zoom,Math.hypot(200,30)/Math.hypot(140,20));
    near(next.x-5/next.zoom,initial.x);
    near(next.y+25/next.zoom,initial.y);
  }finally{
    art.drawChart=draw;
    click('#centreButton');
  }
});

test('map clouds completely cover the ocean beyond the rough outer edge',()=>{
  reset();
  const samples=json(`(()=>{
    const canvas=document.createElement('canvas');
    const w=canvas.width=480,h=canvas.height=320,zoom=.25;
    const ctx=canvas.getContext('2d');
    const camera={x:chartRadius-550,y:0,zoom};
    const opened=state.archipelago.opened;
    try{
      state.archipelago.opened=chartActiveRegions.map(region=>region.id);
      ArchipelagoArt.drawChart(ctx,w,h,camera);
    }finally{state.archipelago.opened=opened;}
    const image=ctx.getImageData(0,0,w,h).data;
    const alpha=(x,y)=>image[(y*w+x)*4+3];
    const exterior=[];
    for(let y=1;y<h;y+=11)for(let x=405;x<w;x+=5)exterior.push(alpha(x,y));
    const offsets=[];
    for(let y=12;y<h-12;y+=4){
      let x=404;
      while(x>0&&alpha(x,y)>20)x--;
      const worldY=(y-h/2)/zoom;
      const smoothEdgeX=w/2+(Math.sqrt(chartRadius**2-worldY**2)-camera.x)*zoom;
      offsets.push(x-smoothEdgeX);
    }
    const water=[];
    for(let y=40;y<280;y+=20)for(let x=140;x<320;x+=20)water.push(alpha(x,y));
    return {exterior,water,offsets};
  })()`);
  assert(samples.exterior.every(alpha=>alpha===255),'Clouds must cover both sides of the atlas seam');
  assert(samples.water.filter(alpha=>alpha===0).length>samples.water.length*.7,'Charted water must stay visible');
  assert(Math.max(...samples.offsets)-Math.min(...samples.offsets)>12,'The edge must stay irregular');
});

test('selecting a rival animates only its island and settles without moving the marker',()=>{
  reset();
  const art=g.run('ArchipelagoArt'),originalChart=art.drawChart,frames=[];
  const previousMotion=g.run('ambientMotion'),realPerformance=g.context.performance;
  art.drawChart=(ctx,w,h,cam,highlight,discoveries,selection)=>{
    frames.push(selection);
    return originalChart(ctx,w,h,cam,highlight,discoveries,selection);
  };
  try{
    g.context.performance={now:()=>g.now()-NOW};
    g.run('ambientMotion=true');
    click('#overviewButton');settle();
    const pin=q('[data-chart-target="copperwake"]');
    const position=pin.style.translate;
    pin.click();settle(4);
    assert(frames.some(frame=>frame?.id==='copperwake'&&frame.progress>0&&frame.progress<1));
    assert.equal(pin.style.translate,position);
    settle(27);
    assert.equal(frames.at(-1)?.progress,1);
    const count=frames.length;
    settle(6);
    assert.equal(frames.length,count);
    g.run('ambientMotion=false');
    pin.click();settle();
    assert.equal(frames.at(-1)?.progress,1);
  }finally{
    art.drawChart=originalChart;
    g.context.performance=realPerformance;
    g.run('ambientMotion='+previousMotion);
    click('#centreButton');
  }
});

test('the chart animates only the ocean while idle and stops drawing it when hidden',()=>{
  reset();
  const art=g.run('ArchipelagoArt'),originalWater=art.drawWater,originalChart=art.drawChart;
  const previousMotion=g.run('ambientMotion'),samples=[];
  let charts=0;
  art.drawWater=(ctx,w,h,view,scouting,time)=>{samples.push(time);originalWater(ctx,w,h,view,scouting,time);};
  art.drawChart=(...args)=>{charts++;originalChart(...args);};
  try{
    g.run('ambientMotion=true');
    click('#overviewButton');
    const start=g.now()-NOW+50;
    g.frame(start);
    const sea=q('#chartSea'),before=sea.toDataURL();
    g.frame(start+150);
    assert.equal(charts,1);
    assert.deepEqual(samples,[start,start+150]);
    assert.notEqual(sea.toDataURL(),before);

    g.run("document.hidden=true;document.dispatchEvent({type:'visibilitychange'})");
    g.frame(start+300);assert.equal(samples.length,2);
    g.run("ambientMotion=false;document.hidden=false;document.dispatchEvent({type:'visibilitychange'})");
    g.frame(start+450);assert.equal(samples.at(-1),0);
    assert.equal(charts,2);
    g.frame(start+650);assert.equal(samples.length,3);
  }finally{
    art.drawWater=originalWater;art.drawChart=originalChart;
    g.run('document.hidden=false;ambientMotion='+previousMotion);
    click('#centreButton');
  }
});

test('friend scouting selects the visited Headquarters without opening home controls',()=>{
  reset();
  const [x,y,level]=json(`(()=>{
    const snapshot=deepCopy(state),scene=createFriendVillageScene(snapshot);
    const hall=scene.village.buildings.find(b=>b.type==='hq');
    const [x,y]=iso(hall.x+1.5,hall.y+1.5);
    const base={hqProgress:hall.l,buildings:snapshot.buildings};
    ArchipelagoView.visitFriend('visitor','Test island',base,()=>{},snapshot);
    return [width/2+(x+scene.camera.x)*scene.scale,height/2+(y+scene.camera.y-18)*scene.scale,hall.l];
  })()`);
  try{
    for(const type of ['pointerdown','pointerup'])q('#chartCanvas').dispatchEvent({type,pointerId:1,pointerType:'touch',clientX:x,clientY:y});
    assert.equal(q('#scoutStats strong').textContent,'Headquarters');
    assert.deepEqual(q('#scoutStats').querySelectorAll('span').map(el=>el.textContent),['Level '+level,'2,400 HP']);
    assert.equal(q('[data-chart-action="practice"]').textContent.trim(),'Friendly battle');
    assert(!g.document.querySelector('[data-chart-action="attackPlayer"]'));
    assert(!q('#scoutStats').hidden);
    assert(g.run('!activeB&&!UI.isModalOpen()'));
  }finally{g.run('ArchipelagoView.close()');}
});

test('owned bases use local Info and producer actions and drag selected buildings',()=>{
  reset();
  g.run(`state.level=getBuilding('b3').l=6;
    state.buildings.push({id:'b800',type:'radar',l:6,x:23,y:48});
    state.archipelago.opened.push('northwest');advanceSimulation();
    resolveArchipelagoBattle('timberhook',true);state.archipelago.outposts.timberhook.stock=700;UI.updateHUD()`);
  click('#overviewButton');
  try{
    click('[data-chart-target="timberhook"]');
    assert(!g.document.querySelector('[data-chart-action="collectOutpost"]'));
    click('[data-chart-action="scout"]');
    const surface=q('#chartCanvas'),next=()=>surface.dispatchEvent({type:'keydown',key:']'});
    assert(!q('#scoutActions').querySelector('button'));
    assert.equal(q('#paneltitle').textContent,'Free defence upgrade');
    next();assert(q('#outpostActions').hidden,'keyboard input should not pass through an open modal');
    click('#dialogFooter [data-modal-index="0"]');
    assert(q('#outpostActions').hidden);
    next();
    assert.equal(q('#outpostActions').querySelectorAll('button').length,1);
    click('[data-chart-action="outpostInfo"]');
    assert(q('#dialogFooter').hidden);
    click('#close');next();
    assert.equal(q('#outpostActions').querySelectorAll('button').length,2);
    const before=g.run('state.res.wood');
    click('[data-chart-action="collectOutpost"]');
    assert.equal(g.run('state.res.wood'),before+700);
    next();
    assert.equal(q('#outpostActions').querySelectorAll('button').length,1);
    click('[data-chart-action="outpostInfo"]');
    assert.match(q('#dialogFooter button').textContent,/Upgrade for free/);
    click('#dialogFooter button');
    assert.match(q('#paneltitle').textContent,/Upgrade Watchtower/);
    confirm();
    assert(!g.run('state.archipelago.outposts.timberhook.chooseUpgrade'));
    assert.equal(g.run('state.archipelago.outposts.timberhook.layout[2].l'),4);
    click('#outpostEditButton');
    const view=json('ArchipelagoArt.scoutTransform(document.getElementById("chartCanvas").clientWidth,document.getElementById("chartCanvas").clientHeight)');
    const send=(type,x,y)=>surface.dispatchEvent({type,pointerId:1,pointerType:'touch',button:0,
      clientX:view.x+(x-y)*32*view.zoom,clientY:view.y+(x+y-11)*16*view.zoom});
    const tower=()=>json('state.archipelago.outposts.timberhook.layout[2]');
    const b=tower();
    send('pointerdown',b.x,b.y);send('pointermove',4,2);send('pointerup',4,2);
    assert.deepEqual(tower(),b);
    send('pointerdown',b.x,b.y);send('pointermove',2,2);send('pointerup',2,2);
    assert.deepEqual(tower(),{...b,x:2,y:2});
  }finally{g.run('UI.closeModal();ArchipelagoView.close()');}
});

test('scouting pans and labels a selected building with only its name and level',()=>{
  reset();
  click('#overviewButton');
  click('[data-chart-target="copperwake"]');
  click('[data-chart-action="scout"]');
  const before=json("archipelagoLayout(chartSites.get('copperwake'))");
  const hq=before.find(b=>b.type==='hq'),surface=q('#chartCanvas');
  const send=(type,x,y)=>surface.dispatchEvent({type,pointerId:1,pointerType:'mouse',button:0,clientX:x,clientY:y});
  const start=json("ArchipelagoArt.scoutTransform(document.getElementById('chartCanvas').clientWidth,document.getElementById('chartCanvas').clientHeight)");
  const [x,y]=[start.x+(hq.x-hq.y)*32*start.zoom,start.y+(hq.x+hq.y-9)*16*start.zoom];
  send('pointerdown',500,500);send('pointermove',565,529);send('pointerup',565,529);
  assert(q('#scoutStats').hidden);
  send('pointerdown',x+65,y+29);send('pointerup',x+65,y+29);
  assert.equal(q('#scoutStats strong').textContent,'Headquarters');
  assert.equal(q('#scoutStats span').textContent,'Level '+hq.l);
  assert.doesNotMatch(q('#scoutStats').textContent,/Health|Range|Damage/);
  assert(!g.document.querySelector('#scoutBuilding'));
  surface.dispatchEvent({type:'keydown',key:']'});
  const stats=q('#scoutStats').textContent;
  assert.equal(stats,'WatchtowerLevel '+before[1].l);
  send('pointerdown',20,20);send('pointerup',20,20);
  assert(q('#scoutStats').hidden);
  assert.deepEqual(json("archipelagoLayout(chartSites.get('copperwake'))"),before);
  assert(q('#scoutActions [data-chart-action="attack"]').disabled);
  g.run("state.landingCraft=[{berth:1,l:1,squad:{type:'infantry',count:3}},{berth:2,l:1,buildEndsAt:Date.now()+60000,squad:{type:'infantry',count:2}}];UI.updateHUD()");
  assert.equal(q('[data-scout-berth="1"] .scout-troop-count').textContent,'3');
  assert(!g.document.querySelector('[data-scout-berth="2"]'));
  assert(!q('#scoutActions [data-chart-action="attack"]').disabled);
  click('#chartBack');
  assert(q('#scoutHud').hidden);
  click('#centreButton');
});

test('the profile tracks player XP and opens island editing from both the profile and Settings',()=>{
  reset();
  g.run("getBuilding('b3').l=state.level=15;state.playerXp=270;UI.updateHUD()");
  assert.equal(q('#playerLevel').textContent,'3');
  assert.equal(q('#playerUsername').textContent,'Player');
  click('#villageHome');
  assert.equal(q('#paneltitle').textContent,'Profile');
  assert.equal(q('#playerOverviewTitle').textContent,'Player');
  assert.equal(q('#islandOverviewTitle').textContent,'Island');
  assert.equal(q('.player-overview .friend-avatar .friend-player-level').textContent,'3');
  assert.equal(q('.player-overview .player-identity strong').textContent,'Player');
  assert.match(q('.island-overview dl').textContent,/Buildings placed\d+Landing craft\d+/);
  assert(q('.island-overview [data-ui-action="testDefences"]'));
  assert(q('.player-overview [data-ui-action="accountProfile"]'));
  assert.equal(q('.profile-xp-track').getAttribute('aria-valuenow'),'5');
  assert.equal(q('.profile-xp-label strong').textContent,'225 XP to Level 4');
  assert.equal(q('.profile-total-xp').textContent,'270 total XP');
  g.run('state.playerXp=495;UI.updateHUD()');
  assert.equal(q('.player-overview .friend-avatar .friend-player-level').textContent,'4');
  assert.equal(q('.profile-xp-track').getAttribute('aria-valuenow'),'0');
  assert.equal(q('.profile-xp-label strong').textContent,'295 XP to Level 5');
  g.run('state.playerXp=270;UI.updateHUD()');
  click('.island-overview [data-ui-action="editIsland"]');
  assert.equal(q('#paneltitle').textContent,'Edit island');
  assert.match(q('.profile-preview').textContent,/Headquarters level 15/);
  assert(!g.document.querySelector('#profileUsername'));
  assert(!g.document.querySelector('#editOnlineProfile'));
  assert.equal(g.document.querySelectorAll('#villageProfile input[type="radio"]').length,13);
  const name=q('#profileName'),form=q('#villageProfile');
  assert.equal(name.getAttribute('maxlength'),'16');
  assert.equal(q('#profileNameLimit').textContent,'16 characters max');
  name.value='   ';
  form.dispatchEvent({type:'submit'});
  assert(!q('#profileError').hidden);
  name.value='Longstanding Village Bay';
  form.dispatchEvent({type:'submit'});
  assert.equal(q('#profileError').textContent,'Use 16 characters or fewer.');
  assertFocus(name);
  name.value='Beacon Bay <3';
  q('input[name="crest"][value="oak"]').checked=false;
  q('input[name="crest"][value="lighthouse"]').checked=true;
  q('input[name="color"][value="teal"]').checked=false;
  q('input[name="color"][value="ember"]').checked=true;
  name.dispatchEvent({type:'input',bubbles:true});
  assert(q('#profileError').hidden);
  assert.equal(q('#profilePreviewName').textContent,'Beacon Bay <3');
  assert.equal(q('#profileEmblem').dataset.crestColor,'ember');
  assert(q('#profileCrest svg.fi-lighthouse'));
  assert.equal(q('#villageName').textContent,'Oakhaven');
  assert.equal(q('#playerUsername').textContent,'Player');
  form.dispatchEvent({type:'submit'});
  assert.equal(q('#paneltitle').textContent,'Profile');
  assert.equal(q('.island-overview .island-identity strong').textContent,'Beacon Bay <3');
  assert.equal(q('#villageName').textContent,'Beacon Bay <3');
  assert.equal(q('#playerUsername').textContent,'Player');
  assert.equal(q('#playerLevel').textContent,'3');
  assert.match(q('#villageHome').getAttribute('aria-label'),/Player, player level 3/);
  assert.equal(q('#villageEmblem').dataset.crestColor,'ember');
  assert(q('#villageCrest svg.fi-lighthouse'));
  const saved=json('state');
  assert.equal(saved.profile.name,'Beacon Bay <3');
  assert.equal(saved.profile.username,'Player');
  assert(!g.storage.has('frontier-strategy-v11'));
  click('#close');click('#settingsButton');
  assert.equal(q('[data-settings-section="island"] h3').textContent,'Island settings');
  click('[data-settings-section="island"] [data-ui-action="editIsland"]');
  assert.equal(q('#profileName').value,'Beacon Bay <3');
  q('#profileName').value='Discarded draft';
  click('#cancelIslandEdit');
  assert.equal(q('#paneltitle').textContent,'Settings');
  assert.equal(q('.island-settings .island-identity strong').textContent,'Beacon Bay <3');
  click('#close');
});

test('world selection keeps separate Info and Upgrade buttons anchored to the building',()=>{
  reset();g.run("activeB=getBuilding('b3');UI.selectBuilding(activeB)");
  assert(!g.run('UI.isModalOpen()'));
  assert(!g.ids.get('spotSelection').hidden);
  assert(g.ids.get('spotLabel').textContent.includes('Headquarters'));
  assert(g.ids.get('spotLabel').textContent.includes('Level 1'));
  assert(!g.document.querySelector('#spotActions [data-ui-action="upgrade"]'));
  assert(!g.document.querySelector('#spotActions [data-ui-action="move"]'));
  assert.deepEqual(g.document.querySelectorAll('#spotActions button').map(control=>control.dataset.uiAction),['buildingInfo','buildingUpgrade']);
  const label=g.ids.get('spotLabel'),actions=g.ids.get('spotActions');
  const left=parseFloat(actions.style.left),top=parseFloat(actions.style.top);
  const labelTop=parseFloat(label.style.top);
  assert.equal(parseFloat(label.style.left),left);
  const zoom=Number(q('#interfaceLayer').style.getPropertyValue('--ui-zoom'));
  const expectedFoot=g.run("(()=>{const b=activeB,[,y]=iso(b.x,b.y),m=objectModelSprite({type:b.type,l:b.l,building:b});return (height/2+(y+camera.y+Math.max(types[b.type].size*TH,m.y+m.h))*scale)/"+zoom+"})()");
  assert(Math.abs(top-expectedFoot-12)<.001);
  g.run('camera.x+=32;camera.y+=24;UI.positionSpot()');
  const pixels=g.run('scale')/zoom;
  assert(Math.abs(parseFloat(label.style.left)-left-32*pixels)<.001);
  assert(Math.abs(parseFloat(label.style.top)-labelTop-24*pixels)<.001);
  assert(Math.abs(parseFloat(actions.style.left)-left-32*pixels)<.001);
  assert(Math.abs(parseFloat(actions.style.top)-top-24*pixels)<.001);
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  assert(g.run('UI.isModalOpen()'));
  assert(g.ids.get('hudRoot').inert);
  assert(q('.hq-upgrade-panel .hq-upgrade-stats'));
  assert(!g.document.querySelector('.building-panel [role="tab"]'));
});

test('the Sawmill info uses wood labels and icons without a collection button',()=>{
  reset();
  g.run("activeB=state.buildings.find(b=>b.type==='lumber');activeB.l=2;activeB.storedYield=9;UI.selectBuilding(activeB)");
  click('#spotActions [data-ui-action="buildingInfo"]');
  assert.equal(q('#paneltitle').textContent,'Sawmill');
  assert.equal(q('.building-description').textContent,'The Sawmill produces wood, a construction material for building simple structures. Upgrade the Sawmill to increase its production rate!');
  assert.equal(q('.building-output').textContent,'9 wood ready');
  assert(q('.building-output .fi-wood'));
  assert.deepEqual([...g.document.querySelectorAll('.building-stats th')].slice(1).map(row=>[row.textContent,!!row.querySelector('.fi-wood')]),
    [['Wood / hr',true],['Uncollected wood limit',true]]);
  assert(!g.document.querySelector('.building-panel [data-ui-action="collect"]'));
  click('#close');
});

test('every producer explains its output and uses its own resource icon throughout its info panel',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=10");
  const outcomes={cottage:'Gold',farm:'Wheat',lumber:'Wood',quarry:'Stone',ironmine:'Iron',mine:'Gold'};
  assert.deepEqual(Object.keys(outcomes),json('Object.keys(types).filter(type=>types[type].yield)'));
  for(const [type,label] of Object.entries(outcomes)){
    const key=label.toLowerCase();
    g.run(`UI.showBuilding({id:'preview-${type}',type:'${type}',l:2,storedYield:9})`);
    const title=q('#paneltitle').textContent,description=q('.building-description').textContent;
    assert(description.toLowerCase().includes(key),title);
    assert(description.includes('Upgrade the '+title),title);
    const rows=[...g.document.querySelectorAll('.building-stats th')];
    for(const text of [label+' / hr','Uncollected '+key+' limit']){
      const row=rows.find(node=>node.textContent.trim()===text);
      assert(row?.querySelector('.fi-'+key),title+' '+text);
    }
    assert(q('#dialogIcon .fi-'+key));
    assert.equal(q('.building-output').textContent,'9 '+key+' ready');
    assert(q('.building-output .fi-'+key));
    assert(!g.document.querySelector('.building-panel [data-ui-action="collect"]'));
    click('#close');
  }
});

test('Gold Mine Upgrade opens the next-level preview and only the confirmed action spends resources',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=6;Object.assign(state.res,{wood:10000,stone:5000,iron:1000});activeB=getBuilding('b4');UI.selectBuilding(activeB)");
  const stock=json('state.res');
  const controls=g.document.querySelectorAll('#spotActions .spot-button');
  assert.deepEqual(controls.map(control=>control.dataset.uiAction),['buildingInfo','buildingUpgrade','collect']);
  assert.equal(controls[0].getAttribute('aria-label'),'Info');
  assert.equal(controls[1].getAttribute('aria-label'),'Upgrade');
  assert(controls[1].querySelector('.fi-spotUpgrade'));
  assert.equal(controls[2].getAttribute('aria-label'),'Collect all gold');
  g.run("state.buildings.filter(b=>types[b.type].yield==='gold').forEach(b=>{b.storedYield=0});UI.refreshSelection()");
  assert(q('#spotActions [data-ui-action="collect"]').disabled);
  assert(!g.document.querySelector('#spotActions [data-ui-action="move"]'));
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  settle();
  assert.equal(q('#paneltitle').textContent,'Upgrade Gold Mine to level 2');
  assert(q('.building-panel .building-preview-label').textContent.includes('Level 2'));
  assert(!g.document.querySelector('.building-panel [data-ui-action="collect"]'));
  assert(!g.document.querySelector('.building-panel [data-ui-action="move"], .building-panel [data-ui-action="sell"]'));
  assert.equal(g.document.activeElement.dataset.uiAction,'upgrade');
  assert.deepEqual(json('state.res'),stock);
  click('.upgrade-start');
  assert.equal(g.run("getBuilding('b4').upgradeTo"),2);
  assert(g.run('state.res.wood')<stock.wood);
});

test('the Headquarters preview explains the experience gate and opens when construction earns the remaining XP',()=>{
  reset();
  g.run(`activeB=getBuilding('b3');state.level=activeB.l=4;state.playerXp=playerXpThreshold(7)-10;state.res.wood=15000;
    getBuilding('b1').buildEndsAt=Date.now()+5000;UI.selectBuilding(activeB)`);
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  assert.equal(q('#paneltitle').textContent,'Upgrade Headquarters to level 5');
  assert.equal(q('.building-upgrade-blocker strong').textContent,'Requires Experience Level 7');
  assert.match(q('.building-upgrade-blocker').textContent,/Earn 10 more XP/);
  assert(!g.document.querySelector('.upgrade-start, .instant-start'));
  g.tick(5000);
  g.run('UI.updateHUD()');
  assert.equal(q('#playerLevel').textContent,'7');
  assert(!q('.upgrade-start').disabled);
  click('.upgrade-start');
  assert.equal(g.run("getBuilding('b3').upgradeTo"),5);
});

test('the read-only showroom includes harbour models and opens an interactive level viewer',()=>{
  reset();
  const before=json('state');
  const buildings=json('Object.keys(types).filter(key=>activeBuildingType(key)||types[key].statueElement)');
  click('#settingsButton');
  click('[data-ui-action="showroom"]');
  const visible=g.document.querySelectorAll('.showroom-card img').map(img=>img.dataset.showroomType);
  assert(!visible.includes('builderhut')&&!visible.includes('armycamp'));
  for(const key of [...buildings,'outpost','harbourBoat','landingCraft','harbourPier','harbourApproach','harbourBuoy','raidSupplies'])
    assert(visible.includes(key),key);
  assert(!g.document.querySelector('#showroomLevel, [data-ui-action="tankShowroom"], .showroom-controls [data-ui-action="settings"]'));
  const select=type=>{
    q('#showroomFilter').value=type;
    q('#showroomFilter').dispatchEvent({type:'change'});
    return g.document.querySelectorAll('.showroom-card img').map(img=>img.dataset.showroomLevel);
  };
  for(const [type,count] of [['hq',25],['outpost',4],['wall',8],['lumber',13],['bunker',5],['rocketlauncher',15],
    ['emplauncher',10],['fountain',1],['harbourBoat',8],['landingCraft',25]]){
    assert.deepEqual(select(type),Array.from({length:count},(_,i)=>String(i+1)),type);
  }
  assert.match(q('.showroom-card').textContent,/Level 1/);
  click('.showroom-card');
  assert(q('#dialogPanel').classList.contains('showroom-viewer-panel'));
  assert.equal(q('#paneltitle').textContent,'Landing Craft');
  assert.equal(q('#showroomViewedLevel').textContent,'Level 1');
  q('#showroomViewport').clientWidth=600;
  q('#showroomViewport').clientHeight=370;
  settle(2);
  const canvas=q('#showroomViewport canvas'),original=canvas.toDataURL();
  click('[data-view-command="right"]');
  settle(2);
  assert.notEqual(canvas.toDataURL(),original);
  click('#showroomNext');
  assert.equal(q('#showroomViewedLevel').textContent,'Level 2');
  click('[data-ui-action="backToShowroom"]');
  assert.equal(q('#showroomFilter').value,'landingCraft');
  assert.equal(g.document.querySelectorAll('.showroom-card').length,25);
  select('hq');
  click('.showroom-card');
  assert.equal(q('#showroomViewedLevel').textContent,'Level 1');
  click('#close');
  assert.deepEqual(json('state'),before);
});

test('catalogue hides filled slots, sorts buildable cards first, and searches across categories',()=>{
  reset();
  click('#buildButton');
  assert(g.run('UI.isCatalogOpen()'));
  const tabs=g.document.querySelectorAll('[data-category]');
  const shown=()=>g.document.querySelectorAll('.build-card').map(card=>card.dataset.build);
  assert.deepEqual(tabs.map(tab=>tab.textContent),['Economy','Defense','Support','Decoration']);
  assert.equal(q('[data-category="economy"]').getAttribute('aria-pressed'),'true');
  assert.deepEqual(shown(),['goldstorage','bunker','woodstorage','market','mine']);
  assert(q('[data-build="mine"]').getAttribute('aria-label').includes('Requires Headquarters level 6'));
  assert(q('[data-build="goldstorage"]').disabled);
  assert(q('[data-build="woodstorage"]').disabled);
  const bunker=q('[data-build="bunker"]');
  assert(bunker.disabled);
  assert(bunker.getAttribute('aria-label').includes('Requires Headquarters level 6'));
  for(const type of ['quarry','stonestorage','ironmine','ironstorage'])assert(!shown().includes(type));
  click('[data-category="defense"]');
  assert.deepEqual(shown(),['wall','landmine','antitankmine','mortar','machinegun','cannon','flamethrower','rocketlauncher','empmine','emplauncher']);
  assert.equal(q('[data-build="wall"] .build-title').textContent,'Wall');
  assert(q('[data-build="mortar"]').disabled);
  const machineGun=q('[data-build="machinegun"]');
  assert(machineGun.disabled);
  assert(machineGun.getAttribute('aria-label').includes('Requires Headquarters level 4'));
  const flamethrower=q('[data-build="flamethrower"]');
  assert(flamethrower.disabled);
  assert(flamethrower.getAttribute('aria-label').includes('Requires Headquarters level 9'));
  const launcher=q('[data-build="rocketlauncher"]');
  assert(launcher.disabled);
  assert(launcher.getAttribute('aria-label').includes('Requires Headquarters level 13'));
  const emp=q('[data-build="emplauncher"]');
  assert(emp.disabled);
  assert(emp.getAttribute('aria-label').includes('Requires Headquarters level 17'));
  assert(q('[data-build="landmine"]').disabled);
  assert(q('[data-build="landmine"]').getAttribute('aria-label').includes('Requires Headquarters level 2'));
  assert(q('[data-build="antitankmine"]').disabled);
  assert(q('[data-build="antitankmine"]').getAttribute('aria-label').includes('Requires Headquarters level 10'));
  assert(q('[data-build="empmine"]').disabled);
  assert(q('[data-build="empmine"]').getAttribute('aria-label').includes('Requires Headquarters level 21'));
  const before=json('state');
  q('[data-build="mortar"]').click();
  assert.deepEqual(json('state'),before);
  click('[data-category="army"]');
  assert.deepEqual(shown(),['radar','landingCraft','barracks','sculptor','statuestorage']);
  assert(q('[data-build="sculptor"]').getAttribute('aria-label').includes('Requires Headquarters level 5'));
  assert(q('[data-build="statuestorage"]').getAttribute('aria-label').includes('Requires Headquarters level 13'));
  assert(!q('[data-build="radar"]').disabled);
  assert(q('[data-build="radar"]').getAttribute('aria-label').includes('Free'));
  click('[data-category="decor"]');
  assert.deepEqual(shown(),['gardenBush','gardenBoulder','gardenOak','gardenPine','flowerbed','lantern','gardenPalm','gardenCypress','gardenBlossom','fountain']);
  const search=q('#catalogSearch');
  search.value='sawmill';
  search.dispatchEvent({type:'input'});
  assert.deepEqual(shown(),[]);
  assert.match(q('.catalog-empty').textContent,/No matches/);
  assert(tabs.every(tab=>tab.getAttribute('aria-pressed')==='false'));
  search.value='';
  search.dispatchEvent({type:'input'});
  assert.deepEqual(shown(),['gardenBush','gardenBoulder','gardenOak','gardenPine','flowerbed','lantern','gardenPalm','gardenCypress','gardenBlossom','fountain']);
  assert.equal(q('[data-category="decor"]').getAttribute('aria-pressed'),'true');
  search.value='wall';
  search.dispatchEvent({type:'input'});
  assert.deepEqual(shown(),['wall','barracks']);
  search.value='rocket';
  search.dispatchEvent({type:'input'});
  assert.deepEqual(shown(),['rocketlauncher']);
  click('[data-category="economy"]');
  assert.equal(search.value,'');
  settle(25);
  const images=g.ids.get('buildGrid').querySelectorAll('img');
  assert(images.every(i=>i.src.startsWith('data:image/png;base64,')));
  g.run("state.level=getBuilding('b3').l=10;UI.updateHUD()");
  settle(25);
  assert.equal(new Set(['goldstorage','woodstorage','stonestorage','ironstorage'].map(type=>q('[data-build="'+type+'"] img').src)).size,4);
  snapshot('desktop-catalog');
  const available=()=>g.document.querySelectorAll('.build-card:not(:disabled)').map(card=>card.dataset.build);
  g.run("state.level=getBuilding('b3').l=2;Object.assign(state.res,{gold:740,wood:2693,stone:1137,gems:0});UI.updateHUD()");
  assert.deepEqual(available(),['woodstorage','market']);
  assert.match(q('[data-build="market"]').textContent,/Not enough resources/);
  assert.deepEqual(shown().slice(0,3),['woodstorage','market','goldstorage']);
  q('[data-build="woodstorage"]').focus();
  g.run("state.res.gold=750;UI.updateHUD()");
  assert.deepEqual(available(),['woodstorage','market']);
  assert.equal(g.document.activeElement.dataset.build,'woodstorage');
});

test('Support shows the next landing craft berth when the current berths are full',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=2;state.landingCraft=[{berth:1,l:1},{berth:2,l:1}];Object.assign(state.res,{wood:6000,gold:7000,stone:2000})");
  click('#buildButton');
  click('[data-category="army"]');
  const craft=()=>q('[data-build="landingCraft"]');
  assert(craft().disabled&&craft().classList.contains('is-unavailable'));
  assert.match(craft().getAttribute('aria-label'),/More slots at Headquarters level 4/);
  assert.match(craft().textContent,/Berths 2 \/ 2/);

  g.run("state.level=getBuilding('b3').l=4;UI.updateHUD()");
  assert(!craft().disabled);
  assert.match(craft().textContent,/Berths 2 \/ 3/);
  g.run("state.landingCraft.push({berth:3,l:1});UI.updateHUD()");
  assert(craft().disabled);
  assert.match(craft().getAttribute('aria-label'),/More slots at Headquarters level 6/);
  g.run("state.level=getBuilding('b3').l=6;state.landingCraft.push({berth:4,l:1});UI.updateHUD()");
  assert(craft().disabled);
  assert.match(craft().getAttribute('aria-label'),/More slots at Headquarters level 9/);
  g.run("state.level=getBuilding('b3').l=20;state.landingCraft=harbourBerths.map(({id})=>({berth:id,l:1}));UI.updateHUD()");
  assert.equal(g.document.querySelector('[data-build="landingCraft"]'),null);
  reset();
});

test('catalogue choice opens placement with working validation and free cancellation',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=4");
  const before=json('state');
  click('#buildButton');
  click('[data-category="defense"]');
  click('[data-build="tower"]');
  assert(!g.run('UI.isModalOpen()'));
  assert.equal(g.run('selection'),'tower');
  assert(!g.ids.get('placementBar').hidden);
  assert.match(q('#placementBar .placement-preview img').src,/^data:image\/png;base64,/);
  assert.equal(q('#placementBar h2').textContent,'Watchtower');
  assert(q('#placementBar .placement-meta .cost-row'));
  assert(q('#placementBar .placement-duration'));
  q('#placementBar [data-ui-action="cancelPlacement"]').focus();
  g.run("const hall=getBuilding('b3');pending=[hall.x,hall.y];UI.updatePlacement()");
  assert(q('#placementBar [data-ui-action="confirm"]').disabled);
  assert(q('#placementBar .placement-hint.is-warning').textContent.length>0);
  assert.equal(g.document.activeElement.dataset.uiAction,'cancelPlacement');
  click('#placementBar [data-ui-action="confirm"]');
  assert.deepEqual(json('state'),before);
  click('#placementBar [data-ui-action="cancelPlacement"]');
  assert.equal(g.run('selection'),null);
  assert(g.ids.get('placementBar').hidden);
  assert.deepEqual(json('state'),before);
});

test('Build opens the layout editor and can return to the same path draft',()=>{
  reset();
  click('#settingsButton');
  assert(q('#catalogModes').hidden);
  click('#close');
  click('#buildButton');
  assert(!q('#catalogModes').hidden);
  assert.equal(q('#catalogBuild').getAttribute('aria-pressed'),'true');
  click('[data-category="defense"]');
  click('#catalogBuild');
  assert.equal(q('[data-category="economy"]').getAttribute('aria-pressed'),'true');
  click('#catalogEditLayout');
  assert(!g.run('UI.isModalOpen()'));
  assert(!q('#editWorkbench').hidden);
  assertFocus(q('#layoutTools [data-ui-arg=""]'));
  click('#layoutTools [data-ui-arg="draw"]');
  const tile=g.run(`(()=>{
    for(let y=40;y<54;y++)for(let x=15;x<34;x++)if(canEditPath(x,y,'draw'))return x+','+y;
  })()`);
  assert(tile);
  g.run(`commitPath([${JSON.stringify(tile)}])`);
  click('#editBuild');
  assert(g.run('UI.isCatalogOpen()'));
  click('#catalogEditLayout');
  assert.equal(g.run('editInfo().pathTool'),'draw');
  assert.equal(g.run('editInfo().moves'),1);
  assertFocus(q('#layoutTools [data-ui-arg="draw"]'));
  click('#editToolbar [data-ui-action="cancelEdit"]');
  assert(!g.run('editSession'));
  assert(json('state.paths').includes(tile));
});

test('Wood Storage offers a materials quote and shows the instant charge separately',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=2;Object.assign(state.res,{wood:100,gems:10});UI.updateHUD()");
  click('#buildButton');
  const card=q('[data-build="woodstorage"]');
  assert.match(card.textContent,/Not enough resources/);
  assert.doesNotMatch(card.textContent,/Instant available/);
  click('[data-build="woodstorage"]');
  const before=json('state.res');
  click('#placementBar [data-ui-action="confirm"]');
  assert.equal(q('#paneltitle').textContent,'Missing resources');
  assert.match(q('#panelbody').textContent,/^\s*220\s*Wood\s*$/);
  const buttons=q('#dialogFooter').querySelectorAll('button');
  assert.equal(buttons.length,1);
  assert.equal(buttons[0].textContent.trim(),'1');
  assert.equal(buttons[0].getAttribute('aria-label'),'Spend 1 crystal to build Wood Storage');
  assert.deepEqual(json('state.res'),before);
  click('#close');
  click('#placementBar [data-ui-action="instantPlacement"]');
  assert.match(q('#panelbody').textContent,/From your storage\s*100\s*Wood/);
  assert.match(q('#panelbody').textContent,/Skip construction time\s*7\s*Crystals/);
  assert.match(q('#panelbody').textContent,/Total crystals\s*8\s*Crystals/);
  click('[data-modal-index="1"]');
  assert.deepEqual(json('state.res'),{...before,wood:0,gems:2});
  assert(g.run("state.buildings.some(b=>b.type==='woodstorage'&&!b.buildEndsAt)"));
});

test('a production tick keeps the open build carousel position and its existing cards',()=>{
  reset();click('#buildButton');
  assert(g.ids.get('overlay').classList.contains('catalog-open'));
  const row=q('#buildGrid'),card=q('[data-build="mine"]');
  row.scrollLeft=310;
  g.run("getBuilding('b4').storedYield+=24;UI.updateHUD()");
  assert.equal(row.scrollLeft,310);
  assert.equal(q('[data-build="mine"]'),card);
  click('[data-category="defense"]');
  assert.equal(row.scrollLeft,0);
  assert.equal(q('[data-category="defense"]').getAttribute('aria-pressed'),'true');
  assert(q('[data-build="mortar"]').getAttribute('aria-label').includes('Requires Headquarters level 4'));
});

test('Enter on focused Cancel keeps native button behavior and cannot confirm spending',()=>{reset();g.run("state.level=getBuilding('b3').l=4");click('#buildButton');click('[data-category="defense"]');click('[data-build="tower"]');const before=json('state'),cancel=q('#placementBar [data-ui-action="cancelPlacement"]');cancel.focus();const prevented=g.run(`(()=>{const target=document.querySelector('#placementBar [data-ui-action="cancelPlacement"]'),event={type:'keydown',key:'Enter',target};window.dispatchEvent(event);return !!event.defaultPrevented})()`);assert.equal(prevented,false);assert.deepEqual(json('state'),before);assert.equal(g.run('selection'),'tower');cancel.click();assert.equal(g.run('selection'),null);assert.deepEqual(json('state'),before)});

test('Headquarters previews use cutout troops at 5 and announce Clans at 6',()=>{
  reset();
  for(const level of [4,5]){
    g.run("activeB=getBuilding('b3');activeB.l=state.level="+level+";UI.selectBuilding(activeB)");
    click('#spotActions [data-ui-action="buildingUpgrade"]');
    settle();
    if(level===4){
      assert.equal(q('.hq-unlock-art .unlock-troop').src,g.run('troopArtwork.Bazooka.previews'));
      assert(!q('.hq-unlocks').textContent.includes('Clans'));
    }else assert(q('.hq-unlocks').textContent.includes('Clans'));
    reset();
  }
});

test('the Headquarters level 4 preview shows Medkit artwork and keeps dock and population changes out of the unlocks',()=>{
  reset();
  g.run("activeB=getBuilding('b3');activeB.l=state.level=3;UI.selectBuilding(activeB)");
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  settle();
  assert.equal(g.ids.get('paneltitle').textContent,'Upgrade Headquarters to level 4');
  const medkit=g.document.querySelectorAll('.hq-unlocks li').find(tile=>tile.querySelector('strong').textContent==='Medkit');
  assert.equal(medkit.querySelector('img.gunboat-ability-art').src,g.run('gunboatArtwork.medkit'));
  assert.doesNotMatch(q('.hq-unlocks').textContent,/Harbour upgrade|Population limit|residents/i);
});

test('confirmed upgrades send the paid resources from the HUD and roll down the counters',()=>{
  reset();
  g.run("activeB=getBuilding('b3');UI.selectBuilding(activeB)");
  const opener=q('#spotActions [data-ui-action="buildingUpgrade"]');
  opener.focus();
  opener.click();
  settle();
  assert.equal(g.ids.get('paneltitle').textContent,'Upgrade Headquarters to level 2');
  assert(q('.hq-upgrade-panel'));
  assert.equal(q('.building-panel .stat-gain').textContent,'+672');
  assert.equal(q('.hq-storage h3').textContent,'Storage gains');
  assert.deepEqual(g.document.querySelectorAll('.hq-storage dd').map(value=>value.textContent),[
    '+5,000 · 15,000 after upgrade','+5,000 · 15,000 after upgrade',
  ]);
  for(const value of ['Health','2,400','3,072','Unlocks at Headquarters 2','Wood Storage']){
    assert(g.ids.get('panelbody').textContent.includes(value),value);
  }
  const sections=g.ids.get('panelbody').children;
  assert(sections.at(-2).classList.contains('hq-upgrade-overview'));
  assert(q('.hq-upgrade-details .hq-unlocks .hq-unlock-art img'));
  assert(sections.at(-1).classList.contains('building-upgrade'));
  assert(!g.document.querySelector('.hq-unlocks details'));
  assert(q('.building-panel [data-ui-action="instantUpgrade"]'));
  assert.equal(g.document.querySelectorAll('.building-upgrade .work-price').length,1);
  assert.doesNotMatch(g.ids.get('panelbody').textContent,/Skip 5m/);
  assert(q('.hq-upgrade-model img').src.startsWith('data:image/png'));
  snapshot('desktop-upgrade');
  const before=json('state.res'),cost=json('upgradeInfo(activeB).cost');
  const start=g.run('performance.now()');
  const realPerformance=g.context.performance;
  let balances;
  try{
    // Measure the animation from the upgrade itself, regardless of CPU time spent rendering its controls.
    g.context.performance={now:()=>start};
    click('.building-panel [data-ui-action="upgrade"]');
    assert(!g.run('UI.isModalOpen()'));
    assert(g.run("getBuilding('b3').buildEndsAt>Date.now()"));
    for(const k of Object.keys(before))assert.equal(g.run(`state.res.${k}`),before[k]-(cost[k]||0));
    assert.deepEqual(json('resourceFlights.map(f=>[f.type,f.amount,f.outgoing])'),Object.entries(cost).map(([type,amount])=>[type,amount,true]));
    assert(q('#spotActions [data-ui-action="finishJob"]'));
    assert.equal(g.document.activeElement.dataset.uiAction,'finishJob');
    assert.equal(q('#resourceStatus').textContent,'Headquarters upgrade started.');
    balances=[displayedBalance('wood'),...[55,105,170,260].map(ms=>{
      g.run(`drawResourceEffects(${start+ms})`);
      return displayedBalance('wood');
    })];
  }finally{g.context.performance=realPerformance;}
  assert.equal(balances[0],before.wood);
  assert(balances.slice(1).every((value,i)=>value<balances[i]),JSON.stringify(balances));
  assert.equal(balances.at(-1),before.wood-cost.wood);
  click('#spotActions [data-ui-action="finishJob"]');
  assert(q('.job-dialog').textContent.includes('Time remaining'));
  assert(!g.document.querySelector('.building-panel [data-ui-action="upgrade"]'));
});
test('busy builders offer a priced finish only after tapping the normal Upgrade button',()=>{
  reset();
  g.run(`state.res.gems=100;state.res.wood=10000;
    Object.assign(getBuilding('b6'),{upgradeTo:2,buildEndsAt:Date.now()+180000,jobDuration:180000});
    activeB=getBuilding('b3');UI.selectBuilding(activeB)`);
  const before=json('state.res'),cost=json('upgradeInfo(activeB).cost');
  const gems=g.run("finishJobInfo(getBuilding('b6')).cost.gems");
  const open=()=>{
    click('#spotActions [data-ui-action="buildingUpgrade"]');
    assert(q('.upgrade-start').classList.contains('affordable'));
    assert(!q('.upgrade-start').disabled);
    assert(!q('#panelbody').textContent.includes('Upgrade unavailable'));
    click('.upgrade-start');
    assert.equal(q('#paneltitle').textContent,'Builders are busy');
    assert.match(q('.builder-handoff').textContent,/Sawmill.*Headquarters/);
    assert(q('.job-finish-price').textContent.includes(String(gems)));
  };
  open();
  click('[data-modal-index="0"]');
  assert.deepEqual(json('state.res'),before);
  open();
  click('[data-modal-index="1"]');
  assert(g.run("getBuilding('b6').l===2&&getBuilding('b3').upgradeTo===2&&builderInfo().used===1"));
  assert.equal(g.run('state.res.gems'),before.gems-gems);
  assert.equal(g.run('state.res.wood'),before.wood-cost.wood);
});
test('Watchtower Info shows its current stats, while Upgrade explains the requirement',()=>{
  reset();
  g.run("const testTower=getBuilding('b9');testTower.l=3;selectMapBuilding(testTower)");
  assert.deepEqual(g.document.querySelectorAll('#spotActions button').map(control=>control.dataset.uiAction),['buildingInfo','buildingUpgrade']);
  click('#spotActions [data-ui-action="buildingInfo"]');
  assert(q('.building-info-panel .building-preview-label').textContent.includes('Level 3'));
  assert(q('.building-info-panel .building-description'));
  const stats=q('.building-panel .building-stats').textContent;
  assert.match(stats,/Health2,010/);
  assert.match(stats,/Damage \/ sec48/);
  assert.match(stats,/RangeMedium/);
  assert(!g.document.querySelector('.building-panel .stat-gain, .building-panel .building-upgrade'));
  g.run('UI.refreshSelection()');
  assert(q('.building-info-panel'));
  click('#close');
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  assert(q('.building-upgrade-panel .stat-gain'));
  assert(!g.document.querySelector('.building-panel [data-ui-action="upgrade"], .building-panel [data-ui-action="instantUpgrade"]'));
  assert(q('.building-panel .requirement-note').textContent.includes('Requires Headquarters level 4'));
  assert.match(q('.building-panel .building-stats').textContent,/RangeMedium/);
  assert(!g.document.querySelector('.building-panel .building-tools'));
  g.run("testTower.l=buildingLevelCap('tower');UI.refreshSelection()");
  click('#close');
  assert.deepEqual(g.document.querySelectorAll('#spotActions button').map(control=>control.dataset.uiAction),['buildingInfo']);
  click('#spotActions [data-ui-action="buildingInfo"]');
  assert(q('.building-panel .building-max').textContent.includes('Maximum level reached'));
  assert(q('.building-panel .building-preview-label').textContent.includes('Level 15'));
  assert(!g.document.querySelector('.building-panel .stat-gain'));
  assert(!g.document.querySelector('.building-panel .building-tools'));
});

test('the highlighted stopwatch opens a live timer even with no crystals',()=>{
  reset();
  g.run("state.res.gems=0;activeB=getBuilding('b3');UI.selectBuilding(activeB);A.upgrade('b3',1)");
  assert.deepEqual(q('#spotActions').querySelectorAll('button').map(control=>control.dataset.uiAction),['finishJob','cancelJob']);
  const timer=q('#spotActions [data-ui-action="finishJob"]');
  assert(timer.classList.contains('spot-primary')&&!timer.disabled);
  timer.click();
  assert(g.run('UI.isModalOpen()'));
  assert(g.ids.get('paneltitle').textContent.includes('Finish Headquarters'));
  assert.match(q('.job-dialog').textContent,/Time remaining/);
  assert(q('#dialogFooter [data-modal-index="1"]').disabled);
  assert.equal(q('.job-finish-reason').textContent,'Not enough crystals');
  const before=q('.job-dialog [data-countdown]').textContent;
  g.tick(60_000);
  assert.notEqual(q('.job-dialog [data-countdown]').textContent,before);
  g.run('state.res.gems=50;UI.updateHUD()');
  const gems=g.run('state.res.gems'),cost=g.run("finishJobInfo(getBuilding('b3')).cost.gems");
  assert(!q('#dialogFooter [data-modal-index="1"]').disabled);
  confirm();
  assert.equal(g.run("getBuilding('b3').l"),2);
  assert.equal(g.run('state.res.gems'),gems-cost);
  assert.equal(g.run('builderInfo().used'),0);
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  assert(!g.ids.get('panelbody').querySelector('.job-card'));
});

test('the X confirms a half refund before cancelling a Residence upgrade',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=3;A.upgrade('b1',1)");
  const gold=g.run('state.res.gold'),wood=g.run('state.res.wood'),cost=json("getBuilding('b1').jobCost");
  click('#spotActions [data-ui-action="cancelJob"]');
  assert.equal(q('#paneltitle').textContent,'Stop upgrading Residence?');
  assert(q('#panelbody').textContent.includes('50% of the original cost'));
  click('#dialogFooter [data-modal-index="0"]');
  assert.equal(g.run("getBuilding('b1').upgradeTo"),2);
  click('#spotActions [data-ui-action="cancelJob"]');confirm();
  assert.equal(g.run("getBuilding('b1').l"),1);
  assert.equal(g.run('builderInfo().used'),0);
  assert.equal(g.run('state.res.gold'),gold+Math.floor((cost.gold||0)/2));
  assert.equal(g.run('state.res.wood'),wood+Math.floor((cost.wood||0)/2));
  assert(q('#spotActions [data-ui-action="buildingInfo"]'));
});

test('decorations have Info and Store outside edit mode and can be restored later',()=>{
  reset(); const [x,y]=freeTile('fountain');
  g.run('state.buildings.push({id:"b990",type:"fountain",x:'+x+',y:'+y+',l:1,r:0,storedYield:0,lastProducedAt:Date.now()});syncLookups();markWorld();UI.selectBuilding(getBuilding("b990"));');
  assert.deepEqual(q('#spotActions').querySelectorAll('[data-ui-action]').map(e=>e.dataset.uiAction),['buildingInfo','stash']);
  click('#spotActions [data-ui-action="buildingInfo"]');
  assert.doesNotMatch(q('#panelbody').textContent,/\bHealth\b/);
  assert.match(q('#panelbody').textContent,/Troops can walk through this/);
  assert(g.run('captureHomePracticeArt().scenery.some(a=>a.type==="fountain"&&a.battleDecoration)'));
  click('#panelbody [data-ui-action="stash"]');
  assert(g.run('validateVillage(JSON.parse(JSON.stringify(state))).buildings.find(b=>b.id==="b990").stored'));
  assert(!g.run('captureHomePracticeArt().scenery.some(a=>a.type==="fountain")'));
  g.run('enterEdit()');click('#layoutStorage');click('#storedTray [data-ui-action="restore"][data-ui-arg="b990"]');
  assert.equal(g.run('moving.id'),'b990');
  assert(g.run('place('+x+','+y+')'));
  assert(!g.run('getBuilding("b990",true).stored'));
  assert(g.run('captureHomePracticeArt().scenery.some(a=>a.type==="fountain"&&a.battleDecoration)'));
  assert(g.run('Object.keys(types).filter(t=>types[t].category==="decor").every(isRaidDecoration)'));
});

test('stored tray restores the actual levelled building and placement autosaves its new position',()=>{reset();g.run("getBuilding('b9').l=3");const before=json('state.res');click('#buildButton');click('#catalogEditLayout');assert(!g.ids.get('editWorkbench').hidden);g.run("activeB=getBuilding('b9');UI.showBuilding(activeB)");click('.building-panel [data-ui-action="stash"]');assert(g.ids.get('storedTray').hidden);click('#layoutStorage');assert(!g.ids.get('storedTray').hidden);assert.equal(g.ids.get('storedTray').querySelectorAll('.stored-item').length,1);assert(!g.document.querySelector('#editToolbar [data-ui-action="applyEdit"]'));click('#storedTray [data-ui-action="restore"]');assert.equal(g.run('moving.id'),'b9');assert(!g.document.querySelector('#placementBar [data-ui-action="confirm"]'));const p=freeTile('tower',"getBuilding('b9')");g.clickGrid(...p);assert(g.ids.get('storedTray').hidden);assert.deepEqual(json("[getBuilding('b9',true).x,getBuilding('b9',true).y]"),p);click('#editToolbar [data-ui-action="cancelEdit"]');assert.equal(g.run('editSession'),null);assert.equal(g.run("getBuilding('b9').l"),3);assert.deepEqual(json("[getBuilding('b9').x,getBuilding('b9').y]"),p);assert.deepEqual(json('state.res'),before)});

test('the gem chest beside Build claims gold and gems and displays the next reset',()=>{
  reset();
  const chest=q('#dailyRewardButton'),dot=q('#dailyRewardDot');
  assert.equal(chest.parentElement.id,'mainDock');
  assert(chest.querySelector('.fi-dailyChest'));
  assert(!dot.hidden);
  const before=json('state.res'),reward=json('dailyRewardInfo().reward');
  chest.click();
  assert.equal(q('#paneltitle').textContent,'Daily reward');
  assert(!g.document.querySelector('[data-ui-action="rewardCode"]'));
  assert(q('.daily-reward-prize.prize-gold .fi-gold'));
  assert(q('.daily-reward-prize.prize-gems .fi-gems'));
  const claim=q('[data-ui-action="claimDailyReward"]');
  claim.click();
  assert.deepEqual(json('state.res'),{...before,gold:before.gold+reward.gold,gems:before.gems+reward.gems});
  assert(dot.hidden);
  assert.match(q('.daily-reward-claimed').textContent,/Claimed today/);
  assert.equal(Number(q('.daily-reward-note time').dataset.countdown),g.run('dailyQuestResetAt(dailyQuestDay())'));
  assert(!g.document.querySelector('[data-ui-action="claimDailyReward"]'));
});

test('Redeem code opens from Island settings and returns to Settings',()=>{
  reset();click('#settingsButton');click('[data-settings-tab="island"]');
  click('[data-settings-section="island"] [data-ui-action="rewardCode"]');
  assert.equal(q('#paneltitle').textContent,'Redeem code');
  click('[data-ui-action="settings"]');
  assert.equal(q('#paneltitle').textContent,'Settings');
  assert.equal(q('.settings-board').dataset.settingsActive,'island');
  assert(q('[data-ui-action="rewardCode"]'));
});

test('the four daily quest cards show the reset time, keep focus, and grant a reward once',()=>{
  reset();
  g.run('for(const step of state.dailyQuests.quests[0].steps)step.progress=step.target;UI.updateHUD()');
  assert(!g.ids.get('goalDot').hidden);
  assert(!q('#questNotice').hidden);
  assert.equal(q('#questNoticeTitle').textContent,'Quest complete');
  assert.match(q('#questNoticeDetail').textContent,/Reward ready/);
  click('#objectivesButton');
  assert.equal(q('#paneltitle').textContent,'Daily Quests');
  assert.equal(g.document.querySelectorAll('.goal-card').length,4);
  assert(g.document.querySelectorAll('[role="progressbar"]').length>4);
  assert(q('#dailyQuestCountdown').textContent.endsWith('left'));
  assert.equal(Date.parse(q('#dailyQuestCountdown').getAttribute('datetime')),g.run('dailyQuestResetAt(state.dailyQuests.day)'));
  const claimSelector='[data-ui-action="claimDailyQuest"]';
  const claim=q(claimSelector);
  assert(!claim.disabled);
  claim.focus();
  g.run('getBuilding("b4").storedYield+=10;UI.updateHUD()');
  assert.equal(q(claimSelector),claim);
  assertFocus(claim);

  const before=json('state.res'),reward=json('dailyQuestReward(state.dailyQuests.quests[0],state.dailyQuests.level)');
  claim.getBoundingClientRect=()=>({left:450,top:280,width:120,height:50});
  claim.click();
  for(const key of Object.keys(before))assert.equal(g.run(`state.res.${key}`),before[key]+(reward[key]||0));
  const flights=json('resourceFlights');
  assert.deepEqual(Object.fromEntries(flights.map(f=>[f.type,f.amount])),reward);
  for(const f of flights){
    assert.equal(f.viewport,true);
    assert.deepEqual(f.origin,[510,305]);
    assert.equal(displayedBalance(f.type),before[f.type]);
  }
  const first=flights[0].started,last=Math.max(...flights.map(f=>f.started+f.duration+f.count*f.gap));
  g.run(`drawResourceEffects(${first+150})`);
  assert(!q('#rewardEffects').hidden);
  g.run(`drawResourceEffects(${last});drawResourceEffects(${last+230})`);
  for(const [key,value] of Object.entries(reward))assert.equal(displayedBalance(key),before[key]+value);
  assert(q('#rewardEffects').hidden);
  assert(g.run('state.dailyQuests.quests[0].claimed'));
  const completed=json('state.res');
  claim.click();
  assert.deepEqual(json('state.res'),completed);
  assert(g.ids.get('panelbody').textContent.includes('Claimed'));
  assert(q('#goalDot').hidden);
  g.tick(4100);
  assert(q('#questNotice').hidden);
  g.run('UI.updateHUD()');
  assert(q('#questNotice').hidden);
});

test('settings persist the Low graphics preset and restore animation on High',()=>{
  reset();click('#settingsButton');
  click('[data-ui-action="quality"][data-ui-arg="balanced"]');
  assert.equal(g.run('qualityMode'),'balanced');
  click('[data-ui-action="quality"][data-ui-arg="low"]');
  assert.equal(g.run('qualityMode'),'low');
  assert.equal(g.run('ambientMotion'),false);
  assert.equal(JSON.parse(g.storage.get('frontier-visual-settings')).quality,'low');
  click('[data-ui-action="quality"][data-ui-arg="high"]');
  assert.equal(g.run('qualityMode'),'high');
  assert.equal(g.run('ambientMotion'),true);
});

test('the UI size slider saves and restores its setting without moving the camera',()=>{
  reset();click('#settingsButton');
  const slider=q('#uiSizeSlider'),layer=q('#interfaceLayer'),camera=json('[camera,scale,width,height]');
  const zoom=()=>Number(layer.style.getPropertyValue('--ui-zoom'));
  assert.equal(slider.getAttribute('min'),'50');assert.equal(slider.getAttribute('max'),'150');
  assert.equal(q('#uiSizeValue').textContent,'100%');assert.equal(zoom(),1.017);
  function adjust(size){slider.value=String(size);slider.dispatchEvent({type:'input'});slider.dispatchEvent({type:'change'});}
  adjust(50);assert.equal(zoom(),.509);assert.equal(q('#uiSizeValue').textContent,'50%');
  adjust(150);assert.equal(zoom(),1.526);assert.equal(slider.getAttribute('aria-valuetext'),'150%');
  assert.deepEqual(json('[camera,scale,width,height]'),camera);
  assert.deepEqual(JSON.parse(g.storage.get('frontier-visual-settings')),{quality:'high',uiSize:150});
  const reopened=loadGame(file,{now:NOW,saved:Object.fromEntries(g.storage)});
  assert.equal(q('#interfaceLayer',reopened).style.getPropertyValue('--ui-zoom'),'1.526');
  click('#settingsButton',reopened);
  assert.equal(q('#uiSizeSlider',reopened).value,'150');
  adjust(100);
  click('#close');click('#gemsCard');
  assert.equal(zoom(),1.017);
  assert(q('#hudRoot').inert);
});

test('desktop HUD grows with the viewport without crowding short windows',()=>{
  const desk=loadGame(file,{now:NOW,width:1280,height:800,dpr:1,saved:existingVillage});
  const setting=desk.storage.get('frontier-visual-settings');
  for(const [width,height,expected] of [[1280,800,1.017],[960,900,1.22],[683,700,1.166],[640,700,1.028],[960,540,1.035],[1920,1080,1.342],[3440,1440,1.65],[3840,2160,1.65],[2560,640,.945],[1280,800,1.017]]){
    desk.run('window.innerWidth='+width+';window.innerHeight='+height+';window.dispatchEvent({type:"resize"})');
    assert.equal(Number(q('#interfaceLayer',desk).style.getPropertyValue('--ui-zoom')),expected);
  }
  assert.equal(desk.storage.get('frontier-visual-settings'),setting);
});

test('phone UI size adapts to viewport height while retaining the saved percentage',()=>{
  const phone=loadGame(file,{now:NOW,width:844,height:390,touch:true,saved:existingVillage});
  const zoom=()=>Number(q('#interfaceLayer',phone).style.getPropertyValue('--ui-zoom'));
  assert.equal(zoom(),.805);
  click('#settingsButton',phone);
  const slider=q('#uiSizeSlider',phone);
  slider.value='125';
  slider.dispatchEvent({type:'change'});
  assert.equal(zoom(),1.006);
  phone.run("window.innerWidth=640;window.innerHeight=320;window.dispatchEvent({type:'resize'})");
  assert.equal(zoom(),.933);
  assert.equal(q('#uiSizeValue',phone).textContent,'125%');
  assert.equal(JSON.parse(phone.storage.get('frontier-visual-settings')).uiSize,125);
  phone.run("window.innerWidth=390;window.innerHeight=844;window.dispatchEvent({type:'resize'})");
  assert.equal(zoom(),1.006);
  assert(phone.run('gameViewport.sideways'));
});

test('music and effects have independent mute controls that survive reload',()=>{
  reset();click('#settingsButton');
  const music=q('#musicVolume'),effects=q('#effectsVolume');
  const initialMusic=g.run("GameAudio.volume('music')"),initialEffects=g.run("GameAudio.volume('effects')");
  try{
    music.value='0';music.dispatchEvent({type:'input'});
    assert.equal(q('#musicVolumeValue').textContent,'Muted');
    assert.equal(+effects.value,initialEffects);
    effects.value='41';effects.dispatchEvent({type:'input'});
    assert.equal(q('#effectsVolumeValue').textContent,'41%');
    const reopened=loadGame(file,{now:NOW,saved:Object.fromEntries(g.storage)});
    click('#settingsButton',reopened);
    assert.equal(q('#musicVolume',reopened).value,'0');
    assert.equal(q('#effectsVolume',reopened).value,'41');
  }finally{
    g.run(`GameAudio.setVolume('music',${initialMusic});GameAudio.setVolume('effects',${initialEffects})`);
    reset();
  }
});

test('each storage panel shows the correct meter, producers, or unlimited balance',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=10;state.res.iron=620;UI.updateHUD()");
  const caps=json('resourceCaps()');
  for(const [key,amount,cap,label,sources] of [
    ['gold',6584,caps.gold,'Gold',3],['wood',1500,caps.wood,'Wood',1],['wheat',0,20000,'Wheat',1],['stone',1200,caps.stone,'Stone',1],
    ['iron',620,caps.iron,'Iron',0],['gems',25,null,'Crystals',0]
  ]){
    const href='#material-icon-'+key;
    assert.equal(q('#'+key+'Card .resource-art use').getAttribute('href'),href);
    assert(q(href).getAttribute('href').startsWith('data:image/webp;base64,'));
    click('#'+key+'Card');
    assert.equal(q('#paneltitle').textContent,label+' stores');
    assert(q('#dialogPanel.resource-panel'));
    assert.equal(q('#dialogIcon use').getAttribute('href'),href);
    assert.equal(q('.storage-art use').getAttribute('href'),href);
    assert.equal(Number(q('.resource-sheet .storage-balance').textContent.replace(/,/g,'')),amount);
    const meter=g.document.querySelector('.storage-meter');
    if(cap){
      assert.equal(meter.getAttribute('aria-valuemax'),String(cap));
      assert.equal(meter.getAttribute('aria-valuenow'),String(amount));
      assert(q('.storage-production').textContent.includes('/ hr'));
      if(key!=='wheat')assert.equal(q('.storage-capacity-sources .storage-line strong').textContent,cap.toLocaleString('en-GB'));
    }else{
      assert.equal(meter,null);
      assert(q('.storage-unlimited').textContent.includes('Unlimited storage'));
    }
    const rows=g.document.querySelectorAll('.stored-resource');
    assert.equal(rows.length,sources);
    if(sources){
      assert(rows.every(row=>row.querySelector('img').src.startsWith('data:image/png')));
      assert(rows.every(row=>row.querySelector('.storage-source-amount use').getAttribute('href')===href));
      assert(q('.storage-actions .storage-collect'));
    }
    if(key==='gold'){
      assert(rows.some(row=>row.textContent.includes('Gold Mine')));
      assert(rows.every(row=>!row.textContent.includes('Stone Quarry')));
    }
    if(key==='stone'){
      assert(rows.some(row=>row.textContent.includes('Stone Quarry')));
      assert(q('.resource-sheet').textContent.includes('Build a Market'));
    }
    if(key==='gems'||key==='stone')assert(q('.storage-actions [data-ui-action="dailyQuests"]'));
    click('#close');
  }
  const marketTile=freeTile('market');
  g.run(`state.buildings.push({id:'b981',type:'market',x:${marketTile[0]},y:${marketTile[1]},l:1,r:0,storedYield:0});
    markWorld();state.res.wheat=5000;state.res.wood=6000;advanceSimulation()`);
  assert(g.run("showsResourceBubble(getBuilding('b981'))"));
  const offer=json('marketplaceOffers(state.marketplace)[0]'),stock=json('state.res');
  click('#stoneCard');click('[data-ui-action="marketplace"]');
  assert.equal(q('#paneltitle').textContent,'Marketplace');
  assert.equal(g.document.querySelectorAll('.market-offer').length,3);
  assert.equal(Date.parse(q('#marketplaceCountdown').getAttribute('datetime')),g.run('dailyQuestResetAt(state.marketplace.day)'));
  click('[data-ui-action="tradeAtMarket"][data-ui-arg="0"]');
  assert.equal(g.run('state.res.stone'),stock.stone+offer.amount);
  assert.equal(g.run('state.res.'+offer.payment),stock[offer.payment]-offer.price);
  assert.equal(q('.market-offer-count').textContent,'2 of 3 left');
  click('#close');
  assert(!g.run("showsResourceBubble(getBuilding('b981'))"));
  assert(g.run('normalizeMarketplace(state.marketplace,Date.now()).seen'));
  g.run("activeB=getBuilding('b981');UI.selectBuilding(activeB)");
  assert(!g.document.querySelector('#spotActions [data-ui-action="collect"]'));
  click('#spotActions [data-ui-action="marketplace"]');
  assert.equal(q('.market-offer-count').textContent,'2 of 3 left');
  click('#close');
  g.run("activeB=null;UI.hideSelection()");
  const midnight=g.run('dailyQuestResetAt(state.marketplace.day)');
  assert(!g.run(`showsResourceBubble(getBuilding('b981'),${midnight}-1)`));
  assert(g.run(`showsResourceBubble(getBuilding('b981'),${midnight})`));
  g.run(`advanceSimulation(${midnight})`);
  assert(g.run("showsResourceBubble(getBuilding('b981'))"));
  g.run("UI.showMarketplace()");
  assert.equal(q('.market-offer-count').textContent,'3 of 3 left');
  click('#close');
  assert(!g.run("showsResourceBubble(getBuilding('b981'))"));
});

test('resource panel rolls the counter up after the incoming resources reach the HUD',()=>{
  reset();g.run("getBuilding('b1').storedYield=84");click('#goldCard');
  assert(g.run('UI.isModalOpen()'));
  assert(g.ids.get('panelbody').textContent.includes('10,000'));
  click('#panelbody [data-ui-action="collectResource"][data-ui-arg="gold"]');
  assert(!g.run('UI.isModalOpen()'));
  assert.equal(g.run('state.res.gold'),6812);
  assert.equal(g.ids.get('gold').textContent,'6,584');
  assert.equal(g.run('resourceFlights.length'),2);
  assert(g.run("resourceFlights.every(f=>f.type==='gold'&&!f.outgoing&&f.duration>=1100)"));
  assert.deepEqual(json('resourceFlights.map(f=>f.amount).sort((a,b)=>a-b)'),[84,144]);
  assert.equal(g.run("getBuilding('b6').storedYield"),108);
  const [first,last]=json('resourceFlights.map(f=>f.started+f.duration).sort((a,b)=>a-b)');
  g.run(`drawResourceEffects(${first-15})`);
  assert.equal(g.ids.get('gold').textContent,'6,584');
  g.run(`drawResourceEffects(${first+1});drawResourceEffects(${first+65})`);
  assert(displayedBalance('gold')>6584&&displayedBalance('gold')<6812);
  g.run(`drawResourceEffects(${Math.max(first+66,last+1)});drawResourceEffects(${last+500})`);
  assert.equal(g.ids.get('gold').textContent,'6,812');
  assert.equal(g.run('resourceFlights.length'),0);
  click('#gemsCard');
  assert(g.ids.get('panelbody').textContent.includes('Unlimited storage'));
  assert(!g.ids.get('gemsTrack'));
});

test('spending during a collection rolls both changes and settles at the saved balance',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=4;getBuilding('b1').storedYield=84");
  const before=g.run('state.res.gold'),cost=g.run("upgradeInfo(getBuilding('b7')).cost.gold");
  click('#goldCard');
  click('#panelbody [data-ui-action="collectResource"][data-ui-arg="gold"]');
  const earned=g.run('state.res.gold')-before;
  g.run("activeB=getBuilding('b7');UI.selectBuilding(activeB)");
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  click('.upgrade-start');
  assert.equal(g.run('state.res.gold'),before+earned-cost);
  const [first,last]=json('resourceFlights.filter(f=>!f.outgoing).map(f=>f.started+f.duration).sort((a,b)=>a-b)');
  g.run(`drawResourceEffects(${first-5})`);
  assert.equal(displayedBalance('gold'),before-cost);
  g.run(`drawResourceEffects(${first+1});drawResourceEffects(${Math.max(first+2,last+1)});drawResourceEffects(${last+550})`);
  assert.equal(displayedBalance('gold'),before+earned-cost);
  assert(!g.storage.has('frontier-strategy-v11'));
});

test('resource panel production counts refresh without stealing its focused action',()=>{reset();click('#goldCard');settle();g.tick(1000);settle();const target=q('#panelbody [data-ui-action="collectResource"][data-ui-arg="gold"]');target.focus();const before=g.ids.get('panelbody').querySelectorAll('.stored-resource strong').map(n=>Number(n.textContent.replace(/,/g,'')));g.tick(30000);settle();const shown=g.ids.get('panelbody').querySelectorAll('.stored-resource strong').map(n=>Number(n.textContent.replace(/,/g,''))),actual=json("state.buildings.filter(b=>types[b.type].yield==='gold').map(b=>b.storedYield)");assert.deepEqual(shown,actual);assert.notDeepEqual(shown,before);assert.equal(g.document.activeElement.dataset.uiAction,'collectResource');assert.equal(g.document.activeElement.dataset.uiArg,'gold');return {before,shown}});

test('Wheat has its own HUD card, producer list and collect action',()=>{
  reset();g.run("state.level=getBuilding('b3').l=6;UI.updateHUD()");click('#wheatCard');
  assert.equal(g.ids.get('paneltitle').textContent,'Wheat stores');
  assert(g.ids.get('panelbody').textContent.includes('Farm'));
  click('#panelbody [data-ui-action="collectResource"][data-ui-arg="wheat"]');
  assert.equal(g.run('state.res.wheat'),108);
  assert.equal(g.run('state.res.gold'),6584);
});

test('open catalogue re-enables construction when its occupied builders finish',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=8;state.res.gold=20000;state.res.wood=10000;state.res.stone=10000");
  for(let i=0;i<2;i++){
    g.run("A.build('tower')");
    const p=freeTile();
    g.run('pending='+JSON.stringify(p)+';A.confirm()');
  }
  click('#buildButton');
  click('[data-category="defense"]');
  const status=q('.catalog-builder-status[role="status"]');
  assert.equal(status.getAttribute('aria-atomic'),'true');
  assert.equal(status.querySelector('.fi-builder').getAttribute('aria-hidden'),'true');
  assert.equal(q('#catalogBuilderCount').textContent,'0 of 2 free');
  assert(q('[data-build="tower"]').disabled);
  g.tick(g.run("types.tower.buildSeconds")*1000);
  assert(!q('[data-build="tower"]').disabled);
  assert.equal(q('#catalogBuilderCount').textContent,'2 of 2 free');
  assert.deepEqual(json('[builderInfo().free,builderInfo().total]'),[2,2]);
});

test('Audio settings retain the volume sliders and wrap modal focus without a credits link',()=>{
  reset();
  q('#settingsButton').focus();
  click('#settingsButton');
  click('[data-settings-tab="audio"]');
  settle();
  const close=q('#close'),audio=q('[data-settings-section="audio"]'),effects=q('#effectsVolume');
  assert(audio.contains(q('#musicVolume'))&&audio.contains(effects));
  assert.equal(audio.querySelector('a'),null);
  assert.equal(g.document.activeElement.id,'close');
  g.document.dispatchEvent({type:'keydown',key:'Tab',shiftKey:true,target:close});
  const changelog=q('[data-ui-action="changelog"]');
  assertFocus(changelog);
  g.document.dispatchEvent({type:'keydown',key:'Tab',target:changelog});
  assert.equal(g.document.activeElement.id,'close');
  const before=json('state');
  g.document.dispatchEvent({type:'keydown',key:'Escape',target:close});
  assert(!g.run('UI.isModalOpen()'));
  assert.equal(g.document.activeElement.id,'settingsButton');
  assert.deepEqual(json('state'),before);
});

test('a closing Build menu releases focus and a quick reopen cancels its exit',()=>{
  reset();
  const panel=q('#dialogPanel'),overlay=q('#overlay'),build=q('#buildButton'),animations=[];
  panel.animate=()=>{
    let finish;
    const animation={cancelled:false,finished:new Promise(resolve=>{finish=resolve;}),cancel(){this.cancelled=true;finish();}};
    animations.push(animation);
    return animation;
  };
  try{
    build.focus();
    build.click();
    assert.equal(animations.length,1);
    settle();
    assert.equal(g.document.activeElement.id,'close');
    click('#close');
    assert.equal(animations.length,2);
    assert(animations[0].cancelled);
    assert(!overlay.hidden&&overlay.inert);
    assert(!g.run('UI.isModalOpen()'));
    assertFocus(build);
    build.click();
    assert(animations[1].cancelled);
    assert(!overlay.inert);
    assert(g.run('UI.isCatalogOpen()'));
    g.run('UI.updateHUD()');
    assert.equal(animations.length,3);
  }finally{
    delete panel.animate;
    reset();
  }
});

test('all live SVG IDs are unique and every paint reference resolves',()=>{reset();click('#buildButton');const svgs=g.document.querySelectorAll('svg'),ids=new Set(),refs=[];for(const svg of svgs){for(const e of svg.querySelectorAll('[id]')){assert(!ids.has(e.id),'Duplicate SVG ID '+e.id);ids.add(e.id)}for(const m of svg.outerHTML.matchAll(/url\(#([^)]+)\)/g))refs.push(m[1]);}assert(refs.length>0);assert(ids.size>0);assert(refs.every(x=>ids.has(x)),'Unresolved SVG paint reference');return {svgs:svgs.length,uniqueIDs:ids.size,paintReferences:refs.length}});

test('phone viewport runs the packaged HUD, building details and searchable catalogue',()=>{const phone=loadGame(file,{now:NOW,width:390,height:844,dpr:1,saved:existingVillage});const warm=phone.warm(320);assert(phone.run('worldReady'));assert.equal(phone.ids.get('gold').textContent,'6.58k');assert(phone.ids.get('ironCard').hidden);snapshot('phone-hud',phone);phone.run("activeB=getBuilding('b3');UI.showBuilding(activeB)");assert(phone.run('UI.isModalOpen()'));assert(q('.building-panel .building-stats',phone));snapshot('phone-upgrade',phone);click('#close',phone);click('#buildButton',phone);assert(phone.run('UI.isCatalogOpen()'));settle(15,phone);const models=phone.ids.get('buildGrid').querySelectorAll('img');assert.equal(models.length,5);assert(!phone.document.querySelector('[data-build=builderhut]'));assert(models.every(i=>i.src.startsWith('data:image/png')));snapshot('phone-catalog',phone);const search=q('#catalogSearch',phone);search.value='army camp';search.dispatchEvent({type:'input'});assert.equal(phone.document.querySelectorAll('.build-card').length,0);search.value='barracks';search.dispatchEvent({type:'input'});assert.equal(phone.document.querySelectorAll('.build-card').length,1);assert.equal(q('.build-card',phone).dataset.build,'barracks');return {viewport:[390,844],models:models.length,warm}});

const relativeReportPath=file=>path.relative(root,file).split(path.sep).join('/');
const report={file:relativeReportPath(file),sourceSha256:g.sourceSha256,kind:'Packaged actual game/UI with native Canvas and DOM-lite; actual DOM/CSS exports, no browser layout/device compatibility claim',passed:results.filter(x=>x.ok).length,failed:results.filter(x=>!x.ok).length,snapshotDirectory:relativeReportPath(output),results};const reportPath=path.join(root,'tests/v11-ui-results.json');fs.writeFileSync(reportPath,JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.passed,failed:report.failed,report:relativeReportPath(reportPath)}));process.exitCode=report.failed?1:0;
