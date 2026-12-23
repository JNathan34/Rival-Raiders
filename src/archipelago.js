// Chart coordinates, islands and layouts are stable across visits. Only
// discoveries, treasure claims, battle results and the player's outpost changes are saved.
const chartSectorWidth=560,chartSectorHeight=460;
const chartBasesPerReveal=2;
const chartRadius=4450,previousChartRadius=4850;
const chartBounds={left:-chartRadius,right:chartRadius,top:-chartRadius,bottom:chartRadius};
const chartOutline=Array.from({length:96},(_,i)=>{
  const angle=i/96*Math.PI*2;
  return [Math.cos(angle)*chartRadius,Math.sin(angle)*chartRadius];
});
const chartHomeSector={id:'home',col:0,row:0,x:0,y:0};
const archipelagoRegions=[
  ['north','Herring Reach',0,-1,1,300],['east','Sunspoke Shoals',1,0,1,450],
  ['west','Kelpwater Banks',-1,0,2,1100],['south','The Glass Tides',0,1,2,1450],
  ['northwest','Gannet Sound',-1,-1,3,2900],['southeast','Cinder Channel',1,1,3,3700],
  ['northeast','Lighthouse Passage',1,-1,4,6700],['southwest','Stormglass Keys',-1,1,4,8500],
  ['farwest','Western Shelf',-2,0,5,15000],['fareast','Outer Current',2,0,5,18500]
].map(([id,name,col,row,radar,gold])=>({id,name,col,row,radar,gold,x:col*chartSectorWidth,y:row*chartSectorHeight}));
const chartSectors=new Map([chartHomeSector,...archipelagoRegions].map(region=>[region.col+','+region.row,region]));
const chartNames=['Alder','Bramble','Cormorant','Dunlin','Eider','Flint','Gull','Heather','Juniper','Kittiwake','Mallow','Nettle','Orchid','Puffin','Reed','Sundew'];
const chartFeatures=['Sound','Passage','Reach','Banks','Strait','Channel','Shoals','Shelf',
  'Deep','Reef','Tides','Current','Basin','Ridge','Breakers'];
for(let row=-4;row<=4;row++)for(let col=-6;col<=6;col++){
  const key=col+','+row;
  if(chartSectors.has(key)||(col/6.3)**2+(row/4.5)**2>1.16)continue;
  const index=archipelagoRegions.length-10,distance=Math.abs(col)+Math.abs(row);
  const radar=Math.min(radarMaxLevel,distance+1),gold=900+distance*distance*390+index%5*200;
  const name=chartNames[index%chartNames.length]+' '+chartFeatures[Math.floor(index/chartNames.length)];
  const region={id:'waters-'+col+'-'+row,name,col,row,radar,gold,x:col*chartSectorWidth,y:row*chartSectorHeight};
  archipelagoRegions.push(region);chartSectors.set(key,region);
}
// Append outer waters so existing region indices, island IDs and loot seeds stay stable.
for(let row=-10;row<=10;row++)for(let col=-8;col<=8;col++){
  const key=col+','+row,x=col*chartSectorWidth,y=row*chartSectorHeight,distance=Math.hypot(x,y);
  if(chartSectors.has(key)||distance>previousChartRadius-325)continue;
  const index=archipelagoRegions.length,nameIndex=index-10;
  const name=chartNames[nameIndex%chartNames.length]+' '+chartFeatures[Math.floor(nameIndex/chartNames.length)];
  const region={id:'outer-'+col+'-'+row,name,col,row,x,y,
    outer:true,radar:Math.min(radarMaxLevel,Math.abs(col)+Math.abs(row)+1),
    retired:distance>chartRadius-325,
    gold:Math.round((16000+Math.max(0,distance-2000)*15+index%5*200)/100)*100};
  archipelagoRegions.push(region);chartSectors.set(key,region);
}
const chartActiveRegions=archipelagoRegions.filter(region=>!region.retired);
const chartActiveSectors=[chartHomeSector,...chartActiveRegions];

// Each position gets the part of the chart closer to it than to any other region.
// Clip in world space so adjacent fog openings share their borders exactly.
for(const region of archipelagoRegions){
  if(Math.abs(region.col)+Math.abs(region.row)<=1)continue;
  region.x+=(rand(region.col,region.row,661)-.5)*242;
  region.y+=(rand(region.col,region.row,662)-.5)*202;
}
for(const region of archipelagoRegions.filter(region=>region.retired)){
  // Carry existing discoveries and captured islands into the nearest remaining waters.
  let closest=Infinity;
  for(const kept of chartActiveRegions){
    const distance=Math.hypot(kept.x-region.x,kept.y-region.y);
    if(distance<closest){closest=distance;region.replacement=kept.id;}
  }
}
for(const region of chartActiveSectors){
  let polygon=chartOutline;
  for(const other of chartActiveSectors){
    if(other===region)continue;
    const dx=other.x-region.x,dy=other.y-region.y;
    const middleX=(other.x+region.x)/2,middleY=(other.y+region.y)/2;
    const side=([x,y])=>(x-middleX)*dx+(y-middleY)*dy;
    if(polygon.every(point=>side(point)<=0))continue;
    const clipped=[];
    for(const [i,point] of polygon.entries()){
      const next=polygon[(i+1)%polygon.length],a=side(point),b=side(next);
      if(a<=0)clipped.push(point);
      if((a<=0)!==(b<=0)){
        const t=a/(a-b);
        clipped.push([point[0]+(next[0]-point[0])*t,point[1]+(next[1]-point[1])*t]);
      }
    }
    polygon=clipped;
  }
  region.boundary=polygon;
}
function chartWarp(x,y,minimumStrength=0){
  const fade=Math.max(minimumStrength,Math.min(1,(chartRadius-Math.hypot(x,y))/400));
  return [x+fade*(49*Math.sin(y*.012+x*.004)+19*Math.sin(y*.049-x*.013)),
    y+fade*(46*Math.sin(x*.011-y*.006)+17*Math.cos(x*.045+y*.017))];
}
function chartPosition(region,x,y,padding){
  const dx=x-region.x,dy=y-region.y;
  let reach=1;
  for(const [i,[ax,ay]] of region.boundary.entries()){
    const [bx,by]=region.boundary[(i+1)%region.boundary.length],ex=bx-ax,ey=by-ay;
    const change=dx*ey-dy*ex;
    if(change<=0)continue;
    const space=(region.y-ay)*ex-(region.x-ax)*ey-padding*Math.hypot(ex,ey);
    reach=Math.min(reach,Math.max(0,space/change));
  }
  return chartWarp(region.x+dx*reach,region.y+dy*reach);
}
function chartRegionNeighbour(region,opened){
  if(region.retired)return;
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
    const neighbour=chartSectors.get((region.col+dx)+','+(region.row+dy));
    if(neighbour&&!neighbour.retired&&(neighbour===chartHomeSector||opened.has(neighbour.id)))return neighbour;
  }
}
const archipelagoSites=[
  {id:'home',name:'You',kind:'home',x:0,y:0,seed:1},
  {id:'copperwake',name:'Copperwake',kind:'ai',x:-204,y:-100,tier:1,seed:12},
  {id:'breaker',name:'Breaker Camp',kind:'ai',x:202,y:137,tier:2,seed:27},
  {id:'driftwood',name:'Driftwood Village',kind:'village',x:-167,y:171,rate:87,seed:15},
  {id:'timberhook',name:'Timberhook Sawmill',kind:'resource',region:'northwest',x:-535,y:-335,tier:5,resource:'wood',rate:180,seed:93},
  {id:'greycap',name:'Greycap Quarry',kind:'resource',region:'waters--3--2',x:-1560,y:-792,tier:2,resource:'stone',rate:275,seed:18},
  {id:'ironwatch',name:'Ironwatch Reach',kind:'resource',region:'waters-5-3',x:2900,y:1510,tier:12,resource:'iron',rate:420,seed:116}
];
const archipelagoBaseNames=[
  ['Finch Point','Saltburn Camp','Osprey Hold'],['Blue Kettle','Plover Rock','Bristle Bay'],
  ['Barnacle Keep','Brackish Point','Sable Camp'],['North Glass','Tern Station','Shipwright Key'],
  ['Split Beacon','Gale Watch','Sunken Flag'],['Cinder Post','Fuse Rock','Lantern Point'],
  ['Beacon House','Kingfisher Fort','Long Shoal'],['Pelican Hold','Brine Bastion','Stormglass Fort'],
  ['Westmark','Oyster Fort','Whaleback'],['Red Current','Eastwatch','Spindrift Fort']
];
for(const [index,region] of archipelagoRegions.entries()){
  const slots=[[0,-141,-45],[1,134,-65],[2,7,107]];
  for(const [slot,dx,dy] of region.outer?slots.slice(0,chartBasesPerReveal):slots){
    const wasOutpost=slot===1&&(region.outer?index%5===0:index%3!==0);
    const previousResource=region.radar>=2&&(index+slot)%2===0?'iron':'stone';
    const resource=region.radar>=outpostRadar.iron?'iron':region.radar>=outpostRadar.stone?'stone':region.radar>=outpostRadar.wood?'wood':null;
    const kind=wasOutpost&&resource?'resource':slot===2&&index%2===0?'village':'ai';
    const originalTier=Math.min(5,region.radar)*3+1+slot+(index%2);
    const radius=Math.hypot(region.col*chartSectorWidth,region.row*chartSectorHeight);
    const frontierTier=Math.round(6+37*(radius/previousChartRadius)**1.35)+slot+(index%2);
    const tier=region.outer||kind==='ai'&&index>=10?Math.max(originalTier,frontierTier):originalTier;
    const name=archipelagoBaseNames[index]?.[slot]||region.name+' '+(kind==='resource'?
      {iron:'Mine',stone:'Quarry',wood:'Sawmill'}[resource]:kind==='village'?'Village':['Camp','Hold','Fort'][slot]);
    const id=region.id+'-'+slot,split=!region.outer&&wasOutpost&&resource!==previousResource;
    const shared={region:region.id,x:region.x+dx+(index%3-1)*15,y:region.y+dy,tier,seed:31+index*3+slot,procedural:true,
      ...(region.retired?{mapRegion:region.replacement}:{})};
    if(split){
      // Preserve resources earned on the old map without offering the old sites to new players.
      archipelagoSites.push({...shared,id,name,kind:'resource',savedOutpostOnly:true,resource:previousResource,
        x:shared.x-50,y:shared.y+88,rate:previousResource==='stone'?210+tier*38:130+tier*29});
    }
    archipelagoSites.push({...shared,id:split?id+'-charted':id,name,legacyOnly:slot>=chartBasesPerReveal,kind,resource,
      rate:kind==='village'?75+tier*10:resource==='stone'?210+tier*38:130+tier*29});
  }
}
const chartRegions=new Map(archipelagoRegions.map(region=>[region.id,region]));
function chartIslandDimensions({kind,seed,radius,resource}){
  const [min,spread]=kind==='home'?[104,0]:kind==='resource'?[resource==='wood'?72:66,28]:kind==='ai'?[49,51]:[46,36];
  const rx=radius??(min+rand(seed,4,731)*spread);
  const ry=rx*(kind==='home'?.51:kind==='rocks'?.46:.36+rand(seed,5,731)*.38);
  return {rx,ry};
}
function chartSpreadPoint(sector,seed,attempt,padding){
  const angle=(rand(seed,attempt,725)+attempt*.382)*Math.PI*2;
  const length=.27+Math.sqrt(rand(seed,attempt,726))*.72;
  return chartPosition(sector,sector.x+Math.cos(angle)*chartSectorWidth*.39*length,
    sector.y+Math.sin(angle)*chartSectorHeight*.41*length,padding);
}
// A seeded search keeps successive regions from forming lines of identical pairs.
// Only nearby occupied positions matter, including uncharted sites along a shared coast.
const chartOccupied=[];
function chartClearance(x,y,rx,ry){
  let gap=Infinity;
  for(const placed of chartOccupied){
    const dx=x-placed.x,dy=y-placed.y;
    if(Math.abs(dx)>285||Math.abs(dy)>230)continue;
    const margin=Math.hypot(dx/(rx+placed.rx+25),dy/(ry+placed.ry+30));
    gap=Math.min(gap,margin);
  }
  return gap;
}
for(const site of [...archipelagoSites.filter(site=>!site.mapRegion),...archipelagoSites.filter(site=>site.mapRegion)]){
  const {rx,ry}=chartIslandDimensions(site),sector=chartRegions.get(site.mapRegion??site.region);
  if(sector){
    const padding=Math.max(54,rx*.78),seed=site.seed+(site.savedOutpostOnly?4083:0);
    let point=chartPosition(sector,site.x,site.y,padding),best=site.procedural?0:chartClearance(...point,rx,ry);
    for(let attempt=0;attempt<25&&best<1.11;attempt++){
      const candidate=chartSpreadPoint(sector,seed,attempt,padding);
      const gap=chartClearance(...candidate,rx,ry);
      if(gap>best){point=candidate;best=gap;}
    }
    [site.x,site.y]=point;
  }
  if(!site.savedOutpostOnly)chartOccupied.push({x:site.x,y:site.y,rx,ry});
}
const chartSites=new Map(archipelagoSites.map(site=>[site.id,site]));
const placedChartChests=[],chartChestSpacing=435;
function chartChestDistance(x,y){
  return placedChartChests.reduce((nearest,chest)=>Math.min(nearest,Math.hypot(x-chest.x,y-chest.y)),Infinity);
}
const chartRockFormations=[chartHomeSector,...archipelagoRegions].flatMap(sector=>{
  const home=sector===chartHomeSector;
  if(!home&&rand(sector.col,sector.row,892)>.34)return [];
  const seed=sector.outer?1800+(sector.col+8)*21+sector.row+10:1341+(sector.col+6)*13+sector.row+4;
  const gems=home||rand(seed,4,890)<.62?1+Math.floor(rand(seed,1,891)*3):0;
  const id='rocks-'+sector.id,region=home?undefined:sector.id;
  // Keep old chest IDs valid for saved claims without spawning new drops in retired waters.
  if(sector.retired)return [{id,region,seed,gems,retired:true}];
  const placement=gems?Math.floor(rand(seed,8,892)*3):0;
  if(placement===2){
    const hosts=archipelagoSites.filter(site=>site.region===region&&site.kind==='ai'&&!site.legacyOnly);
    const preferred=Math.floor(rand(seed,9,892)*hosts.length),side=rand(seed,10,892)<.5?-1:1;
    for(let i=0;i<hosts.length;i++){
      const host=hosts[(preferred+i)%hosts.length],{rx,ry}=chartIslandDimensions(host);
      for(const direction of [side,-side]){
        const x=host.x+direction*rx*.40,y=host.y+ry*.49;
        if(chartChestDistance(x,y)<chartChestSpacing)continue;
        const chest={id,kind:'shoreChest',region,seed,gems,x,y,radius:0};
        placedChartChests.push(chest);
        return [chest];
      }
    }
  }
  const radius=home?28:17+rand(seed,5,892)*20;
  const kind=placement?'driftChest':'rocks',space=kind==='rocks'?radius:15;
  let [x,y]=chartPosition(sector,sector.x+150,sector.y-112,30),best=0;
  for(let attempt=0;attempt<(gems?48:22)&&best<1;attempt++){
    const [tx,ty]=chartSpreadPoint(sector,seed,attempt,Math.max(25,space));
    const gap=Math.min(chartClearance(tx,ty,space,space*.62)/1.14,
      gems?chartChestDistance(tx,ty)/chartChestSpacing:Infinity);
    if(gap>best){x=tx;y=ty;best=gap;}
  }
  chartOccupied.push({x,y,rx:space,ry:space*.62});
  const rock={id,kind,region,seed,gems,x,y,radius};
  if(gems)placedChartChests.push(rock);
  return [rock];
});
const chartRocks=new Map(chartRockFormations.map(rock=>[rock.id,rock]));
const archipelagoPlotSize=12, outpostStorageHours=72;
const archipelagoDefenses=['tower','machinegun','mortar','cannon','flamethrower','rocketlauncher','emplauncher'];
const outpostHoldTime=96*3600000;
const campDay=24*3600000,protectedIslandCount=2;
const outpostProducers={wood:'lumber',stone:'quarry',iron:'ironmine'};

function campRaidRoll(seed,time,salt){
  let value=Math.floor(time/1000)^Math.imul(seed+1,salt);
  value=Math.imul(value^(value>>>16),0x7feb352d);
  value=Math.imul(value^(value>>>15),0x846ca68b);
  return ((value^(value>>>16))>>>0)/0x100000000;
}
function scheduleCampRaid(site,now){
  const days=3+campRaidRoll(site.seed,now,0x5bd1e995)*3;
  return now+Math.floor(days*campDay);
}
function campGoldRate(site){return Math.min(180,30+(site.tier||1)*12);}

function archipelagoDefenseStrength(site){
  if(site.tier>24&&(site.kind==='ai'||site.kind==='resource')){
    const rank=site.tier-24;
    return {defenseHealth:1+rank*.035,defenseDamage:1+rank*.025};
  }
  if(site.kind!=='ai'||site.tier>=11)return {};
  const ramp=(11-site.tier)/10;
  return {defenseHealth:1-.25*ramp,defenseDamage:1-.22*ramp};
}

function archipelagoEncounter(site,hq=headquartersProgress(),level=playerLevel()){
  if(!site||!['ai','resource'].includes(site.kind))return site;
  const camp=state.archipelago.camps[site.id];
  if(camp?.owned)return {...site,tier:camp.tier??site.tier};
  const outpost=state.archipelago.outposts[site.id];
  if(site.kind==='resource'&&outpost)return {...site,tier:outpost.tier??site.tier,adaptive:outpost.adaptive};
  const experience=Math.min(4,Math.floor((hq-1)/3),Math.floor((level-1)/9));
  const variation=site.id==='copperwake'?0:site.id==='breaker'?1:site.seed%5;
  const tier=Math.min(44,1+Math.floor((hq-1)*1.42)+experience+variation+(site.kind==='resource'?1:0));
  return {...site,tier,adaptive:true};
}

function archipelagoCommandLevel(tier){return headquartersTier(Math.ceil(tier*.84));}
function archipelagoLayout(site){
  const tier=site.tier||1,mirror=site.seed%2===0,pattern=site.seed%3;
  const fort=site.kind==='ai'&&tier>=3;
  // Give the first Radar sectors time to introduce each new defense.
  const defenseTier=fort&&tier<=9?tier-1:tier;
  const command=fort?[[2,1],[7,2],[4,3]][Math.floor(site.seed/3)%3]:[pattern===1?6:4,2];
  const pieces=[['hq',...command,archipelagoCommandLevel(tier)]];
  if(site.kind==='resource'){
    const producer=outpostProducers[site.resource],level=Math.max(1,Math.ceil(tier*.48));
    pieces.push([producer,2,5,site.adaptive?Math.min(level,buildingLevelCap(producer)):level]);
  }
  const positions=[
    [[7,6],[4,8],[7,9],[9,7],[2,9],[9,4],[3,1],[9,9],[8,1]],
    [[5,6],[8,7],[3,8],[9,9],[4,4],[6,9],[2,2],[9,5],[8,1]],
    [[4,6],[8,6],[6,8],[4,9],[8,9],[2,8],[9,4],[9,8],[2,2]]
  ][pattern];
  if(fort)positions.push([1,6],[8,4],[3,3],[6,1],[2,7]);
  if(fort&&tier>=25)positions.push([1,4],[2,4],[6,5],[3,7],[4,1],[5,4],[10,6],[1,9]);
  const fits=(type,x,y)=>{
    const size=types[type].size;
    return x+size<=11&&y+size<=11&&!pieces.some(([key,px,py])=>x<px+types[key].size&&x+size>px&&y<py+types[key].size&&y+size>py);
  };
  const count=Math.min(fort&&tier>=25?Math.min(14,10+Math.floor((tier-25)/4)):9,
    2+Math.floor(defenseTier*.48)+(site.kind==='resource'?2:0));
  const targetCount=pieces.length+count;
  for(let i=0;i<(fort?positions.length:count)&&pieces.length<targetCount;i++){
    const list=archipelagoDefenses.slice(0,Math.min(archipelagoDefenses.length,2+Math.floor(defenseTier/3)));
    const type=list[(i+site.seed)%list.length],[x,y]=positions[i];
    if(!fits(type,x,y))continue;
    pieces.push([type,x,y,Math.min(buildingLevelCap(type),1+Math.floor((defenseTier+i%3)*.45))]);
  }
  if(fort&&defenseTier>=5){
    const screens=[[[2,8],[3,8],[3,9]],[[7,8],[8,8],[8,9]],[[5,7],[5,8],[6,8]]][pattern];
    for(const [x,y] of screens)if(fits('wall',x,y))pieces.push(['wall',x,y,Math.min(buildingLevelCap('wall'),1+Math.floor(defenseTier/4))]);
  }
  if(fort&&defenseTier>=8){
    const mine=defenseTier>=13?'antitankmine':'landmine',x=pattern===0?3:pattern===1?7:9;
    if(fits(mine,x,10))pieces.push([mine,x,10,1]);
  }
  return pieces.map(([type,x,y,l],i)=>({id:'island-'+i,type,x:mirror?archipelagoPlotSize-x-types[type].size:x,y,l}));
}

function outpostPlacement(layout,building,x,y){
  const size=types[building.type].size;
  return Number.isInteger(x)&&Number.isInteger(y)&&x>=1&&y>=1&&x+size<=11&&y+size<=11&&
    layout.every(b=>b.id===building.id||x+size<=b.x||b.x+types[b.type].size<=x||y+size<=b.y||b.y+types[b.type].size<=y);
}

function validHomeRaidId(id){return typeof id==='string'&&/^[a-z\d_-]{1,96}$/i.test(id);}
function archipelagoSiteCharted(site,chart=state.archipelago){
  return !site.region||chart.opened.includes(site.region)&&(!site.legacyOnly||chart.legacyOpened.includes(site.region));
}
function chartChestAvailable(rock){
  return !!rock?.gems&&!rock.retired&&archipelagoSiteCharted(rock)&&!state.archipelago.treasureClaimed.includes(rock.id);
}
function claimChartChest(id){
  const rock=chartRocks.get(id);
  if(!chartChestAvailable(rock))return 0;
  const previous=state.res.gems,gems=rock.gems*earnedResourceFactor();
  if(previous+gems>1e12)return 0;
  state.res.gems+=gems;
  state.archipelago.treasureClaimed.push(id);
  const activity=state.activityLog;
  recordActivity({id:'chest-'+id,kind:'chest',subject:'Treasure chest',outcome:'claimed',gems},false);
  if(save())return gems;
  state.activityLog=activity;
  state.archipelago.treasureClaimed.pop();
  state.res.gems=previous;
  return 0;
}
function normalizeArchipelago(raw,buildings,now,progressionRevision=BUILDING_PROGRESSION_REVISION,creative=false){
  const savedOpened=new Set(Array.isArray(raw?.opened)?raw.opened:[]);
  const known=archipelagoRegions.filter(region=>savedOpened.has(region.id));
  for(const region of known)if(region.replacement)savedOpened.add(region.replacement);
  // Creative starts charted without discovery purchases, ownership, or rewards.
  if(creative)for(const region of chartActiveRegions)savedOpened.add(region.id);
  const opened=archipelagoRegions.filter(region=>savedOpened.has(region.id)).map(region=>region.id);
  // Older saves already charted a third site in these regions.
  const legacyOpened=known.map(region=>region.id).filter(id=>!Array.isArray(raw?.legacyOpened)||raw.legacyOpened.includes(id));
  const chart={opened,legacyOpened};
  const claimed=new Set(Array.isArray(raw?.treasureClaimed)?raw.treasureClaimed:[]);
  const treasureClaimed=chartRockFormations.filter(rock=>rock.gems&&claimed.has(rock.id)&&archipelagoSiteCharted(rock,chart)).map(rock=>rock.id);
  const defeated=archipelagoSites.filter(site=>site.kind==='ai'&&archipelagoSiteCharted(site,chart)&&Array.isArray(raw?.defeated)&&raw.defeated.includes(site.id)).map(site=>site.id);
  const time=(value,fallback)=>Number.isFinite(value)&&value>0?Math.min(now,value):fallback;
  const goldStore=(record,rate)=>({
    stock:Number.isSafeInteger(record?.stock)?Math.max(0,Math.min(rate*outpostStorageHours,record.stock)):0,
    lastProducedAt:time(record?.lastProducedAt,now)
  });
  const villages={};
  for(const site of archipelagoSites){
    if(site.kind!=='village'||site.mapRegion||!archipelagoSiteCharted(site,chart))continue;
    villages[site.id]=goldStore(raw?.villages?.[site.id],site.rate);
  }
  const camps={};
  for(const id of defeated){
    const site=chartSites.get(id),record=raw?.camps?.[id];
    const owned=record?.owned!==false;
    // Older camps actually produced at their chart level. Keep their rate and
    // stored gold. New liberations use the level the player fought.
    const tier=Number.isInteger(record?.tier)&&record.tier>=1&&record.tier<=44?record.tier:site.tier;
    const nextRaidAt=record?.nextRaidAt;
    camps[id]={owned,tier,...goldStore(record,campGoldRate({tier})),
      nextRaidAt:!owned?0:Number.isFinite(nextRaidAt)&&nextRaidAt>0?Math.min(now+6*campDay,nextRaidAt):scheduleCampRaid(site,now),
      lastRaidAt:time(record?.lastRaidAt,0)};
  }
  const outposts={};
  for(const site of archipelagoSites){
    const record=raw?.outposts?.[site.id];
    if(site.kind!=='resource'||!record)continue;
    const tier=Number.isInteger(record.tier)&&record.tier>=1&&record.tier<=44?record.tier:site.tier;
    const adaptive=record.adaptive===true;
    const layout=archipelagoLayout({...site,tier,adaptive}),restored=[];
    for(const original of layout){
      const saved=Array.isArray(record.layout)?record.layout.find(b=>b?.id===original.id):undefined;
      const savedLevel=original.type==='hq'&&Number.isInteger(saved?.l)
        ?savedHeadquartersLevel(saved.l,progressionRevision):saved?.l;
      restored.push({...original,x:saved?.x??original.x,y:saved?.y??original.y,
        l:Number.isInteger(savedLevel)?Math.max(original.l,Math.min(buildingLevelCap(original.type),savedLevel)):original.l});
    }
    const pausedAt=Number.isFinite(record.pausedAt)&&record.pausedAt>0?Math.min(now,record.pausedAt):null;
    const growthDeadline=(pausedAt??now)+campDay;
    const validLayout=restored.every(b=>outpostPlacement(restored,b,b.x,b.y));
    outposts[site.id]={
      owned:record.owned===true,chooseUpgrade:record.owned===true&&record.chooseUpgrade===true&&restored.some(canImproveDefense),
      nextGrowthAt:Number.isFinite(record.nextGrowthAt)&&record.nextGrowthAt>0?
        Math.min(record.nextGrowthAt,growthDeadline):growthDeadline,
      tier,...(adaptive?{adaptive}:{}),layout:validLayout?restored:restored.map((b,i)=>({...layout[i],l:b.l})),
      stock:Number.isFinite(record.stock)?Math.max(0,Math.min(1e7,Math.floor(record.stock))):0,
      lastProducedAt:Number.isFinite(record.lastProducedAt)?Math.max(0,Math.min(now,record.lastProducedAt)):now,
      recaptureAt:record.owned===true?(Number.isFinite(record.recaptureAt)&&record.recaptureAt>0?
        Math.min(now+180*24*3600000,record.recaptureAt):now+outpostHoldTime):0,
      reclaimed:record.reclaimed===true,
      ...(pausedAt?{pausedAt}:{})
    };
  }
  const built=type=>buildings.some(b=>b.type===type&&!b.stored&&(!b.buildEndsAt||b.upgradeTo));
  const progress=buildings.find(b=>b.type==='hq')?.l??1;
  const homeRaids=Array.isArray(raw?.homeRaids)?[...new Set(raw.homeRaids.filter(validHomeRaidId))]:[];
  // Older saves get a full day before the first takeover, even with expired per-site timers.
  const nextTakeoverAt=Number.isSafeInteger(raw?.nextTakeoverAt)&&raw.nextTakeoverAt>0?
    Math.min(now+campDay,raw.nextTakeoverAt):0;
  const battleCargo=Object.fromEntries(['gold','wood','stone','iron','wheat'].flatMap(key=>{
    const n=raw?.battleCargo?.[key];
    return Number.isSafeInteger(n)&&n>0?[[key,n]]:[];
  }));
  return {...chart,treasureClaimed,defeated,camps,villages,outposts,nextTakeoverAt,homeRaids,
    battleCargo,raidExperience:true,materials:{stone:headquartersAllowsResource('stone',progress),
    iron:headquartersAllowsResource('iron',progress),wheat:headquartersAllowsResource('wheat',progress)&&(raw?.materials?.wheat===true||built('farm'))}};
}

function firstArchipelagoVictoryXp(site){return 80+20*site.tier;}
function legacyArchipelagoExperience(chart){
  const captured=Object.keys(chart.outposts).filter(id=>chart.outposts[id].owned||chart.outposts[id].reclaimed);
  return [...chart.defeated,...captured].reduce((xp,id)=>xp+firstArchipelagoVictoryXp(chartSites.get(id)),0);
}

function advanceIslandStock(record,rate,now){
  const limit=rate*outpostStorageHours;
  const since=Math.max(record.lastProducedAt,now-outpostStorageHours*3600000);
  const {earned,next}=resourceProductionCredit(since,now,rate,limit-record.stock);
  if(earned<=0)return false;
  record.stock+=earned;
  record.lastProducedAt=next;
  return true;
}
function canImproveDefense(b){
  return archipelagoDefenses.includes(b.type)&&b.l<buildingLevelCap(b.type);
}
function outpostGrowthLimit(outpost,b){
  const defenses=outpost.layout.filter(plot=>archipelagoDefenses.includes(plot.type));
  const strength=defenses.reduce((sum,plot)=>sum+plot.l,0)/Math.max(1,defenses.length);
  const base=b.type==='hq'?archipelagoCommandLevel(outpost.tier):Math.ceil(outpost.tier*.48);
  return Math.min(buildingLevelCap(b.type),base+1+Math.floor(strength/3));
}
function advanceOutpost(site,outpost,now){
  if(!outpost.owned)return false;
  outpost.nextGrowthAt??=now+campDay;
  let changed=false;
  // Settle each production interval at the rate in effect before its upgrade.
  while(outpost.nextGrowthAt<=now){
    const at=outpost.nextGrowthAt;
    const growing=outpost.layout.filter(b=>(b.type==='hq'||b.type===outpostProducers[site.resource])&&
      b.l<outpostGrowthLimit(outpost,b));
    changed=true;
    if(!growing.length){
      outpost.nextGrowthAt+=(1+Math.floor((now-at)/campDay))*campDay;
      break;
    }
    advanceIslandStock(outpost,archipelagoOutput(site,outpost),at);
    for(const b of growing)b.l++;
    outpost.lastProducedAt=at;
    outpost.nextGrowthAt+=campDay;
  }
  return advanceIslandStock(outpost,archipelagoOutput(site,outpost),now)||changed;
}
function rivalTargets(){
  const {camps,outposts}=state.archipelago;
  const targets=[];
  for(const [kind,records] of [['camp',camps],['outpost',outposts]]){
    for(const [id,record] of Object.entries(records)){
      if(!record.owned)continue;
      const site=chartSites.get(id);
      if(archipelagoSiteVisible(site))targets.push({site,kind,record});
    }
  }
  return targets;
}
function takeoverDeadline(count,now){
  if(sandboxResources||count<=protectedIslandCount)return 0;
  return state.archipelago.nextTakeoverAt||now+campDay;
}
function snapshotIslandLoss(site,record,kind){
  const tier=record.tier??site.tier;
  const layout=kind==='outpost'?record.layout:archipelagoLayout({...site,tier});
  return {tier,seed:site.seed,layout:layout.map(({type,x,y,l,r})=>[type,x,y,l,r===1?1:0])};
}
function islandLossSnapshot(entry){
  if(entry?.outcome!=='lost'||!['camp','outpost'].includes(entry.kind))return null;
  if(entry.reconstruction)return entry.reconstruction;
  const site=chartSites.get(entry.siteId);
  const retained=entry.kind==='camp'&&state.archipelago.camps[entry.siteId];
  // Old saves only retained the most recent raid and the camp's tier. If
  // those still match, show an approximation using the current layout template.
  return site&&retained&&!retained.owned&&retained.lastRaidAt===entry.at?
    normalizeIslandLossSnapshot(snapshotIslandLoss(site,retained,'camp')):null;
}
function reconstructIslandLoss(entry){
  const snapshot=islandLossSnapshot(entry);
  if(!snapshot)return null;
  const mapSite=chartSites.get(entry.siteId);
  if(!mapSite)return null;
  const site={...mapSite,name:entry.subject,seed:snapshot.seed,tier:snapshot.tier};
  const layout=snapshot.layout.map(([type,x,y,l,r])=>({type,x,y,l,r}));
  const lane=site.seed%3;
  const squads=[{type:'infantry',count:12},{type:'gunner',count:4},{type:'rocketeer',count:6}]
    .map((s,i)=>({...s,berth:i+1,craftLevel:6}));
  const orders=squads.map((s,i)=>({kind:'deploy',tick:i*4,berth:s.berth,lane:(lane+i)%3}));
  // No battle ran when the timer fired. Use a reproducible illustrative
  // landing force that actually takes the snapshot, not a fake event log.
  for(const strength of [1,1.7,3,6,12]){
    const mission=createRaidMission(layout,squads,{charted:true,straightBeach:true,tier:site.tier,
      seed:site.seed,resource:site.kind==='resource',...archipelagoDefenseStrength(site),
      troopHealth:strength,troopDamage:strength});
    if(replayRaidOrders(mission,orders)?.won)return {site,mission,orders};
  }
  return null;
}
function advanceRivalRaids(targets,now){
  const chart=state.archipelago,previous=chart.nextTakeoverAt;
  let at=takeoverDeadline(targets.length,now);
  // Individual timers rank targets, but only the shared clock can take an island.
  // Resolve missed days in order, stopping production at the actual loss time.
  const priority=t=>t.kind==='camp'?t.record.nextRaidAt:t.record.recaptureAt;
  while(at&&at<=now){
    targets.sort((a,b)=>priority(a)-priority(b)||a.site.id.localeCompare(b.site.id));
    const first=targets[0];
    let index=0;
    if(first.kind==='camp'){
      const {site,record}=first;
      const pressure=campRaidRoll(site.seed,at,0x27d4eb2d);
      const strength=campRaidRoll(site.seed,at,0x165667b1);
      if(pressure*.65+strength*.35<.45+Math.min(10,record.tier||1)*.012){
        record.lastRaidAt=at;
        record.nextRaidAt=scheduleCampRaid(site,at);
        recordActivity({id:'camp-'+site.id+'-'+at,at,kind:'camp',siteId:site.id,subject:site.name,outcome:'defended'},false);
        index=1; // The repelled crew takes another island instead.
      }
    }
    const [{site,kind,record}]=targets.splice(index,1);
    if(kind==='camp')advanceIslandStock(record,campGoldRate(record),at);
    else advanceOutpost(site,record,at);
    const reconstruction=snapshotIslandLoss(site,record,kind);
    if(kind==='camp')Object.assign(record,{owned:false,lastRaidAt:at,nextRaidAt:0});
    else Object.assign(record,{owned:false,chooseUpgrade:false,recaptureAt:0,reclaimed:true});
    recordActivity({id:kind+'-'+site.id+'-'+at,at,kind,siteId:site.id,subject:site.name,outcome:'lost',reconstruction},false);
    at=targets.length>protectedIslandCount?at+campDay:0;
  }
  chart.nextTakeoverAt=at;
  return previous!==at;
}
function updateArchipelagoProduction(now){
  const {materials,outposts,villages}=state.archipelago;
  const complete=type=>state.buildings.some(b=>b.type===type&&!b.stored&&(!b.buildEndsAt||b.upgradeTo));
  let changed=false;
  const unlocks={stone:resourceUnlocked('stone'),iron:resourceUnlocked('iron'),wheat:resourceUnlocked('wheat')&&complete('farm')};
  for(const [key,available] of Object.entries(unlocks)){
    if(materials[key]!==available){materials[key]=available;changed=true;}
  }
  for(const [id,village] of Object.entries(villages)){
    if(advanceIslandStock(village,chartSites.get(id).rate,now))changed=true;
  }
  for(const [id,outpost] of Object.entries(outposts)){
    const site=chartSites.get(id);
    if(outpost.owned&&!archipelagoSiteVisible(site)){
      if(!outpost.pausedAt){
        outpost.pausedAt=now;
        if(outpost.recaptureAt<=now)outpost.recaptureAt=now+outpostHoldTime;
        changed=true;
      }
      continue;
    }
    if(outpost.pausedAt){
      if(outpost.owned&&outpost.recaptureAt>0)outpost.recaptureAt+=now-outpost.pausedAt;
      outpost.nextGrowthAt=(outpost.nextGrowthAt??outpost.pausedAt+campDay)+now-outpost.pausedAt;
      outpost.lastProducedAt=now;
      delete outpost.pausedAt;
      changed=true;
    }
  }
  const targets=rivalTargets();
  if(advanceRivalRaids(targets,now))changed=true;
  for(const {site,kind,record} of targets){
    if(kind==='camp'?advanceIslandStock(record,campGoldRate(record),now):advanceOutpost(site,record,now))changed=true;
  }
  return changed;
}

function archipelagoOutput(site,outpost){
  const layout=outpost?.layout||archipelagoLayout(site);
  const l=layout.find(b=>b.type===outpostProducers[site.resource])?.l||1;
  return Math.round(site.rate*(1+(l-1)*.18));
}
function archipelagoRadarLevel(){
  return sandboxResources?buildingLevelCap('radar'):Math.min(headquartersProgress(),
    state.buildings.find(b=>b.type==='radar'&&!b.stored&&(!b.buildEndsAt||b.upgradeTo))?.l||0);
}
function archipelagoRegionInfo(id){
  const region=chartRegions.get(id);
  if(!region||region.retired)return null;
  const opened=state.archipelago.opened.includes(id);
  const reason=opened?'Already charted':archipelagoRadarLevel()<region.radar?'Radar level '+region.radar+' required':
    !chartRegionNeighbour(region,new Set(state.archipelago.opened))?'Chart a neighbouring region first':!afford({gold:region.gold})?'Not enough gold':'';
  return {...region,opened,reason};
}
function revealArchipelagoRegion(id){
  const region=archipelagoRegionInfo(id);
  if(!region||region.reason)return false;
  const balance=state.res.gold;
  spend({gold:region.gold});
  state.archipelago.opened.push(id);
  const activity=state.activityLog;
  recordActivity({id:'region-'+id,kind:'region',subject:region.name,outcome:'charted'},false);
  if(save())return true;
  state.activityLog=activity;
  state.archipelago.opened.pop();
  state.res.gold=balance;
  return false;
}
function archipelagoSiteVisible(site){
  if(!site||!archipelagoSiteCharted(site))return false;
  if(site.mapRegion&&!state.archipelago.camps[site.slotId??site.id]&&!state.archipelago.outposts[site.id])return false;
  return site.kind!=='resource'||resourceUnlocked(site.resource)&&archipelagoRadarLevel()>=outpostRadar[site.resource]&&
    (!site.savedOutpostOnly||Object.hasOwn(state.archipelago.outposts,site.id));
}
function archipelagoAttackCost(site){
  return site.kind==='resource'?80+site.tier*145:npcRaidGoldCost(site.tier);
}
function archipelagoReward(site,now=Date.now()){
  const tier=site.tier||1;
  if(site.kind==='resource'){
    // The capture pays about three hours of the island's base production up front.
    // Gold refunds the launch fee with only a small bonus; ongoing production is separate.
    const gold=archipelagoAttackCost(site)+tier*15;
    const material=Math.round(site.rate*3/10)*10;
    return earnedResources({[site.resource]:material,gold},now);
  }
  const loot=site.kind==='ai'?statueMultiplier('raidLoot'):1;
  const roll=1+(site.seed%5)*.04;
  const {gold,wood,stone,iron}=npcRaidMaterialRewards(tier,loot,roll);
  const reward={gold,wood};
  if(resourceUnlocked('stone'))reward.stone=stone;
  if(resourceUnlocked('iron')&&tier>=3)reward.iron=iron;
  if(state.archipelago.materials.wheat&&tier>=3&&site.seed%2===0)reward.wheat=Math.round((35+tier*tier*12)*loot*roll/10)*10;
  return earnedResources(reward,now);
}

function activeVault(){return state.buildings.find(b=>b.type==='bunker'&&!b.stored&&(!b.buildEndsAt||b.upgradeTo));}
function homeRaidExposure(resource,vault=activeVault()){
  const protection=vault?vaultTier(vault.l):null;
  const reserve=resource==='gold'?protection?.gold:protection?.materials;
  const fullReserve=Math.min(state.res[resource],reserve??0);
  const coverage=protection?.protection??0;
  const exposedPercent=100-coverage;
  let outside=state.res[resource]-fullReserve;
  const walletLoss=Math.floor(outside*exposedPercent/100);
  let atRisk=walletLoss;
  const producers=[];
  for(const building of state.buildings){
    if(building.stored||types[building.type].yield!==resource||!building.storedYield||!producerUnlocked(building.type))continue;
    outside+=building.storedYield;
    const totalLoss=Math.floor(outside*exposedPercent/100);
    if(totalLoss>atRisk)producers.push({building,loss:totalLoss-atRisk});
    atRisk=totalLoss;
  }
  return {fullReserve,coverage,protected:fullReserve+outside-atRisk,atRisk,walletLoss,producers};
}

// Called by combat once per incoming raid. Only a destroyed Headquarters exposes resources to loss.
function resolveHomeRaid(id,headquartersDestroyed){
  const {homeRaids}=state.archipelago;
  if(!validHomeRaidId(id)||typeof headquartersDestroyed!=='boolean'||homeRaids.includes(id))return false;
  const plans=[];
  if(headquartersDestroyed&&!sandboxResources){
    advanceSimulation();
    const vault=activeVault();
    for(const resource of raidableResources)if(resourceUnlocked(resource))plans.push({resource,...homeRaidExposure(resource,vault)});
  }
  const apply=direction=>{
    for(const {resource,walletLoss,producers} of plans){
      state.res[resource]+=direction*walletLoss;
      for(const {building,loss} of producers)building.storedYield+=direction*loss;
    }
  };
  apply(-1);
  homeRaids.push(id);
  if(!save()){
    apply(1);
    homeRaids.pop();
    return false;
  }
  if(editSession)for(const {producers} of plans)for(const {building} of producers){
    const draft=getBuilding(building.id);
    if(draft)draft.storedYield=building.storedYield;
  }
  UI.updateHUD();UI.refreshSelection();
  return {headquartersDestroyed,lost:Object.fromEntries(plans.filter(plan=>plan.atRisk>0).map(({resource,atRisk})=>[resource,atRisk]))};
}

function medalChestChoices(rank,now=Date.now(),ignoreCapacity=false){
  const caps=resourceCaps(),amounts={gold:900,wood:450,stone:240,iron:125,wheat:200};
  // Spread the original reward curve over the longer ladder.
  const rewardLevel=rank<=2?rank:2+(rank-2)/4;
  const factor=earnedResourceFactor(now);
  const choices=Object.keys(amounts).filter(resourceUnlocked).map(key=>{
    const baseAmount=Math.round(amounts[key]*(rewardLevel+1)**1.5/5)*5*factor;
    const amount=ignoreCapacity?baseAmount:Math.min(caps[key],baseAmount);
    return {key,amount,full:state.res[key]+amount>caps[key]};
  });
  choices.push({key:'gems',amount:(2+Math.floor(rewardLevel))*factor});
  return choices;
}
function rankRewardChoices(rank,now=Date.now()){return medalChestChoices(rank,now,true);}
// Keep permanent rank rewards separate from the daily crate counter.
function normalizeClaimedRanks(raw){
  return Array.isArray(raw)?[...new Set(raw.filter(i=>Number.isInteger(i)&&i>=0&&i<medalRanks.length))].sort((a,b)=>a-b):[];
}
function rankRewardReady(index){
  return !sandboxResources&&Number.isInteger(index)&&index>=0&&index<=medalRank(state.medals.total)&&!state.claimedRanks?.includes(index);
}
function claimRankReward(index,now=Date.now()){
  if(!rankRewardReady(index))return null;
  const choices=rankRewardChoices(index,now);
  const reward=Object.fromEntries(choices.map(({key,amount})=>[key,amount]));
  // Rank rewards may overflow storage; keep only the cloud save numeric bound.
  if(Object.entries(reward).some(([key,amount])=>state.res[key]+amount>1e12))return null;
  const before=state.claimedRanks,balance={...state.res};
  state.claimedRanks=normalizeClaimedRanks([...(before||[]),index]);
  for(const [key,amount] of Object.entries(reward))state.res[key]+=amount;
  if(save())return {reward};
  state.claimedRanks=before;Object.assign(state.res,balance);
  return null;
}
const medalChestLondonDate=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',year:'numeric',month:'numeric',day:'numeric'});
const medalChestLondonHour=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'numeric',hourCycle:'h23'});
function nextMedalChestMidnight(now){
  const date=Object.fromEntries(medalChestLondonDate.formatToParts(now).map(({type,value})=>[type,value]));
  const utc=Date.UTC(+date.year,+date.month-1,+date.day+1);
  // At UTC midnight London is either at midnight or 01:00; the local midnight was before the morning DST transition.
  return utc-Number(medalChestLondonHour.format(utc))*3600000;
}
function medalChestInfo(now=Date.now()){
  const record=state.medals,rank=medalRank(record.total);
  const today=record.resetAt>now?record.today:0;
  const ready=today<dailyCrateLimit&&record.progress===medalsPerChest;
  return {rank,today,ready};
}
function claimMedalChest(key,expectedClaim,now=Date.now()){
  const {ready,rank,today}=medalChestInfo(now),before=state.medals;
  const choice=medalChestChoices(rank,now).find(c=>c.key===key);
  if(!ready||!choice||choice.full||before.claims!==expectedClaim||sandboxResources)return false;
  const balance=state.res[key];
  state.res[key]+=choice.amount;
  state.medals={...before,progress:0,claims:before.claims+1,today:today+1,
    resetAt:today?before.resetAt:nextMedalChestMidnight(now)};
  if(save())return choice.amount;
  state.res[key]=balance;state.medals=before;
  return false;
}
function resolveArchipelagoBattle(id,playerWon,now=Date.now(),creative=false,encounter=null,earned=null){
  const site=chartSites.get(id);
  if(!archipelagoSiteVisible(site)||!['resource','ai'].includes(site.kind)||typeof playerWon!=='boolean')return false;
  const {outposts,defeated,camps}=state.archipelago,previous=outposts[id],camp=camps[id];
  if(site.kind==='ai'&&(!playerWon||camp?.owned))return false;
  if(site.kind==='resource'&&!!previous?.owned===playerWon)return false;
  if(!playerWon&&(creative||sandboxResources||rivalTargets().length<=protectedIslandCount))return false;
  const oldResources={...state.res},oldStones=deepCopy(state.elemental.stones);
  const previousCargo=state.archipelago.battleCargo;
  const firstVictory=site.kind==='ai'&&!defeated.includes(id);
  const previousXp=state.playerXp,previousMedals=state.medals;
  const battleSite=encounter??site,receipt={};
  if(playerWon){
    const firstCapture=site.kind==='resource'&&!previous?.owned&&!previous?.reclaimed;
    receipt.xp=creditPlayerExperience(state,firstVictory||firstCapture?firstArchipelagoVictoryXp(battleSite):25);
    receipt.loot=archipelagoReward(battleSite,now);
    const credited=addResources(receipt.loot);
    const overflow=Object.fromEntries(Object.entries(receipt.loot)
      .map(([key,amount])=>[key,amount-(credited[key]||0)]).filter(([,amount])=>amount>0));
    if(Object.keys(overflow).length){
      receipt.cargo=overflow;
      const cargo={...previousCargo};
      for(const [key,amount] of Object.entries(overflow))cargo[key]=(cargo[key]||0)+amount;
      state.archipelago.battleCargo=cargo;
    }
    if(!creative&&!sandboxResources)receipt.medals=victoryMedals(state,battleSite.tier,now);
  }
  if(site.kind==='ai'){
    if(firstVictory)defeated.push(id);
    const tier=Math.max(camp?.tier??1,battleSite.tier);
    camps[id]={owned:true,tier,stock:camp?.stock||0,lastProducedAt:now,nextRaidAt:scheduleCampRaid(site,now),lastRaidAt:0};
    const stone=raidPowerStones(battleSite);
    if(stone)receipt.stone=stone;
  }else{
    const layout=previous?deepCopy(previous.layout):archipelagoLayout(battleSite);
    const stock={...previous,layout};
    if(stock.owned)advanceOutpost(site,stock,now);
    const adaptive=previous?previous.adaptive:battleSite.adaptive;
    outposts[id]={owned:playerWon,tier:previous?.tier??battleSite.tier,...(adaptive?{adaptive}:{}),layout,stock:stock.stock||0,lastProducedAt:now,
      recaptureAt:playerWon?now+outpostHoldTime:0,reclaimed:!playerWon,
      nextGrowthAt:now+campDay,chooseUpgrade:playerWon&&layout.some(canImproveDefense)};
  }
  const previousDeadline=state.archipelago.nextTakeoverAt;
  state.archipelago.nextTakeoverAt=takeoverDeadline(rivalTargets().length,now);
  if(save()){
    if(earned)Object.assign(earned,receipt);
    return true;
  }
  state.archipelago.nextTakeoverAt=previousDeadline;
  if(previousCargo)state.archipelago.battleCargo=previousCargo;
  else delete state.archipelago.battleCargo;
  state.res=oldResources;
  state.elemental.stones=oldStones;
  state.playerXp=previousXp;
  state.medals=previousMedals;
  if(site.kind==='ai'){
    if(firstVictory)defeated.pop();
    if(camp)camps[id]=camp;else delete camps[id];
  }
  else if(previous)outposts[id]=previous;
  else delete outposts[id];
  return false;
}
function upgradeOutpostBuilding(id,buildingId,expectedCapture){
  const site=chartSites.get(id);
  if(!archipelagoSiteVisible(site))return false;
  const now=Date.now();
  updateArchipelagoProduction(now);
  const outpost=state.archipelago.outposts[id],building=outpost?.layout.find(b=>b.id===buildingId);
  if(!outpost?.owned||!outpost.chooseUpgrade||expectedCapture&&expectedCapture!==outpost||!building||!canImproveDefense(building))return false;
  building.l++;
  outpost.recaptureAt+=campDay;
  outpost.chooseUpgrade=false;
  if(save())return true;
  building.l--;
  outpost.recaptureAt-=campDay;
  outpost.chooseUpgrade=true;
  return false;
}
// The boat and map draw from exactly the same stores. Never copy a balance
// into a second save field, even when the player collects only part of it.
function islandCargo(onlySite=null){
  const sources=[],totals={};
  function load(id,record,kind){
    if(!record?.stock||kind!=='village'&&!record.owned)return;
    const site=chartSites.get(id);
    if(site?.kind!==kind||!archipelagoSiteVisible(site))return;
    const resource=kind==='resource'?site.resource:'gold';
    const rate=kind==='ai'?campGoldRate(record):kind==='village'?site.rate:archipelagoOutput(site,record);
    const capacity=rate*outpostStorageHours;
    sources.push({record,resource,capacity});
    totals[resource]=(totals[resource]||0)+record.stock;
  }
  const {camps,villages,outposts}=state.archipelago;
  for(const [records,kind] of [[camps,'ai'],[villages,'village'],[outposts,'resource']]){
    if(onlySite){if(kind===onlySite.kind)load(onlySite.id,records[onlySite.id],kind);}
    else for(const [id,record] of Object.entries(records))load(id,record,kind);
  }
  const battle=onlySite?{}:state.archipelago.battleCargo??{};
  for(const [resource,stock] of Object.entries(battle))totals[resource]=(totals[resource]||0)+stock;
  return {sources,totals,battle};
}
const minimumBoatLoad=500;
function resourceBoatKeys(totals=islandCargo().totals){
  const keys=['gold','wood','stone','iron','wheat'].filter(key=>totals[key]>0);
  const load=keys.reduce((sum,key)=>sum+totals[key],0);
  return load>=minimumBoatLoad?keys:keys.filter(key=>state.archipelago.battleCargo?.[key]>0);
}
// A full hold can keep the ship docked, but only cargo that actually fits
// counts towards a pickup notification. Each resource has its own threshold.
function resourceBoatMarkerKeys(totals=islandCargo().totals,caps=resourceCaps(),balances=state.res){
  return ['gold','wood','stone','iron','wheat'].filter(key=>
    Math.min(totals[key]||0,caps[key]-balances[key])>=minimumBoatLoad);
}
function collectIslandCargo(onlySite=null){
  const now=Date.now();
  updateArchipelagoProduction(now);
  const {sources,totals,battle}=islandCargo(onlySite);
  const added=addResources(totals),remaining={...added},changes=[];
  // Unload the fullest holds first so they can resume production.
  sources.sort((a,b)=>b.record.stock/b.capacity-a.record.stock/a.capacity);
  for(const {record,resource,capacity} of sources){
    const amount=Math.min(record.stock,remaining[resource]);
    if(!amount)continue;
    changes.push({record,stock:record.stock,lastProducedAt:record.lastProducedAt});
    if(record.stock>=capacity)record.lastProducedAt=now;
    record.stock-=amount;
    remaining[resource]-=amount;
  }
  const battleChanges=[];
  for(const [key,stock] of Object.entries(battle)){
    const amount=Math.min(stock,remaining[key]||0);
    if(!amount)continue;
    battleChanges.push([key,stock]);
    if(stock===amount)delete battle[key];else battle[key]-=amount;
  }
  if(!changes.length&&!battleChanges.length)return {};
  for(const key of Object.keys(added))if(!added[key])delete added[key];
  if(save())return added;
  for(const {record,stock,lastProducedAt} of changes)Object.assign(record,{stock,lastProducedAt});
  for(const [key,stock] of battleChanges)battle[key]=stock;
  for(const [key,amount] of Object.entries(added))state.res[key]-=amount;
  return null;
}
function collectIslandStock(id,kind){
  const site=chartSites.get(id);
  if(site?.kind!==kind)return 0;
  return collectIslandCargo(site)?.[site.resource||'gold']||0;
}
function collectOutpost(id){return collectIslandStock(id,'resource');}
function collectCampGold(id){return collectIslandStock(id,'ai');}
function collectVillageGold(id){return collectIslandStock(id,'village');}
function moveOutpostBuilding(id,buildingId,x,y){
  updateArchipelagoProduction(Date.now());
  const outpost=state.archipelago.outposts[id],building=outpost?.layout.find(b=>b.id===buildingId);
  if(!archipelagoSiteVisible(chartSites.get(id))||!outpost?.owned||!building||!outpostPlacement(outpost.layout,building,x,y))return false;
  const original=[building.x,building.y];
  building.x=x;building.y=y;
  if(save())return true;
  [building.x,building.y]=original;
  return false;
}
