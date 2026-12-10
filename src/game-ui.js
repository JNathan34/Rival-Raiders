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
  const resourceLabels={gold:'Gold',wood:'Planks',stone:'Stone',wheat:'Wheat',iron:'Iron',gems:'Crystals'};
  const statLabels={health:'Health',production:'Production',capacity:'Storage',damage:'Damage',range:'Range',troops:'Troop spaces',
    populationLimit:'Population limit',housing:'Housing',food:'People fed',builders:'Builders',statueSlots:'Active statues',statueStorage:'Stored statues',
    vaultGold:'Gold reserve',vaultMaterials:'Planks, stone and iron each',vaultProtection:'Outside protection'};
  const statIcons={health:'health',production:'collect',capacity:'stash',damage:'shield',range:'map',troops:'army',
    populationLimit:'army',housing:'home',food:'wheat',builders:'build',statueSlots:'gems',statueStorage:'stash',
    vaultGold:'gold',vaultMaterials:'stash',vaultProtection:'shield'};
  let initialized=false,buildingPanelId=null,buildingPanelSignature='',activePanel=null,activeResource='gold',previousFocus=null,toastTimeout=0,modelBatch=0,catalogCategory='economy',catalogQuery='',editSignature='',placementSignature='',livePanelSignature='';
  let spot=null,spotSignature='',spotPosition='',catalogSignature='',questSignature='',storageSignature='',populationSignature='',craftPanelSignature='';
  let selectedBerth=0,selectedTroop='infantry',squadAmount=1;
  let selectedElement='earth',elementalPanelSignature='';
  let dailyRewardSignature='';
  let stopShowroom=null;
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
    return '<button type="button" class="ui-button '+(options.className||'')+'" data-ui-action="'+esc(action)+'"'+(options.arg!==undefined?' data-ui-arg="'+esc(options.arg)+'"':'')+(options.value!==undefined?' value="'+esc(options.value)+'"':'')+(options.disabled?' disabled':'')+(options.title?' title="'+esc(options.title)+'"':'')+(options.aria?' aria-label="'+esc(options.aria)+'"':'')+'>'+(options.icon?icon(options.icon,options.iconSize||22):'')+label+'</button>';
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
    const type=types[b.type],yieldName=resourceLabels[type.yield],storedResource=resourceLabels[type.stores?.length===1?type.stores[0]:type.yield];
    const storageLabel=storedResource?storedResource+' storage':type.stores?.length>1?'Storage per resource':statLabels.capacity;
    const rows=Object.entries(current).map(([key,value])=>{
      const label=key==='production'?yieldName+' / hr':key==='capacity'?storageLabel:key==='range'?'Range (tiles)':statLabels[key];
      const delta=next?next[key]-value:0;
      const statIcon=key==='production'?type.yield:statIcons[key];
      const suffix=key==='vaultProtection'?'%':'';
      return '<tr><th scope="row">'+icon(statIcon,23)+esc(label)+'</th><td>'+number(value)+suffix+'</td>'+
        (next?'<td>'+number(next[key])+suffix+'</td><td><span class="'+(delta>0?'stat-gain':'stat-steady')+'">'+(delta>0?'+'+number(delta):'&mdash;')+'</span></td>':'')+'</tr>';
    }).join('');
    return '<table class="building-stats"><caption>Building stats</caption><thead><tr><th scope="col">Stat</th><th scope="col">Level '+b.l+'</th>'+
      (next?'<th scope="col">Level '+(b.l+1)+'</th><th scope="col">Gain</th>':'')+'</tr></thead><tbody>'+rows+'</tbody></table>';
  }
  function jobMarkup(b){
    const remaining=Math.max(0,((b.buildEndsAt||0)-Date.now())/1000),progress=Math.min(100,Math.max(0,(1-remaining*1000/(b.jobDuration||1))*100));
    const finish=finishJobInfo(b);
    return '<div class="job-card"><div class="job-head"><span>'+esc(b.upgradeTo?'Upgrading to level '+b.upgradeTo:'Construction in progress')+'</span><span data-countdown="'+b.buildEndsAt+'">'+duration(remaining)+'</span></div><div class="job-track"><i data-job-progress="'+b.buildEndsAt+'" data-job-duration="'+(b.jobDuration||1)+'" style="width:'+progress+'%"></i></div><div class="job-subtext">Your builder is working. Explore while you wait.</div><div class="job-finish" data-finish-job="'+esc(b.id)+'" data-finish-price="'+(finish.cost.gems||0)+'">'+button('<span>Finish now</span><span class="job-finish-price">'+costMarkup(finish.cost)+'</span>','finishJob',{arg:b.id,className:'full job-finish-button',disabled:!finish.allowed,title:finish.reason||'Spend crystals to finish immediately'})+'</div></div>';
  }
  function jobTicks(){
    const now=Date.now();
    document.querySelectorAll('[data-countdown]').forEach(node=>{node.textContent=duration((+node.dataset.countdown-now)/1000);});
    document.querySelectorAll('[data-job-progress]').forEach(node=>{node.style.width=Math.min(100,Math.max(0,(1-(+node.dataset.jobProgress-now)/(+node.dataset.jobDuration||1))*100))+'%';});
    document.querySelectorAll('[data-finish-job]').forEach(node=>{const b=state.buildings.find(b=>b.id===node.dataset.finishJob);if(!b)return;const info=finishJobInfo(b),button=node.querySelector('button');if(!button)return;button.disabled=!info.allowed;button.title=info.reason||'Spend crystals to finish immediately';if(+node.dataset.finishPrice!==(info.cost.gems||0)){node.dataset.finishPrice=String(info.cost.gems||0);node.querySelector('.job-finish-price').innerHTML=costMarkup(info.cost);}});
  }
  function hideSpot(){
    spot=null;spotSignature='';spotPosition='';
    setSurfaceVisible(el('spotSelection'),false,spotParts());
  }
  function hideSelection(){if(activePanel==='building')closeModal();hideSpot();}

  function spotButton(label,action,arg,art,options={}){
    const badge=options.badge?'<span class="spot-cost" aria-hidden="true">'+esc(options.badge)+'</span>':'';
    return button(badge,action,{className:'spot-button '+(options.primary?'spot-primary':''),arg,icon:art,iconSize:42,
      disabled:options.disabled,title:options.title||label,aria:options.aria||label});
  }
  function renderSpot(){
    if(!spot)return;
    const b=spot.kind==='building'?getBuilding(spot.id):null;
    const node=spot.kind==='obstacle'?obstacleById(spot.id):null;
    if(b?.stored||(!b&&!node)){hideSpot();return;}
    let name,detail,actions,signature;
    if(b){
      const type=types[b.type],resource=!editSession&&!b.buildEndsAt&&type.yield;
      const collectReason=resource&&(state.res[resource]>=resourceCaps()[resource]?'Storage is full':
        state.buildings.some(other=>types[other.type].yield===resource&&other.storedYield>0&&!other.buildEndsAt)?'':'Nothing to collect');
      const finish=b.buildEndsAt?finishJobInfo(b):null,canPreviewUpgrade=!editSession&&!finish&&!b.statue&&b.l<buildingLevelCap(b.type);
      const workshop=b.type==='sculptor'||b.type==='statuestorage';
      name=type.name;
      detail=b.statue?statueTiers[b.statue.tier].name+' · +'+statueBonus(b.statue)+'%':
        'Level '+b.l+(b.buildEndsAt?' · '+duration((b.buildEndsAt-Date.now())/1000):'');
      if(b.type==='sculptor'&&state.elemental.craft)detail+=state.elemental.craft.endsAt<=Date.now()?' · Statue ready':' · Carving';
      signature=JSON.stringify([b.id,detail,collectReason,finish?.allowed,canPreviewUpgrade,!!editSession,b.r]);
      if(signature===spotSignature){positionSpot();return;}
      actions=canPreviewUpgrade?spotButton('Upgrade','buildingUpgrade',b.id,'spotUpgrade',{primary:true}):
        spotButton('Details','buildingInfo',b.id,'info',{primary:!resource&&!editSession});
      if(workshop&&!editSession&&(!finish||b.upgradeTo)){
        actions+=spotButton(b.type==='sculptor'?'Carve statues':'Stored statues','openElemental',b.type,b.type==='sculptor'?'gems':'stash',{primary:!canPreviewUpgrade});
      }
      if(editSession){
        actions+=spotButton('Move','move',b.id,'move',{primary:true});
        if(b.type!=='hq')actions+=spotButton('Store','stash',b.id,'stash');
        if(type.rotatable)actions+=spotButton('Rotate','rotate',undefined,'rotate');
      }else if(finish){
        actions+=spotButton('Finish','finishJob',b.id,'clock',{disabled:!finish.allowed,title:finish.reason});
      }else if(resource){
        const label='Collect all '+resourceLabels[resource].toLowerCase();
        actions+=spotButton(label,'collect',b.id,resource,{disabled:!!collectReason,title:collectReason,aria:collectReason?label+' · '+collectReason:label});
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
  function selectSpot(kind,id){
    if(!id){hideSelection();return;}
    const changed=spot&&(spot.kind!==kind||spot.id!==id);
    if(changed&&activePanel==='building')closeModal();
    spot={kind,id};renderSpot();
  }
  function selectBuilding(b){selectSpot('building',b?.id);}
  function selectObstacle(node){selectSpot('obstacle',node?.id);}
  function positionSpot(){
    if(!spot)return;
    const root=el('spotSelection'),label=el('spotLabel'),group=el('spotActions');
    const isBuilding=spot.kind==='building';
    const value=isBuilding?getBuilding(spot.id):obstacleById(spot.id);
    if(!value||selection){setSurfaceVisible(root,false,spotParts(),false);return;}
    const type=value.type,[a,b]=iso(value.x,value.y);
    const model=objectModelSprite({type,l:value.l||value.variant||1,building:isBuilding?value:undefined});
    const factor=isBuilding?1:nodeScale(value);
    const zoom=interfaceZoom(),uiWidth=width/zoom,uiHeight=height/zoom;
    const x=(width/2+(a+camera.x)*scale)/zoom;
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
    const labelCenter=isBuilding?x:x+(model.x+model.w*.5)*factor*scale/zoom;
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
    el('dialogTools').hidden=true;el('dialogTools').innerHTML='';
    const titleIcon=el('dialogIcon');
    titleIcon.hidden=!headingIcon;titleIcon.innerHTML=headingIcon?icon(headingIcon,46):'';
    el('paneltitle').textContent=title;el('panelbody').innerHTML=html;el('panelbody').scrollTop=savedScroll;
    const footer=el('dialogFooter');footer.hidden=!buttons.length;
    footer.innerHTML=buttons.map((b,i)=>'<button type="button" class="ui-button '+(b.primary?'primary ':b.danger?'danger ':'')+'" data-modal-index="'+i+'"'+(b.disabled?' disabled':'')+'>'+ (b.icon?icon(b.icon,22):'')+esc(b.label)+'</button>').join('');
    footer.querySelectorAll('[data-modal-index]').forEach(node=>{node.onclick=()=>{const b=buttons[+node.dataset.modalIndex];if(!b||b.disabled)return;closeModal();if(b.onClick)b.onClick();};});
    el('hudRoot').inert=true;
    el('archipelago').inert=true;
    el('resources').inert=true;
    const parts=[[panel,sheet?motion.sheet:motion.dialog]];
    if(!wasOpen)setSurfaceVisible(overlay,true,parts);
    else if(!samePanel)playTransition(overlay,true,changedPresentation?parts:[[panel,motion.swap]]);
    if(!samePanel)GameAudio.play('tap');
    bindActions(el('panelbody'));hydrateModels(el('panelbody'));
    requestAnimationFrame(()=>{if(dialogRevision!==revision||!isModalOpen())return;const matching=focusAction?Array.from(el('panelbody').querySelectorAll('[data-ui-action]')).find(n=>n.dataset.uiAction===focusAction&&n.dataset.uiArg===focusArg&&!n.disabled):null;const target=matching||(samePanel&&focused?.isConnected?focused:el('close'));target.focus({preventScroll:true});});
  }
  function closeModal(){
    if(!isModalOpen())return;
    stopShowroom?.();stopShowroom=null;
    const overlay=el('overlay'),preset=overlay.classList.contains('catalog-open')?motion.sheet:motion.dialog;
    activePanel=null;modelBatch++;dialogRevision++;
    el('hudRoot').inert=ArchipelagoView.opened();
    el('archipelago').inert=false;
    el('resources').inert=false;
    if(previousFocus?.focus){
      const actions=Array.from(el('spotActions').querySelectorAll('button')).filter(node=>!node.disabled&&node.dataset.uiArg===previousFocus.dataset.uiArg);
      const focus=previousFocus.isConnected&&!previousFocus.disabled?previousFocus:actions.find(node=>node.dataset.uiAction===previousFocus.dataset.uiAction)||actions[0];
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
      if(name==='villageProfile'){showVillageProfile();return;}
      if(name==='quality'){A.setQuality(arg);showSettings();return;}
      if(name==='motion'){A.setMotion(!ambientMotion);showSettings();return;}
      if(name==='toggleSandbox'){A.toggleSandbox();showSettings();return;}
      if(name==='builders'){showBuilders();return;}
      if(name==='population'){showPopulation();return;}
      if(name==='army'){showArmy();return;}
      if(name==='previewSquad'){showLandingCraft(selectedBerth,arg);return;}
      if(name==='squadAmount'){showLandingCraft(selectedBerth,selectedTroop,squadAmount+Number(arg));return;}
      if(name==='loadSquad'){A.loadLandingSquad(selectedBerth,selectedTroop,squadAmount);return;}
      if(name==='unloadSquad'){A.loadLandingSquad(selectedBerth,'',0);return;}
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
          showBuilding(b);
          requestAnimationFrame(()=>{
            if(activePanel==='building'&&buildingPanelId===arg){
              const upgrade=el('panelbody').querySelector('.upgrade-start');
              if(upgrade&&!upgrade.disabled)upgrade.focus({preventScroll:true});
            }
          });
        }
        return;
      }
      if(name==='upgrade'){A.upgrade(arg,+node.getAttribute('value'));return;}
      if(name==='collectResource'){if(A.collectResource(arg))closeModal();return;}
      if(name==='collectAll'){closeModal();A.collectAll();return;}
      if(name==='dailyQuests'){showDailyQuests();return;}
      if(name==='claimDailyQuest'||name==='claimPreviousQuests'||name==='claimDailyReward'){
        // The board redraws after the claim, so capture the button before mutating it.
        const rect=node.getBoundingClientRect();
        const origin=rect.width&&rect.height?[rect.left+rect.width/2,rect.top+rect.height/2]:null;
        A[name](arg,origin);return;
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
    const badge=el('villageHome'),levelText=playerLevelText(level),previewRank=el('profilePlayerLevel');
    el('playerLevel').textContent=levelText;
    if(previewRank)previewRank.textContent=levelText;
    el('villageName').textContent=name;
    el('playerUsername').textContent=username;
    badge.setAttribute('aria-label','Customize '+name+'. '+username+', player level '+number(level));
    badge.title=name+' · '+username+' · Player level '+number(level);
    el('world').setAttribute('aria-label',name+' village. Drag to explore. Select a building or the harbour to manage it.');
    el('loadingTitle').textContent='Loading '+name;
    document.title='Rival Raiders · '+name;
    paintCrest(el('villageEmblem'),el('villageCrest'),crest,color);
    const builders=builderInfo();
    el('modePill').hidden=!editSession;
    el('sandboxPill').hidden=!sandboxResources;
    const quests=ensureDailyQuests();
    el('goalDot').hidden=!state.pendingMilestones.length&&!quests.quests.some(dailyQuestReady);
    updateQuestNotice(quests);
    const reward=dailyRewardInfo(Date.now(),caps.gold);
    el('dailyRewardDot').hidden=reward.claimed;
    el('dailyRewardButton').setAttribute('aria-label',reward.claimed?'Daily reward, claimed':reward.missingGold?'Daily reward, needs storage space':'Daily reward, ready to claim');
    ArchipelagoView.update();
    if(activePanel==='dailyQuests')showDailyQuests(quests);
    jobTicks();
    if(activePanel==='dailyReward')showDailyReward(reward);
    if(activePanel==='sculptor'||activePanel==='statuestorage')showElemental(activePanel);
    const panelSignature=JSON.stringify([state.res,state.level,sandboxResources,builders,armyInfo(),state.buildings.map(b=>[b.id,b.l,!!b.buildEndsAt,b.storedYield||0]),state.landingCraft]);
    if(activePanel&&panelSignature!==livePanelSignature){
      livePanelSignature=panelSignature;
      if(activePanel==='catalog')renderCatalog();
      else if(activePanel==='army')showArmy();
      else if(activePanel==='builders')showBuilders();
      else if(activePanel==='population')showPopulation();
      else if(activePanel==='resources')showResources(activeResource);
      else if(activePanel==='craft')showLandingCraft(selectedBerth,selectedTroop,squadAmount);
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
    const size=width+'×'+height+'@'+uiSize+':'+el('ironCard').hidden;
    if(size!==resourceTargetSize){
      resourceTargets.clear();resourceTargetSize=size;
    }
    if(!resourceTargets.has(type)){
      const art=el(type+'Card')?.querySelector('.resource-art'),r=art?.getBoundingClientRect?.();
      if(!r?.width)return null;
      resourceTargets.set(type,[r.left+r.width*.5,r.top+r.height*.5]);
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
      constructionHeadquarters()<13?'Statue Storage unlocks at HQ 13':'Build Statue Storage to keep statues in reserve';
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
  function showBuilding(b){
    if(!b||b.stored)return;
    if(b.statue){showDeployedStatue(b);return;}
    const type=types[b.type],up=upgradeInfo(b),held=Math.floor(b.storedYield||0),editing=!!editSession;
    const affordability=Object.entries(up.cost).map(([key,value])=>afford({[key]:value}));
    const signature=JSON.stringify([b.id,b.l,b.buildEndsAt,b.upgradeTo,held,editing,up.reason,affordability]);
    if(activePanel==='building'&&signature===buildingPanelSignature)return;

    const targetLevel=b.upgradeTo||(!up.busy&&!up.maxed?up.nextLevel:null);
    const next=targetLevel?up.next:null;
    const previewLevel=targetLevel||b.l;
    const previewLabel=b.upgradeTo?'Upgrade in progress':targetLevel?'Next level':'Current model';
    const stage='<div class="building-stage">'+modelImage(b.type,previewLevel,type.name+' at level '+previewLevel)+
      '<div class="building-preview-label">'+previewLabel+'<strong>Level '+previewLevel+'</strong></div>'+
      (targetLevel?'<div class="building-current">'+modelImage(b.type,b.l,type.name+' at level '+b.l)+'<span>Level '+b.l+'</span></div>':'')+'</div>';
    let upgrade='';
    if(up.busy)upgrade=jobMarkup(b);
    else if(up.maxed&&buildingLevelCap(b.type)>1)upgrade='<div class="building-max">'+icon('check',24)+'<strong>Maximum level reached</strong></div>';
    else if(!up.maxed)upgrade='<div class="building-upgrade"><div class="building-upgrade-price"><h3>Upgrade cost</h3>'+costMarkup(up.cost)+'</div>'+
      '<div class="building-upgrade-time">'+icon('clock',21)+'<span><small>Build time</small><strong>'+duration(up.seconds)+'</strong></span></div>'+
      button('Upgrade to level '+up.nextLevel,'upgrade',{arg:b.id,value:b.l,icon:'upgrade',className:'primary upgrade-start',disabled:!up.allowed})+
      (!up.allowed?'<p class="requirement-note">'+esc(up.reason)+'</p>':'')+'</div>';

    let actions=b.type==='hq'&&!editing?button('Population','population',{icon:'army'}):'';
    if(!editing&&['sculptor','statuestorage'].includes(b.type)&&(!up.busy||b.upgradeTo)){
      actions+=button(b.type==='sculptor'?'Carve statues':'Stored statues','openElemental',{arg:b.type,icon:b.type==='sculptor'?'gems':'stash',className:'primary'});
    }
    if(editing){
      if(b.type!=='hq')actions+=button('Store','stash',{arg:b.id,icon:'stash'});
      if(type.rotatable)actions+=button('Rotate','rotate',{icon:'rotate'});
    }
    const output=type.yield?'<div class="building-output">'+icon(type.yield,22)+'<span><strong>'+number(held)+'</strong> '+resourceLabels[type.yield].toLowerCase()+' ready</span>'+
      button('Collect all','collect',{arg:b.id,className:'gold',disabled:!held||up.busy,aria:'Collect all '+resourceLabels[type.yield].toLowerCase()})+'</div>':'';
    const headingIcon=type.yield||type.stores?.[0]||
      (b.type==='radar'?'map':type.category==='defense'?'shield':type.category==='army'?'army':'home');
    const buildingTools=output||actions?'<div class="building-tools">'+output+(actions?'<div class="building-actions">'+actions+'</div>':'')+'</div>':'';
    modal(type.name,'<div class="building-overview">'+stage+'<div class="building-details"><p class="building-description">'+esc(type.description)+'</p>'+
      buildingStatsTable(b,up.current,next)+upgrade+'</div></div>'+buildingTools,[],headingIcon);
    activePanel='building';buildingPanelId=b.id;buildingPanelSignature=signature;
    el('dialogPanel').classList.add('building-panel');
  }
  function refreshSelection(){
    if(spot)renderSpot();
    if(activePanel!=='building')return;
    const b=getBuilding(buildingPanelId);
    if(b&&!b.stored)showBuilding(b);else closeModal();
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
    const grid=el('buildGrid'),savedScroll=resetScroll?0:grid.scrollLeft;
    if(resetScroll)grid.scrollLeft=0;
    const focusType=document.activeElement?.dataset?.build;
    const entries=Object.entries(types).filter(([type])=>type!=='hq'&&activeBuildingType(type));
    entries.push(['landingCraft',landingCraftCatalog]);
    const list=entries
      .filter(([,t])=>catalogQuery?(t.name+' '+t.description).toLowerCase().includes(catalogQuery):t.category===catalogCategory)
      .map(([type,t])=>({type,t,info:buildInfo(type)}));
    const signature=JSON.stringify(list.map(({type,info})=>[type,info.reason,info.count,info.maxCount,info.locked,Object.entries(info.cost).map(([key,n])=>afford({[key]:n}))]));
    if(signature===catalogSignature){updateCatalogNavigation();return;}
    catalogSignature=signature;
    grid.classList.toggle('is-empty',!list.length);
    grid.innerHTML=list.length?list.map(({type,t,info})=>{
      const locked=info.locked;
      const status=info.allowed?'':('<span class="build-status">'+icon(locked?'lock':info.reason==='All builders are busy'?'clock':'info',17)+esc(info.reason)+'</span>');
      const countLabel=type==='landingCraft'?'Berths':'Built';
      const label=t.name+'. '+t.description+' '+costText(info.cost)+'. Build time '+duration(info.seconds)+'. '+countLabel+' '+info.count+' of '+info.maxCount+'. '+info.reason;
      return '<button type="button" class="build-card'+(locked?' is-locked':'')+'" data-build="'+type+'"'+(!info.allowed?' disabled':'')+' aria-label="'+esc(label)+'">'+
        '<span class="build-art">'+modelImage(type,1,t.name,true)+'</span>'+
        '<span class="build-card-copy"><strong class="build-title">'+esc(t.name)+'</strong><span class="build-description">'+esc(t.description)+'</span>'+
        '<span class="build-order">'+(locked?status:costMarkup(info.cost)+status)+'</span>'+
        '<span class="build-details"><span>'+icon('clock',16)+duration(info.seconds)+'</span><span>'+countLabel+' '+info.count+' / '+info.maxCount+'</span></span></span></button>';
    }).join(''):'<div class="catalog-empty" role="status">No matches for this search.</div>';
    for(const card of grid.querySelectorAll('[data-build]'))card.onclick=()=>{if(!card.disabled)A.build(card.dataset.build);};
    hydrateModels(grid);
    grid.scrollLeft=savedScroll||0;
    if(focusType){const target=grid.querySelector('[data-build="'+focusType+'"]');if(target&&!target.disabled)target.focus({preventScroll:true});}
    updateCatalogNavigation();
  }
  function updatePlacement(){
    const info=placementInfo(),bar=el('placementBar');
    document.body.classList.toggle('is-placing',!!info.active);
    setSurfaceVisible(bar,!!info.active);
    if(!info.active){placementSignature='';return;}
    const signature=JSON.stringify(info);if(signature===placementSignature)return;placementSignature=signature;
    el('placementBar').classList.toggle('is-invalid',info.pending&&!info.valid);
    let help='Choose a spot, then confirm construction.';
    if(!info.valid)help=info.reason;
    else if(info.wall)help='Drag a line to place walls.';
    else if(info.moving)help='Drag and release, or tap a tile.';
    const controls=(info.canRotate?button('','rotate',{icon:'rotate',className:'icon-only',aria:'Rotate building',title:'Rotate'}):'')+
      button('','cancelPlacement',{icon:'close',className:'icon-only',aria:'Cancel placement',title:'Cancel'})+
      (info.moving?'':button(info.wall?'Build':'Confirm','confirm',{icon:'check',className:'primary',disabled:!info.valid||!info.pending,aria:'Confirm '+(info.wall?info.count+' wall segments':'building placement')}));
    el('placementBar').innerHTML='<div class="placement-copy"><strong>'+esc(info.moving?'Move '+info.name:info.wall?'Place '+info.name:info.name)+'</strong><p>'+esc(help)+'</p>'+(info.moving?'':'<div class="placement-meta">'+(info.wall?'<span class="placement-count">'+info.count+' segment'+(info.count===1?'':'s')+'</span>':'')+costMarkup(info.cost)+'</div>')+'</div><div class="placement-actions">'+controls+'</div>';
    bindActions(el('placementBar'));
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
  let settingsTab='village';
  function showSettings(){
    const tabs=['Village','Display','Audio','Advanced'].map(label=>{
      const section=label.toLowerCase();
      return '<button type="button" data-settings-tab="'+section+'" aria-pressed="'+(settingsTab===section)+'">'+label+'</button>';
    }).join('');
    modal('Settings',
      '<div class="settings-navigation" role="group" aria-label="Settings sections">'+tabs+'</div>'+
      '<div class="settings-board" data-settings-active="'+settingsTab+'"><section class="settings-section" data-settings-section="village" aria-labelledby="settingsVillage"><h3 id="settingsVillage">Village</h3><div class="village-settings">'+
      button('<span>Customize village<small>Names and crest</small></span>','villageProfile',{icon:state.profile.crest,iconSize:38,className:'settings-tile village-customize'})+
      button('Edit layout','enterEdit',{icon:'edit',iconSize:29,className:'settings-tile',disabled:!!editSession})+
      button('Collect all','collectAll',{icon:'collect',iconSize:29,className:'settings-tile'})+
      button('Builders','builders',{icon:'build',iconSize:29,className:'settings-tile'})+
      button('Village guard','army',{icon:'army',iconSize:29,className:'settings-tile'})+
      button('Population','population',{icon:'home',iconSize:29,className:'settings-tile population-entry'})+
      button('<span>Building showroom<small>Preview every level</small></span>','showroom',{icon:'map',iconSize:34,className:'settings-tile showroom-entry'})+'</div></section>'+
      '<section class="settings-section display-section" data-settings-section="display" aria-labelledby="settingsDisplay"><h3 id="settingsDisplay">Island display</h3>'+
      '<div class="setting-card"><div class="setting-label">'+icon('map',33)+'<h4 id="graphicsLabel">Graphics quality</h4></div>'+
      '<div class="quality-options" role="group" aria-labelledby="graphicsLabel">'+buttonQuality('balanced','Balanced')+buttonQuality('high','High')+'</div></div>'+
      '<div class="setting-card motion-card"><div class="setting-label">'+icon('wave',33)+'<div><h4 id="motionLabel">Island animation</h4><p>Scenery, workers and defenses</p></div></div>'+
      settingToggle('motion','motionLabel',ambientMotion)+'</div>'+
      '<div class="setting-card ui-size-card"><div class="setting-label">'+icon('move',33)+'<label for="uiSizeSlider">UI size</label></div>'+
      '<output id="uiSizeValue" for="uiSizeSlider">'+uiSize+'%</output>'+
      '<div class="ui-size-control"><input id="uiSizeSlider" type="range" min="'+MIN_UI_SIZE+'" max="'+MAX_UI_SIZE+'" step="'+UI_SIZE_STEP+
      '" value="'+uiSize+'" aria-valuetext="'+uiSize+'%"><div class="ui-size-ticks" aria-hidden="true"><span>'+MIN_UI_SIZE+'%</span><span>'+DEFAULT_UI_SIZE+'%</span><span>'+MAX_UI_SIZE+'%</span></div></div></div></section>'+
      '<section class="settings-section audio-section" data-settings-section="audio" aria-labelledby="settingsAudio"><h3 id="settingsAudio">Audio</h3><div class="audio-options">'+
      volumeControl('music','Music')+volumeControl('effects','Sound effects')+'</div></section>'+
      '<section class="settings-section advanced-section" data-settings-section="advanced" aria-labelledby="settingsAdvanced"><h3 id="settingsAdvanced">Advanced</h3><div class="advanced-options">'+
      '<div class="setting-card sandbox-card"><div class="setting-label">'+icon('gems',33)+'<div><h4 id="sandboxLabel">Unlimited resources</h4><p>Free spending and all build unlocks for this session. Village changes are saved.</p></div></div>'+
      settingToggle('toggleSandbox','sandboxLabel',sandboxResources)+'</div>'+
      button('Start a new village','newVillage',{icon:'reset',iconSize:29,className:'danger reset-village'})+
      '</div></section></div>',[],'settings');
    activePanel='settings';el('dialogPanel').classList.add('settings-panel');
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
      if(channel==='effects')control.onchange=()=>GameAudio.play('tap');
    }
  }
  function showShowroom(){
    const levels=Array.from({length:MAX_BUILDING_LEVEL},(_,index)=>index+1);
    const entries=Object.entries(types).filter(([type])=>activeBuildingType(type));
    const levelOptions=cap=>levels.slice(0,cap).map(level=>'<option value="'+level+'">Level '+level+'</option>').join('');
    modal('Building showroom',
      '<div class="showroom-controls"><label>Building <select id="showroomFilter"><option value="">All buildings</option>'+
      entries.map(([key,type])=>'<option value="'+key+'">'+esc(type.name)+'</option>').join('')+
      '</select></label><label>Jump to level <select id="showroomLevel">'+levelOptions(MAX_BUILDING_LEVEL)+
      '</select></label>'+button('Settings','settings',{className:'showroom-back'})+'</div>'+
      '<div id="showroomMap" class="showroom-map" role="region" aria-label="Building model map" tabindex="0"></div>');
    activePanel='showroom';
    el('overlay').classList.add('showroom-open');
    el('dialogPanel').classList.add('showroom-panel');
    const map=el('showroomMap'),jump=el('showroomLevel'),filter=el('showroomFilter');
    let observer,frame=0,queue=new Set();
    function stop(){
      observer?.disconnect();
      if(frame)cancelAnimationFrame(frame);
      frame=0;queue.clear();
    }
    function paint(){
      frame=0;
      const img=queue.values().next().value;
      if(!img)return;
      queue.delete(img);img.src=showroomArt(img.dataset.showroomType,+img.dataset.showroomLevel);
      if(queue.size)frame=requestAnimationFrame(paint);
    }
    function enqueue(img){
      if(!img.getAttribute('src'))queue.add(img);
      if(queue.size&&!frame)frame=requestAnimationFrame(paint);
    }
    function goToLevel(){
      const section=el('showroom-stage-'+jump.value);
      if(section){
        map.scrollTop=section.offsetTop;
        if(!observer){
          queue.clear();
          section.querySelectorAll('img[data-showroom-type]').forEach(enqueue);
        }
      }
    }
    function layout(){
      stop();map.classList.toggle('showroom-compare',!!filter.value);
      const cap=filter.value?buildingLevelCap(filter.value):MAX_BUILDING_LEVEL;
      const target=Math.min(Number(jump.value)||1,cap);
      jump.innerHTML=levelOptions(cap);jump.value=String(target);
      const visible=filter.value?entries.filter(([key])=>key===filter.value):entries;
      map.innerHTML=levels.slice(0,cap).map(level=>
        '<section class="showroom-stage" id="showroom-stage-'+level+'" aria-labelledby="showroom-heading-'+level+'">'+
        '<h3 id="showroom-heading-'+level+'">Level '+level+'</h3><div class="showroom-plots">'+visible.filter(([key])=>level<=buildingLevelCap(key)).map(([key,type])=>
          '<figure class="showroom-plot"><div class="showroom-ground"><img data-showroom-type="'+key+
          '" data-showroom-level="'+level+'" alt="" draggable="false"></div><figcaption>'+esc(type.name)+'</figcaption></figure>'
        ).join('')+'</div></section>'
      ).join('');
      if(typeof IntersectionObserver==='function'){
        observer=new IntersectionObserver(changes=>{
          for(const {target,isIntersecting} of changes){
            if(isIntersecting)enqueue(target);
            else queue.delete(target);
          }
        },{root:map,rootMargin:'110px'});
        map.querySelectorAll('img[data-showroom-type]').forEach(img=>observer.observe(img));
      }
      goToLevel();
    }
    jump.onchange=goToLevel;
    filter.onchange=layout;
    stopShowroom=stop;
    layout();
  }
  function settingToggle(action,label,enabled){
    return '<button type="button" class="motion-toggle" data-ui-action="'+action+'" role="switch" aria-labelledby="'+label+'" aria-checked="'+String(!!enabled)+'">'+
      '<span class="toggle-track" aria-hidden="true"></span><span>'+(enabled?'On':'Off')+'</span></button>';
  }
  function buttonQuality(value,label){
    const chosen=qualityMode===value;
    return '<button type="button" class="quality-choice" data-ui-action="quality" data-ui-arg="'+value+'" aria-pressed="'+chosen+'">'+(chosen?icon('check',21):'')+label+'</button>';
  }
  function paintCrest(emblem,face,crest,color){
    emblem.dataset.crestColor=color;
    if(face.dataset.crest!==crest){
      face.innerHTML=icon(crest,52);
      face.dataset.crest=crest;
    }
  }
  function showVillageProfile(){
    const current=state.profile;
    const choices=(options,key,selected,render)=>Object.entries(options).map(([value,label])=>
      '<label class="profile-choice"><input type="radio" name="'+key+'" value="'+value+'"'+(value===selected?' checked':'')+'><span>'+
      render(value)+'<span>'+label+'</span></span></label>').join('');
    modal('Customize village','<form id="villageProfile" novalidate>'+
      '<div class="profile-intro"><div class="profile-preview">'+
      '<span class="village-emblem" id="profileEmblem"><span class="crest-face" id="profileCrest"></span><span class="village-rank" id="profilePlayerLevel" aria-hidden="true">'+playerLevelText(playerLevel())+'</span></span>'+
      '<div class="profile-preview-copy"><strong id="profilePreviewName"></strong><small id="profilePreviewUsername"></small></div></div>'+
      '<div class="profile-fields"><div class="profile-name"><label for="profileName">Village name</label>'+
      '<input type="text" id="profileName" value="'+esc(current.name)+'" maxlength="'+VILLAGE_NAME_LIMIT+'" required autocomplete="off" aria-describedby="profileNameLimit profileError">'+
      '<small id="profileNameLimit" class="profile-limit">'+VILLAGE_NAME_LIMIT+' characters max</small>'+
      '<p id="profileError" class="profile-error" role="alert" hidden></p></div>'+
      '<div class="profile-name"><label for="profileUsername">Username</label>'+
      '<input type="text" id="profileUsername" value="'+esc(current.username)+'" maxlength="'+PROFILE_NAME_LIMIT+'" required autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="profileUsernameError">'+
      '<p id="profileUsernameError" class="profile-error" role="alert" hidden></p></div></div></div>'+
      '<fieldset class="profile-fieldset"><legend>Crest symbol</legend><div class="crest-grid">'+
      choices(villageCrests,'crest',current.crest,value=>icon(value,36))+'</div></fieldset>'+
      '<fieldset class="profile-fieldset"><legend>Crest colour</legend><div class="crest-colors">'+
      choices(villageColors,'color',current.color,value=>'<i class="crest-swatch" data-crest-color="'+value+'"></i>')+'</div></fieldset>'+
      '<p id="profileSaveError" class="profile-error" role="alert" hidden></p>'+
      '<div class="profile-actions">'+button('Cancel','close')+'<button type="submit" class="ui-button primary">Save village</button></div></form>');
    activePanel='villageProfile';el('dialogPanel').classList.add('profile-panel');
    const form=el('villageProfile'),nameInput=el('profileName'),usernameInput=el('profileUsername'),saveError=el('profileSaveError');
    const fields=[
      {key:'name',input:nameInput,error:el('profileError'),message:'Enter a village name.'},
      {key:'username',input:usernameInput,error:el('profileUsernameError'),message:'Enter a username.'}
    ];
    const draft=()=>({
      name:normalizeProfileName(nameInput.value),
      username:normalizeProfileName(usernameInput.value),
      crest:form.querySelector('input[name="crest"]:checked').value,
      color:form.querySelector('input[name="color"]:checked').value
    });
    function updatePreview(){
      const {name,username,crest,color}=draft();
      el('profilePreviewName').textContent=name||current.name;
      el('profilePreviewUsername').textContent=username||current.username;
      paintCrest(el('profileEmblem'),el('profileCrest'),crest,color);
    }
    form.oninput=event=>{
      const field=fields.find(({input})=>input===event.target);
      if(field){field.error.hidden=true;field.input.removeAttribute('aria-invalid');}
      saveError.hidden=true;
      updatePreview();
    };
    form.onchange=updatePreview;
    form.onsubmit=event=>{
      event.preventDefault();
      const next=draft();
      const nameTooLong=!validVillageNameLength(next.name,current.name);
      const invalid=fields.find(({key})=>!next[key]||(key==='name'&&nameTooLong));
      if(invalid){
        invalid.error.textContent=next[invalid.key]?'Use '+VILLAGE_NAME_LIMIT+' characters or fewer.':invalid.message;
        invalid.error.hidden=false;
        invalid.input.setAttribute('aria-invalid','true');invalid.input.focus();return;
      }
      if(!A.setVillageProfile(next)){
        saveError.textContent='Your browser could not save the village profile.';saveError.hidden=false;return;
      }
      closeModal();toast('Village updated');
    };
    updatePreview();
  }
  function showArmy(){
    const info=armyInfo(),full=info.count>=info.capacity,can=!full&&afford(info.cost)&&!editSession;
    modal('Your village guard','<div class="army-hero">'+icon('army',78)+'<div><h3>'+esc(state.profile.name)+' Guard</h3><div class="army-count">'+info.count+' <small>/ '+info.capacity+' troops</small></div><p>Barracks and army camps provide troop spaces.</p></div></div><p class="notice">Train guards and grow your army capacity. This build focuses on developing your village; battles are not playable yet.</p><div class="army-cost"><span>Train one guard</span>'+costMarkup(info.cost)+'</div>'+button('Train a guard','train',{icon:'army',className:'primary full large',disabled:!can})+(!can?'<p class="requirement-note">'+esc(editSession?'Save your layout before training':full?'Your army is full. Build or upgrade barracks and camps.':'Not enough resources')+'</p>':'')+'<div class="section-heading"></div>'+button('View army buildings','catalog',{arg:'army',icon:'build',className:'full'}));
    activePanel='army';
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
      '<ul class="daily-reward-prizes" aria-label="Chest rewards">'+items+'</ul></div>'+action+next,[],'dailyChest');
    activePanel='dailyReward';
    el('dialogPanel').classList.add('daily-reward-panel');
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
    return level<=buildingLevelCap('hq')?'Next builder at Headquarters level '+level+'.':'All builder slots unlocked.';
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
    for(const craft of state.landingCraft){
      if(craft.buildEndsAt>now)jobs.push('<div class="section-heading"><h3>Landing craft</h3><small>Berth '+craft.berth+'</small></div><div class="job-card">'+landingCraftProgress(craft)+'</div>');
    }
    modal('The builders’ lodge','<div class="army-hero">'+icon('build',72)+'<div><h3>Ready to build</h3><div class="army-count">'+info.free+' <small>/ '+info.total+' available</small></div><p>'+nextBuilderMessage(info.total)+'</p></div></div>'+(jobs.length?'<div class="section-heading"><h3>Work in progress</h3></div>'+jobs.join(''):'<p class="notice">Your builders are ready for a new project.</p>')+button('Choose your next building','catalog',{icon:'build',className:'primary full large'}));
    activePanel='builders';
  }
  function landingCraftProgress(craft){
    const remaining=Math.max(0,craft.buildEndsAt-Date.now()),total=craft.jobDuration||landingCraftSeconds*1000;
    const progress=Math.max(0,1-remaining/total)*100;
    return '<div class="job-head"><span>Under construction</span><span data-countdown="'+craft.buildEndsAt+'">'+duration(remaining/1000)+'</span></div>'+
      '<div class="job-track"><i data-job-progress="'+craft.buildEndsAt+'" data-job-duration="'+total+'" style="width:'+progress+'%"></i></div>';
  }
  function troopImage(type,className){
    const model=landingTroopSprite(type);
    model.url ||= model.cv.toDataURL('image/png');
    return '<img class="'+className+'" src="'+model.url+'" alt="">';
  }
  function showLandingCraft(berth,choice=null,count=null){
    const craft=landingCraftAt(berth);
    if(!craft)return;
    const capacity=landingCraftCapacity(),current=craft.squad,loaded=current?landingTroops[current.type]:null;
    const type=choice||current?.type||'infantry',troop=landingTroops[type];
    const troopStats=landingTroopStats(type);
    const max=Math.floor(capacity/troop.space);
    const affordable=sandboxResources?max:Math.floor((state.res.gold+(current?.paid||0))/troop.gold);
    count=Math.max(1,Math.min(max,count??(current?.type===type?current.count:Math.min(max,affordable))));
    const signature=JSON.stringify([berth,type,count,craft,state.res.gold,state.level,sandboxResources,!!editSession]);
    if(activePanel==='craft'&&signature===craftPanelSignature)return;
    selectedBerth=berth;selectedTroop=type;squadAmount=count;craftPanelSignature=signature;
    if(craft.buildEndsAt){
      modal('Landing Craft · Berth '+berth,'<div class="craft-construction">'+modelImage('landingCraft',1,'Landing Craft')+
        '<div class="job-card">'+landingCraftProgress(craft)+'</div></div>',[],'harbour');
    }else{
      const used=loaded?loaded.space*current.count:0;
      const quote=landingSquadQuote(craft,type,count),release=landingSquadQuote(craft,'',0);
      const roster=Object.entries(landingTroops).map(([key,unit])=>{
        const locked=constructionHeadquarters()<unit.unlock,selected=type===key;
        const requirement='Headquarters level '+unit.unlock;
        const meta=locked?icon('lock',15)+esc('HQ '+unit.unlock):icon('army',16)+unit.space+' / troop';
        return '<button type="button" class="troop-option'+(locked?' is-locked':'')+'" data-ui-action="previewSquad" data-ui-arg="'+key+
          '" aria-pressed="'+selected+'" aria-label="'+esc(unit.name+(locked?', requires '+requirement:', '+unit.space+' deck spaces each'))+'">'+
          '<span class="troop-option-art">'+troopImage(key,'troop-mini')+'</span><strong>'+esc(unit.name)+'</strong><span>'+meta+'</span></button>';
      }).join('');
      const cost=quote.cost?costMarkup({gold:quote.cost}):quote.refund?'<span class="troop-refund">+'+number(quote.refund)+' gold back</span>':'<span>Free</span>';
      const action=quote.reason==='Squad is already up to date'?'Squad loaded':'Load squad';
      modal('Landing Craft · Berth '+berth,'<div class="troop-manifest"><span>'+icon('harbour',25)+
        '<strong>'+esc(loaded?current.count+' × '+loaded.name:'Empty deck')+'</strong></span><span>'+
        icon('army',24)+'<strong>'+used+' / '+capacity+' spaces</strong></span></div>'+
        '<div class="troop-picker"><div class="troop-preview"><div class="troop-portrait troop-'+type+'">'+troopImage(type,'troop-hero')+'</div>'+
        '<div class="troop-info"><small>'+esc(troop.role)+'</small><h3>'+esc(troop.name)+'</h3><p>'+esc(troop.description)+'</p>'+
        '<p class="troop-statline">'+number(troopStats.health)+' health'+(troopStats.damage?' · '+number(troopStats.damage)+' damage':'')+'</p>'+
        '<div class="troop-depth">'+icon('army',21)+'<span>'+count*troop.space+' of '+capacity+' spaces</span></div></div></div>'+
        '<div class="troop-roster"><h3>Choose troops</h3><div class="troop-options" role="group" aria-label="Troop types">'+roster+'</div></div></div>'+
        '<div class="troop-order"><div class="troop-quantity" role="group" aria-label="Squad size">'+
        button('−','squadAmount',{arg:-1,disabled:count<=1,aria:'Remove one troop'})+
        '<output aria-live="polite" aria-label="Troop count">'+count+'</output>'+
        button('+','squadAmount',{arg:1,disabled:count>=max,aria:'Add one troop'})+'</div>'+
        button(esc(action)+(quote.allowed?'<span class="troop-action-price">'+cost+'</span>':''),'loadSquad',{className:'primary troop-load',disabled:!quote.allowed})+
        (current?button('Unload','unloadSquad',{disabled:!release.allowed}):'')+
        (quote.reason&&action!=='Squad loaded'?'<p class="troop-requirement">'+esc(quote.reason)+'</p>':'')+'</div>',[],'harbour');
    }
    activePanel='craft';
    el('dialogPanel').classList.add('troop-panel');
  }
  function storageHint(text,model){
    return '<div class="storage-hint">'+(model?'<span aria-hidden="true">'+modelImage(model)+'</span>':'')+'<p>'+esc(text)+'</p></div>';
  }
  function showResources(key){
    const amount=state.res[key],cap=resourceCaps()[key],rate=resourceRates()[key];
    const label=resourceLabels[key],unlimited=!Number.isFinite(cap);
    const producers=state.buildings.filter(b=>types[b.type].yield===key);
    const sources=producers.filter(b=>!b.buildEndsAt),trade=key==='stone'?stoneTrade():null;
    const vault=raidableResources.includes(key)?activeVault():null;
    const exposure=vault&&!sandboxResources?homeRaidExposure(key,vault):null;
    const signature=JSON.stringify([key,amount,cap,rate,producers.length,sources.map(b=>[b.type,b.l,b.storedYield]),trade,sandboxResources,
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
      const guides={gold:['Build a Residence or Gold Mine to earn gold.','cottage'],wood:['Build a Sawmill to produce planks.','lumber'],
        wheat:['Build a Farm to grow wheat.','farm'],iron:['Build an Iron Mine to produce iron.','ironmine']};
      html+=storageHint(...guides[key]);
    }
    if(trade&&!trade.available)html+=storageHint('Build a Market to buy stone with gold.','market');
    if(trade?.available&&!sandboxResources)actions.push(button('Buy '+number(trade.amount||2500)+' stone · '+number(trade.cost.gold||5000)+' gold','buyStone',{icon:'stone',iconSize:32,className:'primary full',disabled:!trade.amount}));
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
    let lastTop=0,lastBottom=0;
    const update=()=>{
      const unzoomed=Math.abs(viewport.scale-1)<.01;
      const top=unzoomed?Math.max(0,Math.round(viewport.offsetTop)):0;
      const bottom=unzoomed?Math.max(0,Math.round(window.innerHeight-viewport.height-top)):0;
      if(top!==lastTop)layer.style.setProperty('--visible-top',top+'px');
      if(bottom!==lastBottom)layer.style.setProperty('--visible-bottom',bottom+'px');
      lastTop=top;lastBottom=bottom;
    };
    viewport.addEventListener('resize',update);
    viewport.addEventListener('scroll',update);
    window.addEventListener('resize',update);
    update();
  }
  function setupLandscapeApp(){
    if(!navigator.standalone&&!matchMedia('(display-mode: standalone) and (any-pointer: coarse)').matches)return;
    const portrait=matchMedia('(orientation: portrait)');
    const prompt=el('rotateScreen');
    const updatePrompt=()=>{
      if(portrait.matches&&!prompt.open)prompt.showModal();
      if(!portrait.matches&&prompt.open)prompt.close();
    };
    const lockLandscape=()=>{
      if(document.visibilityState==='visible')screen.orientation?.lock?.('landscape').catch(()=>{});
    };
    prompt.addEventListener('cancel',event=>event.preventDefault());
    portrait.addEventListener('change',updatePrompt);
    document.addEventListener('visibilitychange',lockLandscape);
    lockLandscape();
    updatePrompt();
  }
  function init(){
    if(initialized)return;initialized=true;
    if(location.protocol==='https:'||location.protocol==='http:'){
      for(const [rel,href] of [['manifest','/manifest.webmanifest'],['apple-touch-icon','/rival-raiders-192.png']]){
        const link=document.createElement('link');link.rel=rel;link.href=href;document.head.append(link);
      }
      setupLandscapeApp();
    }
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
    const bindings={villageHome:showVillageProfile,buildButton:()=>showCatalog('economy'),dailyRewardButton:()=>showDailyReward(),settingsButton:showSettings,objectivesButton:()=>showDailyQuests(),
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
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeModal();return;}
      if(event.key==='Tab'){
        const modes=el('catalogModes');
        const nodes=Array.from(el('dialogPanel').querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href],[tabindex="0"]'))
          .filter(n=>!n.hidden&&(!modes.hidden||!modes.contains(n))&&(!n.getClientRects||n.getClientRects().length));
        const first=nodes[0],last=nodes.at(-1);
        if(!first){event.preventDefault();el('dialogPanel').focus();return;}
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    });
    updateHUD();updatePlacement();updateEditToolbar();
  }
  return {init,updateHUD,showCatalog,showBuilding,selectBuilding,selectObstacle,positionSpot,showSettings,showArmy,showBuilders,showLandingCraft,modal,closeModal,closeBuildingPanel,hideSelection,updatePlacement,updateEditToolbar,toast,refreshSelection,paintResourceMotion,resourceTarget,pulseResource,announceResourceChange:text=>{el('resourceStatus').textContent=text;},
    isModalOpen,isCatalogOpen:()=>activePanel==='catalog',closeCatalog:()=>{if(activePanel==='catalog')closeModal();},costMarkup,escape:esc,duration};
})();

