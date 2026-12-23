const {fork}=require('node:child_process');
const {once}=require('node:events');
const {resolve}=require('node:path');
const {chromium}=require('playwright-core');
(async()=>{
 const lab=fork(resolve(__dirname,'multiplayer-lab.mjs'),[],{silent:true,windowsHide:true});
 lab.stderr.pipe(process.stderr);
 let browser;
 try{
  const [{ports}]=await Promise.race([once(lab,'message'),once(lab,'exit').then(()=>{throw Error('Lab startup failed');})]);
  browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
  const page=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:2,reducedMotion:'reduce'});
  await page.route(url=>url.hostname!=='127.0.0.1',route=>route.abort());
  await page.goto('http://127.0.0.1:'+ports[0]+'/');
  await page.locator('#loading').waitFor({state:'hidden',timeout:40000});
  const result=await page.evaluate(async()=>{
   UI.closeModal();
   state.archipelago.opened=chartActiveRegions.map(x=>x.id);
   state.archipelago.legacyOpened=archipelagoRegions.filter(x=>x.legacyOnly).map(x=>x.id);
   const yieldFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve)),times=[],sea=[],frameGaps=[];
   let created=0;
   const origCreate=document.createElement.bind(document);
   document.createElement=(...args)=>{if(args[0]==='canvas')created++;return origCreate(...args)};
   for(const [key,metrics] of [['drawChart',times],['drawWater',sea]]){
    const before=ArchipelagoArt[key];
    ArchipelagoArt[key]=(...args)=>{const t=performance.now(),v=before(...args);metrics.push(performance.now()-t);return v};
   }
   document.querySelector('#overviewButton').click();
   while(document.querySelector('#archipelago').hidden)await yieldFrame();
   for(let i=0;i<4;i++)await yieldFrame();
   times.length=sea.length=0;created=0;
   const chart=document.querySelector('#chartCanvas');
   const wheel=(deltaY,x=810,y=460)=>chart.dispatchEvent(new WheelEvent('wheel',{deltaY,clientX:x,clientY:y,cancelable:true}));
   for(let i=0;i<20;i++){wheel(50,810+i*6,460+i*2);await yieldFrame();}
   const farStart=sea.length;
   // Oscillate at low zoom with an anchored pointer to exercise the full map.
   for(let i=0;i<30;i++){wheel(i%2===0?-22:22,860+i*4,360);await yieldFrame();}
   const farSea=sea.length-farStart;
   let prev=performance.now();
   for(let i=0;i<20;i++){wheel(-55,810+i*6,460+i*2);await yieldFrame();const n=performance.now();frameGaps.push(n-prev);prev=n;}
   const pick=(v,p)=>v.slice().sort((a,b)=>a-b)[Math.max(0,Math.ceil(v.length*p)-1)];
   return {chartPaints:times.length,chartP90:pick(times,.90),chartTotal:times.reduce((a,b)=>a+b,0),seaPaints:sea.length,farSea,
     newCanvases:created,frameP90:pick(frameGaps,.90),pixelCount:chart.width*chart.height};
  });
  console.log(JSON.stringify(result));
 }finally{if(browser)await browser.close();if(lab.connected)lab.disconnect();}
})().catch(e=>{console.error(e);process.exitCode=1});
