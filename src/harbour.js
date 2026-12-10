const harbourBuoys=[{x:harbourPierX+3.34,y:harbourApproach.y-4.52},
  {x:harbourShipBerth.x+4.42,y:harbourShipBerth.y+harbourShipBerth.length}];
const harbourBerthOrder=[...harbourBerths].sort((a,b)=>a.x+a.y-b.x-b.y);
const craftWaterline=[[.02,-.39],[.31,-.59],[.75,-.68],[2.67,-.68],[3.15,-.54],[3.44,-.30],
  [3.44,.30],[3.15,.54],[2.67,.68],[.75,.68],[.31,.59],[.02,.39]];
const craftPivot=projectModel([1.70,0,0]);

function harbourWaterline(ctx,berth,pad=0){
  ctx.beginPath();
  for(const [index,[x,y]] of craftWaterline.entries()){
    const point=iso(berth.x+x+Math.sign(x-1.6)*pad,berth.y+y+Math.sign(y)*pad);
    if(index)ctx.lineTo(...point);else ctx.moveTo(...point);
  }
  ctx.closePath();
}

function drawHarbourWater(ctx,now){
  const [pierX,pierY]=iso(harbourPierX,harbourApproach.y);
  if(!worldPointVisible(pierX,pierY,250))return;
  const time=ambientMotion?now*.001:0;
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
    harbourWaterline(ctx,berth,.045);
    ctx.fillStyle=craft.buildEndsAt?'#1e4e6138':'#103f5057';ctx.fill();
    if(craft.buildEndsAt)continue;
    for(const side of [-1,1]){
      const shift=Math.sin(time*.60+berth.id*1.4)*.055;
      const start=iso(berth.x+.37,berth.y+side*(.64+shift));
      const mid=iso(berth.x+1.62,berth.y+side*(.91+shift));
      const end=iso(berth.x+3.18,berth.y+side*(.57+shift));
      const foam=ctx.createLinearGradient(...start,...end);
      foam.addColorStop(0,'#dbfef300');
      foam.addColorStop(.53,`rgba(218,254,244,${.33+Math.sin(time*.78+berth.id)*.08})`);
      foam.addColorStop(1,'#dbfef300');
      ctx.strokeStyle=foam;ctx.lineWidth=1.6;
      ctx.beginPath();ctx.moveTo(...start);ctx.quadraticCurveTo(...mid,...end);ctx.stroke();
    }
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

function harbourCraftView(berth,craft,now,wallNow){
  if(!craft.buildEndsAt)return {model:modelSprite('landingCraft'),...harbourCraftMotion(berth.id,now)};
  const phase=constructionPhase(craft,landingCraftSeconds*1000,wallNow);
  return {model:landingConstructionSprite(phase.step),lift:0,roll:0};
}

const deckSquadCache=new WeakMap();
function craftSquadSprites(squad){
  if(!squad)return [];
  if(deckSquadCache.has(squad))return deckSquadCache.get(squad);
  const {type,count}=squad,tank=type==='tank',double=count>5;
  const columns=double?2:1,rows=Math.ceil(count/columns);
  const sprite=landingTroopSprite(type,6),size=tank?.65:type==='gunner'?.68:.61;
  const crew=Array.from({length:count},(_,index)=>{
    const x=rows===1?1.49:.70+(Math.floor(index/columns)/(rows-1))*1.69;
    const y=double?(index%2?.25:-.25):0;
    const [px,py]=projectModel([x,y,.497]);
    return {sprite,size,x:px,y:py,depth:x+y};
  }).sort((a,b)=>a.depth-b.depth);
  deckSquadCache.set(squad,crew);
  return crew;
}

const dockhandRoute=makeCrewRoute([
  [.96,-.54,'hammer',1720],[.83,.58,'inspect',1600],[.41,.10,'idle',900]
],[1.45,0]);
function harbourActors(now,wallNow=Date.now()){
  const [pierX,pierY]=iso(harbourPierX,harbourApproach.y);
  if(!worldPointVisible(pierX,pierY,250))return [];
  const actors=[];
  for(const berth of harbourBerthOrder){
    const craft=landingCraftAt(berth.id);
    if(!craft)continue;
    const [x,y]=iso(berth.x,berth.y),[pivotX,pivotY]=craftPivot;
    const {model:m,lift,roll}=harbourCraftView(berth,craft,now,wallNow),crew=craftSquadSprites(craft.squad);
    actors.push({z:berth.x+berth.y+1.68,bounds:[x+m.x-5,y+m.y-32,x+m.x+m.w+5,y+m.y+m.h+6],paint(){
      c.save();
      c.translate(x+pivotX,y+pivotY-lift);c.rotate(roll);
      c.drawImage(m.cv,m.x-pivotX,m.y-pivotY,m.w,m.h);
      for(const troop of crew)paintVillager(c,troop.sprite,troop.x-pivotX,troop.y-pivotY,troop.size,1,true);
      c.restore();
    }});
    if(craft.buildEndsAt){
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

function berthMarkerPosition(berth){
  const [x,y]=iso(berth.x+1.37,berth.y);
  return [x,y-25];
}

function drawHarbourMarkers(wallNow){
  if(selection||editSession||scale<.26)return;
  const markerScale=Math.max(.72,Math.min(1.5,1/Math.sqrt(scale)));
  for(const berth of harbourBerths){
    const craft=landingCraftAt(berth.id);
    if(!craft?.buildEndsAt)continue;
    const [x,y]=berthMarkerPosition(berth);
    if(!worldPointVisible(x,y,22))continue;
    c.save();c.translate(x,y);c.scale(markerScale,markerScale);
    c.beginPath();c.ellipse(0,3,12,11,0,0,Math.PI*2);c.fillStyle='#153c4b71';c.fill();
    c.beginPath();c.arc(0,0,11,0,Math.PI*2);c.fillStyle='#c4ece7';c.fill();
    c.lineWidth=1.8;c.strokeStyle='#254956';c.stroke();
    c.strokeStyle='#285462';c.lineWidth=2.05;c.lineCap='round';
    c.beginPath();c.moveTo(0,-5);c.lineTo(0,0);c.lineTo(4,2.5);
    c.stroke();
    if(scale>=.56){
      const phase=constructionPhase(craft,landingCraftSeconds*1000,wallNow);
      const label=constructionLabel(phase);
      c.font='800 10px Nunito, system-ui';c.textAlign='center';
      const w=c.measureText(label).width+15;
      c.lineWidth=1.2;roundBox(c,-w/2,-35,w,18,5,'#234944','#d2af6c');
      c.fillStyle='#fff0d4';c.fillText(label,0,-23);
    }
    c.restore();
  }
}

function harbourHit(sx,sy){
  const [pierX,pierY]=iso(harbourPierX,harbourApproach.y);
  if(!worldPointVisible(pierX,pierY,250))return null;
  const wx=(sx-width/2)/scale-camera.x,wy=(sy-height/2)/scale-camera.y;
  const [pivotX,pivotY]=craftPivot,wallNow=Date.now();
  // The frontmost occupied berth is painted last.
  for(let index=harbourBerthOrder.length-1;index>=0;index--){
    const berth=harbourBerthOrder[index];
    const craft=landingCraftAt(berth.id);
    if(!craft)continue;
    if(craft.buildEndsAt&&scale>=.26&&!editSession&&!selection){
      const [x,y]=berthMarkerPosition(berth),distance=Math.hypot(wx-x,wy-y);
      if(distance<12*Math.max(.72,Math.min(1.5,1/Math.sqrt(scale))))return berth.id;
    }
    const [x,y]=iso(berth.x,berth.y),{model,lift,roll}=harbourCraftView(berth,craft,lastRenderTime,wallNow);
    const dx=wx-x-pivotX,dy=wy-y-pivotY+lift,sin=Math.sin(roll),cos=Math.cos(roll);
    const localX=pivotX+dx*cos+dy*sin,localY=pivotY-dx*sin+dy*cos;
    if(spriteHit(model,localX,localY)||craftSquadSprites(craft.squad).some(({sprite,size,x,y})=>
      spriteHit(sprite,(localX-x)/size,(localY-y)/size)))return berth.id;
  }
  const [px,py]=grid(sx,sy+16*scale);
  if(px>=harbourApproach.x-.24&&px<=harbourPierX+1.24&&Math.abs(py-harbourApproach.y)<.72)return 0;
  if(harbourDocks.some(dock=>px>=dock.x&&px<=dock.x+1.38&&Math.abs(py-dock.y)<.86))return 0;
  return null;
}
