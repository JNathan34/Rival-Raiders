const FriendNetworkUI=(()=>{
  const onlineEdition='https://rivalraiders.plexpoint.uk/';
  const cloud=CloudVillage;
  let googleScript,ownProfile=null,profileOwner=null,usernameChangeAvailableAt=null;
  let notificationRequest=null;
  const e=value=>UI.escape(String(value));
  const action=(label,id,style='',iconName='')=>'<button type="button" class="ui-button '+style+'" data-friend-action="'+id+'">'+(iconName?icon(iconName,22):'')+e(label)+'</button>';
  const submit=(label,style='primary')=>'<button type="submit" class="ui-button '+style+'">'+e(label)+'</button>';
  const unreadLabel=count=>count+' unread '+(count===1?'message':'messages');
  const giftLabel=count=>count+' unopened '+(count===1?'gift':'gifts');
  function badgeCount(badge,count,show=count>0){
    const label=count>99?'99+':count?String(count):'';
    if(badge.textContent!==label)badge.textContent=label;
    badge.classList.toggle('has-count',count>0);
    badge.hidden=!show;
  }
  function messageBadge(button,count){
    badgeCount(button.querySelector('.social-badge'),count);
    button.setAttribute('aria-label',count?'Message, '+unreadLabel(count):'Message');
  }
  function paintNotifications({requests=0,messages={},gifts=0}={}){
    const total=Object.values(messages).reduce((sum,count)=>sum+count,0);
    const detail=[requests?requests+' new friend '+(requests===1?'request':'requests'):'',total?unreadLabel(total):'',gifts?giftLabel(gifts):''].filter(Boolean).join(' and ');
    badgeCount($('friendsBadge'),total,requests>0||total>0||gifts>0);
    $('friendsButton').setAttribute('aria-label',detail?'Friends, '+detail:'Friends');
    const status=$('friendNotificationStatus');
    if(status.textContent!==detail)status.textContent=detail;
    const inbox=$('panelbody').querySelector('[data-friend-action="gifts"]');
    if(inbox){
      badgeCount(inbox.querySelector('.social-badge'),gifts);
      inbox.setAttribute('aria-label',gifts?'Gifts, '+giftLabel(gifts):'Gifts');
    }
    for(const button of $('panelbody').querySelectorAll('.friends-list [data-message-friend]')){
      messageBadge(button,messages[button.dataset.messageFriend]||0);
    }
  }
  async function refreshNotifications(force=false){
    const owner=cloud.link?.player.id;
    if(!cloud.verified||!owner||document.hidden||villagePaused||(notificationRequest&&!force))return;
    const request=notificationRequest=cloud.api('friends/notifications');
    try{
      const data=await request;
      if(notificationRequest===request&&cloud.verified&&cloud.link?.player.id===owner)paintNotifications(data);
    }catch{}finally{if(notificationRequest===request)notificationRequest=null;}
  }
  function panel(title,html,directory=false){
    UI.modal(title,'<section class="friends-content'+(directory?' friends-directory':'')+'"><p class="friends-feedback" role="status" hidden></p>'+html+'</section>',[],'friends',directory?'utility':'dialog');
    if(directory)$('dialogPanel').classList.add('friends-directory-panel');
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
    notificationRequest=null;
    paintNotifications();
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
      void refreshNotifications(true);
    }
    return profile;
  }
  function avatar(profile,source=profile?.avatar){
    const preset=raiderAvatarPresets.has(profile?.avatarPreset)?profile.avatarPreset:'';
    const image=source||raiderPortraitArt[preset]||(preset==='raider'?'/rival-raiders-192.png':'');
    if(image)return '<img class="player-avatar" src="'+e(image)+'" alt="" decoding="async">';
    return '<span class="player-avatar" data-avatar-preset="'+preset+'" aria-hidden="true">'+icon(preset||'friends',34)+'</span>';
  }
  function identity(profile,{name,playerLevel},detail='',{usernameFirst=false}={}){
    const rank=Number.isSafeInteger(playerLevel)&&playerLevel>0?
      '<span class="village-rank friend-player-level" aria-hidden="true">'+e(playerLevel)+'</span>'+
      '<span class="visually-hidden">Player level '+e(playerLevel)+'</span>':'';
    const handle=profile?'@'+profile.username:'';
    const primary=(usernameFirst?handle||name:name||handle)||'Player';
    const secondary=name&&handle?(usernameFirst?name:handle):'';
    return '<div class="player-identity"><div class="friend-avatar">'+avatar(profile)+rank+'</div><div><strong>'+
      e(primary)+'</strong>'+(secondary?'<small>'+e(secondary)+'</small>':'')+
      (detail?'<small>'+e(detail)+'</small>':'')+'</div></div>';
  }
  async function loadCropSource(file){
    if(!/^image\/(?:jpeg|png|webp|gif)$/.test(file.type)||file.size>10*1024*1024){
      throw new Error('Choose a JPG, PNG, WebP or GIF up to 10 MB.');
    }
    const image=await createImageBitmap(file).catch(()=>{throw new Error('That picture could not be opened.');});
    try{
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,2400/Math.max(image.width,image.height));
      canvas.width=Math.max(1,Math.round(image.width*scale));
      canvas.height=Math.max(1,Math.round(image.height*scale));
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      return canvas;
    }finally{image.close();}
  }
  function pictureCropEditor(){
    return '<section id="player-picture-crop" class="player-picture-crop" aria-labelledby="player-crop-title" hidden>'+
      '<h3 id="player-crop-title">Crop your picture</h3><div class="player-crop-stage">'+
      '<canvas width="480" height="360" tabindex="0" aria-label="Square crop window" aria-describedby="player-crop-help"></canvas>'+
      '<div class="player-crop-window" aria-hidden="true"></div></div>'+
      '<small aria-hidden="true" class="player-crop-hint"><span>Drag to move · Scroll to zoom</span><span>Drag to move · Pinch to zoom</span></small>'+
      '<span id="player-crop-help" class="visually-hidden">Drag or use the arrow keys to move. Scroll, pinch, or use plus and minus to zoom.</span>'+
      '<div class="friends-actions">'+action('Cancel','cancel-crop')+action('Use crop','use-crop','primary')+'</div></section>';
  }
  function bindPictureCrop(root,file,current,onApply){
    const fields=root.querySelector('.player-profile-fields'),editor=root.querySelector('#player-picture-crop');
    const canvas=editor.querySelector('canvas'),ctx=canvas.getContext('2d');
    const use=editor.querySelector('[data-friend-action="use-crop"]');
    const frameSize=canvas.width*.6,center=[canvas.width/2,canvas.height/2];
    const pointers=new Map();
    const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
    let source,zoom,minimumScale,sourceX,sourceY;
    const scale=()=>minimumScale*zoom;
    function draw(){
      const ratio=scale();
      ctx.fillStyle='#f4ead5';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(source,center[0]-sourceX*ratio,center[1]-sourceY*ratio,source.width*ratio,source.height*ratio);
    }
    function reframe(from,to,zoomFactor=1){
      const ratio=scale();
      zoom=clamp(zoom*zoomFactor,1,5);
      const next=scale(),half=frameSize/(2*next);
      // Keep the same image point beneath the cursor or pinch center while zooming.
      sourceX=clamp(sourceX+(from[0]-center[0])/ratio-(to[0]-center[0])/next,half,source.width-half);
      sourceY=clamp(sourceY+(from[1]-center[1])/ratio-(to[1]-center[1])/next,half,source.height-half);
      draw();
    }
    function close(){
      source=null;pointers.clear();editor.hidden=true;fields.hidden=false;file.value='';
    }
    function apply(){
      if(!source)return;
      const output=document.createElement('canvas');
      output.width=output.height=192;
      const crop=output.getContext('2d'),size=frameSize/scale();
      crop.fillStyle='#f4ead5';
      crop.fillRect(0,0,output.width,output.height);
      crop.drawImage(source,sourceX-size/2,sourceY-size/2,size,size,0,0,output.width,output.height);
      onApply(output.toDataURL('image/jpeg',.8));
      close();
    }
    const point=event=>gameViewport.canvasPoint(event,canvas,canvas.width,canvas.height);
    function gesture(){
      const [a,b]=[...pointers.values()].map(point);
      return b?{at:[(a[0]+b[0])/2,(a[1]+b[1])/2],distance:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]))}:
        {at:a,distance:1};
    }
    canvas.onpointerdown=event=>{
      if(!source||pointers.size>=2||event.button!==0)return;
      pointers.set(event.pointerId,event);
      canvas.setPointerCapture(event.pointerId);
    };
    canvas.onpointermove=event=>{
      if(!source||!pointers.has(event.pointerId))return;
      const before=gesture();
      pointers.set(event.pointerId,event);
      const after=gesture();
      reframe(before.at,after.at,after.distance/before.distance);
    };
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=event=>pointers.delete(event.pointerId);
    canvas.addEventListener('wheel',event=>{
      if(!source||!event.deltaY)return;
      event.preventDefault();
      const units=event.deltaMode===1?16:event.deltaMode===2?canvas.height:1;
      const at=point(event),delta=clamp(event.deltaY*units,-240,240);
      reframe(at,at,Math.exp(-delta*.0025));
    },{passive:false});
    canvas.onkeydown=event=>{
      const step=event.shiftKey?30:10;
      const offset={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[event.key];
      const factor={'+':1.12,'=':1.12,'-':1/1.12}[event.key];
      if(!source||(!offset&&!factor))return;
      event.preventDefault();
      reframe(center,offset?[center[0]+offset[0],center[1]+offset[1]]:center,factor);
    };
    editor.onkeydown=event=>{
      if(event.key!=='Escape')return;
      event.preventDefault();event.stopPropagation();close();file.focus();
    };
    editor.querySelector('[data-friend-action="cancel-crop"]').onclick=()=>{close();file.focus();};
    use.onclick=()=>{apply();file.focus();};
    // Start the first upload and subsequent replacements from the same centered square.
    file.onchange=async()=>{
      const selected=file.files[0];
      if(!selected)return;
      await work(root,async()=>{
        let image;
        try{image=await loadCropSource(selected);}
        catch(error){file.value='';throw error;}
        if(!current())return;
        source=image;
        zoom=1;minimumScale=frameSize/Math.min(source.width,source.height);
        sourceX=source.width/2;sourceY=source.height/2;
        fields.hidden=true;
        editor.hidden=false;draw();
      });
      if(current()&&!editor.hidden){
        canvas.focus({preventScroll:true});
        editor.scrollIntoView({block:'nearest'});
      }
    };
    return {close};
  }
  async function editProfile(){
    const owner=cloud.link?.player.id;
    if(!owner)return;
    const pending=panel('Player profile','<p role="status">Loading your profile…</p>');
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
    const root=panel('Edit player profile',profileForm(profile));
    $('dialogPanel').classList.add('player-profile-editor');
    bindProfileForm(root,profile,()=>currentPanel(root)&&cloud.link?.player.id===owner,async ({profile:saved,usernameChangeAvailableAt:availableAt})=>{
      if(cloud.link?.player.id===owner){
        ownProfile=saved;profileOwner=owner;usernameChangeAvailableAt=availableAt;UI.updateHUD();
      }
      UI.showProfileOverview('accountProfile');toast('Player profile saved');
    });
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
  function profilePictures(selected){
    const choices=Object.entries(profilePortraits).map(([id,option])=>'<button type="button" class="player-preset-choice" data-avatar-option="'+id+
      '" aria-pressed="'+(selected===id)+'"'+(option.role?' title="'+e(option.role)+'"':'')+'>'+avatar({avatarPreset:id})+
      '<span>'+e(option.name)+'</span></button>').join('');
    return '<div class="player-picture-grid" role="group" aria-label="Choose an avatar">'+choices+'</div>';
  }
  function profileForm(profile,setup=false){
    const locked=!setup&&usernameChangeAvailableAt>Date.now();
    const timing=locked?'Next change available '+new Date(usernameChangeAvailableAt).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})+'.':
      'You can change your username once every 30 days.';
    const upload='<div class="player-picture-row"><div id="player-picture-preview" class="player-picture-preview">'+avatar(profile)+'</div>'+
      '<div class="player-picture-controls"><label for="player-picture">Upload a picture</label>'+
      '<input type="file" id="player-picture" accept="image/jpeg,image/png,image/webp,image/gif" aria-describedby="player-picture-help">'+
      '<small id="player-picture-help">JPG, PNG, WebP or GIF up to 10 MB.</small>'+
      (setup?'':'<div class="friends-actions" id="player-picture-remove"'+(profile?.avatar||profile?.avatarPreset?'':' hidden')+'>'+action('Remove picture','remove-picture','ghost')+'</div>')+'</div></div>';
    const gallery=profilePictures(profile?.avatarPreset);
    return '<form id="friends-profile-form" class="player-profile-form"><div class="player-profile-fields">'+
      '<div><label for="player-handle">Username</label><div class="friends-field"><input type="text" name="username" id="player-handle" value="'+
      e(profile?.username||'')+'"'+(locked?' readonly':' required')+' pattern="[A-Za-z0-9_]{3,20}" aria-describedby="player-handle-status player-handle-help" autocomplete="username" autocapitalize="none" spellcheck="false"></div>'+
      '<p id="player-handle-status" class="player-handle-status" role="status"></p>'+
      '<small id="player-handle-help">'+(locked?'':'3–20 letters, numbers or underscores. ')+(setup?'':e(timing))+'</small>'+
      '</div>'+(setup?gallery+upload:upload+gallery)+
      '<div class="friends-actions profile-form-actions">'+(setup?action('Sign out','signout','ghost')+submit('Start playing'):
        submit('Save profile'))+'</div></div>'+pictureCropEditor()+'</form>';
  }
  function bindProfileForm(root,profile,isOpen,onSaved,setup=false){
    const file=root.querySelector('#player-picture'),preview=root.querySelector('#player-picture-preview');
    const remove=root.querySelector('#player-picture-remove');
    const choices=[...root.querySelectorAll('[data-avatar-option]')];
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
    const crop=bindPictureCrop(root,file,current,source=>{
      picture=source.split(',')[1];preset=null;
      choosePicture(null,source);
    });
    for(const choice of choices)choice.onclick=()=>{
      crop.close();
      picture=null;preset=choice.dataset.avatarOption;
      choosePicture({avatarPreset:preset});
    };
    if(setup)control(root,'signout',()=>cloud.disconnect());
    else control(root,'remove-picture',()=>{
      crop.close();picture=preset=null;choosePicture(null);
    });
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
    const {profile,village,status,giftSentToday,giftPending}=await cloud.api('profiles/'+id);
    if(!currentPanel(previous))return;
    const relation={accepted:'Friend',received:'Friend request received',sent:'Friend request sent'}[status];
    const remove={accepted:'Remove friend',received:'Decline request',sent:'Cancel request'}[status];
    const root=panel('Player profile','<div class="friends-account player-profile-summary">'+identity(profile,village,relation,{usernameFirst:status!=='accepted'})+
      '</div>'+(status==='accepted'?'<div class="friends-actions friend-profile-actions">'+
        action('Message','message','primary')+action('Scout','scout','','map')+action('Friendly battle','practice','','shield')+
        giftAction(id,{giftSentToday,giftPending})+'</div>':'')+
      '<div class="friend-profile-footer"><button type="button" class="friend-text-action" data-friend-action="back">Back to friends</button>'+
      (remove?'<button type="button" class="friend-text-action" data-friend-action="remove" aria-expanded="false" aria-controls="friendRemoveConfirm">'+e(remove)+'</button>':'')+
      '</div>'+(remove?'<section class="friend-remove-confirm" id="friendRemoveConfirm" aria-labelledby="friendRemoveTitle" hidden>'+
        '<h3 id="friendRemoveTitle">'+e(remove)+' '+e(profile?'@'+profile.username:village.name)+'?</h3>'+
        '<div class="friends-actions">'+action('Cancel','cancel-remove')+action(remove,'confirm-remove','danger')+'</div></section>':''));
    control(root,'back',()=>showFriends(query));
    if(status==='accepted'){
      control(root,'message',()=>showConversation({id,profile,name:village.name}));
      control(root,'scout',()=>showBase(root,id,query));
      control(root,'practice',()=>showBase(root,id,query,true));
      bindGiftAction(root,id,{giftSentToday,giftPending});
    }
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
        if(status==='received')await cloud.api('friends/'+id+'/decline','POST');
        else await cloud.api('friends/'+id,'DELETE');
        void refreshNotifications(true);
        if(currentPanel(root))await showFriends(query);
      });
    }
  }
  const giftMaterialLabels={gold:'Gold',wood:'Wood',stone:'Stone',iron:'Iron'};
  async function openGift(gift,name){
    let root=panel('Opening gift','<p role="status">Opening your gift from '+e(name)+'.</p>');
    const requestId=crypto.randomUUID();
    function present(reward){
      if(!currentPanel(root))return null;
      const cards=Object.entries(giftMaterialLabels).filter(([type])=>reward[type]>0).map(([type,label])=>
        '<li class="friend-gift-material" data-gift-resource="'+type+'">'+icon(type,36)+
        '<div><span>'+label+'</span><strong>'+e(reward[type].toLocaleString())+'</strong></div></li>').join('');
      root=panel('Gift opened','<div class="friends-section friend-gift-reward">'+
        '<h3>Gift from '+e(name)+'</h3><canvas class="friend-gift-stage" width="320" height="188" aria-hidden="true"></canvas>'+
        '<ul class="friend-gift-loot" aria-label="Gift rewards">'+cards+'</ul></div>'+
        '<div class="friends-actions">'+action('Back to gifts','back-to-gifts')+'</div>');
      const loot=root.querySelector('.friend-gift-loot');
      control(root,'back-to-gifts',()=>showGiftInbox(root));
      GiftOpening.play(root.querySelector('.friend-gift-stage'),loot,reward);
      return {delay:GiftOpening.revealDelay(),origin:type=>{
        if(!currentPanel(root))return null;
        const rect=loot.querySelector('[data-gift-resource="'+type+'"] .fi-icon')?.getBoundingClientRect();
        return rect?.width?gameViewport.point(rect.left+rect.width/2,rect.top+rect.height/2):null;
      }};
    }
    try{
      const {endsAt}=await cloud.claimFriendGift(gift.id,requestId,undefined,null,present);
      void refreshNotifications(true);
      if(!currentPanel(root)){UI.toast('Gift added to storage.');return;}
      if(endsAt>performance.now()){
        const receipt=root;
        setTimeout(()=>{if(currentPanel(receipt))receipt.classList.add('friend-gift-flying');},GiftOpening.revealDelay());
        setTimeout(()=>receipt.classList.remove('friend-gift-flying'),endsAt-performance.now());
      }
    }catch(error){
      if(error.code==='GIFT_ALREADY_OPENED'){
        void refreshNotifications(true);
        if(currentPanel(root))await showGiftInbox(root);
        return;
      }
      if(!currentPanel(root)){UI.toast(error.message);return;}
      root=panel('Gift still unopened','<div class="friends-actions">'+action('Back to gifts','back-to-gifts')+'</div>');
      notice(root,error.message,true);
      control(root,'back-to-gifts',()=>showGiftInbox(root));
    }
  }
  async function showGiftInbox(previous){
    const {gifts}=await cloud.api('friends/gifts');
    if(!currentPanel(previous))return;
    const survival=cloud.link?.island==='survival';
    const names=gifts.map(gift=>gift.username?'@'+gift.username:gift.name);
    const root=panel('Friend gifts',(survival?'':'<p>Switch to Survival to open gifts.</p>')+
      (gifts.length?'<div class="friends-list" role="region" aria-label="Unopened gifts">'+gifts.map((gift,i)=>
        '<article class="friend-row"><div class="friend-gift-sender">'+icon('present',32)+'<div><strong>Gift from '+e(names[i])+
        '</strong><small>'+e(new Date(gift.sentAt).toLocaleDateString(undefined,{dateStyle:'medium'}))+'</small></div></div>'+
        (survival?action('Open gift','open-'+gift.id,'primary'):'')+'</article>').join('')+'</div>':'<p>No unopened gifts.</p>')+
      '<small>Send one free gift to each friend per day from the Friends list. The sending limit resets at midnight UTC. Friends must open their last gift before you can send them another.</small>');
    if(survival)gifts.forEach((gift,i)=>control(root,'open-'+gift.id,()=>openGift(gift,names[i])));
  }
  function giftAction(id,{giftSentToday=false,giftPending=false}={}){
    const blocked=giftSentToday||giftPending;
    const label=giftPending?'Unopened gift':giftSentToday?'Gift sent':'Send gift';
    const reason=giftPending?'Waiting for them to open your last gift':'Gift sent today';
    const content=icon('present',22)+'<span class="friend-gift-label" data-size-label="Unopened gift"><span>'+label+'</span></span>';
    return blocked?'<span class="ui-button friend-gift-action friend-gift-sent" role="status" title="'+reason+'" aria-label="'+reason+'" tabindex="-1">'+content+'</span>':
      '<button type="button" class="ui-button primary friend-gift-action" data-friend-action="send-gift-'+e(id)+'">'+content+'</button>';
  }
  function bindGiftAction(root,id,state){
    if(state.giftSentToday||state.giftPending)return;
    const key='send-gift-'+id;
    control(root,key,async()=>{
      const giftButton=root.querySelector('[data-friend-action="'+key+'"]');
      const result=await cloud.api('friends/'+id+'/gift','POST');
      if(!currentPanel(root)||!giftButton?.isConnected)return;
      const actions=giftButton.parentElement;
      giftButton.outerHTML=giftAction(id,{giftSentToday:result.sent||!result.pending,giftPending:result.sent||result.pending});
      actions.querySelector('.friend-gift-sent').focus();
    });
  }
  function row(friend){
    const key=friend.id;
    const status=friend.status==='accepted'?'':friend.status==='received'?'Friend request received':'Friend request sent';
    const main=friend.status==='received'?action('Accept','accept-'+key,'primary')+action('Decline','decline-'+key):friend.status==='accepted'?
      '<button type="button" class="ui-button friend-message-button" data-friend-action="message-'+e(key)+
      '" data-message-friend="'+e(key)+'">Message<span class="social-badge" aria-hidden="true" hidden></span></button>'+
      giftAction(key,friend):'';
    return '<article class="friend-row">'+identity(friend.profile,friend,status,{usernameFirst:true})+'<div class="friends-actions">'+
      action('Profile','profile-'+key)+main+'</div></article>';
  }
  async function showFriends(query='',focusAction=''){
    if(!cloud.verified)return;
    const initial=panel('Friends','<p role="status">Opening your friends list…</p>',true);
    try{
      const {friends}=await cloud.api('friends');
      if(!currentPanel(initial)||!cloud.verified)return;
      const root=panel('Friends',
        '<div class="friends-actions"><button type="button" class="ui-button" data-friend-action="show-search" aria-controls="friends-find" aria-expanded="'+!!query+'">'+
        icon('search',22)+'Add Friend</button><button type="button" class="ui-button friend-message-button" data-friend-action="gifts">'+
        icon('present',22)+'Gifts<span class="social-badge" aria-hidden="true" hidden></span></button></div>'+
        '<div class="friends-section" id="friends-find"'+(query?'':' hidden')+'><form id="friends-search">'+
        '<label for="friends-username">Find by username</label><div class="friends-field"><input id="friends-username" type="search" name="username" placeholder="@username" value="'+e(query)+'" required minlength="2" maxlength="21" autocapitalize="none" autocomplete="off" spellcheck="false">'+submit('Search')+'</div></form>'+
        '<div id="friends-search-results" role="region" aria-label="Search results" aria-live="polite"></div></div>'+
        '<div class="friends-list" role="region" aria-label="Your friends">'+(friends.length?friends.map(row).join(''):'<p>No friends yet.</p>')+'</div>',true);
      const addFriend=root.querySelector('[data-friend-action="show-search"]'),find=root.querySelector('#friends-find');
      control(root,'gifts',()=>showGiftInbox(root));
      void refreshNotifications(true);
      addFriend.onclick=()=>{
        const opening=find.hidden;
        find.hidden=!opening;
        addFriend.setAttribute('aria-expanded',String(opening));
        if(opening)root.querySelector('#friends-username').focus();
      };
      const search=async term=>{
        const results=root.querySelector('#friends-search-results');
        results.textContent='Searching…';
        try{
          const {players}=await cloud.api('profiles?q='+encodeURIComponent(term));
          if(!currentPanel(root))return;
          const status={sent:'Request sent',received:'Incoming request',accepted:'Friends'};
          results.innerHTML=players.length?players.map(player=>
            '<article class="friend-row">'+identity(player,player,status[player.status],{usernameFirst:true})+'<div class="friends-actions">'+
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
        if(friend.status==='accepted'){
          bindGiftAction(root,friend.id,friend);
          messageBadge(root.querySelector('[data-friend-action="message-'+friend.id+'"]'),friend.unreadCount||0);
          control(root,'message-'+friend.id,()=>showConversation(friend));
        }
        if(friend.status==='received')for(const reply of ['accept','decline'])control(root,reply+'-'+friend.id,async()=>{
          await cloud.api('friends/'+friend.id+'/'+reply,'POST');
          void refreshNotifications(true);
          if(currentPanel(root))await showFriends(query);
        });
      }
      const requests=Object.fromEntries(friends.filter(friend=>friend.requestNotice).map(friend=>[friend.id,friend.requestNotice]));
      if(Object.keys(requests).length)requestAnimationFrame(()=>{
        if(!currentPanel(root)||document.hidden)return;
        void cloud.api('friends/requests/seen','POST',{requests})
          .catch(()=>{}).then(()=>refreshNotifications(true));
      });
      if(query)await work(root,()=>search(query));
      if(focusAction)requestAnimationFrame(()=>{
        if(currentPanel(root))Array.from(root.querySelectorAll('[data-friend-action]')).find(button=>button.dataset.friendAction===focusAction)?.focus({preventScroll:true});
      });
    }catch(error){
      if(!currentPanel(initial)||!cloud.verified)return;
      const root=panel('Friends','<div class="friends-actions">'+action('Retry','retry','primary')+'</div>',true);
      notice(root,error.message,true);
      control(root,'retry',()=>showFriends(query));
    }
  }
  function showConversation(friend){
    const name=friend.profile?.username?'@'+friend.profile.username:friend.name;
    const root=panel('Chat with '+name,ChatUI.markup('Messages with '+name));
    ChatUI.mount(root,'friends/'+encodeURIComponent(friend.id)+'/chat',{onRead:()=>refreshNotifications(true),backToChat:()=>showConversation(friend)});
  }
  async function showBase(previous,friend,query,practice=false){
    const {name,base,scene}=await cloud.api('friends/'+friend+'/base?view=island');
    if(!currentPanel(previous))return;
    SceneTravel.go(()=>{
      if(!currentPanel(previous))return;
      UI.closeModal();
      ArchipelagoView.visitFriend(friend,name,base,()=>showFriends(query,'profile-'+friend),scene,practice);
    });
  }
  async function open(){
    if(cloud.verified)await showFriends();
  }
  return {
    open,showConversation,loadProfile,editProfile,requireSignIn,requireProfile,avatar,identity,refreshNotifications,pictureCropEditor,bindPictureCrop,
    get profile(){return cloud.link&&cloud.link.player.id===profileOwner?ownProfile:null;}
  };
})();
