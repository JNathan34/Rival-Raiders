// Chart coordinates, islands and layouts are stable across visits. Only
// discoveries, battle results and the player's outpost changes are saved.
const chartSectorWidth=560,chartSectorHeight=460;
const chartBasesPerReveal=2;
const chartBounds={left:-3710,right:3710,top:-2140,bottom:2140};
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
const chartFeatures=['Sound','Passage','Reach','Banks','Strait','Channel','Shoals'];
for(let row=-4;row<=4;row++)for(let col=-6;col<=6;col++){
  const key=col+','+row;
  if(chartSectors.has(key)||(col/6.3)**2+(row/4.5)**2>1.16)continue;
  const index=archipelagoRegions.length-10,distance=Math.abs(col)+Math.abs(row);
  const radar=Math.min(5,distance+1),gold=900+distance*distance*390+index%5*200;
  const name=chartNames[index%chartNames.length]+' '+chartFeatures[Math.floor(index/chartNames.length)];
  const region={id:'waters-'+col+'-'+row,name,col,row,radar,gold,x:col*chartSectorWidth,y:row*chartSectorHeight};
  archipelagoRegions.push(region);chartSectors.set(key,region);
}
function chartRegionNeighbour(region,opened){
  for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
    const neighbour=chartSectors.get((region.col+dx)+','+(region.row+dy));
    if(neighbour&&(neighbour===chartHomeSector||opened.has(neighbour.id)))return neighbour;
  }
}
const archipelagoSites=[
  {id:'home',name:'You',kind:'home',x:0,y:0,seed:1},
  {id:'copperwake',name:'Copperwake',kind:'ai',x:-204,y:-100,tier:1,seed:12},
  {id:'breaker',name:'Breaker Camp',kind:'ai',x:202,y:137,tier:2,seed:27},
  {id:'driftwood',name:'Driftwood Village',kind:'village',x:-167,y:171,rate:87,seed:15},
  {id:'greycap',name:'Greycap Quarry',kind:'resource',x:201,y:-145,tier:2,resource:'stone',rate:275,seed:18}
];
const archipelagoBaseNames=[
  ['Finch Point','Saltburn Camp','Osprey Hold'],['Blue Kettle','Plover Rock','Bristle Bay'],
  ['Barnacle Keep','Brackish Point','Sable Camp'],['North Glass','Tern Station','Shipwright Key'],
  ['Split Beacon','Gale Watch','Sunken Flag'],['Cinder Post','Fuse Rock','Lantern Point'],
  ['Beacon House','Kingfisher Fort','Long Shoal'],['Pelican Hold','Brine Bastion','Stormglass Fort'],
  ['Westmark','Oyster Fort','Whaleback'],['Red Current','Eastwatch','Spindrift Fort']
];
for(const [index,region] of archipelagoRegions.entries()){
  for(const [slot,dx,dy] of [[0,-141,-45],[1,134,-65],[2,7,107]]){
    const kind=slot===1&&index%3!==0?'resource':slot===2&&index%2===0?'village':'ai';
    const resource=region.radar>=2&&(index+slot)%2===0?'iron':'stone';
    const tier=region.radar*3+1+slot+(index%2);
    const name=archipelagoBaseNames[index]?.[slot]||region.name+' '+(kind==='resource'?(resource==='iron'?'Mine':'Quarry'):kind==='village'?'Village':['Camp','Hold','Fort'][slot]);
    archipelagoSites.push({id:region.id+'-'+slot,region:region.id,name,legacyOnly:slot>=chartBasesPerReveal,
      kind,x:region.x+dx+(index%3-1)*15,y:region.y+dy,resource,tier,
      rate:kind==='village'?75+tier*10:resource==='stone'?210+tier*38:130+tier*29,seed:31+index*3+slot});
  }
}
const chartRegions=new Map(archipelagoRegions.map(region=>[region.id,region]));
const chartSites=new Map(archipelagoSites.map(site=>[site.id,site]));
const archipelagoPlotSize=12, outpostStorageHours=72;
const archipelagoDefenses=['tower','machinegun','mortar','cannon','flamethrower','rocketlauncher','emplauncher'];
const outpostHoldTime=96*3600000;
const campDay=24*3600000;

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

function archipelagoLayout(site){
  const tier=site.tier||1,mirror=site.seed%2===0,pattern=site.seed%3;
  const fort=site.kind==='ai'&&tier>=3;
  const command=fort?[[2,1],[7,2],[4,3]][Math.floor(site.seed/3)%3]:[pattern===1?6:4,2];
  const pieces=[['hq',...command,headquartersTier(Math.ceil(tier*.84))]];
  if(site.kind==='resource')pieces.push([site.resource==='iron'?'ironmine':'quarry',2,5,Math.max(1,Math.ceil(tier*.48))]);
  const positions=[
    [[7,6],[4,8],[7,9],[9,7],[2,9],[9,4],[3,1],[9,9],[8,1]],
    [[5,6],[8,7],[3,8],[9,9],[4,4],[6,9],[2,2],[9,5],[8,1]],
    [[4,6],[8,6],[6,8],[4,9],[8,9],[2,8],[9,4],[9,8],[2,2]]
  ][pattern];
  if(fort)positions.push([1,6],[8,4],[3,3],[6,1],[2,7]);
  const fits=(type,x,y)=>{
    const size=types[type].size;
    return x+size<=11&&y+size<=11&&!pieces.some(([key,px,py])=>x<px+types[key].size&&x+size>px&&y<py+types[key].size&&y+size>py);
  };
  const count=Math.min(9,2+Math.floor(tier*.48)+(site.kind==='resource'?2:0));
  const targetCount=pieces.length+count;
  for(let i=0;i<(fort?positions.length:count)&&pieces.length<targetCount;i++){
    const list=archipelagoDefenses.slice(0,Math.min(archipelagoDefenses.length,2+Math.floor(tier/3)));
    const type=list[(i+site.seed)%list.length],[x,y]=positions[i];
    if(!fits(type,x,y))continue;
    pieces.push([type,x,y,Math.min(buildingLevelCap(type),1+Math.floor((tier+i%3)*.45))]);
  }
  if(fort&&tier>=5){
    const screens=[[[2,8],[3,8],[3,9]],[[7,8],[8,8],[8,9]],[[5,7],[5,8],[6,8]]][pattern];
    for(const [x,y] of screens)if(fits('wall',x,y))pieces.push(['wall',x,y,Math.min(buildingLevelCap('wall'),1+Math.floor(tier/4))]);
  }
  if(fort&&tier>=8){
    const mine=tier>=13?'antitankmine':'landmine',x=pattern===0?3:pattern===1?7:9;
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
function normalizeArchipelago(raw,buildings,now,progressionRevision=BUILDING_PROGRESSION_REVISION){
  const opened=archipelagoRegions.filter(region=>Array.isArray(raw?.opened)&&raw.opened.includes(region.id)).map(region=>region.id);
  // Older saves already charted a third site in these regions.
  const legacyOpened=Array.isArray(raw?.legacyOpened)?opened.filter(id=>raw.legacyOpened.includes(id)):opened.slice();
  const chart={opened,legacyOpened};
  const defeated=archipelagoSites.filter(site=>site.kind==='ai'&&archipelagoSiteCharted(site,chart)&&Array.isArray(raw?.defeated)&&raw.defeated.includes(site.id)).map(site=>site.id);
  const camps={};
  for(const id of defeated){
    const site=chartSites.get(id),record=raw?.camps?.[id];
    const owned=record?.owned!==false;
    const time=(value,fallback)=>Number.isFinite(value)&&value>0?Math.min(now,value):fallback;
    const nextRaidAt=record?.nextRaidAt;
    camps[id]={owned,stock:Number.isSafeInteger(record?.stock)?Math.max(0,Math.min(campGoldRate(site)*outpostStorageHours,record.stock)):0,
      lastProducedAt:time(record?.lastProducedAt,now),
      nextRaidAt:!owned?0:Number.isFinite(nextRaidAt)&&nextRaidAt>0?Math.min(now+6*campDay,nextRaidAt):scheduleCampRaid(site,now),
      lastRaidAt:time(record?.lastRaidAt,0)};
  }
  const outposts={};
  for(const site of archipelagoSites){
    const record=raw?.outposts?.[site.id];
    if(site.kind!=='resource'||!record||!archipelagoSiteCharted(site,chart))continue;
    const layout=archipelagoLayout(site),restored=[];
    for(const original of layout){
      const saved=Array.isArray(record.layout)?record.layout.find(b=>b?.id===original.id):undefined;
      const savedLevel=original.type==='hq'&&Number.isInteger(saved?.l)
        ?savedHeadquartersLevel(saved.l,progressionRevision):saved?.l;
      restored.push({...original,x:saved?.x??original.x,y:saved?.y??original.y,
        l:Number.isInteger(savedLevel)?Math.max(original.l,Math.min(buildingLevelCap(original.type),savedLevel)):original.l});
    }
    const validLayout=restored.every(b=>outpostPlacement(restored,b,b.x,b.y));
    outposts[site.id]={
      owned:record.owned===true,chooseUpgrade:record.owned===true&&record.chooseUpgrade===true,
      layout:validLayout?restored:restored.map((b,i)=>({...layout[i],l:b.l})),
      stock:Number.isFinite(record.stock)?Math.max(0,Math.min(1e7,Math.floor(record.stock))):0,
      lastProducedAt:Number.isFinite(record.lastProducedAt)?Math.max(0,Math.min(now,record.lastProducedAt)):now,
      recaptureAt:record.owned===true?(Number.isFinite(record.recaptureAt)&&record.recaptureAt>0?
        Math.min(now+180*24*3600000,record.recaptureAt):now+outpostHoldTime):0,
      reclaimed:record.reclaimed===true
    };
  }
  const built=type=>buildings.some(b=>b.type===type&&(!b.buildEndsAt||b.upgradeTo));
  const stone=raw?.materials?.stone===true||built('quarry');
  const homeRaids=Array.isArray(raw?.homeRaids)?[...new Set(raw.homeRaids.filter(validHomeRaidId))]:[];
  return {...chart,defeated,camps,outposts,homeRaids,materials:{stone,iron:stone&&(raw?.materials?.iron===true||built('ironmine')),
    wheat:raw?.materials?.wheat===true||built('farm')}};
}

function advanceIslandStock(record,rate,now){
  const limit=rate*outpostStorageHours;
  const since=Math.max(record.lastProducedAt,now-outpostStorageHours*3600000);
  const earned=Math.min(Math.floor((now-since)*rate/3600000),limit-record.stock);
  if(earned<=0)return false;
  record.stock+=earned;
  record.lastProducedAt=record.stock>=limit?now:since+earned*3600000/rate;
  return true;
}
function advanceOutpost(site,outpost,now){
  return outpost.owned&&advanceIslandStock(outpost,archipelagoOutput(site,outpost),now);
}
function advanceCamp(site,camp,now,creative){
  if(!camp.owned)return false;
  const rate=campGoldRate(site);
  let raided=false;
  while(!creative&&camp.nextRaidAt<=now){
    const raidAt=camp.nextRaidAt;
    advanceIslandStock(camp,rate,raidAt);
    // Rival crews vary from scouts to a full raiding party. Larger camps field a stronger garrison.
    const pressure=campRaidRoll(site.seed,raidAt,0x27d4eb2d);
    const strength=campRaidRoll(site.seed,raidAt,0x165667b1);
    const garrison=.45+Math.min(10,site.tier||1)*.012;
    camp.owned=pressure*.65+strength*.35<garrison;
    camp.lastRaidAt=raidAt;
    camp.nextRaidAt=camp.owned?scheduleCampRaid(site,raidAt):0;
    if(!camp.owned)return true;
    raided=true;
  }
  return advanceIslandStock(camp,rate,now)||raided;
}
function updateArchipelagoProduction(now){
  const {materials,outposts,camps}=state.archipelago;
  const complete=type=>state.buildings.some(b=>b.type===type&&(!b.buildEndsAt||b.upgradeTo));
  let changed=false;
  if(!materials.stone&&complete('quarry'))changed=materials.stone=true;
  if(materials.stone&&!materials.iron&&complete('ironmine'))changed=materials.iron=true;
  if(!materials.wheat&&complete('farm'))changed=materials.wheat=true;
  for(const [id,camp] of Object.entries(camps)){
    if(advanceCamp(chartSites.get(id),camp,now,sandboxResources))changed=true;
  }
  for(const [id,outpost] of Object.entries(outposts)){
    const recaptured=outpost.owned&&outpost.recaptureAt>0&&outpost.recaptureAt<=now&&!sandboxResources;
    if(advanceOutpost(chartSites.get(id),outpost,recaptured?outpost.recaptureAt:now))changed=true;
    if(recaptured){
      Object.assign(outpost,{owned:false,chooseUpgrade:false,recaptureAt:0,reclaimed:true});
      changed=true;
    }
  }
  return changed;
}

function archipelagoOutput(site,outpost){
  const layout=outpost?.layout||archipelagoLayout(site);
  const l=layout.find(b=>b.type==='quarry'||b.type==='ironmine')?.l||1;
  return Math.round(site.rate*(1+(l-1)*.18));
}
function archipelagoRadarLevel(){
  return sandboxResources?buildingLevelCap('radar'):
    state.buildings.find(b=>b.type==='radar'&&(!b.buildEndsAt||b.upgradeTo))?.l||0;
}
function archipelagoRegionInfo(id){
  const region=chartRegions.get(id);
  if(!region)return null;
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
  if(save())return true;
  state.archipelago.opened.pop();
  state.res.gold=balance;
  return false;
}
function archipelagoSiteVisible(site){
  return !!site&&archipelagoSiteCharted(site);
}
function archipelagoReward(site){
  const tier=site.tier||1,bonus=site.kind==='resource'?1.46:1;
  const loot=site.kind==='ai'?statueMultiplier('raidLoot'):1;
  const amount=base=>Math.round(base*bonus*loot*(1+(site.seed%5)*.04)/10)*10;
  const reward={gold:amount(105+tier*tier*42),wood:amount(80+tier*tier*29)};
  if(state.archipelago.materials.stone)reward.stone=amount(40+tier*tier*18);
  if(state.archipelago.materials.iron&&tier>=3)reward.iron=amount(20+tier*tier*9);
  if(state.archipelago.materials.wheat&&tier>=3&&site.seed%2===0)reward.wheat=amount(35+tier*tier*12);
  return reward;
}

function activeVault(){return state.buildings.find(b=>b.type==='bunker'&&(!b.buildEndsAt||b.upgradeTo));}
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
    if(types[building.type].yield!==resource||!building.storedYield)continue;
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
    for(const resource of raidableResources)plans.push({resource,...homeRaidExposure(resource,vault)});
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

function resolveArchipelagoBattle(id,playerWon,now=Date.now(),creative=false){
  const site=chartSites.get(id);
  if(!archipelagoSiteVisible(site)||!['resource','ai'].includes(site.kind)||typeof playerWon!=='boolean')return false;
  const {outposts,defeated,camps,materials}=state.archipelago,previous=outposts[id],camp=camps[id];
  if(site.kind==='ai'&&(!playerWon||camp?.owned))return false;
  if(site.kind==='resource'&&(!!previous?.owned===playerWon||(playerWon&&!creative&&!materials[site.resource])))return false;
  const oldResources={...state.res},oldStones=deepCopy(state.elemental.stones);
  const firstVictory=site.kind==='ai'&&!defeated.includes(id);
  if(site.kind==='ai'){
    if(firstVictory)defeated.push(id);
    camps[id]={owned:true,stock:camp?.stock||0,lastProducedAt:now,nextRaidAt:scheduleCampRaid(site,now),lastRaidAt:0};
    addResources(archipelagoReward(site));
    raidPowerStones(site);
  }else{
    const layout=previous?.layout||archipelagoLayout(site);
    const stock={...previous};
    if(stock.owned)advanceOutpost(site,stock,now);
    outposts[id]={owned:playerWon,layout,stock:stock.stock||0,lastProducedAt:now,
      recaptureAt:playerWon?now+outpostHoldTime:0,reclaimed:!playerWon,
      chooseUpgrade:playerWon&&layout.some(b=>b.l<buildingLevelCap(b.type))};
  }
  if(save())return true;
  state.res=oldResources;
  state.elemental.stones=oldStones;
  if(site.kind==='ai'){
    if(firstVictory)defeated.pop();
    if(camp)camps[id]=camp;else delete camps[id];
  }
  else if(previous)outposts[id]=previous;
  else delete outposts[id];
  return false;
}
function upgradeOutpostBuilding(id,buildingId){
  const outpost=state.archipelago.outposts[id],building=outpost?.layout.find(b=>b.id===buildingId);
  if(!outpost?.owned||!outpost.chooseUpgrade||!building||building.l>=buildingLevelCap(building.type))return false;
  const previous={stock:outpost.stock,lastProducedAt:outpost.lastProducedAt,recaptureAt:outpost.recaptureAt};
  const now=Date.now();
  advanceOutpost(chartSites.get(id),outpost,now);
  if(building.type==='quarry'||building.type==='ironmine')outpost.lastProducedAt=now;
  building.l++;
  if(archipelagoDefenses.includes(building.type))outpost.recaptureAt+=24*3600000;
  outpost.chooseUpgrade=false;
  if(save())return true;
  building.l--;
  Object.assign(outpost,previous,{chooseUpgrade:true});
  return false;
}
function collectOutpost(id){
  const outpost=state.archipelago.outposts[id],site=chartSites.get(id);
  if(!outpost?.owned||!site?.resource)return 0;
  advanceOutpost(site,outpost,Date.now());
  const resource=site.resource,added=addResources({[resource]:outpost.stock})[resource];
  if(!added)return 0;
  outpost.stock-=added;
  if(save())return added;
  outpost.stock+=added;state.res[resource]-=added;
  return 0;
}
function moveOutpostBuilding(id,buildingId,x,y){
  const outpost=state.archipelago.outposts[id],building=outpost?.layout.find(b=>b.id===buildingId);
  if(!outpost?.owned||!building||!outpostPlacement(outpost.layout,building,x,y))return false;
  const original=[building.x,building.y];
  building.x=x;building.y=y;
  if(save())return true;
  [building.x,building.y]=original;
  return false;
}
