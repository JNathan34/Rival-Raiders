/* Render the game's original synth and recorded cues into local Android samples. */
const {chromium} = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const out = path.join(__dirname,'src/main/res/raw');
fs.mkdirSync(out,{recursive:true});
const source = fs.readFileSync(path.join(root,'src/game-audio.js'),'utf8');
const engine = source.slice(source.indexOf(' const clips='),source.indexOf(' const audible='));
const rate=24000;
function pcm(name,data) {
  const wav=Buffer.alloc(44+2*data.length);
  wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(rate,24);wav.writeUInt32LE(2*rate,28);
  wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);
  wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
  let peak=0;
  data.forEach((sample,i)=>{peak=Math.max(peak,Math.abs(sample));wav.writeInt16LE(Math.round(sample*32767),44+i*2)});
  if(!(peak>0.001 && peak<1))throw Error(name+' bad audio level');
  fs.writeFileSync(path.join(out,name+'.wav'),wav);
}
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
   const page=await browser.newPage();
   await page.addScriptTag({content:'(function(){'+engine+`
   window.names=Object.keys(cues);
   window.render=async (cue,rate)=>{
     const loop=Math.round(score.length*8*eighth*rate);
     const music=cue==='score';
     ctx=new OfflineAudioContext(1,music?loop*2:rate,rate);
     musicInput=ctx.createGain();effectLevel=ctx.createGain();
     musicInput.connect(ctx.destination);effectLevel.connect(ctx.destination);
     const echo=ctx.createDelay(),wet=ctx.createGain();
     echo.delayTime.value=.215;wet.gain.value=.18;
     musicInput.connect(echo);echo.connect(wet);wet.connect(ctx.destination);
     noiseBuffer=ctx.createBuffer(1,rate,rate);
     const data=noiseBuffer.getChannelData(0);
     let seed=3;
     for(let i=0;i<rate;i++){seed=Math.imul(seed,1664525)+1013904223|0;data[i]=seed/2147483648}
     if(music){for(let i=0;i<score.length*16;i++)scheduleStep(i*eighth);}
     else cues[cue](0.01);
     const samples=(await ctx.startRendering()).getChannelData(0);
     let end=samples.length;
     if(!music)while(end&&Math.abs(samples[end-1])<1e-6)end--;
     return Array.from(samples.subarray(music?loop:0,end));
   };
   })();`});
   for(const cue of ['score',...await page.evaluate(()=>window.names)]){
     if(cue==='click'||cue==='place')continue;
     pcm(cue.toLowerCase(),await page.evaluate(([cue,hz])=>window.render(cue,hz),[cue,rate]));
   }
   const dir=path.join(root,'dist/audio');
   for(const [cue,name] of [['click','button_click_01'],['place','place_01']]){
     const filename=fs.readdirSync(dir).find(f=>f.startsWith(name+'-'));
     fs.copyFileSync(path.join(dir,filename),path.join(out,cue+'.mp3'));
   }
 }finally{await browser.close()}
})();
