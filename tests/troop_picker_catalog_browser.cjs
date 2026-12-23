const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');
test('the short landscape troop picker opens in the HQ lane and all roster tiles stay reachable',async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
 try{
  for(const viewport of [{width:667,height:300},{width:740,height:360},{width:866,height:400}]){
   const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,reducedMotion:'reduce'});
   await page.route(/^https?:/,r=>r.abort());
   await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
   const view=await page.evaluate(()=>{
    const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect();
    const hq=state.buildings.find(b=>b.type==='hq');
    UI.showBuilding(hq,'upgrade'); const top=r('#dialogPanel').top; UI.closeModal();
    state.landingCraft=[{berth:1,level:1,l:1,buildEndsAt:0,squad:null}];
    UI.showLandingCraft(1);
    const panel=q('#dialogPanel'),body=q('#panelbody'),first=q('.troop-choice-load');
    const all=[...body.querySelectorAll('.troop-choice')],bodyBottom=body.getBoundingClientRect().bottom;
    const firstVisible=first.getBoundingClientRect().bottom<=bodyBottom+1;
    const artHeight=r('.troop-choice-art').height;
    const initialScroll=body.scrollTop;
    body.scrollTop=body.scrollHeight;
    const last=all.at(-1).querySelector('.troop-choice-load').getBoundingClientRect();
    const lastVisible=last.bottom<=bodyBottom+1&&last.top>=body.getBoundingClientRect().top;
    return {panelTop:panel.getBoundingClientRect().top,top,artHeight,firstVisible,lastVisible,overflow:getComputedStyle(body).overflowY,scrolled:body.scrollTop>initialScroll,length:all.length,roster:Object.keys(landingTroops).length};
   });
   assert(Math.abs(view.panelTop-view.top)<1);assert(view.artHeight>=85);
   assert(view.firstVisible);assert(view.lastVisible);assert.equal(view.overflow,'auto');
   assert(view.scrolled);assert.equal(view.length,view.roster);
   await page.close();
  }
 }finally{await browser.close();}
});
test('catalogue has no arrow controls, retains search/scroll and has a 44px close target',async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
 try{
  const page=await browser.newPage({viewport:{width:740,height:360},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await page.route(/^https?:/,r=>r.abort());
  await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
  const view=await page.evaluate(()=>{
    UI.showCatalog(); const q=s=>document.querySelector(s),close=q('#close').getBoundingClientRect();
    const grid=q('#buildGrid'),tabs=[...document.querySelectorAll('[data-category]')];
    const view={arrows:!!q('#catalogPrev')||!!q('#catalogNext'),search:!!q('#catalogSearch'),width:close.width,height:close.height,scroll:getComputedStyle(grid).overflowX};
    tabs.find(t=>t.dataset.category==='army')?.click();
    return {...view,army:!!q('[data-build=landingCraft]')};
  });
  assert.equal(view.arrows,false);assert(view.search);assert(view.army);assert.match(view.scroll,/auto|scroll/);
  assert(view.width>=43.5&&view.height>=43.5,JSON.stringify(view));
 }finally{await browser.close();}
});
