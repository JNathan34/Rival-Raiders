const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');

test('packaged treasure markers keep a large tap target at every zoom',async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
  try{
    const page=await browser.newPage({viewport:{width:390,height:540},hasTouch:true});
    await page.route(/^https?:/,route=>route.abort());
    await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
    await page.evaluate(()=>{
      const box=document.createElement('section');box.id='chest-proof';
      box.style.cssText='position:fixed;inset:0;z-index:10000;background:#26728a;display:grid;grid-template-columns:repeat(3,1fr);place-items:center;--map-px:1px;--tap:44px';
      box.innerHTML=[.65,1,2].map(scale=>'<div style="position:relative;width:65px;height:56px;background:#a39e73;border-radius:50%;box-shadow:inset 0 0 0 3px #80a1a0"><button class="chart-pin chart-chest" style="position:absolute;left:32px;top:28px;--marker-scale:'+scale+'">'+icon('chartTreasure',40)+'</button></div>').join('');
      document.body.append(box);
      box.firstElementChild.querySelector('button').onclick=()=>box.dataset.tapped='true';
    });
    const proof=page.locator('#chest-proof');
    const result=await proof.locator('button').evaluateAll(buttons=>buttons.map(button=>[
      button.offsetWidth,button.offsetHeight,button.querySelector('svg').getBoundingClientRect().width
    ]));
    assert.deepEqual(result,[[52,52,24],[52,52,28],[52,52,37]]);
    const first=await proof.locator('button').first().boundingBox();
    await page.touchscreen.tap(first.x+6,first.y+26);
    assert.equal(await proof.getAttribute('data-tapped'),'true');
    if(process.env.RR_CHEST_SHOT)await proof.screenshot({path:process.env.RR_CHEST_SHOT});
  }finally{await browser.close();}
});
