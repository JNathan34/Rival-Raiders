const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
test('building upgrade keeps one quote and confirms costs before charging',async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
 try{
  for(const viewport of [{width:1440,height:900},{width:740,height:360}]){
   const page=await browser.newPage({viewport,reducedMotion:'reduce'});
   await page.route(/^https?:/,route=>route.abort());
   await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
   const view=await page.evaluate(()=>{
    activeB=state.buildings.find(b=>b.type==='hq');
    Object.assign(state.res,{wood:10000,stone:10000,gold:10000,gems:10000});
    UI.selectBuilding(activeB);
    document.querySelector('#spotActions [data-ui-action="buildingUpgrade"]').click();
    const panel=document.querySelector('#panelbody');
    const [timed,instant]=panel.querySelectorAll('.work-option');
    const timedButton=timed.querySelector('button'),instantButton=instant.querySelector('button');
    const quote=upgradeInfo(activeB).instant;
    const before={...state.res};
    const view={prices:panel.querySelectorAll('.work-price').length,timed:timed.textContent,instant:instant.textContent,
      alignment:Math.abs(timedButton.getBoundingClientRect().y-instantButton.getBoundingClientRect().y),gems:quote.cost.gems};
    instantButton.click();
    return {...view, confirmation:panel.textContent,before,after:state.res};
   });
   assert.equal(view.prices,1);
   assert.match(view.timed,/5m/);
   assert.equal(view.instant.trim(),'Upgrade now');
   assert(view.alignment<1);
   assert(view.gems>0);
   assert.match(view.confirmation,/Skip upgrade time.*Total crystals/);
   assert.deepEqual(view.after,view.before);
   await page.close();
  }
 }finally{await browser.close();}
});
