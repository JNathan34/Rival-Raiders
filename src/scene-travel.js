const SceneTravel=(()=>{
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const ready=()=>villageRunning&&!villagePaused&&!villageLoading;
  const offscreen=['translateX(-100%)','translateX(100%) scaleX(-1)'];
  const covered=['translateX(0)','translateX(0) scaleX(-1)'];
  let active=null,painted=false;

  function cancel(){
    if(!active)return;
    const trip=active;
    active=null;
    trip.cover.hidden=true;
    trip.animations.forEach(animation=>animation.cancel());
  }
  function arrive(trip){
    const change=trip.change;
    trip.change=null;
    if(ready())change?.();
  }
  function skip(){
    if(!active)return;
    try{arrive(active);}finally{cancel();}
  }
  function animate(trip,from,to,duration,easing){
    const previous=trip.animations;
    trip.animations=trip.panels.map((panel,i)=>panel.animate(
      [{transform:from[i]},{transform:to[i]}],{duration,easing,fill:'both'}));
    previous.forEach(animation=>animation.cancel());
    return Promise.all(trip.animations.map(animation=>animation.finished));
  }
  async function play(trip){
    try{
      await animate(trip,offscreen,covered,280,'cubic-bezier(.38,0,.56,1)');
      if(active!==trip)return;
      arrive(trip);
      // Give the newly opened scene a frame to draw behind the closed clouds.
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      if(active!==trip)return;
      await animate(trip,covered,offscreen,340,'cubic-bezier(.3,0,.24,1)');
    }catch(error){
      if(active===trip){arrive(trip);console.error(error);}
    }finally{
      if(active===trip)cancel();
    }
  }
  function go(change){
    if(active||!ready())return;
    const cover=$('travelClouds'),panels=Array.from(cover.children);
    if(document.hidden||reducedMotion.matches||panels.some(panel=>typeof panel.animate!=='function')){
      change();return;
    }
    if(!painted){
      panels.forEach((panel,i)=>ArchipelagoArt.paintTravelCloud(panel,67+i*41));
      painted=true;
    }
    active={cover,panels,change,animations:[]};
    cover.hidden=false;
    void play(active);
  }
  window.addEventListener('keydown',event=>{
    if(!active||event.altKey||event.ctrlKey||event.metaKey)return;
    event.preventDefault();event.stopImmediatePropagation();
  },true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)skip();});
  reducedMotion.addEventListener('change',event=>{if(event.matches)skip();});
  return {go,cancel};
})();
