const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');

test('the capped Wall card matches locked card styling and ungreys at the next HQ tier',async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
  try{
    const page=await browser.newPage({viewport:{width:1200,height:760}});
    await page.route(/^https?:/,route=>route.abort());
    await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
    const snapshots=await page.evaluate(()=>{
      sandboxResources=false;
      const hq=state.buildings.find(b=>b.type==='hq');
      hq.l=state.level=7;
      delete hq.buildEndsAt;delete hq.upgradeTo;
      state.res.wood=100000;
      const existing=state.buildings.filter(b=>b.type!=='wall');
      state.buildings=[...existing,...Array.from({length:20},(_,i)=>({id:'b'+(900+i),type:'wall',x:0,y:0,l:1,stored:true}))];
      UI.showCatalog('defense');
      const inspect=type=>{
        const card=document.querySelector('[data-build="'+type+'"]');
        const art=card.querySelector('.build-art');
        return {disabled:card.disabled,muted:card.classList.contains('is-unavailable'),
          text:card.textContent,background:getComputedStyle(art,'::before').backgroundColor};
      };
      const full=inspect('wall'),locked=inspect('antitankmine');
      hq.l=state.level=8;UI.showCatalog('defense');
      const open=inspect('wall');
      hq.l=state.level=7;sandboxResources=true;UI.showCatalog('defense');
      return {full,locked,open,creative:inspect('wall')};
    });
    assert(snapshots.full.disabled&&snapshots.full.muted);
    assert.match(snapshots.full.text,/More slots at HQ level 8/);
    assert.equal(snapshots.full.background,snapshots.locked.background);
    assert(!snapshots.open.disabled&&!snapshots.open.muted,JSON.stringify(snapshots));
    assert.notEqual(snapshots.open.background,snapshots.full.background);
    assert(!snapshots.creative.disabled&&!snapshots.creative.muted);
  }finally{await browser.close();}
});
