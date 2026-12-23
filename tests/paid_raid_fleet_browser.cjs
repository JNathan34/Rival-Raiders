const {fork}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const assert=require('node:assert/strict');
const test=require('node:test');
const {chromium}=require('playwright-core');

test('paid rival raid shows the gunboat and fleet before deployment, and artillery outlines targetable land',{timeout:60000},async t=>{
  const lab=fork(resolve(__dirname,'multiplayer-lab.mjs'),['--fortified'],{silent:true,windowsHide:true});
  lab.stderr.pipe(process.stderr);
  t.after(()=>{if(lab.connected)lab.disconnect();});
  const [{ports}]=await Promise.race([once(lab,'message'),once(lab,'exit').then(()=>{throw Error('Lab startup failed');})]);
  const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.route(url=>url.hostname!=='127.0.0.1',route=>route.abort());
  await page.goto('http://127.0.0.1:'+ports[0]+'/');
  await page.locator('#loading').waitFor({state:'hidden',timeout:35000});
  await page.evaluate(()=>{
    UI.closeModal();
    const models=new WeakMap(),originalModel=modelSprite;
    const prototype=CanvasRenderingContext2D.prototype,originalDraw=prototype.drawImage,originalFill=prototype.fill,originalWater=ArchipelagoArt.drawWater;
    window.fleetRender={boats:[],aim:null};
    modelSprite=(type,...args)=>{
      const model=originalModel(type,...args);
      if(type==='landingCraft'||type==='harbourBoat')models.set(model.cv,type);
      return model;
    };
    ArchipelagoArt.drawWater=function(ctx,...args){
      if(ctx.canvas.id==='battleCanvas'){window.fleetRender.boats=[];window.fleetRender.aim=null;}
      return originalWater(ctx,...args);
    };
    prototype.drawImage=function(...args){
      const type=models.get(args[0]);
      if(type&&this.canvas.id==='battleCanvas'){
        const [,x,y,w,h]=args, transform=this.getTransform();
        const at=new DOMPoint(x+w/2,y+h/2).matrixTransform(transform);
        window.fleetRender.boats.push({type,x:at.x/this.canvas.width,y:at.y/this.canvas.height,alpha:this.globalAlpha});
      }
      return originalDraw.apply(this,args);
    };
    prototype.fill=function(path,...args){
      if(path instanceof Path2D&&this.canvas.id==='battleCanvas'&&(/#f8fff626|rgba[(]248, 255, 246, 0[.]1/.test(this.fillStyle))){
        const transform=this.getTransform();
        const hit=(gx,gy)=>{
          const [x,y]=raidProject(gx,gy),p=new DOMPoint(x,y).matrixTransform(transform);
          return this.isPointInPath(path,p.x,p.y);
        };
        window.fleetRender.aim={land:hit(6,6),water:hit(1,1),offshore:hit(5.5,12.5)};
      }
      return originalFill.apply(this,arguments);
    };
  });
  await page.locator('#overviewButton').click();
  await page.locator('[data-kind="rival"]').click();
  await page.locator('[data-chart-action="launchRival"]').click();
  await page.locator('#battleCanvas').waitFor();
  const checkFleet=async size=>{
    await page.setViewportSize(size);
    await page.waitForFunction(()=>window.fleetRender.boats.length>=5);
    const boats=await page.evaluate(()=>window.fleetRender.boats);
    assert.equal(boats.filter(b=>b.type==='landingCraft').length,4);
    assert.equal(boats.filter(b=>b.type==='harbourBoat').length,1);
    for(const {x,y,alpha} of boats)assert(x>.05&&x<.95&&y>.05&&y<.88&&alpha>.9,JSON.stringify(boats));
  };
  await checkFleet({width:1440,height:900});
  await checkFleet({width:844,height:390});
  assert.equal(await page.locator('#battleCraft .deployed').count(),0);
  assert.equal(await page.evaluate(()=>window.fleetRender.aim),null,'artillery area is hidden when not selected');
  await page.locator('[data-ability="artillery"]').click();
  await page.waitForFunction(()=>window.fleetRender.aim!==null);
  assert.deepEqual(await page.evaluate(()=>window.fleetRender.aim),{land:true,water:false,offshore:false});
  assert.deepEqual(errors,[]);
});
