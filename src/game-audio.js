// Synthesize the score and gameplay effects locally, with recorded sounds for interface interactions.
const GameAudio=(()=>{
 const storageKey='frontier-audio-settings';
 const volumes={music:34,effects:64};
 function normalize(value,fallback){return Number.isFinite(value)?Math.max(0,Math.min(100,Math.round(value))):fallback;}
 try{
  const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');
  for(const key of Object.keys(volumes))volumes[key]=normalize(saved?.[key],volumes[key]);
 }catch{}

 const clips=typeof gameAudioClips==='undefined'?{}:gameAudioClips;
 const clipVolumes={click:.30,place:.60},decodedClips=new Map();

 // Bass, chord and melody in eighth-note steps. A zero is a rest.
 const score=[
  [50,[62,66,69,76],[69,0,74,0,76,74,0,69]],
  [47,[59,62,66,73],[66,0,69,0,73,0,0,74]],
  [43,[59,62,67,69],[71,0,74,76,0,74,71,0]],
  [45,[57,61,64,69],[73,0,69,0,64,0,0,66]],
  [50,[62,66,69,76],[69,0,74,0,78,76,0,74]],
  [42,[57,62,66,69],[69,0,66,0,69,0,0,73]],
  [43,[59,62,67,74],[74,0,71,0,67,69,71,0]],
  [45,[57,62,64,69],[69,0,64,0,73,0,0,0]],
  [47,[59,62,66,69],[78,0,76,74,0,69,0,66]],
  [43,[59,62,67,69],[67,0,71,0,74,0,76,0]],
  [50,[62,66,69,74],[78,0,74,0,69,0,66,0]],
  [40,[55,59,64,67],[67,0,66,0,64,0,0,67]],
  [43,[59,62,67,74],[71,0,74,0,79,78,76,0]],
  [45,[57,61,64,69],[73,0,76,0,74,0,73,0]],
  [42,[57,62,66,69],[69,0,66,0,69,0,74,0]],
  [50,[62,66,69,76],[74,0,0,69,66,0,0,0]]
 ];
 const eighth=60/86/2,frequency=note=>440*2**((note-69)/12);
 let ctx,musicInput,musicLevel,effectLevel,noiseBuffer;
 let musicTimer=0,step=0,nextNote=0;
 const lastCue=new Map();

 function envelope(bus,time,length,peak,attack=.006){
  const gain=ctx.createGain();
  gain.gain.setValueAtTime(.0001,time);
  gain.gain.exponentialRampToValueAtTime(peak,time+attack);
  gain.gain.exponentialRampToValueAtTime(.0001,time+length);
  gain.connect(bus);
  return gain;
 }
 function tone(bus,time,hz,length,peak,wave='sine',endHz=hz,attack=.006){
  const osc=ctx.createOscillator(),gain=envelope(bus,time,length,peak,attack);
  osc.type=wave;
  osc.frequency.setValueAtTime(hz,time);
  if(endHz!==hz)osc.frequency.exponentialRampToValueAtTime(endHz,time+length*.8);
  osc.connect(gain);
  osc.onended=()=>gain.disconnect();
  osc.start(time);osc.stop(time+length);
 }
 function noise(bus,time,hz,length,peak,q=.9){
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=envelope(bus,time,length,peak,.009);
  source.buffer=noiseBuffer;
  filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=q;
  source.connect(filter);filter.connect(gain);
  source.onended=()=>gain.disconnect();
  source.start(time,Math.random()*.55,length);
 }
 function mallet(time,note,peak){
  const hz=frequency(note);
  tone(musicInput,time,hz,.67,peak,'sine',hz,.012);
  tone(musicInput,time,hz*2.81,.16,peak*.18);
 }
 function scheduleStep(time){
  const [bass,chord,lead]=score[Math.floor(step/8)],beat=step%8;
  if(beat===0||beat===4){
   const hz=frequency(bass+(beat===4?7:0));
   tone(musicInput,time,hz,.96,beat===0?.13:.09,'triangle',hz,.022);
   tone(musicInput,time,hz*2,.54,.035);
  }
  if(beat%2===0||beat===7){
   const hz=frequency(chord[[0,0,1,0,2,0,1,3][beat]]);
   tone(musicInput,time+.024,hz,.78,.085,'triangle',hz,.014);
   tone(musicInput,time+.024,hz*3,.14,.015);
  }
  if(lead[beat])mallet(time+.045,lead[beat],beat===0?.13:.105);
  if(beat===2||beat===6)noise(musicInput,time+.019,2450,.12,.064);
  if(beat===7)noise(musicInput,time+.03,3500,.09,.035);
  step=(step+1)%(score.length*8);
 }
 function scheduleMusic(){
  const now=ctx.currentTime;
  if(nextNote<now)nextNote=now+.035;
  while(nextNote<now+.24){
   scheduleStep(nextNote);
   nextNote+=eighth;
  }
 }
 // The verified TWA port accepts only cue names and mix levels. Continue
 // using Web Audio until Android confirms that its samples are ready.
 const androidGame=typeof gameDisplay!=='undefined'&&gameDisplay.androidGame;
 let port=null,native=false,heartbeat=0,lastReply=0;
 const outputLabel=()=>native?'Rival Raiders':'Browser';
 function outputChanged(){
  const label=document.getElementById('androidAudioOutput');
  if(label)label.textContent=outputLabel();
 }
 function dropPort(){
  clearInterval(heartbeat);
  port?.close();port=null;native=false;
  outputChanged();
  resume();
 }
 function sendMix(){
  if(!port)return;
  const visible=!document.hidden&&villageRunning&&!villagePaused;
  port.postMessage('mix '+(visible?1:0)+' '+volumes.music+' '+volumes.effects);
 }
 function startPort(channel){
  if(port===channel)return;
  if(port)dropPort();
  port=channel;lastReply=performance.now();
  channel.onmessage=event=>{
   if(channel!==port||event.data!=='rr-mix-ok')return;
   lastReply=performance.now();
   if(native)return;
   native=true;
   clearInterval(musicTimer);musicTimer=0;
   if(ctx){ctx.onstatechange=null;void ctx.close().catch(()=>{});ctx=null;decodedClips.clear();nextNote=0;}
   lastCue.clear();
   outputChanged();
  };
  sendMix();
  heartbeat=setInterval(()=>{
   if(document.hidden)return;
   if(performance.now()-lastReply>4500){dropPort();return;}
   sendMix();
  },1000);
 }
 if(androidGame){
  // Chrome delivers a browser-owned port from the app URI. Some builds
  // serialize the non-HTTP origin as opaque. Match the per-launch ID too.
  const hello='rr-audio-1:'+location.hash.slice('#rr-android='.length);
  const origins=['android-app://rivalraiders.plexpoint.uk/uk.plexpoint.rivalraiders',
   'android-app://rivalraiders.plexpoint.uk','https://rivalraiders.plexpoint.uk','null',''];
  window.addEventListener('message',event=>{
   if(event.source!==null||!origins.includes(event.origin)||event.ports?.length!==1)return;
   const channel=event.ports[0];
   // Chrome can deliver the port before the first application message.
   if(event.data===hello)startPort(channel);
   else channel.onmessage=msg=>{if(msg.data===hello)startPort(channel);};
  });
  window.addEventListener('pagehide',()=>port?.postMessage('mix 0 0 0'));
 }
 function syncMix(){
  if(port)sendMix();
  if(native)return;
  if(!ctx)return;
  const now=ctx.currentTime,visible=!document.hidden&&villageRunning&&!villagePaused;
  musicLevel.gain.setTargetAtTime(visible?volumes.music/100*.72:0,now,.04);
  effectLevel.gain.setTargetAtTime(visible?volumes.effects/100*.86:0,now,.025);
  const active=visible&&ctx.state==='running',playMusic=active&&volumes.music>0;
  if(playMusic&&!musicTimer){
   nextNote=Math.max(nextNote,now+.035);
   scheduleMusic();
   musicTimer=setInterval(scheduleMusic,90);
  }else if(!playMusic&&musicTimer){
   clearInterval(musicTimer);
   musicTimer=0;
  }
 }
 function prepare(){
  const AudioContext=window.AudioContext||window.webkitAudioContext;
  if(!AudioContext)return;
  try{ctx=new AudioContext();}catch{return;}
  musicInput=ctx.createGain();musicLevel=ctx.createGain();effectLevel=ctx.createGain();
  musicLevel.gain.value=0;effectLevel.gain.value=0;
  musicInput.connect(musicLevel);musicLevel.connect(ctx.destination);effectLevel.connect(ctx.destination);
  const echo=ctx.createDelay(),wet=ctx.createGain();
  echo.delayTime.value=.215;wet.gain.value=.18;
  musicInput.connect(echo);echo.connect(wet);wet.connect(musicLevel);
  noiseBuffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
  const data=noiseBuffer.getChannelData(0);
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  for(const [cue,encoded] of Object.entries(clips)){
   const bytes=Uint8Array.from(atob(encoded),character=>character.charCodeAt(0));
   decodedClips.set(cue,ctx.decodeAudioData(bytes.buffer).catch(()=>null));
  }
  ctx.onstatechange=syncMix;
 }
 function resume(){
  if(port){lastReply=performance.now();sendMix();}
  if(!ctx||document.hidden)return;
  if(ctx.state==='running')syncMix();
  else ctx.resume().then(syncMix,()=>{});
 }
 function unlock(event){
  if(native)return;
  if(!villageRunning||villagePaused||document.hidden||!event.isTrusted||event.repeat||(event.type==='pointerdown'&&event.pointerType!=='mouse'))return;
  if(!ctx)prepare();
  resume();
 }
 for(const event of ['pointerdown','pointerup','keydown'])window.addEventListener(event,unlock,{capture:true,passive:true});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)syncMix();else resume();});

 const hit=(time,hz,length,peak,end=hz,wave='sine')=>tone(effectLevel,time,hz,length,peak,wave,end);
 const texture=(time,hz,length,peak,q)=>noise(effectLevel,time,hz,length,peak,q);
 const chime=(time,notes,peak)=>notes.forEach((note,i)=>{
  const at=time+i*.069,hz=frequency(note);
  hit(at,hz,.29,peak);
  hit(at,hz*2.54,.16,peak*.24);
 });
 const cues={
  wood(time){
   hit(time,250,.135,.25,138,'triangle');texture(time,630,.10,.18,1.7);
   hit(time+.082,310,.12,.16,180,'triangle');texture(time+.079,990,.09,.13,2);
  },
  stone(time){
   for(const [offset,hz,peak] of [[0,1030,.22],[.055,1680,.16],[.107,1330,.10]]){
    texture(time+offset,hz,.09,peak,1.4);hit(time+offset,hz*.4,.075,peak*.44,hz*.29,'triangle');
   }
  },
  gold:time=>chime(time,[76,81,85],.19),
  wheat(time){
   texture(time,2400,.19,.25);texture(time+.087,3600,.20,.19);hit(time+.11,480,.15,.083,630);
  },
  iron(time){
   hit(time,489,.26,.17,473,'triangle');hit(time,1228,.22,.11,1220);hit(time+.092,829,.23,.15);texture(time,3050,.11,.16,2.5);
  },
  gems:time=>chime(time,[83,88,92,95],.15),
  click(time){
   tone(effectLevel,time,660,.058,.14,'triangle',360,.002);
  },
  place(time){
   hit(time,175,.15,.23,76,'triangle');texture(time+.013,720,.13,.15);hit(time+.091,330,.16,.095,445);
  },
  complete:time=>chime(time,[62,66,69,74],.13),
  raidShot:time=>texture(time,1150,.065,.08,1.3),
  raidSlam(time){hit(time,155,.12,.09,66,'triangle');texture(time,460,.10,.05,1.3);},
  raidBlast(time){hit(time,118,.15,.095,46,'triangle');texture(time,340,.19,.14,1.3);},
  reward:time=>chime(time,[69,74,78,81],.16),
  chop(time){
   hit(time,201,.105,.18,95,'triangle');texture(time,940,.12,.23,1.2);
  },
  snip:time=>texture(time,2800,.13,.22,1.4),
  chip(time){
   texture(time,1470,.095,.23,1.5);hit(time,678,.13,.12,610);
  }
 };
 const audible=()=>ctx&&volumes.effects&&villageRunning&&!villagePaused&&!document.hidden;
 function play(cue,delay=0){
  if(native){
   if(!volumes.effects||!villageRunning||villagePaused||document.hidden||!Object.hasOwn(cues,cue))return;
   port.postMessage('cue '+cue+' '+Math.min(30000,Math.max(0,Math.round(delay*1000))));
   return;
  }
  if(!audible()||!Object.hasOwn(cues,cue))return;
  const time=ctx.currentTime+.012+delay;
  if(Math.abs(time-(lastCue.get(cue)??-1))<.038)return;
  lastCue.set(cue,time);
  const clip=decodedClips.get(cue);
  if(!clip){cues[cue](time);return;}
  // Even the first tap uses the chosen clip once its embedded audio is decoded.
  void clip.then(buffer=>{
   if(!audible()||ctx.currentTime-time>.25)return;
   const start=Math.max(time,ctx.currentTime+.004);
   if(!buffer){cues[cue](start);return;}
   const source=ctx.createBufferSource(),gain=ctx.createGain();
   gain.gain.setValueAtTime(clipVolumes[cue],start);
   source.buffer=buffer;
   source.connect(gain);gain.connect(effectLevel);
   source.onended=()=>{source.disconnect();gain.disconnect();};
   source.start(start);
  });
 }
 function collect(resources,delay=0){
  let index=0;
  for(const [resource,amount] of Object.entries(resources)){
   if(amount>0)play(resource,delay+index++*.12);
  }
 }
 function playControl(event,selector){
  if(!event.isTrusted||!volumes.effects)return;
  const control=event.target.closest?.(selector);
  if(!control||control.matches(':disabled')||control.closest('[inert],[aria-disabled="true"]'))return;
  if(ctx?.state!=='running')unlock(event);
  play('click');
 }
 // Delegate in capture so controls that rebuild their panel still get feedback.
 document.addEventListener('click',event=>playControl(event,'button,a[href],summary,input[type="checkbox"],input[type="radio"]'),true);
 document.addEventListener('change',event=>playControl(event,'select'),true);
 function setVolume(channel,value){
  if(!Object.hasOwn(volumes,channel))return;
  volumes[channel]=normalize(value,volumes[channel]);
  try{localStorage.setItem(storageKey,JSON.stringify(volumes));}catch{}
  syncMix();
  return volumes[channel];
 }
 return {play,collect,setVolume,syncMix,outputLabel,volume:channel=>volumes[channel]};
})();
