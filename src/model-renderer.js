// High resolution orthographic assets, rasterized from independent authored meshes.
// The geometry, silhouette hit masks and ground shadows share one source of truth.
const modelCache = new Map();
const naturalTypes = new Set(['tree','pine','rock','shrub','flowers','grass','fern','reeds']);
const MODEL_SAMPLE = 4;
const projectModel = p => [(p[0]-p[1])*32,(p[0]+p[1])*16-p[2]*40];
function mesh(type, level=1, options={}) {
  return naturalTypes.has(type) ? natureMesh(type,level) : buildingMesh(type,level,options);
}
function modelSprite(type, level=1, mode='full', sampleOverride=0, options={}) {
  const ratio=sampleOverride||(naturalTypes.has(type)||scale*dpr<=4.2?MODEL_SAMPLE:8);
  const key=type+':'+level+':'+mode+':'+ratio+':'+(options.mask??'')+':'+(options.rotation||0);
  if(modelCache.has(key)) return modelCache.get(key);
  const faces=mesh(type,level,options).filter(f=>mode!=='base'||f.part!=='rotor');
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const f of faces) for(const p of f.p) {
    const [x,y]=projectModel(p);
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
    const verts=f.p.map(p=>{const [x,y]=projectModel(p);return [(x-minX)*ratio,(y-minY)*ratio,p[0]+p[1]+.8*p[2]+(f.bias||0)];});
    const color=parseInt(f.color.slice(1),16),r=color>>16,g=color>>8&255,b=color&255;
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
          // A restrained material grain remains aligned with the model at any zoom.
          const grain=1+((Math.imul((x/2)|0,374761393)^Math.imul((y/2)|0,668265263))>>>28)/900-.008;
          pixels[i*4]=r*grain;pixels[i*4+1]=g*grain;pixels[i*4+2]=b*grain;pixels[i*4+3]=255;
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
      if(dz>.075&&dz<.9) occlusion+=.035;
    }
    if(occlusion){pixels[i*4]*=1-occlusion;pixels[i*4+1]*=1-occlusion;pixels[i*4+2]*=1-occlusion;}
  }
  ctx.putImageData(im,0,0);
  const shadow=makeModelShadow(faces);
  const result={cv,x:minX,y:minY,w:W/ratio,h:H/ratio,pixels,ratio,shadow,faceCount:faces.length};
  modelCache.set(key,result);return result;
}
function makeModelShadow(faces) {
  const project=p=>[(p[0]-p[1]+.87*p[2])*32,(p[0]+p[1]+.43*p[2])*16+2];
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
  for(const f of faces)for(const v of f.p){const [x,y]=project(v);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  x0=Math.floor(x0)-5;y0=Math.floor(y0)-5;x1=Math.ceil(x1)+5;y1=Math.ceil(y1)+5;
  const mask=document.createElement('canvas');mask.width=(x1-x0)*2;mask.height=(y1-y0)*2;
  const ctx=mask.getContext('2d');ctx.scale(2,2);ctx.translate(-x0,-y0);ctx.fillStyle='#173c2b';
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
function modelHit(type,x,y,level,wx,wy,options={}) {
  const rotating=type==='windmill'||type==='lumber';
  const m=modelSprite(type,level,rotating?'base':'full',4,options),[a,b]=iso(x,y);
  const px=Math.floor((wx-a-m.x)*m.ratio),py=Math.floor((wy-b-m.y)*m.ratio);
  if(px>=0&&py>=0&&px<m.cv.width&&py<m.cv.height&&m.pixels[(py*m.cv.width+px)*4+3]>110)return true;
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
function art(type,level=1){const m=modelSprite(type,level,'full',4);return m.url||(m.url=m.cv.toDataURL('image/png'));}
function objectModelOptions(o){
  if(o.options)return o.options;
  return o.building?{mask:types[o.type]?.wall?wallMask(o.building):undefined,rotation:o.building.r||0}:{};
}
function objectModelSprite(o,mode='full',sample=4){return modelSprite(o.type,o.l||1,mode,sample,objectModelOptions(o));}
function drawObjectModel(o,ctx=c){
  const mode=o.building&&(o.type==='windmill'||o.type==='lumber')?'base':'full';
  return drawModel(o.type,o.x,o.y,o.l||1,o.alpha??(o.building?.buildEndsAt&&!o.building.upgradeTo? .78:1),ctx,o.s||1,mode,0,objectModelOptions(o));
}
function objects(){
  const list=[];
  for(const n of nodeMap.values())if(nodeAt(n.x,n.y)===n)list.push({type:n.type,x:n.x,y:n.y,l:n.variant||1+Math.floor(rand(n.x,n.y,307)*3),node:n,z:n.x+n.y+1});
  for(const b of worldBuildings())if(!b.stored&&b.id!==moving?.id)list.push({type:b.type,x:b.x,y:b.y,l:b.l,building:b,options:{mask:types[b.type].wall?wallMask(b):undefined,rotation:b.r||0},z:b.x+b.y+types[b.type].size});
  return list.sort((a,b)=>a.z-b.z||a.x-b.x);
}
function footprint(type,x,y,col,stroke){
  const n=types[type].size;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const [a,b]=iso(x+i,y+j);diamond(c,a,b,col);
    if(stroke){c.strokeStyle=stroke;c.lineWidth=1.2;c.beginPath();c.moveTo(a,b);c.lineTo(a+32,b+16);c.lineTo(a,b+32);c.lineTo(a-32,b+16);c.closePath();c.stroke();}
  }
}
function shadow(o,ctx=c){
  if(o.decor&&['grass','flowers','fern','reeds'].includes(o.type))return;
  const [x,y]=iso(o.x,o.y),n=types[o.type]?.size||1,m=objectModelSprite(o,'full',4),s=m.shadow;
  const factor=o.s||1;ctx.globalAlpha=o.decor ? .11 : .18;
  ctx.save();ctx.translate(x,y+16);ctx.scale(factor,factor);ctx.drawImage(s.cv,s.x,s.y-16,s.w,s.h);ctx.restore();ctx.globalAlpha=1;
  ctx.fillStyle=o.building?'#29391b26':'#243d1c18';ctx.beginPath();ctx.ellipse(x+1,y+n*16+1,n*19*factor,n*7*factor,0,0,Math.PI*2);ctx.fill();
}
