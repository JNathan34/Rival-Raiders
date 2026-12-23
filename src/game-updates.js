const GameUpdates=(()=>{
  const currentVersion='__RIVAL_RAIDERS_BUILD__';
  const announcement='A game update is available.';
  const notice=$('gameUpdateNotice'),status=$('gameUpdateStatus');
  const reloadButton=$('gameUpdateReload'),laterButton=$('gameUpdateLater');
  const updateReloadKey='rival-raiders-update-reload';
  let checking=false,reloading=false,loadingUpdate=false;
  try{
    loadingUpdate=sessionStorage.getItem(updateReloadKey)==='1';
    if(loadingUpdate)sessionStorage.removeItem(updateReloadKey);
  }catch{}

  async function check(){
    if(checking||reloading||document.hidden)return;
    checking=true;
    try{
      const response=await fetch('/api/version',{cache:'no-store',signal:AbortSignal.timeout(6000)});
      if(!response.ok)return;
      const {version}=await response.json();
      if(typeof version!=='string'||!/^[a-f0-9]{64}$/.test(version))return;
      notice.hidden=version===currentVersion;
      if(!notice.hidden)status.textContent=announcement;
    }catch{
      // The game can still open if the version check is unavailable.
    }finally{checking=false;}
  }

  async function reload(){
    if(reloading||editSession||placement||BattleView.opened()||UI.isModalOpen())return;
    reloading=true;
    reloadButton.disabled=laterButton.disabled=true;
    const link=CloudVillage.link;
    if(link?.dirty){
      const layer=$('interfaceLayer'),wasInert=layer.inert,worldWasInert=canvas.inert;
      layer.inert=canvas.inert=true;
      status.textContent='Saving your village…';
      try{
        await CloudVillage.flush();
        if(link!==CloudVillage.link||link.dirty)throw new Error('Village save is still pending');
      }catch{
        layer.inert=wasInert||villageLoading||villagePaused;
        canvas.inert=worldWasInert;
        status.textContent='Your village couldn’t save. Reconnect and try Reload again.';
        reloadButton.disabled=laterButton.disabled=false;
        reloading=false;
        return;
      }
    }
    try{sessionStorage.setItem(updateReloadKey,'1');}catch{}
    location.reload();
  }

  function start(){
    if(!CloudVillage.hostEligible)return;
    reloadButton.onclick=()=>void reload();
    laterButton.onclick=()=>{notice.hidden=true;};
    document.addEventListener('visibilitychange',check);
    window.addEventListener('pageshow',event=>{if(event.persisted)void check();});
    window.addEventListener('online',check);
    window.addEventListener('focus',check);
    void check();
  }
  return {
    start,
    get loadingTitle(){return loadingUpdate?'Updating Rival Raiders':null;},
    finishLoading(){loadingUpdate=false;}
  };
})();
