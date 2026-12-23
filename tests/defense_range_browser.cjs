const test=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright-core');

test('the home selection and raid inspector share the NPC range style',async t=>{
  const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
  t.after(()=>browser.close());
  for(const viewport of [{width:1440,height:900},{width:844,height:390}]){
    const page=await browser.newPage({viewport,hasTouch:viewport.width<900,reducedMotion:'reduce'});
    await page.route(/^https?:/,route=>route.abort());
    await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
    const result=await page.evaluate(()=>{
      const zoom=scale=innerWidth>1000?.7:.45;
      const make=()=>{
        const canvas=document.createElement('canvas');
        canvas.width=960;canvas.height=520;
        const ctx=canvas.getContext('2d');
        ctx.translate(480,260);ctx.scale(zoom,zoom);
        return ctx;
      };
      const drawn=[];
      for(const type of ['tower','mortar','landmine','farm']){
        const home=make(),raid=make();
        const mark=buildingSelectionMark({id:type,type,l:1,x:6,y:6});
        drawSelectionGround(home,{...mark,x:0,y:0});
        const plot={cx:6,cy:6};
        if(type==='landmine')Object.assign(plot,{mine:40,mineTrigger:mark.trigger,mineSplash:mark.range});
        else if(mark.range)plot.defense=[0,mark.range,0,0,mark.minimum||0];
        ArchipelagoArt.drawRaidRange(raid,plot,zoom);
        const point=(ctx,x,y)=>Array.from(ctx.getImageData(Math.round(480+x*zoom),Math.round(260+y*zoom),1,1).data);
        const y=(mark.range||4)*16*Math.SQRT2;
        drawn.push({
          homeEdge:point(home,0,y),raidEdge:point(raid,0,y),
          homeFill:point(home,0,y*.7),raidFill:point(raid,0,y*.7),
          homeOutside:point(home,0,y+10/zoom),raidOutside:point(raid,0,y+10/zoom),
          raidCenter:point(raid,0,0),minimum:mark.minimum||0,trigger:mark.trigger||0
        });
      }
      return drawn;
    });
    for(const [index,r] of result.entries()){
      assert.deepEqual(r.homeEdge,r.raidEdge);
      assert.deepEqual(r.homeFill,r.raidFill);
      assert.deepEqual(r.homeOutside,r.raidOutside);
      assert.equal(r.raidOutside[3],0);
      if(index<3){assert(r.raidEdge[3]>180);assert.equal(r.raidFill[3],55);}
      else assert.equal(r.raidEdge[3],0);
    }
    assert(result[1].minimum>0);
    assert.equal(result[1].raidCenter[3],0,'mortar blind spot is not filled');
    assert(result[2].trigger>0);
    assert.equal(result[2].raidCenter[3],55,'mine trigger is not a blind spot');
    await page.close();
  }
});
