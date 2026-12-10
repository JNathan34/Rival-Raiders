const CloudVillage=(()=>{
  const linkKey=SAVE+'-cloud',backupKey=SAVE+'-cloud-backup';
  const hostEligible=location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname);
  let link=null,phase='offline',baseline='',timer=0,suppressed=false,flight=null,lastError='';
  let urgent=false,retryAt=0,retryDelay=2000;
  function refreshStatus(){FriendNetworkUI.refreshSyncStatus();}
  try{
    const stored=JSON.parse(localStorage.getItem(linkKey));
    if((stored?.method==='google'||/^[a-f0-9]{64}$/.test(stored?.key))&&Number.isInteger(stored.player?.revision))link=stored;
  }catch{}

  function persist(){
    if(link)localStorage.setItem(linkKey,JSON.stringify(link));
    else localStorage.removeItem(linkKey);
    refreshStatus();
  }
  function snapshot(){
    const village=deepCopy(state);
    if(!village.paths)village.paths=[...savedVillagePaths()];
    return village;
  }
  function signature(village){
    const {lastTick,cloudWrite,...progress}=village;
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
    refreshStatus();
  }
  function acknowledge(player,sentSignature){
    delete link.pending;
    link.player=player;
    baseline=sentSignature;
    link.dirty=signature(snapshot())!==sentSignature;
    lastError='';retryAt=0;retryDelay=2000;
    persist();
  }
  // A PUT can reach the server even if the page closes before its response.
  function acknowledgePreviousWrite(session){
    const pending=link.pending;
    if(!pending||session.player.revision!==pending.revision+1||session.village.cloudWrite!==pending.id)return false;
    acknowledge(session.player,signature(session.village));
    urgent=link.dirty;
    return true;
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
  function acceptSession(session,key=link?.key,keepBackup=false,method=link?.method){
    if(keepBackup)backup();
    replaceVillage(session.village);
    link={player:session.player,key,method,dirty:false};
    phase='online';lastError='';urgent=false;retryAt=0;retryDelay=2000;
    baseline=signature(snapshot());persist();
  }
  function schedule(){
    if(phase!=='online'||flight||!link?.dirty)return;
    if(timer&&!urgent)return;
    clearTimeout(timer);
    const delay=Math.max(retryAt-Date.now(),urgent?0:20000);
    timer=setTimeout(()=>{
      timer=0;
      flush().catch(()=>{});
    },delay);
  }
  function notify(immediate=true){
    if(suppressed||!link||!baseline||phase==='conflict'||sandboxResources)return;
    if(!link.dirty){
      if(signature(snapshot())===baseline)return;
      link.dirty=true;persist();
    }
    urgent ||= immediate;
    schedule();
  }
  async function check(){
    if(!link||phase==='conflict'||flight||sandboxResources)return;
    const currentLink=link,revision=link.player.revision,starting=signature(snapshot());
    const session=await api('revision');
    const staleCheck=()=>link!==currentLink||link.player.revision!==revision||flight||phase==='conflict'||sandboxResources;
    if(staleCheck())return;
    if(session.player.revision!==link.player.revision){
      const remote=await api('session');
      if(staleCheck())return;
      if(acknowledgePreviousWrite(remote)){
        phase='online';refreshStatus();schedule();return;
      }
      if(link.dirty||signature(snapshot())!==starting){conflict();return;}
      if(editSession||selection)return;
      acceptSession(remote);
      if(typeof toast==='function')toast('Cloud village updated');
    }else{
      if(phase==='offline'){
        phase='online';baseline=starting;
        if(link.dirty){urgent=true;schedule();}
        else notify();
      }
      lastError='';refreshStatus();
    }
  }
  async function push(options){
    if(link.pending){
      const remote=await api('session');
      if(!acknowledgePreviousWrite(remote)&&remote.player.revision!==link.player.revision){
        conflict();throw new Error(lastError);
      }
    }
    if(!link.dirty)return;
    const village=snapshot(),sentSignature=signature(village);
    urgent=false;
    village.cloudWrite=crypto.randomUUID();
    link.pending={id:village.cloudWrite,revision:link.player.revision};
    persist();
    const {player}=await api('save','PUT',{revision:link.player.revision,village},link.key,options.keepalive);
    acknowledge(player,sentSignature);
  }
  async function flush(options={}){
    if(!link)throw new Error('Connect your village first.');
    if(sandboxResources)throw new Error('Turn off Sandbox in Settings to sync or raid.');
    clearTimeout(timer);timer=0;
    if(phase==='offline')await check();
    if(phase==='conflict')throw new Error(lastError);
    if(phase!=='online')throw new Error('Cloud save is temporarily unavailable.');
    if(flight){
      await flight;
      if(link?.dirty)return flush(options);
      return;
    }
    if(!link.dirty)return;
    flight=push(options)
      .catch(error=>{
        lastError=error.message;
        if(error.status===409)conflict();
        else if(phase!=='conflict'){
          urgent=true;
          retryAt=Date.now()+retryDelay;
          retryDelay=Math.min(30000,retryDelay*2);
        }
        refreshStatus();
        throw error;
      }).finally(()=>{flight=null;schedule();});
    await flight;
  }
  async function signInWithGoogle(credential,nonce,linkExisting){
    if(sandboxResources)throw new Error('Turn off Sandbox in Settings before signing in.');
    if(!linkExisting&&(editSession||selection))throw new Error('Finish editing your layout before signing in.');
    if(linkExisting&&!link)throw new Error('Sign in to the village before linking it to Google.');
    if(!linkExisting&&link)throw new Error('Sign out before switching accounts.');
    const body={credential,nonce,link:linkExisting};
    if(!linkExisting)body.village=snapshot();
    const session=await api('auth/google','POST',body);
    if(!linkExisting)acceptSession(session,null,true,'google');
  }
  async function recover(){
    const session=await api('session');
    acceptSession(session,link.key,true);
  }
  async function disconnect(){
    if(link?.dirty&&phase!=='conflict')await flush();
    if(flight)await flight;
    if(link?.dirty||phase==='conflict')backup();
    if(link?.method==='google')await api('auth/sign-out','POST',{},null);
    clearTimeout(timer);timer=0;
    link=null;phase='offline';lastError='';baseline='';urgent=false;retryAt=0;persist();
  }
  async function attack(friend,chart,id){
    if(editSession||selection)throw new Error('Finish editing your layout before launching a raid.');
    await flush();
    while(urgent&&link.dirty)await flush();
    const connected=link;
    const raid=api('friends/'+friend+'/raid','POST',{id,revision:connected.player.revision,chart});
    flight=raid.then(session=>acceptSession(session)).catch(error=>{
      if(error.status===409)conflict();
      throw error;
    }).finally(()=>{flight=null;schedule();});
    await flight;
    return (await raid).result;
  }
  function boot(){
    if(!hostEligible)return;
    if(link)baseline=signature(snapshot());
    const refresh=()=>{if(!document.hidden)check().catch(error=>{lastError=error.message;});};
    refresh();
    setInterval(refresh,45000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',()=>{
      retryAt=0;refresh();
      if(link?.dirty){urgent=true;schedule();}
    });
    window.addEventListener('pagehide',()=>{
      if(link?.dirty&&phase==='online')flush({keepalive:true}).catch(()=>{});
    });
  }
  return {
    hostEligible,boot,notify,check,flush,signInWithGoogle,recover,disconnect,attack,api,
    get link(){return link;},get phase(){return phase;},get lastError(){return lastError;}
  };
})();
globalThis.CloudVillage=CloudVillage;
