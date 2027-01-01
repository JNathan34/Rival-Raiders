const {chromium}=require("playwright-core");
const assert=require("node:assert/strict");
const path=require("node:path");
const {pathToFileURL}=require("node:url");
const hash='0b73e6c8-2cf8-4cba-896e-9fb54e9e7c5a';
(async()=>{
 const browser=await chromium.launch({channel:"chrome",headless:true});
 try{
  const page=await browser.newPage({viewport:{width:915,height:412},hasTouch:true,isMobile:true});
  const errors=[];page.on("pageerror",e=>errors.push(e.name));
  await page.addInitScript(()=>{
   window.fullscreenCalls=0;
   Object.defineProperty(document,'fullscreenEnabled',{value:true});
   Element.prototype.requestFullscreen=async()=>{window.fullscreenCalls++};
  });
  const url=pathToFileURL(path.resolve(process.argv[2]||'../dist/frontier-islands-v11.html')).href;
  await page.goto(url+'#rr-android='+hash);
  await page.waitForFunction(()=>typeof GameAudio!=='undefined',null,{timeout:5000});
  // Supply a simulated audio state on the isolated file, without a live village or network.
  await page.evaluate(()=>{villageLoading=true;villageRunning=true;GameAudio.syncMix()});
  await page.touchscreen.tap(410,190);
  assert.equal(await page.evaluate(()=>window.fullscreenCalls),0);
  await page.evaluate(id=>{
    window.messages=[];
    const connect=(origin,token)=>{
     const ch=new MessageChannel();
     ch.port1.onmessage=({data})=>{
      messages.push(data);
      if(data.startsWith('mix ')&&!window.disconnect)ch.port1.postMessage('rr-mix-ok');
     };
     dispatchEvent(new MessageEvent('message',{origin,data:'',ports:[ch.port2]}));
     ch.port1.postMessage('rr-audio-1:'+token);
    };
    window.connect=connect;
    connect('https://untrusted.invalid',id);
    connect('null','wrong-id');
  },hash);
  await page.waitForTimeout(140);
  assert.equal(await page.evaluate(()=>messages.length),0);
  await page.evaluate(id=>connect('android-app://rivalraiders.plexpoint.uk/uk.plexpoint.rivalraiders',id),hash);
  await page.waitForFunction(()=>GameAudio.outputLabel()==='Rival Raiders',null,{timeout:3000});
  await page.evaluate(()=>{
   GameAudio.setVolume('music',57);GameAudio.setVolume('effects',45);
   GameAudio.play('gold',.15); GameAudio.play('unknown');
   villagePaused=true;GameAudio.syncMix();GameAudio.play('wood');
  });
  await page.waitForTimeout(80);
  const list=await page.evaluate(()=>messages.slice());
  for(const m of ['mix 1 57 45','cue gold 150','mix 0 57 45'])assert(list.includes(m),m);
  assert(!list.some(m=>m.includes('wood')||m.includes('unknown')));
  await page.evaluate(()=>{window.disconnect=true;villagePaused=false;GameAudio.syncMix()});
  await page.waitForFunction(()=>GameAudio.outputLabel()==='Browser',null,{timeout:9000});
  await page.goto('about:blank');await page.goto(url);
  await page.touchscreen.tap(410,190);
  assert.equal(await page.evaluate(()=>window.fullscreenCalls),1);
  assert.deepEqual(errors,[]);
  console.log('PASS packaged mobile game, fullscreen split, verified port handoff, gain and cue messages, pause and lost-channel fallback');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,220));process.exitCode=1});
