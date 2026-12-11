const CloudVillage=(()=>{
  const linkKey=SAVE+'-cloud';
  const hostEligible=location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname);
  let link=null,phase='offline',baseline='',timer=0,suppressed=false,flight=null,lastError='';
  let retryAt=0,retryDelay=2000,verified=false,legacyKey=null,generation=0;
  let sending=null,loading=null,signInFlight=null,switching=false,reopen=false,loadCycle=0,playSession=null;
  let redeeming=false;
  function refreshStatus(){UI.updateCloudRecovery();}
  function removeBrowserSaves(){
    try{
      const stored=JSON.parse(localStorage.getItem(linkKey));
      if(/^[a-f0-9]{64}$/.test(stored?.key))legacyKey=stored.key;
    }catch{}
    try{
      for(let i=localStorage.length-1;i>=0;i--){
        const key=localStorage.key(i);
        if(/^frontier-strategy-v(?:09|10|11)(?:-|$)/.test(key))localStorage.removeItem(key);
      }
    }catch{}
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
  async function api(path,method='GET',body,credential=null,keepalive=false){
    const issued=generation;
    const headers={};
    if(credential)headers.Authorization='Bearer '+credential;
    if(playSession)headers['X-Play-Session']=playSession;
    if(body)headers['Content-Type']='application/json';
    const encoded=body?JSON.stringify(body):undefined;
    let response;
    try{
      response=await fetch('/api/'+path,{method,headers,body:encoded,cache:'no-store',
        keepalive:keepalive&&!!encoded&&new Blob([encoded]).size<60000,signal:AbortSignal.timeout(12000)});
    }catch{throw new Error('Connection lost. Reconnect to save your village and continue.');}
    if(!response.headers.get('Content-Type')?.includes('application/json'))throw new Error('Open the Cloudflare edition to use multiplayer.');
    const data=await response.json();
    if(!response.ok){
      if(issued===generation){
        if(data.code==='PLAY_SESSION_MOVED')pause();
        else if(response.status===401&&verified&&!path.startsWith('auth/')){
          lock('Your Google session has ended. Sign in again to play.');
        }
      }
      throw Object.assign(new Error(data.error||'Multiplayer request failed.'),{status:response.status,code:data.code});
    }
    return data;
  }
  function conflict(){
    if(!verified)return;
    phase='conflict';clearTimeout(timer);timer=0;
    lastError='A newer village save is online. Load it to continue.';
    refreshStatus();
  }
  function acknowledge(player,write,sentSignature){
    delete link.pending;
    link.player=player;
    baseline=sentSignature;
    link.dirty=write.change?link.change!==write.change:signature(snapshot())!==sentSignature;
    lastError='';retryAt=0;retryDelay=2000;
    refreshStatus();
  }
  // A PUT can reach the server even if the page closes before its response.
  function acknowledgePreviousWrite(session){
    const pending=link.pending;
    if(session.island!==link.island||!pending||session.village.cloudWrite!==pending.id||session.player.revision<=pending.revision||
      session.player.revision>pending.revision+(pending.previousWrite?2:1))return false;
    acknowledge(session.player,pending,signature(session.village));
    return true;
  }
  function reconcilePreviousWrite(session){
    if(session.island!==link.island)return false;
    if(acknowledgePreviousWrite(session))return true;
    const pending=link.pending;
    if(pending?.previousWrite&&session.player.revision===pending.revision+1&&session.village.cloudWrite===pending.previousWrite){
      link.player=session.player;
    }else if(link.player.revision!==session.player.revision)return false;
    if(!pending?.change||pending.change!==link.change)delete link.pending;
    refreshStatus();
    return true;
  }
  function acceptSession(session,resetView=true){
    if(editSession||selection)throw new Error('Finish editing your layout before loading a village.');
    const creative=session.island==='creative';
    const loaded=validateVillage(session.village,false,creative);
    if(!loaded)throw new Error('This village save could not be opened.');
    const previousCraft=session.village.landingCraft;
    const deckChanged=Array.isArray(previousCraft)&&loaded.landingCraft.some(craft=>{
      const previous=previousCraft.find(item=>item?.berth===craft.berth);
      return previous?.l!==craft.l||previous?.squad?.count>(craft.squad?.count||0);
    });
    const gunboatChanged=['l','upgradeTo','buildEndsAt','jobDuration']
      .some(key=>session.village.gunboat?.[key]!==loaded.gunboat[key]);
    const troopBalanceChanged=session.village.troopBalance!==loaded.troopBalance;
    const productionChanged=session.village.productionRevision!==loaded.productionRevision;
    const headquartersProgressionChanged=session.village.buildingProgressionRevision===3;
    const shipJobs=[...loaded.landingCraft,loaded.gunboat];
    const pendingCreativeWork=creative&&(loaded.buildings.some(job=>job.buildEndsAt)||shipJobs.some(job=>job.buildEndsAt));
    const completedCraftWork=shipJobs.some(craft=>craft.buildEndsAt&&craft.buildEndsAt<=Date.now());
    const hasCamps=Object.keys(loaded.archipelago.camps).length>0;
    const originalProgress=headquartersProgressionChanged||troopBalanceChanged||productionChanged||deckChanged||gunboatChanged||pendingCreativeWork||completedCraftWork||hasCamps?signature({
      ...loaded,landingCraft:deckChanged?previousCraft:loaded.landingCraft,
      buildingProgressionRevision:headquartersProgressionChanged?session.village.buildingProgressionRevision:loaded.buildingProgressionRevision,
      troopBalance:session.village.troopBalance,
      productionRevision:session.village.productionRevision,
      gunboat:gunboatChanged?session.village.gunboat:loaded.gunboat,
      archipelago:hasCamps?{...loaded.archipelago,camps:session.village.archipelago?.camps}:loaded.archipelago
    }):null;
    const changedIsland=link&&link.island!==session.island;
    suppressed=true;
    try{
      sandboxResources=creative;
      if(changedIsland){
        UI.closeModal();ArchipelagoView.close();
        resourceFlights.length=0;clearingEffects.length=0;
      }
      state=loaded;
      syncLookups();markWorld();A.clearSelection();
      advanceSimulation();ui(false);if(resetView||changedIsland)centerCamera();
    }finally{suppressed=false;}
    link={island:session.island,player:session.player,dirty:false};
    playSession=session.playSession??playSession;
    phase='online';lastError='';retryAt=0;retryDelay=2000;
    baseline=originalProgress??signature(snapshot());refreshStatus();
    if(originalProgress!==null)notify();
  }
  function lock(message){
    verified=false;generation++;loadCycle++;phase='offline';
    clearTimeout(timer);timer=0;link=null;sending=null;flight=null;lastError='';retryAt=0;playSession=null;
    setVillagePaused(false);
    stopVillage();
    sandboxResources=false;
    state=fresh();syncLookups();markWorld();
    FriendNetworkUI.requireSignIn(message);
  }
  function pause(){
    if(phase==='paused')return;
    verified=true;generation++;loadCycle++;phase='paused';
    clearTimeout(timer);timer=0;sending=null;flight=null;
    $('devicePauseError').hidden=true;
    setVillagePaused(true);
  }
  async function devicePauseAction(action){
    const play=$('devicePlayHere'),signOut=$('deviceSignOut'),errorLabel=$('devicePauseError');
    play.disabled=signOut.disabled=true;
    errorLabel.hidden=true;
    try{await action();}
    catch(error){
      if(phase==='paused'){errorLabel.textContent=error.message;errorLabel.hidden=false;}
    }finally{
      play.disabled=signOut.disabled=false;
      if(phase==='paused')play.focus({preventScroll:true});
    }
  }
  async function playHere(){
    const session=await api('play/claim','POST');
    const unsaved=link?.dirty&&(!link.pending||link.pending.id!==session.village?.cloudWrite);
    if(selection||editSession)cancelPlacement(false);
    editSession=null;
    UI.closeModal();UI.closeCatalog?.();ArchipelagoView.close();
    await resumeSession(session);
    if(villageRunning&&phase==='online'){
      finishVillageLoading();
      $('settingsButton').focus({preventScroll:true});
      if(unsaved)toast('The latest cloud save was loaded. Changes awaiting sync were discarded.');
    }
  }
  async function resumeSession(session){
    legacyKey=null;
    generation++;verified=true;
    if(session.profileRequired){
      stopVillage();
      link=null;playSession=session.playSession;phase='setup';
      setVillagePaused(false);
      showVillageLoading();
      $('loadingMeter').hidden=true;
      FriendNetworkUI.requireProfile();
      return;
    }
    acceptSession(session);
    if(villagePaused)setVillagePaused(false);
    await FriendNetworkUI.loadProfile().catch(()=>{});
    if(!verified||phase==='paused')return;
    startVillage();
    schedule();
  }
  function schedule(){
    if(!verified||phase!=='online'||flight||!link?.dirty||switching)return;
    clearTimeout(timer);
    const delay=Math.max(0,retryAt-Date.now());
    timer=setTimeout(()=>{
      timer=0;
      flush().catch(()=>{});
    },delay);
  }
  function notify(immediate=true){
    // Timer-driven production and jobs are projected from their saved times on
    // every device. Only player actions create a new cloud revision.
    if(!immediate||suppressed||!verified||!link||!baseline||phase==='conflict'||phase==='paused')return;
    const village=snapshot(),current=signature(village);
    if(current===baseline&&!link.dirty)return;
    link.change=crypto.randomUUID();link.dirty=true;refreshStatus();
    if(!flight&&retryAt<=Date.now())void flush().catch(()=>{});
    else schedule();
  }
  async function check(){
    if(phase==='setup'){
      const issued=generation,session=await api('island/revision');
      if(issued===generation&&!session.profileRequired)await checkSignIn();
      return;
    }
    if(!verified||!link||switching||phase==='paused')return;
    if(phase==='conflict'||flight){
      await api('island/revision');
      return;
    }
    const currentLink=link,revision=link.player.revision;
    const session=await api('island/revision');
    const staleCheck=()=>loading||switching||(redeeming&&phase!=='offline')||link!==currentLink||link.player.revision!==revision||flight||phase==='conflict'||phase==='paused';
    if(staleCheck())return;
    if(session.island!==link.island||session.player.revision!==link.player.revision){
      const remote=await api('island');
      if(staleCheck())return;
      if(acknowledgePreviousWrite(remote)){
        phase='online';refreshStatus();schedule();return;
      }
      if(link.dirty){conflict();return;}
      if(editSession||selection)return;
      acceptSession(remote,false);
      if(typeof toast==='function')toast('Cloud village updated');
    }else{
      if(phase==='offline'){
        phase='online';schedule();
      }
      lastError='';refreshStatus();
    }
  }
  async function push(previous=null,direct=false){
    const issued=generation;
    if(link.pending&&!previous&&!direct){
      const remote=await api('island');
      if(!verified||issued!==generation)return;
      if(!reconcilePreviousWrite(remote)){
        conflict();throw new Error(lastError);
      }
    }
    if(!link.dirty)return;
    const village=snapshot(),sentSignature=signature(village);
    const write=!previous&&link.pending?.change===link.change&&link.pending?.change?link.pending:
      {id:crypto.randomUUID(),change:link.change,revision:link.player.revision,previousWrite:previous?.id};
    village.cloudWrite=write.id;
    link.pending=write;sending=write;
    refreshStatus();
    try{
      const {player}=await api('save','PUT',{island:link.island,revision:write.revision,village,previousWrite:write.previousWrite},null,true);
      if(verified&&issued===generation&&link?.pending===write)acknowledge(player,write,sentSignature);
    }catch(error){if(link?.pending===write)throw error;}
    finally{if(sending===write)sending=null;}
  }
  function send(previous,direct=false){
    const issued=generation;
    const task=push(previous,direct).catch(error=>{
      if(!verified||issued!==generation)throw error;
      lastError=error.message;
      if(error.status===409)conflict();
      else if(phase!=='conflict'){
        retryAt=Date.now()+retryDelay;
        retryDelay=Math.min(30000,retryDelay*2);
        if(!document.hidden&&!loading&&!redeeming&&(!error.status||error.status>=500))showVillageLoading(lastError,reload);
      }
      refreshStatus();
      throw error;
    }).finally(()=>{if(flight===task){flight=null;schedule();}});
    flight=task;
    return task;
  }
  async function flush(){
    if(!verified||!link)throw new Error('Sign in with Google first.');
    clearTimeout(timer);timer=0;
    if(phase==='offline')await check();
    if(phase==='conflict')throw new Error(lastError);
    if(phase!=='online')throw new Error('Cloud save is temporarily unavailable.');
    while(verified&&phase==='online'&&(flight||link?.dirty)){
      clearTimeout(timer);timer=0;
      await (flight||send());
    }
    if(phase==='paused')throw new Error('Your account is playing on another device.');
  }
  async function signInWithGoogle(credential,nonce,linkExisting){
    if(!linkExisting&&(editSession||selection))throw new Error('Finish editing your layout before signing in.');
    if(linkExisting&&!legacyKey)throw new Error('This browser has no older account to link.');
    if(verified)throw new Error('Sign out before switching accounts.');
    const body={credential,nonce,link:linkExisting};
    if(!linkExisting)body.village=fresh();
    await api('auth/google','POST',body,linkExisting?legacyKey:null);
    // Verify that the browser actually kept the session cookie before entering.
    await checkSignIn();
  }
  async function recover(){
    const issued=generation;
    const session=await api('island');
    if(issued===generation)acceptSession(session);
  }
  async function switchIsland(island){
    if(!verified||!link||island===link.island||switching||loading||redeeming)return;
    if(editSession||selection){toast('Save or cancel your layout first.');return;}
    const creative=island==='creative',issued=generation;
    let retry=false;
    switching=true;
    showVillageLoading(creative?'Opening your Creative island…':'Opening your Survival island…');
    try{
      await flush();
      if(!verified||issued!==generation)return;
      const body={island};
      if(creative){
        const seed=fresh();
        seed.buildings=seed.buildings.filter(b=>b.type==='hq');
        seed.landingCraft=[];
        seed.paths=[];
        seed.profile.name='Creative Island';
        body.seed=seed;
      }
      const session=await api('island','PUT',body);
      if(verified&&issued===generation)acceptSession(session);
    }catch(error){
      if(!verified||issued!==generation)return;
      if(!error.status&&phase!=='conflict'){
        retry=true;
        showVillageLoading(error.message,reload);
        return;
      }
      toast(error.message);
    }finally{
      switching=false;
      if(verified&&issued===generation){
        if(!retry)finishVillageLoading();
        schedule();
      }
    }
  }
  async function disconnect(){
    if(link?.dirty&&phase==='online')await flush();
    if(flight)await flight;
    await api('auth/sign-out','POST',{},null);
    lock('Signed out. Sign in with Google to play.');
  }
  async function redeemRewardCode(code,requestId,origin){
    if(!verified||!link)throw new Error('Sign in to redeem a code.');
    if(link.island!=='survival')throw new Error('Switch to Survival to redeem codes.');
    if(editSession||selection)throw new Error('Save or cancel your layout first.');
    if(redeeming||switching||loading)throw new Error('Wait for your island to finish loading.');
    const issued=generation;
    redeeming=true;
    try{
      await flush();
      if(!verified||issued!==generation)throw new Error('Your play session changed. Try again here.');
      const session=await api('reward-codes/redeem','POST',{code,requestId,revision:link.player.revision});
      if(!verified||issued!==generation)throw new Error('Your play session changed. Check your cloud save.');
      if(!session.replayed)queueRewardFlights(session.reward,origin);
      acceptSession(session,false);
      GameAudio.play('reward');
      return session.reward;
    }catch(error){
      if(issued===generation&&error.status===409&&!error.code)conflict();
      throw error;
    }finally{
      redeeming=false;
    }
  }
  async function checkSignIn(){
    if(!hostEligible){lock();return;}
    if(phase==='paused')return;
    if(signInFlight)return signInFlight;
    showVillageLoading();
    signInFlight=api('island').then(resumeSession).catch(error=>{
      if(error.status===401)lock();
      else if(phase!=='paused')showVillageLoading(error.message,checkSignIn);
    }).finally(()=>{signInFlight=null;});
    return signInFlight;
  }
  function reload(){
    if(!verified||!villageRunning||document.hidden||switching||redeeming||phase==='paused')return;
    if(loading?.cycle===loadCycle)return;
    const cycle=loadCycle,started=performance.now();
    showVillageLoading();
    const current=()=>verified&&cycle===loadCycle&&!document.hidden;
    loading={cycle};
    void (async()=>{
      try{
        if(phase!=='conflict'&&(flight||link.dirty)){
          try{await flush();}catch(error){if(phase!=='conflict')throw error;}
        }
        if(!current())return;
        // Keep the artwork visible through a normal tab return, then read
        // the latest revision after the other device has had time to save.
        await new Promise(resolve=>setTimeout(resolve,Math.max(0,280-(performance.now()-started))));
        if(!current())return;
        const session=await api('island');
        if(!current())return;
        if(phase==='conflict'||session.island!==link.island||session.player.revision!==link.player.revision){
          const unsaved=link.dirty;
          // A draft or open panel may refer to the old island's layout.
          if(selection||editSession)cancelPlacement(false);
          editSession=null;UI.closeModal();ArchipelagoView.close();
          acceptSession(session,false);
          if(unsaved)toast('A newer cloud save was loaded. Unsaved changes were discarded.');
        }
        await FriendNetworkUI.loadProfile().catch(()=>{});
        if(!current())return;
        advanceSimulation();ui(false);
        loading=null;
        finishVillageLoading();
      }catch(error){
        if(current())showVillageLoading(error.message,reload);
      }finally{if(loading?.cycle===cycle)loading=null;}
    })();
  }
  function leave(){
    if(!verified||!villageRunning)return;
    if(!link?.dirty||phase!=='online')return;
    if(!flight){
      const pending=link.pending;
      if(pending&&!pending.previousWrite&&pending.change!==link.change)void send(pending).catch(()=>{});
      else if(pending?.change&&pending.change===link.change)void send(null,true).catch(()=>{});
      else void flush().catch(()=>{});
      return;
    }
    if(sending&&!sending.previousWrite&&sending.change!==link.change){
      // Include changes made after the in-flight snapshot in a request that
      // can reach the server even when this document no longer runs callbacks.
      void send(sending).catch(()=>{});
    }
  }
  function boot(){
    removeBrowserSaves();
    void checkSignIn();
    if(!hostEligible)return;
    $('devicePlayHere').onclick=()=>void devicePauseAction(playHere);
    $('deviceSignOut').onclick=()=>void devicePauseAction(disconnect);
    $('devicePause').addEventListener('keydown',event=>{
      if(event.key==='Tab'){
        const first=$('devicePlayHere'),last=$('deviceSignOut');
        if(!first.disabled&&event.shiftKey&&document.activeElement===first){
          event.preventDefault();last.focus();
        }else if(!first.disabled&&!event.shiftKey&&document.activeElement===last){
          event.preventDefault();first.focus();
        }
      }
      event.stopPropagation();
    });
    const refresh=()=>{
      if(!document.hidden&&(!villageLoading||phase==='setup'))check().catch(error=>{lastError=error.message;});
    };
    setInterval(refresh,4000);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){reopen=true;loadCycle++;leave();}
      else if(reopen){reopen=false;if(phase==='setup')refresh();else reload();}
    });
    window.addEventListener('online',()=>{
      if(phase==='paused')return;
      retryAt=0;
      if(phase==='setup')refresh();
      else if(villageLoading&&!loading){if(villageRunning)reload();else void checkSignIn();}
      else{refresh();schedule();}
    });
    window.addEventListener('pagehide',leave);
    window.addEventListener('pageshow',event=>{if(event.persisted)reload();});
  }
  return {
    hostEligible,boot,notify,check,flush,signInWithGoogle,recover,disconnect,api,checkSignIn,switchIsland,redeemRewardCode,
    get verified(){return verified;},get refreshing(){return !!loading||switching;},get redeeming(){return redeeming;},get legacyKey(){return legacyKey;},
    get link(){return link;},get phase(){return phase;},get lastError(){return lastError;}
  };
})();
globalThis.CloudVillage=CloudVillage;
