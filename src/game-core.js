'use strict';
const serverVillage=/*__SERVER_VILLAGE__*/false;
/*__AUDIO_ENGINE__*/
const $=id=>document.getElementById(id),canvas=$('world'),c=canvas.getContext('2d');
const gameViewport=(()=>{
 gameDisplay.onLayoutChange(()=>{
  // A gesture or resource flight belongs to the coordinate system it started in.
  releaseWorldPointer();
  resourceFlights.length=0;
 });
 return {
  get sideways(){return gameDisplay.sideways;},
  point(x,y){
   if(!gameDisplay.sideways)return [x,y];
   const rect=document.body.getBoundingClientRect();
   return [y-rect.top,rect.right-x];
  },
  canvasPoint(event,element,w,h){
   const rect=element.getBoundingClientRect();
   const {clientX:x,clientY:y}=event;
   // A clockwise quarter-turn sends local +x down the screen and local +y left.
   return gameDisplay.sideways?[(y-rect.top)*w/(rect.height||w),(rect.right-x)*h/(rect.width||h)]:
    [(x-rect.left)*w/(rect.width||w),(y-rect.top)*h/(rect.height||h)];
  }
 };
})();
/*__ISLAND_TERRAIN__*/
const N=homeGridSize,TW=64,TH=32,SAVE='frontier-strategy-v11';
const PRODUCTION_REVISION=5,MAX_BUILDING_LEVEL=25;
const marketItems = {
 goldSafe:{name:'Gold Safe',icon:'marketGoldSafe',resource:'gold',price:350,rare:true},
 ironSafe:{name:'Iron Safe',icon:'marketIronSafe',resource:'iron',price:350,rare:true},
 stoneSafe:{name:'Stone Safe',icon:'marketStoneSafe',resource:'stone',price:350,rare:true},
 woodSafe:{name:'Wood Safe',icon:'marketWoodSafe',resource:'wood',price:350,rare:true},
 hayBarn:{name:'Wheat Safe',icon:'marketWheatSafe',resource:'wheat',price:350,rare:true},
 attackPlan:{name:'Attack Plan',icon:'marketAttackPlan',price:400,rare:true,description:'Free, instant troop training and loading for 2 hours.'},
 blueprint:{name:'Building Blueprint',icon:'marketBlueprint',price:500,rare:true,description:'Complete one eligible building upgrade instantly, with no resource cost.'}
};
const marketItemCap=5, attackPlanDuration=2*60*60*1000;
const marketRareRotationStart=20801; // First visit: 14 Dec 2026.
const marketRareRotation=['blueprint','goldSafe','attackPlan','woodSafe','ironSafe','stoneSafe','hayBarn'];
const marketOfferGroups=[
 [['wood',500,'stone',450],['gold',950,'stone',500],['wood',700,'stone',625]],
 [['wood',1000,'gold',525],['wheat',1000,'gold',500],['wheat',1500,'gold',800],['wood',1600,'gold',825]],
 [['gold',750,'wood',600],['wood',600,'wheat',750],['gold',1200,'wood',1000],
  ['stone',1200,'iron',300,10],['gold',2500,'iron',500,10]]
];
/*__HEADQUARTERS_PROGRESSION__*/
/*__PLAYER_PROGRESSION__*/
/*__RAIDER_ROSTER__*/
const BUILDING_PROGRESSION_REVISION=HEADQUARTERS_PROGRESSION_REVISION;
const MAX_CONSTRUCTION_LOOKAHEAD=14*24*60*60*1000;
const PROFILE_NAME_LIMIT=24,VILLAGE_NAME_LIMIT=16;
const villageCrests={oak:'Oak',wave:'Wave',sun:'Sun',mountain:'Mountain',lighthouse:'Lighthouse',sail:'Sail',fox:'Fox',star:'Star'};
const villageColors={teal:'Harbour teal',blue:'Royal blue',green:'Forest green',plum:'Plum',ember:'Ember'};
const defaultVillageProfile={name:'Oakhaven',username:'Player',crest:'oak',color:'teal'};
function normalizeProfileName(value){
 return typeof value==='string'?value.replace(/\s+/gu,' ').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,'')
  .trim().slice(0,PROFILE_NAME_LIMIT).replace(/[\ud800-\udbff]$/u,'').trimEnd():'';
}
function validVillageNameLength(name,previousName){
 return name===previousName||name.length<=VILLAGE_NAME_LIMIT;
}
function normalizeVillageProfile(profile){
 return {
  name:normalizeProfileName(profile?.name)||defaultVillageProfile.name,
  username:normalizeProfileName(profile?.username)||defaultVillageProfile.username,
  crest:typeof profile?.crest==='string'&&Object.hasOwn(villageCrests,profile.crest)?profile.crest:defaultVillageProfile.crest,
  color:typeof profile?.color==='string'&&Object.hasOwn(villageColors,profile.color)?profile.color:defaultVillageProfile.color
 };
}
const resourceKeys=['gold','wood','stone','wheat','iron','gems'];
const raidableResources=['gold','wood','stone','iron'];
const formerOutput={cottage:'gold',quarry:'stone',windmill:'wood'};
const OUTSKIRTS_DISTANCE=18;
const treeHarvest={
 young:{coastalGold:100,inlandGold:300,wood:20},
 mature:{coastalGold:225,inlandGold:700,wood:45},
 ancient:{coastalGold:450,inlandGold:1600,wood:90}
};
/*__ELEMENTAL_STATUES__*/
/*__MINE_RULES__*/
/*__DEFENSE_STATS__*/
const types={
 hq:{name:'Headquarters',category:'economy',size:3,cost:{gold:230,wood:200},description:'Upgrade Headquarters to unlock buildings and builders.',unlock:1,maxLevel:headquartersStages.length},
 cottage:{name:'Residence',category:'economy',size:2,cost:{wood:150},description:'The Residence houses islanders and earns gold. Upgrade the Residence to increase its gold production.',unlock:1,yield:'gold',rate:120},
 farm:{name:'Farm',category:'economy',size:2,cost:{gold:100,wood:75},description:'The Farm grows wheat. Upgrade the Farm to increase wheat production.',unlock:1,yield:'wheat',rate:115},
 lumber:{name:'Sawmill',category:'economy',size:2,cost:{wood:50},description:'The Sawmill produces wood, a construction material for building simple structures. Upgrade the Sawmill to increase its production rate!',unlock:1,yield:'wood',rate:120},
 quarry:{name:'Stone Quarry',category:'economy',size:2,cost:{wood:200},description:'The Stone Quarry produces stone for buildings and upgrades. Upgrade the Stone Quarry to increase its production rate!',unlock:resourceProducerHeadquarters.quarry,yield:'stone',rate:120},
 ironmine:{name:'Iron Mine',category:'economy',size:2,cost:{wood:600,stone:200},description:'The Iron Mine produces iron for advanced buildings and upgrades. Upgrade the Iron Mine to increase its production rate!',unlock:resourceProducerHeadquarters.ironmine,yield:'iron',rate:120},
 mine:{name:'Gold Mine',category:'economy',size:2,cost:{wood:6200,stone:1600,iron:420},description:'The Gold Mine produces gold for upgrades, troop training, and clearing obstacles. Upgrade the Gold Mine to increase its production rate!',unlock:6,yield:'gold',rate:360},
 barracks:{name:'Barracks',category:'army',size:2,cost:{gold:300,wood:200,stone:150},description:'Research upgrades for troops, Gunboat abilities, walls, and mines.',unlock:4,troops:10},
 windmill:{name:'Windmill',category:'economy',size:2,cost:{gold:180,wood:160,stone:80},description:'Its sails turn over the village fields.',unlock:1,retired:true},
 forge:{name:'Blacksmith',category:'army',size:2,cost:{gold:350,wood:200,stone:240},description:'A foundry workshop with a hot forge, metalworking equipment and brick chimneys.',unlock:1,retired:true},
 tower:{name:'Watchtower',category:'defense',size:1,cost:{wood:100},description:'A compact lookout. Upgrade its defenses as the village grows.',unlock:1},
 cannon:{name:'Cannon',category:'defense',size:1,cost:{wood:11600,stone:2030},description:'A heavy village defense with a cast-iron barrel.',unlock:6},
 mortar:{name:'Mortar',category:'defense',size:1,cost:{wood:1180},description:'A reinforced mortar emplacement for the outer defenses.',unlock:4},
 machinegun:{name:'Machine Gun',category:'defense',size:1,cost:{wood:3300},description:'A rapid-fire turret for short-range village defense.',unlock:4},
 flamethrower:{name:'Flamethrower',category:'defense',size:1,cost:{wood:11500,stone:3500},description:'Continuous fire at short range. Strongest against light troops and weak against tanks.',unlock:9},
 rocketlauncher:{name:'Rocket Launcher',category:'defense',size:2,cost:{wood:22500,stone:12000,iron:4500},description:'A long-range defense with a rotating cluster of launch pods.',unlock:13,maxLevel:15},
 emplauncher:{name:'EMP Launcher',category:'defense',size:1,cost:{wood:45000,stone:29000,iron:17000},description:'A compact pulse defense with a scanning emitter and reinforced power cells.',unlock:17,maxLevel:10},
 landmine:{name:'Land Mine',category:'defense',size:1,plot:false,description:'Blasts nearby troops after they walk within trigger range.'},
 antitankmine:{name:'Boom Mine',category:'defense',size:1,plot:false,description:'Deals heavy damage in a small area after troops walk within trigger range.'},
 empmine:{name:'Shock Mine',category:'defense',size:1,plot:false,description:'Damages and temporarily stuns nearby troops when it detonates.'},
 wall:{name:'Wall',category:'defense',size:1,cost:{gold:15,wood:16},description:'Drag a line to build connected walls. Upgrade from timber through cut stone to reinforced coastal alloy.',unlock:1,wall:true,maxLevel:8},
 stonewall:{name:'Stone Wall',category:'defense',size:1,replacedBy:'wall'},
 gate:{name:'Village Gate',category:'defense',size:1,retired:true},
 warehouse:{name:'Warehouse',size:2,retired:true},
 goldstorage:{name:'Gold Storage',category:'economy',size:1,cost:{wood:130},description:'A secure vault for the village’s gold.',unlock:3,capacity:goldStorageCapacity,stores:['gold']},
 woodstorage:{name:'Wood Storage',category:'economy',size:1,cost:{wood:320},description:'A covered yard for storing wood.',unlock:2,capacity:[25000,50000,100000,150000,200000,300000,500000],stores:['wood']},
 stonestorage:{name:'Stone Storage',category:'economy',size:1,cost:{wood:2300,stone:160},description:'A masonry yard for stored stone.',unlock:resourceHeadquarters.stone,capacity:[8000,16000,32000,64000,125000,250000,500000],stores:['stone']},
 ironstorage:{name:'Iron Storage',category:'economy',size:1,cost:{wood:3900,stone:1000},description:'A sheltered depot for iron ingots.',unlock:resourceHeadquarters.iron,capacity:[8000,16000,32000,64000,125000,250000],stores:['iron']},
 bunker:{name:'Vault',category:'economy',size:2,cost:{wood:300},description:'Protects a reserve of your resources and shields a percentage of the rest if your island is raided.',unlock:6},
 armycamp:{name:'Army Camp',size:2,retired:true}, // Old saves and battle recordings only.
 radar:{name:'Radar',category:'army',size:2,cost:{},description:'Build a Radar to chart new islands. Upgrade it to reach more distant waters.',unlock:1,maxLevel:radarMaxLevel},
 sculptor:{name:'Sculptor',category:'army',size:2,cost:{wood:2800,stone:750},description:'Refines power stones and carves elemental statues. Upgrade it to deploy more statues.',unlock:5,maxLevel:8},
 statuestorage:{name:'Statue Storage',category:'army',size:1,cost:{wood:48000,stone:28000,iron:10000},description:'Keeps completed statues in reserve until you place them. Each level adds one space.',unlock:13,maxLevel:6},
 ...Object.fromEntries(Object.entries(statueElements).map(([element,info])=>[element+'statue',{
  name:info.name+' Statue',category:'decor',size:1,plot:false,cost:{},description:'An elemental statue carved by the Sculptor.',unlock:5,maxLevel:3,statueElement:element
 }])),
 market:{name:'Market',category:'economy',size:2,cost:{gold:750,wood:330,stone:180},description:'Trade resources and buy consumables from visiting traders. Stock refreshes at midnight. Upgrade the Market for more trades per offer.',unlock:2},
 builderhut:{name:'Builder’s Lodge',size:2,retired:true},
 statue:{name:'Guardian Statue',category:'decor',size:1,cost:{gold:150,stone:100},description:'A carved guardian watching over your settlement.',unlock:1,retired:true},
 fountain:{name:'Garden Fountain',category:'decor',size:2,cost:{gold:280,stone:180},description:'A sculpted stone fountain for the centre of your gardens.',unlock:1,maxLevel:1},
 flowerbed:{name:'Flower Garden',category:'decor',size:1,cost:{gold:45,wood:20},description:'A raised bed of colourful flowers with a neat timber border.',unlock:1,maxLevel:1},
 gardenOak:{name:'Oak Tree',category:'decor',size:1,cost:{gold:60},description:'A decorative oak. Store it in Edit Island to plant it again later. It cannot be chopped for wood.',unlock:1,maxLevel:1,plot:false,storableTree:'tree'},
 gardenPine:{name:'Pine Tree',category:'decor',size:1,cost:{gold:60},description:'A decorative pine. Store it in Edit Island to plant it again later. It cannot be chopped for wood.',unlock:1,maxLevel:1,plot:false,storableTree:'pine'},
 gardenPalm:{name:'Palm Tree',category:'decor',size:1,cost:{gold:70},description:'A slender tropical palm with a fanned crown. Store and replant it in Edit Island.',unlock:1,maxLevel:1,plot:false,storableTree:'palm'},
 gardenBlossom:{name:'Blossom Tree',category:'decor',size:1,cost:{gold:90},description:'A broad tree with coral-pink blossoms. Store and replant it in Edit Island.',unlock:1,maxLevel:1,plot:false,storableTree:'blossom'},
 gardenCypress:{name:'Cypress Tree',category:'decor',size:1,cost:{gold:75},description:'A tall, narrow evergreen with blue-green foliage. Store and replant it in Edit Island.',unlock:1,maxLevel:1,plot:false,storableTree:'cypress'},
 gardenBush:{name:'Garden Bush',category:'decor',size:1,cost:{gold:35},description:'A low, rounded shrub for lining paths. Store and replant it in Edit Island.',unlock:1,maxLevel:1,plot:false,storableTree:'shrub'},
 gardenBoulder:{name:'Decorative Boulder',category:'decor',size:1,cost:{gold:45},description:'A small stone feature that does not produce resources. Store and replant it in Edit Island.',unlock:1,maxLevel:1,plot:false,storableTree:'rock'},
 lantern:{name:'Lantern',category:'decor',size:1,cost:{gold:40,wood:15,stone:10},description:'A warm lantern to line your paths and village entrances.',unlock:1,maxLevel:1}
};
for(const [type,rule] of Object.entries(mineRules))
 Object.assign(types[type],{cost:rule.cost,unlock:rule.unlock,maxLevel:rule.damage.length});
function activeBuildingType(type){const t=types[type];return !!t&&!t.retired&&!t.replacedBy&&!t.statueElement;}
// Construction and upgrades in minutes, indexed by the displayed target level minus one.
// Published Boom Beach schedules use the longer early timings from before the catch-up update.
// Frontier-only tiers continue the closest building's curve.
const constructionMinutes={
 ...Object.fromEntries(Object.entries(mineRules).map(([type,rule])=>[type,rule.minutes])),
 hq:[1,5,60,120,300,360,420,480,600,720,840,1080,1320,1440,1680,1920,2160,2400,2640,2880,3120,3360,3600,3840,4080],
 cottage:[2,5,45,105,135,210,240],
 lumber:[2,5,30,105,150,360,480,600,720,840,1200,1440,1680],
 quarry:[75,210,300,360,420,480,600,720,840,960,1200,1440,1680],
 ironmine:[120,165,225,240,360,720,840,960,1080,1200,1440,1680,1920],
 mine:[180,240,360,480,600,720,900,1080,1200,1440],
 farm:[5,15,30,75,150,240],
 goldstorage:[2,30,120,180,240,300,360],
 woodstorage:[2,15,60,90,135,225,300],
 stonestorage:[60,105,150,195,300,360,420],
 ironstorage:[120,165,225,240,300,480],
 bunker:[15,90,120,150,180],
 tower:[1,5,15,60,75,105,135,150,210,240,300,360,420,480,600],
 mortar:[30,60,105,135,165,195,240,300,360,420,480,600,720,840,960],
 machinegun:[60,75,105,120,135,150,180,240,300,360,420,480,600,720,840],
 cannon:[120,135,165,210,240,300,360,420,480,540,600,720,840,960,1080],
 flamethrower:[165,225,240,300,360,420,480,540,600,720,840,960,1080],
 rocketlauncher:[300,360,420,480,600,720,840,960,1080,1200,1440,1680,1920,2040,2160],
 emplauncher:[480,600,720,840,1080,1200,1440,1800,2160,2280],
 radar:[2,0.05,15,15,30,45,60,120,240],
 sculptor:[30,60,120,600,1080,1440,2160,2880],
 statuestorage:[360,1320,1680,2040,2400,2760],
 barracks:[30,45,60,90,120,180,240],
 armycamp:[20,45,75,120,180],
 market:[20,40,75,120,180],
 wall:mineRules.landmine.minutes.slice(0,types.wall.maxLevel),
 landingCraft:[2]
};
for(const [type,definition] of Object.entries(types)){
 // These two defenses are placed immediately; Barracks research keeps its own timers.
 definition.buildSeconds=type==='wall'||type==='landmine'?0:(constructionMinutes[type]?.[0]??0)*60;
}

// Authored model numbers. Each row is shown as a contiguous sequence in play.
const buildingModelLevels={
 lumber:[1,3,4,6,7,8,9,13,17,22,23,24,25],
 quarry:[1,3,4,5,7,9,11,14,17,20,23,24,25],
 ironmine:[1,2,4,6,8,10,11,13,15,17,20,24,25],
 mine:[1,2,4,5,8,10,13,15,20,25],
 cottage:[1,2,3,6,14,23,25],
 farm:[1,3,4,8,16,25],
 woodstorage:[1,3,4,6,11,16,25],
 goldstorage:[1,3,6,9,14,18,25],
 stonestorage:[1,2,5,7,9,13,25],
 ironstorage:[1,2,5,10,17,25],
 bunker:[1,4,7,13,25],
 barracks:[1,3,5,8,10,20,25],
 armycamp:[1,5,10,15,25],
 market:[1,5,10,15,25],
 // A raid already in progress may still contain the old lodge model.
 builderhut:[1,5,10,15,25],
 tower:[1,2,3,4,6,7,8,10,11,14,16,17,19,22,25],
 cannon:[1,2,4,5,7,8,10,11,13,15,16,18,19,22,25],
 mortar:[1,2,3,4,6,8,10,11,12,14,16,18,20,21,25],
 machinegun:[1,2,3,4,7,8,10,12,14,15,17,19,21,23,25],
 flamethrower:[1,2,4,5,6,8,10,11,14,17,18,21,25]
};
function buildingLevelCap(type){return buildingModelLevels[type]?.length??types[type].maxLevel??MAX_BUILDING_LEVEL;}
function buildingModelLevel(type,level){
 if(Object.hasOwn(mineRules,type))return 1;
 const current=Math.max(1,Math.min(buildingLevelCap(type),level|0));
 return buildingModelLevels[type]?.[current-1]??current;
}
// Revision 1 saves already use compact levels. Translate those ranks back to
// their old stats before assigning a tier in the shorter progression.
const firstProgressionCaps={
 cottage:15,farm:10,woodstorage:13,goldstorage:14,stonestorage:13,ironstorage:13,
 bunker:15,barracks:15,armycamp:10,market:10
};
function progressionStatLevel(level,cap){
 const starterLevels=Math.min(4,cap-2);
 if(level<=starterLevels)return level;
 return starterLevels+Math.round((Math.min(level,cap)-starterLevels)*(MAX_BUILDING_LEVEL-starterLevels)/(cap-starterLevels));
}
function buildingStatLevel(type,level){
 if(type==='hq')return headquartersTierProgress(level);
 return buildingModelLevels[type]?progressionStatLevel(level,buildingLevelCap(type)):level;
}
function currentBuildingStatLevel(b){
 if(b.upgradeTo>b.l&&b.workFromStatLevel)return b.workFromStatLevel;
 return buildingStatLevel(b.type,b.l);
}
function compressBuildingLevel(type,previous){
 const cap=buildingLevelCap(type);
 if(!buildingModelLevels[type])return Math.min(previous,cap);
 let current=1;
 while(current<cap&&buildingStatLevel(type,current)<previous)current++;
 return current;
}
/*__DAILY_QUESTS__*/
/*__ARCHIPELAGO__*/
let camera={x:0,y:25},scale=1,fit=1,width=0,height=0,dpr=1;
let state,editSession=null,activeB=null,activeNode=null,sandboxResources=false;
let friendScene=null;
const renderedVillage=()=>friendScene?.village??state;
let selection=null,moving=null,pending=null,hover=null,dragging=null,pinch=null,pointers=new Map();
let placement=null,worldRevision=1,dirty=true,last=0,toastTimer=0;
let occupancyStamp='',occupancyCache=new Map(),clearedLookup=new Set();
const deepCopy=value=>JSON.parse(JSON.stringify(value));
function rand(x,y,n=0){let v=Math.imul(x+91,374761393)^Math.imul(y+177,668265263)^Math.imul(n+5,1274126177);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295;}
function iso(x,y){return [(x-y)*TW/2,(x+y-N)*TH/2];}
function grid(sx,sy){const a=(sx-width/2)/scale-camera.x,b=(sy-height/2)/scale-camera.y;return [(a/32+b/16+N)/2,(-a/32+b/16+N)/2];}
const WESTERN_BEACH_EDGE=.46;
// The lower coast opens into a clear approach beside the village.
const landingApproach=[
 [24.9,63],[22.2,57.7],[22.5,52.5],[26.3,48.8],[28.7,51.1],[31.2,49.7],
 [28.9,44.5],[23.1,39.2],[24.3,37.5],[27.7,38.5],[31.7,41.1],[35.9,44.1],
 [38.2,48],[41.8,53.6],[44.3,61.5],[34,61.4],[29.5,62.2]
];
function isLandingApproach(x,y){
 const {left,right,top}=islandLandingArea;
 if(x>=left-1&&x<=right+1&&y>=top-1&&land(x,y)===1)return true;
 const px=x+.5,py=y+.5;
 if(px<22||px>45||py<37||py>63)return false;
 let inside=false;
 for(let i=0,j=landingApproach.length-1;i<landingApproach.length;j=i++){
  const [a,b]=landingApproach[i],[c,d]=landingApproach[j];
  if((b>py)!==(d>py)&&px<a+(c-a)*(py-b)/(d-b))inside=!inside;
 }
 return inside;
}
const landmarkSites=[[19,17],[14,19],[21,12],[16,24]],landmarkWidth=5,landmarkDepth=4;
function landmarkSite(buildings,preferred){
  const order=Number.isInteger(preferred)?[preferred,...landmarkSites.keys()]:[...landmarkSites.keys()];
  for(const index of order){
    const site=landmarkSites[index];
    if(!site)continue;
    const [x,y]=site;
    const occupied=buildings.some(b=>b.x<x+landmarkWidth&&b.x+types[b.type].size>x&&b.y<y+landmarkDepth&&b.y+types[b.type].size>y);
    if(!occupied)return index;
  }
  return null;
}
function landmarkAt(x,y){
 const site=landmarkSites[renderedVillage().landmarkSite];
  return !!site&&x>=site[0]&&x<site[0]+landmarkWidth&&y>=site[1]&&y<site[1]+landmarkDepth;
}
const harbourRow=45;
let harbourShore=N-1;
while(land(harbourShore,harbourRow)===0)harbourShore--;
const harbourApproach={x:harbourShore-.65,y:harbourRow+.46};
// Deck lengths match the individual harbour meshes in the Blender exporter.
const harbourInnerPierX=harbourApproach.x+3.85,harbourPierX=harbourApproach.x+9.17;
const harbourPierWidth=1.38,harbourBerthPitch=1.72,harbourPierRow=harbourApproach.y+.10;
const harbourEndLength=2.75,harbourRampToe=harbourApproach.x-.74;
const harbourBerths=[
 [false,1],[false,2],[true,1],[true,2],[false,3],[true,3],[false,4],[true,4]
].map(([outer,row],index)=>({id:index+1,outer,row,pierX:outer?harbourPierX:harbourInnerPierX,
 y:harbourPierRow-row*harbourBerthPitch,
 get x(){return this.pierX+(!outer&&harbourTier()===3?1.50:1.72);}
}));
const harbourShipBerth={x:harbourInnerPierX+2.30,y:harbourApproach.y+2.28};
const resourceBoatBerth={x:harbourShipBerth.x-.15,y:harbourShipBerth.y+4.35};
function harbourFleetDepth(){
 let inner=0,outer=0;
 for(const craft of renderedVillage().landingCraft){
  const berth=harbourBerths[craft.berth-1];
  if(!berth)continue;
  if(berth.outer)outer=Math.max(outer,berth.row);
  else inner=Math.max(inner,berth.row);
 }
 return [inner,outer];
}
function harbourTier(gunboatLevel=renderedVillage().gunboat?.l??1){return gunboatLevel>=13?3:gunboatLevel>=9?2:1;}
function currentGunboatTier(){return gunboatModelTier(renderedVillage().gunboat?.l??1);}
const landingCraftCosts=[
 {wood:550,gold:220},{wood:900,gold:350},{wood:1550,gold:600,stone:220},{wood:2700,gold:1000,stone:600},
 {wood:4500,gold:1700,stone:1200},{wood:7500,gold:2800,stone:2300},
 {wood:12000,gold:4600,stone:4200},{wood:20000,gold:7600,stone:7600}
];
const landingCraftSeconds=constructionMinutes.landingCraft[0]*60;
const landingCraftCatalog={
 name:'Landing Craft',category:'army',description:'Carries a squad of troops. Built at the next available harbour berth.'
};
// Level 2 onward: wood, stone, iron, seconds and XP.
// Material costs and times: https://wiki.biligame.com/boombeach/登陆艇
const landingCraftUpgrades=[
 [250,0,0,3,1],[3200,0,0,900,8],[9400,0,0,1800,12],[18300,0,0,2700,14],
 [24400,4300,0,3600,15],[37000,7400,0,5400,17],[62000,13500,0,7200,20],
 [97000,23100,6200,14400,22],[154000,39000,12500,21600,26],[212000,77000,22100,25200,28],
 [320000,151000,40000,28800,28],[460000,276000,79000,36000,34],
 [660000,510000,155000,43200,40],[1080000,840000,310000,50400,46],
 [1590000,1430000,620000,57600,54],[2020000,1890000,1200000,64800,58],
 [2830000,2580000,1690000,72000,60],[3200000,3130000,2460000,86400,61],
 [3400000,3600000,3350000,100800,66],[3700000,4430000,4100000,108000,68],
 [4320000,5080000,4700000,115200,70],[4970000,5840000,5410000,122400,72],
 [5710000,6720000,6220000,129600,74],[6570000,7730000,7150000,136800,76]
];
const harbourTrail=[[38.2,34.5],[41.1,34.5],[44.5,36.2],[46.5,39.7],[50.6,41.2],[harbourShore-.5,45.45]];
const coastalHarbourTrail=[[30.25,49.5],[33.6,49.4],[36.7,48.4],[40.6,46.1],[44.6,44.1],[48.7,43.2],harbourTrail.at(-1)];
function trailDistances(points){
  const distances=new Float32Array(N*N);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    let nearest=Infinity;
    for(let i=1;i<points.length;i++){
      const [a,b]=points[i-1],[d,e]=points[i],dx=d-a,dy=e-b;
      const t=Math.max(0,Math.min(1,((x+.5-a)*dx+(y+.5-b)*dy)/(dx*dx+dy*dy)));
      nearest=Math.min(nearest,Math.hypot(x+.5-a-t*dx,y+.5-b-t*dy));
    }
    distances[y*N+x]=nearest;
  }
  return distances;
}
const inlandTrailDistance=trailDistances(harbourTrail),coastalTrailDistance=trailDistances(coastalHarbourTrail);
const inlandVillageOrigin=[19,19],coastalVillageOrigin=[11,34],starterHallPlot=[11,10];
const coastalHallStart=starterHallPlot.map((value,axis)=>value+coastalVillageOrigin[axis]);
const coastalHallCenter=coastalHallStart.map(value=>value+types.hq.size/2);
const newHeadquartersStart=[25,42];
function villageOrigin(){return renderedVillage().coastalStart?coastalVillageOrigin:inlandVillageOrigin;}
function villageLanes(x,y,[originX,originY]){
 const a=x-originX,b=y-originY;
 return (a===10||a===14||b===12||b===15)&&a>5&&a<20&&b>5&&b<21;
}
function pathLine([x,y],[endX,endY]){
 const cells=[[x,y]],dx=endX-x,dy=endY-y,nx=Math.abs(dx),ny=Math.abs(dy);
 for(let ix=0,iy=0;ix<nx||iy<ny;){
  if((2*ix+1)*ny<=(2*iy+1)*nx&&ix<nx){x+=Math.sign(dx);ix++;}
  else{y+=Math.sign(dy);iy++;}
  cells.push([x,y]);
 }
 return cells;
}
function defaultVillagePaths(origin,trail){
 const paths=new Set();
 if(origin)for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  if(land(x,y)===2&&villageLanes(x,y,origin))paths.add(x+','+y);
 }
 const waypoints=trail.map(point=>point.map(Math.floor));
 for(let i=1;i<waypoints.length;i++)for(const [x,y] of pathLine(waypoints[i-1],waypoints[i])){
  if(land(x,y))paths.add(x+','+y);
 }
 return paths;
}
const inlandPaths=defaultVillagePaths(inlandVillageOrigin,harbourTrail);
const coastalPaths=defaultVillagePaths(coastalVillageOrigin,coastalHarbourTrail);
const starterPaths=defaultVillagePaths(null,[[20,51],[21,51],[21,47],[26,47],[26,45],[26,49],...coastalHarbourTrail]);
let savedPathList,savedPathTiles;
function savedVillagePaths(){
 if(!state.paths)return state.coastalStart?coastalPaths:inlandPaths;
 if(savedPathList!==state.paths){savedPathList=state.paths;savedPathTiles=new Set(savedPathList);}
 return savedPathTiles;
}
function villagePaths(){return friendScene?.paths??editSession?.paths??savedVillagePaths();}
const pathMaterials=Object.freeze({dirt:'Dirt trail',cobble:'Cobblestone'});
// Retain retired tags when loading and saving old layouts. Their surface is dirt.
const savedPathMaterials=new Set(['cobble','slabs','timber']);
function effectivePathMaterial(material){return material==='cobble'?'cobble':'dirt';}
const emptyPathStyles=Object.freeze({});
function savedPathStyles(){return state.pathStyles??emptyPathStyles;}
function villagePathStyles(){return friendScene?friendScene.village.pathStyles??emptyPathStyles:editSession?.pathStyles??savedPathStyles();}
function normalizePathStyles(raw,paths){
 const styles={};
 if(raw&&typeof raw==='object'&&!Array.isArray(raw))for(const key of paths??[]){
  const material=raw[key];
  if(savedPathMaterials.has(material))styles[key]=material;
 }
 return styles;
}
function isPath(x,y){return villagePaths().has(x+','+y);}
function normalizePaths(raw){
 if(!Array.isArray(raw))return undefined;
 const paths=new Set();
 for(const key of raw){
  const match=typeof key==='string'&&/^(\d{1,2}),(\d{1,2})$/.exec(key);
  if(!match)continue;
  const x=Number(match[1]),y=Number(match[2]);
  if(land(x,y))paths.add(x+','+y);
 }
 return [...paths];
}
function worldBuildings(){return friendScene?friendScene.village.buildings:editSession?editSession.draft:state.buildings;}
function markWorld(){worldRevision++;occupancyStamp='';dirty=true;}
function syncLookups(){clearedLookup=new Set(state.cleared);occupancyStamp='';}
function at(x,y){if(friendScene)return friendScene.occupancy.get(x+','+y);const stamp=worldRevision+':'+(editSession?.revision||0);if(stamp!==occupancyStamp){occupancyStamp=stamp;occupancyCache=new Map();for(const b of worldBuildings())if(!b.stored)for(let i=0;i<types[b.type].size;i++)for(let j=0;j<types[b.type].size;j++)occupancyCache.set((b.x+i)+','+(b.y+j),b);}return occupancyCache.get(x+','+y);}
const retiredStarterSites=[['forge',11,19],['statue',13,13]];
function formerStarterBuildings([originX,originY]=coastalVillageOrigin){
 const list=[['cottage',7,12],['cottage',11,6],['hq',...starterHallPlot],['mine',7,9],['quarry',15,7],['lumber',8,15],['barracks',13,16],['farm',17,13],['tower',16,10],['cannon',10,14],['mortar',15,13],['windmill',17,16],...retiredStarterSites];
 const formerStock={mine:144,quarry:84,lumber:108,farm:108};
 const result=list.flatMap(([type,x,y],i)=>activeBuildingType(type)?[{id:'b'+(i+1),type,x:originX+x,y:originY+y,l:1,r:0,storedYield:formerStock[type]||0,lastProducedAt:Date.now()}]:[]);
 for(const [i,[x,y]] of [[6,12],[6,13],[6,14],[6,15],[6,16],[6,17],[7,17],[8,17],[9,17]].entries()){
  result.push({id:'b'+(list.length+i+1),type:'wall',x:originX+x,y:originY+y,l:1,r:0,storedYield:0});
 }
 return result;
}
function starterBuildings(){
 const now=Date.now();
 return [
  ['b1','cottage',18,46],['b3','hq',...newHeadquartersStart],['b6','lumber',19,49,25],
  ['b9','tower',22,46]
 ].map(([id,type,x,y,storedYield=0])=>({id,type,x,y,l:1,r:0,storedYield,lastProducedAt:now}));
}
function playerLevel(){return playerLevelFromXp(state.playerXp);}
function buildingXp(type,upgrading=false){return (types[type].wall?1:10)*(upgrading?2:1);}
function grantBuildingXp(type,upgrading=false,count=1){
 creditPlayerExperience(state,count*buildingXp(type,upgrading));
}
function estimateBuildingXp(buildings){
 const remainingStarters=new Map();
 for(const {type} of formerStarterBuildings())remainingStarters.set(type,(remainingStarters.get(type)||0)+1);
 let xp=0;
 for(const b of buildings){
  if(b.buildEndsAt&&!b.upgradeTo)continue;
  const starterCount=remainingStarters.get(b.type)||0;
  if(starterCount)remainingStarters.set(b.type,starterCount-1);
  else xp+=buildingXp(b.type);
  xp+=(currentBuildingStatLevel(b)-1)*buildingXp(b.type,true);
 }
 return xp;
}
function fresh(){const buildings=starterBuildings();return {schema:11,troopBalance:troopBalanceRevision,productionRevision:PRODUCTION_REVISION,buildingProgressionRevision:BUILDING_PROGRESSION_REVISION,coastalStart:true,profile:{...defaultVillageProfile},playerXp:0,medals:medalProgress(),claimedRanks:[],res:{gold:650,wood:500,stone:0,wheat:0,iron:0,gems:10},level:1,troops:0,cleared:[],paths:[...starterPaths],buildings,landingCraft:[{berth:1,l:1,squad:{type:'infantry',count:landingSquadCapacity('infantry',1),paid:0}}],gunboat:{l:1},elemental:normalizeElementalProgress(),archipelago:normalizeArchipelago(null,buildings,Date.now()),activityLog:[],landmarkSite:landmarkSite(buildings),nextId:Math.max(...buildings.map(b=>Number(b.id.slice(1))))+1,lastTick:Date.now(),dailyQuests:null,dailyReward:null,marketplace:null,claimedGoals:[],pendingMilestones:[],stats:{treesCleared:0,outskirtsCleared:0,wallsBuilt:0}};}
function normalizeDailyReward(raw){
 if(!Number.isInteger(raw?.day)||raw.day<0||raw.day>=100000000||!Number.isSafeInteger(raw.gold)||raw.gold<1)return null;
 return {day:raw.day,gold:raw.gold};
}
function normalizeJobCost(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return;
 const entries=Object.entries(value);
 if(entries.every(([key,amount])=>resourceKeys.includes(key)&&Number.isSafeInteger(amount)&&amount>=0&&amount<=1e12))
  return Object.fromEntries(entries);
}
function normalizeLandingCraft(raw,now,headquarters,resources,savedBalance){
 if(!Array.isArray(raw))return [];
 const oldRoster=landingTroopRoster(savedBalance);
 return harbourBerths.flatMap(({id})=>{
  const craft=raw.find(value=>value?.berth===id);
  if(!craft)return [];
  const level=landingCraftLevel(craft,headquarters,savedBalance),clean={berth:id,l:level};
  if(Number.isFinite(craft.buildEndsAt)&&craft.buildEndsAt>0&&craft.buildEndsAt<=now+MAX_CONSTRUCTION_LOOKAHEAD){
   clean.buildEndsAt=craft.buildEndsAt;
   // Original saves only recorded the deadline of the three-second harbour job.
   clean.jobDuration=Number.isFinite(craft.jobDuration)&&craft.jobDuration>0
    ?Math.min(craft.jobDuration,MAX_CONSTRUCTION_LOOKAHEAD):3000;
   const target=landingCraftUpgradeTarget(craft,level);
   if(target)clean.upgradeTo=target;
   const paid=normalizeJobCost(craft.jobCost);
   if(paid)clean.jobCost=paid;
  }
  const squad=craft.squad,oldTroop=squad&&Object.hasOwn(oldRoster,squad.type)?oldRoster[squad.type]:null;
  if((!clean.buildEndsAt||clean.upgradeTo)&&oldTroop&&Number.isSafeInteger(squad.count)&&squad.count>0){
   const readyLevel=clean.upgradeTo&&clean.buildEndsAt<=now?clean.upgradeTo:level;
   const troop=Object.hasOwn(landingTroops,squad.type)?landingTroops[squad.type]:null;
   const count=troop&&troop.unlock<=headquarters?Math.min(squad.count,landingSquadCapacity(squad.type,readyLevel)):0;
   // Saved Riflemen may still carry credit at the previous rate.
   const paidPerTroop=Math.max(oldTroop.gold,landingTroopRoster(1)[squad.type]?.gold??0);
   const oldPaid=Number.isSafeInteger(squad.paid)?Math.max(0,Math.min(squad.paid,squad.count*paidPerTroop)):0;
   const paid=count===squad.count?oldPaid:Math.floor(oldPaid/squad.count*count);
   resources.gold=Math.min(1e12,resources.gold+oldPaid-paid);
   if(count)clean.squad={type:squad.type,count,paid};
  }
  if(!clean.squad&&typeof craft.lastTroopType==='string'&&Object.hasOwn(landingTroops,craft.lastTroopType))
   clean.lastTroopType=craft.lastTroopType;
  refillLandingCraft(clean,headquarters,now);
  return [clean];
 });
}
function normalizeResearchJob(job,raw,now){
 if(!job||job.endsAt>now+MAX_CONSTRUCTION_LOOKAHEAD)return null;
 const {type,endsAt}=job,duration=raw?.jobDuration;
 return {type,endsAt,...(Number.isSafeInteger(duration)&&duration>0&&duration<=MAX_CONSTRUCTION_LOOKAHEAD?{jobDuration:duration}:{})};
}
function normalizeGunboat(raw,now,progress){
 const l=Number.isInteger(raw?.l)?Math.max(1,Math.min(raw.l,progress+1,gunboatMaxLevel)):1;
 const abilityLevels=readyGunboatAbilityLevels({abilityLevels:raw?.abilityLevels},progress,now);
 const abilityResearch=normalizeResearchJob(gunboatResearchTarget({abilityLevels,abilityResearch:raw?.abilityResearch},progress),raw?.abilityResearch,now);
 const equipment={...(Object.keys(abilityLevels).length?{abilityLevels}:{}),
  ...(abilityResearch?{abilityResearch}:{})};
 const upgradeTo=raw?.l===l&&gunboatUpgradeTarget(raw,progress);
 if(!upgradeTo||raw.buildEndsAt>now+MAX_CONSTRUCTION_LOOKAHEAD)return {l,...equipment};
 const paid=normalizeJobCost(raw.jobCost);
 const jobDuration=Number.isFinite(raw.jobDuration)&&raw.jobDuration>0
  ?Math.min(raw.jobDuration,MAX_CONSTRUCTION_LOOKAHEAD)
  :Math.max(raw.buildEndsAt-now,gunboatUpgrades[l-1][3]*1000);
 return {l,...equipment,upgradeTo,buildEndsAt:raw.buildEndsAt,jobDuration,...(paid?{jobCost:paid}:{})};
}
function normalizeTroopUpgrades(raw,now,progress){
 const troopLevels=readyTroopLevels({troopLevels:raw.troopLevels},progress,now);
 const job=normalizeResearchJob(troopResearchTarget({troopLevels,troopResearch:raw.troopResearch},progress),raw.troopResearch,now);
 return {
  ...(Object.keys(troopLevels).length?{troopLevels}:{}),
  ...(job?{troopResearch:job}:{})
 };
}
function applySharedDefenseLevels(buildings,levels){
 for(const b of buildings)if(!b.upgradeTo&&levels[b.type]>b.l)b.l=levels[b.type];
}
function normalizeDefenseUpgrades(raw,buildings,now,progress){
 const defenseLevels=sharedDefenseLevels({buildings,defenseLevels:raw.defenseLevels});
 const research=defenseResearchTarget({defenseLevels,defenseResearch:raw.defenseResearch});
 applySharedDefenseLevels(buildings,defenseLevels);
 return {
  ...(Object.keys(defenseLevels).length?{defenseLevels}:{}),
  ...(research&&defenseResearchHeadquarters(research.type,research.level)<=progress&&research.endsAt<=now+MAX_CONSTRUCTION_LOOKAHEAD?
   {defenseResearch:normalizeResearchJob(research,raw.defenseResearch,now)}:{})
 };
}
const creativeStorageCap=1_000_000;
// Keep aligned with the cloud save validator so every buildable layout can be saved.
const villageStructureLimit=1200;
// Layout slots store only building IDs and positions. The low 13 bits are
// the grid tile plus rotation; 12-digit IDs still fit a safe JS integer.
const baseLayoutSlots=3,baseLayoutGrid=N*N,baseLayoutStride=baseLayoutGrid*2,baseLayoutMaxId=999_999_999_999;
function encodeBaseLayoutBuilding({id,x,y,r}){
 return Number(id.slice(1))*baseLayoutStride+x*N+y+(r===1?baseLayoutGrid:0);
}
function decodeBaseLayoutBuilding(value){
 const local=value%baseLayoutStride,tile=local%baseLayoutGrid;
 return {id:'b'+Math.floor(value/baseLayoutStride),x:Math.floor(tile/N),y:tile%N,r:Number(local>=baseLayoutGrid)};
}
function normalizeBaseLayouts(raw){
 if(!Array.isArray(raw))return undefined;
 const slots=Array.from({length:baseLayoutSlots},(_,i)=>{
  const v=raw[i];
  if(!Array.isArray(v)||(v.length!==4&&v.length!==5))return null;
  const [name,stamp,buildings,paths,rawStyles]=v;
  if(typeof name!=='string'||!name.trim()||name.length>28||/[\u0000-\u001f\u007f]/.test(name)||
     !Number.isSafeInteger(stamp)||stamp<=0||!Array.isArray(buildings)||!buildings.length||buildings.length>villageStructureLimit||
     !Array.isArray(paths)||paths.length>baseLayoutGrid)return null;
  const ids=new Set();
  for(const value of buildings){
   if(!Number.isSafeInteger(value)||value<baseLayoutStride||Math.floor(value/baseLayoutStride)>baseLayoutMaxId)return null;
   const id=Math.floor(value/baseLayoutStride);
   if(ids.has(id))return null;
   ids.add(id);
  }
  if(paths.some(tile=>!Number.isInteger(tile)||tile<0||tile>=baseLayoutGrid))return null;
  const styles=normalizePathStyles(rawStyles,paths.map(tile=>Math.floor(tile/N)+','+tile%N));
  return [name.trim(),stamp,[...buildings],[...new Set(paths)],...(Object.keys(styles).length?[styles]:[])];
 });
 return slots.some(Boolean)?slots:undefined;
}
function validateVillage(raw,legacy=false,creative=false){
 if(!raw||!raw.res||!Array.isArray(raw.buildings)||raw.buildings.length<1||raw.buildings.length>villageStructureLimit||!Array.isArray(raw.cleared))return null;
 const revision=Number.isInteger(raw.productionRevision)?raw.productionRevision:0;
 const progressionRevision=Number.isInteger(raw.buildingProgressionRevision)?raw.buildingProgressionRevision:0;
 const res={};
 for(const key of resourceKeys){
  const newResource=(key==='wheat'&&revision<2)||(key==='iron'&&revision<3);
  const value=newResource?(raw.res[key]??0):raw.res[key];
  if(!Number.isFinite(value)||value<0||(key!=='gems'&&value>1e12))return null;
  res[key]=Math.floor(value);
 }
 const buildings=[],used=new Set(),released=[],ids=new Set();let hq=null,nextId=1;const now=Date.now();
 for(const value of raw.buildings){
  if(!value||typeof value.type!=='string'||!Object.hasOwn(types,value.type)||!Number.isInteger(value.x)||!Number.isInteger(value.y)||!Number.isInteger(value.l)||value.l<1||value.l>MAX_BUILDING_LEVEL)return null;
  const b={id:legacy?'b'+nextId:typeof value.id==='string'&&/^b\d+$/.test(value.id)?value.id:'b'+nextId,type:value.type,x:value.x+(legacy?19:0),y:value.y+(legacy?19:0),l:value.l,r:value.r===1?1:0,storedYield:Math.max(0,Math.min(1e7,Number.isFinite(value.storedYield)?Math.floor(value.storedYield):0)),lastProducedAt:Number.isFinite(value.lastProducedAt)?Math.min(now,value.lastProducedAt):now};
  if(ids.has(b.id))return null;ids.add(b.id);nextId=Math.max(nextId,Number(b.id.slice(1))+1);
  const size=types[b.type].size;if(b.x<0||b.y<0||b.x+size>N||b.y+size>N)return null;
  const originalType=types[b.type],retired=originalType.retired;
  if(value.stored===true&&canPersistBuildingStorage(value))b.stored=true;
  if(!b.stored)for(let i=0;i<size;i++)for(let j=0;j<size;j++){const x=b.x+i,y=b.y+j,key=x+','+y;if(used.has(key)||land(x,y)!==2)return null;used.add(key);if(retired)released.push(key);}
  if(b.type==='hq'){if(hq)return null;hq=b;}
  let previous=revision<1||retired?formerOutput[b.type]:null;
  if((b.type==='farm'&&revision<2)||(b.type==='quarry'&&revision>=1&&revision<4)||(b.type==='market'&&revision<5))previous='gold';
  if(previous){
    // Credit inventory earned before the production change in its original material.
    res[previous]=Math.min(1e12,res[previous]+b.storedYield);
    b.storedYield=0;
    b.lastProducedAt=now;
  }
  if(retired)continue;
  if(originalType.statueElement){
   const statue=normalizeStatue(value.statue);
   if(!statue||statue.element!==originalType.statueElement||buildings.some(other=>other.statue?.id===statue.id))continue;
   b.statue=statue;b.l=statue.tier+1;buildings.push(b);continue;
  }
  b.type=originalType.replacedBy||b.type;
  const cap=buildingLevelCap(b.type),upgrade=Number.isInteger(value.upgradeTo);
  const timed=Number.isFinite(value.buildEndsAt)&&value.buildEndsAt>0&&value.buildEndsAt<=now+MAX_CONSTRUCTION_LOOKAHEAD;
  const headquarters=b.type==='hq';
  if(headquarters&&value.l>savedHeadquartersCap(progressionRevision))return null;
  const previousCap=progressionRevision<1&&Object.hasOwn(buildingModelLevels,b.type)?MAX_BUILDING_LEVEL:
   progressionRevision===1?firstProgressionCaps[b.type]:undefined;
  const previousStats=previousCap?progressionStatLevel(b.l,previousCap):undefined;
  b.l=headquarters?savedHeadquartersLevel(b.l,progressionRevision):previousCap?compressBuildingLevel(b.type,previousStats):Math.min(b.l,cap);
  let target=value.upgradeTo;
  if(headquarters&&progressionRevision===3&&upgrade){
   target=target===value.l+1?savedHeadquartersLevel(target,progressionRevision):undefined;
   if(timed&&target&&Number.isInteger(value.workFromStatLevel)&&value.workFromStatLevel>b.l&&value.workFromStatLevel<target)
    b.l=value.workFromStatLevel;
  }else if(previousCap&&upgrade){
   if(timed&&target===value.l+1&&target<=previousCap){
    // Keep the paid upgrade going to the tier that includes its old benefits.
    const targetStats=progressionStatLevel(target,previousCap);
    target=compressBuildingLevel(b.type,targetStats);
    b.l=target-1;
   }else target=undefined;
  }
  const validUpgrade=upgrade&&target<=cap&&(target===b.l+1||
   headquarters&&progressionRevision>=3&&validHeadquartersUpgrade(b.l,target));
  if(!originalType.storableTree&&timed&&(!upgrade||validUpgrade)){
   b.buildEndsAt=value.buildEndsAt;
   if((b.type==='wall'||Object.hasOwn(mineRules,b.type))&&!upgrade&&!legacy&&typeof value.wallBuildGroup==='string'&&/^b\d+$/.test(value.wallBuildGroup))
    b.wallBuildGroup=value.wallBuildGroup;
   const paid=normalizeJobCost(value.jobCost);
   if(paid)b.jobCost=paid;
   b.jobStartedAt=Number.isFinite(value.jobStartedAt)?value.jobStartedAt:now;
   b.jobDuration=Number.isFinite(value.jobDuration)?Math.max(0,value.jobDuration):Math.max(1,value.buildEndsAt-now);
   if(validUpgrade){
    b.upgradeTo=target;
    // Keep earned benefits while work on a former penultimate level finishes.
    const workFrom=value.workFromStatLevel??previousStats;
    if(!headquarters&&Number.isInteger(workFrom)&&workFrom>buildingStatLevel(b.type,b.l)&&workFrom<buildingStatLevel(b.type,target)){
     b.workFromStatLevel=workFrom;
    }
   }
  }
  buildings.push(b);
 }
 if(!hq)return null;
 const clearedKeys=new Set(),offset=legacy?19:0;
 for(const key of raw.cleared){
  const match=typeof key==='string'&&/^(bush:)?(\d{1,2}),(\d{1,2})$/.exec(key);
  if(!match||(legacy&&match[1]))continue;
  const x=Number(match[2])+offset,y=Number(match[3])+offset;
  if(x<N&&y<N)clearedKeys.add((match[1]||'')+x+','+y);
 }
 // A migrated village owns its existing cleared foundations. New forest
 // generation must never grow a tree beneath a preserved v10 building.
 for(const key of legacy?used:released)clearedKeys.add(key);
 const cleared=[...clearedKeys];
 if(creative)for(const key of resourceKeys)res[key]=Math.min(creativeStorageCap,res[key]);
 const capacity=buildings.reduce((n,b)=>n+(types[b.type].troops||0)*currentBuildingStatLevel(b),0);
 // Keep guards already trained in retired camps. Only Barracks can open new spaces.
 const oldLimit=raw.buildings.some(b=>b.type==='armycamp')?capacity+4*20*25:
  Number.isSafeInteger(raw.retainedGuards)?Math.min(raw.retainedGuards,2250):0;
 const troops=Number.isFinite(raw.troops)?Math.max(0,Math.min(Math.max(capacity,oldLimit),Math.floor(raw.troops))):0;
 const stats={};for(const k of ['treesCleared','wallsBuilt'])stats[k]=Math.max(0,Math.floor(Number(raw.stats?.[k])||0));
 // Keep the lifetime milestones for existing villages alongside their daily board.
 stats.outskirtsCleared=Number(raw.stats?.outskirtsCleared>0||raw.stats?.regionsClaimed>0);
 const archipelago=normalizeArchipelago(raw.archipelago,buildings,now,progressionRevision,creative);
 const priorXp=Number.isSafeInteger(raw.playerXp)&&raw.playerXp>=0?raw.playerXp:estimateBuildingXp(buildings);
 const playerXp=Math.min(Number.MAX_SAFE_INTEGER,priorXp+(raw.archipelago?.raidExperience===true?0:legacyArchipelagoExperience(archipelago)));
 const claimedGoals=Array.isArray(raw.claimedGoals)?raw.claimedGoals.filter(id=>legacyQuestRewards.has(id)):[];
 const hqProgress=currentBuildingStatLevel(hq);
 const deckProgress=creative?MAX_BUILDING_LEVEL:hq.upgradeTo&&hq.buildEndsAt<=now?buildingStatLevel('hq',hq.upgradeTo):hqProgress;
 const landingCraft=normalizeLandingCraft(raw.landingCraft,now,deckProgress,res,raw.troopBalance??0);
 const pendingMilestones=migrateLegacyQuestRewards(raw,hqProgress,stats,claimedGoals);
 const paths=legacy?undefined:normalizePaths(raw.paths),pathStyles=legacy?{}:normalizePathStyles(raw.pathStyles,paths),baseLayouts=legacy?undefined:normalizeBaseLayouts(raw.baseLayouts);
 const rewardBoosts=Object.fromEntries(['resources','troopDamage','troopHealth'].filter(key=>!creative&&Number.isSafeInteger(raw.rewardBoosts?.[key])&&raw.rewardBoosts[key]>0).map(key=>[key,raw.rewardBoosts[key]]));
 return {schema:11,rewardBoosts,troopBalance:troopBalanceRevision,productionRevision:PRODUCTION_REVISION,buildingProgressionRevision:BUILDING_PROGRESSION_REVISION,coastalStart:!legacy&&raw.coastalStart===true,profile:normalizeVillageProfile(raw.profile),playerXp,medals:medalProgress(raw.medals,now),claimedRanks:normalizeClaimedRanks(raw.claimedRanks),res,buildings,cleared,...(paths?{paths}:{}),...(Object.keys(pathStyles).length?{pathStyles}:{}),...(baseLayouts?{baseLayouts}:{}),landingCraft,gunboat:normalizeGunboat(raw.gunboat,now,deckProgress),...normalizeTroopUpgrades(raw,now,deckProgress),...normalizeDefenseUpgrades(raw,buildings,now,deckProgress),elemental:normalizeElementalProgress(raw.elemental,buildings,now),archipelago,activityLog:normalizeActivityLog(raw.activityLog),landmarkSite:landmarkSite(buildings,raw.landmarkSite),level:hq.l,troops,...(troops>capacity?{retainedGuards:troops}:{}),nextId:Math.max(nextId,Number.isInteger(raw.nextId)?raw.nextId:1),lastTick:Number.isFinite(raw.lastTick)?Math.min(now,raw.lastTick):now,dailyQuests:normalizeDailyQuests(raw.dailyQuests,now),dailyReward:normalizeDailyReward(raw.dailyReward),marketplace:normalizeMarketplace(raw.marketplace,now),...(raw.marketItems&&!creative?{marketItems:normalizeMarketItems(raw.marketItems,now)}:{}),claimedGoals,pendingMilestones,stats};
}
if(!serverVillage){
 let rawSave=null;
 try{
  rawSave=localStorage.getItem(SAVE);let legacy=false;
  if(!rawSave){rawSave=localStorage.getItem('frontier-strategy-v10')||localStorage.getItem('frontier-strategy-v09');legacy=!!rawSave;}
  if(rawSave)state=validateVillage(JSON.parse(rawSave),legacy);
  if(rawSave&&!state)localStorage.setItem(SAVE+'-recovery',rawSave);
 }catch{if(rawSave)try{localStorage.setItem(SAVE+'-recovery',rawSave);}catch{}}
}
if(!state)state=fresh();
syncLookups();
function canPersistBuildingStorage(building){
 const type=types[building?.type];
 return !!type&&building.type!=='hq'&&!type.statueElement&&!building.statue&&!type.retired&&!building.buildEndsAt&&!building.upgradeTo;
}
function foundationKeys(buildings){
  const keys=new Set();
  for(const {type,x,y,stored} of buildings){
    if(stored)continue;
    const size=types[type].size;
    for(let i=0;i<size;i++)for(let j=0;j<size;j++)keys.add((x+i)+','+(y+j));
  }
  return keys;
}
function thinForest(trees,planted=new Map()){
  const rank=tree=>rand(tree.x,tree.y,463)+(tree.size==='ancient'?.15:0);
  trees.sort((a,b)=>rank(b)-rank(a));
  const neighbours=(x,y)=>[[x-1,y],[x+1,y],[x,y-1],[x,y+1]].map(([a,b])=>planted.get(a+','+b)).filter(Boolean);
  for(const tree of trees){
    const beside=neighbours(tree.x,tree.y);
    if(beside.length&&(beside.length>1||tree.size==='ancient'||beside[0].size==='ancient'||neighbours(beside[0].x,beside[0].y).length))continue;
    planted.set(tree.id,tree);
  }
  return [...planted.values()];
}
function islandObstacles(){
  const trees=[],rocks=[];
  // Preserve the original forest clearance around the retired starter footprints.
  const [inlandX,inlandY]=inlandVillageOrigin;
  const retiredPlots=retiredStarterSites.map(([type,x,y])=>({type,x:inlandX+x,y:inlandY+y}));
  const inlandPlots=foundationKeys(formerStarterBuildings(inlandVillageOrigin).concat(retiredPlots));
  for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){
    if(land(x,y)!==2||inlandPlots.has(x+','+y)||villageLanes(x,y,inlandVillageOrigin))continue;
    const core=x>=24&&x<40&&y>=24&&y<40,distance=Math.hypot(x-32,y-32),shorePath=inlandTrailDistance[y*N+x];
    const kind=rand(x,y,5),rock=kind<.065;
    const density=core?(distance>7?.36:distance>5?.18:.065):rock?.84:.61;
    const glade=Math.min(1,.19+Math.hypot((x-43.7)*.87,y-30.2)/8.1);
    const meadow=Math.min(1,Math.max(0,(shorePath-.88)/6.25))*glade;
    if(rand(x,y,2)>=density*meadow)continue;
    const variant=1+Math.floor(rand(x,y,307)*3),age=rand(x,y,8),size=age<.18?'ancient':age<.48?'young':'mature';
    const node={id:x+','+y,x,y,type:rock?'rock':kind<.42?'pine':'tree',variant,size};
    (rock?rocks:trees).push(node);
  }
  // Thin the original forest in a fixed order. Saved clearings and foundations
  // keep their coordinates, and chopping a tree never changes its neighbours.
  const originalForest=thinForest(trees);
  // Open the approach after thinning so the coastal clearing cannot create new blockers.
  const formerRadarPlot={type:'radar',x:22,y:42};
  const formerGoldStoragePlot={type:'goldstorage',x:23,y:48};
  const coastalPlots=foundationKeys([...formerStarterBuildings(),...starterBuildings(),formerRadarPlot,formerGoldStoragePlot]);
  const [hallX,hallY]=coastalHallStart;
  function outsideCoastalClearing({id,x,y}){
    const distance=Math.hypot(x-hallX-2,y-hallY-3);
    return !isLandingApproach(x,y)&&!coastalPlots.has(id)&&!villageLanes(x,y,coastalVillageOrigin)&&coastalTrailDistance[y*N+x]>=1.1&&
      southwestBeachWeight(x,y)<=WESTERN_BEACH_EDGE&&distance>=5+rand(x,y,1047)*3;
  }
  const standingTrees=originalForest.filter(outsideCoastalClearing),standingRocks=rocks.filter(outsideCoastalClearing);
  const occupied=new Set([...standingTrees,...standingRocks].map(node=>node.id)),regrowth=[];
  for(let y=19;y<45;y++)for(let x=19;x<45;x++){
    const id=x+','+y,edge=Math.hypot(x-31.5,y-31.5);
    const density=.76*Math.max(0,Math.min(1,(13-edge)/5));
    if(rand(x,y,826)>=density||occupied.has(id)||coastalPaths.has(id)||land(x,y)!==2||!outsideCoastalClearing({id,x,y}))continue;
    const age=rand(x,y,8),size=age<.18?'ancient':age<.48?'young':'mature';
    regrowth.push({id,x,y,type:rand(x,y,5)<.42?'pine':'tree',variant:1+Math.floor(rand(x,y,307)*3),size,inlandRegrowth:true});
  }
  const forest=thinForest(regrowth,new Map(standingTrees.map(tree=>[tree.id,tree])));
  return [...standingRocks,...forest].sort((a,b)=>a.y-b.y||a.x-b.x);
}
function islandBushes(){
  const bushes=[];
  for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){
    const index=y*N+x;
    if(land(x,y)!==2||villageLanes(x,y,inlandVillageOrigin)||villageLanes(x,y,coastalVillageOrigin)||
      Math.min(inlandTrailDistance[index],coastalTrailDistance[index])<.77||
      isLandingApproach(x,y)||southwestBeachWeight(x,y)>WESTERN_BEACH_EDGE||rand(x,y,1001)<=.94)continue;
    bushes.push({id:'bush:'+x+','+y,x,y,type:'shrub',variant:1+Math.floor(rand(x,y,1066)*3),scale:.82+rand(x,y,1071)*.23});
  }
  return bushes;
}
const nodes=islandObstacles(),nodeMap=new Map([...nodes,...islandBushes()].map(node=>[node.id,node]));
// Existing coastal saves may already have built on the former clearing.
if(state.coastalStart){
  const developed=foundationKeys(state.buildings);
  for(const id of state.paths||[])developed.add(id);
  for(const id of developed)if(nodeMap.get(id)?.inlandRegrowth&&!clearedLookup.has(id)){
    state.cleared.push(id);
    clearedLookup.add(id);
  }
}
// Terrain blockers use coordinate keys. Bushes can be cleared or built over.
function nodeAt(x,y){return obstacleById(x+','+y);}
function obstacleById(id){
  const n=nodeMap.get(id);
  if(!n||(friendScene?.cleared??clearedLookup).has(id)||landmarkAt(n.x,n.y)||at(n.x,n.y))return;
  if(n.inlandRegrowth&&!renderedVillage().coastalStart)return;
  if(n.type==='shrub'&&(isPath(n.x,n.y)||nodeAt(n.x,n.y)))return;
  return n;
}
function treeDistance(n){
  const [x,y]=state.coastalStart?coastalHallCenter:[N/2,N/2];
  return Math.hypot(n.x+.5-x,n.y+.5-y);
}
function treePrice(n){
  const {coastalGold,inlandGold}=treeHarvest[n.size];
  // The island rises inland from its southwest landing shore toward the northeast.
  const inlandShare=Math.max(0,Math.min(1,(n.x-n.y+10)/40));
  return Math.round((coastalGold+(inlandGold-coastalGold)*inlandShare)/25)*25;
}
function obstacleInfo(n,quickClear=false){
  let kind,name,cost,reward;
  if(n.type==='shrub'){
    kind='shrub';name='Wild bush';cost={gold:75};reward={wood:10};
  }else if(n.type==='rock'){
    kind='rock';name='Mossy boulder';cost={gold:650};reward=headquartersAllowsResource('stone',headquartersProgress())?{stone:n.size==='ancient'?60:35}:{};
  }else{
    const age=n.size==='ancient'?'Ancient':n.size==='young'?'Young':'Mature';
    kind='tree';name=age+' '+(n.type==='pine'?'pine':'oak');cost={gold:treePrice(n)};
    reward={wood:treeHarvest[n.size].wood+(n.type==='pine'?0:5)};
  }
  const reason=editSession&&!quickClear?'Save or cancel your layout first':
    !afford(cost)?'Not enough gold':'';
  return {name,cost,reward:earnedResources(reward),allowed:!reason,reason,kind};
}
function save(immediate=true,deferMs=0){
 if(serverVillage){globalThis.CloudVillage?.notify(immediate,deferMs);return true;}
 try{localStorage.setItem(SAVE,JSON.stringify(state));}catch{return false;}
 return true;
}
function toast(text){if(typeof UI!=='undefined')UI.toast(text);}
function poly(ctx,pts,color){ctx.fillStyle=color;ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
function afford(cost){return Object.entries(cost||{}).every(([k,n])=>Object.hasOwn(state.res,k)&&Number.isFinite(n)&&n>=0&&
 (sandboxResources||state.res[k]>=n&&(!n||resourceUnlocked(k))));}
function spend(cost){if(!afford(cost))return false;if(!sandboxResources)for(const[k,n]of Object.entries(cost))state.res[k]-=n;return true;}
function costText(cost){return Object.entries(cost||{}).filter(([,n])=>n>0).map(([k,n])=>n.toLocaleString()+' '+k).join(' · ')||'Free';}
function scaledCost(cost,n){return Object.fromEntries(Object.entries(cost||{}).map(([k,v])=>[k,Math.ceil(v*n)]));}
function storageBuildingCapacity({type,l}){
 const capacities=types[type].capacity;
 return capacities[Math.max(0,Math.min(l,capacities.length)-1)];
}
function resourceUnlocked(resource){return sandboxResources||headquartersAllowsResource(resource,headquartersProgress());}
function producerUnlockLevel(type){return resourceProducerHeadquarters[type]??1;}
function producerUnlocked(type){return sandboxResources||headquartersProgress()>=producerUnlockLevel(type);}
function costAtUnlock(cost,headquarters){
 const result={...cost};
 for(const [resource,amount] of Object.entries(cost)){
  if(headquartersAllowsResource(resource,headquarters))continue;
  result.wood=(result.wood||0)+amount;
  delete result[resource];
 }
 return result;
}
function resourceCaps(){
 if(sandboxResources)return Object.fromEntries(resourceKeys.map(key=>[key,creativeStorageCap]));
 const caps={...headquartersStorage(headquartersProgress()),wheat:20000,gems:Infinity};
 for(const b of state.buildings){
   const type=types[b.type];
   if(b.stored||!type.stores||(b.buildEndsAt&&!b.upgradeTo))continue;
   for(const key of type.stores)caps[key]+=storageBuildingCapacity(b,key);
 }
 for(const resource of Object.keys(resourceHeadquarters))if(!resourceUnlocked(resource))caps[resource]=0;
 return caps;
}
const hourMs=3600000,productionStorageHours=6;
const referenceProducerRates=[120,210,360,580,900,1320,1800,2400,3000,3500,4000];
function productionRateAtStatLevel(type,level){
 if(type==='cottage'){
  const rate=referenceProducerRates[Math.min(level,referenceProducerRates.length)-1];
  return Math.round(rate*1.12**Math.max(0,level-referenceProducerRates.length));
 }
 const base=types[type].rate||0;
 const earlyMultiplier=[1,1.75,3][Math.min(3,level)-1];
 return Math.round(base*earlyMultiplier*1.155**Math.max(0,level-3));
}
function productionRate(type,level,statLevel=buildingStatLevel(type,level)){
 const base=extractionTier(type,level)?.rate??productionRateAtStatLevel(type,statLevel);
 return Math.round(base*statueMultiplier(types[type].yield));
}
function producerCapacity(type,level,statLevel=buildingStatLevel(type,level)){
 const capacity=extractionTier(type,level)?.capacity;
 return capacity?Math.round(capacity*statueMultiplier(types[type].yield)):productionRate(type,level,statLevel)*productionStorageHours;
}
function resourceRates(){
 const rates=Object.fromEntries(resourceKeys.map(key=>[key,0]));
 for(const b of state.buildings){
  const {yield:resource}=types[b.type];
  if(resource&&!b.stored&&!b.buildEndsAt&&producerUnlocked(b.type))rates[resource]+=productionRate(b.type,b.l);
 }
 return rates;
}
// Resource boosts apply at the source of an earning, never to a storage transfer.
function earnedResourceFactor(now=Date.now()){return state.rewardBoosts?.resources>now?2:1;}
function earnedResources(amount,now=Date.now()){
 return earnedResourceFactor(now)===1?amount:Object.fromEntries(Object.entries(amount).map(([key,n])=>[key,n*2]));
}
function resourceProductionCredit(from,now,rate,room){
 const end=state.rewardBoosts?.resources||0,start=end-30*60*1000;
 const boostFrom=Math.max(from,start),boostEnd=Math.min(now,end);
 const boostDuration=Math.max(0,boostEnd-boostFrom);
 const earned=Math.min(Math.floor((now-from+boostDuration)*rate/hourMs),room);
 if(earned<=0)return {earned:0,next:from};
 if(earned===room)return {earned,next:now};
 const baseTime=earned*(hourMs/rate),before=boostFrom-from;
 const next=boostDuration===0||baseTime<=before?from+baseTime:
  baseTime<=before+2*boostDuration?boostFrom+(baseTime-before)/2:from+baseTime-boostDuration;
 return {earned,next:Math.min(now,next)};
}
function addResources(amount){const caps=resourceCaps(),added={};for(const[k,n]of Object.entries(amount)){const add=Math.max(0,Math.min(n,caps[k]-state.res[k]));state.res[k]+=add;added[k]=add;}return added;}
function dailyRewardInfo(now=Date.now(),goldCapacity=resourceCaps().gold){
 const day=dailyQuestDay(now),lastClaim=state.dailyReward;
 const claimed=!!lastClaim&&lastClaim.day>=day;
 const factor=earnedResourceFactor(now);
 const gold=claimed?lastClaim.gold:(500+100*(headquartersProgress()-1)**2)*factor;
 const missingGold=claimed?0:Math.max(0,gold+state.res.gold-goldCapacity);
 return {day,claimed,missingGold,reward:{gold,gems:claimed?3:3*factor},resetAt:dailyQuestResetAt(claimed?lastClaim.day:day)};
}
function builderSlots(level){return 1+Math.floor((level-1)/5);}
function villagePopulation(buildings=state.buildings){
 return buildings.filter(b=>{
  const type=types[b.type];
  return !b.stored&&(!b.buildEndsAt||b.upgradeTo)&&activeBuildingType(b.type)&&
   type.category!=='decor'&&!type.wall&&type.plot!==false;
 }).length;
}
const villageJobRoles={lumber:'woodworker',farm:'farmer',mine:'miner',ironmine:'miner',market:'trader'};
function populationJobs(buildings=state.buildings){
 const workplaces=buildings.filter(b=>villageJobRoles[b.type]&&!b.stored&&(!b.buildEndsAt||b.upgradeTo));
 return Object.keys(villageJobRoles).flatMap(type=>workplaces.filter(b=>b.type===type));
}
function buildingStats(b){
 const t=types[b.type],level=currentBuildingStatLevel(b);
 if(t.category==='decor')return {};
 const mine=Object.hasOwn(mineRules,b.type)?mineRules[b.type]:null;
 if(mine)return {mineDamage:mine.damage[level-1],triggerRange:mine.trigger,blastRange:mine.splash,
  ...(mine.stun?{shockDuration:mine.stun[level-1]}:{})};
 if(b.type==='bunker'){
  const vault=vaultTier(b.l);
  return {health:vault.health,vaultGold:vault.gold,vaultMaterials:vault.materials,vaultProtection:vault.protection};
 }
 const defense=t.category==='defense';
 if(defense){
  const weapon=defenseStatsFor(b.type,b.l,statueMultiplier('defenseHealth'),statueMultiplier('defenseDamage'));
  if(weapon)return {health:weapon.health,damage:weapon.damage,range:weapon.reach,
    ...(weapon.minimum?{minimumRange:raidFieldDistance(weapon.minimum)}:{}),
    ...(weapon.splash?{splashRadius:raidFieldDistance(weapon.splash)}:{}),
    ...(weapon.shockDuration?{shockDuration:weapon.shockDuration}:{})};
 }
 const s={health:islandStructureHealth(b.type,b.l,defense?statueMultiplier('defenseHealth'):1)};
 if(b.type==='hq')s.builders=builderSlots(level);
 if(t.yield){s.production=productionRate(b.type,b.l,level);s.capacity=producerCapacity(b.type,b.l,level);}
 if(b.type==='market')s.marketBonusTrades=b.l-1;
 if(b.type==='sculptor')s.statueSlots=b.l+2;
 if(b.type==='statuestorage')s.statueStorage=b.l;
 if(t.stores)s.capacity=storageBuildingCapacity(b);
 if(t.troops)s.troops=t.troops*level;
 return s;
}
function headquartersProgress(){
 const hall=state.buildings.find(b=>b.type==='hq');
 return hall?.l===state.level?currentBuildingStatLevel(hall):headquartersTierProgress(state.level);
}
function constructionHeadquarters(){return sandboxResources?MAX_BUILDING_LEVEL:headquartersProgress();}
function activeBuildingJobs(now=Date.now()){
 const groups=new Set();
 return state.buildings.filter(b=>{
  if(!(b.buildEndsAt>now))return false;
  if(!b.wallBuildGroup)return true;
  const key=b.type+':'+b.wallBuildGroup;
  if(groups.has(key))return false;
  groups.add(key);
  return true;
 });
}
function builderInfo(){
 const now=Date.now(),inProgress=job=>job.buildEndsAt>now;
 const used=activeBuildingJobs(now).length+state.landingCraft.filter(inProgress).length+
  Number(!!state.gunboat&&inProgress(state.gunboat));
 const total=builderSlots(constructionHeadquarters());
 return {used,total,free:Math.max(0,total-used)};
}
function landingCraftAt(berth){return renderedVillage().landingCraft.find(craft=>craft.berth===berth);}
function vesselAt(berth){return berth==='gunboat'?renderedVillage().gunboat:landingCraftAt(berth);}
function landingCraftFull(craft){
 const squad=craft?.squad;
 return squad?.count>0&&squad.count>=landingSquadCapacity(squad.type,landingCraftLevel(craft));
}
const landingRampCloseMs=610,landingRampClosings=new WeakMap();
function beginLandingRampClose(craft){
  if(landingCraftFull(craft))landingRampClosings.set(craft,performance.now());
}
function vesselWorkReason(craft,gunboat){
 if(gunboat)return gunboatResearchTarget(craft,headquartersProgress())?.endsAt>Date.now()?'Ability research in progress':'';
 if(attackPlanActive())return '';
 const started=landingRampClosings.get(craft);
 return started!==undefined&&performance.now()-started<landingRampCloseMs?'Loading troops':'';
}
function landingSquadQuote(craft,type,count){
 const troop=Object.hasOwn(landingTroops,type)?landingTroops[type]:null;
 const max=landingSquadCapacity(type,landingCraftLevel(craft));
 const credit=craft?.squad?.paid||0;
 const sameType=!!troop&&craft?.squad?.type===type;
 const unchanged=sameType&&craft.squad.count===count;
 const reason=!craft?'This berth is empty':editSession?'Save your layout before loading troops':
  craft.buildEndsAt?(craft.upgradeTo?'Landing Craft upgrade in progress':'Construction in progress'):
  unchanged?'Squad is already up to date':
  !troop?'Choose a troop':
  !Number.isSafeInteger(count)?'Choose a valid squad size':
  constructionHeadquarters()<troop.unlock?'Requires Headquarters level '+headquartersTier(troop.unlock):
  count!==max||max===0?max?'This craft loads '+max+' at a time':'Needs '+troop.space+' deck spaces':'';
 const refund=sameType?0:Math.max(0,Math.min(credit,resourceCaps().gold-state.res.gold));
 return {allowed:!reason,reason,refund};
}
function barracksResearchLevel(){
 return Math.max(0,...state.buildings.filter(b=>b.type==='barracks'&&!b.stored&&(!b.buildEndsAt||b.upgradeTo))
  .map(currentBuildingStatLevel));
}
function barracksResearchJob(now=Date.now()){
 const troop=troopResearchTarget(state,constructionHeadquarters());
 if(troop?.endsAt>now)return {...troop,kind:'troop',jobDuration:state.troopResearch.jobDuration};
 const ability=gunboatResearchTarget(state.gunboat,headquartersProgress());
 if(ability?.endsAt>now)return {...ability,kind:'ability'};
 const defense=defenseResearchTarget(state);
 return defense?.endsAt>now?{...defense,kind:'defense',jobDuration:state.defenseResearch.jobDuration}:null;
}
// One-off 15 December event; only newly started upgrades are accelerated.
const instantUpgradeEventStart=Date.UTC(2026,11,15,14);
const instantUpgradeEventEnd=Date.UTC(2026,11,15,14,30);
function instantUpgradeEventActive(now=Date.now()){
 return now>=instantUpgradeEventStart&&now<instantUpgradeEventEnd;
}
function instantDefenceUpgrade(type,now=Date.now()){
 return types[type]?.category==='defense'&&instantUpgradeEventActive(now);
}
function barracksResearchDuration(job){
 if(job.jobDuration)return job.jobDuration;
 if(job.kind==='defense')return upgradeQuote(job.type,job.level-1).seconds*1000;
 const tier=job.kind==='ability'?gunboatAbilityTier(job.type,job.level):troopUpgradeTier(job.type,job.level);
 return (tier?.minutes??0)*60000;
}
function barracksUpgradeActive(now=Date.now()){
 return state.buildings.some(b=>b.type==='barracks'&&b.upgradeTo&&b.buildEndsAt>now);
}
function researchBlocked(cost,now){
 return editSession?'Save your layout before starting research':!barracksResearchLevel()?'Build a Barracks to start research':
  barracksUpgradeActive(now)?'Barracks upgrade in progress':
  barracksResearchJob(now)?'Research in progress':!afford(cost)?(Object.keys(cost).length===1&&'gold' in cost?'Not enough gold':'Not enough resources'):'';
}
function barracksDefenseLevel(type){return state.defenseLevels?.[type]??1;}
function defenseResearchInfo(type,now=Date.now()){
 if(!isBarracksDefense(type))return null;
 const level=barracksDefenseLevel(type),next=upgradeQuote(type,level),hq=constructionHeadquarters();
 const job=defenseResearchTarget(state),pending=job?.endsAt>now?{...job,kind:'defense',jobDuration:state.defenseResearch.jobDuration}:null;
 const locked=hq<types[type].unlock,cost=sandboxResources?{}:next.cost;
 const legacyWork=state.buildings.some(b=>b.type===type&&b.upgradeTo>level&&b.buildEndsAt>now);
 const reason=locked?'Requires Headquarters level '+types[type].unlock:next.maxed?'Maximum level reached':
  hq<next.requiredProgress?'Requires Headquarters level '+next.requiredLevel:
  legacyWork?'An existing upgrade is still in progress':researchBlocked(cost,now);
 return {level,next,pending,locked,cost,reason,allowed:!reason,seconds:sandboxResources||instantDefenceUpgrade(type,now)?0:next.seconds};
}
function troopResearchInfo(type,now=Date.now()){
 if(!Object.hasOwn(landingTroops,type))return null;
 const troop=landingTroops[type],hq=constructionHeadquarters(),barracks=barracksResearchLevel();
 const level=readyTroopLevels(state,hq,now)[type]??1,next=troopUpgradeTier(type,level+1);
 const job=troopResearchTarget(state,hq),pending=job?.endsAt>now?{...job,kind:'troop',jobDuration:state.troopResearch.jobDuration}:null;
 const locked=hq<troop.unlock,cost={gold:sandboxResources?0:next?.gold??0};
 const reason=locked?'Requires Headquarters level '+troop.unlock:!next?'Maximum level reached':
  hq<next.hq?'Requires Headquarters level '+next.hq:
  !sandboxResources&&barracks&&barracks<next.barracks?'Requires Barracks level '+compressBuildingLevel('barracks',next.barracks):
  researchBlocked(cost,now);
 return {level,next,pending,locked,cost,reason,allowed:!reason,seconds:sandboxResources?0:(next?.minutes??0)*60};
}
function gunboatResearchInfo(type,now=Date.now()){
 const boat=state.gunboat,hq=headquartersProgress();
 if(!Object.hasOwn(gunboatAbilities,type)||!boat)return null;
 const level=readyGunboatAbilityLevels(boat,hq,now)[type]??1;
 const current=gunboatAbilityTier(type,level),next=gunboatAbilityTier(type,level+1);
 const job=gunboatResearchTarget(boat,hq),pending=job?.endsAt>now?{...job,kind:'ability'}:null;
 const cost={gold:sandboxResources?0:next?.gold??0};
 const locked=hq<current.hq;
 const reason=locked?'Requires Headquarters level '+current.hq:
  !next?'Maximum level reached':hq<next.hq?'Requires Headquarters level '+next.hq:
  boat.buildEndsAt>now?'Gunboat upgrade in progress':researchBlocked(cost,now);
 return {level,current,next,pending,cost,locked,reason,allowed:!reason,seconds:sandboxResources?0:(next?.minutes??0)*60};
}
// Each pair is the Headquarters level and the total slots it makes available.
const buildingSlotMilestones={
 cottage:[[2,2],[3,3],[7,4],[11,5],[15,6]],
 farm:[[3,2],[6,3],[9,4],[12,5],[15,6],[18,7],[22,8]],
 woodstorage:[[8,2],[14,3]],
 goldstorage:[[7,2],[12,3],[17,4]],
 stonestorage:[[10,2],[16,3]],
 ironstorage:[[13,2],[18,3]],
 tower:[[4,2],[5,3],[8,4],[12,5],[15,6],[22,7]],
 cannon:[[8,2],[10,3],[11,4],[16,5],[19,6]],
 mortar:[[7,2],[12,3],[18,4],[23,5]],
 machinegun:[[6,2],[10,3],[13,4],[16,5]],
 flamethrower:[[11,2],[14,3],[17,4],[23,5]],
 rocketlauncher:[[16,2],[19,3],[25,4]],
 emplauncher:[[20,2]],
 ...Object.fromEntries(Object.entries(mineRules).map(([type,rule])=>[type,rule.slots])),
 wall:[[1,5],[3,10],[5,20],[8,35],[11,60],[14,100],[17,150],[20,220],[24,350]],
 fountain:[[1,2],[5,4],[10,6],[15,9],[20,12]],
 flowerbed:[[1,12],[5,25],[10,45],[15,70],[20,100]],
 lantern:[[1,12],[5,25],[10,45],[15,70],[20,100]],
 gardenOak:[[1,12],[5,25],[10,45],[15,70],[20,100]],
 gardenPine:[[1,12],[5,25],[10,45],[15,70],[20,100]],
 gardenPalm:[[1,12],[5,25],[10,45],[15,70],[20,100]],
 gardenBlossom:[[1,12],[5,25],[10,45],[15,70],[20,100]],
 gardenCypress:[[1,12],[5,25],[10,45],[15,70],[20,100]],
 gardenBush:[[1,12],[5,25],[10,45],[15,70],[20,100]],
 gardenBoulder:[[1,12],[5,25],[10,45],[15,70],[20,100]],

 landingCraft:landingCraftSlots
};
function buildingCountLimit(type,headquarters=constructionHeadquarters()){
 const requiredLevel=type==='landingCraft'?1:types[type].unlock;
 if(headquarters<requiredLevel)return 0;
 return buildingSlotMilestones[type]?.findLast(([level])=>level<=headquarters)?.[1]||1;
}
// Only structures with normal repeatable slots lose their individual limits.
// Berths, carved statues, and one-per-island buildings retain their own rules.
function creativeRepeatableBuilding(type){
 return sandboxResources&&type!=='landingCraft'&&Object.hasOwn(buildingSlotMilestones,type);
}
function additionalSlotReason(type,count,full='Building limit reached'){
 const next=buildingSlotMilestones[type]?.find(([level,limit])=>level>constructionHeadquarters()&&limit>count);
 return next?'More slots at Headquarters level '+headquartersTier(next[0]):full;
}
function speedupCrystals(seconds){
 return Math.max(1,Math.ceil(seconds<=60?seconds/15:4*(seconds/60)**.63));
}
// Approximate Boom Beach's quantity discount from its published and observed wood quotes.
// Rival Raiders uses its own relative prices for the other materials.
const resourceCrystalWeight={gold:.8,wood:1,stone:1.25,iron:1.5,wheat:.8};
function constructionPayments(seconds,materials,blocker=''){
 const fromStorage={},missing={};
 let resourceGems=0;
 for(const [key,quantity] of Object.entries(materials)){
  if(!quantity)continue;
  const available=Math.min(quantity,state.res[key]);
  if(available)fromStorage[key]=available;
  const shortfall=quantity-available;
  if(!shortfall)continue;
  if(!Object.hasOwn(resourceCrystalWeight,key)||!resourceUnlocked(key)){
   blocker||='Required resources are unavailable';
   continue;
  }
  missing[key]=shortfall;
  resourceGems+=Math.max(1,Math.round(resourceCrystalWeight[key]*(shortfall/320)**.815));
 }
 const payment=timeGems=>{
  const cost={...fromStorage,gems:(fromStorage.gems||0)+resourceGems+timeGems};
  const reason=blocker||(!afford(cost)?'Not enough crystals':'');
  return {cost,fromStorage,missing,resourceGems,timeGems,reason,allowed:!reason};
 };
 return {supplies:resourceGems&&!blocker?payment(0):null,
  instant:seconds?payment(speedupCrystals(seconds)):null};
}
function landingCraftBuildInfo(){
 const count=state.landingCraft.length,maxCount=buildingCountLimit('landingCraft');
 const berth=harbourBerths.find(slot=>slot.id<=maxCount&&!landingCraftAt(slot.id));
 const atLimit=count>=maxCount||!berth;
 const next=berth||harbourBerths.find(slot=>!landingCraftAt(slot.id));
 const seconds=sandboxResources?0:landingCraftSeconds;
  const slot=next?.id||harbourBerths.length,unlock=landingCraftSlots.find(([,limit])=>limit>=slot)[0];
  const cost=sandboxResources?{}:costAtUnlock(landingCraftCosts[slot-1],unlock);
 const blocker=editSession?'Save your layout before constructing':
  atLimit?additionalSlotReason('landingCraft',count,'Harbour is full'):seconds&&!builderInfo().free?'All builders are busy':'';
 const reason=blocker||(!afford(cost)?'Not enough resources':'');
 return {berth,reason,allowed:!reason,cost,seconds,
  count,maxCount,requiredLevel:1,atLimit,locked:atLimit&&!!next,blocker,...constructionPayments(seconds,cost,blocker)};
}
function landingCraftUpgradeInfo(craft,gunboat=false,freeBuilders=true){
 const level=gunboat?craft?.l??1:landingCraftLevel(craft);
 const maxed=level>=(gunboat?gunboatMaxLevel:landingCraftMaxLevel);
 const nextLevel=maxed?level:level+1;
 const requiredLevel=gunboat?level:nextLevel;
 const [wood,stone,iron,seconds,xp]=maxed?[0,0,0,0,0]:(gunboat?gunboatUpgrades:landingCraftUpgrades)[level-1];
 const cost=sandboxResources||maxed?{}:{wood,...(stone?{stone}:{}),...(iron?{iron}:{})};
 const time=sandboxResources?0:seconds;
 const blocker=!craft?'This berth is empty':maxed?'Maximum level reached':
  craft.buildEndsAt?'Work already in progress':editSession?'Save your layout before upgrading':
  vesselWorkReason(craft,gunboat)||(constructionHeadquarters()<requiredLevel?'Requires Headquarters level '+headquartersTier(requiredLevel):
  time&&!freeBuilders?'All builders are busy':'');
 const reason=blocker||(!afford(cost)?'Not enough resources':'');
 return {level,nextLevel,maxed,cost,seconds:time,xp,reason,blocker,allowed:!reason,...constructionPayments(time,cost,blocker)};
}
// Research upgrades all existing walls for free; only newly placed segments use these prices.
const wallPlacementCostFactors=[1,2,4,8,15,26,42,65];
function structureBuildCost(type){
 const t=types[type],base=costAtUnlock(t.cost,t.unlock);
 if(!t.wall)return base;
 const level=barracksDefenseLevel(type);
 return scaledCost(base,wallPlacementCostFactors[Math.max(0,Math.min(level-1,wallPlacementCostFactors.length-1))]);
}
function buildInfo(type){
 if(type==='landingCraft')return landingCraftBuildInfo();
 const t=Object.hasOwn(types,type)?types[type]:null;
 if(!t)return {allowed:false,reason:'Unknown building'};
 if(t.statueElement)return {allowed:false,reason:'Carve this statue at the Sculptor'};
 if(!activeBuildingType(type))return {allowed:false,reason:'This building is retired'};
 const count=state.buildings.filter(b=>b.type===type).length,locked=constructionHeadquarters()<t.unlock;
 const repeatable=creativeRepeatableBuilding(type);
 const maxCount=repeatable?count+Math.max(0,villageStructureLimit-state.buildings.length):buildingCountLimit(type);
 const atVillageLimit=sandboxResources&&state.buildings.length>=villageStructureLimit;
 const atLimit=!locked&&(atVillageLimit||count>=maxCount);
 const requiredLevel=headquartersTier(t.unlock);
 const seconds=sandboxResources||instantDefenceUpgrade(type)?0:t.buildSeconds,cost=sandboxResources?{}:structureBuildCost(type);
 const blocker=editSession&&(!t.storableTree||editSession.layoutPreview||editSession.dirty)?'Save your layout before constructing':
  locked?'Requires Headquarters level '+requiredLevel:atVillageLimit?'Village structure limit reached':atLimit?additionalSlotReason(type,count):
  seconds>0&&!builderInfo().free?'All builders are busy':'';
 const reason=blocker||(!afford(cost)?'Not enough resources':'');
 return {allowed:!reason,reason,cost,seconds,count,maxCount,requiredLevel,locked,atLimit,repeatable,
  blocker,...constructionPayments(seconds,cost,blocker)};
}
const upgradeHeadquartersLevels={
 wall:wallResearchHeadquarters.slice(1),
 cottage:[1,2,3,4,6,9,13,16,19,24,25,29],
 lumber:[2,4,4,5,7,9,12,15,17,26],
 quarry:[4,7,9,10,12,13,14,16,18,27],
 ironmine:[6,8,11,13,15,16,17,18,19,28],
 tower:[3,3,4,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,20,21,22,23,24,25],
 mortar:[4,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,20,21,22,23,23,24],
 machinegun:[4,5,5,6,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25],
 cannon:[6,7,8,9,10,11,12,13,14,15,15,16,16,17,17,18,18,19,20,21,22,23,24,25],
 flamethrower:[9,10,11,11,12,13,14,14,15,16,17,17,18,19,20,20,21,22,23,23,24,25,26,27],
 rocketlauncher:[13,14,14,15,16,16,17,18,19,19,20,20,21,23],
 emplauncher:[17,18,18,19,19,20,20,20,21],
 radar:[2,3,4,5,6,7,8,9],
 market:[6,10,14,24],
 sculptor:[6,8,10,12,15,18,20],
 statuestorage:[15,17,19,21,25],
 goldstorage:[3,3,4,8,15,24],
 woodstorage:[3,4,5,7,9,11,13,15,17,19,22,25,28],
 stonestorage:[5,7,9,11,12,13,14,15,17,20,22,25,29],
 ironstorage:[6,8,10,12,14,15,16,17,19,21,23,25],
 bunker:[3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,19,20,24,26,28]
};
function wallLevelLimit(headquarters=constructionHeadquarters()){
 return 1+upgradeHeadquartersLevels.wall.filter(level=>level<=headquarters).length;
}
const frontierUpgradeMilestones={
 barracks:[[4,4],[9,10],[13,14],[18,19],[25,25]],
 forge:[[6,6],[12,13],[18,19],[25,25]]
};
const earlyUpgradeCosts={
 hq:{2:{wood:600},3:{wood:1900},4:{wood:5900},5:{wood:13000},6:{wood:25000}},
 cottage:{2:{wood:350},3:{wood:1140},4:{wood:3800},5:{wood:7800}},
 lumber:{2:{wood:200},3:{wood:600},4:{wood:3500},5:{wood:10000},6:{stone:9300}},
 market:{2:{gold:1140,wood:776},3:{gold:1733,wood:1179}},
 radar:{2:{wood:400},3:{wood:2360},4:{wood:5900},5:{wood:11300},
   6:{wood:16500,stone:2900},7:{wood:25500,stone:5100},8:{wood:44000,stone:9600},9:{wood:71000,stone:16800,iron:4500}},
 quarry:{2:{wood:200}},
 ironmine:{2:{wood:3600,stone:1000}},
 tower:{2:{wood:200},3:{wood:760},4:{wood:2070},5:{wood:4700},6:{wood:9300}},
 mortar:{2:{wood:2360},3:{wood:5900},4:{wood:11500}},
 machinegun:{2:{wood:4600},3:{wood:8800},4:{wood:10000}},
 cannon:{2:{wood:13200,stone:2320},3:{wood:19600,stone:3900}},
 goldstorage:{2:{wood:500}},
 woodstorage:{2:{wood:1300},3:{wood:3120}},
 stonestorage:{2:{wood:6300,stone:1030,iron:200}},
 ironstorage:{2:{wood:10400,stone:1100,iron:360}},
 bunker:{2:{wood:2070},3:{wood:4600}}
};
const upgradeBaseCosts={
 cottage:{wood:1550},lumber:{wood:1850},quarry:{wood:1200},
 ironmine:{wood:2450,stone:670},tower:{wood:1500},mortar:{wood:3200},machinegun:{wood:2200},
 cannon:{wood:6000,stone:1250},flamethrower:{wood:7400,stone:1500,iron:330},
 rocketlauncher:{wood:14500,stone:7200,iron:2300},emplauncher:{wood:45000,stone:29000,iron:17000},
 radar:{wood:450,stone:125},
 goldstorage:{wood:900},woodstorage:{wood:1500},stonestorage:{wood:4400,stone:750},ironstorage:{wood:6400,stone:850,iron:300},
 bunker:{wood:2100}
};
const upgradeQuotes=new Map();
function upgradeQuote(type,level){
 const key=type+':'+level;
 let quote=upgradeQuotes.get(key);
 if(!quote){
  const t=types[type],cap=buildingLevelCap(type),nextLevel=Math.min(cap,level+1);
  if(Object.hasOwn(mineRules,type)){
   const mine=mineRules[type],index=nextLevel-1,maxed=level>=cap,requiredProgress=mine.hq[index];
   quote={cost:maxed?{}:{gold:mine.upgradeGold[index]},seconds:maxed?0:constructionMinutes[type][index]*60,
    xp:maxed?0:mine.upgradeXp[index],nextLevel,
    requiredLevel:headquartersTier(requiredProgress),requiredProgress,maxed};
   upgradeQuotes.set(key,quote);
   return quote;
  }
  const shorter=!!buildingModelLevels[type],nextStatLevel=buildingStatLevel(type,nextLevel);
  const baseCost=upgradeBaseCosts[type]||t.cost;
  const expensive=(baseCost.wood||0)>=1000;
  const costLevel=Math.floor((level+buildingStatLevel(type,level))/2);
  const growth=expensive?1.43**Math.min(costLevel,6)*1.15**Math.max(0,costLevel-6):
   1.52**Math.min(costLevel,9)*1.23**Math.max(0,costLevel-9);
  const requiredLevels=upgradeHeadquartersLevels[type];
  const seconds=level<cap?(constructionMinutes[type]?.[nextLevel-1]??0)*60:0;
  // One Barracks research upgrades every wall, so use the land mine research price
  // curve, not the much smaller cost to place one segment.
  const earlyCost=type==='wall'?{gold:mineRules.landmine.upgradeGold[nextLevel-1]}:earlyUpgradeCosts[type]?.[nextLevel];
  const cost=earlyCost?{...earlyCost}:type==='hq'?{
   wood:Math.round(25000*1.19**(nextStatLevel-6)/100)*100,
   stone:Math.round(4900*1.23**(nextStatLevel-7)/100)*100,
   ...(nextStatLevel>=11?{iron:Math.round(1700*1.24**(nextStatLevel-7)/100)*100}:{})
  }:scaledCost(baseCost,growth);
  if(!earlyCost&&type!=='hq'&&!t.wall){
   if(type!=='quarry'&&nextLevel>=5&&!cost.stone)cost.stone=Math.ceil(growth*45);
   if(type!=='ironmine'&&nextLevel>=8&&!cost.iron)cost.iron=Math.ceil(growth*24);
  }
  const referenceHq=requiredLevels?.[nextLevel-2];
  const milestone=frontierUpgradeMilestones[type]?.findLast(([target])=>nextLevel>=target)?.[1]||1;
  const latestHq=shorter?MAX_BUILDING_LEVEL-(cap-nextLevel):MAX_BUILDING_LEVEL;
  const requiredProgress=type==='hq'?1:Math.min(latestHq,Math.max(t.unlock,milestone,
   shorter&&nextLevel>4&&type!=='goldstorage'?nextStatLevel-1:1,referenceHq??Math.max(nextLevel-1,requiredLevels?.at(-1)||1)));
  quote={cost:costAtUnlock(cost,type==='hq'?level:requiredProgress),seconds,nextLevel,
    requiredPlayerLevel:type==='hq'?headquartersExperienceLevel(nextLevel):1,
    requiredLevel:headquartersTier(requiredProgress),requiredProgress,maxed:level>=cap};
  upgradeQuotes.set(key,quote);
 }
 return quote;
}
function buildingWorkReason(b){
 if(b.type==='barracks'&&barracksResearchJob())return 'Research in progress';
 if(b.type==='sculptor'&&state.elemental.craft?.endsAt>Date.now())return 'Carving a statue';
 return '';
}
function upgradeBlocker(b,quote,freeBuilders=true){
 if(b.statue)return 'Carve a higher-tier statue at the Sculptor';
 if(quote.maxed)return 'Maximum level reached';
 if(b.buildEndsAt)return 'Work already in progress';
 if(isBarracksDefense(b.type))return 'Research at the Barracks';
 const work=buildingWorkReason(b);
 if(work)return work;
 if(editSession||b.stored)return 'Save your layout before upgrading';
 if(constructionHeadquarters()<quote.requiredProgress)return 'Requires Headquarters level '+quote.requiredLevel;
 if(!sandboxResources&&quote.requiredPlayerLevel>1&&playerLevel()<quote.requiredPlayerLevel)
  return 'Requires Experience Level '+quote.requiredPlayerLevel;
 if(!sandboxResources&&!instantDefenceUpgrade(b.type)&&quote.seconds>0&&!freeBuilders)return 'All builders are busy';
 return '';
}
function upgradeSignState(b,freeBuilders){
 if(isBarracksDefense(b.type))return null;
 const quote=upgradeQuote(b.type,b.l);
 if(upgradeBlocker(b,quote,freeBuilders))return null;
 return afford(quote.cost)?'ready':'unaffordable';
}
function upgradeInfo(b){
 // Quote the upgrade independently. Timed orders check for a builder at checkout.
 const quote=upgradeQuote(b.type,b.l),blocker=upgradeBlocker(b,quote);
 const seconds=sandboxResources||instantDefenceUpgrade(b.type)?0:quote.seconds,cost=sandboxResources?{}:quote.cost;
 const reason=blocker||(!afford(cost)?'Not enough resources':'');
 const experienceNeeded=!sandboxResources&&quote.requiredPlayerLevel>1?Math.max(0,playerXpThreshold(quote.requiredPlayerLevel)-state.playerXp):0;
 return {...quote,seconds,cost,experienceNeeded,allowed:!reason,reason,blocker,busy:!!b.buildEndsAt,
  current:buildingStats(b),next:buildingStats({...b,l:quote.nextLevel}),...constructionPayments(seconds,cost,blocker)};
}
function headquartersUnlocks(from,to){
 const active=Object.keys(types).filter(type=>type!=='hq'&&activeBuildingType(type));
 const buildings=[...active,'landingCraft'].flatMap(type=>{
  const before=buildingCountLimit(type,from),after=buildingCountLimit(type,to);
  return after>before?[{type,added:after-before,newBuilding:!before}]:[];
 });
 const troops=Object.keys(landingTroops).filter(type=>landingTroops[type].unlock>from&&landingTroops[type].unlock<=to);
 const upgrades=active.flatMap(type=>{
  const cap=buildingLevelCap(type);
  let before=1,after=1;
  for(let level=1;level<cap;level++){
   const {requiredProgress}=upgradeQuote(type,level);
   if(requiredProgress<=from)before=level+1;
   if(requiredProgress<=to)after=level+1;
  }
  return after>before?[{type,level:after}]:[];
 });
 const craftLevel=Math.min(landingCraftMaxLevel,to);
 if(craftLevel>from)upgrades.push({type:'landingCraft',level:craftLevel});
 return {buildings,troops,upgrades,builders:builderSlots(to)-builderSlots(from)};
}
function normalizeMarketItems(raw,now,creative=false){
 if(creative)return undefined;
 // The owner's one-time Blueprint can sit above the normal buying limit.
 const known=(values,stock=false)=>Object.fromEntries(Object.keys(marketItems).filter(key=>Number.isSafeInteger(values?.[key])&&values[key]>0)
  .map(key=>[key,Math.min(marketItemCap+(stock&&key==='blueprint'?1:0),values[key])]));
 const day=Number.isSafeInteger(raw?.day)&&raw.day>=0&&raw.day<=dailyQuestDay(now)+1?raw.day:0;
 const attackUntil=Number.isSafeInteger(raw?.attackUntil)&&raw.attackUntil>now&&raw.attackUntil<=now+attackPlanDuration?raw.attackUntil:0;
 return {stock:known(raw?.stock,true),day,bought:day?known(raw?.bought):{},attackUntil};
}
function attackPlanActive(now=Date.now()){
 return !sandboxResources&&state.marketItems?.attackUntil>now;
}
function marketResourceLabel(key){return key[0].toUpperCase()+key.slice(1);}
function marketItemDescription(item){
 return item.description||'Fills your '+item.resource+' storage to its current capacity.';
}
function marketRareOffer(board){
 if(!board||sandboxResources)return null;
 const elapsed=board.day-marketRareRotationStart;
 if(elapsed<0||elapsed%7!==0)return null;
 const visit=elapsed/7,key=marketRareRotation[visit%marketRareRotation.length],item=marketItems[key];
 // A visit replaces one of the three trade slots for one day. Locked resources don't replace a trade.
 if(item.resource&&!headquartersAllowsResource(item.resource,board.hq))return null;
 return {key,slot:visit%marketOfferGroups.length};
}
function marketItemOffer(key,board){
 if(!Object.hasOwn(marketItems,key)||!board)return null;
 const item=marketItems[key],visit=marketRareOffer(board),available=visit?.key===key;
 const bought=state.marketItems?.day===board.day&&state.marketItems.bought[key]>0;
 const reason=sandboxResources?'Available in Survival':editSession?'Save your layout first':
  !available?'Not in stock today':
  bought?'Sold out':(state.marketItems?.stock[key]||0)>=marketItemCap?'Inventory is full':
  state.res.gems<item.price?'Not enough crystals':'';
 return {key,available,bought,reason,slot:available?visit.slot:null};
}
function blueprintUpgradeQuote(building){
 if(!building)return null;
 const quote=upgradeQuote(building.type,building.l);
 return {...quote,reason:upgradeBlocker(building,quote)};
}
function marketItemUseReason(key,now=Date.now()){
 if(!Object.hasOwn(marketItems,key))return 'You do not own this item';
 if(sandboxResources&&!marketItems[key].resource)return 'Available in Survival';
 if(!sandboxResources&&!(state.marketItems?.stock[key]>0))return 'You do not own this item';
 if(editSession)return 'Save your layout first';
 const item=marketItems[key],resource=item.resource;
 if(key==='attackPlan'&&attackPlanActive(now))return 'Attack Plan is already active';
 if(key==='blueprint'&&!state.buildings.some(b=>!blueprintUpgradeQuote(b).reason))return 'No eligible building upgrades';
 if(resource&&!resourceUnlocked(resource))return marketResourceLabel(resource)+' is not unlocked yet';
 if(resource&&state.res[resource]>=resourceCaps()[resource])return 'Storage is already full';
 return '';
}
function normalizeMarketplace(raw,now){
 if(!Number.isSafeInteger(raw?.day)||raw.day<0||raw.day>dailyQuestDay(now)+1||
    !Number.isSafeInteger(raw.level)||raw.level<1||
    !Number.isInteger(raw.hq)||raw.hq<1||raw.hq>MAX_BUILDING_LEVEL||
    !Number.isInteger(raw.marketLevel)||raw.marketLevel<1||raw.marketLevel>buildingLevelCap('market')||
    !Array.isArray(raw.used)||raw.used.length!==marketOfferGroups.length||
    !raw.used.every((count,slot)=>Number.isInteger(count)&&count>=0&&count<=marketOfferLimit(slot,raw.marketLevel)))return null;
 return {day:raw.day,level:raw.level,hq:raw.hq,marketLevel:raw.marketLevel,used:[...raw.used],...(raw.seen===true?{seen:true}:{})};
}
function marketOfferLimit(slot,marketLevel){return (slot===0?3:2)+marketLevel-1;}
function marketBuildingLevel(){
 return state.buildings.reduce((highest,b)=>b.type==='market'&&!b.stored&&(!b.buildEndsAt||b.upgradeTo)?
  Math.max(highest,b.l):highest,0);
}
function marketplaceBoard(now=Date.now()){
 const marketLevel=marketBuildingLevel();
 if(!marketLevel)return null;
 const day=dailyQuestDay(now);
 if(state.marketplace?.day>=day){
  return marketLevel>state.marketplace.marketLevel?{...state.marketplace,marketLevel}:state.marketplace;
 }
 return {day,level:playerLevel(),hq:headquartersProgress(),marketLevel,used:marketOfferGroups.map(()=>0)};
}
function marketplaceOffers(board){
 const grade=Math.min(20,Math.floor((board.level-1)/4)),volume=1+grade*.22,bonus=1+grade*.015;
 const progress=headquartersProgress();
 const round=amount=>Math.round(amount/25)*25;
 const offeredPayments=new Set(),rareSlot=marketRareOffer(board)?.slot;
 return marketOfferGroups.flatMap((group,slot)=>{
  if(slot===rareSlot)return [];
  const eligible=group.filter(([payment,,reward,,required])=>
   (!required||required<=board.hq)&&headquartersAllowsResource(payment,progress)&&headquartersAllowsResource(reward,progress));
  const distinct=eligible.filter(([payment])=>!offeredPayments.has(payment));
  const routes=distinct.length?distinct:eligible.length?eligible:[['wood',500,'gold',350]];
  const [payment,price,reward,amount]=routes[(board.day+slot)%routes.length];
  offeredPayments.add(payment);
  const used=board.used[slot],limit=marketOfferLimit(slot,board.marketLevel);
  return {slot,key:`${board.day}:${slot}:${used}:${board.level}:${board.hq}:${payment}:${reward}`,payment,price:round(price*volume),
   reward,amount:round(amount*volume*bonus)*earnedResourceFactor(),remaining:limit-used,limit};
 });
}
function marketplaceTradeReason(offer,caps){
 if(!offer.remaining)return 'Sold out';
 if(editSession)return 'Save your layout first';
 if(sandboxResources)return 'Available in Survival';
 if(state.res[offer.payment]<offer.price)return 'Not enough '+offer.payment;
 if(caps[offer.reward]-state.res[offer.reward]<offer.amount)return 'Not enough '+offer.reward+' storage';
 return '';
}
function durationLabel(seconds){
 const n=Math.max(0,Math.ceil(seconds||0));
 if(n>=86400)return Math.floor(n/86400)+'d '+Math.floor(n%86400/3600)+'h';
 if(n>=3600)return Math.floor(n/3600)+'h '+Math.floor(n%3600/60)+'m';
 if(n>=60)return Math.floor(n/60)+'m '+n%60+'s';
 return n?n+'s':'Instant';
}
function finishJobInfo(b,reservedGems=0){
 const remaining=Math.max(0,Math.ceil(((b?.buildEndsAt||0)-Date.now())/1000));
 const cost=sandboxResources?{}:{gems:speedupCrystals(remaining)};
 const reason=!b?.buildEndsAt||!remaining?'This job is already complete':editSession?'Save your layout before finishing work':
  !afford({gems:(cost.gems||0)+reservedGems})?'Not enough crystals':'';
 return {cost,remaining,allowed:!reason,reason};
}
function constructionJobAt(key){
 return typeof key==='string'&&key.startsWith('b')?getBuilding(key,true):vesselAt(key==='gunboat'?key:Number(key));
}
function constructionJobMembers(job){
 if(!job.wallBuildGroup)return [job];
 return state.buildings.filter(b=>b.type===job.type&&b.wallBuildGroup===job.wallBuildGroup&&b.buildEndsAt===job.buildEndsAt);
}
function constructionJobCost(job,key){
 if(job.jobCost)return job.jobCost;
 if(job.type)return job.upgradeTo?
  upgradeQuote(job.type,job.type==='hq'?job.upgradeTo-1:job.l).cost:types[job.type].cost;
 if(!job.upgradeTo)return landingCraftCosts[job.berth-1];
 const info=landingCraftUpgradeInfo(job,key==='gunboat');
 return info.cost;
}
const constructionJobFields=['buildEndsAt','upgradeTo','jobStartedAt','jobDuration','jobCost','workFromStatLevel','wallBuildGroup'];
function armyInfo(now=Date.now()){return {count:state.troops,capacity:Math.max(state.troops,state.buildings.reduce((n,b)=>n+(b.stored||b.buildEndsAt&&!b.upgradeTo?0:(types[b.type].troops||0)*currentBuildingStatLevel(b)),0)),cost:attackPlanActive(now)?{}:{gold:75,wood:15}};}
function advanceSimulation(now=Date.now()){
 const previousQuests=state.dailyQuests,previousMarketplace=state.marketplace,completed=[];
 const previousHeadquarters=headquartersProgress();
 let changed=false,structureChanged=false,finishedAudibly=false,defenseChanged=false;
 for(const b of state.buildings){
  if(b.buildEndsAt){
   const redundantUpgrade=isBarracksDefense(b.type)&&b.upgradeTo<=barracksDefenseLevel(b.type);
   if(!sandboxResources&&now<b.buildEndsAt&&!redundantUpgrade){b.lastProducedAt=now;continue;}
   const completedAt=Math.min(now,b.buildEndsAt);
   b.lastProducedAt=Math.max(Math.min(now,b.lastProducedAt||state.lastTick||now),completedAt);
   const upgrading=!!b.upgradeTo;
   completed.push({type:b.type,upgrading,at:completedAt});
   if(types[b.type].wall&&!upgrading)state.stats.wallsBuilt++;
   const gained=upgrading?buildingStatLevel(b.type,b.upgradeTo)-currentBuildingStatLevel(b):1;
   grantBuildingXp(b.type,upgrading,gained);
   if(upgrading){
    b.l=b.upgradeTo;
    if(b.type==='hq')state.level=b.l;
    if(isBarracksDefense(b.type))defenseChanged=true;
   }
   if(now-completedAt<1700){
    finishedAudibly=true;
    if(typeof queueConstructionDust==='function')queueConstructionDust(b);
   }
   for(const key of constructionJobFields)delete b[key];
   structureChanged=changed=true;
  }
 }
 const headquartersCompleted=completed.find(job=>job.type==='hq')?.at;
 for(const b of state.buildings){
  if(!b.stored&&types[b.type].yield&&!b.buildEndsAt&&producerUnlocked(b.type)){
   if(headquartersCompleted!==undefined&&previousHeadquarters<producerUnlockLevel(b.type))
    b.lastProducedAt=Math.max(b.lastProducedAt||0,headquartersCompleted);
   const from=Math.min(now,b.lastProducedAt||state.lastTick||now);
   const rate=productionRate(b.type,b.l),cap=producerCapacity(b.type,b.l),stored=b.storedYield||0;
   const {earned,next}=resourceProductionCredit(from,now,rate,Math.max(0,cap-stored));
   if(earned>0){
    b.storedYield=stored+earned;
    b.lastProducedAt=next;
    changed=true;
   }else if(stored>=cap)b.lastProducedAt=now;
  }
 }
 for(const craft of [...state.landingCraft,state.gunboat].filter(Boolean)){
  if(!craft.buildEndsAt||!sandboxResources&&craft.buildEndsAt>now)continue;
  if(now-craft.buildEndsAt<1700)finishedAudibly=true;
  if(craft.upgradeTo){
   craft.l=craft.upgradeTo;
   const upgrades=craft===state.gunboat?gunboatUpgrades:landingCraftUpgrades;
   creditPlayerExperience(state,upgrades[craft.l-2][4]);
   if(craft===state.gunboat)structureChanged=true;
   delete craft.upgradeTo;
  }
  for(const key of constructionJobFields)delete craft[key];
  changed=true;
 }
 const dockHeadquarters=constructionHeadquarters();
 for(const craft of state.landingCraft)if(refillLandingCraft(craft,dockHeadquarters,now))changed=true;
 const research=gunboatResearchTarget(state.gunboat,headquartersProgress());
 if(research&&(sandboxResources||research.endsAt<=now)){
  state.gunboat.abilityLevels={...state.gunboat.abilityLevels,[research.type]:research.level};
  creditPlayerExperience(state,gunboatAbilityTier(research.type,research.level)?.xp??0);
  delete state.gunboat.abilityResearch;
  finishedAudibly||=now-research.endsAt<1700;
  changed=true;
 }
 const troopResearch=troopResearchTarget(state,constructionHeadquarters());
 if(troopResearch&&(sandboxResources||troopResearch.endsAt<=now)){
  state.troopLevels={...state.troopLevels,[troopResearch.type]:troopResearch.level};
  creditPlayerExperience(state,troopUpgradeTier(troopResearch.type,troopResearch.level)?.xp??0);
  delete state.troopResearch;
  finishedAudibly||=now-troopResearch.endsAt<1700;
  changed=true;
 }
 const defenseResearch=defenseResearchTarget(state);
 if(defenseResearch&&(sandboxResources||defenseResearch.endsAt<=now)){
  const {type,level,endsAt}=defenseResearch;
  state.defenseLevels={...state.defenseLevels,[type]:level};
  delete state.defenseResearch;
  if(Object.hasOwn(mineRules,type))creditPlayerExperience(state,mineRules[type].upgradeXp[level-1]);
  else grantBuildingXp(type,true);
  completed.push({type,upgrading:true,at:Math.min(now,endsAt)});
  finishedAudibly||=now-endsAt<1700;
  defenseChanged=true;
 }
 if(defenseChanged){
  state.defenseLevels=sharedDefenseLevels(state);
  applySharedDefenseLevels(state.buildings,state.defenseLevels);
  structureChanged=changed=true;
 }
 state.lastTick=now;
 if(editSession)for(const b of editSession.draft){const real=state.buildings.find(v=>v.id===b.id);if(real)for(const k of ['l','storedYield',...constructionJobFields]){if(real[k]!==undefined)b[k]=real[k];else delete b[k];}}
 if(structureChanged)markWorld();
 if(finishedAudibly)GameAudio.play('complete');
 const board=marketplaceBoard(now);
 if(board)state.marketplace=board;
 const quests=ensureDailyQuests(now);
 // A job that completed while the game was closed belongs to the day it finished.
 for(const job of completed)recordBuildingQuestProgress(job.type,job.upgrading,1,job.at);
 const introducedSculptor=grantSculptorStones();
 return updateArchipelagoProduction(now)||changed||introducedSculptor||previousQuests!==quests||previousMarketplace!==state.marketplace;
}
function ui(immediate=true){UI.updateHUD();UI.updatePlacement();UI.updateEditToolbar();save(immediate);}

/*__VISUAL_ENGINE__*/
/*__UI_ENGINE__*/
/*__ACTIONS__*/
