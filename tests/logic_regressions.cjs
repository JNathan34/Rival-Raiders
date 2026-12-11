#!/usr/bin/env node
/* v11 actual core/action regression tests. DOM-lite and native Canvas are used;
 * visual-engine stubs isolate economy/layout transactions. This does not claim
 * browser, CSS layout, touch-device, or multiplayer compatibility. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {loadGame}=require('./local_game_harness.cjs');
const existingVillage={'frontier-strategy-v11':JSON.stringify(require('./fixtures/v11-starter-village.json'))};
const root=path.resolve(__dirname,'..'),corePath=path.join(root,'src/game-core.js'),actionPath=path.join(root,'src/game-actions.js');
const questPath=path.join(root,'src/daily-quests.js'),quests=fs.readFileSync(questPath,'utf8');
const archipelago=fs.readFileSync(path.join(root,'src/archipelago.js'),'utf8');
const elemental=fs.readFileSync(path.join(root,'src/elemental-statues.js'),'utf8');
const headquarters=fs.readFileSync(path.join(root,'src/headquarters-progression.mjs'),'utf8').replace(/^export /gm,'');
const mines=fs.readFileSync(path.join(root,'src/mine-rules.mjs'),'utf8').replace(/^export /gm,'');
const defenses=fs.readFileSync(path.join(root,'src/defense-stats.mjs'),'utf8').replace(/^export /gm,'');
const playerProgression=fs.readFileSync(path.join(root,'src/player-progression.mjs'),'utf8').replace(/^export /gm,'');
const roster=fs.readFileSync(path.join(root,'src/raider-roster.mjs'),'utf8').replace(/^export /gm,'');
const core=fs.readFileSync(corePath,'utf8').replace('/*__HEADQUARTERS_PROGRESSION__*/',headquarters).replace('/*__MINE_RULES__*/',mines).replace('/*__DEFENSE_STATS__*/',defenses).replace('/*__PLAYER_PROGRESSION__*/',playerProgression).replace('/*__RAIDER_ROSTER__*/',roster),actions=fs.readFileSync(actionPath,'utf8'),icons=fs.readFileSync(path.join(root,'src/ui-icons.js'),'utf8'),NOW=1800000000000;
const audio=fs.readFileSync(path.join(root,'src/game-audio.js'),'utf8');
const stubs=`width=1280;height=800;fit=1;scale=1;let qualityMode='high',ambientMotion=true,worldReady=true,renderActive=true;
const __calls=[],__toasts=[];let __modal=null;
const UI={init(){},costMarkup(){return ''},updateHUD(){},updatePlacement(){},updateEditToolbar(){},closeCatalog(){},hideSelection(){},selectBuilding(b){this.showBuilding(b)},selectObstacle(n){this.showObstacle(n)},showBuilding(b){__calls.push(['building',b?.id])},showObstacle(){},showLandingCraftUpgrade(){},showArmy(){},refreshSelection(){},toast(s){__toasts.push(s)},closeModal(){__modal=null},modal(title,html,buttons){__modal={title,html,buttons}},isModalOpen(){return !!__modal},isCatalogOpen(){return false}};
function art(){return ''}function warmWorld(){}function saveVisualSettings(){}function objects(){return []}function objectModelSprite(){return {x:0,y:0,w:64,h:64}}function modelHit(){return false}function harbourHit(){return null}
`;
function load(saved=existingVillage,now=NOW){return loadGame(corePath,{now,dpr:1,saved,html:'<!doctype html><body><canvas id="world"></canvas><script>'+core.replace('/*__ELEMENTAL_STATUES__*/',elemental).replace('/*__AUDIO_ENGINE__*/',audio).replace('/*__DAILY_QUESTS__*/',quests).replace('/*__ARCHIPELAGO__*/',archipelago).replace('/*__VISUAL_ENGINE__*/',stubs).replace('/*__UI_ENGINE__*/',icons).replace('/*__ACTIONS__*/',actions)+'</script></body>'})}
const json=(g,s)=>JSON.parse(g.run('JSON.stringify('+s+')'));
const state=g=>json(g,'state');
const res=g=>json(g,'state.res');
const buildings=g=>json(g,'state.buildings');
function confirm(g){assert(g.run('!!__modal'),'Expected an actual confirmation dialog');g.run('__modal.buttons.at(-1).onClick()')}
function tile(g,type='tower',ignore='null'){const v=json(g,`(()=>{for(let y=24;y<40;y++)for(let x=24;x<40;x++)if(canPlace('${type}',x,y,${ignore})&&(!${ignore}||x!==${ignore}.x||y!==${ignore}.y))return [x,y];return null})()`);assert(v,'No valid fixture tile for '+type);return v}
function choose(g,p){g.run(`pending=${JSON.stringify(p)};if(placement.wall)placement.path=[pending]`)}
function rich(g){g.run('state.res.gold=20000;state.res.wood=15000;state.res.stone=15000')}
function changedCost(before,after,cost){for(const k of Object.keys(before))assert.equal(after[k],before[k]-(cost[k]||0),k+' charge differs')}
function layout(bs){return bs.map(b=>({id:b.id,type:b.type,x:b.x,y:b.y,r:b.r,l:b.l}));}
function freeLine(g,n=4){const line=json(g,`(()=>{for(let y=24;y<40;y++)for(let x=24;x<=40-${n};x++){const cells=Array.from({length:${n}},(_,i)=>[x+i,y]);if(cells.every(([a,b])=>canPlace('wall',a,b)))return cells;}return null})()`);assert(line,'No unobstructed wall run');return line}
const results=[];
function test(name,fn){try{const detail=fn();results.push({name,ok:true,detail});console.log('PASS',name)}catch(error){results.push({name,ok:false,error:error.stack});console.error('FAIL',name,error.message)}}
function assignQuest(g,id,targets){
  g.run(`{
    const id=${JSON.stringify(id)},targets=${JSON.stringify(targets)};
    const steps=dailyQuestCatalog.get(id).requirements.map(({metric},i)=>({metric,target:targets[i],progress:0}));
    state.dailyQuests.quests=[{id,steps,claimed:false},...state.dailyQuests.quests.filter(q=>q.id!==id).slice(0,3)];
  }`);
}

test('the forest island is buildable without region purchases',()=>{
  const g=load();
  assert.equal(g.run('N'),64);
  assert(g.run('nodes.some(n=>treeDistance(n)>=18)'));
  assert(g.run('state.buildings.every(b=>land(b.x,b.y)===2)'));
  assert.equal(g.run('typeof A.unlock'),'undefined');
  assert.equal(g.run('Object.hasOwn(state,"unlocked")'),false);
});

test('a new village has a clear grass approach above a wide southwest beach',()=>{
  const g=load({}),hall=json(g,"getBuilding('b3')");
  assert(g.run('state.coastalStart'));
  assert.deepEqual([hall.x,hall.y],[25,42]);
  assert(g.run('isPath(26,45)&&isPath(26,46)&&isPath(26,47)'));
  for(let x=18;x<=24;x++)for(let y=55;y<=60;y++)assert.equal(g.run(`land(${x},${y})`),1);
  for(let x=30;x<=41;x++)for(let y=57;y<=60;y++){
    assert.equal(g.run(`land(${x},${y})`),1);
    assert(g.run(`isLandingApproach(${x},${y})`));
  }
  assert(g.run('isLandingApproach(30,43)&&land(30,43)===2'));
  assert(g.run('![...nodeMap.values()].some(({x,y})=>isLandingApproach(x,y))'));
  assert.equal(g.run('land(21,63)'),0);
  for(let y=51;y<=54;y++)assert(g.run(`canPlace('tower',21,${y})`));
  assert.equal(g.run("placementProblem('tower',21,55)"),'Buildings need solid grass');
  assert(g.run("state.buildings.every(b=>canPlace(b.type,b.x,b.y,b))"));
  const reloaded=load(Object.fromEntries(g.storage));
  assert(reloaded.run('state.coastalStart'));
  assert.deepEqual(layout(buildings(reloaded)),layout(buildings(g)));
});

test('the new coastal Headquarters site only applies to fresh villages',()=>{
  const g=load({}),old=state(g),hall=old.buildings.find(b=>b.type==='hq');
  Object.assign(hall,{x:22,y:44,l:3});
  old.buildings=old.buildings.filter(b=>b.type==='hq'||b.type==='lumber');
  old.paths=['21,47'];
  const resumed=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(json(resumed,"[getBuilding('b3').x,getBuilding('b3').y,getBuilding('b3').l]"),[22,44,3]);
  assert.deepEqual(state(resumed).paths,old.paths);
});

test('an older inland village retains its layout, shoreline outpost and clearing prices',()=>{
  const original=load(),saved=state(original);
  delete saved.coastalStart;
  saved.buildings=json(original,'formerStarterBuildings(inlandVillageOrigin)');
  saved.buildings.push({id:'b500',type:'tower',x:19,y:54,l:2,r:0});
  saved.cleared=['19,54'];
  const g=load({'frontier-strategy-v11':JSON.stringify(saved)});
  assert.equal(g.run('state.coastalStart'),false);
  assert(g.run('isPath(29,31)&&!isPath(21,46)'));
  assert(!g.run('nodes.some(n=>n.inlandRegrowth&&obstacleById(n.id))'));
  assert.equal(g.run("treePrice({size:'mature',x:32,y:32})"),700);
  assert.deepEqual(layout(buildings(g)),layout(saved.buildings));
  assert.deepEqual(state(g).cleared,saved.cleared);
  assert.deepEqual(res(g),saved.res);
  assert.equal(g.storage.has('frontier-strategy-v11-recovery'),false);
});

test('the former inland clearing regrows around saved buildings, paths and cleared tiles',()=>{
  const g=load({}),saved=state(g);
  const regrown=json(g,"nodes.filter(n=>n.inlandRegrowth&&n.x>=24&&n.x<40&&n.y>=24&&n.y<40&&obstacleById(n.id))");
  assert(regrown.length>=30);
  assert.deepEqual(new Set(regrown.map(n=>n.type)),new Set(['pine','tree']));
  assert(g.run("[...coastalPaths].every(id=>!obstacleById(id))"));
  const [cleared,house,path,untouched]=regrown;
  saved.cleared.push(cleared.id);
  saved.paths=[...json(g,'[...coastalPaths]'),path.id];
  saved.buildings.push({id:'b500',type:'tower',x:house.x,y:house.y,l:1});
  const resumed=load({'frontier-strategy-v11':JSON.stringify(saved)});
  assert(!resumed.run(`obstacleById('${cleared.id}')||obstacleById('${house.id}')||obstacleById('${path.id}')`));
  assert(resumed.run(`obstacleById('${untouched.id}').inlandRegrowth`));
  assert(resumed.run(`isPath(${path.x},${path.y})`));
  assert.equal(resumed.run(`getBuilding('b500').x`),house.x);
  assert.deepEqual(new Set(state(resumed).cleared),new Set([cleared.id,house.id,path.id]));
  assert.deepEqual(state(load(Object.fromEntries(resumed.storage))).cleared,state(resumed).cleared);
});

test('the decorative ruin stays clear and can move aside for an older saved building',()=>{
  const g=load(),site=json(g,'landmarkSites[state.landmarkSite]');
  assert.deepEqual(site,[19,17]);
  assert.equal(g.run('placementProblem("tower",19,17)'),'The stone ruin occupies this space');
  assert.equal(g.run('nodeAt(19,17)'),undefined);
  const old=state(g);
  old.buildings.push({id:'b500',type:'tower',x:site[0],y:site[1],l:1});
  const migrated=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.equal(migrated.run('getBuilding("b500").x'),site[0]);
  assert.notDeepEqual(json(migrated,'landmarkSites[state.landmarkSite]'),site);
  assert.equal(migrated.run('landmarkAt(19,17)'),false);
  assert.equal(load(Object.fromEntries(migrated.storage)).run('state.landmarkSite'),migrated.run('state.landmarkSite'));
});

test('v10 migration shifts buildings and clearings by 19 and preserves active levels',()=>{
  const legacy=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/v10-village.json'),'utf8'));
  legacy.res={gold:12345,wood:9876,stone:8765,gems:71};
  legacy.buildings.find(b=>b.type==='hq').l=3;
  legacy.buildings.find(b=>b.type==='tower').l=4;
  legacy.cleared=['6,6','8,8'];
  const raw=JSON.stringify(legacy),g=load({'frontier-strategy-v10':raw}),actual=state(g);
  const expected=legacy.buildings.filter(b=>!['windmill','gate','forge','statue'].includes(b.type)).map(b=>[b.type==='stonewall'?'wall':b.type,b.x+19,b.y+19,b.l]);
  assert.deepEqual(actual.res,{...legacy.res,wheat:0,iron:0});
  assert.deepEqual(actual.buildings.map(b=>[b.type,b.x,b.y,b.l]),expected);
  assert(actual.cleared.includes('25,25'));
  assert(actual.cleared.includes('27,27'));
  for(const b of actual.buildings){
    const size=g.run(`types['${b.type}'].size`);
    for(let x=b.x;x<b.x+size;x++)for(let y=b.y;y<b.y+size;y++)assert(actual.cleared.includes(x+','+y));
  }
  assert.equal(g.storage.get('frontier-strategy-v10'),raw);
  assert(g.storage.has('frontier-strategy-v11'));
});

test('migrated custom foundations stay cleared after their building moves',()=>{const legacy=JSON.parse(fs.readFileSync(path.join(root,'tests/fixtures/v10-village.json'),'utf8'));legacy.buildings.push({type:'cottage',x:11,y:8,l:2});const g=load({'frontier-strategy-v10':JSON.stringify(legacy)});assert(g.run("nodeMap.has('30,27')"),'Fixture must cover a newly generated forest node');assert(g.run("clearedLookup.has('30,27')"));const id=g.run("state.buildings.find(b=>b.type==='cottage'&&b.x===30&&b.y===27).id"),p=tile(g,'cottage',`getBuilding('${id}')`);g.run(`A.move('${id}')`);choose(g,p);assert(g.run('A.confirm()'));assert.equal(g.run('nodeAt(30,27)'),undefined);assert(g.run("clearedLookup.has('30,27')"));assert.equal(g.run(`getBuilding('${id}').l`),2);return {oldFoundation:[30,27],movedTo:p}});

test('valid v11 save wins over legacy data and remains stable on reload',()=>{const g=load();g.run('state.res.gold=9876;save()');const legacy='{"res":{"gold":1}}';const next=load({...Object.fromEntries(g.storage),'frontier-strategy-v10':legacy});assert.equal(next.run('state.res.gold'),9876);assert.deepEqual(layout(buildings(next)),layout(buildings(g)));assert.equal(next.storage.get('frontier-strategy-v10'),legacy)});

test('village customization preserves legacy Headquarters progress, resources and layout across reload',()=>{
  const old=state(load());
  delete old.profile;
  delete old.playerXp;
  old.buildingProgressionRevision=2;
  old.level=25;
  old.buildings.find(b=>b.type==='hq').l=25;
  const g=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(state(g).profile,{name:'Oakhaven',username:'Player',crest:'oak',color:'teal'});
  assert.equal(g.run('state.playerXp'),480);
  assert.equal(g.run('playerLevel()'),5);
  assert(g.run("A.setVillageProfile({name:'  Tidewater   Point  ',username:'  Cove   Keeper  ',crest:'wave',color:'plum'})"));
  const loaded=state(load(Object.fromEntries(g.storage)));
  assert.deepEqual(loaded.profile,{name:'Tidewater Point',username:'Cove Keeper',crest:'wave',color:'plum'});
  assert.equal(loaded.playerXp,480);
  assert.deepEqual(loaded.res,old.res);
  assert.deepEqual(layout(loaded.buildings),layout(old.buildings));
  assert.equal(loaded.level,25);
  assert.equal(g.run('headquartersProgress()'),25);
  assert.equal(g.run("normalizeVillageProfile({crest:'constructor',color:'coral'}).crest"),'oak');
  assert.equal(g.run("normalizeVillageProfile({crest:'constructor',color:'coral'}).color"),'teal');
  assert.equal(g.run("A.setVillageProfile({name:'Longstanding Village Bay'})"),false);
  const legacyName='Longstanding Village Bay';
  const legacyProfile=load({'frontier-strategy-v11':JSON.stringify({...loaded,profile:{...loaded.profile,name:legacyName}})});
  assert.equal(state(legacyProfile).profile.name,legacyName);
  assert(legacyProfile.run("A.setVillageProfile({...state.profile,crest:'sail'})"));
  assert.equal(state(load(Object.fromEntries(legacyProfile.storage))).profile.name,legacyName);
  g.run("localStorage.setItem=()=>{throw new Error('storage blocked')}");
  assert.equal(g.run("A.setVillageProfile({name:'Unsaved Cove',username:'Unsaved Player',crest:'sail',color:'blue'})"),false);
  assert.deepEqual(state(g).profile,loaded.profile);
});

test('completed building work advances player level independently and awards XP once',()=>{
  const g=load();
  assert.equal(g.run('playerLevel()'),1);
  rich(g);
  g.run("state.level=getBuilding('b3').l=3;state.playerXp=90;A.build('cottage')");
  choose(g,tile(g,'cottage'));
  assert(g.run('A.confirm()'));
  assert.equal(g.run('state.playerXp'),90);
  const pending=state(g),job=pending.buildings.at(-1);
  assert.equal(job.type,'cottage');

  job.buildEndsAt=NOW-1;
  const afterOffline=load({'frontier-strategy-v11':JSON.stringify(pending)});
  assert.equal(afterOffline.run('state.playerXp'),100);
  assert.equal(load(Object.fromEntries(afterOffline.storage)).run('state.playerXp'),100);

  g.tick(job.jobDuration);
  assert.equal(g.run('state.playerXp'),100);
  assert.equal(g.run('playerLevel()'),2);
  assert.equal(g.run('state.level'),3);
  g.run(`A.upgrade('${job.id}',1);A.finishJob('${job.id}')`);
  assert.equal(g.run('state.playerXp'),100);
  confirm(g);
  assert.equal(g.run('state.playerXp'),120);
  g.run("const wall=state.buildings.find(b=>b.type==='wall');A.upgrade(wall.id,1)");
  assert.equal(g.run('state.playerXp'),120);
  g.tick(g.run('wall.jobDuration'));
  assert.equal(g.run('state.playerXp'),122);
  assert.equal(g.run("typeof A.sell"),'undefined');
  const reopened=load(Object.fromEntries(g.storage));
  assert.equal(reopened.run('state.playerXp'),122);
  assert.equal(reopened.run(`getBuilding('${job.id}').l`),2);
});

test('Sawmill and quarry rates apply while old stored output keeps its resource type',()=>{
  const initial=load(),old=state(initial),stock={...old.res};
  delete old.productionRevision;
  old.buildings.find(b=>b.type==='cottage').storedYield=31;
  old.buildings.find(b=>b.type==='quarry').storedYield=47;
  old.buildings.push({id:'b12',type:'windmill',x:36,y:35,l:1,storedYield:29});
  old.buildings.find(b=>b.type==='farm').storedYield=36;
  const g=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(state(g).res,{...stock,stone:stock.stone+47,wood:stock.wood+29,gold:stock.gold+67});
  assert.deepEqual(json(g,"Object.keys(types).filter(key=>types[key].yield==='wood')"),['lumber']);
  assert.equal(g.run("types.lumber.name"),'Sawmill');
  assert.equal(g.run("types.mine.yield"),'gold');
  assert.equal(g.run("types.quarry.yield"),'stone');
  assert.equal(g.run("types.cottage.yield"),'gold');
  assert.equal(g.run("types.windmill.yield"),undefined);
  assert.equal(g.run("types.farm.yield"),'wheat');
  const outputBefore=g.run("getBuilding('b5').storedYield");
  assert.equal(outputBefore,0);
  g.tick(30000);
  g.run('advanceSimulation()');
  const output=g.run("getBuilding('b5').storedYield");
  assert(output>0);
  const before=state(g).res;
  g.run("collectBuilding('b5')");
  assert.deepEqual(state(g).res,{...before,stone:before.stone+1});
  assert.deepEqual(state(load(Object.fromEntries(g.storage))).res,state(g).res);
  const v3=require('./fixtures/v11-starter-village.json');
  const migrated=load({'frontier-strategy-v11':JSON.stringify(v3)});
  assert.equal(migrated.run('state.res.gold'),v3.res.gold+84);
  assert.equal(migrated.run("getBuilding('b5').storedYield"),0);
  assert.equal(load(Object.fromEntries(migrated.storage)).run('state.res.gold'),v3.res.gold+84);
});

test('corrupt saves are rejected, recovered and replaced with a valid fresh village',()=>{const g=load(),valid=state(g),cases={};for(const [label,mutate] of [
 ['negative resources',x=>x.res.gold=-1],['missing resource',x=>delete x.res.wood],['resource strings',x=>x.res.stone='900'],['outside map',x=>x.buildings[0].x=999],['fractional coordinate',x=>x.buildings[0].x=2.5],['invalid level',x=>x.buildings[0].l=26],['duplicate ID',x=>x.buildings[1].id=x.buildings[0].id],['overlap',x=>{x.buildings[1].x=x.buildings[0].x;x.buildings[1].y=x.buildings[0].y}],['missing HQ',x=>x.buildings=x.buildings.filter(b=>b.type!=='hq')],['water footprint',x=>{x.buildings[0].x=0;x.buildings[0].y=0}],...['unknown','toString','constructor','__proto__'].map(type=>['invalid type '+type,x=>x.buildings[0].type=type])]){const b=structuredClone(valid);mutate(b);cases[label]=b;assert.equal(g.run('validateVillage('+JSON.stringify(b)+')'),null,label)}const broken='{"broken":',fallback=load({'frontier-strategy-v11':broken});assert.equal(fallback.storage.get('frontier-strategy-v11-recovery'),broken);assert.deepEqual(layout(buildings(fallback)),layout(json(fallback,'fresh().buildings')));assert.equal(fallback.run('state.res.gold'),650);return {rejectedCases:Object.keys(cases).length,recoveryKept:true}});

test('tree clearing charges only when affordable and cannot be charged twice',()=>{const g=load();const n=json(g,"nodes.find(n=>n.type!=='rock'&&nodeAt(n.x,n.y))"),info=json(g,`obstacleInfo(nodeMap.get('${n.id}'))`);g.run('state.res.gold='+Math.max(0,info.cost.gold-1));const denied=state(g);g.run(`A.clearTree('${n.id}')`);assert.deepEqual(state(g),denied);g.run('state.res.gold='+info.cost.gold);const before=res(g);g.run(`A.clearTree('${n.id}')`);const after=res(g);assert.equal(after.gold,0);assert.equal(after.wood,before.wood+info.reward.wood);assert(g.run(`clearedLookup.has('${n.id}')`));assert.equal(g.run(`nodeAt(${n.x},${n.y})`),undefined);const done=state(g);g.run(`A.clearTree('${n.id}')`);assert.deepEqual(state(g),done);return {cost:info.cost.gold,reward:info.reward}});

test('bush clearing costs gold, credits planks and stays cleared after reload',()=>{
  const g=load(),bush=json(g,"[...nodeMap.values()].find(n=>n.type==='shrub'&&obstacleById(n.id))");
  const key=JSON.stringify(bush.id),info=json(g,'obstacleInfo(obstacleById('+key+'))');
  assert(g.run(`canPlace('wall',${bush.x},${bush.y})`),'A bush leaves its tile buildable');
  const clear=()=>g.run('A.clearTree('+key+')');
  g.run('state.res.gold='+Math.max(0,info.cost.gold-1));
  const denied=state(g);clear();assert.deepEqual(state(g),denied);
  g.run('state.res.gold='+info.cost.gold);
  const before=res(g);clear();
  assert.equal(res(g).gold,0);
  assert.equal(res(g).wood,before.wood+info.reward.wood);
  assert.deepEqual(json(g,'clearanceQuestMetrics(nodeMap.get('+key+'))'),['clear.any']);
  const done=state(g);clear();assert.deepEqual(state(g),done);
  const reloaded=load(Object.fromEntries(g.storage));
  assert.equal(reloaded.run('obstacleById('+key+')'),undefined);
  assert(reloaded.run('state.cleared.includes('+key+')'));
});

test('distant trees charge more and clearing one opens its square to construction',()=>{
  const g=load();rich(g);
  g.run("state.level=getBuilding('b3').l=4");
  const tree=json(g,"nodes.find(n=>n.type!=='rock'&&n.size==='young'&&treeDistance(n)>=18&&nodeAt(n.x,n.y))");
  const info=json(g,"obstacleInfo(nodeMap.get('"+tree.id+"'))");
  assert(info.cost.gold>250);
  assert.equal(g.run("canPlace('tower',"+tree.x+","+tree.y+")"),false);
  const before=res(g);
  g.run("A.clearTree('"+tree.id+"')");
  assert.equal(res(g).gold,before.gold-info.cost.gold);
  assert.equal(res(g).wood,before.wood+info.reward.wood);
  assert.equal(g.run("state.stats.outskirtsCleared"),1);
  assert.equal(g.run("canPlace('tower',"+tree.x+","+tree.y+")"),true);
  g.run("A.build('tower')");
  choose(g,[tree.x,tree.y]);
  assert.equal(g.run('A.confirm()'),true);
});

test('former region purchases no longer gate saved outposts or erase pending rewards',()=>{
  const g=load(),old=state(g);
  delete old.dailyQuests;
  delete old.pendingMilestones;
  old.unlocked=['3,3'];
  old.stats.regionsClaimed=2;
  old.buildings.push({id:'b999',type:'tower',x:44,y:36,l:2});
  const resumed=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.equal(resumed.run("getBuilding('b999').l"),2);
  assert.deepEqual(json(resumed,'state.pendingMilestones'),['frontier']);
  assert.equal(resumed.run('Object.hasOwn(state,"unlocked")'),false);
  assert.deepEqual(res(resumed),old.res);
  assert.equal(resumed.run('A.claimPreviousQuests()'),true);
  assert.deepEqual(res(resumed),{...old.res,gold:old.res.gold+1_200,stone:old.res.stone+250,gems:old.res.gems+5});
  assert.equal(load(Object.fromEntries(resumed.storage)).run('A.claimPreviousQuests()'),false);
});

test('removal price follows the fixed village centre at all Headquarters positions',()=>{
  const g=load(),prices=()=>json(g,"[treePrice({size:'mature',x:23,y:45}),treePrice({size:'mature',x:36,y:44}),treePrice({size:'mature',x:45,y:47})]");
  const initial=prices();
  assert.equal(initial[0],700);
  assert(initial[2]>initial[1]&&initial[1]>initial[0]);
  g.run("getBuilding('b3').x=38");
  assert.deepEqual(prices(),initial);
});

test('young and ancient trees charge individually at their own prices',()=>{
  const g=load(),target=json(g,"nodes.find(n=>n.type!=='rock'&&n.size==='young'&&treeDistance(n)<=8)"),
        ancient=json(g,"nodes.find(n=>n.type!=='rock'&&n.size==='ancient'&&treeDistance(n)<=8)");
  assert(target&&ancient,'Missing owned tree fixtures');
  assert.equal(g.run('typeof A.clearRegion'),'undefined');
  g.run('state.res.gold=250');
  g.run("A.clearTree('"+target.id+"')");
  assert.equal(g.run('state.res.gold'),0);
  assert.deepEqual(state(g).cleared,[target.id]);
  g.run('state.res.gold=1999');
  g.run("A.clearTree('"+ancient.id+"')");
  assert.deepEqual(state(g).cleared,[target.id]);
  g.run('state.res.gold=2000');
  g.run("A.clearTree('"+ancient.id+"')");
  assert.equal(g.run('state.res.gold'),0);
  assert.deepEqual(state(g).cleared,[target.id,ancient.id]);
});

test('single construction commits exact cost and cancels without changes',()=>{const g=load();rich(g);g.run("state.level=getBuilding('b3').l=4");const before=state(g);g.run("A.build('tower')");choose(g,tile(g));assert.deepEqual(state(g),before);g.run('A.cancelPlacement()');assert.deepEqual(state(g),before);g.run("A.build('tower')");const p=tile(g);choose(g,p);const cost=json(g,'placementInfo().cost');assert(g.run('A.confirm()'));const after=state(g);changedCost(before.res,after.res,cost);assert.equal(after.buildings.length,before.buildings.length+1);const b=after.buildings.at(-1);assert.deepEqual([b.x,b.y],p);assert(b.buildEndsAt>NOW);assert.equal(g.run('A.confirm()'),false);assert.deepEqual(state(g),after);return {tile:p,cost}});

test('occupied, uncleared and water footprints cannot charge construction',()=>{
  const g=load(),tree=json(g,'nodes.find(n=>nodeAt(n.x,n.y))'),hall=json(g,"getBuilding('b3')");
  rich(g);
  g.run("state.level=getBuilding('b3').l=4");
  for(const p of [[hall.x,hall.y],[tree.x,tree.y],[0,0]]){
    g.run("A.build('tower')");
    choose(g,p);
    const before=state(g);
    assert(!g.run('placementInfo().valid'));
    assert.equal(g.run('A.confirm()'),false);
    assert.deepEqual(state(g),before);
    g.run('A.cancelPlacement()');
  }
  return {cases:3};
});

test('builder limits reject new jobs and timed jobs release builders',()=>{const g=load();rich(g);g.run("state.level=getBuilding('b3').l=4");const initial=g.run('builderInfo().total');assert.equal(initial,1);for(let i=0;i<initial;i++){g.run("A.build('tower')");choose(g,tile(g));assert(g.run('A.confirm()'))}assert.equal(g.run('builderInfo().free'),0);const before=state(g);g.run("A.build('cottage')");assert.equal(g.run('selection'),null);assert.deepEqual(state(g),before);g.tick(g.run('types.tower.buildSeconds')*1000);assert.equal(g.run('builderInfo().free'),1);assert(g.run("state.buildings.filter(b=>b.type==='tower').every(b=>!b.buildEndsAt)"));return {builders:initial,constructionSeconds:g.run('types.tower.buildSeconds')}});

test('a stale upgrade action cannot consume a third builder or charge resources',()=>{const g=load();rich(g);g.run("state.level=getBuilding('b3').l=6");const id=g.run("state.buildings.find(b=>b.type==='hq').id");for(let i=0;i<2;i++){g.run("A.build('tower')");choose(g,tile(g));assert(g.run('A.confirm()'))}assert.equal(g.run('builderInfo().free'),0);const before=state(g);g.run(`A.upgrade('${id}',6)`);assert.deepEqual(state(g),before);assert.equal(g.run(`getBuilding('${id}').buildEndsAt`),undefined)});

test('a finished farm feeds the spare housing in the starter Residence',()=>{
  const g=load({}),info=()=>json(g,'populationInfo()');
  assert.deepEqual(info(),{residents:2,limit:5,housing:5,food:2});
  assert(g.run("buildInfo('farm').allowed"));
  g.run("A.build('farm')");
  choose(g,tile(g,'farm'));
  assert(g.run('A.confirm()'));
  assert.equal(info().residents,2);
  g.tick(g.run('types.farm.buildSeconds')*1000);
  assert.deepEqual(info(),{residents:5,limit:5,housing:5,food:6});
  assert.deepEqual(json(g,'populationJobs().map(site=>site.type)'),['lumber','farm']);
  assert.deepEqual(json(load(Object.fromEntries(g.storage)),'populationInfo()'),info());
});

test('Headquarters gates new slots and keeps earlier villages with extra buildings playable',()=>{
  const g=load({});
  assert.deepEqual(json(g,"['cottage','farm','lumber','quarry','ironmine','mine'].map(type=>buildInfo(type).maxCount)"),[1,1,1,0,0,0]);
  assert.equal(g.run("buildInfo('lumber').reason"),'Building limit reached');
  const caps=json(g,`Object.fromEntries(['quarry','ironmine','mine','woodstorage','goldstorage','stonestorage','ironstorage'].map(type=>[
    type,[1,2,3,4,6,10,21,25].map(level=>buildingCountLimit(type,level))
  ]))`);
  assert.deepEqual(caps,{
    quarry:[0,0,0,0,0,1,1,1],ironmine:[0,0,0,0,0,1,1,1],mine:[0,0,0,0,1,1,1,1],
    woodstorage:[0,1,1,1,2,3,4,4],goldstorage:[0,0,1,1,2,3,4,4],
    stonestorage:[0,0,0,0,1,2,4,4],ironstorage:[0,0,0,0,0,2,4,4]
  });
  assert.deepEqual(json(g,"[upgradeQuote('hq',1).cost,upgradeQuote('lumber',1).cost,types.quarry.cost,types.ironmine.cost]"),
    [{wood:600},{wood:200},{wood:200},{wood:600,stone:200}]);
  const old=load();
  assert.equal(old.run("buildInfo('cottage').count"),2);
  assert.equal(old.run("buildInfo('cottage').reason"),'More slots at Headquarters level 3');
  assert.equal(old.run("getBuilding('b4').type"),'mine');
  assert(old.run("resourceRates().gold>=types.mine.rate"));
  assert.equal(old.run("dailyQuestAvailability(playerLevel()).has('build.cottage')"),false);
});

test('completed Headquarters levels 6 and 11 unlock permanent builder slots',()=>{
  for(const [level,total] of [[5,1],[10,2]]){
    const g=load();
    g.run(`state.level=getBuilding('b3').l=${level};Object.assign(state.res,upgradeQuote('hq',${level}).cost)`);
    assert.equal(g.run('builderInfo().total'),total);
    assert(g.run(`A.upgrade('b3',${level})!==false`));
    const duration=g.run("getBuilding('b3').jobDuration");
    g.tick(duration-1);
    assert.equal(g.run('builderInfo().total'),total);
    g.tick(1);
    assert.equal(g.run('builderInfo().total'),total+1);
    assert.equal(g.run('populationInfo().limit'),5+level*2);
    assert.equal(load(Object.fromEntries(g.storage),NOW+duration).run('builderInfo().total'),total+1);
  }
});

test('instant construction and upgrade spend only crystals and cannot complete twice',()=>{
  const g=load();
  g.run("state.level=getBuilding('b3').l=3;Object.assign(state.res,{gold:0,wood:0,gems:500});A.build('farm')");
  choose(g,tile(g,'farm'));
  assert(!g.run('placementInfo().valid'));
  assert(g.run('placementInfo().instant.allowed'));
  const buildPrice=g.run('placementInfo().instant.cost.gems'),before=res(g);
  const count=g.run('state.buildings.length'),xp=g.run('state.playerXp');
  g.run('A.instantPlacement();__instantCommit=__modal.buttons.at(-1).onClick');
  assert.deepEqual(res(g),before);
  confirm(g);
  assert.deepEqual(res(g),{...before,gems:before.gems-buildPrice});
  assert.equal(g.run('state.buildings.length'),count+1);
  assert.equal(g.run('state.buildings.at(-1).buildEndsAt'),undefined);
  assert.equal(g.run('state.playerXp'),xp+10);
  g.run('__instantCommit()');
  assert.equal(g.run('state.res.gems'),before.gems-buildPrice);

  const upgradePrice=g.run("upgradeInfo(getBuilding('b3')).instant.cost.gems");
  g.run("A.instantUpgrade('b3',3);__instantCommit=__modal.buttons.at(-1).onClick");
  confirm(g);
  assert.equal(g.run('state.level'),4);
  assert.equal(g.run("getBuilding('b3').buildEndsAt"),undefined);
  assert.equal(g.run('builderInfo().used'),0);
  assert.equal(g.run('state.playerXp'),xp+30);
  g.run('__instantCommit()');
  assert.deepEqual(res(g),{...before,gems:before.gems-buildPrice-upgradePrice});
});

test('Headquarters previews the unlocks granted by every upgrade',()=>{
  const g=load();
  const levelTwo=json(g,'headquartersUnlocks(1,2)');
  assert(levelTwo.buildings.some(b=>b.type==='woodstorage'&&b.newBuilding));
  assert(levelTwo.buildings.some(b=>b.type==='cottage'&&b.added===1&&!b.newBuilding));
  assert(levelTwo.troops.includes('gunner'));
  const later=json(g,'headquartersStages.slice(1).map((to,index)=>headquartersUnlocks(headquartersStages[index],to))');
  assert(later.every(level=>level.upgrades.some(item=>item.type==='landingCraft')));
  assert.equal(later[4].builders,1);
  assert(later[2].buildings.some(b=>b.type==='landingCraft'&&b.added===1));
});

test('the Build menu and Headquarters preview agree at every named building unlock',()=>{
  const g=load({}),unlocks={goldstorage:3,landmine:4,mortar:4,machinegun:4,stonestorage:6,cannon:6,
    quarry:7,ironstorage:9,flamethrower:9,ironmine:10,antitankmine:10,rocketlauncher:13,emplauncher:17,empmine:21};
  g.run('Object.assign(state.res,{gold:1000000,wood:1000000,stone:1000000,iron:1000000})');
  for(const [type,level] of Object.entries(unlocks)){
    const key=JSON.stringify(type);
    g.run(`state.level=getBuilding('b3').l=${level-1}`);
    assert.equal(g.run(`buildInfo(${key}).reason`),'Requires Headquarters level '+level,type);
    g.run(`state.level=getBuilding('b3').l=${level}`);
    assert.equal(g.run(`buildInfo(${key}).allowed`),true,type);
    assert.equal(g.run(`headquartersUnlocks(${level-1},${level}).buildings.some(b=>b.type===${key}&&b.newBuilding)`),true,type);
  }
  assert(g.run("[6,7,8,9].every(level=>!upgradeQuote('hq',level).cost.iron)"));
  assert(g.run("upgradeQuote('hq',10).cost.iron>0"));
});

test('published construction timers follow the displayed level and cover every upgrade',()=>{
  const g=load();
  assert.deepEqual(json(g,`['tower','cottage','quarry','ironmine','emplauncher'].map(type=>types[type].buildSeconds)`),
    [60,120,4500,7200,28800]);
  assert.deepEqual(json(g,`['mortar','machinegun','cannon','flamethrower','rocketlauncher','emplauncher','empmine'].map(type=>types[type].unlock)`),
    [4,4,6,9,13,17,21]);
  assert.deepEqual(json(g,`[['hq',1],['hq',2],['tower',1],['radar',1],['lumber',4],['rocketlauncher',1],['hq',24]].map(([type,level])=>upgradeQuote(type,level).seconds)`),
    [300,3600,300,900,9000,21600,244800]);
  assert.equal(g.run('landingCraftBuildInfo().seconds'),120);
  assert(g.run(`Object.keys(types).filter(activeBuildingType).every(type=>{
    const timers=constructionMinutes[type],cap=buildingLevelCap(type);
    return cap===1||timers?.length===cap&&timers.every((time,index)=>!index||time>=1&&time>=timers[index-1]);
  })`));
  assert.equal(g.run("durationLabel(upgradeQuote('hq',24).seconds)"),'2d 20h');
});

test('all mine types have paid placements, Headquarters limits and upgraded stats with fixed art',()=>{
  const g=load({});rich(g);
  const types=['landmine','antitankmine','empmine'];
  for(const [index,type] of types.entries()){
    const hq=[4,10,21][index],limit=[6,1,3][index],key=JSON.stringify(type);
    g.run(`state.level=getBuilding('b3').l=${hq};state.res.iron=60000`);
    assert.equal(g.run(`buildInfo(${key}).maxCount`),limit);
    const cost=json(g,`buildInfo(${key}).cost`);
    assert.deepEqual(cost,index===2?{iron:50000}:{wood:20});
    const before=res(g),plot=tile(g,type);
    g.run(`A.build(${key})`);choose(g,plot);assert(g.run('A.confirm()'));
    changedCost(before,res(g),cost);
    const id=g.run('state.buildings.at(-1).id');
    assert(!g.run(`getBuilding('${id}').buildEndsAt`));
    g.run(`state.res.gold=1000000;A.upgrade('${id}',1)`);
    assert.equal(g.run(`getBuilding('${id}').upgradeTo`),2);
    g.tick(g.run(`upgradeQuote(${key},1).seconds`)*1000);
    const old=json(g,`buildingStats({type:${key},l:1})`);
    const upgraded=json(g,`buildingStats(getBuilding('${id}'))`);
    assert(upgraded.mineDamage>old.mineDamage);
    assert.equal(upgraded.triggerRange,old.triggerRange);
    assert.equal(upgraded.blastRange,old.blastRange);
    assert.equal(g.run(`buildingModelLevel(${key},2)`),1);
    if(type==='empmine')assert.equal(upgraded.shockDuration,6.5);
  }
  assert.deepEqual(json(g,`${JSON.stringify(types)}.map(type=>buildingCountLimit(type,25))`),[24,10,6]);
  assert.deepEqual(json(g,`${JSON.stringify(types)}.map(type=>buildingLevelCap(type))`),[25,21,8]);
});

test('a multi-day upgrade survives a reload and completes once while offline',()=>{
  const g=load(),savedStart=g.run(`state.level=getBuilding('b3').l=24;
    Object.assign(state.res,{wood:1000000,stone:1000000,iron:1000000});A.upgrade('b3',24);getBuilding('b3').buildEndsAt`);
  const committed=Object.fromEntries(g.storage),xp=g.run('state.playerXp');
  assert.equal(savedStart-NOW,244800000);
  const running=load(committed,NOW+12*3600000);
  assert.equal(running.run("getBuilding('b3').buildEndsAt"),savedStart);
  assert.equal(running.run('builderInfo().used'),1);
  const finished=load(Object.fromEntries(running.storage),savedStart+2*3600000);
  assert.equal(finished.run('state.level'),25);
  assert.equal(finished.run('builderInfo().used'),0);
  const earned=finished.run('state.playerXp');
  assert(earned>xp);
  const reopened=load(Object.fromEntries(finished.storage),savedStart+4*3600000);
  assert.equal(reopened.run('state.playerXp'),earned);
});

test('a compact Headquarters upgrade keeps its deadline, squad and earned benefits',()=>{
  const old=state(load());
  old.buildingProgressionRevision=3;
  old.level=12;
  old.landingCraft=[{berth:1,squad:{type:'infantry',count:10,paid:300}}];
  const hall=old.buildings.find(b=>b.type==='hq');
  const ends=NOW+3_600_000;
  Object.assign(hall,{l:12,upgradeTo:13,buildEndsAt:ends,jobStartedAt:NOW-3_600_000,jobDuration:7_200_000});
  const prior=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(json(prior,"[state.level,getBuilding('b3').upgradeTo]"),[14,17]);
  const running=load(Object.fromEntries(prior.storage),NOW+1000);
  assert.deepEqual(json(running,"[state.level,getBuilding('b3').upgradeTo,getBuilding('b3').buildEndsAt]"),[14,17,ends]);
  hall.workFromStatLevel=16;
  const g=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(json(g,"[state.level,getBuilding('b3').upgradeTo,getBuilding('b3').buildEndsAt,getBuilding('b3').jobDuration]"),
    [16,17,ends,7_200_000]);
  assert.equal(g.run('headquartersProgress()'),16);
  assert.equal(g.run('builderInfo().total'),4);
  assert.equal(g.run('state.landingCraft[0].squad.count'),10);
  const finished=load(Object.fromEntries(g.storage),ends+1);
  assert.equal(finished.run('state.level'),17);
  assert.equal(finished.run('headquartersProgress()'),17);
  assert.equal(finished.run('builderInfo().used'),0);
  assert.deepEqual(res(finished),old.res);
});

test('sandbox opens all build tiers, upgrade gates and berths without raising headquarters',()=>{
  const g=load(),before=res(g);
  assert.equal(g.run("buildInfo('emplauncher').locked"),true);
  g.run('sandboxResources=!sandboxResources');
  assert(g.run("Object.keys(types).filter(activeBuildingType).every(type=>!buildInfo(type).locked&&buildInfo(type).maxCount>0)"));
  assert(g.run("buildInfo('emplauncher').allowed"));
  assert.equal(g.run('landingCraftBuildInfo().maxCount'),4);
  assert.equal(g.run('builderInfo().total'),5);
  assert.equal(g.run('state.level'),1);
  g.run("const towerCap=buildingLevelCap('tower');getBuilding('b9').l=towerCap-1;A.upgrade('b9',towerCap-1)");
  assert.equal(g.run("getBuilding('b9').l"),15);
  assert.equal(g.run("getBuilding('b9').buildEndsAt"),undefined);
  assert.deepEqual(res(g),before);
  g.run('sandboxResources=!sandboxResources');
  assert.equal(g.run("buildInfo('emplauncher').locked"),true);
  assert.equal(g.run('builderInfo().total'),1);
  assert.equal(g.run("getBuilding('b9').l"),15);
});

test('shorter building progressions preserve maximum benefits and carry legacy jobs through reload',()=>{
  const g=load(),old=state(g),[x,y]=tile(g,'woodstorage');
  delete old.buildingProgressionRevision;
  old.playerXp=420;
  old.troops=238;
  const hall=old.buildings.find(b=>b.type==='hq');
  hall.l=25;
  Object.assign(old.buildings.find(b=>b.type==='lumber'),{l:24,upgradeTo:25,buildEndsAt:NOW+60000,
    jobStartedAt:NOW-60000,jobDuration:120000,storedYield:6200});
  old.buildings.find(b=>b.type==='quarry').l=20;
  Object.assign(old.buildings.find(b=>b.type==='barracks'),{l:24,upgradeTo:25,buildEndsAt:NOW+120000});
  old.buildings.push({id:'b700',type:'woodstorage',x,y,l:25});
  const migrated=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(json(migrated,"[getBuilding('b6').l,getBuilding('b6').upgradeTo,getBuilding('b6').buildEndsAt,getBuilding('b6').jobDuration,getBuilding('b6').storedYield]"),
    [12,13,NOW+60000,120000,6200]);
  assert.equal(migrated.run('state.level'),25);
  assert.equal(migrated.run('headquartersProgress()'),25);
  assert.equal(migrated.run('state.playerXp'),420);
  assert.equal(migrated.run('armyInfo().count'),238);
  assert.equal(migrated.run('armyInfo().capacity'),240);
  assert.equal(migrated.run('resourceCaps().wood'),520000);
  assert(migrated.run("buildingStatLevel('quarry',getBuilding('b5').l)>=20"));
  assert.equal(migrated.run("getBuilding('b6').x"),old.buildings.find(b=>b.type==='lumber').x);
  const reloaded=load(Object.fromEntries(migrated.storage),NOW+60001);
  assert.equal(reloaded.run("getBuilding('b6').l"),13);
  assert.equal(reloaded.run("getBuilding('b6').buildEndsAt"),undefined);
  assert.equal(reloaded.run('state.playerXp'),440);
  assert.equal(reloaded.run('armyInfo().count'),238);
  assert.equal(reloaded.run('armyInfo().capacity'),240);
  assert.equal(reloaded.run("productionRate('lumber',13)"),5000);
  const next=load(Object.fromEntries(reloaded.storage),NOW+61000);
  assert.equal(next.run('state.playerXp'),reloaded.run('state.playerXp'));
  assert.equal(next.run("getBuilding('b5').l"),reloaded.run("getBuilding('b5').l"));
  assert.deepEqual(json(next,'state.res'),old.res);
});

test('retained model numbers define every regular cap and keep the requested sawmills and quarries',()=>{
  const g=load();
  assert.deepEqual(json(g,"buildingModelLevels.lumber.slice(0,6)"),[1,3,4,6,7,8]);
  assert.deepEqual(json(g,"buildingModelLevels.quarry.slice(0,5)"),[1,3,4,5,7]);
  assert(!g.run("buildingModelLevels.quarry.includes(6)"));
  assert.equal(g.run("buildingLevelCap('lumber')"),13);
  assert.equal(g.run("buildingLevelCap('quarry')"),13);
  assert.equal(g.run("buildingLevelCap('hq')"),25);
  const shortened={cottage:7,farm:6,barracks:7,goldstorage:7,woodstorage:7,stonestorage:7,ironstorage:6,bunker:5,armycamp:5,market:5,builderhut:5};
  assert.deepEqual(json(g,`Object.fromEntries(${JSON.stringify(Object.keys(shortened))}.map(type=>[type,buildingLevelCap(type)]))`),shortened);
  assert(g.run(`${JSON.stringify(Object.keys(shortened))}.every(type=>buildingStatLevel(type,buildingLevelCap(type))===25)`));
  assert(g.run("Object.keys(types).filter(type=>activeBuildingType(type)&&type!=='hq'&&!Object.hasOwn(mineRules,type)).every(type=>buildingLevelCap(type)<=20)"));
  assert(g.run(`Object.entries(buildingModelLevels).every(([type,models])=>
    models.every((model,index)=>index===0||model>models[index-1])&&
    Array.from({length:models.length-1},(_,i)=>upgradeQuote(type,i+1)).every((quote,index,quotes)=>
      quote.seconds>0&&quote.requiredLevel>=(quotes[index-1]?.requiredLevel||1)))`));
});

test('revision 1 upgrades keep their timer and effective stats when an old tier is removed',()=>{
  const g=load(),old=state(g);
  old.buildingProgressionRevision=1;
  old.playerXp=420;
  old.troops=228;
  old.buildings.find(b=>b.type==='hq').l=25;
  old.buildings.find(b=>b.type==='lumber').l=12;
  old.buildings.find(b=>b.type==='farm').l=10;
  Object.assign(old.buildings.find(b=>b.type==='barracks'),{
    l:14,upgradeTo:15,buildEndsAt:NOW+60000,jobStartedAt:NOW-60000,jobDuration:120000
  });
  const migrated=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(json(migrated,"[getBuilding('b7').l,getBuilding('b7').upgradeTo,getBuilding('b7').buildEndsAt,getBuilding('b7').jobDuration]"),[6,7,NOW+60000,120000]);
  assert.deepEqual(json(migrated,"[getBuilding('b6').l,getBuilding('b8').l,armyInfo().count,armyInfo().capacity]"),[12,6,228,230]);
  const finished=load(Object.fromEntries(migrated.storage),NOW+60001);
  assert.deepEqual(json(finished,"[getBuilding('b6').l,getBuilding('b7').l,armyInfo().count,armyInfo().capacity]"),[12,7,228,250]);
  assert.equal(finished.run("getBuilding('b7').buildEndsAt"),undefined);
});

test('an upgrade charges once and its stale action cannot buy a later level',()=>{const g=load();rich(g);const id=g.run("state.buildings.find(b=>b.type==='hq').id"),before=state(g),info=json(g,`upgradeInfo(getBuilding('${id}'))`);assert(g.run(`upgradeInfo(getBuilding('${id}')).allowed`));assert.deepEqual(state(g),before);g.run(`A.upgrade('${id}',1)`);changedCost(before.res,res(g),info.cost);assert.equal(g.run(`getBuilding('${id}').l`),1);assert.equal(g.run('state.level'),1);const charged=res(g);g.run(`A.upgrade('${id}',1)`);assert.deepEqual(res(g),charged);g.tick(info.seconds*1000-1);assert.equal(g.run(`getBuilding('${id}').l`),1);g.tick(1);assert.equal(g.run(`getBuilding('${id}').l`),2);assert.equal(g.run('state.level'),2);assert.equal(g.run(`getBuilding('${id}').buildEndsAt`),undefined);g.run(`A.upgrade('${id}',1)`);assert.deepEqual(res(g),charged);return {seconds:info.seconds,cost:info.cost}});
test('upgrade sign availability follows Headquarters milestones, costs and current jobs',()=>{
  const g=load();
  rich(g);
  g.run("const home=getBuilding('b1'),hq=getBuilding('b3'),barracks=getBuilding('b7');home.l=2");
  const sign=()=>g.run('upgradeSignState(home,builderInfo().free)');
  assert.equal(sign(),null);
  assert.equal(g.run('upgradeInfo(home).requiredLevel'),2);
  const before=res(g);
  g.run("A.upgrade('b1',2)");
  assert.deepEqual(res(g),before);
  assert.equal(g.run('home.buildEndsAt'),undefined);
  g.run("A.upgrade('b3',1)");
  assert.equal(sign(),null);
  g.tick(g.run('upgradeQuote("hq",1).seconds')*1000);
  assert.equal(sign(),'ready');
  g.run('state.res.wood=upgradeInfo(home).cost.wood-1');
  assert.equal(sign(),'unaffordable');
  assert.equal(g.run('upgradeInfo(home).reason'),'Not enough resources');
  rich(g);
  g.run("barracks.l=3;state.level=hq.l=3");
  assert.equal(g.run('upgradeInfo(barracks).requiredLevel'),4);
  assert.equal(g.run('upgradeInfo(home).requiredLevel'),2);
  assert.equal(g.run('upgradeSignState(barracks,builderInfo().free)'),null);
  assert.equal(g.run('upgradeSignState(home,0)'),null);
  g.run("A.upgrade('b1',2)");
  assert(g.run('home.upgradeTo===3'));
  assert.equal(sign(),null);
  assert.equal(g.run("upgradeSignState({type:'cottage',l:25},2)"),null);
  g.run("const wall=state.buildings.find(b=>b.type==='wall')");
  assert.equal(g.run('upgradeInfo(wall).reason'),'All builders are busy');
  g.tick(g.run('home.jobDuration'));
  assert.equal(g.run('upgradeInfo(wall).allowed'),true);
  assert.equal(g.run('upgradeSignState(wall,2)'),null);
  g.run('state.res.gold=0');
  assert.equal(g.run('upgradeInfo(wall).reason'),'Not enough resources');
  assert.equal(g.run('upgradeSignState(wall,2)'),null);
});

test('confirmed crystal speedup completes the job, releases its builder and cannot double-charge',()=>{const g=load();rich(g);const id=g.run("state.buildings.find(b=>b.type==='hq').id");g.run(`A.upgrade('${id}',1)`);assert.equal(g.run('builderInfo().used'),1);const info=json(g,`finishJobInfo(getBuilding('${id}'))`),before=state(g);assert.equal(info.cost.gems,12);g.run(`A.finishJob('${id}')`);assert.deepEqual(state(g),before);g.run('__speedup=__modal.buttons.at(-1).onClick');confirm(g);assert.equal(g.run(`getBuilding('${id}').l`),2);assert.equal(g.run('state.level'),2);assert.equal(g.run('builderInfo().used'),0);assert.equal(g.run('state.res.gems'),before.res.gems-info.cost.gems);const done=state(g);g.run('__speedup()');assert.deepEqual(state(g),done);return {cost:info.cost,freedBuilders:1}});

test('the timer remains inspectable without crystals and a stale confirmation cannot charge',()=>{const g=load();rich(g);const id=g.run("state.buildings.find(b=>b.type==='hq').id");g.run(`A.upgrade('${id}',1)`);g.run('state.res.gems=0');const poor=state(g);g.run(`A.finishJob('${id}')`);assert.deepEqual(state(g),poor);assert(g.run('__modal.buttons.at(-1).disabled()'));assert(g.run("__modal.html.includes('Time remaining')"));g.run('state.res.gems=25');g.run(`A.finishJob('${id}');__lateSpeedup=__modal.buttons.at(-1).onClick`);g.tick(g.run(`getBuilding('${id}').jobDuration`));const completed=state(g);g.run('__lateSpeedup()');assert.deepEqual(state(g),completed);assert.equal(g.run('state.res.gems'),25)});

test('cancelling a saved building job refunds half of each paid resource and releases its builder once',()=>{
  const g=load();rich(g);
  g.run("state.level=getBuilding('b3').l=3");
  const plot=tile(g,'farm'),wallet=res(g);
  g.run("A.build('farm')");choose(g,plot);assert(g.run('A.confirm()'));
  const id=g.run('state.buildings.at(-1).id'),xp=g.run('state.playerXp');
  const reopened=load(Object.fromEntries(g.storage),NOW+1000);
  assert.deepEqual(json(reopened,`getBuilding('${id}').jobCost`),{gold:100,wood:75});
  reopened.run(`A.cancelJob('${id}');__cancel=__modal.buttons.at(-1).onClick`);
  assert.equal(reopened.run('builderInfo().used'),1);
  confirm(reopened);
  assert.equal(reopened.run(`!!getBuilding('${id}')`),false);
  assert(reopened.run(`canPlace('farm',${plot[0]},${plot[1]})`));
  assert.equal(reopened.run('builderInfo().used'),0);
  assert.equal(reopened.run('state.playerXp'),xp);
  assert.deepEqual(res(reopened),{...wallet,gold:wallet.gold-50,wood:wallet.wood-38});
  const stopped=state(reopened);
  reopened.run('__cancel()');
  assert.deepEqual(state(reopened),stopped);
  assert.deepEqual(state(load(Object.fromEntries(reopened.storage),NOW+1000)),stopped);
});

test('cancelling an upgrade preserves the building or crew and rolls back a failed save',()=>{
  const g=load();rich(g);
  g.run("state.level=getBuilding('b3').l=3;A.upgrade('b1',1)");
  const paid=json(g,"getBuilding('b1').jobCost"),afterPayment=res(g);
  g.run("A.cancelJob('b1');const saveItem=localStorage.setItem;localStorage.setItem=()=>{throw Error('Save failed')}");
  confirm(g);
  assert.equal(g.run("getBuilding('b1').upgradeTo"),2);
  assert.deepEqual(res(g),afterPayment);
  g.run("localStorage.setItem=saveItem;A.cancelJob('b1')");
  confirm(g);
  assert.deepEqual(json(g,"[getBuilding('b1').l,getBuilding('b1').upgradeTo,builderInfo().used]"),[1,null,0]);
  for(const [key,amount] of Object.entries(paid))assert.equal(res(g)[key],afterPayment[key]+Math.floor(amount/2));

  g.run("state.landingCraft=[{berth:1,l:1,squad:{type:'infantry',count:5,paid:150}}];upgradeLandingCraft(1,1);A.cancelJob(1)");
  confirm(g);
  assert.deepEqual(json(g,'landingCraftAt(1)'),{berth:1,l:1,squad:{type:'infantry',count:5,paid:150}});
});

test('layout move, undo, redo and cancellation are transactional and resource-free',()=>{const g=load();g.run("state.buildings.find(b=>b.type==='tower').l=3");const before=state(g),id=g.run("state.buildings.find(b=>b.type==='tower').id");g.run('A.enterEdit()');const p=tile(g,'tower',`getBuilding('${id}')`);g.run(`A.move('${id}')`);choose(g,p);assert(g.run('A.confirm()'));assert.deepEqual(layout(buildings(g)),layout(before.buildings));assert.deepEqual(res(g),before.res);assert.deepEqual(json(g,`[getBuilding('${id}').x,getBuilding('${id}').y]`),p);g.run('A.undo()');assert.deepEqual(layout(json(g,'editSession.draft')),layout(before.buildings));assert(g.run('editInfo().canRedo'));g.run('A.redo()');assert.deepEqual(json(g,`[getBuilding('${id}').x,getBuilding('${id}').y]`),p);g.run('A.cancelEdit()');confirm(g);assert.equal(g.run('editSession'),null);assert.deepEqual(layout(buildings(g)),layout(before.buildings));assert.deepEqual(res(g),before.res);return {movedBuilding:id,tile:p,preservedLevel:3}});

test('path edits share layout history, save across reloads and preserve the village',()=>{
 const g=load(),before=state(g);
 const plot=json(g,"(()=>{for(let y=40;y<54;y++)for(let x=15;x<34;x++)if(canEditPath(x,y,'draw'))return [x,y]})()");
 const savedPath=json(g,"[...savedVillagePaths()][0]").split(',').map(Number);
 const hasPath=point=>g.run(`isPath(${point})`);
 const stroke=point=>g.run(`commitPath([${JSON.stringify(point.join(','))}])`);
 g.run("A.enterEdit();A.editPaths('draw')");
 stroke(plot);
 assert(hasPath(plot));
 g.run('A.undo()');
 assert(!hasPath(plot));
 g.run('A.redo()');
 assert(hasPath(plot));
 g.run("A.editPaths('erase')");
 stroke(savedPath);
 assert(!hasPath(savedPath));
 assert.deepEqual(state(g),before);
 g.run('A.cancelEdit()');confirm(g);
 assert(!hasPath(plot)&&hasPath(savedPath));

 g.run("A.enterEdit();A.editPaths('draw')");
 stroke(plot);
 g.run("A.editPaths('erase')");
 stroke(savedPath);
 assert(g.run('A.applyEdit()'));
 const reloaded=load(Object.fromEntries(g.storage));
 assert(reloaded.run(`isPath(${plot})&&!isPath(${savedPath})`));
 assert.deepEqual(layout(buildings(reloaded)),layout(before.buildings));
 assert.deepEqual(res(reloaded),before.res);

 const empty=state(reloaded);
 empty.paths=[];
 assert.equal(load({'frontier-strategy-v11':JSON.stringify(empty)}).run('villagePaths().size'),0);
});

test('stored buildings block layout save and restore without duplication or lost levels',()=>{const g=load();g.run("state.buildings.find(b=>b.type==='tower').l=4");const before=state(g),id=g.run("state.buildings.find(b=>b.type==='tower').id");g.run(`A.enterEdit();A.stash('${id}')`);assert.equal(g.run('editInfo().stored.length'),1);assert(!g.run('editInfo().canApply'));assert.equal(g.run('A.applyEdit()'),false);assert.deepEqual(state(g),before);g.run('A.undo()');assert.equal(g.run('editInfo().stored.length'),0);g.run('A.redo()');assert.equal(g.run('editInfo().stored.length'),1);g.run(`A.restore('${id}')`);const p=tile(g,'tower',`getBuilding('${id}')`);choose(g,p);assert(g.run('A.confirm()'));assert(g.run('A.applyEdit()'));const after=state(g);assert.equal(after.buildings.length,before.buildings.length);assert.equal(after.buildings.filter(b=>b.id===id).length,1);assert.equal(after.buildings.find(b=>b.id===id).l,4);assert.deepEqual(res(g),before.res);assert(!after.buildings.some(b=>b.stored));assert.deepEqual([after.buildings.find(b=>b.id===id).x,after.buildings.find(b=>b.id===id).y],p)});

test('stash-all protects the Headquarters and undo restores the entire layout',()=>{const g=load(),before=buildings(g);g.run('A.enterEdit();A.stashAll()');assert.equal(g.run('editInfo().stored.length'),before.length-1);assert.equal(g.run("editSession.draft.find(b=>b.type==='hq').stored"),undefined);assert(!g.run('editInfo().canApply'));g.run('A.undo()');assert.deepEqual(layout(json(g,'editSession.draft')),layout(before));assert.equal(g.run('editInfo().stored.length'),0);assert(g.run('A.applyEdit()'));assert.deepEqual(layout(buildings(g)),layout(before))});

test('saving an edited layout preserves upgrades and production completed during editing',()=>{const g=load();rich(g);const id=g.run("state.buildings.find(b=>b.type==='hq').id"),movingId=g.run("state.buildings.find(b=>b.type==='tower').id");g.run(`A.upgrade('${id}',1)`);const charged=res(g);g.run('A.enterEdit()');g.run(`A.move('${movingId}')`);const p=tile(g,'tower',`getBuilding('${movingId}')`);choose(g,p);g.run('A.confirm()');const producedBefore=g.run("state.buildings.find(b=>b.type==='mine').storedYield");g.tick(g.run("upgradeQuote('hq',1).seconds")*1000);assert.equal(g.run(`getBuilding('${id}',true).l`),2);assert(g.run("state.buildings.find(b=>b.type==='mine').storedYield")>producedBefore);const produced=g.run("state.buildings.find(b=>b.type==='mine').storedYield");assert(g.run('A.applyEdit()'));assert.equal(g.run(`getBuilding('${id}').l`),2);assert.equal(g.run('state.level'),2);assert.equal(g.run("state.buildings.find(b=>b.type==='mine').storedYield"),produced);assert.deepEqual(res(g),charged);assert.deepEqual(json(g,`[getBuilding('${movingId}').x,getBuilding('${movingId}').y]`),p)});

test('wall line validates collision and total funds before charging any segment',()=>{
  const g=load();
  rich(g);
  const line=freeLine(g,4);
  g.run("A.build('wall')");
  g.run(`placement.path=${JSON.stringify(line)};pending=placement.path.at(-1)`);
  const cost=json(g,'placementInfo().cost');
  g.run('state.res.gold='+(cost.gold-1));
  const poor=state(g);
  assert(!g.run('placementInfo().valid'));
  assert.equal(g.run('A.confirm()'),false);
  assert.deepEqual(state(g),poor);
  rich(g);
  g.run("const hall=getBuilding('b3');pending=[hall.x,hall.y];placement.path.push(pending)");
  const blocked=state(g);
  assert(!g.run('placementInfo().valid'));
  assert.equal(g.run('A.confirm()'),false);
  assert.deepEqual(state(g),blocked);
  g.run(`placement.path=${JSON.stringify(line)};pending=placement.path.at(-1)`);
  const before=state(g);
  assert(g.run('A.confirm()'));
  const after=state(g);
  changedCost(before.res,after.res,cost);
  assert.equal(after.buildings.length,before.buildings.length+line.length);
  assert.equal(after.stats.wallsBuilt,before.stats.wallsBuilt+line.length);
  g.run('A.cancelPlacement()');
  return {segments:line.length,cost};
});

test('connected wall masks match endpoints, straight runs, corners and crossings',()=>{const g=load();g.run("state.buildings=state.buildings.filter(b=>b.type==='hq');state.cleared=nodes.map(n=>n.id);syncLookups();markWorld()");const cells=[[32,34],[33,34],[34,34],[33,33],[33,35]],rows=cells.map(([x,y],i)=>({id:'b'+(100+i),type:'wall',x,y,l:1,r:0}));g.run('state.buildings.push(...'+JSON.stringify(rows)+');markWorld()');assert.equal(g.run("wallMask(getBuilding('b100'))"),1);assert.equal(g.run("wallMask(getBuilding('b101'))"),15);assert.equal(g.run("wallMask(getBuilding('b102'))"),4);assert.equal(g.run("wallMask(getBuilding('b103'))"),2);assert.equal(g.run("wallMask(getBuilding('b104'))"),8);g.run("state.buildings=state.buildings.filter(b=>!['b102','b103'].includes(b.id));markWorld()");assert.equal(g.run("wallMask(getBuilding('b101'))"),6);return {maskCross:15,corner:6}});

test('old stone walls join the unified wall and retired buildings free their cleared plots',()=>{
  const fresh=load(),old=state(fresh);
  delete old.coastalStart;
  old.buildings=json(fresh,'formerStarterBuildings(inlandVillageOrigin)');
  const nextBrick=old.buildings.find(b=>b.type==='wall'&&b.y===32);
  const plots=[[30,38],[31,38],[30,39],[31,39],[32,32]];
  const inland=load({'frontier-strategy-v11':JSON.stringify(old)});
  for(const [x,y] of plots)assert(inland.run(`canPlace('tower',${x},${y})`));
  nextBrick.type='stonewall';nextBrick.l=9;
  old.buildings.push({id:'b500',type:'gate',x:34,y:34,l:3,r:1},
    {id:'b501',type:'windmill',x:36,y:35,l:4,storedYield:21},
    {id:'b502',type:'forge',x:30,y:38,l:3,upgradeTo:4,buildEndsAt:NOW+10000},
    {id:'b503',type:'statue',x:32,y:32,l:2});
  const g=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(json(g,`(()=>{const wall=getBuilding('${nextBrick.id}');return [wall.type,wall.l,wallMask(wall)]})()`),['wall',8,10]);
  assert(g.run("['b500','b501','b502','b503'].every(id=>!getBuilding(id))"));
  for(const [x,y] of plots)assert(g.run(`clearedLookup.has('${x},${y}')&&canPlace('tower',${x},${y})`));
  assert(g.run("clearedLookup.has('34,34')&&clearedLookup.has('37,36')"));
  assert.deepEqual(res(g),{...old.res,wood:old.res.wood+21});
  assert.equal(g.run('builderInfo().used'),0);
  assert(g.run("state.nextId>503&&['windmill','stonewall','gate','forge','statue'].every(type=>!buildInfo(type).allowed)"));
  assert.deepEqual(state(load(Object.fromEntries(g.storage))),state(g));
});

test('wall upgrades stop at eight and over-level saved segments keep their tiles',()=>{
  const old=state(load()),walls=old.buildings.filter(b=>b.type==='wall');
  const [first,existing]=walls;
  old.buildings.find(b=>b.type==='hq').l=25;
  Object.assign(existing,{l:16,upgradeTo:17,buildEndsAt:NOW+10000});
  const g=load({'frontier-strategy-v11':JSON.stringify(old)});
  const getWall=id=>json(g,`getBuilding('${id}')`);
  const migrated=getWall(existing.id);
  assert.deepEqual([migrated.x,migrated.y,migrated.l,migrated.buildEndsAt],[existing.x,existing.y,8,undefined]);
  assert.deepEqual(res(g),old.res);
  assert.equal(g.run("buildingLevelCap('hq')"),25);
  rich(g);
  for(let level=1;level<8;level++){
    g.run(`A.upgrade('${first.id}',${level})`);
    assert.equal(getWall(first.id).upgradeTo,level+1);
    g.tick(getWall(first.id).jobDuration);
    assert.equal(getWall(first.id).l,level+1);
  }
  const wallet=res(g);
  g.run(`A.upgrade('${first.id}',8)`);
  assert.deepEqual(res(g),wallet);
  assert.equal(g.run(`upgradeInfo(getBuilding('${first.id}')).reason`),'Maximum level reached');
  assert.equal(g.run(`upgradeSignState(getBuilding('${first.id}'),2)`),null);
  assert.equal(load(Object.fromEntries(g.storage)).run(`getBuilding('${first.id}').l`),8);
});

test('level-one decorations keep their plots and discard obsolete upgrade jobs on reload',()=>{
  const initial=load(),old=state(initial),decor=['fountain','flowerbed','lantern'];
  const plots=[[39,30],[40,33],[40,35]];
  decor.forEach((type,i)=>old.buildings.push({id:'b'+(600+i),type,x:plots[i][0],y:plots[i][1],l:7,upgradeTo:8,
    buildEndsAt:NOW+10000,jobStartedAt:NOW,jobDuration:10000}));
  const g=load({'frontier-strategy-v11':JSON.stringify(old)});
  for(const [i,type] of decor.entries()){
    const id='b'+(600+i);
    assert.deepEqual(json(g,`(()=>{const b=getBuilding('${id}');return [b.type,b.x,b.y,b.l,!!b.buildEndsAt,upgradeInfo(b).allowed]})()`),
      [type,...plots[i],1,false,false]);
  }
  assert.equal(g.run('builderInfo().used'),0);
});

test('already-built segments are free when extending a wall line',()=>{const g=load();rich(g);const line=freeLine(g,4);g.run("A.build('wall')");g.run(`placement.path=${JSON.stringify(line.slice(0,2))};pending=placement.path.at(-1)`);assert(g.run('A.confirm()'));g.run('A.cancelPlacement();A.build("wall")');g.run(`placement.path=${JSON.stringify(line)};pending=placement.path.at(-1)`);assert.equal(g.run('placementInfo().count'),2);const cost=json(g,'placementInfo().cost'),before=state(g);assert(g.run('A.confirm()'));assert.equal(g.run('state.buildings.length'),before.buildings.length+2);changedCost(before.res,res(g),cost);assert.equal(g.run('state.stats.wallsBuilt'),4)});

test('one producer collects every matching source, leaving other resources and unfinished producers alone',()=>{
  const g=load(),before=res(g);
  g.run("getBuilding('b1').storedYield=84;getBuilding('b8').buildEndsAt=Date.now()+20000");
  assert.equal(g.run("A.collect('b4')"),228);
  assert.deepEqual(res(g),{...before,gold:before.gold+228});
  assert.deepEqual(json(g,"['b1','b4','b5','b6','b8'].map(id=>getBuilding(id).storedYield)"),[0,0,0,108,108]);
  assert.equal(g.run("A.collect('b5')"),0);
  assert.equal(g.run("A.collect('b6')"),108);
  assert.deepEqual(res(g),{...before,gold:before.gold+228,wood:before.wood+108});
});

test('collection gives the clicked producer first use of storage, then leaves excess at each source',()=>{
  const g=load();
  g.run("state.res.gold=resourceCaps().gold-110;getBuilding('b4').storedYield=100;getBuilding('b1').storedYield=84");
  assert.equal(g.run("A.collect('b4')"),110);
  assert.equal(g.run('state.res.gold'),30000);
  assert.deepEqual(json(g,"['b4','b1','b8'].map(id=>getBuilding(id).storedYield)"),[0,74,108]);
  const full=res(g);
  assert.equal(g.run("A.collect('b4')"),0);
  assert.deepEqual(res(g),full);
});

test('dedicated stores expand only their own resource after construction and keep capacity during upgrades',()=>{
  const g=load(),entries=[['goldstorage','gold',15000],['woodstorage','wood',25000],['stonestorage','stone',8000]];
  rich(g);
  g.run("state.level=getBuilding('b3').l=6");
  for(const [type,key,amount] of entries){
    const before=json(g,'resourceCaps()');
    g.run(`A.build('${type}')`);choose(g,tile(g,type));
    assert(g.run('A.confirm()'));
    assert.deepEqual(json(g,'resourceCaps()'),before);
    g.tick(g.run(`types.${type}.buildSeconds`)*1000);
    assert.deepEqual(json(g,'resourceCaps()'),{...before,[key]:before[key]+amount});
  }
  const before=json(g,'resourceCaps()');
  g.run("const storeId=state.buildings.find(b=>b.type==='woodstorage').id;A.upgrade(storeId,1)");
  assert.deepEqual(json(g,'resourceCaps()'),before);
  g.tick(g.run("upgradeQuote('woodstorage',1).seconds")*1000);
  assert.deepEqual(json(g,'resourceCaps()'),{...before,wood:before.wood+25000});
  const next=load(Object.fromEntries(g.storage));
  assert.deepEqual(json(next,'resourceCaps()'),{...before,wood:before.wood+25000});
});

test('storage levels use distinct capacity curves and preserve existing balances above the new limit',()=>{
  const g=load({}),old=state(g);
  old.res.gold=55000;
  const resumed=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(json(resumed,'[state.res.gold,resourceCaps().gold]'),[55000,30000]);
  assert.equal(resumed.run('addResources({gold:1}).gold'),0);
  assert.equal(resumed.run('state.res.gold'),55000);
  const curves={
    goldstorage:[15000,25000,40000,80000,150000,250000,500000],woodstorage:[25000,50000,100000,150000,200000,300000,500000],
    stonestorage:[8000,16000,32000,64000,125000,250000,500000],ironstorage:[8000,16000,32000,64000,125000,250000]
  };
  const actual=json(g,`Object.fromEntries(${JSON.stringify(Object.keys(curves))}.map(type=>[
    type,Array.from({length:buildingLevelCap(type)},(_,i)=>buildingStats({type,l:i+1}).capacity)
  ]))`);
  assert.deepEqual(actual,curves);
});

test('charted regions require a completed Radar and spend gold once across reloads',()=>{
  const g=load(),before=res(g).gold,[x,y]=tile(g,'radar');
  assert(!g.run("revealArchipelagoRegion('north')"));
  g.run(`state.buildings.push({id:'b800',type:'radar',x:${x},y:${y},l:1,buildEndsAt:Date.now()+3000});save()`);
  assert(!g.run("revealArchipelagoRegion('north')"));
  g.tick(3000);
  assert(!g.run("revealArchipelagoRegion('west')"));
  assert(g.run("revealArchipelagoRegion('north')"));
  assert(!g.run("revealArchipelagoRegion('north')"));
  assert.equal(res(g).gold,before-300);
  const reloaded=load(Object.fromEntries(g.storage),NOW+3000);
  assert.deepEqual(json(reloaded,'state.archipelago.opened'),['north']);
  assert.deepEqual(json(reloaded,"archipelagoSites.filter(site=>site.region==='north'&&archipelagoSiteVisible(site)).map(site=>site.id)"),['north-0','north-1']);
  assert(!reloaded.run("archipelagoSiteCharted(chartSites.get('north-2'))"));
  assert(!reloaded.run("archipelagoSiteVisible(chartSites.get('east-0'))"));
});

test('new chart regions open from the neighbouring coast and persist by ID',()=>{
  const g=load(),[x,y]=tile(g,'radar');
  g.run(`state.buildings.push({id:'b800',type:'radar',x:${x},y:${y},l:5});state.res.gold=50000`);
  const region='waters-0--2';
  assert.equal(g.run('archipelagoRegions.length'),100);
  assert.equal(g.run(`archipelagoRegionInfo('${region}').reason`),'Chart a neighbouring region first');
  assert(!g.run(`revealArchipelagoRegion('${region}')`));
  assert.equal(res(g).gold,50000);
  assert(g.run("revealArchipelagoRegion('north')"));
  assert(g.run(`revealArchipelagoRegion('${region}')`));
  const reloaded=load(Object.fromEntries(g.storage));
  assert.deepEqual(json(reloaded,'state.archipelago.opened'),['north',region]);
  assert.deepEqual(json(reloaded,`archipelagoSites.filter(site=>site.region==='${region}'&&archipelagoSiteVisible(site)).map(site=>site.id)`),
    [region+'-0',region+'-1']);
});

test('older charted regions keep their third site while future discoveries have two',()=>{
  const old=load({});
  old.run("state.buildings.push({id:'b24',type:'radar',x:22,y:42,l:2});state.archipelago.opened=['north','east'];state.archipelago.defeated=['east-2'];delete state.archipelago.legacyOpened;state.res.gold=5000;save()");
  const g=load(Object.fromEntries(old.storage));
  assert.deepEqual(json(g,"[getBuilding('b24').x,getBuilding('b24').y,archipelagoRadarLevel()]"),[22,42,2]);
  assert(g.run("archipelagoSiteVisible(chartSites.get('north-2'))"));
  assert.deepEqual(json(g,'state.archipelago.defeated'),['east-2']);
  assert(g.run("revealArchipelagoRegion('west')"));
  const reloaded=load(Object.fromEntries(g.storage));
  assert.deepEqual(json(reloaded,'state.archipelago.legacyOpened'),['north','east']);
  assert(reloaded.run("archipelagoSiteVisible(chartSites.get('north-2'))"));
  assert(!reloaded.run("archipelagoSiteVisible(chartSites.get('west-2'))"));
});

test('AI victories turn the base into a camp and award only unlocked materials',()=>{
  const g=load(),before=res(g);
  g.run("state.archipelago.materials={stone:false,iron:false}");
  assert.deepEqual(json(g,"Object.keys(archipelagoReward(chartSites.get('breaker')))"),['gold','wood']);
  assert(g.run("resolveArchipelagoBattle('breaker',true)"));
  assert(!g.run("resolveArchipelagoBattle('breaker',true)"));
  assert(!g.run("resolveArchipelagoBattle('west-0',true)"));
  assert(g.run("archipelagoSiteVisible(chartSites.get('breaker'))&&state.archipelago.camps.breaker.owned"));
  assert(res(g).gold>before.gold&&res(g).wood>before.wood);
  assert.equal(res(g).stone,before.stone);
  const reloaded=load(Object.fromEntries(g.storage));
  assert(reloaded.run("archipelagoSiteVisible(chartSites.get('breaker'))&&state.archipelago.camps.breaker.owned"));
  assert(!reloaded.run("Object.hasOwn(archipelagoReward(chartSites.get('west-0')),'iron')"));
});

test('liberated camps earn gold offline and can repel raids or be reclaimed',()=>{
  const g=load();
  assert(g.run("resolveArchipelagoBattle('breaker',true)"));
  const saved=Object.fromEntries(g.storage),wallet=res(g).gold;
  const camp="state.archipelago.camps.breaker";
  const first=g.run(camp+'.nextRaidAt');
  assert(first>=NOW+3*86400000&&first<NOW+6*86400000);
  const afterHour=load(saved,NOW+3600000);
  const rate=g.run("campGoldRate(chartSites.get('breaker'))");
  assert.equal(afterHour.run(camp+'.stock'),rate);
  assert.equal(res(afterHour).gold,wallet);

  // Pick a date for each seeded result. The outcome cannot change on reload.
  const [held,fallen]=json(g,"[true,false].map(wantsOwned=>{"+
    "const site=chartSites.get('breaker'),seed=state.archipelago.camps.breaker;"+
    "for(let i=0;i<96;i++){const at=seed.nextRaidAt+i*3600000,copy={...seed,nextRaidAt:at};"+
    "advanceCamp(site,copy,at,false);if(copy.owned===wantsOwned)return at;}})");
  assert(held&&fallen);
  const saveWithRaid=at=>{
    const data=state(g);data.archipelago.camps.breaker.nextRaidAt=at;
    return {'frontier-strategy-v11':JSON.stringify(data)};
  };
  const repelled=load(saveWithRaid(held),held);
  const report='['+camp+'.owned,'+camp+'.lastRaidAt,'+camp+'.stock]';
  assert.deepEqual(json(repelled,report),[true,held,rate*72]);
  assert(repelled.run(camp+'.nextRaidAt')>=held+3*86400000);
  const captured=load(saveWithRaid(fallen),fallen+3600000);
  assert.deepEqual(json(captured,report),[false,fallen,rate*72]);
  const reopened=load(Object.fromEntries(captured.storage),fallen+2*3600000);
  assert(!reopened.run(camp+'.owned'));
  assert.equal(reopened.run(camp+'.stock'),rate*72);
  assert(reopened.run("resolveArchipelagoBattle('breaker',true)"));
  assert(!reopened.run("resolveArchipelagoBattle('breaker',true)"));
  assert.deepEqual(json(reopened,'state.archipelago.defeated'),['breaker']);
  assert.equal(reopened.run(camp+'.stock'),rate*72);
  assert(g.run("(()=>{const camp={...state.archipelago.camps.breaker,nextRaidAt:"+fallen+"};"+
    "advanceCamp(chartSites.get('breaker'),camp,"+fallen+",true);return camp.owned&&!camp.lastRaidAt;})()"));

  const legacy=state(g);delete legacy.archipelago.camps;
  const migrated=load({'frontier-strategy-v11':JSON.stringify(legacy)});
  assert(migrated.run(camp+'.owned'));
  assert.equal(res(migrated).gold,wallet);
});

test('captured resource bases have one chosen upgrade, valid moves and offline stock',()=>{
  const g=load(),id='greycap';
  assert(g.run("state.archipelago.materials.stone"));
  assert(g.run(`resolveArchipelagoBattle('${id}',true)`));
  const layout=json(g,`state.archipelago.outposts.${id}.layout`),hq=layout[0],producer=layout[1];
  assert.equal(producer.type,'quarry');
  assert(!g.run(`moveOutpostBuilding('${id}','${producer.id}',${hq.x},${hq.y})`));
  const plot=json(g,`(()=>{
    const outpost=state.archipelago.outposts.${id},b=outpost.layout[1];
    for(let x=1;x<10;x++)for(let y=1;y<10;y++)if((x!==b.x||y!==b.y)&&outpostPlacement(outpost.layout,b,x,y))return [x,y];
  })()`);
  assert(g.run(`moveOutpostBuilding('${id}','${producer.id}',${plot.join(',')})`));
  assert(g.run(`upgradeOutpostBuilding('${id}','${producer.id}')`));
  assert(!g.run(`upgradeOutpostBuilding('${id}','${hq.id}')`));
  const saved=Object.fromEntries(g.storage),rate=g.run(`archipelagoOutput(chartSites.get('${id}'),state.archipelago.outposts.${id})`);
  const reloaded=load(saved,NOW+8*3600000);
  const outpost=json(reloaded,`state.archipelago.outposts.${id}`);
  assert.equal(outpost.stock,rate*8);
  assert.deepEqual([outpost.layout[1].x,outpost.layout[1].y,outpost.layout[1].l],[...plot,producer.l+1]);
  assert.equal(reloaded.run('state.res.stone'),g.run('state.res.stone'));
  const collected=reloaded.run(`collectOutpost('${id}')`);
  assert.equal(collected,rate*8);
  assert.equal(reloaded.run('state.res.stone'),g.run('state.res.stone')+collected);
  assert.equal(reloaded.run(`collectOutpost('${id}')`),0);
  assert(reloaded.run(`resolveArchipelagoBattle('${id}',false)`));
  assert(!reloaded.run(`moveOutpostBuilding('${id}','${producer.id}',1,1)`));
  reloaded.tick(3600000);
  assert.equal(reloaded.run(`state.archipelago.outposts.${id}.stock`),0);
  assert(reloaded.run(`resolveArchipelagoBattle('${id}',true)`));
  assert(reloaded.run(`state.archipelago.outposts.${id}.chooseUpgrade`));
  const reclaimed=load(saved,NOW+97*3600000);
  assert.equal(reclaimed.run(`state.archipelago.outposts.${id}.owned`),false);
  assert.equal(reclaimed.run(`state.archipelago.outposts.${id}.stock`),rate*72);
  assert(reclaimed.run(`resolveArchipelagoBattle('${id}',true)`));
});

test('the Sculptor unlocks at HQ 5 and grants its first stones once after construction',()=>{
 const g=load();rich(g);
 assert.equal(g.run("buildInfo('sculptor').requiredLevel"),5);
 assert.equal(g.run("buildInfo('statuestorage').requiredLevel"),13);
 assert(!g.run("buildInfo('sculptor').allowed"));
 g.run("state.level=getBuilding('b3').l=5;A.build('sculptor')");
 choose(g,tile(g,'sculptor'));
 assert(g.run('A.confirm()'));
 assert.equal(g.run('statueSlots()'),0);
 const saved=Object.fromEntries(g.storage);
 const reopened=load(saved,NOW+7200000);
 assert.equal(reopened.run('statueSlots()'),3);
 assert.deepEqual(json(reopened,'state.elemental.stones.earth'),[7,0,0]);
 assert.deepEqual(json(load(Object.fromEntries(reopened.storage),NOW+7300000),'state.elemental.stones.earth'),[7,0,0]);
 const questKey=reopened.run(`(()=>{
  for(const resource of resourceKeys)state.res[resource]=0;
  const board=ensureDailyQuests(),quest=board.quests[0];
  for(const step of quest.steps)step.progress=step.target;
  return board.day+':'+quest.id;
 })()`);
 const totalFragments=()=>reopened.run('Object.values(state.elemental.stones).reduce((n,stones)=>n+stones[0],0)');
 assert(reopened.run(`A.claimDailyQuest(${JSON.stringify(questKey)})`));
 assert.equal(totalFragments(),11);
 assert(!reopened.run(`A.claimDailyQuest(${JSON.stringify(questKey)})`));
 assert.equal(totalFragments(),11);
});

test('power stones refine seven to one, carvings finish offline and only placed statues boost production',()=>{
 const g=load();rich(g);
 const [x,y]=tile(g,'sculptor');
 g.run(`state.level=getBuilding('b3').l=13;state.buildings.push({id:'b800',type:'sculptor',x:${x},y:${y},l:1});markWorld()`);
 const [sx,sy]=tile(g,'statuestorage');
 g.run(`state.buildings.push({id:'b801',type:'statuestorage',x:${sx},y:${sy},l:1});markWorld();state.elemental.stones.air=[14,6,0];state.elemental.stones.earth=[7,0,0];state.elemental.welcomed=true;Math.random=()=>0`);
 assert(g.run("convertPowerStones('air',0)"));
 assert(g.run("convertPowerStones('air',1)"));
 assert.deepEqual(json(g,'state.elemental.stones.air'),[7,0,1]);
 assert(!g.run("convertPowerStones('air',1)"));
 assert(g.run("startStatue('earth',0)"));
 assert(!g.run("startStatue('air',0)"));
 assert(!g.run('storeReadyStatue(1)'));
 const later=load(Object.fromEntries(g.storage),NOW+10000);
 assert.equal(later.run("productionRate('lumber',1)"),120);
 assert(later.run('storeReadyStatue(1)'));
 assert.equal(later.run('statueStorageSlots()'),1);
 assert.equal(later.run("productionRate('lumber',1)"),120);
 const [px,py]=tile(later,'earthstatue');
 later.run("startPlacement('earthstatue',null,1)");
 choose(later,[px,py]);
 assert(later.run('A.confirm()'));
 assert.equal(later.run("productionRate('lumber',1)"),132);
 assert.equal(later.run('state.elemental.stored.length'),0);
 assert.equal(later.run('deployedStatues().length'),1);
 const after=load(Object.fromEntries(later.storage),NOW+12000);
 assert.equal(after.run("productionRate('lumber',1)"),132);
 assert(after.run("reclaimStatue(deployedStatues()[0].id,'active')"));
 confirm(after);
 assert.equal(after.run("productionRate('lumber',1)"),120);
 assert.deepEqual(json(after,'state.elemental.stones.earth'),[0,1,0]);
});

test('Water, Fire and Air bonuses feed defense, squad stats and raid rewards',()=>{
 const g=load();
 const [x,y]=tile(g,'sculptor');
 const base=json(g,"[buildingStats(getBuilding('b9')).health,landingTroopStats('infantry').damage,archipelagoReward(chartSites.get('copperwake')).gold]");
 g.run(`state.buildings.push({id:'b800',type:'sculptor',x:${x},y:${y},l:2});markWorld();state.elemental.welcomed=true`);
 for(const [id,element,effect] of [[1,'water','defenseHealth'],[2,'fire','troopDamage'],[3,'air','raidLoot'],[4,'air','powerStone']]){
  g.run(`state.elemental.craft={id:${id},element:'${element}',tier:2,effect:'${effect}',endsAt:Date.now()}`);
  g.run(`startPlacement('${element}statue',null,${id})`);
  choose(g,tile(g,element+'statue'));
  assert(g.run('A.confirm()'));
 }
 assert.equal(g.run("buildingStats(getBuilding('b9')).health"),Math.round(base[0]*1.27));
 assert.equal(g.run("landingTroopStats('infantry').damage"),Math.round(base[1]*1.27));
 assert(g.run("archipelagoReward(chartSites.get('copperwake')).gold")>base[2]);
 g.run("state.elemental.craft={id:5,element:'air',tier:2,effect:'raidLoot',endsAt:Date.now()};getBuilding('b800').l=3;Math.random=()=>.30");
 assert.match(g.run('statuePlacementReason(readyStatue(5))'),/already deployed/);
 assert(g.run("resolveArchipelagoBattle('copperwake',true)"));
 assert.equal(g.run('state.elemental.stones.water[0]'),1);
 assert(!g.run("resolveArchipelagoBattle('copperwake',true)"));
 assert.equal(g.run('state.elemental.stones.water[0]'),1);
});

test('new villages build their first Radar free at Headquarters level 1 and upgrade it while offline',()=>{
  const g=load({});
  assert.equal(g.run('archipelagoRadarLevel()'),0);
  assert.equal(g.run("buildInfo('radar').allowed"),true);
  rich(g);
  g.run("A.build('radar')");
  const plot=tile(g,'radar'),before=res(g);
  choose(g,plot);
  assert(g.run('A.confirm()'));
  assert.deepEqual(res(g),before);
  assert.equal(g.run('archipelagoRadarLevel()'),0);
  assert.equal(g.run("buildInfo('radar').maxCount"),1);
  const buildEnd=g.run("state.buildings.find(b=>b.type==='radar').buildEndsAt");
  const built=load(Object.fromEntries(g.storage),buildEnd+1);
  const id=built.run("state.buildings.find(b=>b.type==='radar').id");
  assert.deepEqual(json(built,`[getBuilding('${id}').x,getBuilding('${id}').y,getBuilding('${id}').l]`),[...plot,1]);
  assert.equal(built.run('archipelagoRadarLevel()'),1);
  assert(built.run("revealArchipelagoRegion('north')"));
  assert(!built.run("revealArchipelagoRegion('west')"));
  assert.equal(built.run(`upgradeInfo(getBuilding('${id}')).reason`),'Requires Headquarters level 5');
  assert.equal(built.run("buildInfo('radar').reason"),'Building limit reached');
  assert.equal(built.run(`getBuilding('${id}').buildEndsAt`),undefined);
  built.run(`getBuilding('b3').l=state.level=5;A.upgrade('${id}',1)`);
  const upgradeEnd=built.run(`getBuilding('${id}').buildEndsAt`);
  assert.equal(upgradeEnd,buildEnd+1+15*60000);
  const upgraded=load(Object.fromEntries(built.storage),upgradeEnd+1);
  assert.equal(upgraded.run(`getBuilding('${id}').l`),2);
  assert.deepEqual(json(upgraded,'state.archipelago.opened'),['north']);
  assert(upgraded.run("revealArchipelagoRegion('west')"));
  assert.equal(upgraded.run("buildingLevelCap('radar')"),5);
});

test('a Vault protects resources without adding storage capacity',()=>{
  const g=load(),before=json(g,'resourceCaps()');
  assert.equal(g.run("buildInfo('bunker').reason"),'Requires Headquarters level 2');
  rich(g);
  g.run("A.upgrade('b3',1)");
  g.tick(g.run("getBuilding('b3').jobDuration"));
  g.run("A.build('bunker')");
  const plot=tile(g,'bunker');
  choose(g,plot);
  assert(g.run('A.confirm()'));
  assert.equal(g.run("buildInfo('bunker').reason"),'Building limit reached');
  assert.deepEqual(json(g,'resourceCaps()'),before);
  g.tick(g.run("types.bunker.buildSeconds")*1000);
  assert.deepEqual(json(g,'resourceCaps()'),before);
  const id=g.run("state.buildings.find(b=>b.type==='bunker').id");
  assert.equal(g.run("homeRaidExposure('gold').fullReserve"),5000);
  g.run(`state.level=getBuilding('b3').l=3;A.upgrade('${id}',1)`);
  assert.equal(g.run(`getBuilding('${id}').upgradeTo`),2);
  assert.deepEqual(json(g,'resourceCaps()'),before);
  g.tick(g.run("upgradeQuote('bunker',1).seconds")*1000);
  assert.deepEqual(json(g,'resourceCaps()'),before);
  g.run("state.res.gold=resourceCaps().gold+3000;save()");
  const next=load(Object.fromEntries(g.storage));
  assert.deepEqual(json(next,'resourceCaps()'),before);
  assert.equal(next.run("homeRaidExposure('gold').fullReserve"),20000);
  assert.equal(next.run('state.res.gold'),before.gold+3000);
  assert.equal(next.run("addResources({gold:100}).gold"),0);
  assert.deepEqual(json(next,`[getBuilding('${id}').x,getBuilding('${id}').y,getBuilding('${id}').l]`),[...plot,2]);
});

test('a home raid takes only unprotected resources on defeat and cannot charge twice',()=>{
  const g=load(),[x,y]=tile(g,'bunker');
  g.run(`state.buildings.push({id:'b810',type:'bunker',x:${x},y:${y},l:5});
    Object.assign(state.res,{gold:700000,wood:400000,stone:250000,iron:300000,wheat:7000,gems:9});
    for(const b of state.buildings){b.storedYield=0;b.lastProducedAt=Date.now();}
    Object.assign(getBuilding('b6'),{l:10,storedYield:50000});markWorld();save()`);
  assert.deepEqual(json(g,"buildingStats(getBuilding('b810'))"),{health:4100,vaultGold:600000,vaultMaterials:300000,vaultProtection:84});
  assert.deepEqual(json(g,"(({fullReserve,coverage,protected:shielded,atRisk})=>[fullReserve,coverage,shielded,atRisk])(homeRaidExposure('wood'))"),[300000,84,426000,24000]);
  const before=res(g);
  assert.deepEqual(json(g,"resolveHomeRaid('repelled-1',false)"),{headquartersDestroyed:false,lost:{}});
  assert.deepEqual(res(g),before);
  assert.equal(g.run("resolveHomeRaid('repelled-1',true)"),false);
  assert.deepEqual(json(g,"resolveHomeRaid('lost-1',true)"),{headquartersDestroyed:true,lost:{gold:16000,wood:24000}});
  assert.deepEqual(res(g),{...before,gold:684000,wood:384000});
  assert.equal(g.run("getBuilding('b6').storedYield"),42000);
  const reopened=load(Object.fromEntries(g.storage));
  assert.equal(reopened.run("resolveHomeRaid('lost-1',true)"),false);
  assert.deepEqual(res(reopened),res(g));
});

test('gunboat research charges once and upgrades only the selected ability after reload',()=>{
  const g=load();
  g.run("state.level=getBuilding('b3').l=4;state.res.gold=3000");
  assert.equal(g.run("gunboatResearchInfo('artillery').cost.gold"),1300);
  assert(g.run("startGunboatResearch('artillery',1)"));
  assert.equal(g.run('state.res.gold'),1700);
  assert.equal(g.run("startGunboatResearch('medkit',1)"),false);
  assert.equal(g.run("gunboatResearchInfo('artillery').level"),1);
  const reopened=load(Object.fromEntries(g.storage));
  assert.equal(reopened.run('state.gunboat.abilityResearch.type'),'artillery');
  reopened.tick(600000);
  assert.equal(reopened.run("gunboatResearchInfo('artillery').level"),2);
  assert.equal(reopened.run("gunboatResearchInfo('medkit').level"),1);
  assert.equal(reopened.run('state.gunboat.abilityResearch'),undefined);
  assert.equal(reopened.run('state.res.gold'),1700);
});

test('home defenses use the published stats for their displayed level',()=>{
  const g=load();
  assert.deepEqual(json(g,"buildingStats({type:'tower',l:3})"),{health:2010,damage:48,range:'Medium'});
});

test('a Rocket Launcher builds with iron at Headquarters 13 and upgrades within its 15-level cap',()=>{
  const g=load();
  rich(g);
  assert.equal(g.run("buildInfo('rocketlauncher').reason"),'Requires Headquarters level 13');
  g.run("getBuilding('b3').l=state.level=13;state.res.wood=75000;state.res.stone=60000");
  assert.equal(g.run("buildInfo('rocketlauncher').reason"),'Not enough resources');
  g.run("state.res.iron=15000;A.build('rocketlauncher')");
  const plot=tile(g,'rocketlauncher'),before=res(g),cost=json(g,"types.rocketlauncher.cost");
  choose(g,plot);
  assert(g.run('A.confirm()'));
  changedCost(before,res(g),cost);
  const id=g.run("state.buildings.find(b=>b.type==='rocketlauncher').id");
  assert.equal(g.run(`at(${plot[0]+1},${plot[1]+1}).id`),id);
  assert.equal(g.run('builderInfo().used'),1);
  g.tick(g.run("types.rocketlauncher.buildSeconds")*1000);
  assert.equal(g.run('builderInfo().used'),0);
  assert.equal(g.run(`buildingStats(getBuilding('${id}')).range`),'Very long');
  g.run(`A.upgrade('${id}',1)`);
  g.tick(g.run("upgradeQuote('rocketlauncher',1).seconds")*1000);
  assert.equal(g.run(`getBuilding('${id}').l`),2);

  const saved=load(Object.fromEntries(g.storage));
  assert.deepEqual(json(saved,`[getBuilding('${id}').x,getBuilding('${id}').y,getBuilding('${id}').l]`),[...plot,2]);
  saved.run(`getBuilding('${id}').l=3;getBuilding('b3').l=state.level=11`);
  assert.equal(saved.run(`upgradeInfo(getBuilding('${id}')).reason`),'Requires Headquarters level 14');
  saved.run(`getBuilding('${id}').l=14; getBuilding('b3').l=state.level=14; sandboxResources=true; A.upgrade('${id}',14)`);
  saved.tick(saved.run("upgradeQuote('rocketlauncher',14).seconds")*1000);
  assert.equal(saved.run(`getBuilding('${id}').l`),15);
  assert.equal(saved.run(`upgradeInfo(getBuilding('${id}')).reason`),'Maximum level reached');
});

test('one Iron Mine unlocks at Headquarters 10 and keeps iron in a separate balance',()=>{
  const old=state(load());
  old.productionRevision=2;
  delete old.res.iron;
  const g=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(res(g),{...old.res,iron:0});
  assert.deepEqual(layout(buildings(g)),layout(old.buildings));
  assert.equal(g.run("buildInfo('ironmine').reason"),'Requires Headquarters level 10');
  rich(g);
  g.run("state.level=getBuilding('b3').l=9;Object.assign(state.res,upgradeQuote('hq',9).cost);state.res.iron=0");
  assert.equal(g.run("buildInfo('ironmine').reason"),'Requires Headquarters level 10');
  g.run("A.upgrade('b3',9)");
  g.tick(g.run("upgradeQuote('hq',9).seconds")*1000);
  rich(g);
  assert(g.run("buildInfo('ironmine').allowed"));
  g.run("A.build('ironmine')");
  choose(g,tile(g,'ironmine'));
  assert(g.run('A.confirm()'));
  assert.equal(g.run("buildInfo('ironmine').reason"),'Building limit reached');
  assert.equal(g.run('resourceRates().iron'),0);
  g.tick(g.run("types.ironmine.buildSeconds")*1000);
  assert.equal(g.run('resourceRates().iron'),120);
  const id=g.run("state.buildings.find(b=>b.type==='ironmine').id");
  g.tick(60000);
  const stock=res(g);
  assert.equal(g.run(`A.collect('${id}')`),2);
  assert.deepEqual(res(g),{...stock,iron:2});
  g.tick(60000);
  g.run('state.res.iron=resourceCaps().iron-1');
  assert.equal(g.run(`A.collect('${id}')`),1);
  assert.equal(g.run('state.res.iron'),20000);
  assert.equal(g.run(`getBuilding('${id}').storedYield`),1);

  g.run(`A.upgrade('${id}',1)`);
  g.tick(g.run("upgradeQuote('ironmine',1).seconds")*1000);
  assert.equal(g.run('resourceRates().iron'),210);
  const next=load(Object.fromEntries(g.storage));
  assert.equal(next.run('state.res.iron'),20000);
  assert.equal(next.run(`getBuilding('${id}').l`),2);
});

test('Iron Storage unlocks at Headquarters 9 and expands only iron capacity',()=>{
  const g=load(),type='ironstorage',before=json(g,'resourceCaps()');
  assert.equal(g.run("buildInfo('ironstorage').reason"),'Requires Headquarters level 9');
  rich(g);
  g.run("getBuilding('b3').l=state.level=9;state.res.iron=0;A.build('ironstorage')");
  const plot=tile(g,type);
  choose(g,plot);assert(g.run('A.confirm()'));
  const id=g.run("state.buildings.find(b=>b.type==='ironstorage').id");
  assert.deepEqual(json(g,'resourceCaps()'),before);
  g.tick(g.run("types.ironstorage.buildSeconds")*1000);
  assert.deepEqual(json(g,'resourceCaps()'),{...before,iron:28000});
  g.run(`state.res.iron=1200;A.upgrade('${id}',1)`);
  assert.equal(g.run(`getBuilding('${id}').upgradeTo`),2);
  assert.equal(g.run('resourceCaps().iron'),28000);
  g.tick(g.run("upgradeQuote('ironstorage',1).seconds")*1000);
  const loaded=load(Object.fromEntries(g.storage));
  assert.deepEqual(json(loaded,'resourceCaps()'),{...before,iron:36000});
  assert.deepEqual(json(loaded,`[getBuilding('${id}').x,getBuilding('${id}').y,getBuilding('${id}').l]`),[...plot,2]);
});

test('old Warehouses release their plot and builder without taking stored resources',()=>{
  const g=load(),[x,y]=tile(g,'warehouse');
  const old=state(g);
  old.buildingProgressionRevision=1;
  old.buildings.push({id:'b500',type:'warehouse',x,y,l:2,upgradeTo:3,buildEndsAt:NOW+60000});
  Object.assign(old.res,{wood:49000,stone:48000,gems:1e12});
  const migrated=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.equal(migrated.run("getBuilding('b500')"),undefined);
  assert.equal(migrated.run('builderInfo().used'),0);
  assert.equal(migrated.run(`canPlace('woodstorage',${x},${y})`),true);
  assert.equal(migrated.run("buildInfo('warehouse').allowed"),false);
  assert.deepEqual(json(migrated,'resourceCaps()'),{gold:30000,wood:20000,stone:20000,wheat:20000,iron:20000,gems:null});
  const next=load(Object.fromEntries(migrated.storage));
  assert.deepEqual(json(next,'[state.res.wood,state.res.stone,state.res.gems]'),[49000,48000,1e12]);
  assert.equal(next.run("getBuilding('b500')"),undefined);
});

test('high crystal balances can grow and reload',()=>{
  const g=load();
  const reward=g.run(`{
    state.res.gems=1e12;
    const board=state.dailyQuests,quest=board.quests[0];
    for(const step of quest.steps)step.progress=step.target;
    A.claimDailyQuest(board.day+':'+quest.id);
    dailyQuestReward(quest,board.level).gems;
  }`);
  assert.equal(g.run('resourceCaps().gems'),Infinity);
  const next=load(Object.fromEntries(g.storage));
  assert.equal(next.run('state.res.gems'),1e12+reward);
});

test('offline production fills each producer’s own capacity without duplicating output on reload',()=>{
  const g=load(),[x,y]=tile(g,'ironmine');
  g.run(`state.buildings.push({id:'b810',type:'ironmine',x:${x},y:${y},l:8});
    getBuilding('b6').l=getBuilding('b5').l=10;
    for(const b of state.buildings){b.storedYield=0;b.lastProducedAt=Date.now()-24*hourMs;}
    advanceSimulation();save()`);
  const extractors=['b810','b6','b5'];
  assert.deepEqual(json(g,`${JSON.stringify(extractors)}.map(id=>buildingStats(getBuilding(id)))`),[
    {health:5300,production:2400,capacity:70000},
    {health:7500,production:3500,capacity:130000},
    {health:7500,production:3500,capacity:130000}
  ]);
  assert.deepEqual(json(g,`${JSON.stringify(extractors)}.map(id=>getBuilding(id).storedYield)`),[57600,84000,84000]);
  const later=load(Object.fromEntries(g.storage),NOW+48*3600000);
  assert.deepEqual(json(later,`${JSON.stringify(extractors)}.map(id=>getBuilding(id).storedYield)`),[70000,130000,130000]);
  const reopened=load(Object.fromEntries(later.storage),NOW+72*3600000);
  assert.deepEqual(json(reopened,`${JSON.stringify(extractors)}.map(id=>getBuilding(id).storedYield)`),[70000,130000,130000]);
});

test('farm collection adds wheat to a separate balance',()=>{
  const g=load(),stock=res(g);
  assert.equal(g.run("A.collect('b8')"),108);
  assert.deepEqual(res(g),{...stock,wheat:108});
  g.tick(32000);
  assert.equal(g.run("getBuilding('b8').storedYield"),1);
  assert.equal(load(Object.fromEntries(g.storage)).run('state.res.wheat'),108);
});

test('fresh sawmill produces 120 planks per hour without rounding away short ticks',()=>{
  const g=load({}),stock=g.run("getBuilding('b6').storedYield");
  for(let i=0;i<29;i++)g.tick(1000);
  assert.equal(g.run("getBuilding('b6').storedYield"),stock);
  g.tick(1000);
  assert.equal(g.run("getBuilding('b6').storedYield"),stock+1);
  g.tick(3570000);
  assert.equal(g.run("getBuilding('b6').storedYield"),stock+120);
  assert.deepEqual(json(g,"[1,2,3].map(level=>productionRate('lumber',level))"),[120,210,360]);
});

test('Creative finishes an entire upgrade chain immediately without spending resources',()=>{
  let g=load();
  const wallet=res(g);
  g.run('sandboxResources=!sandboxResources');
  const cap=g.run("buildingLevelCap('hq')");
  for(let level=2;level<=cap;level++){
    const before=g.run('state.playerXp'),gain=g.run(`buildingXp('hq',true)*(buildingStatLevel('hq',${level})-headquartersProgress())`);
    g.run(`A.upgrade('b3',${level-1})`);
    assert.equal(g.run('state.level'),level);
    assert.equal(g.run('state.playerXp'),before+gain);
    assert.equal(g.run('builderInfo().used'),0);
    assert.equal(g.run("getBuilding('b3').upgradeTo"),undefined);
  }
  assert.equal(g.run("upgradeInfo(getBuilding('b3')).maxed"),true);
  assert.deepEqual(res(g),wallet);
  g=load(Object.fromEntries(g.storage));
  assert.equal(g.run('state.level'),cap);
  assert.equal(g.run('sandboxResources'),false);
  assert.equal(g.run("upgradeInfo({type:'cottage',l:buildingLevelCap('cottage')-1}).requiredLevel"),24);
});

test('older Creative construction and upgrades finish once when the village loads',()=>{
  const g=load();
  g.run(`const due=Date.now()+7200000;
    Object.assign(getBuilding('b3'),{upgradeTo:2,buildEndsAt:due,jobDuration:7200000,jobStartedAt:Date.now()});
    state.landingCraft=[{berth:1,l:1,buildEndsAt:due,jobDuration:7200000}];
    advanceSimulation();`);
  assert.equal(g.run('builderInfo().used'),2);
  g.run('sandboxResources=true;advanceSimulation()');
  assert.equal(g.run('state.level'),2);
  assert.deepEqual(json(g,'state.landingCraft'),[{berth:1,l:1}]);
  const xp=g.run('state.playerXp');
  assert.equal(g.run('builderInfo().used'),0);
  g.run('advanceSimulation()');
  assert.equal(g.run('state.playerXp'),xp);
});

test('market trades are atomic, limited per offer and refreshed at local midnight',()=>{
  const midnight=new Date(2027,0,15).getTime(),g=load({},midnight-1000),[x,y]=tile(g,'market');
  assert.equal(g.run("A.tradeAtMarket('invalid')"),false);
  g.run(`state.buildings.push({id:'b500',type:'market',x:${x},y:${y},l:1,r:0,storedYield:0});
    state.playerXp=0;Object.assign(state.res,{gold:6000,wood:6000,wheat:6000,stone:resourceCaps().stone-10});
    advanceSimulation();markWorld()`);
  const offers=json(g,'marketplaceOffers(state.marketplace)');
  assert.equal(offers.length,3);
  const stone=offers[0],before=res(g);
  assert.equal(stone.reward,'stone');
  const accept=(game,key)=>game.run('A.tradeAtMarket('+JSON.stringify(key)+')');
  assert(!accept(g,stone.key));
  assert.deepEqual(res(g),before);
  g.run("state.res.stone=0;const persistMarket=localStorage.setItem;localStorage.setItem=()=>{throw Error('Test save failure')}");
  const initial=res(g);
  assert(!accept(g,stone.key));
  assert.deepEqual(res(g),initial);
  assert.equal(g.run('state.marketplace.used[0]'),0);
  g.run('localStorage.setItem=persistMarket');
  assert(accept(g,stone.key));
  assert.deepEqual(res(g),{...initial,[stone.payment]:initial[stone.payment]-stone.price,stone:stone.amount});
  assert(!accept(g,stone.key));
  assert.equal(g.run('state.marketplace.used[0]'),1);
  for(let trade=1;trade<stone.limit;trade++)assert(g.run('A.tradeAtMarket(marketplaceOffers(state.marketplace)[0].key)'));
  assert(!g.run('A.tradeAtMarket(marketplaceOffers(state.marketplace)[0].key)'));
  g.run('state.playerXp=2000;save()');
  const saved=Object.fromEntries(g.storage),reopened=load(saved,midnight-500);
  assert.equal(reopened.run('marketplaceOffers(state.marketplace)[0].remaining'),0);
  assert.equal(reopened.run('state.marketplace.level'),1);
  assert.equal(reopened.run('dailyQuestResetAt(state.marketplace.day)'),midnight);
  reopened.run("getBuilding('b500').l=2;advanceSimulation()");
  assert.equal(reopened.run('marketplaceOffers(state.marketplace)[0].remaining'),1);
  const tomorrow=load(saved,midnight+100);
  assert(!accept(tomorrow,stone.key));
  assert.deepEqual(json(tomorrow,'state.marketplace.used'),[0,0,0]);
  assert.equal(tomorrow.run('state.marketplace.level'),21);
  assert(tomorrow.run('marketplaceOffers(state.marketplace)[0].amount')>stone.amount);
  assert.equal(tomorrow.run("getBuilding('b500').storedYield"),0);

  const legacy=state(g);
  legacy.productionRevision=4;
  legacy.buildings.find(b=>b.type==='market').storedYield=318;
  const migrated=load({'frontier-strategy-v11':JSON.stringify(legacy)},midnight-500);
  assert.equal(migrated.run('state.res.gold'),legacy.res.gold+318);
  assert.equal(migrated.run("getBuilding('b500').storedYield"),0);
  const again=load(Object.fromEntries(migrated.storage),midnight-400);
  assert.equal(again.run('state.res.gold'),legacy.res.gold+318);
});

test('editing cannot buy buildings, clear trees, or spend on upgrades',()=>{const g=load();rich(g);const tree=g.run('nodes.find(n=>nodeAt(n.x,n.y)).id'),hq=g.run("state.buildings.find(b=>b.type==='hq').id");g.run('A.enterEdit()');const before=state(g);g.run(`A.build('tower');A.clearTree('${tree}');A.upgrade('${hq}',1)`);assert.deepEqual(state(g),before);assert.equal(g.run('selection'),null);assert.equal(g.run('__modal'),null)});

test('landing craft reserve the next berth in order and share builders with land construction',()=>{
  const g=load({});rich(g);
  assert.deepEqual(json(g,'state.landingCraft'),[{berth:1,l:1}]);
  assert.equal(g.run('builderInfo().used'),0);
  g.run("state.level=getBuilding('b3').l=6");
  const before=state(g),cost=json(g,'buildInfo("landingCraft").cost');
  assert.deepEqual(cost,{wood:900,gold:350});
  assert(g.run("A.build('landingCraft')"));
  assert.equal(g.run('selection'),null);
  assert.equal(g.run('state.landingCraft[1].berth'),2);
  changedCost(before.res,res(g),cost);
  g.run("A.build('tower')");choose(g,tile(g,'tower'));assert(g.run('A.confirm()'));
  assert.deepEqual(json(g,'builderInfo()'),{used:2,total:2,free:0});
  const locked=state(g);
  assert.equal(g.run("buildInfo('landingCraft').reason"),'All builders are busy');
  assert.equal(g.run("A.build('landingCraft')"),false);
  assert.deepEqual(res(g),locked.res);
  g.tick(g.run('landingCraftSeconds*1000'));
  assert.deepEqual(json(g,'state.landingCraft'),[{berth:1,l:1},{berth:2,l:1}]);
  assert.deepEqual(json(g,'builderInfo()'),{used:0,total:2,free:2});
  assert.equal(g.run('state.buildings.length'),before.buildings.length+1);
  assert.equal(g.run('state.troops'),before.troops);
  g.run("state.level=getBuilding('b3').l=1");
  assert.equal(g.run("buildInfo('landingCraft').reason"),'More slots at Headquarters level 4');
  g.run("state.level=getBuilding('b3').l=4");
  assert(g.run("A.build('landingCraft')"));
  assert.equal(g.run("buildInfo('landingCraft').reason"),'More slots at Headquarters level 6');
  g.tick(g.run('landingCraftSeconds*1000'));
  g.run("state.level=getBuilding('b3').l=6");
  assert(g.run("A.build('landingCraft')"));
  assert.deepEqual(json(g,'state.landingCraft.map(craft=>craft.berth)'),[1,2,3,4]);
  const full=res(g);
  assert.equal(g.run("buildInfo('landingCraft').reason"),'Harbour is full');
  assert.equal(g.run("A.build('landingCraft')"),false);
  assert.deepEqual(res(g),full);
});

test('older landing craft keep their berth and new launches fill empty berths across saves',()=>{
  const old=state(load());delete old.landingCraft;
  const legacy=load({'frontier-strategy-v11':JSON.stringify(old)});
  assert.deepEqual(json(legacy,'state.landingCraft'),[]);
  const legacyLaunch=load({'frontier-strategy-v11':JSON.stringify({...old,landingCraft:[{berth:2,buildEndsAt:NOW+1500}]})});
  assert.deepEqual(json(legacyLaunch,'landingCraftAt(2)'),{berth:2,l:1,buildEndsAt:NOW+1500,jobDuration:3000});
  const g=load({'frontier-strategy-v11':JSON.stringify({...old,landingCraft:[{berth:4}]})});rich(g);
  assert.equal(g.run("buildInfo('landingCraft').berth.id"),1);
  g.run("state.level=getBuilding('b3').l=10");
  assert(g.run("A.build('landingCraft')"));
  const fullSave=Object.fromEntries(g.storage),finish=g.run('landingCraftAt(1).buildEndsAt');
  const running=load(fullSave,finish-1);
  assert.equal(running.run('landingCraftAt(1).buildEndsAt'),finish);
  assert.equal(running.run('landingCraftAt(1).jobDuration'),120000);
  assert.equal(running.run('builderInfo().used'),1);
  const complete=load(fullSave,finish+1);
  assert.deepEqual(json(complete,'state.landingCraft'),[{berth:1,l:1},{berth:4,l:1}]);
  assert.equal(complete.run("buildInfo('landingCraft').berth.id"),2);
  assert.deepEqual(res(complete),res(g));
  assert.equal(complete.run('builderInfo().used'),0);
});

test('landing squads respect capacity and Headquarters gates and save separately per craft',()=>{
  const g=load({});rich(g);
  g.run("state.level=getBuilding('b3').l=10;A.build('landingCraft')");
  assert.equal(g.run("landingSquadQuote(landingCraftAt(1),'infantry',6).max"),5);
  assert.deepEqual(json(g,"Object.keys(landingTroops).map(type=>[1,4,10].map(level=>landingSquadCapacity(type,level)))"),
    [[5,8,14],[1,2,3],[2,4,7],[0,1,2],[1,2,4],[1,1,2],[0,1,1]]);
  assert.equal(g.run("A.loadLandingSquad(2,'infantry',4)"),false);
  g.tick(g.run('landingCraftSeconds*1000'));
  const before=res(g);
  assert.equal(g.run("A.loadLandingSquad(2,'infantry',4)"),false);
  assert.equal(g.run("A.loadLandingSquad(1,'tank',2)"),false);
  assert.equal(g.run("A.loadLandingSquad(1,'unknown',1)"),false);
  assert.equal(g.run("A.loadLandingSquad(1,'infantry',-1)"),false);
  assert.equal(g.run("A.loadLandingSquad(1,'tank',1)"),false);
  assert.equal(g.run("A.loadLandingSquad(1,'gunner',4)"),false);
  assert.deepEqual(res(g),before);
  g.run('landingCraftAt(1).l=4');
  assert.equal(g.run("A.loadLandingSquad(1,'valka',2)"),true);
  assert.equal(g.run("A.loadLandingSquad(2,'infantry',5)"),true);
  assert.equal(g.run("A.loadLandingSquad(2,'infantry',5)"),false);
  assert.equal(g.run('state.res.gold'),before.gold-1700);
  const saved=load(Object.fromEntries(g.storage),NOW+g.run('landingCraftSeconds*1000'));
  assert.deepEqual(json(saved,'state.landingCraft'),[
    {berth:1,l:4,squad:{type:'valka',count:2,paid:1600}},
    {berth:2,l:1,squad:{type:'infantry',count:5,paid:100}}
  ]);
  assert.equal(saved.run("A.loadLandingSquad(1,'gunner',2)"),true);
  assert.equal(saved.run('state.res.gold'),before.gold-700);
  assert.equal(saved.run("A.loadLandingSquad(1,'',0)"),false);
  assert.equal(saved.run("A.loadLandingSquad(1,'gunner',0)"),false);
  assert.deepEqual(json(saved,'landingCraftAt(1).squad'),{type:'gunner',count:2,paid:600});
  assert.equal(saved.run('state.res.gold'),before.gold-700);
  saved.run('state.level=1');
  assert.equal(saved.run("A.loadLandingSquad(1,'valka',1)"),false);
  saved.run('sandboxResources=!sandboxResources');
  assert.equal(saved.run("A.loadLandingSquad(1,'valka',2)"),true);
  assert.equal(saved.run('landingCraftAt(1).squad.paid'),0);
  saved.run('sandboxResources=!sandboxResources');
  assert.equal(saved.run("A.loadLandingSquad(1,'',0)"),false);
  assert.deepEqual(json(saved,'landingCraftAt(1).squad'),{type:'valka',count:2,paid:0});
  assert.equal(saved.run('state.res.gold'),before.gold-100);
  saved.run("landingCraftAt(2).squad={type:'infantry',count:4,paid:120};save()");
  const oldCredit=load(Object.fromEntries(saved.storage),NOW+g.run('landingCraftSeconds*1000'));
  assert.equal(oldCredit.run("landingSquadQuote(landingCraftAt(2),'infantry',5).cost"),20);
  assert.equal(oldCredit.run("A.loadLandingSquad(2,'infantry',5)"),true);
  assert.deepEqual(json(oldCredit,'landingCraftAt(2).squad'),{type:'infantry',count:5,paid:140});
});

test('existing crews that exceed the new limit refund the paid space once',()=>{
  const legacy=state(load());
  legacy.level=legacy.buildings.find(b=>b.type==='hq').l=8;
  legacy.res.gold=100;
  legacy.landingCraft=[{berth:1,squad:{type:'medic',count:3,paid:630}}];
  const g=load({'frontier-strategy-v11':JSON.stringify(legacy)});
  assert.deepEqual(json(g,'landingCraftAt(1).squad'),{type:'medic',count:2,paid:420});
  assert.equal(g.run('state.res.gold'),310);
  const reloaded=load(Object.fromEntries(g.storage));
  assert.equal(reloaded.run('state.res.gold'),310);
  assert.deepEqual(json(g,"validateVillage("+JSON.stringify(legacy)+",false,true).landingCraft"),[{...legacy.landingCraft[0],l:11}]);
});

test('retired and oversized squads return their paid gold once without changing craft levels',()=>{
  const legacy=state(load());
  delete legacy.troopBalance;
  legacy.level=legacy.buildings.find(b=>b.type==='hq').l=21;
  legacy.res.gold=100;
  legacy.landingCraft=[
    {berth:1,l:4,squad:{type:'tank',count:1,paid:750}},
    {berth:2,l:12,squad:{type:'nyx',count:5,paid:800}},
    {berth:3,l:1,squad:{type:'talon',count:3,paid:240}}
  ];
  const g=load({'frontier-strategy-v11':JSON.stringify(legacy)});
  assert.deepEqual(json(g,'state.landingCraft'),[
    {berth:1,l:4},{berth:2,l:12,squad:{type:'nyx',count:2,paid:320}},{berth:3,l:1}
  ]);
  assert.equal(g.run('state.troopBalance'),2);
  const reloaded=load(Object.fromEntries(g.storage));
  assert.equal(g.run('state.res.gold'),1570);
  assert.equal(reloaded.run('state.res.gold'),1570);
});

test('craft upgrades cost resources, finish offline, and expand one craft at a time',()=>{
  const g=load({});rich(g);
  assert.equal(g.run('landingCraftUpgradeInfo(landingCraftAt(1)).reason'),'Requires Headquarters level 2');
  g.run("state.level=getBuilding('b3').l=2;state.landingCraft.push({berth:2,l:1});loadLandingSquad(1,'infantry',5)");
  const before=state(g);
  assert(g.run('upgradeLandingCraft(1,1)'));
  assert.equal(g.run('state.res.wood'),before.res.wood-250);
  assert.equal(g.run('builderInfo().used'),1);
  assert.equal(g.run("loadLandingSquad(1,'infantry',6)"),false);
  const fullSave=Object.fromEntries(g.storage);
  const running=load(fullSave,NOW+1000);
  assert.deepEqual(json(running,"[landingCraftAt(1).l,landingCraftAt(1).upgradeTo,landingCraftAt(1).squad.count]"),[1,2,5]);
  const finished=load(fullSave,NOW+4000);
  assert.deepEqual(json(finished,"[landingCraftAt(1).l,landingCraftAt(2).l,state.playerXp,builderInfo().used]"),[2,1,before.playerXp+1,0]);
  assert(finished.run("loadLandingSquad(1,'infantry',6)"));
  assert.equal(finished.run("loadLandingSquad(2,'infantry',6)"),false);
  const next=load(Object.fromEntries(finished.storage),NOW+5000);
  assert.equal(next.run('state.playerXp'),before.playerXp+1);
  const wallet=res(next);
  next.run('sandboxResources=true');
  assert(next.run('upgradeLandingCraft(1,2)'));
  assert.equal(next.run('landingCraftAt(1).l'),3);
  assert.equal(next.run('builderInfo().used'),0);
  assert.deepEqual(res(next),wallet);
});

test('the daily quest pool has over 100 distinct tasks and rotates four eligible quests without yesterday’s repeats',()=>{
  const g=load();
  const early=json(g,'state.dailyQuests');
  assert.equal(early.quests.length,4);
  assert(early.quests.every(quest=>quest.steps.every(step=>!/(iron|trade|market)/.test(step.metric))));
  const rotation=json(g,`(()=>{
    getBuilding('b3').l=state.level=12;
    for(const [type,id] of [['market','b500'],['ironmine','b501'],['bunker','b502'],['armycamp','b503'],['woodstorage','b504'],['goldstorage','b505'],['stonestorage','b506'],['builderhut','b507'],['fountain','b508'],['lantern','b509'],['flowerbed','b510']]){
      const position=findFree(type,32,32);
      state.buildings.push({id,type,x:position[0],y:position[1],l:1,r:0,storedYield:0});
      markWorld();
    }
    const signatures=[...dailyQuestCatalog.values()].map(q=>q.requirements.map(s=>s.metric).sort().join('|'));
    const boards=[],start=dailyQuestDay();
    let previous=null;
    for(let day=start;day<start+55;day++){
      previous=createDailyQuestBoard(day,previous);
      boards.push(previous.quests.map(q=>q.id));
    }
    return {templates:signatures.length,unique:new Set(signatures).size,boards};
  })()`);
  assert(rotation.templates>100);
  assert.equal(rotation.templates,rotation.unique);
  assert(new Set(rotation.boards.flat()).size>100);
  for(const [index,board] of rotation.boards.entries()){
    assert.equal(new Set(board).size,4);
    if(index)assert(!board.some(id=>rotation.boards[index-1].includes(id)));
  }
  return {templates:rotation.templates,offered:new Set(rotation.boards.flat()).size};
});

test('plank targets scale for developed villages while respecting hourly production',()=>{
  const g=load(),targets=json(g,`(()=>{
    const requirement=dailyQuestCatalog.get('sawmill-dispatch').requirements[0];
    const target=()=>dailyQuestTarget(requirement,playerLevel(),dailyQuestAvailability(playerLevel()).get(requirement.metric));
    const early=target();
    state.playerXp=7_000;
    const highXpSmallIsland=target();
    getBuilding('b3').l=state.level=25;
    getBuilding('b6').l=25;
    return {early,highXpSmallIsland,developed:target(),level:playerLevel()};
  })()`);
  assert.equal(targets.level,71);
  assert.equal(targets.early,180);
  assert(targets.highXpSmallIsland>targets.early&&targets.highXpSmallIsland<2_000);
  assert(targets.developed>targets.highXpSmallIsland*20);
  return targets;
});

test('the daily chest saves one gold and gem reward per local day',()=>{
  const midnight=new Date(2027,0,15).getTime(),g=load({},midnight-1000);
  const before=res(g),day=g.run('String(dailyQuestDay())');
  assert.equal(g.run('dailyRewardInfo().resetAt'),midnight);
  assert(g.run(`A.claimDailyReward('${day}')`));
  const claimed={...before,gold:before.gold+500,gems:before.gems+3};
  assert.deepEqual(res(g),claimed);
  assert(!g.run(`A.claimDailyReward('${day}')`));
  const available=Object.fromEntries(g.storage),reopened=load(available,midnight-300);
  assert(reopened.run('dailyRewardInfo().claimed'));
  assert.deepEqual(res(reopened),claimed);
  const nextDay=load(available,midnight+100);
  assert(!nextDay.run('dailyRewardInfo().claimed'));
  assert(!nextDay.run(`A.claimDailyReward('${day}')`));
  nextDay.run("state.level=getBuilding('b3').l=5");
  assert(nextDay.run('A.claimDailyReward(String(dailyQuestDay()))'));
  assert.deepEqual(res(nextDay),{...claimed,gold:claimed.gold+2100,gems:claimed.gems+3});
  const past=load(Object.fromEntries(nextDay.storage),midnight-100);
  assert(!past.run('A.claimDailyReward(String(dailyQuestDay()))'));
});

test('a blocked daily chest can be retried without awarding only part of the reward',()=>{
  const g=load({});
  g.run("state.res.gold=resourceCaps().gold-499");
  const before=res(g);
  assert.equal(g.run('dailyRewardInfo().missingGold'),1);
  assert(!g.run('A.claimDailyReward(String(dailyQuestDay()))'));
  assert.deepEqual(res(g),before);
  g.run("state.res.gold--;const originalSave=localStorage.setItem;localStorage.setItem=()=>{throw Error('Test save failure')}");
  assert(!g.run('A.claimDailyReward(String(dailyQuestDay()))'));
  assert.deepEqual(res(g),{...before,gold:before.gold-1});
  assert.equal(g.run('state.dailyReward'),null);
  g.run('localStorage.setItem=originalSave');
  assert(g.run('A.claimDailyReward(String(dailyQuestDay()))'));
  assert.deepEqual(res(g),{...before,gold:before.gold+499,gems:before.gems+3});
});

test('a daily board and its progress survive a reload and refresh at local midnight',()=>{
  const midnight=new Date(2027,0,15).getTime(),yesterday=load({},midnight-1_500);
  const legacy=state(yesterday);
  delete legacy.dailyQuests;
  delete legacy.pendingMilestones;
  legacy.claimedGoals=['walls'];
  legacy.stats.wallsBuilt=100;
  const g=load({'frontier-strategy-v11':JSON.stringify(legacy)},midnight-1_500);
  const initial=json(g,'state.dailyQuests');
  assert.equal(g.run('dailyQuestResetAt(state.dailyQuests.day)'),midnight);
  assert.deepEqual(res(g),legacy.res);
  assert(initial.quests.every(quest=>quest.steps.every(step=>step.progress===0)));
  assignQuest(g,'plank-delivery',[160]);
  assert.equal(g.run('A.collectResource("wood")'),25);
  g.run('state.playerXp=3_500;save()');
  const saved=json(g,'state.dailyQuests');
  const reopened=load(Object.fromEntries(g.storage),midnight-1_500);
  assert.deepEqual(json(reopened,'state.dailyQuests'),{...saved,offered:{...saved.offered,'plank-delivery':saved.day}});
  assert.equal(reopened.run('state.dailyQuests.level'),1);
  reopened.tick(1_500);
  const today=json(reopened,'state.dailyQuests');
  assert.equal(today.day,saved.day+1);
  assert.equal(today.level,36);
  assert.equal(today.quests.length,4);
  assert(today.quests.every(quest=>!saved.quests.some(previous=>previous.id===quest.id)&&quest.steps.every(step=>step.progress===0)));
  assert.deepEqual(JSON.parse(reopened.storage.get('frontier-strategy-v11')).dailyQuests,today);
  assert.equal(reopened.run(`A.claimDailyQuest(${JSON.stringify(saved.day+':plank-delivery')})`),false);
});

test('saved quests tied to retired buildings keep their progress and reward status',()=>{
  const old=state(load()),day=old.dailyQuests.day;
  const step=(metric,target,progress)=>({metric,target,progress});
  old.dailyQuests.quests=[
    {id:'new-forge',steps:[step('build.forge',1,0)],claimed:false},
    {id:'improve-statue',steps:[step('upgrade.statue',1,1)],claimed:true},
    {id:'guardian-path',steps:[step('build.statue',1,1),step('build.lantern',2,2)],claimed:false},
    {id:'plank-delivery',steps:[step('gather.wood',250,90)],claimed:false}
  ];
  const g=load({'frontier-strategy-v11':JSON.stringify(old)});
  const board=json(g,'state.dailyQuests');
  assert.equal(board.day,day);
  assert.deepEqual(board.quests,[
    {...old.dailyQuests.quests[0],steps:[step('build.army',1,0)]},
    {...old.dailyQuests.quests[1],steps:[step('build.flowerbed',1,1)]},
    {...old.dailyQuests.quests[2],steps:[step('build.flowerbed',1,1),step('build.lantern',2,2)]},
    old.dailyQuests.quests[3]
  ]);
  assert(g.run("[...dailyQuestCatalog.values()].every(q=>q.requirements.every(s=>!/\\.(forge|statue)$/.test(s.metric)))"));
  assert.equal(g.run(`A.claimDailyQuest('${day}:improve-statue')`),false);
  assert.equal(g.run(`A.claimDailyQuest('${day}:guardian-path')`),true);
  const reopened=load(Object.fromEntries(g.storage));
  assert.deepEqual(json(reopened,'state.dailyQuests'),json(g,'state.dailyQuests'));
  assert.equal(reopened.run(`A.claimDailyQuest('${day}:guardian-path')`),false);
});

test('quest progress counts resources credited and keeps separate requirements for a project',()=>{
  const g=load();
  assignQuest(g,'mill-and-forest',[2,150]);
  g.run("state.res.wood=resourceCaps().wood-40;getBuilding('b6').storedYield=140");
  assert.equal(g.run('A.collectResource("wood")'),40);
  assert.equal(g.run('A.collectResource("wood")'),0);
  g.run('state.res.wood=1_000;A.collectAll()');
  assert.deepEqual(json(g,'state.dailyQuests.quests[0].steps.map(s=>s.progress)'),[0,140]);
  g.run('for(const node of nodes.filter(n=>n.type!=="rock"&&n.size==="young"&&nodeAt(n.x,n.y)).slice(0,2))A.clearTree(node.id)');
  assert.deepEqual(json(g,'state.dailyQuests.quests[0].steps.map(s=>s.progress)'),[2,140]);
  assert.equal(g.run('dailyQuestReady(state.dailyQuests.quests[0])'),false);
  g.run("getBuilding('b6').storedYield=40;A.collectResource('wood')");
  assert.equal(g.run('dailyQuestReady(state.dailyQuests.quests[0])'),true);
});

test('trade, training, and timed construction advance eligible daily steps through normal actions',()=>{
  const g=load();rich(g);
  g.run("state.level=getBuilding('b3').l=3");
  const [x,y]=tile(g,'market');
  g.run(`state.buildings.push({id:'b500',type:'market',x:${x},y:${y},l:1,r:0,storedYield:0});markWorld()`);
  assignQuest(g,'stone-order',[2_500]);
  const offer=json(g,'marketplaceOffers(marketplaceBoard())[0]');
  assert(g.run('A.tradeAtMarket('+JSON.stringify(offer.key)+')'));
  assert.equal(g.run('state.dailyQuests.quests[0].steps[0].progress'),offer.amount);
  assignQuest(g,'guard-recruits',[2]);
  g.run('A.train()');
  assert.equal(g.run('state.dailyQuests.quests[0].steps[0].progress'),1);
  assignQuest(g,'cottage-garden',[1,2]);
  g.run("A.build('cottage')");choose(g,tile(g,'cottage'));
  assert(g.run('A.confirm()'));
  assert.equal(g.run('state.dailyQuests.quests[0].steps[0].progress'),0);
  g.tick(g.run("types.cottage.buildSeconds")*1000);
  assert.equal(g.run('state.dailyQuests.quests[0].steps[0].progress'),1);
  g.run("A.build('flowerbed')");choose(g,tile(g,'flowerbed'));
  assert(g.run('A.confirm()'));
  assert.equal(g.run('state.dailyQuests.quests[0].steps[1].progress'),1);
});

test('offline upgrade completions count on the calendar day the job finished',()=>{
  const midnight=new Date(2027,0,15).getTime(),g=load(existingVillage,midnight+2_000);
  assignQuest(g,'improve-cottage',[2]);
  g.run(`{
    const [early,late]=state.buildings.filter(b=>b.type==='cottage');
    early.buildEndsAt=${midnight-1};late.buildEndsAt=${midnight+1};early.upgradeTo=late.upgradeTo=2;
    save();
  }`);
  const reopened=load(Object.fromEntries(g.storage),midnight+2_000);
  assert.equal(reopened.run('state.buildings.filter(b=>b.type==="cottage"&&b.l===2).length'),2);
  assert.equal(reopened.run('state.dailyQuests.quests[0].steps[0].progress'),1);
  reopened.tick(1_000);
  assert.equal(reopened.run('state.dailyQuests.quests[0].steps[0].progress'),1);
});

test('claiming a daily reward waits for storage room and pays once across reloads',()=>{
  const g=load();
  assignQuest(g,'plank-delivery',[50]);
  g.run('A.collectResource("wood");state.res.wood=resourceCaps().wood');
  const before=res(g),key=g.run('state.dailyQuests.day+":plank-delivery"');
  assert.equal(g.run(`A.claimDailyQuest(${JSON.stringify(key)})`),false);
  assert.deepEqual(res(g),before);
  g.run('state.res.wood-=1_000');
  assert(g.run(`A.claimDailyQuest(${JSON.stringify(key)})`));
  const after={...before,wood:before.wood-900,gems:before.gems+1};
  const reopened=load(Object.fromEntries(g.storage));
  assert.equal(reopened.run(`A.claimDailyQuest(${JSON.stringify(key)})`),false);
  assert.deepEqual(res(reopened),after);
});

const reportPath=file=>path.relative(root,file).split(path.sep).join('/');
const report={kind:'Actual v11 core/actions, deterministic clock, native Canvas and DOM-lite; visual renderer stubbed; not browser compatibility',sources:[[corePath,core],[questPath,quests],[actionPath,actions]].map(([file,source])=>({file:reportPath(file),sha256:createHash('sha256').update(source).digest('hex')})),passed:results.filter(r=>r.ok).length,failed:results.filter(r=>!r.ok).length,results};const out=path.resolve(process.argv[2]||path.join(root,'tests/v11-logic-results.json'));fs.writeFileSync(out,JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.passed,failed:report.failed,report:reportPath(out)}));process.exitCode=report.failed?1:0;
