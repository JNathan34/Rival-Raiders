const harbourBuoys=[{x:harbourPierX+3.34,y:harbourApproach.y-4.52},
  {x:harbourPierX+.76,y:harbourApproach.y+5.81}];
const harbourBerthOrder=[...harbourBerths].sort((a,b)=>a.x+a.y-b.x-b.y);
const craftWaterline=[[.02,-.39],[.31,-.59],[.75,-.68],[2.67,-.68],[3.15,-.54],[3.44,-.30],
  [3.44,.30],[3.15,.54],[2.67,.68],[.75,.68],[.31,.59],[.02,.39]];
function harbourWaterline(ctx,berth,length,beam,pad=0){
  ctx.beginPath();
  for(const [index,[x,y]] of craftWaterline.entries()){
    const point=iso(berth.x+x*length+Math.sign(x-1.6)*pad,berth.y+y*beam+Math.sign(y)*pad);
    if(index)ctx.lineTo(...point);else ctx.moveTo(...point);
  }
  ctx.closePath();
}
function harbourWake(ctx,start,mid,end,alpha){
  const foam=ctx.createLinearGradient(...start,...end);
  foam.addColorStop(0,'#dbfef300');
  foam.addColorStop(.53,`rgba(218,254,244,${alpha})`);
  foam.addColorStop(1,'#dbfef300');
  ctx.strokeStyle=foam;ctx.lineWidth=1.6;
  ctx.beginPath();ctx.moveTo(...start);ctx.quadraticCurveTo(...mid,...end);ctx.stroke();
}

function drawHarbourWater(ctx,now){
  const [pierX,pierY]=iso(harbourPierX,harbourApproach.y);
  if(!worldPointVisible(pierX,pierY,250))return;
  const time=ambientMotion?now*.001:0;
  const tier=harbourTier(),[craftLength,craftBeam]=landingCraftModelScales[tier-1];
  const [boatLength,boatBeam]=harbourBoatDimensions[currentGunboatTier()-1],boat=harbourShipBerth;
  ctx.save();
  // Shade the water beneath the platform and the hulls without placing a shadow on the beach.
  for(const {x,y} of harbourDocks){
    poly(ctx,[[x+.13,y-.86],[x+1.58,y-.86],[x+1.58,y+.86],[x+.13,y+.86]].map(p=>iso(...p)),'#103d5032');
  }
  const {x:shore,y:row}=harbourApproach;
  poly(ctx,[[shore+.55,row-.55],[harbourPierX+1.15,row-.55],[harbourPierX+1.15,row+.94],[shore+.55,row+.94]].map(p=>iso(...p)),'#103d5032');
  for(const berth of harbourBerths){
    const craft=landingCraftAt(berth.id);
    if(!craft)continue;
    const constructing=craft.buildEndsAt&&!craft.upgradeTo;
    harbourWaterline(ctx,berth,craftLength,craftBeam,.045);
    ctx.fillStyle=constructing?'#1e4e6138':'#103f5057';ctx.fill();
    if(constructing)continue;
    for(const side of [-1,1]){
      const shift=Math.sin(time*.60+berth.id*1.4)*.055;
      const start=iso(berth.x+.37*craftLength,berth.y+side*(.64*craftBeam+shift));
      const mid=iso(berth.x+1.62*craftLength,berth.y+side*(.91*craftBeam+shift));
      const end=iso(berth.x+3.18*craftLength,berth.y+side*(.57*craftBeam+shift));
      harbourWake(ctx,start,mid,end,.33+Math.sin(time*.78+berth.id)*.08);
    }
  }
  poly(ctx,[[.06,0],[.22,-.39],[.53,-.51],[.94,-.37],[.94,.37],[.53,.51],[.22,.39]]
    .map(([x,y])=>iso(boat.x+x*boatLength,boat.y+y*boatBeam)),'#103f5057');
  for(const side of [-1,1]){
    const sway=Math.sin(time*.67+side)*.042;
    harbourWake(ctx,iso(boat.x+.10*boatLength,boat.y+side*.23*boatBeam),
      iso(boat.x+.44*boatLength,boat.y+side*(.77*boatBeam+sway)),
      iso(boat.x+.98*boatLength,boat.y+side*.44*boatBeam),.37+Math.sin(time*.76+side)*.07);
  }
  for(const [index,buoy] of harbourBuoys.entries()){
    const [x,y]=iso(buoy.x,buoy.y),r=8+1.2*Math.sin(time*.61+index*2.4);
    ctx.strokeStyle='#dbfff48c';ctx.lineWidth=1.35;
    ctx.beginPath();ctx.ellipse(x,y,r,r*.47,0,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
}

function harbourCraftMotion(berth,now){
  if(!ambientMotion)return {lift:0,roll:0};
  const time=now*.001,phase=berth*.87;
  return {lift:Math.sin(time*.76+phase)*1.35+Math.sin(time*.41+phase*1.25)*.32,
    roll:Math.sin(time*.61+phase+.8)*.011};
}

const landingRampCloseMs=610,landingRampClosings=new WeakMap();
function beginLandingRampClose(craft){
  if(landingCraftFull(craft)&&!reducedMotion.matches)landingRampClosings.set(craft,performance.now());
}
function dockedLandingCraftModel(craft,tier=harbourTier(),rampStep=null){
  const full=landingCraftFull(craft);
  return modelSprite('landingCraft',tier,'full',0,{ramp:!full||rampStep===0,lights:full?'green':'red',rampStep});
}

function harbourCraftView(berth,craft,now,wallNow,tier=harbourTier()){
  const [length]=landingCraftModelScales[tier-1],pivot=projectModel([1.70*length,0,0]);
  if(!craft.buildEndsAt||craft.upgradeTo){
    let step=null;
    const started=landingRampClosings.get(craft);
    if(started!==undefined){
      const elapsed=clampUnit((now-started)/landingRampCloseMs);
      if(elapsed>=1||reducedMotion.matches||!landingCraftFull(craft))landingRampClosings.delete(craft);
      else step=Math.min(landingRampMotionFrames-1,Math.round(smoothStep(elapsed)*landingRampMotionFrames));
    }
    return {model:dockedLandingCraftModel(craft,tier,step),pivot,...harbourCraftMotion(berth.id,now)};
  }
  const phase=constructionPhase(craft,landingCraftSeconds*1000,wallNow);
  return {model:landingConstructionSprite(phase.step,tier),pivot,lift:0,roll:0};
}

const deckSquadCache=new WeakMap();
const deckTroopArt=new Map();
function deckTroopSprite(type){
  const cached=deckTroopArt.get(type);
  if(cached)return cached;
  const sprite=type==='tank'?landingTroopSprite(type,6,6):landingTroopFrame(type,Math.PI);
  if(!sprite.source)return sprite;
  const cv=document.createElement('canvas');cv.width=cv.height=troopSheetCell;
  const ctx=cv.getContext('2d');
  ctx.drawImage(sprite.cv,...sprite.source,0,0,cv.width,cv.height);
  const model={cv,x:sprite.x,y:sprite.y,w:sprite.w,h:sprite.h,ratio:cv.width/sprite.w,
    pixels:ctx.getImageData(0,0,cv.width,cv.height).data};
  deckTroopArt.set(type,model);
  return model;
}
function landingCraftDeckHeight(tier){
  return tier===1?.426:.497*landingCraftModelScales[tier-1][2];
}
function craftSquadSprites(squad,tier=harbourTier()){
  if(!squad)return [];
  const {type,count}=squad,tank=type==='tank';
  const cached=deckSquadCache.get(squad);
  if(cached?.tier===tier&&cached.type===type&&cached.count===count)return cached.crew;
  const [length,beam,height]=landingCraftModelScales[tier-1];
  const columns=tank||count<=5?1:Math.ceil(count/8),rows=Math.ceil(count/columns);
  const spread=columns===2?.50:.84;
  const size=(tank?(count>2?.49:.65):type==='rocketeer'?.61:.53)*height*
    (columns>2?.80:1);
  // The utility craft's lights sit farther forward than those on the larger hulls.
  const firstRow=tier===1?.64:.70,lastRow=tier===1?1.91:2.39;
  const crew=Array.from({length:count},(_,index)=>{
    const row=Math.floor(index/columns),rowCount=Math.min(columns,count-row*columns);
    const x=rows===1?1.49:firstRow+row*(lastRow-firstRow)/(rows-1);
    const y=columns>1?(index%columns-(rowCount-1)/2)*spread/(columns-1):0;
    const along=x*length,across=y*beam;
    const [px,py]=projectModel([along,across,landingCraftDeckHeight(tier)]);
    return {type,size,index,along,across,x:px,y:py,depth:x+y};
  }).sort((a,b)=>a.depth-b.depth);
  deckSquadCache.set(squad,{tier,type,count,crew});
  return crew;
}

function harbourBoatView(now,tier){
  return {model:modelSprite('harbourBoat',tier),pivot:projectModel([harbourBoatDimensions[tier-1][0]*.46,0,0]),
    ...harbourCraftMotion(harbourBerths.length+1,now)};
}

function floatingHarbourActor(position,depth,view,crew=[]){
  const [x,y]=iso(position.x,position.y),{model:m,pivot:[pivotX,pivotY],lift,roll}=view;
  return {z:position.x+position.y+depth,bounds:[x+m.x-5,y+m.y-32,x+m.x+m.w+5,y+m.y+m.h+6],paint(){
    c.save();
    c.translate(x+pivotX,y+pivotY-lift);c.rotate(roll);
    c.drawImage(m.cv,m.x-pivotX,m.y-pivotY,m.w,m.h);
    for(const troop of crew){
      const sprite=deckTroopSprite(troop.type);
      paintVillager(c,sprite,troop.x-pivotX,troop.y-pivotY,troop.size,1,true);
    }
    c.restore();
  }};
}

const dockhandRoute=makeCrewRoute([
  [.96,-.54,'hammer',1720],[.83,.58,'inspect',1600],[.41,.10,'idle',900]
],[1.45,0]);
function harbourActors(now,wallNow=Date.now()){
  const [pierX,pierY]=iso(harbourPierX,harbourApproach.y);
  if(!worldPointVisible(pierX,pierY,250))return [];
  const tier=harbourTier();
  const boatTier=currentGunboatTier();
  const actors=[floatingHarbourActor(harbourShipBerth,harbourBoatDimensions[boatTier-1][0]*.55,harbourBoatView(now,boatTier))];
  for(const berth of harbourBerthOrder){
    const craft=landingCraftAt(berth.id);
    if(!craft)continue;
    const crew=qualityMode!=='low'||craft.squad?.type==='tank'?craftSquadSprites(craft.squad,tier):[];
    actors.push(floatingHarbourActor(berth,1.68*landingCraftModelScales[tier-1][0],harbourCraftView(berth,craft,now,wallNow,tier),crew));
    if(craft.buildEndsAt&&qualityMode!=='low'){
      const pose=crewPose(dockhandRoute,islandCharactersMove()?now+berth.id*1850:0);
      const hand=builderActor(berth.pierX,berth.y,.44,pose,1);
      hand.z=Math.max(hand.z,berth.pierX+berth.y+1.025);
      actors.push(hand);
    }
  }
  for(const [index,buoy] of harbourBuoys.entries()){
    const [x,y]=iso(buoy.x,buoy.y),m=modelSprite('harbourBuoy');
    const lift=ambientMotion?Math.sin(now*.00096+index*2.7)*1.35:0;
    actors.push({z:buoy.x+buoy.y,bounds:[x+m.x,y+m.y-2,x+m.x+m.w,y+m.y+m.h+2],paint(){
      c.drawImage(m.cv,x+m.x,y+m.y-lift,m.w,m.h);
    }});
  }
  return actors;
}

function berthMarkerPosition(berth,craft){
  if(craft?.upgradeTo){
    const model=dockedLandingCraftModel(craft),[x,y]=iso(berth.x,berth.y);
    return [x+model.x+model.w/2,y+model.y-16];
  }
  const [x,y]=iso(berth.x+1.37,berth.y);
  return [x,y-25];
}

const harbourJobBerths=[...harbourBerths.map(berth=>berth.id),'gunboat'];
const harbourJobMarkersVisible=()=>!selection&&!editSession&&scale>=.26;
const harbourJobMarkerScale=()=>Math.max(.72,Math.min(1.5,1/Math.sqrt(scale)));
function harbourJobMarker(id,wallNow){
  const craft=vesselAt(id);
  if(!(craft?.buildEndsAt>wallNow))return null;
  const gunboat=id==='gunboat',upgrading=!!craft.upgradeTo;
  const seconds=gunboat?(gunboatUpgrades[craft.l-1]?.[3]??2)*60:
    upgrading?landingCraftUpgrades[landingCraftLevel(craft)-1]?.[3]??landingCraftSeconds:landingCraftSeconds;
  const phase=constructionPhase(craft,seconds*1000,wallNow);
  const label=upgrading?'Refit · '+durationLabel(phase.remaining/1000):constructionLabel(phase);
  if(!gunboat){
    const [x,y]=berthMarkerPosition(harbourBerths.find(berth=>berth.id===id),craft);
    return {x,y,label,progress:phase.progress};
  }
  const [x,y]=iso(harbourShipBerth.x,harbourShipBerth.y);
  const model=modelSprite('harbourBoat',currentGunboatTier());
  return {x:x+model.x+model.w/2,y:y+Math.min(model.y-16,-35),label,progress:phase.progress};
}

function harbourUpgradeSign(berth,freeBuilders){
  const craft=landingCraftAt(berth.id);
  if(!craft||UI.selectedLandingCraft?.()===berth.id)return null;
  const [x,y]=iso(berth.pierX+.75,berth.y+.43);
  const deckY=y-18;
  if(!worldPointVisible(x,deckY,30))return null;
  const {blocker,allowed}=landingCraftUpgradeInfo(craft,false,freeBuilders);
  return blocker?null:{x,y:deckY,status:allowed?'ready':'unaffordable'};
}

function drawHarbourMarkers(wallNow,freeBuilders=null){
  if(!harbourJobMarkersVisible())return;
  if(freeBuilders!==null)for(const berth of harbourBerths){
    const sign=harbourUpgradeSign(berth,freeBuilders);
    if(sign)paintUpgradeSign(sign.x,sign.y,sign.status);
  }
  const markerScale=harbourJobMarkerScale();
  for(const id of harbourJobBerths){
    const marker=harbourJobMarker(id,wallNow);
    if(!marker||!worldPointVisible(marker.x,marker.y,80))continue;
    const {x,y,label,progress}=marker;
    if(scale>=.36)drawConstructionProgressBadge(x,y-18*markerScale,label,progress,markerScale);
    c.save();c.translate(x,y);c.scale(markerScale,markerScale);
    c.beginPath();c.ellipse(0,3,12,11,0,0,Math.PI*2);c.fillStyle='#153c4b71';c.fill();
    c.beginPath();c.arc(0,0,11,0,Math.PI*2);c.fillStyle='#c4ece7';c.fill();
    c.lineWidth=1.8;c.strokeStyle='#254956';c.stroke();
    c.strokeStyle='#285462';c.lineWidth=2.05;c.lineCap='round';
    c.beginPath();c.moveTo(0,-5);c.lineTo(0,0);c.lineTo(4,2.5);
    c.stroke();
    c.restore();
  }
}

function harbourHit(sx,sy){
  const [pierX,pierY]=iso(harbourPierX,harbourApproach.y);
  if(!worldPointVisible(pierX,pierY,250))return null;
  const wx=(sx-width/2)/scale-camera.x,wy=(sy-height/2)/scale-camera.y;
  const tier=harbourTier(),wallNow=Date.now();
  if(harbourJobMarkersVisible()){
    const markerScale=harbourJobMarkerScale();
    for(let index=harbourJobBerths.length-1;index>=0;index--){
      const id=harbourJobBerths[index],marker=harbourJobMarker(id,wallNow);
      if(!marker)continue;
      const dx=(wx-marker.x)/markerScale,dy=(wy-marker.y)/markerScale;
      const badge=scale>=.36&&dy>=-35&&dy<=-12&&Math.abs(dx)<=constructionBadgeWidth(marker.label)/2;
      if(badge||Math.hypot(dx,dy)<12)return id;
    }
    const freeBuilders=builderInfo().free,signScale=upgradeSignScale();
    for(const berth of harbourBerths){
      const sign=harbourUpgradeSign(berth,freeBuilders);
      if(!sign)continue;
      const dx=(wx-sign.x)/signScale,dy=(wy-sign.y)/signScale;
      if(Math.abs(dx)<=11&&dy>=-23&&dy<=2.5)return berth.id;
    }
  }
  // The frontmost occupied berth is painted last.
  for(let index=harbourBerthOrder.length-1;index>=0;index--){
    const berth=harbourBerthOrder[index];
    const craft=landingCraftAt(berth.id);
    if(!craft)continue;
    const [x,y]=iso(berth.x,berth.y),{model,pivot:[pivotX,pivotY],lift,roll}=harbourCraftView(berth,craft,lastRenderTime,wallNow,tier);
    const dx=wx-x-pivotX,dy=wy-y-pivotY+lift,sin=Math.sin(roll),cos=Math.cos(roll);
    const localX=pivotX+dx*cos+dy*sin,localY=pivotY-dx*sin+dy*cos;
    const crew=qualityMode!=='low'||craft.squad?.type==='tank'?craftSquadSprites(craft.squad,tier):[];
    if(spriteHit(model,localX,localY)||crew.some(({type,size,x,y})=>
      spriteHit(deckTroopSprite(type),(localX-x)/size,(localY-y)/size)))return berth.id;
  }
  const [bx,by]=iso(harbourShipBerth.x,harbourShipBerth.y);
  const {model,pivot:[pivotX,pivotY],lift,roll}=harbourBoatView(lastRenderTime,currentGunboatTier());
  const dx=wx-bx-pivotX,dy=wy-by-pivotY+lift,sin=Math.sin(roll),cos=Math.cos(roll);
  if(spriteHit(model,pivotX+dx*cos+dy*sin,pivotY-dx*sin+dy*cos))return 'gunboat';
  const [px,py]=grid(sx,sy+16*scale);
  if(px>=harbourApproach.x-.24&&px<=harbourPierX+1.24&&Math.abs(py-harbourApproach.y)<.72)return 0;
  if(harbourDocks.some(dock=>px>=dock.x&&px<=dock.x+1.38&&Math.abs(py-dock.y)<.86))return 0;
  return null;
}
