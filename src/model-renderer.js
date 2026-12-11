// High resolution orthographic assets, rasterized from independent authored meshes.
// The geometry, silhouette hit masks and ground shadows share one source of truth.
const modelCache = new Map();
const naturalTypes = new Set(['rock','flowers','grass','fern','reeds',...Object.keys(wildlifeModels),...Object.keys(harbourModels),...Object.keys(coastalModels).filter(type=>!Object.hasOwn(types,type))]);
const MODEL_SAMPLE = 4;
const projectModel = p => [(p[0]-p[1])*32,(p[0]+p[1])*16-p[2]*40];
function daylightRgb(type,hex){
  const color=parseInt(hex.slice(1),16),r=color>>16,g=color>>8&255,b=color&255;
  const luma=.213*r+.715*g+.072*b;
  const leafy=naturalTypes.has(type)&&g>r*1.1&&g>b*1.13;
  const broadleaf=type==='tree'||type==='shrub';
  const channels=leafy
    ? [r*(broadleaf?1.16:1.02)+5,g*(broadleaf?1.18:1.14)+4,b*(broadleaf?.92:1.01)+3]
    : [luma+(r-luma)*1.18+10,luma+(g-luma)*1.18+9,luma+(b-luma)*1.18+7];
  return channels.map(channel=>Math.max(0,Math.min(255,Math.round(channel))));
}
function landingCraftLightColor(face,level,lights){
  if(!lights||level===1&&lights==='green')return face.color;
  // The lamps are baked into the vertex colours. Isolate their lenses from the fittings.
  const lens=face.p.every(([x,y,z])=>{
    if(level===1)return x>=1.888&&x<=1.992&&Math.abs(y)<=.168&&z>=.668&&z<=.677;
    if(level===2)return x>=2.784&&x<=2.868&&y>=.353&&y<=.437&&z>=.541&&z<=.630;
    return x>=3.350&&x<=3.381&&z>=.607&&z<=.641&&(Math.abs(y-.479)<=.030||Math.abs(y+.444)<=.030);
  });
  if(!lens)return face.color;
  const shade=Math.max(parseInt(face.color.slice(1,3),16),parseInt(face.color.slice(3,5),16))/255;
  const rgb=lights==='red'?[Math.min(255,shade*245+44),shade*60+4,shade*36+4]:
    [shade*163,Math.min(255,shade*242+36),shade*55];
  return '#'+rgb.map(channel=>Math.round(channel).toString(16).padStart(2,'0')).join('');
}
const landingRampMotionFrames=18;
const utilityRampFaces=new Set(utilityRampFaceRanges.flatMap(([start,end])=>Array.from({length:end-start},(_,i)=>start+i)));
function mesh(type, level=1, options={}) {
  if(type==='landingCraft'&&(options.rotation||options.ramp||options.lights||options.rampStep)){
    const progress=(options.rampStep??0)/landingRampMotionFrames;
    const suppliedRamp=level===1&&(options.ramp||progress);
    const angle=(options.rotation||0)*Math.PI/6,cos=Math.cos(angle),sin=Math.sin(angle);
    const [length,beam,height]=landingCraftModelScales[level-1];
    const openAngle=Math.atan2(.91,.42)*(1-progress),utilityAngle=71*Math.PI/180*progress;
    const openCos=options.ramp?.42:Math.cos(openAngle),openSin=options.ramp?.91:Math.sin(openAngle);
    const utilityCos=Math.cos(utilityAngle),utilitySin=Math.sin(utilityAngle),extension=1-.48*progress;
    return importedMesh(suppliedRamp?'landingCraftRampDown':type,level,harbourModels).map((face,index)=>({
      ...face,color:landingCraftLightColor(face,level,options.lights),p:face.p.map(([x,y,z])=>{
        if(suppliedRamp&&progress&&utilityRampFaces.has(index)){
          // Raise the Utility ramp about its exported hinge as the panel retracts.
          const dx=x-.158,dz=z-.372;
          x=.164+(.158+dx*utilityCos+dz*utilitySin-.164)*extension;
          z=.364+(.372-dx*utilitySin+dz*utilityCos-.364)*extension;
        }else if(!suppliedRamp&&(options.ramp||progress)&&x<.24*length&&Math.abs(y)<.48*beam&&z>.46*height){
          const dx=x-.233*length,dz=z-.467*height;
          x=.233*length+dx*openCos-dz*openSin;z=.467*height+dx*openSin+dz*openCos;
        }
        return [x*cos-y*sin,x*sin+y*cos,z];
      })
    }));
  }
  if(type==='harbourBoat'&&options.rotation||Object.hasOwn(wildlifeModels,type)){
    const angle=(options.rotation||0)*Math.PI/6,cos=Math.cos(angle),sin=Math.sin(angle);
    return importedMesh(type,level,type==='harbourBoat'?harbourModels:wildlifeModels).map(face=>({
      ...face,p:face.p.map(([x,y,z])=>[x*cos-y*sin,x*sin+y*cos,z])
    }));
  }
  if(Object.hasOwn(harbourModels,type))return importedMesh(type,level,harbourModels);
  if(!naturalTypes.has(type))return buildingMesh(type,level,options);
  return Object.hasOwn(coastalModels,type)?importedMesh(type,level):natureMesh(type,level);
}
function modelSprite(type, level=1, mode='full', sampleOverride=0, options={}, cache=modelCache) {
  const ratio=naturalTypes.has(type)?3:sampleOverride||(scale*dpr<=4.2?MODEL_SAMPLE:8);
  const key=type+':'+level+':'+mode+':'+ratio+':'+(options.mask??'')+':'+(options.rotation||0)+(options.yaw?':'+options.yaw:'')+
    (type==='hq'&&options.enemy?':enemy':'')+(type==='landingCraft'&&options.ramp?':ramp':'')+
    (type==='landingCraft'&&options.rampStep?':ramp-'+options.rampStep:'')+
    (type==='landingCraft'&&options.lights?':'+options.lights:'')+(options.kick?':kick':'');
  if(cache?.has(key)) return cache.get(key);
  const geometry=mesh(type,level,options);
  const isolatedPart=mode==='crops'||mode==='watch-cover';
  const faces=mode==='quarry-preview'?geometry.concat(quarryWorkerPreview()):
    mode==='preview'?geometry.concat(buildingPlateFaces(types[type].size)):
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
  for(const f of faces) {
    const verts=f.p.map(p=>{const [x,y]=project(p);return [(x-minX)*ratio,(y-minY)*ratio,depthAt(p)+(f.bias||0)];});
    const [r,g,b]=daylightRgb(type,f.color);
    for(let t=1;t<verts.length-1;t++) {
      const A=verts[0],B=verts[t],C=verts[t+1];
      const den=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1]);
      if(Math.abs(den)<1e-8) continue;
      const x0=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0]))),x1=Math.min(W-1,Math.ceil(Math.max(A[0],B[0],C[0])));
      const y0=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1]))),y1=Math.min(H-1,Math.ceil(Math.max(A[1],B[1],C[1])));
      const ux=(B[1]-C[1])/den,uy=(C[0]-B[0])/den,vx=(C[1]-A[1])/den,vy=(A[0]-C[0])/den;
      for(let y=y0;y<=y1;y++) {
        let u=ux*(x0+.5-C[0])+uy*(y+.5-C[1]);
        let v=vx*(x0+.5-C[0])+vy*(y+.5-C[1]);
        for(let x=x0;x<=x1;x++,u+=ux,v+=vx) {
          const w=1-u-v;
          if(u<-.000001||v<-.000001||w<-.000001) continue;
          const z=u*A[2]+v*B[2]+w*C[2],i=y*W+x;
          if(z<depth[i]-.00001) continue;
          depth[i]=z;
          pixels[i*4]=r;pixels[i*4+1]=g;pixels[i*4+2]=b;pixels[i*4+3]=255;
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
  return {cv,x:minX,y:minY,w:W/ratio,h:H/ratio,pixels,ratio,shadow,faceCount:faces.length};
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
function drawModel(type,x,y,level=1,alpha=1,ctx=c,scaleFactor=1,mode='full',sampleOverride=0,options={}) {
  const m=modelSprite(type,level,mode,sampleOverride,options),[a,b]=iso(x,y);
  ctx.globalAlpha=alpha;
  if(scaleFactor===1)ctx.drawImage(m.cv,a+m.x,b+m.y,m.w,m.h);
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
function art(type,level=1){const m=modelSprite(type,level,buildingPreviewMode(type,level),4);return m.url||(m.url=m.cv.toDataURL('image/png'));}
function showroomArt(type,level){
  const m=modelSprite(type,level,types[type]?buildingPreviewMode(type,level):'full',2,{},null);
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
  for(const b of worldBuildings())if(!b.stored&&b.id!==moving?.id)list.push({type:b.type,x:b.x,y:b.y,l:b.l,building:b,options:{mask:types[b.type].wall?wallMask(b):undefined,rotation:b.r||0},z:b.x+b.y+types[b.type].size});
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
function drawBuildingGround(o,ctx){
  const kind=o.building&&buildingPlotKind(o.type,o.l);
  if(!kind)return;
  const [x,y]=iso(o.x,o.y),size=types[o.type].size;
  if(kind==='plate'){
    if(!plateSprites.has(size)){
      plateSprites.set(size,rasterModel('steel plate',buildingPlateFaces(size),MODEL_SAMPLE,false,false));
    }
    const m=plateSprites.get(size);
    ctx.drawImage(m.cv,x+m.x,y+m.y,m.w,m.h);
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
  if(o.decor&&['grass','flowers','fern','reeds','duneGrass','harbourApproach','harbourPier','offshoreIslet'].includes(o.type))return;
  const [x,groundY]=iso(o.x,o.y),y=groundY-(o.lift||0),n=types[o.type]?.size||1,m=objectModelSprite(o,'full',4),s=m.shadow;
  const factor=o.s||1;ctx.globalAlpha=o.decor ? .16 : .24;
  ctx.save();ctx.translate(x,y+16);ctx.scale(factor,factor);ctx.drawImage(s.cv,s.x,s.y-16,s.w,s.h);ctx.restore();ctx.globalAlpha=1;
  const contact=n*factor*(types[o.type]?.wall?wallThicknessScale:1);
  ctx.fillStyle=o.building?'#29391b26':'#243d1c18';ctx.beginPath();ctx.ellipse(x+1,y+n*16+1,19*contact,7*contact,0,0,Math.PI*2);ctx.fill();
}
