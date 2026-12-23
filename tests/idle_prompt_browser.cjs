const {fork}=require('node:child_process');
const {once}=require('node:events');
const path=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');

test('idle countdown expires despite polling and Continue restores play without a reload', {timeout:60000},async t=>{
  const lab=fork(path.resolve(__dirname,'multiplayer-lab.mjs'),[],{silent:true,windowsHide:true});
  lab.stderr.pipe(process.stderr);
  t.after(()=>{if(lab.connected)lab.disconnect();});
  const [{ports}]=await Promise.race([once(lab,'message'),once(lab,'exit').then(()=>{throw Error('Lab startup failed');})]);
  const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,reducedMotion:'reduce'});
  const origin='http://127.0.0.1:'+ports[0];
  const activity=[],errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route(url=>url.hostname!=='127.0.0.1',route=>route.abort());
  // Compress the initial countdown in the browser, without changing the worker.
  const deadline=Date.now()+6500;
  await page.route(url=>/^\/api\/island(?:\/revision)?$/.test(url.pathname),async route=>{
    const isRevision=new URL(route.request().url()).pathname.endsWith('/revision');
    const active=route.request().headers()['x-play-activity']==='1';
    if(isRevision)activity.push(active);
    const response=await route.fetch();
    if(active)await route.fulfill({response});
    else await route.fulfill({response,headers:{...response.headers(),'x-raid-protection-ms':String(Math.max(0,deadline-Date.now()))}});
  });
  await page.goto(origin);
  const dialog=page.getByRole('dialog',{name:'Still playing?'});
  await dialog.waitFor({state:'visible',timeout:20000});
  await page.keyboard.press('Escape');
  assert(await dialog.isVisible());
  await dialog.getByText(/Raid protection has ended/).waitFor({timeout:12000});
  assert(activity.some(x=>!x));
  assert(!activity.includes(true));
  await dialog.getByRole('button',{name:'Keep playing'}).tap();
  await dialog.waitFor({state:'hidden'});
  assert(activity.includes(true));
  assert.equal(await page.locator('#loading').isVisible(),false);
  assert.deepEqual(errors,[]);
});
