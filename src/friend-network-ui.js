const FriendNetworkUI=(()=>{
  const onlineEdition='https://rivalraiders.plexpoint.uk/';
  const cloud=CloudVillage;
  let googleScript,ownProfile=null,profileOwner=null,usernameChangeAvailableAt=null;
  const e=value=>UI.escape(String(value));
  const action=(label,id,style='',iconName='')=>'<button type="button" class="ui-button '+style+'" data-friend-action="'+id+'">'+(iconName?icon(iconName,22):'')+e(label)+'</button>';
  const submit=(label,style='primary')=>'<button type="submit" class="ui-button '+style+'">'+e(label)+'</button>';
  function panel(title,html){
    UI.modal(title,'<section class="friends-content"><p class="friends-feedback" role="status" hidden></p>'+html+'</section>',[],'friends');
    return $('panelbody').querySelector('.friends-content');
  }
  const currentPanel=root=>root.isConnected&&UI.isModalOpen();
  function notice(root,message,error=false){
    const target=root.querySelector('.friends-feedback');
    target.textContent=message;
    target.hidden=!message;
    target.classList.toggle('error',error);
    if(error)target.scrollIntoView?.({block:'nearest'});
  }
  function control(root,id,callback,feedbackRoot=root){
    root.querySelector('[data-friend-action="'+id+'"]').onclick=()=>work(feedbackRoot,callback);
  }
  function form(root,id,callback){
    root.querySelector('#'+id).onsubmit=event=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      work(root,()=>callback(data));
    };
  }
  async function work(root,callback){
    const controls=[...root.querySelectorAll('button,input,textarea')].filter(node=>!node.disabled&&!node.readOnly);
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
    const current=()=>button.isConnected&&!root.hidden;
    retry.hidden=true;button.textContent='Loading Google sign-in…';
    try{
      const [google,{clientId,nonce}]=await Promise.all([
        loadGoogle(),cloud.api('auth/google/challenge','POST',{link:linkExisting},linkExisting?cloud.legacyKey:null)
      ]);
      if(!current())return;
      button.textContent='';
      google.initialize({client_id:clientId,nonce,ux_mode:'popup',callback:({credential})=>{
        if(!current())return;
        button.hidden=true;
        work(root,async()=>{
          try{
            await cloud.signInWithGoogle(credential,nonce,linkExisting);
          }catch(error){
            button.textContent='';retry.hidden=false;
            throw error;
          }
        });
      }});
      const width=Math.min(340,Math.floor(button.clientWidth));
      google.renderButton(button,{size:'large',theme:'filled_blue',text:'signin_with',shape:'pill',width});
    }catch(error){
      if(current()){button.textContent='';retry.hidden=false;notice(root,error.message,true);}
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
  function requireSignIn(message='',linkExisting=!!cloud.legacyKey){
    const root=$('requiredSignIn');
    if(!root)return;
    root.hidden=false;
    const heading=linkExisting?'Link your village':'Sign in to play';
    const description=linkExisting?'Sign in with Google to keep this village, progress and friends.':'Use your Google account to open your village.';
    const controls=cloud.hostEligible?
      googleControls()+(cloud.legacyKey?action(linkExisting?'Open a different village':'Link this village','switch-sign-in','ghost'):''):
      '<a class="ui-button primary" href="'+onlineEdition+'">Open Rival Raiders online</a>';
    root.innerHTML='<h2 id="signInHeading" tabindex="-1">'+heading+'</h2><p>'+description+'</p>'+
      '<p class="friends-feedback" role="status" hidden></p>'+controls+
      '<a class="sign-in-privacy" href="'+(cloud.hostEligible?'/privacy.html':onlineEdition+'privacy.html')+'" target="_blank" rel="noopener noreferrer">Privacy policy</a>';
    if(message)notice(root,message);
    root.querySelector('#signInHeading').focus({preventScroll:true});
    if(cloud.hostEligible){
      if(cloud.legacyKey)control(root,'switch-sign-in',()=>requireSignIn('',!linkExisting));
      void setupGoogle(root,linkExisting);
    }
  }
  async function loadProfile(){
    const owner=cloud.link?.player.id;
    if(!owner)return null;
    const {profile,usernameChangeAvailableAt:availableAt}=await cloud.api('profile');
    if(cloud.link?.player.id===owner){
      ownProfile=profile;profileOwner=owner;usernameChangeAvailableAt=availableAt;UI.updateHUD();
    }
    return profile;
  }
  function avatar(profile,source=profile?.avatar){
    const preset=raiderAvatarPresets.has(profile?.avatarPreset)?profile.avatarPreset:'';
    const image=source||raiderPortraitArt[preset]||(preset==='raider'?'/rival-raiders-192.png':'');
    if(image)return '<img class="player-avatar" src="'+e(image)+'" alt="" decoding="async">';
    return '<span class="player-avatar" data-avatar-preset="'+preset+'" aria-hidden="true">'+icon(preset||'friends',34)+'</span>';
  }
  function identity(profile,{name,playerLevel},detail=''){
    const rank=Number.isSafeInteger(playerLevel)&&playerLevel>0?
      '<span class="village-rank friend-player-level" aria-hidden="true">'+e(playerLevel)+'</span>'+
      '<span class="visually-hidden">Player level '+e(playerLevel)+'</span>':'';
    return '<div class="player-identity"><div class="friend-avatar">'+avatar(profile)+rank+'</div><div><strong>'+
      e(name||(profile?'@'+profile.username:'Player'))+'</strong>'+
      (profile&&name?'<small>@'+e(profile.username)+'</small>':'')+(detail?'<small>'+e(detail)+'</small>':'')+'</div></div>';
  }
  async function makeProfilePicture(file){
    if(!/^image\/(?:jpeg|png|webp|gif)$/.test(file.type)||file.size>10*1024*1024){
      throw new Error('Choose a JPG, PNG, WebP or GIF up to 10 MB.');
    }
    const image=await createImageBitmap(file).catch(()=>{throw new Error('That picture could not be opened.');});
    try{
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=192;
      const ctx=canvas.getContext('2d'),side=Math.min(image.width,image.height);
      ctx.fillStyle='#f4ead5';ctx.fillRect(0,0,192,192);
      ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,192,192);
      return canvas.toDataURL('image/jpeg',.8).split(',')[1];
    }finally{image.close();}
  }
  async function editProfile(){
    const owner=cloud.link?.player.id;
    if(!owner)return;
    const back=()=>UI.showProfileOverview('accountProfile');
    const pending=panel('Player profile','<p role="status">Loading your profile…</p>'+action('Back to profile','back','ghost'));
    control(pending,'back',back);
    let profile;
    try{profile=await loadProfile();}
    catch(error){
      if(currentPanel(pending)){
        pending.querySelector('[role="status"]:not(.friends-feedback)').hidden=true;
        notice(pending,error.message,true);
      }
      return;
    }
    if(!currentPanel(pending)||cloud.link?.player.id!==owner)return;
    const root=panel('Edit player profile',profileForm(profile,false,'Back to profile'));
    bindProfileForm(root,profile,()=>currentPanel(root)&&cloud.link?.player.id===owner,async ({profile:saved,usernameChangeAvailableAt:availableAt})=>{
      if(cloud.link?.player.id===owner){
        ownProfile=saved;profileOwner=owner;usernameChangeAvailableAt=availableAt;UI.updateHUD();
      }
      await back();toast('Player profile saved');
    },false,back);
  }
  function requireProfile(){
    const setup=$('accountSetup'),profile={avatarPreset:'rook'};
    setup.innerHTML='<h2 id="accountSetupTitle" tabindex="-1">Set up your account</h2>'+
      '<p>Pick a username so friends can find you.</p><div class="friends-content">'+
      '<p class="friends-feedback" role="status" hidden></p>'+profileForm(profile,true)+'</div>';
    setup.hidden=false;
    const root=setup.querySelector('.friends-content');
    bindProfileForm(root,profile,()=>!setup.hidden&&cloud.phase==='setup',()=>cloud.checkSignIn(),true);
    setup.querySelector('h2').focus({preventScroll:true});
  }
  const pictureGroups={crew:raiderCrew,companions:raiderCompanions,classic:legacyPortraits};
  function profilePictures(selected){
    const group=Object.keys(pictureGroups).find(key=>Object.hasOwn(pictureGroups[key],selected))||'crew';
    const filters=Object.keys(pictureGroups).map(key=>'<button type="button" class="ui-button" data-picture-group="'+key+
      '" aria-pressed="'+(key===group)+'">'+key[0].toUpperCase()+key.slice(1)+'</button>').join('');
    const groups=Object.entries(pictureGroups).map(([key,options])=>'<div class="player-picture-grid" data-picture-grid="'+key+'"'+
      (key===group?'':' hidden')+'>'+Object.entries(options).map(([id,option])=>'<button type="button" class="player-preset-choice" data-avatar-option="'+id+
      '" aria-pressed="'+(selected===id)+'"'+(option.role?' title="'+e(option.role)+'"':'')+'>'+avatar({avatarPreset:id})+
      '<span>'+e(option.name||option)+'</span></button>').join('')+'</div>').join('');
    return '<fieldset class="player-picture-presets"><legend>Default pictures</legend><div class="player-picture-filters" role="group" aria-label="Picture categories">'+
      filters+'</div>'+groups+'</fieldset>';
  }
  function profileForm(profile,setup=false,backLabel=''){
    const locked=!setup&&usernameChangeAvailableAt>Date.now();
    const timing=locked?'Next change available '+new Date(usernameChangeAvailableAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})+'.':
      'You can change your username once every 30 days.';
    return '<form id="friends-profile-form" class="player-profile-form">'+
      '<div><label for="player-handle">Username</label><div class="friends-field"><input type="text" name="username" id="player-handle" value="'+
      e(profile?.username||'')+'"'+(locked?' readonly':' required')+' pattern="[A-Za-z0-9_]{3,20}" aria-describedby="player-handle-status player-handle-help" autocomplete="username" autocapitalize="none" spellcheck="false"></div>'+
      '<p id="player-handle-status" class="player-handle-status" role="status"></p>'+
      '<small id="player-handle-help">'+(locked?'':'3–20 letters, numbers or underscores. ')+(setup?'':e(timing))+'</small>'+
      '</div>'+
      '<div class="player-picture-row"><div id="player-picture-preview" class="player-picture-preview">'+avatar(profile)+'</div>'+
      '<div class="player-picture-controls"><label for="player-picture">Upload a picture</label>'+
      '<input type="file" id="player-picture" accept="image/jpeg,image/png,image/webp,image/gif" aria-describedby="player-picture-help">'+
      '<small id="player-picture-help">JPG, PNG, WebP or GIF up to 10 MB.</small>'+
      (setup?'':'<div class="friends-actions" id="player-picture-remove"'+(profile?.avatar||profile?.avatarPreset?'':' hidden')+'>'+action('Remove picture','remove-picture','ghost')+'</div>')+'</div></div>'+
      profilePictures(profile?.avatarPreset)+
      '<div class="friends-actions profile-form-actions">'+(setup?action('Sign out','signout','ghost')+submit('Start playing'):
        action(backLabel,'back')+submit('Save profile'))+'</div></form>';
  }
  function bindProfileForm(root,profile,isOpen,onSaved,setup=false,onBack){
    const file=root.querySelector('#player-picture'),preview=root.querySelector('#player-picture-preview');
    const remove=root.querySelector('#player-picture-remove');
    const choices=[...root.querySelectorAll('[data-avatar-option]')];
    const filters=[...root.querySelectorAll('[data-picture-group]')],grids=[...root.querySelectorAll('[data-picture-grid]')];
    for(const filter of filters)filter.onclick=()=>{
      for(const option of filters)option.setAttribute('aria-pressed',String(option===filter));
      for(const grid of grids)grid.hidden=grid.dataset.pictureGrid!==filter.dataset.pictureGroup;
    };
    const username=root.querySelector('#player-handle'),status=root.querySelector('#player-handle-status');
    let picture,preset=setup?profile.avatarPreset:undefined,checkTimer,checkVersion=0;
    const current=()=>root.isConnected&&isOpen();
    function usernameFormatError(value){
      if(!value)return 'Enter a username.';
      if(/\s/.test(value))return 'Spaces aren’t allowed. Try an underscore instead.';
      if(/[^a-z0-9_]/i.test(value))return 'Use only A–Z letters, numbers or underscores.';
      if(value.length<3)return 'Use at least 3 characters.';
      if(value.length>20)return 'Use 20 characters or fewer.';
      return '';
    }
    function usernameStatus(message,kind=''){
      if(status.textContent!==message)status.textContent=message;
      status.dataset.kind=kind;
      username.setCustomValidity(kind==='error'?message:'');
      if(kind==='error')username.setAttribute('aria-invalid','true');
      else username.removeAttribute('aria-invalid');
    }
    username.oninvalid=event=>{
      event.preventDefault();
      const error=usernameFormatError(username.value);
      if(error)usernameStatus(error,'error');
      username.focus();
    };
    username.oninput=()=>{
      clearTimeout(checkTimer);
      const value=username.value,version=++checkVersion;
      const error=value&&usernameFormatError(value);
      if(error){usernameStatus(error,'error');return;}
      usernameStatus('');
      if(!value)return;
      if(value===profile?.username){
        usernameStatus('Your current username','available');return;
      }
      checkTimer=setTimeout(async()=>{
        if(!current())return;
        usernameStatus('Checking availability…');
        try{
          const {available}=await cloud.api('profile/username?username='+encodeURIComponent(value));
          if(version===checkVersion&&current())usernameStatus(available?'Username available':'That username is already taken.',available?'available':'error');
        }catch{
          if(version===checkVersion&&current())usernameStatus('Could not check. You can try saving.');
        }
      },400);
    };
    function choosePicture(profile,source){
      preview.innerHTML=avatar(profile,source);
      if(remove)remove.hidden=!source&&!profile?.avatarPreset;
      for(const choice of choices)choice.setAttribute('aria-pressed',String(choice.dataset.avatarOption===profile?.avatarPreset));
    }
    for(const choice of choices)choice.onclick=()=>{
      file.value='';
      picture=null;preset=choice.dataset.avatarOption;
      choosePicture({avatarPreset:preset});
    };
    file.onchange=()=>work(root,async()=>{
      const selected=file.files[0];
      if(!selected)return;
      try{picture=await makeProfilePicture(selected);}
      catch(error){file.value='';throw error;}
      preset=null;
      choosePicture(null,'data:image/jpeg;base64,'+picture);
    });
    if(setup)control(root,'signout',()=>cloud.disconnect());
    else{
      control(root,'remove-picture',()=>{
        file.value='';picture=preset=null;choosePicture(null);
      });
      control(root,'back',onBack);
    }
    form(root,'friends-profile-form',async data=>{
      clearTimeout(checkTimer);checkVersion++;
      notice(root,'Saving your profile…');
      let saved;
      try{
        saved=await cloud.api('profile','PUT',{username:data.get('username'),avatar:picture,avatarPreset:preset});
      }catch(error){
        if(error.status!==409||error.code)throw error;
        notice(root,'');
        usernameStatus(error.message,'error');
        username.scrollIntoView({block:'nearest'});
        return;
      }
      if(current())await onSaved(saved);
    });
  }
  async function showPlayerProfile(previous,id,query=''){
    const {profile,village,status}=await cloud.api('profiles/'+id);
    if(!currentPanel(previous))return;
    const relation={accepted:'Friend',received:'Friend request received',sent:'Friend request sent'}[status];
    const remove={accepted:'Unfriend',received:'Decline request',sent:'Cancel request'}[status];
    const stats=[['star','Player level',village.playerLevel],['home','Headquarters',village.hq],['build','Buildings',village.buildings]];
    const root=panel('Player profile','<div class="friends-account player-profile-summary">'+identity(profile,village,relation)+
      '</div><dl class="friend-profile-stats">'+stats.map(([art,label,value])=>'<div>'+icon(art,28)+'<dt>'+e(label)+'</dt><dd>'+
      e(value.toLocaleString())+'</dd></div>').join('')+'</dl>'+
      '<div class="friends-actions friend-profile-actions">'+action('Back to friends','back')+
      (status==='accepted'?action('Scout','scout','primary','map'):'')+
      (remove?'<button type="button" class="ui-button" data-friend-action="remove" aria-expanded="false" aria-controls="friendRemoveConfirm">'+e(remove)+'</button>':'')+
      '</div>'+(remove?'<section class="friend-remove-confirm" id="friendRemoveConfirm" aria-labelledby="friendRemoveTitle" hidden>'+
        '<h3 id="friendRemoveTitle">'+e(remove)+' '+e(profile?'@'+profile.username:village.name)+'?</h3>'+
        '<div class="friends-actions">'+action('Cancel','cancel-remove')+action(remove,'confirm-remove','danger')+'</div></section>':''));
    control(root,'back',()=>showFriends(query));
    if(status==='accepted')control(root,'scout',()=>showBase(root,id,query));
    if(remove){
      const trigger=root.querySelector('[data-friend-action="remove"]'),confirmation=$('friendRemoveConfirm');
      function showConfirmation(open){
        confirmation.hidden=!open;
        trigger.setAttribute('aria-expanded',String(open));
        (open?confirmation.querySelector('[data-friend-action="cancel-remove"]'):trigger).focus();
      }
      trigger.onclick=()=>showConfirmation(confirmation.hidden);
      confirmation.querySelector('[data-friend-action="cancel-remove"]').onclick=()=>showConfirmation(false);
      control(root,'confirm-remove',async()=>{
        await cloud.api('friends/'+id,'DELETE');
        if(currentPanel(root))await showFriends(query);
      });
    }
  }
  function row(friend){
    const key=friend.id;
    const status=friend.status==='accepted'?'Headquarters level '+friend.hq:friend.status==='received'?'Friend request received':'Friend request sent';
    const main=friend.status==='received'?action('Accept','accept-'+key,'primary'):friend.status==='accepted'?action('Scout','scout-'+key,'primary','map'):'';
    return '<article class="friend-row">'+identity(friend.profile,friend,status)+'<div class="friends-actions">'+
      action('Profile','profile-'+key)+main+'</div></article>';
  }
  async function showFriends(query='',focusAction=''){
    if(!cloud.verified)return;
    const initial=panel('Friends','<p role="status">Opening your friends list…</p>');
    try{
      const {friends}=await cloud.api('friends');
      if(!currentPanel(initial)||!cloud.verified)return;
      const root=panel('Friends',
        '<div class="friends-section"><form id="friends-search">'+
        '<label for="friends-username">Find by username</label><div class="friends-field"><input id="friends-username" type="search" name="username" placeholder="@username" value="'+e(query)+'" required minlength="2" maxlength="21" autocapitalize="none" autocomplete="off" spellcheck="false">'+submit('Search')+'</div></form>'+
        '<div id="friends-search-results" role="region" aria-label="Search results" aria-live="polite"></div></div>'+
        '<div class="friends-list" role="region" aria-label="Your friends">'+(friends.length?friends.map(row).join(''):'<p>No friends yet.</p>')+'</div>');
      const search=async term=>{
        const results=root.querySelector('#friends-search-results');
        results.textContent='Searching…';
        try{
          const {players}=await cloud.api('profiles?q='+encodeURIComponent(term));
          if(!currentPanel(root))return;
          const status={sent:'Request sent',received:'Incoming request',accepted:'Friends'};
          results.innerHTML=players.length?players.map(player=>
            '<article class="friend-row">'+identity(player,player,status[player.status])+'<div class="friends-actions">'+
            action('Profile','view-'+player.id)+(!player.status?action('Add friend','add-'+player.id,'primary'):'')+'</div></article>').join(''):
            '<p>No usernames found.</p>';
          for(const player of players){
            control(results,'view-'+player.id,()=>showPlayerProfile(root,player.id,term),root);
            if(!player.status)control(results,'add-'+player.id,async()=>{
              await cloud.api('friends','POST',{playerId:player.id});
              if(currentPanel(root))await showFriends(term);
            },root);
          }
        }catch(error){results.textContent='';throw error;}
      };
      form(root,'friends-search',data=>search(data.get('username').trim()));
      for(const friend of friends){
        control(root,'profile-'+friend.id,()=>showPlayerProfile(root,friend.id,query));
        if(friend.status==='accepted')control(root,'scout-'+friend.id,()=>showBase(root,friend.id,query));
        if(friend.status==='received')control(root,'accept-'+friend.id,async()=>{
          await cloud.api('friends/'+friend.id+'/accept','POST');if(currentPanel(root))await showFriends(query);
        });
      }
      if(query)await work(root,()=>search(query));
      if(focusAction)requestAnimationFrame(()=>{
        if(currentPanel(root))Array.from(root.querySelectorAll('[data-friend-action]')).find(button=>button.dataset.friendAction===focusAction)?.focus({preventScroll:true});
      });
    }catch(error){
      if(!currentPanel(initial)||!cloud.verified)return;
      const root=panel('Friends','<div class="friends-actions">'+action('Retry','retry','primary')+'</div>');
      notice(root,error.message,true);
      control(root,'retry',()=>showFriends(query));
    }
  }
  async function showBase(previous,friend,query){
    const {name,base}=await cloud.api('friends/'+friend+'/base');
    if(!currentPanel(previous))return;
    SceneTravel.go(()=>{
      if(!currentPanel(previous))return;
      UI.closeModal();
      ArchipelagoView.visitFriend(friend,name,base,()=>showFriends(query,'scout-'+friend));
    });
  }
  async function open(){
    if(cloud.verified)await showFriends();
  }
  return {
    open,loadProfile,editProfile,requireSignIn,requireProfile,avatar,
    get profile(){return cloud.link&&cloud.link.player.id===profileOwner?ownProfile:null;}
  };
})();
