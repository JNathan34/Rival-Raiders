const FriendNetworkUI=(()=>{
  const onlineEdition='https://rivalraiders.plexpoint.uk/';
  const cloud=CloudVillage;
  let googleScript;
  const e=value=>UI.escape(String(value));
  const action=(label,id,style='',iconName='')=>'<button type="button" class="ui-button '+style+'" data-friend-action="'+id+'">'+(iconName?icon(iconName,22):'')+e(label)+'</button>';
  const submit=(label,style='primary')=>'<button type="submit" class="ui-button '+style+'">'+e(label)+'</button>';
  function panel(title,html,wide=false){
    const privacy=title==='Friends'||title==='Link Google account'?
      '<footer class="friends-footer"><a class="ui-button friends-privacy" href="'+(cloud.hostEligible?'/privacy.html':onlineEdition+'privacy.html')+'" target="_blank" rel="noopener noreferrer">'+icon('shield',19)+'Privacy policy</a></footer>':'';
    UI.modal(title,'<section class="friends-content"><p class="friends-feedback" role="status" hidden></p>'+html+privacy+'</section>',[],'friends');
    if(wide)$('dialogPanel').classList.add('friends-wide');
    return $('panelbody').querySelector('.friends-content');
  }
  function notice(root,message,error=false){
    const target=root.querySelector('.friends-feedback');
    target.textContent=message;
    target.hidden=!message;
    target.classList.toggle('error',error);
  }
  function control(root,id,callback){
    root.querySelector('[data-friend-action="'+id+'"]').onclick=()=>work(root,callback);
  }
  function form(root,id,callback){
    root.querySelector('#'+id).onsubmit=event=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      work(root,()=>callback(data));
    };
  }
  async function work(root,callback){
    const controls=[...root.querySelectorAll('button,input')].filter(node=>!node.disabled&&!node.readOnly);
    controls.forEach(node=>{node.disabled=true;});
    notice(root,'');
    try{await callback();}
    catch(error){if(root.isConnected)notice(root,error.message,true);}
    finally{controls.forEach(node=>{node.disabled=false;});}
  }
  function loadGoogle(){
    if(globalThis.google?.accounts?.id)return Promise.resolve(globalThis.google.accounts.id);
    return googleScript??=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='https://accounts.google.com/gsi/client';script.async=true;
      const fail=()=>{
        clearTimeout(timeout);script.remove();googleScript=null;
        reject(new Error('Google sign-in could not load. Try again.'));
      };
      const timeout=setTimeout(fail,12000);
      script.onerror=fail;
      script.onload=()=>{
        const google=globalThis.google?.accounts?.id;
        if(!google){fail();return;}
        clearTimeout(timeout);resolve(google);
      };
      document.head.append(script);
    });
  }
  async function renderGoogle(root,linkExisting=false){
    const button=root.querySelector('.friends-google-button');
    const retry=root.querySelector('[data-friend-action="retry-google"]');
    retry.hidden=true;button.textContent='Loading Google sign-in…';
    try{
      const [google,{clientId,nonce}]=await Promise.all([loadGoogle(),cloud.api('auth/google/challenge','POST',{link:linkExisting})]);
      if(!root.isConnected||!UI.isModalOpen())return;
      button.textContent='';
      google.initialize({client_id:clientId,nonce,ux_mode:'popup',callback:({credential})=>{
        if(!root.isConnected||!UI.isModalOpen())return;
        button.hidden=true;
        work(root,async()=>{
          try{
            await cloud.signInWithGoogle(credential,nonce,linkExisting);
            if(root.isConnected&&UI.isModalOpen())await showFriends();
          }catch(error){
            button.textContent='';retry.hidden=false;
            throw error;
          }
        });
      }});
      const width=Math.min(340,Math.floor(button.clientWidth));
      google.renderButton(button,{size:'large',theme:'filled_blue',text:'signin_with',shape:'pill',width});
    }catch(error){
      if(root.isConnected){button.textContent='';retry.hidden=false;notice(root,error.message,true);}
    }
  }
  const googleControls=()=>'<div class="friends-section friends-google"><div class="friends-google-button" aria-live="polite"></div>'+
    action('Retry Google sign-in','retry-google','ghost')+'</div>';
  function setupGoogle(root,linkExisting=false){
    control(root,'retry-google',()=>{
      root.querySelector('.friends-google-button').hidden=false;
      return renderGoogle(root,linkExisting);
    });
    return renderGoogle(root,linkExisting);
  }
  function linkGoogle(){
    const root=panel('Link Google account','<p>Choose the Google account you use for Google Play. Once linked, it opens this village on your other devices.</p>'+
      googleControls()+'<div class="friends-actions">'+action('Back to friends','back')+'</div>');
    control(root,'back',showFriends);
    return setupGoogle(root,true);
  }
  function guests(available,googleEnabled=false){
    const html=available?
      '<p>Save this village online to play it across devices and visit friends.</p>'+
      (googleEnabled?googleControls():'<p>Google sign-in is temporarily unavailable.</p>'):
      '<p>Open Rival Raiders online to sign in and visit friends.</p>'+
      '<a class="ui-button primary" href="'+onlineEdition+'" target="_blank" rel="noopener noreferrer">Open online edition</a>';
    const root=panel('Friends',html);
    if(googleEnabled)setupGoogle(root);
  }
  function villageStatus(){
    if(cloud.phase==='conflict')return 'Cloud save needs attention';
    if(cloud.lastError)return cloud.lastError;
    if(cloud.phase==='offline')return 'Waiting for connection';
    return cloud.link.dirty?'Saving to the cloud…':'Cloud save up to date';
  }
  function refreshSyncStatus(){
    const node=$('friends-sync-status');
    if(node&&cloud.link&&!node.closest('.friends-content').querySelector('[data-friend-action="recover"]')&&cloud.phase==='conflict'){
      showFriends();return;
    }
    if(node&&cloud.link)node.textContent=villageStatus();
  }
  async function copy(root,id,success){
    const field=root.querySelector('#'+id);
    field.focus();field.select();
    try{await navigator.clipboard.writeText(field.value);notice(root,success);}
    catch{notice(root,'Selected. Use your device’s copy command.');}
  }
  function row(friend){
    const key=friend.id;
    const status=friend.status==='accepted'?'Headquarters level '+friend.hq:friend.status==='received'?'Wants to add you':'Request sent';
    const main=friend.status==='received'?action('Accept','accept-'+key,'primary'):friend.status==='accepted'?action('Scout','scout-'+key,'primary','map'):'';
    const removeLabel=friend.status==='accepted'?'Remove':friend.status==='received'?'Decline':'Cancel request';
    return '<article class="friend-row"><div><strong>'+e(friend.name)+'</strong><small>'+status+'</small></div><div class="friends-actions">'+main+action(removeLabel,'remove-'+key,'ghost')+'</div></article>';
  }
  async function showFriends(){
    const initial=panel('Friends','<p role="status">Opening your friends list…</p>');
    try{
      await cloud.check();
      const [{friends},{google,googleLinked}]=await Promise.all([cloud.api('friends'),cloud.api('auth/methods')]);
      if(!initial.isConnected)return;
      const linkActions=google&&!googleLinked?action('Link Google account','link-google'):'';
      const signOut=googleLinked?action('Sign out','signout','ghost'):'';
      const root=panel('Friends',
        '<div class="friends-account"><div><strong id="friends-sync-status">'+e(villageStatus())+'</strong><small>'+
        (googleLinked?'Google account linked. Share your friend code to connect.':'Share your friend code to connect.')+'</small></div>'+
        '<div class="friends-field"><input id="friends-code" value="'+e(cloud.link.player.friendCode)+'" aria-label="Your friend code" readonly>'+
        action('Copy code','copy-code')+'</div></div>'+
        '<div class="friends-actions">'+(cloud.phase==='conflict'?action('Load cloud village','recover','primary'):action('Sync now','sync'))+
        linkActions+action('Raid log','raids')+'</div>'+
        '<div class="friends-section"><h3>Add a friend</h3><form id="friends-add">'+
        '<label for="friends-add-code">Friend code</label><div class="friends-field"><input id="friends-add-code" name="code" placeholder="8 characters" required maxlength="10" autocapitalize="characters" autocomplete="off" spellcheck="false">'+submit('Send request')+'</div></form>'+
        '<small>Accepted friends can scout your saved village and raid for a share of exposed resources.</small></div>'+
        '<div class="friends-list">'+(friends.length?friends.map(row).join(''):'<p>No friends yet.</p>')+'</div>'+
        (signOut?'<div class="friends-actions">'+signOut+'</div>':''));
      control(root,'copy-code',()=>copy(root,'friends-code','Friend code copied.'));
      if(linkActions)control(root,'link-google',linkGoogle);
      control(root,'raids',()=>showRaids(root));
      if(signOut)control(root,'signout',async()=>{await cloud.disconnect();await open();});
      if(cloud.phase==='conflict'){
        control(root,'recover',()=>{
          UI.modal('Load cloud village?','<p>Open the latest online village on this device? A copy of this device’s progress is kept locally.</p>',[
            {label:'Cancel',onClick:showFriends},
            {label:'Load village',primary:true,onClick:async()=>{
              try{await cloud.recover();await showFriends();}catch(error){toast(error.message);}
            }}
          ],'friends');
        });
      }else control(root,'sync',async()=>{await cloud.flush();if(root.isConnected)await showFriends();});
      form(root,'friends-add',async data=>{
        await cloud.api('friends','POST',{code:data.get('code')});
        if(root.isConnected)await showFriends();
      });
      for(const friend of friends){
        if(friend.status==='accepted')control(root,'scout-'+friend.id,()=>showBase(root,friend.id));
        if(friend.status==='received')control(root,'accept-'+friend.id,async()=>{
          await cloud.api('friends/'+friend.id+'/accept','POST');if(root.isConnected)await showFriends();
        });
        control(root,'remove-'+friend.id,async()=>{
          await cloud.api('friends/'+friend.id,'DELETE');if(root.isConnected)await showFriends();
        });
      }
    }catch(error){
      if(!initial.isConnected)return;
      const canSignOut=cloud.link.method==='google';
      const root=panel('Friends','<div class="friends-actions">'+action('Retry','retry','primary')+(canSignOut?action('Sign out','signout'):'')+'</div>');
      notice(root,error.message,true);
      control(root,'retry',showFriends);
      if(canSignOut)control(root,'signout',async()=>{await cloud.disconnect();await open();});
    }
  }
  const hasAttackSquad=()=>state.landingCraft.some(craft=>{
    const troop=landingTroops[craft.squad?.type];
    return (!craft.buildEndsAt||craft.buildEndsAt<=Date.now())&&troop?.damage&&troop.unlock<=state.level;
  });
  async function showBase(previous,friend){
    const { name,base,cost,availableAt,chart }=await cloud.api('friends/'+friend+'/base');
    if(!previous.isConnected)return;
    const cooldown=Math.ceil((availableAt-Date.now())/60000);
    const reason=cooldown>0?'Island recovering · '+cooldown+' min':
      cloud.phase==='conflict'?'Load your latest cloud village to raid.':sandboxResources?'Turn off Sandbox to raid.':
      !hasAttackSquad()?'Load attacking troops onto a landing craft first.':
      state.res.gold<cost?'You need more gold to raid.':'';
    const root=panel(name,
      '<div class="friends-base-meta"><strong>Headquarters level '+base.hq+'</strong><small>'+base.buildings.length+' buildings</small></div>'+
      '<canvas class="friends-chart" width="720" height="432" role="img" aria-label="Scouted layout of '+e(name)+'"></canvas>'+
      '<p aria-live="polite">'+(reason?e(reason):'Raids use your currently loaded squads. A failed raid can cost troops.')+'</p>'+
      '<div class="friends-actions">'+action('Friends','back')+action('Scout again','refresh','ghost')+
      '<button type="button" class="ui-button gold" data-friend-action="attack" '+(reason?'disabled':'')+'>'+
      'Attack '+icon('gold',23)+e(cost.toLocaleString())+'</button></div>',true);
    control(root,'back',showFriends);
    control(root,'refresh',()=>showBase(root,friend));
    let requestId;
    control(root,'attack',async()=>{
      requestId??=crypto.randomUUID();
      const result=await cloud.attack(friend,chart,requestId);
      if(root.isConnected)showResult(name,result);
    });
    drawBase(root.querySelector('canvas'),base);
  }
  function drawBase(canvas,base){
    const ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const roads=new Set(base.paths),buildings=base.buildings.filter(b=>Object.hasOwn(types,b.type));
    const left=Math.min(...buildings.map(b=>b.x))-3,top=Math.min(...buildings.map(b=>b.y))-3;
    const right=Math.max(...buildings.map(b=>b.x+types[b.type].size))+3;
    const bottom=Math.max(...buildings.map(b=>b.y+types[b.type].size))+3;
    const [midX,midY]=iso((left+right)/2,(top+bottom)/2);
    const span=right-left+bottom-top,ratio=Math.min((w-35)/(span*32),(h-54)/(span*16+105),1);
    const background=ctx.createLinearGradient(0,0,w,h);
    background.addColorStop(0,'#13566f');background.addColorStop(1,'#258c92');
    ctx.fillStyle=background;ctx.fillRect(0,0,w,h);
    ctx.translate(w/2-midX*ratio,h/2-midY*ratio+15);ctx.scale(ratio,ratio);
    for(let x=left;x<right;x++)for(let y=top;y<bottom;y++){
      const surface=land(x,y),a=iso(x,y),b=iso(x+1,y),c=iso(x+1,y+1),d=iso(x,y+1);
      if(!surface)continue;
      const color=roads.has(x+','+y)?'#dcb879':surface===1?'#ecd294':rand(x,y,122)>.5?'#84b64d':'#8abd50';
      poly(ctx,[a,b,c,d],color);
      ctx.strokeStyle=color;ctx.lineWidth=1;ctx.stroke();
    }
    const cache=new Map(),sorted=buildings.sort((a,b)=>a.x+a.y+types[a.type].size-b.x-b.y-types[b.type].size);
    for(const b of sorted){
      const size=types[b.type].size,[x,y]=iso(b.x+size/2,b.y+size/2);
      if(b.building){
        ctx.fillStyle='#e0b270';ctx.beginPath();ctx.ellipse(x,y,size*21,size*10,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#8d5e37';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x-7,y+4);ctx.lineTo(x-7,y-17);
        ctx.lineTo(x+7,y-17);ctx.lineTo(x+7,y+4);ctx.stroke();
        continue;
      }
      try{
        const model=modelSprite(b.type,b.l,'full',2,{rotation:b.r},cache);
        ctx.fillStyle='#2c4d2a43';ctx.beginPath();ctx.ellipse(x+7,y+2,size*24,size*11,0,0,Math.PI*2);ctx.fill();
        ctx.drawImage(model.cv,x+model.x,y+model.y,model.w,model.h);
      }catch{
        ctx.fillStyle='#275c4e';ctx.fillRect(x-7,y-14,14,14);
      }
    }
  }
  function showResult(name,result){
    const root=panel(result.won?'Raid won':'Raid repelled',
      '<p>'+e(result.won?'You defeated '+name+'.':name+' held the line.')+'</p>'+
      (result.casualties?'<p>'+result.casualties+' troops lost.</p>':'')+
      '<div class="friends-section"><h3>Raid loot</h3>'+
      UI.costMarkup(result.loot,{reward:true,freeLabel:'No loot collected'})+'</div>'+
      '<div class="friends-actions">'+action('Back to friends','back','primary')+'</div>');
    control(root,'back',showFriends);
  }
  async function showRaids(previous){
    const { raids }=await cloud.api('raids');
    if(!previous.isConnected)return;
    const root=panel('Raid log',
      '<div class="friends-list">'+(raids.length?raids.map(r=>
        '<article class="friend-row"><div><strong>'+e(r.incoming?'Defense against '+r.name:'Raid on '+r.name)+'</strong>'+
        '<small>'+e(new Date(r.at).toLocaleString())+' · '+(r.incoming?(r.won?'Base raided':'Defended'):(r.won?'Victory':'Repelled'))+'</small></div>'+
        UI.costMarkup(r.loot,{reward:true,freeLabel:'No loot'})+'</article>').join(''):'<p>No raids yet.</p>')+'</div>'+
      '<div class="friends-actions">'+action('Back to friends','back','primary')+'</div>');
    control(root,'back',showFriends);
  }
  async function open(){
    if(cloud.link){await showFriends();return;}
    if(!cloud.hostEligible){guests(false);return;}
    const root=panel('Friends','<p role="status">Connecting to Rival Raiders…</p>');
    const status=await cloud.api('health').catch(()=>null);
    if(root.isConnected)guests(!!status?.multiplayer,status?.google);
  }
  return {open,refreshSyncStatus};
})();
