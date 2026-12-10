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
  assert.deepEqual(json('state.buildings.map(b=>b.type).sort()',fresh),['cottage','goldstorage','hq','lumber','radar','tower']);
  assert(fresh.run('state.buildings.every(b=>b.l===1&&!b.buildEndsAt&&canPlace(b.type,b.x,b.y,b))'));
  assert.deepEqual(json('[state.res.gold,state.res.wood,builderInfo().used,archipelagoRadarLevel(),resourceCaps().gold]',fresh),[650,500,0,1,45000]);
  assert.equal(fresh.run('state.res.gems'),10);
  assert.equal(q('#gems',fresh).textContent,'10');
  assert.equal(fresh.run('types.hq.name'),'Headquarters');
  assert.equal(fresh.document.querySelector('#watchtowerTutorial'),null);
  const reopened=loadGame(file,{now:NOW+13000,dpr:1,saved:Object.fromEntries(fresh.storage)});
  assert.deepEqual(json('state.buildings.map(b=>b.type)',reopened),json('state.buildings.map(b=>b.type)',fresh));
  assert.equal(reopened.run('state.playerXp'),0);
  click('#buildButton',reopened);
  assert.equal(q('[data-category="economy"]',reopened).getAttribute('aria-pressed'),'true');
  assert(q('[data-build="goldstorage"]',reopened).textContent.includes('Built 1 / 1'));
});

test('packaged desktop HTML warms and binds every HUD control to actual SVG icons',()=>{const warm=g.warm(320);g.run('__uiBaseline=deepCopy(state)');assert(g.run('worldReady'));assert(g.ids.get('loading').hidden);for(const id of ['gold','wood','stone','gems','buildButton','settingsButton','objectivesButton','overviewButton','centreButton','plus','minus'])assert(g.ids.has(id),id);assert.equal(g.ids.get('gold').textContent,'6,584');assert.equal(g.document.querySelectorAll('[data-icon]').length,0);for(const id of ['buildButton','overviewButton','centreButton','plus','minus'])assert(g.ids.get(id).querySelector('svg'),id);assert(!g.ids.get('expandButton'));assert(!g.ids.get('territoryPill'));snapshot('desktop-hud');return warm});

test('Support builds the craft and its own panel switches from construction to troop loading',()=>{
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
  assert.equal(g.run('state.res.wood'),wood-550);
  assert.equal(g.run('state.buildings.length'),length);
  assert(!g.run('UI.isModalOpen()'));
  assert.equal(g.run('selection'),null);
  assert(q('#placementBar').hidden);
  click('#settingsButton');click('[data-ui-action="builders"]');
  assert(q('#panelbody').textContent.includes('Landing craft'));
  assert(q('#panelbody').textContent.includes('Berth 1'));
  click('#close');
  assert(!g.run('UI.isModalOpen()'));
  g.run('UI.showLandingCraft(1)');
  assert.equal(q('#paneltitle').textContent,'Landing Craft · Berth 1');
  assert(q('.craft-construction').textContent.includes('Under construction'));
  g.tick(g.run('landingCraftSeconds*1000'));
  assert.equal(g.document.querySelectorAll('.troop-option').length,6);
  assert(q('.troop-manifest').textContent.includes('0 / 5 spaces'));
  assert.deepEqual(json('state.landingCraft'),[{berth:1}]);
  assert(g.document.querySelectorAll('.troop-mini').every(img=>img.src.startsWith('data:image/png;base64,')));
  click('[data-ui-action="previewSquad"][data-ui-arg="tank"]');
  assert(q('[data-ui-action="loadSquad"]').disabled);
  assert(q('.troop-requirement').textContent.includes('Headquarters level 10'));
  click('[data-ui-action="previewSquad"][data-ui-arg="infantry"]');
  click('[data-ui-action="squadAmount"][data-ui-arg="-1"]');
  const gold=g.run('state.res.gold');
  click('[data-ui-action="loadSquad"]');
  assert(q('.troop-manifest').textContent.includes('4 / 5 spaces'));
  assert.equal(g.run('state.res.gold'),gold-120);
  assert.deepEqual(json('landingCraftAt(1).squad'),{type:'infantry',count:4,paid:120});
  assert.equal(g.run('state.troops'),0);
  click('#close');
});

test('the map opens the archipelago and Home restores village controls',()=>{
  reset();
  assert(g.ids.get('archipelago').hidden);
  click('#overviewButton');
  assert(!g.ids.get('archipelago').hidden);
  assert.equal(g.ids.get('overviewButton').getAttribute('aria-expanded'),'true');
  assert.deepEqual(Array.from(q('#chartZoom').querySelectorAll('button'),button=>button.id),['minus','plus']);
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
  assert(q('[data-chart-action="attack"]').disabled);
  click('[data-chart-action="scout"]');
  assert(!q('#chartBack').hidden);
  assert(q('#chartDetails').textContent.includes('Victory reward'));
  click('#chartBack');assert(q('#chartBack').hidden);
  click('#plus');
  click('#centreButton');
  assert(g.ids.get('archipelago').hidden);
  click('#settingsButton');
  assert(q('.village-settings [data-ui-action="collectAll"]'));
  click('.village-settings [data-ui-action="builders"]');
  assert(g.ids.get('paneltitle').textContent.includes('builders'));
});

test('village badge shows player level and previews the username and crest before saving',()=>{
  reset();
  g.run("getBuilding('b3').l=state.level=25;state.playerXp=270;UI.updateHUD()");
  assert.equal(q('#playerLevel').textContent,'3');
  assert.equal(q('#playerUsername').textContent,'Player');
  click('#villageHome');
  assert.equal(q('#paneltitle').textContent,'Customize village');
  assert.equal(q('#profilePlayerLevel').textContent,'3');
  assert.equal(g.document.querySelectorAll('#villageProfile input[type="radio"]').length,13);
  const name=q('#profileName'),username=q('#profileUsername'),form=q('#villageProfile');
  assert.equal(name.getAttribute('maxlength'),'16');
  assert.equal(username.getAttribute('maxlength'),'24');
  assert.equal(q('#profileNameLimit').textContent,'16 characters max');
  name.value='   ';
  form.dispatchEvent({type:'submit'});
  assert(!q('#profileError').hidden);
  name.value='Longstanding Village Bay';
  form.dispatchEvent({type:'submit'});
  assert.equal(q('#profileError').textContent,'Use 16 characters or fewer.');
  assert.equal(g.document.activeElement,name);
  name.value='Beacon Bay <3';
  username.value='  ';
  form.dispatchEvent({type:'submit'});
  assert(!q('#profileUsernameError').hidden);
  assert.equal(g.document.activeElement,username);
  username.value='  Beacon   Scout  ';
  q('input[name="crest"][value="oak"]').checked=false;
  q('input[name="crest"][value="lighthouse"]').checked=true;
  q('input[name="color"][value="teal"]').checked=false;
  q('input[name="color"][value="ember"]').checked=true;
  username.dispatchEvent({type:'input',bubbles:true});
  assert(q('#profileUsernameError').hidden);
  assert.equal(q('#profilePreviewName').textContent,'Beacon Bay <3');
  assert.equal(q('#profilePreviewUsername').textContent,'Beacon Scout');
  assert.equal(q('#profileEmblem').dataset.crestColor,'ember');
  assert(q('#profileCrest svg.fi-lighthouse'));
  assert.equal(q('#villageName').textContent,'Oakhaven');
  assert.equal(q('#playerUsername').textContent,'Player');
  form.dispatchEvent({type:'submit'});
  assert(g.ids.get('overlay').hidden);
  assert.equal(q('#villageName').textContent,'Beacon Bay <3');
  assert.equal(q('#playerUsername').textContent,'Beacon Scout');
  assert.equal(q('#playerLevel').textContent,'3');
  assert.match(q('#villageHome').getAttribute('aria-label'),/Beacon Scout, player level 3/);
  assert.equal(q('#villageEmblem').dataset.crestColor,'ember');
  assert(q('#villageCrest svg.fi-lighthouse'));
  const saved=JSON.parse(g.storage.get('frontier-strategy-v11'));
  assert.equal(saved.profile.name,'Beacon Bay <3');
  assert.equal(saved.profile.username,'Beacon Scout');
});

test('world selection opens building stats and the upgrade preview from one action',()=>{
  reset();g.run("activeB=getBuilding('b3');UI.selectBuilding(activeB)");
  assert(!g.run('UI.isModalOpen()'));
  assert(!g.ids.get('spotSelection').hidden);
  assert(g.ids.get('spotLabel').textContent.includes('Headquarters'));
  assert(g.ids.get('spotLabel').textContent.includes('Level 1'));
  assert(!g.document.querySelector('#spotActions [data-ui-action="upgrade"]'));
  assert(!g.document.querySelector('#spotActions [data-ui-action="move"]'));
  assert.deepEqual(g.document.querySelectorAll('#spotActions button').map(control=>control.dataset.uiAction),['buildingUpgrade']);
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

test('Gold Mine Upgrade opens the next-level preview and only the confirmed action spends resources',()=>{
  reset();
  g.run("state.level=getBuilding('b3').l=6;Object.assign(state.res,{wood:10000,stone:5000,iron:1000});activeB=getBuilding('b4');UI.selectBuilding(activeB)");
  const stock=json('state.res');
  const controls=g.document.querySelectorAll('#spotActions .spot-button');
  assert.deepEqual(controls.map(control=>control.dataset.uiAction),['buildingUpgrade','collect']);
  assert.equal(controls[0].getAttribute('aria-label'),'Upgrade');
  assert(controls[0].querySelector('.fi-spotUpgrade'));
  assert.equal(controls[1].getAttribute('aria-label'),'Collect all gold');
  g.run("state.buildings.filter(b=>types[b.type].yield==='gold').forEach(b=>{b.storedYield=0});UI.refreshSelection()");
  assert(q('#spotActions [data-ui-action="collect"]').disabled);
  assert(!g.document.querySelector('#spotActions [data-ui-action="move"]'));
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  settle();
  assert.equal(q('#paneltitle').textContent,'Gold Mine');
  assert(q('.building-panel .building-preview-label').textContent.includes('Level 2'));
  assert(q('.building-panel [data-ui-action="collect"]'));
  assert(!g.document.querySelector('.building-panel [data-ui-action="move"], .building-panel [data-ui-action="sell"]'));
  assert.equal(g.document.activeElement.dataset.uiAction,'upgrade');
  assert.deepEqual(json('state.res'),stock);
  click('.upgrade-start');
  assert.equal(g.run("getBuilding('b4').upgradeTo"),2);
  assert(g.run('state.res.wood')<stock.wood);
});

test('Settings opens a read-only map with each building’s available levels',()=>{
  reset();
  const before=json('state');
  const caps=json('Object.fromEntries(Object.keys(types).filter(activeBuildingType).map(key=>[key,buildingLevelCap(key)]))');
  click('#settingsButton');
  click('[data-ui-action="showroom"]');
  const stages=g.document.querySelectorAll('.showroom-stage');
  assert.equal(stages.length,25);
  stages.forEach((stage,i)=>assert.deepEqual(stage.querySelectorAll('img').map(img=>img.dataset.showroomType),
    Object.keys(caps).filter(type=>caps[type]>=i+1)));
  q('#showroomLevel').value='25';
  q('#showroomLevel').dispatchEvent({type:'change'});
  settle();
  assert(q('#showroom-stage-25 img').src.startsWith('data:image/png;base64,'));
  q('#showroomFilter').value='wall';
  q('#showroomFilter').dispatchEvent({type:'change'});
  assert.equal(q('#showroomLevel').value,'8');
  assert.equal(g.document.querySelectorAll('img[data-showroom-type="wall"]').length,8);
  q('#showroomFilter').value='lumber';
  q('#showroomFilter').dispatchEvent({type:'change'});
  assert.equal(g.document.querySelectorAll('img[data-showroom-type="lumber"]').length,13);
  assert.equal(g.document.querySelectorAll('.showroom-plot').length,13);
  q('#showroomFilter').value='bunker';
  q('#showroomFilter').dispatchEvent({type:'change'});
  assert.equal(g.document.querySelectorAll('img[data-showroom-type="bunker"]').length,5);
  assert.equal(g.document.querySelectorAll('img[data-showroom-type="warehouse"]').length,0);
  q('#showroomFilter').value='rocketlauncher';
  q('#showroomFilter').dispatchEvent({type:'change'});
  assert.equal(g.document.querySelectorAll('img[data-showroom-type="rocketlauncher"]').length,15);
  q('#showroomLevel').value='15';
  q('#showroomLevel').dispatchEvent({type:'change'});
  settle();
  assert(q('#showroom-stage-15 img').src.startsWith('data:image/png;base64,'));
  q('#showroomFilter').value='emplauncher';
  q('#showroomFilter').dispatchEvent({type:'change'});
  assert.equal(g.document.querySelectorAll('img[data-showroom-type="emplauncher"]').length,10);
  assert.equal(q('#showroomLevel').value,'10');
  q('#showroomFilter').value='fountain';
  q('#showroomFilter').dispatchEvent({type:'change'});
  assert.equal(q('#showroomLevel').value,'1');
  assert.equal(g.document.querySelectorAll('.showroom-plot').length,1);
  assert.equal(q('.showroom-plot img').dataset.showroomType,'fountain');
  click('#close');
  assert.deepEqual(json('state'),before);
});

test('catalogue groups all constructible buildings in four categories and searches across them',()=>{
  reset();
  click('#buildButton');
  assert(g.run('UI.isCatalogOpen()'));
  const tabs=g.document.querySelectorAll('[data-category]');
  const shown=()=>g.document.querySelectorAll('.build-card').map(card=>card.dataset.build);
  assert.deepEqual(tabs.map(tab=>tab.textContent),['Economy','Defense','Support','Decoration']);
  assert.equal(q('[data-category="economy"]').getAttribute('aria-pressed'),'true');
  assert.deepEqual(shown(),['cottage','farm','lumber','quarry','ironmine','mine','goldstorage','woodstorage','stonestorage','ironstorage','bunker','market','builderhut']);
  assert.equal(q('[data-build="cottage"] .build-title').textContent,'Residence');
  assert(q('[data-build="lumber"]').textContent.includes('Built 1 / 1'));
  assert(q('[data-build="mine"]').textContent.includes('Requires Headquarters level 6'));
  assert(!q('[data-build="goldstorage"]').disabled);
  const storageTypes=['woodstorage','stonestorage'];
  for(const type of storageTypes)assert(q('[data-build="'+type+'"]').disabled);
  const bunker=q('[data-build="bunker"]');
  assert(bunker.disabled);
  assert(bunker.textContent.includes('Requires Headquarters level 2'));
  const ironMine=q('[data-build="ironmine"]');
  assert(ironMine.disabled);
  assert(ironMine.textContent.includes('Requires Headquarters level 3'));
  const ironStore=q('[data-build="ironstorage"]');
  assert(ironStore.disabled);
  assert(ironStore.textContent.includes('Requires Headquarters level 4'));
  click('[data-category="defense"]');
  assert.deepEqual(shown(),['tower','cannon','mortar','machinegun','flamethrower','rocketlauncher','emplauncher','landmine','antitankmine','empmine','wall']);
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
  assert(q('[data-build="landmine"]').textContent.includes('Requires Headquarters level 2'));
  assert(q('[data-build="antitankmine"]').disabled);
  assert(q('[data-build="antitankmine"]').textContent.includes('Requires Headquarters level 10'));
  assert(q('[data-build="empmine"]').disabled);
  assert(q('[data-build="empmine"]').textContent.includes('Requires Headquarters level 21'));
  const before=json('state');
  q('[data-build="mortar"]').click();
  assert.deepEqual(json('state'),before);
  click('[data-category="army"]');
  assert.deepEqual(shown(),['barracks','armycamp','radar','sculptor','statuestorage','landingCraft']);
  assert(q('[data-build="sculptor"]').textContent.includes('Requires Headquarters level 5'));
  assert(q('[data-build="statuestorage"]').textContent.includes('Requires Headquarters level 13'));
  assert(!q('[data-build="radar"]').disabled);
  assert(q('[data-build="radar"]').getAttribute('aria-label').includes('Free'));
  click('[data-category="decor"]');
  assert.deepEqual(shown(),['fountain','flowerbed','lantern']);
  const search=q('#catalogSearch');
  search.value='sawmill';
  search.dispatchEvent({type:'input'});
  assert.deepEqual(shown(),['lumber']);
  assert(tabs.every(tab=>tab.getAttribute('aria-pressed')==='false'));
  search.value='';
  search.dispatchEvent({type:'input'});
  assert.deepEqual(shown(),['fountain','flowerbed','lantern']);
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
  g.run("const hall=getBuilding('b3');pending=[hall.x,hall.y];UI.updatePlacement()");
  assert(q('#placementBar [data-ui-action="confirm"]').disabled);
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
  assert.equal(g.ids.get('paneltitle').textContent,'Headquarters');
  assert.equal(q('.building-panel .stat-gain').textContent,'+672');
  for(const value of ['Health','2,400','3,072','Upgrade cost','5m'])assert(g.ids.get('panelbody').textContent.includes(value),value);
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
    assert.equal(g.document.activeElement.dataset.uiAction,'buildingInfo');
    assert.equal(q('#resourceStatus').textContent,'Headquarters upgrade started.');
    balances=[displayedBalance('wood'),...[55,105,170,260].map(ms=>{
      g.run(`drawResourceEffects(${start+ms})`);
      return displayedBalance('wood');
    })];
  }finally{g.context.performance=realPerformance;}
  assert.equal(balances[0],before.wood);
  assert(balances.slice(1).every((value,i)=>value<balances[i]),JSON.stringify(balances));
  assert.equal(balances.at(-1),before.wood-cost.wood);
  click('#spotActions [data-ui-action="buildingInfo"]');
  assert(q('.building-panel .job-card').textContent.includes('Upgrading to level 2'));
  assert(!g.document.querySelector('.building-panel [data-ui-action="upgrade"]'));
});
test('Watchtower uses Upgrade for its stats and Details at maximum level',()=>{
  reset();
  g.run("const testTower=getBuilding('b9');testTower.l=3;selectMapBuilding(testTower)");
  assert.deepEqual(g.document.querySelectorAll('#spotActions button').map(control=>control.dataset.uiAction),['buildingUpgrade']);
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  assert(q('.building-panel [data-ui-action="upgrade"]').disabled);
  assert(q('.building-panel .requirement-note').textContent.includes('Requires Headquarters level 4'));
  assert(q('.building-panel .building-stats').textContent.includes('Range (tiles)'));
  assert(!g.document.querySelector('.building-panel .building-tools'));
  g.run("testTower.l=buildingLevelCap('tower');UI.refreshSelection()");
  click('#close');
  assert.deepEqual(g.document.querySelectorAll('#spotActions button').map(control=>control.dataset.uiAction),['buildingInfo']);
  click('#spotActions [data-ui-action="buildingInfo"]');
  assert(q('.building-panel .building-max').textContent.includes('Maximum level reached'));
  assert(q('.building-panel .building-stats').textContent.includes('Level 15'));
  assert(!g.document.querySelector('.building-panel .stat-gain'));
  assert(!g.document.querySelector('.building-panel .building-tools'));
});

test('live job Finish now button opens crystal confirmation and frees the builder',()=>{
  reset();
  g.run("activeB=getBuilding('b3');UI.selectBuilding(activeB);A.upgrade('b3',1);UI.showBuilding(activeB)");
  const gems=g.run('state.res.gems'),cost=g.run("finishJobInfo(getBuilding('b3')).cost.gems");
  click('.building-panel [data-ui-action="finishJob"]');
  assert(g.run('UI.isModalOpen()'));
  assert(g.ids.get('paneltitle').textContent.includes('Finish Headquarters'));
  assert.equal(g.run('state.res.gems'),gems);
  confirm();
  assert.equal(g.run("getBuilding('b3').l"),2);
  assert.equal(g.run('state.res.gems'),gems-cost);
  assert.equal(g.run('builderInfo().used'),0);
  click('#spotActions [data-ui-action="buildingUpgrade"]');
  assert(!g.ids.get('panelbody').querySelector('.job-card'));
});

test('stored tray restores the actual levelled building and Save commits its new position',()=>{reset();g.run("getBuilding('b9').l=3");const before=json('state.res');click('#settingsButton');click('.village-settings [data-ui-action="enterEdit"]');assert(!g.ids.get('editWorkbench').hidden);g.run("activeB=getBuilding('b9');UI.showBuilding(activeB)");click('.building-panel [data-ui-action="stash"]');assert(!g.ids.get('storedTray').hidden);assert.equal(g.ids.get('storedTray').querySelectorAll('.stored-item').length,1);assert(q('#editToolbar [data-ui-action="applyEdit"]').disabled);click('#storedTray [data-ui-action="restore"]');assert.equal(g.run('moving.id'),'b9');const p=freeTile('tower',"getBuilding('b9')");g.clickGrid(...p);assert(g.ids.get('storedTray').hidden);assert(!q('#editToolbar [data-ui-action="applyEdit"]').disabled);click('#editToolbar [data-ui-action="applyEdit"]');assert.equal(g.run('editSession'),null);assert.equal(g.run("getBuilding('b9').l"),3);assert.deepEqual(json("[getBuilding('b9').x,getBuilding('b9').y]"),p);assert.deepEqual(json('state.res'),before)});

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

test('settings buttons persist high/balanced detail and island motion',()=>{reset();click('#settingsButton');click('[data-ui-action="quality"][data-ui-arg="balanced"]');assert.equal(g.run('qualityMode'),'balanced');click('[data-ui-action="motion"]');assert.equal(g.run('ambientMotion'),false);const prefs=JSON.parse(g.storage.get('frontier-visual-settings'));assert.equal(prefs.quality,'balanced');assert.equal(prefs.motion,false);click('[data-ui-action="quality"][data-ui-arg="high"]');click('[data-ui-action="motion"]');assert.equal(g.run('qualityMode'),'high');assert.equal(g.run('ambientMotion'),true);click('[data-ui-action="army"]');assert.equal(g.ids.get('paneltitle').textContent,'Your village guard')});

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
  assert.deepEqual(JSON.parse(g.storage.get('frontier-visual-settings')),{motion:true,quality:'high',uiSize:150});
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
    ['gold',6584,30000,'Gold',3],['wood',1500,20000,'Planks',1],['wheat',0,20000,'Wheat',1],['stone',1200,20000,'Stone',1],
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
  g.run(`state.buildings.push({id:'b981',type:'market',x:${marketTile[0]},y:${marketTile[1]},l:1,r:0,storedYield:0});markWorld();`);
  click('#stoneCard');click('[data-ui-action="buyStone"]');
  assert.equal(g.run('state.res.stone'),3700);
  assert.equal(q('.storage-meter').getAttribute('aria-valuenow'),'3700');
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
  assert.equal(JSON.parse(g.storage.get('frontier-strategy-v11')).res.gold,before+earned-cost);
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
  assert(q('[data-build="tower"]').disabled);
  g.tick(g.run("types.tower.buildSeconds")*1000);
  assert(!q('[data-build="tower"]').disabled);
  click('#close');
  click('#settingsButton');
  click('.village-settings [data-ui-action="builders"]');
  assert(q('.army-count').textContent.includes('2 / 2'));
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

test('phone viewport runs the packaged HUD, building details and searchable catalogue',()=>{const phone=loadGame(file,{now:NOW,width:390,height:844,dpr:1,saved:existingVillage});const warm=phone.warm(320);assert(phone.run('worldReady'));assert.equal(phone.ids.get('gold').textContent,'6.58k');assert(phone.ids.get('ironCard').hidden);snapshot('phone-hud',phone);phone.run("activeB=getBuilding('b3');UI.showBuilding(activeB)");assert(phone.run('UI.isModalOpen()'));assert(q('.building-panel .building-stats',phone));snapshot('phone-upgrade',phone);click('#close',phone);click('#buildButton',phone);assert(phone.run('UI.isCatalogOpen()'));settle(15,phone);const models=phone.ids.get('buildGrid').querySelectorAll('img');assert.equal(models.length,13);assert(models.every(i=>i.src.startsWith('data:image/png')));snapshot('phone-catalog',phone);const search=q('#catalogSearch',phone);search.value='barracks';search.dispatchEvent({type:'input'});assert.equal(phone.document.querySelectorAll('.build-card').length,1);assert.equal(q('.build-card',phone).dataset.build,'barracks');return {viewport:[390,844],models:models.length,warm}});

const relativeReportPath=file=>path.relative(root,file).split(path.sep).join('/');
const report={file:relativeReportPath(file),sourceSha256:g.sourceSha256,kind:'Packaged actual game/UI with native Canvas and DOM-lite; actual DOM/CSS exports, no browser layout/device compatibility claim',passed:results.filter(x=>x.ok).length,failed:results.filter(x=>!x.ok).length,snapshotDirectory:relativeReportPath(output),results};const reportPath=path.join(root,'tests/v11-ui-results.json');fs.writeFileSync(reportPath,JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.passed,failed:report.failed,report:relativeReportPath(reportPath)}));process.exitCode=report.failed?1:0;
