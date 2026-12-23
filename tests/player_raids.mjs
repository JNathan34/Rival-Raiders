import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { replayRaidOrders } from '../src/raid-engine.mjs';
import { troopBalanceRevision } from '../src/raider-roster.mjs';
import { playerLevelFromXp } from '../src/player-progression.mjs';
import { localWorker } from './worker-test-harness.mjs';

const starter=JSON.parse(await readFile(new URL('fixtures/v11-starter-village.json',import.meta.url),'utf8'));
const day=86400000;
async function world(t){
  const worker=await localWorker('island-raids-'+randomUUID(),process.env.RR_TEST_BUNDLE?
    {createWorker:(await import(pathToFileURL(process.env.RR_TEST_BUNDLE))).createWorker}:{});
  t.after(()=>worker.dispose());
  const {DB,origin}=worker;
  async function send(user,path,body,method=body?'POST':'GET'){
    const headers={Origin:origin};
    if(user)Object.assign(headers,{Cookie:user.cookie,'X-Play-Session':user.play});
    if(body)headers['Content-Type']='application/json';
    const response=await worker.fetch(origin+'/api/'+path,{method,headers,body:body?JSON.stringify(body):undefined});
    return {data:await response.json(),status:response.status,headers:response.headers};
  }
  async function api(user,path,body,status=200,method){
    const res=await send(user,path,body,method);
    assert.equal(res.status,status,path+' '+(res.data.error??''));
    return res.data;
  }
  async function player(name,hq=10,profile={}){
    const village=structuredClone(starter);
    village.profile.name=name;
    village.troopBalance=troopBalanceRevision;
    village.level=hq;
    village.playerXp=500;
    village.buildings=village.buildings.filter(b=>b.type==='hq');
    village.buildings[0].l=hq;
    village.gunboat={l:1};
    village.pathMaterialsVersion=1;village.landscapeVersion=1;
    village.paths=['21,49'];village.pathStyles={'21,49':'cobble'};
    village.buildingProgressionRevision=4;
    village.landingCraft=[{berth:1,l:1,squad:{type:'infantry',count:5,paid:0}}];
    village.res.gold=7000;
    const {nonce}=await api(null,'auth/google/challenge',{});
    const credential=await worker.credential(randomUUID(),nonce);
    const {data,headers,status}=await send(null,'auth/google',{village,nonce,credential});
    assert.equal(status,200,'could not seed '+name);
    const account={id:data.player.id,cookie:headers.get('Set-Cookie').split(';')[0],play:data.playSession};
    await api(account,'profile',{username:name,...profile},200,'PUT');
    return account;
  }
  const idle=(user,ms=180000)=>DB.prepare('UPDATE google_sessions SET play_seen_at=? WHERE player_id=?')
    .bind(Date.now()-ms,user.id).run();
  const snapshot=async()=> (await DB.prepare('SELECT id,revision,village,last_defense_id FROM players ORDER BY id').all()).results;
  const rows=async table=>(await DB.prepare('SELECT count(*) AS n FROM '+table).first()).n;
  return {DB,api,send,player,idle,snapshot,rows};
}

const deploy={tick:0,kind:'deploy',lane:0,berth:1};

test('a friend visit and an assigned raid remain independent, even when the defender logs in',async t=>{
  const {DB,api,player,idle,snapshot,rows}=await world(t);
  const a=await player('HarborBlue'),b=await player('TideRed',10,{avatarPreset:'nyx'});
  const visit='friends/'+b.id,chart='chart/opponent/'+b.id;
  await api(a,visit+'/base?view=island',undefined,404);
  await api(a,chart+'/base',undefined,404);
  await api(a,'friends',{playerId:b.id});
  await api(b,'friends/'+a.id+'/accept',null,200,'POST');
  const before=await snapshot();
  const friendly=await api(a,visit+'/base?view=island');
  assert.equal(friendly.mode,'practice');
  assert.equal(friendly.cost,0);
  assert(!('chart' in friendly||'loot' in friendly||'res' in friendly.scene));
  assert.equal(await rows('player_raid_matches'),0);
  assert.equal(await rows('raids'),0);
  const {opponent,refreshAt}=await api(a,'chart/opponent');
  assert.equal(opponent.id,b.id);assert(opponent.playing);
  assert.equal(opponent.avatarPreset,'nyx');assert.equal(opponent.avatar,null);
  assert.equal(opponent.playerLevel,playerLevelFromXp(500));assert.notEqual(opponent.playerLevel,opponent.tier);
  assert.equal(new Date(refreshAt).getUTCHours(),8);
  const scout=await api(a,chart+'/base');
  assert.equal(scout.mode,'chart');assert.equal(scout.cost,600);
  assert.deepEqual(scout.base,friendly.base);
  const launch={id:randomUUID(),chart:scout.chart,revision:1};
  for(const route of ['raid-start','raid'])await api(a,visit+'/'+route,launch,410);
  assert.equal((await api(a,chart+'/raid-start',launch,409)).code,'RIVAL_PLAYING');
  await idle(b);
  await api(a,chart+'/raid-start',{...launch,chart:undefined},412);
  assert.deepEqual(await snapshot(),before,'blocked or friendly launches must not touch the islands');
  const moved=await api(b,'island');
  moved.village.buildings[0].x+=2;
  await api(b,'save',{revision:moved.player.revision,village:moved.village},200,'PUT');
  await idle(b);
  await api(a,chart+'/raid-start',launch,412);
  assert.equal(await rows('raids'),0);
  const next=await api(a,chart+'/base');
  assert.equal(next.playing,false);
  await DB.prepare('UPDATE google_sessions SET play_seen_at=? WHERE player_id=?').bind(Date.now(),b.id).run();
  const preLaunch=await snapshot();
  assert.equal((await api(a,chart+'/raid-start',{...launch,chart:next.chart},409)).code,'RIVAL_PLAYING');
  assert.deepEqual(await snapshot(),preLaunch,'a defender returning after scout must not charge gold');
  assert.equal(await rows('raids'),0);
  await idle(b);
  const start=await api(a,chart+'/raid-start',{...launch,chart:next.chart});
  assert.equal(start.village.res.gold,6400);
  assert.equal(start.mission.scenery.pathStyles['21,49'],'cobble');
  assert.deepEqual((await api(a,'raids/activity')).entries,[]);
  const active=await api(a,'chart/opponent');
  assert.equal(active.opponent.pending.id,launch.id);
  assert(!('mission' in active.opponent.pending));
  assert.deepEqual((await api(a,chart+'/base')).pending.mission,start.mission);
  await api(a,chart+'/raid-start',{...launch,id:randomUUID(),revision:2,chart:next.chart},429);
  const wallet=await api(b,'island');
  wallet.village.res.gold=1800;wallet.village.buildings[0].x+=3;
  await api(b,'save',{revision:wallet.player.revision,village:wallet.village},200,'PUT');
  // An interrupted attack can resume after the player refits at home. The
  // recording keeps the paid squad and the new harbour crew stays untouched.
  const home=await api(a,'island');
  const newCrew={type:'gunner',count:1,paid:0};
  home.village.landingCraft[0].squad=newCrew;
  await api(a,'save',{revision:home.player.revision,village:home.village},200,'PUT');
  const payload={id:launch.id,orders:[{...deploy,extra:'not part of a command'}],won:false,revision:3};
  const {result}=await api(a,chart+'/raid',payload);
  assert.equal(result.won,true);
  assert.equal(result.loot.gold,270);
  assert.equal(result.bonusLoot.gold,41520,'the fixed reward is not reduced by storage');
  assert.equal(result.cargo.gold,28190);
  assert.equal((await api(a,'island')).village.archipelago.battleCargo.gold,28190);
  assert.equal((await api(a,'island')).village.res.gold,20000);
  assert.equal(next.loot.gold,42570);
  assert.deepEqual((await api(a,'island')).village.landingCraft[0].squad,newCrew);
  assert.equal(start.mission.squads[0].type,'infantry');
  const latest=await api(b,'island');
  assert.equal(latest.village.res.gold,1530);
  assert.equal(latest.village.buildings[0].x,wallet.village.buildings[0].x);
  const attack=(await api(a,'raids/activity')).entries[0],defense=(await api(b,'raids/activity')).entries[0];
  assert.equal(attack.id,defense.id);assert.equal(defense.id,latest.lastDefense);
  assert.equal((await api(b,'island/revision')).lastDefense,latest.lastDefense);
  assert.equal(defense.outcome,'lost');assert.equal(attack.cost,600);
  assert.equal(attack.bonusLoot.gold,result.bonusLoot.gold);
  assert(!('cost' in defense||'xp' in defense||'medals' in defense||'bonusLoot' in defense));
  const recording=await api(b,'raids/'+defense.id+'/replay');
  assert.deepEqual(recording.orders,[deploy]);
  assert.deepEqual(replayRaidOrders(recording.mission,recording.orders).summary,result.summary);
  assert.deepEqual(recording.mission,start.mission);
  const after=await snapshot();
  assert.deepEqual((await api(a,chart+'/raid',payload)).result,result);
  const rival=(await api(a,'chart/opponent')).opponent;
  assert.equal(rival,null);
  assert.equal((await api(a,visit+'/base?view=island')).cost,0);
  assert.deepEqual(await snapshot(),after);
  assert.equal(await rows('raids'),1);
  assert.equal(await rows('player_raid_matches'),1);
  const cached=await api(a,'island');
  delete cached.village.archipelago.battleCargo;
  await api(a,'save',{revision:cached.player.revision,village:cached.village},200,'PUT');
  const updated=await api(a,'island');
  assert.equal(updated.village.archipelago.battleCargo.gold,28190,'older cached clients cannot discard the hold');
  updated.village.archipelago.battleCargo={};
  await api(a,'save',{revision:updated.player.revision,village:updated.village},200,'PUT');
  assert.deepEqual((await api(a,'island')).village.archipelago.battleCargo,{});
});

test('matchmaking respects activity, HQ differences, Survival and unique rival assignments under contention',async t=>{
  const {api,player,idle,DB}=await world(t);
  const a=await player('RivalAlpha',8);
  assert.equal((await api(a,'chart/opponent')).opponent,null);
  const distant=await player('FarawayCove',12);
  const inactive=await player('QuietBay',8);
  const creative=await player('FreeBuild',8);
  await idle(inactive,8*day);
  await DB.prepare("UPDATE players SET active_island='creative' WHERE id=?").bind(creative.id).run();
  assert.equal((await api(a,'chart/opponent')).opponent,null);
  const b=await player('RivalBravo',8),c=await player('EmptyReef',9);
  await idle(c);
  const requests=await Promise.all([a,b,a,b,a,b].map(p=>api(p,'chart/opponent')));
  const first=requests[0].opponent,second=requests[1].opponent;
  assert(new Set([first.id,second.id]).has(c.id),'idle island is preferred');
  assert.notEqual(first.id,second.id);assert.notEqual(first.id,a.id);assert.notEqual(second.id,b.id);
  assert.deepEqual(requests.map(x=>x.opponent.id),[first.id,second.id,first.id,second.id,first.id,second.id]);
  const {results}=await DB.prepare('SELECT * FROM player_raid_matches').all();
  assert.equal(results.length,2);
  for(const row of results)assert(![inactive.id,distant.id,creative.id].includes(row.defender_id));
  await api(a,'chart/opponent/'+second.id+'/base',undefined,404);
  await api(a,'chart/opponent/'+a.id+'/base',undefined,404);
  await api(b,'chart/opponent/'+first.id+'/raid-start',{id:randomUUID(),revision:1,chart:'other'},404);
  assert.equal((await api(creative,'chart/opponent')).opponent,null);
});

test('different launch requests cannot charge twice, and a retreat only changes the defence notice',async t=>{
  const {api,player,idle,send,rows,DB}=await world(t);
  const a=await player('NorthWinds'),b=await player('SouthWinds');
  await idle(b);
  const {opponent}=await api(a,'chart/opponent');
  const path='chart/opponent/'+opponent.id;
  const chart=await api(a,path+'/base');
  const launches=[randomUUID(),randomUUID()].map(id=>({id,chart:chart.chart,revision:1}));
  const responses=await Promise.all(launches.map(body=>send(a,path+'/raid-start',body)));
  assert.equal(responses.filter(r=>r.status===200).length,1);
  assert(responses.some(r=>[412,429].includes(r.status)));
  const winner=responses.findIndex(r=>r.status===200),{id}=launches[winner];
  assert.equal(await rows('raids'),1);
  assert.equal((await api(a,'island')).village.res.gold,6400);
  const original=await api(b,'island');
  // A new daily round cannot hide an unfinished old-round crossing.
  await DB.prepare('UPDATE player_raid_matches SET round=round-1 WHERE attacker_id=?').bind(a.id).run();
  const pending=(await api(a,'chart/opponent')).opponent;
  assert.equal(pending.pending.id,id);
  assert.deepEqual((await api(a,path+'/base')).pending.mission,responses[winner].data.mission);
  const finish={id,revision:2,orders:[deploy,{tick:20,kind:'retreat'}],loot:{gold:1000000},won:true};
  const [one,two]=await Promise.all([api(a,path+'/raid',finish),api(a,path+'/raid',finish)]);
  assert.deepEqual(one.result,two.result);
  assert.equal(one.result.reason,'retreat');assert(!one.result.won);
  assert.deepEqual(one.result.loot,{});assert.equal(one.result.xp,0);assert.equal(one.result.medals,0);
  const after=await api(b,'island');
  assert.equal(after.player.revision,original.player.revision);assert.deepEqual(after.village,original.village);
  const report=(await api(b,'raids/activity')).entries;
  assert.equal(report.length,1);assert.equal(report[0].outcome,'defended');
  assert.equal(after.lastDefense,report[0].id);
  assert.equal((await api(a,'island')).village.res.gold,6400);
});

test('expired receipts cannot be resumed, paid twice or submitted later',async t=>{
  const {api,player,idle,DB}=await world(t);
  const a=await player('SaltBeach'),b=await player('TurtleBay');
  await idle(b);
  await api(a,'chart/opponent');
  const path='chart/opponent/'+b.id,scout=await api(a,path+'/base');
  const body={id:randomUUID(),revision:1,chart:scout.chart};
  await api(a,path+'/raid-start',body);
  await DB.prepare('UPDATE raids SET created_at = created_at-? WHERE request_id=?').bind(31*60000,body.id).run();
  assert(!(await api(a,'chart/opponent')).opponent.pending);
  await api(a,path+'/raid-start',body,412);
  await api(a,path+'/raid',{...body,revision:2,orders:[deploy]},412);
  assert.equal((await api(a,'island')).village.res.gold,6400);
  assert.equal((await api(b,'island')).village.res.gold,7000);
});

test('paid departure refreshes construction appearance without invalidating the earlier scout',async t=>{
  const {DB,api,player,idle}=await world(t);
  const a=await player('UpgradeBlue'),b=await player('UpgradeRed');
  const row=await DB.prepare('SELECT village FROM players WHERE id=?').bind(b.id).first();
  const save=JSON.parse(row.village);
  const now=Date.now();
  save.buildings.push({id:'tower-test',type:'tower',x:30,y:38,l:1,upgradeTo:2,
    buildEndsAt:now+45_000,jobDuration:90_000});
  await DB.prepare('UPDATE players SET village=? WHERE id=?').bind(JSON.stringify(save),b.id).run();
  await idle(b);
  await api(a,'chart/opponent');
  const path='chart/opponent/'+b.id,scout=await api(a,path+'/base');
  const before=scout.base.buildings.find(x=>x.type==='tower').upgrade;
  assert(before.progress>=.5&&before.progress<.8);
  await new Promise(resolve=>setTimeout(resolve,25));
  const departure=await api(a,path+'/raid-start',{id:randomUUID(),revision:1,chart:scout.chart});
  const tower=departure.mission.buildings.find(x=>x.type==='tower');
  assert.equal(tower.l,1);
  assert.equal(tower.defense,undefined);
  assert(tower.upgrade.progress>before.progress);
});

test('retreat permits retry, but a win removes the rival until a captured camp is taken over',async t=>{
  const {api,player,idle,rows,DB}=await world(t);
  const a=await player('RepeatHarbor'),b=await player('RepeatTarget');
  await idle(b);
  const initial=(await api(a,'chart/opponent')).opponent;
  assert.equal(initial.id,b.id);
  const path='chart/opponent/'+b.id;
  let wonId;
  for(let attempt=0;attempt<3;attempt++){
    const chart=await api(a,path+'/base');
    assert(!chart.pending&&!chart.busy&&!chart.playing);
    const before=await api(a,'island');
    const id=randomUUID(), launch={id,chart:chart.chart,revision:before.player.revision};
    if(attempt===1){
      await DB.prepare('UPDATE google_sessions SET play_seen_at=? WHERE player_id=?').bind(Date.now(),b.id).run();
      assert.equal((await api(a,path+'/raid-start',launch,409)).code,'RIVAL_PLAYING');
      assert.equal((await api(a,'island')).village.res.gold,before.village.res.gold);
      await idle(b);
    }
    const start=await api(a,path+'/raid-start',launch);
    assert.equal(start.village.res.gold,before.village.res.gold-chart.cost);
    // The defender reconnects after the paid departure but before the first order.
    await DB.prepare('UPDATE google_sessions SET play_seen_at=? WHERE player_id=?').bind(Date.now(),b.id).run();
    const waiting=(await api(a,path+'/base')).pending;
    assert.equal(waiting.id,id);
    assert.deepEqual(waiting.mission,start.mission);
    const duplicate=await api(a,path+'/raid-start',launch);
    assert.deepEqual(duplicate.mission,start.mission);
    assert.equal(duplicate.village.res.gold,start.village.res.gold);
    const orders=attempt===2?[deploy]:[deploy,{tick:20,kind:'retreat'}];
    const finish={id,revision:start.player.revision,orders};
    const end=await api(a,path+'/raid',finish);
    assert.equal(end.result.won,attempt===2);
    assert.deepEqual((await api(a,path+'/raid',finish)).result,end.result);
    if(end.result.won){
      wonId=id;
      const hidden=await api(a,'chart/opponent');
      assert.equal(hidden.opponent,null);
      assert(hidden.returning&&hidden.refreshAt>Date.now());
      assert(hidden.refreshAt-Date.now()>=day-5000&&hidden.refreshAt-Date.now()<day*2);
      await api(a,path+'/base',undefined,404);
      break;
    }
    assert.equal((await api(a,'chart/opponent')).opponent.id,b.id);
    const newChart=await api(a,path+'/base');
    assert(newChart.playing&&!newChart.pending);
    const fresh={id:randomUUID(),chart:newChart.chart,revision:end.player.revision};
    assert.equal((await api(a,path+'/raid-start',fresh,409)).code,'RIVAL_PLAYING');
    assert.equal((await api(a,'island')).village.res.gold,end.village.res.gold);
    await idle(b);
  }
  assert.equal(await rows('raids'),3);
  assert.equal(await rows('player_raid_matches'),1);
  await idle(b);
  // Age the win and previous assignment in the disposable database, not production.
  await DB.prepare("UPDATE raids SET created_at=?,result=json_set(result,'$.rivalReturnsAt',CAST(? AS INTEGER)) WHERE request_id=?").bind(Date.now()-day*2,Date.now()-5000,wonId).run();
  await DB.prepare('UPDATE player_raid_matches SET round=round-2 WHERE attacker_id=?').bind(a.id).run();
  assert.equal((await api(a,'chart/opponent')).opponent,null,'must have a captured camp');
  const before=await api(a,'island');
  before.village.archipelago??={};
  before.village.archipelago.defeated=['breaker'];
  before.village.archipelago.camps={breaker:{owned:true,tier:2}};
  const saved=await api(a,'save',{revision:before.player.revision,village:before.village},200,'PUT');
  const returned=(await api(a,'chart/opponent')).opponent;
  assert.equal(returned.id,b.id);
  assert.equal(returned.slotId,'breaker');
  const chart=await api(a,path+'/base');
  assert.equal(chart.slotId,'breaker');
  const launched=await api(a,path+'/raid-start',{id:randomUUID(),revision:saved.player.revision,chart:chart.chart});
  assert(launched.mission);
  assert.equal((await api(a,'chart/opponent')).opponent.slotId,'breaker','pending raid retains the captured slot');
});

test('stored walls persist on the server and cached clients cannot accidentally undo the storage',async t=>{
  const {api,player}=await world(t);
  const a=await player('WallKeeper');
  const before=await api(a,'island');
  before.village.wallStorageVersion=1;
  before.village.buildings.push({id:'b900',type:'wall',x:14,y:20,l:3,stored:true});
  await api(a,'save',{revision:before.player.revision,village:before.village},200,'PUT');
  const stored=await api(a,'island');
  assert.deepEqual(stored.village.buildings.find(b=>b.id==='b900'),{id:'b900',type:'wall',x:14,y:20,l:3,stored:true});
  const stale=structuredClone(stored.village);
  delete stale.wallStorageVersion;
  stale.buildings=stale.buildings.filter(b=>b.id!=='b900');
  assert.equal((await api(a,'save',{revision:stored.player.revision,village:stale},409,'PUT')).code,'WALL_STORAGE_RELOAD');
  const refreshed=await api(a,'island');
  assert(refreshed.village.buildings.find(b=>b.id==='b900').stored);
  delete refreshed.village.buildings.find(b=>b.id==='b900').stored;
  await api(a,'save',{revision:refreshed.player.revision,village:refreshed.village},200,'PUT');
  const placed=(await api(a,'island')).village.buildings.find(b=>b.id==='b900');
  assert.equal(placed.l,3);
  assert(!placed.stored);
});

test('closing an empty paid crossing clears it with no second fee or defence alert',async t=>{
  const {api,player,idle}=await world(t);
  const a=await player('EndCrossing'),b=await player('StillDefending');
  await idle(b);
  assert.equal((await api(a,'chart/opponent')).opponent.id,b.id);
  const path='chart/opponent/'+b.id;
  const before=await api(a,'island'),preview=await api(a,path+'/base'),id=randomUUID();
  const departure=await api(a,path+'/raid-start',{id,revision:before.player.revision,chart:preview.chart});
  const payload={id,revision:departure.player.revision,abandon:true};
  const first=await api(a,path+'/raid',payload),again=await api(a,path+'/raid',payload);
  assert.deepEqual(first.result,again.result);
  assert.equal(first.result.reason,'retreat');
  assert.equal(first.village.res.gold,before.village.res.gold-preview.cost);
  assert.equal((await api(a,'chart/opponent')).opponent.pending,undefined);
  assert.deepEqual((await api(b,'raids/activity')).entries,[]);
  assert.equal((await api(a,path+'/raid-start',{...payload,chart:preview.chart},409)).error,'This raid has already finished.');
});
