const ActivityLog=(()=>{
  const button=document.getElementById('chartActivityButton');
  const titles={victory:'Raid won',defeat:'Raid repelled',retreat:'Retreated',timeout:'Time ran out',
    liberated:'Island liberated',captured:'Resource base captured',defended:'Home base defended',lost:'Home base raided'};
  const filters={all:'All',battle:'Battles',map:'Map events'};
  const dateFormat=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  let active,filter='all',notice=null;
  function paintNotice(){
    const unread=!!notice&&notice.id!==notice.read;
    for(const [node,label] of [[button,'Activity Log'],[document.getElementById('overviewButton'),'Map']]){
      if(!node)continue;
      node.toggleAttribute('data-defense',unread);
      node.setAttribute('aria-label',label+(unread?' · New island defence report':''));
    }
  }
  function updateDefenseNotice(session){
    const owner=session.player?.id;
    if(session.island!=='survival'||!owner||!/^\d{1,18}$/.test(session.lastDefense)){
      notice=null;paintNotice();return;
    }
    const id=String(session.lastDefense);
    if(notice?.owner===owner&&notice.id===id)return;
    const key='rival-raiders-defense-'+owner;
    let read=null;
    try{read=localStorage.getItem(key);}catch{}
    notice={owner,id,key,read};
    paintNotice();
  }
  function readDefenses(entries){
    if(!notice||notice.read===notice.id||!entries.some(e=>e.remote&&e.direction==='defense'&&e.id===notice.id))return;
    notice.read=notice.id;
    try{localStorage.setItem(notice.key,notice.read);}catch{}
    paintNotice();
  }
  const arrivalSeen=new Map();
  async function arrivalLoss(link){
    const current=notice;
    if(!current||current.owner!==link.player.id)return null;
    const key=current.key+'-arrival';
    let read=arrivalSeen.get(key)||current.read;
    try{read=localStorage.getItem(key)||read;}catch{}
    const valid=/^\d{1,18}$/;
    if(valid.test(read)&&BigInt(read)>=BigInt(current.id))return null;
    const data=await CloudVillage.api('raids/activity?defenses=1');
    if(notice!==current||CloudVillage.link!==link)return null;
    const entries=(Array.isArray(data.entries)?data.entries:[]).filter(e=>e?.direction==='defense'&&valid.test(e.id));
    if(!entries.some(e=>e.id===current.id))return null;
    const recent=entries.filter(e=>valid.test(read)?BigInt(e.id)>BigInt(read)&&BigInt(e.id)<=BigInt(current.id):e.id===current.id);
    const losses=recent.filter(e=>e.outcome==='lost');
    const amounts={};
    for(const e of losses)for(const key of ['gold','wood','stone','iron','wheat']){
      const value=e.loot?.[key];
      if(Number.isSafeInteger(value)&&value>0)amounts[key]=(amounts[key]||0)+value;
    }
    const acknowledge=()=>{
      arrivalSeen.set(key,current.id);
      try{localStorage.setItem(key,current.id);}catch{}
    };
    if(!losses.length){acknowledge();return null;}
    return {count:losses.length,subject:losses[0].username?'@'+losses[0].username:losses[0].subject,amounts,acknowledge};
  }

  function recordBattle({site,mission,orders,result}){
    return recordActivity({kind:'battle',direction:'attack',subject:site?.name,outcome:result?.captured?'captured':
      result?.liberated?'liberated':result?.reason,siteId:site?.id,replay:{site,mission,orders}});
  }

  function eventStyle(entry){
    const {kind,direction,outcome}=entry;
    if(kind==='battle'){
      const positive=['victory','captured','liberated','defended'].includes(outcome);
      return [titles[outcome],direction==='defense'?'shield':positive?'check':'flag',positive?'good':'bad'];
    }
    if(kind==='region')return ['Region charted','map','discovery'];
    if(kind==='chest')return ['Treasure found','dailyChest','reward'];
    if(kind==='outpost')return [outcome==='captured'?'Resource base captured':outcome==='lost'?'Resource base lost':'Resource base defended',
      'shield',outcome==='lost'?'bad':'good'];
    return [outcome==='lost'?'Camp lost':outcome==='defended'?'Camp defended':'Island liberated',
      'home',outcome==='lost'?'bad':'good'];
  }
  const findIsland=entry=>{
    if(!entry||entry.remote)return null;
    const kind=entry.kind==='camp'?'ai':entry.kind==='outpost'?'resource':
      entry.kind==='battle'&&entry.direction==='attack'?
        ({liberated:'ai',captured:'resource'})[entry.outcome]:null;
    if(!kind)return null;
    // Older takeover events embed the island ID in their event ID. Older raid
    // wins may only have a name left after their replay expires.
    const legacy=entry.id.match(/^(?:camp|outpost)-(.+)-\d+$/)?.[1];
    const id=entry.siteId||entry.replay?.site.id||legacy;
    if(id){
      const site=chartSites.get(id);
      return site?.kind===kind&&archipelagoSiteVisible(site)?site:null;
    }
    const sites=archipelagoSites.filter(site=>site.kind===kind&&site.name===entry.subject&&archipelagoSiteVisible(site));
    return sites.length===1?sites[0]:null;
  };
  function row(entry,index){
    const [title,art,tone]=eventStyle(entry);
    const at=new Date(entry.at);
    const reconstruction=Boolean(islandLossSnapshot(entry));
    const replay=Boolean(entry.replay||entry.remote&&entry.replayAvailable);
    const subject=UI.escape(entry.subject+(entry.remote&&entry.detail.username?' · @'+entry.detail.username:''));
    const gems=entry.gems?'<span class="activity-gems">'+icon('gems',16)+'<span>'+entry.gems+
      '<span class="visually-hidden"> crystals</span></span></span>':'';
    const watch=reconstruction?'<div class="activity-buttons"><button type="button" class="ui-button activity-replay" data-activity-replay="'+index+
      '" aria-label="Watch AI takeover reconstruction at '+subject+'"><span aria-hidden="true" class="activity-play"></span>Replay</button>'+
      '<small class="activity-reconstruction-label">Reconstruction</small></div>':
      replay?'<div class="activity-buttons"><button type="button" class="ui-button activity-replay" data-activity-replay="'+index+
      '" aria-label="Watch replay against '+subject+'"><span aria-hidden="true" class="activity-play"></span>Replay</button>'+
      '<button type="button" class="ui-button" data-activity-share="'+index+'" aria-label="Share replay against '+subject+'">Share</button></div>':
      entry.kind==='battle'?'<span class="activity-no-replay">Replay unavailable</span>':'';
    const info='<span class="activity-entry-icon">'+icon(art,24)+
      '</span><span class="activity-entry-copy"><strong>'+title+'</strong><span>'+subject+gems+
      '</span><time datetime="'+at.toISOString()+'">'+dateFormat.format(at)+'</time></span>';
    return '<li class="activity-entry" data-tone="'+tone+'">'+(findIsland(entry)?
      '<button type="button" class="activity-map-jump" data-activity-map="'+index+'" aria-label="'+
      UI.escape(title+': '+entry.subject+'. Show on map')+'">'+info+
      '<span class="activity-map-direction" aria-hidden="true">'+icon('map',20)+'<span>Show on map</span></span></button>':
      info)+watch+'</li>';
  }
  async function share(entry){
    if(!entry||document.querySelector('.replay-share'))return;
    const dialog=document.createElement('dialog');
    dialog.className='replay-share';
    dialog.setAttribute('aria-labelledby','shareReplayTitle');
    dialog.innerHTML='<h2 id="shareReplayTitle">Share replay</h2><strong>'+UI.escape(entry.subject)+'</strong>'+
      '<p role="status">Loading friends…</p><div class="replay-friends"></div>'+
      '<button type="button" class="ui-button" data-close>Close</button>';
    const list=dialog.querySelector('.replay-friends'),status=dialog.querySelector('[role="status"]');
    const view=active,close=dialog.querySelector('[data-close]');
    dialog.onkeydown=event=>event.stopPropagation();
    dialog.oncancel=event=>{if(close.disabled)event.preventDefault();};
    dialog.onclose=()=>dialog.remove();
    close.onclick=()=>dialog.close();
    document.body.append(dialog);
    dialog.showModal();
    try{
      const {friends}=await CloudVillage.api('friends');
      if(!dialog.open)return;
      for(const friend of friends.filter(f=>f.status==='accepted')){
        const row=document.createElement('button'),requestId=crypto.randomUUID();
        row.type='button';
        row.innerHTML=FriendNetworkUI.avatar(friend.profile)+'<strong>'+
          UI.escape(friend.profile?.username?'@'+friend.profile.username:friend.name)+'</strong><span>Send</span>';
        row.onclick=async()=>{
          if(close.disabled||!isOpen(view))return;
          close.disabled=true;
          list.inert=true;
          status.textContent='Sending replay…';
          try{
            if(!entry.remote)await CloudVillage.flush();
            if(!dialog.open||!isOpen(view)){dialog.close();return;}
            await CloudVillage.api('friends/'+encodeURIComponent(friend.id)+'/chat/replay','POST',
              {id:entry.id,remote:!!entry.remote,requestId});
            dialog.close();
            if(isOpen(view))FriendNetworkUI.showConversation(friend);
          }catch(error){status.textContent=error.message||'Could not send replay. Try again.';}
          finally{close.disabled=false;list.inert=false;}
        };
        list.append(row);
      }
      status.textContent=list.childElementCount?'Choose a friend to send this replay to.':'Add a friend to share replays.';
    }catch(error){status.textContent=error.message||'Could not load friends.';}
  }
  function isOpen(view){
    return view===active&&view.state===state&&UI.isModalOpen()&&document.getElementById('activityEntries')===view.list;
  }
  function render(view){
    if(!isOpen(view))return;
    const records=[...(state.activityLog??[]),...view.online].sort((a,b)=>b.at-a.at);
    view.visible=records.filter(entry=>filter==='all'||(filter==='map'?entry.kind!=='battle':entry.kind==='battle'||islandLossSnapshot(entry)));
    readDefenses(view.visible);
    for(const tab of view.tabs)tab.setAttribute('aria-pressed',String(tab.dataset.activityFilter===filter));
    const empty={all:'No activity yet.',battle:'No battles recorded yet.',map:'No map activity yet.'};
    view.list.innerHTML=view.visible.length?view.visible.map(row).join(''):
      '<li class="activity-empty">'+(view.pending?'Loading battle history…':empty[filter])+'</li>';
    view.refreshScrollThumb?.();
  }
  async function watch(view,node){
    const entry=view.visible[Number(node.dataset.activityReplay)];
    if(!entry||view.fetching)return;
    try{
      const reconstruction=Boolean(islandLossSnapshot(entry));
      let replay=reconstruction?reconstructIslandLoss(entry):entry.replay;
      if(reconstruction&&!replay){view.status.textContent='This AI takeover could not be reconstructed.';return;}
      if(!replay){
        view.fetching=true;node.disabled=true;view.status.textContent='Loading replay…';
        replay=activityReplay(await CloudVillage.api('raids/'+encodeURIComponent(entry.id)+'/replay'));
      }
      if(!isOpen(view))return;
      view.status.textContent='';
      if(!replay||!BattleView.replay(replay.site,replay.mission,replay.orders,{back:()=>open(),defending:reconstruction||entry.direction==='defense',reconstruction}))
        view.status.textContent='This replay is unavailable.';
    }catch{
      if(isOpen(view))view.status.textContent='Could not load the replay. Try again.';
    }finally{view.fetching=false;node.disabled=false;}
  }
  async function loadOnline(view){
    try{
      const data=await CloudVillage.api('raids/activity');
      if(!isOpen(view))return;
      const entries=Array.isArray(data.entries)?data.entries:[];
      const onlineEntries=entries.filter(entry=>entry&&/^\d{1,18}$/.test(entry.id));
      const details=new Map(onlineEntries.map(entry=>[entry.id,entry]));
      view.online=normalizeActivityLog(onlineEntries).map(entry=>{
        const detail=details.get(entry.id);
        return {...entry,remote:true,detail,replayAvailable:detail.replayAvailable===true};
      });
    }catch{
      if(isOpen(view))view.status.textContent='Online battle history unavailable.';
    }finally{view.pending=false;render(view);}
  }
  function attachScrollThumb(view,panel){
    const scroller=document.getElementById('panelbody'),toolbar=scroller.querySelector('.activity-toolbar');
    let thumb=document.getElementById('activityScrollThumb');
    if(!thumb){
      thumb=document.createElement('span');
      thumb.id='activityScrollThumb';thumb.className='activity-scroll-thumb';
      thumb.tabIndex=0;thumb.hidden=true;
      thumb.setAttribute('role','scrollbar');
      thumb.setAttribute('aria-label','Scroll Activity Log');
      thumb.setAttribute('aria-orientation','vertical');
      thumb.setAttribute('aria-controls','panelbody');
      thumb.setAttribute('aria-valuemin','0');
      panel.append(thumb);
    }
    const railInset=3;
    let drag=null,max=0,travel=0;
    const refresh=()=>{
      if(!isOpen(view)){thumb.hidden=true;return;}
      max=Math.max(0,scroller.scrollHeight-scroller.clientHeight);
      const tabsHeight=toolbar?.offsetHeight||0;
      const viewport=Math.max(0,scroller.clientHeight-tabsHeight);
      const rail=Math.max(0,viewport-railInset*2);
      thumb.hidden=!max||!rail;
      if(thumb.hidden)return;
      const height=Math.min(rail,Math.max(35,rail*viewport/(viewport+max)));
      travel=Math.max(0,rail-height);
      thumb.style.setProperty('--activity-thumb-height',height+'px');
      thumb.style.setProperty('--activity-thumb-top',(scroller.offsetTop+tabsHeight+railInset+travel*Math.max(0,Math.min(max,scroller.scrollTop))/max)+'px');
      thumb.setAttribute('aria-valuemax',String(max));
      thumb.setAttribute('aria-valuenow',String(Math.round(scroller.scrollTop)));
    };
    scroller.onscroll=refresh;
    thumb.onpointerdown=event=>{
      if(event.button!==0||!isOpen(view)||!travel)return;
      event.preventDefault();thumb.focus({preventScroll:true});
      drag={id:event.pointerId,y:event.clientY,start:scroller.scrollTop};
      thumb.setPointerCapture(event.pointerId);
    };
    thumb.onpointermove=event=>{
      if(drag?.id===event.pointerId&&travel&&isOpen(view))
        scroller.scrollTop=drag.start+(event.clientY-drag.y)*max/travel;
    };
    thumb.onlostpointercapture=()=>{drag=null;};
    thumb.onpointercancel=()=>{drag=null;};
    thumb.onkeydown=event=>{
      const n={ArrowUp:-40,ArrowDown:40,PageUp:-scroller.clientHeight,PageDown:scroller.clientHeight,Home:-max,End:max};
      if(!Object.hasOwn(n,event.key)||!isOpen(view))return;
      event.preventDefault();event.stopPropagation();scroller.scrollTop+=n[event.key];
    };
    view.scrollObserver=new ResizeObserver(refresh);
    view.scrollObserver.observe(scroller);view.scrollObserver.observe(view.list);
    if(toolbar)view.scrollObserver.observe(toolbar);
    view.refreshScrollThumb=refresh;
  }
  function open(){
    if(notice&&notice.read!==notice.id&&filter==='map')filter='battle';
    const tabs=Object.entries(filters).map(([key,label])=>'<button type="button" class="ui-button" data-activity-filter="'+
      key+'" aria-pressed="'+(filter===key)+'">'+label+'</button>').join('');
    UI.modal('Activity Log',
      '<div class="activity-toolbar" role="group" aria-label="Filter activity">'+tabs+'</div>'+
      '<p class="activity-status" id="activityStatus" role="status"></p><ol class="activity-entries" id="activityEntries"></ol>',[],'journal','drawer');
    const panel=document.getElementById('dialogPanel');
    panel.classList.add('activity-panel');
    active?.scrollObserver?.disconnect();
    const view=active={list:document.getElementById('activityEntries'),status:document.getElementById('activityStatus'),
      tabs:document.querySelectorAll('[data-activity-filter]'),pending:!!(serverVillage&&!sandboxResources&&globalThis.CloudVillage?.verified),
      state,online:[],fetching:false};
    attachScrollThumb(view,panel);
    view.list.addEventListener('click',event=>{
      const jump=event.target.closest('[data-activity-map]');
      if(jump){
        const site=findIsland(view.visible[Number(jump.dataset.activityMap)]);
        if(!site){view.status.textContent='This island is no longer visible on your map.';return;}
        UI.closeModal();
        ArchipelagoView.focusActivityIsland(site);
        return;
      }
      const node=event.target.closest('[data-activity-replay]');
      if(node)void watch(view,node);
      const button=event.target.closest('[data-activity-share]');
      if(button)share(view.visible[Number(button.dataset.activityShare)]);
    });
    for(const tab of view.tabs)tab.onclick=()=>{filter=tab.dataset.activityFilter;render(view);};
    render(view);
    if(view.pending)void loadOnline(view);
  }
  if(button)button.onclick=open;
  return {open,updateDefenseNotice,arrivalLoss,record:recordActivity,recordBattle};
})();
