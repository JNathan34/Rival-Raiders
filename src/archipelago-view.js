const ArchipelagoView=(()=>{
  const labels={gold:'Gold',wood:'Wood',stone:'Stone',iron:'Iron',wheat:'Wheat'};
  const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
  const cam={x:0,y:0,zoom:1},scoutCam={x:0,y:0,zoom:1};
  const revealDuration=860,selectionDuration=430,discoveries=new Map();
  const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let root,surface,ctx,seaSurface,seaCtx,pins,panel,w=0,h=0,frame=0,seaFrame=0,lastSeaDraw=-Infinity;
  let selected=null,scouting=null,editing=false,buildingId=null,mapSignature='',infoSignature='';
  let scoutPlots=[],scoutLayoutKey='',scoutStatsKey='',scoutControlsKey='',scoutTroopsKey='';
  let scoutStatsWidth=0,scoutStatsHeight=0;
  let savedFocus=null,gesture=null,markers=[],flash=null,cardSize=null,selectionStarted=null,friendScoutBack=null;
  const pointers=new Map();
  const num=value=>Math.floor(value).toLocaleString();
  const size=()=>Math.max(.51,Math.min(1.24,w/1230,h/730));
  const minZoom=()=>size()*.47;
  const escape=text=>UI.escape(text);
  const own=()=>scouting&&state.archipelago.outposts[scouting.id];
  const raidLayout=site=>state.archipelago.outposts[site.id]?.layout||archipelagoLayout(site);
  const scoutSelection=()=>scoutPlots.find(b=>b.id===buildingId);
  const opened=()=>!!root&&!root.hidden;
  const chartMotion=()=>ambientMotion&&!reducedMotion?.matches;
  const isRaidTarget=site=>(site?.kind==='ai'||site?.kind==='resource')&&
    !state.archipelago.camps[site.id]?.owned&&!state.archipelago.outposts[site.id]?.owned;
  const attackCost=site=>80+site.tier*(site.kind==='resource'?145:75);
  const chartedMission=(site,base,squads,options)=>createRaidMission(base,squads,{
    charted:true,tier:site.tier,seed:site.seed,resource:site.kind==='resource',...options
  });
  function raidReason(site,squads){
    if(state.archipelago.outposts[site.id]?.owned||state.archipelago.camps[site.id]?.owned)
      return 'You already control this island.';
    if(site.kind==='resource'&&!state.archipelago.materials[site.resource]&&!sandboxResources)
      return 'Unlock '+labels[site.resource].toLowerCase()+' before capturing this base.';
    if(!squads.some(s=>landingTroops[s.type].damage))return 'Load attacking troops at your harbour first.';
    if(!afford({gold:attackCost(site)}))return 'You need more gold to launch this raid.';
    return '';
  }
  function launchRaid(site){
    const progress=constructionHeadquarters(),hq=headquartersProgress();
    const squads=raidLandingSquads(state.landingCraft,progress),reason=raidReason(site,squads);
    if(reason){say(reason);update(true);return;}
    const mission=chartedMission(site,raidLayout(site),squads,{
      gunboat:{hq,level:readyGunboatLevel(state.gunboat,progress),
        abilityLevels:readyGunboatAbilityLevels(state.gunboat,hq)},
      supplies:true,
      troopHealth:statueMultiplier('troopHealth'),troopDamage:statueMultiplier('troopDamage')
    });
    const cost=attackCost(site),creative=sandboxResources;
    let paid=false,saved;
    BattleView.open(site,mission,{cost,rewards:archipelagoReward(site),back:()=>{
      if(!opened())return;
      if(state.archipelago.camps[site.id]?.owned){selected=site;backToChart();}
      else{select(site);scout(site);}
    },start:async()=>{
      if(!paid){
        const loaded=raidLandingSquads(state.landingCraft,constructionHeadquarters());
        const problem=raidReason(site,loaded);
        if(problem||creative!==sandboxResources||!archipelagoSiteVisible(site)||
            JSON.stringify(loaded)!==JSON.stringify(squads))throw new Error(problem||'Your island changed. Scout the base again.');
        const oldGold=state.res.gold;
        spend({gold:cost});
        if(!save()){state.res.gold=oldGold;throw new Error('Could not save your departure.');}
        paid=true;UI.updateHUD();
      }
      if(serverVillage)await CloudVillage.flush();
    },finish:async result=>{
      if(!saved){
        const loaded=raidLandingSquads(state.landingCraft,constructionHeadquarters());
        if(!paid||creative!==sandboxResources||!archipelagoSiteVisible(site)||state.archipelago.camps[site.id]?.owned||
            JSON.stringify(loaded)!==JSON.stringify(squads)) {
          const error=new Error('Your island changed. Scout the base again.');error.status=412;throw error;
        }
        const previousCraft=deepCopy(state.landingCraft);
        const afterCost={...state.res};
        removeRaidCasualties(state.landingCraft,result.losses);
        const persisted=result.won?resolveArchipelagoBattle(site.id,true,Date.now(),sandboxResources):save();
        if(!persisted){
          state.landingCraft=previousCraft;
          throw new Error('The raid result could not be saved.');
        }
        const loot=Object.fromEntries(Object.entries(state.res).filter(([k,n])=>n>afterCost[k])
          .map(([k,n])=>[k,n-afterCost[k]]));
        saved={...result,cost:sandboxResources?0:cost,loot,captured:result.won&&site.kind==='resource',
          liberated:result.won&&site.kind==='ai'};
        markWorld();UI.updateHUD();
      }
      if(serverVillage)await CloudVillage.flush();
      return saved;
    }});
  }

  function cost(key,amount){
    return '<span class="chart-amount" aria-label="'+num(amount)+' '+labels[key]+'">'+icon(key,25)+'<strong>'+num(amount)+'</strong></span>';
  }
  function action(id,label,{className='ui-button',primary=false,disabled=false,art='',description='',accessibleName=''}={}){
    return '<button type="button" class="'+className+(primary?' primary':'')+'" data-chart-action="'+id+'"'+
      (disabled?' disabled':'')+(accessibleName?' aria-label="'+escape(accessibleName)+'"':'')+
      (description?' aria-description="'+escape(description)+'"':'')+'>'+
      (art?icon(art,24):'')+label+'</button>';
  }
  function say(message){$('chartStatus').textContent=message;}
  function schedule(){
    if(!opened()||BattleView.opened()||villagePaused||document.hidden||frame)return;
    frame=requestAnimationFrame(now=>{frame=0;if(!villagePaused)draw(now);});
  }
  function paintSea(now){
    const [x,y]=screen(0,0),view=scouting?scoutView():{x,y,zoom:cam.zoom};
    seaCtx.setTransform(seaSurface.width/w,0,0,seaSurface.height/h,0,0);
    ArchipelagoArt.drawWater(seaCtx,w,h,view,!!scouting,chartMotion()?now:0);
    lastSeaDraw=now;
  }
  function scheduleSea(){
    if(!opened()||BattleView.opened()||villagePaused||document.hidden||!chartMotion()||seaFrame)return;
    seaFrame=requestAnimationFrame(now=>{
      seaFrame=0;
      if(!opened()||BattleView.opened()||villagePaused||document.hidden||!chartMotion()||frame)return;
      const interval=scouting||qualityMode==='balanced'?1000/30:1000/60;
      if(now-lastSeaDraw>=interval-.5){
        if(scouting)draw(now);
        else paintSea(now);
      }
      scheduleSea();
    });
  }
  function screen(x,y){return [w/2+(x-cam.x)*cam.zoom,h/2+(y-cam.y)*cam.zoom];}
  function clampChart(){
    cam.x=Math.max(chartBounds.left,Math.min(chartBounds.right,cam.x));
    cam.y=Math.max(chartBounds.top,Math.min(chartBounds.bottom,cam.y));
  }
  const scoutView=()=>ArchipelagoArt.scoutTransform(w,h,scoutCam);
  function clampScout(){
    scoutCam.x=Math.max(-365,Math.min(365,scoutCam.x));
    scoutCam.y=Math.max(-205,Math.min(205,scoutCam.y));
  }
  function panBy(x,y){
    const camera=scouting?scoutCam:cam,zoom=scouting?scoutView().zoom:cam.zoom;
    camera.x+=x/zoom;camera.y+=y/zoom;
    if(scouting)clampScout();else clampChart();
    schedule();
  }
  function zoomBy(factor,x=w/2,y=h/2,fromX=x,fromY=y){
    if(scouting){
      const view=scoutView(),next=Math.max(.85,Math.min(2.8,scoutCam.zoom*factor));
      const originX=view.x+scoutCam.x*view.zoom,originY=view.y+scoutCam.y*view.zoom;
      const nextZoom=view.zoom*next/scoutCam.zoom;
      scoutCam.x+=(fromX-originX)/view.zoom-(x-originX)/nextZoom;
      scoutCam.y+=(fromY-originY)/view.zoom-(y-originY)/nextZoom;
      scoutCam.zoom=next;clampScout();schedule();return;
    }
    const next=Math.max(minZoom(),Math.min(2.45,cam.zoom*factor));
    cam.x+=(fromX-w/2)/cam.zoom-(x-w/2)/next;
    cam.y+=(fromY-h/2)/cam.zoom-(y-h/2)/next;cam.zoom=next;
    clampChart();schedule();
  }
  function centre(){
    cam.x=cam.y=0;cam.zoom=size();schedule();
  }
  function resize(){
    if(!opened()||villagePaused)return;
    const rect=root.getBoundingClientRect(),oldSize=size();
    w=Math.max(1,Math.round(root.clientWidth||rect.width||width));
    h=Math.max(1,Math.round(root.clientHeight||rect.height||height));
    const ratio=Math.min(2,window.devicePixelRatio||1,Math.sqrt(2800000/(w*h)));
    surface.width=Math.round(w*ratio);surface.height=Math.round(h*ratio);
    const seaRatio=Math.min(ratio,1.25);
    seaSurface.width=Math.round(w*seaRatio);seaSurface.height=Math.round(h*seaRatio);
    if(mapSignature)cam.zoom=Math.max(minZoom(),Math.min(2.45,cam.zoom*size()/oldSize));
    if(!panel.hidden)measureCard();
    if(scouting)measureScoutStats();
    schedule();
  }
  function measureCard(){
    if(!panel.classList.contains('chart-island-card')){cardSize=null;return;}
    const pin=markers.find(marker=>marker.node===selected)?.pin;
    cardSize={width:panel.offsetWidth,height:panel.offsetHeight,
      badgeHeight:pin?.querySelector('.chart-pin-icon')?.offsetHeight||30};
  }
  function positionCard(){
    if(!cardSize||panel.hidden||scouting)return;
    const [x,y]=screen(selected.x,selected.y);
    const visible=x>=0&&x<=w&&y>=0&&y<=h;
    panel.classList.toggle('chart-card-offscreen',!visible);
    if(!visible)return;
    const {width,height,badgeHeight}=cardSize,radius=ArchipelagoArt.islandSize(selected).ry*cam.zoom;
    const inset=14,topMargin=72,bottomMargin=h-70,gap=10;
    const badgeBottom=y-Math.max(9,radius*.78);
    const above=badgeBottom-badgeHeight-gap-height,below=y+Math.max(26,radius*.91+20)+gap;
    const fitsAbove=above>=topMargin,fitsBelow=below+height<=bottomMargin;
    const right=x+30,left=x-width-30,side=right+width<=w-inset?'right':left>=inset?'left':null;
    const placement=fitsAbove?'above':fitsBelow?'below':side||(y>h/2?'above':'below');
    const clamp=(value,min,max)=>Math.round(Math.max(min,Math.min(Math.max(min,max),value)));
    const horizontal=placement==='left'||placement==='right';
    const cardLeft=clamp(horizontal?(placement==='left'?left:right):x-width/2,inset,w-width-inset);
    const badgeCenter=badgeBottom-badgeHeight/2;
    const cardTop=clamp(horizontal?badgeCenter-height/2:placement==='above'?above:below,topMargin,bottomMargin-height);
    panel.dataset.placement=placement;
    panel.style.setProperty('--chart-card-left',cardLeft+'px');
    panel.style.setProperty('--chart-card-top',cardTop+'px');
    panel.style.setProperty('--chart-card-arrow',(horizontal?clamp(badgeCenter-cardTop,17,height-17):clamp(x-cardLeft,17,width-17))+'px');
  }
  function draw(now){
    ctx.setTransform(surface.width/w,0,0,surface.height/h,0,0);
    ctx.clearRect(0,0,w,h);
    if(scouting){
      const view=scoutView();
      ArchipelagoArt.drawScout(ctx,w,h,scouting,scoutPlots,buildingId,editing,scoutCam,view,chartMotion()?now:0);
      positionScoutStats(view);
      paintSea(now);scheduleSea();return;
    }
    const remaining=flash?flash.end-now:0;
    const highlight=remaining>0?{region:flash.region,opacity:flash.reduced ? .52 : Math.min(1,remaining/520)}:null;
    for(const [id,reveal] of discoveries){
      const progress=Math.max(0,(now-reveal.started)/revealDuration);
      if(progress>=1||reducedMotion?.matches){discoveries.delete(id);continue;}
      reveal.opacity=1-progress*progress*(3-2*progress);
      reveal.pinOpacity=Math.max(0,Math.min(1,(progress-.38)/.62));
    }
    const progress=selectionStarted!==null&&chartMotion()?Math.min(1,Math.max(0,(now-selectionStarted)/selectionDuration)):1;
    const islandSelection=isRaidTarget(selected)?{id:selected.id,progress}:null;
    if(!islandSelection||progress===1)selectionStarted=null;
    ArchipelagoArt.drawChart(ctx,w,h,cam,highlight,discoveries.values(),islandSelection);
    paintSea(now);scheduleSea();
    if(discoveries.size||highlight&&!flash.reduced||selectionStarted!==null)schedule();
    positionCard();
    pins.style.setProperty('--chart-zoom',cam.zoom);
    for(const {pin,x,y,region} of markers){
      const [sx,sy]=screen(x,y);
      const hidden=sx< -80||sx>w+80||sy< -100||sy>h+100;
      if(pin.hidden!==hidden)pin.hidden=hidden;
      if(!hidden)pin.style.translate=Math.round(sx)+'px '+Math.round(sy)+'px';
      const reveal=discoveries.get(region);
      if(reveal)pin.style.opacity=String(reveal.pinOpacity);
      else if(pin.inert){pin.inert=false;pin.style.opacity='';}
    }
  }
  function marker(node,kind,text,art){
    const key=node.id,name=escape(node.name),active=selected?.id===key;
    return '<button type="button" class="chart-pin" data-chart-target="'+key+'" data-kind="'+kind+'" aria-pressed="'+active+
      '" aria-label="'+name+(kind==='fog'?(art==='gold'?'. Reveal for '+text+' gold':'. Radar level '+node.radar+' required'):
        kind==='ai'?'. Rival base, level '+node.tier:kind==='camp'?'. Liberated camp':kind==='resource'?'. Resource base':'')+'">'+
      '<span class="chart-pin-icon">'+(kind==='ai'?'<span class="chart-pin-level" aria-hidden="true">'+node.tier+'</span>':icon(art,kind==='fog'?17:23))+
      (kind==='home'?'<span class="chart-home-level" aria-hidden="true">'+playerLevel()+'</span>':'')+
      '</span><span class="chart-pin-name">'+text+'</span></button>';
  }
  function buildPins(){
    const visible=archipelagoSites.filter(archipelagoSiteVisible);
    const opened=new Set(state.archipelago.opened);
    const radar=archipelagoRadarLevel();
    const frontier=new Map();
    for(const region of archipelagoRegions){
      if(opened.has(region.id))continue;
      const neighbour=chartRegionNeighbour(region,opened);
      if(neighbour)frontier.set(region,neighbour);
    }
    pins.innerHTML=visible.map(site=>marker(site,state.archipelago.camps[site.id]?.owned?'camp':site.kind,escape(site.name),
      site.kind==='resource'?site.resource:'islandPlayer')).join('')+
      Array.from(frontier.keys(),region=>radar<region.radar?marker(region,'fog','Radar '+region.radar,'map'):
        marker(region,'fog',num(region.gold),'gold')).join('');
    markers=Array.from(pins.querySelectorAll('[data-chart-target]'),pin=>{
      const node=chartRegions.get(pin.dataset.chartTarget)||chartSites.get(pin.dataset.chartTarget);
      const neighbour=frontier.get(node);
      const x=node.x+(neighbour?(neighbour.x-node.x)*.38:0),y=node.y+(neighbour?(neighbour.y-node.y)*.3:0);
      if(pin.dataset.kind!=='fog')pin.style.setProperty('--island-span',ArchipelagoArt.islandSize(node).ry+'px');
      const reveal=discoveries.get(node.region);
      if(reveal){pin.inert=true;pin.style.opacity=String(reveal.pinOpacity);}
      pin.onclick=event=>{
        select(node,true);
        if(event.detail===0){
          const first=panel.querySelector('.chart-actions button:not([disabled])')||panel.querySelector('.chart-dismiss');
          first?.focus({preventScroll:true});
        }
      };
      pin.onfocus=()=>{
        if(!pin.matches(':focus-visible'))return;
        const [sx,sy]=screen(x,y);
        if(sx<55||sx>w-55||sy<118||sy>h-123){cam.x=x;cam.y=y;clampChart();schedule();}
      };
      return {pin,node,x,y,region:node.region};
    });
  }
  function select(node,animate=false){
    selected=node;
    selectionStarted=animate&&isRaidTarget(node)&&chartMotion()?performance.now():null;
    clearTimeout(flash?.timer);
    flash=null;
    if(node&&chartRegions.has(node.id)&&!state.archipelago.opened.includes(node.id)){
      const reduced=reducedMotion?.matches;
      const duration=reduced?440:740;
      flash={region:node,end:performance.now()+duration,reduced,timer:setTimeout(schedule,duration)};
    }
    schedule();
    for(const pin of pins.querySelectorAll('[data-chart-target]'))pin.setAttribute('aria-pressed',String(pin.dataset.chartTarget===node?.id));
    renderPanel(true);
  }
  function scout(site,back=null){
    selectionStarted=null;
    scouting=site;editing=false;buildingId=null;
    friendScoutBack=back;
    scoutCam.x=scoutCam.y=0;scoutCam.zoom=1;
    pins.hidden=panel.hidden=$('cameraControls').hidden=true;
    panel.replaceChildren();infoSignature='';cardSize=null;
    $('scoutHud').hidden=false;
    $('scoutRewards').hidden=!!back;
    $('chartBack').hidden=!!back;
    $('scoutFriendsBack').hidden=!back;
    root.classList.add('chart-scouting');
    surface.setAttribute('aria-label','Scout view of '+site.name+'. Arrow keys pan, plus or minus zoom, and bracket keys select buildings.');
    renderScout();schedule();surface.focus({preventScroll:true});
  }
  function leaveScout(){
    scouting=null;editing=false;buildingId=null;scoutPlots=[];
    friendScoutBack=null;
    scoutLayoutKey=scoutStatsKey=scoutControlsKey=scoutTroopsKey='';
    pins.hidden=$('cameraControls').hidden=false;$('scoutHud').hidden=$('scoutRewards').hidden=true;
    root.classList.remove('chart-scouting');
    surface.setAttribute('aria-label','Archipelago chart. Arrow keys pan and plus or minus zoom. Tab moves to islands and regions.');
  }
  function backToChart(){
    leaveScout();
    update(true);schedule();
    pins.querySelector('[data-chart-target="'+selected?.id+'"]')?.focus({preventScroll:true});
  }
  function exitScout(){
    if(!friendScoutBack){backToChart();return;}
    const back=friendScoutBack;
    close();
    void back();
  }
  function visitFriend(id,name,base,back){
    const {buildings,shoreSeed}=createRaidMission(base.buildings,[],{
      hqProgress:base.hqProgress,defenseHealth:base.defenseHealth,defenseDamage:base.defenseDamage
    });
    const source=base.buildings.find(b=>!b.building&&!b.stored),anchor=buildings[0];
    const paths=anchor?(base.paths??[]).flatMap(tile=>{
      const [tx,ty]=tile.split(',').map(Number),size=anchor.mag;
      const x=anchor.x+(tx-source.x)*size,y=anchor.y+(ty-source.y)*size;
      return x>=0&&y>=0&&x+size<=12&&y+size<=raidBeachEdge(x+size/2,shoreSeed)-.4?[[x,y,size]]:[];
    }):[];
    open();
    scout({id:'friend-'+id,kind:'friend',name,tier:base.hq,seed:shoreSeed,plots:buildings,paths},back);
  }
  function funds(){
    if(!scouting){
      $('chartTitle').textContent='Archipelago';
      const radar=archipelagoRadarLevel();
      $('chartRadar').textContent=radar?'Radar level '+radar+' · '+state.archipelago.opened.length+' / '+archipelagoRegions.length+' regions charted':'Build a Radar in Support to chart more islands';
    }
  }
  function update(force=false){
    if(!opened())return;
    funds();
    if(scouting){renderScout();return;}
    const owned=Object.keys(state.archipelago.outposts).filter(id=>state.archipelago.outposts[id].owned);
    const camps=Object.keys(state.archipelago.camps).filter(id=>state.archipelago.camps[id].owned);
    const key=JSON.stringify([state.archipelago.opened,state.archipelago.legacyOpened,camps,owned,archipelagoRadarLevel(),playerLevel()]);
    if(key!==mapSignature||force){mapSignature=key;buildPins();schedule();}
    if(selected&&!scouting&&chartSites.has(selected.id)&&!archipelagoSiteVisible(selected))selected=null;
    renderPanel();
  }
  function heading(title,kicker){
    return '<header class="chart-detail-head"><div><p>'+kicker+'</p><h2>'+escape(title)+'</h2></div>'+
      '<button type="button" class="chart-dismiss" aria-label="Close selection" data-chart-action="dismiss">'+icon('close',21)+'</button></header>';
  }
  function renderScoutStats(building){
    const key=JSON.stringify([scouting.id,building]);
    if(key===scoutStatsKey)return;
    scoutStatsKey=key;
    const stats=$('scoutStats');
    stats.hidden=!building;
    if(!building)return;
    const supplies=building.type==='raidSupplies',name=supplies?'Supplies':types[building.type].name;
    const level=supplies?'':'Level '+building.l;
    const rows=building.mine?[]:[['Health',num(building.maxHealth)]];
    const range=raidDefenseRange(building),minimum=raidDefenseMinimum(building);
    if(range)rows.push([building.mine?'Trigger range':'Range',building.defenseReach||range.toLocaleString()+' tiles']);
    if(minimum)rows.push(['Blind spot',minimum.toLocaleString()+' tiles']);
    if(building.defense){
      const splash=building.defense[3];
      rows.push(['Damage / sec',raidDefenseDps(building).toLocaleString()]);
      if(splash)rows.push(['Splash radius',splash.toLocaleString()+' tiles']);
      if(building.shockDuration)rows.push(['Shock duration',building.shockDuration.toLocaleString()+' s']);
    }else if(building.mine){
      rows.push(['Blast damage',num(Math.round(building.mine))],['Blast radius',raidMineBlastRadius(building)+' tiles']);
      if(building.mineStun)rows.push(['Shock duration',building.mineStun+' s']);
    }
    else if(supplies)rows.push(['Raid energy','+'+raidBuildingEnergy]);
    stats.innerHTML='<header class="scout-building-level"><strong>'+escape(name)+'</strong>'+
      (level?'<span>'+level+'</span>':'')+'</header><dl>'+rows.map(([label,value])=>
      '<div><dt>'+label+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>';
    measureScoutStats();
    say([name,level,...rows.map(([label,value])=>label+' '+value)].filter(Boolean).join('. '));
  }
  function measureScoutStats(){
    const stats=$('scoutStats');
    scoutStatsWidth=stats.offsetWidth||212;
    scoutStatsHeight=stats.offsetHeight||0;
    stats.style.setProperty('--scout-stats-height',scoutStatsHeight+'px');
  }
  function positionScoutStats(view){
    const building=scoutSelection();
    if(!building)return;
    const stats=$('scoutStats'),[x,y]=raidProject(building.cx,building.cy);
    const sx=view.x+x*view.zoom,sy=view.y+y*view.zoom;
    const modelTop=view.y+ArchipelagoArt.scoutBuildingTop(scouting,building)*view.zoom;
    stats.classList.toggle('scout-stats-offscreen',sx<0||sx>w||sy<0||modelTop>h);
    const above=modelTop-scoutStatsHeight-12;
    const gap=35*view.zoom,sideRoom=scoutStatsWidth+gap+20;
    let cardX=sx,cardY=above;
    if(above<76){
      const side=w-sx>=sideRoom?1:sx>=sideRoom?-1:0;
      cardX+=side*(gap+scoutStatsWidth/2);
      cardY=side?Math.max(122,(modelTop+sy-scoutStatsHeight)/2):sy+18;
    }
    stats.style.setProperty('--scout-x',Math.round(cardX)+'px');
    stats.style.setProperty('--scout-y',Math.round(cardY)+'px');
  }
  function inspectBuilding(building){
    buildingId=building?.id??null;
    renderScout();schedule();
  }
  function cycleScoutBuilding(direction){
    if(!scoutPlots.length)return;
    const index=scoutPlots.findIndex(b=>b.id===buildingId),count=scoutPlots.length;
    const building=scoutPlots[index<0?(direction>0?0:count-1):(index+direction+count)%count];
    const view=scoutView(),[x,y]=raidProject(building.cx,building.cy);
    const sx=view.x+x*view.zoom,sy=view.y+y*view.zoom;
    if(sx<w*.15||sx>w*.85||sy<h*.24||sy>h*.71){scoutCam.x=x;scoutCam.y=y;clampScout();}
    GameAudio.play('tap');inspectBuilding(building);
  }
  function renderScout(){
    const node=scouting,outpost=own(),owned=!!outpost?.owned,raidable=isRaidTarget(node);
    const layoutKey=JSON.stringify([node.id,outpost?.layout,raidable]);
    if(scoutLayoutKey!==layoutKey){
      scoutLayoutKey=layoutKey;
      if(node.kind==='friend')scoutPlots=node.plots;
      else{
        const base=raidLayout(node);
        scoutPlots=chartedMission(node,base,[],{supplies:raidable}).buildings.map((plot,i)=>
          ({...plot,id:base[i]?.id??'supplies-'+plot.id}));
      }
      if(!scoutSelection())buildingId=null;
      if(!owned)editing=false;
      schedule();
    }
    const building=scoutSelection();
    renderScoutStats(building);
    const squads=raidable?raidLandingSquads(state.landingCraft,constructionHeadquarters()):[];
    const troops=$('scoutTroops');
    troops.hidden=!raidable;
    const troopKey=JSON.stringify(squads);
    if(raidable&&troopKey!==scoutTroopsKey){
      scoutTroopsKey=troopKey;
      troops.innerHTML='<h2>Troops available</h2>'+(squads.length?'<ul>'+squads.map(s=>{
        const name=escape(landingTroops[s.type].name);
        return '<li data-scout-berth="'+s.berth+'" title="'+s.count+' '+name+' · Craft '+s.berth+'">'+
          UI.troopImage(s.type,'scout-troop-portrait',true)+'<strong class="scout-troop-count">'+s.count+
          '</strong><span class="visually-hidden"> '+name+', landing craft '+s.berth+'</span></li>';
      }).join('')+'</ul>':'<p>No troops loaded</p>');
    }
    const blocker=raidable?raidReason(node,squads):'',reward=raidable?archipelagoReward(node):null;
    const output=owned?archipelagoOutput(node,outpost):null;
    const controlKey=JSON.stringify([node.id,raidable,owned,blocker,reward,output,outpost?.stock,outpost?.chooseUpgrade,editing,owned?building:null]);
    if(controlKey===scoutControlsKey)return;
    scoutControlsKey=controlKey;
    $('chartTitle').textContent=node.name;
    $('chartRadar').textContent=node.kind==='friend'?'Friend’s island · Headquarters level '+node.tier:
      owned?'Your resource base':(node.kind==='resource'?'Resource base':'Rival base')+' · Level '+node.tier;
    $('scoutRewards').innerHTML=reward?'<strong>Victory rewards</strong><div>'+Object.entries(reward).map(([key,amount])=>cost(key,amount)).join('')+'</div>':
      owned?'<div>'+cost(node.resource,output)+'<span>'+labels[node.resource]+' per hour</span></div>':'';
    const reason=$('scoutBlocker');
    reason.hidden=!blocker;reason.textContent=blocker;
    const actions=$('scoutActions'),focused=actions.contains(document.activeElement)?document.activeElement.dataset.chartAction:null;
    actions.innerHTML=raidable?action('attack','<strong>Attack</strong>'+cost('gold',attackCost(node)),{className:'map-action',disabled:!!blocker,description:blocker}):owned?
      action('collectOutpost','Collect '+labels[node.resource]+' '+cost(node.resource,outpost.stock),{disabled:!outpost.stock})+
      (outpost.chooseUpgrade?action('outpostUpgrade','Upgrade',{primary:true,disabled:!building||building.l>=buildingLevelCap(building.type),description:!building?'Select a building to upgrade.':''}):'')+
      action('editOutpost',editing?'Finish moving':'Move buildings',{art:'move'})+
      (editing?'<div class="chart-move" aria-label="Move selected building">'+[
        ['up','North','↑'],['left','West','←'],['down','South','↓'],['right','East','→']
      ].map(([key,label,symbol])=>action(key,symbol,{disabled:!building,accessibleName:'Move '+label})).join('')+'</div>':''):'';
    actions.querySelectorAll('[data-chart-action]').forEach(button=>button.onclick=()=>perform(button.dataset.chartAction));
    if(focused)(actions.querySelector('[data-chart-action="'+focused+'"]:not(:disabled)')||$('chartBack')).focus({preventScroll:true});
  }
  function renderPanel(force=false){
    if(scouting){renderScout();return;}
    if(!selected){panel.hidden=true;infoSignature='';cardSize=null;return;}
    const node=selected,region=chartRegions.has(node.id)?archipelagoRegionInfo(node.id):null;
    const outpost=state.archipelago.outposts[node.id],camp=state.archipelago.camps[node.id],materials=state.archipelago.materials;
    const canRaid=node.kind==='resource'||node.kind==='ai';
    const raidBlocker=canRaid&&!outpost?.owned&&!camp?.owned?raidReason(node,raidLandingSquads(state.landingCraft,constructionHeadquarters())):'';
    const signature=JSON.stringify([node.id,region?.reason,region?.opened,outpost?.owned,
      outpost?.chooseUpgrade,outpost?.layout,!!outpost?.stock,outpost?.reclaimed,camp?.owned,camp?.lastRaidAt,materials,state.profile.name,raidBlocker]);
    const stock=$('outpostStock');
    if(stock&&outpost)stock.textContent=num(outpost.stock);
    const campStock=$('campGoldStock');
    if(campStock&&camp)campStock.textContent=num(camp.stock);
    if(signature===infoSignature&&!force)return;
    infoSignature=signature;
    const active=document.activeElement,key=panel.contains(active)?active.dataset?.chartAction:null;
    const anchored=!region;
    const raidCard=anchored&&isRaidTarget(node);
    let html;
    if(region){
      html=heading(node.name,region.opened?'Charted waters':'Uncharted waters')+
        '<p class="chart-detail-copy">'+(region.opened?'These waters are now on your chart.':
          region.reason==='Not enough gold'?'You need more gold to chart this region.':
          region.reason?region.reason+'.':'Reveal '+chartBasesPerReveal+' island bases here.')+'</p>'+
        (region.opened?'':'<div class="chart-actions">'+action('reveal','Reveal '+cost('gold',region.gold),{primary:true,disabled:!!region.reason})+'</div>');
    }else if(node.kind==='home'){
      html=heading(state.profile.name,'Home island')+'<div class="chart-actions">'+action('home','Return home',{primary:true,art:'home'})+'</div>';
    }else if(node.kind==='village'){
      html=heading(node.name,'Free village')+'<div class="chart-output">'+cost('gold',node.rate)+'<span>gold per hour</span></div>'+
        '<p class="chart-detail-copy">Tribute stays on the island until transport is available.</p>';
    }else if(camp?.owned){
      html=heading(node.name,'Liberated camp')+'<div class="chart-output">'+cost('gold',campGoldRate(node))+
        '<span>gold per hour</span></div><p class="chart-detail-copy"><strong id="campGoldStock">'+num(camp.stock)+
        '</strong> gold stored at the camp.</p>'+
        (camp.lastRaidAt?'<p class="chart-detail-copy chart-camp-report">The camp repelled the last rival raid.</p>':'');
    }else if(raidCard){
      html='<div class="chart-raid-grid"><section><h3 class="chart-reward-title">Rewards</h3>'+
        '<ul class="chart-raid-reward-list">'+Object.entries(archipelagoReward(node)).map(([key,amount])=>
          '<li>'+cost(key,amount)+'</li>').join('')+'</ul></section>'+
        '<div class="chart-actions">'+action('scout','Scout')+
        action('attack','<span>Attack</span>'+cost('gold',attackCost(node)),
          {disabled:!!raidBlocker,primary:true,description:raidBlocker})+'</div></div>';
    }else{
      const resource=node.kind==='resource',owned=!!outpost?.owned,reward=archipelagoReward(node);
      const kicker=owned?'Your resource base':outpost?.reclaimed||camp?'Reclaimed by rivals':
        resource?'Resource base · Level '+node.tier:'AI base · Level '+node.tier;
      html=heading(node.name,kicker);
      if(resource){
        const output=archipelagoOutput(node,outpost),name=labels[node.resource];
        html+='<div class="chart-output">'+cost(node.resource,output)+'<span>'+name+' per hour</span></div>';
        if(owned)html+='<p class="chart-detail-copy"><strong id="outpostStock">'+num(outpost.stock)+'</strong> '+name.toLowerCase()+' held on the island.</p>'+
          '<div class="chart-actions">'+action('collectOutpost','Collect '+name,{art:node.resource,disabled:!outpost.stock})+'</div>'+
          (!sandboxResources&&outpost.recaptureAt?'<p class="chart-detail-copy">Rivals return in '+
            UI.duration(Math.max(0,Math.ceil((outpost.recaptureAt-Date.now())/1000)))+'.</p>':'');
        else if(!materials[node.resource])html+='<p class="chart-detail-copy">Complete '+(node.resource==='stone'?'a Stone Quarry':'a Stone Quarry and Iron Mine')+' to unlock this material.</p>';
      }else html+='<h3 class="chart-reward-title">Victory reward</h3><div class="chart-rewards">'+
        Object.entries(reward).map(([key,amount])=>cost(key,amount)).join('')+'</div>';
      if(camp)html+='<p class="chart-detail-copy chart-camp-report">Rivals captured this camp. Retake it to resume gold production.</p>';
      if(owned)html+='<div class="chart-actions">'+action('scout','Visit base',{primary:true})+'</div>';
    }
    panel.classList.toggle('chart-island-card',anchored);
    panel.classList.toggle('chart-raid-card',raidCard);
    panel.classList.remove('chart-card-offscreen');
    panel.innerHTML=anchored?'<div class="chart-card-content">'+html+'</div>':html;
    panel.hidden=false;
    measureCard();positionCard();
    panel.querySelectorAll('[data-chart-action]').forEach(button=>button.onclick=()=>perform(button.dataset.chartAction));
    if(key)panel.querySelector('[data-chart-action="'+key+'"]:not([disabled])')?.focus({preventScroll:true});
  }
  function tryMove(x,y){
    if(moveOutpostBuilding(scouting.id,buildingId,x,y)){
      GameAudio.play('place');
      say('Building moved.');renderPanel();schedule();
    }else say('That plot is occupied or outside the island.');
  }
  function perform(id){
    if(id==='dismiss'){
      const marker=pins.querySelector('[data-chart-target="'+selected.id+'"]');
      select(null);marker?.focus({preventScroll:true});
    }else if(id==='home')SceneTravel.go(close);
    else if(id==='reveal'){
      const cloud=reducedMotion?.matches?null:ArchipelagoArt.captureCloudCover(selected);
      if(!revealArchipelagoRegion(selected.id)){update(true);return;}
      clearTimeout(flash?.timer);flash=null;
      if(cloud)discoveries.set(selected.id,{cloud,started:performance.now(),opacity:1,pinOpacity:0});
      say(selected.name+' charted. '+chartBasesPerReveal+' island bases revealed.');
      UI.updateHUD();
      renderPanel(true);
      surface.focus({preventScroll:true});
    }else if(id==='scout'){
      const site=selected;
      if(site)SceneTravel.go(()=>scout(site));
    }
    else if(id==='attack')launchRaid(scouting||selected);
    else if(id==='collectOutpost'){
      const amount=collectOutpost((scouting||selected).id);
      if(amount){
        const resource=(scouting||selected).resource;
        UI.updateHUD();GameAudio.collect({[resource]:amount});say('Collected '+num(amount)+' '+labels[resource].toLowerCase()+'.');
      }
      else say('There is no room in your storage.');
      renderPanel(true);
    }
    else if(id==='editOutpost'){
      editing=!editing;renderPanel(true);schedule();
    }else if(id==='outpostUpgrade'){
      if(upgradeOutpostBuilding(scouting.id,buildingId)){say('Building upgraded.');renderPanel(true);schedule();}
    }else if(editing){
      const step={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[id],b=scoutSelection();
      if(step&&b)tryMove(b.x+step[0],b.y+step[1]);
    }
  }

  function local(event){
    return gameViewport.canvasPoint(event,surface,w,h);
  }
  function pointerDown(event){
    if(event.button!==0&&event.pointerType==='mouse')return;
    const point=local(event);
    surface.setPointerCapture?.(event.pointerId);pointers.set(event.pointerId,point);
    if(pointers.size===1)gesture={point,moved:false};
    else if(gesture)gesture.moved=true;
  }
  function pointerMove(event){
    if(!pointers.has(event.pointerId)||!gesture)return;
    const old=pointers.get(event.pointerId),point=local(event);
    pointers.set(event.pointerId,point);
    if(pointers.size===2){
      const other=[...pointers.entries()].find(([id])=>id!==event.pointerId)[1];
      const before=Math.hypot(old[0]-other[0],old[1]-other[1]),after=Math.hypot(point[0]-other[0],point[1]-other[1]);
      if(before>5)zoomBy(after/before,(point[0]+other[0])/2,(point[1]+other[1])/2,(old[0]+other[0])/2,(old[1]+other[1])/2);
      return;
    }
    if(pointers.size>2||!gesture.moved&&Math.hypot(point[0]-gesture.point[0],point[1]-gesture.point[1])<5)return;
    const origin=gesture.moved?old:gesture.point;
    gesture.moved=true;panBy(origin[0]-point[0],origin[1]-point[1]);
  }
  function pointerEnd(event){
    if(!pointers.has(event.pointerId))return;
    pointers.delete(event.pointerId);
    if(event.type==='pointerup'&&gesture&&!gesture.moved&&!pointers.size){
      if(!scouting){
        if(selected)GameAudio.play('tap');
        select(null);
      }
      else{
        const [px,py]=local(event),view=scoutView(),x=(px-view.x)/view.zoom,y=(py-view.y)/view.zoom;
        const building=ArchipelagoArt.scoutBuildingAt(scouting,scoutPlots,x,y);
        if(!building&&editing&&buildingId)tryMove(Math.floor((y/16+12+x/32)/2),Math.floor((y/16+12-x/32)/2));
        else{
          if(building||buildingId)GameAudio.play('tap');
          inspectBuilding(building);
        }
      }
    }
    if(!pointers.size)gesture=null;
  }
  function init(){
    root=$('archipelago');surface=$('chartCanvas');pins=$('chartPins');panel=$('chartDetails');
    ctx=surface.getContext('2d');seaSurface=$('chartSea');seaCtx=seaSurface.getContext('2d',{alpha:false});
    const scoutFooter=$('scoutFooter'),scoutHud=$('scoutHud');
    new ResizeObserver(()=>scoutHud.style.setProperty('--scout-footer-height',scoutFooter.offsetHeight+'px')).observe(scoutFooter);
    $('overviewButton').onclick=()=>SceneTravel.go(open);
    $('centreButton').onclick=()=>SceneTravel.go(close);
    $('chartBack').onclick=$('scoutFriendsBack').onclick=()=>SceneTravel.go(exitScout);
    window.addEventListener('resize',resize);
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden){
        cancelAnimationFrame(frame);frame=0;
        cancelAnimationFrame(seaFrame);seaFrame=0;
      }
      else schedule();
    });
    reducedMotion?.addEventListener('change',schedule);
    surface.addEventListener('pointerdown',pointerDown);
    surface.addEventListener('pointermove',pointerMove);
    surface.addEventListener('pointerup',pointerEnd);
    surface.addEventListener('pointercancel',pointerEnd);
    surface.addEventListener('lostpointercapture',pointerEnd);
    surface.addEventListener('wheel',event=>{
      event.preventDefault();zoomBy(Math.exp(-event.deltaY*.0019),...local(event));
    },{passive:false});
    root.addEventListener('keydown',event=>{
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();
        if(scouting)SceneTravel.go(exitScout);else if(selected)perform('dismiss');else SceneTravel.go(close);
      }else if(event.target===surface){
        const step=arrows[event.key];
        if(step)panBy(step[0]*80,step[1]*80);
        else if(scouting&&(event.key==='['||event.key===']'))cycleScoutBuilding(event.key===']'?1:-1);
        else if(event.key==='+'||event.key==='=')zoomBy(1.24);
        else if(event.key==='-')zoomBy(1/1.24);
        else return;
        event.preventDefault();event.stopPropagation();
      }
    });
  }
  function open(){
    if(opened())return;
    savedFocus=document.activeElement;
    if(!editSession&&!selection)A.clearSelection();
    root.hidden=false;$('hudRoot').inert=true;$('hudRoot').classList.add('chart-open');
    $('overviewButton').setAttribute('aria-expanded','true');
    canvas.inert=true;
    resize();centre();update(true);
    surface.focus({preventScroll:true});
  }
  function close(){
    if(!opened())return;
    discoveries.clear();
    root.hidden=true;$('hudRoot').inert=UI.isModalOpen();$('hudRoot').classList.remove('chart-open');
    $('overviewButton').setAttribute('aria-expanded','false');
    canvas.inert=false;
    pointers.clear();gesture=null;leaveScout();select(null);
    cancelAnimationFrame(frame);frame=0;
    cancelAnimationFrame(seaFrame);seaFrame=0;
    if(!UI.isModalOpen())(['overviewButton','friendsButton'].includes(savedFocus?.id)?savedFocus:$('overviewButton')).focus({preventScroll:true});
    resumeRendering();
  }
  return {init,update,opened,resize,visitFriend,close:()=>{SceneTravel.cancel();close();}};
})();
