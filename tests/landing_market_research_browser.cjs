const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
test('mobile Landing Craft order uses the HQ lane, clears the reward dock and keeps both actions visible',async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
 try{
  for(const viewport of [{width:667,height:300},{width:740,height:360},{width:866,height:400}]){
   const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
   await page.route(/^https?:/,r=>r.abort());
   await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
   const result=await page.evaluate(()=>{
    const q=s=>document.querySelector(s),rect=s=>q(s).getBoundingClientRect();
    Object.assign(state.res,{gold:1000,wood:120000,stone:20000,gems:136,wheat:3830});
    UI.updateHUD();
    const hq=state.buildings.find(b=>b.type==='hq');
    UI.showBuilding(hq,'upgrade');
    const reference=rect('#dialogPanel');
    UI.closeModal();
    UI.showCatalog('army');
    q('[data-build=landingCraft]').click();
    const craft=rect('#dialogPanel'),body=rect('#panelbody');
    const buttons=[rect('[data-ui-action=buildCraft]'),rect('[data-ui-action=instantCraft]')];
    return {top:craft.top-reference.top,width:craft.width-reference.width,rewardGap:rect('#dailyRewardButton').top-craft.bottom,visible:buttons.every(b=>b.bottom<=body.bottom+1&&b.height>=43.5)};
   });
   assert(Math.abs(result.top)<1);assert(Math.abs(result.width)<1);
   assert(result.rewardGap>0);assert(result.visible);
   await page.close();
  }
 }finally{await browser.close();}
});
test('Marketplace shortage greys the Trade button without shifting it or hiding the accessible reason',async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
  await page.route(/^https?:/,r=>r.abort());
  await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
  const result=await page.evaluate(()=>{
    const hq=state.buildings.find(b=>b.type==='hq');
    state.buildings.push({type:'market',id:'b990',l:1,x:hq.x+4,y:hq.y,r:0});
    hq.l=state.level=25;
    let offers;
    for(let n=0;n<20;n++){
      state.marketplace={...marketplaceBoard(),day:dailyQuestDay(Date.now())+n,seen:true};
      offers=marketplaceOffers(state.marketplace);
      if(offers[0]?.payment==='stone'&&offers[1]?.payment!=='stone')break;
    }
    // Use the real board and any first-row material shortage if stone isn't drawn there.
    if(offers.length<2)throw new Error('not enough offers');
    for(const type of Object.keys(state.res))state.res[type]=0;
    state.res[offers[1].payment]=offers[1].price;
    const pre={...state.res};
    UI.showMarketplace();
    const cards=[...document.querySelectorAll('.market-offer')];
    const blocked=cards.find(el=>el.querySelector('[data-ui-arg="'+offers[0].slot+'"]'));
    const enabled=cards.find(el=>el.querySelector('[data-ui-arg="'+offers[1].slot+'"]'));
    const b=blocked.querySelector('button'),e=enabled.querySelector('button'),cost=blocked.querySelector('.market-cost-insufficient');
    return {blocked:b.disabled,allowed:!e.disabled,label:b.getAttribute('aria-label'),shortage:cost?.textContent,red:cost&&getComputedStyle(cost).color,grey:getComputedStyle(b).filter,note:blocked.querySelector('.market-offer-note')?.textContent??null,alignment:Math.abs(b.getBoundingClientRect().top-e.getBoundingClientRect().top),sameRow:Math.abs(blocked.getBoundingClientRect().top-enabled.getBoundingClientRect().top)<1,resourceUnchanged:JSON.stringify(state.res)===JSON.stringify(pre)};
  });
  assert(result.blocked);assert(result.allowed);assert.match(result.label,/Not enough /);
  assert(result.shortage);assert.equal(result.red,'rgb(165, 43, 51)');assert.match(result.grey,/grayscale/);
  assert.equal(result.note,null);assert(result.sameRow);assert(result.alignment<1);assert(result.resourceUnchanged);
 }finally{await browser.close();}
});
test('research badge paints only the icon through a rounded clipping path',async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
 try{
  const page=await browser.newPage({viewport:{width:866,height:400},reducedMotion:'reduce'});
  await page.route(/^https?:/,r=>r.abort());
  await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
  const calls=await page.evaluate(async()=>{
    const item=UI.barracksResearchItem({kind:'troop',type:'valka'});
    const img=new Image();img.src=item.image;await img.decode();
    const ops=[],proto=CanvasRenderingContext2D.prototype;
    const saved=Object.fromEntries(['roundRect','clip','drawImage','fillText','restore'].map(k=>[k,proto[k]]));
    for(const [k,fn] of Object.entries(saved))proto[k]=function(...a){if(this===c)ops.push([k,k==='roundRect'?a[4]:0]);return fn.apply(this,a);};
    try{drawConstructionProgressBadge(100,100,'Researching · 20h 52m',.4,1,img);}
    finally{Object.assign(proto,saved);}
    return ops;
  });
  const index=calls.findIndex(([name,r])=>name==='roundRect'&&r===3.5);
  assert(index>=0);assert.deepEqual(calls.slice(index,index+5).map(([name])=>name),['roundRect','clip','drawImage','restore','fillText']);
 }finally{await browser.close();}
});
