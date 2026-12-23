/* Original Rival Raiders interface. All game mutations flow through A. */
const UI=(()=>{
  const el=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=n=>Math.floor(Number(n)||0).toLocaleString('en-GB');
  const compactHud=new Intl.NumberFormat('en-GB',{notation:'compact',maximumFractionDigits:1});
  const compactResources=new Intl.NumberFormat('en-GB',{notation:'compact',maximumFractionDigits:2});
  const touchPointer=matchMedia('(pointer: coarse)');
  function interfaceZoom(){
    const shortSide=Math.min(window.innerWidth,window.innerHeight);
    const mobile=touchPointer.matches||window.innerWidth<=600;
    // Scale to the available desktop space without letting a short, wide window crowd the island.
    const room=Math.min(window.innerWidth/1280,window.innerHeight/720);
    const fullWindowBase=Math.max(.9,Math.min(1.65,.9+Math.max(0,room-.82)*.65));
    // A snapped desktop window is narrow but normally tall. Keep controls readable
    // there while tapering the boost in very small or short windows.
    const narrowWindow=Math.max(0,Math.min(1,(1280-window.innerWidth)/220));
    const fit=Math.max(0,Math.min(1,(window.innerWidth-600)/100,(window.innerHeight-430)/260));
    const desktopBase=Math.max(fullWindowBase,.9+.32*narrowWindow*fit);
    const base=mobile?Math.max(.74,Math.min(.9,.78+(shortSide-360)/1200)):desktopBase;
    return Math.round(base*uiSize/DEFAULT_UI_SIZE*1000)/1000;
  }
  const playerLevelText=level=>level<1000?String(level):compactHud.format(level);
  const duration=durationLabel;
  const categoryNames={economy:'Economy',defense:'Defense',army:'Support',decor:'Decoration'};
  const resourceLabels={gold:'Gold',wood:'Wood',stone:'Stone',wheat:'Wheat',iron:'Iron',gems:'Crystals'};
  const statLabels={health:'Health',production:'Production',capacity:'Storage',damage:'Damage / sec',range:'Range',minimumRange:'Blind spot',splashRadius:'Splash radius',troops:'Troop spaces',
    builders:'Builders',statueSlots:'Active statues',statueStorage:'Stored statues',
    vaultGold:'Gold reserve',vaultWood:'Wood reserve',vaultStone:'Stone reserve',vaultIron:'Iron reserve',vaultProtection:'Protection on the rest',
    mineDamage:'Blast damage',triggerRange:'Trigger range',blastRange:'Blast radius',shockDuration:'Shock duration',marketBonusTrades:'Extra trades per offer'};
  const statIcons={health:'health',production:'collect',capacity:'stash',damage:'shield',range:'map',minimumRange:'map',splashRadius:'map',troops:'army',
    builders:'build',statueSlots:'gems',statueStorage:'stash',
    vaultGold:'gold',vaultWood:'wood',vaultStone:'stone',vaultIron:'iron',vaultProtection:'shield',
    mineDamage:'shield',triggerRange:'map',blastRange:'map',shockDuration:'clock',marketBonusTrades:'marketplace'};
  let initialized=false,buildingPanelId=null,buildingPanelSignature='',activePanel=null,activeResource='gold',previousFocus=null,toastTimeout=0,modelBatch=0,catalogCategory='economy',catalogQuery='',editSignature='',placementSignature='',livePanelSignature='';
  let spot=null,spotSignature='',spotPosition='',catalogSignature='',questSignature='',storageSignature='',populationSignature='',craftPanelSignature='',craftInfoSignature='',craftUpgradeSignature='',buildingPanelView='info',activeGunboatAbility,gunboatAbilitySignature='';
  let craftUpgradeInProgress=false;
  let selectedBerth=0;
  let barracksTab='troops',barracksSignature='',barracksDetail=null,barracksDetailSignature='',barracksReadyTab=null,barracksReadyBuildings=new Map();
  let selectedElement='earth',elementalPanelSignature='';
  let dailyRewardSignature='',marketplaceSignature='',inventorySignature='';
  let stopShowroom=null,showroomReturn;
  const showroomThumbs=new Map();
  let dialogRevision=0;
  const uiTransitions=new Map();
  const shownFrame={opacity:1,translate:'0px 0px',scale:'1'};
  const motion={
    drawer:{from:{translate:'-105% 0'},to:{translate:'-105% 0'},enter:260,exit:190},
    crate:{from:{opacity:0,translate:'0 24px',scale:'.85'},to:{opacity:0,translate:'0 16px',scale:'.91'},enter:310,exit:200},
    dialog:{from:{opacity:.3,translate:'0 18px',scale:'.975'},to:{opacity:0,translate:'0 10px',scale:'.98'},enter:250,exit:170},
    sheet:{from:{translate:'0 calc(100% + 16px)'},to:{translate:'0 calc(100% + 16px)'},enter:360,exit:245},
    tray:{from:{opacity:.25,translate:'0 14px'},to:{opacity:0,translate:'0 9px'},enter:220,exit:150},
    label:{from:{opacity:.15},to:{opacity:0},enter:190,exit:135},
    actions:{from:{opacity:.35},to:{opacity:0},enter:165,exit:130},
    toolbar:{from:{opacity:.2,translate:'0 8px',scale:'.985'},to:{opacity:0,translate:'0 6px',scale:'.985'},enter:200,exit:145},
    questNotice:{from:{opacity:0,translate:'0 -14px',scale:'.96'},to:{opacity:0,translate:'0 -8px',scale:'.98'},enter:320,exit:210},
    swap:{from:{opacity:.55,translate:'0 7px'},to:{opacity:0},enter:185,exit:130}
  };
  const enterEase='cubic-bezier(.18,.78,.22,1)',exitEase='cubic-bezier(.4,0,.75,.5)';
  function clearTransition(root){
    const current=uiTransitions.get(root);
    if(!current)return;
    uiTransitions.delete(root);
    for(const animation of current.animations)animation.cancel();
  }
  function playTransition(root,visible,parts,animate=true){
    const prior=uiTransitions.get(root);
    const canAnimate=animate&&!reducedMotion.matches&&parts.every(([node])=>typeof node.animate==='function');
    const frames=canAnimate?parts.map(([node,preset])=>{
      const edge=visible?preset.from:preset.to;
      const end=Object.fromEntries(Object.keys(edge).map(key=>[key,shownFrame[key]]));
      const continuing=prior?.parts.some(([target,style])=>target===node&&(!visible||style===preset));
      const current=continuing?getComputedStyle(node):null;
      const start=current?Object.fromEntries(Object.keys(edge).map(key=>[key,current[key]])):visible?edge:end;
      return [node,[start,visible?end:edge],visible?preset.enter:preset.exit];
    }):[];
    clearTransition(root);
    // Keep the exit visible while releasing focus and pointer interaction immediately.
    root.inert=!visible;
    if(visible)root.hidden=false;
    if(!canAnimate){root.hidden=!visible;return;}
    const animations=frames.map(([node,keyframes,duration])=>node.animate(keyframes,{duration,easing:visible?enterEase:exitEase,fill:'both'}));
    const transition={visible,parts,animations};
    uiTransitions.set(root,transition);
    Promise.all(animations.map(animation=>animation.finished)).then(()=>{
      if(uiTransitions.get(root)!==transition)return;
      root.hidden=!visible;
      clearTransition(root);
    },()=>{});
  }
  function setSurfaceVisible(root,visible,parts=[[root,motion.tray]],animate=true){
    const transition=uiTransitions.get(root);
    if(transition?animate&&transition.visible===visible:root.hidden!==visible)return;
    playTransition(root,visible,parts,animate);
  }
  const spotParts=()=>[[el('spotLabel'),motion.label],[el('spotActions'),motion.actions]];
  const isModalOpen=()=>activePanel!==null;
  const costObject=cost=>typeof cost==='number'?{gold:cost}:cost||{};
  function victoryPreview(rewards,tier,playerRaid=false){
    const count=victoryMedalCount(tier);
    return '<strong>'+(playerRaid?'Reward':'Victory rewards')+'</strong>'+costMarkup(rewards,{reward:true,freeLabel:playerRaid?'No reward':'No cost'})+
      (sandboxResources?'':'<span class="medal-preview">'+icon('medal',18)+count+
        '<span class="visually-hidden"> '+(count===1?'medal':'medals')+'</span></span>');
  }
  function costMarkup(cost,options={}){
    const items=Object.entries(costObject(cost)).filter(([,v])=>v>0);
    return '<span class="cost-row '+(options.large?'large ':'')+(options.dark?'on-dark ':'')+(options.plain?'plain':'')+'">'+(items.length?items.map(([key,value])=>{
      const resource=resourceLabels[key]||key;
      return '<span class="cost-chip '+(!options.reward&&!afford({[key]:value})?'insufficient':'')+'" title="'+esc(number(value)+' '+resource)+'">'+
        icon(key,options.large?26:20)+'<span>'+number(value)+'</span><span class="visually-hidden"> '+esc(resource)+'</span></span>';
    }).join(''):'<span class="cost-chip free">'+(options.freeLabel||'No cost')+'</span>')+'</span>';
  }
  function button(label,action,options={}){
    return '<button type="button" class="ui-button '+(options.className||'')+'" data-ui-action="'+esc(action)+'"'+(options.arg!==undefined?' data-ui-arg="'+esc(options.arg)+'"':'')+(options.value!==undefined?' value="'+esc(options.value)+'"':'')+(options.disabled?' disabled':'')+(options.title?' title="'+esc(options.title)+'"':'')+(options.aria?' aria-label="'+esc(options.aria)+'"':'')+(options.pressed!==undefined?' aria-pressed="'+options.pressed+'"':'')+'>'+(options.icon?icon(options.icon,options.iconSize||22):'')+label+'</button>';
  }
  function fillIcons(root=document){root.querySelectorAll('[data-icon]').forEach(node=>{node.innerHTML=icon(node.dataset.icon,+node.dataset.iconSize||24);node.removeAttribute('data-icon');});}
  function hydrateModels(root){
    const batch=++modelBatch,images=Array.from(root.querySelectorAll('img[data-model]'));let pos=0;
    function next(){if(batch!==modelBatch)return;const img=images[pos++];if(!img)return;if(img.isConnected!==false){try{img.src=art(img.dataset.model,+img.dataset.modelLevel||1);}catch{}}
      if(pos<images.length)requestAnimationFrame(next);
    }
    if(images.length)requestAnimationFrame(next);
  }
  function suppliedBuildingArtwork(type,level){return type==='wall'?wallArtwork[level-1]:mineArtwork[type];}
  function mineArtworkClass(type){return Object.hasOwn(mineArtwork,type)?' class="mine-artwork"':'';}
  function modelImage(type,level=1,alt='',lazy=false){
    const image=suppliedBuildingArtwork(type,level)||(lazy?null:art(type,level));
    const source=image?'src="'+image+'"':'data-model="'+esc(type)+'" data-model-level="'+level+'"';
    return '<img'+mineArtworkClass(type)+' '+source+' alt="'+esc(alt||types[type]?.name||type)+'" draggable="false">';
  }
  function buildingStatsTable(b,current,next){
    const type=types[b.type],yieldName=resourceLabels[type.yield];
    const storedKey=type.stores?.length===1?type.stores[0]:type.yield,storedResource=resourceLabels[storedKey];
    const storageLabel=type.yield?'Uncollected '+yieldName.toLowerCase()+' limit':
      storedResource?storedResource+' storage':statLabels.capacity;
    const reservedMaterials=['vaultWood','vaultStone','vaultIron'];
    const rows=Object.entries(current).flatMap(([key,value])=>key==='vaultMaterials'
      ?reservedMaterials.map(material=>[material,value,key]):[[key,value,key]]
    ).map(([key,value,valueKey])=>{
      const label=key==='production'?yieldName+' / hr':key==='capacity'?storageLabel:statLabels[key];
      const delta=next&&typeof value==='number'?next[valueKey]-value:0;
      const resourceIcon=key==='production'?type.yield:key==='capacity'?storedKey:null;
      const statIcon=resourceIcon||statIcons[key];
      const suffix=key==='vaultProtection'?'%':key==='shockDuration'?' s':['triggerRange','blastRange','minimumRange','splashRadius'].includes(key)?' tiles':'';
      const display=n=>n.toLocaleString('en-GB');
      const values=display(value)+suffix+(next&&delta!==0?'<span class="stat-arrow" aria-hidden="true"> → </span><span class="visually-hidden"> to </span>'+display(next[valueKey])+suffix:'');
      return '<tr><th scope="row">'+icon(statIcon,23)+esc(label)+'</th><td>'+values+'</td>'+
        (next?'<td><span class="'+(delta>0?'stat-gain':'stat-steady')+'">'+(delta>0?'+'+display(delta):delta<0?display(delta):'&mdash;')+'</span></td>':'')+'</tr>';
    }).join('');
    const columns=next?'<thead><tr><th scope="col">Stat</th><th scope="col">Level '+b.l+' → '+(b.l+1)+'</th><th scope="col">Gain</th></tr></thead>':'';
    return '<table class="building-stats"><caption class="visually-hidden">Building stats</caption>'+columns+'<tbody>'+rows+'</tbody></table>';
  }
  function vaultProtectionExample(stats){
    const reserve=stats.vaultMaterials,percentage=stats.vaultProtection;
    const extra=reserve-Math.floor(reserve*(100-percentage)/100);
    return 'If your base is raided, the reserve shown for each resource is safe. The Vault also protects '+percentage+
      '% of whatever is above that reserve. For example, of '+number(reserve*2)+' wood, the first '+number(reserve)+' is safe, plus '+
      number(extra)+' more. That’s '+number(reserve+extra)+' wood protected. Only some of the rest can be stolen.';
  }
  function jobMarkup(b){
    const remaining=Math.max(0,((b.buildEndsAt||0)-Date.now())/1000),progress=Math.min(100,Math.max(0,(1-remaining*1000/(b.jobDuration||1))*100));
    return '<div class="job-card"><div class="job-head"><span>'+esc(b.upgradeTo?'Upgrading to level '+b.upgradeTo:'Construction in progress')+'</span><span data-countdown="'+b.buildEndsAt+'">'+duration(remaining)+'</span></div><div class="job-track"><i data-job-progress="'+b.buildEndsAt+'" data-job-duration="'+(b.jobDuration||1)+'" style="width:'+progress+'%"></i></div><div class="job-subtext">Your builder is working. Explore while you wait.</div>'+jobFinishMarkup(b)+'</div>';
  }
  function jobFinishMarkup(job){
    const finish=finishJobInfo(job),key=job.id??job.berth??'gunboat';
    return '<div class="job-finish" data-finish-job="'+esc(key)+'" data-finish-price="'+(finish.cost.gems||0)+'">'+
      button('<span>Finish now</span><span class="job-finish-price">'+costMarkup(finish.cost)+'</span>',
        job.id?'finishJob':'finishLandingCraft',{arg:key,className:'full job-finish-button',disabled:!finish.remaining,title:'View time remaining and finish cost'})+'</div>';
  }
  function jobTicks(){
    const now=Date.now();
    document.querySelectorAll('[data-countdown]').forEach(node=>{
      const remaining=(+node.dataset.countdown-now)/1000;
      node.textContent=remaining<=0&&node.dataset.finishedLabel?node.dataset.finishedLabel:duration(remaining);
    });
    document.querySelectorAll('[data-job-progress]').forEach(node=>{node.style.width=Math.min(100,Math.max(0,(1-(+node.dataset.jobProgress-now)/(+node.dataset.jobDuration||1))*100))+'%';});
    document.querySelectorAll('[data-finish-job]').forEach(node=>{
      const button=node.querySelector('button'),job=constructionJobAt(node.dataset.finishJob);
      if(!job||!button)return;
      const info=finishJobInfo(job);button.disabled=!info.remaining;
      if(+node.dataset.finishPrice!==(info.cost.gems||0)){
        node.dataset.finishPrice=String(info.cost.gems||0);
        node.querySelector('.job-finish-price').innerHTML=costMarkup(info.cost);
      }
    });
    const timer=el('panelbody').querySelector('[data-finish-dialog]');
    if(timer&&isModalOpen()){
      const job=constructionJobAt(timer.dataset.finishDialog);
      const info=finishJobInfo(job?.buildEndsAt===+timer.dataset.jobDeadline?job:null,+timer.dataset.reservedGems||0);
      const confirm=el('dialogFooter').querySelector('[data-modal-index="1"]');
      const price=String(info.cost.gems||0);
      if(timer.dataset.finishPrice!==price){
        timer.dataset.finishPrice=price;
        timer.querySelector('.job-finish-price').innerHTML=info.remaining?costMarkup(info.cost,{large:true}):'—';
      }
      const reason=timer.querySelector('.job-finish-reason');
      reason.textContent=info.reason;reason.hidden=!info.reason;
      confirm.disabled=!info.allowed;
    }
  }
  function hideSpot(){
    spot=null;spotSignature='';spotPosition='';
    setSurfaceVisible(el('spotSelection'),false,spotParts());
  }
  function hideSelection(){
    if(['building','craft','troopInfo','craftInfo','craftUpgrade','gunboatAbility','marketplace'].includes(activePanel))closeModal();
    hideSpot();
  }

  function spotButton(label,action,arg,art,options={}){
    const badge=options.badge?'<span class="spot-cost" aria-hidden="true">'+esc(options.badge)+'</span>':'';
    return button(badge,action,{className:'spot-button '+(options.primary?'spot-primary':''),arg,icon:art,iconSize:42,
      disabled:options.disabled,title:options.title||label,aria:options.aria||label});
  }
  function renderSpot(){
    if(!spot)return;
    const b=spot.kind==='building'?getBuilding(spot.id):null;
    const node=spot.kind==='obstacle'?obstacleById(spot.id):null;
    const craft=spot.kind==='craft'?vesselAt(spot.id):null;
    if(b?.stored||(!b&&!node&&!craft)){hideSpot();return;}
    let name,detail,actions,signature,research,researchTab;
    if(b){
      const type=types[b.type],resource=!editSession&&!b.buildEndsAt&&type.yield&&producerUnlocked(b.type)&&type.yield;
      const collectReason=resource&&(state.res[resource]>=resourceCaps()[resource]?'Storage is full':
        state.buildings.some(other=>!other.stored&&types[other.type].yield===resource&&other.storedYield>0&&!other.buildEndsAt)?'':'Nothing to collect');
      const decor=type.category==='decor',storeReason=decor&&decorationStoreReason(b);
      const working=!!b.buildEndsAt,canPreviewUpgrade=!decor&&!editSession&&!working&&!buildingWorkReason(b)&&!b.statue&&!isBarracksDefense(b.type)&&b.l<buildingLevelCap(b.type);
      const workshop=b.type==='sculptor'||b.type==='statuestorage';
      name=type.name;
      detail=b.statue?statueTiers[b.statue.tier].name+' · +'+statueBonus(b.statue)+'%':
        'Level '+b.l+(b.buildEndsAt?' · '+duration((b.buildEndsAt-Date.now())/1000):'');
      if(decor&&!b.statue&&!working)detail='';
      if(b.type==='sculptor'&&state.elemental.craft)detail+=state.elemental.craft.endsAt<=Date.now()?' · Statue ready':' · Carving';
      if(b.type==='barracks'&&!editSession){
        research=barracksResearchJob();
        researchTab=research ? barracksJobTab(research) : barracksReadyTab || 'troops';
      }
      signature=JSON.stringify([b.id,detail,collectReason,working,canPreviewUpgrade,!!editSession,b.r,research,researchTab,storeReason]);
      if(signature===spotSignature){positionSpot();return;}
      if(working&&!editSession&&!decor)actions=workingSpotButtons(b.id,b.upgradeTo);
      else{
        actions=spotButton('Info','buildingInfo',b.id,'info',{primary:!canPreviewUpgrade&&!resource&&!editSession});
        if(decor)actions+=spotButton('Store','stash',b.id,'stash',{primary:true,disabled:!!storeReason,title:storeReason||'Store'});
        if(canPreviewUpgrade)actions+=spotButton('Upgrade','buildingUpgrade',b.id,'spotUpgrade',{primary:true});
        if(workshop&&!editSession){
          actions+=spotButton(b.type==='sculptor'?'Carve statues':'Stored statues','openElemental',b.type,b.type==='sculptor'?'gems':'stash',{primary:!canPreviewUpgrade});
        }
        if(b.type==='barracks'&&!editSession)actions+=spotButton('Barracks research','barracks',researchTab,'barracksResearch',{primary:!canPreviewUpgrade});
        if(editSession){
          actions+=spotButton('Move','move',b.id,'move',{primary:true});
          if(b.type!=='hq'&&!decor)actions+=spotButton('Store','stash',b.id,'stash');
          if(type.rotatable)actions+=spotButton('Rotate','rotate',undefined,'rotate');
        }else if(b.type==='market'){
          actions+=spotButton('Marketplace','marketplace',b.id,'marketplace',{primary:true});
        }else if(resource){
          const label='Collect all '+resourceLabels[resource].toLowerCase();
          actions+=spotButton(label,'collect',b.id,resource,{disabled:!!collectReason,title:collectReason,aria:collectReason?label+' · '+collectReason:label});
        }
      }
    }else if(craft){
      const gunboat=spot.id==='gunboat',level=gunboat?craft.l:landingCraftLevel(craft);
      const building=craft.buildEndsAt&&!craft.upgradeTo;
      const hasSquad=!!craft.squad?.count,work=vesselWorkReason(craft,gunboat);
      name=gunboat?'Gunboat':'Landing Craft';
      detail=building?'Under construction':'Level '+level;
      if(work)detail+=' · '+work;
      if(craft.buildEndsAt)detail+=' · '+duration((craft.buildEndsAt-Date.now())/1000);
      signature=JSON.stringify([name,spot.id,detail,craft.upgradeTo,!!craft.buildEndsAt,!!editSession,sandboxResources,hasSquad]);
      if(signature===spotSignature){positionSpot();return;}
      if(craft.buildEndsAt&&!editSession)actions=workingSpotButtons(spot.id,craft.upgradeTo,'finishLandingCraft');
      else{
        actions=spotButton('Info','craftInfo',spot.id,'info');
        if(!work&&!craft.buildEndsAt&&level<(gunboat?gunboatMaxLevel:landingCraftMaxLevel))actions+=spotButton(sandboxResources?'Upgrade instantly':'Upgrade',
          'craftUpgradePreview',spot.id,'spotUpgrade',{primary:true,disabled:!!editSession});
        if(!gunboat&&!editSession)actions+=spotButton(hasSquad?'Change Troops':'Add Troops','craftCrew',craft.berth,'addTroops');
      }
    }else{
      const info=obstacleInfo(node),verb=info.kind==='tree'?'Chop':info.kind==='shrub'?'Clear':'Remove';
      const [resource,amount]=Object.entries(info.reward)[0]??[];
      const stoneRoom=info.kind==='rock'&&resource?Math.max(0,resourceCaps().stone-state.res.stone):0;
      const yieldLabel=info.kind==='rock'?(resource?
        stoneRoom?'+'+number(Math.min(stoneRoom,amount))+' stone':'Stone storage is full':
        'No stone until HQ level '+resourceHeadquarters.stone):resource&&'+'+number(amount)+' '+resourceLabels[resource].toLowerCase();
      name=info.name;
      const removePrice=info.kind==='rock'?number(info.cost.gold)+' gold to remove':'';
      detail=[removePrice,yieldLabel,info.reason].filter(Boolean).join(' · ');
      signature=JSON.stringify([node.id,detail,info.allowed]);
      if(signature===spotSignature){positionSpot();return;}
      const price=number(info.cost.gold);
      const label=verb+' '+name.toLowerCase()+' for '+price+' gold';
      actions=spotButton(label,'clearTree',node.id,'gold',{badge:price,primary:true,disabled:!info.allowed,title:info.reason});
    }
    spotSignature=signature;spotPosition='';
    const label=el('spotLabel'),group=el('spotActions'),focused=group.contains(document.activeElement)?document.activeElement.dataset.uiAction:null;
    const researchItem=research?barracksResearchItem(research):null;
    const researchIcon=researchItem?.image?'<img class="spot-research-icon" src="'+researchItem.image+
      '" alt="'+esc(researchItem.name)+'" title="'+esc(researchItem.name)+'"> ':'';
    const researchTimer=research?'<span aria-hidden="true">·</span>'+researchIcon+'<span class="visually-hidden">Researching </span><span data-countdown="'+research.endsAt+'">'+
      duration((research.endsAt-Date.now())/1000)+'</span>':'';
    label.classList.toggle('spot-building',!!b);
    label.classList.toggle('spot-barracks',b?.type==='barracks');
    label.innerHTML='<strong>'+esc(name)+'</strong><small>'+esc(detail)+researchTimer+'</small>';
    group.setAttribute('aria-label',name+' actions');
    group.innerHTML=actions;bindActions(group);
    if(focused){
      const buttons=Array.from(group.querySelectorAll('button')).filter(button=>!button.disabled);
      (buttons.find(button=>button.dataset.uiAction===focused)||buttons[0])?.focus({preventScroll:true});
    }
    positionSpot();
  }
  function workingSpotButtons(key,upgrading,finish='finishJob'){
    return spotButton('Time remaining',finish,key,'clock',{primary:true})+
      spotButton(upgrading?'Cancel upgrade':'Cancel construction','cancelJob',key,'close');
  }
  function selectSpot(kind,id){
    if(!id){hideSelection();return;}
    const changed=spot&&(spot.kind!==kind||spot.id!==id);
    if(changed&&activePanel==='building')closeModal();
    spot={kind,id};renderSpot();
  }
  function selectBuilding(b){selectSpot('building',b?.id);}
  function selectObstacle(node){selectSpot('obstacle',node?.id);}
  function selectLandingCraft(berth){selectSpot('craft',berth);}
  function selectedLandingCraft(){return spot?.kind==='craft'?spot.id:null;}
  function positionSpot(){
    if(!spot)return;
    const root=el('spotSelection'),label=el('spotLabel'),group=el('spotActions');
    const isBuilding=spot.kind==='building';
    const isCraft=spot.kind==='craft',gunboat=isCraft&&spot.id==='gunboat';
    const berth=gunboat?harbourShipBerth:harbourBerths.find(berth=>berth.id===spot.id);
    const value=isBuilding?getBuilding(spot.id):isCraft?berth:obstacleById(spot.id);
    if(!value||selection){setSurfaceVisible(root,false,spotParts(),false);return;}
    const type=value.type,[a,b]=iso(value.x,value.y);
    // The finished hull provides a stable anchor while the boat bobs or a job changes stage.
    const model=isCraft?(gunboat?modelSprite('harbourBoat',currentGunboatTier()):dockedLandingCraftModel(vesselAt(spot.id))):
      objectModelSprite({type,l:value.l||value.variant||1,building:isBuilding?value:undefined});
    const factor=isCraft?buildingVisualScale:isBuilding?1:nodeScale(value);
    const zoom=interfaceZoom(),uiWidth=width/zoom,uiHeight=height/zoom;
    const x=(width/2+(a+camera.x+(isCraft?(model.x+model.w*.5)*factor:0))*scale)/zoom;
    const groundY=(height/2+(b+camera.y)*scale)/zoom;
    const modelTop=isCraft?model.y*factor:16+(model.y-16)*factor,modelBottom=modelTop+model.h*factor;
    const foot=isBuilding?types[type].size*TH:16;
    const y=groundY+Math.max(foot,modelBottom)*scale/zoom;
    const top=groundY+modelTop*scale/zoom;
    if(x<0||x>uiWidth||y<0||top>uiHeight){setSurfaceVisible(root,false,spotParts(),false);return;}
    const entering=root.hidden||uiTransitions.get(root)?.visible===false;
    const workbench=el('editWorkbench');
    // Both elements use the HUD's layout coordinates, including rotated portrait mode.
    const editTop=workbench.hidden?uiHeight:Math.min(uiHeight,workbench.offsetTop??uiHeight);
    const key=[x,top,y,uiWidth,uiHeight,scale,editTop].join(',');
    if(key===spotPosition&&!entering)return;
    spotPosition=key;
    // Lay out both controls before starting their entrance fade.
    root.hidden=false;
    const actionsTop=Math.min(y+12,Math.max(workbench.hidden?10:4,editTop-(group.offsetHeight||0)-14));
    group.style.top=actionsTop+'px';
    const actionInset=(group.offsetWidth||0)/2+12;
    group.style.left=Math.max(actionInset,Math.min(uiWidth-actionInset,x))+'px';
    const labelHeight=label.offsetHeight||49;
    const topInset=uiWidth<600&&uiHeight>uiWidth?151:68;
    const availableY=actionsTop-16;
    label.style.visibility=availableY<labelHeight+8?'hidden':'';
    const maxLabelY=Math.max(labelHeight+8,availableY);
    const minLabelY=Math.min(maxLabelY,labelHeight+topInset);
    const labelY=Math.max(minLabelY,Math.min(maxLabelY,top-11)),halfWidth=(label.offsetWidth||150)/2;
    const labelCenter=isBuilding||isCraft?x:x+(model.x+model.w*.5)*factor*scale/zoom;
    const labelX=Math.max(halfWidth+11,Math.min(uiWidth-halfWidth-11,labelCenter));
    label.style.left=labelX+'px';
    label.style.top=labelY+'px';
    if(entering)playTransition(root,true,spotParts());
  }
  function measureUtilityClearance(){
    const overlay=el('overlay'),panel=el('dialogPanel');
    if(overlay.hidden||!(touchPointer.matches||window.innerWidth<=600)||
       !['settings-panel','daily-quests-panel','friends-directory-panel','clans-panel','profile-overview-panel','resource-panel','building-upgrade-panel','vessel-upgrade-panel'].some(name=>panel.classList.contains(name)))return;
    const bounds=node=>{
      const r=node.getBoundingClientRect(),a=gameViewport.point(r.left,r.top),b=gameViewport.point(r.right,r.bottom);
      return {left:Math.min(a[0],b[0]),right:Math.max(a[0],b[0]),top:Math.min(a[1],b[1]),bottom:Math.max(a[1],b[1])};
    };
    const area=bounds(overlay),p=bounds(panel),panelWidth=p.right-p.left,zoom=interfaceZoom();
    if(!panelWidth)return;
    const centered=(area.left+area.right-panelWidth)/2;
    const buttons=[...el('resources').querySelectorAll('button:not([hidden])'),el('villageHome')]
      .filter(node=>node.offsetWidth&&node.offsetHeight).map(bounds);
    const rail=document.querySelector('.hud-utilities'),minX=Math.max(area.left+8,bounds(rail).right+9);
    const clearance=left=>Math.max(8,...buttons.filter(r=>left<r.right+7&&left+panelWidth>r.left-7)
      .map(r=>r.bottom-area.top+9));
    let bestX=centered,bestTop=clearance(centered);
    // A slight left shift on some phones clears the second row of resource counters.
    for(const r of buttons){
      const x=r.left-panelWidth-8;
      if(x<minX||x>=centered||centered-x>75)continue;
      const top=clearance(x);
      if(top<bestTop-12){bestX=x;bestTop=top;}
    }
    overlay.style.setProperty('--utility-top',bestTop/zoom+'px');
    overlay.style.setProperty('--utility-shift',(bestX-centered)/zoom+'px');
  }
  function measureResourceClearance(){
    const resources=el('resources');
    // Measure in game coordinates so the sideways mobile layout uses the same clearance.
    el('overlay').style.setProperty('--resource-clearance',(resources.offsetTop+resources.offsetHeight+10)+'px');
    measureUtilityClearance();
  }
  let watchingResourceClearance=false;
  function reserveResourceSpace(){
    measureResourceClearance();
    requestAnimationFrame(measureUtilityClearance);
    if(watchingResourceClearance)return;
    watchingResourceClearance=true;
    const observer=new ResizeObserver(measureResourceClearance);
    observer.observe(el('resources'));
    observer.observe(el('dialogPanel'));
    window.addEventListener('resize',measureResourceClearance);
  }
  // Utility menus share the village rail. Keep every other HUD branch inactive.
  const suspendedHud=[];
  function setMenuRail(enabled){
    const hud=el('hudRoot');
    if(hud.classList.contains('menu-rail-open')===enabled)return;
    hud.classList.toggle('menu-rail-open',enabled);
    if(!enabled){
      for(const node of suspendedHud.splice(0))node.inert=false;
      return;
    }
    for(let branch=el('settingsButton').parentElement;branch!==hud;branch=branch.parentElement){
      for(const sibling of branch.parentElement.children){
        if(sibling===branch||sibling.inert)continue;
        sibling.inert=true;
        suspendedHud.push(sibling);
      }
    }
  }
  function modal(title,html,buttons=[],headingIcon='',presentation='dialog',focusPanel=false){
    if(blueprintPicking)endBlueprintPicker();
    stopShowroom?.();stopShowroom=null;
    const overlay=el('overlay'),panel=el('dialogPanel'),wasOpen=isModalOpen(),sheet=presentation==='sheet';
    if(!sheet)reserveResourceSpace();
    const changedPresentation=overlay.classList.contains('catalog-open')!==sheet;
    const samePanel=wasOpen&&!changedPresentation&&el('paneltitle').textContent===title,focused=document.activeElement;
    const focusAction=samePanel&&panel.contains(focused)?focused?.dataset?.uiAction:null,focusArg=focused?.dataset?.uiArg,focusValue=focused?.value;
    const savedScroll=samePanel?el('panelbody').scrollTop:0;
    if(!wasOpen)previousFocus=focused;
    const revision=++dialogRevision;
    activePanel='modal';livePanelSignature='';modelBatch++;
    overlay.classList.remove('showroom-open');
    overlay.classList.toggle('catalog-open',sheet);
    panel.className='dialog-panel'+(sheet?' catalog-panel':presentation==='crate'?' crate-panel':'');
    el('catalogModes').hidden=!sheet;
    el('close').disabled=false;
    el('dialogTools').hidden=true;el('dialogTools').innerHTML='';
    const titleIcon=el('dialogIcon');
    titleIcon.hidden=!headingIcon;titleIcon.innerHTML=headingIcon?icon(headingIcon,46):'';
    el('paneltitle').textContent=title;el('panelbody').innerHTML=html;el('panelbody').scrollTop=savedScroll;
    const footer=el('dialogFooter');footer.hidden=!buttons.length;
    const disabled=b=>typeof b.disabled==='function'?b.disabled():b.disabled;
    footer.innerHTML=buttons.map((b,i)=>'<button type="button" class="ui-button '+(b.primary?'primary ':b.danger?'danger ':'')+'" data-modal-index="'+i+'"'+(b.aria?' aria-label="'+esc(b.aria)+'"':'')+(disabled(b)?' disabled':'')+'>'+ (b.icon?icon(b.icon,22):'')+esc(b.label)+'</button>').join('');
    footer.querySelectorAll('[data-modal-index]').forEach(node=>{node.onclick=()=>{
      const b=buttons[+node.dataset.modalIndex];if(!b||disabled(b))return;
      const rect=b.resourceFlightOrigin?node.getBoundingClientRect():null;
      const origin=rect&&rect.width&&rect.height?gameViewport.point(rect.left+rect.width/2,rect.top+rect.height/2):null;
      closeModal();
      if(b.onClick){if(b.resourceFlightOrigin)b.onClick(origin);else b.onClick();}
    };});
    const switchable=presentation==='utility'&&!ArchipelagoView.opened();
    setMenuRail(switchable);
    el('hudRoot').inert=!switchable;
    el('archipelago').inert=true;
    el('resources').inert=true;
    const parts=[[panel,sheet?motion.sheet:presentation==='drawer'?motion.drawer:presentation==='crate'?motion.crate:motion.dialog]];
    if(!wasOpen)setSurfaceVisible(overlay,true,parts);
    else if(!samePanel)playTransition(overlay,true,changedPresentation?parts:[[panel,motion.swap]]);
    bindActions(el('panelbody'));hydrateModels(el('panelbody'));
    requestAnimationFrame(()=>{
      if(dialogRevision!==revision||!isModalOpen())return;
      const candidates=focusAction?Array.from(el('panelbody').querySelectorAll('[data-ui-action]')).filter(n=>
        n.dataset.uiAction===focusAction&&n.dataset.uiArg===focusArg&&!n.disabled):[];
      const target=candidates.find(n=>n.value===focusValue)||candidates[0]||
        (focusPanel?panel:samePanel&&focused?.isConnected?focused:el('close'));
      target.focus({preventScroll:true});
    });
  }
  function closeModal(fadeOnly=false){
    if(!isModalOpen())return;
    if(activePanel==='rewardCode'&&globalThis.CloudVillage?.redeeming&&villageRunning&&!villagePaused)return;
    const raidArrivalWasOpen=activePanel==='raidArrival';
    stopShowroom?.();stopShowroom=null;
    const overlay=el('overlay'),preset=fadeOnly?motion.label:overlay.classList.contains('catalog-open')?motion.sheet:
      el('dialogPanel').classList.contains('activity-panel')?motion.drawer:
      el('dialogPanel').classList.contains('crate-panel')?motion.crate:motion.dialog;
    activePanel=null;modelBatch++;dialogRevision++;
    setMenuRail(false);
    el('hudRoot').inert=ArchipelagoView.opened();
    el('archipelago').inert=false;
    el('resources').inert=false;
    if(previousFocus?.focus){
      const actions=Array.from(el('spotActions').querySelectorAll('button')).filter(node=>!node.disabled&&node.dataset.uiArg===previousFocus.dataset.uiArg);
      const focus=previousFocus.isConnected&&!previousFocus.hidden&&!previousFocus.disabled?previousFocus:
        actions.find(node=>node.dataset.uiAction===previousFocus.dataset.uiAction)||actions[0];
      focus?.focus({preventScroll:true});
    }
    previousFocus=null;
    setSurfaceVisible(overlay,false,[[el('dialogPanel'),preset]]);
    if(raidArrivalWasOpen)queueMicrotask(offerArrivalRewards);
  }
  function closeBuildingPanel(id){
    if(activePanel==='building'&&buildingPanelId===id)closeModal();
  }
  function bindActions(root){
    root.querySelectorAll('[data-ui-action]').forEach(node=>{node.onclick=()=>{
      if(node.disabled)return;const name=node.dataset.uiAction,arg=node.dataset.uiArg;
      if(name==='catalog'){ArchipelagoView.close();showCatalog(arg);return;}
      if(name==='settings'){showSettings();return;}
      if(name==='showroom'){showShowroom();return;}
      if(name==='changelog'){showChangelog();return;}
      if(name==='inspectShowroom'){
        const level=Number(node.value);
        showroomReturn={filter:el('showroomFilter').value,scroll:el('showroomMap').scrollTop,type:arg,level};
        showShowroomViewer(arg,level);return;
      }
      if(name==='backToShowroom'){showShowroom(showroomReturn);return;}
      if(name==='editIsland'){showIslandEditor(arg==='settings');return;}
      if(name==='baseLayouts'){showBaseLayouts();return;}
      if(name==='testDefences'){IslandBattles.setup();return;}
      if(name==='saveBaseLayout'||name==='renameBaseLayout'){showSaveBaseLayout(Number(arg),name==='renameBaseLayout');return;}
      if(name==='previewBaseLayout'){previewBaseLayout(Number(arg));return;}
      if(name==='accountProfile'){void FriendNetworkUI.editProfile();return;}
      if(name==='islandRecover'){
        modal('Load cloud village?','<p>Load the latest online village and discard unsynced changes.</p>',[
          {label:'Cancel',onClick:showSettings},
          {label:'Load village',primary:true,onClick:()=>void CloudVillage.recover().catch(error=>{showSettings();toast(error.message);})}
        ],'settings');
        return;
      }
      if(name==='accountLogout'){
        node.disabled=true;
        void CloudVillage.disconnect().catch(error=>toast(error.message)).finally(()=>{node.disabled=false;});
        return;
      }
      if(name==='quality'){A.setQuality(arg);showSettings();return;}
      if(name==='switchIsland'){void CloudVillage.switchIsland(arg);return;}
      if(name==='builders'){showBuilders();return;}
      if(name==='population'){showPopulation();return;}
      if(name==='army'){showArmy();return;}
      if(name==='barracks'){showBarracks(arg);return;}
      if(name==='barracksTroop'||name==='barracksDefense'||name==='barracksAbility'){
        const tab=name==='barracksTroop'?'troops':name==='barracksDefense'?'defenses':'abilities';
        showBarracksDetail(tab,arg,node.value==='info'?'info':'upgrade');return;
      }
      if(name==='researchDefense'){startDefenseResearch(arg,Number(node.value));return;}
      if(name==='researchTroop'){startTroopResearch(arg,Number(node.value));return;}
      if(name==='troopInfo'){showTroopInfo(arg);return;}
      if(name==='troopPicker'){
        showLandingCraft(selectedBerth);
        requestAnimationFrame(()=>el('panelbody').querySelector('[data-ui-action="troopInfo"][data-ui-arg="'+arg+'"]')?.focus());
        return;
      }
      if(name==='loadSquad'){A.loadLandingSquad(selectedBerth,arg,Number(node.value));return;}
      if(name==='openElemental'){showElemental(arg);return;}
      if(name==='elementTab'&&Object.hasOwn(statueElements,arg)){selectedElement=arg;showElemental('sculptor');return;}
      if(name==='refineStone'){convertPowerStones(selectedElement,Number(arg));return;}
      if(name==='carveStatue'){startStatue(selectedElement,Number(arg));return;}
      if(name==='storeStatue'){storeReadyStatue(Number(arg));return;}
      if(name==='placeStatue'){
        const statue=readyStatue(Number(arg));
        if(statue)startPlacement(statue.element+'statue',null,statue.id);
        return;
      }
      if(name==='reclaimStatue'){
        const [location,id]=arg.split(':');
        reclaimStatue(location==='active'?id:Number(id),location);
        return;
      }
      if(name==='buildingInfo'){showBuilding(getBuilding(arg));return;}
      if(name==='buildingUpgrade'){
        const b=getBuilding(arg);
        if(b&&!b.buildEndsAt&&b.l<buildingLevelCap(b.type)){
          if(sandboxResources){A.upgrade(b.id,b.l);return;}
          showBuilding(b,'upgrade');
          requestAnimationFrame(()=>{
            if(activePanel==='building'&&buildingPanelId===arg&&buildingPanelView==='upgrade'){
              const upgrade=el('panelbody').querySelector('.upgrade-start');
              if(upgrade&&!upgrade.disabled)upgrade.focus({preventScroll:true});
            }
          });
        }
        return;
      }
      if(name==='upgrade'){A.upgrade(arg,+node.getAttribute('value'));return;}
      if(name==='instantUpgrade'){A.instantUpgrade(arg,+node.getAttribute('value'));return;}
      if(name==='buildCraft'){buildLandingCraft(false,Number(arg));return;}
      if(name==='instantCraft'){instantLandingCraft(Number(arg));return;}
      if(name==='craftInfo'){showLandingCraftInfo(arg==='gunboat'?arg:Number(arg),node.value==='abilities');return;}
      if(name==='gunboatAbility'){showGunboatAbility(arg);return;}
      if(name==='researchGunboatAbility'){startGunboatResearch(arg,Number(node.value));return;}
      if(name==='craftCrew'){showLandingCraft(Number(arg));return;}
      if(name==='craftUpgradePreview'){
        const berth=arg==='gunboat'?arg:Number(arg);
        if(sandboxResources)upgradeLandingCraft(berth,landingCraftUpgradeInfo(vesselAt(berth),berth==='gunboat').level);
        else showLandingCraftUpgrade(berth);
        return;
      }
      if(name==='upgradeCraft'){upgradeLandingCraft(arg==='gunboat'?arg:Number(arg),+node.getAttribute('value'));return;}
      if(name==='instantCraftUpgrade'){instantLandingCraftUpgrade(arg==='gunboat'?arg:Number(arg),+node.getAttribute('value'));return;}
      if(name==='collectResource'){if(A.collectResource(arg))closeModal();return;}
      if(name==='marketplace'){showMarketplace();return;}
      if(name==='itemInventory'){showItemInventory();return;}
      if(name==='buyMarketItem'){confirmMarketPurchase(arg,Number(node.value));return;}
      if(name==='useMarketItem'){confirmMarketUse(arg);return;}
      if(name==='collectAll'){closeModal();A.collectAll();return;}
      if(name==='dailyQuests'){showDailyQuests();return;}
      if(name==='rewardCode'){showRewardCode();return;}
      if(name==='claimDailyQuest'||name==='claimPreviousQuests'||name==='claimDailyReward'||name==='tradeAtMarket'){
        // Capture the button position before the panel redraws.
        const rect=node.getBoundingClientRect();
        const origin=rect.width&&rect.height?gameViewport.point(rect.left+rect.width/2,rect.top+rect.height/2):null;
        A[name](name==='tradeAtMarket'?node.value:arg,origin);return;
      }
      if(name==='close'){closeModal();return;}
      if(typeof A[name]==='function')A[name](arg);
    };});
  }
  function clansAvailable(){
    return sandboxResources?CloudVillage.creativeClansUnlocked:headquartersProgress()>=clanUnlockHeadquarters;
  }
  function clansUnlockMessage(){
    return 'Clans unlock at Headquarters level '+clanUnlockHeadquarters+(sandboxResources?' on your Survival island.':'.');
  }
  function updateHUD(){
    if(!initialized)return;
    globalThis.GameBoosts?.paint();
    const clansButton=el('clansButton'),clansUnlocked=clansAvailable();
    clansButton.hidden=false;
    clansButton.dataset.locked=String(!clansUnlocked);
    const clansLabel=clansUnlocked?'Clans':'Clans locked. '+clansUnlockMessage();
    clansButton.setAttribute('aria-label',clansLabel);
    clansButton.title=clansLabel;
    for(const key of Object.keys(resourceHeadquarters))el(key+'Card').hidden=!resourceUnlocked(key);
    const caps=resourceCaps(),rates=resourceRates(),now=performance.now();
    if(counterVillage!==state){counterVillage=state;resourceCounters.clear();}
    counterCaps=caps;countersAnimating=false;
    for(const key of resourceKeys){
      const value=Math.max(0,Math.floor(state.res[key]||0)),cap=caps[key];
      paintResource(key,cap,now);
      const limit=Number.isFinite(cap)?' of '+number(cap)+' capacity. '+number(rates[key]||0)+' per hour.':'. Unlimited storage.';
      el(key+'Card').setAttribute('aria-label',number(value)+' '+resourceLabels[key].toLowerCase()+limit);
    }
    const {name,username,crest,color}=state.profile,level=playerLevel();
    const profile=FriendNetworkUI.profile;
    const playerName=profile?'@'+profile.username:username;
    const badge=el('villageHome'),levelText=playerLevelText(level);
    el('playerLevel').textContent=levelText;
    el('villageName').textContent=name;
    el('playerUsername').textContent=playerName;
    badge.setAttribute('aria-label','Open '+name+' profile. '+playerName+', player level '+number(level));
    badge.title=name+' · '+playerName+' · Player level '+number(level);
    el('world').setAttribute('aria-label',name+' village. Drag to explore. Select a building or the harbour to manage it.');
    el('loadingTitle').textContent=GameUpdates.loadingTitle||'Loading '+name;
    document.title='Rival Raiders · '+name;
    paintCrest(el('villageEmblem'),el('villageCrest'),crest,color,profile);
    paintCrest(el('mapEmblem'),el('mapCrest'),crest,color,profile);
    paintHomePin();
    el('mapPlayer').textContent=playerName||name;
    el('mapLevel').textContent=levelText;
    const builders=builderInfo();
    el('modePill').hidden=!editSession;
    el('sandboxPill').hidden=!sandboxResources;
    const quests=ensureDailyQuests();
    el('goalDot').hidden=!state.pendingMilestones.length&&!quests.quests.some(dailyQuestReady);
    updateQuestNotice(quests);
    const reward=sandboxResources?null:dailyRewardInfo(Date.now(),caps.gold);
    const rewardButton=el('dailyRewardButton');
    rewardButton.hidden=!reward;
    el('dailyRewardDot').hidden=!reward||reward.claimed;
    if(reward)rewardButton.setAttribute('aria-label',reward.claimed?'Daily reward, claimed':reward.missingGold?'Daily reward, needs storage space':'Daily reward, ready to claim');
    const readyBarracks=editSession||barracksResearchJob()?[]:state.buildings.filter(b=>b.type==='barracks'&&!b.stored&&!b.buildEndsAt);
    const readyTab=readyBarracks.length?eligibleBarracksTab():null;
    // The normal front sign handles construction. Only research earns a roof prompt.
    const readyBuildings=new Map(readyTab?readyBarracks.map(b=>[b.id,'Upgrade']):[]);
    const changed=readyTab!==barracksReadyTab||readyBuildings.size!==barracksReadyBuildings.size||
      [...readyBuildings].some(([id,label])=>barracksReadyBuildings.get(id)!==label);
    barracksReadyTab=readyTab;
    barracksReadyBuildings=readyBuildings;
    if(changed){dirty=true;resumeRendering();}
    ArchipelagoView.update();
    if(activePanel==='dailyQuests')showDailyQuests(quests);
    if(activePanel==='marketplace')showMarketplace();
    if(activePanel==='itemInventory')showItemInventory();
    if(activePanel==='profileOverview')showProfileOverview();
    if(spot?.kind==='craft'||(spot?.kind==='building'&&['barracks','sculptor'].includes(getBuilding(spot.id)?.type)))renderSpot();
    jobTicks();
    if(activePanel==='dailyReward')showDailyReward(reward);
    if(activePanel==='sculptor'||activePanel==='statuestorage')showElemental(activePanel);
    const panelSignature=JSON.stringify([state.res,state.level,state.playerXp,sandboxResources,builders,armyInfo(),state.buildings.map(b=>[b.id,b.l,!!b.buildEndsAt,b.storedYield||0]),state.landingCraft,state.gunboat,state.troopLevels,state.troopResearch,state.defenseLevels,state.defenseResearch]);
    if(activePanel&&panelSignature!==livePanelSignature){
      livePanelSignature=panelSignature;
      if(activePanel==='catalog')renderCatalog();
      else if(activePanel==='craftOrder')showLandingCraftOrder();
      else if(activePanel==='army')showArmy();
      else if(activePanel==='builders')showBuilders();
      else if(activePanel==='population')showPopulation();
      else if(activePanel==='resources')showResources(activeResource);
      else if(activePanel==='craft')showLandingCraft(selectedBerth);
      else if(activePanel==='craftInfo')showLandingCraftInfo(selectedBerth);
      else if(activePanel==='gunboatAbility')showGunboatAbility(activeGunboatAbility);
      else if(activePanel==='barracks')showBarracks(barracksTab);
      else if(activePanel==='barracksDetail')showBarracksDetail(barracksDetail.tab,barracksDetail.type,barracksDetail.view);
      else if(activePanel==='craftUpgrade')showLandingCraftUpgrade(selectedBerth);
      else if(activePanel==='building'&&(buildingPanelView==='upgrade'||isBarracksDefense(getBuilding(buildingPanelId)?.type)))refreshSelection();
      livePanelSignature=panelSignature;
    }
  }
  const resourceCounters=new Map(),counterDuration=220;
  let counterVillage=null,counterCaps=null,countersAnimating=false;
  function paintResource(key,cap,now){
    const target=Math.max(0,state.res[key]-pendingResourceIncome(key,now)),node=el(key);
    const counter=resourceCounters.get(key);
    let value=target;
    if(counter&&resourceMotionEnabled()&&!sandboxResources){
      const progress=Math.max(0,Math.min(1,(now-counter.started)/(counter.duration??counterDuration)));
      value=counter.to+(counter.from-counter.to)*(1-progress)**3;
      // Retarget a running count from its current value so overlapping transfers stay continuous.
      if(counter.to!==target){counter.from=value;counter.to=target;counter.started=now;}
    }else resourceCounters.set(key,{from:target,to:target,started:now});
    const rolling=value!==target,amount=Math.round(value);
    if(rolling)countersAnimating=true;
    const narrowHud=width<432||width/interfaceZoom()<480;
    const compact=amount>=100000||(narrowHud&&amount>=1000);
    const text=compact?compactResources.format(amount):number(amount);
    if(node.textContent!==text){
      node.textContent=text;
      node.classList.toggle('long-number',text.length>5);
    }
    const track=el(key+'Track');
    if(track){
      const fill=(cap?Math.min(100,Math.round(value/cap*1000)/10):0)+'%';
      if(track.style.width!==fill)track.style.width=fill;
    }
  }
  function paintResourceMotion(now,hadFlights){
    if(!counterCaps||(!countersAnimating&&!hadFlights))return;
    countersAnimating=false;
    for(const key of resourceKeys)paintResource(key,counterCaps[key],now);
    return countersAnimating;
  }
  const resourceTargets=new Map();
  let resourceTargetSize='';
  function resourceTarget(type){
    const size=width+'×'+height+'@'+interfaceZoom()+':'+Object.keys(resourceHeadquarters).map(key=>el(key+'Card').hidden).join(',')+':'+gameViewport.sideways;
    if(size!==resourceTargetSize){
      resourceTargets.clear();resourceTargetSize=size;
    }
    if(!resourceTargets.has(type)){
      const art=el(type+'Card')?.querySelector('.resource-art'),r=art?.getBoundingClientRect?.();
      if(!r?.width)return null;
      resourceTargets.set(type,gameViewport.point(r.left+r.width*.5,r.top+r.height*.5));
    }
    return resourceTargets.get(type);
  }
  function pulseResource(type){
    const card=el(type+'Card');
    card.animate?.([{filter:'brightness(1.48)'},{filter:'brightness(1)'}],{duration:260,easing:'ease-out'});
  }
  function powerStoneIcon(element,tier){
    return '<i class="power-stone power-'+element+' stone-tier-'+tier+'" aria-hidden="true"></i>';
  }
  function statueName(statue){return statueElements[statue.element].name+' '+statueTiers[statue.tier].name;}
  function statueSummary(statue){
    const name=statueName(statue);
    return '<div class="statue-summary power-'+statue.element+'">'+modelImage(statue.element+'statue',statue.tier+1,name)+
      '<div><h3>'+name+'</h3><p>+'+statueBonus(statue)+'% '+statueEffects[statue.effect][0].toLowerCase()+'</p></div></div>';
  }
  function finishedStatueRow(statue,location){
    const reason=statuePlacementReason(statue),name=statueName(statue);
    const canStore=state.elemental.stored.length<statueStorageSlots();
    return '<article class="finished-statue">'+statueSummary(statue)+'<div class="statue-row-actions">'+
      button('Place','placeStatue',{arg:statue.id,aria:'Place '+name,className:'primary',disabled:!!reason,title:reason})+
      (location==='ready'?button('Store','storeStatue',{arg:statue.id,aria:'Store '+name,disabled:!canStore,title:statueStorageSlots()?'Statue Storage is full':'Requires Statue Storage at Headquarters 13'}):'')+
      button('Reclaim','reclaimStatue',{arg:location+':'+statue.id,aria:'Reclaim '+name})+'</div>'+
      (reason?'<p class="statue-reason">'+esc(reason)+'</p>':'')+'</article>';
  }
  function showDeployedStatue(b){
    modal(statueName(b.statue),'<div class="elemental-deployed">'+statueSummary(b.statue)+
      '<p class="dialog-copy">Active in your village. Troops walk through it in battle.</p>'+button('Store','stash',{arg:b.id,icon:'stash',disabled:!!decorationStoreReason(b),title:decorationStoreReason(b)})+button('Reclaim statue','reclaimStatue',{arg:'active:'+b.id,disabled:!!statueWorkshopReason()})+'</div>',[],'gems');
    activePanel='statue';el('dialogPanel').classList.add('elemental-panel');
  }
  function showElemental(type){
    if(!['sculptor','statuestorage'].includes(type)||!completedStatueWorkshop(type))return;
    const {stones,stored,craft}=state.elemental,ready=craft&&craft.endsAt<=Date.now(),blocked=type==='sculptor'?carvingBlocker():statueWorkshopReason();
    const used=deployedStatues(),slots=statueSlots(),storage=statueStorageSlots();
    const signature=JSON.stringify([type,selectedElement,stones,stored,craft,ready,used.map(b=>b.statue),slots,storage,blocked,sandboxResources]);
    if(activePanel===type&&signature===elementalPanelSignature)return;
    elementalPanelSignature=signature;
    const storageCount=storage?'<strong>'+stored.length+' / '+storage+'</strong> In storage':
      constructionHeadquarters()<types.statuestorage.unlock?'Statue Storage unlocks at HQ '+headquartersTier(types.statuestorage.unlock):
        'Build Statue Storage to keep statues in reserve';
    const counts='<div class="elemental-counts"><span><strong>'+used.length+' / '+slots+'</strong> Active statues</span>'+
      '<span>'+storageCount+'</span></div>';
    let body;
    if(type==='sculptor'){
      const tabs=Object.entries(statueElements).map(([key,element])=>'<button type="button" class="ui-button element-tab power-'+key+
        '" data-ui-action="elementTab" data-ui-arg="'+key+'" aria-pressed="'+(selectedElement===key)+'">'+powerStoneIcon(key,1)+element.name+'</button>').join('');
      const element=statueElements[selectedElement],inventory=stones[selectedElement];
      const recipes=statueTiers.map((tier,i)=>{
        const enough=inventory[i]>=stonesPerRecipe;
        return '<article class="statue-recipe power-'+selectedElement+'"><header>'+powerStoneIcon(selectedElement,i)+
          '<div><h3>'+tier.name+'</h3><p>'+number(inventory[i])+' '+tier.stone.toLowerCase()+(inventory[i]===1?'':'s')+'</p></div></header>'+
          '<p class="statue-recipe-cost">'+(sandboxResources?'Free':stonesPerRecipe+' '+tier.stone.toLowerCase()+'s')+' · '+duration(sandboxResources?0:tier.seconds)+'</p>'+
          button('Carve '+tier.name,'carveStatue',{arg:i,className:'primary',disabled:!!(blocked||craft||(!enough&&!sandboxResources))})+
          (i<2?button('Refine 7 into 1 '+statueTiers[i+1].stone.toLowerCase(),'refineStone',{arg:i,disabled:!!blocked||!enough||inventory[i+1]>=1e9}):'')+'</article>';
      }).join('');
      const work=ready?finishedStatueRow(craft,'ready'):craft?'<div class="statue-work"><strong>Carving '+statueName(craft)+'</strong>'+
        '<time data-countdown="'+craft.endsAt+'">'+duration((craft.endsAt-Date.now())/1000)+'</time></div>':'';
      body=(work?'<section class="statue-current" aria-label="Sculptor’s current work">'+work+'</section>':'')+
        '<div class="element-tabs" role="group" aria-label="Elements">'+tabs+'</div>'+
        '<p class="statue-effect-list">Possible bonuses · '+element.effects.map(effect=>statueEffects[effect][0].toLowerCase()).join(', ')+'</p>'+
        '<div class="statue-recipes">'+recipes+'</div><p class="dialog-copy">Earn power stones from daily quests. Placing a statue activates its bonus.</p>'+
        (storage?button('Open Statue Storage','openElemental',{arg:'statuestorage',icon:'stash'}):'');
    }else{
      body=(stored.length?'<div class="stored-statue-list">'+stored.map(statue=>finishedStatueRow(statue,'stored')).join('')+'</div>':
        '<p class="statue-work">No statues in storage. Use Store when a new statue is ready at the Sculptor.</p>')+
        button('Open Sculptor','openElemental',{arg:'sculptor',icon:'gems',disabled:!!blocked});
    }
    modal(types[type].name,counts+body,[],type==='sculptor'?'gems':'stash');
    activePanel=type;el('dialogPanel').classList.add('elemental-panel');
  }
  function showBuilding(b,view='info'){
    if(!b||b.stored)return;
    if(b.statue){showDeployedStatue(b);return;}
    const type=types[b.type],up=upgradeInfo(b),held=Math.floor(b.storedYield||0),editing=!!editSession;
    const decor=type.category==='decor';
    const upgrading=view==='upgrade'&&!decor&&!isBarracksDefense(b.type)&&!up.busy&&!up.maxed&&!editing;
    const signature=JSON.stringify([b.id,b.l,b.buildEndsAt,b.upgradeTo,editing,up.current,upgrading,
      upgrading?[up.reason,up.experienceNeeded,Object.entries(up.cost).map(([key,value])=>afford({[key]:value})),up.instant]:held]);
    if(activePanel==='building'&&signature===buildingPanelSignature)return;

    const previewLevel=upgrading?up.nextLevel:b.l,hqUpgrade=upgrading&&b.type==='hq';
    const preview=b.type==='cannon'||b.type==='mortar'?
      '<img src="'+buildingPortrait(b.type,previewLevel)+'" alt="'+esc(type.name+' at level '+previewLevel)+'" draggable="false">':
      modelImage(b.type,previewLevel,type.name+' at level '+previewLevel);
    if(upgrading){
      const experience=buildingXp(b.type,true)*Math.max(0,buildingStatLevel(b.type,up.nextLevel)-currentBuildingStatLevel(b));
      const xp='<p class="building-upgrade-xp">'+icon('star',23)+'<span>Experience</span><strong>+'+number(experience)+' XP</strong></p>';
      const experienceLock=hqUpgrade&&up.experienceNeeded?'<strong>'+esc(up.blocker)+'</strong><span>Earn '+number(up.experienceNeeded)+
        ' more XP by building, upgrading, or winning raids.</span>':'';
      const purchase=up.blocker?'<div class="building-upgrade-blocker requirement-note">'+icon('lock',28)+
        '<p>'+(experienceLock||'<strong>Upgrade unavailable</strong><span>'+esc(up.blocker)+'</span>')+'</p></div>':
        workChoices(up,'Upgrade','upgrade','instantUpgrade',b.id,b.l,'upgrade');
      const overview=hqUpgrade?headquartersUpgradeOverview(b,up,preview,experience):
        '<div class="building-overview">'+buildingStage(preview,previewLevel)+
        '<div class="building-details">'+(b.type==='bunker'?
          '<div class="vault-upgrade-full">'+buildingStatsTable(b,up.current,up.next)+'</div>'+vaultUpgradeMobile(b,up):
          buildingStatsTable(b,up.current,up.next))+xp+'</div></div>';
      modal('Upgrade '+type.name+' to level '+up.nextLevel,overview+purchase,[],'spotUpgrade');
    }else{
      let actions='';
      if(b.type==='market'&&!editing&&(!up.busy||b.upgradeTo))
        actions+=button('Open Marketplace','marketplace',{icon:'marketplace',className:'primary'});
      if(!editing&&['sculptor','statuestorage'].includes(b.type)&&(!up.busy||b.upgradeTo)){
        actions+=button(b.type==='sculptor'?'Carve statues':'Stored statues','openElemental',{arg:b.type,icon:b.type==='sculptor'?'gems':'stash',className:'primary'});
      }
      if(!editing&&isBarracksDefense(b.type)&&barracksResearchLevel()){
        actions+=button('Research at Barracks','barracksDefense',{arg:b.type,icon:'army',className:'primary'});
      }
      if(decor){const reason=decorationStoreReason(b);actions+=button('Store','stash',{arg:b.id,icon:'stash',disabled:!!reason,title:reason});}
      if(editing){
        if(b.type!=='hq'&&!decor)actions+=button('Store','stash',{arg:b.id,icon:'stash'});
        if(type.rotatable)actions+=button('Rotate','rotate',{icon:'rotate'});
      }
      const output=type.yield&&producerUnlocked(b.type)?'<div class="building-output">'+icon(type.yield,22)+'<span><strong>'+number(held)+'</strong> '+resourceLabels[type.yield].toLowerCase()+' ready</span></div>':'';
      const headingIcon=type.yield||type.stores?.[0]||
        (b.type==='market'?'marketplace':b.type==='radar'?'map':b.type==='bunker'||type.category==='defense'?'shield':type.category==='army'?'army':'home');
      const buildingTools=output||actions?'<div class="building-tools">'+output+(actions?'<div class="building-actions">'+actions+'</div>':'')+'</div>':'';
      const status=up.busy?jobMarkup(b):up.maxed&&buildingLevelCap(b.type)>1?
        '<div class="building-max">'+icon('check',24)+'<strong>Maximum level reached</strong></div>':'';
      const description=b.type==='bunker'?vaultProtectionExample(up.current):type.description+(type.wall?' Headquarters allows walls up to level '+wallLevelLimit()+'.':'');
      modal(type.name,'<div class="building-overview">'+buildingStage(preview,previewLevel)+
        '<div class="building-details">'+(decor?'<p class="dialog-copy">Troops can walk through this. It only falls when the Headquarters is destroyed. Replant it from storage in Edit Island.</p>':buildingStatsTable(b,up.current))+
        (b.type==='hq'?headquartersStorageMarkup(currentBuildingStatLevel(b)):'')+
        '</div></div><p class="building-description">'+esc(description)+'</p>'+status+buildingTools,[],headingIcon);
    }
    activePanel='building';buildingPanelId=b.id;buildingPanelSignature=signature;buildingPanelView=upgrading?'upgrade':'info';
    el('dialogPanel').classList.add('building-panel',upgrading?'building-upgrade-panel':'building-info-panel');
    if(hqUpgrade)el('dialogPanel').classList.add('hq-upgrade-panel');
    if(upgrading&&(['hq','bunker','lumber'].includes(b.type)||Object.keys(up.current).length>=5))el('dialogPanel').classList.add('dense-upgrade-panel');
  }
  function vaultUpgradeMobile(b,up){
    const summary=({health,vaultProtection})=>({health,vaultProtection});
    const reserves=['gold','wood','stone','iron'].map(key=>{
      const stat=key==='gold'?'vaultGold':'vaultMaterials';
      const from=up.current[stat],to=up.next[stat];
      return '<div><dt>'+icon(key,16)+esc(resourceLabels[key])+' reserve</dt><dd>'+number(from)+
        '<span aria-hidden="true"> → </span><span class="visually-hidden"> to </span>'+number(to)+'</dd></div>';
    }).join('');
    return '<div class="vault-upgrade-compact">'+buildingStatsTable(b,summary(up.current),summary(up.next))+
      '<dl class="vault-upgrade-reserves">'+reserves+'</dl></div>';
  }
  function buildingStage(preview,level){
    return '<div class="building-stage"><div class="building-preview-label">Level '+level+'</div>'+preview+'</div>';
  }
  function headquartersUpgradeOverview(b,up,preview,experience){
    const health=up.current.health,nextHealth=up.next.health;
    const level=currentBuildingStatLevel(b),next=buildingStatLevel('hq',up.nextLevel);
    return '<div class="hq-upgrade-overview"><div class="hq-upgrade-model">'+preview+'</div>'+
      '<div class="hq-upgrade-details" role="region" aria-label="Upgrade benefits" tabindex="0">'+
      '<dl class="hq-upgrade-stats"><div><dt>'+icon('health',24)+'Health</dt>'+
      '<dd>'+number(health)+' <strong class="stat-gain">+'+number(nextHealth-health)+'</strong>'+
      '<span class="visually-hidden"> · '+number(nextHealth)+' after upgrade</span></dd></div>'+
      '<div><dt>'+icon('star',24)+'Experience</dt><dd><strong class="stat-gain">+'+number(experience)+' XP</strong></dd></div></dl>'+
      headquartersStorageMarkup(level,next)+headquartersUnlockMarkup(level,next,up.nextLevel)+'</div></div>';
  }
  function headquartersStorageMarkup(level,nextLevel){
    const current=headquartersStorage(level),next=headquartersStorage(nextLevel??level);
    const rows=Object.entries(next).flatMap(([key,value])=>{
      if(!headquartersAllowsResource(key,nextLevel??level))return [];
      const gain=value-(headquartersAllowsResource(key,level)?current[key]:0);
      if(nextLevel&&!gain)return [];
      return '<div><dt>'+icon(key,19)+'<span class="visually-hidden">'+resourceLabels[key]+'</span></dt><dd>'+
        (nextLevel?'+'+number(gain)+'<span class="visually-hidden"> · '+number(value)+' after upgrade</span>':number(value))+'</dd></div>';
    });
    return rows.length?'<section class="hq-storage"><h3>'+ (nextLevel?'Storage gains':'Headquarters storage')+
      '</h3><dl>'+rows.join('')+'</dl></section>':'';
  }
  function workChoices(info,label,timedAction,instantAction,arg,value,actionIcon){
    const reason=quote=>quote.allowed?'':'<p class="requirement-note">'+esc(quote.reason)+'</p>';
    const instant=info.instant;
    return '<div class="building-upgrade"><div class="work-option"><div class="work-price">'+costMarkup(info.cost)+
      '<span>'+icon('clock',18)+esc(duration(info.seconds))+'</span></div>'+
      button(label,timedAction,{arg,value,icon:actionIcon,className:'primary upgrade-start'+(info.allowed&&label==='Upgrade'?' affordable':''),disabled:!info.allowed&&!info.supplies})+
      reason(info)+'</div>'+
      (instant?'<div class="work-option">'+
      (instantAction==='instantUpgrade'?'<div aria-hidden="true"></div>':
      '<div class="work-price">'+costMarkup(instant.cost)+
      '<span>'+esc('Skip '+duration(info.seconds))+'</span></div>')+
      button(label+' now',instantAction,{arg,value,icon:'gems',className:'primary instant-start',disabled:!instant.allowed})+
      reason(instant)+'</div>':'')+'</div>';
  }
  function headquartersUnlockMarkup(from,to,level){
    const unlocks=headquartersUnlocks(from,to);
    const tile=(art,name,change)=>'<li><span class="hq-unlock-art" aria-hidden="true">'+art+'</span><strong>'+esc(name)+'</strong><small>'+esc(change)+'</small></li>';
    const name=type=>type==='landingCraft'?landingCraftCatalog.name:types[type].name;
    const buildings=unlocks.buildings.map(({type,added,newBuilding})=>tile(modelImage(type,type==='wall'?barracksDefenseLevel(type):1,''),name(type),
      (newBuilding?'New · ':'')+'×'+added)).join('');
    const troops=unlocks.troops.map(type=>tile(troopImage(type,'unlock-troop'),landingTroops[type].name,'New troop')).join('');
    const materials=Object.entries(resourceHeadquarters).filter(([,hq])=>hq>from&&hq<=to)
      .map(([key])=>tile(icon(key,31),resourceLabels[key],'New resource')).join('');
    const market=unlocks.upgrades.find(upgrade=>upgrade.type==='market');
    const benefits=(unlocks.builders?tile(icon('build',31),'Builders','+'+unlocks.builders+' slot'+(unlocks.builders===1?'':'s')):'')+
      (market?tile(modelImage('market',market.level,''),'Market','Level '+market.level+' upgrade'):'')+
      (clanUnlockHeadquarters>from&&clanUnlockHeadquarters<=to?tile(icon('shield',31),'Clans','New'):'')+
      Object.entries(outpostRadar).filter(([,radar])=>radar>from&&radar<=to)
        .map(([key,radar])=>tile(icon('map',31),'Radar level '+radar,resourceLabels[key]+' outposts')).join('')+
      Object.entries(gunboatAbilities).filter(([,ability])=>ability.hq>from&&ability.hq<=to)
        .map(([type,ability])=>tile(gunboatAbilityIcon(type),ability.name,'Gunboat ability')).join('');
    return '<section class="hq-unlocks"><h3>Unlocks at Headquarters '+level+'</h3><ul class="hq-unlock-grid">'+
      troops+materials+buildings+benefits+'</ul></section>';
  }
  function showLandingCraftOrder(){
    const info=landingCraftBuildInfo();
    modal('Build Landing Craft','<div class="craft-construction">'+modelImage('landingCraft',1,'Landing Craft')+
      '<div><p class="dialog-copy">'+esc(info.berth?'Berth '+info.berth.id+' · '+landingCraftCatalog.description:info.reason)+'</p>'+
      workChoices(info,'Build','buildCraft','instantCraft',info.berth?.id,null,'build')+'</div></div>',[],'harbour');
    activePanel='craftOrder';
    el('dialogPanel').classList.add('building-panel','craft-order-panel');
  }
  function refreshSelection(){
    if(spot)renderSpot();
    if(activePanel!=='building')return;
    const b=getBuilding(buildingPanelId);
    if(b&&!b.stored)showBuilding(b,buildingPanelView);else closeModal();
  }
  function showCatalog(category='economy'){
    catalogCategory=Object.hasOwn(categoryNames,category)?category:'economy';catalogQuery='';catalogSignature='';
    const tabs=Object.entries(categoryNames).map(([key,label])=>'<button type="button" class="category-tab" aria-pressed="'+(key===catalogCategory)+'" data-category="'+key+'">'+label+'</button>').join('');
    modal('Build',
      '<div class="build-grid" id="buildGrid" role="region" aria-label="Build catalogue" tabindex="0"></div>'+
      '<div class="category-tabs" role="group" aria-label="Building categories">'+tabs+'</div>',[],'','sheet');
    activePanel='catalog';
    el('dialogTools').innerHTML='<label class="catalog-search">'+icon('search',20)+'<input id="catalogSearch" type="search" placeholder="Search" aria-label="Search buildings and boats"></label>'+
      '<div class="catalog-arrows"><button type="button" id="catalogPrev" aria-label="Previous buildings" aria-controls="buildGrid">'+icon('arrow',21)+'</button>'+
      '<button type="button" id="catalogNext" aria-label="More buildings" aria-controls="buildGrid">'+icon('arrow',21)+'</button></div>';
    el('dialogTools').hidden=false;
    const grid=el('buildGrid'),search=el('catalogSearch'),categories=el('panelbody').querySelectorAll('[data-category]');
    function updateCatalogFilter(){
      catalogQuery=search.value.trim().toLowerCase();
      for(const tab of categories)tab.setAttribute('aria-pressed',String(!catalogQuery&&tab.dataset.category===catalogCategory));
      renderCatalog(true);
    }
    for(const tab of categories)tab.onclick=()=>{
      const changed=catalogCategory!==tab.dataset.category||!!catalogQuery;
      catalogCategory=tab.dataset.category;
      search.value='';
      updateCatalogFilter();
      if(changed)playTransition(grid,true,[[grid,motion.swap]]);
    };
    search.oninput=updateCatalogFilter;
    el('catalogPrev').onclick=()=>scrollCatalog(-1);
    el('catalogNext').onclick=()=>scrollCatalog(1);
    grid.addEventListener('scroll',updateCatalogNavigation,{passive:true});
    grid.addEventListener('wheel',event=>{
      if(event.ctrlKey||event.shiftKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY)||grid.scrollWidth<=grid.clientWidth||grid.scrollHeight>grid.clientHeight+1)return;
      event.preventDefault();
      grid.scrollLeft+=event.deltaY*(event.deltaMode===1?19:event.deltaMode===2?grid.clientWidth:1);
    },{passive:false});
    renderCatalog();
  }
  function updateCatalogNavigation(){
    if(activePanel!=='catalog')return;
    const grid=el('buildGrid'),end=grid.scrollWidth-grid.clientWidth;
    el('catalogPrev').disabled=!(grid.scrollLeft>1);
    el('catalogNext').disabled=!(end-grid.scrollLeft>1);
  }
  function scrollCatalog(direction){
    const grid=el('buildGrid'),card=grid.querySelector('.build-card');
    if(!card)return;
    const stride=card.offsetWidth+parseFloat(getComputedStyle(grid).columnGap);
    grid.scrollBy({left:direction*stride,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  function renderCatalog(resetScroll=false){
    const {free,total}=builderInfo();
    const count=el('catalogBuilderCount'),availability=free+' of '+total+' free';
    if(count.textContent!==availability)count.textContent=availability;
    const grid=el('buildGrid'),savedScroll=resetScroll?0:grid.scrollLeft;
    if(resetScroll)grid.scrollLeft=0;
    const focusType=document.activeElement?.dataset?.build;
    const entries=Object.entries(types).filter(([type])=>type!=='hq'&&activeBuildingType(type));
    entries.push(['landingCraft',landingCraftCatalog]);
    const list=entries
      .filter(([,t])=>catalogQuery?(t.name+' '+t.description).toLowerCase().includes(catalogQuery):t.category===catalogCategory)
      .flatMap(([type,t])=>{
        if(type!=='landingCraft'&&(t.stores?.some(key=>!resourceUnlocked(key))||
          ((type==='quarry'||type==='ironmine')&&!producerUnlocked(type))))return [];
        const info=buildInfo(type);
        if(info.atLimit&&!info.locked&&type!=='wall')return [];
        const priority=info.allowed?0:info.supplies?1:info.locked||info.atLimit?3:2;
        const totalCost=Object.values(info.cost).reduce((sum,amount)=>sum+amount,0);
        return [{type,t,info,priority,totalCost}];
      })
      .sort((a,b)=>a.priority-b.priority||a.totalCost-b.totalCost);
    const wallLevel=barracksDefenseLevel('wall');
    const signature=JSON.stringify([sandboxResources,harbourTier(),wallLevel,list.map(({type,info})=>[type,info.reason,info.count,info.maxCount,info.locked,info.atLimit,info.instant,Object.entries(info.cost).map(([key,n])=>[key,n,afford({[key]:n})])])]);
    if(signature===catalogSignature){updateCatalogNavigation();return;}
    catalogSignature=signature;
    grid.classList.toggle('is-empty',!list.length);
    grid.innerHTML=list.length?list.map(({type,t,info})=>{
      const locked=info.locked;
      const unavailable=locked||info.atLimit;
      const available=info.allowed||!!info.supplies;
      // Keep the compact label within two lines; the full reason stays in the accessible card label.
      const shortReason=info.reason.replace('Headquarters level ','HQ level ').replace('Save your layout before constructing','Save your layout first');
      const status=info.allowed?'':('<span class="build-status">'+icon(unavailable?'lock':info.reason==='All builders are busy'?'clock':'info',17)+esc(shortReason)+'</span>');
      const countLabel=type==='landingCraft'?'Berths':'Built';
      const time=sandboxResources?'Instant build':'Build time '+duration(info.seconds);
      const countSummary=countLabel+' '+info.count;
      const label=t.name+'. '+t.description+' '+costText(info.cost)+'. '+time+'. '+countSummary+(info.repeatable?'':' of '+info.maxCount)+'. '+info.reason;
      return '<button type="button" class="build-card'+(unavailable?' is-unavailable':'')+'" data-build="'+type+'"'+(!available?' disabled':'')+' aria-label="'+esc(label)+'">'+
        '<span class="build-art">'+modelImage(type,t.wall?wallLevel:1,t.name,true)+'</span>'+
        '<span class="build-card-copy"><strong class="build-title">'+esc(t.name)+'</strong><span class="build-description">'+esc(t.description)+'</span>'+
        '<span class="build-order">'+(unavailable?status:costMarkup(info.cost)+status)+'</span>'+
        '<span class="build-details"><span>'+(sandboxResources?'Instant':icon('clock',16)+duration(info.seconds))+'</span><span>'+countSummary+(info.repeatable?'':' / '+info.maxCount)+'</span></span></span></button>';
    }).join(''):'<div class="catalog-empty" role="status">'+(catalogQuery?'No matches for this search.':'Nothing to build in this category.')+'</div>';
    for(const card of grid.querySelectorAll('[data-build]'))card.onclick=()=>{
      if(card.disabled)return;
      if(card.dataset.build==='landingCraft'&&!sandboxResources)showLandingCraftOrder();else A.build(card.dataset.build);
    };
    hydrateModels(grid);
    grid.scrollLeft=savedScroll||0;
    if(focusType){
      const target=grid.querySelector('[data-build="'+focusType+'"]:not(:disabled)');
      (target||grid).focus({preventScroll:true});
    }
    updateCatalogNavigation();
  }
  function updatePlacement(){
    const info=placementInfo(),bar=el('placementBar');
    document.body.classList.toggle('is-placing',!!info.active);
    const showBar=info.active&&(!info.moving||info.fromStore);
    setSurfaceVisible(bar,showBar);
    if(!showBar){placementSignature='';return;}
    const level=moving?.l??placement.storedWall?.level??placement.statueLevel??barracksDefenseLevel(info.type);
    const signature=JSON.stringify([info,sandboxResources,level]);if(signature===placementSignature)return;placementSignature=signature;
    const focused=bar.contains(document.activeElement)?document.activeElement.dataset.uiAction:null;
    const invalid=info.pending&&!info.valid;
    bar.classList.toggle('is-invalid',invalid&&!info.supplies?.allowed);
    const title=(info.fromStore?'Place ':info.moving?'Move ':info.wall||info.mine?'Place ':'')+info.name;
    const help=info.mine&&(!info.pending||info.valid)?'Drag to mark mine tiles, then confirm. Tap for one; two fingers or Space and drag to pan.':
      !info.valid&&(!sandboxResources||info.pending)?info.reason:
      info.fromStore&&info.wall?(info.limitNote||'Drag to place a line from Storage, or tap for one wall.'):
      info.fromStore?'Tap a clear tile or drag there and release to place.':
      info.moving?'Tap a tile or drag to move.':
      info.wall?(info.limitNote||'Drag across tiles to lay a line.'):
      sandboxResources?'Tap a tile or drag to place.':'Tap a clear tile to move the preview.';
    const tools=(info.canRotate?button('','rotate',{icon:'rotate',className:'icon-only',aria:'Rotate building',title:'Rotate'}):'')+
      button('','cancelPlacement',{icon:'close',className:'icon-only',aria:'Cancel placement',title:'Cancel'});
    const actions=(info.fromStore||info.moving||sandboxResources&&!info.mine?'':button(placement.statueId?'Place':info.mine?'Place '+info.count:'Build','confirm',{
      icon:placement.statueId?'check':'build',className:'primary placement-build',disabled:(!info.valid&&!info.supplies)||!info.pending,
      aria:info.wall?'Build '+info.count+' wall segments':info.mine?'Place '+info.count+' '+info.name+(info.count===1?'':'s'):(placement.statueId?'Place ':'Build ')+title
    }))+
      (info.instant?button('Build now','instantPlacement',{
        icon:'gems',className:'primary placement-instant',disabled:!info.instant.allowed,title:info.instant.reason,
        aria:'Build now. '+costText(info.instant.cost)}):'');
    const time=info.seconds?'<span class="placement-duration">'+icon('clock',19)+duration(info.seconds)+'</span>':'';
    const meta=(info.wall?'<span class="placement-count">'+info.count+' segment'+(info.count===1?'':'s')+'</span>':
      info.mine?'<span class="placement-count">'+info.count+' / '+info.slots+' selected</span>':'')+
      (!info.moving&&!info.fromStore&&!sandboxResources&&!placement.statueId?costMarkup(info.cost):'')+time;
    bar.innerHTML='<div class="placement-preview" aria-hidden="true">'+modelImage(info.type,level)+'</div>'+
      '<header class="placement-heading"><div class="placement-copy"><h2>'+esc(title)+'</h2>'+
      '<p class="placement-hint'+(invalid||info.limitNote?' is-warning':'')+'" role="status">'+esc(help)+'</p></div>'+
      '<div class="placement-tools">'+tools+'</div></header>'+
      (meta||actions?'<div class="placement-footer">'+(meta?'<div class="placement-meta">'+meta+'</div>':'')+
        (actions?'<div class="placement-actions">'+actions+'</div>':'')+'</div>':'');
    bindActions(bar);
    if(focused)bar.querySelector('[data-ui-action="'+focused+'"]:not(:disabled)')?.focus({preventScroll:true});
  }
  let layoutPickerSignature='';
  function updateLayoutPicker(info){
    const picker=el('layoutPicker'),options=el('layoutPickerOptions');
    const mode=info.active&&!placement?(['draw','erase'].includes(info.pathTool)?'paths':isQuickLayoutTool(info.pathTool)?'clear':info.treePicker?'trees':''):'';
    picker.hidden=!mode;
    if(!mode){layoutPickerSignature='';return;}
    el('layoutPickerLabel').textContent=mode==='paths'?'Path styles':mode==='clear'?'Quick Clear':'Trees & rocks';
    const landscape=Object.keys(types).filter(type=>types[type].storableTree);
    const trees=info.stored.filter(b=>types[b.type].storableTree);
    const stateKey=mode==='clear'?'clear':JSON.stringify([mode,trees.map(b=>b.id),info.layoutName,info.dirty,...landscape.map(type=>buildInfo(type).reason)]);
    const quickTools=[['quickSell','Quick Sell','Clear wild terrain at the normal cost','clearTerrain'],
      ['quickStore','Quick Store','Keep the buildings and their levels','stash']];
    if(stateKey!==layoutPickerSignature){
      const focused=options.contains(document.activeElement)?document.activeElement.dataset.pickerKey:null;
      layoutPickerSignature=stateKey;
      const tree=(id,type,replant)=>{
        const quote=replant?null:buildInfo(type);
        return '<button type="button" class="ui-button layout-picker-choice" data-picker-key="'+id+'"'+(quote&&!quote.allowed?' disabled title="'+esc(quote.reason)+'"':'')+'>'+
          modelImage(type,1,types[type].name,true)+'<span>'+types[type].name+
          '<small>'+(replant?'Replant':sandboxResources?'Plant':'Plant · '+costText(quote.cost))+'</small></span></button>';
      };
      options.innerHTML=mode==='clear'?quickTools.map(([key,label,sub,art])=>
        '<button type="button" class="ui-button layout-picker-choice" aria-pressed="false" data-picker-key="'+key+'">'+
        icon(art,24)+'<span>'+label+'<small>'+sub+'</small></span></button>').join(''):
        mode==='paths'?Object.entries(pathMaterials).map(([id,name])=>
        '<button type="button" class="ui-button layout-picker-choice" aria-pressed="false" data-picker-key="'+id+'"><i class="path-material-swatch" data-material="'+id+'" aria-hidden="true"></i><span>'+name+'</span></button>').join('')+
          '<hr class="path-picker-divider"><button type="button" class="ui-button layout-picker-choice" aria-pressed="false" data-picker-key="erase">'+
          icon('erasePath',24)+'<span>Erase path</span></button>':
        (!info.layoutName?landscape.map(type=>tree(type,type,false)).join(''):'')+
        trees.map(b=>tree(b.id,b.type,true)).join('')+(info.layoutName&&!trees.length?'<small>No landscape items in storage.</small>':'');
      for(const choice of options.querySelectorAll('button'))choice.onclick=()=>{
        const key=choice.dataset.pickerKey;
        if(mode==='clear'){
          if(key===editInfo().pathTool)return;
          A.editPaths(key,true);
          if(choice.matches(':focus-visible'))canvas.focus({preventScroll:true});
        }else if(mode==='paths'){
          const fromKeyboard=choice.matches(':focus-visible');
          if(key!=='erase'&&Object.hasOwn(pathMaterials,key))editSession.pathStyle=key;
          A.editPaths(key==='erase'?'erase':'draw');
          dirty=true;
          if(fromKeyboard)canvas.focus({preventScroll:true});
        }else if(Object.hasOwn(types,key))A.build(key);
        else A.restore(key);
      };
      if(focused)[...options.querySelectorAll('button')].find(node=>node.dataset.pickerKey===focused)?.focus({preventScroll:true});
      if(mode==='trees')hydrateModels(options);
    }
    if(mode==='paths'||mode==='clear')for(const choice of options.querySelectorAll('button')){
      const selected=mode==='clear'?choice.dataset.pickerKey===info.pathTool:
        info.pathTool==='erase'?choice.dataset.pickerKey==='erase':choice.dataset.pickerKey===info.pathStyle;
      choice.setAttribute('aria-pressed',String(selected));choice.classList.toggle('primary',selected);
    }
  }
  let layoutStorageOpen=false,layoutStorageExpanded=false,layoutStorageContext=null,layoutStorageSignature='';
  let layoutStorageObserver;
  function storageStacks(stored){
    const groups=new Map();
    for(const b of stored){
      // Individually rolled statues must keep their own names and identities.
      const key=b.statue?b.id:b.type+':'+b.l;
      const group=groups.get(key);
      if(group)group.count++;
      else groups.set(key,{key,building:b,count:1});
    }
    return [...groups.values()];
  }
  function updateTrayRows(tray){
    const list=tray.querySelector('.stored-items'),toggle=tray.querySelector('.stored-expand');
    if(!list||!toggle||tray.hidden||!list.clientHeight)return;
    const cards=[...list.querySelectorAll('.stored-item')],firstTop=cards[0]?.offsetTop;
    const multipleRows=cards.some(card=>card.offsetTop!==firstTop);
    toggle.hidden=!multipleRows;
    if(!multipleRows&&layoutStorageExpanded){
      layoutStorageExpanded=false;tray.classList.remove('is-expanded');
      toggle.setAttribute('aria-expanded','false');toggle.textContent='Expand';
    }
    for(const card of cards)card.tabIndex=layoutStorageExpanded||card.offsetTop===firstTop?0:-1;
  }
  function toggleLayoutStorage(event){
    const info=editInfo();
    if(!info.active||!info.stored.length||placement)return;
    const next=!layoutStorageOpen;
    if(next&&(info.pathTool||info.treePicker))A.editPaths('');
    layoutStorageOpen=next;if(!next)layoutStorageExpanded=false;updateEditToolbar();
    if(event.detail===0&&layoutStorageOpen)el('storedTray').querySelector('button')?.focus({preventScroll:true});
  }
  function updateEditToolbar(){
    const info=editInfo(),workbench=el('editWorkbench');
    document.body.classList.toggle('is-editing',!!info.active);
    const storage=el('layoutStorage'),tray=el('storedTray'),count=info.stored?.length??0;
    const context=info.active?(info.layoutName||'live'):null;
    if(layoutStorageContext!==context||!count||info.pathTool||info.treePicker){
      layoutStorageOpen=false;layoutStorageExpanded=false;
    }
    const trayVisible=layoutStorageOpen&&!placement;
    layoutStorageContext=context;
    storage.hidden=!count;
    storage.disabled=!!placement;
    storage.setAttribute('aria-expanded',String(trayVisible));
    storage.classList.toggle('primary',trayVisible);
    setSurfaceVisible(tray,trayVisible,undefined,false);
    setSurfaceVisible(workbench,!!info.active);
    canvas.classList.toggle('path-edit',!!info.pathTool);
    canvas.setAttribute('tabindex',info.pathTool?'0':'-1');
    if(info.pathTool)canvas.setAttribute('aria-describedby','pathKeyboardHelp');
    else canvas.removeAttribute('aria-describedby');
    updateLayoutPicker(info);
    if(!info.active){editSignature='';return;}
    const signature=JSON.stringify([info,trayVisible,layoutStorageExpanded]);if(signature===editSignature)return;editSignature=signature;
    for(const tool of el('layoutTools').querySelectorAll('button')){
      if(tool.dataset.uiAction!=='editPaths')continue;
      tool.hidden=!!info.layoutName&&tool.dataset.uiArg==='quickClear';
      const selected=tool.dataset.uiArg==='trees'?info.treePicker:
        (tool.dataset.uiArg===info.pathTool||tool.dataset.uiArg==='draw'&&info.pathTool==='erase'||
        tool.dataset.uiArg==='quickClear'&&isQuickLayoutTool(info.pathTool))&&!info.treePicker;
      tool.setAttribute('aria-pressed',String(selected));
      tool.classList.toggle('primary',selected);
    }
    const useLayout=el('useBaseLayout'),exitLayout=el('exitLayoutEditor');
    el('editBuild').hidden=!!info.layoutName;
    useLayout.hidden=!info.layoutName;useLayout.disabled=!info.canApply;
    exitLayout.classList.toggle('primary',!info.layoutName);
    exitLayout.lastElementChild.textContent=info.layoutName?'Exit':'Done';
    exitLayout.setAttribute('aria-label',info.layoutName?'Exit layout preview':'Finish layout editing');
    let help=info.layoutName?'Preview: '+info.layoutName:'Drag buildings to rearrange. Changes save automatically.';
    if(info.unplaced)help=info.unplaced+(info.unplaced===1?' building to place':' buildings to place')+'. Restore from Storage.';
    else if(info.treePicker)help='Choose scenery to place or replant';
    else if(info.pathTool==='quickStore')help='Tap or drag over finished buildings, then release to store.';
    else if(info.pathTool==='quickSell')help='Tap or drag over wild trees or rocks. Release to clear for gold. Cannot undo.';
    else if(info.pathTool)help=info.pathTool==='draw'?'Tap or drag to paint '+pathMaterials[info.pathStyle].toLowerCase():'Tap or drag to erase';
    else if(info.dirty&&!info.layoutName)help='Changes not saved yet';
    el('editHelp').textContent=help;
    el('editUndo').disabled=!info.canUndo;
    el('editRedo').disabled=!info.canRedo;
    const storageSignature=trayVisible?JSON.stringify([info.unplaced,info.layoutName,info.stored]):'';
    if(storageSignature&&storageSignature!==layoutStorageSignature){
      const previous=tray.querySelector('.stored-items'),scrollTop=previous?.scrollTop||0;
      const focused=tray.contains(document.activeElement)?document.activeElement:null;
      const focusedStack=focused?.dataset?.stackKey;
      const help=info.unplaced?(info.layoutName?'Place pending buildings before using this layout':'Place pending buildings to autosave'):
        'Choose a stack to place one building.';
      const stacks=storageStacks(info.stored);
      tray.innerHTML='<div class="stored-tray-heading"><div><strong id="storedTrayTitle">Buildings in storage ('+info.stored.length+')</strong>'+
        '<small>'+help+'</small></div><button type="button" class="ui-button stored-expand" aria-controls="storedItems" aria-expanded="false">Expand</button></div>'+
        '<div class="stored-items" id="storedItems">'+stacks.map(({key,building:b,count})=>{
          const name=types[b.type].name,label=name+' level '+b.l;
          return '<button type="button" class="stored-item" data-stack-key="'+esc(key)+'" data-ui-action="restore" data-ui-arg="'+esc(b.id)+
            '" title="Place '+esc(label)+'" aria-label="Place '+esc(label)+(count>1?', '+count+' in storage':'')+'">'+
            modelImage(b.type,b.l,name,true)+'<span class="stored-item-label">'+esc(name)+' <small>Lv '+b.l+'</small></span>'+
            (count>1?'<span class="stored-stack-count" aria-hidden="true">'+count+'</span>':'')+'</button>';
        }).join('')+'</div>';
      bindActions(tray);hydrateModels(tray);
      const list=el('storedItems'),expand=tray.querySelector('.stored-expand');
      expand.onclick=()=>{
        layoutStorageExpanded=!layoutStorageExpanded;
        tray.classList.toggle('is-expanded',layoutStorageExpanded);
        expand.setAttribute('aria-expanded',String(layoutStorageExpanded));
        expand.textContent=layoutStorageExpanded?'Collapse':'Expand';
        if(!layoutStorageExpanded)list.scrollTop=0;
        updateTrayRows(tray);
      };
      tray.classList.toggle('is-expanded',layoutStorageExpanded);
      expand.setAttribute('aria-expanded',String(layoutStorageExpanded));
      expand.textContent=layoutStorageExpanded?'Collapse':'Expand';
      if(layoutStorageExpanded)list.scrollTop=scrollTop;
      layoutStorageObserver?.disconnect();
      layoutStorageObserver=new ResizeObserver(()=>updateTrayRows(tray));
      layoutStorageObserver.observe(list);
      updateTrayRows(tray);
      if(focused){
        const cards=[...list.querySelectorAll('.stored-item')];
        (cards.find(card=>card.dataset.stackKey===focusedStack&&card.tabIndex>=0)||
          (!expand.hidden?expand:cards[0]))?.focus({preventScroll:true});
      }
    }
    layoutStorageSignature=storageSignature;
    positionSpot();
  }
  const volumeLabel=value=>value===0?'Muted':value+'%';
  function volumeControl(channel,label){
    const value=GameAudio.volume(channel),id=channel+'Volume';
    return '<div class="setting-card ui-size-card"><div class="setting-label"><label for="'+id+'">'+label+'</label></div>'+
      '<output id="'+id+'Value" for="'+id+'">'+volumeLabel(value)+'</output>'+
      '<div class="ui-size-control"><input id="'+id+'" type="range" min="0" max="100" step="1" value="'+value+
      '" aria-valuetext="'+volumeLabel(value)+'" style="--range-fill:'+value+'%"></div></div>';
  }
  // Player-facing notes. Add verified releases at the top when publishing.
  const releaseNotes=[
    ['2026-12-16','16 December 2026','Rival raid rewards',[
      'Winning a Survival map raid against another player pays a fixed victory reward based on their HQ tier, plus the usual percentage you loot. The game funds the fixed reward, so the defender loses no extra resources.',
      'Scout the rival to see the full payout that fits in your storage. Friendly battles and NPC rewards are unchanged.',
      'Natural boulders can be removed at any HQ level. The popup shows the clearing cost and whether you will recover Stone.',
      'Cobblestone paths are now light grey, with the same natural stone shapes.',
      'Cobblestone fades into dirt paths and sand instead of ending at a sharp line.',
      'Select a wall stack in Storage and drag to place a whole line, keeping the original wall levels.',
      'Items from Storage return to the island as soon as you release them on a valid spot.',
      'In Edit Island, choose Quick Clear to remove wild trees and rocks with one tap. Placed decorations stay put.',
      'Opening a gift now adds it automatically. There is no second Claim step.',
      'The Flamethrower now tracks targets with a continuous stream. It has very short range and is better against light troops than tanks.',
      'Battle loot that does not fit in storage is sent to the cargo ship instead.',
      'Battle replays now have a bottom player bar with pause, ten-second skips, a timeline and playback speeds.',
      'The Activity Log scrollbar starts below the filter tabs.',
      'AI camp and resource base losses can show a simulated reconstruction of the takeover from the Activity Log.',
      'You can raid the same offline player again as soon as the previous battle finishes. Normal launch costs and online protection still apply.',
      'Attack launches a rival raid before you enter the battlefield. If the defender logs in after launch, you can still deploy, finish, or resume that raid.',
      'The fixed victory reward for new rival player raids is doubled, with the same percentage-based loot on top.',
      'Map treasure chests are larger, easier to tap, and have new artwork.',
      'Troops now reach the Gunboat flare before attacking the nearest building.',
      'Removing walls in Edit Island now sends them to Storage, ready to place again for free.',
      'On-island building buttons are more compact without making touch targets too small.',
      'Active code boosts now show a live countdown beside the HUD.',
      'Opening Build no longer dims the island.',
      'Quick Clear has two tools: Quick Sell clears natural terrain at the normal cost, and Quick Store puts buildings in Storage. Tap one target or drag over several, then release. Quick Store works on walls too.',
      'The Wall card is greyed out when all wall slots are used, and still shows when more unlock.',
      'The selected building gently pulses to make it easier to spot.',
      'Matching Storage buildings stack together. Expand the tray to see up to three rows.',
      'Buildings that block the placement preview fade so you can see the tile behind them.'
    ]],
    ['2026-12-15','15 December 2026','Island battles',[
      'Tap your profile and choose Test my defences to try another fleet against your current island.',
      'Open a friend’s profile for a free Friendly battle. Both islands keep their resources and troops. Pause, change squads or try again as often as you like.',
      'In Survival, look for a rival’s profile picture and @name on the map. Scouting is free; pressing Attack pays the launch fee. Online players are protected from new raids.',
      'Rival badges show player level. Buildings being upgraded keep their old health and stay inactive during a raid.',
      'Map markers get smaller as you zoom out, crowded names stay out of the way, and exploration prices and Radar requirements stay readable.',
      'Open Map and Activity Log to see who attacked, what changed hands and how the battle unfolded.',
      'Tap a building in an island battle to see its health and range. The Barracks now shows time remaining for research.'
    ]],
    ['2026-12-14','14 December 2026','Marketplace and Inventory',[
      'Resource Safes, Attack Plans and Building Blueprints can occasionally replace one of the three Marketplace trades.',
      'Use items from your Inventory. Safes fill their resource storage; a Blueprint completes one eligible building upgrade for free.'
    ]],
    ['2026-12-14','14 December 2026','Map and desktop controls',[
      'The HUD stays readable when Rival Raiders shares the screen on PC.',
      'Drag open ground to pan the camera while positioning a building.',
      'Place walls and regular Land Mines immediately. Their upgrades still take time.',
      'The Barracks uses the standard building upgrade arrow. Upgrade above it means you can start troop, Gunboat ability or defence research.',
      'Your daily reward opens on your first visit when the chest is ready to claim.',
      'Open Inventory from your player profile in the top-left.',
      'Player levels now progress more slowly without removing earned XP. HQ upgrades require higher experience levels.',
      'Tap to place multiple mines without reopening Build. New wall segments cost more at higher levels.',
      'The village and map do fewer background redraws, especially while the camera is still.',
      'Click a resource island to select it. Smaller map labels and markers leave more room for the islands; resource bases have blue outlines when owned and red outlines when unowned.',
      'Owned resource bases have a compact popup with a production icon and a quick Visit base button.',
      'The resource boat badge turns red only when none of its cargo fits.',
      'The update banner clears when you are already on the latest game build.',
      'The resource boat waits for 500 total cargo from any mix of resources, and smaller amounts keep accumulating.',
      'Creative starts with the whole archipelago charted. Survival still uses Radar discoveries.',
      'Redeem timed codes for double resources, troop damage or troop health.',
      'Read recent changes here, in Settings.'
    ]],
    ['2026-12-12','12 December 2026','Map, battles and resource bases',[
      'Resource bases got clearer controls and automatic production upgrades.',
      'Simplified chart and battle controls, improved map dragging, and stabilised the portrait layout.',
      'Hold a resource-boat badge to preview cargo without collecting it.',
      'Updated supply crates, the post-victory map and rewards for unlocked resources.',
      'Prevented overlapping upgrades on buildings and vessels that were already busy.',
      'Improved troop unlock previews and kept home shortcuts available in utility panels.'
    ]],
    ['2026-12-11','11 December 2026','Scouting and the harbour',[
      'Tap buildings while scouting to see their levels and stats.',
      'Landing craft have improved boarding and landing animations, and the Gunboat can support raids.'
    ]],
    ['2026-12-10','10 December 2026','Rival Raiders launches',[
      'Frontier Islands became Rival Raiders, with an updated logo and loading screen.',
      'Google sign-in lets you open your village on other devices.',
      'The archipelago opened with Radar discoveries, resource outposts and AI scouting.',
      'Added friend codes and raids, the landing craft harbour, elemental statues and daily rewards.'
    ]],
    ['2026-12-09','9 December 2026','Frontier Islands v0.11 prototype',[
      'Built the first 64×64 village map, with 37 claimable regions, a clearing and forest expansion.',
      'Added drag-and-drop layout editing, connected walls and gates, and a searchable Build catalogue.',
      'Introduced timed construction, builder slots, storage limits and island resource production.'
    ]]
  ];
  function showChangelog(){
    const entries=releaseNotes.map(([date,label,title,items],index)=>
      '<article class="changelog-entry'+(index===0?' changelog-latest':'')+'"><div class="changelog-meta"><time datetime="'+esc(date)+'">'+esc(label)+'</time>'+
      (index===0?'<span>Latest</span>':'')+'</div><h3>'+esc(title)+'</h3><ul>'+
      items.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul></article>').join('');
    modal("What's New",'<div class="changelog-list">'+entries+'</div>',[{label:'Back to Settings',onClick:showSettings}],'journal');
    activePanel='changelog';el('dialogPanel').classList.add('changelog-panel');
  }
  let settingsTab='island';
  function updateCloudRecovery(){
    const recovery=el('islandCloudRecovery');
    if(recovery)recovery.hidden=CloudVillage.phase!=='conflict';
  }
  function showSettings(){
    const tabs=['Island','Display','Audio'].map(label=>{
      const section=label.toLowerCase();
      return '<button type="button" data-settings-tab="'+section+'" aria-pressed="'+(settingsTab===section)+'">'+label+'</button>';
    }).join('');
    const islandChoices=[
      {id:'survival',name:'Survival',description:'Gather resources and grow your village.',icon:'home'},
      {id:'creative',name:'Creative',description:'Free, instant construction and upgrades, all buildings unlocked, and 1 million storage per resource.',icon:'build'}
    ].map(({id,name,description,icon})=>{
      const current=(CloudVillage.link?.island??(sandboxResources?'creative':'survival'))===id;
      return button('<span>'+name+'<small>'+description+'</small></span>','switchIsland',{
        arg:id,icon,iconSize:32,pressed:current,className:'settings-tile'+(current?' primary':'')
      });
    }).join('');
    modal('Settings',
      '<div class="settings-navigation" role="group" aria-label="Settings sections">'+tabs+'</div>'+
      '<div class="settings-board" data-settings-active="'+settingsTab+'"><section class="settings-section island-settings" data-settings-section="island" aria-labelledby="settingsIsland"><h3 id="settingsIsland">Island settings</h3>'+
      islandIdentity()+'<div class="island-settings-actions">'+
      button('Edit island','editIsland',{arg:'settings',icon:'edit',className:'settings-tile'})+
      button('Redeem code','rewardCode',{icon:'stash',className:'settings-tile'})+'</div>'+
      '<div class="setting-card island-recovery" id="islandCloudRecovery" hidden><p>A newer village save is online.</p>'+
      button('Load cloud village','islandRecover',{icon:'home'})+'</div>'+
      '<h4 id="settingsIslands">Switch island</h4><div class="island-choices" role="group" aria-labelledby="settingsIslands">'+islandChoices+'</div></section>'+
      '<section class="settings-section display-section" data-settings-section="display" aria-labelledby="settingsDisplay"><h3 id="settingsDisplay">Island display</h3>'+
      '<div class="setting-card"><div class="setting-label">'+icon('map',33)+'<div><h4 id="graphicsLabel">Graphics quality</h4><p id="graphicsHelp">Low hides NPCs and reduces scenery effects.</p></div></div>'+
      '<div class="quality-options" role="group" aria-labelledby="graphicsLabel" aria-describedby="graphicsHelp">'+buttonQuality('low','Low')+buttonQuality('balanced','Balanced')+buttonQuality('high','High')+'</div></div>'+
      '<div class="setting-card ui-size-card"><div class="setting-label">'+icon('move',33)+'<label for="uiSizeSlider">UI size</label></div>'+
      '<output id="uiSizeValue" for="uiSizeSlider">'+uiSize+'%</output>'+
      '<div class="ui-size-control"><input id="uiSizeSlider" type="range" min="'+MIN_UI_SIZE+'" max="'+MAX_UI_SIZE+'" step="'+UI_SIZE_STEP+
      '" value="'+uiSize+'" aria-valuetext="'+uiSize+'%"><div class="ui-size-ticks" aria-hidden="true"><span>'+MIN_UI_SIZE+'%</span><span>'+DEFAULT_UI_SIZE+'%</span><span>'+MAX_UI_SIZE+'%</span></div></div></div>'+
      '<label class="setting-card fps-setting" for="showFps"><span><strong>Show FPS</strong><small>Show the live game frame rate below the gems counter.</small></span><input id="showFps" type="checkbox"'+(GameFps.enabled()?' checked':'')+'></label></section>'+

      '<section class="settings-section audio-section" data-settings-section="audio" aria-labelledby="settingsAudio"><h3 id="settingsAudio">Audio</h3><div class="audio-options">'+
      volumeControl('music','Music')+volumeControl('effects','Sound effects')+'</div></section></div>'+
      '<section class="settings-section settings-developer-section" aria-labelledby="settingsDeveloper"><h3 id="settingsDeveloper">Developer</h3><div class="settings-developer-actions">'+
      button('<span>Building showroom<small>Preview every level</small></span>','showroom',{icon:'map',iconSize:30,className:'settings-tile showroom-entry'})+
      button('<span>Read the changelog<small>See what’s new</small></span>','changelog',{icon:'journal',iconSize:30,className:'settings-tile settings-changelog-entry'})+
      '</div></section>',[],'settings','utility');
    activePanel='settings';el('dialogPanel').classList.add('settings-panel');
    updateCloudRecovery();
    const body=el('panelbody'),tabButtons=body.querySelectorAll('[data-settings-tab]');
    for(const tab of tabButtons)tab.onclick=()=>{
      settingsTab=tab.dataset.settingsTab;
      body.querySelector('.settings-board').dataset.settingsActive=settingsTab;
      for(const item of tabButtons)item.setAttribute('aria-pressed',String(item===tab));
      body.scrollTop=0;
    };
    const fpsToggle=el('showFps');
    fpsToggle.onchange=()=>GameFps.set(fpsToggle.checked);
    const slider=el('uiSizeSlider');
    const showSize=value=>{
      const label=value+'%';
      el('uiSizeValue').textContent=label;
      slider.setAttribute('aria-valuetext',label);
      slider.style.setProperty('--range-fill',((value-MIN_UI_SIZE)/(MAX_UI_SIZE-MIN_UI_SIZE)*100)+'%');
    };
    showSize(uiSize);
    slider.oninput=()=>showSize(Number(slider.value));
    slider.onchange=()=>{
      A.setUiSize(Number(slider.value));
      slider.value=String(uiSize);
      showSize(uiSize);
      applyUiSize();
      updateHUD();
    };
    for(const channel of ['music','effects']){
      const id=channel+'Volume',control=el(id);
      control.oninput=()=>{
        const value=GameAudio.setVolume(channel,Number(control.value)),label=volumeLabel(value);
        el(id+'Value').textContent=label;
        control.setAttribute('aria-valuetext',label);
        control.style.setProperty('--range-fill',value+'%');
      };
      if(channel==='effects')control.onchange=()=>GameAudio.play('click');
    }
  }
  function showroomSurface(){
    el('overlay').classList.add('showroom-open');
    el('dialogPanel').classList.add('showroom-panel');
  }
  function showShowroom(restore){
    const {models,groups,catalog}=ShowroomViewer;
    const options=Object.entries(groups).map(([group,label])=>'<optgroup label="'+label+'">'+
      catalog.filter(key=>models[key].group===group).map(key=>'<option value="'+key+'">'+esc(models[key].name)+'</option>').join('')+
      '</optgroup>').join('');
    modal('Building showroom',
      '<div class="showroom-controls"><label for="showroomFilter">Model</label><select id="showroomFilter">'+
      '<option value="">All models</option>'+options+'</select></div>'+
      '<div id="showroomMap" class="showroom-map" role="region" aria-label="Models"></div>');
    activePanel='showroom';
    showroomSurface();
    const map=el('showroomMap'),filter=el('showroomFilter'),queue=new Set();
    let observer,frame=0;
    function stop(){
      observer?.disconnect();
      if(frame)cancelAnimationFrame(frame);
      frame=0;queue.clear();
    }
    function paint(){
      frame=0;
      for(let i=0;i<3&&queue.size;i++){
        const img=queue.values().next().value;
        queue.delete(img);
        const {showroomType:type,showroomLevel:level}=img.dataset,key=type+':'+level;
        if(!showroomThumbs.has(key)){
          if(showroomThumbs.size>=96)showroomThumbs.delete(showroomThumbs.keys().next().value);
          showroomThumbs.set(key,suppliedBuildingArtwork(type,Number(level))||showroomArt(type,Number(level)));
        }
        img.src=showroomThumbs.get(key);
      }
      if(queue.size)frame=requestAnimationFrame(paint);
    }
    function enqueue(img){
      if(!img.getAttribute('src'))queue.add(img);
      if(queue.size&&!frame)frame=requestAnimationFrame(paint);
    }
    function layout(){
      stop();map.scrollTop=0;
      const card=(type,level)=>{
        const model=models[type],title=esc(model.name),label=esc(model.levels[level-1]);
        return '<button type="button" class="showroom-card" data-ui-action="inspectShowroom" data-ui-arg="'+type+
          '" value="'+level+'" aria-label="View '+title+', '+label+' in 3D">'+
          '<span class="showroom-ground"><img'+mineArtworkClass(type)+' data-showroom-type="'+type+'" data-showroom-level="'+level+
          '" alt="" draggable="false"></span><span class="showroom-card-label"><strong>'+title+'</strong><small>'+label+
          '</small></span></button>';
      };
      const filtered=models[filter.value];
      map.innerHTML='<div class="showroom-plots">'+(filtered?filtered.levels.map((_,i)=>card(filter.value,i+1)):
        catalog.map(type=>card(type,1))).join('')+'</div>';
      bindActions(map);
      const images=map.querySelectorAll('img[data-showroom-type]');
      if(typeof IntersectionObserver==='function'){
        observer=new IntersectionObserver(changes=>{
          for(const {target,isIntersecting} of changes){
            if(isIntersecting)enqueue(target);
            else queue.delete(target);
          }
        },{root:map,rootMargin:'110px'});
        images.forEach(img=>observer.observe(img));
      }else images.forEach(enqueue);
    }
    filter.onchange=layout;
    stopShowroom=stop;
    filter.value=models[restore?.filter]?restore.filter:'';
    layout();
    if(restore){
      map.scrollTop=restore.scroll;
      const card=Array.from(map.querySelectorAll('button')).find(node=>node.dataset.uiArg===restore.type&&Number(node.value)===restore.level);
      requestAnimationFrame(()=>{if(activePanel==='showroom'&&card?.isConnected)card.focus({preventScroll:true});});
    }
  }
  function showShowroomViewer(type,level){
    const info=ShowroomViewer.models[type];
    if(!info?.levels[level-1])return;
    const control=(action,symbol,label)=>'<button type="button" class="showroom-view-control" data-view-command="'+action+
      '" aria-label="'+label+'" title="'+label+'">'+symbol+'</button>';
    const variants=info.levels.length>1;
    modal(info.name,
      '<div class="showroom-view-nav">'+button('Back to showroom','backToShowroom',{className:'showroom-back'})+
      '<div class="showroom-level-nav">'+(variants?'<button type="button" id="showroomPrevious" aria-label="Previous model level">‹</button>':'')+
      '<span id="showroomViewedLevel" aria-live="polite">'+esc(info.levels[level-1])+'</span>'+
      (variants?'<button type="button" id="showroomNext" aria-label="Next model level">›</button>':'')+'</div>'+
      (type==='landingCraft'?'<label class="showroom-ramp"><input type="checkbox" id="showroomRamp"> Ramp down</label>':'')+'</div>'+
      '<div id="showroomViewport" class="showroom-viewport" tabindex="0" aria-label="'+esc(info.name)+
      ' 3D model" aria-describedby="showroomHelp"></div>'+
      '<div class="showroom-view-tools"><div role="group" aria-label="Model controls">'+
      control('left','↶','Rotate left')+control('right','↷','Rotate right')+
      control('out','−','Zoom out')+control('in','+','Zoom in')+control('reset','Reset','Reset view')+
      '</div><p id="showroomHelp">Drag to rotate. Scroll or pinch to zoom.</p></div>');
    activePanel='showroomViewer';
    showroomSurface();
    el('dialogPanel').classList.add('showroom-viewer-panel');
    const stage=el('showroomViewport'),viewer=ShowroomViewer.mount(stage,type,level),ramp=el('showroomRamp');
    stopShowroom=viewer.stop;
    el('panelbody').querySelectorAll('[data-view-command]').forEach(node=>node.onclick=()=>viewer.run(node.dataset.viewCommand));
    function refresh(){
      el('showroomViewedLevel').textContent=info.levels[level-1];
      if(variants){el('showroomPrevious').disabled=level===1;el('showroomNext').disabled=level===info.levels.length;}
    }
    function selectLevel(step){
      level=Math.max(1,Math.min(info.levels.length,level+step));
      viewer.setModel(level,!!ramp?.checked);refresh();
    }
    if(variants){el('showroomPrevious').onclick=()=>selectLevel(-1);el('showroomNext').onclick=()=>selectLevel(1);}
    if(ramp)ramp.onchange=()=>viewer.setModel(level,ramp.checked);
    refresh();
    requestAnimationFrame(()=>{if(activePanel==='showroomViewer'&&stage.isConnected)stage.focus({preventScroll:true});});
  }
  function buttonQuality(value,label){
    const chosen=qualityMode===value;
    return '<button type="button" class="quality-choice" data-ui-action="quality" data-ui-arg="'+value+'" aria-pressed="'+chosen+'">'+(chosen?icon('check',21):'')+label+'</button>';
  }
  function paintCrest(emblem,face,crest,color,profile){
    emblem.dataset.crestColor=color;
    const avatar=profile?.avatar||profile?.avatarPreset||'';
    if(face.dataset.crest!==crest||(face.dataset.avatar||'')!==avatar){
      face.innerHTML=avatar?FriendNetworkUI.avatar(profile):icon(crest,52);
      face.dataset.crest=crest;
      face.dataset.avatar=avatar;
    }
  }
  function paintHomePin(){
    const face=el('islandCrest');
    if(face)paintCrest(face,face,state.profile.crest,state.profile.color,FriendNetworkUI.profile);
  }
  function islandIdentity(){
    const {name,crest,color}=state.profile;
    return '<div class="profile-preview island-identity"><span class="village-emblem" data-crest-color="'+color+'">'+
      '<span class="crest-face">'+icon(crest,52)+'</span></span><div class="profile-preview-copy"><strong>'+esc(name)+
      '</strong><small>'+(sandboxResources?'Creative island':'Survival island')+'</small></div></div>';
  }
  let profileOverviewSignature='',profileOverviewPlayer=null;
  function showProfileOverview(focusAction){
    const profile=FriendNetworkUI.profile,connected=CloudVillage.verified&&!!CloudVillage.link;
    const {level,xp,earned,needed,left}=playerXpProgress(state.playerXp);
    const placedBuildings=state.buildings.reduce((count,b)=>count+(!b.stored?1:0),0);
    const craftCount=state.landingCraft.length;
    const signature=JSON.stringify([state.profile,xp,connected,sandboxResources,placedBuildings,craftCount]);
    if(activePanel==='profileOverview'&&profileOverviewSignature===signature&&profileOverviewPlayer===profile)return;
    profileOverviewSignature=signature;profileOverviewPlayer=profile;
    const playerName=profile?'@'+profile.username:state.profile.username;
    const nextLevel='Level '+number(level+1),towardLevel=number(left)+' XP to '+nextLevel;
    const player='<section class="profile-overview-card player-overview" aria-labelledby="playerOverviewTitle">'+
      '<h3 id="playerOverviewTitle">Player</h3>'+FriendNetworkUI.identity(profile,{name:profile?'':playerName,playerLevel:level})+
      '<div class="profile-xp"><div class="profile-xp-label"><strong>'+towardLevel+'</strong><span>'+number(earned)+' / '+number(needed)+' XP</span></div>'+
      '<div class="profile-xp-track" role="progressbar" aria-label="XP toward '+nextLevel+'" aria-valuemin="0" aria-valuemax="'+needed+
      '" aria-valuenow="'+earned+'" aria-valuetext="'+towardLevel+'"><i style="width:'+(earned/needed*100)+'%"></i></div>'+
      '<span class="profile-total-xp">'+number(xp)+' total XP</span></div>'+
      '<div class="profile-overview-actions">'+button('Edit player profile','accountProfile',{icon:'edit',className:'primary',disabled:!connected})+
      '<div class="profile-secondary-actions'+(connected?' is-paired':'')+'">'+
      button('Inventory','itemInventory',{icon:'stash'})+
      (connected?button('Sign out','accountLogout'):'')+'</div></div></section>';
    const island='<section class="profile-overview-card island-overview" aria-labelledby="islandOverviewTitle">'+
      '<h3 id="islandOverviewTitle">Island</h3>'+islandIdentity()+
      '<dl class="island-overview-stats"><div><dt>Buildings placed</dt><dd>'+number(placedBuildings)+'</dd></div>'+
      '<div><dt>Landing craft</dt><dd>'+number(craftCount)+'</dd></div></dl>'+
      '<div class="profile-overview-actions">'+button('Edit island','editIsland',{icon:'edit',className:'primary'})+button('Base layouts','baseLayouts',{icon:'build'})+
      button('Test my defences','testDefences',{icon:'shield'})+'</div></section>';
    reserveResourceSpace();
    modal('Profile','<div class="profile-overview">'+player+island+'</div>',[],'friends');
    activePanel='profileOverview';el('dialogPanel').classList.add('profile-panel','profile-overview-panel');
    if(focusAction)requestAnimationFrame(()=>el('panelbody').querySelector('[data-ui-action="'+focusAction+'"]')?.focus({preventScroll:true}));
  }
  function showBaseLayouts(){
    const slots=state.baseLayouts||[];
    const mode=sandboxResources?'Creative':'Survival';
    const cards=Array.from({length:baseLayoutSlots},(_,index)=>{
      const slot=slots[index],label=slot?.[0]||'Layout '+(index+1);
      return '<section class="base-layout-slot"><div><h3>'+esc(label)+'</h3><p>'+
        (slot?number(slot[2].length)+' buildings in saved layout':'Empty slot')+'</p></div><div class="base-layout-actions">'+
        (slot?button('Preview','previewBaseLayout',{arg:String(index),className:'primary'}):'')+
        (slot?button('Rename','renameBaseLayout',{arg:String(index)}):'')+
        button(slot?'Replace':'Save current','saveBaseLayout',{arg:String(index)})+'</div></section>';
    }).join('');
    modal('Base layouts','<div class="base-layout-list"><p>Save up to three layouts for this '+mode+
      ' island. Switch building positions and paths without changing resources or upgrades.</p>'+cards+'</div>',[
      {label:'Back to profile',onClick:()=>showProfileOverview('baseLayouts')}
    ],'edit');
  }
  function showSaveBaseLayout(index,rename=false){
    if(!Number.isInteger(index)||index<0||index>=baseLayoutSlots)return;
    const current=state.baseLayouts?.[index],name=current?.[0]||'Layout '+(index+1);
    if(rename&&!current)return;
    modal(rename?'Rename layout':current?'Replace saved layout?':'Save current layout',
      '<form id="baseLayoutForm"><label for="baseLayoutName">Layout name</label><input id="baseLayoutName" maxlength="28" autocomplete="off" required value="'+esc(name)+'">'+
      '<p>'+(rename?'Only the name changes. Your saved buildings and paths stay the same.':current?'This replaces the previous building positions and paths in this slot.':'This saves your current building positions and paths in this slot.')+
      '</p><p id="baseLayoutError" role="alert" hidden></p><div class="base-layout-actions">'+
      '<button type="button" class="ui-button" data-ui-action="baseLayouts">Cancel</button>'+
      '<button type="submit" class="ui-button primary">'+(rename?'Rename':current?'Replace layout':'Save layout')+'</button></div></form>',[],'edit');
    el('baseLayoutForm').onsubmit=event=>{
      event.preventDefault();
      if(state.baseLayouts?.[index]!==current){showBaseLayouts();toast('This layout slot changed. Try again.');return;}
      const name=el('baseLayoutName').value.trim();
      if(!name||!(rename?renameBaseLayout(index,name):captureBaseLayout(index,name))){
        const error=el('baseLayoutError');error.hidden=false;error.textContent=!name?'Enter a layout name.':'This layout could not be saved.';return;
      }
      showBaseLayouts();toast((rename?'Renamed to ':'Saved ')+name);
    };
  }
  function showIslandEditor(fromSettings){
    const current=state.profile;
    const back=()=>{
      if(!fromSettings){showProfileOverview('editIsland');return;}
      settingsTab='island';showSettings();
      requestAnimationFrame(()=>el('panelbody').querySelector('[data-ui-action="editIsland"]')?.focus({preventScroll:true}));
    };
    const choices=(options,key,selected,render)=>Object.entries(options).map(([value,label])=>
      '<label class="profile-choice"><input type="radio" name="'+key+'" value="'+value+'"'+(value===selected?' checked':'')+'><span>'+
      render(value)+'<span>'+label+'</span></span></label>').join('');
    modal('Edit island','<form id="villageProfile" novalidate>'+
      '<div class="profile-intro"><div class="profile-preview">'+
      '<span class="village-emblem" id="profileEmblem"><span class="crest-face" id="profileCrest"></span></span>'+
      '<div class="profile-preview-copy"><strong id="profilePreviewName"></strong><small>Headquarters level '+number(state.level)+'</small></div></div>'+
      '<div class="profile-name"><label for="profileName">Island name</label>'+
      '<input type="text" id="profileName" value="'+esc(current.name)+'" maxlength="'+VILLAGE_NAME_LIMIT+'" required autocomplete="off" aria-describedby="profileNameLimit profileError">'+
      '<small id="profileNameLimit" class="profile-limit">'+VILLAGE_NAME_LIMIT+' characters max</small>'+
      '<p id="profileError" class="profile-error" role="alert" hidden></p></div></div>'+
      '<fieldset class="profile-fieldset"><legend>Crest symbol</legend><div class="crest-grid">'+
      choices(villageCrests,'crest',current.crest,value=>icon(value,36))+'</div></fieldset>'+
      '<fieldset class="profile-fieldset"><legend>Crest colour</legend><div class="crest-colors">'+
      choices(villageColors,'color',current.color,value=>'<i class="crest-swatch" data-crest-color="'+value+'"></i>')+'</div></fieldset>'+
      '<p id="profileSaveError" class="profile-error" role="alert" hidden></p>'+
      '<div class="profile-actions"><button type="button" id="cancelIslandEdit" class="ui-button">Cancel</button>'+
      '<button type="submit" class="ui-button primary">Save island</button></div></form>',[],'home');
    activePanel='villageProfile';el('dialogPanel').classList.add('profile-panel');
    const form=el('villageProfile'),nameInput=el('profileName'),nameError=el('profileError'),saveError=el('profileSaveError');
    el('cancelIslandEdit').onclick=back;
    const draft=()=>({
      name:normalizeProfileName(nameInput.value),
      crest:form.querySelector('input[name="crest"]:checked').value,
      color:form.querySelector('input[name="color"]:checked').value
    });
    function updatePreview(){
      const {name,crest,color}=draft();
      el('profilePreviewName').textContent=name||current.name;
      paintCrest(el('profileEmblem'),el('profileCrest'),crest,color);
    }
    form.oninput=event=>{
      if(nameInput===event.target){nameError.hidden=true;nameInput.removeAttribute('aria-invalid');}
      saveError.hidden=true;
      updatePreview();
    };
    form.onchange=updatePreview;
    form.onsubmit=event=>{
      event.preventDefault();
      const next=draft();
      if(!next.name||!validVillageNameLength(next.name,current.name)){
        nameError.textContent=next.name?'Use '+VILLAGE_NAME_LIMIT+' characters or fewer.':'Enter an island name.';
        nameError.hidden=false;
        nameInput.setAttribute('aria-invalid','true');nameInput.focus();return;
      }
      if(!A.setVillageProfile(next)){
        saveError.textContent='The island profile could not be saved.';saveError.hidden=false;return;
      }
      back();toast('Island updated');
    };
    updatePreview();
  }
  function showArmy(){
    const info=armyInfo(),full=info.count>=info.capacity,can=!full&&afford(info.cost)&&!editSession&&!barracksUpgradeActive();
    modal('Your village guard','<div class="army-hero">'+icon('army',78)+'<div><h3>'+esc(state.profile.name)+' Guard</h3><div class="army-count">'+info.count+' <small>/ '+info.capacity+' troops</small></div><p>Barracks provide guard spaces.</p></div></div><p class="notice">For overseas raids, load a squad onto a landing craft at the harbour.</p><div class="army-cost"><span>Train one guard</span>'+costMarkup(info.cost)+'</div>'+button('Train a guard','train',{icon:'army',className:'primary full large',disabled:!can})+(!can?'<p class="requirement-note">'+esc(editSession?'Save your layout before training':barracksUpgradeActive()?'Barracks upgrade in progress':full?'Your army is full. Build or upgrade your Barracks.':'Not enough resources')+'</p>':'')+'<div class="section-heading"></div>'+button('View army buildings','catalog',{arg:'army',icon:'build',className:'full'}));
    activePanel='army';
  }
  function showMarketplace(){
    const now=Date.now();
    let board=marketplaceBoard(now);
    if(!board){
      if(activePanel==='marketplace')closeModal();
      else toast('Build a Market to trade resources.');
      return;
    }
    if(!board.seen){
      board={...board,seen:true};
      state.marketplace=board;
      save();
    }
    const resetAt=dailyQuestResetAt(board.day),countdown=duration(Math.max(1,(resetAt-now)/1000));
    const caps=resourceCaps(),offers=marketplaceOffers(board);
    const reasons=offers.map(offer=>marketplaceTradeReason(offer,caps));
    const rare=marketRareOffer(board),stock=rare&&marketItemOffer(rare.key,board);
    const signature=JSON.stringify([board,reasons,stock,state.marketItems?.stock]);
    if(activePanel==='marketplace'&&signature===marketplaceSignature){
      const clock=el('marketplaceCountdown');
      if(clock.textContent!==countdown)clock.textContent=countdown;
      return;
    }
    marketplaceSignature=signature;
    const material=(key,amount,label,name=resourceLabels[key],insufficient=false)=>'<div class="market-material"><span>'+label+'</span>'+icon(key,48)+
      '<strong'+(insufficient?' class="market-cost-insufficient"':'')+'>'+number(amount)+'</strong><small>'+esc(name)+'</small></div>';
    const trades=offers.map(({slot,key,price,payment,reward,amount,remaining,limit},index)=>{
      const reason=reasons[index],insufficient=reason==='Not enough '+payment;
      const description='Trade '+number(price)+' '+resourceLabels[payment].toLowerCase()+' for '+number(amount)+' '+resourceLabels[reward].toLowerCase();
      const accessibleReason=insufficient?'Not enough '+resourceLabels[payment].toLowerCase():'';
      return {slot,html:'<li class="market-offer'+(remaining?'':' market-offer-sold-out')+(insufficient?' market-offer-insufficient':'')+'">'+
        '<div class="market-exchange">'+material(payment,price,'You give',resourceLabels[payment],insufficient)+icon('arrow',24)+
        material(reward,amount,'You get')+'</div>'+
        '<div class="market-offer-actions"><span class="market-offer-count">'+remaining+' of '+limit+' left</span>'+
        button(remaining?'Trade':'Sold out','tradeAtMarket',{arg:slot,value:key,className:'primary market-trade',disabled:!!reason,title:accessibleReason,aria:accessibleReason?description+'. '+accessibleReason:description})+
        (reason&&remaining&&!insufficient?'<span class="market-offer-note">'+esc(reason)+'</span>':'')+'</div></li>'};
    });
    if(stock){
      const {key,bought,reason,slot}=stock,item=marketItems[key];
      const label='Buy '+item.name+' for '+number(item.price)+' crystals';
      trades.push({slot,html:'<li class="market-offer'+(bought?' market-offer-sold-out':'')+'" data-market-rarity="rare">'+
        '<div class="market-exchange">'+material('gems',item.price,'You give')+icon('arrow',24)+
        material(item.icon,1,'You get',item.name)+'</div>'+
        '<div class="market-offer-actions"><span class="market-offer-count">'+(bought?'0':'1')+' of 1 left</span>'+
        button(bought?'Sold out':'Buy','buyMarketItem',{arg:key,value:board.day,disabled:!!reason,className:'primary market-trade',aria:label})+
        (reason&&!bought?'<span class="market-offer-note">'+esc(reason)+'</span>':'')+'</div></li>'});
    }
    const cards=trades.sort((a,b)=>a.slot-b.slot).map(offer=>offer.html).join('');
    modal('Marketplace','<div class="market-offers-heading"><h3 class="market-items-heading">Daily offers</h3>'+
      '<time class="market-countdown" id="marketplaceCountdown" datetime="'+new Date(resetAt).toISOString()+
      '" title="Time until the daily offers refresh">'+countdown+'</time></div>'+
      '<ul class="market-offers" aria-label="Daily offers">'+cards+'</ul>',[],'marketplace');
    activePanel='marketplace';
    el('dialogPanel').classList.add('marketplace-panel');
  }
  function itemCard(item,actions,note='',caption=''){
    return '<li class="market-item-card'+(item.rare?' market-item-legendary':'')+'">'+
      '<div class="market-item-icon">'+icon(item.icon,42)+'</div><div class="market-item-copy">'+
      (caption?'<small>'+esc(caption)+'</small>':'')+'<h4>'+esc(item.name)+'</h4><p>'+esc(marketItemDescription(item))+'</p></div>'+
      '<div class="market-item-actions">'+actions+'</div>'+(note?'<div class="market-item-note">'+esc(note)+'</div>':'')+'</li>';
  }
  function showItemInventory(){
    const now=Date.now(),until=attackPlanActive(now)?state.marketItems.attackUntil:0;
    const owned=Object.keys(marketItems).filter(key=>sandboxResources?!!marketItems[key].resource:state.marketItems?.stock[key]>0)
      .map(key=>({key,count:sandboxResources?null:state.marketItems.stock[key],reason:marketItemUseReason(key,now)}));
    const signature=JSON.stringify([until,owned,!!marketBuildingLevel(),sandboxResources]);
    if(activePanel==='itemInventory'&&inventorySignature===signature){
      const clock=el('marketAttackTimer');
      if(clock)clock.textContent=duration((until-now)/1000);
      return;
    }
    inventorySignature=signature;
    const cards=owned.map(({key,count,reason})=>itemCard(marketItems[key],button(key==='blueprint'?'Choose building':'Use','useMarketItem',
      {arg:key,className:'primary',disabled:!!reason,aria:'Use '+marketItems[key].name}),reason,sandboxResources?'Unlimited uses':count+' owned')).join('');
    const empty=marketBuildingLevel()?'Buy consumables in the Marketplace and use them when you need them.':'Build a Market in Survival to buy consumables.';
    modal('Inventory', (until?'<div class="market-reset">'+icon('army',30)+'<strong>Attack Plan active</strong><time id="marketAttackTimer">'+
      duration((until-now)/1000)+'</time></div>':'')+
      (cards?'<ul class="market-item-grid" aria-label="Owned consumables">'+cards+'</ul>':'<p class="dialog-copy inventory-empty">'+esc(empty)+'</p>'),
      [],'stash');
    activePanel='itemInventory';
    el('dialogPanel').classList.add('inventory-panel');
  }
  function confirmMarketPurchase(key,day){
    const board=marketplaceBoard(),offer=marketItemOffer(key,board);
    if(!offer||day!==board.day||offer.reason){showMarketplace();return;}
    const item=marketItems[key];
    modal('Buy '+item.name+'?', '<p class="dialog-copy">'+esc(marketItemDescription(item))+' It goes into your Inventory.</p>'+
      '<div class="cost-summary">'+costMarkup({gems:item.price},{large:true})+'</div>',[
      {label:'Cancel',onClick:showMarketplace},
      {label:'Buy item',primary:true,onClick:()=>{buyMarketItem(key,day);showMarketplace();}}
    ],item.icon);
  }
  function confirmMarketUse(key){
    const reason=marketItemUseReason(key);
    if(reason){toast(reason);showItemInventory();return;}
    if(key==='blueprint'){beginBlueprintPicker();return;}
    const item=marketItems[key],r=item.resource;
    const copy=r?'Fill '+resourceLabels[r].toLowerCase()+' storage from '+number(state.res[r])+' to '+number(resourceCaps()[r])+'.':
      'Troop training and loading are free and instant for 2 hours. Raid launch fees and research timers stay the same.';
    modal('Use '+item.name+'?', '<p class="dialog-copy">'+esc(copy)+'</p>',[
      {label:'Cancel',onClick:showItemInventory},
      {label:'Use item',primary:true,resourceFlightOrigin:!!r,onClick:origin=>{
        const used=useMarketItem(key,undefined,undefined,origin);
        // A Safe opens onto the village so the full trip into the HUD stays visible.
        if(!r||!used)showItemInventory();
      }}
    ],item.icon);
  }
  let blueprintPicking=false;
  function endBlueprintPicker(){
    const active=blueprintPicking;
    blueprintPicking=false;
    clearBlueprintHover();
    const hint=el('blueprintPicker');
    if(hint)hint.hidden=true;
    return active;
  }
  function beginBlueprintPicker(){
    const reason=marketItemUseReason('blueprint');
    if(reason){toast(reason);return;}
    UI.closeModal();
    if(ArchipelagoView.opened())ArchipelagoView.close();
    clearSelection();
    blueprintPicking=true;
    el('blueprintPicker').hidden=false;
    canvas.focus({preventScroll:true});
  }
  function pickBlueprintBuilding(building){
    if(!blueprintPicking)return false;
    if(!building)return true;
    const quote=blueprintUpgradeQuote(building);
    if(quote.reason){toast(quote.reason);return true;}
    const {id,l:level,type}=building, name=types[type].name;
    const next=buildingStatLevel(type,quote.nextLevel), current=buildingStatLevel(type,level),up=upgradeInfo(building);
    const details=up.next?buildingStatsTable(building,up.current,up.next):'';
    const cost='This uses 1 Building Blueprint.';
    modal('Upgrade '+name+' to level '+next+'?', '<p class="dialog-copy"><strong>Level '+current+' &rarr; '+next+
      '</strong><br>Instant upgrade with no resource cost. '+cost+'</p>'+
      (details?'<div class="building-details">'+details+'</div>':''),[
      {label:'Pick another building',onClick:beginBlueprintPicker},
      {label:'Use Blueprint',primary:true,onClick:()=>{if(useMarketItem('blueprint',id,level))toast(name+' upgraded to level '+next+'.');}}
    ],'marketBlueprint');
    el('dialogPanel').classList.add('blueprint-confirm-panel');
    return true;
  }
  function updateQuestCountdown(resetAt){
    const countdown=el('dailyQuestCountdown');
    const label=duration(Math.max(1,(resetAt-Date.now())/1000))+' left';
    if(countdown.textContent!==label)countdown.textContent=label;
  }
  let pendingArrivalRewards=null;
  const defenceNoticeStart=Date.UTC(2026,11,15,14,0),defenceNoticeEnd=Date.UTC(2026,11,15,14,30);
  const defenceNoticeDay=Date.UTC(2026,11,15);
  const defenceNoticeSeen=new Set();
  function offerDefenceEventNotice(now=Date.now()){
    if(now<defenceNoticeDay)return;
    const stage=now<defenceNoticeStart?'upcoming':now<defenceNoticeEnd?'active':'ended';
    const owned=activePanel==='defenceEventNotice'&&isModalOpen();
    const display=owned?el('defenceEventClock'):null;
    if(stage==='active'&&display?.dataset.stage==='active'){
      const left=Math.max(0,Math.ceil((defenceNoticeEnd-now)/1000));
      const text=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
      if(display.textContent!==text)display.textContent=text;
      return;
    }
    if(stage==='ended'){
      if(display?.dataset.stage==='active'||display?.dataset.stage==='upcoming'){
        display.dataset.stage='ended';display.textContent='Event ended';
        el('paneltitle').textContent='Defence event ended';
        el('defenceEventCopy').textContent='Defence builds, upgrades and defence research now take their normal time.';
        el('defenceEventTime').hidden=true;
      }
      return;
    }
    const mapBusy=ArchipelagoView.opened()&&(!el('scoutHud').hidden||!el('chartDetails').hidden);
    if(defenceNoticeSeen.has(stage)||pendingArrivalRewards||document.hidden||!villageRunning||villageLoading||
        villagePaused||editSession||selection||friendScene||mapBusy||BattleView.opened()||
        activePanel==='catalog'||(isModalOpen()&&!owned))return;
    const active=stage==='active';
    const left=Math.max(0,Math.ceil((defenceNoticeEnd-now)/1000));
    const clock=active?Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'2:00 pm';
    modal(active?'Defence event is live':'Instant defence event today',
      '<section class="defence-event-display"><div class="defence-event-art">'+icon('shield',88)+'</div>'+
      '<p id="defenceEventCopy">'+(active?'Defence builds, upgrades and defence research are instant.':'Defence builds, upgrades and defence research will be instant during the event.')+
      ' Normal costs still apply. No builder needed.</p><div class="defence-event-count"><span id="defenceEventTime">'+(active?'Time remaining':'Starts today')+
      '</span><strong id="defenceEventClock" data-stage="'+stage+'">'+clock+'</strong></div>'+
      '<p class="defence-event-window">15 December · 2:00–2:30 pm UK time</p></section>',[{label:'Got it',primary:true}],'shield');
    activePanel='defenceEventNotice';
    defenceNoticeSeen.add(stage);
  }
  function showRaidArrival(loss){
    const entries=Object.entries(loss.amounts);
    const heading=loss.count>1?'You lost '+loss.count+' raids while you were away':
      (loss.subject?esc(loss.subject)+' raided your island and won.':'An attacker raided your island and won.');
    const loot=entries.map(([type,value])=>'<li>'+icon(type,32)+'<span>'+esc(resourceLabels[type])+
      '</span><strong>−'+number(value)+'</strong></li>').join('');
    modal('You were raided while you were away',
      '<section class="raid-arrival-copy"><p>'+heading+'</p>'+
      (loot?'<h3>Resources lost</h3><ul class="raid-arrival-losses">'+loot+'</ul>':'<p>No resources lost.</p>')+'</section>',
      [{label:'Continue',primary:true}],'shield');
    activePanel='raidArrival';
    el('dialogPanel').classList.add('raid-arrival-panel');
    loss.acknowledge();
    // Replay the drop visually. The cloud snapshot already contains the loss.
    if(resourceMotionEnabled()&&counterCaps&&counterVillage===state){
      const now=performance.now();
      for(const [type,value] of entries){
        const balance=Math.max(0,state.res[type]-pendingResourceIncome(type,now));
        resourceCounters.set(type,{from:balance+value,to:balance,started:now+300,duration:1150});
        paintResource(type,counterCaps[type],now);
        el(type+'Card').animate?.([{filter:'brightness(1)'},{filter:'brightness(1.3) saturate(1.35)'},{filter:'brightness(1)'}],
          {duration:1000,delay:250,easing:'ease-out'});
      }
    }
  }
  function offerArrivalRewards(){
    if(sandboxResources)return;
    const cloud=globalThis.CloudVillage,link=cloud?.link;
    if(document.hidden||isModalOpen()||villageLoading||villagePaused||ArchipelagoView.opened()||BattleView.opened()||editSession||friendScene)return;
    if(!cloud?.verified||link?.island!=='survival'){offerDailyReward();return;}
    if(pendingArrivalRewards===link)return;
    pendingArrivalRewards=link;
    void (async()=>{
      try{
        const stillHome=()=>cloud.link===link&&!document.hidden&&!isModalOpen()&&!villageLoading&&!villagePaused&&
          !ArchipelagoView.opened()&&!BattleView.opened()&&!editSession&&!friendScene;
        let loss=null,available=false;
        try{loss=await ActivityLog.arrivalLoss(link);}catch{}
        if(!stillHome())return;
        if(loss){showRaidArrival(loss);return;}
        try{available=(await cloud.api('owner-gift')).available===true;}catch{}
        if(!stillHome())return;
        if(available)showOwnerGift();
        else offerDailyReward();
      }finally{
        if(pendingArrivalRewards===link)pendingArrivalRewards=null;
      }
    })();
  }
  function showOwnerGift(){
    const item=marketItems.blueprint;
    const requestId=crypto.randomUUID();
    modal('A gift from the owner','<div class="daily-reward-display"><div class="daily-reward-art">'+icon(item.icon,116)+'</div>'+
      '<ul class="daily-reward-prizes" aria-label="Gift"><li class="daily-reward-prize">'+icon(item.icon,42)+
      '<span><strong>1</strong><small>'+esc(item.name)+'</small></span></li></ul></div>'+
      '<p class="daily-reward-note" id="ownerGiftMessage" role="status">Adding your Building Blueprint to Inventory.</p>'+
      '<button type="button" class="ui-button" id="ownerGiftRetry" hidden>Try again</button>',[],'dailyChest');
    activePanel='ownerGift';
    el('dialogPanel').classList.add('daily-reward-panel');
    const message=el('ownerGiftMessage'),retry=el('ownerGiftRetry');
    const visible=()=>activePanel==='ownerGift'&&message.isConnected&&isModalOpen();
    async function credit(){
      retry.hidden=true;
      message.textContent='Adding your Building Blueprint to Inventory.';
      try{
        await CloudVillage.claimOwnerGift(requestId);
        if(visible())message.textContent='Your Building Blueprint is in your Inventory.';
        else {toast('Building Blueprint added to Inventory.');offerDailyReward();}
      }catch(error){
        if(visible()){
          message.textContent=error.message;
          retry.hidden=error.code==='GIFT_ALREADY_OPENED';
        }else if(error.code!=='GIFT_ALREADY_OPENED')toast(error.message);
      }
    }
    retry.onclick=()=>void credit();
    void credit();
  }
  const dailyRewardPromptMemory=new Map();
  function dailyRewardPromptKey(){
    const link=globalThis.CloudVillage?.link;
    return 'rival-raiders-daily-reward-seen:'+encodeURIComponent(link?.player?.id??'local')+':'+(link?.island??'survival');
  }
  function rememberDailyRewardPrompt(day){
    const key=dailyRewardPromptKey();
    dailyRewardPromptMemory.set(key,day);
    try{localStorage.setItem(key,String(day));}catch{}
  }
  function offerDailyReward(){
    if(sandboxResources||document.hidden||isModalOpen()||ArchipelagoView.opened()||BattleView.opened()||editSession||friendScene)return false;
    const info=dailyRewardInfo();
    if(info.claimed||info.missingGold)return false;
    const key=dailyRewardPromptKey();
    if(dailyRewardPromptMemory.get(key)===info.day)return false;
    try{if(localStorage.getItem(key)===String(info.day))return false;}catch{}
    showDailyReward(info);
    return true;
  }
  function showDailyReward(info){
    if(sandboxResources){if(activePanel==='dailyReward')closeModal();return;}
    info??=dailyRewardInfo();
    if(!info.claimed&&!info.missingGold)rememberDailyRewardPrompt(info.day);
    const {claimed,missingGold,reward,day,resetAt}=info;
    const signature=JSON.stringify(info);
    if(activePanel==='dailyReward'&&signature===dailyRewardSignature)return;
    dailyRewardSignature=signature;
    const items=Object.entries(reward).map(([key,amount])=>'<li class="daily-reward-prize prize-'+key+'">'+icon(key,48)+
      '<span><strong>'+number(amount)+'</strong><small>'+(key==='gold'?'Gold':'Gems')+'</small></span></li>').join('');
    const action=claimed?'<p class="daily-reward-claimed">'+icon('check',25)+'<strong>Claimed today</strong></p>':
      button('Claim reward','claimDailyReward',{arg:day,icon:'dailyChest',iconSize:32,className:'primary daily-reward-claim',disabled:!!missingGold});
    const next=claimed?'<p class="daily-reward-note">Next chest in <time data-countdown="'+resetAt+'">'+duration((resetAt-Date.now())/1000)+'</time></p>':
      missingGold?'<p class="daily-reward-note">Make room for '+number(missingGold)+' more gold to claim this chest.</p>':
      '<p class="daily-reward-note">A new chest arrives at local midnight.</p>';
    modal('Daily reward','<div class="daily-reward-display"><div class="daily-reward-art">'+icon('dailyChest',124)+'</div>'+
      '<ul class="daily-reward-prizes" aria-label="Chest rewards">'+items+'</ul></div>'+action+next,[],'dailyChest');
    activePanel='dailyReward';
    el('dialogPanel').classList.add('daily-reward-panel');
  }
  const rewardBoostLabels={resources:'2× resources',troopDamage:'2× troop damage',troopHealth:'2× troop health'};
  function activeRewardBoosts(){
    const now=Date.now();
    return Object.entries(rewardBoostLabels).filter(([key])=>state.rewardBoosts?.[key]>now).map(([key,label])=>
      '<li>'+esc(label)+' · '+esc(duration((state.rewardBoosts[key]-now)/1000))+' left</li>').join('');
  }
  function showRewardCode(){
    const reason=sandboxResources?'Switch to Survival to redeem codes.':!CloudVillage.verified?'Sign in to redeem a code.':'';
    const form=reason?'<p class="notice">'+esc(reason)+'</p>':
      '<form class="reward-code-form" novalidate><label for="rewardCodeInput">Reward code</label><div class="friends-field">'+
      '<input id="rewardCodeInput" type="text" required aria-describedby="rewardCodeStatus" maxlength="64" autocomplete="off" autocapitalize="characters" spellcheck="false">'+
      '<button class="ui-button primary" type="submit">Redeem</button></div>'+
      '<p id="rewardCodeStatus" class="reward-code-status" role="status"></p><div class="reward-code-items" hidden></div></form>';
    const active=reason?'':activeRewardBoosts();
    modal('Redeem code',form+(reason?'':'<div class="setting-card" id="activeRewardBoostPanel"'+(active?'':' hidden')+'><strong>Active boosts</strong><ul>'+active+'</ul></div>')+button('Back to Settings','settings'),[],'stash');
    activePanel='rewardCode';
    const entry=el('panelbody').querySelector('.reward-code-form');
    if(!entry)return;
    const input=el('rewardCodeInput'),submit=entry.querySelector('button'),status=entry.querySelector('[role="status"]');
    const items=entry.querySelector('.reward-code-items');
    const back=el('panelbody').querySelector('[data-ui-action="settings"]'),close=el('close');
    let attempt=null;
    entry.onsubmit=async event=>{
      event.preventDefault();
      if(submit.disabled)return;
      const code=input.value.normalize('NFKC').trim().replace(/[\u2010-\u2015\u2212]/g,'-').toUpperCase();
      const feedback=message=>{
        status.textContent=message;
        status.scrollIntoView?.({block:'nearest'});
      };
      items.hidden=true;
      if(!/^[A-Z0-9-]{3,32}$/.test(code)){
        feedback(code?'Enter a valid reward code using letters, numbers and hyphens.':'Enter a reward code first.');
        input.focus({preventScroll:true});
        return;
      }
      input.disabled=submit.disabled=back.disabled=close.disabled=true;
      submit.textContent='Redeeming...';feedback('Redeeming '+code+'.');
      try{
        if(attempt?.code!==code)attempt={code,id:crypto.randomUUID()};
        const rect=submit.getBoundingClientRect();
        const origin=rect.width&&rect.height?gameViewport.point(rect.left+rect.width/2,rect.top+rect.height/2):null;
        const reward=await CloudVillage.redeemRewardCode(code,attempt.id,origin);
        const remaining=(reward.endsAt-Date.now())/1000;
        feedback(reward.boost?(remaining>0?rewardBoostLabels[reward.boost]+' active for '+duration(remaining)+'.':'That boost has expired.'):'Reward added to your island.');
        const summary=el('activeRewardBoostPanel'),active=activeRewardBoosts();
        if(summary){summary.querySelector('ul').innerHTML=active;summary.hidden=!active;}
        items.innerHTML=reward.boost?'':costMarkup(reward,{reward:true});items.hidden=!!reward.boost;
        input.value='';attempt=null;
      }catch(error){
        feedback(error?.message||'Could not redeem that code. Try again.');
      }finally{
        input.disabled=submit.disabled=back.disabled=false;submit.textContent='Redeem';
        if(entry.isConnected&&activePanel==='rewardCode'){
          close.disabled=false;
          if(!villageLoading)input.focus({preventScroll:true});
        }
      }
    };
  }
  function showDailyQuests(board=ensureDailyQuests()){
    const resetAt=dailyQuestResetAt(board.day),signature=JSON.stringify([board.day,board.level,board.quests,state.pendingMilestones,!!completedStatueWorkshop('sculptor'),state.level]);
    if(activePanel==='dailyQuests'&&signature===questSignature){updateQuestCountdown(resetAt);return;}
    const completed=board.quests.filter(quest=>quest.claimed||dailyQuestReady(quest)).length;
    const cards=board.quests.map(quest=>{
      const definition=dailyQuestDefinition(quest.id),ready=dailyQuestReady(quest);
      const stones=dailyPowerStones(board,quest);
      const power=stones?'<span class="quest-power">'+powerStoneIcon(stones.element,stones.tier)+'<strong>'+stones.amount+' '+statueElements[stones.element].name+' '+statueTiers[stones.tier].stone.toLowerCase()+(stones.amount===1?'':'s')+'</strong></span>':'';
      const cardClass=quest.claimed?'is-claimed':ready?'is-ready':'';
      const status=quest.claimed?'<span class="goal-complete">Claimed</span>':ready?
        button('Claim reward','claimDailyQuest',{arg:board.day+':'+quest.id,className:'gold'}):'<span class="goal-status">In progress</span>';
      const steps=quest.steps.map(step=>{
        const label=questMetrics.get(step.metric).label;
        return '<div class="goal-step"><div class="goal-progress"><span class="goal-step-label">'+esc(label)+'</span>'+
          '<span class="goal-step-count">'+number(step.progress)+' / '+number(step.target)+'</span></div>'+
          '<div class="goal-track" role="progressbar" aria-label="'+esc(label)+'" aria-valuenow="'+step.progress+
          '" aria-valuemin="0" aria-valuemax="'+step.target+'"><i style="width:'+(step.progress/step.target*100)+'%"></i></div></div>';
      }).join('');
      return '<article class="goal-card '+cardClass+'"><div class="goal-medallion">'+icon(quest.claimed?'check':definition.icon,44)+'</div>'+
        '<div class="goal-main"><h3>'+esc(definition.title)+'</h3><div class="goal-steps">'+steps+'</div>'+
        '<div class="goal-bottom">'+(power?'<div class="quest-rewards">'+costMarkup(dailyQuestReward(quest,board.level),{reward:true})+power+'</div>':costMarkup(dailyQuestReward(quest,board.level),{reward:true}))+status+'</div></div></article>';
    });
    const summary='<div class="daily-quest-summary"><strong>'+completed+' of '+DAILY_QUEST_COUNT+' complete</strong>'+
      '<span class="daily-quest-reset">'+icon('clock',23)+'<span>Resets at midnight</span><time id="dailyQuestCountdown" datetime="'+
      new Date(resetAt).toISOString()+'"></time></span></div>';
    const previous=state.pendingMilestones.length?'<div class="daily-quest-summary previous-quest-rewards"><strong>Previous quest rewards</strong>'+
      costMarkup(pendingQuestRewards(),{reward:true})+button('Claim reward','claimPreviousQuests',{className:'gold'})+'</div>':'';
    modal('Daily Quests',summary+'<div class="goal-list">'+cards.join('')+'</div>'+previous,[],'flag','utility');
    activePanel='dailyQuests';
    questSignature=signature;
    el('dialogPanel').classList.add('daily-quests-panel');
    updateQuestCountdown(resetAt);
  }
  let noticeVillage=null,noticeDay=null,noticedQuests=new Set(),questNoticeTimeout=0;
  function dismissQuestNotice(){
    clearTimeout(questNoticeTimeout);
    const notice=el('questNotice');
    setSurfaceVisible(notice,false,[[notice,motion.questNotice]]);
    el('questNoticeStatus').textContent='';
  }
  function bindQuestNoticeSwipe(){
    const notice=el('questNotice');
    let start=null;
    notice.addEventListener('pointerdown',event=>{
      if(event.pointerType!=='touch'||!event.isPrimary||notice.hidden)return;
      start={id:event.pointerId,point:gameViewport.point(event.clientX,event.clientY)};
      notice.setPointerCapture?.(event.pointerId);
    });
    notice.addEventListener('pointerup',event=>{
      if(start?.id!==event.pointerId)return;
      const [x,y]=gameViewport.point(event.clientX,event.clientY);
      const up=start.point[1]-y,across=Math.abs(start.point[0]-x);
      start=null;
      if(up>=30&&up>across*1.25&&!notice.hidden)dismissQuestNotice();
    });
    const reset=event=>{if(start?.id===event.pointerId)start=null;};
    notice.addEventListener('pointercancel',reset);
    notice.addEventListener('lostpointercapture',reset);
  }
  function updateQuestNotice(board){
    const notice=el('questNotice');
    if(noticeVillage!==state||noticeDay!==board.day){
      noticeVillage=state;noticeDay=board.day;
      noticedQuests=new Set(board.quests.filter(q=>q.claimed||dailyQuestReady(q)).map(q=>q.id));
      clearTimeout(questNoticeTimeout);
      el('questNoticeStatus').textContent='';
      setSurfaceVisible(notice,false);
      return;
    }
    const completed=board.quests.filter(q=>dailyQuestReady(q)&&!noticedQuests.has(q.id));
    if(!completed.length)return;
    for(const quest of completed)noticedQuests.add(quest.id);
    const title=completed.length===1?'Quest complete':completed.length+' quests complete';
    const detail=completed.length===1?dailyQuestDefinition(completed[0].id).title+' · Reward ready':'Rewards ready in Daily Quests';
    el('questNoticeTitle').textContent=title;
    el('questNoticeDetail').textContent=detail;
    el('questNoticeStatus').textContent=title+'. '+detail;
    setSurfaceVisible(notice,true,[[notice,motion.questNotice]]);
    clearTimeout(questNoticeTimeout);
    questNoticeTimeout=setTimeout(dismissQuestNotice,4000);
  }
  function nextBuilderMessage(total){
    const level=total*5+1;
    return level<=MAX_BUILDING_LEVEL?'Next builder at Headquarters level '+headquartersTier(level)+'.':'All builder slots unlocked.';
  }
  function showPopulation(){
    const residents=villagePopulation(),builders=builderInfo().total;
    const jobs=populationJobs(),signature=JSON.stringify([residents,builders,jobs.map(b=>b.type)]);
    if(activePanel==='population'&&populationSignature===signature)return;
    const roles={woodworker:'Woodworkers',farmer:'Farmers',miner:'Miners',trader:'Traders'};
    const jobCounts={};
    for(const workplace of jobs){
      const role=villageJobRoles[workplace.type];
      jobCounts[role]=(jobCounts[role]||0)+1;
    }
    const row=(symbol,label,amount)=>'<div class="storage-line"><span>'+icon(symbol,22)+label+'</span><strong>'+amount+'</strong></div>';
    const workers=Object.entries(jobCounts).map(([role,count])=>roles[role]+' '+count).join(' · ');
    modal('Population','<div class="population-board"><div class="army-hero">'+icon('home',64)+
      '<div><h3>Village residents</h3><div class="army-count">'+number(residents)+'</div></div></div>'+
      '<section class="setting-card population-card" aria-label="Village jobs">'+row('collect','Assigned workers',jobs.length)+
      (workers?'<p class="notice">'+workers+'</p>':'')+
      row('build','Builder slots',builders)+'<p class="notice">'+nextBuilderMessage(builders)+'</p></section>'+
      button('View economy buildings','catalog',{arg:'economy',icon:'build',className:'primary full'})+'</div>',[],'home');
    activePanel='population';populationSignature=signature;
  }
  function showBuilders(){
    const info=builderInfo(),now=Date.now();
    const jobs=activeBuildingJobs(now).map(b=>'<div class="section-heading"><h3>'+esc(constructionJobName(b,b.id))+'</h3><small>Level '+b.l+'</small></div>'+jobMarkup(b));
    if(state.gunboat?.buildEndsAt>now)jobs.push('<div class="section-heading"><h3>Gunboat refit</h3></div><div class="job-card">'+landingCraftProgress(state.gunboat)+jobFinishMarkup(state.gunboat)+'</div>');
    for(const craft of state.landingCraft){
      if(craft.buildEndsAt>now)jobs.push('<div class="section-heading"><h3>Landing craft</h3><small>Berth '+craft.berth+'</small></div><div class="job-card">'+landingCraftProgress(craft)+jobFinishMarkup(craft)+'</div>');
    }
    modal('Builders','<div class="army-hero">'+icon('build',72)+'<div><h3>Ready to build</h3><div class="army-count">'+info.free+' <small>/ '+info.total+' available</small></div><p>'+nextBuilderMessage(info.total)+'</p></div></div>'+(jobs.length?'<div class="section-heading"><h3>Work in progress</h3></div>'+jobs.join(''):'<p class="notice">Your builders are ready for a new project.</p>')+button('Choose your next building','catalog',{icon:'build',className:'primary full large'}));
    activePanel='builders';
  }
  function landingCraftProgress(craft){
    const remaining=Math.max(0,craft.buildEndsAt-Date.now()),total=craft.jobDuration||landingCraftSeconds*1000;
    const progress=Math.max(0,1-remaining/total)*100;
    const label=craft.upgradeTo?'Upgrading to level '+craft.upgradeTo:'Under construction';
    return '<div class="job-head"><span>'+label+'</span><span data-countdown="'+craft.buildEndsAt+'">'+duration(remaining/1000)+'</span></div>'+
      '<div class="job-track"><i data-job-progress="'+craft.buildEndsAt+'" data-job-duration="'+total+'" style="width:'+progress+'%"></i></div>';
  }
  function troopImage(type,className,usePortrait=false){
    const {character,artwork}=landingTroops[type];
    const image=troopArtwork[artwork]?.[usePortrait?'icons':'previews'];
    if(image)return '<img class="'+className+(usePortrait?' troop-character-art':'')+'" src="'+image+'" alt="" decoding="async">';
    if(usePortrait&&character)return '<img class="'+className+' troop-character-art" src="'+raiderPortraitArt[character]+'" alt="" decoding="async">';
    const model=landingTroopSprite(type,0,usePortrait?6:12);
    model.url ||= model.cv.toDataURL('image/png');
    return '<img class="'+className+'" src="'+model.url+'" alt="">';
  }
  function gunboatAbilityIcon(type){
    const image=gunboatArtwork[type];
    return image?'<img class="gunboat-ability-art" src="'+image+'" alt="" draggable="false">':icon(gunboatAbilities[type].icon,56);
  }
  function gunboatAbilityEffect(type,value){
    if(type==='artillery'||type==='barrage')return number(value)+
      (type==='barrage'?' damage per rocket to troops':' damage to troops');
    if(type==='critters')return number(value)+' critters';
    if(type==='medkit')return number(value*gunboatMedkitPulses)+' healing per troop';
    return number(value)+' s';
  }
  function gunboatAbilityDetails(type,value,next){
    const {cost,reuse,radius,unitRadius,shots,spread}=gunboatAbilities[type];
    const row=(label,stat)=>'<div class="gunboat-effect"><span>'+label+'</span><strong>'+stat+'</strong></div>';
    const damage=amount=>number(Math.round(amount*gunboatBuildingDamageScale));
    const improvement=next?' <small class="stat-gain">→ '+damage(next)+'</small>':'';
    return row('Energy cost',cost+' · +'+reuse+' per use')+
      (unitRadius?row(shots?'Building damage per rocket':'Building damage',damage(value)+improvement)+
        row('Blast radius',radius+' tiles · '+unitRadius+' vs. troops'):'')+
      (shots?row('Volley',shots+' rockets · '+spread+' tile spread'):'')+
      (radius&&!unitRadius?row('Effect radius',radius+' tiles'):'')+
      (type==='medkit'?row('Duration',gunboatMedkitPulses*gunboatMedkitPulseSeconds+' s'):'')+
      (type==='critters'?row('Per Critter',gunboatCritterStats.health+' health · '+gunboatCritterStats.damage+' damage / sec'):'');
  }
  function researchProgress(job,milliseconds,name=''){
    return '<div class="job-card"><div class="job-head"><b>'+esc(name?name+' · Level '+job.level:'Researching level '+job.level)+'</b>'+
      '<span data-countdown="'+job.endsAt+'">'+duration((job.endsAt-Date.now())/1000)+'</span></div>'+
      '<div class="job-track"><i data-job-progress="'+job.endsAt+'" data-job-duration="'+milliseconds+'"></i></div></div>';
  }
  const barracksCategories={
    troops:{label:'Troops',items:Object.keys(landingTroops),catalog:landingTroops,quote:troopResearchInfo,
      open:'barracksTroop',upgrade:'researchTroop'},
    abilities:{label:'Gunboat abilities',items:Object.keys(gunboatAbilities),catalog:gunboatAbilities,quote:gunboatResearchInfo,
      open:'barracksAbility',upgrade:'researchGunboatAbility'},
    defenses:{label:'Defenses',items:barracksDefenseTypes,catalog:types,quote:defenseResearchInfo,
      open:'barracksDefense',upgrade:'researchDefense'}
  };
  function eligibleBarracksTab(){
    return Object.entries(barracksCategories).find(([,category])=>category.items.some(type=>{
      const quote=category.quote(type);
      return quote?.next&&!quote.next.maxed&&quote.allowed&&afford(quote.cost);
    }))?.[0]||null;
  }
  function barracksJobTab(job){return job.kind==='ability'?'abilities':job.kind==='defense'?'defenses':'troops';}
  function barracksArtwork(tab,type,level,card=false){
    if(tab==='troops')return troopImage(type,card?'troop-choice-portrait':'troop-detail-art',card);
    if(tab==='abilities')return gunboatAbilityIcon(type);
    return modelImage(type,level,types[type].name,card);
  }
  function barracksResearchItem({kind,type,level}){
    if(kind==='ability')return {name:gunboatAbilities[type].name,image:gunboatArtwork[type]};
    if(kind==='defense')return {name:types[type].name,image:suppliedBuildingArtwork(type,level)};
    const troop=landingTroops[type];
    return {name:troop.name,image:troopArtwork[troop.artwork]?.icons};
  }
  function fitBarracks(){
    const panel=el('dialogPanel');
    if(!panel.classList.contains('barracks-panel')||!panel.offsetHeight)return;
    const overlay=el('overlay'),style=getComputedStyle(overlay);
    const room=overlay.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom);
    panel.style.setProperty('--barracks-fit','1');
    const natural=panel.offsetHeight;
    if(room>0&&natural>room)panel.style.setProperty('--barracks-fit',String((room-2)/natural));
  }
  let barracksResize;
  function finishBarracks(detail=false){
    const panel=el('dialogPanel');
    panel.classList.add('barracks-panel');
    if(detail)panel.classList.add('barracks-detail-panel');
    reserveResourceSpace();
    if(!barracksResize){
      barracksResize=new ResizeObserver(fitBarracks);
      barracksResize.observe(el('overlay'));
    }
    fitBarracks();
  }
  function showBarracks(tab='troops'){
    if(!barracksResearchLevel()){toast('Build a Barracks to start research');return;}
    const category=barracksCategories[tab];
    const items=category.items.map(type=>[type,category.quote(type)]);
    const job=barracksResearchJob();
    const signature=JSON.stringify([tab,items,job]);
    if(activePanel==='barracks'&&signature===barracksSignature)return;
    barracksTab=tab;barracksSignature=signature;
    const tabs='<nav class="barracks-tabs" aria-label="Barracks categories">'+Object.entries(barracksCategories).map(([key,{label}])=>
      button(label,'barracks',{arg:key,pressed:tab===key,className:tab===key?'primary':''})).join('')+'</nav>';
    const cards=items.map(([type,info])=>{
      const item=category.catalog[type],name=item.name,working=info.pending?.type===type;
      const price=info.allowed||info.reason.startsWith('Not enough')?costMarkup(info.cost):'';
      const status=working?'Researching level '+info.pending.level:info.locked?'HQ '+(item.unlock??item.hq)+' required':
        info.allowed?'':info.reason.replace('Requires Headquarters level ','Requires HQ ').replace('Requires Barracks level ','Requires Barracks ');
      const card='<span class="barracks-card-art">'+barracksArtwork(tab,type,info.level,true)+'</span>'+
        '<span class="barracks-card-copy"><strong>'+esc(name)+'</strong>'+
        (info.locked?'':'<small>Level '+info.level+'</small>')+
        (status?'<small class="barracks-card-status">'+esc(status)+'</small>':'')+price+'</span>';
      return '<li class="barracks-card'+(info.locked?' is-locked':info.allowed?' is-ready':'')+'">'+
        button(card,category.open,{arg:type,value:'upgrade',className:'barracks-card-main',aria:name+' upgrade details'+(status?', '+status:'')})+
        button('',category.open,{arg:type,value:'info',className:'barracks-card-info',icon:'info',iconSize:24,aria:'About '+name})+'</li>';
    }).join('');
    const progress=job?researchProgress(job,barracksResearchDuration(job),barracksResearchItem(job).name):'';
    modal('Barracks',tabs+progress+'<ul class="barracks-grid" aria-label="'+category.label+'">'+cards+'</ul>');
    activePanel='barracks';
    finishBarracks();
  }
  function showBarracksDetail(tab,type,view){
    const category=barracksCategories[tab],info=category.quote(type);
    if(!info||!barracksResearchLevel())return;
    const {level,next,pending,locked}=info,item=category.catalog[type];
    const preview=view==='upgrade',hasNext=next&&!next.maxed&&!locked;
    const signature=JSON.stringify([tab,type,view,info,sandboxResources]);
    if(activePanel==='barracksDetail'&&signature===barracksDetailSignature)return;
    barracksDetail={tab,type,view};barracksDetailSignature=signature;
    const nav='<nav class="barracks-detail-nav" aria-label="'+esc(item.name)+' views">'+
      button('Barracks','barracks',{arg:tab,icon:'arrow',className:'troop-detail-back',aria:'Back to Barracks'})+
      '<div>'+['info','upgrade'].map(key=>button(key==='info'?'Information':'Upgrade',category.open,
        {arg:type,value:key,pressed:view===key,className:view===key?'primary':''})).join('')+'</div></nav>';
    let stats;
    if(tab==='troops'){
      stats=troopStatTable(type,level,preview&&hasNext?level+1:null);
    }else if(tab==='abilities'){
      stats='<div class="gunboat-effect"><span>Effect</span><strong>'+gunboatAbilityEffect(type,info.current.value)+
        (preview&&hasNext?' <small class="stat-gain">→ '+gunboatAbilityEffect(type,next.value)+'</small>':'')+'</strong></div>'+
        gunboatAbilityDetails(type,info.current.value,preview&&hasNext?next.value:null);
    }else{
      const model={type,l:level};
      stats=buildingStatsTable(model,buildingStats(model),preview&&hasNext?buildingStats({...model,l:level+1}):undefined);
    }
    const busy=pending?.type===type;
    const action=busy?researchProgress(pending,barracksResearchDuration(pending)):
      preview&&hasNext?'<div class="barracks-upgrade-controls"><div class="work-price">'+costMarkup(info.cost)+
        '<span>'+icon('clock',18)+esc(duration(info.seconds))+'</span>'+
        (next.xp?'<span>'+icon('star',18)+'+'+number(next.xp)+' XP</span>':'')+'</div>'+
        button('Upgrade',category.upgrade,{arg:type,value:level,icon:'spotUpgrade',className:'primary',disabled:!info.allowed})+'</div>':'';
    const reason=!busy&&(preview||locked)&&info.reason?'<p class="requirement-note">'+esc(info.reason)+'</p>':'';
    const description=tab==='defenses'?'An upgrade applies to every '+item.name.toLowerCase()+', including new placements.':item.description;
    const title=preview?'Upgrade '+item.name+(hasNext?' to Level '+(level+1):''):item.name;
    const artLevel=type==='wall'&&preview&&hasNext?level+1:level;
    modal(title,nav+'<div class="barracks-detail-layout"><div class="barracks-detail-art">'+barracksArtwork(tab,type,artLevel)+
      '<strong>Level '+artLevel+(locked?' preview':'')+'</strong></div><div class="barracks-detail-stats">'+stats+
      (!preview?'<p>'+esc(description)+'</p>':'')+'</div></div>'+reason+action);
    activePanel='barracksDetail';
    finishBarracks(true);
  }
  function showGunboatAbility(type){
    const info=gunboatResearchInfo(type);
    if(!info)return;
    const ability=gunboatAbilities[type],signature=JSON.stringify([type,info,barracksResearchLevel()]);
    if(activePanel==='gunboatAbility'&&signature===gunboatAbilitySignature)return;
    activeGunboatAbility=type;
    gunboatAbilitySignature=signature;
    const {level,current,next,pending,locked}=info;
    const effect=gunboatAbilityEffect(type,current.value),nextEffect=next?gunboatAbilityEffect(type,next.value):'';
    const rows=Array.from({length:gunboatAbilityCap(type,MAX_BUILDING_LEVEL)},(_,index)=>{
      const rank=index+1,tier=gunboatAbilityTier(type,rank);
      return '<tr'+(!locked&&rank===level?' aria-current="true"':'')+'><th scope="row">'+rank+'</th><td>'+
        gunboatAbilityEffect(type,tier.value)+'</td><td>'+tier.hq+'</td></tr>';
    }).join('');
    const research=pending?.type===type?researchProgress(pending,barracksResearchDuration(pending)):
      next&&!locked?'<div class="gunboat-research-action">'+
        button('Research at Barracks','barracksAbility',{arg:type,className:'primary',disabled:!barracksResearchLevel()})+'</div>':'';
    const reason=info.reason&&pending?.type!==type&&(locked||!barracksResearchLevel())?'<p class="notice">'+esc(info.reason)+'</p>':'';
    const back=button('Back to Gunboat','craftInfo',{arg:'gunboat',value:'abilities',className:'gunboat-back'});
    modal(ability.name,back+
      '<div class="gunboat-detail"><div class="gunboat-detail-art">'+gunboatAbilityIcon(type)+'</div>'+
      '<div><p class="dialog-copy">'+esc(ability.description)+'</p><div class="gunboat-effect"><span>'+
      (locked?'Level 1 preview':'Level '+level)+'</span><strong>'+effect+'</strong></div>'+
      (next&&!locked?'<div class="gunboat-effect"><span>Level '+(level+1)+'</span><strong>'+nextEffect+'</strong></div>':'')+
      gunboatAbilityDetails(type,current.value,null)+'</div></div>'+
      research+reason+'<details class="gunboat-level-table"><summary>All levels</summary>'+
      '<table><thead><tr><th scope="col">Level</th><th scope="col">Effect</th><th scope="col">HQ</th></tr></thead><tbody>'+
      rows+'</tbody></table></details>',[],'harbour');
    el('dialogPanel').classList.add('building-panel');
    activePanel='gunboatAbility';
  }
  function showLandingCraftInfo(berth,expandAbilities=false){
    const craft=vesselAt(berth);
    if(!craft)return;
    const gunboat=berth==='gunboat',name=gunboat?'Gunboat':'Landing Craft';
    const level=gunboat?craft.l:landingCraftLevel(craft),modelLevel=gunboat?currentGunboatTier():level;
    const hq=headquartersProgress(),signature=JSON.stringify([berth,craft,modelLevel,gunboat?hq:0]);
    if(activePanel==='craftInfo'&&signature===craftInfoSignature&&!expandAbilities)return;
    const abilitiesOpen=expandAbilities||(activePanel==='craftInfo'&&!!el('vesselAbilityMenu')?.open);
    selectedBerth=berth;
    craftInfoSignature=signature;
    const squad=craft.squad,troop=landingTroops[squad?.type];
    const capacity=landingDeckCapacity(level),used=troop?squad.count*troop.space:0;
    const statLabel=gunboat?'Starting energy':'Troop capacity';
    const amount=gunboat?number(gunboatEnergy(level)):number(used)+' / '+number(capacity);
    const description=gunboat?
      'The Gunboat supports your troops with artillery, battlefield supplies, and flares that direct movement. Upgrade your Headquarters to unlock more abilities and refit the Gunboat to start raids with more energy. Each enemy building you destroy adds 3 energy.':
      'Each Landing Craft ferries one squad to the beach during a raid. Upgrade the craft to add deck space and carry more troops.';
    let abilities='';
    if(gunboat){
      const levels=readyGunboatAbilityLevels(craft,hq);
      const cards=Object.entries(gunboatAbilities).map(([type,ability])=>{
        const locked=ability.hq>hq,level=levels[type]??1;
        const status=locked?'Unlocks at HQ '+ability.hq:craft.abilityResearch?.type===type?'Researching level '+(level+1):'Level '+level;
        return button(gunboatAbilityIcon(type)+'<span><strong>'+esc(ability.name)+'</strong><small>'+
          (locked?icon('lock',14):'')+status+'</small></span>',
          'gunboatAbility',{arg:type,className:'gunboat-ability-button'+(locked?' locked':''),aria:ability.name+', '+status});
      }).join('');
      abilities='<details id="vesselAbilityMenu" class="vessel-ability-menu"'+(abilitiesOpen?' open':'')+'>'+
        '<summary>Gunboat abilities</summary><div class="gunboat-ability-grid">'+cards+'</div></details>';
    }
    modal(gunboat?name:name+' · Berth '+berth,'<div class="building-overview">'+
      '<div class="building-stage"><div class="building-preview-label">Level '+level+'</div>'+
      modelImage(gunboat?'harbourBoat':'landingCraft',modelLevel,name)+'</div><div class="building-details">'+
      '<table class="building-stats"><caption class="visually-hidden">'+name+' stats</caption><tbody><tr><th scope="row">'+
      icon(gunboat?'raidEnergy':'army',23)+statLabel+'</th><td>'+amount+'</td></tr></tbody></table>'+
      (gunboat?'':'<p class="vessel-squad">'+esc(troop?squad.count+' × '+troop.name:'Empty deck')+'</p>')+
      (craft.buildEndsAt?'<div class="job-card">'+landingCraftProgress(craft)+'</div>':'')+
      '</div></div><p class="building-description">'+description+'</p>'+abilities,[],gunboat?'harbour':'info');
    activePanel='craftInfo';
    el('dialogPanel').classList.add('building-panel','vessel-info-panel');
    if(expandAbilities)requestAnimationFrame(()=>el('vesselAbilityMenu')?.querySelector('summary')?.focus({preventScroll:true}));
  }
  function showLandingCraftUpgrade(berth){
    const craft=vesselAt(berth),gunboat=berth==='gunboat';
    const name=gunboat?'Gunboat':'Landing Craft',model=gunboat?'harbourBoat':'landingCraft';
    const capacityAt=gunboat?gunboatEnergy:landingDeckCapacity;
    if(!craft)return;
    if(activePanel==='craftUpgrade'&&selectedBerth===berth&&craftUpgradeInProgress&&!craft.buildEndsAt)
      return showLandingCraftInfo(berth);
    const info=landingCraftUpgradeInfo(craft,gunboat);
    const previewLevel=craft.buildEndsAt?info.level:info.nextLevel;
    const modelLevel=gunboat?gunboatModelTier(previewLevel):previewLevel;
    const signature=JSON.stringify([berth,info,headquartersProgress(),craft.buildEndsAt]);
    if(activePanel==='craftUpgrade'&&signature===craftUpgradeSignature)return;
    selectedBerth=berth;
    craftUpgradeSignature=signature;
    craftUpgradeInProgress=!!craft.buildEndsAt;
    if(craft.buildEndsAt){
      modal(gunboat?'Gunboat refit':'Landing Craft · Berth '+berth,'<div class="craft-construction">'+modelImage(model,modelLevel,name)+
        '<div class="job-card">'+landingCraftProgress(craft)+jobFinishMarkup(craft)+'</div></div>',[],'harbour');
      activePanel='craftUpgrade';
      el('dialogPanel').classList.add('building-panel');
      return;
    }
    const troopGains=gunboat?'':Object.entries(landingTroops).flatMap(([type,troop])=>{
      const gain=landingSquadCapacity(type,info.nextLevel)-landingSquadCapacity(type,info.level);
      if(!gain||troop.unlock>Math.max(headquartersProgress(),info.nextLevel))return [];
      return ['<li>'+troopImage(type,'unlock-troop',true)+'<strong>'+esc(troop.name)+'</strong><small>+'+gain+' per craft</small></li>'];
    }).join('');
    const header=info.maxed?name+' · Max level':'Upgrade '+name+' to Level '+info.nextLevel;
    const capacity=capacityAt(info.level),next=capacityAt(info.nextLevel);
    modal(header,'<div class="craft-upgrade-layout"><div class="craft-construction">'+modelImage(model,modelLevel,name+' level '+previewLevel)+
      '<p class="dialog-copy">'+(gunboat?'':'Berth '+berth+' · ')+'Level '+previewLevel+'</p></div><div>'+
      '<table class="building-stats"><caption class="visually-hidden">'+name+' upgrade stats</caption><tbody><tr><th scope="row">'+icon(gunboat?'raidEnergy':'army',23)+
      (gunboat?'Starting energy':'Troop capacity')+'</th><td>'+capacity+(info.maxed?'':' → '+next)+'</td>'+
      (info.maxed?'':'<td><span class="stat-gain">+'+(next-capacity)+'</span></td>')+'</tr>'+
      (info.xp?'<tr><th scope="row" colspan="2">Experience points</th><td><span class="stat-gain">+'+info.xp+'</span></td></tr>':'')+
      '</tbody></table>'+
      (troopGains?'<section class="hq-unlocks"><h3>Carries more</h3><ul class="hq-unlock-grid">'+troopGains+'</ul></section>':'')+
      '</div></div>'+
      (info.maxed?'':workChoices(info,'Upgrade','upgradeCraft','instantCraftUpgrade',berth,info.level,'upgrade')),[],'harbour');
    activePanel='craftUpgrade';
    el('dialogPanel').classList.add('building-panel','vessel-upgrade-panel');
  }
  function troopChoiceCard(type,count,status){
    return '<span class="troop-choice-art">'+troopImage(type,'troop-choice-portrait',true)+
      (count?'<span class="troop-choice-count">× '+count+'</span>':'')+'</span>'+
      '<span class="troop-choice-copy"><strong>'+esc(landingTroops[type].name)+'</strong>'+
      '<span class="troop-choice-status">'+status+'</span></span>';
  }
  function showLandingCraft(berth){
    const craft=landingCraftAt(berth);
    if(!craft)return;
    if(craft.buildEndsAt)return showLandingCraftInfo(berth);
    const level=landingCraftLevel(craft),current=craft.squad;
    const signature=JSON.stringify([berth,level,current,state.res.gold,constructionHeadquarters(),sandboxResources,!!editSession,craft.buildEndsAt]);
    if(activePanel==='craft'&&signature===craftPanelSignature)return;
    selectedBerth=berth;craftPanelSignature=signature;

    const roster=Object.entries(landingTroops).map(([type,troop])=>{
      const count=landingSquadCapacity(type,level),quote=landingSquadQuote(craft,type,count);
      const sameType=current?.type===type,full=sameType&&current.count===count;
      const description=full?'Already loaded':quote.reason;
      const label=sameType?'Fill craft':current?'Change troops':'Load squad';
      const price=quote.refund?'+'+number(quote.refund)+' gold back':'Free';
      const status=quote.allowed?'<span>'+label+'</span><span>'+price+'</span>':esc(description);
      const card=troopChoiceCard(type,count,status);
      const aria=troop.name+' · '+(quote.allowed?label+' with '+count+' · '+price:description);
      return '<li class="troop-choice'+(quote.allowed?'':' is-unavailable')+(sameType?' is-loaded':'')+'">'+
        button(card,'loadSquad',{arg:type,value:count,className:'troop-choice-load',disabled:!quote.allowed,aria})+
        button('','troopInfo',{arg:type,className:'troop-choice-info',icon:'info',iconSize:26,aria:'About '+troop.name})+'</li>';
    }).join('');
    modal('Choose Troops','<ul class="troop-options" aria-label="Troop types">'+roster+'</ul>');
    activePanel='craft';
    el('dialogPanel').classList.add('troop-panel');
  }
  function troopStatTable(type,level,previewLevel=null,showBaseGain=false){
    const troop=landingTroops[type],stats=landingTroopStats(type,level);
    const nextStats=previewLevel?landingTroopStats(type,previewLevel):null;
    const statValue=key=>{
      const value=stats[key],base=troop[key]??0,preview=nextStats?.[key];
      if(preview!==undefined&&preview!==value)return number(value)+' <small class="stat-gain">→ '+number(preview)+'</small>';
      if(showBaseGain&&value>base)return number(base)+' <small class="stat-gain">+'+number(value-base)+'</small>';
      return number(value);
    };
    const statsRows=[
      ['Health','health',statValue('health')],
      ['Unit size','army',troop.space+(troop.space===1?' space':' spaces')],
      ['Movement speed','move',troop.pace],
      [troop.healing?'Heal range':'Range','raidFlare',troop.reach],
      troop.healing?['Healing / sec','raidMedkit',statValue('healing')]:['Damage / sec','raidArtillery',statValue('damage')],
      ...(troop.healOnHit?[['Health restored per hit','raidMedkit',statValue('healOnHit')]]:[])
    ].map(([label,symbol,value])=>'<tr><th scope="row">'+icon(symbol,22)+esc(label)+'</th><td>'+value+'</td></tr>').join('');
    return '<table class="building-stats"><caption class="visually-hidden">Level '+level+' '+esc(troop.name)+' stats</caption>'+
      '<tbody>'+statsRows+'</tbody></table>';
  }
  function showTroopInfo(type){
    if(!Object.hasOwn(landingTroops,type))return;
    const troop=landingTroops[type],{level,locked}=troopResearchInfo(type);
    const back=button('Back to troops','troopPicker',{arg:type,className:'troop-detail-back',icon:'arrow',iconSize:20});
    modal(troop.name,back+'<div class="troop-detail"><div class="troop-detail-portrait">'+troopImage(type,'troop-detail-art')+
      '<strong class="troop-detail-level">Level '+level+(locked?' preview':'')+'</strong></div><div class="troop-detail-copy">'+
      troopStatTable(type,level,null,true)+'<div class="troop-detail-role"><h3>'+esc(troop.role)+'</h3>'+
      '<p>'+esc(troop.description)+'</p></div></div></div>');
    activePanel='troopInfo';
    el('dialogPanel').classList.add('troop-panel','troop-detail-panel');
  }
  function storageHint(text,model){
    return '<div class="storage-hint">'+(model?'<span aria-hidden="true">'+modelImage(model)+'</span>':'')+'<p>'+esc(text)+'</p></div>';
  }
  function showResources(key){
    if(!resourceUnlocked(key))return;
    const boost=earnedResourceFactor(),amount=state.res[key],cap=resourceCaps()[key],rate=resourceRates()[key]*boost;
    const headquartersCapacity=sandboxResources?undefined:headquartersStorage(headquartersProgress())[key];
    const label=resourceLabels[key],unlimited=!Number.isFinite(cap);
    const producers=state.buildings.filter(b=>!b.stored&&types[b.type].yield===key&&producerUnlocked(b.type));
    const sources=producers.filter(b=>!b.buildEndsAt),market=key==='stone'&&marketBuildingLevel()>0;
    const vault=raidableResources.includes(key)?activeVault():null;
    const exposure=vault&&!sandboxResources?homeRaidExposure(key,vault):null;
    const signature=JSON.stringify([key,amount,cap,headquartersCapacity,rate,boost,producers.length,sources.map(b=>[b.type,b.l,b.storedYield]),market,sandboxResources,
      exposure?.fullReserve,exposure?.coverage,exposure?.protected,exposure?.atRisk]);
    if(activePanel==='resources'&&signature===storageSignature)return;
    activeResource=key;storageSignature=signature;
    const balance=number(amount),capacity=balance+' / '+number(cap);
    let html='<div class="resource-sheet" data-store="'+key+'"><section class="storage-card"><div class="storage-tally">'+
      '<span class="storage-art">'+icon(key,112)+'</span><div class="storage-readout"><h3>'+label+(boost>1?'<span class="storage-boost" aria-label="Double resources active">2&times;</span>':'')+'</h3><strong class="storage-balance">'+balance+'</strong>'+
      (unlimited?'<span class="storage-unlimited"><b aria-hidden="true">∞</b> Unlimited storage</span>':'')+'</div></div>';
    if(!unlimited){
      const fill=Math.min(100,amount/cap*100);
      html+='<div class="storage-details"><div class="storage-line"><span>Storage</span><strong>'+capacity+'</strong></div>'+
        '<div class="storage-meter" role="meter" aria-label="'+label+' storage" aria-valuemin="0" aria-valuemax="'+cap+
        '" aria-valuenow="'+Math.min(cap,amount)+'" aria-valuetext="'+balance+' of '+number(cap)+'" style="--storage-fill:'+fill+'%"><i></i></div>'+
        (headquartersCapacity===undefined?'':'<div class="storage-capacity-sources"><div class="storage-line"><span>Headquarters</span><strong>'+
          number(headquartersCapacity)+'</strong></div>'+(cap>headquartersCapacity?'<div class="storage-line"><span>Storage buildings</span><strong>'+
          number(cap-headquartersCapacity)+'</strong></div>':'')+'</div>')+
        '<div class="storage-line storage-production"><span>'+icon('clock',25)+'Production</span><strong>'+number(rate)+' / hr</strong></div>'+
        (exposure?'<div class="vault-storage-summary" aria-label="Vault protection"><div class="storage-line"><span>'+icon('shield',25)+
          'Protected by Vault</span><strong>'+number(exposure.protected)+'</strong></div><div class="storage-line"><span>At risk if defeated</span><strong>'+number(exposure.atRisk)+'</strong></div></div>':'')+'</div>';
    }
    html+='</section>';
    const actions=[];
    if(sources.length){
      const ready=sources.reduce((sum,b)=>sum+(b.storedYield||0),0);
      html+='<section class="storage-collection"><h3>Ready to collect</h3><div class="storage-sources">'+sources.map(b=>
        '<div class="stored-resource"><span class="storage-source-model" aria-hidden="true">'+modelImage(b.type,b.l)+'</span>'+
        '<div class="storage-source-copy"><h4>'+esc(types[b.type].name)+'</h4><span>Level '+b.l+'</span></div>'+
        '<div class="storage-source-amount">'+icon(key,37)+'<strong>'+number(b.storedYield||0)+'</strong></div></div>'
      ).join('')+'</div></section>';
      actions.push(button('Collect all '+label.toLowerCase()+' · '+number(ready),'collectResource',{arg:key,icon:key,iconSize:39,className:'storage-collect full',disabled:!ready}));
    }else if(producers.length){
      html+=storageHint('Production resumes when your builders finish their work.');
    }else if(key==='gems'){
      html+=storageHint('Earn crystals from daily quests. Spend them to finish construction and upgrades instantly.');
    }else if(key==='stone'){
      html+=storageHint(producerUnlocked('quarry')?'Build a Stone Quarry or clear boulders to gather stone.':
        'Earn stone from raids, outposts or boulders. The Stone Quarry opens at Headquarters level 7.','rock');
    }else{
      const guides={gold:['Build a Residence or Gold Mine to earn gold.','cottage'],wood:['Build a Sawmill to produce wood.','lumber'],
        wheat:['Build a Farm to grow wheat.','farm'],iron:[producerUnlocked('ironmine')?'Build an Iron Mine to produce iron.':
          'Earn iron from raids or outposts. The Iron Mine opens at Headquarters level 10.','ironmine']};
      html+=storageHint(...guides[key]);
    }
    if(key==='stone'&&!market)html+=storageHint('Build a Market to trade for stone.','market');
    if(market)actions.push(button('Open Marketplace','marketplace',{icon:'marketplace',iconSize:32,className:'primary full'}));
    if(key==='gems'||key==='stone')actions.push(button('View daily quests','dailyQuests',{icon:'flag',iconSize:34,className:'primary full'}));
    if(key!=='gems')actions.push(button('View economy buildings','catalog',{arg:'economy',icon:'build',iconSize:34,className:'full'}));
    html+='<div class="storage-actions">'+actions.join('')+'</div></div>';
    modal(label+' stores',html,[],key);
    activePanel='resources';
    el('dialogPanel').classList.add('resource-panel');
  }
  function toast(text){
    const node=el('toast'),status=el('toastStatus');
    node.textContent=text;
    if(status.textContent!==text)status.textContent=text;
    node.classList.add('on');
    clearTimeout(toastTimeout);
    toastTimeout=setTimeout(()=>{node.classList.remove('on');status.textContent='';},4200);
  }
  function applyUiSize(){
    el('interfaceLayer').style.setProperty('--ui-zoom',String(interfaceZoom()));
    spotPosition='';
  }
  function followVisualViewport(){
    const viewport=window.visualViewport;
    if(!viewport)return;
    const layer=el('interfaceLayer');
    let lastInsets='';
    const update=()=>{
      const unzoomed=Math.abs(viewport.scale-1)<.01;
      const top=unzoomed?Math.max(0,Math.round(viewport.offsetTop)):0;
      const bottom=unzoomed?Math.max(0,Math.round(window.innerHeight-viewport.height-top)):0;
      const insets=gameViewport.sideways?[0,bottom,0,top]:[top,0,bottom,0];
      if(lastInsets===insets.join(','))return;
      lastInsets=insets.join(',');
      ['top','right','bottom','left'].forEach((edge,i)=>layer.style.setProperty('--visible-'+edge,insets[i]+'px'));
    };
    viewport.addEventListener('resize',update);
    viewport.addEventListener('scroll',update);
    window.addEventListener('resize',update);
    update();
  }
  function init(){
    bindQuestNoticeSwipe();
    if(initialized)return;initialized=true;
    applyUiSize();
    followVisualViewport();
    el('resources').innerHTML=resourceKeys.map(key=>'<button class="resource-card" data-resource="'+key+'" id="'+key+'Card" title="'+resourceLabels[key]+'"'+(!resourceUnlocked(key)?' hidden':'')+'>'+
      '<span class="resource-art">'+icon(key,48)+'</span><span class="resource-readout"><strong class="resource-number" id="'+key+'">0</strong>'+
      (key==='gems'?'':'<span class="resource-track" aria-hidden="true"><i id="'+key+'Track"></i></span>')+'</span></button>').join('');
    for(const key of resourceKeys)el(key+'Card').onclick=()=>showResources(key);
    fillIcons();
    window.addEventListener('resize',applyUiSize);
    touchPointer.addEventListener('change',applyUiSize);
    window.addEventListener('resize',updateCatalogNavigation);
    reducedMotion.addEventListener('change',event=>{
      if(!event.matches)return;
      for(const [root,{visible,parts}] of uiTransitions)playTransition(root,visible,parts,false);
    });
    ArchipelagoView.init();
    const bindings={villageHome:()=>showProfileOverview(),buildButton:()=>showCatalog('economy'),dailyRewardButton:()=>showDailyReward(),settingsButton:showSettings,objectivesButton:()=>showDailyQuests(),
      catalogBuild:()=>showCatalog('economy'),editBuild:()=>showCatalog('economy'),layoutStorage:toggleLayoutStorage,
      catalogEditLayout:()=>{
        closeModal();
        A.enterEdit();
        el('layoutTools').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      },
      close:()=>closeModal()};
    for(const[id,callback]of Object.entries(bindings))el(id).onclick=callback;
    const friendsButton=el('friendsButton');
    if(friendsButton)friendsButton.onclick=()=>FriendNetworkUI.open();
    const clansButton=el('clansButton');
    if(clansButton)clansButton.onclick=()=>{
      if(clansAvailable()){ClanUI.open();return;}
      modal('Clans','<p class="dialog-copy">'+esc(clansUnlockMessage())+'</p>',[],'lock');
      el('dialogPanel').classList.add('clans-panel');
    };
    bindActions(el('editWorkbench'));
    el('layoutTools').addEventListener('click',event=>{
      if(event.detail===0&&event.target.closest('[data-ui-action="editPaths"]')&&editInfo().pathTool)canvas.focus({preventScroll:true});
    });
    el('cancelBlueprintPicker').onclick=()=>{endBlueprintPicker();showItemInventory();};
    el('overlay').addEventListener('click',event=>{if(event.target===el('overlay'))closeModal();});
    document.addEventListener('keydown',event=>{
      if(!isModalOpen())return;
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();
        if(activePanel==='showroomViewer')showShowroom(showroomReturn);else closeModal();
        return;
      }
      if(event.key==='Tab'){
        const modes=el('catalogModes');
        const nodes=Array.from(el('dialogPanel').querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href],summary,[tabindex="0"]'))
          .filter(n=>!n.hidden&&(!modes.hidden||!modes.contains(n))&&(!n.getClientRects||n.getClientRects().length));
        const first=nodes[0],last=nodes.at(-1);
        if(!first){event.preventDefault();el('dialogPanel').focus();return;}
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    });
    updateHUD();updatePlacement();updateEditToolbar();
  }
  return {init,updateHUD,endBlueprintPicker,pickBlueprintBuilding,blueprintPicking:()=>blueprintPicking,offerDailyReward,offerArrivalRewards,offerDefenceEventNotice,barracksUpgradeReady:id=>barracksReadyBuildings.has(id),barracksUpgradeLabel:id=>barracksReadyBuildings.get(id),barracksResearchItem,showCatalog,showBuilding,selectBuilding,selectObstacle,selectLandingCraft,selectedLandingCraft,positionSpot,showSettings,showProfileOverview,updateCloudRecovery,showArmy,showBuilders,showLandingCraft,showLandingCraftUpgrade,showMarketplace,troopImage,troopChoiceCard,modal,closeModal,closeBuildingPanel,hideSelection,updatePlacement,updateEditToolbar,toast,refreshSelection,paintResourceMotion,resourceTarget,pulseResource,announceResourceChange:text=>{el('resourceStatus').textContent=text;},
    closeTroopPicker:berth=>{if(activePanel==='craft'&&selectedBerth===berth)closeModal(true);},
    reserveResourceSpace,powerStoneIcon,
    isModalOpen,isCatalogOpen:()=>activePanel==='catalog',closeCatalog:()=>{if(activePanel==='catalog')closeModal();},paintHomePin,costMarkup,victoryPreview,buildingStatsTable,gunboatAbilityIcon,escape:esc,duration};
})();

