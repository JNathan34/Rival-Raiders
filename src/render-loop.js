let renderRequest=0,lastRenderTime=0,lastWorldKey='',sceneList=[];
// The island is larger than a phone's texture budget at 2x. Only the terrain has
// a world-sized cache. Small scenery tiles retain sharp models while panning;
// the fixed cache budget prevents exploring the island from growing memory.
const screenLandscape=$('landscape'),sc=screenLandscape.getContext('2d');
const waterCanvas=$('water'),waterContext=waterCanvas.getContext('2d');
let screenLandscapeKey='',visibleSceneKey='',visibleSceneCache=[];
const rotorTypes=new Set(['windmill','lumber']);
const rotorSources=new Map(),rotorFrames=new Map(),sceneBuckets=new Map(),lockedSpriteCache=new Map();
const BUCKET_W=256,BUCKET_H=192;
const sceneryTiles=new Map(),SCENERY_CACHE_LIMIT=64*1024*1024,TILE_GUTTER=2;
let sceneryTileBytes=0,sceneryTileClock=0,sceneryTileBuilds=0;
function size(){
  const oldWidth=width,oldFit=fit;
  width=canvas.clientWidth;height=canvas.clientHeight;dpr=Math.min(2,devicePixelRatio||1);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  screenLandscape.width=canvas.width;screenLandscape.height=canvas.height;screenLandscapeKey='';
  waterCanvas.width=canvas.width;waterCanvas.height=canvas.height;
  fit=Math.max(.26,Math.min(width/1200,height/760));
  scale=oldWidth?Math.max(fit*.20,Math.min(fit*4,scale*(fit/oldFit))):fit*(width<600&&height>width?1.65:1.05);
  visibleSceneKey='';dirty=true;
}
new ResizeObserver(size).observe(canvas);size();
function currentWorldKey(){
  return [qualityMode,typeof worldRevision==='undefined'?0:worldRevision,editSession?.revision||0,moving?.id||'',state.unlocked.join(';'),worldBuildings().map(b=>[b.id,b.type,b.x,b.y,b.l,b.r||0,!!b.stored,!!b.buildEndsAt,!!b.upgradeTo].join(',')).join(';'),state.cleared.join(';')].join('|');
}
function sceneModel(o,mode='full',sample=4){return typeof objectModelSprite==='function'?objectModelSprite(o,mode,sample):modelSprite(o.type,o.l,mode,sample);}
function objectBounds(o){
  const [x,y]=iso(o.x,o.y),m=sceneModel(o,'full',4),factor=o.s||1,sh=m.shadow;
  const left=x+m.x*factor,top=y+16+(m.y-16)*factor;
  return {left:Math.min(left,x+(sh?.x||0)*factor),top,right:Math.max(left+m.w*factor,x+((sh?.x||0)+(sh?.w||0))*factor),bottom:Math.max(top+m.h*factor,y+16+((sh?.y||0)-16+(sh?.h||0))*factor)};
}
function drawSceneObject(o,ctx){
  if(o.node&&!isUnlocked(o.x,o.y)){
    const m=sceneModel(o,'full',4);let shade=lockedSpriteCache.get(m);
    if(!shade){shade=document.createElement('canvas');shade.width=m.cv.width;shade.height=m.cv.height;const sh=shade.getContext('2d');sh.drawImage(m.cv,0,0);sh.globalCompositeOperation='source-atop';sh.fillStyle='#143c2c';sh.globalAlpha=.17;sh.fillRect(0,0,shade.width,shade.height);lockedSpriteCache.set(m,shade);}
    const [a,b]=iso(o.x,o.y),factor=o.s||1;ctx.save();ctx.translate(a,b+16);ctx.scale(factor,factor);ctx.drawImage(shade,m.x,m.y-16,m.w,m.h);ctx.restore();return;
  }
  if(typeof drawObjectModel==='function'){drawObjectModel(o,ctx);return;}
  drawModel(o.type,o.x,o.y,o.l,1,ctx,o.s||1,rotorTypes.has(o.type)?'base':'full');
}
function sceneObjects(){
  const key=currentWorldKey();
  if(key!==lastWorldKey){
    lastWorldKey=key;sceneryKey='';visibleSceneKey='';sceneBuckets.clear();
    sceneList=[...objects(),...environmentObjects()].sort((a,b)=>a.z-b.z||a.x-b.x||(a.decor?-1:1));
    for(let index=0;index<sceneList.length;index++){
      const o=sceneList[index];o._sceneIndex=index;o._bounds=objectBounds(o);
      o._visualKey=[o.type,o.x,o.y,o.l,o.s||1,o.building?.id||'',o.building?.r||0,!!o.building?.buildEndsAt,!!o.building?.upgradeTo,o.node&&!isUnlocked(o.x,o.y),JSON.stringify(o.options||{})].join(',');
      const q=o._bounds;
      for(let bx=Math.floor((q.left-TILE_GUTTER)/BUCKET_W);bx<=Math.floor((q.right+TILE_GUTTER)/BUCKET_W);bx++)for(let by=Math.floor((q.top-TILE_GUTTER)/BUCKET_H);by<=Math.floor((q.bottom+TILE_GUTTER)/BUCKET_H);by++){
        const key=bx+','+by;if(!sceneBuckets.has(key))sceneBuckets.set(key,[]);sceneBuckets.get(key).push(o);
      }
    }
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
function drawScene(list,ctx=c){
  for(const o of list)shadow(o,ctx);
  for(const o of list)drawSceneObject(o,ctx);
}
function scenerySample(){
  const pixels=scale*dpr;
  let sample=qualityMode==='balanced'?(pixels>1.15?2:1):pixels>3.25?4:pixels>2.2?3:pixels>1.1?2:1;
  const v=worldViewBounds(1);let visibleTiles=0;
  for(let by=Math.floor(v.top/BUCKET_H);by<=Math.floor(v.bottom/BUCKET_H);by++)for(let bx=Math.floor(v.left/BUCKET_W);bx<=Math.floor(v.right/BUCKET_W);bx++)if(sceneBuckets.has(bx+','+by))visibleTiles++;
  // A very large desktop must not continually evict tiles it still displays.
  // Reserve room for the whole-island preview and choose a detail tier that fits.
  while(sample>1&&visibleTiles*(BUCKET_W+TILE_GUTTER*2)*(BUCKET_H+TILE_GUTTER*2)*sample*sample*4>SCENERY_CACHE_LIMIT*.72)sample--;
  return sample;
}
function sceneryTile(bx,by,sample){
  const objects=sceneBuckets.get(bx+','+by);if(!objects?.length)return null;
  const id=bx+','+by+':'+sample,signature=objects.map(o=>o._visualKey).join('|');
  let tile=sceneryTiles.get(id);
  if(tile?.signature===signature){tile.used=++sceneryTileClock;return tile;}
  const cv=tile?.cv||document.createElement('canvas');
  cv.width=(BUCKET_W+TILE_GUTTER*2)*sample;cv.height=(BUCKET_H+TILE_GUTTER*2)*sample;
  const ctx=cv.getContext('2d');ctx.scale(sample,sample);ctx.translate(-bx*BUCKET_W+TILE_GUTTER,-by*BUCKET_H+TILE_GUTTER);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
  drawScene(objects,ctx);
  if(tile)sceneryTileBytes-=tile.bytes;
  tile={cv,sample,signature,used:++sceneryTileClock,bytes:cv.width*cv.height*4};sceneryTileBytes+=tile.bytes;sceneryTiles.set(id,tile);sceneryTileBuilds++;
  return tile;
}
function trimSceneryTiles(){
  if(sceneryTileBytes<=SCENERY_CACHE_LIMIT)return;
  // Keep the compact overview tier whenever possible; high-detail tiles are
  // the expendable layer. This guarantees a quick fallback during long drags.
  const oldest=[...sceneryTiles.entries()].sort((a,b)=>(a[1].sample===1)-(b[1].sample===1)||a[1].used-b[1].used);
  for(const [key,tile]of oldest){if(sceneryTileBytes<=SCENERY_CACHE_LIMIT)break;sceneryTiles.delete(key);sceneryTileBytes-=tile.bytes;tile.cv.width=1;tile.cv.height=1;}
}
function paintSceneryTiles(ctx){
  const v=worldViewBounds(1),sample=scenerySample();
  for(let by=Math.floor(v.top/BUCKET_H);by<=Math.floor(v.bottom/BUCKET_H);by++)for(let bx=Math.floor(v.left/BUCKET_W);bx<=Math.floor(v.right/BUCKET_W);bx++){
    let tile=null;
    if((dragging||pinch)&&sample>1){
      const objects=sceneBuckets.get(bx+','+by),signature=objects?.map(o=>o._visualKey).join('|');
      // A drag always has a cached overview tile available. Newly revealed
      // forest is refined after release, keeping input ahead of raster work.
      for(let lower=sample;lower>=1;lower--){const cached=sceneryTiles.get(bx+','+by+':'+lower);if(cached?.signature===signature){tile=cached;tile.used=++sceneryTileClock;break;}}
      if(!tile)tile=sceneryTile(bx,by,1);
    }else tile=sceneryTile(bx,by,sample);
    if(!tile)continue;
    const detail=tile.sample;ctx.drawImage(tile.cv,TILE_GUTTER*detail,TILE_GUTTER*detail,BUCKET_W*detail,BUCKET_H*detail,bx*BUCKET_W,by*BUCKET_H,BUCKET_W,BUCKET_H);
  }
  trimSceneryTiles();
}
function paintTerrainView(ctx){
  const v=worldViewBounds(2),left=Math.max(-WORLD_OX,v.left),top=Math.max(-WORLD_OY,v.top),right=Math.min(WORLD_W-WORLD_OX,v.right),bottom=Math.min(WORLD_H-WORLD_OY,v.bottom);
  if(right<=left||bottom<=top)return;
  ctx.drawImage(terrain,(left+WORLD_OX)*TERRAIN_SAMPLE,(top+WORLD_OY)*TERRAIN_SAMPLE,(right-left)*TERRAIN_SAMPLE,(bottom-top)*TERRAIN_SAMPLE,left,top,right-left,bottom-top);
}
function paintStaticLandscape(list){
  const key=lastWorldKey+'|'+[width,height,dpr,scale,camera.x,camera.y,!!dragging,!!pinch,expansionMode,selectedRegion||''].join(',');
  if(key===screenLandscapeKey)return;
  screenLandscapeKey=key;
  sc.setTransform(1,0,0,1,0,0);sc.clearRect(0,0,screenLandscape.width,screenLandscape.height);
  sc.setTransform(dpr,0,0,dpr,0,0);sc.translate(width/2,height/2);sc.scale(scale,scale);sc.translate(camera.x,camera.y);sc.imageSmoothingEnabled=true;sc.imageSmoothingQuality='high';
  paintTerrainView(sc);drawLockedGround(sc);paintSceneryTiles(sc);
}
function rotorFacesAt(type,level,now){
    const time=ambientMotion?now:0,key=type+':'+level,previous=rotorFrames.get(key);
    if(previous?.time===time)return previous.faces;
    if(!rotorSources.has(key))rotorSources.set(key,{faces:buildingRotor(type,level,0),pivot:buildingRotorPivot(type)});
    const source=rotorSources.get(key),p=source.pivot.position;
    const angle=time*(type==='windmill'?.00038:.00055),s=Math.sin(angle),co=Math.cos(angle);
    const faces=source.faces.map(f=>{const points=f.p.map(v=>{
      const dx=v[0]-p[0],dy=v[1]-p[1],dz=v[2]-p[2];
      return source.pivot.axis==='y'?[p[0]+dx*co-dz*s,v[1],p[2]+dx*s+dz*co]:[v[0],p[1]+dy*co-dz*s,p[2]+dy*s+dz*co];
    });return {p:points,color:f.color,d:points.reduce((n,v)=>n+v[0]+v[1]+v[2]*.8,0)/points.length+(f.bias||0)};}).sort((a,b)=>a.d-b.d);
    rotorFrames.set(key,{time,faces});return faces;
}
function drawAnimatedParts(now,list){
  for(let index=0;index<list.length;index++){
    const o=list[index];if(!o.building||!rotorTypes.has(o.type)||o.building.buildEndsAt)continue;
    const faces=rotorFacesAt(o.type,o.l,now);
    const [a,b]=iso(o.x,o.y);let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const face of faces){const points=face.p.map(v=>{const [x,y]=projectModel(v);x0=Math.min(x0,a+x);x1=Math.max(x1,a+x);y0=Math.min(y0,b+y);y1=Math.max(y1,b+y);return [a+x,b+y];});poly(c,points,face.color);}
    // Repaint only intersecting foreground silhouettes so a tree or adjacent roof
    // can obscure a rotating sail correctly, even in a player's custom layout.
    c.save();c.beginPath();c.rect(x0-1,y0-1,x1-x0+2,y1-y0+2);c.clip();
    for(let j=index+1;j<list.length;j++){
      const front=list[j],[x,y]=iso(front.x,front.y),m=sceneModel(front,'full',4);
      if(x+m.x>x1||x+m.x+m.w<x0||y+m.y>y1||y+m.y+m.h<y0)continue;
      drawSceneObject(front,c);
    }
    c.restore();
  }
}
function draw(now){
  renderRequest=0;
  if(!renderActive||document.hidden||!worldReady)return;
  if(qualityMode==='balanced'&&now-lastRenderTime<32){renderRequest=requestAnimationFrame(draw);return;}
  lastRenderTime=now;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);
  c.setTransform(dpr,0,0,dpr,0,0);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';
  waterContext.setTransform(dpr,0,0,dpr,0,0);drawWater(now);
  waterContext.save();waterContext.translate(width/2,height/2);waterContext.scale(scale,scale);waterContext.translate(camera.x,camera.y);
  drawWaterDetails(waterContext,ambientMotion?now:0);drawCoastalDetails(waterContext,ambientMotion?now:0);waterContext.restore();
  const all=sceneObjects(),list=visibleSceneObjects(all);paintStaticLandscape(list);
  c.save();c.translate(width/2,height/2);c.scale(scale,scale);c.translate(camera.x,camera.y);drawShore(now);drawAnimatedParts(now,list);
  drawRegionOverlays(c);
  if(typeof drawInteractionOverlay==='function')drawInteractionOverlay(now,list);
  drawAtmosphere(now);c.restore();dirty=false;
  renderRequest=requestAnimationFrame(draw);
}
function resumeRendering(){if(renderActive&&!document.hidden&&worldReady&&!renderRequest)renderRequest=requestAnimationFrame(draw);}
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(renderRequest);renderRequest=0;save();}else resumeRendering();});
window.addEventListener('message',e=>{
  if(e.source!==parent)return;
  if(e.data==='frontier:pause'){renderActive=false;cancelAnimationFrame(renderRequest);renderRequest=0;save();}
  if(e.data==='frontier:resume'){renderActive=true;if(typeof UI!=='undefined')UI.closeModal();resumeRendering();}
});
function warmWorld(){
  const jobs=[...new Set([...Object.keys(types).map(type=>type+':1'),...worldBuildings().filter(b=>!b.stored).map(b=>b.type+':'+b.l)]),...['tree','pine','rock','grass','flowers','shrub','fern','reeds'].flatMap(k=>[1,2,3].map(v=>k+':'+v))];
  let done=0,tiles=null,tileIndex=0;
  const progress=value=>{const bar=$('loadProgress');if(bar)bar.style.width=Math.round(value)+'%';};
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
    trimSceneryTiles();progress(100);worldReady=true;
    const loading=$('loading');if(loading)loading.hidden=true;
    resumeRendering();
  }
  requestAnimationFrame(step);
}
