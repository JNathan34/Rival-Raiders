// Residents live and work in the current village layout.
const villageDirections=[[1,0],[0,1],[-1,0],[0,-1]];
const residentHabits=[['wave',1250,.43],['stretch',1450,.49],['lookAround',1850,.40],['inspect',1600,.46]];
let villagePlanState=null,villagePlanRevision=-1,villagePlans=[];
let villageClock=0,villageLastFrame;

function villageWalkMap(){
  const map=new Uint8Array(N*N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const path=isPath(x,y);
    if((land(x,y)!==2&&!path)||at(x,y)||landmarkAt(x,y)||nodeAt(x,y))continue;
    map[y*N+x]=path?1:2;
  }
  return map;
}

function findVillageWalk(map,start,goal){
  if(!map[start]||!map[goal])return null;
  const costs=new Int32Array(map.length),cameFrom=new Int16Array(map.length);
  costs.fill(0x7fffffff);cameFrom.fill(-1);costs[start]=0;
  const targetX=goal%N,targetY=Math.floor(goal/N);
  const priority=(cell,cost)=>cost+Math.abs(cell%N-targetX)+Math.abs(Math.floor(cell/N)-targetY);
  const open=[];
  function push(cell,cost){
    const entry={cell,cost,rank:priority(cell,cost)};
    let i=open.length;open.push(entry);
    while(i>0){
      const parent=(i-1)>>1;
      if(open[parent].rank<=entry.rank)break;
      open[i]=open[parent];i=parent;
    }
    open[i]=entry;
  }
  function pop(){
    const entry=open[0],last=open.pop();
    if(!open.length)return entry;
    let i=0;
    while(i*2+1<open.length){
      let child=i*2+1;
      if(child+1<open.length&&open[child+1].rank<open[child].rank)child++;
      if(open[child].rank>=last.rank)break;
      open[i]=open[child];i=child;
    }
    open[i]=last;
    return entry;
  }
  push(start,0);
  while(open.length){
    const {cell,cost}=pop();
    if(cost!==costs[cell])continue;
    if(cell===goal){
      const path=[];
      for(let here=cell;here!==-1;here=cameFrom[here])path.push(here);
      return path.reverse();
    }
    const x=cell%N,y=Math.floor(cell/N);
    for(const [dx,dy] of villageDirections){
      const nextX=x+dx,nextY=y+dy;
      if(nextX<0||nextX>=N||nextY<0||nextY>=N)continue;
      const next=nextY*N+nextX;
      if(!map[next])continue;
      // Prefer roads strongly, but keep short grass connections for doors and gaps.
      const nextCost=cost+(map[next]===1?1:8);
      if(nextCost>=costs[next])continue;
      costs[next]=nextCost;cameFrom[next]=cell;push(next,nextCost);
    }
  }
  return null;
}

function villageStop(building,map,kind){
  const {id,x,y,l,type}=building,size=types[type].size,role=villageJobRoles[type];
  const home=kind==='home';
  const [offsetX,offsetY,deck]=home?buildingVisualPoint(type,cottageDoorway(l)):[size*.53,size,.032];
  const frontCell=(y+size)*N+Math.floor(x+offsetX);
  const workPosition=(dx,dy,dz)=>{
    const [px,py,pz]=buildingVisualPoint(type,[dx,dy,dz]);
    return [x+px,y+py,pz];
  };
  let worksite,workSpot;
  if(kind==='work'&&role==='farmer'){
    const initialField=buildingModelLevel(type,l)<4;
    const row=initialField?1.09:.96;
    workSpot=[...workPosition(row,1.78,.057),1];
    const [px,py,pz]=workPosition(row,initialField?1.43:1.51,.30);
    worksite={kind:'harvest',x:px,y:py,z:pz,depth:x+y+size};
  }else if(kind==='work'&&role==='woodworker'){
    const {position:[bladeX,bladeY,bladeZ]}=buildingRotorPivot(type,l);
    workSpot=[...workPosition(bladeX,size-.05,0),1];
    const [px,py,pz]=workPosition(bladeX,bladeY,bladeZ);
    worksite={kind:bladeZ>.46?'feedHigh':'feed',x:px,y:py,z:pz,depth:x+y+size,front:y+size};
  }else if(kind==='work'&&role==='miner'){
    workSpot=[...workPosition(offsetX,size-.02,0),1];
    const [px,py,pz]=workPosition(offsetX+.19,size-.54,.29);
    worksite={kind:'mining',x:px,y:py,z:pz,depth:x+y+size};
  }
  if(y+size<N&&map[frontCell]){
    const entrance=[x+offsetX,y+size+.28,0,1];
    const spot=home?[x+offsetX,y+offsetY+.041,deck,0]:workSpot||(role?[x+offsetX,y+size+.12,deck,1]:entrance);
    return {id,kind,cell:frontCell,approach:[entrance,spot],heading:-Math.PI/2,worksite};
  }
  if(home)return null;
  if(workSpot){
    // Approach along the front edge of the worker's own plot if the front path is blocked.
    for(const sideX of [x+size+.25,x-.25]){
      for(const row of [y+size-.45,y+.55]){
        const cell=Math.floor(row)*N+Math.floor(sideX);
        if(sideX<0||sideX>=N||!map[cell])continue;
        const edgeX=sideX>x?x+size-.07:x+.07;
        const approach=[[sideX,row,0,1],[edgeX,y+size-.11,0,1],workSpot];
        return {id,kind,cell,approach,heading:-Math.PI/2,worksite};
      }
    }
  }
  // Residents without a reachable work station can still visit the open side.
  const midX=x+size*.5,midY=y+size*.5;
  for(const [dx,dy] of [[1,0],[-1,0],[0,-1]]){
    const gx=midX+dx*(size*.5+.33),gy=midY+dy*(size*.5+.33);
    if(gx<0||gx>=N||gy<0||gy>=N)continue;
    const cell=Math.floor(gy)*N+Math.floor(gx);
    if(map[cell])return {id,kind,cell,approach:[[gx,gy,0,1]],heading:Math.atan2(-dy,-dx)};
  }
  return null;
}

function makeVillageOuting(walkBetween,start,visits,role,seed,outing,variant){
  const habit=role==='resident'?residentHabits[variant]:null;
  const speed=habit?habit[2]+(rand(seed,143,31)-.5)*.05:.39+rand(seed,143,31)*.15;
  const laneX=(rand(seed,638,19)-.5)*.25,laneY=(rand(seed,631,29)-.5)*.25;
  const legs=[];
  let duration=0,distanceWalked=0,from=start;
  const append=(a,b,travel,activity,heading,walkDistance,worksite)=>{
    travel=Math.round(travel);
    legs.push({a,b,start:duration,end:duration+travel,activity,heading,walkDistance,distanceWalked,worksite});
    duration+=travel;
    distanceWalked+=walkDistance;
  };
  for(const [i,to] of visits.entries()){
    const walk=walkBetween(from.cell,to.cell);
    if(!walk)return null;
    const activity=from.kind==='work'?'carry':'walk';
    const pace=activity==='carry'?speed*.83:speed;
    const points=from.approach.slice().reverse().concat(
      walk.map(cell=>[cell%N+.5+laneX,Math.floor(cell/N)+.5+laneY,0,1]),to.approach);
    for(let j=1;j<points.length;j++){
      const a=points[j-1],b=points[j],dx=b[0]-a[0],dy=b[1]-a[1],distance=Math.hypot(dx,dy);
      if(distance<.001)continue;
      append(a,b,distance*1000/pace,activity,Math.atan2(dy,dx),distance);
    }
    const spot=to.approach.at(-1),pause=rand(seed,i,534+outing);
    if(to.kind==='work'){
      const workTime=to.worksite?(pause<.5?4800:7200):5200+pause*4800;
      append(spot,spot,workTime,'work',to.heading,0,to.worksite);
    }
    else if(to.kind==='delivery')append(spot,spot,2100+pause*850,'deliver',to.heading,0);
    else if(to.kind==='home')append(spot,spot,1800+pause*3100,'idle',to.heading,0);
    else{
      if(habit&&pause>.28)append(spot,spot,habit[1],habit[0],to.heading,0);
      append(spot,spot,1000+pause*1900,'idle',to.heading,0);
    }
    from=to;
  }
  return {visits:visits.map(stop=>stop.id),legs,duration};
}

function makeVillageItinerary(walkBetween,home,trips,role,seed,variant=seed&1){
  const outings=trips.map((visits,i)=>makeVillageOuting(walkBetween,home,[...visits,home],role,seed,i,variant)).filter(Boolean);
  if(!outings.length)return null;
  const duration=outings.reduce((time,outing)=>time+outing.duration,0);
  return {role,start:home.id,outings,duration,variant,size:.89+rand(seed,428,17)*.21,phase:rand(seed,183,987)*duration};
}

function buildVillageItineraries(){
  const map=villageWalkMap();
  const walked=new Map();
  function walkBetween(start,goal){
    const key=start*map.length+goal;
    if(!walked.has(key)){
      const path=findVillageWalk(map,start,goal);
      walked.set(key,path);
      if(start!==goal)walked.set(goal*map.length+start,path?.slice().reverse()||null);
    }
    return walked.get(key);
  }
  const buildings=worldBuildings().filter(b=>!b.stored&&(!b.buildEndsAt||b.upgradeTo));
  const residents=villagePopulation(buildings);
  const homes=buildings.filter(b=>b.type==='cottage').map(b=>villageStop(b,map,'home')).filter(Boolean);
  const hall=buildings.find(b=>b.type==='hq');
  const square=hall&&villageStop(hall,map,'plaza');
  const starts=square?[...homes,square]:homes;
  const plans=[];
  if(!starts.length)return plans;

  const village=square||starts[0],centerX=village.cell%N,centerY=Math.floor(village.cell/N);
  const meetingPlaces=buildings.filter(b=>['market','fountain','flowerbed'].includes(b.type))
    .map(b=>villageStop(b,map,'plaza')).filter(Boolean);
  const plazaStops=square?[square,...meetingPlaces]:meetingPlaces;
  const laneStops=[];
  for(let py=Math.max(0,centerY-8);py<=Math.min(N-1,centerY+8);py++)for(let px=Math.max(0,centerX-8);px<=Math.min(N-1,centerX+8);px++){
    const cell=py*N+px;
    if(!map[cell]||rand(px,py,318)<(map[cell]===1?.58:.94))continue;
    laneStops.push({id:'lane:'+cell,kind:'plaza',cell,approach:[[px+.5,py+.5,0,1]],heading:rand(px,py,337)*villagerTurn});
  }

  for(const b of populationJobs(buildings)){
    const role=villageJobRoles[b.type];
    const workplace=villageStop(b,map,'work');
    if(!workplace)continue;
    const seed=Number(b.id.slice(1))|0;
    const first=homes.length?(seed>>>0)%homes.length:0;
    const preferred=homes.slice(first).concat(homes.slice(0,first));
    if(square)preferred.push(square);
    const depots=buildings.filter(site=>types[site.type].stores?.includes(types[b.type].yield))
      .map(site=>villageStop(site,map,'delivery')).filter(Boolean);
    const distance=stop=>Math.abs(stop.cell%N-workplace.cell%N)+Math.abs(Math.floor(stop.cell/N)-Math.floor(workplace.cell/N));
    const nearby=laneStops.slice().sort((a,b)=>map[a.cell]-map[b.cell]||distance(a)-distance(b)||rand(seed,a.cell,733)-rand(seed,b.cell,733));
    const candidates=[...depots,...plazaStops,...nearby];
    const deliverySpots=[];
    for(const stop of candidates){
      if(stop.cell===workplace.cell||deliverySpots.some(place=>place.cell===stop.cell))continue;
      if(!walkBetween(workplace.cell,stop.cell))continue;
      deliverySpots.push({...stop,kind:'delivery'});
      if(deliverySpots.length===3)break;
    }
    const trips=deliverySpots.length?deliverySpots.map(stop=>[workplace,stop]):[[workplace]];
    for(const home of preferred){
      const plan=makeVillageItinerary(walkBetween,home,trips,role,seed);
      if(!plan)continue;
      plans.push(plan);
      break;
    }
  }

  // Cache each home's reachable stops so a larger village can reuse the roads.
  const destinations=new Map();
  for(const home of starts){
    const seed=1024+(Number(home.id.slice(1))|0);
    const lanes=laneStops.slice().sort((a,b)=>map[a.cell]-map[b.cell]||rand(seed,a.cell,733)-rand(seed,b.cell,733));
    const candidates=[...homes,...plazaStops,...lanes];
    const stops=[];
    for(const stop of candidates){
      if(stop.cell===home.cell||stops.some(place=>place.cell===stop.cell)||!walkBetween(home.cell,stop.cell))continue;
      stops.push(stop);
      if(stops.length===8)break;
    }
    if(stops.length)destinations.set(home,stops);
  }
  const walkableHomes=[...destinations.keys()];
  for(let i=0;plans.length<residents&&walkableHomes.length;i++){
    const home=walkableHomes[i%walkableHomes.length],seed=1024+i*43+(Number(home.id.slice(1))|0);
    const options=destinations.get(home),offset=Math.floor(i/walkableHomes.length)%options.length;
    const stops=options.slice(offset).concat(options.slice(0,offset));
    const trips=[];
    for(let j=0;j<stops.length;j+=3)trips.push(stops.slice(j,j+3));
    const plan=makeVillageItinerary(walkBetween,home,trips,'resident',seed,i%residentHabits.length);
    if(plan)plans.push(plan);
    else break;
  }
  return plans;
}

function villageItineraries(){
  const village=renderedVillage(),revision=friendScene?.revision??worldRevision;
  if(villagePlanState!==village||villagePlanRevision!==revision){
    if(villagePlanState!==village)villageClock=0;
    villagePlans=buildVillageItineraries();
    villagePlanState=village;villagePlanRevision=revision;
  }
  return villagePlans;
}

function villagerPose(plan,now){
  const time=now+plan.phase,{outings,duration}=plan;
  let elapsed=time%duration;
  const first=outings.length>2?Math.floor(time/duration)%outings.length:0;
  let outing=outings[first];
  for(let i=1;elapsed>=outing.duration;i++){
    elapsed-=outing.duration;
    outing=outings[(first+i)%outings.length];
  }
  const index=outing.legs.findIndex(segment=>elapsed<segment.end),leg=outing.legs[index];
  const t=(elapsed-leg.start)/(leg.end-leg.start);
  const [x,y,deck]=leg.a.map((v,i)=>v+(leg.b[i]-v)*t);
  // At the threshold, a resident disappears into the room or emerges from it.
  const [startAlpha,endAlpha]=[leg.a[3],leg.b[3]];
  const fade=startAlpha>endAlpha?clampUnit((t-.64)/.36):clampUnit(t/.36);
  const alpha=startAlpha+(endAlpha-startAlpha)*smoothStep(fade);
  const previous=outing.legs.at(index-1);
  const turn=(leg.heading-previous.heading+3*Math.PI)%villagerTurn-Math.PI;
  const mining=leg.worksite?.kind==='mining',looking=leg.activity==='lookAround';
  const idlePose=leg.activity==='idle'||looking||leg.activity==='inspect';
  const heading=mining?miningHeading:previous.heading+turn*smoothStep(Math.min(1,(elapsed-leg.start)/230))+
    (looking?Math.sin(t*villagerTurn)*.98:0);
  const workingBeat=mining?miningCycleMs:leg.worksite?2400:leg.activity==='work'?1480:leg.end-leg.start;
  const beat=leg.walkDistance?(leg.distanceWalked+t*leg.walkDistance)/.54:(elapsed-leg.start)/workingBeat;
  const cycle=beat%1;
  return {x,y,deck,alpha,heading,activity:looking?'idle':leg.activity,
    frame:idlePose?0:Math.floor(cycle*(mining?miningFrames:villagerFrames)),cycle,worksite:leg.worksite};
}

function islandCharactersMove(){return ambientMotion&&!reducedMotion.matches;}

function millTimber(site,cycle,point){
  const travel=smoothStep(clampUnit((cycle-.26)/.56));
  const front=site.front-.025+(site.y-site.front+.02)*travel;
  const back=front-.46;
  const gap=.036*smoothStep(clampUnit((cycle-.46)/.34));
  const z=site.z+.012;
  for(const side of [-1,1]){
    const near=site.x+side*gap,far=near+side*.109;
    const a=point(near,front,z),b=point(far,front,z),d=point(far,back,z);
    const topA=point(near,front,z+.067),topB=point(far,front,z+.067);
    const topC=point(far,back,z+.067),topD=point(near,back,z+.067);
    poly(c,[a,b,topB,topA],'#e4aa69');
    poly(c,[b,d,topC,topB],'#956139');
    poly(c,[topA,topB,topC,topD],side===1?'#c78b50':'#ac703d');
  }
}

function villageWorkActor(site,cycle){
  const harvest=site.kind==='harvest',mining=site.kind==='mining';
  const timber=!harvest&&!mining&&cycle>=.26&&cycle<.875;
  const contact=(cycle-(mining?miningImpactFrame/miningFrames:harvest?.35:.43))*(mining?miningCycleMs/1000:2.4);
  const duration=(harvest||mining)?.45:.92;
  if(!timber&&(contact<0||contact>duration))return null;
  const [x,y]=iso(site.x,site.y);
  const point=(x,y,z)=>{const p=iso(x,y);return [p[0],p[1]-z*40];};
  return {z:site.depth+.03,bounds:[x-48,y-65,x+48,y+36],paint(){
    if(timber)millTimber(site,cycle,point);
    for(let i=0;i<(harvest||mining?6:13);i++){
      const age=(contact-i*(harvest?.024:.045))/.38;
      if(age<0||age>=1)continue;
      const spread=rand(i,0,215)-.5,dx=spread*age*(harvest?.55:.85),dy=age*(.14+rand(i,0,217)*.38);
      const height=(.13+rand(i,0,218)*.21)*Math.sin(age*Math.PI);
      const [px,py]=point(site.x+dx,site.y+dy,site.z+height);
      c.save();c.globalAlpha=(1-age)*.9;
      const shade=harvest?(i%2?'#efd47e':'#93a748'):mining?(i%2?'#aeae9b':'#dfd1ac'):(i%2?'#f5d28e':'#c79864');
      poly(c,[[px-1.4,py+.5],[px+spread*3,py-1.5],[px+1.7,py+.5],[px,py+1.3]],shade);
      c.restore();
    }
  }};
}

const quarryWorker={x:1.32,y:1.75,deck:.0375,heading:miningHeading,size:1.05};

function quarryWorkerPreview(){
  const {x,y,deck,heading,size}=quarryWorker;
  const [px,py,pz]=buildingVisualPoint('quarry',[x,y,deck]);
  const direction=Math.round(heading*villagerDirections/villagerTurn);
  return villagerMesh('miner',0,direction,'mining',0).map(face=>({
    ...face,p:face.p.map(([dx,dy,dz])=>[px+dx*size,py+dy*size,pz+dz*size])
  }));
}

function quarryWorkActors({x,y,l,z,building}){
  if(l!==1||qualityMode==='low')return [];
  const seed=Number(building?.id.slice(1))||0;
  const cycle=(villageClock/miningCycleMs+rand(seed,21,17))%1;
  const animate=islandCharactersMove();
  const frame=animate?Math.floor(cycle*miningFrames):0;
  const {x:offsetX,y:offsetY,deck,heading,size}=quarryWorker;
  const [workerX,workerY,workerZ]=buildingVisualPoint('quarry',[offsetX,offsetY,deck]);
  const [px,py]=iso(x+workerX,y+workerY);
  const worker=villagerActor('miner',seed&1,{heading,activity:'mining',frame},{x:px,y:py-workerZ*40,z:z+.06,size});
  const [chipX,chipY,chipZ]=buildingVisualPoint('quarry',[1.51,1.22,.34]);
  const chips=animate&&villageWorkActor({kind:'mining',x:x+chipX,y:y+chipY,z:chipZ,depth:z},cycle);
  return chips?[chips,worker]:[worker];
}

function villageActors(now){
  const elapsed=villageLastFrame===undefined?0:now-villageLastFrame;
  villageLastFrame=now;
  if(qualityMode==='low')return [];
  const plans=villageItineraries(),animate=islandCharactersMove();
  if(animate)villageClock+=Math.max(0,Math.min(elapsed,120));
  const actors=[];
  for(const plan of plans){
    const pose=villagerPose(plan,villageClock);
    if(pose.alpha<.02)continue;
    const [x,y]=iso(pose.x,pose.y),feet=y-pose.deck*40;
    if(!worldPointVisible(x,feet,40))continue;
    if(animate&&pose.worksite){
      const work=villageWorkActor(pose.worksite,pose.cycle);
      if(work)actors.push(work);
    }
    const renderedPose=animate?{...pose,activity:pose.worksite?.kind||pose.activity}:{...pose,activity:'idle',frame:0};
    actors.push(villagerActor(plan.role,plan.variant,renderedPose,{x,y:feet,z:pose.x+pose.y,size:plan.size,alpha:pose.alpha}));
  }
  return actors;
}
