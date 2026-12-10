const FriendNetworkUI=(()=>{
  const onlineEdition='https://frontier-islands-multiplayer.jacobnathan1718.workers.dev/';
  const cloud=CloudVillage;
  const e=value=>UI.escape(String(value));
  const action=(label,id,style='',iconName='')=>'<button type="button" class="ui-button '+style+'" data-friend-action="'+id+'">'+(iconName?icon(iconName,22):'')+e(label)+'</button>';
  const submit=(label,style='primary')=>'<button type="submit" class="ui-button '+style+'">'+e(label)+'</button>';
  function panel(title,html,wide=false){
    UI.modal(title,'<section class="friends-content"><p class="friends-feedback" role="status" hidden></p>'+html+'</section>',[],'friends');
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
  function transferTools(root){
    control(root,'export',()=>cloud.exportVillage());
    const file=root.querySelector('#friends-import');
    if(file)file.onchange=()=>work(root,async()=>{
      await cloud.importVillage(file.files[0]);
      notice(root,'Village imported.');
    });
    if(cloud.hasBackup())control(root,'backup',()=>cloud.exportVillage(true));
  }
  const backupButton=()=>cloud.hasBackup()?action('Download village backup','backup','ghost'):'';
  function transferMarkup(allowImport){
    return '<div class="friends-actions">'+action('Export village','export','ghost')+
      (allowImport?'<label class="friends-import">Import village<input id="friends-import" type="file" accept=".json,application/json"></label>':'')+
      backupButton()+'</div>';
  }
  function guests(available){
    const html=available?
      '<p>Save this village online to play it across devices and visit friends.</p>'+
      action('Connect this village','connect','primary','friends')+
      '<div class="friends-section"><h3>Already connected on another device?</h3>'+
      '<form id="friends-signin"><label for="friends-key">Private sign-in key</label>'+
      '<div class="friends-field"><input id="friends-key" name="key" type="password" autocomplete="off" spellcheck="false" maxlength="64" required>'+submit('Sign in')+'</div>'+
      '<small>Signing in loads your cloud village. This device’s village is backed up first.</small></form></div>':
      '<p>Open Frontier Islands online to connect a village. You can export your current village here, then import it in the online edition.</p>'+
      '<a class="ui-button primary" href="'+onlineEdition+'" target="_blank" rel="noopener noreferrer">Open online edition</a>';
    const root=panel('Friends',html+transferMarkup(true));
    if(available){
      control(root,'connect',async()=>{await cloud.start();if(root.isConnected)showKey(true);});
      form(root,'friends-signin',async data=>{await cloud.signIn(data.get('key'));if(root.isConnected)await showFriends();});
    }
    transferTools(root);
  }
  function villageStatus(){
    if(cloud.phase==='conflict')return 'Cloud save needs attention';
    if(cloud.lastError)return cloud.lastError;
    if(cloud.phase==='offline')return 'Waiting for connection';
    return cloud.link.dirty?'Changes saved on this device. Sync pending.':'Cloud save up to date';
  }
  async function copy(root,id,success){
    const field=root.querySelector('#'+id);
    field.focus();field.select();
    try{await navigator.clipboard.writeText(field.value);notice(root,success);}
    catch{notice(root,'Selected. Use your device’s copy command.');}
  }
  function showKey(firstTime=false){
    const root=panel('Private sign-in key',
      '<p>'+ (firstTime?'Your cloud village is ready. ':'')+'Keep this key somewhere safe. Enter it on another device to open your village. Anyone with the key can access your account.</p>'+
      '<label for="friends-private">Your key</label><div class="friends-field"><input id="friends-private" type="text" value="'+e(cloud.link.key)+'" readonly autocomplete="off" spellcheck="false">'+
      action('Copy key','copy','primary')+'</div><div class="friends-actions">'+action('Back to friends','back','')+'</div>');
    control(root,'copy',()=>copy(root,'friends-private','Private key copied.'));
    control(root,'back',showFriends);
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
      const { friends }=await cloud.api('friends');
      if(!initial.isConnected)return;
      const root=panel('Friends',
        '<div class="friends-account"><div><strong>'+e(villageStatus())+'</strong><small>Share your friend code to connect.</small></div>'+
        '<div class="friends-field"><input id="friends-code" value="'+e(cloud.link.player.friendCode)+'" aria-label="Your friend code" readonly>'+
        action('Copy code','copy-code')+'</div></div>'+
        '<div class="friends-actions">'+(cloud.phase==='conflict'?action('Load cloud village','recover','primary'):action('Sync now','sync'))+
        action('Sign-in key','key')+action('Raid log','raids')+'</div>'+
        '<div class="friends-section"><h3>Add a friend</h3><form id="friends-add">'+
        '<label for="friends-add-code">Friend code</label><div class="friends-field"><input id="friends-add-code" name="code" placeholder="8 characters" required maxlength="10" autocapitalize="characters" autocomplete="off" spellcheck="false">'+submit('Send request')+'</div></form>'+
        '<small>Accepted friends can scout your saved village and raid for a share of exposed resources.</small></div>'+
        '<div class="friends-list">'+(friends.length?friends.map(row).join(''):'<p>No friends yet.</p>')+'</div>'+
        '<div class="friends-actions">'+backupButton()+action('Sign out','signout','ghost')+'</div>');
      control(root,'copy-code',()=>copy(root,'friends-code','Friend code copied.'));
      control(root,'key',showKey);
      control(root,'raids',()=>showRaids(root));
      control(root,'signout',async()=>{await cloud.disconnect();guests(true);});
      if(cloud.phase==='conflict'){
        control(root,'recover',()=>{
          UI.modal('Load cloud village?','<p>The latest online village will open here. You can download this device’s backup from Friends.</p>',[
            {label:'Cancel',onClick:showFriends},
            {label:'Load village',primary:true,onClick:async()=>{
              try{await cloud.recover();await showFriends();}catch(error){toast(error.message);}
            }}
          ],'friends');
        });
      }else control(root,'sync',async()=>{await cloud.flush();if(root.isConnected)await showFriends();});
      if(cloud.hasBackup())control(root,'backup',()=>cloud.exportVillage(true));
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
      const root=panel('Friends','<div class="friends-actions">'+action('Retry','retry','primary')+action('Sign out','signout')+backupButton()+'</div>');
      notice(root,error.message,true);
      control(root,'retry',showFriends);
      control(root,'signout',async()=>{await cloud.disconnect();guests(true);});
      if(cloud.hasBackup())control(root,'backup',()=>cloud.exportVillage(true));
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
    const root=panel('Friends','<p role="status">Connecting to Frontier Islands…</p>');
    let available=true;
    try{await cloud.api('health');}catch{available=false;}
    if(root.isConnected)guests(available);
  }
  return {open};
})();
