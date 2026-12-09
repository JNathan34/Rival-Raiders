/* Original Frontier Islands interface. All game mutations flow through A. */
const UI=(()=>{
  const el=id=>document.getElementById(id);
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number=n=>Math.floor(Number(n)||0).toLocaleString('en-GB');
  const compact=n=>Math.abs(n)>=1000000?+(n/1000000).toFixed(1)+'m':Math.abs(n)>=1000?+(n/1000).toFixed(1)+'k':number(n);
  const duration=n=>{n=Math.max(0,Math.ceil(Number(n)||0));return n>=3600?Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m':n>=60?Math.floor(n/60)+'m '+n%60+'s':n>0?n+'s':'Instant';};
  const categoryNames={all:'All',economy:'Economy',army:'Army',defense:'Defenses',decor:'Gardens'};
  const statLabels={health:'Hit points',production:'Production',capacity:'Storage',damage:'Damage',range:'Range',troops:'Troop spaces'};
  const statIcons={health:'health',production:'collect',capacity:'stash',damage:'shield',range:'map',troops:'army'};
  let initialized=false,currentInspector=null,inspectorSignature='',activePanel=null,activeResource='gold',previousFocus=null,toastTimeout=0,modelBatch=0,catalogCategory='all',catalogQuery='',editSignature='',placementSignature='',livePanelSignature='';
  const costObject=cost=>typeof cost==='number'?{gold:cost}:cost||{};
  function costMarkup(cost,options={}){
    const items=Object.entries(costObject(cost)).filter(([,v])=>v>0);
    return '<span class="cost-row '+(options.large?'large ':'')+(options.dark?'on-dark ':'')+(options.plain?'plain':'')+'">'+(items.length?items.map(([key,value])=>'<span class="cost-chip '+(!options.reward&&(state.res[key]||0)<value?'insufficient':'')+'" title="'+esc(number(value)+' '+key)+'">'+icon(key,options.large?26:20)+'<span>'+number(value)+'</span></span>').join(''):'<span class="cost-chip free">'+(options.freeLabel||'No cost')+'</span>')+'</span>';
  }
  function button(label,action,options={}){
    return '<button type="button" class="ui-button '+(options.className||'')+'" data-ui-action="'+esc(action)+'"'+(options.arg!==undefined?' data-ui-arg="'+esc(options.arg)+'"':'')+(options.disabled?' disabled':'')+(options.title?' title="'+esc(options.title)+'"':'')+(options.aria?' aria-label="'+esc(options.aria)+'"':'')+'>'+(options.icon?icon(options.icon,options.iconSize||22):'')+label+'</button>';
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
  function modelStage(type,level,subtitle=''){
    return '<div class="model-stage">'+modelImage(type,level)+'<span class="stage-level">LEVEL '+level+'</span><span class="stage-category">'+esc(subtitle)+'</span></div>';
  }
  function statValue(key,value){return number(value)+(key==='production'?'<span class="unit"> / min</span>':key==='range'?'<span class="unit"> tiles</span>':'');}
  function statsMarkup(stats){
    return '<div class="stat-grid">'+Object.entries(stats).filter(([k])=>statLabels[k]).map(([key,value])=>'<div class="stat-card"><div class="stat-label">'+icon(statIcons[key],15)+statLabels[key]+'</div><div class="stat-value">'+statValue(key,value)+'</div></div>').join('')+'</div>';
  }
  function compareMarkup(current,next){
    return '<div class="comparison-table">'+Object.keys(next||{}).filter(k=>statLabels[k]&&next[k]!==current?.[k]).map(key=>'<div class="comparison-stat"><span>'+statLabels[key]+'</span><strong>'+statValue(key,current?.[key]||0)+'</strong>'+icon('arrow',13)+'<strong>'+statValue(key,next[key])+'</strong></div>').join('')+'</div>';
  }
  function upgradeMarkup(b,info){
    return '<div class="upgrade-compare"><div class="upgrade-model">'+modelImage(b.type,b.l)+'<strong>Level '+b.l+'</strong></div>'+icon('arrow',24)+'<div class="upgrade-model next">'+modelImage(b.type,info.nextLevel)+'<strong>Level '+info.nextLevel+'</strong></div></div><p class="dialog-copy">'+esc(types[b.type].description)+'</p>'+compareMarkup(info.current,info.next)+'<div class="upgrade-summary"><div><h3>Upgrade cost</h3>'+costMarkup(info.cost)+'</div><div><h3>Build time</h3><div class="upgrade-duration">'+icon('clock',22)+duration(info.seconds)+'</div></div></div>';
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
  function showInspector(title,kicker,html){
    const body=el('inspectorBody'),scroll=body.scrollTop,focused=document.activeElement;
    const focusAction=body.contains(focused)?focused?.dataset?.uiAction:null,focusArg=focused?.dataset?.uiArg;
    el('inspectorTitle').textContent=title;el('inspectorKicker').textContent=kicker;
    body.innerHTML=html;el('inspector').hidden=false;body.scrollTop=scroll;bindActions(body);
    if(focusAction){const target=Array.from(body.querySelectorAll('[data-ui-action]')).find(n=>n.dataset.uiAction===focusAction&&n.dataset.uiArg===focusArg);if(target&&!target.disabled)target.focus({preventScroll:true});}
  }
  function hideInspector(){el('inspector').hidden=true;currentInspector=null;inspectorSignature='';}
  function modal(title,html,buttons=[]){
    const samePanel=!el('overlay').hidden&&el('paneltitle').textContent===title,focused=document.activeElement;
    const focusAction=samePanel&&el('dialogPanel').contains(focused)?focused?.dataset?.uiAction:null,focusArg=focused?.dataset?.uiArg;
    const savedScroll=samePanel?el('panelbody').scrollTop:0;
    if(el('overlay').hidden)previousFocus=document.activeElement;
    activePanel='modal';livePanelSignature='';modelBatch++;
    el('dialogPanel').className='dialog-panel';el('panelKicker').textContent='OAKHAVEN';
    el('paneltitle').textContent=title;el('panelbody').innerHTML=html;el('panelbody').scrollTop=savedScroll;
    const footer=el('dialogFooter');footer.hidden=!buttons.length;
    footer.innerHTML=buttons.map((b,i)=>'<button type="button" class="ui-button '+(b.primary?'primary ':b.danger?'danger ':'')+'" data-modal-index="'+i+'"'+(b.disabled?' disabled':'')+'>'+ (b.icon?icon(b.icon,22):'')+esc(b.label)+'</button>').join('');
    footer.querySelectorAll('[data-modal-index]').forEach(node=>{node.onclick=()=>{const b=buttons[+node.dataset.modalIndex];if(!b||b.disabled)return;closeModal();if(b.onClick)b.onClick();};});
    el('overlay').hidden=false;el('hudRoot').inert=true;el('inspector').inert=true;
    bindActions(el('panelbody'));hydrateModels(el('panelbody'));
    requestAnimationFrame(()=>{if(el('overlay').hidden||el('paneltitle').textContent!==title)return;const matching=focusAction?Array.from(el('panelbody').querySelectorAll('[data-ui-action]')).find(n=>n.dataset.uiAction===focusAction&&n.dataset.uiArg===focusArg&&!n.disabled):null;const target=matching||(samePanel&&focused?.isConnected?focused:el('close'));target.focus({preventScroll:true});});
  }
  function closeModal(){
    if(!el('overlay'))return;const wasOpen=!el('overlay').hidden;el('overlay').hidden=true;activePanel=null;modelBatch++;
    el('hudRoot').inert=false;el('inspector').inert=false;
    if(wasOpen&&previousFocus?.isConnected!==false&&previousFocus?.focus)previousFocus.focus({preventScroll:true});previousFocus=null;
  }
  function bindActions(root){
    root.querySelectorAll('[data-ui-action]').forEach(node=>{node.onclick=()=>{
      if(node.disabled)return;const name=node.dataset.uiAction,arg=node.dataset.uiArg;
      if(name==='catalog'){showCatalog(arg||'all');return;}
      if(name==='region'){if(A.inspectRegion)A.inspectRegion(arg);else showExpansion(arg);return;}
      if(name==='settings'){showSettings();return;}
      if(name==='quality'){A.setQuality(arg);showSettings();return;}
      if(name==='motion'){A.setMotion(!ambientMotion);showSettings();return;}
      if(name==='builders'){showBuilders();return;}
      if(name==='objectives'){showObjectives();return;}
      if(name==='close'){closeModal();return;}
      if(name==='clearSelection'){hideInspector();return;}
      if(typeof A[name]==='function')A[name](arg);
    };});
  }
  function updateHUD(){
    if(!initialized)return;
    const caps=resourceCaps(),rates=resourceRates();
    for(const key of ['gold','wood','stone','gems']){
      const value=Math.max(0,Math.floor(state.res[key]||0)),cap=caps[key]||0;
      el(key).textContent=number(value);const meta=el(key+'Meta');
      meta.innerHTML=key==='gems'?'Village rewards':'<span class="resource-cap">'+compact(cap)+' cap</span><span class="resource-rate"> · +'+compact(rates[key]||0)+'/m</span>';
      el(key+'Track').style.width=(cap?Math.min(100,value/cap*100):100)+'%';
      el(key+'Card').setAttribute('aria-label',number(value)+' '+key+(cap?' of '+number(cap)+' capacity. '+number(rates[key]||0)+' per minute.':''));
    }
    el('level').textContent='Town Hall · Level '+state.level;
    const builders=builderInfo();el('builderLabel').textContent=builders.free+' / '+builders.total+' builders free';
    el('territoryLabel').textContent=state.unlocked.length+' regions claimed';
    const mode=el('modePill');mode.hidden=!expansionMode&&!editSession;
    mode.textContent=editSession?'Editing layout':expansionMode?'Choose a forest region':'';
    el('expandButton').setAttribute('aria-pressed',String(!!expansionMode));
    el('editButton').setAttribute('aria-pressed',String(!!editSession));
    const goals=goalInfo();el('goalDot').hidden=!goals.some(g=>g.ready&&!g.claimed);
    const output=state.buildings.reduce((sum,b)=>sum+(b.storedYield||0),0);
    el('collectDot').hidden=!output;
    el('collectAllButton').setAttribute('aria-label',output?'Collect '+number(output)+' available resources':'Collect resources');
    jobTicks();
    const panelSignature=JSON.stringify([state.res,state.level,builders,armyInfo(),state.buildings.map(b=>[b.id,b.l,!!b.buildEndsAt,b.storedYield||0]),state.stats,state.claimedGoals]);
    if(activePanel&&panelSignature!==livePanelSignature){
      livePanelSignature=panelSignature;
      if(activePanel==='catalog')renderCatalog();
      else if(activePanel==='army')showArmy();
      else if(activePanel==='builders')showBuilders();
      else if(activePanel==='objectives')showObjectives();
      else if(activePanel==='resources')showResources(activeResource);
      livePanelSignature=panelSignature;
    }
  }
  function showBuilding(b){
    if(!b||b.stored)return hideInspector();
    currentInspector={kind:'building',id:b.id};const t=types[b.type],stats=buildingStats(b),up=upgradeInfo(b),busy=!!b.buildEndsAt,editing=!!editSession;
    let html=modelStage(b.type,b.l,categoryNames[t.category])+'<div class="status-line '+(busy?'busy':'')+'"><span class="tiny-dot"></span>'+ (busy?b.upgradeTo?'Upgrade underway':'Under construction':editing?'Layout editing · drag to reposition':'Built and ready')+'</div><p class="inspector-description">'+esc(t.description)+'</p>'+statsMarkup(stats);
    if(busy)html+=jobMarkup(b);
    if(t.yield){
      const held=Math.floor(b.storedYield||0),capacity=stats.capacity||0;
      html+='<div class="stored-resource">'+icon(t.yield,29)+'<div class="stored-resource-copy"><small>'+esc(t.yield[0].toUpperCase()+t.yield.slice(1))+' ready to collect</small><strong>'+number(held)+' <span class="unit">/ '+compact(capacity)+'</span></strong></div>'+button('Collect','collect',{arg:b.id,className:'gold',disabled:!held||busy,aria:'Collect '+t.name+' output'})+'</div>';
    }
    html+='<div class="action-row">'+button('Move','move',{arg:b.id,icon:'move',className:'full'})+(editing&&b.type!=='hq'?button('Store','stash',{arg:b.id,icon:'stash',className:'full'}):'')+(editing&&t.rotatable?button('Rotate','rotate',{icon:'rotate',aria:'Rotate '+t.name}):'')+'</div>';
    if(!editing){
      if(up.maxed)html+='<div class="notice">'+icon('check',18)+' This building has reached its maximum level.</div>';
      else{
        html+='<div class="upgrade-inline"><div class="section-heading"><h3>Upgrade to level '+up.nextLevel+'</h3><small>'+duration(up.seconds)+'</small></div>'+compareMarkup(up.current,up.next)+costMarkup(up.cost)+button('<span class="button-copy"><strong>Upgrade building</strong><small>Level '+b.l+' → '+up.nextLevel+'</small></span>'+icon('arrow',18),'upgrade',{arg:b.id,icon:'upgrade',className:'primary full large',disabled:!up.allowed})+(!up.allowed?'<p class="requirement-note">'+esc(up.reason)+'</p>':'')+'</div>';
      }
      if(b.type!=='hq')html+='<div class="section-heading"></div>'+button('Sell building','sell',{arg:b.id,className:'ghost full',disabled:busy});
    }else html+='<p class="button-note">Move and store freely. Save your layout when everything is in place.</p>';
    showInspector(t.name,(t.category==='decor'?'GARDENS':categoryNames[t.category].toUpperCase())+' · LEVEL '+b.l,html);
    inspectorSignature=selectionKey();
  }
  function selectionKey(){
    if(!currentInspector)return '';
    if(currentInspector.kind==='building'){const b=worldBuildings().find(x=>x.id===currentInspector.id);return JSON.stringify([b,state.res,state.level,!!editSession,builderInfo()]);}
    if(currentInspector.kind==='region')return JSON.stringify([regionInfo(currentInspector.id),state.res,!!editSession]);
    return JSON.stringify([state.res,state.cleared.length,state.unlocked.length,!!editSession]);
  }
  function refreshSelection(){
    if(!currentInspector||el('inspector').hidden)return;
    const signature=selectionKey();if(signature===inspectorSignature){jobTicks();return;}
    const current={...currentInspector};
    if(current.kind==='building'){const b=worldBuildings().find(x=>x.id===current.id);if(b&&!b.stored)showBuilding(b);else hideInspector();}
    else if(current.kind==='region')showExpansion(current.id);
    else{const n=nodeMap.get(current.id);if(n&&nodeAt(n.x,n.y))showObstacle(n);else hideInspector();}
  }
  function showObstacle(node){
    if(!node)return;const info=obstacleInfo(node),id=node.id||node.x+','+node.y;currentInspector={kind:'obstacle',id};
    const naturalType=node.type||'tree';let image='';
    try{image='<div class="model-stage small">'+modelImage(naturalType,node.variant||1,info.name)+'</div>';}catch{image='<div class="model-stage small">'+icon(info.kind==='rock'?'stone':'tree',100)+'</div>';}
    const owned=state.unlocked.includes(info.region);
    let html=image+'<div class="status-line"><span class="tiny-dot"></span>'+esc(info.kind==='rock'?'Natural obstacle':'Wild island forest')+'</div><p class="inspector-description">'+(info.kind==='rock'?'Remove this boulder to make room for your village. Salvage stone for future buildings.':'Clear this tree to open its tile for building. The timber is returned to your stores.')+'</p><div class="region-price"><small>Cost to '+(info.kind==='rock'?'remove':'clear')+'</small>'+costMarkup(info.cost,{large:true})+'</div><div class="reward-line"><span>Materials recovered</span>'+costMarkup(info.reward,{reward:true})+'</div>'+button(info.kind==='rock'?'Remove boulder':'Chop down tree','clearTree',{arg:id,icon:info.kind==='rock'?'build':'tree',className:'primary full large',disabled:!info.allowed})+(!info.allowed?'<p class="requirement-note">'+esc(info.reason)+'</p>':'');
    html+=button(owned?'View this region':'View region unlock','region',{arg:info.region,icon:'expand',className:'full',title:'See territory and whole-region clearing costs'});
    showInspector(info.name,'FOREST CLEARANCE',html);inspectorSignature=selectionKey();
  }
  function regionArt(info){
    const trees=[[80,65,1],[112,45,.9],[147,58,1.1],[185,46,.85],[217,67,1],[116,89,.7],[177,90,.8]];
    return '<svg viewBox="0 0 300 145" aria-hidden="true"><path d="M150 30 267 87 150 140 33 87Z" fill="#9db476"/><path d="M33 80 150 25 267 80 150 132Z" fill="'+(info.owned?'#b6cc8d':'#9eb97f')+'" stroke="#809e64" stroke-width="2"/><path d="M150 25v107M91 53l117 55M209 53 91 108M62 66 179 121M238 66 121 121" stroke="#d7e4b5" opacity=".5"/>'+trees.map(([x,y,s])=>'<g transform="translate('+x+','+y+') scale('+s+')"><path d="M-2-9h5v21h-5" fill="#795d3d"/><path d="M0-40-18-8-12-9-22 5Q0 16 22 5L13-10 18-8Z" fill="#486e41" stroke="#3b6138" stroke-width="1.5"/><path d="M0-40-14-10Q-2-5 8-8Z" fill="#6d9652"/></g>').join('')+'<path d="M150 130 263 78" stroke="#f4e4ac" stroke-width="3" stroke-dasharray="5 5"/>'+(info.owned?'<g transform="translate(148,93)"><path d="M-1 15v-40" stroke="#644f34" stroke-width="3"/><path d="M0-25 23-21 20-7 0-11" fill="#ead18a" stroke="#957b41"/></g>':'')+'</svg>';
  }
  function showExpansion(id){
    const info=regionInfo(id);if(!info)return;currentInspector={kind:'region',id};
    const owned=info.owned,tiles=info.grassTiles||64;
    let html='<div class="region-card"><div class="region-map">'+regionArt(info)+'</div><div class="region-facts"><div class="region-fact"><strong>'+number(tiles)+'</strong><small>buildable tiles</small></div><div class="region-fact"><strong>'+number(info.treeCount)+'</strong><small>trees & boulders</small></div><div class="region-fact"><strong>'+esc(info.size||8)+' × '+esc(info.size||8)+'</strong><small>region size</small></div></div></div><div class="status-line"><span class="tiny-dot"></span>'+(owned?'Part of your village':info.adjacent?'Connected to Oakhaven':'Beyond your frontier')+'</div>';
    if(!owned){
      html+='<p class="inspector-description">Expand your territory into '+esc(info.name)+'. Claiming gives you access to this land.</p><div class="notice warm">The forest remains after you claim the region. Clear individual trees as needed, or pay separately to clear the whole area.</div><div class="region-price"><small>Region unlock cost</small>'+costMarkup(info.cost,{large:true})+'</div>'+button('Claim this region','unlock',{arg:id,icon:'expand',className:'primary full large',disabled:!info.allowed})+(!info.allowed?'<p class="requirement-note">'+esc(info.reason)+'</p>':'')+'<p class="button-note">Town Hall level '+info.requiredLevel+' required · permanent unlock</p>';
    }else if(info.treeCount){
      html+='<p class="inspector-description">This region is yours. Select individual trees on the map to clear only the space you need.</p><div class="region-price"><small>Clear all '+number(info.treeCount)+' remaining obstacles</small>'+costMarkup(info.clearCost,{large:true})+'</div>'+button('Clear the whole region','clearRegion',{arg:id,icon:'tree',className:'gold full large',disabled:!!editSession||!afford(costObject(info.clearCost))})+(!afford(costObject(info.clearCost))?'<p class="requirement-note">Not enough gold for the whole region.</p>':'')+(editSession?'<p class="requirement-note">Save your layout before clearing land.</p>':'')+'<p class="button-note">Recovered timber and stone go into your storage.</p>';
    }else html+='<div class="notice">Every tree and boulder has been cleared. This land is ready for your village.</div>'+button('Choose a building','catalog',{arg:'all',icon:'build',className:'primary full large'});
    showInspector(info.name,owned?'YOUR TERRITORY':'EXPAND OAKHAVEN',html);inspectorSignature=selectionKey();
  }
  function showCatalog(category='all'){
    catalogCategory=categoryNames[category]?category:'all';catalogQuery='';
    modal('Build your village','<div class="catalog-toolbar"><div class="category-tabs" role="tablist" aria-label="Building categories">'+Object.entries(categoryNames).map(([key,label])=>'<button class="category-tab '+(key===catalogCategory?'is-active':'')+'" role="tab" aria-selected="'+(key===catalogCategory)+'" data-category="'+key+'">'+label+'</button>').join('')+'</div><label class="catalog-search">'+icon('search',18)+'<input id="catalogSearch" type="search" placeholder="Find a building..." aria-label="Search buildings"></label></div><div class="catalog-intro"><span>Make a little more room for what comes next.</span><strong id="catalogCount"></strong></div><div class="build-grid" id="buildGrid"></div><p class="catalog-footer-note">Choose a building, position it on your island, then confirm. Walls can be drawn in a line.</p>');
    activePanel='catalog';el('dialogPanel').classList.add('wide','catalog-panel');el('panelKicker').textContent='THE BUILDING COLLECTION';
    el('panelbody').querySelectorAll('[data-category]').forEach(node=>node.onclick=()=>{catalogCategory=node.dataset.category;el('panelbody').querySelectorAll('[data-category]').forEach(tab=>{tab.classList.toggle('is-active',tab===node);tab.setAttribute('aria-selected',String(tab===node));});renderCatalog();});
    el('catalogSearch').oninput=event=>{catalogQuery=event.target.value.trim().toLowerCase();renderCatalog();};
    renderCatalog();
  }
  function renderCatalog(){
    const focusType=document.activeElement?.dataset?.build;
    const list=Object.entries(types).filter(([key,t])=>key!=='hq'&&(catalogCategory==='all'||t.category===catalogCategory)&&(!catalogQuery||(t.name+' '+t.description).toLowerCase().includes(catalogQuery)));
    el('catalogCount').textContent=list.length+' designs';
    el('buildGrid').innerHTML=list.length?list.map(([type,t])=>{
      const info=buildInfo(type),locked=state.level<info.requiredLevel;
      return '<button class="build-card '+(locked?'is-locked':'')+'" data-build="'+type+'"'+(!info.allowed?' disabled':'')+' title="'+esc(t.description)+'" aria-label="'+esc(t.name+'. '+(info.allowed?costText(info.cost)+'. Build time '+duration(info.seconds):info.reason))+'"><span class="build-art">'+modelImage(type,1,t.name,true)+'<span class="build-count">'+info.count+' / '+info.maxCount+'</span>'+(locked?'<span class="build-lock">'+icon('lock',20)+'</span>':'')+'</span><span class="build-card-copy"><h3>'+esc(t.name)+'</h3><span class="build-category">'+categoryNames[t.category]+' · '+t.size+' × '+t.size+'</span>'+costMarkup(info.cost)+'<span class="build-status '+(!info.allowed?'blocked':'')+'">'+icon(!info.allowed?'lock':'clock',14)+esc(info.allowed?info.seconds?duration(info.seconds)+' build time':'Ready immediately':info.reason)+'</span></span></button>';
    }).join(''):'<div class="catalog-empty">No buildings match that search.</div>';
    el('buildGrid').querySelectorAll('[data-build]').forEach(node=>node.onclick=()=>{if(node.disabled)return;A.build(node.dataset.build);});
    hydrateModels(el('buildGrid'));
    if(focusType){const target=el('buildGrid').querySelector('[data-build="'+focusType+'"]');if(target&&!target.disabled)target.focus({preventScroll:true});}
  }
  function updatePlacement(){
    const info=placementInfo();document.body.classList.toggle('is-placing',!!info.active);el('placementBar').hidden=!info.active;
    if(!info.active){placementSignature='';return;}
    const signature=JSON.stringify(info);if(signature===placementSignature)return;placementSignature=signature;
    el('placementBar').classList.toggle('is-invalid',info.pending&&!info.valid);
    const help=!info.valid?info.reason:info.wall?'Drag on the map to extend your wall. Confirm the whole line.':info.moving?'Drag to reposition, then save this position.':'Drag your building into place, then confirm.';
    el('placementBar').innerHTML='<div class="placement-copy"><strong>'+esc(info.moving?'Move '+info.name:info.wall?'Place '+info.name:info.name)+'</strong><p>'+esc(help)+'</p><div class="placement-meta">'+(info.wall?'<span class="placement-count">'+info.count+' segment'+(info.count===1?'':'s')+'</span>':'')+costMarkup(info.cost,{freeLabel:info.moving?'Moving is free':'No cost'})+'</div></div><div class="placement-actions">'+(info.canRotate?button('','rotate',{icon:'rotate',className:'icon-only',aria:'Rotate building',title:'Rotate'}):'')+button('','cancelPlacement',{icon:'close',className:'icon-only',aria:'Cancel placement',title:'Cancel'})+button(info.wall?'Build':'Confirm','confirm',{icon:'check',className:'primary',disabled:!info.valid||!info.pending,aria:'Confirm '+(info.wall?info.count+' wall segments':'building placement')})+'</div>';
    bindActions(el('placementBar'));
  }
  function updateEditToolbar(){
    const info=editInfo();document.body.classList.toggle('is-editing',!!info.active);document.body.classList.toggle('has-stored',!!info.stored?.length);el('editWorkbench').hidden=!info.active;
    if(!info.active){editSignature='';return;}
    const signature=JSON.stringify(info);if(signature===editSignature)return;editSignature=signature;
    el('editToolbar').innerHTML='<div class="edit-title"><strong>Village layout</strong><small>'+(info.stored.length?info.stored.length+' buildings to place':info.dirty?'Unsaved layout changes':'Drag buildings to rearrange')+'</small></div><div class="edit-actions">'+button('','undo',{icon:'undo',className:'icon-only',disabled:!info.canUndo,aria:'Undo last layout change',title:'Undo'})+button('','redo',{icon:'redo',className:'icon-only',disabled:!info.canRedo,aria:'Redo layout change',title:'Redo'})+'<span class="edit-divider"></span>'+button('<span class="edit-action-label">Store all</span>','stashAll',{icon:'stash',aria:'Store all buildings except the Town Hall',title:'Store all buildings'})+'<span class="edit-divider"></span>'+button('<span>Cancel</span>','cancelEdit',{icon:'close',className:'cancel-layout',aria:'Cancel layout editing'})+button('Save','applyEdit',{icon:'check',className:'primary apply-layout',disabled:!info.canApply,aria:'Save village layout'})+'</div>';
    el('storedTray').hidden=!info.stored.length;
    if(info.stored.length){
      el('storedTray').innerHTML='<div class="stored-tray-heading"><strong>Buildings in storage · '+info.stored.length+'</strong><small>Place all buildings before saving</small></div><div class="stored-items">'+info.stored.map(b=>'<button class="stored-item" data-ui-action="restore" data-ui-arg="'+esc(b.id)+'" title="Place '+esc(types[b.type].name)+'" aria-label="Place '+esc(types[b.type].name)+' level '+b.l+'">'+modelImage(b.type,b.l,types[b.type].name,true)+'<span>'+esc(types[b.type].name)+'</span></button>').join('')+'</div>';
      hydrateModels(el('storedTray'));
    }
    bindActions(el('editWorkbench'));
  }
  function showSettings(){
    modal('Make yourself at home','<section class="settings-group"><h3>Island atmosphere</h3><div class="settings-row"><div class="settings-copy"><strong>Visual detail</strong><p>Choose the right balance for your device.</p></div><div class="segmented" aria-label="Visual detail">'+buttonQuality('balanced','Balanced')+buttonQuality('high','High')+'</div></div><div class="settings-row"><div class="settings-copy"><strong>Living island</strong><p>Water, foliage and ambient motion.</p></div><button class="switch-hitbox" data-ui-action="motion" aria-label="Toggle island animation" aria-pressed="'+String(!!ambientMotion)+'"><span class="switch-button"></span></button></div></section><section class="settings-group"><h3>Your village</h3><div class="action-stack">'+button('Return to main menu','returnMenu',{icon:'home',className:'full'})+button('Start a new village','newVillage',{icon:'reset',className:'danger full'})+'</div></section><p class="settings-footnote">Your progress saves automatically in this browser. Building positions, forest clearance, resources and upgrades are kept between visits.</p>');
    activePanel='settings';el('panelKicker').textContent='SETTINGS';
  }
  function buttonQuality(value,label){return '<button class="'+(qualityMode===value?'is-active':'')+'" data-ui-action="quality" data-ui-arg="'+value+'" aria-pressed="'+(qualityMode===value)+'">'+label+'</button>';}
  function showArmy(){
    const info=armyInfo(),full=info.count>=info.capacity,can=!full&&afford(info.cost)&&!editSession;
    modal('Your village guard','<div class="army-hero">'+icon('army',78)+'<div><h3>Oakhaven Guard</h3><div class="army-count">'+info.count+' <small>/ '+info.capacity+' troops</small></div><p>Barracks and army camps provide troop spaces.</p></div></div><p class="notice">Train guards and grow your army capacity. This build focuses on developing your village; battles are not playable yet.</p><div class="army-cost"><span>Train one guard</span>'+costMarkup(info.cost)+'</div>'+button('Train a guard','train',{icon:'army',className:'primary full large',disabled:!can})+(!can?'<p class="requirement-note">'+esc(editSession?'Save your layout before training':full?'Your army is full. Build or upgrade barracks and camps.':'Not enough resources')+'</p>':'')+'<div class="section-heading"></div>'+button('View army buildings','catalog',{arg:'army',icon:'build',className:'full'}));
    activePanel='army';el('panelKicker').textContent='ARMY';
  }
  function showObjectives(){
    const goals=goalInfo();
    modal('A village worth building','<div class="goal-list">'+goals.map(g=>'<article class="goal-card '+(g.claimed?'is-claimed':g.ready?'is-ready':'')+'"><div class="goal-medallion">'+icon(g.claimed?'check':'flag',35)+'</div><div class="goal-main"><h3>'+esc(g.title)+'</h3><p>'+esc(g.description)+'</p><div class="goal-progress"><span class="goal-track"><i style="width:'+Math.min(100,(g.progress/Math.max(1,g.target))*100)+'%"></i></span><span>'+number(Math.min(g.progress,g.target))+' / '+number(g.target)+'</span></div><div class="goal-bottom">'+costMarkup(g.reward,{reward:true})+(g.claimed?'<span class="goal-complete">'+icon('check',16)+' Claimed</span>':button(g.ready?'Claim reward':'In progress','claimGoal',{arg:g.id,className:g.ready?'gold':'ghost',disabled:!g.ready}))+'</div></div></article>').join('')+'</div>');
    activePanel='objectives';el('panelKicker').textContent='VILLAGE OBJECTIVES';
  }
  function showBuilders(){
    const info=builderInfo(),jobs=state.buildings.filter(b=>b.buildEndsAt&&b.buildEndsAt>Date.now());
    modal('The builders’ lodge','<div class="army-hero">'+icon('build',72)+'<div><h3>Ready to build</h3><div class="army-count">'+info.free+' <small>/ '+info.total+' available</small></div><p>Each construction or upgrade uses one builder.</p></div></div>'+(jobs.length?'<div class="section-heading"><h3>Work in progress</h3></div>'+jobs.map(b=>'<div class="section-heading"><h3>'+esc(types[b.type].name)+'</h3><small>Level '+b.l+'</small></div>'+jobMarkup(b)).join(''):'<p class="notice">Your builders are ready for a new project.</p>')+button('Choose your next building','catalog',{arg:'all',icon:'build',className:'primary full large'}));
    activePanel='builders';el('panelKicker').textContent='YOUR BUILDERS';
  }
  function showResources(key){
    activeResource=key;
    const caps=resourceCaps(),rates=resourceRates(),names={gold:'Gold',wood:'Timber',stone:'Stone',gems:'Crystals'},sources=state.buildings.filter(b=>types[b.type].yield===key);
    modal(names[key]+' stores','<div class="army-hero">'+icon(key,74)+'<div><h3>'+names[key]+'</h3><div class="army-count">'+number(state.res[key])+'</div><p>'+(key==='gems'?'Finish construction and upgrades instantly.':number(caps[key])+' total storage · '+number(rates[key]||0)+' produced per minute')+'</p></div></div>'+(sources.length?'<div class="section-heading"><h3>Ready to collect</h3><small>Production stays at each building</small></div>'+sources.map(b=>'<div class="stored-resource">'+icon(key,24)+'<div class="stored-resource-copy"><small>'+esc(types[b.type].name)+' · Level '+b.l+'</small><strong>'+number(b.storedYield||0)+'</strong></div>'+button('Collect','collect',{arg:b.id,className:'gold',disabled:!b.storedYield||!!b.buildEndsAt})+'</div>').join(''):'<p class="notice">'+(key==='gems'?'Complete village objectives to earn crystals. Use Finish now on a construction or upgrade to free your builder immediately.':'Build producers to gather this resource.')+'</p>')+(key==='gems'?button('View objectives','objectives',{icon:'flag',className:'primary full'}):button('View economy buildings','catalog',{arg:'economy',icon:'build',className:'primary full'})));
    activePanel='resources';el('panelKicker').textContent='VILLAGE RESOURCES';
  }
  function toast(text){const node=el('toast');node.textContent=text;node.classList.add('on');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>node.classList.remove('on'),3400);}
  function init(){
    if(initialized)return;initialized=true;
    el('resources').innerHTML=['gold','wood','stone','gems'].map(key=>'<button class="resource-card" data-resource="'+key+'" id="'+key+'Card"><span class="resource-art">'+icon(key,36)+'</span><strong class="resource-number" id="'+key+'">0</strong><span class="resource-meta" id="'+key+'Meta"></span><span class="resource-track"><i id="'+key+'Track"></i></span></button>').join('');
    for(const key of ['gold','wood','stone','gems'])el(key+'Card').onclick=()=>showResources(key);
    fillIcons();
    const bindings={villageHome:()=>A.center(),buildButton:()=>showCatalog(),editButton:()=>A.enterEdit(),expandButton:()=>A.toggleExpansion(),armyButton:()=>showArmy(),collectAllButton:()=>A.collectAll(),settingsButton:()=>showSettings(),objectivesButton:()=>showObjectives(),buildersButton:()=>showBuilders(),territoryPill:()=>A.toggleExpansion(),overviewButton:()=>A.overview(),centreButton:()=>A.center(),minus:()=>A.zoom(.82),plus:()=>A.zoom(1.22),close:()=>closeModal(),closeInspector:()=>{if(A.clearSelection)A.clearSelection();hideInspector();}};
    for(const[id,callback]of Object.entries(bindings))el(id).onclick=callback;
    el('overlay').addEventListener('click',event=>{if(event.target===el('overlay'))closeModal();});
    document.addEventListener('keydown',event=>{
      if(el('overlay').hidden)return;
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();closeModal();return;}
      if(event.key==='Tab'){
        const nodes=Array.from(el('dialogPanel').querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex="0"]')).filter(n=>!n.hidden),first=nodes[0],last=nodes[nodes.length-1];
        if(!first){event.preventDefault();el('dialogPanel').focus();return;}
        if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
        else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
      }
    });
    updateHUD();updatePlacement();updateEditToolbar();
  }
  return {init,updateHUD,showCatalog,showBuilding,showObstacle,showExpansion,showSettings,showArmy,showObjectives,showBuilders,modal,closeModal,hideInspector,updatePlacement,updateEditToolbar,toast,refreshSelection,
    isModalOpen:()=>!!el('overlay')&&!el('overlay').hidden,isCatalogOpen:()=>activePanel==='catalog'&&!el('overlay').hidden,closeCatalog:()=>{if(activePanel==='catalog')closeModal();},upgradeMarkup,costMarkup,escape:esc,duration};
})();

