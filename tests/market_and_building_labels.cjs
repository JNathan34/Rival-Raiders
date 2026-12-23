const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core');

test('the packaged game caps Marketplace slots and keeps selected building labels compact',async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
  try{
    for(const viewport of [{width:1440,height:900},{width:740,height:360}]){
      const page=await browser.newPage({viewport,reducedMotion:'reduce'});
      await page.route(/^https?:/,route=>route.abort());
      await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
      const result=await page.evaluate(()=>{
        const old=state.buildings.filter(b=>b.type!=='market'),hq=old.find(b=>b.type==='hq');
        hq.l=state.level=25;
        delete hq.buildEndsAt;delete hq.upgradeTo;
        const market={type:'market',id:'b990',l:1,x:hq.x+4,y:hq.y,r:0};
        const outcomes=[];
        for(const mode of [false,true]){
          sandboxResources=mode;
          state.buildings=old;
          const empty=buildInfo('market');
          state.buildings=[...old,market];
          const occupied=buildInfo('market');
          const startingSecond=startPlacement('market');
          outcomes.push([empty.maxCount,empty.atLimit,occupied.maxCount,occupied.atLimit,occupied.allowed,selection==='market',!!startingSecond]);
        }
        const slots=[1,2,7,13,19,25].map(l=>buildingCountLimit('market',l));
        const residence=old.find(b=>b.type==='cottage')??hq;
        UI.selectBuilding(residence);
        const label=document.querySelector('#spotLabel'), title=label.querySelector('strong'), level=label.querySelector('small');
        const layer=document.querySelector('#interfaceLayer');
        const sizes=[.7,1.2,2].map(zoom=>{
          layer.style.setProperty('--ui-zoom',zoom);
          return [zoom*parseFloat(getComputedStyle(title).fontSize),zoom*parseFloat(getComputedStyle(level).fontSize)];
        });
        return {slots,outcomes,tag:label.classList.contains('spot-building'),sizes,level:level.textContent};
      });
      assert.deepEqual(result.slots,[0,1,1,1,1,1]);
      assert.deepEqual(result.outcomes,Array(2).fill([1,false,1,true,false,false,false]));
      assert(result.tag);
      assert.match(result.level,/Level/);
      for(const [nameSize,levelSize] of result.sizes){
        assert(Math.abs(nameSize-15)<.05);assert(Math.abs(levelSize-11)<.05);
      }
      await page.close();
    }
  }finally{await browser.close();}
});
