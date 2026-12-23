const assert=require('node:assert/strict');
const path=require('node:path');
const test=require('node:test');
const {loadGame}=require('./local_game_harness.cjs');
const game=path.resolve(__dirname,'../dist/frontier-gameplay-v11.html');

test('every live battle gets thirty seconds to attack before returning, apart from replays',()=>{
  const g=loadGame(game,{width:844,height:390,dpr:1});
  g.warm(320);
  let clock=10_000;
  g.context.performance={now:()=>clock};
  g.run(`window.returned=0;window.launches=0;
    window.timerMission=createRaidMission([{type:'hq',x:4.5,y:2,l:1}], [{berth:1,type:'infantry',count:5,craftLevel:1}],{charted:true,rally:true});`);
  for(const [kind,practice] of [['ai',false],['resource',false],['rival',false],['home','home'],['friend','friend']]){
    g.run(`BattleView.open({id:'timer',kind:${JSON.stringify(kind)},name:'Timer test',tier:1},timerMission,{
      cost:0,practice:${JSON.stringify(practice)}, start(){launches++},finish:result=>result,back(){returned++}
    });`);
    assert(g.run('BattleView.opened()'));
    assert.equal(g.ids.get('battleClockLabel').textContent,'Attack within');
    assert.equal(g.ids.get('battleTime').textContent,'0:30');
    clock+=29_500;g.frame(clock);
    assert(g.run('BattleView.opened()'));
    assert.equal(g.ids.get('battleTime').textContent,'0:01');
    clock+=500;g.frame(clock);
    assert(!g.run('BattleView.opened()'));
  }
  assert.equal(g.run('returned'),5);
  assert.equal(g.run('launches'),0);
  g.run("BattleView.open({id:'timer',kind:'ai',name:'Timer replay',tier:1},timerMission,{cost:0,recordedOrders:[{kind:'deploy',tick:0,lane:0,berth:1}],back(){returned++}})");
  assert(g.ids.get('battleClock').hidden);
  clock+=31_000;g.frame(clock);
  assert(g.run('BattleView.opened()'));
  assert.equal(g.run('returned'),5);
});
