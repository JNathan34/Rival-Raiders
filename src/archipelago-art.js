const ArchipelagoArt=(()=>{
  let waterTexture;
  const waterPatterns=new WeakMap(),seaTileWidth=440,seaTileHeight=272,seaSample=2;
  const wave=(seed,index,salt=0)=>rand(seed,index,salt+731);
  function waterPattern(ctx){
    if(!waterTexture){
      waterTexture=document.createElement('canvas');
      waterTexture.width=seaTileWidth*seaSample;waterTexture.height=seaTileHeight*seaSample;
      const brush=waterTexture.getContext('2d');
      brush.scale(seaSample,seaSample);
      for(let i=0;i<820;i++){
        const x=wave(8,i)*seaTileWidth,y=wave(12,i)*seaTileHeight,span=2+wave(2,i)*13;
        brush.strokeStyle=i%7===0?'#b9f2f552':i%5?'#e4ffff29':'#052a4032';
        brush.lineWidth=.65+wave(6,i)*.8;
        const shiftsX=x+span+1>seaTileWidth?[0,-seaTileWidth]:x<1?[0,seaTileWidth]:[0];
        const shiftsY=y<4?[0,seaTileHeight]:y>seaTileHeight-1?[0,-seaTileHeight]:[0];
        // Continue strokes across both tile edges so no seam appears at fractional zoom.
        for(const dx of shiftsX)for(const dy of shiftsY){
          const px=x+dx,py=y+dy;
          brush.beginPath();brush.moveTo(px,py);brush.quadraticCurveTo(px+span*.45,py-3,px+span,py-2);brush.stroke();
        }
      }
    }
    let pattern=waterPatterns.get(ctx);
    if(!pattern){pattern=ctx.createPattern(waterTexture,'repeat');if(pattern)waterPatterns.set(ctx,pattern);}
    return pattern;
  }
  function drawWater(ctx,w,h,view,scouting,time=0){
    const {x,y,zoom}=view,seconds=time*.001;
    const wash=ctx.createLinearGradient(0,0,w,h);
    wash.addColorStop(0,scouting?'#287d94':'#103854');
    wash.addColorStop(.44,scouting?'#278f9f':'#146b83');
    wash.addColorStop(1,scouting?'#155e7a':'#103b5e');
    ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
    const pattern=waterPattern(ctx);
    if(!pattern)return;
    // Anchor the ripples to the same world coordinates as islands and clouds.
    // Fade fine detail at far zoom, where the smallest waves fall below a pixel.
    const driftX=(seconds*8)%seaTileWidth,driftY=(seconds*3.5)%seaTileHeight;
    const offsetX=x+driftX*zoom,offsetY=y+driftY*zoom,scale=zoom/seaSample;
    ctx.save();ctx.translate(offsetX,offsetY);ctx.scale(scale,scale);
    ctx.fillStyle=pattern;ctx.globalAlpha*=Math.max(0,Math.min(1,(zoom-.18)/.42));
    ctx.fillRect(-offsetX/scale,-offsetY/scale,w/scale,h/scale);
    ctx.restore();
    if(qualityMode!=='low')drawSeaWildlife(ctx,w,h,view,scouting,seconds);
  }
  function contour(seed,rx,ry){
    const points=Array.from({length:20},(_,i)=>{
      const a=i*Math.PI/10,edge=.94+.15*wave(seed,i)+.085*Math.sin(a*3+wave(seed,41)*6.28);
      return [Math.cos(a)*rx*edge+Math.sin(a*2)*rx*.085,Math.sin(a)*ry*edge+Math.cos(a*3)*ry*.065];
    });
    const path=new Path2D();
    const [lastX,lastY]=points.at(-1),[firstX,firstY]=points[0];
    path.moveTo((lastX+firstX)/2,(lastY+firstY)/2);
    points.forEach(([x,y],i)=>{
      const [nx,ny]=points[(i+1)%points.length];
      path.quadraticCurveTo(x,y,(x+nx)/2,(y+ny)/2);
    });
    path.closePath();
    return path;
  }
  function coast(ctx,x,y,rx,ry,seed,scouting=false){
    const path=contour(seed,rx,ry);
    ctx.save();ctx.translate(x,y);
    for(const [factor,color] of [[1.22,'#61dfcd21'],[1.112,'#8fefd14f'],[1.042,'#d0fffaba']]){
      ctx.save();ctx.scale(factor,factor);ctx.fillStyle=color;ctx.fill(path);ctx.restore();
    }
    ctx.translate(0,ry*.032);ctx.fillStyle='#877a55';ctx.fill(path);ctx.translate(0,-ry*.032);
    const sand=ctx.createLinearGradient(-rx,-ry,rx,ry);
    sand.addColorStop(0,'#d1b477');sand.addColorStop(.65,'#f5dba0');sand.addColorStop(1,'#e4c486');
    ctx.fillStyle=sand;ctx.fill(path);
    ctx.save();ctx.translate(-rx*.018,-ry*.072);ctx.scale(.91,.87);
    const grass=ctx.createLinearGradient(-rx,-ry,rx,ry);
    grass.addColorStop(0,'#80b94c');grass.addColorStop(.6,'#9ac951');grass.addColorStop(1,'#68973a');
    ctx.fillStyle=grass;ctx.fill(path);
    ctx.clip(path);
    for(let i=0;i<(scouting?450:90);i++){
      const px=(wave(seed,i,7)*2-1)*rx,py=(wave(seed,i,9)*2-1)*ry;
      ctx.fillStyle=i%3?'#518a3552':'#def58c58';
      ctx.beginPath();ctx.ellipse(px,py,rx*(.003+wave(seed,i,13)*.012),ry*.011,0,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();ctx.restore();
  }
  const enemyBase=site=>site.kind==='friend'||site.kind==='ai'&&!state.archipelago.camps[site.id]?.owned||
    site.kind==='resource'&&!state.archipelago.outposts[site.id]?.owned;
  function sprite(ctx,type,level,x,y,scaleFactor,enemy,rotation){
    const m=modelSprite(type,level,'full',3,{enemy:enemy&&type==='hq',rotation});
    ctx.drawImage(m.cv,x+m.x*scaleFactor,y+m.y*scaleFactor,m.w*scaleFactor,m.h*scaleFactor);
  }
  const islandCache=new Map();
  const sectors=[chartHomeSector,...archipelagoRegions];
  const sitesBySector=new Map(sectors.map(sector=>[sector.id,[]]));
  for(const site of archipelagoSites)sitesBySector.get(site.region||'home').push(site);
  for(const [i,sector] of sectors.entries()){
    const decorations=sector.id==='home'
      ? [[-224,51,31],[-79,-129,34],[109,95,27],[65,174,21],[188,11,24],[-69,100,19]]
      : [[-182,88,i%3===0?53:32],[119,143,25],[-20,-141,19],[37,-57,25]];
    for(const [j,[x,y,radius]] of decorations.entries()){
      const seed=805+i*4+j,spread=i===0?0:16;
      sitesBySector.get(sector.id).push({id:sector.id+'-islet-'+j,kind:'islet',
        x:sector.x+x+(wave(seed,26)-.5)*spread,y:sector.y+y+(wave(seed,27)-.5)*spread,radius,seed});
    }
  }

  function islandSize(site){
    const rx=site.kind==='home'?102:site.radius??(48+wave(site.seed,4)*24);
    return {rx,ry:rx*(site.kind==='home'?.51:.47+.15*wave(site.seed,5))};
  }

  const homeRoutes=[['gull',-3,-108,59,23,20,2],['gull',137,32,25,32,17,2],
    ['fish',134,-65,33,17,15,5],['turtle',-135,43,31,22,34,1]];
  const scoutRoutes=[['gull',32,-213,149,25,21,3],['gull',146,220,91,24,18,2],
    ['fish',246,205,46,16,16,5],['turtle',-227,224,47,15,38,1]];
  const openWaterRoutes=[['gull',7,-167,82,21,22,2],['fish',9,48,30,20,16,4],['turtle',-90,138,25,19,37,1]];
  const schoolSpread=[0,6,-4,10,-8];

  function drawGull(ctx,seconds,index){
    const stroke=Math.sin(seconds*3.1+index)>-.18?.55+Math.sin(seconds*11+index*.8)*.22:.72;
    const span=11*stroke+4;
    ctx.fillStyle='#0c38465a';
    ctx.beginPath();ctx.ellipse(-3,4,7,span*.72,0,0,Math.PI*2);ctx.fill();
    for(const side of [-1,1]){
      ctx.fillStyle='#fff9e7';ctx.beginPath();ctx.moveTo(2,0);
      ctx.quadraticCurveTo(5,side*span*.5,-2,side*span);
      ctx.quadraticCurveTo(-4,side*span*.67,-3,side*span*.31);ctx.lineTo(-5,0);ctx.fill();
      ctx.fillStyle='#57717b';ctx.beginPath();ctx.moveTo(-2,side*span);
      ctx.quadraticCurveTo(-4,side*span*.7,-3,side*span*.67);ctx.lineTo(.3,side*span*.75);ctx.fill();
    }
    ctx.fillStyle='#fffbea';ctx.beginPath();ctx.ellipse(.1,0,6.5,2.15,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#eeba72';ctx.fillRect(5.7,-.75,2.5,1.5);
  }

  function drawSeaWildlife(ctx,w,h,view,scouting,seconds){
    const {x,y,zoom}=view;
    const visibility=Math.min(1,Math.max(0,(zoom-.27)/.19));
    if(!visibility)return;
    const left=-x/zoom,right=(w-x)/zoom,top=-y/zoom,bottom=(h-y)/zoom;
    const visible=(x,y,rx,ry)=>x+rx>=left&&x-rx<=right&&y+ry>=top&&y-ry<=bottom;
    const routes=(list,originX,originY,seed)=>{
      for(const [type,dx,dy,rx,ry,period,count] of list){
        const cx=originX+dx,cy=originY+dy;
        if(!visible(cx,cy,rx+28,ry+28))continue;
        for(let i=count-1;i>=0;i--){
          const angle=(seconds/period+seed*.21)*2*Math.PI-i*(type==='gull'?.39:.20);
          const spread=type==='fish'?schoolSpread[i]:i*4;
          const px=cx+(rx+spread)*Math.cos(angle),py=cy+(ry+spread*.58)*Math.sin(angle);
          const heading=Math.atan2(ry*Math.cos(angle),-rx*Math.sin(angle));
          ctx.save();ctx.translate(px,py);
          if(type==='gull'){
            ctx.globalAlpha=visibility*.92;ctx.rotate(heading);
            drawGull(ctx,seconds,i);
          }else{
            const turtle=type==='turtle';
            // Match the existing isometric wildlife's facing to its chart-space route.
            const modelHeading=Math.atan2(Math.sin(heading)*2,Math.cos(heading))-Math.PI/4;
            const facing=wildlifeFacing(modelHeading);
            const pose=1+Number(Math.sin(seconds*(turtle?6:12)+i)>0);
            const model=modelSprite(type,pose,'full',2,{rotation:facing});
            const scale=turtle?1.04:.94-i*.04;
            ctx.globalAlpha=visibility*(turtle?.9:.67);
            ctx.drawImage(model.cv,(model.x-model.w*.1)*scale,(model.y+model.h*.19)*scale,model.w*scale,model.h*scale);
            if(turtle||i===0)drawSwimmerWake(ctx,{heading:modelHeading,x:0,y:0,s:scale},seconds*1000,visibility);
          }
          ctx.restore();
        }
      }
    };
    ctx.save();ctx.translate(x,y);ctx.scale(zoom,zoom);
    if(scouting)routes(scoutRoutes,0,0,2.8);
    else for(const sector of revealed){
      if(!visible(sector.x,sector.y,chartSectorWidth/2,chartSectorHeight/2))continue;
      routes(sector===chartHomeSector?homeRoutes:openWaterRoutes,sector.x,sector.y,1.5+sector.col*.13+sector.row*.25);
    }
    ctx.restore();
  }

  function paintIsland(ctx,site,camp,enemy){
    const {seed}=site,{rx,ry}=islandSize(site),kind=camp?'village':site.kind,home=kind==='home';
    coast(ctx,0,0,rx,ry,seed);
    const details=[];
    for(let i=0;i<(home?25:kind==='islet'?Math.round(rx*.31):17);i++){
      const angle=wave(seed,i,35)*Math.PI*2;
      const radius=(kind==='islet'?.17:.52)+wave(seed,i,36)*(kind==='islet'?.53:.29);
      const x=Math.cos(angle)*radius*rx,y=Math.sin(angle)*radius*ry;
      if(kind!=='islet'&&y>0&&Math.abs(x)<rx*.55)continue;
      const type=(i+seed)%7===0?'rock':i%5===0?'palm':'tree';
      details.push([type,1+(i+seed)%3,x,y,.29+wave(seed,i,38)*.22,y]);
    }
    function place(type,level,x,y,mag){
      // Meshes are anchored to the back corner. Centre their footprints on land.
      details.push([type,level,x,y-types[type].size*16*mag,mag,y+types[type].size*16*mag]);
    }
    if(kind==='village'){
      for(const [x,y] of [[-14,-10],[15,2],[-11,13]])place('cottage',2,x,y,.28);
    }
    if(kind!=='village'&&kind!=='islet'){
      place('hq',13,0,3,home?.5:.38);
      if(home){
        place('tower',1,-37,13,.32);
        place('cottage',2,34,15,.34);
      }
    }
    details.sort((a,b)=>a[5]-b[5]);
    for(const [type,level,x,y,mag] of details)sprite(ctx,type,level,x,y,mag,enemy);
  }

  function islandImage(site){
    const camp=state.archipelago.camps[site.id]?.owned,enemy=enemyBase(site);
    const key=site.id+(camp?':camp':enemy?':enemy':'');
    let image=islandCache.get(key);
    if(image)islandCache.delete(key);
    else{
      const {rx,ry}=islandSize(site);
      const halfWidth=Math.ceil(rx*1.32+9),above=Math.ceil(ry*1.18+49),below=Math.ceil(ry*1.32+9);
      const canvas=document.createElement('canvas');
      canvas.width=2*halfWidth;canvas.height=above+below;
      const ctx=canvas.getContext('2d');
      ctx.translate(halfWidth,above);
      paintIsland(ctx,site,camp,enemy);
      image={canvas,left:site.x-halfWidth,top:site.y-above};
    }
    islandCache.set(key,image);
    if(islandCache.size>256)islandCache.delete(islandCache.keys().next().value);
    return image;
  }

  const cloudContours=new Map();
  function cloudContour(sector){
    if(cloudContours.has(sector))return cloudContours.get(sector);
    const path=new Path2D();
    const corners=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]];
    for(const [i,[a,b]] of corners.entries()){
      const [c,d]=corners[(i+1)%4];
      for(let j=0;j<32;j++){
        const x=(sector.col+a+(c-a)*j/32)*chartSectorWidth;
        const y=(sector.row+b+(d-b)*j/32)*chartSectorHeight;
        const px=x+30*Math.sin(y*.028+x*.007)+13*Math.sin(y*.066-x*.009);
        const py=y+31*Math.sin(x*.024-y*.007)+14*Math.cos(x*.057+y*.014);
        if(i===0&&j===0)path.moveTo(px,py);
        else path.lineTo(px,py);
      }
    }
    path.closePath();
    cloudContours.set(sector,path);
    return path;
  }

  let cloudTexture,fogAtlas,chartSignature='';
  let revealed=[chartHomeSector];
  const cloudDensity=.38;
  const {left,right,top,bottom}=chartBounds;
  function cloudTile(){
    if(cloudTexture)return cloudTexture;
    const tile=document.createElement('canvas');
    tile.width=421;tile.height=301;
    const ctx=tile.getContext('2d');
    ctx.fillStyle='#edf2f5';
    ctx.fillRect(0,0,tile.width,tile.height);
    for(let i=0;i<52;i++){
      const x=wave(212,i,3)*tile.width,y=wave(212,i,8)*tile.height,r=24+wave(212,i,24)*54;
      for(let row=-1;row<=1;row++)for(let col=-1;col<=1;col++){
        const px=x+col*tile.width,py=y+row*tile.height;
        if(px+r<=0||px-r>=tile.width||py+r<=0||py-r>=tile.height)continue;
        const shade=ctx.createRadialGradient(px-r*.13,py-r*.23,0,px,py,r);
        shade.addColorStop(0,i%4?'#fffffff5':'#cfdae4ab');
        shade.addColorStop(.48,i%4?'#fffefa9b':'#d1deea55');
        shade.addColorStop(1,'#eff4fa00');
        ctx.fillStyle=shade;ctx.fillRect(px-r,py-r,r*2,r*2);
      }
    }
    cloudTexture=tile;
    return tile;
  }

  function paintTravelCloud(canvas,seed){
    const w=canvas.width=768,h=canvas.height=840,ctx=canvas.getContext('2d');
    const edge=ctx.createLinearGradient(w*.80,0,w*.88,0);
    edge.addColorStop(0,'#fff');edge.addColorStop(1,'#fff0');
    ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
    function puff(x,y,rx,ry,stops){
      ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
      const glow=ctx.createRadialGradient(-.13,-.22,0,0,0,1);
      stops.forEach(([offset,color])=>glow.addColorStop(offset,color));
      ctx.fillStyle=glow;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
    for(let i=0;i<10;i++){
      const x=w*(.815+wave(seed,i,8)*.045),y=(i+.3+wave(seed,i,15)*.45)*h/10;
      puff(x,y,w*(.12+wave(seed,i,4)*.025),h*(.065+wave(seed,i,22)*.035),[[0,'#fff'],[.57,'#fff'],[1,'#fff0']]);
    }
    ctx.globalCompositeOperation='source-in';
    const shade=ctx.createLinearGradient(0,0,w*.93,h);
    shade.addColorStop(0,'#b0c4d8');shade.addColorStop(.49,'#e7f0f6');shade.addColorStop(1,'#d7e4ee');
    ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation='source-atop';ctx.globalAlpha=.45;
    ctx.fillStyle=ctx.createPattern(cloudTile(),'repeat');ctx.fillRect(0,0,w,h);
    ctx.globalAlpha=1;
    for(let i=0;i<36;i++){
      const x=w*(.12+wave(seed,i,53)*.78),y=h*wave(seed,i,63),r=50+wave(seed,i,84)*120;
      const stops=i%3?[[0,'#fffefaed'],[.45,'#fffdf7b0'],[1,'#fff0']]:[[0,'#93adc68c'],[1,'#93adc600']];
      puff(x,y,r,r*(.72+wave(seed,i,89)*.4),stops);
    }
    ctx.globalCompositeOperation='source-over';
  }

  function chartFog(){
    const signature=state.archipelago.opened.join('|');
    if(fogAtlas&&signature===chartSignature)return fogAtlas;
    chartSignature=signature;
    revealed=[chartHomeSector,...state.archipelago.opened.map(id=>chartRegions.get(id)).filter(Boolean)];
    if(!fogAtlas){
      fogAtlas=document.createElement('canvas');
      fogAtlas.width=Math.ceil((right-left)*cloudDensity);
      fogAtlas.height=Math.ceil((bottom-top)*cloudDensity);
    }
    const ctx=fogAtlas.getContext('2d');
    ctx.globalCompositeOperation='copy';
    ctx.fillStyle=ctx.createPattern(cloudTile(),'repeat');
    ctx.fillRect(0,0,fogAtlas.width,fogAtlas.height);
    const opening=new Path2D();
    for(const sector of revealed)opening.addPath(cloudContour(sector));
    ctx.save();
    ctx.setTransform(fogAtlas.width/(right-left),0,0,fogAtlas.height/(bottom-top),-left*fogAtlas.width/(right-left),-top*fogAtlas.height/(bottom-top));
    ctx.globalCompositeOperation='destination-out';
    ctx.fillStyle='#fff';
    ctx.shadowColor='#fff9';ctx.shadowBlur=8;
    ctx.fill(opening);
    ctx.restore();
    return fogAtlas;
  }

  function captureCloudCover(region){
    // Cache just the old cloud cover over this region so each fade is a single image draw.
    const fog=chartFog(),sx=fog.width/(right-left),sy=fog.height/(bottom-top),padding=80;
    const halfWidth=chartSectorWidth/2+padding,halfHeight=chartSectorHeight/2+padding;
    const x=Math.max(0,Math.floor((region.x-halfWidth-left)*sx));
    const y=Math.max(0,Math.floor((region.y-halfHeight-top)*sy));
    const canvas=document.createElement('canvas');
    canvas.width=Math.min(fog.width,Math.ceil((region.x+halfWidth-left)*sx))-x;
    canvas.height=Math.min(fog.height,Math.ceil((region.y+halfHeight-top)*sy))-y;
    const brush=canvas.getContext('2d');
    brush.setTransform(sx,0,0,sy,-left*sx-x,-top*sy-y);
    brush.fillStyle='#fff';
    brush.shadowColor='#fff9';brush.shadowBlur=8;
    brush.fill(cloudContour(region));
    brush.setTransform(1,0,0,1,0,0);
    brush.shadowBlur=0;
    brush.globalCompositeOperation='source-in';
    brush.drawImage(fog,x,y,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
    return {canvas,x:left+x/sx,y:top+y/sy,width:canvas.width/sx,height:canvas.height/sy};
  }

  function drawSelectedIsland(ctx,site,image,zoom,progress){
    const {rx,ry}=islandSize(site);
    const spring=progress<.27?1-(1-progress/.27)**3:(1-(progress-.27)/.73)**3;
    const swell=1+.055*spring;
    ctx.save();ctx.translate(site.x,site.y);
    if(progress<1){
      const spread=1.12+.48*(1-(1-progress)**2);
      ctx.beginPath();ctx.ellipse(0,1,rx*spread,ry*spread,-.06,0,Math.PI*2);
      ctx.strokeStyle='#c9fff1';ctx.globalAlpha=.76*(1-progress);ctx.lineWidth=2.5/zoom;ctx.stroke();
    }
    ctx.globalAlpha=1;
    ctx.beginPath();ctx.ellipse(0,1,rx*1.13,ry*1.12,-.06,0,Math.PI*2);
    ctx.strokeStyle='#ffe2a0ba';ctx.lineWidth=1.6/zoom;ctx.stroke();
    ctx.translate(0,-Math.min(13,7/zoom)*spring);ctx.scale(swell,swell);
    ctx.drawImage(image.canvas,image.left-site.x,image.top-site.y);
    ctx.restore();
  }
  function drawChart(ctx,w,h,cam,highlight,discoveries=[],islandSelection=null){
    const {x,y,zoom}=cam,offsetX=w/2-x*zoom,offsetY=h/2-y*zoom;
    const vx=x-w/(2*zoom),vy=y-h/(2*zoom),vr=x+w/(2*zoom),vb=y+h/(2*zoom);
    const fog=chartFog();
    ctx.save();ctx.translate(offsetX,offsetY);ctx.scale(zoom,zoom);
    for(const sector of revealed){
      if(sector.x<vx-415||sector.x>vr+415||sector.y<vy-265||sector.y>vb+265)continue;
      for(const site of sitesBySector.get(sector.id)){
        if(site.x<vx-146||site.x>vr+146||site.y<vy-90||site.y>vb+115)continue;
        if(!archipelagoSiteCharted(site))continue;
        if(site.kind==='home'){
          const {rx,ry}=islandSize(site);
          ctx.beginPath();ctx.ellipse(site.x,site.y+2,rx*1.12,ry*1.14,-.07,0,Math.PI*2);
          ctx.strokeStyle='#e0f7f4dd';ctx.lineWidth=3/zoom;ctx.stroke();
        }
        const image=islandImage(site);
        if(islandSelection?.id===site.id)drawSelectedIsland(ctx,site,image,zoom,islandSelection.progress);
        else ctx.drawImage(image.canvas,image.left,image.top);
      }
    }
    for(const {cloud,opacity} of discoveries){
      ctx.globalAlpha=opacity;
      ctx.drawImage(cloud.canvas,cloud.x,cloud.y,cloud.width,cloud.height);
    }
    ctx.globalAlpha=1;
    // Clip the fog blit to the viewport to avoid resampling the entire map while panning.
    const l=Math.max(vx,left),t=Math.max(vy,top),r=Math.min(vr,right),b=Math.min(vb,bottom);
    const sx=fog.width/(right-left),sy=fog.height/(bottom-top);
    if(r>l&&b>t){
      ctx.drawImage(fog,(l-left)*sx,(t-top)*sy,(r-l)*sx,(b-t)*sy,l,t,r-l,b-t);
    }
    if(vx<left||vy<top||vr>right||vb>bottom){
      ctx.save();
      ctx.translate(left,top);ctx.scale(1/sx,1/sy);
      const area=new Path2D();
      area.rect((vx-left)*sx,(vy-top)*sy,(vr-vx)*sx,(vb-vy)*sy);
      if(r>l&&b>t)area.rect((l-left)*sx,(t-top)*sy,(r-l)*sx,(b-t)*sy);
      ctx.fillStyle=ctx.createPattern(cloudTile(),'repeat');
      ctx.fill(area,'evenodd');
      ctx.restore();
    }
    if(highlight&&!state.archipelago.opened.includes(highlight.region.id)){
      const region=cloudContour(highlight.region);
      ctx.globalAlpha=highlight.opacity;
      ctx.fillStyle='#de49456e';ctx.fill(region);
      ctx.strokeStyle='#b62f3d';ctx.lineWidth=3/zoom;ctx.stroke(region);
    }
    ctx.restore();
  }


  function scoutTransform(w,h,camera){
    const zoom=Math.min(w/730,h*.78/430)*(camera?.zoom??1);
    return {x:w/2-(camera?.x??0)*zoom,y:h*.47-(camera?.y??0)*zoom,zoom};
  }
  const scoutPoint=raidProject;
  const buildingDepth=b=>scoutPoint(b.x,b.y)[1]+(b.size??types[b.type].size)*16;
  const scoutBuildingSprite=(site,b)=>modelSprite(b.type,b.l,'full',3,{enemy:enemyBase(site)&&b.type==='hq',rotation:b.r});
  const scoutBuildingTop=(site,b)=>scoutPoint(b.x,b.y)[1]+scoutBuildingSprite(site,b).y*(b.mag??1);
  const raidTurretHeading={rocketlauncher:1.31,emplauncher:.98,flamethrower:.14};
  const raidDefenseSprites=new Map(),scoutSprites=new WeakMap();
  function raidIdleHeading(b,now){
    const forward=raidTurretHeading[b.type]??Math.PI/2;
    return now?forward+Math.sin(now*.00145+b.x*1.37-b.y*.9)*.65:forward;
  }
  function drawRaidBuilding(ctx,b,enemy,now,heading,recoil=0){
    const [x,y]=scoutPoint(b.x,b.y),mag=b.mag??1;
    const angle=(heading??raidIdleHeading(b,now))-raidIdleHeading(b,0);
    const turn=b.defense&&b.type!=='tower';
    const increment=Math.PI/16;
    const yaw=turn?Math.round(angle/increment)*increment:0,kick=turn&&recoil>.35?.075:0;
    const m=modelSprite(b.type,b.l,'full',3,{enemy:b.type==='hq'&&enemy,rotation:b.r,yaw,kick},
      yaw||kick?raidDefenseSprites:undefined);
    if(raidDefenseSprites.size>128)raidDefenseSprites.delete(raidDefenseSprites.keys().next().value);
    ctx.drawImage(m.cv,x+m.x*mag,y+m.y*mag,m.w*mag,m.h*mag);
    if(b.type==='tower'){
      const cover=modelSprite('tower',b.l,'watch-cover',3,{rotation:b.r});
      const pose=heading===undefined?watchtowerPose(now,b.x,b.y):
        {x:.51-Math.cos(heading)*recoil*.045,y:.54-Math.sin(heading)*recoil*.045,heading,activity:recoil?'inspect':'idle',frame:0};
      ctx.save();ctx.translate(x,y);ctx.scale(mag,mag);
      compositeWatchtowerGuard(ctx,{...pose,armed:enemy,recoil},b.l,cover,0,0,enemy?1:0);
      ctx.restore();
    }
    if(recoil){
      const [mx,my]=raidMuzzle(b,heading??raidIdleHeading(b,now));
      ctx.save();ctx.globalAlpha=Math.min(1,recoil);
      ctx.fillStyle='#ffb44f';ctx.beginPath();ctx.arc(mx,my,4+3*recoil,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff8ce';ctx.beginPath();ctx.arc(mx,my,2+2*recoil,0,Math.PI*2);ctx.fill();ctx.restore();
    }
    return m;
  }
  function drawRaidRange(ctx,b,zoom){
    const trigger=b?.mine?raidDefenseRange(b):0;
    const range=raidMineBlastRadius(b)||raidDefenseRange(b),minimum=raidDefenseMinimum(b),inner=trigger||minimum;
    if(!range)return;
    const [x,y]=scoutPoint(b.cx,b.cy);
    const ellipse=radius=>ctx.ellipse(x,y,radius*Math.SQRT2*32,radius*Math.SQRT2*16,0,0,Math.PI*2);
    ctx.save();ctx.beginPath();ellipse(range);
    if(minimum){ctx.moveTo(x+minimum*Math.SQRT2*32,y);ellipse(minimum);}
    ctx.fillStyle='#ffdfa637';ctx.fill('evenodd');
    ctx.strokeStyle='#253c38aa';ctx.lineWidth=4.5/zoom;ctx.stroke();
    ctx.strokeStyle='#ffedb1';ctx.lineWidth=2.5/zoom;ctx.stroke();
    if(inner){
      ctx.beginPath();ellipse(inner);
      ctx.setLineDash([5/zoom,4/zoom]);ctx.strokeStyle='#ffbc81';ctx.stroke();
    }
    ctx.restore();
  }
  function drawRaidFlag(ctx,x,y,color,now,phase=0){
    const wave=now?Math.sin(now*.006+phase)*3:0;
    ctx.save();ctx.translate(x,y);
    ctx.fillStyle='#102f3e64';ctx.beginPath();ctx.ellipse(2,1,8,3.3,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#19374a';ctx.lineWidth=3.5;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-33);ctx.stroke();
    ctx.fillStyle=color;ctx.strokeStyle='#244252';ctx.lineWidth=1.8;
    ctx.beginPath();ctx.moveTo(0,-31);ctx.quadraticCurveTo(10,-35+wave,21,-28+wave);
    ctx.lineTo(16,-24+wave);ctx.lineTo(20,-19+wave);ctx.quadraticCurveTo(11,-26+wave,0,-22);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.restore();
  }
  function raidMuzzle(b,heading){
    const radius=b.radius*(b.type==='tower'?.64:1.28);
    const [x,y]=scoutPoint(b.cx+Math.cos(heading)*radius,b.cy+Math.sin(heading)*radius);
    return [x,y-(b.mag??1)*(b.type==='tower'?watchtowerDeckHeight(b.l)*40+14:
      b.type==='rocketlauncher'?39:b.type==='mortar'?32:25)];
  }
  function drawRaidTracer(ctx,x,y,ex,ey,progress,color,width){
    if(progress<0||progress>1)return;
    const tail=Math.max(0,progress-.3);
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(x+(ex-x)*tail,y+(ey-y)*tail);
    ctx.lineTo(x+(ex-x)*progress,y+(ey-y)*progress);ctx.stroke();
  }
  function drawRaidShell(ctx,x,y,ex,ey,progress,lift,color){
    const tail=Math.max(0,progress-.1),dx=ex-x,dy=ey-y;
    const px=x+dx*progress,py=y+dy*progress-Math.sin(progress*Math.PI)*lift;
    ctx.strokeStyle='#fff0cccf';ctx.lineWidth=2.3;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(x+dx*tail,y+dy*tail-Math.sin(tail*Math.PI)*lift);ctx.lineTo(px,py);ctx.stroke();
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(px,py,3.6,0,Math.PI*2);ctx.fill();
  }
  function scoutBuildingAt(site,layout,x,y){
    const frontFirst=layout.slice().sort((a,b)=>buildingDepth(b)-buildingDepth(a));
    return frontFirst.find(b=>{
      const [anchorX,anchorY]=scoutPoint(b.x,b.y);
      return spriteHit(scoutSprites.get(b)??scoutBuildingSprite(site,b),(x-anchorX)/(b.mag??1),(y-anchorY)/(b.mag??1));
    })||frontFirst.find(b=>{
      const tileX=(y/16+12+x/32)/2,tileY=(y/16+12-x/32)/2,size=b.size??types[b.type].size;
      return tileX>=b.x&&tileX<b.x+size&&tileY>=b.y&&tileY<b.y+size;
    });
  }
  let scoutScene;
  function raidShoreline(seed,inset=0){
    const outline=[];
    for(let i=0;i<=24;i++){
      const x=-.9+i*.575;
      outline.push([x, -.84+inset*.37+Math.sin(i*.48+seed)*.32]);
    }
    for(let i=1;i<=17;i++){
      const t=i/17,y=-.84+t*(raidBeachEdge(12.9,seed)+.84);
      outline.push([12.9-inset*.44+Math.sin(t*8+seed)*Math.sin(t*Math.PI)*.52,y-inset*t]);
    }
    for(let i=23;i>=0;i--){
      const x=-.9+i*.575;
      outline.push([x,raidBeachEdge(x,seed)-inset]);
    }
    for(let i=1;i<17;i++){
      const t=1-i/17,y=-.84+t*(raidBeachEdge(-.9,seed)+.84);
      outline.push([-.9+inset*.4+Math.sin(t*9+seed*.7)*Math.sin(t*Math.PI)*.5,y-inset*t]);
    }
    return outline.map(([x,y])=>scoutPoint(x,y));
  }
  function raidCoast(ctx,seed){
    const shore=raidShoreline(seed);
    function trace(points){
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    }
    // Translucent shallows, a foam line, then the beach and inland shelf.
    for(const [width,color] of [[43,'#46c8bc32'],[23,'#84dac54c'],[6,'#dff8d4a6']]){
      trace(shore);ctx.lineJoin='round';ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
    }
    const cliffColors=['#b39565','#a4885a','#8e754b','#947c56'];
    for(let i=0;i<shore.length;i++){
      const a=shore[i],b=shore[(i+1)%shore.length];
      if(a[0]>b[0])continue;
      poly(ctx,[a,b,[b[0],b[1]+11],[a[0],a[1]+11]],cliffColors[i%cliffColors.length]);
    }
    trace(shore);ctx.fillStyle='#f1d18f';ctx.fill();
    const grass=raidShoreline(seed,1.72);
    trace(grass);
    const turf=ctx.createLinearGradient(0,-205,0,193);
    turf.addColorStop(0,seed%3===0?'#609751':'#73a44a');turf.addColorStop(1,'#94bc51');
    ctx.fillStyle=turf;ctx.fill();
    ctx.save();trace(grass);ctx.clip();
    for(let i=0;i<90;i++){
      const x=wave(seed,i,44)*820-410,y=wave(seed,i,45)*440-220;
      ctx.fillStyle=i%2?'#c2d87139':'#537e3542';
      ctx.beginPath();ctx.ellipse(x,y,3+wave(seed,i,46)*29,2+wave(seed,i,47)*12,0,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    for(let i=0;i<38;i++){
      const x=-.5+wave(seed,i,67)*13,y=raidBeachEdge(x,seed)-.2-wave(seed,i,68)*1.2;
      const [px,py]=scoutPoint(x,y);
      ctx.fillStyle=i%3?'#b59d6d85':'#fbe5b8';
      ctx.beginPath();ctx.ellipse(px,py,1.3+wave(seed,i,69)*3,1.2,.2,0,Math.PI*2);ctx.fill();
    }
  }
  function raidCliff(ctx,x,y,seed,scale){
    const base=[[-.76,-.36],[-.20,-.70],[.55,-.51],[.77,.04],[.36,.65],[-.55,.54]];
    const points=base.map(([dx,dy])=>scoutPoint(x+dx*scale,y+dy*scale));
    const [px,py]=scoutPoint(x,y);
    const height=24*scale;
    const top=points.map(([x,y],i)=>[x*.88+px*.12,y-height*(.75+wave(seed,i,27)*.27)]);
    ctx.fillStyle='#53613958';
    ctx.beginPath();ctx.ellipse(px+8,py+3,32*scale,13*scale,0,0,Math.PI*2);ctx.fill();
    const stone=['#a78958','#947346','#aa8957','#99794c','#c7a46b','#b79661'];
    for(let i=0;i<points.length;i++){
      const j=(i+1)%points.length;
      if(points[i][0]<points[j][0])continue;
      const a=points[i],b=points[j],c=top[j],d=top[i];
      poly(ctx,[a,b,c,d],stone[i]);
      const seam=(p,q)=>[p[0]+(q[0]-p[0])*.39,p[1]+(q[1]-p[1])*.39];
      poly(ctx,[a,b,seam(b,c),seam(a,d)],'#533f2f2b');
    }
    poly(ctx,top,seed%3===0?'#89a04c':'#a0b55c');
    poly(ctx,[top[0],top[1],top[2],[(top[0][0]+top[3][0])*.5,(top[0][1]+top[3][1])*.5]],'#bdca765e');
  }
  function scoutScenery(site){
    if(scoutScene?.id===site.id)return scoutScene;
    const land=document.createElement('canvas'),density=1.5;
    land.width=1000*density;land.height=600*density;
    const brush=land.getContext('2d');
    brush.setTransform(density,0,0,density,land.width/2,land.height/2);
    raidCoast(brush,site.seed);
    const actors=[];
    for(let i=0;i<7;i++){
      const along=1.05+i*1.55;
      const width=.7+wave(site.seed,i,79)*.42;
      raidCliff(brush,along,.09+wave(site.seed,i,80)*.21,site.seed+i,width);
    }
    for(let i=0;i<4;i++){
      const side=site.seed%2===0?.08:12.02,along=2.7+i*1.68;
      raidCliff(brush,side,along,site.seed+i*7,.88+wave(site.seed,i,81)*.33);
    }
    for(let i=0;i<46;i++){
      const offset=.12+wave(site.seed,i,84)*.57,along=.25+wave(site.seed,i,87)*11.6;
      const [x,y]=scoutPoint(...(i<19?[along,offset]:i<32?[offset,along]:[11.98-offset,along*.86]));
      const type=i%7===0?'palm':i%5===0?'rock':i%3===0?'shrub':'tree';
      actors.push({type,l:1+i%3,x,y,mag:.57+wave(site.seed,i,89)*.35,depth:y,scenery:true,phase:i*1.17});
    }
    for(let i=0;i<24;i++){
      const x=.4+wave(site.seed,i,93)*11.5,y=.75+wave(site.seed,i,96)*9.4;
      const [px,py]=scoutPoint(x,y);
      actors.push({type:i%7?'grass':'flowers',l:1+i%3,x:px,y:py,mag:.58+wave(site.seed,i,98)*.34,
        depth:py,scenery:true,phase:i*.89});
    }
    return scoutScene={id:site.id,land,actors};
  }
  const raidScenery=site=>scoutScenery(site).actors;
  function paintRaidScenery(ctx,actor,now){
    const {type,l,x,y,mag,phase}=actor;
    if(!now||type==='rock'){sprite(ctx,type,l,x,y,mag,false);return;}
    const bend=Math.sin(now*.0018+phase)*(type==='palm'?.031:.022);
    ctx.save();ctx.translate(x,y);ctx.transform(1,0,bend,1,0,0);
    sprite(ctx,type,l,0,0,mag,false);ctx.restore();
  }
  function drawRaidTerrain(ctx,site,view){
    ctx.save();ctx.translate(view.x,view.y);ctx.scale(view.zoom,view.zoom);
    ctx.drawImage(scoutScenery(site).land,-500,-300,1000,600);
    ctx.restore();
  }
  function drawScout(ctx,w,h,site,layout,selected,editing,camera,view=scoutTransform(w,h,camera),now=0){
    const enemy=enemyBase(site),scenery=scoutScenery(site);
    ctx.save();ctx.translate(view.x,view.y);ctx.scale(view.zoom,view.zoom);
    ctx.drawImage(scenery.land,-500,-300,1000,600);
    function plot(x,y,size,color){
      ctx.beginPath();ctx.moveTo(...scoutPoint(x,y));ctx.lineTo(...scoutPoint(x+size,y));ctx.lineTo(...scoutPoint(x+size,y+size));ctx.lineTo(...scoutPoint(x,y+size));
      ctx.closePath();ctx.fillStyle=color;ctx.fill();
      if(editing){ctx.strokeStyle='#233f314c';ctx.lineWidth=1.05;ctx.stroke();}
    }
    for(const [x,y,size] of site.paths??[])plot(x,y,size,'#d7be89');
    drawRaidRange(ctx,layout.find(b=>b.id===selected),view.zoom);
    if(editing){
      for(let x=1;x<11;x++)for(let y=1;y<11;y++)plot(x,y,1,'#ecf7a634');
    }
    for(const b of layout){
      const size=b.size??types[b.type].size*(b.mag??1);
      if(b.type!=='raidSupplies'||b.id===selected)plot(b.x,b.y,size,b.id===selected?'#ffdb62ef':'#4e783456');
    }
    const actors=[...scenery.actors,...layout].sort((a,b)=>(a.depth??buildingDepth(a))-(b.depth??buildingDepth(b)));
    for(const actor of actors){
      if(actor.scenery){paintRaidScenery(ctx,actor,now);continue;}
      scoutSprites.set(actor,drawRaidBuilding(ctx,actor,enemy,now));
    }
    const command=layout.find(b=>b.type==='hq');
    if(command){
      const [x,y]=scoutPoint(command.x+2.6*(command.mag??1),command.y+2.55*(command.mag??1));
      drawRaidFlag(ctx,x,y,enemy?'#e37654':'#52bfa0',now);
    }
    ctx.restore();
  }
  return {drawChart,drawScout,drawWater,scoutTransform,scoutBuildingAt,scoutBuildingTop,islandSize,captureCloudCover,paintTravelCloud,
    drawRaidTerrain,raidScenery,paintRaidScenery,raidIdleHeading,drawRaidBuilding,drawRaidRange,drawRaidFlag,raidMuzzle,drawRaidTracer,drawRaidShell};
})();
