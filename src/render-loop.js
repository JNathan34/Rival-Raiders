let renderRequest=0,lastRenderTime=0,lastWorldKey='',sceneList=[];
let markedId=null,markedAt=0;
// Composite the static scenery on a software surface so wide views don't depend
// on the GPU keeping every transparent scenery tile resident at once.
const screenLandscape=$('landscape'),sc=screenLandscape.getContext('2d',{willReadFrequently:true});
const waterCanvas=$('water'),waterContext=waterCanvas.getContext('2d',{alpha:false});
const WATER_FRAME_INTERVAL=1000/60;
let waterViewKey='',lastWaterTime=-Infinity;
let screenLandscapeKey='',visibleSceneKey='',visibleSceneCache=[];
const rotorTypes=new Set(['windmill','lumber']);
const scanningDefenses=new Set(['cannon','mortar','machinegun','flamethrower','rocketlauncher','emplauncher']),scanningSprites=new Map();
function usesScanningModel(type){return type==='radar'||scanningDefenses.has(type);}
const rotorSources=new Map(),rotorFrames=new Map(),sceneBuckets=new Map(),bucketSignatures=new Map();
const BUCKET_W=256,BUCKET_H=192;
const sceneryTiles=new Map(),SCENERY_CACHE_LIMIT=64*1024*1024,TILE_GUTTER=2;
const canSnapshotTiles=typeof OffscreenCanvas!=='undefined'&&typeof OffscreenCanvas.prototype.transferToImageBitmap==='function';
let sceneryTileBytes=0,sceneryTileClock=0,sceneryTileBuilds=0;
screenLandscape.addEventListener('contextrestored',()=>{
  screenLandscapeKey='';
  resumeRendering();
});
function size(){
  const oldWidth=width,oldFit=fit,nextWidth=canvas.clientWidth,nextHeight=canvas.clientHeight;
  if(!nextWidth||!nextHeight)return;
  width=nextWidth;height=nextHeight;
  dpr=Math.min(qualityMode==='low'?1:qualityMode==='balanced'?1.5:2,devicePixelRatio||1,Math.sqrt(5500000/(width*height)));
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  screenLandscape.width=canvas.width;screenLandscape.height=canvas.height;screenLandscapeKey='';
  waterCanvas.width=canvas.width;waterCanvas.height=canvas.height;waterViewKey='';
  fit=Math.max(.26,Math.min(width/1200,height/760));
  scale=oldWidth?Math.max(fit*.20,Math.min(fit*4,scale*(fit/oldFit))):fit*(width<600&&height>width?1.65:1.05);
  visibleSceneKey='';dirty=true;
}
new ResizeObserver(size).observe(canvas);size();
function currentWorldKey(){
  return [qualityMode,typeof worldRevision==='undefined'?0:worldRevision,state.landmarkSite,state.coastalStart,editSession?.revision||0,moving?.id||'',worldBuildings().map(b=>[b.id,b.type,b.x,b.y,b.l,b.r||0,!!b.stored,!!b.buildEndsAt,!!b.upgradeTo].join(',')).join(';'),state.cleared.join(';')].join('|');
}
function sceneModel(o,mode='full',sample=4){return typeof objectModelSprite==='function'?objectModelSprite(o,mode,sample):modelSprite(o.type,o.l,mode,sample);}
function objectBounds(o){
  const [x,groundY]=iso(o.x,o.y),y=groundY-(o.lift||0),m=sceneModel(o,'full',4),factor=o.s||1,sh=m.shadow;
  const left=x+m.x*factor,top=y+16+(m.y-16)*factor;
  const bounds={left:Math.min(left,x+(sh?.x||0)*factor),top,
    right:Math.max(left+m.w*factor,x+((sh?.x||0)+(sh?.w||0))*factor),
    bottom:Math.max(top+m.h*factor,y+16+((sh?.y||0)-16+(sh?.h||0))*factor)};
  if(o.building&&buildingPlotKind(o.type,o.l)){
    const plot=types[o.type].size*32;
    bounds.left=Math.min(bounds.left,x-plot);bounds.right=Math.max(bounds.right,x+plot);
    bounds.top=Math.min(bounds.top,y);bounds.bottom=Math.max(bounds.bottom,y+plot);
  }
  if(o.building?.buildEndsAt){
    bounds.left-=34;bounds.right+=34;bounds.top-=52;bounds.bottom+=18;
  }else if(o.building&&usesScanningModel(o.type)){
    bounds.left-=12;bounds.right+=12;bounds.top-=8;bounds.bottom+=8;
  }
  return bounds;
}
function sceneObjects(){
  const key=currentWorldKey();
  if(key!==lastWorldKey){
    lastWorldKey=key;sceneryKey='';visibleSceneKey='';sceneBuckets.clear();bucketSignatures.clear();
    sceneList=[...objects(),...environmentObjects()].sort((a,b)=>a.z-b.z||a.x-b.x||(a.decor?-1:1));
    for(let index=0;index<sceneList.length;index++){
      const o=sceneList[index];o._sceneIndex=index;o._bounds=objectBounds(o);
      o._visualKey=[o.type,o.x,o.y,o.l,o.s||1,o.lift||0,o.building?.id||'',o.building?.r||0,!!o.building?.buildEndsAt,!!o.building?.upgradeTo,JSON.stringify(o.options||{})].join(',');
      const q=o._bounds;
      for(let bx=Math.floor((q.left-TILE_GUTTER)/BUCKET_W);bx<=Math.floor((q.right+TILE_GUTTER)/BUCKET_W);bx++)for(let by=Math.floor((q.top-TILE_GUTTER)/BUCKET_H);by<=Math.floor((q.bottom+TILE_GUTTER)/BUCKET_H);by++){
        const key=bx+','+by;if(!sceneBuckets.has(key))sceneBuckets.set(key,[]);sceneBuckets.get(key).push(o);
      }
    }
    for(const [bucket,list] of sceneBuckets)bucketSignatures.set(bucket,list.map(o=>o._visualKey).join('|'));
  }
  return sceneList;
}
function visibleSceneObjects(list=sceneObjects()){
  const key=lastWorldKey+'|'+[width,height,scale,camera.x,camera.y].join(',');
  if(key===visibleSceneKey)return visibleSceneCache;
  visibleSceneKey=key;const view=worldViewBounds(75),found=new Set();
  for(let bx=Math.floor(view.left/BUCKET_W);bx<=Math.floor(view.right/BUCKET_W);bx++)for(let by=Math.floor(view.top/BUCKET_H);by<=Math.floor(view.bottom/BUCKET_H);by++)for(const o of sceneBuckets.get(bx+','+by)||[]){const b=o._bounds;if(b.right>=view.left&&b.left<=view.right&&b.bottom>=view.top&&b.top<=view.bottom)found.add(o);}
  visibleSceneCache=[...found].sort((a,b)=>a._sceneIndex-b._sceneIndex);return visibleSceneCache;
}
function drawSceneGround(list,ctx){
  for(const o of list)drawBuildingGround(o,ctx);
  for(const o of list)shadow(o,ctx);
}
function hasBuildingActor(o){return o.building&&(o.building.buildEndsAt||usesScanningModel(o.type));}
function drawScene(list,ctx=c){
  drawSceneGround(list,ctx);
  for(const o of list)if(!hasBuildingActor(o))drawObjectModel(o,ctx);
}
function scenerySample(){
  const pixels=scale*dpr;
  let sample=qualityMode==='low'?1:qualityMode==='balanced'?(pixels>1.15?2:1):pixels>3.25?4:pixels>2.2?3:pixels>1.1?2:1;
  const v=worldViewBounds(1);let visibleTiles=0;
  for(let by=Math.floor(v.top/BUCKET_H);by<=Math.floor(v.bottom/BUCKET_H);by++)for(let bx=Math.floor(v.left/BUCKET_W);bx<=Math.floor(v.right/BUCKET_W);bx++)if(sceneBuckets.has(bx+','+by))visibleTiles++;
  // A very large desktop must not continually evict tiles it still displays.
  // Reserve room for the whole-island preview and choose a detail tier that fits.
  while(sample>1&&visibleTiles*(BUCKET_W+TILE_GUTTER*2)*(BUCKET_H+TILE_GUTTER*2)*sample*sample*4>SCENERY_CACHE_LIMIT*.72)sample--;
  return sample;
}
function sceneryTile(bx,by,sample){
  const objects=sceneBuckets.get(bx+','+by);if(!objects?.length)return null;
  const bucket=bx+','+by,id=bucket+':'+sample,signature=bucketSignatures.get(bucket);
  const tile=sceneryTiles.get(id);
  if(tile&&tile.signature===signature){tile.used=++sceneryTileClock;return tile;}
  if(tile)releaseSceneryTile(id,tile);
  const w=(BUCKET_W+TILE_GUTTER*2)*sample,h=(BUCKET_H+TILE_GUTTER*2)*sample,bytes=w*h*4;
  trimSceneryTiles(SCENERY_CACHE_LIMIT-bytes);
  let surface=canSnapshotTiles?new OffscreenCanvas(w,h):null;
  let ctx=surface?.getContext('2d',{willReadFrequently:true});
  if(!ctx){
    surface=document.createElement('canvas');surface.width=w;surface.height=h;
    ctx=surface.getContext('2d',{willReadFrequently:true});
  }
  if(!ctx)return;
  ctx.scale(sample,sample);ctx.translate(-bx*BUCKET_W+TILE_GUTTER,-by*BUCKET_H+TILE_GUTTER);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  drawScene(objects,ctx);
  if(ctx.isContextLost?.())return;
  // Keep a finished image so the overview never samples a live tile surface.
  const image=surface.transferToImageBitmap?.()||surface;
  const entry={image,sample,signature,used:++sceneryTileClock,bytes};
  sceneryTileBytes+=bytes;sceneryTiles.set(id,entry);sceneryTileBuilds++;
  return entry;
}
function releaseSceneryTile(key,tile){
  sceneryTiles.delete(key);
  sceneryTileBytes-=tile.bytes;
  tile.image.close?.();
}
function trimSceneryTiles(limit){
  if(sceneryTileBytes<=limit)return;
  // Keep the compact overview tier whenever possible.
  const oldest=[...sceneryTiles.entries()].sort((a,b)=>(a[1].sample===1)-(b[1].sample===1)||a[1].used-b[1].used);
  for(const [key,tile]of oldest){if(sceneryTileBytes<=limit)break;releaseSceneryTile(key,tile);}
}
function paintSceneryTiles(ctx){
  const v=worldViewBounds(1),sample=scenerySample();
  let ready=true;
  for(let by=Math.floor(v.top/BUCKET_H);by<=Math.floor(v.bottom/BUCKET_H);by++)for(let bx=Math.floor(v.left/BUCKET_W);bx<=Math.floor(v.right/BUCKET_W);bx++){
    const tile=sceneryTile(bx,by,sample);
    if(tile===undefined)ready=false;
    if(!tile)continue;
    const detail=tile.sample;
    paintTile(ctx,tile.image,TILE_GUTTER*detail,TILE_GUTTER*detail,BUCKET_W*detail,BUCKET_H*detail,bx*BUCKET_W,by*BUCKET_H,BUCKET_W,BUCKET_H);
  }
  return ready;
}
function paintTile(ctx,tile,sx,sy,sw,sh,x,y,w,h){
  // Adjacent images share the same physical pixel boundary at fractional pan and zoom.
  const scalePixels=scale*dpr,ox=(width/2+camera.x*scale)*dpr,oy=(height/2+camera.y*scale)*dpr;
  const left=Math.round(ox+x*scalePixels),top=Math.round(oy+y*scalePixels);
  const right=Math.round(ox+(x+w)*scalePixels),bottom=Math.round(oy+(y+h)*scalePixels);
  if(right>left&&bottom>top)ctx.drawImage(tile,sx,sy,sw,sh,left,top,right-left,bottom-top);
}
function paintTerrainView(ctx){
  if(terrainCoastalStart!==state.coastalStart)buildTerrain();
  const v=worldViewBounds(2);
  for(const {tile,w,h,gutter,x,y} of terrainTiles){
    const dw=w/TERRAIN_SAMPLE,dh=h/TERRAIN_SAMPLE;
    if(x>v.right||y>v.bottom||x+dw<v.left||y+dh<v.top)continue;
    paintTile(ctx,tile,gutter,gutter,w,h,x,y,dw,dh);
  }
}
function paintStaticLandscape(live,list,mark=null){
  const gridVisible=!!(editSession||selection);
  const key=lastWorldKey+'|'+[width,height,dpr,scale,camera.x,camera.y,live,gridVisible,editSession?.pathTool,selection,pending||hover,placement?.path,live?'':mark?.id].join(',');
  if(key===screenLandscapeKey||sc.isContextLost?.())return;
  sc.setTransform(1,0,0,1,0,0);sc.clearRect(0,0,screenLandscape.width,screenLandscape.height);
  sc.imageSmoothingEnabled=true;sc.imageSmoothingQuality='high';
  paintTerrainView(sc);
  sc.save();
  sc.setTransform(dpr,0,0,dpr,0,0);
  sc.translate(width/2,height/2);sc.scale(scale,scale);sc.translate(camera.x,camera.y);
  paintVillagePaths(sc);
  if(gridVisible){drawPlacementGrid(sc);drawPlacementFootprint(sc);}
  if(live)drawSceneGround(list,sc);
  else if(mark)drawSelectionGround(sc,mark);
  sc.restore();
  screenLandscapeKey=live||paintSceneryTiles(sc)?key:'';
}
const foliageWind={
  palm:[.010,.50],tree:[.011,.57],pine:[.008,.46],shrub:[.028,.63],
  grass:[.069,.84],duneGrass:[.050,.73],flowers:[.041,.68],farm:[.027,.73]
};
function liveSceneryEnabled(){
  return qualityMode!=='low'&&scale>=(qualityMode==='balanced'?.58:.33)&&scale>=fit*.71;
}
function foliageBend(type,x,y,now){
  const wind=foliageWind[type];
  if(!wind||!ambientMotion||now===null)return 0;
  const [strength,speed]=wind,time=now*.001,phase=x*.41+y*.31;
  return strength*(Math.sin(time*speed+phase)*.75+Math.sin(time*.22+phase*.43)*.25);
}
function drawFoliage(o,now,part='full',ctx=c,alpha=1){
  const m=sceneModel(o,part),[x,y]=iso(o.x,o.y),s=o.s||1;
  const pivot=part==='crops'?31:16,bend=foliageBend(o.type,o.x,o.y,now);
  ctx.save();ctx.translate(x,y+pivot-(o.lift||0));ctx.globalAlpha=alpha;
  if(bend)ctx.transform(1,0,bend,1,0,0);
  ctx.scale(s,s);ctx.drawImage(m.cv,m.x,m.y-pivot,m.w,m.h);ctx.restore();
}
function drawLiveScenery(now,list,actors,freeBuilders){
  let next=0;
  for(const o of list){
    while(next<actors.length&&actorBefore(actors[next],o))actors[next++].paint();
    if(hasBuildingActor(o))continue;
    const inUse=!!o.building;
    if(ambientMotion&&Object.hasOwn(foliageWind,o.type)&&!o.building)drawFoliage(o,now);
    else drawObjectModel(o,c,inUse?now:null);
    if(inUse&&o.type==='tower'&&qualityMode!=='low')drawWatchtowerGuard(now,o);
    if(inUse&&rotorTypes.has(o.type))drawRotor(now,o);
    if(o.building&&freeBuilders!==null)drawUpgradeSign(o.building,freeBuilders);
  }
  while(next<actors.length)actors[next++].paint();
}
function actorBefore(actor,o){
  return actor.z<o.z||actor.z===o.z&&actor.sceneIndex!==undefined&&actor.sceneIndex<o._sceneIndex;
}
function rotorFacesAt(type,level,now){
    const time=ambientMotion?now:0,key=type+':'+level,previous=rotorFrames.get(key);
    if(previous?.time===time)return previous.faces;
    if(type==='lumber'){
      const faces=buildingRotor(type,level,time*.004).map(face=>({...face,color:'rgb('+daylightRgb(type,face.color).join(',')+')'})).sort((a,b)=>a.d-b.d);
      rotorFrames.set(key,{time,faces});return faces;
    }
    if(!rotorSources.has(key)){
      const faces=buildingRotor(type,level,0).map(face=>({...face,color:'rgb('+daylightRgb(type,face.color).join(',')+')'}));
      rotorSources.set(key,{faces,pivot:buildingRotorPivot(type)});
    }
    const source=rotorSources.get(key),p=source.pivot.position;
    const angle=time*(type==='windmill'?.00038:.00055),s=Math.sin(angle),co=Math.cos(angle);
    const faces=source.faces.map(f=>{const points=f.p.map(v=>{
      const dx=v[0]-p[0],dy=v[1]-p[1],dz=v[2]-p[2];
      return source.pivot.axis==='y'?[p[0]+dx*co-dz*s,v[1],p[2]+dx*s+dz*co]:[v[0],p[1]+dy*co-dz*s,p[2]+dy*s+dz*co];
    });return {p:points,color:f.color,d:points.reduce((n,v)=>n+v[0]+v[1]+v[2]*.8,0)/points.length+(f.bias||0)};}).sort((a,b)=>a.d-b.d);
    rotorFrames.set(key,{time,faces});return faces;
}
function drawRotor(now,o){
  const still=o.building.buildEndsAt?0:now,faces=rotorFacesAt(o.type,o.l,still),[a,b]=iso(o.x,o.y);
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const face of faces){const points=face.p.map(v=>{const [x,y]=projectModel(v);x0=Math.min(x0,a+x);x1=Math.max(x1,a+x);y0=Math.min(y0,b+y);y1=Math.max(y1,b+y);return [a+x,b+y];});poly(c,points,face.color);}
  return [x0,y0,x1,y1];
}
function drawAnimatedParts(now,list){
  for(let index=0;index<list.length;index++){
    const o=list[index];if(!o.building||hasBuildingActor(o))continue;
    if(o.type==='tower'){
      if(qualityMode!=='low')repaintForeground(list,index+1,...drawWatchtowerGuard(now,o));
      continue;
    }
    if(!rotorTypes.has(o.type))continue;
    repaintForeground(list,index+1,...drawRotor(now,o));
  }
}
function repaintForeground(list,start,x0,y0,x1,y1){
  // Cached scenery displays beneath the animation canvas. Restore only the
  // overlapping foreground pieces so moving parts can pass behind them.
  c.save();c.beginPath();c.rect(x0-1,y0-1,x1-x0+2,y1-y0+2);c.clip();
  for(let i=start;i<list.length;i++){
    const front=list[i],b=front._bounds;
    if(hasBuildingActor(front)||b.left>x1||b.right<x0||b.top>y1||b.bottom<y0)continue;
    drawObjectModel(front,c);
  }
  c.restore();
}
function drawCachedActors(list,actors){
  let index=0;
  for(const actor of actors){
    actor.paint();
    while(index<list.length&&!actorBefore(actor,list[index]))index++;
    if(index<list.length)repaintForeground(list,index,...actor.bounds);
  }
}
const defenseLookStops=[[0,0],[.27,0],[.44,1],[.59,1],[.77,-.65],[.87,-.65],[1,0]];
function defenseYaw(type,x,y,now){
  if(!ambientMotion)return 0;
  const period=11200+rand(x,y,397)*3800;
  const t=(now/period+rand(x,y,395))%1,side=rand(x,y,399)>.5?1:-1;
  const amplitude=type==='cannon'?.36:.30;
  for(let i=1;i<defenseLookStops.length;i++){
    const [end,to]=defenseLookStops[i];
    if(t>end)continue;
    const [start,from]=defenseLookStops[i-1];
    return amplitude*side*(from+(to-from)*smoothStep((t-start)/(end-start)));
  }
  return 0;
}
function scanningSprite(o,now){
  const increment=Math.PI/100;
  const angle=o.type==='radar'
    ?(islandCharactersMove()? .59*Math.sin(now*2*Math.PI/18000):0)
    :defenseYaw(o.type,o.x,o.y,now);
  const yaw=Math.round(angle/increment)*increment;
  if(!yaw)return objectModelSprite(o);
  const sample=scale*dpr>2.7?4:3,options={...objectModelOptions(o),yaw};
  const model=modelSprite(o.type,o.l,'full',sample,options,scanningSprites);
  if(scanningSprites.size>96)scanningSprites.delete(scanningSprites.keys().next().value);
  return model;
}
function scanningActor(o,now,freeBuilders){
  const m=scanningSprite(o,now),[x,y]=iso(o.x,o.y),left=x+m.x,top=y+m.y;
  return {z:o.z,sceneIndex:o._sceneIndex,bounds:[left,top,left+m.w,top+m.h],
    paint(){
      c.drawImage(m.cv,left,top,m.w,m.h);
      if(freeBuilders!==null)drawUpgradeSign(o.building,freeBuilders);
    }};
}
function drawUpgradeSign(b,freeBuilders){
  if(b.id===activeB?.id)return null;
  const status=upgradeSignState(b,freeBuilders);
  if(!status)return;
  const size=types[b.type].size;
  const [x,y]=iso(b.x+size*.92,b.y+size*.80);
  return paintUpgradeSign(x,y,status);
}
const upgradeSignScale=()=>Math.max(.68,Math.min(1.55,1/Math.sqrt(scale)));
function paintUpgradeSign(x,y,status){
  const factor=upgradeSignScale();
  const ready=status==='ready';
  c.save();
  c.translate(x,y);
  c.scale(factor,factor);
  c.fillStyle='#343b3260';
  c.beginPath();c.ellipse(0,-.5,5,2,0,0,Math.PI*2);c.fill();
  c.lineWidth=1.3;
  roundBox(c,-2.3,-13,4.6,13,1.4,'#9d754a','#63492f');
  roundBox(c,-10,-22,20,16,3.2,'#fff2d0','#694b32');
  poly(c,[[0,-20],[6,-13.6],[3,-13.6],[3,-8.8],[-3,-8.8],[-3,-13.6],[-6,-13.6]],ready?'#486e2f':'#657177');
  poly(c,[[0,-18.4],[4,-14.6],[2,-14.6],[2,-10],[-2,-10],[-2,-14.6],[-4,-14.6]],ready?'#98d755':'#b3b9b8');
  c.restore();
  return [x-11*factor,y-23*factor,x+11*factor,y+2.5*factor];
}
function drawCachedUpgradeSigns(list,freeBuilders){
  if(freeBuilders===null)return;
  for(let i=0;i<list.length;i++){
    const b=list[i].building;
    if(!b)continue;
    const bounds=drawUpgradeSign(b,freeBuilders);
    if(bounds)repaintForeground(list,i+1,...bounds);
  }
}
const watchPosts=[
  {x:.36,y:.57,look:-1,wait:4100,walk:1150},
  {x:.59,y:.61,look:1,wait:2700,walk:940},
  {x:.56,y:.40,look:1,wait:4900,walk:1300},
  {x:.59,y:.61,look:-1,wait:1850,walk:1150},
  {x:.36,y:.57,look:1,wait:2650,walk:1380},
  {x:.56,y:.40,look:-1,wait:3350,walk:1380}
];
const watchCycle=watchPosts.reduce((total,post)=>total+post.wait+post.walk,0);
function watchtowerPose(now,x,y){
  let time=islandCharactersMove()?(now+rand(x,y,451)*watchCycle)%watchCycle:0;
  for(let i=0;i<watchPosts.length;i++){
    const from=watchPosts[i];
    if(time<from.wait){
      const watching=time>from.wait*.42&&time<from.wait*.82;
      const headTurn=watching?.56*Math.sin((time/from.wait-.42)/.4*Math.PI):0;
      const heading=from.look===1?-headTurn:Math.PI/2+headTurn;
      return {x:from.x,y:from.y,heading,activity:watching?'look':'idle',frame:0};
    }
    time-=from.wait;
    if(time<from.walk){
      const to=watchPosts[(i+1)%watchPosts.length],t=time/from.walk;
      const pace=t*t*(3-2*t),dx=to.x-from.x,dy=to.y-from.y;
      return {x:from.x+dx*pace,y:from.y+dy*pace,heading:Math.atan2(dy,dx),activity:'walk',frame:Math.floor(t*villagerFrames)};
    }
    time-=from.walk;
  }
}
const watchGuardLayer=document.createElement('canvas'),watchGuardSample=4;
const watchGuardWidth=32,watchGuardHeight=39,watchGuardLeft=-16,watchGuardTop=-33;
watchGuardLayer.width=watchGuardWidth*watchGuardSample;
watchGuardLayer.height=watchGuardHeight*watchGuardSample;
const watchGuardContext=watchGuardLayer.getContext('2d');
watchGuardContext.scale(watchGuardSample,watchGuardSample);
watchGuardContext.translate(-watchGuardLeft,-watchGuardTop);
function drawWatchtowerGuard(now,o){
  const [x,y]=iso(o.x,o.y),pose=watchtowerPose(now,o.x,o.y);
  return compositeWatchtowerGuard(c,pose,o.l,objectModelSprite(o,'watch-cover',watchGuardSample),x,y,o.l>=16?1:0);
}
function compositeWatchtowerGuard(ctx,pose,level,mask,x,y,variant){
  const [px,py]=projectModel([pose.x,pose.y,watchtowerDeckHeight(level)]);
  const left=x+px+watchGuardLeft,top=y+py+watchGuardTop,g=watchGuardContext;
  g.clearRect(watchGuardLeft,watchGuardTop,watchGuardWidth,watchGuardHeight);
  paintWatchtowerGuard(g,pose,variant);
  g.globalCompositeOperation='destination-out';
  g.drawImage(mask.cv,mask.x-px,mask.y-py,mask.w,mask.h);
  g.globalCompositeOperation='source-over';
  ctx.drawImage(watchGuardLayer,left,top,watchGuardWidth,watchGuardHeight);
  return [left,top,left+watchGuardWidth,top+watchGuardHeight];
}
function paintWatchtowerGuard(ctx,pose,variant){
  if(pose.armed){
    const walking=pose.activity==='walk'?pose.frame:-1;
    const shot=pose.recoil?6+Math.floor((1-pose.recoil)*4):-1;
    paintVillager(ctx,landingTroopFrame('nyx',pose.heading,walking,shot),0,0,.79);
    return;
  }
  const sprite=villagerSprite('guard',variant,pose.heading,pose.activity,pose.frame);
  paintVillager(ctx,sprite,0,0,.87);
}
function paintWaterLayer(now){
  const harbour=ambientMotion?'':state.landingCraft.map(craft=>craft.berth+':'+!!craft.buildEndsAt).join(',');
  const viewKey=[camera.x,camera.y,scale,qualityMode,ambientMotion,harbourTier(),harbour].join('|');
  // Refresh immediately during camera movement. At rest the background waves
  // can share a frame while the village and its controls follow the display.
  if(viewKey===waterViewKey&&(!ambientMotion||now-lastWaterTime<WATER_FRAME_INTERVAL-.5))return;
  waterViewKey=viewKey;lastWaterTime=now;
  waterContext.setTransform(dpr,0,0,dpr,0,0);drawWater(now);
  waterContext.save();waterContext.translate(width/2,height/2);waterContext.scale(scale,scale);waterContext.translate(camera.x,camera.y);
  drawWaterDetails(waterContext,ambientMotion?now:0);drawIsletWater(waterContext,now);
  if(qualityMode!=='low')drawSwimmingWildlife(waterContext,now);
  drawHarbourWater(waterContext,now);waterContext.restore();
}
function draw(now){
  renderRequest=0;
  if(!villageRunning||villagePaused||document.hidden||!worldReady||
      typeof ArchipelagoView!=='undefined'&&ArchipelagoView.opened()||
      typeof BattleView!=='undefined'&&BattleView.opened())return;
  lastRenderTime=now;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);
  c.setTransform(dpr,0,0,dpr,0,0);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  paintWaterLayer(now);
  const all=sceneObjects(),list=visibleSceneObjects(all),live=liveSceneryEnabled(),wallNow=Date.now();
  const mark=selectedFootprint(),markId=mark?.id||null;
  if(markId!==markedId){markedId=markId;markedAt=now;}
  const freeBuilders=editSession||selection?null:builderInfo().free;
  const beach=qualityMode==='low'?[]:beachActors(now);
  const actors=[...beach,...villageActors(now),...clearingActors(now),...harbourActors(now,wallNow),...constructionDustActors(now)],building=movingBuildingActor(now,wallNow);
  for(const o of list){
    if(o.building?.buildEndsAt)actors.push(...constructionActors(o,now,wallNow));
    else if(hasBuildingActor(o))actors.push(scanningActor(o,now,live?freeBuilders:null));
    else if(o.building&&o.type==='quarry')actors.push(...quarryWorkActors(o));
  }
  if(building)actors.push(building);
  actors.sort((a,b)=>a.z-b.z||(a.sceneIndex??all.length)-(b.sceneIndex??all.length));
  paintStaticLandscape(live,list,mark);
  c.save();c.translate(width/2,height/2);c.scale(scale,scale);c.translate(camera.x,camera.y);
  drawPathPreview(c);
  if(live){
    if(mark){
      const progress=ambientMotion&&!reducedMotion.matches?smoothStep(Math.max(0,Math.min(1,(now-markedAt)/230))):1;
      drawSelectionGround(c,mark,progress);
    }
    drawLiveScenery(now,list,actors,freeBuilders);
  }else{drawAnimatedParts(now,list);drawCachedActors(list,actors);drawCachedUpgradeSigns(list,freeBuilders);}
  drawHarbourMarkers(wallNow,freeBuilders);
  if(typeof drawInteractionOverlay==='function')drawInteractionOverlay(now,list,wallNow);
  drawAtmosphere(now);drawSeaFog(now);c.restore();
  if(typeof drawResourceEffects==='function'&&UI.resourceTarget)drawResourceEffects(now);
  UI.positionSpot?.();dirty=false;
  renderRequest=requestAnimationFrame(draw);
}
function resumeRendering(){if(villageRunning&&!villagePaused&&!document.hidden&&worldReady&&!renderRequest)renderRequest=requestAnimationFrame(draw);}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(renderRequest);renderRequest=0;}else resumeRendering();});
function warmWorld(){
  const landscapeModels=['tree','pine','rock','grass','flowers','shrub','palm','duneGrass','offshoreIslet'];
  const wildlifeTypes=new Set([...shoreWildlife,...swimmingWildlife].map(animal=>animal.type));
  const jobs=[...new Set([...Object.keys(types).filter(activeBuildingType).map(type=>type+':1'),...worldBuildings().filter(b=>!b.stored).map(b=>b.type+':'+b.l)]),...landscapeModels.flatMap(k=>[1,2,3].map(v=>k+':'+v)),...[...wildlifeTypes].map(k=>k+':1'),...Object.entries(harbourModels).map(([type,variants])=>type+':'+Math.min(harbourTier(),variants.length)),'seaRuin:1'];
  let done=0,tiles=null,tileIndex=0;
  const bar=$('loadProgress'),percent=$('loadingPercent');
  const progress=value=>{
    const amount=Math.round(value);
    if(bar)bar.value=amount;
    if(percent){percent.hidden=false;if(percent.textContent!==amount+'%')percent.textContent=amount+'%';}
  };
  function step(){
    const job=jobs[done];
    if(job){const [type,level]=job.split(':');if(Object.hasOwn(types,type))art(type,Number(level));else modelSprite(type,Number(level));done++;progress(done/jobs.length*43);requestAnimationFrame(step);return;}
    if(!tiles){
      buildTerrain();sceneObjects();progress(48);
      tiles=[...sceneBuckets.keys()].map(key=>[...key.split(',').map(Number),1]);
      const v=worldViewBounds(1),sample=scenerySample();
      if(sample>1)for(let by=Math.floor(v.top/BUCKET_H);by<=Math.floor(v.bottom/BUCKET_H);by++)for(let bx=Math.floor(v.left/BUCKET_W);bx<=Math.floor(v.right/BUCKET_W);bx++)if(sceneBuckets.has(bx+','+by))tiles.push([bx,by,sample]);
      requestAnimationFrame(step);return;
    }
    if(tileIndex<tiles.length){sceneryTile(...tiles[tileIndex++]);progress(48+tileIndex/tiles.length*51);requestAnimationFrame(step);return;}
    progress(100);worldReady=true;
    finishVillageLoading();
  }
  requestAnimationFrame(step);
}
