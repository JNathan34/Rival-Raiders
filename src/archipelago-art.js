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
    if(zoom<=.18)return; // Ripples have zero opacity and wildlife is already below its visibility threshold.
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
  const coastProfiles=[
    [1.02,.72,.60,.98,1.06,.79,.82,1.03], // Split cape and inlet
    [1.06,.84,.68,.57,.86,1.10,.96,1.02], // Long crescent
    [.92,.99,.76,1.08,.74,1.04,.78,1.01], // Ragged headlands
    [1.07,.83,.90,.83,1.06,.79,.73,.87], // Narrow bar
    [.89,1.09,1.04,.88,.89,.96,1.06,.77], // Broad shelf
    [1.02,1.10,.72,.94,1.02,.57,.71,.87] // Two lobes
  ];
  function contour(seed,rx,ry,profile=coastProfiles[seed%coastProfiles.length]){
    const offset=wave(seed,1,81)*profile.length;
    const points=Array.from({length:28},(_,i)=>{
      const a=i*Math.PI/14,index=offset+i*profile.length/28,part=Math.floor(index),mix=index-part;
      const edge=profile[part%profile.length]*(1-mix)+profile[(part+1)%profile.length]*mix+(wave(seed,i,82)-.5)*.14;
      return [Math.cos(a)*rx*edge,Math.sin(a)*ry*edge];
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
  const grassInset={x:-.018,y:-.072,width:.91,height:.87};
  const islandTerrains={
    grove:{grass:['#8cd060','#58aa55','#358153'],sand:'#f6d8a0',shade:'#bf9d61',cliff:['#87734b','#bda06c','#d6b982'],plant:'tree',path:'#d9b878'},
    cay:{grass:['#bdcf69','#87a94d','#64843f'],sand:'#fee3ae',shade:'#d5aa62',cliff:['#a58055','#ceb07b','#ecd094'],plant:'palm',path:'#d9b878'},
    shelf:{grass:['#afb68b','#83a477','#617c63'],sand:'#e7d4a4',shade:'#b7a282',cliff:['#7e7568','#a89f87','#c9c1aa'],plant:'shrub',path:'#c8b9a2'},
    basalt:{grass:['#93a16b','#738950','#566a43'],sand:'#c8aa7f',shade:'#a17c66',cliff:['#4f5556','#686a67','#949286'],plant:'rock',path:'#ac824e'},
    frost:{grass:['#eaf3dd','#bbd3be','#88afaa'],sand:'#e4eadc',shade:'#a9c1b5',cliff:['#657f81','#95afb0','#c3d8d3'],plant:'shrub',path:'#c9d7cc'}
  };
  function terrainFor(site){
    if(site.kind==='home'||site.resource==='wood')return islandTerrains.grove;
    if(site.resource==='stone')return islandTerrains.shelf;
    if(site.resource==='iron')return islandTerrains.basalt;
    const seed=Math.abs(site.seed||0);
    if(site.y<-1500-wave(seed,47)*2000)return islandTerrains.frost;
    return [islandTerrains.grove,islandTerrains.cay,islandTerrains.shelf,islandTerrains.basalt][seed%4];
  }
  function coast(ctx,path,rx,ry,seed,terrain){
    ctx.save();
    for(const [factor,color] of [[1.22,'#61dfcd21'],[1.112,'#8fefd14f'],[1.042,'#d0fffaba']]){
      ctx.save();ctx.scale(factor,factor);ctx.fillStyle=color;ctx.fill(path);ctx.restore();
    }
    ctx.translate(0,ry*.074);ctx.fillStyle=terrain.cliff[0];ctx.fill(path);ctx.translate(0,-ry*.074);
    const sand=ctx.createLinearGradient(-rx,-ry,rx,ry);
    sand.addColorStop(0,terrain.shade);sand.addColorStop(.65,terrain.sand);sand.addColorStop(1,terrain.shade);
    ctx.fillStyle=sand;ctx.fill(path);
    ctx.save();ctx.translate(rx*grassInset.x,ry*grassInset.y);ctx.scale(grassInset.width,grassInset.height);
    const grass=ctx.createLinearGradient(-rx,-ry,rx,ry);
    grass.addColorStop(0,terrain.grass[0]);grass.addColorStop(.6,terrain.grass[1]);grass.addColorStop(1,terrain.grass[2]);
    ctx.fillStyle=grass;ctx.fill(path);
    ctx.clip(path);
    for(let i=0;i<110;i++){
      const px=(wave(seed,i,7)*2-1)*rx,py=(wave(seed,i,9)*2-1)*ry;
      ctx.fillStyle=i%3?'#518a3552':'#def58c58';
      ctx.beginPath();ctx.ellipse(px,py,rx*(.003+wave(seed,i,13)*.012),ry*.011,0,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();ctx.restore();
  }
  const enemyBase=site=>site.kind==='friend'||site.kind==='rival'||site.kind==='ai'&&!state.archipelago.camps[site.id]?.owned||
    site.kind==='resource'&&!state.archipelago.outposts[site.id]?.owned;
  function sprite(ctx,type,level,x,y,scaleFactor,enemy,sample=3,outpost=false){
    const m=modelSprite(type,level,'full',sample,{enemy:enemy&&type==='hq',outpost});
    ctx.drawImage(m.cv,x+m.x*scaleFactor,y+m.y*scaleFactor,m.w*scaleFactor,m.h*scaleFactor);
  }
  const islandCache=new Map();
  const islandPixelBudget=10_000_000;
  let islandPixels=0,shorePickContext;
  const sitesBySector=new Map(chartActiveSectors.map(sector=>[sector.id,[]]));
  for(const site of archipelagoSites)sitesBySector.get(site.mapRegion??site.region??'home').push(site);
  for(const rock of chartRockFormations)if(!rock.retired)sitesBySector.get(rock.region||'home').push(rock);
  for(const [i,sector] of [chartHomeSector,...archipelagoRegions].entries()){
    if(sector.retired)continue;
    const count=sector.id==='home'?5:1+Math.floor(wave(i,87)**1.4*5);
    for(let j=0;j<count;j++){
      const seed=805+i*6+j,radius=13+wave(seed,86)**1.7*54;
      for(let attempt=0;attempt<17;attempt++){
        const [x,y]=chartSpreadPoint(sector,seed,attempt,radius*.73+18);
        if(chartClearance(x,y,radius*.8,radius*.53)<.91)continue;
        chartOccupied.push({x,y,rx:radius*.8,ry:radius*.53});
        const kind=wave(seed,89)<.20?'rocks':'islet';
        sitesBySector.get(sector.id).push({id:sector.id+'-islet-'+j,region:sector.id==='home'?undefined:sector.id,kind,x,y,radius,seed});
        break;
      }
    }
  }

  const islandSize=chartIslandDimensions;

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

  function paintRocks(ctx,site,{rx,ry}){
    const shelf=contour(site.seed,rx,ry);
    for(const [scale,fill] of [[1.24,'#62dec83a'],[1.09,'#b0ebd68f'],[1,'#978e70']]){
      ctx.save();ctx.scale(scale,scale);ctx.fillStyle=fill;ctx.fill(shelf);ctx.restore();
    }
    const profile=[[-.89,.11],[-.67,-.12],[-.48,-.37],[-.22,-.05],[.19,-.29],[.58,-.11],[.89,.27]];
    for(const [i,[x,y]] of profile.entries()){
      const size=(rx/29)*(.53+wave(site.seed,i,33)*.44);
      sprite(ctx,'rock',1+(i+site.seed)%3,x*rx,y*ry,size,false);
    }
  }

  function islandRelief(ctx,x,y,width,height,terrain,seed){
    const [shadow,side,crest]=terrain.cliff;
    const lip=width*(.26+wave(seed,20)*.19);
    poly(ctx,[[x-width*.5,y],[x-lip,y-height*.76],[x+width*.25,y-height],[x+width*.52,y-height*.15],[x+width*.24,y+height*.14]],shadow);
    poly(ctx,[[x-width*.5,y],[x-lip,y-height*.76],[x+width*.25,y-height],[x+width*.17,y-height*.35],[x-width*.13,y-height*.16]],crest);
    poly(ctx,[[x-width*.5,y],[x-width*.13,y-height*.16],[x+width*.17,y-height*.35],[x+width*.52,y-height*.15],[x+width*.24,y+height*.14]],side);
  }

  function islandIndustry(ctx,site,x,y,rx,ry,terrain){
    if(site.resource==='wood'){
      ctx.lineCap='round';ctx.lineWidth=rx*.03;ctx.strokeStyle='#765947';
      for(let i=0;i<3;i++){
        const y0=y+i*rx*.032;
        ctx.beginPath();ctx.moveTo(x-rx*.16,y0-rx*.034);ctx.lineTo(x,y0);ctx.stroke();
        ctx.beginPath();ctx.fillStyle='#e7b275';ctx.ellipse(x,y0,rx*.02,rx*.015,0,0,2*Math.PI);ctx.fill();
      }
    }else{
      for(let i=0;i<3;i++)islandRelief(ctx,x+rx*(i-1)*.13,y+ry*(i%2)*.12,rx*.18,rx*(.081+i*.017),terrain,site.seed+i);
      if(site.resource==='iron'){
        ctx.strokeStyle='#c79158';ctx.lineWidth=rx*.015;
        for(const offset of [-.019,.020]){
          ctx.beginPath();ctx.moveTo(x-rx*.15,y+rx*offset);ctx.lineTo(x+rx*.15,y+rx*(offset+.087));ctx.stroke();
        }
      }
    }
  }

  const mapTowerScale=.36;
  const towerLevel=(site,tier)=>state.archipelago.outposts[site.id]?.layout?.find(b=>b.type==='hq')?.l??archipelagoCommandLevel(tier);
  function paintIsland(ctx,site,camp,enemy,density,tier){
    const {seed}=site,{rx,ry}=islandSize(site),kind=camp?'village':site.kind,home=kind==='home';
    if(kind==='rocks'){paintRocks(ctx,site,{rx,ry});return;}
    const terrain=terrainFor(site),profile=home?4:site.resource==='wood'?5:site.resource==='stone'?2:site.resource==='iron'?3:seed%coastProfiles.length;
    const path=contour(seed,rx,ry,coastProfiles[profile]);
    coast(ctx,path,rx,ry,seed,terrain);
    const picker=shorePickContext??=(document.createElement('canvas').getContext('2d'));
    const onGrass=(x,y)=>picker.isPointInPath(path,(x-rx*grassInset.x)/grassInset.width,(y-ry*grassInset.y)/grassInset.height);
    const details=[],plots=[];
    function place(type,level,x,y,mag){
      if(!onGrass(x,y)){x*=.66;y*=.66;}
      const footprint=types[type].size*mag;
      plots.push({x,y,footprint});
      details.push([type,level,x,y-footprint*16,mag,y+footprint*16]);
    }
    const flank=wave(seed,55)<.5?-1:1;
    if(kind==='village'){
      for(const [i,[x,y]] of [[-.28,-.21],[.34,.13],[-.14,.41]].entries()){
        if(i===2&&seed%2===0)continue;
        place('cottage',1+(seed+i)%3,x*rx*flank,y*ry,.22+rx*.0008);
      }
    }else if(home){
      place('hq',tier,0,3,.49);
      place('tower',1,-43,13,.31);
      place('cottage',2,41,15,.33);
    }else if(kind==='resource'){
      place(outpostProducers[site.resource],Math.max(1,Math.floor(tier/3)),rx*.21*flank,ry*.15,.34);
      place('hq',towerLevel(site,tier),-rx*.31*flank,-ry*.16,mapTowerScale);
    }else if(kind==='rival'){
      place('hq',tier,0,-ry*.08,.34);
      place('tower',Math.max(1,Math.floor(tier/3)),-rx*.53,ry*.28,.21);
      place('cottage',2,rx*.50,ry*.24,.22);
    }else if(kind==='ai'){
      const hqX=flank*rx*(wave(seed,56)*.26);
      place('hq',headquartersTier(Math.ceil(tier*.84)),hqX,-ry*.04,.24+rx*.0011);
      if(rx>53)place(tier>=5&&seed%2?'mortar':'tower',Math.max(1,Math.floor(tier/3)),-rx*.41*flank,ry*.28,.20);
    }
    const rocky=terrain===islandTerrains.basalt||terrain===islandTerrains.frost||terrain===islandTerrains.shelf;
    if(rocky||rx>65)for(let i=0;i<(rocky?4:2);i++){
      const x=rx*(i-1.5)*.24*flank,y=ry*(-.57+.15*wave(seed,i,65));
      if(onGrass(x,y))islandRelief(ctx,x,y,rx*(.15+.18*wave(seed,i,68)),rx*(rocky?.10:.065),terrain,seed+i);
    }
    if(kind==='resource')islandIndustry(ctx,site,-rx*.40*flank,ry*.43,rx,ry,terrain);
    if(plots.length){
      ctx.save();ctx.lineCap='round';ctx.lineWidth=rx*.067;ctx.strokeStyle=terrain.path;
      for(const {x,y} of plots){
        ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x,ry*.38,rx*.14*flank,ry*.59);ctx.stroke();
      }
      ctx.restore();
    }
    // Test the whole base of each prop against the same grass contour that was painted.
    const plants=[],count=home?22:kind==='islet'?Math.round(rx*(rocky?.16:.26)):
      site.resource==='wood'?19:rocky?7+Math.floor(rx*.075):9+Math.floor(rx*.18);
    for(let i=0;i<count*4&&plants.length<count;i++){
      const angle=wave(seed,i,35)*2*Math.PI,radius=.24+wave(seed,i,36)*.68;
      const x=Math.cos(angle)*radius*rx,y=Math.sin(angle)*radius*ry;
      if(plots.length&&y>0&&Math.abs(x)<rx*.52)continue;
      const type=(i+seed)%6===0?'rock':i%5===0?(rocky?'shrub':'palm'):terrain.plant;
      const mag=(.20+wave(seed,i,38)*.32)*(kind==='islet'?.75:1),edge=mag*(type==='rock'?12:9);
      if(!onGrass(x-edge,y)||!onGrass(x+edge,y)||!onGrass(x,y-edge*.65)||!onGrass(x,y+edge*.65))continue;
      if(plots.some(p=>Math.abs(x-p.x)<p.footprint*30+edge&&Math.abs(y-p.y)<p.footprint*14+edge))continue;
      if(plants.some(p=>Math.hypot(x-p[2],(y-p[3])*1.5)<edge+4))continue;
      plants.push([type,1+(i+seed)%3,x,y,mag,y]);
    }
    details.push(...plants);
    details.sort((a,b)=>a[5]-b[5]);
    for(const [type,level,x,y,mag] of details)sprite(ctx,type,level,x,y,mag,enemy,Math.max(3,Math.ceil(density*mag)),kind==='resource'&&type==='hq');
  }

  // Match raster density to actual screen pixels at distant zoom to keep the entire view in the same bounded cache.
  const movingIslandDensity=.375;
  const islandDensities=[movingIslandDensity,.5,.75,1,1.5,2,3,4,6,8];
  function islandImage(site,density,hq,level,cacheOnly=false){
    const camp=state.archipelago.camps[site.id]?.owned,enemy=enemyBase(site);
    const tier=site.kind==='home'?hq:site.kind==='rival'?site.tier:!camp&&(site.kind==='ai'||site.kind==='resource')?archipelagoEncounter(site,hq,level).tier:0;
    const key=site.id+':'+density+(camp?':camp':enemy?':enemy':'')+':'+tier+
      (site.kind==='resource'?':'+towerLevel(site,tier):'');
    let image=islandCache.get(key);
    if(image)islandCache.delete(key);
    else{
      if(cacheOnly)return null;
      const {rx,ry}=islandSize(site);
      const halfWidth=Math.ceil(rx*1.32+9),above=Math.ceil(ry*1.18+49),below=Math.ceil(ry*1.32+9);
      const canvas=document.createElement('canvas');
      const width=2*halfWidth,height=above+below;
      canvas.width=Math.ceil(width*density);canvas.height=Math.ceil(height*density);
      const ctx=canvas.getContext('2d');
      ctx.setTransform(density,0,0,density,halfWidth*density,above*density);
      paintIsland(ctx,site,camp,enemy,density,tier);
      image={canvas,width,height,left:site.x-halfWidth,top:site.y-above};
      islandPixels+=canvas.width*canvas.height;
    }
    islandCache.set(key,image);
    while(islandPixels>islandPixelBudget&&islandCache.size>1){
      const [oldest,previous]=islandCache.entries().next().value;
      islandPixels-=previous.canvas.width*previous.canvas.height;
      islandCache.delete(oldest);
    }
    return image;
  }

  const cloudContours=new Map(),cloudPoints=new Map();
  function traceCloud(target,sector,scaleX=1,scaleY=1,offsetX=0,offsetY=0){
    if(!cloudPoints.has(sector)){
      const points=[];
      for(const [i,[a,b]] of sector.boundary.entries()){
        const [c,d]=sector.boundary[(i+1)%sector.boundary.length];
        const steps=Math.max(1,Math.ceil(Math.hypot(c-a,d-b)/13));
        // Keep the cloud contour irregular at the rim, where the map's placement warp fades out.
        for(let j=0;j<steps;j++)points.push(chartWarp(a+(c-a)*j/steps,b+(d-b)*j/steps,.9));
      }
      cloudPoints.set(sector,points);
    }
    const points=cloudPoints.get(sector);
    for(const [i,[x,y]] of points.entries()){
      const px=x*scaleX+offsetX,py=y*scaleY+offsetY;
      if(i===0)target.moveTo(px,py);
      else target.lineTo(px,py);
    }
    target.closePath();
  }
  function cloudContour(sector){
    if(cloudContours.has(sector))return cloudContours.get(sector);
    const path=new Path2D();
    traceCloud(path,sector);
    cloudContours.set(sector,path);
    return path;
  }

  let cloudTexture,fogAtlas,chartSignature='';
  let revealed=[chartHomeSector];
  const cloudDensity=.26,cloudPadding=128,cloudOverlap=16;
  const left=chartBounds.left-cloudPadding,right=chartBounds.right+cloudPadding;
  const top=chartBounds.top-cloudPadding,bottom=chartBounds.bottom+cloudPadding;
  const cloudPatterns=new WeakMap();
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
  function cloudPattern(ctx){
    let pattern=cloudPatterns.get(ctx);
    if(!pattern){pattern=ctx.createPattern(cloudTile(),'repeat');cloudPatterns.set(ctx,pattern);}
    return pattern;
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
    revealed=[chartHomeSector,...state.archipelago.opened.map(id=>chartRegions.get(id)).filter(region=>region&&!region.retired)];
    if(!fogAtlas){
      fogAtlas=document.createElement('canvas');
      fogAtlas.width=Math.ceil((right-left)*cloudDensity);
      fogAtlas.height=Math.ceil((bottom-top)*cloudDensity);
    }
    const ctx=fogAtlas.getContext('2d');
    const sx=fogAtlas.width/(right-left),sy=fogAtlas.height/(bottom-top);
    ctx.clearRect(0,0,fogAtlas.width,fogAtlas.height);
    ctx.fillStyle=cloudPattern(ctx);
    ctx.fillRect(0,0,fogAtlas.width,fogAtlas.height);
    ctx.save();
    ctx.globalCompositeOperation='destination-out';
    ctx.fillStyle='#fff';
    ctx.shadowColor='#fff9';ctx.shadowBlur=8;
    ctx.beginPath();
    for(const sector of revealed)traceCloud(ctx,sector,sx,sy,-left*sx,-top*sy);
    ctx.fill();
    ctx.shadowBlur=0;
    ctx.lineWidth=1.35;
    ctx.strokeStyle='#fff';
    ctx.stroke();
    ctx.restore();
    return fogAtlas;
  }

  function captureCloudCover(region){
    // Cache just the old cloud cover over this region so each fade is a single image draw.
    const fog=chartFog(),sx=fog.width/(right-left),sy=fog.height/(bottom-top),padding=90;
    const xs=region.boundary.map(point=>point[0]),ys=region.boundary.map(point=>point[1]);
    const x=Math.max(0,Math.floor((Math.min(...xs)-padding-left)*sx));
    const y=Math.max(0,Math.floor((Math.min(...ys)-padding-top)*sy));
    const canvas=document.createElement('canvas');
    canvas.width=Math.min(fog.width,Math.ceil((Math.max(...xs)+padding-left)*sx))-x;
    canvas.height=Math.min(fog.height,Math.ceil((Math.max(...ys)+padding-top)*sy))-y;
    const brush=canvas.getContext('2d');
    brush.fillStyle='#fff';
    brush.shadowColor='#fff9';brush.shadowBlur=8;
    brush.beginPath();
    traceCloud(brush,region,sx,sy,-left*sx-x,-top*sy-y);
    brush.fill();
    brush.shadowBlur=0;
    brush.globalCompositeOperation='source-in';
    brush.drawImage(fog,x,y,canvas.width,canvas.height,0,0,canvas.width,canvas.height);
    return {canvas,region:region.id,x:left+x/sx,y:top+y/sy,width:canvas.width/sx,height:canvas.height/sy};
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
    ctx.drawImage(image.canvas,image.left-site.x,image.top-site.y,image.width,image.height);
    ctx.restore();
  }
  // Only the mast and lantern break through the fog. These are paint, never map pins.
  const hiddenTowers=archipelagoSites.filter(s=>s.kind==='resource'&&!s.savedOutpostOnly&&!s.legacyOnly&&!s.mapRegion);
  const mistSprites=new WeakMap();
  function mistTower(level){
    const m=modelSprite('hq',level,'full',3,{outpost:true,enemy:true});
    if(mistSprites.has(m))return mistSprites.get(m);
    const cv=document.createElement('canvas');
    cv.width=m.cv.width;cv.height=m.cv.height;
    const brush=cv.getContext('2d'),veil=brush.createLinearGradient(0,0,0,cv.height);
    veil.addColorStop(0,'rgba(255,255,255,.97)');
    veil.addColorStop(.41,'rgba(255,255,255,.86)');
    veil.addColorStop(.70,'rgba(255,255,255,0)');
    brush.drawImage(m.cv,0,0);
    brush.globalCompositeOperation='destination-in';
    brush.fillStyle=veil;brush.fillRect(0,0,cv.width,cv.height);
    const sprite={cv,x:m.x,y:m.y,w:m.w,h:m.h};
    mistSprites.set(m,sprite);
    return sprite;
  }
  function drawChart(ctx,w,h,cam,highlight,discoveries=[],islandSelection=null,rival=null,moving=false){
    const {x,y,zoom}=cam,offsetX=w/2-x*zoom,offsetY=h/2-y*zoom;
    const vx=x-w/(2*zoom),vy=y-h/(2*zoom),vr=x+w/(2*zoom),vb=y+h/(2*zoom);
    const fog=chartFog();
    const required=zoom*ctx.canvas.width/w*1.06;
    const density=islandDensities.find(value=>value>=required)??islandDensities.at(-1);
    const hq=headquartersProgress(),level=playerLevel();
    let refinement=false,remaining=6;
    const workUntil=performance.now()+5;
    ctx.save();ctx.translate(offsetX,offsetY);ctx.scale(zoom,zoom);
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality=moving?'medium':'high';
    for(const sector of revealed){
      if(sector.x<vx-470||sector.x>vr+470||sector.y<vy-350||sector.y>vb+350)continue;
      const sites=sitesBySector.get(sector.id);
      const rivalHere=rival&&(rival.mapRegion??rival.region??'home')===sector.id;
      for(const original of rivalHere&&!rival.slotId?[...sites,rival]:sites){
        const site=rivalHere&&original.id===rival.slotId?rival:original;
        if(site.x<vx-150||site.x>vr+150||site.y<vy-105||site.y>vb+150)continue;
        if(site.kind==='shoreChest')continue;
        if(site.kind==='driftChest'){
          if(zoom>=.25&&chartChestAvailable(site)){
            ctx.strokeStyle='#a9e8d29c';ctx.lineWidth=Math.min(3,1.3/zoom);
            ctx.beginPath();ctx.ellipse(site.x,site.y,17,5,-.12,.25,Math.PI*.83);ctx.stroke();
            ctx.beginPath();ctx.ellipse(site.x,site.y+5,22,6,-.12,.21,Math.PI*.80);ctx.stroke();
          }
          continue;
        }
        if(!archipelagoSiteVisible(site))continue;
        // Reuse one lightweight sprite across zoom steps instead of rebuilding
        // the whole visible chart every time we cross a raster density.
        let image=islandImage(site,density,hq,level,true);
        if(!image&&!moving&&density!==movingIslandDensity&&remaining>0&&performance.now()<workUntil){
          remaining--;image=islandImage(site,density,hq,level);
        }
        if(!image){
          image=islandImage(site,movingIslandDensity,hq,level);
          refinement||=!moving&&density!==movingIslandDensity;
        }
        if(islandSelection?.id===site.id)drawSelectedIsland(ctx,site,image,zoom,islandSelection.progress);
        else ctx.drawImage(image.canvas,image.left,image.top,image.width,image.height);
      }
    }
    let clearing;
    for(const {cloud,opacity} of discoveries){
      (clearing??=new Map()).set(cloud.region,opacity);
      ctx.globalAlpha=opacity;
      ctx.drawImage(cloud.canvas,cloud.x,cloud.y,cloud.width,cloud.height);
    }
    ctx.globalAlpha=1;
    // Clip the fog blit to the viewport to avoid resampling the entire map while panning.
    const l=Math.max(vx,left),t=Math.max(vy,top),r=Math.min(vr,right),b=Math.min(vb,bottom);
    const sx=fog.width/(right-left),sy=fog.height/(bottom-top);
    if(vx<left||vy<top||vr>right||vb>bottom){
      // Continue the same texture beyond the atlas, with an overlap to cover fractional pixels.
      ctx.save();ctx.translate(left,top);ctx.scale(1/sx,1/sy);
      ctx.fillStyle=cloudPattern(ctx);
      ctx.beginPath();
      ctx.rect((vx-left)*sx,(vy-top)*sy,(vr-vx)*sx,(vb-vy)*sy);
      ctx.rect(cloudOverlap*sx,cloudOverlap*sy,fog.width-2*cloudOverlap*sx,fog.height-2*cloudOverlap*sy);
      ctx.fill('evenodd');
      ctx.restore();
    }
    if(r>l&&b>t){
      ctx.drawImage(fog,(l-left)*sx,(t-top)*sy,(r-l)*sx,(b-t)*sy,l,t,r-l,b-t);
    }
    for(const site of hiddenTowers){
      if(site.x<vx-80||site.x>vr+80||site.y<vy-40||site.y>vb+100)continue;
      const opacity=clearing?.get(site.region)??(archipelagoSiteCharted(site)?0:1);
      if(!opacity)continue;
      const {rx,ry}=islandSize(site),flank=wave(site.seed,55)<.5?-1:1;
      const m=mistTower(towerLevel(site,archipelagoEncounter(site,hq,level).tier));
      const s=mapTowerScale;
      ctx.globalAlpha=opacity;
      ctx.drawImage(m.cv,site.x-rx*.31*flank+m.x*s,site.y-ry*.16+(m.y-types.hq.size*16)*s,m.w*s,m.h*s);
    }
    ctx.globalAlpha=1;
    if(highlight&&!state.archipelago.opened.includes(highlight.region.id)){
      const region=cloudContour(highlight.region);
      ctx.globalAlpha=highlight.opacity;
      ctx.fillStyle='#de49456e';ctx.fill(region);
      ctx.strokeStyle='#b62f3d';ctx.lineWidth=3/zoom;ctx.stroke(region);
    }
    ctx.restore();
    return refinement;
  }


  function scoutTransform(w,h,camera){
    const zoom=Math.min(w/730,h*.78/430)*(camera?.zoom??1);
    return {x:w/2-(camera?.x??0)*zoom,y:h*.47-(camera?.y??0)*zoom,zoom};
  }
  const scoutPoint=raidProject;
  const buildingDepth=b=>scoutPoint(b.x,b.y)[1]+(b.size??types[b.type].size)*16;
  const legacyStorage=b=>types[b.type]?.size===1&&b.size>1.5*(b.mag??1);
  const scoutBuildingSprite=(site,b)=>modelSprite(b.type,b.l,'full',3,
    {enemy:enemyBase(site)&&b.type==='hq',outpost:site.kind==='resource'&&b.type==='hq',rotation:b.r,legacyStorage:legacyStorage(b)});
  function scoutVisual(b){
    const factor=b.type==='raidSupplies'||types[b.type]?.plot===false||b.type==='wall'?1:b.type==='hq'?.78:.84;
    return raidBuildingTransform(b,factor);
  }
  function scoutBuildingTop(site,b){
    const {y,mag}=scoutVisual(b);
    return y+scoutBuildingSprite(site,b).y*mag;
  }
  const raidTurretHeading={rocketlauncher:rocketLauncherHeading,emplauncher:.98,flamethrower:.14};
  const raidTurretIncrement=Math.PI/16;
  const raidSceneryScale=.75;
  const raidDefenseSprites=new Map(),scoutSprites=new WeakMap();
  function raidIdleHeading(b,now){
    const forward=raidTurretHeading[b.type]??Math.PI/2;
    return now?forward+Math.sin(now*.00145+b.x*1.37-b.y*.9)*.65:forward;
  }
  function raidBuildingTransform(b,factor=1){
    const size=b.size??types[b.type].size*(b.mag??1);
    const inset=size*(1-factor)/2;
    const [x,y]=scoutPoint(b.x+inset,b.y+inset);
    return {x,y,mag:(b.mag??1)*factor,inset,factor};
  }
  function drawFoundation(ctx,b,visual,site){
    drawFittedFoundation(ctx,b.type,b.l,visual.x,visual.y,visual.mag,site?.kind==='resource'&&b.type==='hq');
  }
  function drawRaidBuilding(ctx,b,enemy,now,heading,recoil=0,visual=scoutVisual(b),site=null){
    const {x,y,mag,factor}=visual;
    if(b.upgrade){
      const work={type:b.type,l:b.l,building:{upgradeTo:b.upgrade.target,r:b.r},options:{rotation:b.r}};
      const m=constructionSprite(work,constructionStep(b.upgrade.progress));
      ctx.drawImage(m.cv,x+m.x*mag,y+m.y*mag,m.w*mag,m.h*mag);
      return m;
    }
    const angle=(heading??raidIdleHeading(b,now))-raidIdleHeading(b,0);
    const turn=b.defense&&b.type!=='tower';
    const yaw=turn?Math.round(angle/raidTurretIncrement)*raidTurretIncrement:0,kick=turn&&recoil>.35?.075:0;
    const m=modelSprite(b.type,b.l,'full',3,{enemy:b.type==='hq'&&enemy,outpost:b.type==='hq'&&site?.kind==='resource',rotation:b.r,yaw,kick,legacyStorage:legacyStorage(b)},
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
      const [mx,my]=raidMuzzle(b,heading??raidIdleHeading(b,now),b.firedAt,kick,factor);
      ctx.save();ctx.globalAlpha=Math.min(1,recoil);
      ctx.fillStyle='#ffb44f';ctx.beginPath();ctx.arc(mx,my,(4+3*recoil)*Math.min(1,b.mag),0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff8ce';ctx.beginPath();ctx.arc(mx,my,(2+2*recoil)*Math.min(1,b.mag),0,Math.PI*2);ctx.fill();ctx.restore();
    }
    return m;
  }
  function setBuildingLabel(label,building,site){
    label.hidden=!building;
    label.replaceChildren();
    if(!building)return;
    const name=document.createElement('strong');
    name.textContent=building.type==='hq'&&site?.kind==='resource'?'Outpost':building.type==='raidSupplies'?'Supplies':types[building.type].name;
    label.appendChild(name);
    if(building.type!=='raidSupplies'){
      const level=document.createElement('span');
      level.textContent='Level '+building.l+(building.upgrade?' · Upgrading ('+Math.floor(building.upgrade.progress*100)+'%)':'');
      label.appendChild(level);
    }
  }
  function placeBuildingLabel(label,view,w,h,x,y,top){
    const zoomY=view.zoomY??view.zoom;
    const sx=view.x+x*view.zoom,sy=view.y+y*zoomY,roof=view.y+top*zoomY;
    const offscreen=sx<0||sx>w||sy<0||roof>h;
    label.style.visibility=offscreen?'hidden':'visible';
    if(offscreen)return;
    const width=label.offsetWidth,height=label.offsetHeight;
    const left=Math.max(6,Math.min(w-width-6,sx-width/2));
    const above=roof-height-11;
    // Keep the caption near the building when its roof passes behind the HUD.
    const inset=sx<w*.32||sx>w*.68?76:label.id==='battleBuildingLabel'?62:8;
    const pos=above<inset&&sy+height+22<h?sy+16:above;
    label.style.translate=Math.round(left)+'px '+Math.round(Math.max(6,Math.min(h-height-6,pos)))+'px';
  }
  function drawRaidRange(ctx,b,zoom){
    const trigger=b?.mine?raidDefenseRange(b):0;
    const range=raidMineBlastRadius(b)||raidDefenseRange(b),minimum=raidDefenseMinimum(b),inner=trigger||minimum;
    if(!range)return;
    drawDefenseRange(ctx,...scoutPoint(b.cx,b.cy),zoom,range,minimum,inner);
  }
  // Same projected outline for the home island, scouts and battles.
  function drawDefenseRange(ctx,x,y,zoom,range,minimum=0,inner=minimum){
    if(!range)return;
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
  function raidFlameNozzles(b, heading, factor=1){
    const mag=(b.mag??1)*factor*buildingVisualFactor(b.type);
    const yaw=-1.43+Math.round((heading-raidIdleHeading(b,0))/raidTurretIncrement)*raidTurretIncrement;
    const c=Math.cos(yaw),s=Math.sin(yaw);
    return flameNozzlePoints(buildingModelLevel(b.type,b.l)).map(([x,y,z])=>{
      const dx=x-.5,dy=y-.5;
      const [sx,sy]=scoutPoint(b.cx+(dx*c-dy*s)*mag,b.cy+(dx*s+dy*c)*mag);
      return [sx,sy-z*40*mag];
    });
  }
  function raidMuzzle(b,heading,shotTick=b.firedAt,kick=0,factor=1){
    const mag=(b.mag??1)*factor,modelMag=mag*buildingVisualFactor(b.type);
    if(b.type==='rocketlauncher'){
      const {tubes}=rocketLauncherRefit(buildingModelLevel(b.type,b.l));
      const [side,reach,height]=tubes[Math.max(0,shotTick??0)%tubes.length];
      const aim=heading??raidIdleHeading(b,0);
      const yaw=Math.round((aim-rocketLauncherHeading)/raidTurretIncrement)*raidTurretIncrement+rocketLauncherHeading;
      const distance=(reach-1-kick)*modelMag;
      const [x,y]=scoutPoint(b.cx+Math.cos(yaw)*distance+Math.sin(yaw)*side*modelMag,
        b.cy+Math.sin(yaw)*distance-Math.cos(yaw)*side*modelMag);
      return [x,y-height*40*modelMag];
    }
    if(b.type==='machinegun'){
      const {height,reach,spread=0}=machineGunRefit(buildingModelLevel(b.type,b.l));
      const side=spread*(b.firedAt%2?-1:1)*modelMag,distance=(reach-.5)*modelMag;
      const [x,y]=scoutPoint(b.cx+Math.cos(heading)*distance+Math.sin(heading)*side,
        b.cy+Math.sin(heading)*distance-Math.cos(heading)*side);
      return [x,y-(height+.009)*40*modelMag];
    }
    const radius=b.radius*(b.type==='tower'?.64:1.28)*buildingVisualScale*factor;
    const [x,y]=scoutPoint(b.cx+Math.cos(heading)*radius,b.cy+Math.sin(heading)*radius);
    const height=b.type==='tower'?watchtowerDeckHeight(b.l)*40:b.type==='mortar'?32:25;
    return [x,y-mag*(height*buildingVisualScale+(b.type==='tower'?14:0))];
  }
  function drawRaidTracer(ctx,x,y,ex,ey,progress,color,width){
    if(progress<0||progress>1)return;
    const tail=Math.max(0,progress-.3);
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(x+(ex-x)*tail,y+(ey-y)*tail);
    ctx.lineTo(x+(ex-x)*progress,y+(ey-y)*progress);ctx.stroke();
  }
  function scoutBuildingAt(site,layout,x,y){
    const frontFirst=layout.slice().sort((a,b)=>buildingDepth(b)-buildingDepth(a));
    return frontFirst.find(b=>{
      const visual=scoutVisual(b);
      return spriteHit(scoutSprites.get(b)??scoutBuildingSprite(site,b),(x-visual.x)/visual.mag,(y-visual.y)/visual.mag);
    })||frontFirst.find(b=>{
      const tileX=(y/16+12+x/32)/2,tileY=(y/16+12-x/32)/2,size=b.size??types[b.type].size;
      return tileX>=b.x&&tileX<b.x+size&&tileY>=b.y&&tileY<b.y+size;
    });
  }
  let scoutScene;
  function raidShoreline(seed,inset,straight){
    const outline=[];
    const profile=seed%4,phase=wave(seed,81)*Math.PI*2;
    const crown=profile===0?1.35:profile===1?-.25:.69;
    const headland=(t,phase)=>Math.sin(Math.PI*t)**2*(.32+.93*(.5+Math.sin(t*9.5+phase)*.5));
    for(let i=0;i<=24;i++){
      const x=-.9+i*.575;
      const y=-.89-crown*headland(i/24,phase)+inset*.37+Math.sin(i*.48+seed)*.21;
      outline.push([x,y]);
    }
    for(let i=1;i<=17;i++){
      const t=i/17,y=-.84+t*(raidBeachEdge(12.9,seed,straight)+.84);
      outline.push([12.9-inset*.44+(profile===1||profile===3?1.36:.48)*headland(t,phase),y-inset*t]);
    }
    for(let i=23;i>=0;i--){
      const x=straight?-.9+inset*.4+(13.8-inset*.84)*i/24:-.9+i*.575;
      outline.push([x,raidBeachEdge(x,seed,straight)-inset]);
    }
    for(let i=1;i<17;i++){
      const t=1-i/17,y=-.84+t*(raidBeachEdge(-.9,seed,straight)+.84);
      outline.push([-.9+inset*.4-(profile===2||profile===3?1.20:.42)*headland(t,phase+2),y-inset*t]);
    }
    return outline.map(([x,y])=>scoutPoint(x,y));
  }
  function raidCoast(ctx,seed,terrain,straight){
    const shore=raidShoreline(seed,0,straight);
    function trace(points){
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
    }
    // Translucent shallows, a foam line, then the beach and inland shelf.
    for(const [width,color] of [[43,'#46c8bc32'],[23,'#84dac54c'],[6,'#dff8d4a6']]){
      trace(shore);ctx.lineJoin='round';ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
    }
    const cliffColors=terrain.cliff;
    for(let i=0;i<shore.length;i++){
      const a=shore[i],b=shore[(i+1)%shore.length];
      if(a[0]>b[0])continue;
      poly(ctx,[a,b,[b[0],b[1]+11],[a[0],a[1]+11]],cliffColors[i%cliffColors.length]);
    }
    trace(shore);ctx.fillStyle=terrain.sand;ctx.fill();
    const grass=raidShoreline(seed,straight?chartBeach.inland:1.72,straight);
    trace(grass);
    const turf=ctx.createLinearGradient(0,-205,0,193);
    turf.addColorStop(0,terrain.grass[2]);turf.addColorStop(.58,terrain.grass[1]);turf.addColorStop(1,terrain.grass[0]);
    ctx.fillStyle=turf;ctx.fill();
    ctx.save();trace(grass);ctx.clip();
    for(let i=0;i<90;i++){
      const x=wave(seed,i,44)*820-410,y=wave(seed,i,45)*440-220;
      ctx.fillStyle=i%2?terrain.grass[0]+'48':terrain.grass[2]+'37';
      ctx.beginPath();ctx.ellipse(x,y,3+wave(seed,i,46)*29,2+wave(seed,i,47)*12,0,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    for(let i=0;i<38;i++){
      const x=-.5+wave(seed,i,67)*13,y=raidBeachEdge(x,seed,straight)-.2-wave(seed,i,68)*1.2;
      const [px,py]=scoutPoint(x,y);
      ctx.fillStyle=i%3?terrain.shade+'85':terrain.sand;
      ctx.beginPath();ctx.ellipse(px,py,1.3+wave(seed,i,69)*3,1.2,.2,0,Math.PI*2);ctx.fill();
    }
  }
  function raidCliff(ctx,x,y,seed,scale,terrain){
    scale*=buildingVisualScale;
    const base=[[-.76,-.36],[-.20,-.70],[.55,-.51],[.77,.04],[.36,.65],[-.55,.54]];
    const points=base.map(([dx,dy])=>scoutPoint(x+dx*scale,y+dy*scale));
    const [px,py]=scoutPoint(x,y);
    const height=24*scale;
    const top=points.map(([x,y],i)=>[x*.88+px*.12,y-height*(.75+wave(seed,i,27)*.27)]);
    ctx.fillStyle='#53613958';
    ctx.beginPath();ctx.ellipse(px+8,py+3,32*scale,13*scale,0,0,Math.PI*2);ctx.fill();
    const stone=terrain.cliff;
    for(let i=0;i<points.length;i++){
      const j=(i+1)%points.length;
      if(points[i][0]<points[j][0])continue;
      const a=points[i],b=points[j],c=top[j],d=top[i];
      poly(ctx,[a,b,c,d],stone[i%stone.length]);
      const seam=(p,q)=>[p[0]+(q[0]-p[0])*.39,p[1]+(q[1]-p[1])*.39];
      poly(ctx,[a,b,seam(b,c),seam(a,d)],'#533f2f2b');
    }
    poly(ctx,top,seed%3===0?terrain.grass[1]:terrain.grass[0]);
    poly(ctx,[top[0],top[1],top[2],[(top[0][0]+top[3][0])*.5,(top[0][1]+top[3][1])*.5]],terrain.cliff[2]+'73');
  }
  function scoutScenery(site,sceneryScale=1,straight=site.kind==='ai'||site.kind==='resource'){
    if(scoutScene?.id===site.id&&scoutScene.scale===sceneryScale&&scoutScene.straight===straight)return scoutScene;
    const land=document.createElement('canvas'),density=1.5;
    land.width=1000*density;land.height=600*density;
    const brush=land.getContext('2d');
    brush.setTransform(density,0,0,density,land.width/2,land.height/2);
    const terrain=terrainFor(site),rocky=terrain===islandTerrains.shelf||terrain===islandTerrains.basalt||terrain===islandTerrains.frost;
    raidCoast(brush,site.seed,terrain,straight);
    const actors=[];
    for(let i=0;i<(rocky?8:4+site.seed%4);i++){
      const along=.72+wave(site.seed,i,83)*10.55;
      const width=(rocky?.83:.48)+wave(site.seed,i,79)*.58;
      raidCliff(brush,along,-.29+wave(site.seed,i,80)*.59,site.seed+i,width*sceneryScale,terrain);
    }
    for(let i=0;i<(rocky?7:3);i++){
      const side=(site.seed+i)%3===0?-.19:12.20,along=1.16+wave(site.seed,i,84)*7.8;
      raidCliff(brush,side,along,site.seed+i*7,(.58+wave(site.seed,i,81)*.63)*sceneryScale,terrain);
    }
    for(let i=0;i<(rocky?30:48);i++){
      const offset=.12+wave(site.seed,i,84)*.57,along=.25+wave(site.seed,i,87)*(straight&&i>=19&&i<32?10.45:11.6);
      const [x,y]=scoutPoint(...(i<19?[along,offset]:i<32?[offset,along]:[11.98-offset,along*.86]));
      const type=rocky?(i%4===0?'tree':i%3===0?'shrub':'rock'):
        i%7===0?'palm':i%5===0?'rock':i%3===0?'shrub':terrain.plant;
      actors.push({type,l:1+i%3,x,y,mag:(.57+wave(site.seed,i,89)*.35)*sceneryScale,depth:y,scenery:true,phase:i*1.17});
    }
    for(let i=0;i<24;i++){
      const x=.4+wave(site.seed,i,93)*11.5,y=.75+wave(site.seed,i,96)*9.4;
      const [px,py]=scoutPoint(x,y);
      actors.push({type:i%7?'grass':'flowers',l:1+i%3,x:px,y:py,mag:.58+wave(site.seed,i,98)*.34,
        depth:py,scenery:true,phase:i*.89});
    }
    return scoutScene={id:site.id,scale:sceneryScale,straight,land,actors};
  }
  const raidScenery=(site,straight)=>scoutScenery(site,raidSceneryScale,straight).actors;
  function paintRaidScenery(ctx,actor,now){
    const {type,l,x,y,mag,phase}=actor;
    if(!now||type==='rock'){sprite(ctx,type,l,x,y,mag,false);return;}
    const bend=Math.sin(now*.0018+phase)*(type==='palm'?.031:.022);
    ctx.save();ctx.translate(x,y);ctx.transform(1,0,bend,1,0,0);
    sprite(ctx,type,l,0,0,mag,false);ctx.restore();
  }
  function drawRaidTerrain(ctx,site,view,straight){
    ctx.save();ctx.translate(view.x,view.y);ctx.scale(view.zoom,view.zoom);
    ctx.drawImage(scoutScenery(site,raidSceneryScale,straight).land,-500,-300,1000,600);
    ctx.restore();
  }
  function drawScout(ctx,w,h,site,layout,selected,editing,camera,view=scoutTransform(w,h,camera),now=0,picking=false){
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
      if(b.id===selected&&!editing)plot(b.x,b.y,size,picking?(canImproveDefense(b)?'#61e6b6':'#ff746b'):'#ffdb62ef');
      if(editing&&b.id===selected)continue;
      drawFoundation(ctx,b,scoutVisual(b),site);
    }
    const actors=[...scenery.actors,...layout].sort((a,b)=>(a.depth??buildingDepth(a))-(b.depth??buildingDepth(b)));
    for(const actor of actors){
      if(actor.scenery){paintRaidScenery(ctx,actor,now);continue;}
      if(editing&&actor.id===selected)continue;
      scoutSprites.set(actor,drawRaidBuilding(ctx,actor,enemy,now,undefined,0,undefined,site));
    }
    if(editing){
      const b=layout.find(plot=>plot.id===selected);
      const valid=outpostPlacement(layout,b,b.x,b.y);
      if(valid)drawFoundation(ctx,b,scoutVisual(b),site);
      plot(b.x,b.y,b.size,valid?'#59d94d91':'#e74b3e9c');
      scoutSprites.set(b,drawRaidBuilding(ctx,b,enemy,now,undefined,0,undefined,site));
    }
    const command=layout.find(b=>b.type==='hq');
    if(command&&site.kind!=='resource'){
      const [localX,localY]=buildingVisualPoint('hq',[2.6,2.55,0]);
      const {mag,inset}=scoutVisual(command);
      const [x,y]=scoutPoint(command.x+inset+localX*mag,command.y+inset+localY*mag);
      ctx.save();ctx.translate(x,y);ctx.scale(mag,mag);
      drawRaidFlag(ctx,0,0,enemy?'#e37654':'#52bfa0',now);ctx.restore();
    }
    ctx.restore();
  }
  return {setBuildingLabel,placeBuildingLabel,drawChart,drawScout,drawWater,scoutTransform,scoutBuildingAt,scoutBuildingTop,islandSize,captureCloudCover,paintTravelCloud,
    drawRaidTerrain,drawFoundation,raidScenery,paintRaidScenery,raidIdleHeading,raidBuildingTransform,drawRaidBuilding,drawRaidRange,drawDefenseRange,drawRaidFlag,raidMuzzle,raidFlameNozzles,drawRaidTracer};
})();
