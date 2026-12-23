const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');

test('rank cards, navigation and claim remain usable at short mobile heights',async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
 try{
  for(const viewport of [{width:667,height:300},{width:740,height:360},{width:390,height:680},{width:1366,height:768}]){
   const page=await browser.newPage({viewport,isMobile:viewport.width<800,hasTouch:viewport.width<800,reducedMotion:"reduce"});
   await page.route(/^https?:/,route=>route.abort());
   await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
   await page.evaluate(()=>{startVillage();});
   await page.waitForFunction(()=>document.querySelector('#loading').hidden);
   await page.evaluate(()=>{if(UI.isModalOpen())UI.closeModal();});
   const dimensions=await page.evaluate(()=>{
    const rank=medalRanks.findIndex(([,title])=>title==='Corporal II');
    state.medals.total=medalRanks[rank][0];
    state.claimedRanks=Array.from({length:rank},(_,i)=>i);UI.updateHUD();
    document.querySelector('#overviewButton').click();
    document.querySelector('#chartRank').click();
    const panel=document.querySelector('#dialogPanel'),body=document.querySelector('#panelbody');
    const button=panel.querySelector('[data-rank-claim="'+rank+'"]'),close=panel.querySelector('#close');
    const bounds=panel.getBoundingClientRect(),cardList=panel.querySelector('#rankCards');
    const cards=[...cardList.children].map(x=>x.getBoundingClientRect().bottom);
    button.scrollIntoView({block:'nearest'});
    const b=button.getBoundingClientRect(), c=body.getBoundingClientRect();
    return {top:bounds.top,bottom:bounds.bottom,left:bounds.left,right:bounds.right,
      fit:b.top>=c.top-1&&b.bottom<=c.bottom+1,scrollX:body.scrollWidth-body.clientWidth,
      hasClose:!!close,height:b.height,align:Math.max(...cards)-Math.min(...cards)};
   });
   assert(dimensions.top>=-1&&dimensions.bottom<=viewport.height+1&&dimensions.left>=-1&&dimensions.right<=viewport.width+1,JSON.stringify({viewport,dimensions}));
   assert(dimensions.fit&&dimensions.hasClose&&dimensions.height>=35&&dimensions.scrollX<=1,JSON.stringify({viewport,dimensions}));
   if(viewport.width>440) assert(dimensions.align<1,JSON.stringify({viewport,dimensions}));
   await page.close();
  }
 }finally{await browser.close();}
});
