/* Original Rival Raiders interface. All game mutations flow through A. */
const UI=(()=>{
  const el=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=n=>Math.floor(Number(n)||0).toLocaleString('en-GB');
  const compactHud=new Intl.NumberFormat('en-GB',{notation:'compact',maximumFractionDigits:1});
  const compactResources=new Intl.NumberFormat('en-GB',{notation:'compact',maximumFractionDigits:2});
  const interfaceZoom=()=>.9*(uiSize/DEFAULT_UI_SIZE);
  const playerLevelText=level=>level<1000?String(level):compactHud.format(level);
  const duration=durationLabel;
  const categoryNames={economy:'Economy',defense:'Defense',army:'Support',decor:'Decoration'};
  const resourceLabels={gold:'Gold',wood:'Wood',stone:'Stone',wheat:'Wheat',iron:'Iron',gems:'Crystals'};
  const statLabels={health:'Health',production:'Production',capacity:'Storage',damage:'Damage / sec',range:'Range',minimumRange:'Blind spot',splashRadius:'Splash radius',troops:'Troop spaces',
    populationLimit:'Population limit',housing:'Housing',food:'People fed',builders:'Builders',statueSlots:'Active statues',statueStorage:'Stored statues',
    vaultGold:'Gold reserve',vaultMaterials:'Wood, stone and iron each',vaultProtection:'Outside protection',
    mineDamage:'Blast damage',triggerRange:'Trigger range',blastRange:'Blast radius',shockDuration:'Shock duration',marketBonusTrades:'Extra trades per offer'};
  const statIcons={health:'health',production:'collect',capacity:'stash',damage:'shield',range:'map',minimumRange:'map',splashRadius:'map',troops:'army',
    populationLimit:'army',housing:'home',food:'wheat',builders:'build',statueSlots:'gems',statueStorage:'stash',
    vaultGold:'gold',vaultMaterials:'stash',vaultProtection:'shield',
    mineDamage:'shield',triggerRange:'map',blastRange:'map',shockDuration:'clock',marketBonusTrades:'marketplace'};
  let initialized=false,buildingPanelId=null,buildingPanelSignature='',activePanel=null,activeResource='gold',previousFocus=null,toastTimeout=0,modelBatch=0,catalogCategory='economy',catalogQuery='',editSignature='',placementSignature='',livePanelSignature='';
  let spot=null,spotSignature='',spotPosition='',catalogSignature='',questSignature='',storageSignature='',populationSignature='',craftPanelSignature='',craftInfoSignature='',craftUpgradeSignature='',buildingPanelView='info',activeGunboatAbility,gunboatAbilitySignature='';
  let craftUpgradeInProgress=false;
  let reinforcementSignature='';
  let selectedBerth=0;
  let selectedElement='earth',elementalPanelSignature='';
  let dailyRewardSignature='',marketplaceSignature='';
  let stopShowroom=null,showroomReturn;
  const showroomThumbs=new Map();
  let dialogRevision=0;
  const uiTransitions=new Map();
  const shownFrame={opacity:1,translate:'0px 0px',scale:'1'};
  const motion={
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
  function modelImage(type,level=1,alt='',lazy=false){return '<img '+(lazy?'data-model="'+esc(type)+'" data-model-level="'+level+'"':'src="'+art(type,level)+'"')+' alt="'+esc(alt||types[type]?.name||type)+'" draggable="false">';}
  function buildingStatsTable(b,current,next){
    const type=types[b.type],yieldName=resourceLabels[type.yield];
    const storedKey=type.stores?.length===1?type.stores[0]:type.yield,storedResource=resourceLabels[storedKey];
    const storageLabel=type.yield?'Uncollected '+yieldName.toLowerCase()+' limit':
      storedResource?storedResource+' storage':statLabels.capacity;
    const rows=Object.entries(current).map(([key,value])=>{
      const label=key==='production'?yieldName+' / hr':key==='capacity'?storageLabel:statLabels[key];
      const delta=next&&typeof value==='number'?next[key]-value:0;
      const resourceIcon=key==='production'?type.yield:key==='capacity'?storedKey:null;
      const statIcon=resourceIcon||statIcons[key];
      const suffix=key==='vaultProtection'?'%':key==='shockDuration'?' s':['triggerRange','blastRange','minimumRange','splashRadius'].includes(key)?' tiles':'';
      const display=n=>n.toLocaleString('en-GB');
      const values=display(value)+suffix+(next&&delta!==0?'<span class="stat-arrow" aria-hidden="true"> → </span><span class="visually-hidden"> to </span>'+display(next[key])+suffix:'');
      return '<tr><th scope="row">'+icon(statIcon,23)+esc(label)+'</th><td>'+values+'</td>'+
        (next?'<td><span class="'+(delta>0?'stat-gain':'stat-steady')+'">'+(delta>0?'+'+display(delta):delta<0?display(delta):'&mdash;')+'</span></td>':'')+'</tr>';
    }).join('');
    const columns=next?'<thead><tr><th scope="col">Stat</th><th scope="col">Level '+b.l+' → '+(b.l+1)+'</th><th scope="col">Gain</th></tr></thead>':'';
    return '<table class="building-stats"><caption class="visually-hidden">Building stats</caption>'+columns+'<tbody>'+rows+'</tbody></table>';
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
      const info=finishJobInfo(job?.buildEndsAt===+timer.dataset.jobDeadline?job:null);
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
    let name,detail,actions,signature;
    if(b){
      const type=types[b.type],resource=!editSession&&!b.buildEndsAt&&type.yield;
      const collectReason=resource&&(state.res[resource]>=resourceCaps()[resource]?'Storage is full':
        state.buildings.some(other=>types[other.type].yield===resource&&other.storedYield>0&&!other.buildEndsAt)?'':'Nothing to collect');
      const working=!!b.buildEndsAt,canPreviewUpgrade=!editSession&&!working&&!b.statue&&b.l<buildingLevelCap(b.type);
      const workshop=b.type==='sculptor'||b.type==='statuestorage';
      name=type.name;
      detail=b.statue?statueTiers[b.statue.tier].name+' · +'+statueBonus(b.statue)+'%':
        'Level '+b.l+(b.buildEndsAt?' · '+duration((b.buildEndsAt-Date.now())/1000):'');
      if(b.type==='sculptor'&&state.elemental.craft)detail+=state.elemental.craft.endsAt<=Date.now()?' · Statue ready':' · Carving';
      signature=JSON.stringify([b.id,detail,collectReason,working,canPreviewUpgrade,!!editSession,b.r]);
      if(signature===spotSignature){positionSpot();return;}
      if(working&&!editSession)actions=workingSpotButtons(b.id,b.upgradeTo);
      else{
        actions=spotButton('Info','buildingInfo',b.id,'info',{primary:!canPreviewUpgrade&&!resource&&!editSession});
        if(canPreviewUpgrade)actions+=spotButton('Upgrade','buildingUpgrade',b.id,'spotUpgrade',{primary:true});
        if(workshop&&!editSession){
          actions+=spotButton(b.type==='sculptor'?'Carve statues':'Stored statues','openElemental',b.type,b.type==='sculptor'?'gems':'stash',{primary:!canPreviewUpgrade});
        }
        if(editSession){
          actions+=spotButton('Move','move',b.id,'move',{primary:true});
          if(b.type!=='hq')actions+=spotButton('Store','stash',b.id,'stash');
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
      const hasSquad=!!craft.squad?.count;
      name=gunboat?'Gunboat':'Landing Craft';
      detail=building?'Under construction':'Level '+level;
      if(craft.buildEndsAt)detail+=' · '+duration((craft.buildEndsAt-Date.now())/1000);
      signature=JSON.stringify([name,spot.id,detail,craft.upgradeTo,!!craft.buildEndsAt,!!editSession,sandboxResources,hasSquad]);
      if(signature===spotSignature){positionSpot();return;}
      if(craft.buildEndsAt&&!editSession)actions=workingSpotButtons(spot.id,craft.upgradeTo,'finishLandingCraft');
      else{
        actions=spotButton('Info','craftInfo',spot.id,'info');
        if(!craft.buildEndsAt&&level<(gunboat?gunboatMaxLevel:landingCraftMaxLevel))actions+=spotButton(sandboxResources?'Upgrade instantly':'Upgrade',
          'craftUpgradePreview',spot.id,'spotUpgrade',{primary:true,disabled:!!editSession});
        if(!gunboat&&!editSession)actions+=spotButton(hasSquad?'Change Troops':'Add Troops','craftCrew',craft.berth,'addTroops');
      }
    }else{
      const info=obstacleInfo(node),verb=info.kind==='tree'?'Chop':info.kind==='shrub'?'Clear':'Remove';
      const [resource,amount]=Object.entries(info.reward)[0];
      name=info.name;detail='+'+number(amount)+' '+resourceLabels[resource].toLowerCase();
      if(info.reason)detail+=' · '+info.reason;
      signature=JSON.stringify([node.id,detail,info.allowed]);
      if(signature===spotSignature){positionSpot();return;}
      const price=number(info.cost.gold);
      const label=verb+' '+name.toLowerCase()+' for '+price+' gold';
      actions=spotButton(label,'clearTree',node.id,'gold',{badge:price,primary:true,disabled:!info.allowed,title:info.reason});
    }
    spotSignature=signature;spotPosition='';
    const label=el('spotLabel'),group=el('spotActions'),focused=group.contains(document.activeElement)?document.activeElement.dataset.uiAction:null;
    label.innerHTML='<strong>'+esc(name)+'</strong><small>'+esc(detail)+'</small>';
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
    const factor=isBuilding||isCraft?1:nodeScale(value);
    const zoom=interfaceZoom(),uiWidth=width/zoom,uiHeight=height/zoom;
    const x=(width/2+(a+camera.x+(isCraft?model.x+model.w*.5:0))*scale)/zoom;
    const groundY=(height/2+(b+camera.y)*scale)/zoom;
    const modelTop=16+(model.y-16)*factor,modelBottom=modelTop+model.h*factor;
    const foot=isBuilding?types[type].size*TH:16;
    const y=groundY+Math.max(foot,modelBottom)*scale/zoom;
    const top=groundY+modelTop*scale/zoom;
    if(x<0||x>uiWidth||y<0||top>uiHeight){setSurfaceVisible(root,false,spotParts(),false);return;}
    const entering=root.hidden||uiTransitions.get(root)?.visible===false;
    const key=[x,top,y,uiWidth,uiHeight,scale].join(',');
    if(key===spotPosition&&!entering)return;
    spotPosition=key;
    // Lay out both controls before starting their entrance fade.
    root.hidden=false;
    const actionsTop=Math.min(y+12,Math.max(10,uiHeight-(group.offsetHeight||0)-14));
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
  function modal(title,html,buttons=[],headingIcon='',presentation='dialog'){
    stopShowroom?.();stopShowroom=null;
    const overlay=el('overlay'),panel=el('dialogPanel'),wasOpen=isModalOpen(),sheet=presentation==='sheet';
    const changedPresentation=overlay.classList.contains('catalog-open')!==sheet;
    const samePanel=wasOpen&&!changedPresentation&&el('paneltitle').textContent===title,focused=document.activeElement;
    const focusAction=samePanel&&panel.contains(focused)?focused?.dataset?.uiAction:null,focusArg=focused?.dataset?.uiArg;
    const savedScroll=samePanel?el('panelbody').scrollTop:0;
    if(!wasOpen)previousFocus=focused;
    const revision=++dialogRevision;
    activePanel='modal';livePanelSignature='';modelBatch++;
    overlay.classList.remove('showroom-open');
    overlay.classList.toggle('catalog-open',sheet);
    panel.className='dialog-panel'+(sheet?' catalog-panel':'');
    el('catalogModes').hidden=!sheet;
    el('close').disabled=false;
    el('dialogTools').hidden=true;el('dialogTools').innerHTML='';
    const titleIcon=el('dialogIcon');
    titleIcon.hidden=!headingIcon;titleIcon.innerHTML=headingIcon?icon(headingIcon,46):'';
    el('paneltitle').textContent=title;el('panelbody').innerHTML=html;el('panelbody').scrollTop=savedScroll;
    const footer=el('dialogFooter');footer.hidden=!buttons.length;
    const disabled=b=>typeof b.disabled==='function'?b.disabled():b.disabled;
    footer.innerHTML=buttons.map((b,i)=>'<button type="button" class="ui-button '+(b.primary?'primary ':b.danger?'danger ':'')+'" data-modal-index="'+i+'"'+(disabled(b)?' disabled':'')+'>'+ (b.icon?icon(b.icon,22):'')+esc(b.label)+'</button>').join('');
    footer.querySelectorAll('[data-modal-index]').forEach(node=>{node.onclick=()=>{const b=buttons[+node.dataset.modalIndex];if(!b||disabled(b))return;closeModal();if(b.onClick)b.onClick();};});
    el('hudRoot').inert=true;
    el('archipelago').inert=true;
    el('resources').inert=true;
    const parts=[[panel,sheet?motion.sheet:motion.dialog]];
    if(!wasOpen)setSurfaceVisible(overlay,true,parts);
    else if(!samePanel)playTransition(overlay,true,changedPresentation?parts:[[panel,motion.swap]]);
    bindActions(el('panelbody'));hydrateModels(el('panelbody'));
    requestAnimationFrame(()=>{if(dialogRevision!==revision||!isModalOpen())return;const matching=focusAction?Array.from(el('panelbody').querySelectorAll('[data-ui-action]')).find(n=>n.dataset.uiAction===focusAction&&n.dataset.uiArg===focusArg&&!n.disabled):null;const target=matching||(samePanel&&focused?.isConnected?focused:el('close'));target.focus({preventScroll:true});});
  }
  function closeModal(fadeOnly=false){
    if(!isModalOpen())return;
    if(activePanel==='rewardCode'&&globalThis.CloudVillage?.redeeming&&villageRunning&&!villagePaused)return;
    stopShowroom?.();stopShowroom=null;
    const overlay=el('overlay'),preset=fadeOnly?motion.label:overlay.classList.contains('catalog-open')?motion.sheet:motion.dialog;
    activePanel=null;modelBatch++;dialogRevision++;
    el('hudRoot').inert=ArchipelagoView.opened();
    el('archipelago').inert=false;
    el('resources').inert=false;
    if(previousFocus?.focus){
      const actions=Array.from(el('spotActions').querySelectorAll('button')).filter(node=>!node.disabled&&node.dataset.uiArg===previousFocus.dataset.uiArg);
      const fallback=previousFocus.classList.contains('reinforce-shortcut')?
        el(ArchipelagoView.opened()?'centreButton':'overviewButton'):null;
      const focus=previousFocus.isConnected&&!previousFocus.hidden&&!previousFocus.disabled?previousFocus:
        fallback||actions.find(node=>node.dataset.uiAction===previousFocus.dataset.uiAction)||actions[0];
      focus?.focus({preventScroll:true});
    }
    previousFocus=null;
    setSurfaceVisible(overlay,false,[[el('dialogPanel'),preset]]);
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
      if(name==='inspectShowroom'){
        const level=Number(node.value);
        showroomReturn={filter:el('showroomFilter').value,scroll:el('showroomMap').scrollTop,type:arg,level};
        showShowroomViewer(arg,level);return;
      }
      if(name==='backToShowroom'){showShowroom(showroomReturn);return;}
      if(name==='editIsland'){showIslandEditor(arg==='settings');return;}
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
      if(name==='troopInfo'){showTroopInfo(arg);return;}
      if(name==='troopPicker'){
        showLandingCraft(selectedBerth);
        requestAnimationFrame(()=>el('panelbody').querySelector('[data-ui-action="troopInfo"][data-ui-arg="'+arg+'"]')?.focus());
        return;
      }
      if(name==='loadSquad'){A.loadLandingSquad(selectedBerth,arg,Number(node.value));return;}
      if(name==='confirmReinforcement'){A.reinforceLandingCrafts(arg);updateReinforcement();return;}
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
      if(name==='collectAll'){closeModal();A.collectAll();return;}
      if(name==='dailyQuests'){showDailyQuests();return;}
      if(name==='dailyReward'){showDailyReward();return;}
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
  function updateHUD(){
    if(!initialized)return;
    el('ironCard').hidden=!(state.res.iron>0||state.buildings.some(({type})=>
      types[type].yield==='iron'||type==='ironstorage'));
    const caps=resourceCaps(),rates=resourceRates(),now=performance.now();
    if(counterVillage!==state){counterVillage=state;resourceCounters.clear();}
    counterCaps=caps;countersAnimating=false;
    for(const key of resourceKeys){
      const value=Math.max(0,Math.floor(state.res[key]||0)),cap=caps[key];
      paintResource(key,cap,now);
      const limit=Number.isFinite(cap)?' of '+number(cap)+' capacity. '+number(rates[key]||0)+' per hour.':'. Unlimited storage.';
      el(key+'Card').setAttribute('aria-label',sandboxResources?'Unlimited '+resourceLabels[key].toLowerCase():number(value)+' '+resourceLabels[key].toLowerCase()+limit);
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
    el('loadingTitle').textContent='Loading '+name;
    document.title='Rival Raiders · '+name;
    paintCrest(el('villageEmblem'),el('villageCrest'),crest,color,profile);
    const builders=builderInfo();
    el('modePill').hidden=!editSession;
    el('sandboxPill').hidden=!sandboxResources;
    const quests=ensureDailyQuests();
    el('goalDot').hidden=!state.pendingMilestones.length&&!quests.quests.some(dailyQuestReady);
    updateQuestNotice(quests);
    const reward=dailyRewardInfo(Date.now(),caps.gold);
    el('dailyRewardDot').hidden=reward.claimed;
    el('dailyRewardButton').setAttribute('aria-label',reward.claimed?'Daily reward, claimed':reward.missingGold?'Daily reward, needs storage space':'Daily reward, ready to claim');
    updateReinforcement();
    ArchipelagoView.update();
    if(activePanel==='dailyQuests')showDailyQuests(quests);
    if(activePanel==='marketplace')showMarketplace();
    if(activePanel==='profileOverview')showProfileOverview();
    jobTicks();
    if(activePanel==='dailyReward')showDailyReward(reward);
    if(activePanel==='sculptor'||activePanel==='statuestorage')showElemental(activePanel);
    const panelSignature=JSON.stringify([state.res,state.level,sandboxResources,builders,armyInfo(),state.buildings.map(b=>[b.id,b.l,!!b.buildEndsAt,b.storedYield||0]),state.landingCraft,state.gunboat]);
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
      else if(activePanel==='craftUpgrade')showLandingCraftUpgrade(selectedBerth);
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
      const progress=Math.max(0,Math.min(1,(now-counter.started)/counterDuration));
      value=counter.to+(counter.from-counter.to)*(1-progress)**3;
      // Retarget a running count from its current value so overlapping transfers stay continuous.
      if(counter.to!==target){counter.from=value;counter.to=target;counter.started=now;}
    }else resourceCounters.set(key,{from:target,to:target,started:now});
    const rolling=value!==target,amount=Math.round(value);
    if(rolling)countersAnimating=true;
    const compact=amount>=100000||(width/interfaceZoom()<480&&amount>=1000);
    const text=sandboxResources?'∞':compact?compactResources.format(amount):number(amount);
    if(node.textContent!==text){
      node.textContent=text;
      node.classList.toggle('long-number',text.length>5);
    }
    const track=el(key+'Track');
    if(track){
      const fill=(sandboxResources?100:Math.min(100,Math.round(value/cap*1000)/10))+'%';
      if(track.style.width!==fill)track.style.width=fill;
    }
  }
  function paintResourceMotion(now,hadFlights){
    if(!counterCaps||(!countersAnimating&&!hadFlights))return;
    countersAnimating=false;
    for(const key of resourceKeys)paintResource(key,counterCaps[key],now);
  }
  const resourceTargets=new Map();
  let resourceTargetSize='';
  function resourceTarget(type){
    const size=width+'×'+height+'@'+uiSize+':'+el('ironCard').hidden+':'+gameViewport.sideways;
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
      '<p class="dialog-copy">Active in your village.</p>'+button('Reclaim statue','reclaimStatue',{arg:'active:'+b.id,disabled:!!statueWorkshopReason()})+'</div>',[],'gems');
    activePanel='statue';el('dialogPanel').classList.add('elemental-panel');
  }
  function showElemental(type){
    if(!['sculptor','statuestorage'].includes(type)||!completedStatueWorkshop(type))return;
    const {stones,stored,craft}=state.elemental,ready=craft&&craft.endsAt<=Date.now(),blocked=statueWorkshopReason();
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
    const upgrading=view==='upgrade'&&!up.busy&&!up.maxed&&!editing;
    const signature=JSON.stringify([b.id,b.l,b.buildEndsAt,b.upgradeTo,editing,up.current,upgrading,
      upgrading?[up.reason,Object.entries(up.cost).map(([key,value])=>afford({[key]:value})),up.instant]:held]);
    if(activePanel==='building'&&signature===buildingPanelSignature)return;

    const previewLevel=upgrading?up.nextLevel:b.l;
    const stage='<div class="building-stage"><div class="building-preview-label">Level '+previewLevel+'</div>'+
      modelImage(b.type,previewLevel,type.name+' at level '+previewLevel)+'</div>';
    const stats=buildingStatsTable(b,up.current,upgrading?up.next:null);
    if(upgrading){
      const experience=buildingXp(b.type,true)*Math.max(0,buildingStatLevel(b.type,up.nextLevel)-currentBuildingStatLevel(b));
      const xp='<p class="building-upgrade-xp">'+icon('star',23)+'<span>Experience</span><strong>+'+number(experience)+' XP</strong></p>';
      const unlocks=b.type==='hq'?headquartersUnlockMarkup(currentBuildingStatLevel(b),buildingStatLevel('hq',up.nextLevel),up.nextLevel):'';
      const purchase=up.blocker?'<div class="building-upgrade-blocker requirement-note">'+icon('lock',28)+
        '<p><strong>Upgrade unavailable</strong><span>'+esc(up.blocker)+'</span></p></div>':
        workChoices(up,'Upgrade','upgrade','instantUpgrade',b.id,b.l,'upgrade');
      modal('Upgrade '+type.name+' to level '+up.nextLevel,'<div class="building-overview">'+stage+
        '<div class="building-details">'+stats+xp+'</div></div>'+unlocks+purchase,[],'spotUpgrade');
    }else{
      let actions=b.type==='hq'&&!editing?button('Population','population',{icon:'army'}):'';
      if(b.type==='market'&&!editing&&(!up.busy||b.upgradeTo))
        actions+=button('Open Marketplace','marketplace',{icon:'marketplace',className:'primary'});
      if(!editing&&['sculptor','statuestorage'].includes(b.type)&&(!up.busy||b.upgradeTo)){
        actions+=button(b.type==='sculptor'?'Carve statues':'Stored statues','openElemental',{arg:b.type,icon:b.type==='sculptor'?'gems':'stash',className:'primary'});
      }
      if(editing){
        if(b.type!=='hq')actions+=button('Store','stash',{arg:b.id,icon:'stash'});
        if(type.rotatable)actions+=button('Rotate','rotate',{icon:'rotate'});
      }
      const output=type.yield?'<div class="building-output">'+icon(type.yield,22)+'<span><strong>'+number(held)+'</strong> '+resourceLabels[type.yield].toLowerCase()+' ready</span></div>':'';
      const headingIcon=type.yield||type.stores?.[0]||
        (b.type==='market'?'marketplace':b.type==='radar'?'map':b.type==='bunker'||type.category==='defense'?'shield':type.category==='army'?'army':'home');
      const buildingTools=output||actions?'<div class="building-tools">'+output+(actions?'<div class="building-actions">'+actions+'</div>':'')+'</div>':'';
      const status=up.busy?jobMarkup(b):up.maxed&&buildingLevelCap(b.type)>1?
        '<div class="building-max">'+icon('check',24)+'<strong>Maximum level reached</strong></div>':'';
      modal(type.name,'<div class="building-overview">'+stage+'<div class="building-details">'+stats+
        '</div></div><p class="building-description">'+esc(type.description)+'</p>'+status+buildingTools,[],headingIcon);
    }
    activePanel='building';buildingPanelId=b.id;buildingPanelSignature=signature;buildingPanelView=upgrading?'upgrade':'info';
    el('dialogPanel').classList.add('building-panel',upgrading?'building-upgrade-panel':'building-info-panel');
  }
  function workChoices(info,label,timedAction,instantAction,arg,value,actionIcon){
    const reason=quote=>quote.allowed?'':'<p class="requirement-note">'+esc(quote.reason)+'</p>';
    const instant=info.instant;
    return '<div class="building-upgrade"><div class="work-option"><div class="work-price">'+costMarkup(info.cost)+
      '<span>'+icon('clock',18)+esc(duration(info.seconds))+'</span></div>'+
      button(label,timedAction,{arg,value,icon:actionIcon,className:'primary upgrade-start',disabled:!info.allowed})+
      reason(info)+'</div>'+
      (instant?'<div class="work-option"><div class="work-price">'+costMarkup(instant.cost)+
      '<span>Crystals only</span></div>'+
      button('Instant',instantAction,{arg,value,icon:'gems',className:'primary instant-start',disabled:!instant.allowed})+
      reason(instant)+'</div>':'')+'</div>';
  }
  function headquartersUnlockMarkup(from,to,level){
    const unlocks=headquartersUnlocks(from,to);
    const tile=(art,name,change)=>'<li>'+art+'<strong>'+esc(name)+'</strong><small>'+esc(change)+'</small></li>';
    const name=type=>type==='landingCraft'?landingCraftCatalog.name:types[type].name;
    const buildings=unlocks.buildings.map(({type,added,newBuilding})=>tile(modelImage(type,1,''),name(type),
      newBuilding?'New · '+added+(type==='landingCraft'?' berth'+(added===1?'':'s'):' available'):'+'+added+' '+(type==='landingCraft'?'berth':'slot')+(added===1?'':'s'))).join('');
    const troops=unlocks.troops.map(type=>tile(troopImage(type,'unlock-troop'),landingTroops[type].name,'New troop')).join('');
    const benefits=(unlocks.builders?tile(icon('build',31),'Builders','+'+unlocks.builders+' slot'+(unlocks.builders===1?'':'s')):'')+
      (harbourTier(level)>harbourTier(level-1)?tile(icon('harbour',31),'Harbour upgrade',harbourDockNames[harbourTier(level)-1]):'')+
      tile(icon('army',31),'Population limit','+'+unlocks.population+' residents')+
      Object.values(gunboatAbilities).filter(ability=>ability.hq>from&&ability.hq<=to)
        .map(ability=>tile(icon('harbour',31),ability.name,'Gunboat ability')).join('');
    return '<section class="hq-unlocks"><h3>Unlocks at Headquarters '+level+'</h3><ul class="hq-unlock-grid">'+
      buildings+troops+benefits+'</ul></section>';
  }
  function showLandingCraftOrder(){
    const info=landingCraftBuildInfo();
    modal('Build Landing Craft','<div class="craft-construction">'+modelImage('landingCraft',harbourTier(),'Landing Craft')+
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
        const info=buildInfo(type);
        if(info.atLimit)return [];
        const priority=info.allowed?0:info.instant?.allowed?1:info.locked?3:2;
        const totalCost=Object.values(info.cost).reduce((sum,amount)=>sum+amount,0);
        return [{type,t,info,priority,totalCost}];
      })
      .sort((a,b)=>a.priority-b.priority||a.totalCost-b.totalCost);
    const signature=JSON.stringify([sandboxResources,harbourTier(),list.map(({type,info})=>[type,info.reason,info.count,info.maxCount,info.locked,info.instant,Object.entries(info.cost).map(([key,n])=>[key,n,afford({[key]:n})])])]);
    if(signature===catalogSignature){updateCatalogNavigation();return;}
    catalogSignature=signature;
    grid.classList.toggle('is-empty',!list.length);
    grid.innerHTML=list.length?list.map(({type,t,info})=>{
      const locked=info.locked;
      const available=info.allowed||info.instant?.allowed;
      const status=info.allowed?'':('<span class="build-status">'+icon(locked?'lock':info.instant?.allowed?'gems':info.reason==='All builders are busy'?'clock':'info',17)+esc(info.instant?.allowed?'Instant available':info.reason)+'</span>');
      const countLabel=type==='landingCraft'?'Berths':'Built';
      const time=sandboxResources?'Instant build':'Build time '+duration(info.seconds);
      const label=t.name+'. '+t.description+' '+costText(info.cost)+'. '+time+'. '+countLabel+' '+info.count+' of '+info.maxCount+'. '+info.reason;
      return '<button type="button" class="build-card'+(locked?' is-unavailable':'')+'" data-build="'+type+'"'+(!available?' disabled':'')+' aria-label="'+esc(label+(info.instant?.allowed&&!info.allowed?' Instant available.':''))+'">'+
        '<span class="build-art">'+modelImage(type,type==='landingCraft'?harbourTier():1,t.name,true)+'</span>'+
        '<span class="build-card-copy"><strong class="build-title">'+esc(t.name)+'</strong><span class="build-description">'+esc(t.description)+'</span>'+
        '<span class="build-order">'+(locked?status:costMarkup(info.cost)+status)+'</span>'+
        '<span class="build-details"><span>'+(sandboxResources?'Instant':icon('clock',16)+duration(info.seconds))+'</span><span>'+countLabel+' '+info.count+' / '+info.maxCount+'</span></span></span></button>';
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
    setSurfaceVisible(bar,!!info.active);
    if(!info.active){placementSignature='';return;}
    const level=moving?.l??placement.statueLevel??1;
    const signature=JSON.stringify([info,sandboxResources,level]);if(signature===placementSignature)return;placementSignature=signature;
    const focused=bar.contains(document.activeElement)?document.activeElement.dataset.uiAction:null;
    const invalid=info.pending&&!info.valid;
    bar.classList.toggle('is-invalid',invalid&&!info.instant?.allowed);
    const title=(info.moving?'Move ':info.wall?'Place ':'')+info.name;
    const help=!info.valid&&(!sandboxResources||info.pending)?info.reason:
      info.moving?'Tap a tile or drag to move.':
      info.wall?'Drag across tiles to lay a line.':
      sandboxResources?'Tap a tile or drag to place.':'Tap a clear tile to move the preview.';
    const tools=(info.canRotate?button('','rotate',{icon:'rotate',className:'icon-only',aria:'Rotate building',title:'Rotate'}):'')+
      button('','cancelPlacement',{icon:'close',className:'icon-only',aria:'Cancel placement',title:'Cancel'});
    const actions=(info.moving||sandboxResources?'':button(placement.statueId?'Place':'Build','confirm',{
      icon:placement.statueId?'check':'build',className:'primary placement-build',disabled:!info.valid||!info.pending,
      aria:info.wall?'Build '+info.count+' wall segments':(placement.statueId?'Place ':'Build ')+title
    }))+
      (info.instant?button('Instant '+number(info.instant.cost.gems||0),'instantPlacement',{
        icon:'gems',className:'primary placement-instant',disabled:!info.instant.allowed,title:info.instant.reason,
        aria:'Build instantly for '+number(info.instant.cost.gems||0)+' crystals'}):'');
    const time=info.seconds?'<span class="placement-duration">'+icon('clock',19)+duration(info.seconds)+'</span>':'';
    const meta=(info.wall?'<span class="placement-count">'+info.count+' segment'+(info.count===1?'':'s')+'</span>':'')+
      (!info.moving&&!sandboxResources&&!placement.statueId?costMarkup(info.cost):'')+time;
    bar.innerHTML='<div class="placement-preview" aria-hidden="true">'+modelImage(info.type,level)+'</div>'+
      '<header class="placement-heading"><div class="placement-copy"><h2>'+esc(title)+'</h2>'+
      '<p class="placement-hint'+(invalid?' is-warning':'')+'" role="status">'+esc(help)+'</p></div>'+
      '<div class="placement-tools">'+tools+'</div></header>'+
      (meta||actions?'<div class="placement-footer">'+(meta?'<div class="placement-meta">'+meta+'</div>':'')+
        (actions?'<div class="placement-actions">'+actions+'</div>':'')+'</div>':'');
    bindActions(bar);
    if(focused)bar.querySelector('[data-ui-action="'+focused+'"]:not(:disabled)')?.focus({preventScroll:true});
  }
  function updateEditToolbar(){
    const info=editInfo(),workbench=el('editWorkbench');
    document.body.classList.toggle('is-editing',!!info.active);document.body.classList.toggle('has-stored',!!info.stored?.length);
    setSurfaceVisible(workbench,!!info.active);
    canvas.classList.toggle('path-edit',!!info.pathTool);
    canvas.setAttribute('tabindex',info.pathTool?'0':'-1');
    if(info.pathTool)canvas.setAttribute('aria-describedby','pathKeyboardHelp');
    else canvas.removeAttribute('aria-describedby');
    if(!info.active){editSignature='';return;}
    const signature=JSON.stringify(info);if(signature===editSignature)return;editSignature=signature;
    for(const tool of el('layoutTools').querySelectorAll('button')){
      if(tool.dataset.uiAction!=='editPaths')continue;
      const selected=tool.dataset.uiArg===info.pathTool;
      tool.setAttribute('aria-pressed',String(selected));
      tool.classList.toggle('primary',selected);
    }
    let help='Drag buildings to rearrange';
    if(info.stored.length)help=info.stored.length+' buildings to place';
    else if(info.pathTool)help=info.pathTool==='draw'?'Tap or drag to draw':'Tap or drag to erase';
    else if(info.dirty)help='Unsaved layout changes';
    el('editHelp').textContent=help;
    el('editUndo').disabled=!info.canUndo;
    el('editRedo').disabled=!info.canRedo;
    el('editSave').disabled=!info.canApply;
    const tray=el('storedTray');
    setSurfaceVisible(tray,!!info.stored.length);
    if(info.stored.length){
      el('storedTray').innerHTML='<div class="stored-tray-heading"><strong>Buildings in storage · '+info.stored.length+'</strong><small>Place all buildings before saving</small></div><div class="stored-items">'+info.stored.map(b=>'<button class="stored-item" data-ui-action="restore" data-ui-arg="'+esc(b.id)+'" title="Place '+esc(types[b.type].name)+'" aria-label="Place '+esc(types[b.type].name)+' level '+b.l+'">'+modelImage(b.type,b.l,types[b.type].name,true)+'<span>'+esc(types[b.type].name)+'</span></button>').join('')+'</div>';
      bindActions(tray);
      hydrateModels(el('storedTray'));
    }
  }
  const volumeLabel=value=>value===0?'Muted':value+'%';
  function volumeControl(channel,label){
    const value=GameAudio.volume(channel),id=channel+'Volume';
    return '<div class="setting-card ui-size-card"><div class="setting-label"><label for="'+id+'">'+label+'</label></div>'+
      '<output id="'+id+'Value" for="'+id+'">'+volumeLabel(value)+'</output>'+
      '<div class="ui-size-control"><input id="'+id+'" type="range" min="0" max="100" step="1" value="'+value+
      '" aria-valuetext="'+volumeLabel(value)+'" style="--range-fill:'+value+'%"></div></div>';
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
      {id:'creative',name:'Creative',description:'Unlimited resources, all buildings unlocked, and instant construction and upgrades.',icon:'build'}
    ].map(({id,name,description,icon})=>{
      const current=(CloudVillage.link?.island??(sandboxResources?'creative':'survival'))===id;
      return button('<span>'+name+'<small>'+description+'</small></span>','switchIsland',{
        arg:id,icon,iconSize:32,pressed:current,className:'settings-tile'+(current?' primary':'')
      });
    }).join('');
    modal('Settings',
      '<div class="settings-navigation" role="group" aria-label="Settings sections">'+tabs+'</div>'+
      '<div class="settings-board" data-settings-active="'+settingsTab+'"><section class="settings-section island-settings" data-settings-section="island" aria-labelledby="settingsIsland"><h3 id="settingsIsland">Island settings</h3>'+
      islandIdentity()+button('Edit island','editIsland',{arg:'settings',icon:'edit',className:'settings-tile full'})+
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
      button('<span>Building showroom<small>Preview every level</small></span>','showroom',{icon:'map',iconSize:30,className:'settings-tile showroom-entry'})+'</section>'+
      '<section class="settings-section audio-section" data-settings-section="audio" aria-labelledby="settingsAudio"><h3 id="settingsAudio">Audio</h3><div class="audio-options">'+
      volumeControl('music','Music')+volumeControl('effects','Sound effects')+'</div></section></div>',[],'settings');
    activePanel='settings';el('dialogPanel').classList.add('settings-panel');
    updateCloudRecovery();
    const body=el('panelbody'),tabButtons=body.querySelectorAll('[data-settings-tab]');
    for(const tab of tabButtons)tab.onclick=()=>{
      settingsTab=tab.dataset.settingsTab;
      body.querySelector('.settings-board').dataset.settingsActive=settingsTab;
      for(const item of tabButtons)item.setAttribute('aria-pressed',String(item===tab));
      body.scrollTop=0;
    };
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
          showroomThumbs.set(key,showroomArt(type,Number(level)));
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
          '<span class="showroom-ground"><img data-showroom-type="'+type+'" data-showroom-level="'+level+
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
  function islandIdentity(){
    const {name,crest,color}=state.profile;
    return '<div class="profile-preview island-identity"><span class="village-emblem" data-crest-color="'+color+'">'+
      '<span class="crest-face">'+icon(crest,52)+'</span></span><div class="profile-preview-copy"><strong>'+esc(name)+
      '</strong><small>'+(sandboxResources?'Creative island':'Survival island')+'</small></div></div>';
  }
  let profileOverviewSignature='',profileOverviewPlayer=null;
  function showProfileOverview(focusAction){
    const profile=FriendNetworkUI.profile,connected=CloudVillage.verified&&!!CloudVillage.link;
    const level=playerLevel(),xp=state.playerXp,earned=xp%playerXpPerLevel,left=playerXpPerLevel-earned;
    const buildings=state.buildings.filter(b=>!b.stored&&(!b.buildEndsAt||b.upgradeTo)).length;
    const signature=JSON.stringify([state.profile,state.level,xp,connected,sandboxResources,buildings]);
    if(activePanel==='profileOverview'&&profileOverviewSignature===signature&&profileOverviewPlayer===profile)return;
    profileOverviewSignature=signature;profileOverviewPlayer=profile;
    const playerName=profile?'@'+profile.username:state.profile.username;
    const nextLevel='Level '+number(level+1),towardLevel=number(left)+' XP to '+nextLevel;
    const player='<section class="profile-overview-card player-overview" aria-labelledby="playerOverviewTitle">'+
      '<h3 id="playerOverviewTitle">Player</h3><div class="player-identity">'+FriendNetworkUI.avatar(profile)+
      '<div><strong>'+esc(playerName)+'</strong><small>Level '+number(level)+'</small></div></div>'+
      '<div class="profile-xp"><div class="profile-xp-label"><strong>'+towardLevel+'</strong><span>'+number(earned)+' / '+playerXpPerLevel+' XP</span></div>'+
      '<div class="profile-xp-track" role="progressbar" aria-label="XP toward '+nextLevel+'" aria-valuemin="0" aria-valuemax="'+playerXpPerLevel+
      '" aria-valuenow="'+earned+'" aria-valuetext="'+towardLevel+'"><i style="width:'+(earned/playerXpPerLevel*100)+'%"></i></div>'+
      '<span class="profile-total-xp">'+number(xp)+' total XP</span></div>'+
      '<div class="profile-overview-actions">'+button('Edit player profile','accountProfile',{icon:'edit',className:'primary',disabled:!connected})+
      (connected?button('Sign out','accountLogout'):'')+'</div></section>';
    const island='<section class="profile-overview-card island-overview" aria-labelledby="islandOverviewTitle">'+
      '<h3 id="islandOverviewTitle">Island</h3>'+islandIdentity()+
      '<dl class="island-overview-stats"><div><dt>'+icon('home',22)+'Headquarters</dt><dd>Level '+number(state.level)+
      '</dd></div><div><dt>'+icon('build',22)+'Buildings</dt><dd>'+number(buildings)+'</dd></div></dl>'+
      '<div class="profile-overview-actions">'+button('Edit island','editIsland',{icon:'edit',className:'primary'})+'</div></section>';
    modal('Profile','<div class="profile-overview">'+player+island+'</div>',[],'friends');
    activePanel='profileOverview';el('dialogPanel').classList.add('profile-panel','profile-overview-panel');
    if(focusAction)requestAnimationFrame(()=>el('panelbody').querySelector('[data-ui-action="'+focusAction+'"]')?.focus({preventScroll:true}));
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
    const info=armyInfo(),full=info.count>=info.capacity,can=!full&&afford(info.cost)&&!editSession;
    modal('Your village guard','<div class="army-hero">'+icon('army',78)+'<div><h3>'+esc(state.profile.name)+' Guard</h3><div class="army-count">'+info.count+' <small>/ '+info.capacity+' troops</small></div><p>Barracks and army camps provide troop spaces.</p></div></div><p class="notice">For overseas raids, load a squad onto a landing craft at the harbour.</p><div class="army-cost"><span>Train one guard</span>'+costMarkup(info.cost)+'</div>'+button('Train a guard','train',{icon:'army',className:'primary full large',disabled:!can})+(!can?'<p class="requirement-note">'+esc(editSession?'Save your layout before training':full?'Your army is full. Build or upgrade barracks and camps.':'Not enough resources')+'</p>':'')+'<div class="section-heading"></div>'+button('View army buildings','catalog',{arg:'army',icon:'build',className:'full'}));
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
    const signature=JSON.stringify([board,reasons]);
    if(activePanel==='marketplace'&&signature===marketplaceSignature){
      const clock=el('marketplaceCountdown');
      if(clock.textContent!==countdown)clock.textContent=countdown;
      return;
    }
    marketplaceSignature=signature;
    const material=(key,amount,label)=>'<div class="market-material"><span>'+label+'</span>'+icon(key,48)+
      '<strong>'+number(amount)+'</strong><small>'+resourceLabels[key]+'</small></div>';
    const trades=offers.map(({slot,key,price,payment,reward,amount,remaining,limit},index)=>{
      const reason=reasons[index];
      const description='Trade '+number(price)+' '+resourceLabels[payment].toLowerCase()+' for '+number(amount)+' '+resourceLabels[reward].toLowerCase();
      return '<li class="market-offer'+(remaining?'':' market-offer-sold-out')+'">'+
        '<div class="market-exchange">'+material(payment,price,'You give')+icon('arrow',24)+
        material(reward,amount,'You get')+'</div>'+
        '<div class="market-offer-actions"><span class="market-offer-count">'+remaining+' of '+limit+' left</span>'+
        button(remaining?'Trade':'Sold out','tradeAtMarket',{arg:slot,value:key,className:'primary market-trade',disabled:!!reason,aria:description})+
        (reason&&remaining?'<span class="market-offer-note">'+esc(reason)+'</span>':'')+'</div></li>';
    }).join('');
    modal('Marketplace','<div class="market-reset">'+icon('clock',29)+'<span>New offers at midnight</span><time id="marketplaceCountdown" datetime="'+
      new Date(resetAt).toISOString()+'">'+countdown+'</time></div><ul class="market-offers" aria-label="Daily trades">'+trades+'</ul>',[],'marketplace');
    activePanel='marketplace';
    el('dialogPanel').classList.add('marketplace-panel');
  }
  function updateQuestCountdown(resetAt){
    const countdown=el('dailyQuestCountdown');
    const label=duration(Math.max(1,(resetAt-Date.now())/1000))+' left';
    if(countdown.textContent!==label)countdown.textContent=label;
  }
  function showDailyReward(info=dailyRewardInfo()){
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
      '<ul class="daily-reward-prizes" aria-label="Chest rewards">'+items+'</ul></div>'+action+next+
      button('Redeem code','rewardCode',{className:'reward-code-entry'}),[],'dailyChest');
    activePanel='dailyReward';
    el('dialogPanel').classList.add('daily-reward-panel');
  }
  function showRewardCode(){
    const reason=sandboxResources?'Switch to Survival to redeem codes.':!CloudVillage.verified?'Sign in to redeem a code.':'';
    const form=reason?'<p class="notice">'+esc(reason)+'</p>':
      '<form class="reward-code-form"><label for="rewardCodeInput">Reward code</label><div class="friends-field">'+
      '<input id="rewardCodeInput" type="text" required maxlength="32" autocomplete="off" autocapitalize="characters" spellcheck="false">'+
      '<button class="ui-button primary" type="submit">Redeem</button></div>'+
      '<p class="reward-code-status" role="status"></p><div class="reward-code-items" hidden></div></form>';
    modal('Redeem code',form+button('Back to daily reward','dailyReward'),[],'dailyChest');
    activePanel='rewardCode';
    const entry=el('panelbody').querySelector('.reward-code-form');
    if(!entry)return;
    const input=el('rewardCodeInput'),submit=entry.querySelector('button'),status=entry.querySelector('[role="status"]');
    const items=entry.querySelector('.reward-code-items');
    const back=el('panelbody').querySelector('[data-ui-action="dailyReward"]'),close=el('close');
    let attempt=null;
    entry.onsubmit=async event=>{
      event.preventDefault();
      if(submit.disabled)return;
      const code=input.value.trim().toUpperCase();
      if(attempt?.code!==code)attempt={code,id:crypto.randomUUID()};
      const rect=submit.getBoundingClientRect();
      const origin=rect.width&&rect.height?gameViewport.point(rect.left+rect.width/2,rect.top+rect.height/2):null;
      input.disabled=submit.disabled=back.disabled=close.disabled=true;
      status.textContent='Redeeming…';items.hidden=true;
      el('dialogPanel').focus({preventScroll:true});
      try{
        const reward=await CloudVillage.redeemRewardCode(code,attempt.id,origin);
        status.textContent='Reward added to your island.';
        items.innerHTML=costMarkup(reward,{reward:true});items.hidden=false;
        input.value='';attempt=null;
      }catch(error){
        status.textContent=error.message;
      }finally{
        input.disabled=submit.disabled=back.disabled=false;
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
    modal('Daily Quests',summary+'<div class="goal-list">'+cards.join('')+'</div>'+previous,[],'flag');
    activePanel='dailyQuests';
    questSignature=signature;
    el('dialogPanel').classList.add('daily-quests-panel');
    updateQuestCountdown(resetAt);
  }
  let noticeVillage=null,noticeDay=null,noticedQuests=new Set(),questNoticeTimeout=0;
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
    questNoticeTimeout=setTimeout(()=>{
      setSurfaceVisible(notice,false,[[notice,motion.questNotice]]);
      el('questNoticeStatus').textContent='';
    },4000);
  }
  function nextBuilderMessage(total){
    const level=total*5+1;
    return level<=MAX_BUILDING_LEVEL?'Next builder at Headquarters level '+headquartersTier(level)+'.':'All builder slots unlocked.';
  }
  function showPopulation(){
    const {residents,limit,housing,food}=populationInfo(),builders=builderInfo().total;
    const jobs=populationJobs(),signature=JSON.stringify([residents,limit,housing,food,builders,jobs.map(b=>b.type)]);
    if(activePanel==='population'&&populationSignature===signature)return;
    const roles={woodworker:'Woodworkers',farmer:'Farmers',miner:'Miners',trader:'Traders'};
    const jobCounts={};
    for(const workplace of jobs){
      const role=villageJobRoles[workplace.type];
      jobCounts[role]=(jobCounts[role]||0)+1;
    }
    const row=(symbol,label,amount)=>'<div class="storage-line"><span>'+icon(symbol,22)+label+'</span><strong>'+amount+'</strong></div>';
    const capacity=row('shield','Headquarters limit',number(limit))+row('home','Housing',number(housing))+row('wheat','People fed',number(food));
    const workers=Object.entries(jobCounts).map(([role,count])=>roles[role]+' '+count).join(' · ');
    modal('Population','<div class="population-board"><div class="army-hero">'+icon('home',64)+
      '<div><h3>Village residents</h3><div class="army-count">'+residents+' <small>/ '+limit+'</small></div></div></div>'+
      '<section class="setting-card population-card" aria-label="Population capacity">'+capacity+
      '<p class="notice">Upgrade Headquarters to raise the limit. Build residences and farms to give more residents a home and food.</p></section>'+
      '<section class="setting-card population-card" aria-label="Village jobs">'+row('collect','Assigned workers',jobs.length)+
      (workers?'<p class="notice">'+workers+'</p>':'')+
      row('build','Builder slots',builders)+'<p class="notice">'+nextBuilderMessage(builders)+'</p></section>'+
      button('View economy buildings','catalog',{arg:'economy',icon:'build',className:'primary full'})+'</div>',[],'home');
    activePanel='population';populationSignature=signature;
  }
  function showBuilders(){
    const info=builderInfo(),now=Date.now();
    const jobs=state.buildings.filter(b=>b.buildEndsAt>now).map(b=>'<div class="section-heading"><h3>'+esc(types[b.type].name)+'</h3><small>Level '+b.l+'</small></div>'+jobMarkup(b));
    if(state.gunboat?.buildEndsAt>now)jobs.push('<div class="section-heading"><h3>Gunboat refit</h3></div><div class="job-card">'+landingCraftProgress(state.gunboat)+jobFinishMarkup(state.gunboat)+'</div>');
    for(const craft of state.landingCraft){
      if(craft.buildEndsAt>now)jobs.push('<div class="section-heading"><h3>Landing craft</h3><small>Berth '+craft.berth+'</small></div><div class="job-card">'+landingCraftProgress(craft)+jobFinishMarkup(craft)+'</div>');
    }
    modal('The builders’ lodge','<div class="army-hero">'+icon('build',72)+'<div><h3>Ready to build</h3><div class="army-count">'+info.free+' <small>/ '+info.total+' available</small></div><p>'+nextBuilderMessage(info.total)+'</p></div></div>'+(jobs.length?'<div class="section-heading"><h3>Work in progress</h3></div>'+jobs.join(''):'<p class="notice">Your builders are ready for a new project.</p>')+button('Choose your next building','catalog',{icon:'build',className:'primary full large'}));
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
    if(type==='artillery'||type==='barrage')return number(Math.round(value*gunboatDamageScale))+
      (type==='barrage'?' damage per rocket':' damage');
    if(type==='critters')return number(value)+' critters';
    if(type==='medkit')return number(value*gunboatMedkitPulses)+' healing per troop';
    return number(value)+' s';
  }
  function showGunboatAbility(type){
    const info=gunboatResearchInfo(type);
    if(!info)return;
    const ability=gunboatAbilities[type],signature=JSON.stringify([type,info]);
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
    const research=pending?.type===type?'<div class="job-card"><div class="job-head"><b>Researching level '+pending.level+'</b>'+
      '<span data-countdown="'+pending.endsAt+'">'+duration((pending.endsAt-Date.now())/1000)+'</span></div>'+
      '<div class="job-track"><i data-job-progress="'+pending.endsAt+'" data-job-duration="'+next.minutes*60000+'"></i></div></div>':
      next&&!locked?'<div class="gunboat-research-action">'+button('Research level '+(level+1)+' '+costMarkup(info.cost),
        'researchGunboatAbility',{arg:type,value:level,className:'primary',disabled:!info.allowed})+
      '<span>'+duration(next.minutes*60)+'</span></div>':'';
    const reason=info.reason&&pending?.type!==type?'<p class="notice">'+esc(info.reason)+'</p>':'';
    modal(ability.name,button('Back to Gunboat','craftInfo',{arg:'gunboat',value:'abilities',className:'gunboat-back'})+
      '<div class="gunboat-detail"><div class="gunboat-detail-art">'+gunboatAbilityIcon(type)+'</div>'+
      '<div><p class="dialog-copy">'+esc(ability.description)+'</p><div class="gunboat-effect"><span>'+
      (locked?'Level 1 preview':'Level '+level)+'</span><strong>'+effect+'</strong></div>'+
      (next&&!locked?'<div class="gunboat-effect"><span>Level '+(level+1)+'</span><strong>'+nextEffect+'</strong></div>':'')+
      '<div class="gunboat-effect"><span>Energy cost</span><strong>'+ability.cost+' · +'+ability.reuse+' per use</strong></div></div></div>'+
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
    const level=gunboat?craft.l:landingCraftLevel(craft),tier=gunboat?currentGunboatTier():harbourTier();
    const hq=headquartersProgress(),signature=JSON.stringify([berth,craft,tier,gunboat?hq:0]);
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
      modelImage(gunboat?'harbourBoat':'landingCraft',tier,name)+'</div><div class="building-details">'+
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
    const tier=gunboat?currentGunboatTier():harbourTier(),capacityAt=gunboat?gunboatEnergy:landingDeckCapacity;
    if(!craft)return;
    if(activePanel==='craftUpgrade'&&selectedBerth===berth&&craftUpgradeInProgress&&!craft.buildEndsAt)
      return showLandingCraftInfo(berth);
    const info=landingCraftUpgradeInfo(craft,gunboat);
    const signature=JSON.stringify([berth,info,headquartersProgress(),craft.buildEndsAt]);
    if(activePanel==='craftUpgrade'&&signature===craftUpgradeSignature)return;
    selectedBerth=berth;
    craftUpgradeSignature=signature;
    craftUpgradeInProgress=!!craft.buildEndsAt;
    if(craft.buildEndsAt){
      modal(gunboat?'Gunboat refit':'Landing Craft · Berth '+berth,'<div class="craft-construction">'+modelImage(model,tier,name)+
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
    modal(header,'<div class="craft-upgrade-layout"><div class="craft-construction">'+modelImage(model,tier,name)+
      '<p class="dialog-copy">'+(gunboat?'':'Berth '+berth+' · ')+'Level '+info.level+'</p></div><div>'+
      '<table class="building-stats"><caption class="visually-hidden">'+name+' upgrade stats</caption><tbody><tr><th scope="row">'+icon(gunboat?'raidEnergy':'army',23)+
      (gunboat?'Starting energy':'Troop capacity')+'</th><td>'+capacity+(info.maxed?'':' → '+next)+'</td>'+
      (info.maxed?'':'<td><span class="stat-gain">+'+(next-capacity)+'</span></td>')+'</tr>'+
      (info.xp?'<tr><th scope="row" colspan="2">Experience points</th><td><span class="stat-gain">+'+info.xp+'</span></td></tr>':'')+
      '</tbody></table>'+
      (troopGains?'<section class="hq-unlocks"><h3>Carries more</h3><ul class="hq-unlock-grid">'+troopGains+'</ul></section>':'')+
      '</div></div>'+
      (info.maxed?'':workChoices(info,'Upgrade','upgradeCraft','instantCraftUpgrade',berth,info.level,'upgrade')),[],'harbour');
    activePanel='craftUpgrade';
    el('dialogPanel').classList.add('building-panel');
  }
  function showLandingCraft(berth){
    const craft=landingCraftAt(berth);
    if(!craft)return;
    if(craft.buildEndsAt&&!craft.upgradeTo)return showLandingCraftInfo(berth);
    const level=landingCraftLevel(craft),current=craft.squad;
    const signature=JSON.stringify([berth,level,current,state.res.gold,constructionHeadquarters(),sandboxResources,!!editSession,craft.buildEndsAt]);
    if(activePanel==='craft'&&signature===craftPanelSignature)return;
    selectedBerth=berth;craftPanelSignature=signature;

    const roster=Object.entries(landingTroops).map(([type,troop])=>{
      const count=landingSquadCapacity(type,level),quote=landingSquadQuote(craft,type,count);
      const sameType=current?.type===type,full=sameType&&current.count===count;
      const description=full?'Already loaded':quote.reason;
      const price=quote.cost?costMarkup({gold:quote.cost}):
        quote.refund?'<span>+'+number(quote.refund)+' gold back</span>':'<span>Free</span>';
      const label=sameType?'Fill craft':current?'Change troops':'Load squad';
      const status=quote.allowed?'<span>'+label+'</span>'+price:
        esc(description)+(quote.reason==='Not enough gold'?price:'');
      const card='<span class="troop-choice-art">'+troopImage(type,'troop-choice-portrait',true)+
        (count?'<span class="troop-choice-count">× '+count+'</span>':'')+'</span>'+
        '<span class="troop-choice-copy"><strong>'+esc(troop.name)+'</strong>'+
        '<span class="troop-choice-status">'+status+'</span></span>';
      const aria=troop.name+' · '+(quote.allowed?label+' with '+count+' for '+
        (quote.cost?number(quote.cost)+' gold':quote.refund?number(quote.refund)+' gold back':'free'):description);
      return '<li class="troop-choice'+(quote.allowed?'':' is-unavailable')+(sameType?' is-loaded':'')+'">'+
        button(card,'loadSquad',{arg:type,value:count,className:'troop-choice-load',disabled:!quote.allowed,aria})+
        button('','troopInfo',{arg:type,className:'troop-choice-info',icon:'info',iconSize:26,aria:'About '+troop.name})+'</li>';
    }).join('');
    modal('Choose Troops','<ul class="troop-options" aria-label="Troop types">'+roster+'</ul>',[],'harbour');
    activePanel='craft';
    el('dialogPanel').classList.add('troop-panel');
  }
  function showTroopInfo(type){
    if(!Object.hasOwn(landingTroops,type))return;
    const troop=landingTroops[type],stats=landingTroopStats(type);
    const statValue=(base,value)=>number(base)+(value>base?' <small class="stat-gain">+'+number(value-base)+'</small>':'');
    const statsRows=[
      ['Health','health',statValue(troop.health,stats.health)],
      ['Unit size','army',troop.space+(troop.space===1?' space':' spaces')],
      ['Training cost','gold',number(troop.gold)+' gold'],
      ['Training time','clock','Instant'],
      ['Movement speed','move',troop.pace],
      [troop.healing?'Heal range':'Range','raidFlare',troop.reach],
      troop.healing?['Healing / sec','raidMedkit',number(troop.healing)]:['Damage / sec','raidArtillery',statValue(troop.damage,stats.damage)],
      ...(troop.healOnHit?[['Health restored per hit','raidMedkit',number(troop.healOnHit)]]:[])
    ].map(([label,symbol,value])=>'<tr><th scope="row">'+icon(symbol,22)+esc(label)+'</th><td>'+value+'</td></tr>').join('');
    modal(troop.name,button('Back to troops','troopPicker',{arg:type,className:'troop-detail-back',icon:'arrow',iconSize:20})+
      '<div class="troop-detail"><div class="troop-detail-portrait">'+troopImage(type,'troop-detail-art')+
      '<strong class="troop-detail-level">Level 1</strong></div><div class="troop-detail-copy">'+
      '<table class="building-stats"><caption class="visually-hidden">Level 1 '+esc(troop.name)+' stats</caption>'+
      '<tbody>'+statsRows+'</tbody></table><div class="troop-detail-role"><h3>'+esc(troop.role)+'</h3>'+
      '<p>'+esc(troop.description)+'</p></div></div></div>');
    activePanel='troopInfo';
    el('dialogPanel').classList.add('troop-panel','troop-detail-panel');
  }
  function updateReinforcement(){
    const quote=landingReinforcementQuote();
    const hidden=!quote.orders.length||!!editSession;
    el('reinforceHome').hidden=el('reinforceMap').hidden=hidden;
    if(activePanel==='reinforce'){
      if(hidden)closeModal();else showReinforcement(quote);
    }
  }
  function showReinforcement(quote=landingReinforcementQuote()){
    if(!quote.orders.length||editSession)return;
    const confirmed=JSON.stringify(quote.orders),signature=JSON.stringify([confirmed,quote.reason]);
    if(activePanel==='reinforce'&&signature===reinforcementSignature)return;
    const troops=new Map();
    for(const {type,missing} of quote.orders)troops.set(type,(troops.get(type)||0)+missing);
    const list=Array.from(troops,([type,count])=>'<li class="reinforcement-troop">'+
      troopImage(type,'reinforcement-art',true)+'<span>'+esc(landingTroops[type].name)+'</span><strong>× '+number(count)+'</strong></li>').join('');
    modal('Reinforce all crafts','<p class="reinforcement-intro">Would you like to reinforce your crafts with these troops?</p>'+
      '<ul class="reinforcement-troops">'+list+'</ul>'+
      button('Reinforce'+costMarkup({gold:quote.gold},{freeLabel:'Free'}),'confirmReinforcement',{
        arg:confirmed,className:'primary reinforcement-confirm',disabled:!!quote.reason
      })+(quote.reason?'<p class="reinforcement-note">'+esc(quote.reason)+'</p>':''),[],'army');
    activePanel='reinforce';reinforcementSignature=signature;
    el('dialogPanel').classList.add('reinforcement-panel');
  }
  function storageHint(text,model){
    return '<div class="storage-hint">'+(model?'<span aria-hidden="true">'+modelImage(model)+'</span>':'')+'<p>'+esc(text)+'</p></div>';
  }
  function showResources(key){
    const amount=state.res[key],cap=resourceCaps()[key],rate=resourceRates()[key];
    const label=resourceLabels[key],unlimited=!Number.isFinite(cap);
    const producers=state.buildings.filter(b=>types[b.type].yield===key);
    const sources=producers.filter(b=>!b.buildEndsAt),market=key==='stone'&&marketBuildingLevel()>0;
    const vault=raidableResources.includes(key)?activeVault():null;
    const exposure=vault&&!sandboxResources?homeRaidExposure(key,vault):null;
    const signature=JSON.stringify([key,amount,cap,rate,producers.length,sources.map(b=>[b.type,b.l,b.storedYield]),market,sandboxResources,
      exposure?.fullReserve,exposure?.coverage,exposure?.protected,exposure?.atRisk]);
    if(activePanel==='resources'&&signature===storageSignature)return;
    activeResource=key;storageSignature=signature;
    const balance=number(amount),capacity=balance+' / '+number(cap);
    let html='<div class="resource-sheet" data-store="'+key+'"><section class="storage-card"><div class="storage-tally">'+
      '<span class="storage-art">'+icon(key,112)+'</span><div class="storage-readout"><h3>'+label+'</h3><strong class="storage-balance">'+balance+'</strong>'+
      (unlimited?'<span class="storage-unlimited"><b aria-hidden="true">∞</b> Unlimited storage</span>':'')+'</div></div>';
    if(!unlimited){
      const fill=Math.min(100,amount/cap*100);
      html+='<div class="storage-details"><div class="storage-line"><span>Storage</span><strong>'+capacity+'</strong></div>'+
        '<div class="storage-meter" role="meter" aria-label="'+label+' storage" aria-valuemin="0" aria-valuemax="'+cap+
        '" aria-valuenow="'+Math.min(cap,amount)+'" aria-valuetext="'+balance+' of '+number(cap)+'" style="--storage-fill:'+fill+'%"><i></i></div>'+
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
    }else if(unlimited){
      html+=storageHint('Earn crystals from daily quests. Spend them to finish construction and upgrades instantly.');
    }else if(key==='stone'){
      html+=storageHint('Build a Stone Quarry or clear boulders to gather stone.','rock');
    }else{
      const guides={gold:['Build a Residence or Gold Mine to earn gold.','cottage'],wood:['Build a Sawmill to produce wood.','lumber'],
        wheat:['Build a Farm to grow wheat.','farm'],iron:['Build an Iron Mine to produce iron.','ironmine']};
      html+=storageHint(...guides[key]);
    }
    if(key==='stone'&&!market)html+=storageHint('Build a Market to trade for stone.','market');
    if(market)actions.push(button('Open Marketplace','marketplace',{icon:'marketplace',iconSize:32,className:'primary full'}));
    if(unlimited||key==='stone')actions.push(button('View daily quests','dailyQuests',{icon:'flag',iconSize:34,className:'primary full'}));
    if(!unlimited)actions.push(button('View economy buildings','catalog',{arg:'economy',icon:'build',iconSize:34,className:'full'}));
    html+='<div class="storage-actions">'+actions.join('')+'</div></div>';
    modal(label+' stores',html,[],key);
    activePanel='resources';
    el('dialogPanel').classList.add('resource-panel');
  }
  function toast(text){const node=el('toast');node.textContent=text;node.classList.add('on');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>node.classList.remove('on'),3400);}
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
    if(initialized)return;initialized=true;
    applyUiSize();
    followVisualViewport();
    el('resources').innerHTML=resourceKeys.map(key=>'<button class="resource-card" data-resource="'+key+'" id="'+key+'Card" title="'+resourceLabels[key]+'"'+(key==='iron'?' hidden':'')+'>'+
      '<span class="resource-art">'+icon(key,48)+'</span><span class="resource-readout"><strong class="resource-number" id="'+key+'">0</strong>'+
      (key==='gems'?'':'<span class="resource-track" aria-hidden="true"><i id="'+key+'Track"></i></span>')+'</span></button>').join('');
    for(const key of resourceKeys)el(key+'Card').onclick=()=>showResources(key);
    fillIcons();
    window.addEventListener('resize',updateCatalogNavigation);
    reducedMotion.addEventListener('change',event=>{
      if(!event.matches)return;
      for(const [root,{visible,parts}] of uiTransitions)playTransition(root,visible,parts,false);
    });
    ArchipelagoView.init();
    const bindings={villageHome:()=>showProfileOverview(),buildButton:()=>showCatalog('economy'),dailyRewardButton:()=>showDailyReward(),settingsButton:showSettings,objectivesButton:()=>showDailyQuests(),
      reinforceHome:()=>showReinforcement(),reinforceMap:()=>showReinforcement(),
      catalogBuild:()=>showCatalog('economy'),editBuild:()=>showCatalog('economy'),
      catalogEditLayout:()=>{
        closeModal();
        A.enterEdit();
        el('layoutTools').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
      },
      close:()=>closeModal()};
    for(const[id,callback]of Object.entries(bindings))el(id).onclick=callback;
    const friendsButton=el('friendsButton');
    if(friendsButton)friendsButton.onclick=()=>FriendNetworkUI.open();
    bindActions(el('editWorkbench'));
    el('layoutTools').addEventListener('click',event=>{
      if(event.detail===0&&event.target.closest('[data-ui-action="editPaths"]')&&editInfo().pathTool)canvas.focus({preventScroll:true});
    });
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
  return {init,updateHUD,showCatalog,showBuilding,selectBuilding,selectObstacle,selectLandingCraft,selectedLandingCraft,positionSpot,showSettings,showProfileOverview,updateCloudRecovery,showArmy,showBuilders,showLandingCraft,showLandingCraftUpgrade,showMarketplace,troopImage,modal,closeModal,closeBuildingPanel,hideSelection,updatePlacement,updateEditToolbar,toast,refreshSelection,paintResourceMotion,resourceTarget,pulseResource,announceResourceChange:text=>{el('resourceStatus').textContent=text;},
    closeTroopPicker:berth=>{if(activePanel==='craft'&&selectedBerth===berth)closeModal(true);},
    animateLandingRampClose:beginLandingRampClose,
    isModalOpen,isCatalogOpen:()=>activePanel==='catalog',closeCatalog:()=>{if(activePanel==='catalog')closeModal();},costMarkup,gunboatAbilityIcon,escape:esc,duration};
})();

