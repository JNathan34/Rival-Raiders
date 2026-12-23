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
function displayedBalance(key){return Number(q('#'+key).textContent.replace(/,/g,''));}
function confirm(){const buttons=g.ids.get('dialogFooter').querySelectorAll('[data-modal-index]');assert(buttons.length>=2,'Missing confirmation controls');buttons.at(-1).click()}
function freeTile(type='tower',ignore='null'){return json(`(()=>{for(let y=24;y<40;y++)for(let x=24;x<40;x++)if(canPlace('${type}',x,y,${ignore})&&(!${ignore}||x!==${ignore}.x||y!==${ignore}.y))return[x,y];return null})()`)}
function snapshot(name,game=g){const img=game.composite().toDataURL('image/png');let body=game.serializeBody().replace(/<canvas\b[^>]*>[\s\S]*?<\/canvas>/g,'');body=body.replace('<body','<body data-static-ui-proof="true"');body=body.replace(/(<body[^>]*>)/,'$1<img alt="Native Canvas world at capture time" src="'+img+'" style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none">');const note='<!-- Static export of actual live UI DOM + actual CSS and native Canvas world. No browser screenshot was available. -->';fs.writeFileSync(path.join(output,name+'.html'),'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Frontier Islands UI markup proof · '+name+'</title><style>'+css+'</style></head>'+note+body+'</html>')}

test('a fresh village opens with its completed starter buildings and no tutorial',()=>{
  const fresh=loadGame(file,{now:NOW,dpr:1});
  assert.deepEqual(json('state.buildings.map(b=>b.type).sort()',fresh),['cottage','hq','lumber','tower']);
  assert(fresh.run('state.buildings.every(b=>b.l===1&&!b.buildEndsAt&&canPlace(b.type,b.x,b.y,b))'));
  assert.deepEqual(json('[state.res.gold,state.res.wood,builderInfo().used,archipelagoRadarLevel(),resourceCaps().gold]',fresh),[650,500,0,0,30000]);
  assert.equal(fresh.run('state.res.gems'),10);
  assert.deepEqual(json('state.landingCraft',fresh),[{berth:1,l:1}]);
  assert.equal(q('#gems',fresh).textContent,'10');
  assert.equal(fresh.run('types.hq.name'),'Headquarters');
  assert.equal(fresh.document.querySelector('#watchtowerTutorial'),null);
  const reopened=loadGame(file,{now:NOW+13000,dpr:1,saved:Object.fromEntries(fresh.storage)});
  assert.deepEqual(json('state.buildings.map(b=>b.type)',reopened),json('state.buildings.map(b=>b.type)',fresh));
  assert.equal(reopened.run('state.playerXp'),0);
  assert.deepEqual(json('state.landingCraft',reopened),[{berth:1,l:1}]);
  reopened.warm(320);
  click('#overviewButton',reopened);
  assert.match(q('#chartRadar',reopened).textContent,/Build a Radar in Support/);
  assert.deepEqual(reopened.document.querySelectorAll('.chart-pin:not([data-kind="fog"])').map(pin=>pin.dataset.chartTarget),
    ['home','copperwake','breaker','driftwood','greycap']);
  click('[data-chart-target="north"]',reopened);
  assert(q('[data-chart-action="reveal"]',reopened).disabled);
  click('#centreButton',reopened);
  click('#buildButton',reopened);
  assert.equal(q('[data-category="economy"]',reopened).getAttribute('aria-pressed'),'true');
  for(const type of ['cottage','lumber']){
    assert(!reopened.document.querySelector('[data-build="'+type+'"]'),type);
  }
  assert(q('[data-build="quarry"]',reopened).disabled);
  assert.match(q('[data-build="goldstorage"]',reopened).textContent,/Requires Headquarters level 3/);
  assert(!q('[data-build="farm"]',reopened).classList.contains('is-unavailable'));
  reopened.run("state.level=getBuilding('b3').l=2;UI.updateHUD()");
  const residence=q('[data-build="cottage"]',reopened);
  assert(!residence.disabled&&!residence.classList.contains('is-unavailable'));
  click('[data-category="army"]',reopened);
  assert(!q('[data-build="radar"]',reopened).disabled);
});

test('packaged desktop HTML warms and binds every HUD control to actual SVG icons',()=>{const warm=g.warm(320);g.run('__uiBaseline=deepCopy(state)');assert(g.run('worldReady'));assert(g.ids.get('loading').hidden);for(const id of ['gold','wood','stone','gems','buildButton','settingsButton','objectivesButton','overviewButton','centreButton'])assert(g.ids.has(id),id);assert.equal(g.ids.get('gold').textContent,'6,584');assert.equal(g.document.querySelectorAll('[data-icon]').length,0);for(const id of ['buildButton','overviewButton','centreButton'])assert(g.ids.get(id).querySelector('svg'),id);assert(!g.ids.get('expandButton'));assert(!g.ids.get('territoryPill'));snapshot('desktop-hud');return warm});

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
  assert(q('#dialogPanel').classList.contains('craft-order-panel'));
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
  assert.equal(q(crewButton).getAttribute('aria-label'),'Add Troops');
  assert(q(crewButton+' .fi-addTroops'));
  click('#spotActions [data-ui-action="craftInfo"]');
  assert(q('.vessel-info-panel .building-stage img'));
  assert.equal(q('.vessel-info-panel .building-preview-label').textContent,'Level 1');
  assert.equal(q('.vessel-info-panel .building-stats tbody').textContent.trim(),'Troop capacity0 / 5');
  assert.match(q('.vessel-info-panel .building-description').textContent,/ferries one squad.*add deck space/);
  click('#close');
  click('#spotActions [data-ui-action="craftUpgradePreview"]');
  assert.equal(q('#paneltitle').textContent,'Upgrade Landing Craft to Level 2');
  assert(q('#panelbody').textContent.includes('Troop capacity'));
  assert(!q('#panelbody').querySelector('[data-ui-action="craftCrew"]'));
  assert(!q('#panelbody').querySelector('.troop-choice'));
  click('#close');
  click('#spotActions [data-ui-action="craftCrew"]');
  assert(!q('#panelbody').querySelector('[data-ui-action="craftUpgradePreview"]'));
  assert(!q('#panelbody').querySelector('[data-ui-action="upgradeCraft"]'));
  assert.equal(q('#paneltitle').textContent,'Choose Troops');
  assert.deepEqual([...g.document.querySelectorAll('.troop-choice strong')].map(n=>n.textContent),
    ['Rifleman','Minigunner','Rocketeer','Grenadier','Brute','Medic','Sniper']);
  assert(!q('#panelbody').querySelector('.troop-manifest'));
  assert.deepEqual(json('state.landingCraft'),[{berth:1,l:1}]);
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
    Health:'1,000','Unit size':'4 spaces','Training cost':'300 gold','Training time':'Instant',
    'Movement speed':'Moderate',Range:'Short','Damage / sec':'26'
  });
  click('[data-ui-action="troopPicker"]');
  assert.equal(q('#paneltitle').textContent,'Choose Troops');
  assert(loadType('infantry').textContent.includes('100'));
  const portrait=loadType('infantry').querySelector('img').src;
  const gold=g.run('state.res.gold');
  loadType('infantry').click();
  assert(!g.run('UI.isModalOpen()'));
  assert.equal(g.run('state.res.gold'),gold-100);
  assert.deepEqual(json('landingCraftAt(1).squad'),{type:'infantry',count:5,paid:100});
  assert.equal(q(crewButton).getAttribute('aria-label'),'Change Troops');
  click('#spotActions [data-ui-action="craftCrew"]');
  assert(!q('#panelbody').querySelector('.troop-manifest'));
  assert(!q('#panelbody').querySelector('[data-ui-action="unloadSquad"]'));
  assert(loadType('infantry').disabled);
  assert(loadType('infantry').textContent.includes('Already loaded'));
  assert.equal(loadType('infantry').querySelector('img').src,portrait);
  g.run("state.level=getBuilding('b3').l=2;UI.updateHUD()");
  assert(loadType('gunner').textContent.includes('Change troops'));
  loadType('gunner').click();
  assert(!g.run('UI.isModalOpen()'));
  assert.deepEqual(json('landingCraftAt(1).squad'),{type:'gunner',count:1,paid:300});
  assert.equal(g.run('state.res.gold'),gold-300);
  assert.equal(g.run('state.troops'),0);
});

test('reinforce all restores lost troops from home and the map and only charges for missing troops',()=>{
  reset();
  assert(q('#reinforceHome').hidden);
  g.run(`state.level=getBuilding('b3').l=4;
    state.landingCraft=[
      {berth:1,l:1,squad:{type:'gunner',count:1,paid:100}},
      {berth:2,l:1,squad:{type:'infantry',count:4,paid:120}},
      {berth:3,l:1}
    ];
    removeRaidCasualties(state.landingCraft,{1:1,2:1});
    state=validateVillage(JSON.parse(JSON.stringify(state)));state.res.gold=100;UI.updateHUD()`);
  assert.equal(g.run('landingCraftAt(1).lastTroopType'),'gunner');
  assert(!q('#reinforceHome').hidden);
  assert(q('#reinforceHome .fi-addTroops'));
  click('#reinforceHome');
  assert.equal(q('#paneltitle').textContent,'Reinforce all crafts');
  assert.deepEqual(Array.from(q('.reinforcement-troops').querySelectorAll('li'),node=>node.textContent),['Minigunner× 1','Rifleman× 2']);
  assert(q('.reinforcement-confirm').textContent.includes('340'));
  assert(q('.reinforcement-confirm').disabled);
  assert.equal(q('.reinforcement-note').textContent,'Not enough gold');
  click('#close');click('#overviewButton');
  assert(!q('#archipelago').hidden);
  assert(!q('#reinforceMap').hidden);
  assert(q('#reinforceMap .fi-addTroops'));
  click('#reinforceMap');
  g.run('state.res.gold=1000;UI.updateHUD()');
  const confirm=q('.reinforcement-confirm');
  assert(!confirm.disabled);
  const stale=g.run("JSON.stringify(landingReinforcementQuote().orders)");
  assert(!g.run(`A.reinforceLandingCrafts(${JSON.stringify(stale.replace('"missing":2','"missing":1'))})`));
  assert.equal(g.run('state.res.gold'),1000);
  confirm.click();
  confirm.click();
  assert.equal(g.run('state.res.gold'),660);
  assert.deepEqual(json('state.landingCraft'),[
    {berth:1,l:1,squad:{type:'gunner',count:1,paid:300}},
    {berth:2,l:1,squad:{type:'infantry',count:5,paid:130}},
    {berth:3,l:1}
  ]);
  assert(!g.run('UI.isModalOpen()'));
  assert(!q('#archipelago').hidden);
  assert(q('#reinforceMap').hidden);
  click('#centreButton');
  assert(q('#reinforceHome').hidden);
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
    assert.deepEqual(json('state.landingCraft'),[{berth:1,l:1}]);
    assert.equal(g.run('builderInfo().used'),0);
    assert.deepEqual(json('state.res'),wallet);
  }finally{g.run('sandboxResources=false;');reset();}
});

test('Gunboat shows the supplied ability art, level effects and research requirements',()=>{
  reset();
  g.run("getBuilding('b3').l=state.level=4; state.res.gold=3000; UI.selectLandingCraft('gunboat')");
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
  click('[data-ui-action="researchGunboatAbility"]');
  assert.match(q('#panelbody .job-head').textContent,/Researching level 2/);
  click('[data-ui-action="craftInfo"][data-ui-arg="gunboat"].gunboat-back');
  assert(q('#vesselAbilityMenu').hasAttribute('open'));
  const shock=q('[data-ui-action="gunboatAbility"][data-ui-arg="shock"]');
  assert(shock.classList.contains('locked'));
  assert.equal(shock.querySelector('small').textContent.trim(),'Unlocks at HQ 7');
  click('[data-ui-action="gunboatAbility"][data-ui-arg="shock"]');
  assert.match(q('#panelbody').textContent,/Requires Headquarters level 7/);
  assert.match(q('.gunboat-detail').textContent,/Level 1 preview/);
  assert(!g.document.querySelector('[data-ui-action="researchGunboatAbility"]'));
  click('#close');
  click('#spotActions [data-ui-action="craftUpgradePreview"]');
  assert.equal(q('.craft-upgrade-layout .building-stats .fi-raidEnergy use').getAttribute('href'),'#material-icon-raidEnergy');
  click('#close');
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

test('the map opens the archipelago and Home restores village controls',()=>{
  reset();
  assert(g.ids.get('archipelago').hidden);
  click('#overviewButton');
  assert(!g.ids.get('archipelago').hidden);
  assert.equal(g.ids.get('overviewButton').getAttribute('aria-expanded'),'true');
  assert(!q('#cameraControls').hidden);
  assert(q('#reinforceMap').hidden);
  assert.deepEqual(Array.from(q('#cameraControls').querySelectorAll('button:not([hidden])'),button=>button.id),['centreButton']);
  assert(!g.ids.has('chartZoom'));
  assert.equal(g.document.querySelectorAll('#goldCard').length,1);
  click('#goldCard');
  assert.equal(g.ids.get('paneltitle').textContent,'Gold stores');
  assert(q('#archipelago').inert);
  click('#close');
  assert(!q('#archipelago').inert);
  assert(q('[data-chart-target="home"]'));
  click('[data-chart-target="north"]');
  assert(q('[data-chart-action="reveal"]').disabled);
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
  assert(q('#cameraControls').hidden);
  assert(q('#chartDetails').hidden);
  assert(q('#scoutRewards').textContent.includes('Victory rewards'));
  assert(q('#scoutBlocker').textContent.includes('Load attacking troops'));
  click('#chartBack');assert(q('#scoutHud').hidden);
  assert(!q('#cameraControls').hidden);
  click('#centreButton');
  assert(g.ids.get('archipelago').hidden);
  click('#settingsButton');
  assert(q('[data-settings-section="island"] [data-ui-action="editIsland"]'));
  assert.equal(g.document.querySelectorAll('[data-settings-section="island"] [data-ui-action="switchIsland"]').length,2);
  assert(!g.document.querySelector('[data-ui-action="accountProfile"]'));
  assert(!g.document.querySelector('[data-ui-action="accountLogout"]'));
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

test('scouting pans and shows raid stats only when a building is selected',()=>{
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
  assert(!g.document.querySelector('.scout-building-level'));
  send('pointerdown',x+65,y+29);send('pointerup',x+65,y+29);
  assert.equal(q('.scout-building-level strong').textContent,'Headquarters');
  assert.equal(q('.scout-building-level span').textContent,'Level '+hq.l);
  assert.match(q('#scoutStats').textContent,/Health/);
  assert.doesNotMatch(q('#scoutStats').textContent,/Range|Damage/);
  assert(!g.document.querySelector('#scoutBuilding'));
  surface.dispatchEvent({type:'keydown',key:']'});
  const stats=q('#scoutStats').textContent;
  assert.match(stats,/Health1,700/);
  assert.match(stats,/RangeMedium/);
  assert.match(stats,/Damage \/ sec40/);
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
  assert.match(q('.player-overview .player-identity').textContent,/PlayerLevel 3/);
  assert(q('.player-overview [data-ui-action="accountProfile"]'));
  assert.equal(q('.profile-xp-track').getAttribute('aria-valuenow'),'70');
  assert.equal(q('.profile-xp-label strong').textContent,'30 XP to Level 4');
  assert.equal(q('.profile-total-xp').textContent,'270 total XP');
  g.run('state.playerXp=300;UI.updateHUD()');
  assert.equal(q('.profile-xp-track').getAttribute('aria-valuenow'),'0');
  assert.equal(q('.profile-xp-label strong').textContent,'100 XP to Level 5');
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
  assert.equal(g.document.activeElement,name);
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
  const expectedFoot=g.run("(()=>{const b=activeB,[,y]=iso(b.x,b.y),m=objectModelSprite({type:b.type,l:b.l,building:b});return (height/2+(y+camera.y+Math.max(types[b.type].size*TH,m.y+m.h))*scale)/(.9*uiSize/100)})()");
  assert(Math.abs(top-expectedFoot-12)<.001);
  g.run('camera.x+=32;camera.y+=24;UI.positionSpot()');
  const pixels=g.run('scale/(.9*uiSize/100)');
  assert(Math.abs(parseFloat(label.style.left)-left-32*pixels)<.001);
  assert(Math.abs(parseFloat(label.style.top)-labelTop-24*pixels)<.001);
  assert(Math.abs(parseFloat(actions.style.left)-left-32*pixels)<.001);
  assert(Math.abs(parseFloat(actions.style.top)-top-24*pixels)<.001);
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  assert(g.run('UI.isModalOpen()'));
  assert(g.ids.get('hudRoot').inert);
  assert(q('.building-panel .building-stats'));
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

test('the read-only showroom includes harbour models and opens an interactive level viewer',()=>{
  reset();
  const before=json('state');
  const buildings=json('Object.keys(types).filter(key=>activeBuildingType(key)||types[key].statueElement)');
  click('#settingsButton');
  click('[data-ui-action="showroom"]');
  const visible=g.document.querySelectorAll('.showroom-card img').map(img=>img.dataset.showroomType);
  for(const key of [...buildings,'harbourBoat','landingCraft','harbourPier','harbourApproach','harbourBuoy','raidSupplies'])
    assert(visible.includes(key),key);
  assert(!g.document.querySelector('#showroomLevel, [data-ui-action="tankShowroom"], .showroom-controls [data-ui-action="settings"]'));
  const select=type=>{
    q('#showroomFilter').value=type;
    q('#showroomFilter').dispatchEvent({type:'change'});
    return g.document.querySelectorAll('.showroom-card img').map(img=>img.dataset.showroomLevel);
  };
  for(const [type,count] of [['hq',25],['wall',8],['lumber',13],['bunker',5],['rocketlauncher',15],
    ['emplauncher',10],['fountain',1],['harbourBoat',3],['landingCraft',3]]){
    assert.deepEqual(select(type),Array.from({length:count},(_,i)=>String(i+1)),type);
  }
  assert.match(q('.showroom-card').textContent,/HQ 1–3/);
  click('.showroom-card');
  assert(q('#dialogPanel').classList.contains('showroom-viewer-panel'));
  assert.equal(q('#paneltitle').textContent,'Landing Craft');
  assert.equal(q('#showroomViewedLevel').textContent,'HQ 1–3');
  q('#showroomViewport').clientWidth=600;
  q('#showroomViewport').clientHeight=370;
  settle(2);
  const canvas=q('#showroomViewport canvas'),original=canvas.toDataURL();
  click('[data-view-command="right"]');
  settle(2);
  assert.notEqual(canvas.toDataURL(),original);
  click('#showroomNext');
  assert.equal(q('#showroomViewedLevel').textContent,'HQ 4–7');
  click('[data-ui-action="backToShowroom"]');
  assert.equal(q('#showroomFilter').value,'landingCraft');
  assert.equal(g.document.querySelectorAll('.showroom-card').length,3);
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
  assert.deepEqual(shown(),['goldstorage','quarry','bunker','woodstorage','ironmine','market','builderhut','stonestorage','ironstorage','mine']);
  assert(q('[data-build="mine"]').textContent.includes('Requires Headquarters level 6'));
  assert(q('[data-build="goldstorage"]').disabled);
  const storageTypes=['woodstorage','stonestorage'];
  for(const type of storageTypes)assert(q('[data-build="'+type+'"]').disabled);
  const bunker=q('[data-build="bunker"]');
  assert(bunker.disabled);
  assert(bunker.textContent.includes('Requires Headquarters level 2'));
  const ironMine=q('[data-build="ironmine"]');
  assert(ironMine.disabled);
  assert(ironMine.textContent.includes('Requires Headquarters level 10'));
  const ironStore=q('[data-build="ironstorage"]');
  assert(ironStore.disabled);
  assert(ironStore.textContent.includes('Requires Headquarters level 9'));
  click('[data-category="defense"]');
  assert.deepEqual(shown(),['wall','landmine','antitankmine','mortar','machinegun','cannon','flamethrower','rocketlauncher','empmine','emplauncher']);
  assert.equal(q('[data-build="wall"] .build-title').textContent,'Wall');
  assert(q('[data-build="mortar"]').disabled);
  const machineGun=q('[data-build="machinegun"]');
  assert(machineGun.disabled);
  assert(machineGun.textContent.includes('Requires Headquarters level 4'));
  const flamethrower=q('[data-build="flamethrower"]');
  assert(flamethrower.disabled);
  assert(flamethrower.textContent.includes('Requires Headquarters level 9'));
  const launcher=q('[data-build="rocketlauncher"]');
  assert(launcher.disabled);
  assert(launcher.textContent.includes('Requires Headquarters level 13'));
  const emp=q('[data-build="emplauncher"]');
  assert(emp.disabled);
  assert(emp.textContent.includes('Requires Headquarters level 17'));
  assert(q('[data-build="landmine"]').disabled);
  assert(q('[data-build="landmine"]').textContent.includes('Requires Headquarters level 4'));
  assert(q('[data-build="antitankmine"]').disabled);
  assert(q('[data-build="antitankmine"]').textContent.includes('Requires Headquarters level 10'));
  assert(q('[data-build="empmine"]').disabled);
  assert(q('[data-build="empmine"]').textContent.includes('Requires Headquarters level 21'));
  const before=json('state');
  q('[data-build="mortar"]').click();
  assert.deepEqual(json('state'),before);
  click('[data-category="army"]');
  assert.deepEqual(shown(),['radar','landingCraft','armycamp','sculptor','statuestorage']);
  assert(q('[data-build="sculptor"]').textContent.includes('Requires Headquarters level 5'));
  assert(q('[data-build="statuestorage"]').textContent.includes('Requires Headquarters level 13'));
  assert(!q('[data-build="radar"]').disabled);
  assert(q('[data-build="radar"]').getAttribute('aria-label').includes('Free'));
  click('[data-category="decor"]');
  assert.deepEqual(shown(),['flowerbed','lantern','fountain']);
  const search=q('#catalogSearch');
  search.value='sawmill';
  search.dispatchEvent({type:'input'});
  assert.deepEqual(shown(),[]);
  assert.match(q('.catalog-empty').textContent,/No matches/);
  assert(tabs.every(tab=>tab.getAttribute('aria-pressed')==='false'));
  search.value='';
  search.dispatchEvent({type:'input'});
  assert.deepEqual(shown(),['flowerbed','lantern','fountain']);
  assert.equal(q('[data-category="decor"]').getAttribute('aria-pressed'),'true');
  search.value='wall';
  search.dispatchEvent({type:'input'});
  assert.deepEqual(shown(),['wall']);
  search.value='rocket';
  search.dispatchEvent({type:'input'});
  assert.deepEqual(shown(),['rocketlauncher']);
  click('[data-category="economy"]');
  assert.equal(search.value,'');
  settle(25);
  const images=g.ids.get('buildGrid').querySelectorAll('img');
  assert(images.every(i=>i.src.startsWith('data:image/png;base64,')));
  assert.equal(new Set(['goldstorage',...storageTypes,'ironstorage'].map(type=>q('[data-build="'+type+'"] img').src)).size,4);
  snapshot('desktop-catalog');
  const available=()=>g.document.querySelectorAll('.build-card:not(:disabled)').map(card=>card.dataset.build);
  g.run("state.level=getBuilding('b3').l=2;Object.assign(state.res,{gold:740,wood:2693,stone:1137,gems:0});UI.updateHUD()");
  assert.deepEqual(available(),['bunker','woodstorage','builderhut']);
  assert.deepEqual(shown().slice(0,4),['bunker','woodstorage','builderhut','market']);
  q('[data-build="woodstorage"]').focus();
  g.run("state.res.gold=750;UI.updateHUD()");
  assert.deepEqual(available(),['bunker','woodstorage','market','builderhut']);
  assert.equal(g.document.activeElement.dataset.build,'woodstorage');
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
  assert.equal(g.document.activeElement,q('#layoutTools [data-ui-arg=""]'));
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
  assert.equal(g.document.activeElement,q('#layoutTools [data-ui-arg="draw"]'));
  click('#editToolbar [data-ui-action="applyEdit"]');
  assert(!g.run('editSession'));
  assert(json('state.paths').includes(tile));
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
  assert(q('[data-build="mortar"]').textContent.includes('Requires Headquarters level 4'));
});

test('Enter on focused Cancel keeps native button behavior and cannot confirm spending',()=>{reset();g.run("state.level=getBuilding('b3').l=4");click('#buildButton');click('[data-category="defense"]');click('[data-build="tower"]');const before=json('state'),cancel=q('#placementBar [data-ui-action="cancelPlacement"]');cancel.focus();const prevented=g.run(`(()=>{const target=document.querySelector('#placementBar [data-ui-action="cancelPlacement"]'),event={type:'keydown',key:'Enter',target};window.dispatchEvent(event);return !!event.defaultPrevented})()`);assert.equal(prevented,false);assert.deepEqual(json('state'),before);assert.equal(g.run('selection'),'tower');cancel.click();assert.equal(g.run('selection'),null);assert.deepEqual(json('state'),before)});

test('confirmed upgrades send the paid resources from the HUD and roll down the counters',()=>{
  reset();
  g.run("activeB=getBuilding('b3');UI.selectBuilding(activeB)");
  const opener=q('#spotActions [data-ui-action="buildingUpgrade"]');
  opener.focus();
  opener.click();
  settle();
  assert.equal(g.ids.get('paneltitle').textContent,'Upgrade Headquarters to level 2');
  assert.equal(q('.building-panel .stat-gain').textContent,'+672');
  for(const value of ['Health','2,400','3,072','Crystals only','5m','Unlocks at Headquarters 2','Wood Storage']){
    assert(g.ids.get('panelbody').textContent.includes(value),value);
  }
  const sections=g.ids.get('panelbody').children;
  assert(sections.at(-2).classList.contains('hq-unlocks'));
  assert(sections.at(-1).classList.contains('building-upgrade'));
  assert(!g.document.querySelector('.hq-unlocks details'));
  assert(q('.building-panel [data-ui-action="instantUpgrade"]'));
  assert(g.ids.get('panelbody').querySelectorAll('.building-stage img').every(img=>img.src.startsWith('data:image/png')));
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

test('stored tray restores the actual levelled building and Save commits its new position',()=>{reset();g.run("getBuilding('b9').l=3");const before=json('state.res');click('#buildButton');click('#catalogEditLayout');assert(!g.ids.get('editWorkbench').hidden);g.run("activeB=getBuilding('b9');UI.showBuilding(activeB)");click('.building-panel [data-ui-action="stash"]');assert(!g.ids.get('storedTray').hidden);assert.equal(g.ids.get('storedTray').querySelectorAll('.stored-item').length,1);assert(q('#editToolbar [data-ui-action="applyEdit"]').disabled);click('#storedTray [data-ui-action="restore"]');assert.equal(g.run('moving.id'),'b9');const p=freeTile('tower',"getBuilding('b9')");g.clickGrid(...p);assert(g.ids.get('storedTray').hidden);assert(!q('#editToolbar [data-ui-action="applyEdit"]').disabled);click('#editToolbar [data-ui-action="applyEdit"]');assert.equal(g.run('editSession'),null);assert.equal(g.run("getBuilding('b9').l"),3);assert.deepEqual(json("[getBuilding('b9').x,getBuilding('b9').y]"),p);assert.deepEqual(json('state.res'),before)});

test('the gem chest beside Build claims gold and gems and displays the next reset',()=>{
  reset();
  const chest=q('#dailyRewardButton'),dot=q('#dailyRewardDot');
  assert.equal(chest.parentElement.id,'mainDock');
  assert(chest.querySelector('.fi-dailyChest'));
  assert(!dot.hidden);
  const before=json('state.res'),reward=json('dailyRewardInfo().reward');
  chest.click();
  assert.equal(q('#paneltitle').textContent,'Daily reward');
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
  assert.equal(g.document.activeElement,claim);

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
  assert.equal(q('#uiSizeValue').textContent,'100%');assert.equal(zoom(),.9);
  function adjust(size){slider.value=String(size);slider.dispatchEvent({type:'input'});slider.dispatchEvent({type:'change'});}
  adjust(50);assert.equal(zoom(),.45);assert.equal(q('#uiSizeValue').textContent,'50%');
  adjust(150);assert.equal(zoom(),1.35);assert.equal(slider.getAttribute('aria-valuetext'),'150%');
  assert.deepEqual(json('[camera,scale,width,height]'),camera);
  assert.deepEqual(JSON.parse(g.storage.get('frontier-visual-settings')),{quality:'high',uiSize:150});
  const reopened=loadGame(file,{now:NOW,saved:Object.fromEntries(g.storage)});
  assert.equal(q('#interfaceLayer',reopened).style.getPropertyValue('--ui-zoom'),'1.35');
  click('#settingsButton',reopened);
  assert.equal(q('#uiSizeSlider',reopened).value,'150');
  adjust(100);
  click('#close');click('#gemsCard');
  assert.equal(zoom(),.9);
  assert(q('#hudRoot').inert);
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
  g.run('state.res.iron=620;UI.updateHUD()');
  for(const [key,amount,cap,label,sources] of [
    ['gold',6584,30000,'Gold',3],['wood',1500,20000,'Wood',1],['wheat',0,20000,'Wheat',1],['stone',1200,20000,'Stone',1],
    ['iron',620,20000,'Iron',0],['gems',25,null,'Crystals',0]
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
  assert(g.ids.get('panelbody').textContent.includes('30,000'));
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
  g.run("getBuilding('b1').storedYield=84");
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
  reset();click('#wheatCard');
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

test('modal focus enters, wraps, restores and Escape does not trigger another game action',()=>{reset();q('#settingsButton').focus();click('#settingsButton');settle();assert.equal(g.document.activeElement.id,'close');const nodes=g.ids.get('dialogPanel').querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex="0"]').filter(n=>!n.hidden&&!q('#catalogModes').contains(n)),first=nodes[0],last=nodes.at(-1);last.focus();g.document.dispatchEvent({type:'keydown',key:'Tab',target:last});assert.equal(g.document.activeElement,first);first.focus();g.document.dispatchEvent({type:'keydown',key:'Tab',shiftKey:true,target:first});assert.equal(g.document.activeElement,last);const before=json('state');g.document.dispatchEvent({type:'keydown',key:'Escape',target:last});assert(!g.run('UI.isModalOpen()'));assert.equal(g.document.activeElement.id,'settingsButton');assert.deepEqual(json('state'),before)});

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
    assert.equal(g.document.activeElement,build);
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

test('phone viewport runs the packaged HUD, building details and searchable catalogue',()=>{const phone=loadGame(file,{now:NOW,width:390,height:844,dpr:1,saved:existingVillage});const warm=phone.warm(320);assert(phone.run('worldReady'));assert.equal(phone.ids.get('gold').textContent,'6.58k');assert(phone.ids.get('ironCard').hidden);snapshot('phone-hud',phone);phone.run("activeB=getBuilding('b3');UI.showBuilding(activeB)");assert(phone.run('UI.isModalOpen()'));assert(q('.building-panel .building-stats',phone));snapshot('phone-upgrade',phone);click('#close',phone);click('#buildButton',phone);assert(phone.run('UI.isCatalogOpen()'));settle(15,phone);const models=phone.ids.get('buildGrid').querySelectorAll('img');assert.equal(models.length,10);assert(models.every(i=>i.src.startsWith('data:image/png')));snapshot('phone-catalog',phone);const search=q('#catalogSearch',phone);search.value='army camp';search.dispatchEvent({type:'input'});assert.equal(phone.document.querySelectorAll('.build-card').length,1);assert.equal(q('.build-card',phone).dataset.build,'armycamp');return {viewport:[390,844],models:models.length,warm}});

const relativeReportPath=file=>path.relative(root,file).split(path.sep).join('/');
const report={file:relativeReportPath(file),sourceSha256:g.sourceSha256,kind:'Packaged actual game/UI with native Canvas and DOM-lite; actual DOM/CSS exports, no browser layout/device compatibility claim',passed:results.filter(x=>x.ok).length,failed:results.filter(x=>!x.ok).length,snapshotDirectory:relativeReportPath(output),results};const reportPath=path.join(root,'tests/v11-ui-results.json');fs.writeFileSync(reportPath,JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.passed,failed:report.failed,report:relativeReportPath(reportPath)}));process.exitCode=report.failed?1:0;
