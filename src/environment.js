// Continuous painted land beneath the placement grid; vegetation has real height.
const WORLD_W=3400,WORLD_H=2000,WORLD_OX=1700,WORLD_OY=1000;
const TERRAIN_SAMPLE=1.25;
const terrainTiles=[];
let terrainCoastalStart;
function diamond(ctx,x,y,color){poly(ctx,[[x,y],[x+32,y+16],[x,y+32],[x-32,y+16]],color);}
function traceContours(test,project=iso){
  const directions=[[1,0],[0,1],[-1,0],[0,-1]];
  const edges=new Map(),key=(x,y,direction)=>((N+1)*y+x)*4+direction;
  function edge(x,y,direction){edges.set(key(x,y,direction),[x,y,direction]);}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(test(x,y)){
    if(!test(x,y-1))edge(x,y,0);
    if(!test(x+1,y))edge(x+1,y,1);
    if(!test(x,y+1))edge(x+1,y+1,2);
    if(!test(x-1,y))edge(x,y+1,3);
  }
  const contours=[];
  while(edges.size){
    const start=edges.keys().next().value,points=[];
    let current=start;
    do{
      const [x,y,direction]=edges.get(current),[dx,dy]=directions[direction];
      points.push(project(x,y));
      edges.delete(current);
      // Keep the filled tile on the right at diagonal contacts.
      current=[1,0,3].map(turn=>key(x+dx,y+dy,(direction+turn)%4))
        .find(candidate=>candidate===start||edges.has(candidate));
    }while(current!==undefined&&current!==start);
    if(current===start&&points.length>2)contours.push(points);
  }
  return contours;
}
function contourPath(contours,dx=0,dy=0){
  const path=new Path2D();
  for(const points of contours){
    const a=points[0],b=points[points.length-1];path.moveTo((a[0]+b[0])/2+dx,(a[1]+b[1])/2+dy);
    for(let i=0;i<points.length;i++){const p=points[i],q=points[(i+1)%points.length];path.quadraticCurveTo(p[0]+dx,p[1]+dy,(p[0]+q[0])/2+dx,(p[1]+q[1])/2+dy);}
    path.closePath();
  }
  return path;
}
const traceIslandCoast=ground=>traceContours((x,y)=>ground(x,y)>0).map(points=>points.map(([x,y],i)=>{
  const sum=y/(TH/2)+N,difference=x/(TW/2);
  const gx=(sum+difference)/2-.5,gy=(sum-difference)/2-.5;
  const strength=Math.min(1,2.5*Math.max(southwestBeachWeight(gx,gy),landingBeachWeight(gx,gy)))*.25;
  const before=points.at(i-1),after=points[(i+1)%points.length];
  return [x+(before[0]+after[0]-2*x)*strength,y+(before[1]+after[1]-2*y)*strength];
}));
const coastContours=traceIslandCoast(land);
const grassContours=traceContours((x,y)=>land(x,y)===2);
const coastPath=contourPath(coastContours),grassPath=contourPath(grassContours);
const offshoreIslets=[
  {x:59,y:13,l:1,s:1.17,palms:[[-.12,.53,1],[.67,.27,2]]},
  {x:5.8,y:60.2,l:2,s:1.22,palms:[[.35,.55,2]]},
  {x:51.5,y:61.3,l:3,s:1.33,palms:[[.46,.33,3],[-.34,.64,1]]},
  {x:5,y:6.5,l:2,s:.79,palms:[[.31,.51,3]]}
];
const westernBeachDressing=[
  ['palm',9.18,49.8,2,1.02],['palm',12.27,51.92,1,.91],['palm',13.17,49.06,3,1.08],
  ['rock',8.85,51.5,1,.73],['rock',10.85,53.15,2,.61],['rock',9.65,51.83,3,.37],
  ['duneGrass',11.09,50.44,2,.86],['duneGrass',13.9,51.35,1,.76],['rock',14.4,50.89,2,.56]
];
let sceneryCache=[],sceneryKey='',sceneKey='';
const MIN_UI_SIZE=50,DEFAULT_UI_SIZE=100,MAX_UI_SIZE=150,UI_SIZE_STEP=5;
const sceneryMotionPreference=matchMedia('(prefers-reduced-motion: reduce)');
let qualityMode='high',worldReady=false,uiSize=DEFAULT_UI_SIZE;
function normalizeQualityMode(value){return value==='low'||value==='balanced'?value:'high';}
function normalizeUiSize(value){
  if(!Number.isFinite(value))return DEFAULT_UI_SIZE;
  return Math.max(MIN_UI_SIZE,Math.min(MAX_UI_SIZE,Math.round(value/UI_SIZE_STEP)*UI_SIZE_STEP));
}
try{
  const settings=JSON.parse(localStorage.getItem('frontier-visual-settings')||'{}');
  qualityMode=settings.motion===false&&!sceneryMotionPreference.matches?'low':normalizeQualityMode(settings.quality);
  uiSize=normalizeUiSize(settings.uiSize);
}catch{}
let ambientMotion=qualityMode!=='low'&&!sceneryMotionPreference.matches;
sceneryMotionPreference.addEventListener('change',event=>{ambientMotion=qualityMode!=='low'&&!event.matches;});
function saveVisualSettings(){try{localStorage.setItem('frontier-visual-settings',JSON.stringify({quality:qualityMode,uiSize}));}catch{}}
function buildTerrain(){
  // Only the bake is world-sized. Frame rendering reads compact, CPU-backed tiles.
  const terrain=document.createElement('canvas');
  terrain.width=WORLD_W*TERRAIN_SAMPLE;terrain.height=WORLD_H*TERRAIN_SAMPLE;
  const tc=terrain.getContext('2d',{willReadFrequently:true});
  tc.scale(TERRAIN_SAMPLE,TERRAIN_SAMPLE);tc.translate(WORLD_OX,WORLD_OY);
  paintIslandGround(tc,coastContours,coastPath,land);
  cacheTerrainTiles(terrain,tc);
}
function paintIslandGround(tc,contours,outline,ground){
  // Sand visible through the lagoon. The broad translucent rim is baked once.
  tc.lineJoin='round';tc.lineCap='round';
  const shallows=contourPath(contours,0,8);
  for(let i=19;i>0;i--){
    tc.strokeStyle=`rgba(83,232,198,${.025+(19-i)*.0028})`;
    tc.lineWidth=i*6.8;
    tc.stroke(shallows);
  }
  tc.fillStyle='#6cae94';tc.fill(contourPath(contours,2,12));
  tc.fillStyle='#c7b682';tc.fill(contourPath(contours,1,7));
  const sand=tc.createLinearGradient(-600,-800,800,800);sand.addColorStop(0,'#f6d28e');sand.addColorStop(1,'#ffebae');
  tc.fillStyle=sand;tc.fill(outline);
  tc.save();tc.clip(outline);
  for(let i=0;i<510;i++){
    const x=rand(i,740)*3100-1550,y=rand(i,741)*1650-825;
    tc.fillStyle=i%3?'#ceab652d':'#fff5c7a0';tc.beginPath();tc.ellipse(x,y,1.1+rand(i,742)*2,.55+rand(i,743),0,0,Math.PI*2);tc.fill();
  }
  tc.restore();
  tc.fillStyle='#76aa35';tc.fill(contourPath(grassContours,0,4));
  const turf=tc.createLinearGradient(-760,-650,930,740);
  turf.addColorStop(0,'#7abd3b');turf.addColorStop(.55,'#9ed438');turf.addColorStop(1,'#b5dd49');
  tc.fillStyle=turf;tc.fill(grassPath);
  tc.save();tc.clip(grassPath);
  // Broad, quiet shapes leave the grass legible behind the illustrated props.
  for(let i=0;i<67;i++){
    const x=rand(i,76)*2750-1375,y=rand(i,77)*1450-725,r=54+rand(i,78)*115;
    tc.fillStyle=i%3===0?'#dcf55e2c':'#6cb83130';
    tc.beginPath();tc.moveTo(x-r,y+4);
    tc.bezierCurveTo(x-r*.97,y-r*.36,x-r*.28,y-r*.54,x+r*.06,y-r*.30);
    tc.bezierCurveTo(x+r*.64,y-r*.49,x+r,y-r*.16,x+r*.91,y+r*.11);
    tc.bezierCurveTo(x+r*.67,y+r*.38,x+r*.31,y+r*.46,x+r*.04,y+r*.32);
    tc.bezierCurveTo(x-r*.46,y+r*.48,x-r*.88,y+r*.25,x-r,y+4);tc.fill();
  }
  tc.restore();
  // Small rocks on the beach have lit tops and an underwater contact rim.
  for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){
    if(ground(x,y)!==1||isLandingApproach(x,y))continue;
    const density=southwestBeachWeight(x,y)>WESTERN_BEACH_EDGE?.06:.29;
    if(rand(x,y,969)>=density)continue;
    const [a,b]=iso(x+.42,y+.48),r=2+rand(x,y,970)*3;
    tc.fillStyle='#746f5340';tc.beginPath();tc.ellipse(a+1,b+2,r+1,r*.55,0,0,Math.PI*2);tc.fill();
    poly(tc,[[a-r,b],[a-r*.3,b-r*.55],[a+r*.7,b-r*.45],[a+r,b+r*.2],[a+r*.1,b+r*.5]],'#aeb5a1');
    poly(tc,[[a-r,b],[a-r*.3,b-r*.55],[a+r*.7,b-r*.45],[a+r*.3,b]],'#d1d0b1');
  }
}
function cacheTerrainTiles(terrain,tc){
  const step=640,gutter=2;
  terrainTiles.length=0;
  for(let py=0;py<terrain.height;py+=step)for(let px=0;px<terrain.width;px+=step){
    const w=Math.min(step,terrain.width-px),h=Math.min(step,terrain.height-py);
    const tile=document.createElement('canvas');tile.width=w+gutter*2;tile.height=h+gutter*2;
    tile.getContext('2d',{willReadFrequently:true}).putImageData(tc.getImageData(px-gutter,py-gutter,tile.width,tile.height),0,0);
    terrainTiles.push({tile,w,h,gutter,x:px/TERRAIN_SAMPLE-WORLD_OX,y:py/TERRAIN_SAMPLE-WORLD_OY});
  }
  terrainCoastalStart=renderedVillage().coastalStart;
}
function villagePathSurface(tiles){
  const contours=traceContours((x,y)=>tiles.has(x+','+y),(x,y)=>[x,y]);
  return contourPath(contours.map(points=>points.map(([x,y],i)=>{
    const [beforeX,beforeY]=points.at(i-1),[afterX,afterY]=points[(i+1)%points.length];
    // Pull the outline slightly inside the grid, varying the verge at each vertex.
    const inset=.035+rand(x,y,911)*.18;
    const normalX=Math.sign(beforeY-afterY)*inset;
    const normalY=Math.sign(afterX-beforeX)*inset;
    return iso(x+normalX,y+normalY);
  })));
}
function buildingPathAccess(building,paths){
  if(building.stored||types[building.type]?.storableTree||building.buildEndsAt&&!building.upgradeTo||
    !friendScene&&building.id===moving?.id)return null;
  const {type,l,x,y}=building,size=types[type].size,front=y+size;
  if(front>=N)return null;
  const door=buildingDoorstep(type,l);
  if(!door)return null;
  const doorX=x+door.x;
  let laneX,distance=1.10;
  for(let tileX=x;tileX<x+size;tileX++){
    if(!paths.has(tileX+','+front))continue;
    const offset=Math.abs(tileX+.5-doorX);
    if(offset>=distance||!land(tileX,front)||at(tileX,front)||
      landmarkAt(tileX,front)||nodeAt(tileX,front))continue;
    laneX=tileX+.5;
    distance=offset;
  }
  return laneX===undefined?null:{doorX,doorY:y+door.y,front,laneX,halfWidth:Math.min(.33,door.width*.5)};
}
function traceDoorPath(surface,{doorX,doorY,front,laneX,halfWidth}){
  const start=doorY-.045,join=front+.53;
  const bend=Math.max(start,front-.22),joinWidth=.33;
  surface.moveTo(...iso(doorX-halfWidth,start));
  surface.lineTo(...iso(doorX+halfWidth,start));
  surface.bezierCurveTo(...iso(doorX+halfWidth,bend),...iso(laneX+joinWidth,front),...iso(laneX+joinWidth,join));
  surface.lineTo(...iso(laneX-joinWidth,join));
  surface.bezierCurveTo(...iso(laneX-joinWidth,front),...iso(doorX-halfWidth,bend),...iso(doorX-halfWidth,start));
  surface.closePath();
}
function traceHarbourAccess(surface){
  const x=harbourRampToe,y=harbourPierRow;
  surface.moveTo(...iso(x+.12,y+.76));
  surface.bezierCurveTo(...iso(x-.74,y+.65),...iso(x-1.69,y+.50),...iso(x-2.74,y+.28));
  surface.bezierCurveTo(...iso(x-3.18,y+.15),...iso(x-3.18,y-.73),...iso(x-2.62,y-.64));
  surface.bezierCurveTo(...iso(x-1.85,y-.48),...iso(x-.66,y-.67),...iso(x+.12,y-.76));
  surface.closePath();
}
const villagePathColor='#efd093';
let paintedPathTiles,paintedPathWorld,pathOutline,pathSurface,pathGrain,pathPebbles,pathBeachEdges;
function pathBeachJoins(paths){
  const joins=[];
  for(const key of paths){
    const [x,y]=key.split(',').map(Number);
    if(land(x,y)!==2)continue;
    for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
      if(land(x+dx,y+dy)!==1||paths.has((x+dx)+','+(y+dy)))continue;
      const ex=x+.5+dx*.5,ey=y+.5+dy*.5;
      const point=(along,across)=>iso(ex+dx*along-dy*across,ey+dy*along+dx*across);
      const str=point(-.46,0),end=point(.62,0);
      const shape=new Path2D();
      shape.moveTo(...point(-.46,-.48));
      shape.bezierCurveTo(...point(-.10,-.62),...point(.34,-.48),...point(.62,-.17));
      shape.quadraticCurveTo(...point(.72,0),...point(.62,.17));
      shape.bezierCurveTo(...point(.34,.48),...point(-.10,.62),...point(-.46,.48));
      shape.closePath();
      joins.push({str,end,shape});
    }
  }
  return joins;
}
let cobbleSource,cobblePathSource,cobblePaint;
function mixedPathCover(paths,tiles){
  const adjacent=(x,y)=>!tiles.has(x+','+y)&&(paths.has(x+','+y)||land(x,y)===1);
  const points=[...tiles].map(key=>key.split(',').map(Number));
  if(!points.some(([x,y])=>adjacent(x-1,y)||adjacent(x+1,y)||adjacent(x,y-1)||adjacent(x,y+1)))return null;
  const x0=Math.min(...points.map(p=>p[0]))-1,y0=Math.min(...points.map(p=>p[1]))-1;
  const cols=Math.max(...points.map(p=>p[0]))-x0+2,rows=Math.max(...points.map(p=>p[1]))-y0+2;
  const resolution=16;
  const mask=document.createElement('canvas');
  mask.width=cols*resolution;mask.height=rows*resolution;
  const ctx=mask.getContext('2d'),image=ctx.createImageData(mask.width,mask.height);
  const stride=cols+2,material=new Uint8Array(stride*(rows+2));
  for(let y=-1;y<=rows;y++)for(let x=-1;x<=cols;x++){
    const key=(x+x0)+','+(y+y0);
    if(paths.has(key)||land(x+x0,y+y0)===1)material[(y+1)*stride+x+1]=tiles.has(key)?2:1;
  }
  const samples=count=>Array.from({length:count},(_,i)=>{
    const pos=(i+.5)/resolution-.5,tile=Math.floor(pos);
    const t=Math.max(0,Math.min(1,(pos-tile-.14)/.72));
    return [tile+1,t*t*(3-2*t)];
  });
  const xs=samples(mask.width),ys=samples(mask.height);
  for(let j=0;j<mask.height;j++)for(let i=0;i<mask.width;i++){
    const [x,u]=xs[i],[y,v]=ys[j],p=y*stride+x;
    const a=material[p],b=material[p+1],c=material[p+stride],d=material[p+stride+1];
    const aw=(1-u)*(1-v),bw=u*(1-v),cw=(1-u)*v,dw=u*v;
    // Only path tiles vote: grass doesn't lighten the edges of either material.
    const weight=(a?aw:0)+(b?bw:0)+(c?cw:0)+(d?dw:0);
    if(weight)image.data[(j*mask.width+i)*4+3]=255*((a===2?aw:0)+(b===2?bw:0)+(c===2?cw:0)+(d===2?dw:0))/weight;
  }
  ctx.putImageData(image,0,0);
  return {mask,x0,y0,cols,rows};
}
function drawCobbleTexture(ctx,cobble){
  ctx.fillStyle='#cfd3d5d9';ctx.fill(cobble.outline);
  for(const {color,shape} of cobble.beds){ctx.fillStyle=color;ctx.fill(shape);}
  ctx.fillStyle='#ffffff28';ctx.fill(cobble.light);
}
function blendCobbleTexture(cobble,{mask,x0,y0,cols,rows}){
  // Bake in world space once per path edit, not while panning or zooming.
  const [left]=iso(x0,y0+rows),[right]=iso(x0+cols,y0);
  const [originX,top]=iso(x0,y0),[,bottom]=iso(x0+cols,y0+rows);
  const image=document.createElement('canvas'),sample=Math.min(1.25,4096/Math.max(right-left,bottom-top));
  image.width=Math.ceil((right-left)*sample);image.height=Math.ceil((bottom-top)*sample);
  const layer=image.getContext('2d');
  layer.setTransform(sample,0,0,sample,-left*sample,-top*sample);
  const ground=new Path2D();
  ground.rect(left,top,image.width/sample,image.height/sample);
  drawCobbleTexture(layer,{...cobble,outline:ground});
  layer.globalCompositeOperation='destination-in';
  layer.transform(TW/2,TH/2,-TW/2,TH/2,originX,top);
  layer.drawImage(mask,0,0,cols,rows);
  return {image,left,top,width:image.width/sample,height:image.height/sample};
}
function organicCobble(styles,paths){
  if(cobbleSource===styles&&cobblePathSource===paths)return cobblePaint;
  cobbleSource=styles;
  cobblePathSource=paths;
  const tiles=new Set(Object.keys(styles).filter(key=>styles[key]==='cobble'&&paths.has(key)));
  if(!tiles.size)return cobblePaint=null;
  const cover=mixedPathCover(paths,tiles);

  const palette=['#d8dbdc','#dfe2e3','#e4e6e7','#eceeee','#dce0e1','#e7e9ea'];
  const beds=palette.map(color=>({color,shape:new Path2D()}));
  const light=new Path2D(),candidates=new Map(),kept=new Map();
  const unit=.2;
  function getCandidate(i,j){
    const key=i+','+j;
    let rock=candidates.get(key);
    if(!rock){
      rock={x:(i+.07+.86*rand(i,j,1251))*unit,y:(j+.07+.86*rand(i,j,1252))*unit,
        radius:.069+.039*rand(i,j,1254)+.031*rand(i,j,1263)**3,
        order:rand(i,j,1255)};
      candidates.set(key,rock);
    }
    return rock;
  }
  // Seed from global coordinates with a varying separation rule so stones can
  // cross tile seams. Shared neighbors keep the result stable as paths grow.
  function tryRock(i,j){
    const key=i+','+j;
    if(kept.has(key))return;
    kept.set(key,false);
    const rock=getCandidate(i,j);
    for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
      if(u===i&&v===j)continue;
      const near=getCandidate(u,v),d=.91*(rock.radius+near.radius);
      if(near.order<rock.order&&(rock.x-near.x)**2+(rock.y-near.y)**2<d*d)return;
    }
    kept.set(key,true);
    if(rand(i,j,1264)<.19)return;
    const {x,y,radius}=rock;
    const [px,py]=iso(x,y);
    const angle=rand(i,j,1256)*Math.PI,cos=Math.cos(angle),sin=Math.sin(angle);
    const aspect=.73+rand(i,j,1257)*.53;
    const knots=Array.from({length:6},(_,k)=>{
      const phase=k*Math.PI/3+(rand(i*7+k,j,1258)-.5)*.27;
      const length=radius*(.83+rand(i*7+k,j,1259)*.32);
      const u=Math.cos(phase)*length,v=Math.sin(phase)*length*aspect;
      return iso(x+u*cos-v*sin,y+u*sin+v*cos);
    });
    function stone(path,scale,shiftX,shiftY){
      const points=knots.map(([x,y])=>[px+(x-px)*scale+shiftX,py+(y-py)*scale+shiftY]);
      for(let k=0;k<points.length;k++){
        const a=points[k],b=points[(k+1)%points.length];
        const mid=[(a[0]+b[0])*.5,(a[1]+b[1])*.5];
        if(!k){const z=points.at(-1);path.moveTo((a[0]+z[0])*.5,(a[1]+z[1])*.5);}
        path.quadraticCurveTo(...a,...mid);
      }
      path.closePath();
    }
    stone(beds[Math.floor(rand(i,j,1260)*beds.length)].shape,1.08,0,0);
    if(rand(i,j,1261)>.48)stone(light,.61+rand(i,j,1262)*.17,-.38,-.52);
  }
  const padding=cover?3:1;
  for(const key of tiles){
    const [x,y]=key.split(',').map(Number);
    for(let i=x*5-padding;i<=x*5+4+padding;i++)for(let j=y*5-padding;j<=y*5+4+padding;j++)tryRock(i,j);
  }
  const cobble={outline:villagePathSurface(tiles),light,beds};
  if(cover)cobble.blend=blendCobbleTexture(cobble,cover);
  return cobblePaint=cobble;
}
function paintVillagePaths(ctx,worldKey){
  const paths=villagePaths();
  if(paths!==paintedPathTiles){
    paintedPathTiles=paths;
    pathOutline=villagePathSurface(paths);
    const toeTile=Math.floor(harbourRampToe),row=Math.floor(harbourPierRow);
    if(!paths.has(toeTile+','+row)&&!paths.has((toeTile+1)+','+row))traceHarbourAccess(pathOutline);
    pathSurface=null;
    pathGrain=new Path2D();
    pathPebbles=[];
    pathBeachEdges=pathBeachJoins(paths);
    for(const key of paths){
      const [x,y]=key.split(',').map(Number);
      const [a,b]=iso(x+.5,y+.5);
      const px=a+(rand(x,y,950)-.5)*26,py=b+(rand(x,y,952)-.5)*14;
      const grain=2+rand(x,y,956)*4;
      pathGrain.moveTo(px+grain,py);
      pathGrain.ellipse(px,py,grain,1.2,0,0,Math.PI*2);
      if(rand(x,y,957)>.74)pathPebbles.push([a-(px-a)*.8,b-(py-b)*.8,2+rand(x,y,954)*4]);
    }
  }
  if(!pathSurface||worldKey!==paintedPathWorld){
    paintedPathWorld=worldKey;
    pathSurface=new Path2D(pathOutline);
    if(paths.size)for(const building of worldBuildings()){
      const access=buildingPathAccess(building,paths);
      if(access)traceDoorPath(pathSurface,access);
    }
  }
  ctx.save();
  ctx.clip(coastPath);
  ctx.lineJoin='round';
  ctx.lineWidth=7;
  ctx.strokeStyle='#987b4d2e';
  ctx.stroke(pathSurface);
  ctx.lineWidth=3.4;
  ctx.strokeStyle='#b69b626e';
  ctx.stroke(pathSurface);
  ctx.fillStyle=villagePathColor;
  ctx.fill(pathSurface);
  for(const {str,end,shape} of pathBeachEdges){
    const fade=ctx.createLinearGradient(...str,...end);
    fade.addColorStop(0,'#efd09300');
    fade.addColorStop(.23,villagePathColor);
    fade.addColorStop(.48,villagePathColor);
    fade.addColorStop(1,'#efd09300');
    ctx.fillStyle=fade;
    ctx.fill(shape);
  }
  ctx.clip(pathSurface);
  ctx.fillStyle='#b28e5738';
  ctx.fill(pathGrain);
  for(const [a,b,w] of pathPebbles){
    poly(ctx,[[a-w,b],[a-w*.4,b-1.9],[a+w*.64,b-1.6],[a+w,b+.5],[a+w*.4,b+2.2],[a-w*.56,b+1.8]],'#c6b592');
  }
  const cobble=organicCobble(villagePathStyles(),paths);
  if(cobble){
    if(cobble.blend){
      const {image,left,top,width,height}=cobble.blend;
      ctx.drawImage(image,left,top,width,height);
    }else{
      ctx.save();
      ctx.clip(cobble.outline);
      drawCobbleTexture(ctx,cobble);
      ctx.restore();
    }
  }
  ctx.restore();
}
function environmentObjects(){
  const layout=worldBuildings();
  const dockTier=harbourTier();
  const village=renderedVillage();
  const key=qualityMode+'|'+dockTier+'|'+harbourFleetDepth()+'|'+village.landmarkSite+'|'+village.coastalStart+'|'+layout.map(b=>[b.id,b.x,b.y,b.stored].join(',')).join(';')+'|'+village.cleared.join(';');
  if(key===sceneryKey)return sceneryCache;
  sceneryKey=key;const list=[];
  const add=(type,x,y,v=1,s=1)=>{
    if(!isLandingApproach(Math.floor(x),Math.floor(y)))list.push({type,x,y,l:v,decor:true,s,z:x+y+1});
  };
  for(const isle of offshoreIslets){
    list.push({type:'offshoreIslet',...isle,decor:true,z:isle.x+isle.y-3});
    for(const [x,y,variant] of isle.palms){
      const gx=isle.x+.5+x*isle.s,gy=isle.y+.5+y*isle.s;
      list.push({type:'palm',x:gx-.5,y:gy-.5,l:variant,decor:true,s:isle.s*.56,lift:isle.s*(isle.l===1?15:22),z:gx+gy});
    }
  }
  const site=landmarkSites[village.landmarkSite];
  if(site)list.push({type:'seaRuin',x:site[0],y:site[1],l:1,decor:true,s:1,z:site[0]+site[1]+5});
  for(const {type,x,y,left,right} of harbourDecks()){
    list.push({type,x,y,l:dockTier,decor:true,z:x+y+(left+right)*.5});
  }
  for(const [type,x,y,variant,size] of westernBeachDressing){
    if(!isPath(Math.floor(x),Math.floor(y)))add(type,x,y,variant,size);
  }
  for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){
    if(isLandingApproach(x,y))continue;
    const t=land(x,y),r=rand(x,y,1001);
    if(t===1){
      if(southwestBeachWeight(x,y)>WESTERN_BEACH_EDGE||isPath(x,y)||
        westernBeachDressing.some(([,px,py])=>Math.hypot(px-x,py-y)<1.22)||
        Math.abs(y-harbourRow)<1.6&&x>=harbourShore-1)continue;
      const shore=land(x+1,y)===0||land(x,y+1)===0||land(x-1,y)===0||land(x,y-1)===0;
      const variant=1+Math.floor(rand(x,y,1002)*3),size=rand(x,y,1003);
      const facesSea=land(x+1,y)===0||land(x,y+1)===0;
      const lowCliff=Math.sin(y*.39)+Math.cos(x*.46)>.34;
      if(facesSea&&lowCliff&&r<.58){
        const factor=.62+size*.87;
        // Keep the cliff line on the beach and clear of the longest inner quay.
        const besideQuay=y>=harbourPierRow-harbourBerthPitch*4-2.7&&y<=harbourPierRow+.8;
        const cliffX=besideQuay?Math.min(x+.1,harbourInnerPierX-1.52*factor-.38):x+.1;
        add('headland',cliffX,y+.15,variant,factor);
      }
      else if(shore&&r<.19)add('rock',x+.12,y+.05,variant,.38+size*.40);
      else if(!shore&&r>.79)add('palm',x+.12,y-.05,variant,.85+size*.38);
      else if(!shore&&r>.63)add('duneGrass',x-.12,y+.14,variant,.76+size*.28);
      continue;
    }
    if(t!==2||at(x,y)||landmarkAt(x,y))continue;
    const node=nodeAt(x,y);
    if(!isPath(x,y)){
      if(node)continue;
      const variant=1+Math.floor(rand(x,y,1066)*3);
      if(r<.033)add('flowers',x+.03,y+.08,variant,1.06+rand(x,y,1070)*.22);
      else if(r>.78&&r<.87)add('grass',x+.13,y-.10,variant,.87+rand(x,y,1074)*.30);
    }
  }
  sceneryCache=list;return list;
}
function worldViewBounds(padding=0){return {left:-width/(2*scale)-camera.x-padding,right:width/(2*scale)-camera.x+padding,top:-height/(2*scale)-camera.y-padding,bottom:height/(2*scale)-camera.y+padding};}
function worldPointVisible(x,y,pad=40){const v=worldViewBounds(pad);return x>=v.left&&x<=v.right&&y>=v.top&&y<=v.bottom;}
function drawWater(now,c=waterContext){
  const time=ambientMotion?now*.001:0;
  const g=c.createLinearGradient(0,0,width,height);g.addColorStop(0,'#1b779a');g.addColorStop(.53,'#139eb0');g.addColorStop(1,'#156a99');c.fillStyle=g;c.fillRect(0,0,width,height);
  c.save();c.translate(width/2,height/2);c.scale(scale,scale);c.translate(camera.x,camera.y);
  const count=qualityMode==='balanced'?190:360;
  c.lineCap='round';
  for(let i=0;i<count;i++){
    const x=rand(i,1200)*4200-2100+Math.sin(time*.18+i)*5,y=rand(i,1201)*2500-1250+Math.sin(time*.35+i)*2;
    if(!worldPointVisible(x,y,40))continue;
    const len=8+rand(i,1202)*29,alpha=.07+.091*(Math.sin(time*1.2+i)+1)/2;
    c.strokeStyle=`rgba(176,241,233,${alpha})`;c.lineWidth=.7+rand(i,1203);
    c.beginPath();c.moveTo(x-len/2,y);c.quadraticCurveTo(x,y+2.2,x+len/2,y);c.stroke();
    if(i%5===0){c.strokeStyle=`rgba(222,255,230,${alpha*.8})`;c.beginPath();c.moveTo(x-3,y+3);c.lineTo(x+4,y+3);c.stroke();}
  }
  c.restore();
}
function drawIsletWater(ctx,now){
  const time=ambientMotion?now*.001:0;
  for(const isle of offshoreIslets){
    const [x,y]=iso(isle.x+.5,isle.y+.58),radius=(isle.l===2?104:113)*isle.s;
    if(!worldPointVisible(x,y,radius+48))continue;
    ctx.save();ctx.translate(x,y);ctx.rotate(isle.l===2?.11:-.11);ctx.scale(1,.47);
    const shallows=ctx.createRadialGradient(0,0,radius*.42,0,0,radius*1.32);
    shallows.addColorStop(0,'#8de2bfa6');shallows.addColorStop(.54,'#55dbc98a');
    shallows.addColorStop(.82,'#58d5cd39');shallows.addColorStop(1,'#58d5cd00');
    const extent=radius*1.32;ctx.fillStyle=shallows;ctx.fillRect(-extent,-extent,extent*2,extent*2);
    for(let i=0;i<2;i++){
      const phase=(time*.12+isle.x*.062+i*.48)%1;
      const band=radius*(.74+phase*.17),alpha=Math.sin(phase*Math.PI)*.38;
      ctx.strokeStyle=`rgba(224,255,244,${alpha})`;ctx.lineWidth=2.5;
      ctx.beginPath();ctx.ellipse(1,4,band,band*.88,0,.17,Math.PI*1.25);ctx.stroke();
    }
    ctx.restore();
  }
}
let fogPuff=null;
function fogPuffSprite(){
  const sprite=document.createElement('canvas');sprite.width=250;sprite.height=102;
  const ctx=sprite.getContext('2d');
  for(const [x,y,r,h] of [[52,53,48,.63],[99,43,57,.59],[155,44,61,.70],[205,52,42,.62]]){
    ctx.save();ctx.translate(x,y);ctx.scale(1,h);
    const g=ctx.createRadialGradient(0,0,r*.12,0,0,r);
    g.addColorStop(0,'#d9f2ecac');g.addColorStop(.50,'#d8f2ec5e');g.addColorStop(1,'#d8f2ec00');
    ctx.fillStyle=g;ctx.fillRect(-r,-r,r*2,r*2);ctx.restore();
  }
  return sprite;
}
function drawSeaFog(now){
  const view=worldViewBounds(2);
  const time=ambientMotion?now*.001:0,vertical=.53;
  c.save();c.scale(1,vertical);
  const g=c.createRadialGradient(0,0,0,0,0,2440);
  g.addColorStop(0,'#a5d0d900');g.addColorStop(.49,'#a5d0d900');
  g.addColorStop(.60,'#a5d0d91b');g.addColorStop(.71,'#afd5dc5a');
  g.addColorStop(.85,'#b5d9e0ba');g.addColorStop(1,'#b8dce4f5');
  c.fillStyle=g;c.fillRect(view.left,view.top/vertical,view.right-view.left,(view.bottom-view.top)/vertical);
  c.restore();
  fogPuff??=fogPuffSprite();
  for(let i=0;i<23;i++){
    const a=(i+rand(i,1675)*1.2)*Math.PI/11.5,dist=1580+rand(i,1677)*390;
    const x=Math.cos(a)*dist+Math.sin(time*.11+i)*34;
    const y=Math.sin(a)*dist*vertical+Math.cos(time*.075+i)*16;
    const wide=300+rand(i,1680)*340,tall=92+rand(i,1681)*100;
    if(x+wide/2<view.left||x-wide/2>view.right||y+tall/2<view.top||y-tall/2>view.bottom)continue;
    c.globalAlpha=.28+rand(i,1682)*.25;
    c.drawImage(fogPuff,x-wide/2,y-tall/2,wide,tall);
  }
  c.globalAlpha=1;
}
function drawAtmosphere(now){
  const time=ambientMotion?now*.001:0;
  for(const b of worldBuildings()){
    if(b.stored||b.id===moving?.id||b.buildEndsAt)continue;
    if(b.type==='cottage'){
      const [x,y]=iso(b.x+.445,b.y+.515);
      if(!worldPointVisible(x,y,120))continue;
      for(let i=0;i<5;i++){
        const phase=((time*.14+i*.2)%1),r=1.1+phase*5;
        c.globalAlpha=(1-phase)*.17;c.fillStyle='#e3e1c3';c.beginPath();c.ellipse(x+phase*14+Math.sin(phase*5+i)*1.6,y-1.73*40-phase*34,r,r*.78,0,0,Math.PI*2);c.fill();
      }
      c.globalAlpha=1;
    }
  }
  // Tiny drifting motes sit in world space; they never intercept a pointer.
  const [villageX,villageY]=villageOrigin();
  for(let i=0;i<(qualityMode==='balanced'?6:16);i++){
    const gx=villageX+6+rand(i,1400)*14,gy=villageY+6+rand(i,1401)*14;
    const [a,b]=iso(gx,gy),x=a+Math.sin(time*.35+i)*8,y=b-8+Math.cos(time*.5+i)*5;
    c.fillStyle=`rgba(248,238,164,${.25+.15*Math.sin(time+i)})`;c.beginPath();c.ellipse(x,y,.65,.9,0,0,Math.PI*2);c.fill();
  }
  if(!ambientMotion)return;
  // Seabirds make long, quiet passes across the harbour. Their routes are cosmetic.
  const [hx,hy]=iso(harbourShore+2,harbourRow+.7);
  for(let i=0;i<3;i++){
    const phase=(time*.062+i*.08)%1,alpha=Math.min(1,phase*7,(1-phase)*7)*.84;
    const x=hx-370+phase*1040+i*18,y=hy+65-i*17+Math.sin(phase*Math.PI)*30;
    if(!worldPointVisible(x,y,22))continue;
    const flap=Math.sin(time*8.2+i*.73),wing=2+flap*5;
    c.save();c.translate(x,y);c.globalAlpha=alpha;c.strokeStyle='#effff1';c.lineCap='round';c.lineWidth=1.5;
    c.beginPath();c.moveTo(-9,wing);c.quadraticCurveTo(-4,-2,0,0);c.quadraticCurveTo(5,-2,10,wing-.9);c.stroke();c.restore();
  }
}
