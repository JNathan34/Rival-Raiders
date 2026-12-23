const ClanUI=(()=>{
  const cloud=CloudVillage;
  const e=value=>UI.escape(String(value));
  const button=(label,id,style='')=>'<button type="button" class="ui-button '+style+'" data-clan-action="'+e(id)+'">'+e(label)+'</button>';
  const submit=label=>'<button type="submit" class="ui-button primary">'+e(label)+'</button>';
  const emblem=(name,size=36)=>icon(Object.hasOwn(clanEmblems,name)?name:'shield',size);
  const avatarUrl=clan=>clan?.avatarVersion?'/api/clans/'+encodeURIComponent(clan.id)+'/avatar?v='+encodeURIComponent(clan.avatarVersion):null;
  const avatar=source=>source?'<img src="'+e(source)+'" alt="" decoding="async">':'';
  const path=clan=>'clans/'+encodeURIComponent(clan.id);
  const current=root=>root.isConnected&&UI.isModalOpen()&&cloud.verified;

  function panel(markup,directory=false,switchable=directory,chatMode='',ownClan=null){
    UI.reserveResourceSpace();
    UI.modal(ownClan?.name??'Clans','<section class="friends-content clan-content"><p class="friends-feedback" role="status" hidden></p>'+markup+'</section>',[],ownClan?'':'shield',switchable?'utility':'dialog',!!chatMode);
    $('dialogPanel').classList.add('clans-panel');
    $('dialogPanel').classList.toggle('clans-directory-panel',directory);
    $('dialogPanel').classList.toggle('clans-chat-panel',chatMode==='active');
    $('panelbody').scrollTop=0;
    return $('panelbody').querySelector('.clan-content');
  }
  function feedback(root,message,error=!!message){
    const notice=root.querySelector('.friends-feedback');
    notice.textContent=message;
    notice.hidden=!message;
    notice.classList.toggle('error',error);
    if(message)notice.scrollIntoView({block:'nearest'});
  }
  async function act(root,control,task){
    if(!current(root)||control.disabled)return;
    control.disabled=true;
    feedback(root,'');
    try{await task();}
    catch(error){if(current(root))feedback(root,error.message);}
    finally{control.disabled=false;}
  }
  function bind(root,id,task,scope=root){
    const control=Array.from(scope.querySelectorAll('[data-clan-action]')).find(node=>node.dataset.clanAction===id);
    control.onclick=()=>act(root,control,task);
  }
  function form(root,id,task){
    const field=root.querySelector('#'+id);
    field.onsubmit=event=>{
      event.preventDefault();
      const data=new FormData(field);
      void act(root,field.querySelector('[type="submit"]'),()=>task(data));
    };
  }
  function clanMetadata(clan,showVisibility=false){
    return [showVisibility?(clan.visibility==='private'?'Private':'Public'):'','Level '+clan.level,
      clan.memberCount+' / '+clan.memberLimit+' players'].filter(Boolean).join(' · ');
  }
  function identity(clan,heading='h3'){
    const metadata=clanMetadata(clan);
    return '<div class="clan-identity"><span class="clan-emblem" aria-hidden="true">'+emblem(clan.emblem)+avatar(avatarUrl(clan))+'</span><div><'+heading+'>'+e(clan.name)+'</'+heading+'>'+
      '<p>'+e(metadata)+'</p></div></div>'+
      (clan.description?'<p class="clan-description">'+e(clan.description)+'</p>':'');
  }

  let viewRequest=0;
  async function open(query='',tab='chat',switching=false){
    if(!cloud.verified)return;
    const browse=tab==='browse',request=++viewRequest;
    const existing=switching?$('panelbody').querySelector('.clan-content'):null;
    const focused=document.activeElement;
    const focusKeyboardTab=!!existing&&(existing.contains(focused)||$('paneltitle').contains(focused))&&focused.matches(':focus-visible');
    const loading=existing||panel('<p role="status">Opening clans…</p>',browse,true,tab==='chat'?'loading':'');
    const stillOpen=()=>request===viewRequest&&current(loading);
    try{
      const params=new URLSearchParams();
      if(query)params.set('q',query);
      const endpoint='clans'+(params.size?'?'+params:'');
      let data=await cloud.api(endpoint);
      if(data.locked&&stillOpen()&&cloud.link?.island==='survival'&&headquartersProgress()>=clanUnlockHeadquarters){
        await cloud.flush();
        if(!stillOpen())return;
        data=await cloud.api(endpoint);
      }
      if(!stillOpen())return;
      if(data.locked){
        panel('<p>Clans unlock at Headquarters level '+clanUnlockHeadquarters+' on your Survival island.</p>');
      }else if(data.clan){
        showClan(data,tab==='members'?'members':'chat',switching);
        if(focusKeyboardTab){
          const selected=$('paneltitle').querySelector('button');
          requestAnimationFrame(()=>{if(selected?.isConnected)selected.focus({preventScroll:true});});
        }
      }else{
        showDirectory(data.clans,query);
        if(switching)$('panelbody').querySelector('.clan-content')?.classList.add('clan-tab-enter');
      }
    }catch(error){
      if(!stillOpen())return;
      const root=panel('<div class="friends-actions">'+button('Try again','retry','primary')+'</div>');
      feedback(root,error.message);
      bind(root,'retry',()=>open(query,tab));
    }
  }
  function showDirectory(clans,query){
    const canJoin=clan=>clan.memberCount<clan.memberLimit;
    const rows=clans.map(clan=>'<article class="clan-card clan-list-card"><div class="clan-summary">'+identity(clan)+'</div>'+
      (canJoin(clan)?button('Join','join-'+clan.id):clan.memberCount>=clan.memberLimit?'<span class="clan-full">Full</span>':'')+'</article>').join('');
    const root=panel('<div class="clan-directory-header"><h3 id="public-clans-heading">Public clans</h3><div class="friends-actions">'+
      button('Join with code','join-private')+button('Create clan','create','primary')+'</div></div>'+
      '<form class="friends-field clan-search" id="clan-search">'+
      '<label for="clan-query" class="visually-hidden">Find a public clan</label>'+
      '<input id="clan-query" name="query" type="search" placeholder="Find a public clan" value="'+e(query)+'" maxlength="'+clanNameLimit+
      '" autocomplete="off">'+submit('Search')+'</form>'+
      '<div class="clan-list" role="region" aria-labelledby="public-clans-heading">'+(rows||'<p>'+
      (query?'No public clans match that name.':'No public clans yet.')+'</p>')+'</div>',true);
    bind(root,'create',()=>showSettings());
    bind(root,'join-private',()=>showCodeForm(query));
    form(root,'clan-search',data=>open(String(data.get('query')).trim(),'browse'));
    for(const clan of clans.filter(canJoin))bind(root,'join-'+clan.id,async()=>{
      await cloud.api(path(clan)+'/join','POST');
      if(current(root))await open();
    });
  }

  function showCodeForm(query){
    const root=panel('<form class="clan-form" id="clan-code-form"><h3>Join a private clan</h3>'+
      '<label for="clan-code">Clan code</label><input id="clan-code" name="code" required minlength="'+clanJoinCodeLength+
      '" maxlength="'+clanJoinCodeLength+'" autocapitalize="characters" autocomplete="off" spellcheck="false">'+
      '<div class="friends-actions">'+submit('Join clan')+button('Cancel','cancel')+'</div></form>');
    bind(root,'cancel',()=>open(query,'browse'));
    form(root,'clan-code-form',async data=>{
      await cloud.api('clans/join-private','POST',{code:data.get('code')});
      if(current(root))await open();
    });
  }

  function showSettings(clan=null){
    const badges=Object.entries(clanEmblems).map(([value,label])=>'<label class="clan-emblem-option" title="'+e(label)+'">'+
      '<input class="visually-hidden" type="radio" name="emblem" value="'+value+'"'+((clan?.emblem??'shield')===value?' checked':'')+' required>'+
      '<span aria-hidden="true">'+emblem(value,28)+'</span><span class="visually-hidden">'+e(label)+'</span></label>').join('');
    const sizes=clanMemberLimits.map(limit=>'<option value="'+limit+'"'+(limit===(clan?.memberLimit??10)?' selected':'')+
      (limit<(clan?.memberCount??0)?' disabled':'')+'>'+limit+' players</option>').join('');
    const root=panel('<form id="clan-settings" class="clan-form"><div class="player-profile-fields clan-edit-fields">'+
      '<section class="clan-edit-picture"><div id="clan-picture-preview" class="clan-emblem" aria-hidden="true">'+
      emblem(clan?.emblem,42)+avatar(avatarUrl(clan))+'</div><div class="clan-picture-controls"><strong>Clan picture <small>(optional)</small></strong>'+
      '<label class="clan-picture-chooser ui-button" for="clan-picture">'+icon('edit',16)+'Choose picture'+
      '<input id="clan-picture" type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-describedby="clan-picture-help"></label>'+
      '<small id="clan-picture-help">Up to 10 MB. Crop it before saving, or leave it blank to use your emblem.</small>'+
      '<div'+(clan?.avatarVersion?'':' hidden')+' id="clan-remove-picture">'+button('Remove picture','remove-picture')+'</div></div></section>'+
      '<label for="clan-name">Clan name</label>'+
      '<input id="clan-name" name="name" required minlength="3" maxlength="'+clanNameLimit+'" value="'+e(clan?.name??'')+'">'+
      '<label for="clan-description">Description <span>(optional)</span></label><input id="clan-description" name="description" maxlength="'+
      clanDescriptionLimit+'" value="'+e(clan?.description??'')+'">'+
      '<div class="clan-settings-options"><div><label for="clan-capacity">Member limit</label>'+
      '<select id="clan-capacity" name="memberLimit" aria-describedby="clan-capacity-help">'+sizes+'</select>'+
      '<small id="clan-capacity-help">'+(clan?clan.memberCount+' currently in the clan. Existing members stay.':'Up to 50 players. You can change this later.')+'</small></div>'+
      '<div><label for="clan-visibility">Clan privacy</label><select id="clan-visibility" name="visibility">'+
      '<option value="public">Public</option><option value="private"'+(clan?.visibility==='private'?' selected':'')+
      '>Private (join by code)</option></select></div></div>'+
      '<fieldset class="clan-emblems"><legend>Clan emblem</legend><div>'+badges+'</div></fieldset>'+
      '<div class="friends-actions clan-edit-actions">'+submit(clan?'Save changes':'Create clan')+button('Cancel','cancel')+
      '</div></div>'+FriendNetworkUI.pictureCropEditor()+'</form>');
    $('paneltitle').textContent=clan?'Edit clan':'Create clan';
    $('dialogPanel').classList.add('clan-editor-panel');
    let picture, pictureSource=avatarUrl(clan);
    const file=root.querySelector('#clan-picture'), preview=root.querySelector('#clan-picture-preview');
    const remove=root.querySelector('#clan-remove-picture');
    const paint=()=>{
      const selected=root.querySelector('input[name="emblem"]:checked');
      preview.innerHTML=emblem(selected?.value??'shield',42)+avatar(pictureSource);
      remove.hidden=!pictureSource;
    };
    const crop=FriendNetworkUI.bindPictureCrop(root,file,()=>current(root),source=>{
      picture=source.split(',')[1];pictureSource=source;paint();
    });
    for(const choice of root.querySelectorAll('input[name="emblem"]'))choice.onchange=paint;
    bind(root,'remove-picture',()=>{crop.close();picture=null;pictureSource=null;paint();});
    bind(root,'cancel',()=>open('',clan?'members':'chat'));
    form(root,'clan-settings',async data=>{
      await cloud.api(clan?path(clan):'clans',clan?'PUT':'POST',{
        name:data.get('name'),description:data.get('description'),emblem:data.get('emblem'),
        memberLimit:Number(data.get('memberLimit')),visibility:data.get('visibility'),
        ...(picture!==undefined?{avatar:picture}:{}),
      });
      if(current(root)){await open('','members');UI.toast(clan?'Clan updated.':'Clan created.');}
    });
  }

  function showClan({clan,members,playerId},tab,switching=false){
    const chat=tab==='chat',leader=clan.role==='leader';
    const invite=leader&&clan.joinCode?'<section class="friends-section"><label for="clan-invite-code">Private clan code</label>'+
      '<div class="friends-field"><input id="clan-invite-code" value="'+e(clan.joinCode)+'" readonly>'+
      button('Copy code','copy')+'</div></section>':'';
    const memberView=invite+'<p>'+clan.raidWins%clanWinsPerLevel+' / '+clanWinsPerLevel+' multiplayer raid wins toward Level '+(clan.level+1)+'</p>'+
      '<ul class="clan-roster">'+members.map(member=>'<li><strong>@'+e(member.username)+'</strong>'+
      (member.role==='leader'?'<span>Leader</span>':'')+(leader&&member.id!==playerId?button('Remove','remove-'+member.id):'')+'</li>').join('')+'</ul>'+
      '<div class="friends-actions clan-profile-actions">'+(leader?button('Edit clan','manage','primary'):'')+button('Leave clan','leave','danger')+'</div>';
    const profileTitle=chat?'Open '+clan.name+' profile and members':'Back to clan chat';
    const root=panel(chat?ChatUI.markup('Clan chat'):'<div class="clan-tab-body">'+
      (clan.description?'<p class="clan-description">'+e(clan.description)+'</p>':'')+memberView+'</div>',false,true,chat?'active':'',clan);
    $('dialogPanel').classList.add('clans-tab-panel','clan-profile-header-panel');
    const header=$('paneltitle');
    const arrow='<span class="clan-header-arrow" aria-hidden="true"></span>';
    header.innerHTML='<button type="button" class="clan-header-button'+(chat?'':' clan-header-back')+'" data-clan-action="'+(chat?'members':'back')+'" title="'+e(profileTitle)+'">'+
      (chat?'':arrow)+'<span class="clan-emblem" aria-hidden="true">'+emblem(clan.emblem)+avatar(avatarUrl(clan))+'</span>'+
      '<span class="clan-header-copy"><strong>'+e(clan.name)+'</strong><small>'+e(clanMetadata(clan,true))+'</small></span>'+
      (chat?arrow:'')+'<span class="visually-hidden">. '+e(chat?'View profile and members':'Back to clan chat')+'</span></button>';
    if(switching)root.classList.add('clan-tab-enter');
    if(chat){
      bind(root,'members',()=>open('','members',true),header);
      ChatUI.mount(root,path(clan)+'/chat');
    }else{
      bind(root,'back',()=>open('','chat',true),header);
      if(leader)bind(root,'manage',()=>showSettings(clan));
      bind(root,'leave',()=>confirmDeparture(clan));
      if(leader){
        if(invite)bind(root,'copy',async()=>{
          await navigator.clipboard.writeText(clan.joinCode);
          if(current(root))feedback(root,'Clan code copied.',false);
        });
        for(const member of members.filter(member=>member.id!==playerId))bind(root,'remove-'+member.id,()=>confirmDeparture(clan,member));
      }
    }
  }
  function confirmDeparture(clan,member){
    const label=member?'Remove member':'Leave clan';
    const message=member?'Remove @'+member.username+' from '+clan.name+'?':
      'Leave '+clan.name+'? '+(clan.memberCount===1?'The clan and its chat will be deleted.':clan.role==='leader'?'Leadership will pass to the longest-serving member.':'');
    const root=panel('<p>'+e(message)+'</p><div class="friends-actions">'+button(label,'confirm','danger')+button('Cancel','cancel')+'</div>');
    bind(root,'cancel',()=>open('','members'));
    bind(root,'confirm',async()=>{
      await cloud.api(path(clan)+(member?'/members/'+encodeURIComponent(member.id):'/membership'),'DELETE');
      if(current(root))await open('',member?'members':'chat');
    });
  }

  return {open};
})();
