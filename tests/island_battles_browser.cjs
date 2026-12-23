// Opt-in real browser coverage. Both accounts and all API calls stay on a disposable local D1 instance.
const {fork}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');
const playwright=require('playwright-core');
const engine=process.env.RR_BROWSER||'chromium';
const paidOnly=process.env.RR_PAID_ONLY==='1';

test(engine+(paidOnly?' paid rival raid across defender login':' touch controls, free practice, paid reconnect and defender replay'),{timeout:240000},async t=>{
  const lab=fork(path.resolve(__dirname,'multiplayer-lab.mjs'),['--fortified'],{silent:true,windowsHide:true});
  lab.stderr.pipe(process.stderr);
  t.after(()=>{if(lab.connected)lab.disconnect();});
  const [{ports}]=await Promise.race([once(lab,'message'),once(lab,'exit').then(()=>{throw Error('Lab startup failed');})]);
  const browser=await playwright[engine].launch({
    headless:true,
    // Firefox fullscreen changes the inner viewport to the host desktop size.
    ...(engine==='firefox'?{firefoxUserPrefs:{'full-screen-api.enabled':false}}:{})
  });
  t.after(async()=>{
    try{if(!t.passed&&page&&!page.isClosed())await shot('failure');}
    finally{await browser.close();}
  });
  const errors=[],charges=[],results=[];let receipt;
  let page;
  const locator=s=>page.locator(s).first();
  const tap=s=>locator(s).tap({timeout:15000});
  const see=s=>locator(s).waitFor({state:'visible',timeout:15000});
  const finished=()=>locator('.battle-report button.primary').waitFor({timeout:70000});
  const shot=async name=>{
    if(process.env.RR_TEST_SHOTS)await page.screenshot({path:path.join(process.env.RR_TEST_SHOTS,engine+'-'+name+'.png')});
  };
  const read=async()=> (await (await fetch('http://127.0.0.1:'+ports[0]+'/lab/state')).json()).players;
  const balances=async()=> (await read()).map(({revision,...data})=>data);
  const fast=async()=>{await tap('#battleSpeed');await tap('#battleSpeed');};
  async function home(keepDialog=false){
    await locator('#loading').waitFor({state:'hidden',timeout:40000});
    await see('#overviewButton');
    await page.waitForTimeout(600);
    if(!keepDialog){
      if(await locator('#close').isVisible())await tap('#close');
      await page.waitForFunction(()=>!document.querySelector('#hudRoot').inert);
    }
  }
  async function open(index){
    const p=page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,reducedMotion:'reduce'});
    p.on('pageerror',e=>errors.push(e.message));
    await p.route(url=>url.hostname!=='127.0.0.1',route=>route.abort());
    p.on('request',request=>{
      const url=new URL(request.url());
      if(url.pathname.endsWith('/raid-start'))charges.push(request.postDataJSON().id);
      if(url.pathname.endsWith('/raid'))results.push(request.postDataJSON().id);
    });
    await p.goto('http://127.0.0.1:'+ports[index]+'/');
    await home();
  }
  async function deploy(corners=false){
    // Exercise both ends of each straight edge and closely spaced rally flags.
    const spots=corners?[[278,143],[316,123],[543,277],[583,258]]:[[385,186],[397,192],[411,193],[421,200]];
    const [first,...rest]=spots;
    await page.touchscreen.tap(...first);await see('#battleSpeed');
    for(const [x,y] of rest)await page.touchscreen.tap(x,y);
    assert.equal(await page.locator('#battleCraft .deployed').count(),4);
  }
  // At rest the only green health bar is the HQ. Measure the actual pixels
  // in the battle layer, including its outline, across two camera positions.
  async function checkHealthZoom(){
    const canvas=locator('#battleCanvas');
    const size=()=>canvas.evaluate(canvas=>{
      const {width:w,height:h}=canvas;
      const {data}=canvas.getContext('2d').getImageData(0,0,w,h);
      let left=w,right=0,top=h,bottom=0;
      for(let i=0;i<data.length;i+=4){
        if(data[i]!==130||data[i+1]!==227||data[i+2]!==111||data[i+3]!==255)continue;
        const x=i/4%w,y=Math.floor(i/4/w);
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      }
      const center=Math.floor((left+right)/2);
      const dark=y=>{
        const k=4*(y*w+center);
        return data[k+3]>180&&data[k]<58&&data[k+1]<70&&data[k+2]<85;
      };
      let edge=0;
      while(dark(top-edge-1)&&dark(bottom+edge+1))edge++;
      return {width:right-left+1,height:bottom-top+1,edge};
    });
    await page.waitForFunction(()=>document.getElementById('battleCanvas').width>400);
    const first=await size();
    assert(first.width>=30&&first.height>0&&first.height<=3,JSON.stringify(first));
    assert.equal(first.edge,1);
    await page.mouse.move(514,102);
    await page.mouse.wheel(0,-1050);
    let close=first;
    for(let i=0;i<30&&close.width===first.width;i++){
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
      close=await size();
    }
    assert.equal(close.edge,1);
    assert(close.width>first.width&&close.width<=75,JSON.stringify({first,close}));
    assert(close.height>=first.height&&close.height<=3,JSON.stringify(close));
  }
  async function review(){
    await tap('.battle-report button:text-is("Defences")');
    assert.equal(await page.locator('.defense-line').count(),3);
    assert.match(await locator('.defense-review').innerText(),/Watchtower/);
    await tap('.defense-line:nth-child(3)');
    assert.equal(await locator('.defense-line:nth-child(3)').getAttribute('aria-pressed'),'true');
    await shot('defence-report');
    await tap('.battle-report button.primary');
    await see('.battle-summary');
  }
  await open(0);
  const before=await balances();
  if(!paidOnly){
  await tap('#villageHome');await tap('[data-ui-action="testDefences"]');
  await see('.practice-fleet');await shot('home-practice');
  await tap('[data-practice-berth="1"]');await tap('[data-practice-type="gunner"]');
  await tap('#dialogFooter [data-modal-index="1"]');
  assert.equal(await page.locator('.practice-fleet strong:text-is("Minigunner")').count(),4);
  await tap('[data-practice-berth="2"]');await tap('[data-practice-type="infantry"]');
  await tap('#dialogFooter [data-modal-index="1"]');await tap('#dialogFooter .primary');
  await see('#battleCanvas');
  assert(await locator('#battleFee').isHidden());
  await shot('landing-area');
  const clock=await locator('#battleClock').boundingBox(),prompt=await locator('#battleHint').boundingBox();
  assert(prompt.y>=clock.y+clock.height&&prompt.y<clock.y+clock.height+20,'keep the beach prompt beneath the clock');
  // Cross both shared tile edges in clear sand at this viewport size.
  const stripes=await locator('#battleCanvas').evaluate(canvas=>{
    const ctx=canvas.getContext('2d');
    return [[368,175,7,1],[517,238,1,7]].map(rect=>{
      const reds=ctx.getImageData(...rect).data.filter((_,i)=>i%4===0);
      return Math.max(...reds)-Math.min(...reds);
    });
  });
  assert(stripes.every(variation=>variation<=3),'terrain seam in the landing area '+stripes);
  await page.touchscreen.tap(245,142);
  assert(await locator('#battleSpeed').isHidden(),'sea beyond the west end must not deploy troops');
  await page.touchscreen.tap(514,102);
  await see('#battleBuildingLabel span:last-child:not(:empty)');
  assert.match(await locator('#battleBuildingLabel').textContent(),/Headquarters.*HP/);
  assert(await locator('#battleHint').isHidden());
  await deploy(true);await tap('#battlePause');
  const time=await locator('#battleTime').textContent();
  await page.waitForTimeout(1200);assert.equal(await locator('#battleTime').textContent(),time);
  await tap('#battlePause');await fast();await finished();
  await review();
  await tap('.battle-report button:text-is("Change squads")');await see('.practice-fleet');
  await tap('#dialogFooter [data-modal-index="0"]');await tap('#close');
  assert.deepEqual(await balances(),before);

  await tap('#friendsButton');await tap('[data-friend-action^="profile-"]');
  await tap('[data-friend-action="practice"]');await see('.practice-fleet');
  assert.match(await locator('.practice-brief').textContent(),/Red Bluff.*Free practice/);
  await tap('[data-practice-berth="1"]');await tap('[data-practice-type="gunner"]');
  await tap('#dialogFooter .primary');
  assert.equal(await page.locator('.practice-fleet strong:text-is("Minigunner")').count(),1);
  await shot('friendly-fleet');await tap('#dialogFooter .primary');
  await see('#battleCanvas');await deploy();await fast();
  await page.waitForFunction(()=>document.querySelectorAll('#battleCraft .deployed').length===4&&
    !document.getElementById('battleHint').textContent,undefined,{timeout:10000});
  await shot('friendly-landing');await finished();
  assert.match(await locator('.battle-report').textContent(),/Friendly victory/);
  const summary=await locator('.battle-summary').textContent();
  await tap('.battle-report button:text-is("Replay")');
  await see('#battleReplayPlay');await locator('#battleReplayRate').selectOption('3');await finished();
  assert.equal(await locator('.battle-summary').textContent(),summary);
  await tap('.battle-report button:text-is("Try again")');
  await see('#battleCanvas');await tap('#battleRetreat');await tap('#scoutFriendsBack');
  await see('#close');await tap('#close');
  assert.deepEqual(await balances(),before);
  assert.deepEqual(charges,[]);assert.deepEqual(results,[]);
  }

  // Simulate a lost response after the server commits each phase.
  for(const action of ['raid-start','raid']){
    let first=true;
    await page.route('**/api/chart/opponent/*/'+action,async route=>{
      const response=await route.fetch();
      if(first){first=false;await route.abort('failed');}
      else{
        if(action==='raid')receipt=(await response.json()).result;
        await route.fulfill({response});
      }
    });
  }
  await tap('#overviewButton');
  if(paidOnly)await tap('[data-kind="rival"]');
  else {
  await tap('[data-kind="home"]');
  await tap('[data-chart-action="testHome"]');await see('.practice-fleet');
  await tap('#dialogFooter .primary');await see('#battleCanvas');
  await checkHealthZoom();await tap('#battleRetreat');
  await see('[data-chart-action="locateRival"]');await shot('home-island');
  assert.deepEqual(await balances(),before);assert.equal(charges.length,0);
  await tap('[data-chart-action="locateRival"]');
  }
  const attack='[data-chart-action="launchRival"]';
  await see(attack);
  const rivalPin=locator('[data-kind="rival"]');
  const portrait=rivalPin.locator('img.player-avatar');
  await portrait.evaluate(img=>img.decode());
  assert.notEqual(await portrait.getAttribute('src'),await locator('[data-kind="home"] img.player-avatar').getAttribute('src'));
  assert.equal(await rivalPin.locator('.chart-pin-name').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
  assert.equal(await rivalPin.locator('.chart-pin-name').textContent(),'@RedBluffLab');
  await shot('map-card');
  assert.equal(await locator('.chart-raid-grid .chart-reward-title').textContent(),'Reward');
  assert.match(await locator(attack).textContent(),/600/);
  await tap('[data-chart-action="scoutRival"]');await see('[data-chart-action="attackPlayer"]');
  assert.equal(await locator('#scoutRewards > strong').textContent(),'Reward');
  await locator('#chartCanvas').press(']');
  await see('#scoutStats');assert.match(await locator('#scoutStats').textContent(),/HP/);
  await tap('#chartBack');await tap(attack);
  await see('#battleCanvas');
  const battlePortrait=locator('#battleSiteLevel img.player-avatar');
  await battlePortrait.evaluate(img=>img.decode());
  assert.equal(await battlePortrait.getAttribute('src'),await portrait.getAttribute('src'));
  assert.match(await locator('#battleSiteLevel').getAttribute('title'),/^Player level /);
  assert.equal(charges.length,2,'Attack pays before any order; the two requests retry the same departure');
  assert.equal(new Set(charges).size,1);
  assert.equal(await locator('#battleCraft .deployed').count(),0);
  assert.deepEqual(results,[]);
  assert.equal((await read())[0].balances.gold,0);
  const attackerPage=page;
  await open(1);
  const defenderPage=page;
  await defenderPage.waitForFunction(async()=> (await (await fetch('/lab/presence')).json()).presence[1]);
  page=attackerPage;await page.bringToFront();
  assert.match(await locator('#battleClockLabel').textContent(),/Attack within/);
  await deploy();
  await page.waitForFunction(()=>Object.keys(localStorage).some(k=>
    k.startsWith('rival-raiders-raid-')&&JSON.parse(localStorage[k]).tick>0));
  assert.equal(await locator('#battleClockLabel').textContent(),'Time left');
  assert.equal(charges.length,2,'the active raid continues on the same receipt');
  assert.equal((await read())[0].balances.gold,0);
  await fast();await finished();await shot('paid-result');
  const paidReport=await locator('.battle-report').textContent();
  assert.match(paidReport,/Victory/);
  assert.match(paidReport,/Rewards/);
  assert.match(paidReport,/Casualties/);
  assert.doesNotMatch(paidReport,/HQ health|Defences left|Battle time|paid at launch|Sent to cargo ship/);
  assert.equal(await page.locator('.battle-report .battle-summary,.battle-report header > p').count(),0);
  assert.equal(charges.length,2);assert.equal(results.length,2);
  assert.equal(new Set([...charges,...results]).size,1,'all retries used the same receipt');
  const after=await balances();
  assert(receipt?.won);
  assert.equal(after[1].balances.gold,9400);
  assert.equal(after[0].balances.gold,(receipt.loot.gold||0)+(receipt.bonusLoot?.gold||0)-(receipt.cargo?.gold||0));
  assert.equal(after[0].xp,before[0].xp+50);assert.equal(after[0].medals,before[0].medals+2);
  for(const k of ['wood','stone','iron']){
    assert(after[0].balances[k]>before[0].balances[k]);
    const stolen=before[1].balances[k]-after[1].balances[k];
    assert(stolen>0);
    assert.equal(after[0].balances[k]-before[0].balances[k],stolen+(receipt.bonusLoot?.[k]||0)-(receipt.cargo?.[k]||0));
  }
  await tap('.battle-report button.primary');
  await page.locator('[data-kind="rival"]').waitFor({state:'detached'});
  const radar=await page.evaluate(async()=>(await CloudVillage.api('chart/opponent')).opponent);
  assert.equal(radar,null,'the defeated rival stays off the radar after returning to map');
  await tap('#chartActivityButton');await see('[data-activity-replay]');
  assert.match(await locator('.activity-entry').textContent(),/Raid won/);
  await page.close();
  page=defenderPage;
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>{
    window.raidGoldFrames=[];
    let previous=null;
    new MutationObserver(()=>{
      const value=document.querySelector('#gold')?.textContent;
      if(value!==undefined&&value!==previous){previous=value;window.raidGoldFrames.push(value);}
    }).observe(document,{childList:true,characterData:true,subtree:true});
  });
  await page.reload();await home(true);
  await see('.raid-arrival-panel');
  assert.match(await locator('#paneltitle').textContent(),/raided while you were away/);
  assert.match(await locator('.raid-arrival-losses').textContent(),/Gold.*600/);
  assert.equal((await read())[1].balances.gold,9400,'the pop-up never debits the save twice');
  await page.waitForFunction(()=>{
    const parse=s=>{
      const raw=s.replace(/,/g,'').trim(),scale={K:1e3,M:1e6}[raw.at(-1)];
      return Math.round(scale?Number(raw.slice(0,-1))*scale:Number(raw));
    };
    return window.raidGoldFrames.some(n=>parse(n)>=10000)&&
      window.raidGoldFrames.some(n=>parse(n)>9400&&parse(n)<10000)&&parse(document.querySelector('#gold').textContent)===9400;
  },undefined,{timeout:5000}).catch(async error=>{
    throw new Error('Gold animation: '+JSON.stringify(await page.evaluate(()=>({
      frames:window.raidGoldFrames,final:document.querySelector('#gold').textContent,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches
    }))),{cause:error});
  });
  await tap('#dialogFooter .primary');
  await page.reload();await home();
  assert.equal(await page.locator('.raid-arrival-panel:visible').count(),0,'the same notice does not repeat');
  assert(await locator('#overviewButton[data-defense]').isVisible());
  await tap('#overviewButton');await tap('#chartActivityButton');
  await see('[data-activity-replay]');await shot('defender-log');
  assert.match(await locator('.activity-entry').textContent(),/Home base raided/);
  assert.doesNotMatch(await locator('.activity-entry').textContent(),/Lost 600 gold|HQ|troops|fee| XP/);
  assert.equal(await locator('#chartActivityButton').getAttribute('data-defense'),null);
  await tap('[data-activity-replay]');await see('#battleReplayPlay');await locator('#battleReplayRate').selectOption('3');await finished();
  assert.match(await locator('.battle-report').textContent(),/Home base raided/);
  await review();
  assert.deepEqual(await balances(),after);
  assert.deepEqual(errors,[]);
});
