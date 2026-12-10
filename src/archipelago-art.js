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
  function drawIsland(ctx,site,defeated=false){
    const {x,y,seed,kind}=site;
    const home=kind==='home',rx=home?113:57+wave(seed,4)*30,ry=home?59:rx*.47;
    coast(ctx,x,y,rx,ry,seed);
    const details=[];
    const count=home?23:13;
    for(let i=0;i<count;i++){
      const t=wave(seed,i,35)*6.28,r=.44+wave(seed,i,36)*.41;
      const dx=Math.cos(t)*r*rx,dy=Math.sin(t)*r*ry;
      if(dy>0&&Math.abs(dx)<rx*.43)continue;
      details.push([(i+seed)%6===0?'rock':i%4?'tree':'palm',1+(i+seed)%3,x+dx,y+dy,.35+wave(seed,i,38)*.25]);
    }
    if(!defeated){
      if(kind==='village'){
        for(const [dx,dy] of [[-20,-10],[14,1],[-13,14]])details.push(['cottage',2,x+dx,y+dy,.30]);
      }else{
        const type=kind==='resource'?(site.resource==='iron'?'ironmine':'quarry'):'hq';
        details.push([type,home?3:kind==='resource'?2:Math.min(8,site.tier+1),x-8,y+13,home?.52:.39]);
        if(home)details.push(['tower',1,x-37,y+24,.37],['cottage',2,x+33,y+17,.36]);
      }
    }
    details.sort((a,b)=>a[3]-b[3]);
    for(const detail of details)sprite(ctx,...detail);
  }
  function fog(ctx,x,y,rx,ry,seed){
    const shade=ctx.createRadialGradient(x,y,ry*.38,x,y,rx*1.28);
    shade.addColorStop(0,'#bbd4d8ad');shade.addColorStop(.7,'#afc9ce62');shade.addColorStop(1,'#b9ced200');
    ctx.fillStyle=shade;ctx.fillRect(x-rx*1.35,y-rx*1.35,rx*2.7,rx*2.7);
    for(let i=0;i<27;i++){
      const a=wave(seed,i,11)*Math.PI*2,k=Math.sqrt(wave(seed,i,12));
      const px=x+Math.cos(a)*rx*k,py=y+Math.sin(a)*ry*k,r=44+wave(seed,i,14)*56;
      const cloud=ctx.createRadialGradient(px-r*.11,py-r*.18,r*.10,px,py,r);
      cloud.addColorStop(0,'#fffdf5f5');cloud.addColorStop(.55,'#f3faf5dc');
      cloud.addColorStop(.83,'#deeeed67');cloud.addColorStop(1,'#daeeee00');
      ctx.fillStyle=cloud;ctx.fillRect(px-r,py-r,r*2,r*2);
    }
  }
  function drawChart(ctx,w,h,cam){
    sea(ctx,w,h,w/2-cam.x*cam.zoom,h/2-cam.y*cam.zoom,false);
    ctx.save();ctx.translate(w/2-cam.x*cam.zoom,h/2-cam.y*cam.zoom);ctx.scale(cam.zoom,cam.zoom);
    const near=(x,y,pad=210)=>Math.abs(x-cam.x)<w/(2*cam.zoom)+pad&&Math.abs(y-cam.y)<h/(2*cam.zoom)+pad;
    ctx.lineWidth=1;ctx.setLineDash([3,10]);ctx.strokeStyle='#cef5e822';
    for(let x=-1120;x<=1120;x+=112){ctx.beginPath();ctx.moveTo(x,-700);ctx.lineTo(x,700);ctx.stroke();}
    for(let y=-700;y<=700;y+=112){ctx.beginPath();ctx.moveTo(-1120,y);ctx.lineTo(1120,y);ctx.stroke();}
    ctx.setLineDash([]);
    for(let i=0;i<104;i++){
      const x=(wave(72,i)*2-1)*1080,y=(wave(84,i)*2-1)*625;
      if(!near(x,y)||archipelagoSites.some(site=>Math.hypot(site.x-x,(site.y-y)*1.4)<91)||
        archipelagoRegions.some(region=>!state.archipelago.opened.includes(region.id)&&Math.hypot(region.x-x,(region.y-y)*1.2)<173))continue;
      if(i%3)coast(ctx,x,y,7+wave(77,i)*20,5+wave(71,i)*9,i+62);
      else{
        coast(ctx,x,y,20,12,i+62);
        sprite(ctx,i%2?'tree':'palm',1+i%3,x-4,y+3,.29);
      }
    }
    for(const site of archipelagoSites){
      if(!near(site.x,site.y)||site.region&&!state.archipelago.opened.includes(site.region))continue;
      drawIsland(ctx,site,state.archipelago.defeated.includes(site.id));
    }
    for(const [i,region] of archipelagoRegions.entries()){
      if(near(region.x,region.y)&&!state.archipelago.opened.includes(region.id))fog(ctx,region.x,region.y,159,111,i+50);
    }
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,x=Math.cos(a)*1120,y=Math.sin(a)*659;
      if(near(x,y,250))fog(ctx,x,y,110,55,94+i);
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
  return {drawChart,drawScout,scoutTransform};
})();
