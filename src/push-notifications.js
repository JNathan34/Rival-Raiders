const GamePush = (() => {
 const path='/api/push';
 const supported=()=>window.isSecureContext && 'serviceWorker' in navigator &&
   'PushManager' in window && 'Notification' in window;
 async function request(method,data){
  const result=await fetch(path,{method,cache:'no-store',credentials:'same-origin',
   ...(data?{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(10000)});
  if(!result.ok)throw new Error(result.status===401?'Sign in to turn on alerts.':'Phone alerts are unavailable right now.');
  return result.json();
 }
 function announce(panel, msg){panel.querySelector('[role=status]').textContent=msg;}
 async function mount(panel){
  if(!panel)return;
  const fields=[...panel.querySelectorAll('[data-push-pref]')],change=panel.querySelector('[data-push-save]'),
    disable=panel.querySelector('[data-push-disable]');
  if(!supported()){announce(panel,'Phone alerts require a supported secure browser such as Chrome on Android.');return;}
  let registration,config,sub;
  try{
   config=await request('GET');
   if(!config.available){announce(panel,'Phone alerts are not available yet.');return;}
   await navigator.serviceWorker.register('/rr-push-sw.js',{scope:'/'});
   registration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Browser alerts did not initialise.')),8000))]);
   sub=await registration.pushManager.getSubscription();
   let saved=sub?await request('PUT',{endpoint:sub.endpoint}):null;
   if(saved?.prefs)for(const field of fields)field.checked=Boolean(saved.prefs&Number(field.dataset.pushPref));
   announce(panel,saved?.prefs?'Alerts are on for this browser.':'Alerts are off for this browser.');
   disable.disabled=!saved?.prefs;
  }catch(error){announce(panel,error.message||'Phone alerts could not load.');return;}
  change.disabled=false;
  change.onclick=async()=>{
   const prefs=fields.reduce((sum,field)=>sum+(field.checked?Number(field.dataset.pushPref):0),0);
   if(!prefs){announce(panel,'Select at least one alert type, or choose Turn off.');return;}
   change.disabled=disable.disabled=true;
   let created=false;
   try{
    if((Notification.permission==='default'?await Notification.requestPermission():Notification.permission)!=='granted')
      throw new Error('Allow notifications in this browser’s site settings first.');
    if(!sub){
     const publicKey=Uint8Array.from(atob(config.publicKey.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
     sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey});
     created=true;
    }
    await request('POST',{subscription:sub.toJSON(),prefs});
    announce(panel,'Alerts are on for this browser.');disable.disabled=false;
   }catch(error){
    if(created){try{await sub.unsubscribe();}catch{}sub=null;}
    announce(panel,error.message||'Phone alerts could not be enabled.');
    try{disable.disabled=!(sub&&(await request('PUT',{endpoint:sub.endpoint})).prefs);}catch{}
   }finally{change.disabled=false;}
  };
  disable.onclick=async()=>{
   change.disabled=disable.disabled=true;
   try{
    if(sub){
     await request('DELETE',{endpoint:sub.endpoint});
     try{await sub.unsubscribe();}catch{}
     sub=null;
    }
    announce(panel,'Alerts are off for this browser.');
   }catch(error){announce(panel,error.message||'Could not turn off alerts.');disable.disabled=false;}
   finally{change.disabled=false;}
  };
 }
 return {mount};
})();
