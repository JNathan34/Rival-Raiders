const CloudVillage=(()=>{
  const linkKey=SAVE+'-cloud',backupKey=SAVE+'-cloud-backup';
  const hostEligible=location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname);
  let link=null,phase='offline',baseline='',timer=0,suppressed=false,flight=null,lastError='';
  try{
    const stored=JSON.parse(localStorage.getItem(linkKey));
    if(/^[a-f0-9]{64}$/.test(stored?.key)&&Number.isInteger(stored.player?.revision))link=stored;
  }catch{}

  function persist(){
    if(link)localStorage.setItem(linkKey,JSON.stringify(link));
    else localStorage.removeItem(linkKey);
  }
  function snapshot(){
    const village=deepCopy(state);
    if(!village.paths)village.paths=[...savedVillagePaths()];
    return village;
  }
  function signature(village){
    const {lastTick,...progress}=village;
    progress.buildings=progress.buildings.map(({lastProducedAt,...b})=>b);
    return JSON.stringify(progress);
  }
  async function api(path,method='GET',body,credential=link?.key,keepalive=false){
    const headers={};
    if(credential)headers.Authorization='Bearer '+credential;
    if(body)headers['Content-Type']='application/json';
    const encoded=body?JSON.stringify(body):undefined;
    let response;
    try{
      response=await fetch('/api/'+path,{method,headers,body:encoded,cache:'no-store',
        keepalive:keepalive&&!!encoded&&new Blob([encoded]).size<60000,signal:AbortSignal.timeout(12000)});
    }catch{throw new Error('Cloud connection unavailable. Your village is saved on this device.');}
    if(!response.headers.get('Content-Type')?.includes('application/json'))throw new Error('Open the Cloudflare edition to use multiplayer.');
    const data=await response.json();
    if(!response.ok)throw Object.assign(new Error(data.error||'Multiplayer request failed.'),{status:response.status});
    return data;
  }
  function backup(){
    localStorage.setItem(backupKey,JSON.stringify(snapshot()));
  }
  function conflict(){
    if(phase!=='conflict')backup();
    phase='conflict';clearTimeout(timer);timer=0;
    lastError='A newer village save is online. This device’s village was backed up.';
  }
  function replaceVillage(village){
    if(editSession||selection)throw new Error('Finish editing your layout before loading a village.');
    const loaded=validateVillage(village);
    if(!loaded)throw new Error('This village save could not be opened.');
    suppressed=true;
    try{
      localStorage.setItem(SAVE,JSON.stringify(loaded));
      state=loaded;
      syncLookups();markWorld();A.clearSelection();
      advanceSimulation();ui();centerCamera();
    }finally{suppressed=false;}
  }
  function acceptSession(session,key=link?.key,keepBackup=false){
    if(keepBackup)backup();
    replaceVillage(session.village);
    link={player:session.player,key,dirty:false};
    phase='online';lastError='';
    baseline=signature(session.village);persist();notify();
  }
  function schedule(delay=20000){
    if(timer||phase!=='online')return;
    timer=setTimeout(()=>{
      timer=0;
      flush().catch(()=>{if(phase==='online')schedule(30000);});
    },delay);
  }
  function notify(){
    if(suppressed||!link||!baseline||phase==='conflict'||sandboxResources)return;
    if(link.dirty){schedule();return;}
    if(signature(snapshot())!==baseline){
      link.dirty=true;persist();schedule();
    }
  }
  async function check(){
    if(!link||phase==='conflict'||flight||sandboxResources||editSession||selection)return;
    const currentLink=link,starting=signature(snapshot());
    const session=await api('revision');
    if(link!==currentLink||flight||phase==='conflict'||editSession||selection||sandboxResources)return;
    if(session.player.revision!==link.player.revision){
      if(link.dirty||signature(snapshot())!==starting){conflict();return;}
      const remote=await api('session');
      if(link!==currentLink||flight||phase==='conflict'||editSession||selection||sandboxResources)return;
      if(link.dirty||signature(snapshot())!==starting){conflict();return;}
      acceptSession(remote);
      if(typeof toast==='function')toast('Cloud village updated');
    }else{
      if(phase==='offline'){
        phase='online';baseline=starting;
        if(link.dirty)schedule();
        else notify();
      }
      lastError='';
    }
  }
  async function flush(options={}){
    if(!link)throw new Error('Connect your village first.');
    if(sandboxResources)throw new Error('Turn off Sandbox in Settings to sync or raid.');
    clearTimeout(timer);timer=0;
    if(phase==='offline')await check();
    if(phase==='conflict')throw new Error(lastError);
    if(phase!=='online')throw new Error('Cloud save is temporarily unavailable.');
    if(flight){await flight;return;}
    if(!link.dirty)return;
    const current=link,village=snapshot();
    const sentSignature=signature(village);
    flight=api('save','PUT',{revision:current.player.revision,village},current.key,options.keepalive)
      .then(({player})=>{
        current.player=player;
        baseline=sentSignature;
        current.dirty=signature(snapshot())!==sentSignature;
        persist();lastError='';
        if(current.dirty)schedule();
      })
      .catch(error=>{
        lastError=error.message;
        if(error.status===409)conflict();
        throw error;
      }).finally(()=>{flight=null;});
    await flight;
  }
  async function start(){
    if(sandboxResources)throw new Error('Turn off Sandbox in Settings to connect this village.');
    await api('health');
    const village=snapshot();
    const session=await api('account','POST',{village});
    link={key:session.key,player:session.player,dirty:false};
    baseline=signature(village);phase='online';lastError='';persist();notify();
  }
  async function signIn(raw){
    const key=raw.trim().toLowerCase();
    if(!/^[a-f0-9]{64}$/.test(key))throw new Error('Paste the full private sign-in key.');
    const session=await api('session','GET',undefined,key);
    acceptSession(session,key,true);
  }
  async function recover(){
    const session=await api('session');
    acceptSession(session,link.key,true);
  }
  async function disconnect(){
    if(flight)await flight.catch(()=>{});
    if(link?.dirty||phase==='conflict')backup();
    clearTimeout(timer);timer=0;
    link=null;phase='offline';lastError='';baseline='';persist();
  }
  async function attack(friend,chart,id){
    if(editSession||selection)throw new Error('Finish editing your layout before launching a raid.');
    await flush();
    if(link.dirty)await flush();
    const connected=link;
    const raid=api('friends/'+friend+'/raid','POST',{id,revision:connected.player.revision,chart});
    flight=raid.then(session=>acceptSession(session)).catch(error=>{
      if(error.status===409)conflict();
      throw error;
    }).finally(()=>{flight=null;});
    await flight;
    return (await raid).result;
  }
  function exportVillage(useBackup=false){
    const raw=useBackup?localStorage.getItem(backupKey):JSON.stringify(snapshot());
    if(!raw)throw new Error('A village backup is unavailable.');
    const url=URL.createObjectURL(new Blob([raw],{type:'application/json'})),anchor=document.createElement('a');
    anchor.href=url;anchor.download=useBackup?'frontier-village-backup.json':'frontier-village.json';anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function importVillage(file){
    if(!file||file.size>384*1024)throw new Error('Choose a Frontier Islands village file under 384 KB.');
    let raw;
    try{raw=JSON.parse(await file.text());}catch{throw new Error('Choose a valid Frontier Islands village file.');}
    if(!validateVillage(raw))throw new Error('This village save could not be opened.');
    if(link)throw new Error('Sign out before importing a village.');
    backup();replaceVillage(raw);
  }
  function boot(){
    if(!hostEligible)return;
    if(link)baseline=signature(snapshot());
    const refresh=()=>{if(!document.hidden)check().catch(error=>{lastError=error.message;});};
    refresh();
    setInterval(refresh,45000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',refresh);
    window.addEventListener('pagehide',()=>{
      if(link?.dirty&&phase==='online')flush({keepalive:true}).catch(()=>{});
    });
  }
  return {
    hostEligible,boot,notify,check,flush,start,signIn,recover,disconnect,attack,exportVillage,importVillage,api,
    get link(){return link;},get phase(){return phase;},get lastError(){return lastError;},
    hasBackup:()=>!!localStorage.getItem(backupKey)
  };
})();
globalThis.CloudVillage=CloudVillage;
