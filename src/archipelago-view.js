const ArchipelagoView=(()=>{
  const labels={gold:'Gold',wood:'Wood',stone:'Stone',iron:'Iron',wheat:'Wheat',gems:'Gems',medal:'Medals'};
  const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
  const cam={x:0,y:0,zoom:1},scoutCam={x:0,y:0,zoom:1};
  const revealDuration=860,selectionDuration=430,discoveries=new Map();
  const chestFeedback=new Set();
  const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let root,surface,ctx,seaSurface,seaCtx,pins,panel,w=0,h=0,frame=0,seaFrame=0,lastSeaDraw=-Infinity;
  let upgradePick=null,upgradeHover=null;
  let selected=null,scouting=null,preview=null,buildingId=null,mapSignature='',infoSignature='',outpostEdit=null;
  let scoutPlots=[],scoutLayoutKey='',scoutStatsKey='',scoutControlsKey='',scoutTroopsKey='';
  let savedFocus=null,gesture=null,markers=[],flash=null,cardSize=null,selectionStarted=null,friendScoutBack=null;
  let chestZoom=null,lastSeaView="",markerLayout="",activityTravel=null,activityPulse=null;
  let rival=null,rivalOwner=null,rivalRefresh=0,rivalRequest=null,rivalStatus='',scoutRequest=null;
  const seaInterval=1000/30,chartSettleMs=135;
  let lastCameraMove=-Infinity,settleTimer=0,hadDiscoveries=false,refinementFrames=10,chestTapWidth=52;
  const pointers=new Map();
  const num=value=>Math.floor(value).toLocaleString();
  const size=()=>Math.max(.51,Math.min(1.24,w/1230,h/730));
  const minZoom=()=>Math.min(w,h)*.94/(2*chartRadius);
  const distant=()=>cam.zoom<size()*.24;
  const escape=text=>UI.escape(text);
  const own=()=>scouting&&state.archipelago.outposts[scouting.id];
  const raidLayout=site=>state.archipelago.outposts[site.id]?.layout||archipelagoLayout(site);
  const scoutSelection=()=>preview||scoutPlots.find(b=>b.id===buildingId);
  const opened=()=>!!root&&!root.hidden;
  const chartMotion=()=>ambientMotion&&!reducedMotion?.matches;
  const isRaidTarget=site=>(site?.kind==='ai'||site?.kind==='resource')&&
    !state.archipelago.camps[site.id]?.owned&&!state.archipelago.outposts[site.id]?.owned;
  const chartedMission=(site,base,squads,options)=>createRaidMission(base,squads,{
    charted:true,straightBeach:true,tier:site.tier,seed:site.seed,resource:site.kind==='resource',...archipelagoDefenseStrength(site),...options
  });
  function raidReason(site,squads){
    if(state.archipelago.outposts[site.id]?.owned||state.archipelago.camps[site.id]?.owned)
      return 'You already control this island.';
    if(site.kind==='resource'&&!archipelagoSiteVisible(site))return 'Chart this resource base first.';
    if(!squads.some(s=>landingTroops[s.type].damage))return 'Load attacking troops at your harbour first.';
    if(!afford({gold:archipelagoAttackCost(site)}))return 'You need more gold to launch this raid.';
    return '';
  }
  function launchRaid(destination){
    const site=archipelagoEncounter(destination);
    const progress=constructionHeadquarters(),hq=headquartersProgress();
    const squads=raidLandingSquads(state.landingCraft,progress),reason=raidReason(site,squads);
    if(reason){say(reason);update(true);return;}
    const boostTime=Date.now();
    const mission=chartedMission(site,raidLayout(site),squads,{
      gunboat:{hq,level:readyGunboatLevel(state.gunboat,progress),
        abilityLevels:readyGunboatAbilityLevels(state.gunboat,hq)},
      troopLevels:readyTroopLevels(state,progress),
      supplies:true,rally:true,matchGunboatStats:true,
      deploymentTicks:16,
      troopHealth:statueMultiplier('troopHealth')*raidTimedTroopMultiplier(state,'troopHealth',boostTime),
      troopDamage:statueMultiplier('troopDamage')*raidTimedTroopMultiplier(state,'troopDamage',boostTime)
    });
    const cost=archipelagoAttackCost(site),creative=sandboxResources;
    let paid=false,saved;
    BattleView.open(site,mission,{cost,rewards:archipelagoReward(site),onReplay:ActivityLog.recordBattle,back:()=>{
      if(!opened())return;
      if(saved?.outpostUpgrade&&outpostDefenceChoices(state.archipelago.outposts[site.id]).length){
        selected=chartSites.get(site.id);scout(selected);
      }else if(saved?.won){selected=null;backToChart();surface.focus({preventScroll:true});}
      else{select(site);scout(site);}
    },start:async()=>{
      if(!paid){
        const loaded=raidLandingSquads(state.landingCraft,constructionHeadquarters());
        const problem=raidReason(site,loaded);
        if(problem||creative!==sandboxResources||!archipelagoSiteVisible(site)||
            archipelagoEncounter(chartSites.get(site.id)).tier!==site.tier||
            !sameRaidLoadout(loaded,squads,true))throw new Error(problem||'Your island changed. Scout the base again.');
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
            !sameRaidLoadout(loaded,squads,true)) {
          const error=new Error('Your island changed. Scout the base again.');error.status=412;throw error;
        }
        const previousCraft=deepCopy(state.landingCraft);
        const earned={loot:{},xp:0};
        removeRaidCasualties(state.landingCraft,result.losses);
        const now=Date.now(),headquarters=constructionHeadquarters();
        for(const craft of state.landingCraft)refillLandingCraft(craft,headquarters,now);
        const persisted=result.won?resolveArchipelagoBattle(site.id,true,now,sandboxResources,site,earned):save();
        if(!persisted){
          state.landingCraft=previousCraft;
          throw new Error('The raid result could not be saved.');
        }
        saved={...result,...earned,cost:sandboxResources?0:cost,captured:result.won&&site.kind==='resource',
          outpostUpgrade:result.won&&site.kind==='resource'&&outpostDefenceChoices(state.archipelago.outposts[site.id]).length>0,
          liberated:result.won&&site.kind==='ai'};
        if(result.won)selected=null;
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
    const flat=view.zoom<=.18;
    const animated=chartMotion()&&!flat&&(!!scouting||now-lastCameraMove>=chartSettleMs);
    const signature=flat?['flat',w,h,!!scouting].join(','):[view.x,view.y,view.zoom,w,h,!!scouting,animated].join(',');
    // A camera move must repaint synchronously to keep water anchored to the map.
    // Stationary animation has its own budget and need not repaint on every map effect.
    if(signature===lastSeaView&&(!animated||now-lastSeaDraw<seaInterval-.5))return;
    lastSeaView=signature;
    seaCtx.setTransform(seaSurface.width/w,0,0,seaSurface.height/h,0,0);
    ArchipelagoArt.drawWater(seaCtx,w,h,view,!!scouting,animated?now:0);
    lastSeaDraw=now;
  }
  function scheduleSea(){
    if(!opened()||BattleView.opened()||villagePaused||document.hidden||!chartMotion()||(!scouting&&cam.zoom<=.18)||seaFrame)return;
    seaFrame=requestAnimationFrame(now=>{
      seaFrame=0;
      if(!opened()||BattleView.opened()||villagePaused||document.hidden||!chartMotion()||(!scouting&&cam.zoom<=.18)||frame)return;
      if(now-lastSeaDraw>=seaInterval-.5&&(scouting||!pointers.size)){
        if(scouting)draw(now);
        else {paintSea(now);GameFps.paint("map",now);}
      }
      scheduleSea();
    });
  }
  function screen(x,y){return [w/2+(x-cam.x)*cam.zoom,h/2+(y-cam.y)*cam.zoom];}
  function clampChart(){
    const limitX=Math.max(0,chartRadius-w/(2*cam.zoom)),limitY=Math.max(0,chartRadius-h/(2*cam.zoom));
    cam.x=Math.max(-limitX,Math.min(limitX,cam.x));
    cam.y=Math.max(-limitY,Math.min(limitY,cam.y));
  }
  function moveChart(){
    lastCameraMove=performance.now();refinementFrames=10;
    clearTimeout(settleTimer);
    settleTimer=setTimeout(schedule,chartSettleMs+5);
    clampChart();
    if(selected&&(distant()||chartRegions.has(selected.id)))select(null);
    else schedule();
  }
  const scoutView=()=>ArchipelagoArt.scoutTransform(w,h,scoutCam);
  // Friend villages render on the world canvas beneath the independently scaled chart UI.
  function friendView(scene){
    const zoom=scene.scale*w/width,zoomY=scene.scale*h/height;
    return {x:w/2+scene.camera.x*zoom,y:h/2+scene.camera.y*zoomY,zoom,zoomY};
  }
  function clampScout(){
    scoutCam.x=Math.max(-365,Math.min(365,scoutCam.x));
    scoutCam.y=Math.max(-205,Math.min(205,scoutCam.y));
  }
  function panBy(x,y){
    activityTravel=null;
    if(scouting?.scene){
      const view=scouting.scene;
      view.camera.x-=x*width/w/view.scale;view.camera.y-=y*height/h/view.scale;
      withFriendVillageScene(view,clampCamera);schedule();return;
    }
    const camera=scouting?scoutCam:cam,zoom=scouting?scoutView().zoom:cam.zoom;
    const previousX=cam.x,previousY=cam.y;
    camera.x+=x/zoom;camera.y+=y/zoom;
    if(scouting){clampScout();schedule();}
    else{clampChart();if(cam.x!==previousX||cam.y!==previousY)moveChart();}
  }
  function zoomBy(factor,x=w/2,y=h/2,fromX=x,fromY=y){
    activityTravel=null;
    if(scouting?.scene){
      const view=scouting.scene,next=Math.max(fit*.20,Math.min(fit*4,view.scale*factor));
      view.camera.x+=((x-w/2)/next-(fromX-w/2)/view.scale)*width/w;
      view.camera.y+=((y-h/2)/next-(fromY-h/2)/view.scale)*height/h;
      view.scale=next;withFriendVillageScene(view,clampCamera);schedule();return;
    }
    if(scouting){
      const view=scoutView(),next=Math.max(.85,Math.min(2.8,scoutCam.zoom*factor));
      const originX=view.x+scoutCam.x*view.zoom,originY=view.y+scoutCam.y*view.zoom;
      const nextZoom=view.zoom*next/scoutCam.zoom;
      scoutCam.x+=(fromX-originX)/view.zoom-(x-originX)/nextZoom;
      scoutCam.y+=(fromY-originY)/view.zoom-(y-originY)/nextZoom;
      scoutCam.zoom=next;clampScout();schedule();return;
    }
    const previousX=cam.x,previousY=cam.y,previousZoom=cam.zoom;
    const next=Math.max(minZoom(),Math.min(2.45,cam.zoom*factor));
    cam.x+=(fromX-w/2)/cam.zoom-(x-w/2)/next;
    cam.y+=(fromY-h/2)/cam.zoom-(y-h/2)/next;cam.zoom=next;
    clampChart();
    if(cam.x!==previousX||cam.y!==previousY||cam.zoom!==previousZoom)moveChart();
  }
  function centre(){
    cam.x=cam.y=0;cam.zoom=size();schedule();
  }
  function resize(){
    if(!opened()||villagePaused)return;
    chestZoom=null;markerLayout=lastSeaView="";refinementFrames=10;
    const rect=root.getBoundingClientRect(),oldSize=size(),fitted=cam.zoom<=minZoom()+.0001;
    w=Math.max(1,Math.round(root.clientWidth||rect.width||width));
    h=Math.max(1,Math.round(root.clientHeight||rect.height||height));
    resizeChartBuffer();
    const seaRatio=Math.min(window.devicePixelRatio||1,1);
    seaSurface.width=Math.round(w*seaRatio);seaSurface.height=Math.round(h*seaRatio);
    if(mapSignature){
      cam.zoom=fitted?minZoom():Math.max(minZoom(),Math.min(2.45,cam.zoom*size()/oldSize));
      clampChart();
    }
    if(!panel.hidden)measureCard();
    schedule();
  }
  function resizeChartBuffer(){
    // The chart's labels are HTML, so they stay sharp independently of the map bitmap.
    // Keep the original full-resolution backing store for close-up scouting.
    const pixels=scouting?4600000:2350000,maximum=scouting?3:1.75;
    const ratio=Math.min(maximum,window.devicePixelRatio||1,Math.sqrt(pixels/(w*h)));
    const bw=Math.round(w*ratio),bh=Math.round(h*ratio);
    if(surface.width!==bw)surface.width=bw;
    if(surface.height!==bh)surface.height=bh;
  }
  function measureCard(){
    if(!panel.classList.contains('chart-island-card')){cardSize=null;return;}
    const pin=markers.find(marker=>marker.node===selected)?.pin;
    const explore=panel.classList.contains('chart-explore-card');
    // Resource counters wrap to a second row on short and rotated screens.
    // Convert their lower edge to chart units once when the card is measured.
    const counters=$('resources').getBoundingClientRect();
    const hudBottom=gameViewport.canvasPoint({clientX:counters.left,clientY:counters.bottom},root,w,h)[1];
    cardSize={width:panel.offsetWidth,height:panel.offsetHeight,hudBottom,
      badgeHeight:explore?pin?.offsetHeight||44:pin?.querySelector('.chart-pin-icon')?.offsetHeight||30};
  }
  function positionCard(){
    if(!cardSize||panel.hidden||scouting)return;
    const explore=panel.classList.contains('chart-explore-card');
    const marker=explore?markers.find(marker=>marker.node===selected):null;
    const [x,y]=screen(marker?.x??selected.x,marker?.y??selected.y);
    const visible=x>=0&&x<=w&&y>=0&&y<=h;
    panel.classList.toggle('chart-card-offscreen',!visible);
    if(!visible)return;
    const {width,height,badgeHeight}=cardSize,radius=explore?0:ArchipelagoArt.islandSize(selected).ry*cam.zoom;
    const inset=14,gap=10,topMargin=Math.max(72,Math.min(h-height-inset,(cardSize.hudBottom||0)+12));
    const bottomMargin=Math.max(h-70,topMargin+height);
    const badgeBottom=explore?y+badgeHeight/2:y-Math.max(9,radius*.78);
    const above=badgeBottom-badgeHeight-gap-height,below=(explore?badgeBottom:y+Math.max(26,radius*.91+20))+gap;
    const fitsAbove=above>=topMargin,fitsBelow=below+height<=bottomMargin;
    const right=x+30,left=x-width-30,side=explore?null:right+width<=w-inset?'right':left>=inset?'left':null;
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
  function focusActivityIsland(site){
    if(!opened()||scouting||BattleView.opened()||!archipelagoSiteVisible(site))return false;
    select(null);
    activityPulse=null;
    activityTravel={site,started:performance.now(),from:{...cam}};
    surface.focus({preventScroll:true});
    schedule();
    return true;
  }
  function advanceActivityTravel(now){
    if(!activityTravel)return;
    const {site,started,from}=activityTravel;
    if(!archipelagoSiteVisible(site)){activityTravel=null;return;}
    const reduced=Boolean(reducedMotion?.matches);
    const t=reduced?1:Math.min(1,Math.max(0,(now-started)/660));
    const ease=t*t*(3-2*t);
    const zoom=Math.max(minZoom(),Math.min(2.45,Math.max(from.zoom,size()*.88,.71)));
    const tx=Math.max(0,chartRadius-w/(2*zoom)),ty=Math.max(0,chartRadius-h/(2*zoom));
    const x=Math.max(-tx,Math.min(tx,site.x)),y=Math.max(-ty,Math.min(ty,site.y));
    cam.x=from.x+(x-from.x)*ease;
    cam.y=from.y+(y-from.y)*ease;
    cam.zoom=from.zoom+(zoom-from.zoom)*ease;
    clampChart();
    if(t<1){schedule();return;}
    activityTravel=null;
    activityPulse={site,started:now,reduced};
    select(archipelagoEncounter(site));
    say('Showing '+site.name+' on the map.');
  }
  function drawActivityPulse(now){
    if(!activityPulse)return;
    const {site,started,reduced}=activityPulse,elapsed=now-started;
    if(elapsed>=1400){activityPulse=null;return;}
    const [x,y]=screen(site.x,site.y),{rx,ry}=ArchipelagoArt.islandSize(site);
    const loop=reduced?0:(elapsed%700)/700;
    const spread=6+loop*20;
    const fade=reduced ? .95 : (1-.65*loop)*Math.min(1,(1400-elapsed)/310);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(x,y,Math.max(18,rx*cam.zoom)+spread,Math.max(12,ry*cam.zoom)+spread,0,0,Math.PI*2);
    ctx.lineWidth=7;
    ctx.strokeStyle='rgba(16,54,72,'+fade*.82+')';
    ctx.stroke();
    ctx.strokeStyle='rgba(255,224,122,'+fade+')';
    ctx.lineWidth=3.5;
    ctx.stroke();
    ctx.restore();
    if(reduced){
      if(!activityPulse.timer)activityPulse.timer=setTimeout(schedule,Math.max(1,1400-elapsed));
    }else schedule();
  }
  function draw(now){
    advanceActivityTravel(now);
    ctx.setTransform(surface.width/w,0,0,surface.height/h,0,0);
    ctx.clearRect(0,0,w,h);
    for(const {effect,x,y,origin,launch} of chestFeedback){
      const [sx,sy]=screen(x,y);
      effect.style.translate=Math.round(sx)+'px '+Math.round(sy)+'px';
      if(now<launch){origin[0]=sx;origin[1]=sy-8;}
    }
    if(resourceFlights.some(flight=>flight.viewport)||!rewardCanvas.hidden){drawResourceEffects(now,true);schedule();}
    if(scouting?.scene){
      const scene=scouting.scene;
      if(scene.fit!==fit){scene.scale*=fit/scene.fit;scene.fit=fit;}
      refreshFriendVillageScene(scene,Date.now());
      withFriendVillageScene(scene,()=>{
        const building=scoutSelection();
        const mark=building?buildingSelectionMark(building):null;
        paintVillageFrame(now,mark);
        if(building){
          renderScoutStats(building);
          const object=sceneObjects().find(o=>o.building===building);
          if(object)positionScoutStats(friendView(scene),object);
        }
      });
      if(chartMotion())schedule();
      return;
    }
    if(scouting){
      const view=scoutView();
      const layout=preview?scoutPlots.map(b=>b.id===buildingId?preview:b):scoutPlots;
      ArchipelagoArt.drawScout(ctx,w,h,scouting,layout,upgradePick?(upgradeHover??buildingId):buildingId,!!preview,scoutCam,view,chartMotion()?now:0,!!upgradePick);
      positionScoutStats(view);
      paintSea(now);scheduleSea();GameFps.paint("scout",now);return;
    }
    const remaining=flash?flash.end-now:0;
    const highlight=remaining>0?{region:flash.region,opacity:flash.reduced ? .52 : Math.min(1,remaining/520)}:null;
    const syncRevealPins=discoveries.size||hadDiscoveries;
    for(const [id,reveal] of discoveries){
      const progress=Math.max(0,(now-reveal.started)/revealDuration);
      if(progress>=1||reducedMotion?.matches){discoveries.delete(id);continue;}
      reveal.opacity=1-progress*progress*(3-2*progress);
      reveal.pinOpacity=Math.max(0,Math.min(1,(progress-.38)/.62));
    }
    const progress=selectionStarted!==null&&chartMotion()?Math.min(1,Math.max(0,(now-selectionStarted)/selectionDuration)):1;
    const islandSelection=isRaidTarget(selected)||selected?.kind==='rival'?{id:selected.id,progress}:null;
    if(!islandSelection||progress===1)selectionStarted=null;
    const moving=!!activityTravel||now-lastCameraMove<chartSettleMs;
    const refine=ArchipelagoArt.drawChart(ctx,w,h,cam,highlight,discoveries.values(),islandSelection,rival,moving||refinementFrames<=0);
    if(refine)refinementFrames--;
    drawActivityPulse(now);
    paintSea(now);scheduleSea();GameFps.paint("map",now);
    const rolling=UI.paintResourceMotion(now);
    if(refine||rolling||discoveries.size||highlight&&!flash.reduced||selectionStarted!==null)schedule();
    // Selection animations change the artwork, not the overlay geometry.
    const geometry=[w,h,cam.x,cam.y,cam.zoom,selected?.id].join(",");
    if(markerLayout!==geometry){
      markerLayout=geometry;
      const detail=cam.zoom/size(),markerScale=Math.max(.57,Math.min(1.07,.45+.55*detail));
      if(pins.style.getPropertyValue('--marker-scale')!==String(markerScale))pins.style.setProperty('--marker-scale',markerScale);
      const far=distant();
      pins.classList.toggle('chart-pins-distant',far);
      if(root.style.getPropertyValue('--chart-zoom')!==String(cam.zoom))root.style.setProperty('--chart-zoom',cam.zoom);
      if(chestZoom!==cam.zoom&&!far)positionChests();
      for(const {pin,x,y} of markers){
        if(far&&pin.dataset.kind!=='home')continue;
        const [sx,sy]=screen(x,y);
        const hidden=sx< -80||sx>w+80||sy< -100||sy>h+100;
        if(pin.hidden!==hidden)pin.hidden=hidden;
        if(!hidden){
          const translate=Math.round(sx)+'px '+Math.round(sy)+'px';
          if(pin.style.translate!==translate)pin.style.translate=translate;
        }
      }
      if(!far)arrangeChartLabels(markerScale);
    }
    positionCard();
    if(syncRevealPins){
      for(const {pin,region} of markers){
        const reveal=discoveries.get(region);
        if(reveal)pin.style.opacity=String(reveal.pinOpacity);
        else if(pin.inert){pin.inert=false;pin.style.opacity='';}
      }
      hadDiscoveries=discoveries.size>0;
    }
  }
  function arrangeChartLabels(scale){
    // Estimate text boxes in screen space. No DOM measurements in the camera loop.
    const blockers=new Map(),labels=[];
    const cells=(rect,visit)=>{
      const left=Math.floor(rect[0]/64),right=Math.floor(rect[2]/64),top=Math.floor(rect[1]/64),bottom=Math.floor(rect[3]/64);
      for(let y=top;y<=bottom;y++)for(let x=left;x<=right;x++)if(visit(x+4096*y))return true;
      return false;
    };
    const reserve=rect=>cells(rect,key=>{
      const group=blockers.get(key);
      if(group)group.push(rect);else blockers.set(key,[rect]);
      return false;
    });
    for(const {pin,node,x,y,label,span} of markers){
      if(pin.hidden||!node||distant())continue;
      const [sx,sy]=screen(x,y),kind=pin.dataset.kind;
      if(['home','rival','ai','resource','fog'].includes(kind)){
        const lift=kind==='fog'?0:(kind==='resource'||kind==='rival')?6+(38+span*.16)*cam.zoom:Math.max(9,span*cam.zoom*.78);
        const height=kind==='fog'?24:(kind==='home'?35:27)*scale;
        const top=kind==='fog'?sy-height/2:sy-lift-height;
        const halfWidth=kind==='fog'?38:height/2;
        reserve([sx-halfWidth-3,top-2,sx+halfWidth+5,top+height+3]);
      }
      if(!label)continue;
      const priority=node.id===selected?.id?3:kind==='home'?2:kind==='rival'?1:0;
      const width=Math.min(98,label.length*6.3+3)*scale,y0=sy+Math.max(10,span*cam.zoom*.91);
      labels.push({pin,priority,rect:[sx-width/2-3,y0-2,sx+width/2+3,y0+14*scale]});
    }
    const overlaps=(a,b)=>a[0]<b[2]&&b[0]<a[2]&&a[1]<b[3]&&b[1]<a[3];
    labels.sort((a,b)=>b.priority-a.priority);
    for(const {pin,priority,rect} of labels){
      const skip=!priority&&cells(rect,key=>blockers.get(key)?.some(other=>overlaps(rect,other)));
      pin.classList.toggle('chart-label-crowded',skip);
      if(!skip)reserve(rect);
    }
  }
  function marker(node,kind,text,art){
    const key=node.id,name=escape(node.name),active=selected?.id===key;
    const settled=kind==='camp'||kind==='village';
    const captured=kind==='camp'||(kind==='resource'&&state.archipelago.outposts[key]?.owned);
    const label=captured||kind==='fog'?'':'<span class="chart-pin-name">'+text+'</span>';
    const badge=settled?'':'<span class="chart-pin-icon">'+
      (kind==='ai'?'<span class="chart-pin-level" aria-hidden="true">'+node.tier+'</span>':kind==='home'?'<span class="crest-face" id="islandCrest"></span>':kind==='rival'?'<span class="crest-face">'+FriendNetworkUI.avatar(node.avatar||node.avatarPreset?node:{avatarPreset:'rook'})+'</span>':icon(art,kind==='fog'?17:23))+
      (kind==='home'||kind==='resource'||kind==='rival'?'<span class="chart-home-level" aria-hidden="true">'+(kind==='home'?playerLevel():kind==='rival'?node.playerLevel:node.tier)+'</span>':'')+
      '</span>';
    return '<button type="button" class="chart-pin" data-chart-target="'+key+'" data-kind="'+kind+'" aria-pressed="'+active+
      (kind==='resource'?'" data-resource="'+node.resource+'" data-owned="'+Boolean(captured):'')+
      '" aria-label="'+name+(kind==='fog'?'. Explore for '+text+' gold':
        kind==='rival'?'. Rival player, level '+node.playerLevel+', HQ '+node.tier:kind==='ai'?'. Rival base, level '+node.tier:kind==='camp'?'. Liberated camp':kind==='village'?'. Free village':
        kind==='resource'?'. '+(captured?'Owned':'Unowned')+' resource base, level '+node.tier:'')+'">'+(kind==='fog'?'<span class="chart-fog-price" aria-hidden="true">'+icon(art,15)+'<span>'+text+'</span></span>':badge+label)+'</button>';
  }
  function buildPins(){
    chestZoom=null;markerLayout="";
    const visible=archipelagoSites.filter(site=>site.id!==rival?.slotId&&archipelagoSiteVisible(site));
    if(rival)visible.push(rival);
    const opened=new Set(state.archipelago.opened);
    const radar=archipelagoRadarLevel();
    const frontier=new Map();
    for(const region of chartActiveRegions){
      if(opened.has(region.id))continue;
      const neighbour=chartRegionNeighbour(region,opened);
      if(neighbour)frontier.set(region,neighbour);
    }
    const chests=chartRockFormations.filter(chartChestAvailable);
    pins.innerHTML=visible.map(site=>marker(archipelagoEncounter(site),state.archipelago.camps[site.id]?.owned?'camp':site.kind,escape(site.kind==='rival'?'@'+site.username:site.name),
      site.kind==='resource'?site.resource:'islandPlayer')).join('')+
      Array.from(frontier.keys(),region=>radar<region.radar?
        '<span class="chart-radar-label" data-radar-region="'+region.id+'">Radar level '+region.radar+' required</span>':
        marker(region,'fog',num(region.gold),'gold')).join('')+
      chests.map(rock=>'<button type="button" class="chart-pin chart-chest" data-chart-chest="'+rock.id+
        '" aria-label="Open treasure chest">'+icon('chartTreasure',40)+'</button>').join('');
    UI.paintHomePin();
    markers=Array.from(pins.querySelectorAll('[data-chart-target]'),pin=>{
      const node=chartRegions.get(pin.dataset.chartTarget)||chartSites.get(pin.dataset.chartTarget)||rival;
      const neighbour=frontier.get(node);
      const [x,y]=neighbour?chartPosition(node,node.x+(neighbour.x-node.x)*.28,
        node.y+(neighbour.y-node.y)*.28,40):[node.x,node.y];
      let span=0;
      if(pin.dataset.kind!=='fog'){
        const {rx,ry}=ArchipelagoArt.islandSize(node);
        span=ry;
        pin.style.setProperty('--island-span',ry+'px');
        pin.style.setProperty('--island-radius',rx+'px');
      }
      const reveal=discoveries.get(node.region);
      if(reveal){pin.inert=true;pin.style.opacity=String(reveal.pinOpacity);}
      pin.onclick=event=>{
        if(selected===node&&chartRegions.has(node.id)){select(null);return;}
        select(node,true);
        if(event.detail===0&&gesture?.pin!==pin){
          const first=panel.querySelector('.chart-actions button:not([disabled])')||panel.querySelector('.chart-dismiss');
          first?.focus({preventScroll:true});
        }
      };
      pin.onfocus=()=>{
        if(!pin.matches(':focus-visible'))return;
        const [sx,sy]=screen(x,y);
        if(sx<55||sx>w-55||sy<118||sy>h-123){cam.x=x;cam.y=y;clampChart();schedule();}
      };
      return {pin,node,x,y,span,label:pin.querySelector('.chart-pin-name')?.textContent,region:node.region};
    });
    const islands=markers.filter(marker=>marker.node===rival||chartSites.has(marker.node.id));
    for(const pin of pins.querySelectorAll('[data-radar-region]')){
      const node=chartRegions.get(pin.dataset.radarRegion);
      const [x,y]=chartPosition(node,node.x,node.y,0);
      markers.push({pin,node,x,y});
    }
    const chestPins=pins.querySelectorAll('[data-chart-chest]');
    chestTapWidth=Math.max(44,chestPins[0]?.offsetWidth||52);
    for(const pin of chestPins){
      const rock=chartRocks.get(pin.dataset.chartChest);
      const marker={pin,rock,x:rock.x,y:rock.y-10,region:rock.region,
        nearby:islands.filter(m=>Math.abs(m.x-rock.x)<500&&Math.abs(m.y-rock.y)<500)};
      if(discoveries.has(rock.region))pin.inert=true;
      pin.onclick=()=>openChest(rock,marker.x,marker.y);
      pin.onfocus=()=>{
        if(!pin.matches(':focus-visible'))return;
        const {x,y}=marker;
        const [sx,sy]=screen(x,y);
        if(sx<38||sx>w-38||sy<105||sy>h-65){cam.x=x;cam.y=y;clampChart();schedule();}
      };
      markers.push(marker);
    }
  }
  function positionChests(){
    // Touch targets stay finger-sized while the islands shrink. Keep the
    // centre of each island tappable, even when its chest sits on the shore.
    chestZoom=cam.zoom;
    const tap=chestTapWidth;
    const gap=Math.max(tap*.68,Math.min(tap+2,cam.zoom*90))/cam.zoom;
    for(const marker of markers){
      if(!marker.rock)continue;
      const {rock,nearby}=marker,x=rock.x,y=rock.y-10;
      const clearance=(px,py)=>nearby.reduce((d,m)=>Math.min(d,Math.hypot(px-m.x,py-m.y)),Infinity);
      marker.x=x;marker.y=y;
      let best=Infinity,nearest;
      for(const island of nearby){
        const distance=Math.hypot(x-island.x,y-island.y);
        if(distance<best){best=distance;nearest=island;}
      }
      if(best>=gap)continue;
      const heading=Math.atan2(y-nearest.y,x-nearest.x);
      for(const turn of [0,.65,-.65,1.3,-1.3,Math.PI]){
        const px=nearest.x+Math.cos(heading+turn)*gap,py=nearest.y+Math.sin(heading+turn)*gap;
        const space=clearance(px,py);
        if(space>best){marker.x=px;marker.y=py;best=space;}
        if(best>=gap-.01)break;
      }
    }
  }
  function openChest(rock,x,y){
    if(scouting||villagePaused||!chartChestAvailable(rock))return;
    const amount=claimChartChest(rock.id);
    if(!amount){say('Could not collect the gems.');return;}
    select(null);
    const [sx,sy]=screen(x,y),origin=[sx,sy-8],delay=280,animate=chartMotion();
    if(animate)queueResourceFlight('gems',amount,origin,{delay,viewport:true,count:amount});
    UI.updateHUD();
    GameAudio.play('reward');
    say('Treasure chest opened. '+num(amount)+(amount===1?' gem collected.':' gems collected.'));
    const effect=document.createElement('span');
    effect.className=animate?'chart-chest-feedback chart-chest-opening':'chart-chest-feedback';
    effect.setAttribute('aria-hidden','true');
    effect.innerHTML=(animate?'<span class="chart-chest-spark"></span>'+icon('chartTreasure',48):'')+
      '<span class="chart-chest-reward">'+icon('gems',19)+'+'+num(amount)+'</span>';
    effect.style.translate=Math.round(sx)+'px '+Math.round(sy)+'px';
    const feedback={effect,x,y,origin,launch:performance.now()+delay};
    chestFeedback.add(feedback);
    root.append(effect);
    setTimeout(()=>{effect.remove();chestFeedback.delete(feedback);},1200);
    surface.focus({preventScroll:true});
  }
  function select(node,animate=false){
    activityTravel=null;
    if(node!==selected){scoutRequest=null;rivalPreview=null;}
    selected=node;
    selectionStarted=animate&&(isRaidTarget(node)||node?.kind==='rival')&&chartMotion()?performance.now():null;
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
    activityTravel=activityPulse=null;
    for(const {effect} of chestFeedback)effect.remove();
    chestFeedback.clear();
    selectionStarted=null;
    scouting=site;preview=null;buildingId=null;outpostEdit=null;upgradePick=upgradeHover=null;
    resizeChartBuffer();
    friendScoutBack=back;
    scoutCam.x=scoutCam.y=0;scoutCam.zoom=1;
    pins.hidden=panel.hidden=$('cameraControls').hidden=true;
    panel.replaceChildren();infoSignature='';cardSize=null;
    $('scoutHud').hidden=false;
    $('chartActivityButton').hidden=$('chartRadar').hidden=true;
    $('scoutRewards').hidden=false;
    $('chartBack').hidden=!!back;
    $('scoutFriendsBack').hidden=!back;
    root.classList.add('chart-scouting');
    root.classList.toggle('chart-friend-scout',!!site.scene);
    surface.setAttribute('aria-label','Scout view of '+site.name+'. Arrow keys pan, plus or minus zoom, and bracket keys select buildings.');
    renderScout();schedule();surface.focus({preventScroll:true});
    if(outpostDefenceChoices(own()).length)chooseOutpostUpgrade(site);
  }
  function leaveScout(){
    clearTimeout(gesture?.hold);
    pointers.clear();gesture=null;
    $('outpostActions').hidden=true;
    scouting=null;preview=null;buildingId=null;outpostEdit=null;upgradePick=upgradeHover=null;scoutPlots=[];
    if(opened())resizeChartBuffer();
    friendScoutBack=null;
    scoutLayoutKey=scoutStatsKey=scoutControlsKey=scoutTroopsKey='';
    pins.hidden=$('cameraControls').hidden=false;$('scoutHud').hidden=$('scoutRewards').hidden=true;
    $('chartActivityButton').hidden=$('chartRadar').hidden=false;
    root.classList.remove('chart-scouting','chart-friend-scout','chart-outpost-editing');
    surface.setAttribute('aria-label','Archipelago chart. Arrow keys pan and plus or minus zoom. Tab moves to islands and regions.');
  }
  function backToChart(){
    leaveScout();
    update(true);schedule();
    pins.querySelector('[data-chart-target="'+selected?.id+'"]')?.focus({preventScroll:true});
  }
  function exitScout(){
    if(!friendScoutBack){
      if(scouting?.kind==='rival')rivalPreview=null;
      backToChart();return;
    }
    const back=friendScoutBack;
    close();
    void back();
  }
  const scoutingIsland=site=>opened()&&scouting===site;
  const homeSelected=()=>opened()&&!scouting&&selected?.kind==='home';
  function resumeScout(site){
    if(!scoutingIsland(site))return;
    renderScout();schedule();surface.focus({preventScroll:true});
  }
  function visitFriend(id,name,base,back,snapshot,practice=false){
    const scene=snapshot&&createFriendVillageScene(snapshot);
    if(scene){
      open(true);
      scout({id:'friend-'+id,kind:'friend',name,base,tier:base?.hqProgress??scene.village.level,plots:scene.village.buildings,scene},back);
      if(practice&&base)IslandBattles.setup(scouting);
      return;
    }
    const {buildings,shoreSeed}=createRaidMission(base.buildings,[],{
      hqProgress:base.hqProgress,defenseHealth:base.defenseHealth,defenseDamage:base.defenseDamage
    });
    const source=base.buildings.find(b=>!b.building&&!b.stored),anchor=buildings[0];
    const paths=anchor?(base.paths??[]).flatMap(tile=>{
      const [tx,ty]=tile.split(',').map(Number),size=anchor.mag;
      const x=anchor.x+(tx-source.x)*size,y=anchor.y+(ty-source.y)*size;
      return x>=0&&y>=0&&x+size<=12&&y+size<=raidBeachEdge(x+size/2,shoreSeed)-.4?[[x,y,size]]:[];
    }):[];
    open(true);
    scout({id:'friend-'+id,kind:'friend',name,base,tier:base.hqProgress,seed:shoreSeed,plots:buildings,paths},back);
    if(practice)IslandBattles.setup(scouting);
  }
  // A temporary marker is never part of the player's saved chart or its AI rewards.
  function survivalPlayer(){
    const cloud=globalThis.CloudVillage;
    return !sandboxResources&&cloud?.verified&&cloud.link?.island==='survival'?cloud.link.player.id:null;
  }
  async function refreshRival(){
    const owner=survivalPlayer();
    if(owner!==rivalOwner){
      rivalOwner=owner;rivalRequest=scoutRequest=rival=null;rivalRefresh=0;rivalStatus='';
      if(selected?.kind==='rival')selected=null;
    }
    if(!owner||rivalRequest||scoutRequest||scouting||!opened()||Date.now()<rivalRefresh||villagePaused||document.hidden)return;
    const request=rivalRequest={};
    if(!rival)rivalStatus='Looking for a rival near your HQ level…';
    try{
      let {opponent,refreshAt,returning}=await CloudVillage.api('chart/opponent');
      if(request!==rivalRequest||owner!==survivalPlayer())return;
      if(opponent?.pending&&!BattleView.opened()&&opened()&&!scouting){
        const {pending}=await CloudVillage.api('chart/opponent/'+encodeURIComponent(opponent.id)+'/base');
        if(request!==rivalRequest||owner!==survivalPlayer()||!opened()||scouting||BattleView.opened())return;
        if(pending)await IslandBattles.abandon(opponent.id,pending);
        ({opponent,refreshAt,returning}=await CloudVillage.api('chart/opponent'));
        if(request!==rivalRequest||owner!==survivalPlayer())return;
      }
      rivalRefresh=Math.min(Date.now()+15000,refreshAt||Infinity);
      rivalStatus=opponent?'':returning?'Rivals can return later and take over a captured camp.':'No suitable rival yet. Check back when more players are active.';
      if(scoutRequest||scouting){rivalRefresh=0;return;}
      const camp=opponent?.slotId&&chartSites.get(opponent.slotId);
      const next=opponent?{...(camp??{x:166,y:-129,seed:916,radius:65}),...opponent,
        id:'rival-'+opponent.id,opponentId:opponent.id,kind:'rival'}:null;
      if(JSON.stringify(rival)!==JSON.stringify(next)){
        rival=next;
        if(selected?.kind==='rival')selected=rival;
        mapSignature='';
      }
    }catch{
      if(request!==rivalRequest)return;
      rivalRefresh=Date.now()+30000;
      rivalStatus='Could not check for rivals. Reopen the map to retry.';
    }finally{
      if(request===rivalRequest){
        rivalRequest=null;
        if(opened()&&!scouting)update();
      }
    }
  }
  // Fetch once when a player pin is selected. The rewards, price and two
  // actions on the card then refer to a single read-only scouting snapshot.
  let rivalPreview=null;
  function previewRival(node){
    if(rivalPreview?.node===node)return rivalPreview;
    const entry=rivalPreview={node};
    entry.request=CloudVillage.api('chart/opponent/'+encodeURIComponent(node.opponentId)+'/base')
      .then(chart=>{
        if(chart.mode!=='chart'||chart.id!==node.opponentId)throw new Error('Map changed. Check for a new rival.');
        entry.chart=chart;
        return chart;
      }).catch(error=>{entry.error=error.message||'Could not scout this island.';})
      .finally(()=>{
        if(opened()&&selected===node&&!scouting&&entry===rivalPreview)renderPanel(true);
      });
    return entry;
  }
  function raidCardGrid(label,rewards,actions){
    return '<div class="chart-raid-grid"><section><h3 class="chart-reward-title">'+label+'</h3>'+
      '<ul class="chart-raid-reward-list">'+rewards+'</ul></section><div class="chart-actions">'+actions+'</div></div>';
  }
  function rivalCard(node){
    const {chart,error}=previewRival(node);
    const title=heading('@'+node.username,'Rival player · HQ '+(chart?.base?.hqProgress??node.tier));
    if(error)return title+'<p class="chart-detail-copy">'+escape(error)+'</p><div class="chart-actions">'+action('refreshRival','Try again')+'</div>';
    if(!chart)return title+'<p class="chart-detail-copy" role="status">Checking island…</p>';
    const pending=chart.pending;
    const reason=IslandBattles.blocker(chart,raidLandingSquads(state.landingCraft,constructionHeadquarters()));
    const description=reason;
    const rewards=Object.entries(chart.loot).map(([key,amount])=>'<li>'+cost(key,amount)+'</li>').join('');
    const prize=icon('medal',18)+'<strong>'+victoryMedalCount(Math.ceil(chart.base.hqProgress*1.42))+'</strong>';
    const actions=action('scoutRival','Scout',{disabled:!!scoutRequest,accessibleName:'Scout island for free'})+
      action('launchRival','<span>Attack</span>'+cost('gold',chart.cost),
        {disabled:!!scoutRequest||!!reason,primary:true,description})+
      (chart.playing&&!pending?action('refreshRival','Check again',{disabled:!!scoutRequest}):'');
    return '<h2 class="chart-rival-name">@'+escape(node.username)+'</h2>'+
      raidCardGrid('Reward',rewards+'<li><span class="chart-amount">'+prize+'</span></li>',actions)+
      (description?'<p class="chart-detail-copy">'+escape(description)+'</p>':'');
  }
  async function scoutRival(node,direct=false){
    if(!node||node.kind!=='rival'||scoutRequest||scouting||node!==selected)return;
    const request=scoutRequest={};
    renderPanel(true);
    try{
      const chart=await previewRival(node).request;
      if(!chart||!opened()||request!==scoutRequest||node!==selected||rivalOwner!==survivalPlayer())return;
      const scene=createFriendVillageScene(chart.scene);
      if(!scene)throw new Error('Could not load this island. Scout again later.');
      const site={...node,chart,base:chart.base,name:chart.name,tier:chart.base.hqProgress,scene,plots:scene.village.buildings};
      if(direct){
        scout(site);
        site.fromMap=true;
        await IslandBattles.attack(site);
      }else SceneTravel.go(()=>{
        if(opened()&&selected===node&&!scouting)scout(site);
      });
    }catch(error){
      if(request===scoutRequest&&opened()){
        toast(error.message||'Could not scout this player. Please try again.');
        rivalRefresh=0;rivalPreview=null;
      }
    }finally{
      if(scoutRequest===request){scoutRequest=null;renderPanel(true);}
    }
  }
  function finishRival(site,departed,keepSelected=false,won=false){
    if(!scoutingIsland(site))return;
    if(!departed&&!site.fromMap&&!site.launchFailed){resumeScout(site);return;}
    rivalPreview=null;
    rivalRefresh=0;
    if(won){rival=null;rivalRequest=null;mapSignature='';}
    if(departed&&!keepSelected)select(null);
    backToChart();
  }
  function refreshRivalLaunch(site){
    if(scoutingIsland(site))renderScout();
  }
  function squadStrip(squads,context){
    return '<h2>Troops available</h2>'+(squads.length?'<ul>'+squads.map(s=>{
      const name=escape(landingTroops[s.type].name);
      return '<li data-'+context+'-berth="'+s.berth+'" title="'+s.count+' '+name+' · Craft '+s.berth+'">'+
        UI.troopImage(s.type,'scout-troop-portrait',true)+'<strong class="scout-troop-count">'+s.count+
        '</strong><span class="visually-hidden"> '+name+', landing craft '+s.berth+'</span></li>';
    }).join('')+'</ul>':'<p>No troops loaded</p>');
  }
  function rankInsignia(page,tier){
    const field=['#338978','#357e91','#4372a2','#495ca0','#735caa','#944e8b',
      '#ac505a','#a85335','#9a6c2d','#336876','#374e76','#664082'][page];
    const metal=['#f7ae73','#e9f6ff','#ffdb66'][tier];
    const stars=Array.from({length:page%3+1},(_,i)=>{
      const x=32+(i-page%3/2)*13;
      return '<path transform="translate('+x+' 42)" d="M0-6 2-2 6-2 3 1 4 6 0 3-4 6-3 1-6-2-2-2Z"/>';
    }).join('');
    const stripes=Array.from({length:1+Math.floor(page/3)},(_,i)=>
      '<path transform="translate(0 '+(i*6-Math.floor(page/3)*3)+')" d="M16 23 32 15 48 23V29L32 21 16 29Z"/>').join('');
    return '<svg viewBox="0 0 64 66" aria-hidden="true" class="rank-insignia"><path fill="'+metal+'" stroke="#283d52" stroke-width="3" d="M5 10 32 3 59 10V36Q59 54 32 63 5 54 5 36Z"/>'+
      '<path fill="'+field+'" stroke="#354553" stroke-width="2" d="M10 14 32 8 54 14V36Q54 51 32 58 10 51 10 36Z"/>'+
      '<path fill="#ffffff24" d="M11 15 32 9 53 15V22L11 39Z"/><g fill="'+metal+'" stroke="#243c52" stroke-width="1.2" stroke-linejoin="round">'+stripes+stars+'</g></svg>';
  }
  function showRanks(){
    const {total}=state.medals,rank=medalRank(total),next=medalRanks[rank+1];
    const firstReady=medalRanks.findIndex((_,i)=>rankRewardReady(i));
    let page=Math.floor((firstReady<0?rank:firstReady)/3);
    UI.modal('Rank rewards','<div class="rank-summary">'+icon('medal',29)+'<strong>'+num(total)+' medals</strong><span>'+
      (next?num(next[0]-total)+' to '+next[1]:'Highest rank')+'</span></div>'+
      '<div class="rank-pages"><button type="button" class="ui-button" id="rankBack" aria-label="Previous rank page"></button>'+
      '<div id="rankCards" aria-live="polite"></div><button type="button" class="ui-button" id="rankForward" aria-label="Next rank page"></button></div>'+
      '<div id="rankPage"></div>',[],'medal');
    $('dialogPanel').classList.add('rank-panel');
    function render(){
      $('paneltitle').textContent='Rank rewards · '+medalGroups[page][0];
      $('rankBack').disabled=page===0;
      $('rankForward').disabled=page===medalGroups.length-1;
      $('rankPage').textContent=(page+1)+' / '+medalGroups.length;
      $('rankCards').innerHTML=[0,1,2].map(tier=>{
        const index=page*3+tier,[threshold,title]=medalRanks[index];
        const ready=rankRewardReady(index),claimed=state.claimedRanks?.includes(index);
        const footer=ready?'<button type="button" class="ui-button primary rank-claim" data-rank-claim="'+index+
          '" aria-label="Claim '+title+' rank reward">Claim</button>':claimed?(index===rank?'Current rank · Claimed':'Claimed'):
          index===rank?'Current rank':index<rank?'Achieved':num(threshold-total)+' to go';
        return '<section class="rank-card" aria-current="'+(index===rank)+'"><header>'+rankInsignia(page,tier)+
          '<div><strong>'+title+'</strong>'+cost('medal',threshold)+'</div></header><h3>'+(claimed?'Reward claimed':'All listed rewards')+'</h3>'+
          rankRewardChoices(index).map(({key,amount})=>'<div class="rank-reward">'+icon(key,29)+
            '<span>'+labels[key]+'</span><strong>'+num(amount)+'</strong></div>').join('')+
          '<footer>'+footer+'</footer></section>';
      }).join('');
      for(const button of $('rankCards').querySelectorAll('[data-rank-claim]'))
        button.onclick=()=>claimFullRankReward(button);
    }
    function changePage(delta){
      const nextPage=page+delta;
      if(nextPage<0||nextPage>=medalGroups.length)return;
      const previous=document.activeElement;
      page=nextPage;render();
      if(previous===$('rankForward')&&$('rankForward').disabled)$('rankBack').focus({preventScroll:true});
      else if(previous===$('rankBack')&&$('rankBack').disabled)$('rankForward').focus({preventScroll:true});
    }
    $('rankBack').onclick=()=>changePage(-1);
    $('rankForward').onclick=()=>changePage(1);
    render();
  }
  function claimFullRankReward(button){
    const index=Number(button.dataset.rankClaim),title=medalRanks[index]?.[1];
    const rect=button.getBoundingClientRect();
    const origin=rect.width&&rect.height?gameViewport.point(rect.left+rect.width/2,rect.top+rect.height/2):null;
    const result=claimRankReward(index);

    if(!result?.reward){UI.toast('Reward unavailable. Please try again.');return;}
    UI.closeModal();
    queueRewardFlights(result.reward,origin);
    UI.updateHUD();mapLoadout();schedule();
    GameAudio.collect(result.reward);
    UI.toast(title+' rewards claimed');
  }
  let hintTimer;
  function showMedalChest(){
    const info=medalChestInfo(),claim=state.medals.claims,hint=$('crateHint');
    clearTimeout(hintTimer);
    hint.hidden=true;
    if(!info.ready){
      hint.innerHTML='<strong>Supply crate progress</strong>'+(info.today>=dailyCrateLimit?
        'All eight crates claimed today. Daily allowance resets at midnight UK time.':
        'Earn five medals to unlock a supply crate. '+(medalsPerChest-state.medals.progress)+' more needed.');
      hint.hidden=false;
      hintTimer=setTimeout(()=>{hint.hidden=true;},3500);
      return;
    }
    UI.modal('Supply crate','<div class="crate-prompt">Choose one reward</div><div class="medal-choices">'+
      medalChestChoices(info.rank).map(({key,amount,full})=>
        '<div class="crate-choice">'+icon(key,40)+'<strong>'+num(amount)+'</strong><span>'+labels[key]+'</span>'+
        '<button type="button" class="ui-button" data-prize="'+key+'" aria-label="'+(full?'No room for ':'Claim ')+
        num(amount)+' '+labels[key]+'"'+(full?' disabled':'')+'>'+(full?'No space':'Claim')+'</button></div>'
      ).join('')+'</div>',[],'supplyCrate','crate');
    for(const button of $('panelbody').querySelectorAll('[data-prize]'))button.onclick=()=>{
      const key=button.dataset.prize,rect=button.getBoundingClientRect();
      const origin=rect.width&&rect.height?gameViewport.point(rect.left+rect.width/2,rect.top+rect.height/2):null;
      const amount=claimMedalChest(key,claim);
      if(!amount){UI.toast('Reward unavailable. Please try again.');return;}
      UI.closeModal();
      if(queueRewardFlights({[key]:amount},origin))schedule();
      UI.updateHUD();GameAudio.play('complete');
      UI.toast('+'+num(amount)+' '+(labels[key]||'Gems'));
    };
  }
  let loadoutSignature='',mapRankBadge=-1;
  function mapLoadout(){
    const squads=raidLandingSquads(state.landingCraft,constructionHeadquarters()),info=medalChestInfo();
    const {total,progress}=state.medals;
    const rankReady=medalRanks.some((_,i)=>rankRewardReady(i));
    const signature=JSON.stringify([squads,total,progress,info.today,sandboxResources,rankReady]);
    if(loadoutSignature===signature)return;
    loadoutSignature=signature;
    $('mapTroops').innerHTML=squadStrip(squads,'map');
    $('mapMedals').textContent=num(total);
    $('mapRank').textContent=medalRanks[info.rank][1];
    if(mapRankBadge!==info.rank){
      mapRankBadge=info.rank;
      $('mapRankBadge').innerHTML=rankInsignia(Math.floor(info.rank/3),info.rank%3);
    }
    $('chartRank').classList.toggle('rank-ready',rankReady);
    $('chartRank').setAttribute('aria-label',medalRanks[info.rank][1]+', '+num(total)+' medals. '+(rankReady?'Rank reward ready. ':'')+'View ranks');
    $('medalChest').hidden=sandboxResources;
    $('medalChest').classList.toggle('ready',info.ready);
    $('crateCount').textContent=info.today+'/'+dailyCrateLimit;
    $('medalChest').setAttribute('aria-label','Supply crate. '+(info.ready?'Claim reward. ':progress+' of '+medalsPerChest+' medals. ')+info.today+' of '+dailyCrateLimit+' claimed today.');
    $('chestProgress').innerHTML=info.ready?'Claim':'<span class="medal-slots" aria-hidden="true">'+Array.from({length:medalsPerChest},(_,i)=>
      '<i class="'+(i<progress?'earned':'')+'">'+icon('medal',18)+'</i>').join('')+'</span>';
    $('crateHint').hidden=true;
    if(UI.isModalOpen()&&$('panelbody').querySelector('[data-prize]'))showMedalChest();
  }
  function funds(){
    if(!scouting){
      mapLoadout();
      $('chartTitle').textContent='Archipelago';
      const radar=archipelagoRadarLevel();
      const charted=state.archipelago.opened.filter(id=>!chartRegions.get(id)?.retired).length;
      $('chartRadar').textContent=sandboxResources?'Creative · Entire map charted':radar?'Radar level '+radar+' · '+charted+' / '+chartActiveRegions.length+' regions charted':'Build a Radar in Support to chart more islands';
    }
  }
  function update(force=false){
    if(!opened())return;
    funds();
    if(scouting){renderScout();if(scouting.scene?.nextCompletion<=Date.now())schedule();return;}
    void refreshRival();
    const owned=Object.keys(state.archipelago.outposts).filter(id=>state.archipelago.outposts[id].owned);
    const camps=Object.keys(state.archipelago.camps).filter(id=>state.archipelago.camps[id].owned);
    const key=JSON.stringify([state.archipelago.opened,state.archipelago.legacyOpened,state.archipelago.treasureClaimed,camps,owned,archipelagoRadarLevel(),headquartersProgress(),playerLevel(),rival?.id]);
    if(key!==mapSignature||force){mapSignature=key;refinementFrames=10;buildPins();schedule();}
    if(selected&&(state.archipelago.opened.includes(selected.id)||
      chartSites.has(selected.id)&&!archipelagoSiteVisible(selected)))selected=null;
    renderPanel();
  }
  function heading(title,kicker){
    return '<header class="chart-detail-head"><div><p>'+kicker+'</p><h2>'+escape(title)+'</h2></div>'+
      '<button type="button" class="chart-dismiss" aria-label="Close selection" data-chart-action="dismiss">'+icon('close',21)+'</button></header>';
  }
  function renderScoutStats(building){
    const key=building?[scouting.id,building.id,building.type,building.l].join(':'):'none';
    if(key===scoutStatsKey)return;
    scoutStatsKey=key;
    const label=$('scoutStats');
    ArchipelagoArt.setBuildingLabel(label,building,scouting);
    if(!building||!scouting.base)return;
    const plot=scouting.base.buildings.find(b=>b.type===building.type&&b.x===building.x&&b.y===building.y);
    if(!plot)return;
    const info=document.createElement('span');
    if(plot.building)info.textContent='Under construction';
    else if(Object.hasOwn(mineRules,plot.type))info.textContent=mineRules[plot.type].damage[plot.l-1]+' damage';
    else{
      const {defenseHealth,defenseDamage}=scouting.base;
      const weapon=defenseStatsFor(plot.type,plot.l,defenseHealth,defenseDamage);
      const health=weapon?.health??islandStructureHealth(plot.type,plot.l,defenseHealth);
      info.textContent=num(health)+' HP'+(weapon?' · '+num(weapon.damage)+' DPS':'');
    }
    label.appendChild(info);
  }
  function positionScoutStats(view,object=null){
    const building=scoutSelection();
    if(!building)return;
    const size=types[building.type]?.size??1;
    const [x,y]=object?iso(building.x+size/2,building.y+size/2):raidProject(building.cx,building.cy);
    const top=object?object._bounds.top:ArchipelagoArt.scoutBuildingTop(scouting,building);
    if(preview)return;
    ArchipelagoArt.placeBuildingLabel($('scoutStats'),view,w,h,x,y,top);
    if(!own()?.owned||outpostEdit)return;
    const actions=$('outpostActions'),cx=view.x+x*view.zoom,cy=view.y+y*view.zoom;
    actions.hidden=cx<0||cx>w||cy<0||cy>h;
    if(actions.hidden)return;
    const inset=actions.offsetWidth/2+10;
    actions.style.left=Math.max(inset,Math.min(w-inset,cx))+'px';
    actions.style.top=Math.min(h-actions.offsetHeight-12,cy+size*16*view.zoom+10)+'px';
  }
  function inspectBuilding(building){
    if(upgradePick){confirmOutpostPick(building);return;}
    preview=null;
    buildingId=building?.id??null;
    renderScout();schedule();
  }
  function cycleScoutBuilding(direction){
    if(!scoutPlots.length)return;
    const index=scoutPlots.findIndex(b=>b.id===buildingId),count=scoutPlots.length;
    const building=scoutPlots[index<0?(direction>0?0:count-1):(index+direction+count)%count];
    if(scouting.scene){
      const scene=scouting.scene,size=types[building.type].size;
      const [x,y]=iso(building.x+size/2,building.y+size/2);
      const view=friendView(scene),sx=view.x+x*view.zoom,sy=view.y+y*view.zoomY;
      if(sx<w*.15||sx>w*.85||sy<h*.24||sy>h*.71){scene.camera.x=-x;scene.camera.y=-y;}
      GameAudio.play('click');inspectBuilding(building);return;
    }
    const view=scoutView(),[x,y]=raidProject(building.cx,building.cy);
    const sx=view.x+x*view.zoom,sy=view.y+y*view.zoom;
    if(sx<w*.15||sx>w*.85||sy<h*.24||sy>h*.71){scoutCam.x=x;scoutCam.y=y;clampScout();}
    if(upgradePick){buildingId=building.id;upgradeHover=building.id;schedule();say(types[building.type].name+(canImproveDefense(building)?'. Press Enter to select.':'. Not eligible.'));return;}
    GameAudio.play('click');inspectBuilding(building);
  }
  function renderScout(){
    const node=archipelagoEncounter(scouting),outpost=own(),owned=!!outpost?.owned,raidable=isRaidTarget(node);
    const player=node.kind==='rival',friendly=node.kind==='friend'&&!!node.base;
    if(upgradePick&&(upgradePick!==outpost||!outpostDefenceChoices(outpost).length)){upgradePick=upgradeHover=null;}
    if(outpostEdit&&!owned){outpostEdit=null;preview=null;}
    root.classList.toggle('chart-outpost-editing',!!outpostEdit);
    const layoutKey=JSON.stringify([node.id,node.tier,outpost?.layout,raidable]);
    if(scoutLayoutKey!==layoutKey){
      scoutLayoutKey=layoutKey;
      if(node.kind==='friend'||player)scoutPlots=node.plots;
      else{
        const base=raidLayout(node);
        scoutPlots=chartedMission(node,base,[],{supplies:raidable}).buildings.map((plot,i)=>
          ({...plot,id:base[i]?.id??'supplies-'+plot.id}));
      }
      if(!scoutSelection())buildingId=null;
      if(!owned||!buildingId)preview=null;
      schedule();
    }
    const building=scoutSelection();
    renderScoutStats(preview?null:building);
    const squads=node.chart?.pending?.mission.squads??(raidable||player?raidLandingSquads(state.landingCraft,constructionHeadquarters()):[]);
    const troops=$('scoutTroops');
    troops.hidden=!raidable&&!player;
    const troopKey=JSON.stringify(squads);
    if((raidable||player)&&troopKey!==scoutTroopsKey){
      scoutTroopsKey=troopKey;
      troops.innerHTML=squadStrip(squads,'scout');
    }
    const launching=player&&IslandBattles.launching(node);
    const blocker=launching?'Launching raid…':player?IslandBattles.blocker(node.chart,squads):raidable?raidReason(node,squads):'';
    const reward=player?node.chart.loot:raidable?archipelagoReward(node):null;
    const output=owned?archipelagoOutput(node,outpost):null;
    const full=owned&&state.res[node.resource]>=resourceCaps()[node.resource];
    const controlKey=JSON.stringify([node.id,node.tier,node.scene?.village.level,node.chart?.pending?.id,raidable,owned,blocker,reward,sandboxResources,output,full,outpost?.stock,outpost?.chooseUpgrade,!!upgradePick,!!outpostEdit,outpostEdit?.undo.length,!!preview,owned&&!preview?building:null]);
    if(controlKey===scoutControlsKey)return;
    scoutControlsKey=controlKey;
    $('chartTitle').textContent=player?'Raid · @'+node.chart.username:node.name;
    $('scoutRewards').innerHTML=friendly?'<strong>Friendly battle</strong><span>Free · No losses</span>':
      reward?UI.victoryPreview(reward,player?Math.ceil(node.tier*1.42):node.tier,player):
      owned?'<div>'+cost(node.resource,output)+'<span>'+labels[node.resource]+' per hour</span></div>':'';
    const reason=$('scoutBlocker');
    reason.hidden=!blocker;reason.textContent=blocker;
    const actions=$('scoutActions'),focused=actions.contains(document.activeElement)?document.activeElement.dataset.chartAction:null;
    actions.innerHTML=friendly?action('practice','Friendly battle',{art:'shield',primary:true}):
      player?((blocker&&!launching&&!node.chart.used?action('checkRival','Check again'):'')+
        action('attackPlayer','<strong>Attack</strong>'+cost('gold',node.chart.cost),{className:'map-action',disabled:!!blocker,description:blocker})):
      raidable?action('attack','<strong>Attack</strong>'+cost('gold',archipelagoAttackCost(node)),{className:'map-action',disabled:!!blocker,description:blocker}):
      !owned?'':upgradePick?'<span class="outpost-edit-hint">Pick a defence on the island</span>'+action('cancelOutpostPick','Cancel'):outpostEdit?
        '<span class="outpost-edit-hint">Drag buildings to move them. Changes save automatically.</span>'+
        action('undoOutpostEdit','Undo',{disabled:!outpostEdit.undo.length})+
        action('doneOutpostEdit','Done',{primary:true}):'';
    $('outpostEditDock').hidden=!owned||!!outpostEdit||!!upgradePick;
    const group=$('outpostActions');
    group.hidden=!owned||!building||!!preview||!!outpostEdit||!!upgradePick;
    group.replaceChildren();
    if(!group.hidden){
      const producer=building.type===outpostProducers[node.resource];
      group.innerHTML=action('outpostInfo','',{className:'spot-button',art:'info',accessibleName:'Info'})+
        (producer?action('collectOutpost','<span class="spot-cost">'+num(outpost.stock)+'</span>',{
          className:'spot-button '+(full?'storage-full':'spot-primary'),art:node.resource,
          accessibleName:'Collect '+labels[node.resource].toLowerCase(),disabled:full||!outpost.stock,
          description:full?'Storage full':num(outpost.stock)+' available'}):'');
      group.querySelectorAll('[data-chart-action]').forEach(button=>button.onclick=()=>perform(button.dataset.chartAction));
      schedule();
    }
    actions.querySelectorAll('[data-chart-action]').forEach(button=>button.onclick=()=>perform(button.dataset.chartAction));
    if(focused)(actions.querySelector('[data-chart-action="'+focused+'"]:not(:disabled)')||
      actions.querySelector('[data-chart-action="doneOutpostEdit"],[data-chart-action="editOutpost"]')||$('chartBack')).focus({preventScroll:true});
  }
  function ownedResourcePopup(node,outpost,boatReady){
    const output=archipelagoOutput(node,outpost);
    return '<h2 class="visually-hidden">'+escape(node.name)+'</h2><div class="chart-owned-resource-row">'+
      '<div class="chart-owned-production"><span>Production per hour</span>'+cost(node.resource,output)+
      action('boat','View boat',{className:'chart-owned-boat',disabled:!boatReady,
        description:boatReady?'':'The boat arrives with '+minimumBoatLoad+' resources on board.'})+'</div>'+
      '<div class="chart-actions">'+action('scout','Visit base',{primary:true,accessibleName:'Visit '+node.name})+'</div></div>';
  }
  function renderPanel(force=false){
    if(scouting){renderScout();return;}
    if(!selected){panel.hidden=true;infoSignature='';cardSize=null;return;}
    const node=archipelagoEncounter(selected),region=chartRegions.has(node.id)?archipelagoRegionInfo(node.id):null;
    const outpost=state.archipelago.outposts[node.id],camp=state.archipelago.camps[node.id],materials=state.archipelago.materials;
    const canRaid=node.kind==='resource'||node.kind==='ai';
    const raidBlocker=canRaid&&!outpost?.owned&&!camp?.owned?raidReason(node,raidLandingSquads(state.landingCraft,constructionHeadquarters())):'';
    const village=state.archipelago.villages[node.id],tribute=camp?.owned?camp:village;
    const product=tribute?'gold':outpost?.owned?node.resource:null;
    const boatReady=product&&resourceBoatKeys().length>0;
    const signature=JSON.stringify([node.id,node.tier,region?.reason,region?.opened,outpost?.owned,boatReady,
      node.kind==='home'?rivalStatus:null,node.kind==='rival'?[node.playing,node.busy,node.pending?.id,!!scoutRequest]:null,
      outpost?.chooseUpgrade,outpost?.layout,!!outpost?.stock,outpost?.reclaimed,camp?.owned,!!tribute?.stock,camp?.lastRaidAt,materials,state.profile.name,raidBlocker]);
    const stock=$('outpostStock');
    if(stock&&outpost)stock.textContent=num(outpost.stock);
    const campStock=$('campGoldStock');
    if(campStock&&tribute)campStock.textContent=num(tribute.stock);
    if(signature===infoSignature&&!force)return;
    infoSignature=signature;
    const active=document.activeElement,key=panel.contains(active)?active.dataset?.chartAction:null;
    const ownedResource=node.kind==='resource'&&!!outpost?.owned;
    const raidCard=isRaidTarget(node);
    const boatAction=product?action('boat','View boat',{art:'harbour',primary:true,disabled:!boatReady,
      description:boatReady?'':'The boat arrives with '+minimumBoatLoad+' resources on board.'}):'';
    let html;
    if(region){
      html='<div class="chart-actions">'+action('reveal','<span>Explore</span>'+cost('gold',region.gold),
        {primary:true,disabled:!!region.reason,description:region.reason,
          accessibleName:'Explore '+node.name+' for '+num(region.gold)+' gold'})+'</div>';
    }else if(node.kind==='home'){
      html=heading(state.profile.name,'Home island')+
        (rivalStatus?'<p class="chart-detail-copy">'+escape(rivalStatus)+'</p>':'')+
        '<div class="chart-actions">'+action('testHome','Test my defences',{art:'shield'})+
        (rival?action('locateRival','Find rival',{art:'islandPlayer'}):'')+
        action('home','Return home',{primary:true,art:'home'})+'</div>';
    }else if(node.kind==='rival'){
      html=rivalCard(node);
    }else if(tribute){
      html=heading(node.name,village?'Free village':'Liberated camp')+'<div class="chart-output">'+cost('gold',village?node.rate:campGoldRate(camp))+
        '<span>gold per hour</span></div><p class="chart-detail-copy"><strong id="campGoldStock">'+num(tribute.stock)+
        '</strong> gold for the resource boat.</p>'+
        (camp?.lastRaidAt?'<p class="chart-detail-copy chart-camp-report">The camp repelled the last rival raid.</p>':'')+
        '<div class="chart-actions">'+boatAction+'</div>';
    }else if(ownedResource){
      html=ownedResourcePopup(node,outpost,boatReady);
    }else if(raidCard){
      html=raidCardGrid('Rewards',Object.entries(archipelagoReward(node)).map(([key,amount])=>
        '<li>'+cost(key,amount)+'</li>').join(''),action('scout','Scout')+
        action('attack','<span>Attack</span>'+cost('gold',archipelagoAttackCost(node)),
          {disabled:!!raidBlocker,primary:true,description:raidBlocker}));
    }else{
      const resource=node.kind==='resource',reward=archipelagoReward(node);
      const kicker=outpost?.reclaimed||camp?'Reclaimed by rivals':
        resource?'Resource base · Level '+node.tier:'AI base · Level '+node.tier;
      html=heading(node.name,kicker);
      if(resource){
        const output=archipelagoOutput(node,outpost),name=labels[node.resource];
        html+='<div class="chart-output">'+cost(node.resource,output)+'<span>'+name+' per hour</span></div>';
      }else html+='<h3 class="chart-reward-title">Victory reward</h3><div class="chart-rewards">'+
        Object.entries(reward).map(([key,amount])=>cost(key,amount)).join('')+'</div>';
      if(camp)html+='<p class="chart-detail-copy chart-camp-report">Rivals captured this camp. Retake it to resume gold production.</p>';
    }
    panel.classList.add('chart-island-card');
    panel.classList.toggle('chart-raid-card',raidCard||node.kind==='rival');
    panel.classList.toggle('chart-rival-card',node.kind==='rival');
    panel.classList.toggle('chart-owned-resource-card',ownedResource);
    panel.classList.toggle('chart-explore-card',!!region);
    panel.classList.remove('chart-card-offscreen');
    panel.innerHTML='<div class="chart-card-content">'+html+'</div>';
    panel.hidden=false;
    measureCard();positionCard();
    panel.querySelectorAll('[data-chart-action]').forEach(button=>button.onclick=()=>perform(button.dataset.chartAction));
    if(key)panel.querySelector('[data-chart-action="'+key+'"]:not([disabled])')?.focus({preventScroll:true});
  }

  let claimingOutpostUpgrade=false;
  function outpostDefenceChoices(outpost){
    return outpost?.owned&&outpost.chooseUpgrade?outpost.layout.filter(canImproveDefense):[];
  }
  function clearOutpostPick(){
    upgradePick=null;upgradeHover=null;buildingId=null;
    if(scouting){renderScout();schedule();surface.focus({preventScroll:true});}
  }
  function chooseOutpostUpgrade(site){
    const captured=own();
    if(site!==scouting||!outpostDefenceChoices(captured).length||claimingOutpostUpgrade)return;
    UI.modal('Free defence upgrade','<p>For capturing '+escape(site.name)+
      ', you can upgrade one of its defences for free, instantly. Pick it directly on the island.</p>',[
      {label:'Not now'},
      {label:'Pick a defence',primary:true,onClick:()=>{
        if(scouting!==site||own()!==captured||!outpostDefenceChoices(captured).length)return;
        upgradePick=captured;upgradeHover=null;buildingId=null;renderScout();schedule();
        surface.focus({preventScroll:true});
      }}
    ],'shield');
  }
  function confirmOutpostPick(building){
    const captured=upgradePick,site=scouting;
    if(!site||captured!==own()||claimingOutpostUpgrade||!building)return;
    const b=captured.layout.find(plot=>plot.id===building.id);
    if(!b||!canImproveDefense(b)){toast('Pick a defence that can still be upgraded.');return;}
    buildingId=b.id;upgradeHover=b.id;schedule();
    const title=types[b.type].name;
    UI.modal('Upgrade '+title+' to level '+num(b.l+1)+'?','<p>This upgrade is free and instant. It uses your one defence upgrade for this capture.</p>',[
      {label:'Pick another defence',onClick:()=>surface.focus({preventScroll:true})},
      {label:'Upgrade for free',primary:true,onClick:async()=>{
        if(scouting!==site||upgradePick!==captured||own()!==captured||claimingOutpostUpgrade)return;
        claimingOutpostUpgrade=true;
        try{
          if(!upgradeOutpostBuilding(site.id,b.id,captured)){toast('This defence upgrade is no longer available.');return;}
          clearOutpostPick();
          if(serverVillage)await CloudVillage.flush();
          GameAudio.play('place');toast(title+' upgraded to level '+num(b.l)+'.');
        }catch(error){toast(error.message||'The upgrade could not be confirmed.');}
        finally{claimingOutpostUpgrade=false;if(opened()){renderPanel(true);schedule();}}
      }}
    ],'shield');
  }
  function showOutpostInfo(){
    const post=own(),b=scoutSelection();
    if(!post?.owned||!b||preview)return;
    const site=scouting,resource=site.resource,producer=b.type===outpostProducers[resource];
    const defense=archipelagoDefenses.includes(b.type);
    const name=b.type==='hq'?'Outpost':types[b.type].name;
    const rows=[['Health',num(b.maxHealth)]],buttons=[];
    let note='';
    if(defense){
      rows.push(['Damage per second',String(Math.round(b.defenseDps*10)/10)],['Range',b.defenseReach]);
      if(post.chooseUpgrade&&canImproveDefense(b)){
        note='You can improve one defence per capture.';
        buttons.push({label:'Upgrade for free',primary:true,onClick:()=>{
          if(scouting!==site||post!==own()||claimingOutpostUpgrade||!post.chooseUpgrade)return;
          upgradePick=post;renderScout();confirmOutpostPick(b);
        }});
      }
    }else{
      if(producer){
        const rate=archipelagoOutput(site,post);
        rows.push([labels[resource]+' per hour',num(rate)],['Stored',num(post.stock)+' / '+num(rate*outpostStorageHours)]);
      }
      const limit=outpostGrowthLimit(post,b);
      note=b.l>=buildingLevelCap(b.type)?'Maximum level reached.':b.l>=limit?
        'At the current limit. Stronger defences can raise it.':
        'Upgrades automatically every 24 hours while you control this base.';
      if(b.l<limit)rows.push(['Next level in',durationLabel(Math.max(1,Math.ceil((post.nextGrowthAt-Date.now())/1000)))]);
    }
    UI.modal(name+' · Level '+b.l,'<table class="building-stats"><tbody>'+
      rows.map(([key,value])=>'<tr><th scope="row">'+key+'</th><td>'+value+'</td></tr>').join('')+
      '</tbody></table>'+(note?'<p>'+note+'</p>':''),buttons,'info');
  }
  function setOutpostEdit(active){
    if(active&&(!own()?.owned||scouting.kind!=='resource'))return;
    outpostEdit=active?{undo:[]}:null;
    preview=null;
    surface.setAttribute('aria-label',active?'Edit layout of '+scouting.name+
      '. Drag buildings, or use bracket keys to select and Shift plus arrow keys to move. Changes are saved automatically.':
      'Scout view of '+scouting.name+'. Arrow keys pan, plus or minus zoom, and bracket keys select buildings.');
    renderScout();schedule();
    if(active)surface.focus({preventScroll:true});
  }
  function applyOutpostMove(next){
    if(!outpostEdit||!own()?.owned)return false;
    const old=own().layout.find(plot=>plot.id===next.id);
    if(!old)return false;
    const previous={id:old.id,x:old.x,y:old.y};
    if(old.x===next.x&&old.y===next.y)return false;
    if(!moveOutpostBuilding(scouting.id,next.id,next.x,next.y))return false;
    outpostEdit.undo.push(previous);
    if(outpostEdit.undo.length>30)outpostEdit.undo.shift();
    GameAudio.play('place');say('Building moved. Layout saved.');
    return true;
  }
  function perform(id){
    if(id==='dismiss'){
      const marker=pins.querySelector('[data-chart-target="'+selected.id+'"]');
      select(null);marker?.focus({preventScroll:true});
    }else if(id==='home')SceneTravel.go(close);
    else if(id==='testHome'&&homeSelected())IslandBattles.setup();
    else if(id==='boat')SceneTravel.go(()=>{close();visitResourceBoat();});
    else if(id==='reveal'){
      const region=selected;
      if(!region)return;
      const cloud=reducedMotion?.matches?null:ArchipelagoArt.captureCloudCover(region);
      if(!revealArchipelagoRegion(region.id)){update(true);return;}
      if(cloud)discoveries.set(region.id,{cloud,started:performance.now(),opacity:1,pinOpacity:0});
      select(null);
      say(region.name+' charted.');
      UI.updateHUD();
      surface.focus({preventScroll:true});
    }else if(id==='scout'){
      const site=selected;
      if(site)SceneTravel.go(()=>scout(site));
    }
    else if(id==='editOutpost')setOutpostEdit(true);
    else if(id==='doneOutpostEdit')setOutpostEdit(false);
    else if(id==='undoOutpostEdit'){
      const last=outpostEdit?.undo.at(-1);
      if(!last)return;
      if(moveOutpostBuilding(scouting.id,last.id,last.x,last.y)){
        outpostEdit.undo.pop();buildingId=last.id;GameAudio.play('place');say('Move undone. Layout saved.');
      }else say('This move cannot be undone.');
      renderScout();schedule();
    }
    else if(id==='locateRival'&&rival)focusActivityIsland(rival);
    else if(id==='scoutRival'||id==='launchRival')void scoutRival(selected,id==='launchRival');
    else if(id==='refreshRival'&&selected?.kind==='rival'){rivalRefresh=0;rivalPreview=null;update(true);}
    else if(id==='checkRival'&&scouting?.kind==='rival'){
      rivalPreview=null;leaveScout();schedule();void scoutRival(selected);
    }
    else if(id==='practice'&&scouting?.kind==='friend')IslandBattles.setup(scouting);
    else if(id==='attackPlayer'&&scouting?.kind==='rival')IslandBattles.attack(scouting);
    else if(id==='attack')launchRaid(scouting||selected);
    else if(id==='outpostInfo')showOutpostInfo();
    else if(id==='cancelOutpostPick')clearOutpostPick();
    else if(id==='collectOutpost'){
      if(!own()?.owned||preview||scoutSelection()?.type!==outpostProducers[scouting.resource])return;
      const resource=scouting.resource;
      const rect=$('outpostActions').querySelector('[data-chart-action="collectOutpost"]')?.getBoundingClientRect?.();
      const amount=collectOutpost(scouting.id);
      if(amount){
        if(delivery)delivery.until=0;
        if(rect?.width)queueRewardFlights({[resource]:amount},gameViewport.point(rect.left+rect.width/2,rect.top+rect.height/2));
        UI.updateHUD();GameAudio.collect({[resource]:amount});say('Collected '+num(amount)+' '+labels[resource].toLowerCase()+'.');
      }
      else say(state.res[resource]>=resourceCaps()[resource]?'There is no room in your storage.':'Nothing was collected.');
      renderPanel(true);schedule();
    }
  }

  function local(event){
    return gameViewport.canvasPoint(event,surface,w,h);
  }
  function outpostPoint([px,py]){
    const view=scoutView(),x=(px-view.x)/view.zoom,y=(py-view.y)/view.zoom;
    return {x,y,grid:[(y/16+12+x/32)/2,(y/16+12-x/32)/2]};
  }
  function beginOutpostDrag(press){
    if(!outpostEdit||!own()?.owned||!press.building)return;
    buildingId=press.building.id;
    preview={...press.building};
    press.drag=true;
    renderScout();schedule();
  }
  function dragOutpost(press,point){
    const b=press.building;
    const [x,y]=draggedBuildingCell([b.x,b.y],press.gridStart,outpostPoint(point).grid);
    preview={...b,x,y,cx:x+b.size/2,cy:y+b.size/2};
    schedule();
  }
  function pointerDown(event){
    if(event.button!==0&&event.pointerType==='mouse')return;
    activityTravel=null;
    const pin=event.target?.closest?.('.chart-pin');
    if(pin)event.preventDefault();
    const point=local(event);
    surface.setPointerCapture?.(event.pointerId);pointers.set(event.pointerId,point);
    if(pointers.size===1){
      const press=gesture={point,moved:false,pin};
      if(!outpostEdit||!own()?.owned||spaceDown)return;
      const {x,y,grid}=outpostPoint(point);
      const hit=ArchipelagoArt.scoutBuildingAt(scouting,preview?[preview]:scoutPlots,x,y);
      if(!hit)return;
      press.building=hit;
      press.gridStart=grid;
      press.drag=!!preview;
      if(!preview)press.hold=setTimeout(()=>{
        if(gesture===press&&!press.moved&&!root.inert)beginOutpostDrag(press);
      },buildingHoldMs);
    }else if(gesture){
      clearTimeout(gesture.hold);
      if(preview)inspectBuilding(null);
      gesture={point,moved:true};
    }
  }
  function pointerMove(event){
    if(upgradePick&&event.pointerType!=='touch'&&!pointers.has(event.pointerId)){
      const {x,y}=outpostPoint(local(event));
      const next=ArchipelagoArt.scoutBuildingAt(scouting,scoutPlots,x,y)?.id??null;
      if(next!==upgradeHover){upgradeHover=next;schedule();}
      return;
    }
    if(!pointers.has(event.pointerId)||!gesture)return;
    const old=pointers.get(event.pointerId),point=local(event);
    pointers.set(event.pointerId,point);
    if(pointers.size===2){
      const other=[...pointers.entries()].find(([id])=>id!==event.pointerId)[1];
      const before=Math.hypot(old[0]-other[0],old[1]-other[1]),after=Math.hypot(point[0]-other[0],point[1]-other[1]);
      if(before>5)zoomBy(after/before,(point[0]+other[0])/2,(point[1]+other[1])/2,(old[0]+other[0])/2,(old[1]+other[1])/2);
      return;
    }
    if(pointers.size>2||!gesture.moved&&Math.hypot(point[0]-gesture.point[0],point[1]-gesture.point[1])<buildingDragThreshold)return;
    clearTimeout(gesture.hold);
    const origin=gesture.moved?old:gesture.point;
    if(!gesture.moved&&gesture.building&&!preview)beginOutpostDrag(gesture);
    gesture.moved=true;
    if(gesture.drag&&preview)dragOutpost(gesture,point);
    else panBy(origin[0]-point[0],origin[1]-point[1]);
  }
  function pointerEnd(event){
    if(!pointers.has(event.pointerId))return;
    clearTimeout(gesture?.hold);
    pointers.delete(event.pointerId);
    if(gesture?.drag&&preview){
      if(event.type!=='pointerup')inspectBuilding(null);
      else if(gesture.moved){
        dragOutpost(gesture,local(event));
        const changed=applyOutpostMove(preview);
        preview=null;
        if(!changed)say('Choose a different clear tile.');
        renderScout();schedule();
      }
      gesture=null;return;
    }
    if(event.type==='pointerup'&&gesture&&!gesture.moved&&!pointers.size){
      if(!scouting){
        if(gesture.pin){
          const [x,y]=local(event);
          if(Math.hypot(x-gesture.point[0],y-gesture.point[1])<5)gesture.pin.click();
        }
        else{
          if(selected)GameAudio.play('click');
          select(null);
        }
      }
      else{
        if(scouting.scene){
          const [px,py]=gameViewport.canvasPoint(event,surface,width,height);
          const building=withFriendVillageScene(scouting.scene,()=>{
            const [gx,gy]=grid(px,py);
            return hitObject(px,py)?.building??at(Math.floor(gx),Math.floor(gy));
          });
          if(building||buildingId)GameAudio.play('click');
          gesture=null;inspectBuilding(building);return;
        }
        const [px,py]=local(event),view=scoutView(),x=(px-view.x)/view.zoom,y=(py-view.y)/view.zoom;
        const building=ArchipelagoArt.scoutBuildingAt(scouting,scoutPlots,x,y);
        if(building||buildingId)GameAudio.play('click');
        inspectBuilding(preview?null:building);
      }
    }
    if(!pointers.size)gesture=null;
  }
  function init(){
    root=$('archipelago');surface=$('chartCanvas');pins=$('chartPins');panel=$('chartDetails');
    ctx=surface.getContext('2d');seaSurface=$('chartSea');seaCtx=seaSurface.getContext('2d',{alpha:false});
    $('overviewButton').onclick=()=>{UI.endBlueprintPicker();SceneTravel.go(open);};
    $('chartProfile').onclick=()=>UI.showProfileOverview();
    $('chartRank').onclick=()=>showRanks();
    $('medalChest').onclick=showMedalChest;
    $('medalChest').onblur=()=>{$('crateHint').hidden=true;};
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
    pins.addEventListener('pointerdown',pointerDown);
    // Pointer-up handles stationary taps. Ignore any follow-up browser click,
    // retaining keyboard and assistive activation (detail zero).
    pins.addEventListener('click',event=>{
      if(event.detail>0){event.preventDefault();event.stopPropagation();}
    },true);
    $('outpostEditButton').onclick=()=>perform('editOutpost');
    // WebKit can deliver touch events to the original pin even after the
    // canvas receives pointer capture. Finish that gesture on either layer.
    for(const layer of [surface,pins]){
      layer.addEventListener('pointermove',pointerMove);
      layer.addEventListener('pointerup',pointerEnd);
      layer.addEventListener('pointercancel',pointerEnd);
    }
    surface.addEventListener('pointerleave',()=>{if(upgradePick){upgradeHover=null;schedule();}});
    surface.addEventListener('lostpointercapture',pointerEnd);
    document.addEventListener('click',event=>{
      if(!opened()||root.inert||scouting||!chartRegions.has(selected?.id))return;
      const target=event.target;
      // Map gestures and marker buttons handle their own selection changes.
      if(target===surface||panel.contains(target)||target.closest?.('[data-chart-target]'))return;
      select(null);
    },true);
    for(const layer of [surface,pins])layer.addEventListener('wheel',event=>{
      event.preventDefault();zoomBy(Math.exp(-event.deltaY*.0019),...local(event));
    },{passive:false});
    root.addEventListener('keydown',event=>{
      if(root.inert||BattleView.opened())return;
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();
        if(upgradePick)clearOutpostPick();else if(preview)inspectBuilding(null);else if(outpostEdit)setOutpostEdit(false);else if(scouting)SceneTravel.go(exitScout);else if(selected)perform('dismiss');else SceneTravel.go(close);
      }else if(event.target===surface){
        if(upgradePick&&event.key==='Enter'){event.preventDefault();confirmOutpostPick(scoutSelection());return;}
        const step=arrows[event.key];
        if(step&&event.shiftKey&&outpostEdit){
          const building=scoutSelection();
          const direction={ArrowLeft:[0,1],ArrowRight:[0,-1],ArrowUp:[-1,0],ArrowDown:[1,0]}[event.key];
          if(building){
            if(!applyOutpostMove({...building,x:building.x+direction[0],y:building.y+direction[1]}))say('Choose a clear tile.');
            renderScout();schedule();
          }
        }else if(step)panBy(step[0]*80,step[1]*80);
        else if(scouting&&(event.key==='['||event.key===']'))cycleScoutBuilding(event.key===']'?1:-1);
        else if(event.key==='+'||event.key==='=')zoomBy(1.24);
        else if(event.key==='-')zoomBy(1/1.24);
        else return;
        event.preventDefault();event.stopPropagation();
      }
    });
  }
  function open(visit=false){
    if(opened())return;
    savedFocus=document.activeElement;
    if(!editSession&&!selection)A.clearSelection();
    root.hidden=false;$('hudRoot').inert=true;$('hudRoot').classList.add('chart-open');
    $('overviewButton').setAttribute('aria-expanded','true');
    canvas.inert=true;
    if(!rival||rival.playing)rivalRefresh=0;
    resize();centre();if(visit!==true)update(true);
    surface.focus({preventScroll:true});
  }
  function close(){
    clearTimeout(settleTimer);settleTimer=0;lastCameraMove=-Infinity;hadDiscoveries=false;
    if(!opened())return;
    for(const {effect} of chestFeedback)effect.remove();
    chestFeedback.clear();
    discoveries.clear();
    activityTravel=activityPulse=null;
    root.hidden=true;$('hudRoot').inert=UI.isModalOpen();$('hudRoot').classList.remove('chart-open');
    $('overviewButton').setAttribute('aria-expanded','false');
    canvas.inert=false;
    pointers.clear();gesture=null;leaveScout();select(null);
    cancelAnimationFrame(frame);frame=0;
    cancelAnimationFrame(seaFrame);seaFrame=0;
    if(!UI.isModalOpen())(['overviewButton','friendsButton'].includes(savedFocus?.id)?savedFocus:$('overviewButton')).focus({preventScroll:true});
    resumeRendering();
  }
  return {init,update,opened,resize,visitFriend,scoutingIsland,homeSelected,resumeScout,finishRival,refreshRivalLaunch,focusActivityIsland,close:()=>{SceneTravel.cancel();close();}};
})();
