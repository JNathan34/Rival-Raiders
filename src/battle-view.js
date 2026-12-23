const BattleView=(()=>{
  let battle;
  const opened=()=>!!battle;
  const text=value=>UI.escape(value);
  const project=raidProject;
  const normalSpeed=1;
  const nextSpeed=speed=>speed===3?normalSpeed:speed+1;
  const raidStepMs=raidTickSeconds*1000;
  // Impact frames from the troop pack's action cues, including the Brute's ground strike.
  const actionContact={infantry:5,gunner:3,nyx:6,rocketeer:6,medic:4,valka:7,grenadier:6};
  const nativeBattleScale=raid=>raid.practiceTerrain?.scale??1;
  const showRaidFleet=b=>b.site.kind==='rival'&&!b.replay&&b.raid.practiceTerrain?.front?.rectangular;
  function rivalFleetBerth(raid,index,count,offshore){
    const {front,scale}=raid.practiceTerrain;
    const cx=front.left+(front.right-front.left)*(index+.5)/count;
    return {cx,cy:Math.max(front.bottom,raidShoreFor(raid,cx))+offshore*scale};
  }
  // Camera and terrain scales describe positions. Keep sprites proportional
  // to the models on that map, with a small readability lift at wide zoom.
  const craftScaleFor=raid=>(raid.practiceTerrain ? .94 : raid.rulesVersion>=raidRallyVersion ? .59 : .77)*nativeBattleScale(raid);
  const troopArtScale=(raid,zoom)=>{
    const tile=nativeBattleScale(raid);
    const boost=1+Math.max(0,Math.min(.28,(.74-zoom*tile)*.72));
    return tile*(raid.practiceTerrain?2:1.52)*boost;
  };
  const flagScaleFor=raid=>nativeBattleScale(raid)*(raid.practiceTerrain?1.55:1);
  const bowGapFor=raid=>(raid.rulesVersion>=raidRallyVersion?.14:.26)*nativeBattleScale(raid);
  const craftHeadingStep=Math.PI/24;
  const landingFlagScale=.38;
  const troopScales={gunner:.47,valka:.46,tank:.59};
  const troopScale=type=>troopScales[type]??.43;
  const buildingScale=building=>building.nativeArt?1:raidBuildingScale(building);
  const destructionDuration=400,collapseDuration=215;
  const unitProgress=value=>Math.min(1,Math.max(0,value));
  const mix=(a,b,t)=>a+(b-a)*t;
  const rewardLabels={gold:'Gold',wood:'Wood',stone:'Stone',iron:'Iron',wheat:'Wheat',gems:'Crystals'};
  const countdown=seconds=>{
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  };
  function selectedCraft(b){
    return b.raid.squads.find(s=>s.berth===b.berth&&!s.deployed&&raidDeploymentEnergy(b.raid,s)<=b.raid.energy);
  }
  function hint(message,brief=false){
    // Confirm orders briefly. Use the game clock so a paused or closed
    // practice never leaves a timer running over the next battle.
    if(battle)battle.hintUntil=brief?battle.motionTime+2200:0;
    const node=$('battleHint');
    if(node.textContent!==message)node.textContent=message;
  }
  function supportHint(b){
    const name=gunboatAbilities[b.ability].name;
    const cost=raidAbilityCost(b.raid,b.ability);
    return cost>b.raid.energy?'Not enough gunboat energy for '+name+' ('+b.raid.energy+' / '+cost+').':
      'Choose a target for '+name+'.';
  }
  function actionHint(b){
    const {raid}=b;
    if(b.ability)return supportHint(b);
    if(raid.gunboatOnly)return '';
    if(!b.started&&b.site.kind==='rival')return 'Raid launched. Tap the beach to deploy or choose a gunboat ability.';
    if(b.readyCraft)return raid.rulesVersion>=raidRallyVersion?
      'Tap the beach to place this squad’s rally flag.':'Choose a landing spot inside the shoreline zone.';
    if(raid.squads.some(s=>!s.deployed))return 'Earn more gunboat energy to land the remaining troops.';
    if(b.started&&raid.squads.length)return '';
    return raid.gunboat?'Choose a gunboat ability.':b.site.kind==='resource'?'Destroy the outpost.':'Destroy the headquarters.';
  }
  function updateSupport(b){
    if(b.replay)return;
    const {raid}=b,bar=$('battleSupport'),tools=$('battleAbilities');
    if(b.ability&&!Number.isFinite(raidAbilityCost(raid,b.ability)))b.ability=null;
    const ready=!!b.ability&&raidAbilityCost(raid,b.ability)<=raid.energy;
    if(b.ability&&b.ability===b.hintAbility&&ready&&!b.hintAbilityReady&&!b.launchQueue&&!b.final)hint(supportHint(b));
    b.hintAbility=b.ability;b.hintAbilityReady=ready;
    bar.hidden=!raid.gunboat;
    $('battleLanes').hidden=!!b.ability||b.readyCraft===0;
    if(bar.hidden)return;
    $('battleCraft').querySelectorAll('[data-berth]').forEach(button=>{
      button.setAttribute('aria-pressed',String(!b.ability&&b.berth===Number(button.dataset.berth)));
    });
    const names=Object.keys(gunboatAbilities).filter(name=>Number.isFinite(raidAbilityCost(raid,name)));
    const signature=names.map(name=>[name,raid.gunboat.abilityLevels?.[name]??1]).join(',');
    if(b.supportSignature!==signature){
      b.supportSignature=signature;
      tools.innerHTML=names.map(name=>{
        return '<button type="button" class="battle-slot" data-ability="'+name+'">'+UI.gunboatAbilityIcon(name)+
          '<span class="ability-price" aria-hidden="true">'+icon('raidEnergy',13)+'<span class="energy-cost"></span></span></button>';
      }).join('');
      tools.querySelectorAll('button').forEach(button=>button.onclick=()=>{
        const name=button.dataset.ability;
        b.ability=b.ability===name?null:name;
        updateSupport(b);
        hint(actionHint(b));
      });
    }
    const energy=String(raid.energy),node=$('battleEnergy');
    if(node.textContent!==energy)node.textContent=energy;
    for(const button of tools.querySelectorAll('button')){
      const name=button.dataset.ability,cost=raidAbilityCost(raid,name),price=button.querySelector('.energy-cost');
      const selected=name===b.ability;
      if(price.textContent!==String(cost))price.textContent=cost;
      const unaffordable=cost>raid.energy;
      button.disabled=!!b.launchQueue||b.final===true;
      button.classList.toggle('unaffordable',unaffordable);
      button.setAttribute('aria-pressed',String(selected));
      const label=gunboatAbilities[name].name+' · Level '+(raid.gunboat.abilityLevels?.[name]??1)+' · '+cost+' energy'+
        (unaffordable?' · Not enough energy':'');
      button.title=label;
      button.setAttribute('aria-label',label);
    }
  }
  function updateControls(b){
    if(b.replay)return;
    const {raid}=b;
    const undeployed=raid.squads.filter(s=>!s.deployed&&raidDeploymentEnergy(raid,s)<=raid.energy);
    b.readyCraft=undeployed.length;
    if(!selectedCraft(b))b.berth=undeployed[0]?.berth;
    const controls=$('battleCraft');
    const signature=JSON.stringify([b.berth,raid.squads.map(s=>[s.berth,s.deployed,s.type,s.count,undeployed.includes(s)])]);
    if(b.craftSignature!==signature){
      b.craftSignature=signature;
      controls.innerHTML=raid.squads.map(s=>{
        const energy=raidDeploymentEnergy(raid,s);
        const name=text(landingTroops[s.type].name);
        return '<button type="button" class="battle-slot'+(s.deployed?' deployed':'')+'" data-berth="'+s.berth+
          '" aria-pressed="'+(!b.ability&&b.berth===s.berth)+'" '+(!undeployed.includes(s)?'disabled':'')+
          ' aria-label="'+name+', '+s.count+' aboard'+(energy?', '+energy+' energy to land':'')+'">'+
          UI.troopImage(s.type,'battle-portrait',true)+'<span class="battle-slot-count">'+s.count+'</span>'+
          (energy?'<span class="battle-deploy-cost">'+icon('raidEnergy',11)+energy+'</span>':'')+
          '<span class="battle-slot-name">'+name+'</span></button>';
      }).join('');
    }
    $('battleCraft').querySelectorAll('[data-berth]').forEach(button=>button.onclick=()=>{
      b.ability=null;b.berth=Number(button.dataset.berth);inspect(b,null);updateControls(b);
      $('battleCraft').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    });
    $('battleLanes').querySelectorAll('button').forEach(button=>{button.disabled=!undeployed.length;});
    b.gunboatOnly=!!raid.gunboatOnly;
    $('battleRetreatLabel').textContent=b.gunboatOnly?'Finish':b.started?'Retreat':'Back';
    $('battleRetreat').classList.toggle('danger',!!b.started);
    $('battleSpeed').hidden=!b.started;
    $('battlePause').hidden=!b.practice||!b.started;
    $('battleFee').hidden=!!b.started||!b.cost;
    $('battleRewards').hidden=!!b.started||!b.hasRewards;
    updateSupport(b);
    updateCraftStatus(b);
    hint(actionHint(b));
  }
  function updateCraftStatus(b){
    for(const squad of b.raid.squads){
      if(!squad.deployed)continue;
      const button=$('battleCraft').querySelector('[data-berth="'+squad.berth+'"]');
      if(!button)continue;
      const aboard=squad.count-(squad.released??0);
      const alive=aboard+b.raid.troops.filter(t=>t.berth===squad.berth&&t.health>0).length;
      const status=squad.landed?(alive?(squad.rally&&!squad.rallied?'Rallying':'Ashore'):'Lost'):'Landing';
      const caption=button.querySelector('.battle-slot-name'),count=button.querySelector('.battle-slot-count');
      if(count.textContent!==String(alive)||caption.textContent!==status){
        count.textContent=alive;caption.textContent=status;
        button.setAttribute('aria-label',landingTroops[squad.type].name+' · '+status+' · '+alive+' remaining');
      }
    }
  }
  const launchWindowMs=30_000;
  function updateDeploymentClock(b,now=performance.now()){
    if(b.replay||b.final||b.started||b.launchTimedOut)return !b.launchTimedOut;
    const remaining=Math.max(0,b.launchDeadline-now);
    if($('battleClockLabel').textContent!=='Attack within')$('battleClockLabel').textContent='Attack within';
    updateClockSeconds(Math.ceil(remaining/1000),5);
    if(remaining>0||b.launchQueue)return true;
    if(villageLoading||villagePaused)return false;
    b.launchTimedOut=true;
    exitBattle(true);
    toast('Retreated: no attack was made in 30 seconds.');
    return false;
  }
  function updateClock(ticks){updateClockSeconds(Math.ceil(ticks*raidTickSeconds),25);}
  function updateClockSeconds(seconds,urgent){
    const label=countdown(seconds);
    if($('battleTime').textContent!==label)$('battleTime').textContent=label;
    $('battleClock').toggleAttribute('data-urgent',seconds<=urgent);
  }
  function deploy(b,lane,point){
    if(b.replay)return;
    b.ability=null;
    void sendOrder(b,{kind:'deploy',lane,berth:b.berth,...point});
  }
  async function sendOrder(b,command){
    if(b!==battle||b.replay||b.paused||b.final||villagePaused||villageLoading)return;
    if(!updateDeploymentClock(b))return;
    if(b.inspected)inspect(b,null);
    if(command.kind==='support'&&raidAbilityCost(b.raid,command.ability)>b.raid.energy){hint(supportHint(b));return;}
    if(b.started){order(b,command);return;}
    if(command.kind==='deploy'&&!selectedCraft(b))return;
    // A cloud save can outlast several taps. Hold only repeat commands for
    // the selected action, then validate each against the confirmed mission.
    if(b.launchQueue){
      const [first]=b.launchQueue;
      if(first.kind!==command.kind||first.ability!==command.ability)return;
      const limit=command.kind==='deploy'?b.readyCraft:raidOrderLimit-1;
      if(b.launchQueue.length<limit)b.launchQueue.push(command);
      return;
    }
    b.launchQueue=[command];
    updateSupport(b);
    $('battleRetreat').disabled=true;
    const controls=$('battlefield').querySelectorAll('[data-berth],[data-lane]');
    controls.forEach(button=>{button.disabled=true;});
    b.craftSignature=null;
    hint(b.practice?'Starting practice…':'Launching raid…');
    let failure;
    try{
      const mission=await b.start();
      if(b!==battle)return;
      if(mission){
        if(b.onReplay)b.sourceMission=structuredClone(mission);
        b.raid=createRaidState(mission);
        b.hitOrder=null;
        if(b.inspected)inspect(b,null);
        bindIslandArt(b);
      }
      if(!selectedCraft(b))b.berth=b.raid.squads[0]?.berth;
      for(const next of b.launchQueue){
        // Each successful landing selects the next boat. Preserve the flag
        // coordinates from the tap, even if the player panned in the meantime.
        if(next.kind==='deploy')next.berth=b.berth;
        if(!order(b,next)){
          if(!b.started)failure='Choose another raid action.';
          break;
        }
      }
    }catch(error){
      failure=error.message;
    }finally{
      if(b===battle){
        b.launchQueue=null;$('battleRetreat').disabled=false;
        if(!b.started){b.craftSignature=null;updateControls(b);}
        updateSupport(b);
        if(failure)hint(failure);
        updateDeploymentClock(b);
      }
    }
  }
  function order(b,values){
    if(b!==battle||b.replay||b.final||villagePaused||villageLoading)return false;
    const next={tick:b.raid.tick,...values};
    if(!issueRaidOrder(b.raid,next)){
      if(b.raid.orderCount>=raidOrderLimit-1)hint('Order limit reached. Your troops will keep fighting.');
      return false;
    }
    b.orders.push(next);
    b.checkpoint?.(b.orders,b.raid.tick);
    if(!b.started){
      b.started=true;b.last=performance.now();clearTimeout(b.launchTimer);
      $('battleClockLabel').textContent='Time left';updateClock(raidTickLimit-b.raid.tick);
    }
    if(values.kind==='deploy'){
      updateControls(b);
      (b.berth?$('battleCraft').querySelector('[aria-pressed=true]'):b.surface)?.focus({preventScroll:true});
      const unit=landingTroops[b.raid.squads.find(s=>s.berth===values.berth).type];
      hint(unit.name+(b.raid.rulesVersion>=raidRallyVersion?' will rally at your flag after unloading.':' heading for the landing flag.'),true);
      GameAudio.play('place');
    }else if(values.kind==='support'){
      updateControls(b);
      const canCastAgain=raidAbilityCost(b.raid,values.ability)<=b.raid.energy;
      hint(gunboatAbilities[values.ability].name+' on its way. '+
        (canCastAgain?'Tap another target.':'Not enough energy to use it again.'),true);
      GameAudio.play('raidShot');
    }
    if(b.raid.result&&!b.destruction.size)void settle(b);
    return true;
  }
  function resize(b){
    const {surface,background}=b;
    const w=surface.clientWidth,h=surface.clientHeight;
    if(!w||!h)return;
    const wideFleet=b.raid.squads.length>2;
    const key=[w,h,b.camera.x,b.camera.y,b.camera.zoom,wideFleet].join(':');
    if(key===b.viewKey)return;
    b.viewKey=key;
    const dpr=Math.min(window.devicePixelRatio||1,1.5);
    if(w!==b.w||h!==b.h){
      b.w=w;b.h=h;surface.width=background.width=Math.round(w*dpr);surface.height=background.height=Math.round(h*dpr);
    }
    const compact=Math.max(0,Math.min(1,(470-h)/130));
    const fleetWidth=wideFleet?1240:1040;
    const fleetHeight=(wideFleet?630:575)+35*compact;
    const baseZoom=Math.min(w/fleetWidth,h/fleetHeight)*1.07;
    if(b.islandFrame&&!b.renderedPracticeZoom){
      b.camera.zoom=Math.min(1/nativeBattleScale(b.raid),
        w*.84/b.islandFrame.w/baseZoom,h*.57/b.islandFrame.h/baseZoom);
    }
    const zoom=baseZoom*b.camera.zoom;
    const [focusX,focusY]=b.practiceFocus??[0,0];
    const view={x:w*.51+b.camera.x-focusX*zoom,
      y:h*(b.practiceArt?.47:(wideFleet?.40:.43)-.035*compact)+b.camera.y-focusY*zoom,zoom};
    b.view=view;
    if(b.practiceFocus)b.renderedPracticeZoom=b.camera.zoom;
    const brush=background.getContext('2d');
    brush.setTransform(dpr,0,0,dpr,0,0);
    brush.clearRect(0,0,w,h);
    if(b.practiceArt){
      const art=b.practiceArt,unit=b.raid.practiceTerrain.scale;
      brush.translate(view.x,view.y);brush.scale(view.zoom*unit,view.zoom*unit);
      brush.drawImage(art.terrain,art.left,art.top,art.width,art.height);
    }else ArchipelagoArt.drawRaidTerrain(brush,b.site,view,!!b.raid.straightBeach);
  }
  function artilleryTargetZone(raid){
    const fill=new Path2D(),rim=new Path2D(),terrain=raid.practiceTerrain;
    function edge(x,y,ex,ey){
      rim.moveTo(...project(x,y));rim.lineTo(...project(ex,ey));
    }
    function quad(x,y,endX,endY){
      fill.moveTo(...project(x,y));fill.lineTo(...project(endX,y));
      fill.lineTo(...project(endX,endY));fill.lineTo(...project(x,endY));fill.closePath();
    }
    if(terrain){
      const {n,scale,ground}=terrain;
      const land=(x,y)=>x>=0&&y>=0&&x<n&&y<n&&ground[x*n+y]!=='0';
      for(let x=0;x<n;x++){
        for(let y=0;y<n;y++){
          if(!land(x,y))continue;
          const l=x*scale,t=y*scale,r=(x+1)*scale,b=(y+1)*scale;
          if(!land(x-1,y))edge(l,t,l,b);
          if(!land(x+1,y))edge(r,t,r,b);
          if(!land(x,y-1))edge(l,t,r,t);
          if(!land(x,y+1))edge(l,b,r,b);
        }
      }
      for(let y=0;y<n;y++)for(let x=0;x<n;){
        if(!land(x,y)){x++;continue;}
        const start=x++;
        while(land(x,y))x++;
        quad(start*scale,y*scale,x*scale,(y+1)*scale);
      }
    }else{
      rim.moveTo(...project(0,0));rim.lineTo(...project(12,0));
      for(let ix=120;ix>=0;ix--){
        const x=ix/10;rim.lineTo(...project(x,raidShoreFor(raid,x)));
      }
      rim.closePath();
      return {fill:rim,rim};
    }
    return {fill,rim};
  }
  function paintArtilleryTargetZone(ctx,b){
    const {fill,rim}=b.artilleryZone??=(artilleryTargetZone(b.raid));
    ctx.save();
    ctx.fillStyle='#f8fff626';ctx.strokeStyle='#f6fff7e8';
    ctx.lineJoin=ctx.lineCap='round';ctx.lineWidth=2/b.view.zoom;
    ctx.fill(fill);ctx.stroke(rim);
    const aim=b.aimPointer&&supportOrderAt(b,...b.aimPointer);
    if(aim){
      const [x,y]=project(aim.x/10,aim.y/10),r=9/b.view.zoom;
      ctx.strokeStyle='#fff7d2';ctx.beginPath();
      ctx.ellipse(x,y,r,r*.5,0,0,Math.PI*2);
      ctx.moveTo(x-r*1.35,y);ctx.lineTo(x+r*1.35,y);
      ctx.moveTo(x,y-r*.8);ctx.lineTo(x,y+r*.8);ctx.stroke();
    }
    ctx.restore();
  }
  function paintLandingZone(ctx,b){
    const {left,right,inland,seaward}=raidDeploymentBand(b.raid),steps=24;
    ctx.beginPath();
    const front=b.raid.practiceTerrain?.front??(b.raid.straightBeach?
      {left,right,top:chartBeach.shore-inland,bottom:chartBeach.shore+seaward}:null);
    if(b.raid.practiceTerrain?.version===2&&!front.rectangular){
      const scale=b.raid.practiceTerrain.scale;
      const columns=[];
      for(let x=front.left;x<front.right;x+=scale){
        const {top,bottom}=islandBeachLimits(b.raid,x);
        ctx[x===front.left?'moveTo':'lineTo'](...project(x,top));
        ctx.lineTo(...project(x+scale,top));
        columns.push([x,bottom]);
      }
      for(const [x,y] of columns.reverse()){
        ctx.lineTo(...project(x+scale,y));ctx.lineTo(...project(x,y));
      }
    }else if(front){
      for(const [i,[x,y]] of [[front.left,front.top],[front.right,front.top],[front.right,front.bottom],[front.left,front.bottom]].entries())
        ctx[i?'lineTo':'moveTo'](...project(x,y));
    }else {
      for(let i=0;i<=steps;i++){
        const x=left+(right-left)*i/steps,y=raidShoreFor(b.raid,x)-inland;
        ctx[i?'lineTo':'moveTo'](...project(x,y));
      }
      for(let i=steps;i>=0;i--){
        const x=left+(right-left)*i/steps,y=raidShoreFor(b.raid,x)+seaward;
        ctx.lineTo(...project(x,y));
      }
    }
    ctx.closePath();
    ctx.fillStyle='#f8fff631';ctx.strokeStyle='#f6fff7d9';
    ctx.lineJoin='round';ctx.lineWidth=front?2/b.view.zoom:2.2;ctx.fill();ctx.stroke();
    const hover=b.landingHover,free=b.raid.rulesVersion>=raidRallyVersion;
    const berth=hover&&(free?hover:raidLandingBerth(b.raid,hover));
    if(berth){
      const [x,y]=project(berth.x,berth.flagY??berth.y);
      ctx.strokeStyle='#ecfff4';ctx.beginPath();ctx.ellipse(x,y,10*nativeBattleScale(b.raid),5*nativeBattleScale(b.raid),0,0,Math.PI*2);ctx.stroke();
      if(free){
        const size=landingFlagScale*flagScaleFor(b.raid);
        ctx.save();ctx.translate(x,y);ctx.scale(size,size);
        ArchipelagoArt.drawRaidFlag(ctx,0,0,'#42e1da',0);ctx.restore();
      }
    }
  }
  function paintLandingFlag(ctx,squad,landing,clock,time,artScale=1){
    const flag=squad.rally??landing;
    const [x,y]=project(flag.x,flag.flagY??flag.y);
    const age=Math.max(0,clock-squad.deployedAt)*raidTickSeconds;
    ctx.save();
    ctx.translate(x,y);ctx.scale(artScale,artScale);
    if(age<.65){
      ctx.save();
      ctx.scale(.5,.5);
      ctx.globalAlpha=1-age/.65;ctx.strokeStyle='#fff5b6';ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(0,0,6+age*28,3+age*14,0,0,Math.PI*2);ctx.stroke();
      ctx.restore();
    }
    ctx.scale(landingFlagScale,landingFlagScale);
    ArchipelagoArt.drawRaidFlag(ctx,0,0,'#42e1da',time,squad.berth);
    ctx.restore();
  }
  function paintSurf(ctx,b){
    const phase=islandCharactersMove()?b.motionTime*.00175:0;
    for(let band=0;band<2;band++){
      const swell=Math.sin(phase+band*1.5),offset=.14+band*.42+swell*.16;
      ctx.strokeStyle=band?'#aef1d44a':'#dcfff58a';ctx.lineWidth=band?1.4:2.2;
      ctx.beginPath();
      for(let i=0;i<=54;i++){
        const x=-.62+i*.243,y=raidShoreFor(b.raid,x)+offset+.06*Math.sin(i*.31+phase);
        ctx[i?'lineTo':'moveTo'](...project(x,y));
      }
      ctx.stroke();
    }
  }
  // The anchor follows the actor in world space. Draw the gauge in backing
  // pixels so a zoomed 64-tile island cannot magnify its outline or height.
  const healthStyles={
    hq:[54,32,74,3],building:[40,23,60,3],wall:[24,14,38,2],
    troop:[14,9,24,2],critter:[9,7,15,1]
  };
  function healthBar(ctx,b,x,y,ratio,kind,occupied){
    if(!(ratio>0))return;
    const {view,surface,w,h}=b;
    const dx=surface.width/w,dy=surface.height/h;
    const [natural,min,max,fill]=healthStyles[kind];
    const zoom=view.zoom*nativeBattleScale(b.raid);
    const wide=Math.round(Math.max(min,Math.min(max,natural*zoom))*dx);
    const short=kind==='troop'||kind==='critter';
    const high=Math.max(1,Math.round((zoom<.6&&fill>1?fill-1:fill)*dy));
    const edge=Math.max(1,Math.round(.8*dy));
    const left=Math.round((view.x+x*view.zoom)*dx-wide/2);
    const top=Math.round((view.y+y*view.zoom-(short?2:4))*dy)-high-edge;
    if(left>surface.width||left+wide<0||top>surface.height||top+high<0)return;
    if(occupied){
      const x0=left-edge,x1=left+wide+edge,y0=top-edge,y1=top+high+edge;
      for(const box of occupied){
        if(x0<box.right&&x1>box.left&&y0<box.bottom&&y1>box.top)return;
      }
      occupied.push({left:x0-1,right:x1+1,top:y0-1,bottom:y1+1});
    }
    ctx.save();ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle='#172437ed';ctx.fillRect(left-edge,top-edge,wide+2*edge,high+2*edge);
    ctx.fillStyle=ratio>.45?'#82e36f':ratio>.2?'#ffbb56':'#ff7262';
    ctx.fillRect(left,top,Math.max(1,Math.round(wide*Math.min(1,ratio))),high);
    ctx.restore();
  }
  // Keep wounded units legible in large formations. Reserve their silhouettes
  // first, then give the lowest health priority in any shared screen space.
  function paintTroopHealth(ctx,b,actors){
    const hurt=actors.filter(a=>a.ratio<1);
    if(!hurt.length)return;
    const {view,surface,w,h}=b,dx=surface.width/w,dy=surface.height/h;
    const occupied=actors.map(({x,y,feet,half})=>({
      left:(view.x+(x-half)*view.zoom)*dx,right:(view.x+(x+half)*view.zoom)*dx,
      top:(view.y+y*view.zoom)*dy,bottom:(view.y+feet*view.zoom)*dy
    }));
    hurt.sort((a,z)=>a.ratio-z.ratio);
    for(const bar of hurt)healthBar(ctx,b,bar.x,bar.y,bar.ratio,bar.kind,occupied);
  }
  const rubbleSprites=new Map();
  function rubbleMaterial(building){
    const {type,l}=building;
    if(type==='raidSupplies')return 'supplies';
    if(type==='hq')return 'roof';
    if((type==='tower'&&watchtowerRefit(l)[0]<11)||(type==='wall'&&l<3))return 'timber';
    if(types[type]?.category==='defense'&&type!=='wall')return 'metal';
    return type==='wall'||(buildingPlotKind(type,l)==='plate'&&foundationMaterial(type,l)!=='wood')?'stone':'timber';
  }
  const wreckAccent={rocketlauncher:'#b78446',machinegun:'#7b8853',mortar:'#cca567',cannon:'#697d99',
    flamethrower:'#aa7156',emplauncher:'#4e9c9e'};
  function paintRubble(ctx,building,age,site){
    const {type,l,r,size,mag}=building,material=rubbleMaterial(building),variant=1+building.id%3;
    const modelSize=size/(mag??1),legacyStorage=types[type]?.size===1&&modelSize>1.5;
    const outpost=type==='hq'&&site.kind==='resource';
    const key=[type,l,r,modelSize,variant,outpost].join(':');
    if(!rubbleSprites.has(key)){
      // Retain the original model's low footing, then scatter low fragments above it.
      const footing=type==='raidSupplies'?[]:mesh(type,l,{rotation:r,legacyStorage,enemy:type==='hq',outpost}).filter(face=>
        face.p.every(([, ,z])=>z>=-.005&&z<=.11));
      const faces=footing.map(({p,color})=>({color,p:p.map(([x,y,z])=>[x/modelSize,y/modelSize,Math.max(0,z)*.27/modelSize])}));
      faces.push(...buildingMesh('raidRubble',variant,{material,accent:wreckAccent[type]}));
      rubbleSprites.set(key,rasterModel('raidRubble',faces,3,false,false));
      if(rubbleSprites.size>96)rubbleSprites.delete(rubbleSprites.keys().next().value);
    }
    const {x,y,factor,inset}=ArchipelagoArt.raidBuildingTransform(building,buildingScale(building));
    const sprite=rubbleSprites.get(key),span=size*factor;
    paintGround(ctx,building,inset,factor);
    ctx.save();ctx.globalAlpha=unitProgress((age-80)/120);
    ctx.drawImage(sprite.cv,x+sprite.x*span,y+sprite.y*span,sprite.w*span,sprite.h*span);ctx.restore();
  }
  function paintDestruction(ctx,building,age){
    const span=Math.min(2.25,building.size*buildingScale(building));
    const [px,py]=project(building.cx,building.cy);
    const progress=age/destructionDuration,collapse=unitProgress(age/collapseDuration);
    const sprite=building.sprite;
    ctx.save();
    ctx.translate(px,py);
    if(sprite&&collapse<1){
      const {x,y,mag}=ArchipelagoArt.raidBuildingTransform(building,buildingScale(building));
      ctx.save();ctx.rotate((building.id%2?.11:-.11)*collapse);ctx.scale(1+.07*collapse,1-.89*collapse**1.55);
      ctx.globalAlpha=1-unitProgress((collapse-.56)/.44);
      ctx.drawImage(sprite.cv,x-px+sprite.x*mag,y-py+sprite.y*mag,sprite.w*mag,sprite.h*mag);
      ctx.restore();
    }
    if(progress<.27){
      const flash=1-progress/.27,r=(5+progress*23)*span;
      ctx.globalAlpha=flash*.84;ctx.fillStyle='#ffb95d';
      ctx.beginPath();ctx.ellipse(0,-13*span,r*1.48,r,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff1bc';ctx.beginPath();ctx.ellipse(0,-14*span,r,r*.67,0,0,Math.PI*2);ctx.fill();
    }
    for(let i=0;i<6;i++){
      const a=i*2.4+building.id*.9,spread=(4+progress*(10+i%3*3))*span;
      ctx.globalAlpha=(1-progress)**1.4*(.58-i%3*.08);
      ctx.fillStyle=i%2?'#e5d3a9':'#aa9677';
      ctx.beginPath();ctx.ellipse(Math.cos(a)*spread,Math.sin(a)*spread*.42-(3+progress*12)*span,
        (3+progress*7)*span,(2.1+progress*3.8)*span,0,0,Math.PI*2);ctx.fill();
    }
    for(let i=0;i<7;i++){
      const angle=i*2.4+building.id*.57,travel=(5+progress*(14+i%4*3))*span;
      const x=Math.cos(angle)*travel,y=Math.sin(angle)*travel*.45-(8+Math.sin(Math.PI*progress)*(10+i%3*5))*span;
      const width=(1.1+i%3*.56)*span*(1-progress*.7);
      ctx.globalAlpha=1-progress;
      poly(ctx,[[x-width,y],[x+width*.62,y-width],[x+width,y+width*.52]],i%3?wreckAccent[building.type]||'#9b7655':'#ffe3a6');
    }
    ctx.restore();
  }
  function paintSupplyEnergy(ctx,building,age){
    if(!(age>=0&&age<1.25))return;
    const [px,py]=project(building.cx,building.cy);
    ctx.save();ctx.globalAlpha=Math.min(1,(1.25-age)*3);ctx.textAlign='center';
    ctx.font='1000 13px Nunito, sans-serif';ctx.fillStyle='#ffe393';ctx.strokeStyle='#203e49';ctx.lineWidth=3;
    const label='+'+raidBuildingEnergy+' energy',rise=reducedMotion.matches?0:age*19;
    ctx.strokeText(label,px,py-24-rise);ctx.fillText(label,px,py-24-rise);ctx.restore();
  }
  function paintBuilding(ctx,b,building,now){
    const native=building.nativeArt;
    const visual=ArchipelagoArt.raidBuildingTransform(building,buildingScale(building));
    const {y,inset,factor,mag}=visual;
    const unit=nativeBattleScale(b.raid);
    const [px,py]=project(building.cx,building.cy);
    const recoil=building.defense&&building.firedAt===b.raid.tick?1-b.alpha:0;
    if(native){
      ctx.save();ctx.scale(unit,unit);
      drawBuildingGround(native,ctx);shadow(native,ctx);
      if(!building.defense&&!building.upgrade)drawObjectModel(native,ctx,now);
      ctx.restore();
    }else ArchipelagoArt.drawFoundation(ctx,building,visual,b.site);
    const heading=building.type==='tower'&&!building.tracking&&!recoil?undefined:building.facing;
    const m=building.sprite=native&&!building.defense&&!building.upgrade?sceneModel(native):
      ArchipelagoArt.drawRaidBuilding(ctx,building,true,now,heading,recoil,visual,b.site);
    if(!native&&building.type==='hq'&&b.site.kind!=='resource'){
      const [x,y]=buildingVisualPoint('hq',[2.6,2.55,0]);
      const [fx,fy]=project(building.x+inset+x*mag,building.y+inset+y*mag);
      ctx.save();ctx.translate(fx,fy);ctx.scale(factor,factor);
      ArchipelagoArt.drawRaidFlag(ctx,0,0,'#e37654',now);
      ctx.restore();
    }
    if(building.defense&&inSupportZone(b.raid,'shock',building)){
      const height=m.h*mag;
      GunboatEffects.shockActor(ctx,px,py-height*.27,Math.max(14*unit,Math.min(40*unit,m.w*mag*.60)),
        Math.max(16*unit,height*.58),b.raid.tick+b.alpha,!!now,building.id);
    }
    if(building.mine&&building.detonatesAt!==undefined){
      ctx.save();ctx.globalAlpha=.65+.35*Math.cos((b.raid.tick+b.alpha)*Math.PI*1.6);
      ctx.fillStyle=building.mineStun?'#a6efff':'#ff9b45';
      ctx.beginPath();ctx.arc(px,py-4*mag,3.2*mag,0,Math.PI*2);ctx.fill();ctx.restore();
    }else if(!building.mine&&(building.type==='hq'||building.health<building.maxHealth)){
      healthBar(ctx,b,px,y+(m.y-(building.type==='tower'?8:0))*mag,building.health/building.maxHealth,
        building.type==='hq'?'hq':building.type==='wall'?'wall':'building');
    }
  }
  function paintGround(ctx,building,inset,factor){
    if(building.mine||building.type==='raidSupplies')return;
    const size=building.size*factor,x=building.x+inset,y=building.y+inset;
    poly(ctx,[[.07,.16],[.16,.07],[.84,.07],[.93,.16],[.93,.84],[.84,.93],[.16,.93],[.07,.84]]
      .map(([a,b])=>project(x+a*size,y+b*size)),'#4d723b55');
  }
  // In practice the home island is projected in smaller world units. Draw the
  // same raid art in normal local units, with positions anchored to the island.
  function raidArtAt(ctx,scale,x,y,paint){
    if(scale===1){paint(x,y);return;}
    ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
    paint(0,0);ctx.restore();
  }
  function paintFlareCrosshair(ctx,b,building,clock,motion){
    const [x,y]=project(building.cx,building.cy),zoom=b.view.zoom;
    const art=ArchipelagoArt.raidBuildingTransform(building,buildingScale(building));
    const radius=Math.max(13,Math.min(25,(building.sprite?.w??0)*art.mag*zoom*.22))/zoom;
    const lift=(building.sprite?.h??0)*art.mag*.34;
    const pulse=motion?.86+.14*Math.cos((clock-b.raid.flare.starts)*.5):1;
    ctx.save();ctx.translate(x,y-lift);ctx.scale(pulse,pulse);ctx.lineCap='round';
    ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2,dx=Math.cos(a),dy=Math.sin(a);
      ctx.moveTo(dx*radius*.64,dy*radius*.64);ctx.lineTo(dx*radius*1.26,dy*radius*1.26);
    }
    ctx.strokeStyle='#62272c';ctx.lineWidth=4/zoom;ctx.stroke();
    ctx.strokeStyle='#ffe1aa';ctx.lineWidth=2/zoom;ctx.stroke();
    ctx.fillStyle='#ff715f';ctx.beginPath();ctx.arc(0,0,2.5/zoom,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }
  function paintBattleZone(ctx,zone,clock,motion,artScale){
    const [x,y]=project(zone.cx,zone.cy);
    // Area rings still show the actual affected area, independent of sprite scale.
    const art=artScale===1?zone:{...zone,radius:zone.radius/artScale};
    raidArtAt(ctx,artScale,x,y,(px,py)=>GunboatEffects.zone(ctx,art,px,py,clock,motion));
  }
  function paintBattleProjectile(ctx,type,x,y,ex,ey,t,artScale){
    if(artScale===1){GunboatEffects.projectile(ctx,type,x,y,ex,ey,t);return;}
    raidArtAt(ctx,artScale,x,y,()=>GunboatEffects.projectile(ctx,type,0,0,(ex-x)/artScale,(ey-y)/artScale,t));
  }
  function paintBattleImpact(ctx,type,x,y,progress,radius,motion,artScale){
    raidArtAt(ctx,artScale,x,y,(px,py)=>GunboatEffects.impact(ctx,type,px,py,progress,radius/artScale,motion));
  }
  function paintMineBurst(ctx,effect,progress,artScale=1){
    const [x,y]=project(effect.x,effect.y),shock=effect.weapon==='empmine';
    if(shock){
      paintBattleImpact(ctx,'shock',x,y,progress,effect.radius,islandCharactersMove(),artScale);
      return;
    }
    const distance=effect.radius*Math.SQRT2*32;
    const radius=Math.max(artScale,distance*(1-(1-progress)**2));
    const glow='#ffc46d',bright='#fff0b2';
    ctx.save();
    ctx.globalAlpha=(1-progress)*.85;
    ctx.fillStyle=glow+'33';ctx.strokeStyle=glow;ctx.lineWidth=(3-progress*1.8)*artScale;
    ctx.beginPath();ctx.ellipse(x,y,radius,radius*.5,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    if(progress<.48){
      ctx.globalAlpha=1-progress/.48;
      ctx.fillStyle=bright;ctx.beginPath();ctx.ellipse(x,y-5*artScale,(9+progress*14)*artScale,(6+progress*7)*artScale,0,0,Math.PI*2);ctx.fill();
    }
    for(let i=0;i<10;i++){
      const angle=i*2.4,travel=radius*(.42+i%4*.12);
      const dx=Math.cos(angle)*travel,dy=Math.sin(angle)*travel*.5;
      const lift=Math.sin(progress*Math.PI)*(11+i%3*7)*artScale;
      ctx.globalAlpha=Math.max(0,1-progress*(1.1+i%3*.15));
      ctx.fillStyle=i%3?glow:'#9b6c43';
      ctx.beginPath();ctx.arc(x+dx,y+dy-lift,Math.max(.8,2.6-progress*2)*artScale,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function paintCritter(ctx,troopBars,t,x,y,tick,alpha,now,shocked,artScale){
    const [px,py]=project(x,y),disabled=t.stunned||shocked,clock=tick+alpha;
    const motion=!!now&&!disabled,age=(clock-t.actionAt)*raidTickSeconds;
    const hitting=motion&&age>=0&&age<.32&&(t.meleeReady||!t.critterContact&&!t.walking);
    const stride=t.stride??0,travel=(t.travel??0)-stride*(1-alpha);
    const gait=motion&&!hitting?unitProgress(mix(t.fromStride??0,stride,alpha)/.105):0;
    const end=t.heading??0,start=t.fromHeading??end,turn=end-start;
    const heading=start+Math.atan2(Math.sin(turn),Math.cos(turn))*smoothStep(alpha);
    const strike=hitting?smoothStep(unitProgress(age/.085))*(1-smoothStep(unitProgress((age-.085)/.215))):0;
    ctx.save();ctx.translate(px,py);ctx.scale(artScale,artScale);
    ctx.fillStyle='#142c3c59';ctx.beginPath();ctx.ellipse(0,0,4.6,2.25,0,0,Math.PI*2);ctx.fill();
    CritterModel.draw(ctx,{heading,phase:travel*Math.PI*2/.36,gait,strike});
    if(hitting&&age>=.072&&age<.22){
      const [hx,hy]=projectModel([Math.cos(heading)*.122,Math.sin(heading)*.122,.058]);
      ctx.translate(hx,hy);
      ctx.globalAlpha=1-(age-.072)/.148;ctx.strokeStyle='#ffedb4';ctx.lineWidth=.72;
      ctx.beginPath();ctx.moveTo(-1,-1);ctx.lineTo(-2,-3);
      ctx.moveTo(0,-1.1);ctx.lineTo(.3,-4);ctx.moveTo(1,-1);ctx.lineTo(2.5,-2.9);ctx.stroke();
    }
    ctx.restore();
    ctx.save();ctx.translate(px,py);ctx.scale(artScale,artScale);
    if(disabled)GunboatEffects.shockActor(ctx,0,0,8,6,clock,!!now,x);
    ctx.restore();
    troopBars.push({x:px,y:py-9*artScale,feet:py,half:4*artScale,ratio:t.health/t.maxHealth,kind:'critter'});
  }
  function paintTroop(ctx,troopBars,t,alpha,tick,now,shocked,walkRate,artScale){
    const x=mix(t.fromX??t.cx,t.cx,alpha);
    const y=mix(t.fromY??t.cy,t.cy,alpha);
    const [px,py]=project(x,y);
    if(t.critter){paintCritter(ctx,troopBars,t,x,y,tick,alpha,now,shocked,artScale*.8);return;}
    const motion=ambientMotion&&!reducedMotion.matches;
    const walkFrame=t.walking&&motion?Math.floor((tick+alpha)*raidTickSeconds*walkRate):-1;
    const sinceAction=tick+alpha-t.actionAt;
    const cycle=t.type==='gunner'?(tick+alpha)%4:sinceAction;
    const contact=actionContact[t.type];
    const actionFrame=motion&&!t.walking&&!t.stunned&&!shocked&&contact!==undefined&&sinceAction>=0&&sinceAction<t.actionPeriod
      ?(contact+Math.floor(cycle*12/Math.max(4,t.actionPeriod)))%12:-1;
    const sprite=landingTroopFrame(t.type,actionFrame<0?t.heading:t.actionHeading,walkFrame,actionFrame);
    const size=troopScale(t.type)*artScale;
    const bob=now&&!t.walking&&actionFrame<0?Math.sin(now*.0043+t.berth+t.cx)*.52*size:0;
    paintVillager(ctx,sprite,px,py+bob,size);
    if(t.stunned||shocked){
      GunboatEffects.shockActor(ctx,px,py,Math.max(11*artScale,sprite.w*size*.70),
        Math.max(12*artScale,-(sprite.headY??sprite.y)*size),tick+alpha,!!now,t.cx);
    }
    troopBars.push({x:px,y:py+bob+(sprite.headY??sprite.y)*size,feet:py+bob,half:8*size,ratio:t.health/t.maxHealth,kind:'troop'});
  }
  function paintFlameJet(ctx,x,y,ex,ey,clock,scale){
    const dx=ex-x,dy=ey-y,length=Math.hypot(dx,dy);
    if(length<1)return;
    const t=clock*.82,nx=-dy/length,ny=dx/length;
    ctx.save();
    const glow=ctx.createLinearGradient(x,y,ex,ey);
    glow.addColorStop(0,'#fff9bf');glow.addColorStop(.33,'#ffdb64ee');
    glow.addColorStop(.71,'#f7842bdc');glow.addColorStop(1,'#db412900');
    const spread=(7+Math.sin(t*2.7)*1.4)*scale;
    ctx.fillStyle=glow;ctx.beginPath();ctx.moveTo(x,y);
    ctx.quadraticCurveTo(x+dx*.54+nx*spread,y+dy*.54+ny*spread-3*scale,ex+nx*spread,ey+ny*spread);
    ctx.lineTo(ex-nx*spread,ey-ny*spread);
    ctx.quadraticCurveTo(x+dx*.57-nx*spread,y+dy*.57-ny*spread,x,y);
    ctx.fill();
    for(let i=0;i<11;i++){
      const p=((t*.9+i*.173)%1+1)%1,lateral=Math.sin(i*7.7+p*6)*spread*p*.68;
      ctx.globalAlpha=(1-p)*.82;
      ctx.fillStyle=i%3===0?'#fff4a8':i%3===1?'#ff9b38':'#ffc253';
      ctx.beginPath();ctx.ellipse(x+dx*p+nx*lateral,y+dy*p+ny*lateral-3*scale*p,
        (1.9+3.7*p)*scale,(1.2+2.8*p)*scale,Math.atan2(dy,dx),0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function craftCourse(startX,startY,endX,endY,endHeading,t){
    const across=endX-startX,ahead=endY-startY;
    const slope=ahead*Math.cos(endHeading)/Math.sin(endHeading);
    // Ease the lateral turn at each end and match the dock heading at the shore.
    const curve=t**3*(10+t*(-15+6*t));
    const dx=t*t*(30*across*(1-t)**2+slope*(4*t-3));
    return {x:startX+across*curve+slope*t**3*(t-1),y:mix(startY,endY,t),
      heading:Math.atan2(ahead,dx),speed:Math.hypot(dx,ahead)};
  }
  function paintCraftWash(ctx,heading,halfLength,throttle,turn,touchdown,phase){
    const [dx,dy]=projectModel([Math.cos(heading),Math.sin(heading),0]);
    const stern=Math.hypot(dx,dy)*halfLength;
    ctx.save();
    ctx.rotate(Math.atan2(dy,dx));
    ctx.fillStyle='#dbfff1';
    ctx.globalAlpha=.10+.04*Math.sin(phase);
    ctx.beginPath();ctx.ellipse(0,2,stern+7,9,0,0,Math.PI*2);ctx.fill();
    if(throttle>0){
      const length=21+37*throttle;
      const bend=17*Math.sin(turn);
      const foam=ctx.createLinearGradient(-stern*.65,0,-stern-length,0);
      foam.addColorStop(0,'#ebfff6');foam.addColorStop(1,'#ebfff600');
      ctx.strokeStyle=foam;
      ctx.globalAlpha=.67*throttle;
      ctx.lineWidth=1.1+throttle;
      for(const side of [-1,1]){
        ctx.beginPath();ctx.moveTo(-stern*.65,side*7);
        ctx.quadraticCurveTo(-stern-length*.52,side*16+bend*.35,-stern-length,side*19+bend);
        ctx.stroke();
      }
      ctx.globalAlpha=.28*throttle;
      for(let i=0;i<5;i++){
        const drift=(phase*.14+i/5)%1;
        const spread=Math.sin(i*5)*drift*9+bend*drift**2;
        ctx.beginPath();ctx.ellipse(-stern-length*drift,spread,4-2*drift,1.65-drift,0,0,Math.PI*2);ctx.fill();
      }
    }
    if(touchdown>=-.25&&touchdown<3.8){
      ctx.strokeStyle='#dbfff1';
      const wash=unitProgress((touchdown+.25)/4.05);
      const ring=1-(1-wash)**2;
      ctx.globalAlpha=(1-wash)*.72;
      ctx.lineWidth=1.9-wash;
      ctx.beginPath();ctx.ellipse(stern,0,9+ring*18,3+ring*6,0,-Math.PI*.37,Math.PI*.37);ctx.stroke();
      for(const side of [-1,1]){
        ctx.beginPath();ctx.moveTo(stern+3,side*4);
        ctx.quadraticCurveTo(stern-5-ring*10,side*(13+ring*6),stern-23-ring*15,side*(8+ring*10));
        ctx.stroke();
      }
      for(let i=0;i<7;i++){
        const spread=(i-3)*(2+ring*2);
        const out=(6+i%3*3)*ring;
        const height=Math.sin(Math.PI*wash)*(4+i%3*1.5);
        ctx.beginPath();ctx.ellipse(stern+out,spread-height,2.1-wash,1-wash*.5,0,0,Math.PI*2);
        ctx.fillStyle='#ebfff7';ctx.fill();
      }
    }
    ctx.restore();
  }
  function paintCraftCrew(ctx,b,squad,level,landing,tick,now,staged,heading){
    const raid=b.raid;
    const craftScale=craftScaleFor(raid);
    const deckLift=landingCraftDeckHeight(level)*40*craftScale;
    const hinge=.16*landingCraftScale(level)[0]*craftScale;
    const bowY=landing?raidShoreFor(raid,landing.x)+bowGapFor(raid):0;
    const ashore=troopScale(squad.type)*troopArtScale(raid,b.view.zoom);
    const sternX=-Math.cos(heading),sternY=-Math.sin(heading);
    const seats=craftSquadSprites(squad,level).filter(seat=>seat.index>=(squad.released??0)).map(seat=>{
      // Deck spacing comes from the harbour. Grow into the field sprite
      // during the ramp walk so the first frame on land has the same scale.
      let size=Math.min(ashore,seat.size*craftScale*1.28);
      let dx=(seat.along*sternX-seat.across*sternY)*craftScale;
      let dy=(seat.along*sternY+seat.across*sternX)*craftScale,lift=deckLift,frame=-1;
      if(staged&&now&&landing&&squad.deployed){
        const exit=raidRampExit(squad,landing,raid.shoreSeed,seat.index,raid);
        // The troop's first interpolated ground frame is one tick before its first simulation step.
        const left=exit.tick-1-tick,rampTicks=1.65;
        const exitX=exit.cx-landing.x,exitY=exit.cy-bowY;
        const across=exitY*sternX-exitX*sternY;
        const rampX=hinge*sternX-across*sternY,rampY=hinge*sternY+across*sternX;
        if(left<=rampTicks){
          const progress=unitProgress(1-left/rampTicks);
          size=mix(size,ashore,smoothStep(progress));
          dx=mix(rampX,exitX,progress);dy=mix(rampY,exitY,progress);lift=deckLift*(1-progress);
          frame=Math.floor(tick*raidTickSeconds*12+seat.index*2);
        }else{
          const walkTicks=1.25+seat.along*1.65;
          const progress=unitProgress(1-(left-rampTicks)/walkTicks);
          dx=mix(dx,rampX,smoothStep(progress));dy=mix(dy,rampY,smoothStep(progress));
          if(progress>0)frame=Math.floor(tick*raidTickSeconds*12+seat.index*2);
        }
      }
      const [x,y]=projectModel([dx,dy,0]);
      return {x,y,lift,frame,size};
    }).sort((a,b)=>a.y-b.y);
    for(const seat of seats){
      const sprite=landingTroopFrame(squad.type,heading,seat.frame);
      paintVillager(ctx,sprite,seat.x,seat.y-seat.lift,seat.size,1,false);
    }
  }
  function craftPose(b,squad,index,flagship,tick){
    const {raid}=b;
    const staged=raid.rulesVersion>=raidLandingVersion;
    const rally=raid.rulesVersion>=raidRallyVersion,separate=staged&&raid.separateBerths;
    const landing=squad.landing??raid.landings[squad.lane];
    const row=Math.floor(index/4),rowSize=Math.min(4,raid.squads.length-row*4);
    const spacing=raid.squads.length===2?5.2:3.45;
    // Launch directly offshore from the chosen point. Old raids keep their fixed starting lanes.
    // Paid fleets start in stable visible berths and travel from there on the first order.
    const berth=showRaidFleet(b)?rivalFleetBerth(raid,index,raid.squads.length,6):null;
    const mooringX=berth?.cx??(rally?raidCraftBerthX(raid,squad):separate?(landing?.x??raidLandingBerths[index]):flagship.cx+(index%4-(rowSize-1)/2)*spacing);
    const mooringY=berth?.cy??(raid.combatRevision>=2&&rally?raidShoreFor(raid,mooringX)+7*nativeBattleScale(raid):rally?raidShoreFor(raid,6.05)+5:separate?flagship.cy+(squad.deployed?-3.4:3.4):flagship.cy-4.1-row*2.6);
    const deploymentTicks=raid.deploymentTicks??raidApproachTicks;
    const approachTicks=deploymentTicks-(staged?3:0);
    const sinceLaunch=squad.deployed?Math.max(0,tick-squad.deployedAt):0;
    const advance=unitProgress(sinceLaunch/approachTicks);
    const level=squad.craftLevel??1;
    const halfLength=landingCraftHullLength*landingCraftScale(level)[0]*craftScaleFor(raid)/2;
    const landingX=landing?.x??mooringX;
    const landingY=raidShoreFor(raid,landingX)+bowGapFor(raid);
    const slope=(raidShoreFor(raid,landingX+.1)-raidShoreFor(raid,landingX-.1))/.2;
    const dockHeading=rally||separate?-Math.PI/2:Math.round(Math.atan2(-1,slope)/craftHeadingStep)*craftHeadingStep;
    const dockX=landingX-Math.cos(dockHeading)*halfLength,dockY=landingY-Math.sin(dockHeading)*halfLength;
    const progress=smoothStep(advance);
    const {x:cx,y:cy,heading,speed}=advance===1?{x:dockX,y:dockY,heading:dockHeading,speed:0}:
      craftCourse(mooringX,mooringY,dockX,dockY,dockHeading,progress);
    const throttle=unitProgress(speed*advance*(1-advance)*.86);
    const steer=throttle?heading-craftCourse(mooringX,mooringY,dockX,dockY,dockHeading,Math.max(0,progress-.06)).heading:0;
    return {squad,staged,landing,deploymentTicks,approachTicks,sinceLaunch,advance,level,halfLength,cx,cy,heading,throttle,steer};
  }
  function paintCraft(ctx,b,pose,tick,now){
    const {squad,staged,landing,deploymentTicks,approachTicks,sinceLaunch,advance,level,halfLength,cx,cy,heading,throttle,steer}=pose;
    const {raid}=b,craftScale=craftScaleFor(raid);
    // The model cache uses 30-degree units. Quarter steps retain the real hull silhouette as it steers.
    const rotation=(Math.round((heading+Math.PI)/craftHeadingStep)+48)%48/4;
    const hullHeading=rotation*Math.PI/6-Math.PI;
    const [x,y]=project(cx,cy);
    const phase=now*.0037+squad.berth*1.7;
    const touchedDown=squad.deployed?sinceLaunch-approachTicks:Infinity;
    const swell=now?1-smoothStep(unitProgress((advance-.74)/.26)):0;
    const settleLift=now&&touchedDown>=0&&touchedDown<3?1.4*Math.sin(touchedDown*4)*Math.exp(-touchedDown*2):0;
    const tide=(Math.sin(phase)*2.4+Math.sin(phase*.61)*.60)*swell+settleLift;
    const rampTicks=Math.max(1,deploymentTicks-1-approachTicks);
    const open=now&&squad.deployed?smoothStep(unitProgress(touchedDown/rampTicks)):Number(advance===1);
    const rampStep=Math.round((1-open)*landingRampMotionFrames);
    const model=modelSprite('landingCraft',level,'full',3,{
      rotation,ramp:rampStep===0,rampStep:rampStep===landingRampMotionFrames?null:rampStep
    },b.craftSprites);
    const [bowX,bowY]=projectModel([Math.cos(hullHeading)*halfLength,Math.sin(hullHeading)*halfLength,0]);
    ctx.save();ctx.translate(x,y);
    if(!showRaidFleet(b)&&raid.combatRevision>=2&&squad.rally)ctx.globalAlpha=smoothStep(unitProgress(advance*7));
    const washScale=nativeBattleScale(raid);
    ctx.save();ctx.scale(washScale,washScale);
    paintCraftWash(ctx,throttle?heading:hullHeading,halfLength/washScale,now?throttle:0,steer,now?touchedDown:Infinity,now?phase:0);
    ctx.restore();
    ctx.translate(0,tide*washScale);ctx.rotate((Math.sin(phase*.83)*.027+Math.sin(steer)*.07)*swell);ctx.translate(bowX,bowY);
    ctx.drawImage(model.cv,model.x*craftScale,model.y*craftScale,model.w*craftScale,model.h*craftScale);
    if(!squad.landed){
      paintCraftCrew(ctx,b,squad,level,landing,tick,now,staged,hullHeading);
      paintLandingCraftLights(ctx,model,0,0,craftScale);
    }
    ctx.restore();
  }
  function render(b,alpha){
    resize(b);
    if(!b.view)return;
    const {ctx,surface,view,raid}=b;
    b.alpha=alpha;
    const now=islandCharactersMove()?b.motionTime:0;
    ctx.setTransform(surface.width/b.w,0,0,surface.height/b.h,0,0);
    ArchipelagoArt.drawWater(ctx,b.w,b.h,view,true,now);
    ctx.drawImage(b.background,0,0,b.w,b.h);
    ctx.translate(view.x,view.y);ctx.scale(view.zoom,view.zoom);
    if(!b.practiceArt)paintSurf(ctx,b);
    if(b.inspected){
      const building=b.inspected;
      if(building.health<=0)inspect(b,null);
      else{
        const visual=ArchipelagoArt.raidBuildingTransform(building,buildingScale(building));
        if(b.inspectedHealth!==building.health){
          b.inspectedHealth=building.health;
          b.healthLabel.textContent=Math.ceil(building.health).toLocaleString()+' / '+Math.ceil(building.maxHealth).toLocaleString()+' HP';
        }
        const [x,y]=project(building.cx,building.cy);
        const bar=building.type==='hq'||building.health<building.maxHealth?10/view.zoom:0;
        ArchipelagoArt.placeBuildingLabel($('battleBuildingLabel'),view,b.w,b.h,x,y,
          visual.y+(building.sprite?.y??-50)*visual.mag-bar);
        ArchipelagoArt.drawRaidRange(ctx,building,view.zoom);
      }
    }
    if(!b.replay&&b.ability==='artillery')paintArtilleryTargetZone(ctx,b);
    else if(!b.replay&&!b.ability&&selectedCraft(b))paintLandingZone(ctx,b);
    const clock=Math.max(0,raid.tick-1+alpha),artScale=nativeBattleScale(raid);
    const showFleet=showRaidFleet(b),flagship=showFleet?rivalFleetBerth(raid,1,3,13):raidGunboatPosition(raid);
    if(raid.gunboat){
      const [x,y]=project(flagship.cx,flagship.cy);
      const tier=gunboatModelTier(raid.gunboat.level);
      const model=modelSprite('harbourBoat',tier,'full',3,{rotation:3}),mag=(raid.rulesVersion>=raidRallyVersion?1.25:.67)*nativeBattleScale(raid);
      const [dx,dy]=projectModel([0,harbourBoatDimensions[tier-1][0]/2,0]);
      const bob=now?Math.sin(now*.0027)*artScale:0;
      ctx.fillStyle='#dbf8e625';ctx.beginPath();ctx.ellipse(x,y+3*artScale,(33+5*tier)*mag/.67,8*mag/.67,-.48,0,Math.PI*2);ctx.fill();
      ctx.drawImage(model.cv,x+(model.x-dx)*mag,y+(model.y-dy)*mag+bob,model.w*mag,model.h*mag);
    }
    const fleet=raid.squads.filter(s=>showFleet||!(raid.combatRevision>=2)||raid.rulesVersion<raidRallyVersion||s.deployed)
      .map((squad,index)=>craftPose(b,squad,index,flagship,clock))
      .sort((a,b)=>a.cx+a.cy-b.cx-b.cy);
    for(const boat of fleet)paintCraft(ctx,b,boat,clock,now);
    // Troops can cross destroyed footprints, so draw debris before the depth-sorted actors.
    const cleared=raid.buildings.filter(building=>building.health<=0&&!building.mine);
    const collapseAge=building=>b.destructionClock-(b.destruction.get(building.id)??-Infinity);
    for(const building of cleared)paintRubble(ctx,building,collapseAge(building),b.site);
    for(const zone of raid.supportZones){
      if(zone.type==='smoke'||zone.type==='flare')continue;
      paintBattleZone(ctx,zone,clock,!!now,artScale);
    }
    for(const squad of raid.squads)if(squad.deployed)
      paintLandingFlag(ctx,squad,squad.landing??raid.landings[squad.lane],clock,now,flagScaleFor(raid));
    const peopleScale=troopArtScale(raid,view.zoom),troopBars=[];
    const depth=actor=>actor.depth??(actor.cx+actor.cy-12)*16;
    const actors=[...(b.practiceArt?b.practiceArt.scenery.filter(actor=>raid.headquarters.health>0||!actor.battleDecoration):ArchipelagoArt.raidScenery(b.site,!!raid.straightBeach)),...raid.buildings.filter(building=>building.health>0),
      ...cleared.filter(building=>b.destruction.has(building.id)),
      ...raid.troops.filter(t=>t.health>0&&!protectedBySmoke(raid,t))]
      .sort((a,z)=>depth(a)-depth(z));
    for(const actor of actors){
      if(actor.practiceScenery){ctx.save();ctx.scale(raid.practiceTerrain.scale,raid.practiceTerrain.scale);drawObjectModel(actor,ctx);ctx.restore();}
      else if(actor.scenery)ArchipelagoArt.paintRaidScenery(ctx,actor,now);
      else if(actor.health<=0)paintDestruction(ctx,actor,collapseAge(actor));
      else if(actor.berth===undefined)paintBuilding(ctx,b,actor,now);
      else paintTroop(ctx,troopBars,actor,alpha,raid.tick,now,inSupportZone(raid,'shock',actor),
        raid.combatRevision>=raidFlowRevision?5.5:raid.rulesVersion>=raidRallyVersion?7:10,peopleScale);
    }
    paintTroopHealth(ctx,b,troopBars);
    // Smoke obscures actors, while signals and countdowns stay legible above the cloud.
    for(const zone of raid.supportZones){
      if(zone.type!=='smoke')continue;
      paintBattleZone(ctx,zone,clock,!!now,artScale);
    }
    if(raid.flare){
      const target=raid.buildingFlareLock&&raid.buildings[raid.flare.target];
      if(target?.health>0)paintFlareCrosshair(ctx,b,target,clock,!!now);
      else if(!target)paintBattleZone(ctx,raid.flare,clock,!!now,artScale);
    }
    if(raid.gunboat)for(const building of cleared){
      if(building.type==='raidSupplies')paintSupplyEnergy(ctx,building,
        raid.result?Infinity:(raid.tick-building.destroyedAt+alpha)*raidTickSeconds);
    }
    const shotClock=raid.tick+alpha,liveEffects=!raid.result||b.destruction.size>0;
    for(const shot of liveEffects?raid.projectiles:[]){
      if(shot.from>shotClock)continue;
      const building=raid.buildings[shot.buildingId];
      const [x,y]=building?ArchipelagoArt.raidMuzzle(building,shot.heading,shot.from,0,buildingScale(building)):
        project((showFleet&&shot.kind==='support'?flagship.cx:shot.x)+.2*artScale,
          (showFleet&&shot.kind==='support'?flagship.cy:shot.y)-.4*artScale);
      const [ex,ey]=project(shot.cx,shot.cy);
      const t=Math.max(0,Math.min(1,(shotClock-shot.from)/(shot.until-shot.from)));
      const support=shot.kind==='support',type=support?shot.type:shot.type==='mortar'?'mortar':'defenseRocket';
      paintBattleProjectile(ctx,type,x,y-(support?21*artScale:0),ex,ey,t,artScale);
    }
    const effectTime=liveEffects?shotClock*raidStepMs+b.postResultTime:Infinity;
    b.mineBursts=b.mineBursts.filter(burst=>effectTime-burst.started<640);
    for(const burst of b.mineBursts)paintMineBurst(ctx,burst,Math.max(0,(effectTime-burst.started)/640),artScale);
    b.supportBursts=b.supportBursts.filter(burst=>effectTime-burst.started<460);
    for(const burst of b.supportBursts){
      const [x,y]=project(burst.toX,burst.toY);
      paintBattleImpact(ctx,burst.weapon,x,y,Math.max(0,(effectTime-burst.started)/460),burst.radius??1.52,!!now,artScale);
    }
    if(liveEffects&&!raid.result)for(const building of raid.defenses){
      if(!building.flameActive||building.health<=0)continue;
      const heading=building.facing??building.aim,reach=raidDefenseRange(building);
      const [ex,ey]=project(building.cx+Math.cos(heading)*reach,building.cy+Math.sin(heading)*reach);
      for(const [x,y] of ArchipelagoArt.raidFlameNozzles(building,heading,buildingScale(building))){
        paintFlameJet(ctx,x,y,ex,ey-6*artScale,clock,artScale);
      }
    }
    for(const fx of liveEffects?raid.effects:[]){
      if(fx.kind==='mine'||fx.kind==='landing'||fx.kind==='supportDrop'||fx.kind==='headbutt'||fx.support)continue;
      const [ex,ey]=project(fx.toX,fx.toY),building=raid.buildings[fx.buildingId];
      const [x,y]=building?ArchipelagoArt.raidMuzzle(building,fx.heading??building.facing??0,undefined,0,buildingScale(building)):project(fx.x,fx.y);
      const heavy=['blast','impact'].includes(fx.kind);
      const color=fx.kind==='heal'?'#a5ffb8':fx.kind==='shock'?'#8ce5ff':
        fx.kind==='defense'||fx.kind==='flame'?'#ffad70':'#ffe89b';
      ctx.strokeStyle=color;ctx.fillStyle=color;
      if(!fx.flight&&!['impact','slam'].includes(fx.kind)){
        const startY=y-(building?0:12*artScale),speed=fx.weapon==='machinegun'?1.65:1.35;
        ArchipelagoArt.drawRaidTracer(ctx,x,startY,ex,ey-10*artScale,alpha*speed,color,(fx.kind==='flame'?6:heavy?3:2.1)*artScale);
        if(fx.weapon==='machinegun')ArchipelagoArt.drawRaidTracer(ctx,x+2*artScale,startY-2*artScale,ex+2*artScale,ey-12*artScale,alpha*speed-.34,'#fff0ac',1.4*artScale);
      }
      if(!fx.flight&&(alpha>.45||['impact','slam'].includes(fx.kind))){
        ctx.globalAlpha=1-alpha*.78;
        const lift=heavy?0:10*artScale;
        ctx.lineWidth=(heavy?3:1.5)*artScale;
        ctx.beginPath();
        ctx.ellipse(ex,ey-lift,(heavy?6+alpha*21:3+alpha*9)*artScale,
          (heavy?4+alpha*10:2+alpha*6)*artScale,0,0,Math.PI*2);ctx.stroke();
        if(heavy){ctx.beginPath();ctx.arc(ex,ey-lift-4*artScale,Math.max(1,8-alpha*6)*artScale,0,Math.PI*2);ctx.fill();}
      }
      ctx.globalAlpha=1;
    }
    GunboatEffects.timers(ctx,raid.supportZones,clock,view.zoom);
  }
  const replaySkipTicks=Math.round(10/raidTickSeconds);
  function replayTime(tick){
    const seconds=Math.floor(tick*raidTickSeconds);
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  }
  function updateReplayBar(b){
    if(!b.replay)return;
    const tick=b.raid.tick,limit=b.replayDuration;
    const slider=$('battleReplaySeek'),elapsed=replayTime(tick),duration=replayTime(limit);
    if(slider.value!==String(tick))slider.value=String(tick);
    if(slider.value!==slider.dataset.painted){
      slider.dataset.painted=slider.value;
      slider.style.setProperty('--replay-progress',(limit?100*tick/limit:100)+'%');
    }
    if($('battleReplayElapsed').textContent!==elapsed)$('battleReplayElapsed').textContent=elapsed;
    const description=elapsed+' of '+duration;
    if(slider.getAttribute('aria-valuetext')!==description)slider.setAttribute('aria-valuetext',description);
    const playable=!b.replayUnavailable;
    slider.disabled=!playable;
    $('battleReplayBack').disabled=!playable||tick===0;
    $('battleReplayForward').disabled=!playable||tick>=limit;
    $('battleReplayPlay').disabled=!playable;
    $('battleReplayRate').disabled=!playable;
    const play=$('battleReplayPlay'),mode=b.final?'restart':b.paused?'play':'pause';
    if(play.dataset.replayMode!==mode){
      const label=mode[0].toUpperCase()+mode.slice(1);
      play.dataset.replayMode=mode;play.setAttribute('aria-label',label);play.title=label+' (K)';
      $('battleReplayPlayLabel').textContent=label;
    }
  }
  function seekReplay(b,tick){
    if(b!==battle||!b.replay||b.replayUnavailable)return;
    const target=Math.max(0,Math.min(b.replayDuration,Math.round(tick)));
    const restored=raidAtTick(b.replayMission,b.recordedOrders.filter(order=>order.tick<=target),target);
    if(!restored){endReplay(b,true);return;}
    // Reconstruct from saved orders, not UI effects. Nothing here emits audio
    // or changes village state, the playback speed or the camera.
    b.raid=restored;b.recordedIndex=b.recordedOrders.filter(order=>order.tick<=target).length;
    restored.effects.length=0;
    for(const troop of restored.troops){troop.fromX=troop.cx;troop.fromY=troop.cy;}
    b.destruction.clear();b.mineBursts=[];b.supportBursts=[];
    b.elapsed=0;b.motionTime=target*raidStepMs;b.postResultTime=0;
    b.last=performance.now();b.final=false;
    $('battleResult').hidden=true;$('battleRetreat').disabled=false;b.surface.inert=false;
    bindIslandArt(b);inspect(b,null);render(b,1);updateReplayBar(b);
    if(restored.result)endReplay(b);
  }
  function installReplayBar(b,mission){
    $('battleReplayBar').hidden=!b.replay;$('battleClock').hidden=b.replay;
    $('battlefield').classList.toggle('is-replay',b.replay);
    if(!b.replay)return;
    b.replayMission=structuredClone(mission);
    const finished=raidAtTick(b.replayMission,b.recordedOrders,raidTickLimit,false);
    b.replayUnavailable=!finished?.result;
    b.replayDuration=finished?.tick??0;
    const slider=$('battleReplaySeek');
    slider.max=String(b.replayDuration);delete slider.dataset.painted;
    $('battleReplayDuration').textContent=replayTime(b.replayDuration);
    const marks=new Set();
    for(const {tick,kind} of b.recordedOrders){
      if(kind!=='support'&&kind!=='deploy'||!tick||tick>=b.replayDuration)continue;
      marks.add(Math.round(tick/b.replayDuration*50)*2);
    }
    $('battleReplayMarks').innerHTML=Array.from(marks).filter(at=>at>0&&at<100)
      .map(at=>'<i style="left:'+at+'%"></i>').join('');
    slider.oninput=()=>{b.paused=true;seekReplay(b,Number(slider.value));};
    $('battleReplayBack').onclick=()=>seekReplay(b,b.raid.tick-replaySkipTicks);
    $('battleReplayForward').onclick=()=>seekReplay(b,b.raid.tick+replaySkipTicks);
    const rate=$('battleReplayRate');rate.value=String(b.speed);
    rate.onchange=()=>{b.speed=Number(rate.value);b.last=performance.now();};
    $('battleReplayPlay').onclick=()=>{
      if(b.final){b.paused=false;seekReplay(b,0);}
      else {b.paused=!b.paused;b.last=performance.now();updateReplayBar(b);}
    };
    updateReplayBar(b);
  }
  function playRecordedOrders(b){
    while(b.recordedOrders[b.recordedIndex]?.tick===b.raid.tick){
      const command=b.recordedOrders[b.recordedIndex++];
      if(!issueRaidOrder(b.raid,command)){endReplay(b,true);return;}
      if(command.kind==='deploy')GameAudio.play('place');
      if(command.kind==='support')GameAudio.play('raidShot');
    }
    if(b.raid.result&&!b.destruction.size)endReplay(b,b.recordedIndex<b.recordedOrders.length);
  }
  function animate(b,now){
    if(b!==battle)return;
    b.frame=requestAnimationFrame(time=>animate(b,time));
    if(villagePaused||villageLoading){b.last=now;return;}
    if(!updateDeploymentClock(b,now))return;
    if(document.hidden||$('idlePrompt')?.open){b.last=now;return;}
    if(now-b.drawn<30&&!b.final)return;
    b.drawn=now;
    const realTime=b.paused?0:Math.max(0,Math.min(250,now-b.last));
    const frameTime=realTime*b.speed,showDestruction=ambientMotion&&!reducedMotion.matches;
    b.motionTime+=frameTime;
    b.destructionClock+=realTime;
    if(b.raid.result)b.postResultTime+=realTime;
    for(const [id,started] of b.destruction)
      if(!showDestruction||b.destructionClock-started>=destructionDuration)b.destruction.delete(id);
    if(b.started&&!b.final&&!b.paused&&!b.raid.result){
      b.elapsed+=frameTime;
      while(b.elapsed>=raidStepMs&&!b.raid.result&&!b.final){
        for(const troop of b.raid.troops){troop.fromX=troop.cx;troop.fromY=troop.cy;}
        stepRaid(b.raid);
        if(b.checkpoint&&(b.raid.result||b.raid.tick%10===0))b.checkpoint(b.orders,b.raid.tick);
        const destroyed=b.raid.buildings.filter(building=>!building.mine&&building.destroyedAt===b.raid.tick);
        if(showDestruction)for(const building of destroyed)b.destruction.set(building.id,b.destructionClock);
        for(const effect of b.raid.effects)if(effect.kind==='mine')
          b.mineBursts.push({...effect,radius:effect.radius||.85,started:b.raid.tick*raidStepMs});
        for(const effect of b.raid.effects)if(effect.kind==='supportDrop'||effect.support)
          b.supportBursts.push({...effect,started:b.raid.tick*raidStepMs});
        if(destroyed.length||b.raid.effects.some(effect=>['impact','blast','mine'].includes(effect.kind)))GameAudio.play('raidBlast');
        else if(b.raid.effects.some(effect=>effect.kind==='slam'||effect.kind==='headbutt'))GameAudio.play('raidSlam');
        else if(b.raid.effects.some(effect=>['defense','shot','flame','shock'].includes(effect.kind)))GameAudio.play('raidShot');
        if(b.raid.effects.some(effect=>effect.kind==='landing')){
          GameAudio.play('place');
          if(!b.replay&&!b.ability)hint(actionHint(b));
        }
        for(const troop of b.raid.troops){
          const dx=troop.cx-troop.fromX,dy=troop.cy-troop.fromY;
          const stride=Math.hypot(dx,dy)||0;
          troop.walking=stride>.05;
          if(troop.critter){
            troop.fromHeading=troop.heading;
            troop.fromStride=troop.stride;
            troop.stride=stride;
            troop.travel=(troop.travel??0)+stride;
            if(troop.meleeReady)troop.heading=troop.critterContact.heading;
            else if(stride>.018)troop.heading=Math.atan2(dy,dx);
          }else if(troop.walking)troop.heading=Math.atan2(dy,dx);
        }
        b.elapsed-=raidStepMs;
        if(b.replay)playRecordedOrders(b);
      }
      if(b.replay)updateReplayBar(b);
      else {updateClock(raidTickLimit-b.raid.tick);updateCraftStatus(b);}
      if(b.hintUntil&&b.motionTime>=b.hintUntil)hint(actionHint(b));
      if(!b.replay&&b.raid.gunboat&&(b.displayEnergy!==b.raid.energy||b.gunboatOnly!==!!b.raid.gunboatOnly)){
        const ready=b.raid.squads.filter(s=>!s.deployed&&raidDeploymentEnergy(b.raid,s)<=b.raid.energy).length;
        b.displayEnergy=b.raid.energy;
        if(b.readyCraft!==ready||b.gunboatOnly!==!!b.raid.gunboatOnly)updateControls(b);
        else updateSupport(b);
      }
    }
    if(b.raid.result&&!b.final&&!b.destruction.size){
      if(b.replay)endReplay(b,b.recordedIndex<b.recordedOrders.length);
      else void settle(b);
    }
    const sceneryTime=islandCharactersMove()?b.motionTime:0;
    const turnBlend=1-.56**(frameTime*30/1000);
    for(const building of b.raid.defenses){
      const idle=ArchipelagoArt.raidIdleHeading(building,sceneryTime);
      const aim=building.tracking?building.aim:idle,old=building.facing??idle;
      const delta=Math.atan2(Math.sin(aim-old),Math.cos(aim-old));
      building.facing=old+delta*turnBlend;
    }
    b.last=now;
    if(!b.final||b.surface.clientWidth!==b.w||b.surface.clientHeight!==b.h){
      render(b,Math.min(1,b.elapsed/raidStepMs));
      GameFps.paint("battle",now);
    }
  }
  function local(b,event){return gameViewport.canvasPoint(event,b.surface,b.w,b.h);}
  function battleGrid(b,px,py){
    const x=(px-b.view.x)/b.view.zoom,y=(py-b.view.y)/b.view.zoom;
    return [(y/16+12+x/32)/2,(y/16+12-x/32)/2];
  }
  function beachAt(b,px,py){
    return raidLandingPointFor(b.raid,...battleGrid(b,px,py));
  }
  function buildingAt(b,px,py,flareTarget=false){
    const x=(px-b.view.x)/b.view.zoom,y=(py-b.view.y)/b.view.zoom;
    b.hitOrder??=[...b.raid.buildings].sort((a,z)=>z.cx+z.cy-a.cx-a.cy);
    const eligible=s=>s.health>0&&(!flareTarget||!s.mine);
    const pixelHit=s=>{
      if(!eligible(s)||!s.sprite)return false;
      const visual=ArchipelagoArt.raidBuildingTransform(s,buildingScale(s));
      return spriteHit(s.sprite,(x-visual.x)/visual.mag,(y-visual.y)/visual.mag);
    };
    if(flareTarget){
      const [gx,gy]=battleGrid(b,px,py);
      return b.hitOrder.find(pixelHit)??b.hitOrder.find(s=>eligible(s)&&gx>=s.x&&gx<s.x+s.size&&gy>=s.y&&gy<s.y+s.size);
    }
    return b.hitOrder.find(s=>{
      if(!eligible(s))return false;
      if(b.practiceArt){
        const [gx,gy]=battleGrid(b,px,py);
        if(gx>=s.x&&gx<s.x+s.size&&gy>=s.y&&gy<s.y+s.size)return true;
      }
      if(!s.sprite)return false;
      const visual=ArchipelagoArt.raidBuildingTransform(s,buildingScale(s));
      return spriteHit(s.sprite,(x-visual.x)/visual.mag,(y-visual.y)/visual.mag);
    });
  }
  function supportOrderAt(b,px,py){
    // A flare can mark a building's footprint as its rally destination.
    // Other shots use the tapped ground, even where footprints meet.
    const {ability}=b;
    const target=ability==='flare'?buildingAt(b,px,py,!!b.raid.buildingFlareLock):null;
    const [tx,ty]=target?[target.cx,target.cy]:battleGrid(b,px,py);
    const x=Math.round(tx*10),y=Math.round(ty*10);
    if(!raidAbilityTarget(b.raid,x,y))return null;
    return {kind:'support',ability,x,y,...(ability==='flare'&&target&&!target.mine?{target:target.id}:{})};
  }
  function inspect(b,building){
    b.inspected=building;
    $('battleHint').hidden=!!building||b.replay||b.final;
    const label=$('battleBuildingLabel');
    ArchipelagoArt.setBuildingLabel(label,building,b.site);
    b.inspectedHealth=null;
    if(building){
      b.healthLabel=document.createElement('span');
      label.appendChild(b.healthLabel);
    }
  }
  function aim(b,px,py){
    if(!b.view||b.final)return;
    if(b.paused){inspect(b,buildingAt(b,px,py));return;}
    if(!b.replay&&b.ability){
      if(raidAbilityCost(b.raid,b.ability)>b.raid.energy){hint(supportHint(b));return;}
      const command=supportOrderAt(b,px,py);
      if(!command){hint('Choose a target on the island.');return;}
      void sendOrder(b,command);
      return;
    }
    const landing=!b.replay&&selectedCraft(b)&&beachAt(b,px,py);
    if(landing&&(b.raid.rulesVersion>=raidRallyVersion||!buildingAt(b,px,py)?.mine)){
      const lane=b.raid.landings.reduce((best,slot,i)=>Math.abs(slot.x-landing.x)<Math.abs(b.raid.landings[best].x-landing.x)?i:best,0);
      const x=Math.round(landing.x*100),shore=raidShoreFor(b.raid,x/100);
      const {inland,seaward}=raidDeploymentBand(b.raid);
      const front=b.raid.practiceTerrain?.version===2?islandBeachLimits(b.raid,x/100):b.raid.practiceTerrain?.front;
      const y=Math.max(Math.ceil((front?.top??shore-inland)*100),Math.min(Math.floor((front?.bottom??shore+seaward)*100),Math.round(landing.y*100)));
      deploy(b,lane,{x,y});return;
    }
    if(b.replay||b.practiceArt)inspect(b,buildingAt(b,px,py));
  }
  function moveCamera(b,x,y,zoom=1,anchorX=b.w/2,anchorY=b.h/2){
    if(b.final)return;
    const before=b.camera.zoom;
    if(b.practiceFocus){
      // Practice uses the full 64-tile home map compressed to the raid field.
      // Its camera must compensate for that native scale, not resize the island.
      const ceiling=2.55/nativeBattleScale(b.raid);
      const after=Math.max(.72,Math.min(ceiling,before*zoom)),ratio=after/before;
      const frameZoom=b.view.zoom;
      const projectedZoom=frameZoom*after/b.renderedPracticeZoom;
      const [fx,fy]=b.practiceFocus;
      const originX=b.w*.51+b.camera.x,originY=b.h*.47+b.camera.y;
      const limitX=b.w*.5+(384+Math.abs(fx))*projectedZoom;
      const limitY=b.h*.5+(192+Math.abs(fy))*projectedZoom;
      b.camera.x=Math.max(-limitX,Math.min(limitX,b.camera.x+x+(originX-anchorX)*(ratio-1)));
      b.camera.y=Math.max(-limitY,Math.min(limitY,b.camera.y+y+(originY-anchorY)*(ratio-1)));
      b.camera.zoom=after;
      return;
    }
    const after=Math.max(.82,Math.min(2.55,before*zoom)),ratio=after/before;
    b.camera.zoom=after;
    b.camera.x=Math.max(-b.w*.79,Math.min(b.w*.79,b.camera.x+x+(b.view.x-anchorX)*(ratio-1)));
    b.camera.y=Math.max(-b.h*.78,Math.min(b.h*.78,b.camera.y+y+(b.view.y-anchorY)*(ratio-1)));
  }
  function bindSurface(b){
    const surface=b.surface,pointers=new Map();
    let drag=false;
    surface.onpointerdown=event=>{
      if(event.button!==0||b.final)return;
      if(!pointers.size)drag=false;
      pointers.set(event.pointerId,{point:local(b,event),origin:local(b,event)});
      surface.setPointerCapture?.(event.pointerId);
      if(pointers.size>1)drag=true;
    };
    surface.onpointermove=event=>{
      const previous=pointers.get(event.pointerId),point=local(b,event);
      if(!previous){b.landingHover=beachAt(b,...point);b.aimPointer=point;return;}
      b.aimPointer=null;
      if(!drag&&Math.hypot(point[0]-previous.origin[0],point[1]-previous.origin[1])<6)return;
      drag=true;surface.classList.add('panning');
      if(pointers.size===1)moveCamera(b,point[0]-previous.point[0],point[1]-previous.point[1]);
      else if(pointers.size===2){
        const other=[...pointers.entries()].find(([id])=>id!==event.pointerId)[1].point;
        const dist=Math.hypot(previous.point[0]-other[0],previous.point[1]-other[1]);
        if(dist>4)moveCamera(b,(point[0]-previous.point[0])/2,(point[1]-previous.point[1])/2,
          Math.hypot(point[0]-other[0],point[1]-other[1])/dist,(point[0]+other[0])/2,(point[1]+other[1])/2);
      }
      previous.point=point;
    };
    const release=event=>{
      const previous=pointers.get(event.pointerId);
      if(!pointers.delete(event.pointerId))return;
      if(!pointers.size){
        surface.classList.remove('panning');
        if(!drag&&event.type==='pointerup'){
          const point=local(b,event);
          if(Math.hypot(point[0]-previous.origin[0],point[1]-previous.origin[1])<6)aim(b,...point);
        }
      }
    };
    surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=release;
    surface.onpointerleave=()=>{b.landingHover=null;b.aimPointer=null;};
    surface.onwheel=event=>{
      event.preventDefault();moveCamera(b,0,0,Math.exp(-event.deltaY*.0013),...local(b,event));
    };
  }
  function resultPanels(raid,result,practice=false){
    // Keep opponent loot accounting separate; this report shows what the player received.
    const earned={...result.loot};
    for(const [resource,amount] of Object.entries(result.bonusLoot||{}))
      earned[resource]=(earned[resource]||0)+amount;
    const rewards=Object.entries(earned).filter(([,amount])=>amount>0);
    const losses=new Map();
    for(const squad of raid.squads){
      const count=result.losses?.[squad.berth]||0;
      if(count)losses.set(squad.type,(losses.get(squad.type)||0)+count);
    }
    const items=(heading,entries,empty)=>'<section class="battle-result-strip"><h3>'+heading+'</h3>'+
      (entries.length?'<ul>'+entries.join('')+'</ul>':'<p>'+empty+'</p>')+'</section>';
    const loot=rewards.map(([key,amount])=>'<li>'+icon(key,61)+'<strong>'+amount.toLocaleString()+
      '</strong><span class="visually-hidden"> '+text(rewardLabels[key]||key)+'</span></li>');
    if(result.stone){
      const {element,tier}=result.stone;
      loot.push('<li><span class="battle-stone">'+UI.powerStoneIcon(element,tier)+'</span><strong>'+
        text(statueElements[element].name+' '+statueTiers[tier].stone)+'</strong></li>');
    }
    if(result.medals>0)loot.push('<li>'+icon('medal',61)+'<strong>+'+result.medals+'<span class="visually-hidden"> medals</span></strong></li>');
    if(result.xp>0)loot.push('<li>'+icon('star',61)+'<strong>+'+result.xp.toLocaleString()+' XP</strong></li>');
    const casualties=[...losses].map(([type,count])=>'<li>'+UI.troopImage(type,'battle-loss-portrait',true)+
      '<strong>'+count+'</strong><span class="visually-hidden"> '+text(landingTroops[type].name)+'</span></li>');
    const panels=practice?items('Simulated attacker casualties',casualties,'No practice troops lost'):
      items('Rewards',loot,'No rewards earned')+items('Casualties',casualties,'No troops lost');
    return practice?battleSummary(result)+panels:panels;
  }
  function battleSummary(result){
    const stats=result?.summary;
    if(!stats)return '';
    const items=[['HQ health',stats.hqPercent+'%'],['Destroyed',stats.destroyed+' / '+stats.buildings],
      ['Defences left',stats.defenses],['Battle time',Math.floor(stats.seconds/60)+':'+String(stats.seconds%60).padStart(2,'0')]];
    return '<dl class="battle-summary">'+items.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+text(String(value))+'</dd></div>').join('')+'</dl>';
  }
  function report(heading,detail,options={}){
    const {outcome='',content='',button='',route='',onClick,extras=[]}=options;
    const box=$('battleResult');
    box.hidden=false;
    box.innerHTML='<section class="battle-report" tabindex="-1" aria-live="polite" data-outcome="'+text(outcome)+'"><header>'+
      '<span class="battle-result-crest">'+icon(outcome==='victory'?'star':outcome?'shield':'clock',56)+'</span>'+
      '<h2>'+text(heading)+'</h2>'+(detail?'<p>'+text(detail)+'</p>':'')+'</header>'+content+
      (button?'<div class="battle-report-actions"><button type="button" class="ui-button primary" aria-label="'+text(route||button)+'">'+text(button)+'</button>'+'</div>':'')+'</section>';
    const action=box.querySelector('.battle-report-actions .primary');
    if(action)action.onclick=onClick;
    const actions=[...extras],raid=battle?.raid;
    if(raid?.result?.summary&&raid.defenses.length&&outcome===raid.result.reason){
      actions.unshift(['Defences',()=>IslandDefenseReport.open(raid,report,()=>report(heading,detail,options),battle.practiceArt)]);
    }
    for(const [label,handler] of actions){
      const node=document.createElement('button');
      node.type='button';node.className='ui-button';node.textContent=label;node.onclick=handler;
      action.parentElement.insertBefore(node,action);
    }
    (action||box.querySelector('.battle-report')).focus({preventScroll:true});
  }
  const resultHeadings={victory:'Victory',retreat:'Retreated',timeout:'Time ran out',defeat:'Raid repelled'};
  function freezeBattle(b){
    inspect(b,null);
    if(!b.final)render(b,1);
    b.final=true;
    $('battleTray').inert=true;$('battleHint').hidden=true;
    $('battleRetreat').disabled=true;$('battleSpeed').disabled=true;$('battlePause').disabled=true;b.surface.inert=true;
  }
  function leavePractice(b,next){
    if(b!==battle)return;
    SceneTravel.go(()=>{
      if(b!==battle)return;
      exitBattle(false);
      next();
    });
  }
  function practiceActions(b){
    const actions=[['Change squads',()=>leavePractice(b,b.changeCrew)]];
    if(!b.replay)actions.push(['Replay',()=>leavePractice(b,b.watchPractice)]);
    actions.push(['Try again',()=>leavePractice(b,b.tryAgain)]);
    return actions;
  }
  function endReplay(b,failed=false){
    if(b!==battle||b.final)return;
    freezeBattle(b);
    b.paused=true;b.replayUnavailable=failed;
    updateReplayBar(b);
    const reason=b.raid.result?.reason;
    const heading=b.reconstruction?'Island recaptured':b.defending?(b.raid.result?.won?'Home base raided':'Home base defended'):resultHeadings[reason];
    report(failed?'Replay unavailable':heading||'Battle replay',
      failed?'Part of this replay could not be played.':b.reconstruction?
        'Illustrative reconstruction of the recorded island loss, not the original battle.':b.practice?'Practice replay complete.':'Battle replay complete.',
      {outcome:failed?'error':reason,content:failed?'':battleSummary(b.raid.result),
       extras:b.practice?practiceActions(b):[],button:'Return',route:b.backLabel,onClick:()=>close(true)});
  }
  async function settle(b){
    if(b!==battle||b.replay||b.saving)return;
    freezeBattle(b);
    b.saving=true;
    if(!b.practice)report('Raid complete','Saving the result…');
    try{
      const result=await b.finish(b.raid.result,b.orders);
      if(b!==battle)return;
      if(b.onReplay){
        const {id,name,seed,tier,kind,resource,y}=b.site;
        try{
          await b.onReplay({site:{id,name,seed,tier,kind,resource,y},mission:b.sourceMission,orders:structuredClone(b.orders),result});
        }catch(error){console.warn('Could not record battle replay',error);}
        if(b!==battle)return;
      }
      const heading=b.practice==='friend'?(result.won?'Friendly victory':result.reason==='retreat'?'Practice ended':'Your friend held'):
        b.practice?(result.won?'Your base was breached':'Your base held'):resultHeadings[result.reason];
      const detail=b.practice?'Free practice. No resources, troops, XP or medals changed.':
        b.site.kind==='rival'?'':result.captured?(result.outpostUpgrade?'Resource base captured. Visit it to choose a free defence upgrade.':'Resource base captured. Its defences are already at maximum level.'):
        result.liberated?'The island is free. Its camp now earns gold.':
        b.site.kind==='resource'?(result.won?'The enemy Outpost fell.':'The enemy Outpost is still standing.'):
        result.won?'The enemy Headquarters fell.':'The enemy Headquarters is still standing.';
      report(heading,detail,{outcome:result.reason,content:resultPanels(b.raid,result,b.practice),
        extras:b.practice?practiceActions(b):[],button:result.outpostUpgrade?'Visit base':'Return',route:result.outpostUpgrade?'Visit base':b.backLabel,onClick:()=>close(true)});
      if(result.won)GameAudio.play('complete');
    }catch(error){
      if(b!==battle)return;
      const redo=[401,403,404,409,412,422,429].includes(error.status);
      report('Raid result unavailable',error.message,{outcome:'error',
        button:redo?'Return':'Retry saving',route:redo?b.backLabel:'',onClick:()=>redo?close(true):settle(b)});
    }finally{b.saving=false;}
  }
  function close(returnToSource=false){
    if(!battle)return;
    if(returnToSource)SceneTravel.go(()=>exitBattle(true));
    else exitBattle(false);
  }
  function exitBattle(returnToSource){
    const b=battle;battle=null;cancelAnimationFrame(b.frame);clearTimeout(b.launchTimer);
    b.craftSprites.clear();
    $('battlefield').hidden=true;$('archipelago').inert=false;$('resources').inert=false;
    $('hudRoot').inert=ArchipelagoView.opened()||UI.isModalOpen();
    canvas.inert=ArchipelagoView.opened();
    resumeRendering();
    if(returnToSource)void Promise.resolve(b.back()).catch(error=>toast(error.message));
  }
  function open(site,mission,options){
    if(opened()||!mission.buildings.some(s=>s.type==='hq'))return;
    SceneTravel.go(()=>showBattle(site,mission,options));
  }
  function replay(site,mission,orders,{back=()=>{},backLabel='Back to Activity Log',defending=false,reconstruction=false}={}){
    if(opened()||!villageRunning||villagePaused||villageLoading)return false;
    const recording=activityReplay({site,mission,orders});
    if(!recording)return false;
    const recordedOrders=structuredClone(recording.orders),source=structuredClone(recording.mission);
    const show=()=>showBattle(recording.site,source,{cost:0,back,backLabel,recordedOrders,defending,reconstruction,
      practiceArt:source.practiceTerrain?.version===2?IslandBattles.replayArt(source):null});
    SceneTravel.go(show);
    return true;
  }
  function bindIslandArt(b){
    if(!b.practiceArt)return;
    const {practiceArt,raid}=b,unit=raid.practiceTerrain.scale,front=raid.practiceTerrain.front,hq=raid.headquarters;
    if(!b.practiceFocus&&front&&hq){
      const points=[[hq.cx,hq.cy],[front.left,front.top],[front.right,front.top],
        [front.left,front.bottom],[front.right,front.bottom]].map(([x,y])=>project(x,y));
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
      const left=Math.min(...xs)-12,right=Math.max(...xs)+12,top=Math.min(...ys)-22,bottom=Math.max(...ys)+6;
      b.practiceFocus=[(left+right)/2,(top+bottom)/2];
      b.islandFrame={w:right-left,h:bottom-top};
    }
    // An older recording may still contain a decoration in its combat plots.
    // Keep its recorded rules and draw it once instead of creating a second copy.
    const legacyDecorations=new Map();
    for(const plot of raid.buildings){
      const key=Math.round(plot.x/unit)+','+Math.round(plot.y/unit);
      plot.nativeArt=practiceArt.byPosition.get(key);
      if(isRaidDecoration(plot.type))legacyDecorations.set(key,plot);
    }
    practiceArt.scenery=practiceArt.scenery.filter(actor=>{
      const plot=actor.battleDecoration&&legacyDecorations.get(actor.x+','+actor.y);
      if(!plot)return true;
      plot.nativeArt=actor;return false;
    });
    for(const actor of practiceArt.scenery){
      actor.practiceScenery=true;actor.cx=(actor.x+.5)*unit;actor.cy=(actor.y+.5)*unit;
    }
  }
  function showBattle(site,mission,settings){
    const {cost,rewards,start,finish,back,backLabel='Back to chart',onReplay,recordedOrders,practice=false,
      practiceArt=null,loaned=false,changeCrew,defending=false,reconstruction=false}=settings;
    for(const squad of mission.squads){
      landingTroopSheet(squad.type);
      if(actionContact[squad.type]!==undefined)landingTroopSheet(squad.type,'actions');
    }
    UI.closeModal();clearSelection();
    const surface=$('battleCanvas');
    const replay=!!recordedOrders;
    $('battleBuildingLabel').hidden=true;
    const {progress,checkpoint}=settings;
    const resumed=progress&&raidAtTick(mission,progress.orders,progress.tick);
    const b=battle={site,raid:resumed||createRaidState(mission),orders:resumed?progress.orders:[],checkpoint,
      mineBursts:[],supportBursts:[],surface,ctx:surface.getContext('2d'),
      destruction:new Map(),destructionClock:0,postResultTime:0,
      practice,practiceArt,replay,recordedOrders,recordedIndex:0,started:replay||!!resumed,paused:false,onReplay,sourceMission:onReplay?structuredClone(mission):undefined,
      camera:{x:0,y:0,zoom:1},craftSprites:new Map(),
      background:document.createElement('canvas'),cost,start,finish,back,backLabel,last:performance.now(),drawn:0,elapsed:0,motionTime:0,speed:normalSpeed,
      changeCrew,defending,reconstruction,hasRewards:!!rewards&&(site.kind==='rival'||Object.values(rewards).some(amount=>amount>0))};
    if(practice){
      b.tryAgain=()=>showBattle(site,mission,{...settings,recordedOrders:null});
      b.watchPractice=()=>showBattle(site,mission,{...settings,recordedOrders:structuredClone(b.orders)});
    }
    bindIslandArt(b);
    $('battlefield').hidden=false;$('hudRoot').inert=true;$('archipelago').inert=true;$('resources').inert=true;canvas.inert=true;
    $('battleTitle').textContent=site.name;
    $('battleObjective').textContent=replay?(reconstruction?'Reconstruction (simulated)':practice?'Practice replay':defending?'Defence replay':'Battle replay'):
      practice==='friend'?'Friendly battle · Free':practice?(loaned?'Free practice · Loaned infantry':'Free practice · Your defences'):
      site.kind==='rival'?'Map raid · Destroy the HQ':site.kind==='resource'?'Destroy the Outpost':'Destroy the Headquarters';
    const siteBadge=$('battleSiteLevel'),level=site.tier??b.raid.headquarters.l;
    siteBadge.classList.toggle('has-player-avatar',site.kind==='rival');
    if(site.kind==='rival'){
      siteBadge.innerHTML=FriendNetworkUI.avatar(site.avatar||site.avatarPreset?site:{avatarPreset:'rook'})+
        '<span class="battle-avatar-level">'+text(String(site.playerLevel??level))+'</span>';
      siteBadge.title='Player level '+(site.playerLevel??level);
    }else{
      siteBadge.textContent=level;
      siteBadge.title='Enemy level';
    }
    $('battleFee').hidden=replay||practice;
    $('battleFee').innerHTML=icon('gold',19)+'<span>'+cost.toLocaleString()+'</span>';
    $('battleFee').setAttribute('aria-label',cost.toLocaleString()+' gold to launch');
    $('battleRewards').hidden=replay||practice;
    $('battleRewards').innerHTML=b.hasRewards?UI.victoryPreview(rewards,site.kind==='rival'?Math.ceil(site.tier*1.42):site.tier,site.kind==='rival'):'';
    $('battleClockLabel').textContent='Time left';
    updateClock(raidTickLimit-b.raid.tick);
    if(!b.replay&&!b.started){
      b.launchDeadline=performance.now()+launchWindowMs;
      b.launchTimer=setTimeout(()=>{if(b===battle)updateDeploymentClock(b);},launchWindowMs);
      updateDeploymentClock(b);
    }
    $('battleResult').hidden=true;$('battleTray').hidden=replay;$('battleTray').inert=replay;$('battleHint').hidden=replay;surface.inert=false;
    const retreat=$('battleRetreat');retreat.disabled=false;
    $('battleRetreatLabel').textContent='Back';
    retreat.classList.remove('danger');
    retreat.onclick=()=>{if(b.replay||!b.started)close(true);else order(b,{kind:'retreat'});};
    const pause=$('battlePause');
    pause.disabled=false;pause.hidden=true;pause.textContent='Pause';pause.setAttribute('aria-pressed','false');
    pause.onclick=()=>{
      if(b!==battle||b.final||b.raid.result||!b.replay&&!b.practice)return;
      b.paused=!b.paused;b.last=performance.now();
      pause.textContent=b.paused?'Resume':'Pause';
      pause.setAttribute('aria-pressed',String(b.paused));
      if(!b.replay){
        $('battleTray').inert=b.paused;
        if(b.paused)hint('Paused. Tap a building to check its health and range.');
        else updateControls(b);
      }
    };
    const speed=$('battleSpeed');
    function showSpeed(){
      const fast=b.speed>normalSpeed;
      $('battleSpeedLabel').textContent=b.speed+'×';
      speed.classList.toggle('primary',fast);
      speed.setAttribute('aria-pressed',String(fast));
      speed.setAttribute('aria-label',(replay?'Replay':'Raid')+' speed '+b.speed+'×. Switch to '+nextSpeed(b.speed)+'×.');
    }
    speed.disabled=false;speed.hidden=true;
    speed.onclick=()=>{
      if(!b.started||b.final||villagePaused||villageLoading)return;
      b.speed=nextSpeed(b.speed);
      showSpeed();
    };
    showSpeed();
    installReplayBar(b,mission);
    const options=b.raid.landings.map(({name},index)=>
      '<button type="button" class="ui-button" data-lane="'+index+'">'+text(name)+'</button>');
    $('battleLanes').innerHTML=options.join('');
    for(const button of $('battleLanes').querySelectorAll('[data-lane]'))button.onclick=()=>
      deploy(b,Number(button.dataset.lane));
    bindSurface(b);
    $('battlefield').onkeydown=event=>{
      if(villagePaused||villageLoading)return;
      if(opened()&&event.key==='Escape'&&b.ability&&!b.launchQueue){
        event.preventDefault();b.ability=null;updateControls(b);return;
      }
      if(event.key==='Escape'&&(b.replay||!b.started&&!b.launchQueue)){event.preventDefault();close(true);return;}
      if(b.replay&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!event.target?.matches?.('input,select,textarea,[contenteditable]')){
        const key=event.key.toLowerCase();
        const control=key==='j'?'battleReplayBack':key==='l'?'battleReplayForward':key==='k'||key===' '&&event.target===surface?'battleReplayPlay':null;
        if(control){event.preventDefault();$(control).click();return;}
      }
      if(event.target===surface){
        if(event.key==='Enter'&&b.ability){event.preventDefault();aim(b,b.w/2,b.h/2);return;}
        const step={ArrowUp:[0,48],ArrowDown:[0,-48],ArrowLeft:[48,0],ArrowRight:[-48,0],
          '+':[0,0,1.2],'=':[0,0,1.2],'-':[0,0,1/1.2]}[event.key];
        if(step){event.preventDefault();moveCamera(b,...step);return;}
      }
      if(event.key!=='Tab')return;
      const focusable=[...$('battlefield').querySelectorAll('button:not([disabled]),select:not([disabled]),input:not([disabled]),[tabindex="0"]')]
        .filter(node=>node.getClientRects().length&&(!b.final||$('battleResult').contains(node)||b.replay&&$('battleReplayBar').contains(node)));
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    };
    updateControls(b);
    render(b,1);
    if(resumed&&!resumed.result)hint('Raid resumed. Your launch fee was already paid.',true);
    if(replay){if(b.replayUnavailable)endReplay(b,true);else playRecordedOrders(b);}
    b.frame=requestAnimationFrame(now=>animate(b,now));
    if(!b.final)(replay?$('battleReplayPlay'):$('battleCraft').querySelector('button:not([disabled])')||surface).focus({preventScroll:true});
  }
  // A running combat clock is activity, not a background tab or replay.
  const playingLive=()=>!!(battle?.started&&!battle.replay&&!battle.paused&&!battle.final&&!battle.raid.result&&!villageLoading&&!villagePaused);
  return {open,replay,close,opened,playingLive,finished:()=>!!battle?.final};
})();
