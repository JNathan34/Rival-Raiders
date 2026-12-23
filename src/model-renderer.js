// High resolution orthographic assets, rasterized from independent authored meshes.
// The geometry, silhouette hit masks and ground shadows share one source of truth.
const modelCache = new Map();
const naturalTypes = new Set(['rock','flowers','grass','fern','reeds',...Object.keys(wildlifeModels),...Object.keys(harbourModels),...Object.keys(coastalModels).filter(type=>!Object.hasOwn(types,type))]);
const MODEL_SAMPLE = 4;
const projectModel = p => [(p[0]-p[1])*32,(p[0]+p[1])*16-p[2]*40];
function daylightRgb(type,hex,light=1){
  const color=parseInt(hex.slice(1),16);
  const r=Math.min(255,(color>>16)*light),g=Math.min(255,(color>>8&255)*light),b=Math.min(255,(color&255)*light);
  const luma=.213*r+.715*g+.072*b;
  const leafy=naturalTypes.has(type)&&g>r*1.1&&g>b*1.13;
  const broadleaf=type==='tree'||type==='shrub';
  const channels=leafy
    ? [r*(broadleaf?1.16:1.02)+5,g*(broadleaf?1.18:1.14)+4,b*(broadleaf?.92:1.01)+3]
    : [luma+(r-luma)*1.18+10,luma+(g-luma)*1.18+9,luma+(b-luma)*1.18+7];
  return channels.map(channel=>Math.max(0,Math.min(255,Math.round(channel))));
}
function utilityLandingCraftLightFace(face){
  return face.p.every(([x,y,z])=>
    x>=1.888&&x<=1.992&&Math.abs(y)<=.168&&z>=.668&&z<=.677);
}
function redLandingCraftLight(color){
  const shade=Math.max(parseInt(color.slice(1,3),16),parseInt(color.slice(3,5),16))/255;
  const rgb=[Math.min(255,shade*245+44),shade*60+4,shade*36+4];
  return '#'+rgb.map(channel=>Math.round(channel).toString(16).padStart(2,'0')).join('');
}
const landingRampMotionFrames=18,landingCraftHullLength=2.46;
const packedFaceIndices=ranges=>new Set(ranges.flatMap(([start,end])=>Array.from({length:end-start},(_,i)=>start+i)));
const utilityRampFaces=Object.fromEntries(Object.entries(utilityRampFaceRanges).map(([pose,ranges])=>
  [pose,packedFaceIndices(ranges)]));
const landingLightFaces=landingLightFaceRanges.map(packedFaceIndices);
function landingCraftHullTier(level){return level<=1?0:1+Math.floor((level-1)/4);}
function landingCraftScale(level){
  const progress=(level-1)/(landingCraftMaxLevel-1);
  return [1+.25*progress,1+.23*progress,1+.12*progress];
}
function landingCraftMesh(level,options){
  const progress=(options.rampStep??0)/landingRampMotionFrames;
  const pose=options.ramp||progress?'landingCraftRampDown':'landingCraft';
  const utility=importedMesh(pose,1,harbourModels),ramp=utilityRampFaces[pose];
  const tier=landingCraftHullTier(level);
  const hull=tier?importedMesh('landingCraftHull',tier,harbourModels):utility;
  const faces=tier?[...hull,...utility.filter((face,index)=>ramp.has(index))]:hull;
  const angle=(options.rotation||0)*Math.PI/6,cos=Math.cos(angle),sin=Math.sin(angle);
  const [length,beam,height]=landingCraftScale(level);
  const rampAngle=71*Math.PI/180*progress,rampCos=Math.cos(rampAngle),rampSin=Math.sin(rampAngle);
  const extension=1-.48*progress;
  return faces.map((face,index)=>{
    const statusLight=tier?landingLightFaces[tier-1].has(index):utilityLandingCraftLightFace(face);
    const color=statusLight&&options.lights==='red'?redLandingCraftLight(face.color):face.color;
    return {...face,color,statusLight,p:face.p.map(([x,y,z])=>{
      if(progress&&(tier?index>=hull.length:ramp.has(index))){
        // Raise the original ramp about the hinge before scaling or steering the hull.
        const dx=x-.158,dz=z-.372;
        x=.164+(.158+dx*rampCos+dz*rampSin-.164)*extension;
        z=.364+(.372-dx*rampSin+dz*rampCos-.364)*extension;
      }
      return [x*length*cos-y*beam*sin,x*length*sin+y*beam*cos,z*height];
    })};
  });
}
function mesh(type, level=1, options={}) {
  if(type==='landingCraft')return landingCraftMesh(level,options);
  if(type==='harbourBoat'&&options.rotation||Object.hasOwn(wildlifeModels,type)){
    const angle=(options.rotation||0)*Math.PI/6,cos=Math.cos(angle),sin=Math.sin(angle);
    return importedMesh(type,level,type==='harbourBoat'?harbourModels:wildlifeModels).map(face=>({
      ...face,p:face.p.map(([x,y,z])=>[x*cos-y*sin,x*sin+y*cos,z])
    }));
  }
  if(Object.hasOwn(harbourModels,type))return importedMesh(type,level,harbourModels);
  const tree=types[type]?.storableTree;
  if(tree){
    const source=tree==='blossom'?'tree':tree==='cypress'?'pine':tree;
    let foliage=Object.hasOwn(coastalModels,source)?importedMesh(source,1):natureMesh(source,1);
    if(tree==='blossom'||tree==='cypress'){
      foliage=foliage.map(face=>{
        const [r,g,b]=[1,3,5].map(i=>parseInt(face.color.slice(i,i+2),16));
        const leaf=g>r+3&&g>b+7;
        const palette=tree==='blossom'?(g>105?'#f4a5bc':g>70?'#d06e95':'#9e4b73'):
          (g>105?'#7cbca4':g>70?'#488b76':'#2d6456');
        return {...face,color:leaf?palette:face.color,p:tree==='cypress'?
          face.p.map(([x,y,z])=>[.5+(x-.5)*.59,.5+(y-.5)*.59,z*1.23]):face.p};
      });
    }
    return buildingVisualFaces(type,foliage,options);
  }
  if(!naturalTypes.has(type))return buildingVisualFaces(type,buildingMesh(type,level,options),options);
  const scenery=Object.hasOwn(coastalModels,type)?importedMesh(type,level):natureMesh(type,level);
  return scenery.map(face=>({...face,
    p:face.p.map(point=>point.map(axis=>axis*buildingVisualScale)),
    bias:(face.bias||0)*buildingVisualScale
  }));
}
function previewFoundation(type,level,outpost){
  const material=foundationMaterial(type,level,outpost);
  if(!material)return [];
  const size=types[type].size,fit=foundationScale(type),edge=size*(1-fit)/2;
  return buildingPlateFaces(size,material).map(face=>({...face,
    p:face.p.map(([x,y,z])=>[edge+x*fit,edge+y*fit,z*fit])}));
}
function modelSprite(type, level=1, mode='full', sampleOverride=0, options={}, cache=modelCache) {
  if(options.outpost)level=outpostStyleLevel(level);
  const ratio=naturalTypes.has(type)?3:sampleOverride||(scale*dpr<=4.2?MODEL_SAMPLE:8);
  const key=type+':'+level+':'+mode+':'+ratio+':'+(options.mask??'')+':'+(options.rotation||0)+(options.yaw?':'+options.yaw:'')+
    (type==='hq'&&options.enemy?':enemy':'')+(type==='landingCraft'&&options.ramp?':ramp':'')+
    (type==='landingCraft'&&options.rampStep?':ramp-'+options.rampStep:'')+
    (type==='landingCraft'&&options.lights?':'+options.lights:'')+(options.kick?':kick':'')+
    (options.legacyStorage?':legacy-storage':'')+(options.outpost?':outpost':'');
  if(cache?.has(key)) return cache.get(key);
  const geometry=mesh(type,level,options);
  const isolatedPart=mode==='crops'||mode==='watch-cover';
  const faces=mode==='quarry-preview'?geometry.concat(quarryWorkerPreview()):
    mode==='preview'?geometry.concat(previewFoundation(type,level,options.outpost)):
    geometry.filter(f=>isolatedPart?f.part===mode:mode!=='base'||!f.part);
  const outline=!naturalTypes.has(type)&&!isolatedPart;
  const castShadow=cache&&mode!=='preview'&&mode!=='watch-cover'&&!options.yaw&&!options.rampStep&&!Object.hasOwn(wildlifeModels,type);
  const result=rasterModel(type,faces,ratio,outline,castShadow);
  cache?.set(key,result);return result;
}
function rasterModel(type,faces,ratio,outline,castShadow,project=projectModel,depthAt=p=>p[0]+p[1]+.8*p[2]){
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const f of faces) for(const p of f.p) {
    const [x,y]=project(p);
    minX=Math.min(minX,x);maxX=Math.max(maxX,x);
    minY=Math.min(minY,y);maxY=Math.max(maxY,y);
  }
  if(!faces.length) throw new Error('Missing model: '+type);
  minX=Math.floor(minX)-3;minY=Math.floor(minY)-3;
  maxX=Math.ceil(maxX)+3;maxY=Math.ceil(maxY)+3;
  const cv=document.createElement('canvas');
  cv.width=(maxX-minX)*ratio;cv.height=(maxY-minY)*ratio;
  const ctx=cv.getContext('2d',{willReadFrequently:true});
  const W=cv.width,H=cv.height,im=ctx.createImageData(W,H),pixels=im.data;
  const depth=new Float32Array(W*H);depth.fill(-Infinity);
  // Remember which visible pixels came from a lamp, including turns and higher-level refits.
  const lights=type==='landingCraft'?new Uint8Array(W*H):null;
  for(const f of faces) {
    const verts=f.p.map(p=>{const [x,y]=project(p);return [(x-minX)*ratio,(y-minY)*ratio,depthAt(p)+(f.bias||0)];});
    const [r,g,b]=daylightRgb(type,f.color);
    const vertexColors=f.light?.map(light=>daylightRgb(type,f.color,light));
    for(let t=1;t<verts.length-1;t++) {
      const A=verts[0],B=verts[t],C=verts[t+1];
      const den=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1]);
      if(Math.abs(den)<1e-8) continue;
      const x0=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0]))),x1=Math.min(W-1,Math.ceil(Math.max(A[0],B[0],C[0])));
      const y0=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1]))),y1=Math.min(H-1,Math.ceil(Math.max(A[1],B[1],C[1])));
      const ux=(B[1]-C[1])/den,uy=(C[0]-B[0])/den,vx=(C[1]-A[1])/den,vy=(A[0]-C[0])/den;
      const a=vertexColors?.[0],bColor=vertexColors?.[t],c=vertexColors?.[t+1];
      for(let y=y0;y<=y1;y++) {
        let u=ux*(x0+.5-C[0])+uy*(y+.5-C[1]);
        let v=vx*(x0+.5-C[0])+vy*(y+.5-C[1]);
        for(let x=x0;x<=x1;x++,u+=ux,v+=vx) {
          const w=1-u-v;
          if(u<-.000001||v<-.000001||w<-.000001) continue;
          const z=u*A[2]+v*B[2]+w*C[2],i=y*W+x;
          if(z<depth[i]-.00001) continue;
          depth[i]=z;
          if(lights)lights[i]=f.statusLight?1:0;
          const pixel=i*4;
          if(a){
            pixels[pixel]=u*a[0]+v*bColor[0]+w*c[0];
            pixels[pixel+1]=u*a[1]+v*bColor[1]+w*c[1];
            pixels[pixel+2]=u*a[2]+v*bColor[2]+w*c[2];
          }else{
            pixels[pixel]=r;pixels[pixel+1]=g;pixels[pixel+2]=b;
          }
          pixels[pixel+3]=255;
        }
      }
    }
  }
  // A small depth-aware contact shade makes beams, roof laps and masonry read.
  const step=ratio,offsets=[-step,-step*W,step,step*W];
  for(let y=step;y<H-step;y++) for(let x=step;x<W-step;x++) {
    const i=y*W+x;if(!pixels[i*4+3]) continue;
    let occlusion=0;
    for(const offset of offsets) {
      const dz=depth[i+offset]-depth[i];
      if(dz>.075&&dz<.9) occlusion+=.027;
    }
    if(occlusion){pixels[i*4]*=1-occlusion;pixels[i*4+1]*=1-occlusion;pixels[i*4+2]*=1-occlusion;}
  }
  if(outline){
    const rim=Math.max(1,Math.round(ratio*1.2)),diagonal=Math.max(1,Math.round(rim*.67));
    const probes=[-rim,rim,-rim*W,rim*W,-diagonal*W-diagonal,-diagonal*W+diagonal,diagonal*W-diagonal,diagonal*W+diagonal];
    for(let y=rim;y<H-rim;y++)for(let x=rim;x<W-rim;x++){
      const i=y*W+x;
      if(depth[i]!==-Infinity||!probes.some(offset=>depth[i+offset]!==-Infinity))continue;
      pixels[i*4]=70;pixels[i*4+1]=48;pixels[i*4+2]=29;pixels[i*4+3]=178;
    }
  }
  ctx.putImageData(im,0,0);
  const shadow=castShadow?makeModelShadow(faces):null;
  const statusLights=lights&&landingCraftLightSprite(lights,pixels,W,ratio,minX,minY);
  return {cv,x:minX,y:minY,w:W/ratio,h:H/ratio,pixels,ratio,shadow,faceCount:faces.length,statusLights};
}
function landingCraftLightSprite(mask,pixels,width,ratio,x,y){
  let left=width,top=Infinity,right=-1,bottom=-1;
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue;
    const col=i%width,row=Math.floor(i/width);
    left=Math.min(left,col);right=Math.max(right,col);top=Math.min(top,row);bottom=Math.max(bottom,row);
  }
  if(right<0)return null;
  const cv=document.createElement('canvas');cv.width=right-left+1;cv.height=bottom-top+1;
  const ctx=cv.getContext('2d'),image=ctx.createImageData(cv.width,cv.height);
  for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
    const source=row*width+col;
    if(mask[source])image.data.set(pixels.subarray(source*4,source*4+4),((row-top)*cv.width+col-left)*4);
  }
  ctx.putImageData(image,0,0);
  return {cv,x:x+left/ratio,y:y+top/ratio,w:cv.width/ratio,h:cv.height/ratio};
}
function paintLandingCraftLights(ctx,model,x,y,scale=1){
  const light=model.statusLights;
  if(light)ctx.drawImage(light.cv,x+light.x*scale,y+light.y*scale,light.w*scale,light.h*scale);
}
function makeModelShadow(faces) {
  const project=p=>[(p[0]-p[1]+.87*p[2])*32,(p[0]+p[1]+.43*p[2])*16+2];
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const f of faces)for(const v of f.p){const [x,y]=project(v);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  x0=Math.floor(x0)-5;y0=Math.floor(y0)-5;x1=Math.ceil(x1)+5;y1=Math.ceil(y1)+5;
  const mask=document.createElement('canvas');mask.width=(x1-x0)*2;mask.height=(y1-y0)*2;
  const ctx=mask.getContext('2d');ctx.scale(2,2);ctx.translate(-x0,-y0);ctx.fillStyle='#285024';
  for(const f of faces){ctx.beginPath();for(let i=0;i<f.p.length;i++){const p=project(f.p[i]);i?ctx.lineTo(...p):ctx.moveTo(...p);}ctx.closePath();ctx.fill();}
  const cv=document.createElement('canvas');cv.width=mask.width;cv.height=mask.height;
  const out=cv.getContext('2d');out.filter='blur(3px)';out.drawImage(mask,0,0);
  return {cv,x:x0,y:y0,w:x1-x0,h:y1-y0};
}
// Draw only: keep sprite masks and tile footprints at their existing size.
function mineMapVisualScale(type){return Object.hasOwn(mineRules,type)?.76:1;}
function drawMapStructureSprite(ctx,type,sprite,x,y,magnification=1){
  const factor=mineMapVisualScale(type)*magnification;
  const pivot=16;
  ctx.drawImage(sprite.cv,x+sprite.x*factor,y+pivot*magnification+(sprite.y-pivot)*factor,sprite.w*factor,sprite.h*factor);
}
function drawModel(type,x,y,level=1,alpha=1,ctx=c,scaleFactor=1,mode='full',sampleOverride=0,options={}) {
  const m=modelSprite(type,level,mode,sampleOverride,options),[a,b]=iso(x,y);
  ctx.globalAlpha=alpha;
  if(mineMapVisualScale(type)!==1)drawMapStructureSprite(ctx,type,m,a,b+16*(1-scaleFactor),scaleFactor);
  else if(scaleFactor===1)ctx.drawImage(m.cv,a+m.x,b+m.y,m.w,m.h);
  else{ctx.save();ctx.translate(a,b+16);ctx.scale(scaleFactor,scaleFactor);ctx.drawImage(m.cv,m.x,m.y-16,m.w,m.h);ctx.restore();}
  ctx.globalAlpha=1;return m;
}
function spriteHit(m,x,y){
  const px=Math.floor((x-m.x)*m.ratio),py=Math.floor((y-m.y)*m.ratio);
  return px>=0&&py>=0&&px<m.cv.width&&py<m.cv.height&&m.pixels[(py*m.cv.width+px)*4+3]>110;
}
function modelHit(type,x,y,level,wx,wy,options={}) {
  const rotating=type==='windmill'||type==='lumber';
  const m=modelSprite(type,level,rotating?'base':'full',4,options),[a,b]=iso(x,y);
  if(spriteHit(m,wx-a,wy-b))return true;
  if(rotating){
    const x=wx-a,y=wy-b;
    for(const f of rotorFacesAt(type,level,lastRenderTime)){
      const p=f.p.map(projectModel);let inside=false;
      for(let i=0,j=p.length-1;i<p.length;j=i++)if((p[i][1]>y)!==(p[j][1]>y)&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])inside=!inside;
      if(inside)return true;
    }
  }
  return false;
}
function buildingPreviewMode(type,level){
  if(type==='quarry'&&level===1)return 'quarry-preview';
  return buildingPlotKind(type,level)==='plate'?'preview':'full';
}
function art(type,level=1){
  const m=modelSprite(type,level,buildingPreviewMode(type,level),4,{mask:type==='wall'?0:undefined});
  return m.url||(m.url=m.cv.toDataURL('image/png'));
}
// Modal portraits use independent, supersampled art; the map and build tray keep their lighter sprites.
const buildingPortraitCache=new Map();
function buildingPortrait(type,level){
  const key=type+":"+level; if(buildingPortraitCache.has(key))return buildingPortraitCache.get(key);
  const m=modelSprite(type,level,buildingPreviewMode(type,level),28,{},null);
  const cv=document.createElement('canvas'),scale=Math.min(1,640/Math.max(m.cv.width,m.cv.height));
  cv.width=Math.round(m.cv.width*scale);cv.height=Math.round(m.cv.height*scale);
  const ctx=cv.getContext('2d');ctx.imageSmoothingQuality='high';
  ctx.drawImage(m.cv,0,0,cv.width,cv.height);
  const url=cv.toDataURL('image/png');
  // Cache only the finished portrait, not the large raster buffers.
  if(buildingPortraitCache.size>=12)buildingPortraitCache.delete(buildingPortraitCache.keys().next().value);
  buildingPortraitCache.set(key,url);
  return url;
}
function showroomArt(type,level){
  const outpost=type==='outpost';
  if(outpost){type='hq';level=outpostStages[level-1];}
  const m=modelSprite(type,level,types[type]?buildingPreviewMode(type,level):'full',2,{outpost,mask:type==='wall'?0:undefined},null);
  const preview=document.createElement('canvas');
  preview.width=304;preview.height=222;
  const ctx=preview.getContext('2d');
  const factor=Math.min(250/m.w,176/m.h,3.4);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(m.cv,(304-m.w*factor)/2,(222-m.h*factor)/2,m.w*factor,m.h*factor);
  return preview.toDataURL('image/png');
}
function objectModelOptions(o){
  if(o.options)return o.options;
  return o.building?{mask:types[o.type]?.wall?wallMask(o.building):undefined,rotation:o.building.r||0}:{};
}
function objectModelSprite(o,mode='full',sample=4){return modelSprite(o.type,o.l||1,mode,sample,objectModelOptions(o));}
function drawObjectModel(o,ctx=c,now=null){
  const farm=o.type==='farm',mode=farm||o.building&&(o.type==='windmill'||o.type==='lumber')?'base':'full';
  const alpha=o.alpha??1;
  if(o.lift){ctx.save();ctx.translate(0,-o.lift);}
  drawModel(o.type,o.x,o.y,o.l||1,alpha,ctx,o.s||1,mode,0,objectModelOptions(o));
  if(o.lift)ctx.restore();
  // Keep wheat separate from the outlined fence and soil in every render pass.
  if(farm)drawFoliage(o,now,'crops',ctx,alpha);
}
function objects(){
  const list=[];
  for(const n of nodeMap.values())if(obstacleById(n.id))list.push({type:n.type,x:n.x,y:n.y,l:n.variant,node:n,s:nodeScale(n),z:n.x+n.y+1,decor:n.type==='shrub'});
  for(const b of worldBuildings())if(!b.stored&&(friendScene||b.id!==moving?.id))list.push({type:b.type,x:b.x,y:b.y,l:b.l,building:b,options:{mask:types[b.type].wall?wallMask(b):undefined,rotation:b.r||0},z:b.x+b.y+types[b.type].size});
  return list.sort((a,b)=>a.z-b.z||a.x-b.x);
}
function nodeScale(n){
  if(n.type==='shrub')return n.scale;
  const scale=n.size==='ancient'?1.12:n.size==='young'?.70:.87;
  const distance=Math.hypot(n.x-32,n.y-32),villageEdge=Math.min(1,.84+distance*.012);
  return scale*villageEdge*(.90+rand(n.x,n.y,211)*.20);
}
const earthPlotPaths=new Map(),plateSprites=new Map();
const earthPlotColors=['#42591f0a','#42591f12','#42591f29'];
const quarryPlotColors=['#795c350a','#795c3511','#795c3526'];
function foundationSprite(size,material){
  const key=size+':'+material;
  if(!plateSprites.has(key))plateSprites.set(key,rasterModel('foundation',buildingPlateFaces(size,material),MODEL_SAMPLE,false,false));
  return plateSprites.get(key);
}
function drawFittedFoundation(ctx,type,level,x,y,mag=1,outpost=false){
  const material=foundationMaterial(type,level,outpost);
  if(!material)return;
  const size=types[type].size,m=foundationSprite(size,material),scale=mag*foundationScale(type);
  ctx.drawImage(m.cv,x+m.x*scale,y+size*16*(mag-scale)+m.y*scale,m.w*scale,m.h*scale);
}
function drawBuildingGround(o,ctx){
  const kind=o.building&&buildingPlotKind(o.type,o.l);
  if(!kind)return;
  const [x,y]=iso(o.x,o.y),size=types[o.type].size;
  if(kind==='plate'){
    drawFittedFoundation(ctx,o.type,o.l,x,y);
    if(o.doorAccess){
      // Carry the path over the opaque plate up to the door.
      const path=new Path2D(),plot=new Path2D();
      traceDoorPath(path,o.doorAccess);
      plot.moveTo(x,y);plot.lineTo(x+size*32,y+size*16);
      plot.lineTo(x,y+size*32);plot.lineTo(x-size*32,y+size*16);plot.closePath();
      ctx.save();ctx.clip(plot);ctx.fillStyle=villagePathColor;ctx.fill(path);ctx.restore();
    }
    return;
  }
  if(!earthPlotPaths.has(size)){
    earthPlotPaths.set(size,[.078,.109,.142].map(inset=>{
      const path=new Path2D(),span=size-2*inset;
      path.roundRect(inset,inset,span,span,size===1?.135:.235);
      return path;
    }));
  }
  const colors=o.type==='quarry'?quarryPlotColors:earthPlotColors;
  ctx.save();ctx.transform(32,16,-32,16,x,y);
  earthPlotPaths.get(size).forEach((path,i)=>{
    ctx.fillStyle=colors[i];ctx.fill(path);
  });
  ctx.restore();
}
function footprint(type,x,y,col,stroke,ctx=c){
  const n=types[type].size;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const [a,b]=iso(x+i,y+j);diamond(ctx,a,b,col);
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.25/scale;ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(a+32,b+16);ctx.lineTo(a,b+32);ctx.lineTo(a-32,b+16);ctx.closePath();ctx.stroke();}
  }
}
function shadow(o,ctx=c){
  if(o.building?.buildEndsAt)return;
  if(o.decor&&(Object.hasOwn(harbourModels,o.type)||['grass','flowers','fern','reeds','duneGrass','offshoreIslet'].includes(o.type)))return;
  const [x,groundY]=iso(o.x,o.y),y=groundY-(o.lift||0),n=types[o.type]?.size||1,m=objectModelSprite(o,'full',4),s=m.shadow;
  const factor=o.s||1;ctx.globalAlpha=o.decor ? .16 : .24;
  ctx.save();ctx.translate(x,y+16);ctx.scale(factor*mineMapVisualScale(o.type),factor*mineMapVisualScale(o.type));ctx.drawImage(s.cv,s.x,s.y-16,s.w,s.h);ctx.restore();ctx.globalAlpha=1;
  const contact=n*factor*mineMapVisualScale(o.type)*(types[o.type]?.wall?wallThicknessScale:o.building?buildingVisualFactor(o.type):1);
  ctx.fillStyle=o.building?'#29391b26':'#243d1c18';ctx.beginPath();ctx.ellipse(x+1,y+n*16+1,19*contact,7*contact,0,0,Math.PI*2);ctx.fill();
}
