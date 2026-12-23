const harbourDecksCache=new Map();
function harbourDecks(){
  const [inner,outer]=harbourFleetDepth(),key=inner*5+outer;
  if(harbourDecksCache.has(key))return harbourDecksCache.get(key);
  const {x:shore,y:row}=harbourApproach,half=harbourBerthPitch*.5;
  const decks=[];
  const deck=(type,x,y,left,right,back,front)=>decks.push({type,x,y,left,right,back,front});
  const quay=(type,x,y)=>deck(type,x,y,0,harbourPierWidth,-half,half);
  deck('harbourApproach',shore,row,harbourRampToe-shore,harbourInnerPierX-shore,-.64,.84);
  quay('harbourJunction',harbourInnerPierX,harbourPierRow);
  quay('harbourPier',harbourInnerPierX,harbourPierRow+harbourBerthPitch);
  for(let i=1;i<=inner;i++)quay('harbourPier',harbourInnerPierX,harbourPierRow-i*harbourBerthPitch);
  if(outer){
    const start=harbourInnerPierX+harbourPierWidth;
    deck('harbourLink',start,row,0,harbourPierX-start,-.64,.84);
    quay('harbourJunction',harbourPierX,harbourPierRow);
    for(let i=1;i<=outer;i++)quay('harbourPier',harbourPierX,harbourPierRow-i*harbourBerthPitch);
    if(outer>=3)deck('harbourEnd',harbourPierX+harbourPierWidth,row,0,harbourEndLength,-.64,.84);
  }
  harbourDecksCache.set(key,decks);
  return decks;
}
function harbourBuoys(){
  const [inner,outer]=harbourFleetDepth();
  return [{x:(outer?harbourPierX:harbourInnerPierX)+3.22,
    y:harbourPierRow-Math.max(1,outer||inner)*harbourBerthPitch-1.36},
  {x:harbourShipBerth.x+3.90,y:harbourShipBerth.y+1.66}];
}
const harbourBerthOrder=[...harbourBerths].sort((a,b)=>a.x+a.y-b.x-b.y);
const craftWaterline=[[.02,-.39],[.31,-.51],[.68,-.54],[2.17,-.54],[2.40,-.44],[2.52,-.23],
  [2.52,.23],[2.40,.44],[2.17,.54],[.68,.54],[.31,.51],[.02,.39]];
function harbourWaterline(ctx,berth,length,beam,pad=0){
  ctx.beginPath();
  for(const [index,[x,y]] of craftWaterline.entries()){
    const point=iso(berth.x+x*length+Math.sign(x-1.2)*pad,berth.y+y*beam+Math.sign(y)*pad);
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
  if(!harbourVisible())return;
  const time=ambientMotion?now*.001:0;
  const [boatLength,boatBeam]=harbourBoatDimensions[currentGunboatTier()-1].map(size=>size*buildingVisualScale),boat=harbourShipBerth;
  ctx.save();
  // Shade the water beneath the platform and the hulls without placing a shadow on the beach.
  for(const {x,y,left,right,back,front} of harbourDecks()){
    poly(ctx,[[x+left,y+back],[x+right,y+back],[x+right,y+front],[x+left,y+front]].map(p=>iso(...p)),'#103d5032');
  }
  for(const berth of harbourBerths){
    const craft=landingCraftAt(berth.id);
    if(!craft)continue;
    const [craftLength,craftBeam]=landingCraftScale(landingCraftLevel(craft)).map(size=>size*buildingVisualScale);
    const constructing=craft.buildEndsAt&&!craft.upgradeTo;
    harbourWaterline(ctx,berth,craftLength,craftBeam,.045);
    ctx.fillStyle=constructing?'#1e4e6138':'#103f5057';ctx.fill();
    if(constructing)continue;
    for(const side of [-1,1]){
      const shift=Math.sin(time*.60+berth.id*1.4)*.055;
      const start=iso(berth.x+.29*craftLength,berth.y+side*(.52*craftBeam+shift));
      const mid=iso(berth.x+1.22*craftLength,berth.y+side*(.76*craftBeam+shift));
      const end=iso(berth.x+2.46*craftLength,berth.y+side*(.47*craftBeam+shift));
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
  for(const [index,buoy] of harbourBuoys().entries()){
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

function dockedLandingCraftModel(craft,rampStep=null){
  const full=landingCraftFull(craft);
  return modelSprite('landingCraft',landingCraftLevel(craft),'full',0,{ramp:!full||rampStep===0,lights:full?'green':'red',rampStep});
}

function harbourCraftView(craft,now,wallNow){
  const [length]=landingCraftScale(landingCraftLevel(craft)),pivot=projectModel([landingCraftHullLength*length/2,0,0]);
  if(!craft.buildEndsAt||craft.upgradeTo){
    let step=null;
    const started=landingRampClosings.get(craft);
    if(started!==undefined){
      const elapsed=clampUnit((now-started)/landingRampCloseMs);
      if(elapsed>=1||!landingCraftFull(craft))landingRampClosings.delete(craft);
      else if(!reducedMotion.matches)step=Math.min(landingRampMotionFrames-1,Math.round(smoothStep(elapsed)*landingRampMotionFrames));
    }
    return {model:dockedLandingCraftModel(craft,step),pivot,...harbourCraftMotion(craft.berth,now)};
  }
  const phase=constructionPhase(craft,landingCraftSeconds*1000,wallNow);
  return {model:landingConstructionSprite(phase.step),pivot,lift:0,roll:0};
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
function landingCraftDeckHeight(level){
  return (level===1?.426:.438)*landingCraftScale(level)[2];
}
function craftSquadSprites(squad,level=1){
  if(!squad)return [];
  const {type,count}=squad,tank=type==='tank';
  const cached=deckSquadCache.get(squad);
  if(cached?.level===level&&cached.type===type&&cached.count===count)return cached.crew;
  const [length,beam,height]=landingCraftScale(level);
  const columns=tank||count<=3?1:count<=12?2:3,rows=Math.ceil(count/columns);
  const spread=columns===2?.46:.66;
  const size=(tank?(count>2?.40:.55):type==='rocketeer'?.55:.47)*height*
    (columns>2?.80:1);
  // Pack the squad into the open deck between the ramp and the stern lamps.
  const deckStart=level===1?.46:.31,deckEnd=level===1?1.46:1.16;
  const rowGap=Math.min(tank?.45:.30,(deckEnd-deckStart)/Math.max(1,rows-1));
  const firstRow=(deckStart+deckEnd-(rows-1)*rowGap)/2;
  const crew=Array.from({length:count},(_,index)=>{
    const row=Math.floor(index/columns),rowCount=Math.min(columns,count-row*columns);
    const along=(firstRow+row*rowGap)*length;
    const across=(index%columns-(rowCount-1)/2)*spread*beam/Math.max(1,columns-1);
    const [px,py]=projectModel([along,across,landingCraftDeckHeight(level)]);
    return {type,size,index,along,across,x:px,y:py,depth:along+across};
  }).sort((a,b)=>a.depth-b.depth);
  deckSquadCache.set(squad,{level,type,count,crew});
  return crew;
}

function harbourBoatView(now,tier){
  return {model:modelSprite('harbourBoat',tier),pivot:projectModel([harbourBoatDimensions[tier-1][0]*.46,0,0]),
    ...harbourCraftMotion(harbourBerths.length+1,now)};
}

// The animation is local to this harbour. The island ledgers remain the
// authority on what can actually be unloaded, even mid-voyage.
let delivery=null,shownResourceBoat=null;
function refreshDelivery(now,wallNow){
  const chart=state.archipelago;
  if(delivery?.chart!==chart)delivery={chart,keys:[],markerKeys:[],until:0,offset:1};
  if(wallNow>=delivery.until){
    const totals=islandCargo().totals;
    delivery.keys=resourceBoatKeys(totals);
    delivery.markerKeys=resourceBoatMarkerKeys(totals);
    delivery.until=wallNow+1000;
  }
  const target=delivery.keys.length?0:1,step=Math.max(0,now-(delivery.time??now))/1650;
  delivery.time=now;
  delivery.offset=!islandCharactersMove()?target:target?Math.min(1,delivery.offset+step):Math.max(0,delivery.offset-step);
  if(target&&delivery.offset===1)return null;
  const shift=smoothStep(delivery.offset);
  const position={x:resourceBoatBerth.x+shift*5.6,y:resourceBoatBerth.y};
  const view={model:modelSprite('resourceBoat',target?2:1),pivot:projectModel([1.9,0,0]),
    ...harbourCraftMotion(10,now)};
  const [x,y]=iso(position.x+1.9*buildingVisualScale,position.y);
  const marker={x,y:y-64+view.lift,scale:harbourJobMarkerScale(),width:10+delivery.markerKeys.length*21};
  return {position,view,x,y,marker,keys:delivery.keys,markerKeys:delivery.markerKeys,shift};
}
function resourceBoatActor(boat){
  const {position,view,shift}=boat,actor=floatingHarbourActor(position,1.9,view);
  const paint=actor.paint;
  actor.paint=()=>{
    c.save();
    c.globalAlpha=1-shift*shift;
    const point=(along,across)=>iso(position.x+along*buildingVisualScale,position.y+across*buildingVisualScale);
    poly(c,[[0,0],[.6,-.76],[3.48,-.83],[3.87,-.55],[3.87,.55],[3.48,.83],[.6,.76]]
      .map(([u,v])=>point(u,v)),'#103f5066');
    for(const side of [-1,1]){
      harbourWake(c,point(.05,0),point(1.1,side*1.34),point(4.38+shift*1.6,side*.92),.73);
      harbourWake(c,point(.1,0),point(1.06,side*1.55),point(3.66,side*1.04),.35);
    }
    paint();
    c.restore();
  };
  return actor;
}
function drawResourceBoatMarker(boat){
  const {x,y,scale:mag,width:w}=boat.marker;
  const keys=boat.markerKeys;
  if(!keys.length)return;
  c.save();c.translate(x,y);c.scale(mag,mag);
  c.globalAlpha=1-boat.shift*boat.shift;
  c.beginPath();
  c.moveTo(-w/2+8,-15);c.lineTo(w/2-8,-15);c.quadraticCurveTo(w/2,-15,w/2,-7);
  c.lineTo(w/2,4);c.quadraticCurveTo(w/2,12,w/2-8,12);
  c.lineTo(5,12);c.lineTo(0,18);c.lineTo(-5,12);c.lineTo(-w/2+8,12);
  c.quadraticCurveTo(-w/2,12,-w/2,4);c.lineTo(-w/2,-7);
  c.quadraticCurveTo(-w/2,-15,-w/2+8,-15);c.closePath();
  c.fillStyle='#fff3ca';c.fill();
  c.lineWidth=2;c.lineJoin='round';c.strokeStyle='#694215';c.stroke();
  c.translate(10.5*(1-keys.length),0);
  for(const key of keys){drawResourceSymbol(c,key);c.translate(21,0);}
  c.restore();
}
function resourceBoatHit(boat,wx,wy){
  if(!boat?.keys.length||delivery?.chart!==state.archipelago||friendScene||editSession)return false;
  const m=boat.marker;
  if(boat.markerKeys.length&&harbourJobMarkersVisible()&&Math.abs(wx-m.x)<=m.width*m.scale/2+4&&Math.abs(wy-m.y)<=18*m.scale)return true;
  const {model,pivot:[px,py],lift,roll}=boat.view,dx=(wx-boat.x)/buildingVisualScale,dy=(wy-boat.y+lift)/buildingVisualScale;
  return spriteHit(model,px+dx*Math.cos(roll)+dy*Math.sin(roll),py+dy*Math.cos(roll)-dx*Math.sin(roll));
}

function floatingHarbourActor(position,depth,view,crew=[]){
  const [x,y]=iso(position.x,position.y),{model:m,pivot:[pivotX,pivotY],lift,roll}=view;
  const size=buildingVisualScale;
  return {z:position.x+position.y+depth*size,
    bounds:[x+m.x*size-5,y+m.y*size-32,x+(m.x+m.w)*size+5,y+(m.y+m.h)*size+6],paint(){
    c.save();
    c.translate(x+pivotX*size,y+pivotY*size-lift);c.rotate(roll);c.scale(size,size);
    c.drawImage(m.cv,m.x-pivotX,m.y-pivotY,m.w,m.h);
    for(const troop of crew){
      const sprite=deckTroopSprite(troop.type);
      paintVillager(c,sprite,troop.x-pivotX,troop.y-pivotY,troop.size,1,true);
    }
    if(crew.length)paintLandingCraftLights(c,m,-pivotX,-pivotY);
    c.restore();
  }};
}

const dockhandRoute=makeCrewRoute([
  [.96,-.54,'hammer',1720],[.83,.58,'inspect',1600],[.41,.10,'idle',900]
],[1.45,0]);
function harbourVisible(){
  return worldPointVisible(...iso(harbourInnerPierX+1.6,harbourPierRow-.4),460);
}
function harbourActors(now,wallNow=Date.now()){
  if(!harbourVisible())return [];
  const boatTier=currentGunboatTier();
  const actors=[floatingHarbourActor(harbourShipBerth,harbourBoatDimensions[boatTier-1][0]*.55,harbourBoatView(now,boatTier))];
  if(!friendScene){
    shownResourceBoat=refreshDelivery(now,wallNow);
    if(shownResourceBoat)actors.push(resourceBoatActor(shownResourceBoat));
  }
  for(const berth of harbourBerthOrder){
    const craft=landingCraftAt(berth.id);
    if(!craft)continue;
    const level=landingCraftLevel(craft);
    const crew=qualityMode!=='low'||craft.squad?.type==='tank'?craftSquadSprites(craft.squad,level):[];
    actors.push(floatingHarbourActor(berth,landingCraftHullLength*landingCraftScale(level)[0]/2,
      harbourCraftView(craft,now,wallNow),crew));
    if(craft.buildEndsAt&&qualityMode!=='low'){
      const pose=crewPose(dockhandRoute,islandCharactersMove()?now+berth.id*1850:0);
      const hand=builderActor(berth.pierX,berth.y,.44,pose,1);
      hand.z=Math.max(hand.z,berth.pierX+berth.y+1.025);
      actors.push(hand);
    }
  }
  for(const [index,buoy] of harbourBuoys().entries()){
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
    return [x+(model.x+model.w/2)*buildingVisualScale,y+model.y*buildingVisualScale-16];
  }
  const [x,y]=iso(berth.x+1.37*buildingVisualScale,berth.y);
  return [x,y-25];
}

const harbourJobBerths=[...harbourBerths.map(berth=>berth.id),'gunboat'];
const harbourJobMarkersVisible=()=>!selection&&!editSession&&scale>=.26;
const harbourJobMarkerScale=()=>Math.max(.72,Math.min(1.5,1/Math.sqrt(scale)));
function harbourJobMarker(id,wallNow){
  const craft=vesselAt(id);
  if(!(craft?.buildEndsAt>wallNow))return null;
  const gunboat=id==='gunboat',upgrading=!!craft.upgradeTo;
  const seconds=gunboat?(gunboatUpgrades[craft.l-1]?.[3]??3):
    upgrading?landingCraftUpgrades[landingCraftLevel(craft)-1]?.[3]??landingCraftSeconds:landingCraftSeconds;
  const phase=constructionPhase(craft,seconds*1000,wallNow);
  const label=constructionLabel(phase);
  if(!gunboat){
    const [x,y]=berthMarkerPosition(harbourBerths.find(berth=>berth.id===id),craft);
    return {x,y,label,progress:phase.progress};
  }
  const [x,y]=iso(harbourShipBerth.x,harbourShipBerth.y);
  const model=modelSprite('harbourBoat',currentGunboatTier());
  return {x:x+(model.x+model.w/2)*buildingVisualScale,
    y:y+Math.min(model.y*buildingVisualScale-16,-35),label,progress:phase.progress};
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
  if(!friendScene&&!cargoPreview&&shownResourceBoat?.markerKeys.length&&harbourVisible())drawResourceBoatMarker(shownResourceBoat);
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
  if(!harbourVisible())return null;
  const wx=(sx-width/2)/scale-camera.x,wy=(sy-height/2)/scale-camera.y;
  const wallNow=Date.now();
  if(resourceBoatHit(shownResourceBoat,wx,wy))return 'resourceBoat';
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
    const [x,y]=iso(berth.x,berth.y),{model,pivot:[pivotX,pivotY],lift,roll}=harbourCraftView(craft,lastRenderTime,wallNow);
    const dx=(wx-x)/buildingVisualScale-pivotX,dy=(wy-y+lift)/buildingVisualScale-pivotY,
      sin=Math.sin(roll),cos=Math.cos(roll);
    const localX=pivotX+dx*cos+dy*sin,localY=pivotY-dx*sin+dy*cos;
    const crew=qualityMode!=='low'||craft.squad?.type==='tank'?craftSquadSprites(craft.squad,landingCraftLevel(craft)):[];
    if(spriteHit(model,localX,localY)||crew.some(({type,size,x,y})=>
      spriteHit(deckTroopSprite(type),(localX-x)/size,(localY-y)/size)))return berth.id;
  }
  const [bx,by]=iso(harbourShipBerth.x,harbourShipBerth.y);
  const {model,pivot:[pivotX,pivotY],lift,roll}=harbourBoatView(lastRenderTime,currentGunboatTier());
  const dx=(wx-bx)/buildingVisualScale-pivotX,dy=(wy-by+lift)/buildingVisualScale-pivotY,
    sin=Math.sin(roll),cos=Math.cos(roll);
  if(spriteHit(model,pivotX+dx*cos+dy*sin,pivotY-dx*sin+dy*cos))return 'gunboat';
  const [px,py]=grid(sx,sy+16*scale);
  if(harbourDecks().some(({x,y,left,right,back,front})=>
    px>=x+left&&px<=x+right&&py>=y+back&&py<=y+front))return 0;
  return null;
}
