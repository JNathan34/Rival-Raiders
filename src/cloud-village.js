const CloudVillage=(()=>{
  const linkKey=SAVE+'-cloud';
  const hostEligible=location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname);
  let link=null,phase='offline',baseline='',timer=0,suppressed=false,flight=null,lastError='';
  let retryAt=0,retryDelay=2000,verified=false,legacyKey=null,generation=0;
  let sending=null,loading=null,signInFlight=null,switching=false,reopen=false,loadCycle=0,playSession=null;
  let redeeming=false,creativeClanUnlockAt=null;
  let raidProtectionUntil=null,lastPlayInput=-Infinity,idlePromptPending=false,presenceReply=0,presenceRequest=0;
  const idleWarningMs=30_000,activityWindowMs=8_000;
  function hideIdlePrompt(){
    const dialog=$('idlePrompt');
    if(dialog?.open)dialog.close();
  }
  function updateIdlePrompt(){
    if(!verified||!link||!villageRunning||villageLoading||document.hidden||phase==='paused'||raidProtectionUntil===null)return;
    const dialog=$('idlePrompt');
    const remaining=raidProtectionUntil-performance.now();
    if(!dialog.open&&(remaining>idleWarningMs||activePlayInput()))return;
    if(!dialog.open){
      $('idlePromptError').hidden=true;
      dialog.showModal();
    }
    const text=remaining>0
      ?'Raid protection ends in '+Math.ceil(remaining/1000)+'s if you stay idle.'
      :'Raid protection has ended. Your base can be attacked while you’re away.';
    if($('idlePromptMessage').textContent!==text)$('idlePromptMessage').textContent=text;
  }
  const activePlayInput=()=>performance.now()-lastPlayInput<activityWindowMs||BattleView.playingLive?.();
  function recordPlayInput(event){
    if(!event.isTrusted||event.repeat||document.hidden||!link||!villageRunning||villageLoading||
      phase==='paused'||$('idlePrompt').open)return;
    if(event.type==='keydown'&&['Meta','Control','Alt','Shift','Tab','Escape'].includes(event.key))return;
    lastPlayInput=performance.now();
  }
  async function continuePlaying(event){
    if(!event.isTrusted||idlePromptPending)return;
    const button=$('idleContinue'),errorLabel=$('idlePromptError'),issued=generation;
    idlePromptPending=button.disabled=true;
    errorLabel.hidden=true;
    try{
      const session=await api('island/revision','GET',undefined,null,false,true);
      if(issued!==generation)return;
      lastPlayInput=performance.now();
      hideIdlePrompt();
      if(link&&(session.island!==link.island||session.player.revision!==link.player.revision))reload();
    }catch(error){
      if(issued===generation){
        errorLabel.textContent=error.message;errorLabel.hidden=false;
      }
    }finally{
      idlePromptPending=button.disabled=false;
      if($('idlePrompt').open)button.focus({preventScroll:true});
    }
  }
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
    village.pathMaterialsVersion=1;
    village.landscapeVersion=1;
    village.wallStorageVersion=1;
    village.buildingStorageVersion=1;
    if(!village.paths)village.paths=[...savedVillagePaths()];
    return village;
  }
  function signature(village){
    const {lastTick,cloudWrite,...progress}=village;
    progress.buildings=progress.buildings.map(({lastProducedAt,...b})=>b);
    return JSON.stringify(progress);
  }
  async function api(path,method='GET',body,credential=null,keepalive=false,confirmPlay=false){
    const issued=generation,requestId=++presenceRequest,startedAt=performance.now();
    const headers={};
    if(credential)headers.Authorization='Bearer '+credential;
    if(playSession)headers['X-Play-Session']=playSession;
    if(path==='island/revision'&&!document.hidden&&(confirmPlay||(!$('idlePrompt').open&&activePlayInput())))
      headers['X-Play-Activity']='1';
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
    if(issued===generation&&requestId>presenceReply){
      const remaining=response.headers.get('X-Raid-Protection-Ms');
      if(remaining!=null&&Number.isFinite(Number(remaining))){
        presenceReply=requestId;
        raidProtectionUntil=startedAt+Math.max(0,Number(remaining));
      }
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
      return previous?.l!==craft.l||previous?.squad?.type!==craft.squad?.type||
        previous?.squad?.count!==craft.squad?.count;
    });
    const gunboatChanged=['l','upgradeTo','buildEndsAt','jobDuration']
      .some(key=>session.village.gunboat?.[key]!==loaded.gunboat[key]);
    const troopBalanceChanged=session.village.troopBalance!==loaded.troopBalance;
    const productionChanged=session.village.productionRevision!==loaded.productionRevision;
    const headquartersProgressionChanged=session.village.buildingProgressionRevision===3;
    const experienceChanged=loaded.playerXp!==session.village.playerXp;
    const creativeStorageChanged=creative&&resourceKeys.some(key=>loaded.res[key]!==session.village.res[key]);
    const shipJobs=[...loaded.landingCraft,loaded.gunboat];
    const pendingCreativeWork=creative&&(loaded.buildings.some(job=>job.buildEndsAt)||shipJobs.some(job=>job.buildEndsAt));
    const completedCraftWork=shipJobs.some(craft=>craft.buildEndsAt&&craft.buildEndsAt<=Date.now());
    const savedBuildings=new Map(session.village.buildings.map(b=>[b?.id,b]));
    const retiredBuildingsRemoved=session.village.buildings.some(b=>types[b.type]?.retired);
    const defensePlacementChanged=loaded.buildings.some(b=>isBarracksDefense(b.type)&&b.l!==savedBuildings.get(b.id)?.l);
    const defenseChanged=defensePlacementChanged||
      JSON.stringify(loaded.defenseLevels)!==JSON.stringify(session.village.defenseLevels)||
      loaded.defenseResearch?.endsAt<=Date.now()||creative&&!!loaded.defenseResearch||
      loaded.buildings.some(b=>isBarracksDefense(b.type)&&!!b.upgradeTo&&
        (b.buildEndsAt<=Date.now()||b.upgradeTo<=(loaded.defenseLevels?.[b.type]??1)));
    // An outpost-only map can also start its daily timer or lose an island during loading.
    const checkTribute=Object.keys(loaded.archipelago.camps).length>0||
      Object.keys(loaded.archipelago.outposts).length>0||!session.village.archipelago?.villages;
    const originalProgress=headquartersProgressionChanged||troopBalanceChanged||productionChanged||deckChanged||gunboatChanged||experienceChanged||creativeStorageChanged||pendingCreativeWork||completedCraftWork||defenseChanged||retiredBuildingsRemoved||checkTribute?signature({
      ...loaded,landingCraft:deckChanged?previousCraft:loaded.landingCraft,
      buildingProgressionRevision:headquartersProgressionChanged?session.village.buildingProgressionRevision:loaded.buildingProgressionRevision,
      troopBalance:session.village.troopBalance,
      productionRevision:session.village.productionRevision,
      gunboat:gunboatChanged?session.village.gunboat:loaded.gunboat,
      playerXp:session.village.playerXp,
      res:creativeStorageChanged?session.village.res:loaded.res,
      buildings:defensePlacementChanged||retiredBuildingsRemoved?session.village.buildings:loaded.buildings,
      defenseLevels:defenseChanged?session.village.defenseLevels:loaded.defenseLevels,
      defenseResearch:defenseChanged?session.village.defenseResearch:loaded.defenseResearch,
      archipelago:checkTribute?{...loaded.archipelago,camps:session.village.archipelago?.camps,villages:session.village.archipelago?.villages}:loaded.archipelago
    }):null;
    const changedIsland=link&&link.island!==session.island;
    suppressed=true;
    try{
      sandboxResources=creative;
      creativeClanUnlockAt=creative&&Number.isFinite(session.clanUnlockAt)?session.clanUnlockAt:null;
      if(changedIsland){
        UI.closeModal();ArchipelagoView.close();
        resourceFlights.length=0;clearingEffects.length=0;
      }
      state=loaded;
      syncLookups();markWorld();A.clearSelection();
      advanceSimulation();ui(false);if(resetView||changedIsland)centerCamera();
    }finally{suppressed=false;}
    link={island:session.island,player:session.player,dirty:false};
    if('lastDefense' in session||changedIsland||resetView)ActivityLog.updateDefenseNotice(session);
    playSession=session.playSession??playSession;
    phase='online';lastError='';retryAt=0;retryDelay=2000;
    baseline=originalProgress??signature(snapshot());refreshStatus();
    if(originalProgress!==null)notify();
  }
  function lock(message){
    hideIdlePrompt();raidProtectionUntil=null;lastPlayInput=-Infinity;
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
    hideIdlePrompt();raidProtectionUntil=null;lastPlayInput=-Infinity;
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
    UI.closeModal();UI.closeCatalog?.();BattleView.close();ArchipelagoView.close();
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
  function schedule(deferMs=0){
    if(!verified||phase!=='online'||flight||!link?.dirty||switching)return;
    clearTimeout(timer);
    const delay=Math.max(deferMs,retryAt-Date.now());
    timer=setTimeout(()=>{
      timer=0;
      flush().catch(()=>{});
    },delay);
  }
  function notify(immediate=true,deferMs=0){
    // Timer-driven production and jobs are projected from their saved times on
    // every device. Only player actions create a new cloud revision.
    if(!immediate||suppressed||!verified||!link||!baseline||phase==='conflict'||phase==='paused')return;
    const village=snapshot(),current=signature(village);
    if(current===baseline&&!link.dirty)return;
    link.change=crypto.randomUUID();link.dirty=true;refreshStatus();
    if(!deferMs&&!flight&&retryAt<=Date.now())void flush().catch(()=>{});
    else schedule(deferMs);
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
    ActivityLog.updateDefenseNotice(session);
    if(session.island!==link.island||session.player.revision!==link.player.revision){
      const remote=await api('island');
      if(staleCheck())return;
      if(acknowledgePreviousWrite(remote)){
        phase='online';refreshStatus();schedule();return;
      }
      if(link.dirty){conflict();return;}
      if(editSession||selection)return;
      acceptSession(remote,false);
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
        seed.archipelago=normalizeArchipelago(seed.archipelago,seed.buildings,Date.now(),BUILDING_PROGRESSION_REVISION,true);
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
  async function runPlayerRaid(target,step,body){
    if(!verified||link?.island!=='survival'||redeeming||switching||loading||editSession||selection)
      throw new Error('Wait for your Survival island to finish loading.');
    const issued=generation;
    redeeming=true;
    try{
      await flush();
      if(!verified||issued!==generation)throw new Error('Your play session changed.');
      const send=()=>api('chart/opponent/'+encodeURIComponent(target)+'/'+step,'POST',
        {...body,revision:link.player.revision});
      // A response may disappear after the debit or settlement committed.
      // Reuse the receipt. Never issue another paid launch to recover it.
      let data;
      try{data=await send();}
      catch(error){
        if(error.status&&error.status<500||!verified||issued!==generation)throw error;
        await new Promise(resolve=>setTimeout(resolve,500));
        if(!verified||issued!==generation)throw error;
        data=await send();
      }
      if(!verified||issued!==generation)throw new Error('Your play session changed.');
      acceptSession({...data,island:'survival'},false);
      return data;
    }finally{redeeming=false;}
  }
  async function claimVillageReward(path,body,origin,signInMessage,islandMessage,present=null){
    if(!verified||!link)throw new Error(signInMessage);
    if(link.island!=='survival')throw new Error(islandMessage);
    if(editSession||selection)throw new Error('Save or cancel your layout first.');
    if(redeeming||switching||loading)throw new Error('Wait for your island to finish loading.');
    const issued=generation;
    redeeming=true;
    try{
      if(path==='reward-codes/redeem'&&advanceSimulation())save(false);
      await flush();
      if(!verified||issued!==generation)throw new Error('Your play session changed. Try again here.');
      const session=await api(path,'POST',{...body,revision:link.player.revision});
      if(!verified||issued!==generation)throw new Error('Your play session changed. Check your cloud save.');
      let display=null;
      try{display=present?.(session.reward);}catch(error){console.warn('Gift display failed',error);}
      const endsAt=session.replayed||session.reward.boost||session.reward.item?0:
        queueRewardFlights(session.reward,display?.origin??origin,display?.delay??0);
      acceptSession(session,false);
      GameAudio.play('reward');
      return {reward:session.reward,endsAt};
    }catch(error){
      if(issued===generation&&error.status===409&&!error.code)conflict();
      throw error;
    }finally{
      redeeming=false;
    }
  }
  async function redeemRewardCode(code,requestId,origin){
    const {reward}=await claimVillageReward('reward-codes/redeem',{code,requestId},origin,'Sign in to redeem a code.','Switch to Survival to redeem codes.');
    return reward;
  }
  async function claimOwnerGift(requestId){
    const {reward}=await claimVillageReward('owner-gift',{requestId},null,'Sign in to claim your gift.','Switch to Survival to claim your gift.');
    return reward;
  }
  function claimFriendGift(id,requestId,expectedReward,origin,present){
    return claimVillageReward('friends/gifts/'+id+'/open',{requestId,expectedReward},origin,'Sign in to claim gifts.','Switch to Survival to claim gifts.',present);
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
        ActivityLog.updateDefenseNotice(session);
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
    const idle=$('idlePrompt');
    idle.addEventListener('cancel',event=>event.preventDefault());
    idle.addEventListener('keydown',event=>event.stopPropagation());
    $('idleContinue').onclick=event=>void continuePlaying(event);
    for(const event of ['pointerdown','keydown','wheel','click'])document.addEventListener(event,recordPlayInput,{capture:true,passive:true});
    setInterval(updateIdlePrompt,1000);
    setInterval(refresh,4000);
    setInterval(()=>void FriendNetworkUI.refreshNotifications(),8000);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){reopen=true;loadCycle++;leave();}
      else if(reopen){reopen=false;updateIdlePrompt();if(phase==='setup')refresh();else if(!$('idlePrompt').open)reload();}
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
    hostEligible,boot,notify,check,flush,signInWithGoogle,recover,disconnect,api,checkSignIn,switchIsland,runPlayerRaid,redeemRewardCode,claimOwnerGift,claimFriendGift,
    get verified(){return verified;},get refreshing(){return !!loading||switching;},get redeeming(){return redeeming;},get legacyKey(){return legacyKey;},
    get link(){return link;},get phase(){return phase;},get lastError(){return lastError;},
    get creativeClansUnlocked(){return creativeClanUnlockAt!==null&&creativeClanUnlockAt<=Date.now();}
  };
})();
globalThis.CloudVillage=CloudVillage;
