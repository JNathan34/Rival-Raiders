const BattleView=(()=>{
  let battle;
  const opened=()=>!!battle;
  const text=value=>UI.escape(value);
  const project=raidProject;
  // Impact frames from the troop pack's action cues, including the Brute's ground strike.
  const actionContact={infantry:5,gunner:3,nyx:6,rocketeer:6,medic:4,valka:7,grenadier:6};
  const craftScale=.77;
  const troopScales={gunner:.47,valka:.46,tank:.59};
  const troopScale=type=>troopScales[type]??.43;
  const unitProgress=value=>Math.min(1,Math.max(0,value));
  const mix=(a,b,t)=>a+(b-a)*t;
  const rewardLabels={gold:'Gold',wood:'Wood',stone:'Stone',iron:'Iron',wheat:'Wheat',gems:'Crystals'};
  const countdown=ticks=>{
    const seconds=Math.ceil(ticks*raidTickSeconds);
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  };
  function selectedCraft(b){
    return b.raid.squads.find(s=>s.berth===b.berth&&!s.deployed&&raidDeploymentEnergy(b.raid,s)<=b.raid.energy);
  }
  function hint(message){
    const node=$('battleHint');
    if(node.textContent!==message)node.textContent=message;
  }
  function updateSupport(b){
    const {raid}=b,bar=$('battleSupport'),tools=$('battleAbilities');
    bar.hidden=!raid.gunboat;
    $('battleLanes').hidden=!!b.ability||b.readyCraft===0;
    b.surface.classList.toggle('aiming',!!b.ability);
    if(bar.hidden)return;
    $('battleCraft').querySelectorAll('[data-berth]').forEach(button=>{
      button.setAttribute('aria-pressed',String(!b.ability&&b.berth===Number(button.dataset.berth)));
    });
    const names=Object.keys(gunboatAbilities).filter(name=>Number.isFinite(raidAbilityCost(raid,name)));
    const signature=names.map(name=>[name,raid.gunboat.abilityLevels?.[name]??1]).join(',');
    if(b.supportSignature!==signature){
      b.supportSignature=signature;
      tools.innerHTML=names.map(name=>{
        const level=raid.gunboat.abilityLevels?.[name]??1;
        return '<button type="button" class="battle-slot" data-ability="'+name+'">'+UI.gunboatAbilityIcon(name)+
          '<span class="ability-level" aria-hidden="true">L'+level+'</span><span class="ability-price"></span></button>';
      }).join('');
      tools.querySelectorAll('button').forEach(button=>button.onclick=()=>{
        const name=button.dataset.ability;
        b.ability=b.ability===name?null:name;
        b.inspected=null;
        b.aimPoint=null;
        updateInspection(b);
        updateSupport(b);
        hint(b.ability?'Choose a target for '+gunboatAbilities[name].name+'.':
          b.readyCraft?'Choose a landing spot on the beach.':'Choose a gunboat ability.');
      });
    }
    const energy=String(raid.energy),node=$('battleEnergy');
    if(node.textContent!==energy)node.textContent=energy;
    for(const button of tools.querySelectorAll('button')){
      const name=button.dataset.ability,cost=raidAbilityCost(raid,name),price=button.querySelector('.ability-price');
      if(price.textContent!==String(cost))price.textContent=cost;
      button.disabled=b.launching||cost>raid.energy||b.final===true;
      button.setAttribute('aria-pressed',String(name===b.ability));
      const label=gunboatAbilities[name].name+' · Level '+(raid.gunboat.abilityLevels?.[name]??1)+' · '+cost+' energy';
      button.title=label;
      button.setAttribute('aria-label',label);
    }
  }
  function updateControls(b){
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
      b.ability=null;b.berth=Number(button.dataset.berth);updateControls(b);
      $('battleCraft').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    });
    $('battleLanes').querySelectorAll('button').forEach(button=>{button.disabled=!undeployed.length;});
    $('battleRetreatLabel').textContent=b.started?'Retreat':'Back';
    $('battleSpeed').hidden=!b.started;
    $('battleFee').hidden=!!b.started||!b.cost;
    $('battleRewards').hidden=!!b.started||!b.hasRewards;
    updateSupport(b);
    updateCraftStatus(b);
    hint(undeployed.length?'Choose a landing spot inside the shoreline zone.':
      raid.gunboat?'Choose a gunboat ability or inspect a building.':'Tap a building to inspect it.');
  }
  function updateCraftStatus(b){
    for(const squad of b.raid.squads){
      if(!squad.deployed)continue;
      const button=$('battleCraft').querySelector('[data-berth="'+squad.berth+'"]');
      if(!button)continue;
      const aboard=squad.count-(squad.released??0);
      const alive=aboard+b.raid.troops.filter(t=>t.berth===squad.berth&&t.health>0).length;
      const status=squad.landed?(alive?'Ashore':'Lost'):'Landing';
      const caption=button.querySelector('.battle-slot-name'),count=button.querySelector('.battle-slot-count');
      if(count.textContent!==String(alive)||caption.textContent!==status){
        count.textContent=alive;caption.textContent=status;
        button.setAttribute('aria-label',landingTroops[squad.type].name+' · '+status+' · '+alive+' remaining');
      }
    }
  }
  function updateInspection(b){
    const target=b.raid.buildings[b.inspected];
    const panel=$('battleInspect');
    panel.hidden=!target||target.health<=0;
    if(panel.hidden)return;
    const supplies=target.type==='raidSupplies';
    const name=supplies?'Supplies':types[target.type].name,level=supplies?'+'+raidBuildingEnergy+' Energy':'Level '+target.l;
    const health=Math.ceil(100*target.health/target.maxHealth);
    const damage=target.defense?raidDefenseDps(target):null;
    const range=raidDefenseRange(target),minimum=raidDefenseMinimum(target);
    const rangeLabel=target.defenseReach||(minimum?minimum+'–':'')+range+' tiles';
    const stats=target.mine?Math.round(target.mine).toLocaleString()+' blast damage · Trigger '+range+' tiles · Blast '+
      raidMineBlastRadius(target)+' tiles'+(target.mineStun?' · '+target.mineStun+' s stun':''):
      'Health '+Math.ceil(target.health).toLocaleString()+(damage?' · '+damage.toLocaleString()+' damage/s':'')+
      (range?' · Range '+rangeLabel:'');
    if($('battleInspectName').textContent!==name)$('battleInspectName').textContent=name;
    if($('battleInspectLevel').textContent!==level)$('battleInspectLevel').textContent=level;
    const meter=$('battleInspectHealth');
    meter.hidden=!!target.mine;
    if(meter.value!==health)meter.value=health;
    if($('battleInspectStats').textContent!==stats)$('battleInspectStats').textContent=stats;
  }
  function positionInspection(b){
    const target=b.raid.buildings[b.inspected],panel=$('battleInspect');
    if(panel.hidden||!target?.sprite)return;
    const [x]=project(target.cx,target.cy),[,y]=project(target.x,target.y);
    const px=Math.round(b.view.x+x*b.view.zoom),py=Math.round(b.view.y+(y+target.sprite.y*target.mag)*b.view.zoom-6);
    const key=px+':'+py;
    if(key===b.inspectPosition)return;
    b.inspectPosition=key;
    panel.style.setProperty('--inspect-x',px+'px');
    panel.style.setProperty('--inspect-y',py+'px');
  }
  function updateClock(ticks){
    const label=countdown(ticks);
    if($('battleTime').textContent!==label)$('battleTime').textContent=label;
    $('battleClock').toggleAttribute('data-urgent',ticks*raidTickSeconds<=25);
  }
  function deploy(b,lane,point){
    b.ability=null;
    void sendOrder(b,{kind:'deploy',lane,berth:b.berth,...point});
  }
  async function sendOrder(b,command){
    if(b!==battle||b.launching||b.final||villagePaused||villageLoading)return;
    if(b.started){order(b,command);return;}
    if(command.kind==='deploy'&&!selectedCraft(b))return;
    b.launching=true;
    updateSupport(b);
    $('battleRetreat').disabled=true;
    const controls=$('battlefield').querySelectorAll('[data-berth],[data-lane]');
    controls.forEach(button=>{button.disabled=true;});
    b.craftSignature=null;
    hint('Launching raid…');
    let failure;
    try{
      const mission=await b.start();
      if(b!==battle)return;
      if(mission)b.raid=createRaidState(mission);
      if(!selectedCraft(b))b.berth=b.raid.squads[0]?.berth;
      if(command.kind==='deploy')command.berth=b.berth;
      if(!order(b,command))failure='Choose another raid action.';
    }catch(error){
      failure=error.message;
    }finally{
      if(b===battle){
        b.launching=false;$('battleRetreat').disabled=false;
        if(!b.started){b.craftSignature=null;updateControls(b);}
        updateSupport(b);
        if(failure)hint(failure);
      }
    }
  }
  function order(b,values){
    if(b!==battle||b.final||villagePaused||villageLoading)return false;
    const next={tick:b.raid.tick,...values};
    if(!issueRaidOrder(b.raid,next)){
      if(b.raid.orderCount>=raidOrderLimit-1)hint('Order limit reached. Your troops will keep fighting.');
      return false;
    }
    b.orders.push(next);
    if(!b.started){b.started=true;b.last=performance.now();}
    if(values.kind==='deploy'){
      updateControls(b);
      (b.berth?$('battleCraft').querySelector('[aria-pressed=true]'):b.surface)?.focus({preventScroll:true});
      const unit=landingTroops[b.raid.squads.find(s=>s.berth===values.berth).type];
      hint(unit.name+' heading for the landing flag.');
      GameAudio.play('place');
    }else if(values.kind==='support'){
      b.ability=null;
      updateControls(b);
      hint(gunboatAbilities[values.ability].name+' on its way.');
      GameAudio.play('raidShot');
    }
    if(b.raid.result)void settle(b);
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
    const view={x:w*.51+b.camera.x,y:h*((wideFleet?.40:.43)-.035*compact)+b.camera.y,
      zoom:Math.min(w/fleetWidth,h/fleetHeight)*1.07*b.camera.zoom};
    b.view=view;
    const brush=background.getContext('2d');
    brush.setTransform(dpr,0,0,dpr,0,0);
    ArchipelagoArt.drawWater(brush,w,h,view,true,0);
    ArchipelagoArt.drawRaidTerrain(brush,b.site,view);
  }
  function paintLandingZone(ctx,b){
    const {left,right,inland,seaward}=raidLandingBand,steps=24;
    ctx.beginPath();
    for(let i=0;i<=steps;i++){
      const x=left+(right-left)*i/steps,y=raidBeachEdge(x,b.raid.shoreSeed)-inland;
      ctx[i?'lineTo':'moveTo'](...project(x,y));
    }
    for(let i=steps;i>=0;i--){
      const x=left+(right-left)*i/steps,y=raidBeachEdge(x,b.raid.shoreSeed)+seaward;
      ctx.lineTo(...project(x,y));
    }
    ctx.closePath();
    ctx.fillStyle='#f8fff631';ctx.strokeStyle='#f6fff7d9';
    ctx.lineJoin='round';ctx.lineWidth=2.2;ctx.fill();ctx.stroke();
    if(b.landingHover){
      const [x,y]=project(b.landingHover.x,b.landingHover.y);
      ctx.strokeStyle='#ecfff4';ctx.beginPath();ctx.ellipse(x,y,10,5,0,0,Math.PI*2);ctx.stroke();
    }
  }
  function paintLandingFlag(ctx,squad,landing,clock,time){
    const [x,y]=project(landing.x,landing.flagY??landing.y);
    const age=Math.max(0,clock-squad.deployedAt)*raidTickSeconds;
    if(age<.65){
      ctx.save();
      ctx.globalAlpha=1-age/.65;ctx.strokeStyle='#fff5b6';ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(x,y,6+age*28,3+age*14,0,0,Math.PI*2);ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(.76,.76);
    ArchipelagoArt.drawRaidFlag(ctx,0,0,'#42e1da',time,squad.berth);
    ctx.restore();
  }
  function paintAim(b){
    if(!b.ability||b.launching||b.final)return;
    const point=b.aimPoint||(document.activeElement===b.surface&&[b.w/2,b.h/2]);
    if(!point)return;
    const [x,y]=point,{ctx,surface}=b;
    const [gx,gy]=battleGrid(b,x,y);
    if(!raidAbilityTarget(b.raid,Math.round(gx*10),Math.round(gy*10)))return;
    ctx.save();
    ctx.setTransform(surface.width/b.w,0,0,surface.height/b.h,0,0);
    ctx.translate(x,y);
    const radius=raidSupportRadius(b.raid,b.ability)*b.view.zoom*Math.SQRT2*32;
    if(radius>0){
      ctx.fillStyle='#ffe7a62d';ctx.strokeStyle='#ffdf99b6';ctx.lineWidth=1.5;
      ctx.beginPath();ctx.ellipse(0,0,radius,radius/2,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
    ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);
    for(const direction of [-1,1]){
      ctx.moveTo(8*direction,0);ctx.lineTo(18*direction,0);
      ctx.moveTo(0,8*direction);ctx.lineTo(0,18*direction);
    }
    ctx.lineWidth=4;ctx.strokeStyle='#162c42b8';ctx.stroke();
    ctx.lineWidth=1.7;ctx.strokeStyle='#ffde8f';ctx.stroke();
    ctx.restore();
  }
  function paintSurf(ctx,b){
    const phase=ambientMotion&&!reducedMotion.matches?b.drawn*.00175:0;
    for(let band=0;band<2;band++){
      const swell=Math.sin(phase+band*1.5),offset=.14+band*.42+swell*.16;
      ctx.strokeStyle=band?'#aef1d44a':'#dcfff58a';ctx.lineWidth=band?1.4:2.2;
      ctx.beginPath();
      for(let i=0;i<=54;i++){
        const x=-.62+i*.243,y=raidBeachEdge(x,b.site.seed)+offset+.06*Math.sin(i*.31+phase);
        ctx[i?'lineTo':'moveTo'](...project(x,y));
      }
      ctx.stroke();
    }
  }
  function healthBar(ctx,x,y,ratio,width){
    ctx.fillStyle='#172437';ctx.fillRect(x-width/2-1,y-1,width+2,6);
    ctx.fillStyle=ratio>.45?'#82e36f':'#ffaf54';ctx.fillRect(x-width/2,y,width*Math.max(0,ratio),4);
  }
  function paintBuilding(ctx,b,building,now){
    const [x,y]=project(building.x,building.y);
    const [px,py]=project(building.cx,building.cy);
    if(building.health<=0){
      if(building.mine)return;
      ctx.fillStyle='#503e346c';ctx.beginPath();ctx.ellipse(px,py,19*building.mag,10*building.mag,0,0,Math.PI*2);ctx.fill();
      const supplies=building.type==='raidSupplies';
      if(supplies){
        const debris=modelSprite('raidSupplies',4,'full',3);
        ctx.drawImage(debris.cv,x+debris.x,y+debris.y,debris.w,debris.h);
      }else{
        ctx.fillStyle='#b8a28b';ctx.fillRect(px-5,py-4,5,5);ctx.fillRect(px+3,py+1,4,4);
      }
      const age=(b.raid.tick-building.destroyedAt+b.alpha)*raidTickSeconds;
      if(age<2.3){
        for(let i=0;i<5;i++){
          const swell=(7+4*i/5+age*6)*building.mag;
          ctx.globalAlpha=Math.max(0,(1-(age+i*.19)/2.3)*.62);
          ctx.fillStyle=i%2?'#8b8070':'#b9a58a';
          ctx.beginPath();ctx.ellipse(px+((i%3)-1)*(4+age*5),py-(i*4+age*25)*building.mag,swell,swell*.72,0,0,Math.PI*2);ctx.fill();
        }
        ctx.globalAlpha=1;
      }
      if(supplies&&b.raid.gunboat&&age<1.25){
        ctx.save();ctx.globalAlpha=Math.min(1,(1.25-age)*3);ctx.textAlign='center';
        ctx.font='1000 13px Nunito, sans-serif';ctx.fillStyle='#ffe393';ctx.strokeStyle='#203e49';ctx.lineWidth=3;
        const label='+'+raidBuildingEnergy+' energy',rise=reducedMotion.matches?0:age*19;
        ctx.strokeText(label,px,py-24-rise);ctx.fillText(label,px,py-24-rise);ctx.restore();
      }
      return;
    }
    const recoil=building.defense&&building.firedAt===b.raid.tick?1-b.alpha:0;
    const scale=building.mag;
    paintGround(ctx,building);
    const heading=building.type==='tower'&&!building.tracking&&!recoil?undefined:building.facing;
    const m=building.sprite=ArchipelagoArt.drawRaidBuilding(ctx,building,true,now,heading,recoil);
    if(building.type==='hq'){
      const [fx,fy]=project(building.x+2.6*scale,building.y+2.55*scale);
      ArchipelagoArt.drawRaidFlag(ctx,fx,fy,'#e37654',now);
    }
    if(building.mine&&building.detonatesAt!==undefined){
      ctx.save();ctx.globalAlpha=.65+.35*Math.cos((b.raid.tick+b.alpha)*Math.PI*1.6);
      ctx.fillStyle=building.mineStun?'#a6efff':'#ff9b45';
      ctx.beginPath();ctx.arc(px,py-4*scale,3.2*scale,0,Math.PI*2);ctx.fill();ctx.restore();
    }else if(!building.mine&&(building.id===b.inspected||building.type==='hq'||building.health<building.maxHealth)){
      healthBar(ctx,px,y+m.y*scale-9,building.health/building.maxHealth,Math.max(15,42*scale));
    }
  }
  function paintGround(ctx,building){
    if(building.mine||building.type==='raidSupplies')return;
    const size=building.size;
    const {x,y}=building;
    poly(ctx,[project(x+.07*size,y+.07*size),project(x+.93*size,y+.07*size),
      project(x+.93*size,y+.93*size),project(x+.07*size,y+.93*size)],'#4d723b55');
  }
  function paintMineBurst(ctx,effect,progress){
    const [x,y]=project(effect.x,effect.y),shock=effect.weapon==='empmine';
    const distance=effect.radius*Math.SQRT2*32;
    const radius=Math.max(1,distance*(1-(1-progress)**2));
    const glow=shock?'#88eaff':'#ffc46d',bright=shock?'#e8fbff':'#fff0b2';
    ctx.save();
    ctx.globalAlpha=(1-progress)*.85;
    ctx.fillStyle=glow+'33';ctx.strokeStyle=glow;ctx.lineWidth=3-progress*1.8;
    ctx.beginPath();ctx.ellipse(x,y,radius,radius*.5,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    if(progress<.48){
      ctx.globalAlpha=1-progress/.48;
      ctx.fillStyle=bright;ctx.beginPath();ctx.ellipse(x,y-5,9+progress*14,6+progress*7,0,0,Math.PI*2);ctx.fill();
    }
    for(let i=0;i<10;i++){
      const angle=i*2.4,travel=radius*(.42+i%4*.12);
      const dx=Math.cos(angle)*travel,dy=Math.sin(angle)*travel*.5;
      const lift=Math.sin(progress*Math.PI)*(11+i%3*7);
      ctx.globalAlpha=Math.max(0,1-progress*(1.1+i%3*.15));
      ctx.fillStyle=i%3?glow:shock?bright:'#9b6c43';
      ctx.beginPath();ctx.arc(x+dx,y+dy-lift,Math.max(.8,2.6-progress*2),0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function paintTroop(ctx,t,alpha,tick,now){
    const x=mix(t.fromX??t.cx,t.cx,alpha);
    const y=mix(t.fromY??t.cy,t.cy,alpha);
    const [px,py]=project(x,y);
    if(t.critter){
      const step=t.walking&&!reducedMotion.matches?Math.sin((tick+alpha)*2.8)*1.1:0;
      ctx.fillStyle='#243649';ctx.beginPath();ctx.ellipse(px,py,6,3,0,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#da813f';ctx.lineWidth=2.5;
      for(const side of [-1,1]){
        ctx.beginPath();ctx.moveTo(px+side*3,py-4+step);ctx.lineTo(px+side*7,py-1-step);ctx.stroke();
      }
      ctx.fillStyle='#475d69';ctx.beginPath();ctx.ellipse(px,py-5+step,5.5,3.9,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#a7fdff';ctx.fillRect(px-3.3,py-4.7+step,2.2,1.8);ctx.fillRect(px+.9,py-4.7+step,2.2,1.8);
      return;
    }
    const motion=ambientMotion&&!reducedMotion.matches;
    const walkFrame=t.walking&&motion?Math.floor((tick+alpha)*raidTickSeconds*10):-1;
    const sinceAction=tick+alpha-t.actionAt;
    const contact=actionContact[t.type];
    const actionFrame=motion&&!t.walking&&!t.stunned&&contact!==undefined&&sinceAction>=0&&sinceAction<t.actionPeriod
      ?(contact+Math.floor(sinceAction*12/t.actionPeriod))%12:-1;
    const sprite=landingTroopFrame(t.type,actionFrame<0?t.heading:t.actionHeading,walkFrame,actionFrame);
    const size=troopScale(t.type);
    const bob=now&&!t.walking&&actionFrame<0?Math.sin(now*.0043+t.berth+t.cx)*.52:0;
    paintVillager(ctx,sprite,px,py+bob,size);
    if(t.stunned){
      ctx.strokeStyle='#9af0fb';ctx.lineWidth=1.4;
      ctx.beginPath();ctx.ellipse(px,py,9,4,0,0,Math.PI*2);ctx.stroke();
    }
    if(t.health<t.maxHealth)healthBar(ctx,px,py+(sprite.headY??sprite.y)*size-5,t.health/t.maxHealth,11);
  }
  function paintCraftWash(ctx,advance,depart,touchdown){
    ctx.save();
    ctx.rotate(-.46);
    ctx.strokeStyle='#dbfff1';
    if(advance>0&&advance<1||depart>0&&depart<1){
      const travel=advance<1?advance:depart;
      ctx.globalAlpha=.25+.35*Math.sin(travel*Math.PI);
      ctx.lineWidth=1.7;
      for(const side of [-1,1]){
        ctx.beginPath();ctx.moveTo(-27,side*8);
        ctx.quadraticCurveTo(-58,side*11,-84,side*4);
        ctx.stroke();
      }
    }
    if(touchdown>=-.25&&touchdown<3.8){
      const wash=unitProgress((touchdown+.25)/4.05);
      const ring=1-(1-wash)**2;
      ctx.globalAlpha=(1-wash)*.72;
      ctx.lineWidth=1.9-wash;
      ctx.beginPath();ctx.ellipse(3,0,9+ring*18,3+ring*6,0,Math.PI*.63,Math.PI*1.37);ctx.stroke();
      for(let i=0;i<7;i++){
        const spread=(i-3)*(2+ring*2);
        const out=(6+i%3*3)*ring;
        const height=Math.sin(Math.PI*wash)*(4+i%3*1.5);
        ctx.beginPath();ctx.ellipse(5+out,spread-height,2.1-wash,1-wash*.5,0,0,Math.PI*2);
        ctx.fillStyle='#ebfff7';ctx.fill();
      }
    }
    ctx.restore();
  }
  function paintCraftCrew(ctx,raid,squad,tier,landing,tick,now,staged){
    const deckLift=landingCraftDeckHeight(tier)*40*craftScale;
    const laneY=landing?raidBeachEdge(landing.x,raid.shoreSeed)+.26:0;
    const size=troopScale(squad.type);
    const seats=craftSquadSprites(squad,tier).filter(seat=>seat.index>=(squad.released??0)).map(seat=>{
      let dx=-seat.across*craftScale,dy=seat.along*craftScale,lift=deckLift,frame=-1;
      if(staged&&now&&landing&&squad.deployed){
        const exit=raidRampExit(squad,landing,raid.shoreSeed,seat.index);
        // The troop's first interpolated ground frame is one tick before its first simulation step.
        const left=exit.tick-1-tick,bowY=.16*craftScale,rampTicks=1.65;
        const exitX=exit.cx-landing.x;
        if(left<=rampTicks){
          const progress=unitProgress(1-left/rampTicks);
          dx=exitX;dy=mix(bowY,exit.cy-laneY,progress);lift=deckLift*(1-progress);
          frame=Math.floor(tick*raidTickSeconds*12+seat.index*2);
        }else{
          const walkTicks=1.25+seat.along*1.65;
          const progress=unitProgress(1-(left-rampTicks)/walkTicks);
          dx=mix(dx,exitX,smoothStep(progress));dy=mix(dy,bowY,progress);
          if(progress>0)frame=Math.floor(tick*raidTickSeconds*12+seat.index*2);
        }
      }
      const [x,y]=projectModel([dx,dy,0]);
      return {x,y,lift,frame};
    }).sort((a,b)=>a.y-b.y);
    for(const seat of seats){
      const sprite=landingTroopFrame(squad.type,-Math.PI/2,seat.frame);
      paintVillager(ctx,sprite,seat.x,seat.y-seat.lift,size,1,false);
    }
  }
  function paintCraft(ctx,b,squad,index,flagship,tick,now){
    const {raid}=b;
    const staged=raid.rulesVersion>=raidLandingVersion;
    const spacing=raid.squads.length===2?5.2:3.45;
    const mooringX=flagship.cx+(index-(raid.squads.length-1)/2)*spacing;
    const mooringY=flagship.cy-4.85;
    const landing=squad.landing??raid.landings[squad.lane];
    const approachTicks=staged?raidApproachTicks-1.5:raidApproachTicks;
    const advance=squad.deployed?unitProgress((tick-squad.deployedAt)/approachTicks):0;
    const landedAt=squad.landed&&staged?raidRampExit(squad,landing,raid.shoreSeed,squad.count-1).tick-1:squad.arrivesAt;
    const dockedFor=squad.landed?tick-landedAt:0;
    const departingAt=8;
    const depart=unitProgress((dockedFor-departingAt)/12);
    const approach=smoothStep(advance)*(1-smoothStep(depart));
    const cx=mooringX+((landing?.x??mooringX)-mooringX)*approach;
    const cy=mooringY+(raidBeachEdge(cx,raid.shoreSeed)+.26-mooringY)*approach;
    const [x,y]=project(cx,cy);
    const tide=now?Math.sin(now*.004+squad.berth)*1.2*(1-approach):0;
    const open=now?smoothStep(unitProgress((advance-.60)/.40))*
      (1-smoothStep(unitProgress((dockedFor-5)/(departingAt-5)))):
      Number(advance===1&&depart===0);
    const rampStep=Math.round((1-open)*landingRampMotionFrames);
    const tier=harbourTier();
    const model=modelSprite('landingCraft',tier,'full',3,{
      rotation:3,ramp:rampStep===0,rampStep:rampStep===landingRampMotionFrames?null:rampStep
    });
    ctx.save();ctx.translate(x,y+tide);
    if(now)paintCraftWash(ctx,advance,depart,squad.deployed?tick-squad.deployedAt-approachTicks:Infinity);
    ctx.drawImage(model.cv,model.x*craftScale,model.y*craftScale,model.w*craftScale,model.h*craftScale);
    if(!squad.landed)paintCraftCrew(ctx,raid,squad,tier,landing,tick,now,staged);
    ctx.restore();
  }
  function render(b,alpha){
    resize(b);
    if(!b.view)return;
    const {ctx,surface,view,raid}=b;
    b.alpha=alpha;
    ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(b.background,0,0);
    ctx.scale(surface.width/b.w,surface.height/b.h);ctx.translate(view.x,view.y);ctx.scale(view.zoom,view.zoom);
    paintSurf(ctx,b);
    const now=islandCharactersMove()?b.drawn:0;
    if(!b.ability&&selectedCraft(b))paintLandingZone(ctx,b);
    const clock=Math.max(0,raid.tick-1+alpha);
    const inspected=raid.buildings[b.inspected];
    if(inspected?.health>0)ArchipelagoArt.drawRaidRange(ctx,inspected,view.zoom);
    const flagship=raidGunboatPosition(raid);
    if(raid.gunboat){
      const [x,y]=project(flagship.cx,flagship.cy);
      const tier=gunboatModelTier(raid.gunboat.level);
      const model=modelSprite('harbourBoat',tier,'full',3,{rotation:3}),mag=.67;
      const [dx,dy]=projectModel([0,harbourBoatDimensions[tier-1][0]/2,0]);
      const bob=now?Math.sin(now*.0027):0;
      ctx.fillStyle='#dbf8e625';ctx.beginPath();ctx.ellipse(x,y+3,33+5*tier,8,-.48,0,Math.PI*2);ctx.fill();
      ctx.drawImage(model.cv,x+(model.x-dx)*mag,y+(model.y-dy)*mag+bob,model.w*mag,model.h*mag);
    }
    raid.squads.forEach((squad,index)=>paintCraft(ctx,b,squad,index,flagship,clock,now));
    for(const zone of raid.supportZones){
      const [x,y]=project(zone.cx,zone.cy);
      GunboatEffects.zone(ctx,zone,x,y,clock,!!now);
    }
    const depth=actor=>actor.depth??(actor.cx+actor.cy-12)*16;
    const actors=[...ArchipelagoArt.raidScenery(b.site),...raid.buildings,...raid.troops.filter(t=>t.health>0)]
      .sort((a,z)=>depth(a)-depth(z));
    for(const actor of actors){
      if(actor.scenery)ArchipelagoArt.paintRaidScenery(ctx,actor,now);
      else if(actor.berth===undefined)paintBuilding(ctx,b,actor,now);
      else paintTroop(ctx,actor,alpha,raid.tick,now);
    }
    for(const squad of raid.squads)if(squad.deployed)
      paintLandingFlag(ctx,squad,squad.landing??raid.landings[squad.lane],clock,now);
    const shotClock=raid.tick+alpha;
    for(const shot of raid.projectiles){
      if(shot.from>shotClock)continue;
      const building=raid.buildings[shot.buildingId];
      const [x,y]=building?ArchipelagoArt.raidMuzzle(building,shot.heading):project(shot.x+.2,shot.y-.4);
      const [ex,ey]=project(shot.cx,shot.cy);
      const t=Math.max(0,Math.min(1,(shotClock-shot.from)/(shot.until-shot.from)));
      if(shot.kind==='support')GunboatEffects.projectile(ctx,shot.type,x,y-21,ex,ey,t);
      else ArchipelagoArt.drawRaidShell(ctx,x,y,ex,ey,t,shot.type==='mortar'?59:24,'#f7bd6a');
    }
    b.mineBursts=b.mineBursts.filter(burst=>b.drawn-burst.started<640);
    for(const burst of b.mineBursts)paintMineBurst(ctx,burst,Math.max(0,(b.drawn-burst.started)/640));
    b.supportBursts=b.supportBursts.filter(burst=>b.drawn-burst.started<460);
    for(const burst of b.supportBursts)
      GunboatEffects.impact(ctx,burst.weapon,...project(burst.toX,burst.toY),Math.max(0,(b.drawn-burst.started)/460));
    for(const fx of raid.effects){
      if(fx.kind==='mine'||fx.kind==='landing'||fx.kind==='supportDrop'||fx.support)continue;
      const [ex,ey]=project(fx.toX,fx.toY),building=raid.buildings[fx.buildingId];
      const [x,y]=building?ArchipelagoArt.raidMuzzle(building,fx.heading??building.facing??0):project(fx.x,fx.y);
      const heavy=['blast','impact'].includes(fx.kind);
      const color=fx.kind==='heal'?'#a5ffb8':fx.kind==='shock'?'#8ce5ff':
        fx.kind==='defense'||fx.kind==='flame'?'#ffad70':'#ffe89b';
      ctx.strokeStyle=color;ctx.fillStyle=color;
      if(!fx.flight&&!['impact','slam'].includes(fx.kind)){
        const startY=y-(building?0:12),speed=fx.weapon==='machinegun'?1.65:1.35;
        ArchipelagoArt.drawRaidTracer(ctx,x,startY,ex,ey-10,alpha*speed,color,fx.kind==='flame'?6:heavy?3:2.1);
        if(fx.weapon==='machinegun')ArchipelagoArt.drawRaidTracer(ctx,x+2,startY-2,ex+2,ey-12,alpha*speed-.34,'#fff0ac',1.4);
      }
      if(!fx.flight&&(alpha>.45||['impact','slam'].includes(fx.kind))){
        ctx.globalAlpha=1-alpha*.78;
        const lift=heavy?0:10;
        ctx.lineWidth=heavy?3:1.5;
        ctx.beginPath();
        ctx.ellipse(ex,ey-lift,heavy?6+alpha*21:3+alpha*9,heavy?4+alpha*10:2+alpha*6,0,0,Math.PI*2);ctx.stroke();
        if(heavy){ctx.beginPath();ctx.arc(ex,ey-lift-4,Math.max(1,8-alpha*6),0,Math.PI*2);ctx.fill();}
      }
      ctx.globalAlpha=1;
    }
    positionInspection(b);
    paintAim(b);
  }
  function animate(b,now){
    if(b!==battle)return;
    b.frame=requestAnimationFrame(time=>animate(b,time));
    if(document.hidden||villagePaused||villageLoading){b.last=now;return;}
    if(now-b.drawn<30&&!b.final)return;
    b.drawn=now;
    if(b.started&&!b.raid.result){
      b.elapsed+=Math.min(250,now-b.last)*b.speed;
      const step=raidTickSeconds*1000;
      while(b.elapsed>=step&&!b.raid.result){
        for(const troop of b.raid.troops){troop.fromX=troop.cx;troop.fromY=troop.cy;}
        stepRaid(b.raid);
        for(const effect of b.raid.effects)if(effect.kind==='mine')
          b.mineBursts.push({...effect,radius:effect.radius||.85,started:now});
        for(const effect of b.raid.effects)if(effect.kind==='supportDrop'||effect.support)
          b.supportBursts.push({...effect,started:now});
        if(b.raid.effects.some(effect=>['impact','blast','mine'].includes(effect.kind)))GameAudio.play('raidBlast');
        else if(b.raid.effects.some(effect=>effect.kind==='slam'))GameAudio.play('raidSlam');
        else if(b.raid.effects.some(effect=>['defense','shot','flame','shock'].includes(effect.kind)))GameAudio.play('raidShot');
        if(b.raid.effects.some(effect=>effect.kind==='landing')){
          GameAudio.play('place');
          if(!b.ability)hint(selectedCraft(b)?'Troops ashore. Send another craft.':
            b.raid.gunboat?'Troops ashore. Use the gunboat to support them.':'Troops ashore. Tap a building to inspect it.');
        }
        for(const troop of b.raid.troops){
          const dx=troop.cx-troop.fromX,dy=troop.cy-troop.fromY;
          troop.walking=Math.abs(dx)+Math.abs(dy)>.01;
          if(troop.walking)troop.heading=Math.atan2(dy,dx);
        }
        b.elapsed-=step;
      }
      updateClock(raidTickLimit-b.raid.tick);
      updateInspection(b);
      updateCraftStatus(b);
      if(b.raid.gunboat&&b.displayEnergy!==b.raid.energy){
        const ready=b.raid.squads.filter(s=>!s.deployed&&raidDeploymentEnergy(b.raid,s)<=b.raid.energy).length;
        b.displayEnergy=b.raid.energy;
        if(b.readyCraft!==ready){b.readyCraft=ready;updateControls(b);}
        else updateSupport(b);
      }
      if(b.raid.result)void settle(b);
    }
    const sceneryTime=islandCharactersMove()?now:0;
    for(const building of b.raid.defenses){
      const idle=ArchipelagoArt.raidIdleHeading(building,sceneryTime);
      const aim=building.tracking?building.aim:idle,old=building.facing??idle;
      const delta=Math.atan2(Math.sin(aim-old),Math.cos(aim-old));
      building.facing=old+delta*.44;
    }
    b.last=now;
    if(!b.final||b.surface.clientWidth!==b.w||b.surface.clientHeight!==b.h)render(b,Math.min(1,b.elapsed/(raidTickSeconds*1000)));
  }
  function local(b,event){return gameViewport.canvasPoint(event,b.surface,b.w,b.h);}
  function battleGrid(b,px,py){
    const x=(px-b.view.x)/b.view.zoom,y=(py-b.view.y)/b.view.zoom;
    return [(y/16+12+x/32)/2,(y/16+12-x/32)/2];
  }
  function beachAt(b,px,py){
    return raidLandingPoint(...battleGrid(b,px,py),b.raid.shoreSeed);
  }
  function aim(b,px,py){
    if(!b.view||b.launching||b.final)return;
    const x=(px-b.view.x)/b.view.zoom,y=(py-b.view.y)/b.view.zoom;
    const front=b.raid.buildings.filter(s=>s.health>0&&s.sprite).sort((a,z)=>z.cx+z.cy-a.cx-a.cy);
    const target=front.find(s=>{
      const [bx,by]=project(s.x,s.y);
      return spriteHit(s.sprite,(x-bx)/s.mag,(y-by)/s.mag);
    });
    const landing=beachAt(b,px,py);
    if(!b.ability&&!target?.mine&&landing&&selectedCraft(b)){
      const lane=b.raid.landings.reduce((best,slot,i)=>Math.abs(slot.x-landing.x)<Math.abs(b.raid.landings[best].x-landing.x)?i:best,0);
      const x=Math.round(landing.x*100),shore=raidBeachEdge(x/100,b.raid.shoreSeed);
      const {inland,seaward}=raidLandingBand;
      const y=Math.max(Math.ceil((shore-inland)*100),Math.min(Math.floor((shore+seaward)*100),Math.round(landing.y*100)));
      deploy(b,lane,{x,y});return;
    }
    if(b.ability){
      const ability=b.ability;
      const [tx,ty]=target?[target.cx,target.cy]:battleGrid(b,px,py);
      const gx=Math.round(tx*10),gy=Math.round(ty*10);
      if(!raidAbilityTarget(b.raid,gx,gy)){hint('Choose a target on the island.');return;}
      if(raidAbilityCost(b.raid,ability)>b.raid.energy){hint('Not enough gunboat energy.');return;}
      void sendOrder(b,{kind:'support',ability,x:gx,y:gy,...(ability==='flare'&&target&&!target.mine?{target:target.id}:{})});
      return;
    }
    b.inspected=target?.id??null;
    updateInspection(b);
    render(b,b.alpha??1);
  }
  function moveCamera(b,x,y,zoom=1,anchorX=b.w/2,anchorY=b.h/2){
    if(b.final)return;
    const before=b.camera.zoom,after=Math.max(.82,Math.min(2.55,before*zoom)),ratio=after/before;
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
      b.aimPoint=null;
      pointers.set(event.pointerId,{point:local(b,event),origin:local(b,event)});
      surface.setPointerCapture?.(event.pointerId);
      if(pointers.size>1)drag=true;
    };
    surface.onpointermove=event=>{
      const previous=pointers.get(event.pointerId),point=local(b,event);
      if(!previous){b.landingHover=beachAt(b,...point);b.aimPoint=point;return;}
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
      if(!pointers.delete(event.pointerId))return;
      if(!pointers.size){
        surface.classList.remove('panning');
        if(!drag&&event.type==='pointerup')aim(b,...local(b,event));
      }
    };
    surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=release;
    surface.onpointerleave=()=>{b.aimPoint=null;b.landingHover=null;};
    surface.onwheel=event=>{
      event.preventDefault();moveCamera(b,0,0,Math.exp(-event.deltaY*.0013),...local(b,event));
    };
  }
  function resultPanels(raid,result){
    const rewards=Object.entries(result.loot||{}).filter(([,amount])=>amount>0);
    const losses=new Map();
    for(const squad of raid.squads){
      const count=result.losses?.[squad.berth]||0;
      if(count)losses.set(squad.type,(losses.get(squad.type)||0)+count);
    }
    const items=(heading,entries,empty)=>'<section class="battle-result-strip"><h3>'+heading+'</h3>'+
      (entries.length?'<ul>'+entries.join('')+'</ul>':'<p>'+empty+'</p>')+'</section>';
    const loot=rewards.map(([key,amount])=>'<li>'+icon(key,61)+'<strong>'+amount.toLocaleString()+
      '</strong><span class="visually-hidden"> '+text(rewardLabels[key]||key)+'</span></li>');
    const casualties=[...losses].map(([type,count])=>'<li>'+UI.troopImage(type,'battle-loss-portrait',true)+
      '<strong>'+count+'</strong><span class="visually-hidden"> '+text(landingTroops[type].name)+'</span></li>');
    return items('Rewards',loot,'No rewards earned')+items('Casualties',casualties,'No troops lost');
  }
  function report(heading,detail,{outcome='',content='',button='',route='',onClick}={}){
    const box=$('battleResult');
    box.hidden=false;
    box.innerHTML='<section class="battle-report" tabindex="-1" aria-live="polite" data-outcome="'+text(outcome)+'"><header>'+
      '<span class="battle-result-crest">'+icon(outcome==='victory'?'star':outcome?'shield':'clock',56)+'</span>'+
      '<h2>'+text(heading)+'</h2><p>'+text(detail)+'</p></header>'+content+
      (button?'<button type="button" class="ui-button primary" aria-label="'+text(route||button)+'">'+text(button)+'</button>':'')+'</section>';
    const action=box.querySelector('button');
    if(action)action.onclick=onClick;
    (action||box.querySelector('.battle-report')).focus({preventScroll:true});
  }
  async function settle(b){
    if(b!==battle||b.saving)return;
    if(!b.final)render(b,1);
    b.final=true;b.saving=true;
    $('battleTray').inert=true;$('battleHint').hidden=true;$('battleInspect').hidden=true;
    $('battleRetreat').disabled=true;$('battleSpeed').disabled=true;b.surface.inert=true;
    report('Raid complete','Saving the result…');
    try{
      const result=await b.finish(b.raid.result,b.orders);
      if(b!==battle)return;
      const heading={victory:'Victory',retreat:'Retreated',timeout:'Time ran out',defeat:'Raid repelled'}[result.reason];
      const detail=result.captured?'Resource base captured. You can visit it and upgrade one building.':
        result.liberated?'The island is free. Its camp now earns gold.':
        result.won?'The enemy Headquarters fell.':'The enemy Headquarters is still standing.';
      report(heading,detail,{outcome:result.reason,content:resultPanels(b.raid,result),
        button:'Return',route:b.backLabel,onClick:()=>close(true)});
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
    const b=battle;battle=null;cancelAnimationFrame(b.frame);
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
  function showBattle(site,mission,{cost,rewards,start,finish,back,backLabel='Back to chart'}){
    for(const squad of mission.squads){
      landingTroopSheet(squad.type);
      if(actionContact[squad.type]!==undefined)landingTroopSheet(squad.type,'actions');
    }
    UI.closeModal();clearSelection();
    const surface=$('battleCanvas');
    const b=battle={site,raid:createRaidState(mission),orders:[],mineBursts:[],supportBursts:[],surface,ctx:surface.getContext('2d'),
      camera:{x:0,y:0,zoom:1},inspected:null,
      background:document.createElement('canvas'),cost,start,finish,back,backLabel,last:0,drawn:0,elapsed:0,speed:1,
      hasRewards:!!rewards&&Object.values(rewards).some(amount=>amount>0)};
    $('battlefield').hidden=false;$('hudRoot').inert=true;$('archipelago').inert=true;$('resources').inert=true;canvas.inert=true;
    $('battleTitle').textContent=site.name;
    $('battleSiteLevel').textContent=site.tier??b.raid.headquarters.l;
    $('battleFee').innerHTML=icon('gold',19)+'<span>'+cost.toLocaleString()+'</span>';
    $('battleFee').setAttribute('aria-label',cost.toLocaleString()+' gold to launch');
    $('battleRewards').innerHTML=b.hasRewards?'<strong>Victory rewards</strong>'+UI.costMarkup(rewards,{reward:true,plain:true,dark:true}):'';
    updateClock(raidTickLimit);
    updateInspection(b);
    $('battleResult').hidden=true;$('battleTray').inert=false;$('battleHint').hidden=false;surface.inert=false;
    const retreat=$('battleRetreat');retreat.disabled=false;
    retreat.onclick=()=>{if(!b.started)close(true);else order(b,{kind:'retreat'});};
    const speed=$('battleSpeed');
    function showSpeed(){
      $('battleSpeedLabel').textContent=b.speed+'×';
      speed.setAttribute('aria-pressed',String(b.speed===3));
      speed.setAttribute('aria-label',b.speed===1?'Speed up raid to 3×':'Return raid to normal speed');
    }
    speed.disabled=false;
    speed.onclick=()=>{
      if(!b.started||b.final||villagePaused||villageLoading)return;
      b.speed=b.speed===1?3:1;
      showSpeed();
    };
    showSpeed();
    const options=b.raid.landings.map(({name},index)=>
      '<button type="button" class="ui-button" data-lane="'+index+'">'+text(name)+'</button>');
    $('battleLanes').innerHTML=options.join('');
    for(const button of $('battleLanes').querySelectorAll('[data-lane]'))button.onclick=()=>
      deploy(b,Number(button.dataset.lane));
    bindSurface(b);
    $('battlefield').onkeydown=event=>{
      if(villagePaused||villageLoading)return;
      if(opened()&&event.key==='Escape'&&b.ability){
        event.preventDefault();b.ability=null;updateControls(b);return;
      }
      if(event.key==='Escape'&&!b.started&&!b.launching){event.preventDefault();close(true);}
      if(event.target===surface){
        if(event.key==='Enter'&&b.ability){event.preventDefault();aim(b,b.w/2,b.h/2);return;}
        const step={ArrowUp:[0,48],ArrowDown:[0,-48],ArrowLeft:[48,0],ArrowRight:[-48,0],
          '+':[0,0,1.2],'=':[0,0,1.2],'-':[0,0,1/1.2]}[event.key];
        if(step){event.preventDefault();moveCamera(b,...step);return;}
      }
      if(event.key!=='Tab')return;
      const focusable=[...$('battlefield').querySelectorAll('button:not([disabled]),select:not([disabled]),[tabindex="0"]')]
        .filter(node=>node.getClientRects().length&&(!b.final||$('battleResult').contains(node)));
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    };
    updateControls(b);
    render(b,1);
    b.frame=requestAnimationFrame(now=>animate(b,now));
    $('battleCraft').querySelector('button')?.focus({preventScroll:true});
  }
  return {open,close,opened};
})();
