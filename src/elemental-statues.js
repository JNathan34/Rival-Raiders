const statueElements={
 earth:{name:'Earth',color:'#3a854e',effects:['wood','gold','stone','iron','wheat']},
 water:{name:'Water',color:'#2787b5',effects:['defenseHealth','defenseDamage']},
 fire:{name:'Fire',color:'#ba4938',effects:['troopHealth','troopDamage']},
 air:{name:'Air',color:'#718093',effects:['raidLoot','powerStone']}
};
const statueEffects={
 wood:['Wood production',[10,18,32]],gold:['Gold production',[8,15,28]],stone:['Stone production',[10,18,32]],
 iron:['Iron production',[10,18,32]],wheat:['Wheat production',[10,18,32]],
 defenseHealth:['Defense health',[6,13,27]],defenseDamage:['Defense damage',[6,13,27]],
 troopHealth:['Troop health',[6,13,27]],troopDamage:['Troop damage',[6,13,27]],
 raidLoot:['Raid rewards',[8,18,36]],powerStone:['Power stone drop chance',[12,24,48]]
};
const statueTiers=[
 {name:'Idol',stone:'Fragment',seconds:10},
 {name:'Guardian',stone:'Shard',seconds:3600},
 {name:'Masterpiece',stone:'Crystal',seconds:36000}
];
const stonesPerRecipe=7;

function normalizeStatue(raw){
 if(!raw||typeof raw.element!=='string'||!Object.hasOwn(statueElements,raw.element)||
  !Number.isInteger(raw.tier)||!statueTiers[raw.tier]||!statueElements[raw.element].effects.includes(raw.effect)||
  !Number.isSafeInteger(raw.id)||raw.id<1)return null;
 return {id:raw.id,element:raw.element,tier:raw.tier,effect:raw.effect};
}
function normalizeElementalProgress(raw,buildings=[],now=Date.now()){
 const stones=Object.fromEntries(Object.keys(statueElements).map(element=>[element,statueTiers.map((_,tier)=>{
  const amount=raw?.stones?.[element]?.[tier];
  return Number.isSafeInteger(amount)&&amount>=0?Math.min(amount,1e9):0;
 })]));
 const ids=new Set(buildings.flatMap(b=>b.statue?[b.statue.id]:[]));
 const stored=[];
 for(const item of Array.isArray(raw?.stored)?raw.stored.slice(0,6):[]){
  const statue=normalizeStatue(item);
  if(!statue||ids.has(statue.id))continue;
  ids.add(statue.id);stored.push(statue);
 }
 const made=normalizeStatue(raw?.craft),end=raw?.craft?.endsAt;
 const craft=made&&!ids.has(made.id)&&Number.isFinite(end)&&end>0&&end<=now+MAX_CONSTRUCTION_LOOKAHEAD?{...made,endsAt:end}:null;
 if(craft)ids.add(craft.id);
 return {stones,stored,craft,welcomed:raw?.welcomed===true,nextId:Math.max(0,...ids,Number.isSafeInteger(raw?.nextId)&&raw.nextId>0?raw.nextId-1:0)+1};
}
function completedStatueWorkshop(type){
 return state.buildings.find(b=>b.type===type&&!b.stored&&(!b.buildEndsAt||b.upgradeTo));
}
function statueSlots(){const workshop=completedStatueWorkshop('sculptor');return workshop?workshop.l+2:0;}
function statueStorageSlots(){return completedStatueWorkshop('statuestorage')?.l||0;}
function deployedStatues(){return state.buildings.filter(b=>b.statue);}
function statueBonus(statue){return statueEffects[statue.effect][1][statue.tier];}
function statueMultiplier(effect){
 let bonus=0;
 for(const b of renderedVillage()?.buildings||[])if(b.statue&&b.statue.effect===effect)bonus+=statueBonus(b.statue);
 return 1+bonus/100;
}
function landingTroopStats(type,level=readyTroopLevels(state,constructionHeadquarters())[type]??1){
 const troop=troopStatsAtLevel(type,level);
 return {health:Math.round(troop.health*statueMultiplier('troopHealth')),damage:Math.round(troop.damage*statueMultiplier('troopDamage')),
  healing:troop.healing??0,healOnHit:troop.healOnHit??0};
}
function addPowerStones(element,tier,amount){
 const stones=state.elemental.stones[element];
 stones[tier]=Math.min(1e9,stones[tier]+amount);
}
function grantSculptorStones(){
 if(state.elemental.welcomed||!completedStatueWorkshop('sculptor'))return false;
 state.elemental.welcomed=true;
 addPowerStones('earth',0,stonesPerRecipe);
 return true;
}
function dailyPowerStones(board,quest){
 if(!completedStatueWorkshop('sculptor'))return null;
 const day=board.day,index=board.quests.indexOf(quest);
 const element=Object.keys(statueElements)[(day+index)%4];
 const tier=index===3&&headquartersProgress()>=13&&day%7===0?2:index===3&&headquartersProgress()>=8?1:0;
 return {element,tier,amount:tier?1:4};
}
function raidPowerStones(site){
 if(!completedStatueWorkshop('sculptor')||Math.random()>=Math.min(1,.25*statueMultiplier('powerStone')))return;
 const element=Object.keys(statueElements)[Math.floor(Math.random()*4)];
 const roll=Math.random(),tier=site.tier>=4&&roll<.08?2:site.tier>=2&&roll<.32?1:0;
 if(state.elemental.stones[element][tier]>=1e9)return;
 addPowerStones(element,tier,1);
 return {element,tier};
}
function statueWorkshopReason(){
 if(editSession)return 'Save your layout first';
 if(!completedStatueWorkshop('sculptor'))return 'Build the Sculptor first';
 return '';
}
function convertPowerStones(element,tier){
 const stones=Object.hasOwn(statueElements,element)?state.elemental.stones[element]:null;
 if(!stones||(tier!==0&&tier!==1)||statueWorkshopReason()||stones[tier]<stonesPerRecipe||stones[tier+1]>=1e9)return false;
 stones[tier]-=stonesPerRecipe;addPowerStones(element,tier+1,1);ui();return true;
}
function carvingBlocker(){
 return statueWorkshopReason()||(completedStatueWorkshop('sculptor').buildEndsAt>Date.now()?'Sculptor upgrade in progress':'');
}
function startStatue(element,tier){
 const stones=Object.hasOwn(statueElements,element)?state.elemental.stones[element]:null;
 if(!stones||!statueTiers[tier]||!Number.isInteger(tier)||carvingBlocker()||state.elemental.craft||
  (!sandboxResources&&stones[tier]<stonesPerRecipe))return false;
 if(!sandboxResources)stones[tier]-=stonesPerRecipe;
 const effects=statueElements[element].effects;
 const effect=effects[Math.floor(Math.random()*effects.length)];
 state.elemental.craft={id:state.elemental.nextId++,element,tier,effect,endsAt:Date.now()+(sandboxResources?0:statueTiers[tier].seconds*1000)};
 ui();return true;
}
function readyStatue(id){
 const {craft,stored}=state.elemental;
 if(craft?.id===id&&craft.endsAt<=Date.now())return craft;
 return stored.find(statue=>statue.id===id);
}
function storeReadyStatue(id){
 const {craft,stored}=state.elemental;
 if(statueWorkshopReason()||!craft||craft.id!==id||craft.endsAt>Date.now()||stored.length>=statueStorageSlots())return false;
 stored.push(normalizeStatue(craft));state.elemental.craft=null;ui();return true;
}
function statuePlacementReason(statue){
 return statueWorkshopReason()||(!statue?'This statue is unavailable':
  deployedStatues().length>=statueSlots()?'All active statue slots are full':
  statue.tier===2&&deployedStatues().some(b=>b.statue.tier===2&&b.statue.effect===statue.effect)?'A Masterpiece with this bonus is already deployed':'');
}
function deployFinishedStatue(id,x,y){
 const statue=readyStatue(id),reason=statuePlacementReason(statue);
 if(reason){toast(reason);return false;}
 advanceSimulation();
 const type=statue.element+'statue';
 const building={id:'b'+state.nextId++,type,x,y,l:statue.tier+1,r:0,storedYield:0,lastProducedAt:Date.now(),statue:normalizeStatue(statue)};
 if(state.elemental.craft?.id===id)state.elemental.craft=null;
 else state.elemental.stored=state.elemental.stored.filter(item=>item.id!==id);
 state.buildings.push(building);
 cancelPlacement(false);markWorld();selectMapBuilding(building);ui();
 return true;
}
function reclaimStatue(id,location){
 if(statueWorkshopReason())return false;
 const find=()=>location==='active'?getBuilding(id,true)?.statue:location==='stored'?state.elemental.stored.find(item=>item.id===id):
  location==='ready'&&state.elemental.craft?.id===id?readyStatue(id):null;
 const statue=find();if(!statue)return false;
 const tier=Math.min(2,statue.tier+1),stone=statueElements[statue.element].name+' '+statueTiers[tier].stone.toLowerCase();
 UI.modal('Reclaim statue?','<p class="dialog-copy">Dismantle this statue to recover one '+stone+'.</p>',[
  {label:'Keep statue'}, {label:'Reclaim',danger:true,onClick:()=>{
   if(!find()||statueWorkshopReason())return;
   advanceSimulation();
   if(location==='active'){state.buildings=state.buildings.filter(b=>b.id!==id);clearSelection();markWorld();}
   else if(location==='stored')state.elemental.stored=state.elemental.stored.filter(item=>item.id!==id);
   else state.elemental.craft=null;
   addPowerStones(statue.element,tier,1);ui();toast('Recovered one '+stone);
  }}]);
 return true;
}
