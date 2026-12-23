const {fork}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

test('replay dock is readable and interactive across desktop and mobile', {timeout:60000},async t=>{
  const lab=fork(path.resolve(__dirname,'multiplayer-lab.mjs'),[],{silent:true,windowsHide:true});
  lab.stderr.pipe(process.stderr);
  t.after(()=>{if(lab.connected)lab.disconnect();});
  const [{ports}]=await Promise.race([once(lab,'message'),once(lab,'exit').then(()=>{throw Error('Lab startup failed');})]);
  const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
  t.after(()=>browser.close());
  for(const viewport of [{width:1440,height:900},{width:844,height:390},{width:390,height:740}]){
    const page=await browser.newPage({viewport,reducedMotion:'reduce',hasTouch:viewport.width<900});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(url=>url.hostname!=='127.0.0.1',route=>route.abort());
    await page.goto('http://127.0.0.1:'+ports[0]+'/');
    await page.locator('#loading').waitFor({state:'hidden',timeout:40000});
    assert(await page.evaluate(()=>{
      UI.closeModal();
      const site=chartSites.get('breaker'),mission=createRaidMission([{type:'hq',x:3,y:2,l:9}],
        [{type:'infantry',count:5,berth:1,craftLevel:1}],{charted:true,rally:true,straightBeach:true,gunboat:{hq:9,level:5,abilityLevels:{}}});
      const orders=[{tick:0,kind:'deploy',lane:1,berth:1},{tick:15,kind:'support',ability:'flare',x:60,y:60},{tick:110,kind:'retreat'}];
      return BattleView.replay(site,mission,orders,{defending:true});
    }));
    const dock=page.locator('#battleReplayBar');
    await dock.waitFor({state:'visible',timeout:12000});
    const play=dock.locator('#battleReplayPlay'),seek=dock.locator('#battleReplaySeek');
    assert.equal(await dock.locator('.battle-replay-marks i').count(),1);
    await play.click();
    assert.equal(await play.getAttribute('data-replay-mode'),'play');
    const back=await page.locator('#battleRetreat').boundingBox();
    const {x,y,width,height}=await dock.boundingBox();
    assert(x>=-1&&x+width<=viewport.width+1&&y>=0&&y+height<=viewport.height+1);
    const rotated=height>width&&viewport.height>viewport.width;
    assert((rotated?height:width)<=658&&(rotated?width:height)<108,JSON.stringify({viewport,width,height}));
    if(!rotated)assert(back.x+back.width>viewport.width*.90);
    const sliderBox=await seek.boundingBox(),playBox=await play.boundingBox();
    assert((rotated?sliderBox.height:sliderBox.width)>=56);
    assert((rotated?playBox.width:playBox.height)>=43);
    if(process.env.RR_REPLAY_SHOTS)await page.screenshot({path:path.join(process.env.RR_REPLAY_SHOTS,'rr-replay-'+viewport.width+'.png')});
    await dock.locator('#battleReplayForward').click();
    assert(Number(await seek.inputValue())>=50);
    await dock.locator('#battleReplayBack').click();
    assert(Number(await seek.inputValue())<50);
    await seek.focus();
    await seek.press('End');
    await page.locator('.battle-report').waitFor();
    assert.equal(await play.getAttribute('data-replay-mode'),'restart');
    await dock.locator('#battleReplayRate').selectOption('2');
    assert.equal(await dock.locator('#battleReplayRate').inputValue(),'2');
    await play.click();
    assert.equal(await play.getAttribute('data-replay-mode'),'pause');
    assert(Number(await seek.inputValue())<20);
    assert.deepEqual(errors,[]);
    await page.close();
  }
});
