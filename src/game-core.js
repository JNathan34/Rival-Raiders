'use strict';
const $=id=>document.getElementById(id),canvas=$('world'),c=canvas.getContext('2d');
const N=64,TW=64,TH=32,REGION_SIZE=8,SAVE='frontier-strategy-v11';
const START_REGIONS=['3,3','4,3','3,4','4,4'];
const types={
 hq:{name:'Town Hall',category:'economy',size:3,cost:{gold:1200,wood:500,stone:400},description:'The heart of Oakhaven. Unlocks new buildings and the distant frontier.',buildSeconds:30,unlock:1,maxCount:1,health:2400},
 cottage:{name:'Cottage',category:'economy',size:2,cost:{gold:120,wood:90,stone:45},description:'A welcoming home. Residents contribute gold to your village.',buildSeconds:10,unlock:1,maxCount:12,yield:'gold',rate:5,health:650},
 mine:{name:'Gold Mine',category:'economy',size:2,cost:{gold:220,wood:130,stone:100},description:'Extracts gold. Collect its output to fund upgrades and forest clearance.',buildSeconds:15,unlock:1,maxCount:6,yield:'gold',rate:24,health:900},
 quarry:{name:'Stone Quarry',category:'economy',size:2,cost:{gold:180,wood:140},description:'Cuts stone for stronger walls and village buildings.',buildSeconds:12,unlock:1,maxCount:6,yield:'stone',rate:14,health:850},
 lumber:{name:'Lumber Mill',category:'economy',size:2,cost:{gold:180,stone:100},description:'Processes timber into building materials. Its waterwheel runs all day.',buildSeconds:12,unlock:1,maxCount:6,yield:'wood',rate:18,health:850},
 barracks:{name:'Barracks',category:'army',size:2,cost:{gold:300,wood:200,stone:150},description:'Trains your village guard and increases army capacity.',buildSeconds:18,unlock:1,maxCount:4,health:1200,troops:10},
 farm:{name:'Farm',category:'economy',size:2,cost:{gold:90,wood:65},description:'Grows crops for market. Harvest a steady supply of gold.',buildSeconds:8,unlock:1,maxCount:8,yield:'gold',rate:6,health:500},
 windmill:{name:'Windmill',category:'economy',size:2,cost:{gold:180,wood:160,stone:80},description:'Supports the village workshops with additional timber production.',buildSeconds:15,unlock:1,maxCount:4,yield:'wood',rate:9,health:800},
 forge:{name:'Blacksmith',category:'army',size:2,cost:{gold:350,wood:200,stone:240},description:'A sturdy village workshop with a glowing forge and working chimney.',buildSeconds:20,unlock:1,maxCount:2,health:1300},
 tower:{name:'Watchtower',category:'defense',size:1,cost:{gold:140,wood:80,stone:110},description:'A compact lookout. Upgrade its defenses as the village grows.',buildSeconds:12,unlock:1,maxCount:12,health:1300,damage:35,range:5},
 cannon:{name:'Cannon',category:'defense',size:1,cost:{gold:200,wood:70,stone:150},description:'A heavy village defense with a cast-iron barrel.',buildSeconds:15,unlock:1,maxCount:10,health:1100,damage:55,range:4},
 mortar:{name:'Mortar',category:'defense',size:1,cost:{gold:400,wood:80,stone:230},description:'A reinforced mortar emplacement for the outer defenses.',buildSeconds:20,unlock:2,maxCount:6,health:1000,damage:85,range:7},
 wall:{name:'Timber Wall',category:'defense',size:1,cost:{gold:15,wood:16},description:'Drag a line to build connected timber walls. Corners and junctions join automatically.',buildSeconds:0,unlock:1,maxCount:350,wall:true,health:650},
 stonewall:{name:'Stone Wall',category:'defense',size:1,cost:{gold:35,stone:30},description:'Heavy masonry walls with automatic corners and junctions. Drag to lay a whole line.',buildSeconds:0,unlock:2,maxCount:350,wall:true,health:1800},
 gate:{name:'Village Gate',category:'defense',size:1,cost:{gold:110,wood:70,stone:35},description:'A formal entrance for your walls. Rotate to align it with the approach.',buildSeconds:4,unlock:1,maxCount:20,rotatable:true,health:1000},
 warehouse:{name:'Warehouse',category:'economy',size:2,cost:{gold:350,wood:220,stone:140},description:'Adds 15,000 timber and stone capacity per level.',buildSeconds:18,unlock:1,maxCount:4,health:1400,capacity:15000},
 goldstorage:{name:'Gold Vault',category:'economy',size:2,cost:{gold:700,wood:250,stone:300},description:'Stores the fortune needed for distant regions. Adds 30,000 gold capacity per level.',buildSeconds:22,unlock:2,maxCount:4,health:1700,capacity:30000},
 armycamp:{name:'Army Camp',category:'army',size:2,cost:{gold:450,wood:260,stone:100},description:'A dedicated encampment. Provides 20 additional troop spaces per level.',buildSeconds:16,unlock:2,maxCount:4,health:800,troops:20},
 market:{name:'Market',category:'economy',size:2,cost:{gold:650,wood:280,stone:160},description:'A busy marketplace that brings extra gold into Oakhaven.',buildSeconds:20,unlock:2,maxCount:4,yield:'gold',rate:30,health:850},
 builderhut:{name:'Builder’s Lodge',category:'economy',size:2,cost:{gold:1200,wood:380,stone:220},description:'Adds one builder so more construction and upgrades can run at once.',buildSeconds:25,unlock:2,maxCount:3,health:850},
 statue:{name:'Guardian Statue',category:'decor',size:1,cost:{gold:150,stone:100},description:'A carved guardian watching over your settlement.',buildSeconds:0,unlock:1,maxCount:30,health:900},
 fountain:{name:'Garden Fountain',category:'decor',size:2,cost:{gold:280,stone:180},description:'A sculpted stone fountain for the centre of your gardens.',buildSeconds:0,unlock:1,maxCount:12,health:800},
 flowerbed:{name:'Flower Garden',category:'decor',size:1,cost:{gold:45,wood:20},description:'A raised bed of colourful flowers with a neat timber border.',buildSeconds:0,unlock:1,maxCount:100,health:200},
 lantern:{name:'Lantern',category:'decor',size:1,cost:{gold:40,wood:15,stone:10},description:'A warm lantern to line your paths and village entrances.',buildSeconds:0,unlock:1,maxCount:100,health:250}
};
let camera={x:0,y:25},scale=1,fit=1,width=0,height=0,dpr=1;
let state,editSession=null,activeB=null,activeNode=null,selectedRegion=null,expansionMode=false;
let selection=null,moving=null,pending=null,hover=null,dragging=null,pinch=null,pointers=new Map();
let placement=null,worldRevision=1,dirty=true,last=0,toastTimer=0;
let occupancyStamp='',occupancyCache=new Map(),clearedLookup=new Set(),unlockedLookup=new Set();
const deepCopy=value=>JSON.parse(JSON.stringify(value));
function rand(x,y,n=0){let v=Math.imul(x+91,374761393)^Math.imul(y+177,668265263)^Math.imul(n+5,1274126177);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295;}
function iso(x,y){return [(x-y)*TW/2,(x+y-N)*TH/2];}
function grid(sx,sy){const a=(sx-width/2)/scale-camera.x,b=(sy-height/2)/scale-camera.y;return [(a/32+b/16+N)/2,(-a/32+b/16+N)/2];}
function land(x,y){if(x<0||y<0||x>=N||y>=N)return 0;const u=(x-31.5)/29,v=(y-31.5)/28;const r=Math.sqrt(u*u+v*v)+.025*Math.sin(x*.57)+.018*Math.cos(y*.67)+.013*Math.sin((x+y)*.41);return r<.89?2:r<1?1:0;}
function regionId(x,y){return x>=0&&y>=0&&x<N&&y<N?Math.floor(x/8)+','+Math.floor(y/8):null;}
function isUnlocked(x,y){return unlockedLookup.has(regionId(x,y));}
function isPath(x,y){const a=x-19,b=y-19;return land(x,y)===2&&((a===10||a===14||b===12||b===15)&&a>5&&a<20&&b>5&&b<21);}
function worldBuildings(){return editSession?editSession.draft:state.buildings;}
function markWorld(){worldRevision++;occupancyStamp='';dirty=true;}
function syncLookups(){clearedLookup=new Set(state.cleared);unlockedLookup=new Set(state.unlocked);occupancyStamp='';}
function at(x,y){const stamp=worldRevision+':'+(editSession?.revision||0);if(stamp!==occupancyStamp){occupancyStamp=stamp;occupancyCache=new Map();for(const b of worldBuildings())if(!b.stored)for(let i=0;i<types[b.type].size;i++)for(let j=0;j<types[b.type].size;j++)occupancyCache.set((b.x+i)+','+(b.y+j),b);}return occupancyCache.get(x+','+y);}
function starterBuildings(){const list=[['cottage',7,12],['cottage',11,6],['hq',11,10],['mine',7,9],['quarry',15,7],['lumber',8,15],['barracks',13,16],['farm',17,13],['tower',16,10],['cannon',10,14],['mortar',15,13],['windmill',17,16],['forge',11,19],['statue',13,13]];const result=list.map(([type,x,y],i)=>({id:'b'+(i+1),type,x:x+19,y:y+19,l:1,r:0,storedYield:types[type].rate?types[type].rate*6:0,lastProducedAt:Date.now()}));for(const[x,y]of [[25,31],[25,32],[25,33],[25,34],[25,35],[25,36],[26,36],[27,36],[28,36]])result.push({id:'b'+(result.length+1),type:'wall',x,y,l:1,r:0,storedYield:0});return result;}
function fresh(){const buildings=starterBuildings();return {schema:11,res:{gold:6500,wood:1500,stone:1200,gems:25},level:1,troops:0,cleared:[],unlocked:[...START_REGIONS],buildings,nextId:buildings.length+1,lastTick:Date.now(),claimedGoals:[],stats:{treesCleared:0,regionsClaimed:0,wallsBuilt:0}};}
function validateVillage(raw,legacy=false){
 if(!raw||!raw.res||!Array.isArray(raw.buildings)||raw.buildings.length<1||raw.buildings.length>1200||!Array.isArray(raw.cleared))return null;
 const res={};for(const k of ['gold','wood','stone','gems']){if(!Number.isFinite(raw.res[k])||raw.res[k]<0||raw.res[k]>1e12)return null;res[k]=Math.floor(raw.res[k]);}
 const buildings=[],used=new Set(),ids=new Set();let hq=null,nextId=1;const now=Date.now();
 const unlocked=new Set(legacy?START_REGIONS:Array.isArray(raw.unlocked)?raw.unlocked.filter(k=>typeof k==='string'&&/^[0-7],[0-7]$/.test(k)):START_REGIONS);
 for(const value of raw.buildings){
  if(!value||typeof value.type!=='string'||!Object.hasOwn(types,value.type)||!Number.isInteger(value.x)||!Number.isInteger(value.y)||!Number.isInteger(value.l)||value.l<1||value.l>5)return null;
  const b={id:legacy?'b'+nextId:typeof value.id==='string'&&/^b\d+$/.test(value.id)?value.id:'b'+nextId,type:value.type,x:value.x+(legacy?19:0),y:value.y+(legacy?19:0),l:value.l,r:value.r===1?1:0,storedYield:Math.max(0,Math.min(1e7,Number.isFinite(value.storedYield)?Math.floor(value.storedYield):0)),lastProducedAt:Number.isFinite(value.lastProducedAt)?Math.min(now,value.lastProducedAt):now};
  if(ids.has(b.id))return null;ids.add(b.id);nextId=Math.max(nextId,Number(b.id.slice(1))+1);
  const size=types[b.type].size;if(b.x<0||b.y<0||b.x+size>N||b.y+size>N)return null;
  for(let i=0;i<size;i++)for(let j=0;j<size;j++){const x=b.x+i,y=b.y+j,key=x+','+y;if(used.has(key)||land(x,y)!==2)return null;used.add(key);if(legacy)unlocked.add(regionId(x,y));else if(!unlocked.has(regionId(x,y)))return null;}
  if(b.type==='hq'){if(hq)return null;hq=b;}
  if(Number.isFinite(value.buildEndsAt)&&value.buildEndsAt>0&&value.buildEndsAt<now+86400000){b.buildEndsAt=value.buildEndsAt;b.jobStartedAt=Number.isFinite(value.jobStartedAt)?value.jobStartedAt:now;b.jobDuration=Number.isFinite(value.jobDuration)?Math.max(0,value.jobDuration):Math.max(1,value.buildEndsAt-now);if(Number.isInteger(value.upgradeTo)&&value.upgradeTo===b.l+1&&value.upgradeTo<=5)b.upgradeTo=value.upgradeTo;}
  buildings.push(b);
 }
 if(!hq||unlocked.size<1)return null;
 const cleared=[...new Set(raw.cleared.filter(k=>typeof k==='string'&&/^\d{1,2},\d{1,2}$/.test(k)).map(k=>{const[x,y]=k.split(',').map(Number);return (x+(legacy?19:0))+','+(y+(legacy?19:0));}).filter(k=>k.split(',').every(v=>Number(v)>=0&&Number(v)<N)))];
 // A migrated village owns its existing cleared foundations. New forest
 // generation must never grow a tree beneath a preserved v10 building.
 if(legacy){const seen=new Set(cleared);for(const key of used)if(!seen.has(key)){cleared.push(key);seen.add(key);}}
 const capacity=buildings.reduce((n,b)=>n+(types[b.type].troops||0)*b.l,0),troops=Number.isFinite(raw.troops)?Math.max(0,Math.min(capacity,Math.floor(raw.troops))):0;
 const stats={};for(const k of ['treesCleared','regionsClaimed','wallsBuilt'])stats[k]=Math.max(0,Math.floor(Number(raw.stats?.[k])||0));
 return {schema:11,res,buildings,cleared,unlocked:[...unlocked],level:hq.l,troops,nextId:Math.max(nextId,Number.isInteger(raw.nextId)?raw.nextId:1),lastTick:Number.isFinite(raw.lastTick)?Math.min(now,raw.lastTick):now,claimedGoals:Array.isArray(raw.claimedGoals)?raw.claimedGoals.filter(k=>['walls','townhall','forester','frontier'].includes(k)):[],stats};
}
let rawSave=null;try{rawSave=localStorage.getItem(SAVE);let legacy=false;if(!rawSave){rawSave=localStorage.getItem('frontier-strategy-v10')||localStorage.getItem('frontier-strategy-v09');legacy=!!rawSave;}if(rawSave)state=validateVillage(JSON.parse(rawSave),legacy);}catch{}
if(!state){if(rawSave)try{localStorage.setItem(SAVE+'-recovery',rawSave);}catch{}state=fresh();}syncLookups();
const nodes=[],nodeMap=new Map(),protectedStart=new Set();for(const b of starterBuildings())for(let i=0;i<types[b.type].size;i++)for(let j=0;j<types[b.type].size;j++)protectedStart.add((b.x+i)+','+(b.y+j));
for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){if(land(x,y)!==2||protectedStart.has(x+','+y)||isPath(x,y))continue;const core=START_REGIONS.includes(regionId(x,y)),distance=Math.hypot(x-32,y-32),r=rand(x,y,2),density=core?(distance>7?.36:distance>5?.18:.065):.84;if(r>=density)continue;const variant=1+Math.floor(rand(x,y,307)*3),kind=rand(x,y,5),size=rand(x,y,8)<.18?'ancient':rand(x,y,8)<.48?'young':'mature';const n={id:x+','+y,x,y,type:kind<.065?'rock':kind<.42?'pine':'tree',variant,size};nodes.push(n);nodeMap.set(n.id,n);}
function nodeAt(x,y){const key=x+','+y;return !clearedLookup.has(key)&&!at(x,y)?nodeMap.get(key):undefined;}
const regionData=[];for(let sy=0;sy<8;sy++)for(let sx=0;sx<8;sx++){let grassTiles=0;for(let y=sy*8;y<sy*8+8;y++)for(let x=sx*8;x<sx*8+8;x++)if(land(x,y)===2)grassTiles++;if(grassTiles>=8)regionData.push({id:sx+','+sy,x:sx*8,y:sy*8,size:8,sx,sy,grassTiles});}
function allRegions(){return regionData;}
function regionInfo(id){const data=regionData.find(r=>r.id===id);if(!data)return null;const owned=unlockedLookup.has(id),adjacent=[[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy])=>unlockedLookup.has((data.sx+dx)+','+(data.sy+dy)));const distance=Math.max(0,3-data.sx,data.sx-4)+Math.max(0,3-data.sy,data.sy-4),amount=4500+Math.max(0,state.unlocked.length-4)*1800+Math.max(0,distance-1)*2200,requiredLevel=Math.min(5,1+Math.floor(Math.max(0,distance-1)/2)),cost={gold:amount};const forest=nodes.filter(n=>regionId(n.x,n.y)===id&&nodeAt(n.x,n.y)),clearCost={gold:forest.reduce((n,t)=>n+treePrice(t),0)};let reason=owned?'Already part of Oakhaven':!adjacent?'Claim an adjoining region first':editSession?'Save or cancel your layout first':state.level<requiredLevel?'Requires Town Hall level '+requiredLevel:!afford(cost)?'Need '+Math.max(0,amount-state.res.gold).toLocaleString()+' more gold':'';const names=['Cedar','Oak','Fern','Willow','Moss','Pine','Birch','Silver'],ends=['Grove','Reach','Hollow','Wood','Heights','Vale','Ridge','Wilds'];return {...data,name:START_REGIONS.includes(id)?'Oakhaven '+(data.sx===3?'West':'East'):(names[(data.sx+data.sy*2)%8]+' '+ends[(data.sy+data.sx*3)%8]),owned,adjacent,cost,requiredLevel,allowed:!reason,reason,treeCount:forest.length,clearCost};}
function treePrice(n){return n.type==='rock'?650:n.size==='ancient'?900:n.size==='young'?200:n.type==='pine'?400:550;}
function obstacleInfo(n){const owned=isUnlocked(n.x,n.y),cost={gold:treePrice(n)},reward=n.type==='rock'?{stone:n.size==='ancient'?60:35}:{wood:n.size==='ancient'?70:n.size==='young'?20:40};let reason=!owned?'Claim this region before clearing trees':editSession?'Save or cancel your layout first':!afford(cost)?'Not enough gold':'';return {name:n.type==='rock'?'Mossy boulder':n.size==='ancient'?'Ancient '+(n.type==='pine'?'pine':'oak'):n.size==='young'?'Young '+(n.type==='pine'?'pine':'oak'):n.type==='pine'?'Tall pine':'Mature oak',cost,reward,allowed:!reason,reason,region:regionId(n.x,n.y),kind:n.type==='rock'?'rock':'tree'};}
function save(){try{localStorage.setItem(SAVE,JSON.stringify(state));return true;}catch{return false;}}
function toast(text){if(typeof UI!=='undefined')UI.toast(text);}
function poly(ctx,pts,color){ctx.fillStyle=color;ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
function afford(cost){return Object.entries(cost||{}).every(([k,n])=>Number.isFinite(n)&&n>=0&&state.res[k]>=n);}
function spend(cost){if(!afford(cost))return false;for(const[k,n]of Object.entries(cost))state.res[k]-=n;return true;}
function costText(cost){return Object.entries(cost||{}).filter(([,n])=>n>0).map(([k,n])=>n.toLocaleString()+' '+k).join(' · ')||'Free';}
function scaledCost(cost,n){return Object.fromEntries(Object.entries(cost||{}).map(([k,v])=>[k,Math.ceil(v*n)]));}
function resourceCaps(){const caps={gold:30000,wood:20000,stone:20000,gems:999999};for(const b of state.buildings){if(b.buildEndsAt&&!b.upgradeTo)continue;if(b.type==='warehouse'){caps.wood+=15000*b.l;caps.stone+=15000*b.l;}if(b.type==='goldstorage')caps.gold+=30000*b.l;}return caps;}
function resourceRates(){const rates={gold:0,wood:0,stone:0,gems:0};for(const b of state.buildings){const t=types[b.type];if(t.yield&&!b.buildEndsAt)rates[t.yield]+=t.rate*b.l*6;}return rates;}
function addResources(amount){const caps=resourceCaps(),added={};for(const[k,n]of Object.entries(amount)){const add=Math.max(0,Math.min(n,caps[k]-state.res[k]));state.res[k]+=add;added[k]=add;}return added;}
function buildingStats(b){const t=types[b.type],s={health:Math.round((t.health||500)*Math.pow(1.28,b.l-1))};if(t.yield){s.production=t.rate*b.l*6;s.capacity=t.rate*b.l*60;}if(t.capacity)s.capacity=t.capacity*b.l;if(t.damage){s.damage=Math.round(t.damage*Math.pow(1.25,b.l-1));s.range=t.range;}if(t.troops)s.troops=t.troops*b.l;return s;}
function builderInfo(){const used=state.buildings.filter(b=>b.buildEndsAt&&b.buildEndsAt>Date.now()).length,total=Math.min(5,2+state.buildings.filter(b=>b.type==='builderhut'&&!(b.buildEndsAt&&!b.upgradeTo)).length);return {used,total,free:Math.max(0,total-used)};}
function buildInfo(type){const t=Object.hasOwn(types,type)?types[type]:null;if(!t)return {allowed:false,reason:'Unknown building'};const count=state.buildings.filter(b=>b.type===type).length;let reason=editSession?'Save your layout before constructing':state.level<t.unlock?'Requires Town Hall level '+t.unlock:count>=t.maxCount?'Building limit reached':!afford(t.cost)?'Not enough resources':t.buildSeconds>0&&!builderInfo().free?'All builders are busy':'';return {allowed:!reason,reason,cost:t.cost,seconds:t.buildSeconds,count,maxCount:t.maxCount,requiredLevel:t.unlock};}
function upgradeInfo(b){const t=types[b.type],nextLevel=b.l+1,maxed=b.l>=5,busy=!!b.buildEndsAt,cost=scaledCost(t.cost,Math.pow(1.7,b.l)),seconds=t.wall?0:Math.round((t.category==='decor'?8:24)*b.l),requiredLevel=b.type==='hq'?1:Math.max(t.unlock,nextLevel-1);let reason=maxed?'Maximum level reached':busy?'Work already in progress':editSession?'Save your layout before upgrading':state.level<requiredLevel?'Requires Town Hall level '+requiredLevel:!afford(cost)?'Not enough resources':seconds>0&&!builderInfo().free?'All builders are busy':'';return {allowed:!reason,reason,cost,seconds,nextLevel,current:buildingStats(b),next:buildingStats({...b,l:Math.min(5,nextLevel)}),maxed,busy,requiredLevel};}
function finishJobInfo(b){const remaining=Math.max(0,Math.ceil(((b?.buildEndsAt||0)-Date.now())/1000)),cost={gems:Math.max(1,Math.ceil(remaining/15))};const reason=!b?.buildEndsAt||!remaining?'This job is already complete':editSession?'Save your layout before finishing work':!afford(cost)?'Not enough crystals':'';return {cost,remaining,allowed:!reason,reason};}
function armyInfo(){return {count:state.troops,capacity:state.buildings.reduce((n,b)=>n+(b.buildEndsAt&&!b.upgradeTo?0:(types[b.type].troops||0)*b.l),0),cost:{gold:75,wood:15}};}
function goalInfo(){return [
 {id:'walls',title:'Make it your own',description:'Construct 5 new wall segments.',progress:state.stats.wallsBuilt,target:5,reward:{gold:500,stone:100,gems:2}},
 {id:'townhall',title:'A growing settlement',description:'Upgrade the Town Hall to level 2.',progress:Math.max(0,state.level-1),target:1,reward:{gold:1000,wood:250,gems:3}},
 {id:'forester',title:'Room to grow',description:'Pay to clear 3 trees or boulders.',progress:state.stats.treesCleared,target:3,reward:{gold:600,wood:120,gems:3}},
 {id:'frontier',title:'Beyond the treeline',description:'Claim your first new region.',progress:state.stats.regionsClaimed,target:1,reward:{gold:1200,stone:250,gems:5}}
].map(g=>({...g,claimed:state.claimedGoals.includes(g.id),ready:g.progress>=g.target&&!state.claimedGoals.includes(g.id)}));}
function advanceSimulation(now=Date.now()){let changed=false,structureChanged=false;for(const b of state.buildings){const t=types[b.type];let from=Math.max(now-8*3600000,Math.min(now,b.lastProducedAt||state.lastTick||now));if(b.buildEndsAt){if(now<b.buildEndsAt){b.lastProducedAt=now;continue;}from=Math.max(from,b.buildEndsAt);if(b.upgradeTo){b.l=b.upgradeTo;if(b.type==='hq')state.level=b.l;}delete b.buildEndsAt;delete b.upgradeTo;delete b.jobStartedAt;delete b.jobDuration;structureChanged=changed=true;}if(t.yield){const ticks=Math.floor((now-from)/10000);if(ticks>0){const cap=t.rate*b.l*60;b.storedYield=Math.min(cap,(b.storedYield||0)+ticks*t.rate*b.l);b.lastProducedAt=from+ticks*10000;changed=true;}}}state.lastTick=now;if(editSession)for(const b of editSession.draft){const real=state.buildings.find(v=>v.id===b.id);if(real)for(const k of ['l','storedYield','buildEndsAt','upgradeTo','jobStartedAt','jobDuration']){if(real[k]!==undefined)b[k]=real[k];else delete b[k];}}if(structureChanged)markWorld();return changed;}
function ui(){UI.updateHUD();UI.updatePlacement();UI.updateEditToolbar();save();}

/*__VISUAL_ENGINE__*/
/*__UI_ENGINE__*/
/*__ACTIONS__*/
