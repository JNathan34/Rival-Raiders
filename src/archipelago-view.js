const ArchipelagoView=(()=>{
  const labels={gold:'Gold',wood:'Planks',stone:'Stone',iron:'Iron',wheat:'Wheat'};
  const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
  const cam={x:0,y:0,zoom:1};
  let root,surface,ctx,pins,panel,w=0,h=0,ratio=1,frame=0;
  let selected=null,scouting=null,editing=false,buildingId=null,mapSignature='',infoSignature='';
  let savedFocus=null,gesture=null,markers=[],flash=null;
  const pointers=new Map();
  const num=value=>Math.floor(value).toLocaleString();
  const size=()=>Math.max(.51,Math.min(1.24,w/1230,h/730));
  const minZoom=()=>size()*.47;
  const escape=text=>UI.escape(text);
  const own=()=>scouting&&state.archipelago.outposts[scouting.id];
  const layout=()=>own()?.layout||archipelagoLayout(scouting);
  const opened=()=>!!root&&!root.hidden;

  function cost(key,amount){
    return '<span class="chart-amount" aria-label="'+num(amount)+' '+labels[key]+'">'+icon(key,25)+'<strong>'+num(amount)+'</strong></span>';
  }
  function action(id,label,{primary=false,disabled=false,art=''}={}){
    return '<button type="button" class="ui-button'+(primary?' primary':'')+'" data-chart-action="'+id+'"'+(disabled?' disabled':'')+'>'+ (art?icon(art,24):'')+label+'</button>';
  }
  function say(message){$('chartStatus').textContent=message;}
  function schedule(){
    if(!opened()||frame)return;
    frame=requestAnimationFrame(()=>{frame=0;draw();});
  }
  function screen(x,y){return [w/2+(x-cam.x)*cam.zoom,h/2+(y-cam.y)*cam.zoom];}
  function clampChart(){
    cam.x=Math.max(chartBounds.left,Math.min(chartBounds.right,cam.x));
    cam.y=Math.max(chartBounds.top,Math.min(chartBounds.bottom,cam.y));
  }
  function zoomBy(factor,x=w/2,y=h/2){
    const next=Math.max(minZoom(),Math.min(2.45,cam.zoom*factor)),shift=1/cam.zoom-1/next;
    cam.x+=(x-w/2)*shift;cam.y+=(y-h/2)*shift;cam.zoom=next;
    clampChart();schedule();
  }
  function centre(){
    cam.x=cam.y=0;cam.zoom=size();schedule();
  }
  function resize(){
    if(!opened())return;
    const rect=root.getBoundingClientRect(),oldSize=size();
    w=Math.max(1,Math.round(root.clientWidth||rect.width||width));
    h=Math.max(1,Math.round(root.clientHeight||rect.height||height));
    ratio=Math.min(2,window.devicePixelRatio||1,Math.sqrt(2800000/(w*h)));
    surface.width=Math.round(w*ratio);surface.height=Math.round(h*ratio);
    if(mapSignature)cam.zoom=Math.max(minZoom(),Math.min(2.45,cam.zoom*size()/oldSize));
    schedule();
  }
  function draw(){
    ctx.setTransform(ratio,0,0,ratio,0,0);
    if(scouting){ArchipelagoArt.drawScout(ctx,w,h,scouting,layout(),buildingId,editing);return;}
    const remaining=flash?flash.end-performance.now():0;
    const highlight=remaining>0?{region:flash.region,opacity:flash.reduced ? .52 : Math.min(1,remaining/520)}:null;
    ArchipelagoArt.drawChart(ctx,w,h,cam,highlight);
    if(highlight&&!flash.reduced)schedule();
    pins.style.setProperty('--chart-zoom',cam.zoom);
    for(const {pin,x,y} of markers){
      const [sx,sy]=screen(x,y);
      const hidden=sx< -80||sx>w+80||sy< -100||sy>h+100;
      if(pin.hidden!==hidden)pin.hidden=hidden;
      if(!hidden)pin.style.translate=Math.round(sx)+'px '+Math.round(sy)+'px';
    }
  }
  function marker(node,kind,text,art){
    const key=node.id,name=escape(node.name),active=selected?.id===key;
    return '<button type="button" class="chart-pin" data-chart-target="'+key+'" data-kind="'+kind+'" aria-pressed="'+active+
      '" aria-label="'+name+(kind==='fog'?(art==='gold'?'. Reveal for '+text+' gold':'. Radar level '+node.radar+' required'):
        kind==='ai'?'. AI base':kind==='resource'?'. Resource base':'')+'">'+
      '<span class="chart-pin-icon">'+icon(art,kind==='fog'?17:23)+'</span><span class="chart-pin-name">'+text+'</span></button>';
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
    pins.innerHTML=visible.map(site=>marker(site,site.kind,escape(site.name),
      site.kind==='resource'?site.resource:'islandPlayer')).join('')+
      Array.from(frontier.keys(),region=>radar<region.radar?marker(region,'fog','Radar '+region.radar,'map'):
        marker(region,'fog',num(region.gold),'gold')).join('');
    markers=Array.from(pins.querySelectorAll('[data-chart-target]'),pin=>{
      const node=chartRegions.get(pin.dataset.chartTarget)||chartSites.get(pin.dataset.chartTarget);
      const neighbour=frontier.get(node);
      const x=node.x+(neighbour?(neighbour.x-node.x)*.38:0),y=node.y+(neighbour?(neighbour.y-node.y)*.3:0);
      if(pin.dataset.kind!=='fog')pin.style.setProperty('--island-span',ArchipelagoArt.islandSize(node).ry+'px');
      pin.onclick=event=>{
        select(node);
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
      return {pin,x,y};
    });
  }
  function select(node){
    selected=node;
    clearTimeout(flash?.timer);
    flash=null;
    if(node&&chartRegions.has(node.id)&&!state.archipelago.opened.includes(node.id)){
      const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const duration=reduced?440:740;
      flash={region:node,end:performance.now()+duration,reduced,timer:setTimeout(schedule,duration)};
    }
    schedule();
    for(const pin of pins.querySelectorAll('[data-chart-target]'))pin.setAttribute('aria-pressed',String(pin.dataset.chartTarget===node?.id));
    renderPanel(true);
  }
  function scout(site){
    scouting=site;editing=false;buildingId=own()?.layout[0]?.id||null;
    pins.hidden=true;$('chartBack').hidden=false;$('chartZoom').hidden=true;
    $('chartTitle').textContent=own()?.owned?'Resource base':'Scouting';
    $('chartRadar').textContent=site.name;
    surface.setAttribute('aria-label','Scout view of '+site.name);
    renderPanel(true);schedule();$('chartBack').focus({preventScroll:true});
  }
  function backToChart(){
    scouting=null;editing=false;buildingId=null;pins.hidden=false;$('chartBack').hidden=true;$('chartZoom').hidden=false;
    surface.setAttribute('aria-label','Archipelago chart. Arrow keys pan and plus or minus zoom. Tab moves to islands and regions.');
    update(true);schedule();
    pins.querySelector('[data-chart-target="'+selected?.id+'"]')?.focus({preventScroll:true});
  }
  function funds(){
    if(!scouting){
      $('chartTitle').textContent='Archipelago';
      const radar=archipelagoRadarLevel();
      $('chartRadar').textContent=radar?'Radar level '+radar+' · '+state.archipelago.opened.length+' / '+archipelagoRegions.length+' regions charted':'Build a Radar to explore farther';
    }
  }
  function update(force=false){
    if(!opened())return;
    funds();
    const key=JSON.stringify([state.archipelago.opened,state.archipelago.defeated,archipelagoRadarLevel()]);
    if(key!==mapSignature||force){mapSignature=key;buildPins();schedule();}
    if(selected&&!scouting&&chartSites.has(selected.id)&&!archipelagoSiteVisible(selected))selected=null;
    renderPanel();
  }
  function heading(title,kicker){
    return '<header class="chart-detail-head"><div><p>'+kicker+'</p><h2>'+escape(title)+'</h2></div>'+
      (!scouting?'<button type="button" class="chart-dismiss" aria-label="Close selection" data-chart-action="dismiss">'+icon('close',21)+'</button>':'')+'</header>';
  }
  function renderPanel(force=false){
    if(!selected){panel.hidden=true;infoSignature='';return;}
    const node=scouting||selected,region=chartRegions.has(node.id)?archipelagoRegionInfo(node.id):null;
    const outpost=state.archipelago.outposts[node.id],materials=state.archipelago.materials;
    const signature=JSON.stringify([node.id,!!scouting,editing,buildingId,region?.reason,region?.opened,outpost?.owned,
      outpost?.chooseUpgrade,outpost?.layout,materials,state.profile.name]);
    const stock=$('outpostStock');
    if(stock&&outpost)stock.textContent=num(outpost.stock);
    if(signature===infoSignature&&!force)return;
    infoSignature=signature;
    const active=document.activeElement,key=panel.contains(active)?active.dataset?.chartAction:null;
    let html;
    if(region){
      html=heading(node.name,region.opened?'Charted waters':'Uncharted waters')+
        '<p class="chart-detail-copy">'+(region.opened?'Three islands are now on your chart.':
          region.reason==='Not enough gold'?'You need more gold to chart this region.':
          region.reason?region.reason+'.':'Radar level '+region.radar+' is ready.')+'</p>'+
        (region.opened?'':'<div class="chart-actions">'+action('reveal','Reveal '+cost('gold',region.gold),{primary:true,disabled:!!region.reason})+'</div>');
    }else if(node.kind==='home'){
      html=heading(state.profile.name,'Home island')+'<div class="chart-actions">'+action('home','Return home',{primary:true,art:'home'})+'</div>';
    }else if(node.kind==='village'){
      html=heading(node.name,'Free village')+'<div class="chart-output">'+cost('gold',node.rate)+'<span>gold per hour</span></div>'+
        '<p class="chart-detail-copy">Tribute stays on the island until transport is available.</p>';
    }else{
      const resource=node.kind==='resource',owned=!!outpost?.owned,reward=archipelagoReward(node);
      const kicker=owned?'Your resource base':resource?'Resource base · Level '+node.tier:'AI base · Level '+node.tier;
      html=heading(node.name,kicker);
      if(resource){
        const output=archipelagoOutput(node,outpost),name=labels[node.resource];
        html+='<div class="chart-output">'+cost(node.resource,output)+'<span>'+name+' per hour</span></div>';
        if(owned)html+='<p class="chart-detail-copy"><strong id="outpostStock">'+num(outpost.stock)+'</strong> '+name.toLowerCase()+' held on the island.</p>';
        else if(!materials[node.resource])html+='<p class="chart-detail-copy">Complete '+(node.resource==='stone'?'a Stone Quarry':'a Stone Quarry and Iron Mine')+' to unlock this material.</p>';
      }else html+='<h3 class="chart-reward-title">Victory reward</h3><div class="chart-rewards">'+
        Object.entries(reward).map(([key,amount])=>cost(key,amount)).join('')+'</div>';
      if(owned&&scouting){
        const building=layout().find(b=>b.id===buildingId);
        const options=layout().map(b=>'<option value="'+b.id+'"'+(b.id===buildingId?' selected':'')+'>'+
          types[b.type].name+' · Level '+b.l+'</option>').join('');
        html+='<div class="chart-outpost"><label for="outpostBuilding">Building</label><select id="outpostBuilding">'+options+'</select>'+
          (outpost.chooseUpgrade?'<p>Choose one building to upgrade after capture.</p>'+
            action('outpostUpgrade','Upgrade one level',{primary:true,disabled:!building||building.l>=buildingLevelCap(building.type)}):'')+
          '<div class="chart-actions">'+action('editOutpost',editing?'Finish moving':'Move buildings',{art:'move'})+'</div>'+
          (editing?'<div class="chart-move" aria-label="Move selected building">'+[
            ['up','North','↑'],['left','West','←'],['down','South','↓'],['right','East','→']
          ].map(([key,label,symbol])=>'<button class="ui-button" type="button" aria-label="Move '+label+'" data-chart-action="'+key+'">'+symbol+'</button>').join('')+'</div>':'')+'</div>';
      }else if(!owned){
        const gold=80+node.tier*(resource?145:75);
        html+='<div class="chart-actions">'+(!scouting?action('scout','Scout',{primary:true,art:'map'}):'')+
          action('attack','Attack '+cost('gold',gold),{disabled:true})+'</div><p class="chart-detail-copy">Attacks are coming later.</p>';
      }else html+='<div class="chart-actions">'+action('scout','Visit base',{primary:true})+'</div>';
    }
    panel.innerHTML=html;panel.hidden=false;
    panel.querySelectorAll('[data-chart-action]').forEach(button=>button.onclick=()=>perform(button.dataset.chartAction));
    const chooser=$('outpostBuilding');
    if(chooser)chooser.onchange=()=>{buildingId=chooser.value;renderPanel(true);schedule();$('outpostBuilding')?.focus({preventScroll:true});};
    if(key)panel.querySelector('[data-chart-action="'+key+'"]:not([disabled])')?.focus({preventScroll:true});
  }
  function tryMove(x,y){
    if(moveOutpostBuilding(scouting.id,buildingId,x,y)){
      say('Building moved.');renderPanel();schedule();
    }else say('That plot is occupied or outside the island.');
  }
  function perform(id){
    if(id==='dismiss'){
      const marker=pins.querySelector('[data-chart-target="'+selected.id+'"]');
      select(null);marker?.focus({preventScroll:true});
    }else if(id==='home')close();
    else if(id==='reveal'){
      if(!revealArchipelagoRegion(selected.id)){update(true);return;}
      say(selected.name+' charted.');
      UI.updateHUD();
      renderPanel(true);
      surface.focus({preventScroll:true});
    }else if(id==='scout')scout(selected);
    else if(id==='editOutpost'){
      editing=!editing;renderPanel(true);schedule();
    }else if(id==='outpostUpgrade'){
      if(upgradeOutpostBuilding(scouting.id,buildingId)){say('Building upgraded.');renderPanel(true);schedule();}
    }else if(editing){
      const step={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[id],b=layout().find(b=>b.id===buildingId);
      if(step&&b)tryMove(b.x+step[0],b.y+step[1]);
    }
  }

  function local(event){
    const rect=surface.getBoundingClientRect();
    return [(event.clientX-rect.left)*w/(rect.width||w),(event.clientY-rect.top)*h/(rect.height||h)];
  }
  function pointInOutpost(point){
    const v=ArchipelagoArt.scoutTransform(w,h),x=(point[0]-v.x)/v.zoom,y=(point[1]-v.y)/v.zoom;
    return [Math.floor((y/16+12+x/32)/2),Math.floor((y/16+12-x/32)/2)];
  }
  function pointerDown(event){
    if(event.button!==0&&event.pointerType==='mouse')return;
    const point=local(event);
    surface.setPointerCapture?.(event.pointerId);pointers.set(event.pointerId,point);
    if(pointers.size===1)gesture={point,moved:false};
    else if(gesture)gesture.moved=true;
  }
  function pointerMove(event){
    if(!pointers.has(event.pointerId)||!gesture||scouting)return;
    const old=pointers.get(event.pointerId),point=local(event);
    pointers.set(event.pointerId,point);
    if(pointers.size===2){
      const other=[...pointers.entries()].find(([id])=>id!==event.pointerId)[1];
      const before=Math.hypot(old[0]-other[0],old[1]-other[1]),after=Math.hypot(point[0]-other[0],point[1]-other[1]);
      if(before>5)zoomBy(after/before,(point[0]+other[0])/2,(point[1]+other[1])/2);
      return;
    }
    if(!gesture.moved&&Math.hypot(point[0]-gesture.point[0],point[1]-gesture.point[1])<5)return;
    gesture.moved=true;cam.x-=(point[0]-old[0])/cam.zoom;cam.y-=(point[1]-old[1])/cam.zoom;
    clampChart();schedule();
  }
  function pointerEnd(event){
    if(!pointers.has(event.pointerId))return;
    pointers.delete(event.pointerId);
    if(event.type==='pointerup'&&gesture&&!gesture.moved&&!pointers.size){
      if(!scouting)select(null);
      else if(editing&&buildingId)tryMove(...pointInOutpost(local(event)));
    }
    if(!pointers.size)gesture=null;
  }
  function init(){
    root=$('archipelago');surface=$('chartCanvas');pins=$('chartPins');panel=$('chartDetails');
    ctx=surface.getContext('2d');
    $('overviewButton').onclick=open;$('centreButton').onclick=close;
    $('chartBack').onclick=backToChart;
    $('plus').onclick=()=>zoomBy(1.24);$('minus').onclick=()=>zoomBy(1/1.24);
    window.addEventListener('resize',resize);
    surface.addEventListener('pointerdown',pointerDown);
    surface.addEventListener('pointermove',pointerMove);
    surface.addEventListener('pointerup',pointerEnd);
    surface.addEventListener('pointercancel',pointerEnd);
    surface.addEventListener('lostpointercapture',pointerEnd);
    surface.addEventListener('wheel',event=>{
      if(scouting)return;event.preventDefault();zoomBy(Math.exp(-event.deltaY*.0019),...local(event));
    },{passive:false});
    root.addEventListener('keydown',event=>{
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();
        if(scouting)backToChart();else if(selected)perform('dismiss');else close();
      }else if(!scouting&&event.target===surface){
        const step=arrows[event.key];
        if(step){cam.x+=step[0]*80/cam.zoom;cam.y+=step[1]*80/cam.zoom;clampChart();schedule();}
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
    GameAudio.play('tap');
  }
  function close(){
    if(!opened())return;
    root.hidden=true;$('hudRoot').inert=UI.isModalOpen();$('hudRoot').classList.remove('chart-open');
    $('overviewButton').setAttribute('aria-expanded','false');
    canvas.inert=false;
    pointers.clear();gesture=null;scouting=null;editing=false;buildingId=null;
    select(null);pins.hidden=false;$('chartBack').hidden=true;$('chartZoom').hidden=false;
    cancelAnimationFrame(frame);frame=0;
    if(!UI.isModalOpen())(savedFocus?.id==='overviewButton'?savedFocus:$('overviewButton')).focus({preventScroll:true});
    resumeRendering();
  }
  return {init,update,opened,resize,close};
})();
