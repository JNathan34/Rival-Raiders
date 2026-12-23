const constructionStageCuts=[.15,.47,.81,1];
const worksiteSprites=new Map(),constructionDust=[];
const clampUnit=value=>Math.max(0,Math.min(1,value));
const smoothStep=t=>t*t*(3-2*t);
const constructionStep=progress=>progress<.19?0:progress<.48?1:progress<.83?2:3;

function constructionPhase(job,defaultDuration,now){
  const duration=job.jobDuration||defaultDuration;
  const remaining=Math.max(0,job.buildEndsAt-now);
  const progress=clampUnit(1-remaining/Math.max(1,duration));
  const step=constructionStep(progress);
  return {step,progress,remaining,name:job.upgradeTo?'Upgrading':'Building'};
}
function buildingPhase(b,now){
  const seconds=b.upgradeTo?upgradeQuote(b.type,b.l).seconds:types[b.type].buildSeconds;
  return constructionPhase(b,seconds*1000,now);
}
function constructionLabel(phase){
  return phase.name+' · '+durationLabel(phase.remaining/1000);
}

function siteProp(type,x,y,z=0,length=1,height=1,turn=false,width=1){
  return importedMesh(type,1,constructionModels).map(({p,color})=>({
    color,p:p.map(([a,b,c])=>[x+(turn?b*width:a*length),y+(turn?-a*length:b*width),z+c*height])
  }));
}
function partialStructure(faces,height){
  const result=[];
  for(const face of faces){
    if(face.p.every(point=>point[2]<=height)){result.push(face);continue;}
    if(face.p.every(point=>point[2]>height))continue;
    const p=[],edge=[];
    for(let i=0;i<face.p.length;i++){
      const a=face.p[i],b=face.p[(i+1)%face.p.length];
      if(a[2]<=height)p.push(a);
      if((a[2]<=height)===(b[2]<=height))continue;
      const t=(height-a[2])/(b[2]-a[2]);
      const point=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,height];
      p.push(point);edge.push(point);
    }
    if(p.length>=3)result.push({...face,p});
    if(edge.length===2&&Math.hypot(edge[0][0]-edge[1][0],edge[0][1]-edge[1][1])>.13){
      const [a,b]=edge;
      result.push({p:[a,b,[b[0],b[1],height-.023],[a[0],a[1],height-.023]],color:'#c2a47c',bias:.003});
    }
  }
  return result;
}
function modelHeight(faces){
  let height=0;
  for(const face of faces)for(const point of face.p)height=Math.max(height,point[2]);
  return height;
}
function worksiteSprite(key,create){
  if(worksiteSprites.has(key))return worksiteSprites.get(key);
  if(worksiteSprites.size>=28)worksiteSprites.delete(worksiteSprites.keys().next().value);
  const {type,faces,scaffoldLift}=create();
  const model=rasterModel(type,faces,MODEL_SAMPLE,true,false);
  model.scaffoldLift=scaffoldLift;
  worksiteSprites.set(key,model);
  return model;
}
function surveyCord(faces,a,b){
  const mid=[(a[0]+b[0])*.5,(a[1]+b[1])*.5,.178];
  for(const [from,to] of [[a,mid],[mid,b]])faces.push({
    p:[from,to,[to[0],to[1],to[2]-.024],[from[0],from[1],from[2]-.024]],color:'#d2af74'
  });
}
function constructionSprite(o,step){
  if(Object.hasOwn(mineRules,o.type))return objectModelSprite(o);
  const size=types[o.type].size,target=o.building.upgradeTo||o.l,options=objectModelOptions(o);
  const key=[o.type,o.l,target,step,options.mask??'',options.rotation||0].join(':');
  return worksiteSprite(key,()=>{
    const base=mesh(o.type,step===0&&target!==o.l?o.l:target,options);
    const height=modelHeight(base);
    const stageCut=constructionStageCuts[step];
    const cut=stageCut+(target!==o.l&&step!==0?(1-stageCut)*.26:0);
    const faces=step===3||step===0&&target!==o.l?[...base]:partialStructure(base,Math.max(.065,height*cut));
    const near=size-.045,far=.062;
    if(step===0){
      for(const x of [far,near])for(const y of [far,near])faces.push(...siteProp('siteStake',x,y,0,1,.82));
      surveyCord(faces,[near,near,.221],[near,far,.221]);
      surveyCord(faces,[far,near,.221],[near,near,.221]);
    }
    let scaffoldLift=0;
    if(step===1||step===2){
      scaffoldLift=step===1?Math.min(.74,height*.55+.20):Math.min(1.07,height*.66+.23);
      const length=size*.67+.17;
      faces.push(...siteProp('siteScaffold',size-.030,size*.54,0,length,scaffoldLift,true,.86));
      if(step===2&&size>=2&&height>1.54)
        faces.push(...siteProp('siteScaffold',size-.037,size*.54,scaffoldLift*.72,length,scaffoldLift*.85,true,.86));
    }
    if(step===3)faces.push(...siteProp('siteTrestle',size*.74,size+.024,0,size===1?.57:.83,.86));
    faces.push(...siteProp('siteSupplies',size*.25,size-.012,0,size===1?.67:.95,step===3?.68:.94,false,.89));
    return {type:o.type,faces,scaffoldLift};
  });
}
function landingConstructionSprite(step){
  return worksiteSprite('landing:'+step,()=>{
    const hull=mesh('landingCraft',1,{ramp:true,lights:'red'});
    const deck=step===3?[...hull]:partialStructure(hull,[-.02,.34,.75][step]);
    deck.push(...siteProp('siteSupplies',.365,.16,step<2?.18:.365,.50,.65,false,.65));
    return {type:'landingCraft',faces:deck};
  });
}
function drawConstructionSite(o,step,ctx=c){
  const sprite=constructionSprite(o,step);
  const [x,y]=iso(o.x,o.y),size=types[o.type].size;
  if(!Object.hasOwn(mineRules,o.type)){
    ctx.fillStyle='#38472e38';ctx.beginPath();ctx.ellipse(x+6,y+size*16+2,size*17+8,size*7,0,0,Math.PI*2);ctx.fill();
  }
  ctx.drawImage(sprite.cv,x+sprite.x,y+sprite.y,sprite.w,sprite.h);
}
const constructionBadgeFont='800 11px Nunito, system-ui';
function constructionBadgeWidth(label){
  c.save();
  c.font=constructionBadgeFont;
  const width=Math.max(81,c.measureText(label).width+20);
  c.restore();
  return width;
}
function drawConstructionProgressBadge(x,y,label,progress,badgeScale=1/Math.sqrt(scale),icon){
  const inset=icon?23:0,trackWidth=constructionBadgeWidth(label)-10;
  const width=trackWidth+10+inset,start=5-width/2;
  c.save();c.translate(x,y);c.scale(badgeScale,badgeScale);
  c.font=constructionBadgeFont;
  c.lineWidth=1.5;
  const paper=c.createLinearGradient(0,-17,0,6);
  paper.addColorStop(0,'#fffefa');paper.addColorStop(1,'#f4e6cd');
  roundBox(c,-width/2,-15,width,23,7,'#17334d');
  roundBox(c,-width/2,-17,width,23,7,paper,'#263d54');
  if(icon){
    roundBox(c,start,-14.5,18,18,4,'#d0e6d9');
    if(icon.naturalWidth&&icon.naturalHeight){
      const ratio=17/Math.max(icon.naturalWidth,icon.naturalHeight);
      const w=icon.naturalWidth*ratio,h=icon.naturalHeight*ratio;
      const imageX=start+9-w/2,imageY=-5.5-h/2;
      c.save();
      c.beginPath();
      if(c.roundRect)c.roundRect(imageX,imageY,w,h,3.5);
      else c.rect(imageX,imageY,w,h);
      c.clip();
      c.drawImage(icon,imageX,imageY,w,h);
      c.restore();
    }
  }
  c.fillStyle='#162e50';c.textAlign='center';c.fillText(label,inset/2,-5);
  roundBox(c,start+inset,0,trackWidth,3,1.5,'#c4c6bb');
  const fill=trackWidth*progress;
  if(fill>0)roundBox(c,start+inset,0,fill,3,1.5,'#129d9c');
  c.restore();
}
function drawConstructionProgress(o,now){
  if(scale<.36)return;
  const phase=buildingPhase(o.building,now),sprite=constructionSprite(o,phase.step);
  const [x,y]=iso(o.x,o.y);
  drawConstructionProgressBadge(x+sprite.x+sprite.w*.5,y+Math.min(sprite.y-8,-35),
    constructionLabel(phase),phase.progress);
}

const crewRoutes=new Map();
function makeCrewRoute(stops,[workX,workY]){
  let duration=0;
  const legs=stops.map(([x,y,task,wait,deck=0],i)=>{
    const [endX,endY,,,endDeck=0]=stops[(i+1)%stops.length];
    const dx=endX-x,dy=endY-y,dz=endDeck-deck,distance=Math.hypot(dx,dy,dz);
    const travel=distance*(dz?2100:1530);
    duration+=wait+travel;
    return {x,y,deck,dx,dy,dz,distance,task,wait,travel,heading:Math.atan2(dy,dx),workHeading:Math.atan2(workY-y,workX-x)};
  });
  return {legs,duration};
}
function siteCrewRoute(size,index){
  const key=size+':'+index;
  if(!crewRoutes.has(key)){
    const near=size+.16,far=-.14,edge=size*.60;
    const stops=index===0?[
      [size*.56,near,'hammer',1900],[near,near,'walk',0],
      [near,edge,'inspect',1150],[near,far,'walk',0],
      [edge,far,'hammer',1450],[far,far,'walk',0],
      [far,size*.64,'idle',830],[far,near,'walk',0]
    ]:[
      [near,size*.28,'hammer',1580],[near,near,'walk',0],
      [size*.28,near,'inspect',1370],[far,near,'walk',0],
      [far,size*.33,'hammer',1820],[far,far,'walk',0],[near,far,'walk',0]
    ];
    crewRoutes.set(key,makeCrewRoute(stops,[size*.5,size*.5]));
  }
  return crewRoutes.get(key);
}
function scaffoldCrewRoute(size,lift){
  const key='scaffold:'+size+':'+lift;
  if(!crewRoutes.has(key)){
    const y=size*.54+.228*(size*.67+.17), deck=lift*.76;
    crewRoutes.set(key,makeCrewRoute([
      [size+.215,y,'inspect',850],[size+.095,y,'walk',0,deck],
      [size+.06,size*.54,'hammer',2480,deck],[size+.095,y,'walk',0,deck],
      [size+.215,y,'walk',0],[size+.16,size+.16,'idle',700]
    ],[size*.5,size*.5]));
  }
  return crewRoutes.get(key);
}
function crewPose(route,time){
  let elapsed=time%route.duration;
  for(const leg of route.legs){
    if(elapsed<leg.wait){
      const beat=(elapsed%850)/850,frame=leg.task==='hammer'?Math.floor(beat*villagerFrames):0;
      return {x:leg.x,y:leg.y,deck:leg.deck,heading:leg.workHeading,activity:leg.task,beat,frame};
    }
    elapsed-=leg.wait;
    if(elapsed<leg.travel){
      const t=elapsed/leg.travel,pace=smoothStep(t);
      const stride=(pace*leg.distance/(leg.dz?.40:.54))%1;
      return {x:leg.x+leg.dx*pace,y:leg.y+leg.dy*pace,deck:leg.deck+leg.dz*pace,heading:leg.heading+(leg.dz<0?Math.PI:0),
        activity:leg.dz?'climb':'walk',beat:0,frame:Math.floor(stride*villagerFrames)};
    }
    elapsed-=leg.travel;
  }
  const {x,y,deck,workHeading}=route.legs[0];
  return {x,y,deck,heading:workHeading,activity:'idle',beat:0,frame:0};
}
function builderActor(x,y,deck,pose,index){
  const gx=x+pose.x,gy=y+pose.y,[sx,sy]=iso(gx,gy),feet=sy-deck*40;
  const actor=villagerActor('builder',index,pose,{x:sx,y:feet,z:gx+gy,size:.95,shadow:pose.activity!=='climb'});
  if(pose.activity!=='hammer'||!islandCharactersMove()||pose.beat<.73||pose.beat>.96)return actor;
  const [dx,dy]=projectModel([.38*Math.cos(pose.heading),.38*Math.sin(pose.heading),.42]);
  const xImpact=sx+dx,yImpact=feet+dy,t=(pose.beat-.73)/.23;
  const [left,top,right,bottom]=actor.bounds;
  return {z:actor.z,bounds:[Math.min(left,xImpact-17),Math.min(top,yImpact-12),Math.max(right,xImpact+17),Math.max(bottom,yImpact+10)],paint(){
    actor.paint();
    c.save();c.globalAlpha=(1-t)*.85;c.fillStyle='#f2cc87';
    for(let j=0;j<4;j++){
      const angle=j*.94-.3,dist=4+t*(11+j);
      c.beginPath();c.ellipse(xImpact+Math.cos(angle)*dist,yImpact-Math.sin(angle)*dist*.59,1.4,1,0,0,Math.PI*2);c.fill();
    }
    c.restore();
  }};
}
function constructionActors(o,now,wallNow){
  const step=buildingPhase(o.building,wallNow).step,b=o._bounds,size=types[o.type].size;
  const actors=[{z:o.z,sceneIndex:o._sceneIndex,bounds:[b.left,b.top,b.right,b.bottom],
    paint(){drawConstructionSite(o,step);}}];
  if(qualityMode==='low'||o.building.wallBuildGroup&&o.building.wallBuildGroup!==o.building.id)return actors;
  const phase=rand(o.x,o.y,623)*4200;
  const lift=constructionSprite(o,step).scaffoldLift;
  for(let i=0;i<(size>1?2:1);i++){
    const route=i===1&&lift?scaffoldCrewRoute(size,lift):siteCrewRoute(size,i);
    const pose=crewPose(route,islandCharactersMove()?now+phase+i*1700:0);
    actors.push(builderActor(o.x,o.y,pose.deck,pose,i));
  }
  return actors;
}

function queueConstructionDust(b){
  if(!worldReady||!ambientMotion||constructionDust.length>=64)return;
  const span=types[b.type].size;
  constructionDust.push({x:b.x+span*.5,y:b.y+span*.5,span,started:performance.now()});
}
function constructionDustActors(now){
  const actors=[];
  for(let i=constructionDust.length-1;i>=0;i--){
    const {x,y,span,started}=constructionDust[i],t=clampUnit((now-started)/630);
    if(t===1||!ambientMotion){constructionDust.splice(i,1);continue;}
    const [a,b]=iso(x,y);
    if(!worldPointVisible(a,b,85))continue;
    actors.push({z:x+y+.065,bounds:[a-65,b-30,a+65,b+24],paint(){
      c.save();c.fillStyle='#f5da9a';c.globalAlpha=Math.sin(t*Math.PI)*.35;
      for(let part=0;part<7;part++){
        const angle=part*2.4,spread=span*(7+14*t);
        c.beginPath();c.ellipse(a+Math.cos(angle)*spread,b+Math.sin(angle)*spread*.51-t*9,2.6+4*t,1.8+3*t,0,0,Math.PI*2);c.fill();
      }
      c.restore();
    }});
  }
  return actors;
}
