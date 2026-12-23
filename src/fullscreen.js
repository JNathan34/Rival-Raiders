// Set the viewport before the loading screen paints and listen for its first tap.
const gameDisplay=(()=>{
 // The release TWA supplies a fragment, never sent to the server. This is
 // only a presentation hint. It grants no authentication or permissions.
 const androidGame=/^#rr-android=[a-f0-9-]{36}$/.test(location.hash);
 const mobile=matchMedia('(pointer: coarse)');
 const standalone=matchMedia('(display-mode: standalone)');
 const immersive=matchMedia('(display-mode: fullscreen)');
 const touchDevice=()=>mobile.matches||navigator.standalone===true;
 const fullscreen=()=>!!document.fullscreenElement||immersive.matches;
 let attempted=false,entering=false,sideways=false,onLayoutChange;

 function updateLayout(){
  const next=!androidGame&&touchDevice()&&innerHeight>innerWidth;
  if(next===sideways)return;
  sideways=next;
  document.documentElement.classList.toggle('sideways-game',sideways);
  onLayoutChange?.();
 }

 async function lockLandscape(){
  if(androidGame||document.hidden||!touchDevice()||!(fullscreen()||standalone.matches||navigator.standalone))return;
  try{await window.screen?.orientation?.lock?.('landscape');}catch{}
 }
 async function enterFullscreen(event){
  if(document.hidden||attempted||entering||!touchDevice()||fullscreen()||!document.fullscreenEnabled)return;
  if(!event.isTrusted||event.type==='pointerup'&&event.pointerType==='mouse')return;
  if(!(navigator.userActivation?.isActive??true))return;
  const root=document.documentElement;
  if(typeof root.requestFullscreen!=='function')return;
  attempted=entering=true;
  try{await root.requestFullscreen({navigationUI:'hide'});}
  catch{}finally{entering=false;}
 }
 updateLayout();
 window.addEventListener('resize',updateLayout);
 mobile.addEventListener('change',updateLayout);
 immersive.addEventListener('change',updateLayout);
 window.screen?.orientation?.addEventListener?.('change',updateLayout);
 if(!androidGame)for(const type of ['pointerup','touchend','click'])document.addEventListener(type,enterFullscreen,{capture:true,passive:true});
 document.addEventListener('fullscreenchange',()=>{
  updateLayout();
  void lockLandscape();
 });
 document.addEventListener('visibilitychange',()=>{
  // A new visit can enter fullscreen again. Exiting while playing is respected.
  if(document.hidden)attempted=false;
  else{updateLayout();void lockLandscape();}
 });
 window.addEventListener('pageshow',event=>{if(event.persisted)attempted=false;updateLayout();});
 void lockLandscape();
 return {
  androidGame,
  get sideways(){return sideways;},
  onLayoutChange(callback){onLayoutChange=callback;}
 };
})();
