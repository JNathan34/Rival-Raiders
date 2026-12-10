const ArchipelagoArt=(()=>{
  let waterTexture;
  const wave=(seed,index,salt=0)=>rand(seed,index,salt+731);
  function sea(ctx,w,h,offsetX,offsetY,scouting){
    const wash=ctx.createLinearGradient(0,0,w,h);
    wash.addColorStop(0,scouting?'#287d94':'#103854');
    wash.addColorStop(.44,scouting?'#278f9f':'#146b83');
    wash.addColorStop(1,scouting?'#155e7a':'#103b5e');
    ctx.fillStyle=wash;ctx.fillRect(0,0,w,h);
    if(!waterTexture){
      waterTexture=document.createElement('canvas');waterTexture.width=439;waterTexture.height=271;
      const brush=waterTexture.getContext('2d');
      for(let i=0;i<630;i++){
        const x=wave(8,i)*439,y=wave(12,i)*271,span=2+wave(2,i)*13;
        brush.strokeStyle=i%5?'#e4ffff19':'#052a4028';brush.lineWidth=.65+wave(6,i)*.8;
        brush.beginPath();brush.moveTo(x,y);brush.quadraticCurveTo(x+span*.45,y-3,x+span,y-2);brush.stroke();
      }
    }
    const x=(offsetX%439+439)%439,y=(offsetY%271+271)%271;
    for(let dy=y-271;dy<h;dy+=271)for(let dx=x-439;dx<w;dx+=439)ctx.drawImage(waterTexture,dx,dy);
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
  function sprite(ctx,type,level,x,y,scaleFactor){
    const m=modelSprite(type,level,'full',3);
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

  function paintIsland(ctx,site,defeated){
    const {seed,kind}=site,{rx,ry}=islandSize(site),home=kind==='home';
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
    if(!defeated&&kind==='village'){
      for(const [x,y] of [[-14,-10],[15,2],[-11,13]])place('cottage',2,x,y,.28);
    }
    if(!defeated&&kind!=='village'&&kind!=='islet'){
      if(kind==='resource')place(site.resource==='iron'?'ironmine':'quarry',2,0,3,.34);
      else place('hq',home?3:Math.min(8,site.tier+1),0,3,home?.5:.34);
      if(home){
        place('tower',1,-37,13,.32);
        place('cottage',2,34,15,.34);
      }
    }
    details.sort((a,b)=>a[5]-b[5]);
    for(const detail of details)sprite(ctx,...detail);
  }

  function islandImage(site,defeated){
    const key=site.id+(defeated?':cleared':'');
    let image=islandCache.get(key);
    if(image)islandCache.delete(key);
    else{
      const {rx,ry}=islandSize(site);
      const halfWidth=Math.ceil(rx*1.32+9),above=Math.ceil(ry*1.18+49),below=Math.ceil(ry*1.32+9);
      const canvas=document.createElement('canvas');
      canvas.width=2*halfWidth;canvas.height=above+below;
      const ctx=canvas.getContext('2d');
      ctx.translate(halfWidth,above);
      paintIsland(ctx,site,defeated);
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
  let revealed=[chartHomeSector],defeatedSites=new Set(),defeatedSignature='';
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

  function drawChart(ctx,w,h,cam,highlight){
    const {x,y,zoom}=cam,offsetX=w/2-x*zoom,offsetY=h/2-y*zoom;
    const vx=x-w/(2*zoom),vy=y-h/(2*zoom),vr=x+w/(2*zoom),vb=y+h/(2*zoom);
    const fog=chartFog();
    const signature=state.archipelago.defeated.join('|');
    if(signature!==defeatedSignature){
      defeatedSignature=signature;
      defeatedSites=new Set(state.archipelago.defeated);
    }
    sea(ctx,w,h,offsetX,offsetY,false);
    ctx.save();ctx.translate(offsetX,offsetY);ctx.scale(zoom,zoom);
    for(const sector of revealed){
      if(sector.x<vx-415||sector.x>vr+415||sector.y<vy-265||sector.y>vb+265)continue;
      for(const site of sitesBySector.get(sector.id)){
        if(site.x<vx-146||site.x>vr+146||site.y<vy-90||site.y>vb+115)continue;
        const image=islandImage(site,defeatedSites.has(site.id));
        ctx.drawImage(image.canvas,image.left,image.top);
      }
    }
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


  function scoutTransform(w,h){
    const mobile=w<680,pane=mobile?0:280;
    return {x:(w+pane)/2,y:h*(mobile?.37:.49),zoom:Math.min((w-pane)/730,h*(mobile?.55:.84)/430)};
  }
  function drawScout(ctx,w,h,site,layout,selected,editing){
    sea(ctx,w,h,0,0,true);
    const view=scoutTransform(w,h);
    ctx.save();ctx.translate(view.x,view.y);ctx.scale(view.zoom,view.zoom);
    coast(ctx,0,16,362,204,site.seed,true);
    const point=(x,y)=>[(x-y)*32,(x+y-12)*16];
    const actors=[];
    for(let i=0;i<64;i++){
      const a=wave(site.seed,i,84)*6.28,r=.86+wave(site.seed,i,87)*.1;
      const x=Math.cos(a)*r*333,y=Math.sin(a)*r*171;
      if(y>82&&Math.abs(x)<150)continue;
      const type=i%11===0?'palm':i%7===0?'rock':i%3===0?'shrub':'tree';
      actors.push([type,1+i%3,x,y-8,.55+wave(site.seed,i,89)*.32]);
    }
    for(let i=0;i<39;i++){
      const x=(wave(site.seed,i,93)*2-1)*269,y=(wave(site.seed,i,96)*2-1)*144;
      if(Math.abs(x)+Math.abs(y)*1.45<190||Math.hypot(x/293,y/155)>1)continue;
      actors.push([i%8?'grass':'flowers',1+i%3,x,y,.62+wave(site.seed,i,98)*.43]);
    }
    function plot(x,y,size,color){
      ctx.beginPath();ctx.moveTo(...point(x,y));ctx.lineTo(...point(x+size,y));ctx.lineTo(...point(x+size,y+size));ctx.lineTo(...point(x,y+size));
      ctx.closePath();ctx.fillStyle=color;ctx.fill();
      if(editing){ctx.strokeStyle='#233f314c';ctx.lineWidth=1.05;ctx.stroke();}
    }
    if(editing){
      for(let x=1;x<11;x++)for(let y=1;y<11;y++)plot(x,y,1,'#ecf7a634');
    }
    for(const b of layout){
      const anchor=point(b.x,b.y),size=types[b.type].size;
      plot(b.x,b.y,size,b.id===selected?'#ffdb62ef':'#4e783456');
      actors.push([b.type,b.l,...anchor,1,anchor[1]+size*16]);
    }
    actors.sort((a,b)=>(a[5]??a[3])-(b[5]??b[3]));
    for(const [type,level,x,y,mag] of actors)sprite(ctx,type,level,x,y,mag);
    const command=layout.find(b=>b.type==='hq');
    if(command){
      const [x,y]=point(command.x+2.6,command.y+2.55);
      ctx.strokeStyle='#3a4f58';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-29);ctx.stroke();
      ctx.fillStyle=state.archipelago.outposts[site.id]?.owned?'#52bfa0':'#e37654';
      ctx.beginPath();ctx.moveTo(x,y-28);ctx.lineTo(x+19,y-25);ctx.lineTo(x,y-16);ctx.closePath();ctx.fill();
    }
    ctx.restore();
  }
  return {drawChart,drawScout,scoutTransform,islandSize};
})();
