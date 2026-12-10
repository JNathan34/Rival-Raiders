// Transactions, layout editing and input. Resource charges happen only on commit.
function getBuilding(id,committed=false){return (committed?state.buildings:worldBuildings()).find(b=>b.id===id);}
function close(){UI.closeModal();UI.closeCatalog?.();UI.hideSelection();activeB=activeNode=null;}
function placementProblem(type,x,y,ignore=null){
 if(typeof type!=='string'||!Object.hasOwn(types,type)||!Number.isInteger(x)||!Number.isInteger(y))return 'Choose a tile on the island';
 const id=typeof ignore==='string'?ignore:ignore?.id,n=types[type].size;
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  const xx=x+i,yy=y+j;if(land(xx,yy)!==2)return 'Buildings need solid grass';
  if(landmarkAt(xx,yy))return 'The stone ruin occupies this space';
  const clearing=clearingEffects.find(effect=>effect.node.x===xx&&effect.node.y===yy&&effect.fallsAt>performance.now());
  if(clearing)return clearing.timing===clearanceTimings.tree?'Wait for the tree to fall':'Wait for clearing to finish';
  const b=at(xx,yy);if(b&&b.id!==id)return 'Another building occupies this space';
  const node=nodeAt(xx,yy);if(node)return 'Clear the '+(node.type==='rock'?'boulder':'trees')+' first';
 }
 return '';
}
function canPlace(type,x,y,ignore=null){return !placementProblem(type,x,y,ignore);}
function findFree(type,sx,sy){
 const n=types[type].size,x=Math.floor(sx-n/2),y=Math.floor(sy-n/2);
 for(let r=0;r<=15;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)if((Math.abs(dx)===r||Math.abs(dy)===r)&&canPlace(type,x+dx,y+dy))return [x+dx,y+dy];
 return [x,y];
}
function wallLine(a,b){
 const cells=[],seen=new Set();let x=a[0],y=a[1];const add=()=>{const k=x+','+y;if(!seen.has(k)){seen.add(k);cells.push([x,y]);}};add();
 const horizontalFirst=Math.abs(b[0]-x)>=Math.abs(b[1]-y);
 const run=axis=>{while((axis===0?x:y)!==b[axis]&&cells.length<100){if(axis===0)x+=Math.sign(b[0]-x);else y+=Math.sign(b[1]-y);add();}};run(horizontalFirst?0:1);run(horizontalFirst?1:0);return cells;
}
function placementCells(){if(!placement||!pending)return [];const cells=placement.wall?(placement.path?.length?placement.path:[pending]):[pending];return cells.filter(([x,y])=>{const b=at(x,y);return !(placement.wall&&b?.type===selection);});}
function placementInfo(){
 if(!selection||!placement)return {active:false,cost:{},count:0};
 const cells=placementCells(),t=types[selection],cost=moving?{}:scaledCost(t.cost,cells.length);
 let reason=!pending?'Choose a place on the map':!cells.length?'These wall segments are already built':'';
 if(!reason)for(const[x,y]of cells){reason=placementProblem(selection,x,y,moving);if(reason)break;}
 if(!reason&&!moving){
  if(state.buildings.length+cells.length>1200)reason='Village structure limit reached';
  else if(placement.statueId)reason=statuePlacementReason(readyStatue(placement.statueId));
  else{
   const info=buildInfo(selection);
   if(!info.allowed)reason=info.reason;
   else if(info.count+cells.length>info.maxCount)reason='This line exceeds the building limit';
   else if(!afford(cost))reason='Not enough resources for the whole line';
  }
 }
 return {active:true,type:selection,name:t.name,moving:!!moving,valid:!reason,reason,cost,count:cells.length,wall:placement.wall,repeat:placement.repeat,canRotate:!!t.rotatable,pending:!!pending,seconds:t.buildSeconds,fromStore:placement.fromStore};
}
function startPlacement(type,b=null,statueId=null){
 if(!Object.hasOwn(types,type))return;
 const statue=statueId?readyStatue(statueId):null;
 if(!b){
  const reason=statueId?statuePlacementReason(statue):buildInfo(type).reason;
  if(reason){toast(reason);return;}
 }
 cancelPlacement(false);UI.closeCatalog?.();UI.closeModal();UI.hideSelection();activeNode=null;
 if(editSession)editSession.pathTool='';
 selection=type;moving=b;placement={type,rotation:b?.r||0,wall:!!types[type].wall&&!b,path:[],repeat:!!types[type].wall&&!b,fromStore:!!b?.stored};
 if(statue){placement.statueId=statue.id;placement.statueLevel=statue.tier+1;}
 const centre=grid(width*.48,height*.50);pending=b&&!b.stored?[b.x,b.y]:findFree(type,...centre);hover=pending;
 if(placement.wall)placement.path=[pending];activeB=b||null;canvas.classList.add('place');markWorld();UI.updatePlacement();UI.updateEditToolbar();
}
function cancelPlacement(refresh=true){selection=null;moving=null;pending=null;hover=null;placement=null;canvas.classList.remove('place');markWorld();if(refresh&&typeof UI!=='undefined'){UI.updatePlacement();UI.updateEditToolbar();}}
function place(x,y){if(!placement)return false;pending=[x,y];if(placement.wall&&!placement.path.length)placement.path=[pending];return commitPlacement();}
function commitPlacement(){
 if(!placement)return false;const info=placementInfo();if(!info.valid){toast(info.reason);return false;}
 const cells=placementCells(),type=selection,rotation=placement.rotation;
 if(moving){
  const b=moving,id=b.id;if(editSession)recordLayout('Move '+types[b.type].name);
  b.x=pending[0];b.y=pending[1];b.r=rotation;delete b.stored;
  if(editSession)touchLayout();else markWorld();cancelPlacement(false);activeB=getBuilding(id);ui();UI.selectBuilding(activeB);toast(editSession?'Moved in draft layout':'Building moved');return true;
 }
 if(placement.statueId)return deployFinishedStatue(placement.statueId,...cells[0]);
 const repeat=placement.repeat;
 const now=Date.now();
 ensureDailyQuests(now);
 // Rechecked together immediately before mutation: an invalid line never partly builds.
 if(!spend(info.cost))return false;
 const created=[];
 for(const[x,y]of cells){const b={id:'b'+state.nextId++,type,x,y,l:1,r:rotation,storedYield:0,lastProducedAt:now};if(types[type].buildSeconds){b.jobStartedAt=now;b.jobDuration=types[type].buildSeconds*1000;b.buildEndsAt=now+b.jobDuration;}state.buildings.push(b);created.push(b);}
 if(!types[type].buildSeconds){
  grantBuildingXp(type,false,created.length);recordBuildingQuestProgress(type,false,created.length,now);
  if(typeof queueConstructionDust==='function')created.forEach(queueConstructionDust);
 }
 if(types[type].wall)state.stats.wallsBuilt+=created.length;
 GameAudio.play('place');
 markWorld();cancelPlacement(false);ui();
 toast(created.length>1?created.length+' connected wall segments built':types[type].buildSeconds?'Construction started':types[type].name+' placed');
 if(repeat&&buildInfo(type).allowed){startPlacement(type);pending=null;placement.path=[];UI.updatePlacement();}
 else if(created.length===1){activeB=created[0];UI.selectBuilding(activeB);}
 return true;
}
function wallMask(b,extra=[]){
 let mask=0;const points=new Set(extra.map(p=>p[0]+','+p[1]));
 for(const[dx,dy,bit]of [[1,0,1],[0,1,2],[-1,0,4],[0,-1,8]]){const n=at(b.x+dx,b.y+dy);if(n?.type==='wall'||points.has((b.x+dx)+','+(b.y+dy)))mask|=bit;}
 return mask;
}
function layoutSnapshot(){
 const buildings=editSession.draft.map(b=>({id:b.id,x:b.x,y:b.y,r:b.r||0,stored:!!b.stored}));
 return {buildings,paths:editSession.paths};
}
function layoutKey({buildings,paths}){return JSON.stringify([buildings,[...paths].sort()]);}
function recordLayout(label){if(!editSession)return;editSession.undo.push({label,data:layoutSnapshot()});if(editSession.undo.length>60)editSession.undo.shift();editSession.redo=[];}
function restoreLayout({buildings,paths}){
 if(gesture?.kind==='path')gesture=dragging=null;
 const rows=new Map(buildings.map(v=>[v.id,v]));
 for(const b of editSession.draft){
  const v=rows.get(b.id);
  if(!v)continue;
  b.x=v.x;b.y=v.y;b.r=v.r;
  if(v.stored)b.stored=true;else delete b.stored;
 }
 editSession.paths=paths;
 touchLayout();
}
function touchLayout(){editSession.revision++;editSession.dirty=layoutKey(layoutSnapshot())!==editSession.originalKey;markWorld();UI.updateEditToolbar();UI.updateHUD();}
function editInfo(){if(!editSession)return {active:false,dirty:false,canUndo:false,canRedo:false,stored:[],canApply:false,moves:0};const stored=editSession.draft.filter(b=>b.stored);return {active:true,dirty:editSession.dirty,canUndo:!!editSession.undo.length,canRedo:!!editSession.redo.length,stored,canApply:stored.length===0&&!placement,moves:editSession.undo.length,pathTool:editSession.pathTool};}
let pathCursor=null;
function setLayoutTool(tool){
 if(!editSession||!['','draw','erase'].includes(tool))return;
 if(gesture?.kind==='path')gesture=dragging=null;
 if(placement)cancelPlacement(false);
 clearSelection();
 editSession.pathTool=tool;
 pathCursor=null;
 UI.updatePlacement();
 UI.updateEditToolbar();
}
function pathCell(x,y){return [x,y].map(value=>Math.max(0,Math.min(N-1,Math.floor(value))));}
function canEditPath(x,y,tool){
 if(tool==='erase')return isPath(x,y);
 return !isPath(x,y)&&land(x,y)>0&&!at(x,y)&&!landmarkAt(x,y)&&!nodeAt(x,y);
}
function commitPath(cells){
 const tool=editSession?.pathTool;
 if(!tool)return;
 const paths=new Set(editSession.paths);
 let changed=false;
 for(const key of cells){
  const [x,y]=key.split(',').map(Number);
  if(!canEditPath(x,y,tool))continue;
  if(tool==='erase')paths.delete(key);else paths.add(key);
  changed=true;
 }
 if(!changed)return;
 recordLayout(tool==='erase'?'Erase path':'Draw path');
 editSession.paths=paths;
 touchLayout();
}
function enterEdit(){
 if(editSession)return;cancelPlacement(false);close();
 editSession={draft:deepCopy(state.buildings),paths:savedVillagePaths(),pathTool:'',undo:[],redo:[],revision:1,dirty:false};
 pathCursor=null;editSession.originalKey=layoutKey(layoutSnapshot());
 markWorld();ui();
}
function discardEdit(){cancelPlacement(false);editSession=null;activeB=null;UI.hideSelection();markWorld();ui();toast('Original layout restored');}
function cancelEdit(){if(!editSession)return;if(!editSession.dirty){discardEdit();return;}UI.modal('Discard layout changes?','<p>Your saved village will return to its original layout. Resources and upgrades are kept.</p>',[{label:'Keep editing',onClick:()=>UI.closeModal()},{label:'Discard changes',danger:true,onClick:()=>{UI.closeModal();discardEdit();}}]);}
function applyEdit(){
 if(!editSession)return false;const info=editInfo();if(!info.canApply){toast(info.stored.length?'Place every stored building before saving':'Finish placing this building first');return false;}
 for(const b of editSession.draft){const error=placementProblem(b.type,b.x,b.y,b);if(error){toast(error);return false;}}
 const positions=new Map(editSession.draft.map(b=>[b.id,b]));
 // Merge only layout fields. Completed upgrades and production cannot be overwritten by a draft.
 for(const b of state.buildings){const p=positions.get(b.id);if(p){b.x=p.x;b.y=p.y;b.r=p.r||0;}}
 if(editSession.paths!==savedVillagePaths())state.paths=[...editSession.paths].sort();
 editSession=null;activeB=null;UI.hideSelection();markWorld();ui();toast('Village layout saved');return true;
}
function undoLayout(){if(!editSession?.undo.length)return;cancelPlacement(false);const action=editSession.undo.pop();editSession.redo.push({label:action.label,data:layoutSnapshot()});restoreLayout(action.data);activeB=null;UI.hideSelection();ui();}
function redoLayout(){if(!editSession?.redo.length)return;cancelPlacement(false);const action=editSession.redo.pop();editSession.undo.push({label:action.label,data:layoutSnapshot()});restoreLayout(action.data);activeB=null;UI.hideSelection();ui();}
function stashBuilding(id){const b=getBuilding(id);if(!editSession||!b||b.type==='hq'||b.stored)return;cancelPlacement(false);recordLayout('Store '+types[b.type].name);b.stored=true;activeB=null;UI.hideSelection();touchLayout();ui();}
function stashAll(){if(!editSession)return;cancelPlacement(false);recordLayout('Store buildings');for(const b of editSession.draft)if(b.type!=='hq')b.stored=true;activeB=null;UI.hideSelection();touchLayout();ui();toast('Buildings are in the tray. Place them all before saving.');}
function startUpgrade(id,expectedLevel){
 const now=Date.now();
 advanceSimulation(now);
 const b=getBuilding(id,true);
 if(!b||b.l!==expectedLevel){UI.refreshSelection();toast('Building level has changed');return;}
 const info=upgradeInfo(b);
 if(!info.allowed){UI.refreshSelection();toast(info.reason);return;}
 if(!spend(info.cost))return;
 if(info.seconds){
  b.jobStartedAt=now;
  b.jobDuration=info.seconds*1000;
  b.buildEndsAt=b.jobStartedAt+b.jobDuration;
  b.upgradeTo=info.nextLevel;
 }else{
  b.l=info.nextLevel;
  grantBuildingXp(b.type,true);
  recordBuildingQuestProgress(b.type,true,1,now);
   if(typeof queueConstructionDust==='function')queueConstructionDust(b);
  if(b.type==='hq')state.level=b.l;
 }
 GameAudio.play(info.seconds?'place':'complete');
 markWorld();activeB=b;
 UI.selectBuilding(b);
 UI.closeBuildingPanel?.(id);
 queueUpgradeSpending(b,info.cost);
 ui();
 UI.announceResourceChange?.(types[b.type].name+(info.seconds?' upgrade started.':' upgraded.'));
}
function finishJob(id){
 advanceSimulation();const b=getBuilding(id,true),info=finishJobInfo(b);if(!info.allowed){toast(info.reason);return;}
 UI.modal('Finish '+types[b.type].name+' now?','<p class="dialog-copy">Complete this construction or upgrade immediately and free its builder.</p><div class="cost-summary">'+UI.costMarkup(info.cost,{large:true})+'</div>',[
  {label:'Keep building'},{label:'Finish now',primary:true,onClick:()=>{
   const now=Date.now();
   advanceSimulation(now);
   const live=getBuilding(id,true),check=finishJobInfo(live);
   if(!check.allowed){UI.closeModal();toast(check.reason);return;}
   if(!spend(check.cost))return;
   const upgrading=!!live.upgradeTo;
   live.buildEndsAt=live.lastProducedAt=now;
   advanceSimulation(now);
   UI.closeModal();activeB=live;
   if(upgrading)queueUpgradeSpending(live,check.cost);
   ui();UI.selectBuilding(live);
   if(upgrading)UI.announceResourceChange?.(types[live.type].name+' upgraded. Builder available.');
   else toast('Work completed · builder available');
  }}
 ]);
}
function collectBuilding(id){
 const b=getBuilding(id,true),key=b&&types[b.type].yield;
 return key?collectResources(key,b)[key]||0:0;
}
function collectResources(resource=null,first=null){
 const now=Date.now();
 advanceSimulation(now);
 const totals={},questAmounts={},sources=first?[first,...state.buildings.filter(b=>b!==first)]:state.buildings;
 let flightCount=0,hasOutput=false;
 for(const b of sources){
   const key=types[b.type].yield;
   if(!key||(resource&&key!==resource)||b.buildEndsAt||!b.storedYield)continue;
   hasOutput=true;
   const amount=addResources({[key]:b.storedYield})[key];
   if(!amount)continue;
   b.storedYield-=amount;
   totals[key]=(totals[key]||0)+amount;
   const metric=`produce.${b.type}`;
   questAmounts[metric]=(questAmounts[metric]||0)+amount;
   const position=getBuilding(b.id);
   if(editSession&&position)position.storedYield=b.storedYield;
   if(UI.resourceTarget&&position&&!position.stored)queueResourceFlight(key,amount,bubblePosition(position),{delay:Math.min(flightCount++*85,425)});
 }
 for(const [key,amount] of Object.entries(totals))questAmounts[`gather.${key}`]=amount;
 recordDailyQuestProgress(questAmounts,now);
 GameAudio.collect(totals);
 ui();UI.refreshSelection();
 if(Object.keys(totals).length)UI.announceResourceChange?.('Collected '+costText(totals));
 else toast(hasOutput?'Storage is full':'Nothing to collect');
 return totals;
}
function clearObstacle(key){
 const n=obstacleById(key);if(!n)return;const info=obstacleInfo(n);if(!info.allowed){toast(info.reason);return;}
 const now=Date.now();
 ensureDailyQuests(now);
 if(!spend(info.cost))return;
 state.cleared.push(key);clearedLookup.add(key);
 if(info.kind!=='shrub')state.stats.treesCleared++;
 if(info.kind==='tree'&&treeDistance(n)>=OUTSKIRTS_DISTANCE)state.stats.outskirtsCleared=1;
 const reward=addResources(info.reward);
 const questAmounts=Object.fromEntries(clearanceQuestMetrics(n).map(metric=>[metric,1]));
 for(const [kind,amount] of Object.entries(reward))questAmounts[`gather.${kind}`]=amount;
 recordDailyQuestProgress(questAmounts,now);
 const animate=resourceMotionEnabled(),timing=clearanceTimings[info.kind],delay=animate?timing.fallEnd:0;
 if(animate){
   for(let swing=0;swing<timing.swings;swing++)GameAudio.play(timing.sound,(timing.approach+(swing+.7)*timing.strike)/1000);
 }else GameAudio.play(timing.sound);
 GameAudio.collect(reward,Math.max(.1,delay/1000));
 if(UI.resourceTarget){
   const [x,y]=iso(n.x+.5,n.y+.5);
   for(const [type,amount] of Object.entries(reward))if(amount)queueResourceFlight(type,amount,[x,y-14],{delay});
   if(animate){
     const started=performance.now();
     clearingEffects.push({node:n,started,fallsAt:started+timing.fallEnd,timing});
   }
 }
 markWorld();clearSelection();ui();
 const recovered=Object.values(reward).some(amount=>amount>0);
 UI.announceResourceChange?.(info.name+' cleared. '+(recovered?costText(reward)+' recovered.':'Storage is full.'));
}
function creditQuestReward(reward){
 const caps=resourceCaps(),shortfall={};
 for(const [resource,amount] of Object.entries(reward)){
  const needed=amount+state.res[resource]-caps[resource];
  if(needed>0)shortfall[resource]=needed;
 }
 if(Object.keys(shortfall).length){toast('Free up storage for '+costText(shortfall)+' to claim this reward');return false;}
 addResources(reward);
 return true;
}
function claimDailyReward(expectedDay,origin){
 const info=dailyRewardInfo();
 if(info.claimed||String(info.day)!==expectedDay){UI.updateHUD();return false;}
 const previous={gold:state.res.gold,gems:state.res.gems},lastClaim=state.dailyReward;
 if(!creditQuestReward(info.reward))return false;
 state.dailyReward={day:info.day,gold:info.reward.gold};
 if(!save()){
  Object.assign(state.res,previous);
  state.dailyReward=lastClaim;
  toast('Could not save your daily reward. Try again.');
  return false;
 }
 queueRewardFlights(info.reward,origin);
 GameAudio.play('reward');
 UI.updateHUD();
 UI.announceResourceChange?.('Daily reward claimed. '+costText(info.reward)+'.');
 return true;
}
function claimDailyQuest(key,origin){
 const board=ensureDailyQuests(),quest=board.quests.find(entry=>`${board.day}:${entry.id}`===key);
 if(!quest||!dailyQuestReady(quest)){UI.updateHUD();return false;}
 const reward=dailyQuestReward(quest,board.level);
 if(!creditQuestReward(reward))return false;
 const stones=dailyPowerStones(board,quest);
 if(stones)addPowerStones(stones.element,stones.tier,stones.amount);
 quest.claimed=true;
 queueRewardFlights(reward,origin);
 GameAudio.play('reward');
 ui();
 UI.announceResourceChange?.('Daily quest reward claimed. '+costText(reward)+'.');
 return true;
}
function claimPreviousQuests(_,origin){
 if(!state.pendingMilestones.length)return false;
 const reward=pendingQuestRewards();
 if(!creditQuestReward(reward))return false;
 state.claimedGoals.push(...state.pendingMilestones);
 state.pendingMilestones=[];
 queueRewardFlights(reward,origin);
 GameAudio.play('reward');
 ui();
 UI.announceResourceChange?.('Previous quest rewards claimed. '+costText(reward)+'.');
 return true;
}
function buyStone(){
 const trade=stoneTrade();
 if(!trade.available||!trade.amount||sandboxResources)return false;
 const now=Date.now();
 ensureDailyQuests(now);
 if(!spend(trade.cost))return false;
 const {stone}=addResources({stone:trade.amount});
 recordDailyQuestProgress({'gather.stone':stone,'trade.stone':stone},now);
 GameAudio.collect({stone});
 ui();
 UI.announceResourceChange?.('Bought '+trade.amount.toLocaleString()+' stone');
 return true;
}
function train(){
 const army=armyInfo();
 if(editSession){toast('Save the layout before training');return;}
 if(army.count>=army.capacity){toast('Build or upgrade barracks and camps for more troop spaces');return;}
 const now=Date.now();
 ensureDailyQuests(now);
 if(!spend(army.cost)){toast('Not enough resources');return;}
 state.troops++;
 recordDailyQuestProgress({'train.guards':1},now);
 ui();UI.showArmy();toast('Guard trained');
}
function buildLandingCraft(){
 const now=Date.now();
 advanceSimulation(now);
 const info=landingCraftBuildInfo();
 if(!info.allowed){toast(info.reason);return false;}
 if(!spend(info.cost))return false;
 const jobDuration=info.seconds*1000;
 state.landingCraft.push({berth:info.berth.id,buildEndsAt:now+jobDuration,jobDuration});
 GameAudio.play('place');
 if(placement)cancelPlacement(false);
 UI.closeCatalog?.();
 clearSelection();
 visitHarbour();
 ui();
 toast('Landing craft under construction at berth '+info.berth.id);
 return true;
}
function loadLandingSquad(berth,type,count){
 advanceSimulation();
 const craft=landingCraftAt(berth),quote=landingSquadQuote(craft,type,count);
 if(!quote.allowed){toast(quote.reason);return false;}
 state.res.gold+=quote.refund-quote.cost;
 if(count)craft.squad={type,count,paid:quote.price};
 else delete craft.squad;
 GameAudio.play('place');
 ui();
 UI.announceResourceChange?.(count?'Squad loaded aboard landing craft '+berth+'.':'Landing craft '+berth+' unloaded.');
 return true;
}
function zoomAt(f,sx=width/2,sy=height/2){const old=scale;scale=Math.max(fit*.20,Math.min(fit*4,scale*f));camera.x+=(sx-width/2)*(1/scale-1/old);camera.y+=(sy-height/2)*(1/scale-1/old);clampCamera();}
function clampCamera(){camera.x=Math.max(-1450,Math.min(1450,camera.x));camera.y=Math.max(-820,Math.min(820,camera.y));dirty=true;}
function centerCamera(){
  const hall=worldBuildings().find(b=>b.type==='hq');
  const [x,y]=hall?iso(hall.x+1.5,hall.y+1.5):[0,0];
  const portrait=width<600&&height>width;
  let zoom=portrait?1.60:1.27,offsetX=portrait?0:.043,offsetY=portrait?.034:-.065;
  if(state.coastalStart&&[coastalHallStart,newHeadquartersStart].some(([gx,gy])=>hall?.x===gx&&hall.y===gy)){
    // Leave room in the opening view for the beach beside the village.
    zoom*=.92;
    offsetX+=.055;
    offsetY-=.02;
  }
  scale=fit*zoom;
  camera.x=-x+width*offsetX/scale;
  camera.y=-y+height*offsetY/scale;
  clampCamera();
}
function overviewCamera(){camera.x=0;camera.y=15;scale=Math.max(fit*.20,Math.min((width-38)/3380,(height-146)/1860));clampCamera();}
function visitHarbour(){
 const [x,y]=iso(harbourApproach.x+5.55,harbourApproach.y+.15);
 scale=Math.max(fit*.20,Math.min(fit*4,width/735,height/475));
 camera.x=-x;camera.y=-y;
 clampCamera();
}
let collectedProducer=null;
function clearSelection(){activeB=activeNode=collectedProducer=null;UI.hideSelection();dirty=true;}
function collectProducerTap(b){
 clearSelection();
 collectBuilding(b.id);
 collectedProducer=b.id;
}
function selectMapBuilding(b){
 collectedProducer=null;
 activeB=b;activeNode=null;UI.selectBuilding(b);dirty=true;
}
function setVillageProfile(profile){
 const previous=state.profile;
 const next=normalizeVillageProfile({username:previous.username,...profile});
 if(!validVillageNameLength(next.name,previous.name))return false;
 state.profile=next;
 if(!save()){state.profile=previous;return false;}
 UI.updateHUD();
 return true;
}
const A={
 build:type=>type==='landingCraft'?buildLandingCraft():startPlacement(type),
 loadLandingSquad,
 move:id=>{const b=getBuilding(id);if(b)startPlacement(b.type,b);},upgrade:startUpgrade,finishJob,collect:collectBuilding,stash:stashBuilding,
 rotate:()=>{if(placement&&types[selection].rotatable){placement.rotation=placement.rotation?0:1;UI.updatePlacement();dirty=true;}else if(editSession&&activeB&&types[activeB.type].rotatable){recordLayout('Rotate gate');activeB.r=activeB.r?0:1;touchLayout();UI.selectBuilding(activeB);}},
 confirm:commitPlacement,cancelPlacement,enterEdit,applyEdit,cancelEdit,editPaths:setLayoutTool,undo:undoLayout,redo:redoLayout,stashAll,restore:id=>{const b=getBuilding(id);if(editSession&&b?.stored)startPlacement(b.type,b);},
 clearSelection,clearTree:clearObstacle,center:centerCamera,overview:overviewCamera,zoom:zoomAt,visitHarbour,
 collectAll:()=>collectResources(),collectResource:key=>collectResources(key)[key]||0,train,claimDailyQuest,claimDailyReward,claimPreviousQuests,buyStone,
 setVillageProfile,
 toggleSandbox:()=>{
  if(globalThis.CloudVillage?.link){toast('Sign out of Friends to use Sandbox.');return;}
  sandboxResources=!sandboxResources;ui();UI.refreshSelection();
 },
 newVillage:()=>{
  if(globalThis.CloudVillage?.link){toast('Sign out of Friends before starting a new village.');return;}
  UI.modal('Start a new village?','<p>This replaces your current v11 village, resources and cleared trees. Your older v10 save stays untouched.</p>',[{label:'Keep village',onClick:()=>UI.closeModal()},{label:'Start fresh',danger:true,onClick:()=>{state=fresh();resourceFlights.length=0;editSession=null;cancelPlacement(false);syncLookups();markWorld();close();ui();centerCamera();toast('A fresh start in Oakhaven');}}]);
 },
 setQuality:value=>{qualityMode=value==='balanced'?'balanced':'high';saveVisualSettings();markWorld();UI.updateHUD();},setMotion:value=>{ambientMotion=!!value;saveVisualSettings();dirty=true;},
 setUiSize:value=>{uiSize=normalizeUiSize(value);saveVisualSettings();}
};

function hitObject(sx,sy){
 const wx=(sx-width/2)/scale-camera.x,wy=(sy-height/2)/scale-camera.y;
 const [gx,gy]=grid(sx,sy);
 const list=sceneObjects();
 for(let i=list.length-1;i>=0;i--){
   const o=list[i],bounds=o._bounds;
   if((o.decor&&!o.node&&o.type!=='seaRuin')||wx<bounds.left||wx>bounds.right||wy<bounds.top||wy>bounds.bottom)continue;
   const [x,y]=iso(o.x,o.y),s=o.s||1;
   if(o.building?.buildEndsAt){
     const size=types[o.type].size;
     if(gx>=o.x&&gx<o.x+size&&gy>=o.y&&gy<o.y+size)return o;
     const stage=buildingPhase(o.building,Date.now()).step;
     if(spriteHit(constructionSprite(o,stage),wx-x,wy-y))return o;
     continue;
   }
   if(o.building&&usesScanningModel(o.type)){
     if(spriteHit(scanningSprite(o,lastRenderTime),wx-x,wy-y))return o;
     continue;
   }
   const bend=o.node&&liveSceneryEnabled()?foliageBend(o.type,o.x,o.y,lastRenderTime):0;
   if(modelHit(o.type,o.x,o.y,o.l,x+(wx-x-bend*(wy-y-16))/s,y+16+(wy-y-16)/s,o.options))return o;
 }
 return null;
}
function bubblePosition(b){
 const [x,y]=iso(b.x,b.y),m=objectModelSprite({type:b.type,x:b.x,y:b.y,l:b.l,building:b},'full',4);
 const lift=ambientMotion?Math.sin(lastRenderTime*.003+b.x*.31+b.y*.44)*2:0;
 return [x+m.x+m.w*.5,y+m.y-13+lift];
}
function showsResourceBubble(b){
 if(editSession||selection||b.stored||b.buildEndsAt||b.id===activeB?.id||!types[b.type].yield||!b.storedYield)return false;
 return b.storedYield>=producerCapacity(b.type,b.l)/10;
}
function hitResourceBubble(sx,sy){
 if(editSession||selection)return null;
 const wx=(sx-width/2)/scale-camera.x,wy=(sy-height/2)/scale-camera.y;
 return state.buildings.find(b=>{
  if(!showsResourceBubble(b))return false;
  const [x,y]=bubblePosition(b);
  return Math.abs(wx-x)<16/Math.sqrt(scale)&&Math.abs(wy-y)<15/Math.sqrt(scale);
 });
}
function clickAt(sx,sy){
 const[gx,gy]=grid(sx,sy),x=Math.floor(gx),y=Math.floor(gy);
 if(selection){pending=[x,y];if(placement.wall)placement.path=[pending];UI.updatePlacement();return;}
 const bubble=hitResourceBubble(sx,sy);
 if(bubble){
  if(bubble.id===collectedProducer)selectMapBuilding(bubble);
  else collectProducerTap(bubble);
  return;
 }
 const berth=harbourHit(sx,sy);
 if(berth!==null){clearSelection();if(berth)UI.showLandingCraft(berth);return;}
 const hit=hitObject(sx,sy);if(hit?.type==='seaRuin'){clearSelection();return;}
 const plot=!hit&&at(x,y);
 const building=hit?.building||(types[plot?.type]?.yield?plot:null);
 if(building){
  const resource=types[building.type].yield;
  if(!editSession&&resource&&!building.buildEndsAt&&building.storedYield&&
    building.id!==collectedProducer&&building.id!==activeB?.id&&state.res[resource]<resourceCaps()[resource]){
   collectProducerTap(building);
   return;
  }
  selectMapBuilding(building);
  return;
 }
 const n=hit?.node||nodeAt(x,y);
 if(n){activeB=collectedProducer=null;activeNode=n;UI.selectObstacle(n);dirty=true;return;}
 clearSelection();
}
function dropBuilding(){
 const info=placementInfo();
 if(info.valid)return commitPlacement();
 toast(info.reason);cancelPlacement();
 return false;
}
let gesture=null,holdTimer=0,spaceDown=false;
const modalOpen=()=>UI.isModalOpen?.()||UI.isCatalogOpen?.();
function setPendingFromPointer(e){const g=grid(e.clientX,e.clientY);if(gesture?.origin&&gesture?.gridStart){pending=[gesture.origin[0]+Math.round(g[0]-gesture.gridStart[0]),gesture.origin[1]+Math.round(g[1]-gesture.gridStart[1])];}else pending=g.map(Math.floor);hover=pending;UI.updatePlacement();dirty=true;}
function extendPathStroke(cell){
 for(const point of pathLine(gesture.lastPathCell,cell))gesture.pathCells.add(point.join(','));
 gesture.lastPathCell=cell;
}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{e.preventDefault();if(!modalOpen())zoomAt(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY);},{passive:false});
canvas.addEventListener('pointerdown',e=>{
 if(modalOpen()||pointers.size>=2)return;if(e.button!==0&&e.button!==1&&e.button!==2)return;
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size===2){clearTimeout(holdTimer);if(moving&&gesture?.kind==='place')cancelPlacement();const[a,b]=[...pointers.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2};gesture=dragging=null;return;}
 const g=grid(e.clientX,e.clientY);
 if(editSession?.pathTool&&!spaceDown&&e.button===0){
  pathCursor=pathCell(...g);
  gesture=dragging={id:e.pointerId,kind:'path',lastPathCell:pathCursor,pathCells:new Set([pathCursor.join(',')])};
  return;
 }
 const hit=!selection?hitObject(e.clientX,e.clientY):null;
 gesture={id:e.pointerId,sx:e.clientX,sy:e.clientY,x:e.clientX,y:e.clientY,gridStart:g,moved:false,kind:spaceDown||e.button!==0?'pan':selection?(placement.wall?'wall':'place'):hit?.building&&(editSession||activeB?.id===hit.building.id)?'building':'pan',building:hit?.building};
 dragging=gesture;
 if(gesture.kind==='wall'){placement.start=g.map(Math.floor);pending=placement.start;placement.path=[pending];UI.updatePlacement();}
 if(gesture.kind==='place'){gesture.origin=pending?[...pending]:null;}
 if(!selection&&!editSession?.pathTool&&hit?.building&&e.button===0){holdTimer=setTimeout(()=>{if(gesture&&!gesture.moved&&!pinch){const b=gesture.building;startPlacement(b.type,b);gesture.kind='place';gesture.held=true;gesture.origin=[b.x,b.y];gesture.gridStart=grid(gesture.x,gesture.y);}},350);}
});
canvas.addEventListener('pointermove',e=>{
 const p=pointers.get(e.pointerId);if(p){p.x=e.clientX;p.y=e.clientY;}
 if(pinch&&pointers.size===2){const[a,b]=[...pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;camera.x+=(mx-pinch.x)/scale;camera.y+=(my-pinch.y)/scale;if(pinch.d>0)zoomAt(d/pinch.d,mx,my);pinch={d,x:mx,y:my};return;}
 if(editSession?.pathTool)pathCursor=pathCell(...grid(e.clientX,e.clientY));
 if(!gesture||gesture.id!==e.pointerId){if(selection&&!pending){hover=grid(e.clientX,e.clientY).map(Math.floor);dirty=true;}return;}
 if(gesture.kind==='path'){extendPathStroke(pathCursor);return;}
 const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
 if(Math.hypot(e.clientX-gesture.sx,e.clientY-gesture.sy)>5){gesture.moved=true;clearTimeout(holdTimer);}
 if(gesture.moved){
  if(gesture.kind==='building'){const b=gesture.building;startPlacement(b.type,b);gesture.kind='place';gesture.origin=[b.x,b.y];}
  if(gesture.kind==='pan'){camera.x+=dx/scale;camera.y+=dy/scale;clampCamera();canvas.classList.add('drag');}
  else if(gesture.kind==='wall'){pending=grid(e.clientX,e.clientY).map(Math.floor);placement.path=wallLine(placement.start,pending);UI.updatePlacement();dirty=true;}
  else if(gesture.kind==='place')setPendingFromPointer(e);
 }
 gesture.x=e.clientX;gesture.y=e.clientY;
});
function endPointer(e){
 if(!pointers.has(e.pointerId))return;clearTimeout(holdTimer);pointers.delete(e.pointerId);
 if(pinch){pinch=null;if(pointers.size===1){const[id,p]=pointers.entries().next().value;gesture={id,sx:p.x,sy:p.y,x:p.x,y:p.y,moved:true,kind:'pan'};dragging=gesture;}else gesture=dragging=null;return;}
 if(gesture?.id===e.pointerId){
  const g=gesture,cancelled=e.type==='pointercancel'||e.type==='lostpointercapture';
  if(g.kind==='path'&&!cancelled)extendPathStroke(pathCell(...grid(e.clientX,e.clientY)));
  if(!cancelled&&g.kind==='place'&&moving&&g.moved)setPendingFromPointer(e);
  gesture=dragging=null;canvas.classList.remove('drag');
  if(cancelled){if(moving&&g.kind==='place')cancelPlacement();return;}
  if(g.kind==='path')commitPath(g.pathCells);
  else if(g.kind==='place'&&selection){
    if(!g.moved&&!g.held)pending=grid(e.clientX,e.clientY).map(Math.floor);
    if(moving&&(g.moved||!g.held))dropBuilding();
    else UI.updatePlacement();
  }
  else if(g.kind==='wall'){UI.updatePlacement();}
  else if(!g.moved&&!editSession?.pathTool)clickAt(e.clientX,e.clientY);
 }
}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',endPointer);canvas.addEventListener('lostpointercapture',endPointer);
window.addEventListener('blur',()=>{clearTimeout(holdTimer);if(moving&&gesture?.kind==='place')cancelPlacement();pointers.clear();pinch=gesture=dragging=null;spaceDown=false;canvas.classList.remove('drag');});
const pathArrows={ArrowLeft:[0,1],ArrowRight:[0,-1],ArrowUp:[-1,0],ArrowDown:[1,0]};
canvas.addEventListener('focus',()=>{
 if(editSession?.pathTool)pathCursor??=pathCell(...grid(width/2,height/2));
});
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented||typeof ArchipelagoView!=='undefined'&&ArchipelagoView.opened())return;
 if(e.key==='Escape'){e.preventDefault();if(UI.isModalOpen?.()){UI.closeModal();return;}if(UI.isCatalogOpen?.()){UI.closeCatalog();return;}if(selection){cancelPlacement();return;}if(editSession?.pathTool){setLayoutTool('');return;}if(activeB||activeNode||collectedProducer){clearSelection();return;}if(editSession){cancelEdit();return;}}
 const tag=e.target?.tagName;if(['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes(tag)||e.target?.isContentEditable||e.target?.closest?.('button,a,[role="button"]'))return;
 if(modalOpen())return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&editSession){e.preventDefault();e.shiftKey?redoLayout():undoLayout();return;}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'&&editSession){e.preventDefault();redoLayout();return;}
 if(e.key===' '){spaceDown=true;e.preventDefault();}
 if(editSession?.pathTool&&e.target===canvas&&(e.key==='Enter'||Object.hasOwn(pathArrows,e.key))){
  e.preventDefault();
  pathCursor??=pathCell(...grid(width/2,height/2));
  if(e.key==='Enter')commitPath([pathCursor.join(',')]);
  else{
   const [dx,dy]=pathArrows[e.key];
   pathCursor=pathCell(pathCursor[0]+dx,pathCursor[1]+dy);
   const [x,y]=iso(pathCursor[0]+.5,pathCursor[1]+.5);
   if(!worldPointVisible(x,y,-40)){camera.x=-x;camera.y=-y;clampCamera();}
  }
  return;
 }
 if(e.key==='Enter'&&selection){e.preventDefault();commitPlacement();}
 if(e.key.toLowerCase()==='r')A.rotate();
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='ArrowLeft')camera.x+=30;if(e.key==='ArrowRight')camera.x-=30;if(e.key==='ArrowUp')camera.y+=30;if(e.key==='ArrowDown')camera.y-=30;clampCamera();}
});
window.addEventListener('keyup',e=>{if(e.key===' ')spaceDown=false;});

function roundBox(ctx,x,y,w,h,r,fill,stroke){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}}
const resourceBubbleArt=new Map();
for(const name of resourceKeys){
 const source=document.getElementById(materialIconId(name))?.getAttribute('href');
 if(!source)continue;
 const img=new Image();img.onload=()=>{dirty=true;};
 img.src=source;resourceBubbleArt.set(name,img);
}
function drawResourceSymbol(ctx,type){
 const img=resourceBubbleArt.get(type);
 if(img?.complete&&(img.naturalWidth||img.width))ctx.drawImage(img,-10,-11,20,20);
}
function drawResourceBubble(x,y,type){
 c.save();c.translate(x,y);c.scale(1/Math.sqrt(scale),1/Math.sqrt(scale));
 c.beginPath();c.moveTo(-5,11);c.quadraticCurveTo(-15,11,-15,2);c.lineTo(-15,-5);
 c.quadraticCurveTo(-15,-14,-6,-14);c.lineTo(6,-14);c.quadraticCurveTo(15,-14,15,-5);
 c.lineTo(15,2);c.quadraticCurveTo(15,11,5,11);c.lineTo(0,17);c.closePath();
 c.fillStyle='#fff1b8';c.fill();c.strokeStyle='#694215';c.lineWidth=2;c.lineJoin='round';c.stroke();
 drawResourceSymbol(c,type);c.restore();
}
const resourceFlights=[],clearingEffects=[];
const rewardCanvas=$('rewardEffects'),rewardContext=rewardCanvas?.getContext('2d');
const clearanceTimings={
 tree:{approach:440,strike:390,swings:3,fallEnd:2240,exit:2820,role:'woodworker',activity:'chop',sound:'chop'},
 shrub:{approach:300,strike:440,swings:1,fallEnd:910,exit:1280,role:'woodworker',activity:'prune',sound:'snip'},
 rock:{approach:360,strike:470,swings:2,fallEnd:1520,exit:1960,role:'miner',activity:'breakRock',sound:'chip'}
};
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
function resourceMotionEnabled(){return ambientMotion&&!reducedMotion.matches;}
function queueResourceFlight(type,amount,origin,{delay=0,outgoing=false,viewport=false}={}){
 if(amount<=0||!resourceMotionEnabled()||resourceFlights.length>=(outgoing?40:32))return;
 const hud=UI.resourceTarget?.(type);
 if(!hud)return;
 const [x,y]=viewport?origin:[width/2+(origin[0]+camera.x)*scale,height/2+(origin[1]+camera.y)*scale];
 const distance=Math.hypot(x-hud[0],y-hud[1]);
 const duration=viewport?Math.min(1000,Math.max(580,520+distance*.55)):
   outgoing?Math.min(740,Math.max(460,380+distance*.42)):Math.min(1550,Math.max(1100,930+distance*.62));
 const count=Math.min(amount,amount<30?2:3);
 resourceFlights.push({type,amount,origin,duration,count,outgoing,viewport,gap:viewport?75:outgoing?70:125,started:performance.now()+delay,pulsed:false});
}
function queueRewardFlights(reward,origin){
 if(!origin||!rewardContext||!resourceMotionEnabled())return;
 let delay=0;
 for(const [type,amount] of Object.entries(reward)){
   queueResourceFlight(type,amount,origin,{delay,viewport:true});
   delay+=95;
 }
}
function queueUpgradeSpending(b,cost){
 if(sandboxResources||!resourceMotionEnabled()||!UI.resourceTarget)return;
 const [x,y]=bubblePosition(b);
 let delay=0;
 for(const [type,amount] of Object.entries(cost)){
   queueResourceFlight(type,amount,[x,y+22],{delay,outgoing:true});
   delay+=35;
 }
}
function pendingResourceIncome(type,now){
 if(!resourceMotionEnabled())return 0;
 // Start counting when the first icon from this source reaches the HUD.
 return resourceFlights.reduce((total,f)=>!f.outgoing&&f.type===type&&now<f.started+f.duration?total+f.amount:total,0);
}
function drawResourceEffects(now){
 const hadFlights=resourceFlights.length>0;
 if(!resourceMotionEnabled())resourceFlights.length=0;
 const hasRewards=resourceFlights.some(f=>f.viewport);
 if(hasRewards){
   const density=Math.min(dpr,1.5),w=Math.round(width*density),h=Math.round(height*density);
   if(rewardCanvas.width!==w||rewardCanvas.height!==h){rewardCanvas.width=w;rewardCanvas.height=h;}
   rewardContext.setTransform(density,0,0,density,0,0);
   rewardContext.clearRect(0,0,width,height);
   rewardCanvas.hidden=false;
 }
 for(let i=resourceFlights.length-1;i>=0;i--){
   const f=resourceFlights[i],elapsed=now-f.started,hud=UI.resourceTarget(f.type);
   if(!hud){resourceFlights.splice(i,1);continue;}
   if(elapsed<0)continue;
   if(!f.pulsed&&(f.outgoing||elapsed>=f.duration)){f.pulsed=true;UI.pulseResource(f.type);}
   if(elapsed>=f.duration+(f.count-1)*f.gap){resourceFlights.splice(i,1);continue;}
   const ox=f.viewport?f.origin[0]:Math.max(24,Math.min(width-24,width/2+(f.origin[0]+camera.x)*scale));
   const oy=f.viewport?f.origin[1]:Math.max(82,Math.min(height-50,height/2+(f.origin[1]+camera.y)*scale));
   const ctx=f.viewport?rewardContext:c;
   if(!f.viewport&&!f.outgoing&&elapsed<650){
     const t=elapsed/650;
     c.save();c.globalAlpha=Math.min(1,t*9,(1-t)*4);c.font='850 21px "Trebuchet MS", sans-serif';
     c.textAlign='center';c.lineWidth=4;c.strokeStyle='#203623';c.fillStyle=f.type==='gold'?'#ffe77f':'#f0ffd8';
     const label='+'+f.amount.toLocaleString();
     c.strokeText(label,ox,oy-25-t*28);c.fillText(label,ox,oy-25-t*28);c.restore();
   }
   const [sx,sy]=f.outgoing?hud:[ox,oy], [tx,ty]=f.outgoing?[ox,oy]:hud;
   for(let j=0;j<f.count;j++){
     const t=(elapsed-j*f.gap)/f.duration;
     if(t<0||t>=1)continue;
     const q=f.outgoing?t*(2-t):t*t*(2-t),arc=Math.sin(Math.PI*q),spread=(j-(f.count-1)/2)*19;
     const arcHeight=f.outgoing?Math.min(48,Math.abs(ty-sy)*.23):Math.min(68+Math.abs(spread),Math.max(12,(sy+ty)*.5-36));
     const x=sx+(tx-sx)*q+arc*spread,y=sy+(ty-sy)*q-arc*arcHeight;
     const size=1.60+.42*arc-.66*Math.max(0,(t-.8)*5);
     ctx.save();ctx.translate(x,y);ctx.scale(size,size);ctx.rotate(arc*(j%2?.26:-.22));
     ctx.globalAlpha=Math.min(1,.4+t*10,(1-t)*8);ctx.shadowColor='#25352280';ctx.shadowBlur=4;
     drawResourceSymbol(ctx,f.type);ctx.restore();
   }
 }
 if(rewardCanvas&&!rewardCanvas.hidden&&!resourceFlights.some(f=>f.viewport)){
   rewardCanvas.hidden=true;rewardCanvas.width=1;rewardCanvas.height=1;
 }
 UI.paintResourceMotion?.(now,hadFlights);
}
function clearingActors(now){
 const actors=[];
 for(let i=clearingEffects.length-1;i>=0;i--){
   const {node,started,timing}=clearingEffects[i],elapsed=Math.max(0,now-started);
   const bush=node.type==='shrub',tree=!bush&&node.type!=='rock';
   const {approach,strike,swings,fallEnd,exit,role,activity}=timing;
   const end=exit;
   if(elapsed>=end||!resourceMotionEnabled()){clearingEffects.splice(i,1);continue;}
   const [x,y]=iso(node.x+.5,node.y+.5),s=nodeScale(node),side=rand(node.x,node.y,396)<.5?-1:1;
   if(!worldPointVisible(x,y,200))continue;
   const fallStart=approach+strike*swings;
   const fall=Math.max(0,Math.min(1,(elapsed-fallStart)/(fallEnd-fallStart)));
   const chopping=elapsed>=approach&&elapsed<fallStart;
   const swingTime=chopping?((elapsed-approach)%strike)/strike:0,impact=chopping?Math.max(0,1-Math.abs(swingTime-.7)*12):0;
   const z=node.x+node.y+1;
   if(!tree&&fall<1){
     const collapse=smoothStep(fall);
     actors.push({z,bounds:[x-36,y-42,x+36,y+16],paint(){
       drawModel(node.type,node.x,node.y,node.variant,1-collapse,c,s*(1-collapse*.55));
     }});
   }
   if(tree&&fall<1){
     const model=modelSprite(node.type,node.variant);
     const angle=side*(fall*fall*1.54+impact*.052),cos=Math.cos(angle),sin=Math.sin(angle);
     const left=model.x*s,right=left+model.w*s,top=(model.y-16)*s,bottom=top+model.h*s;
     const corners=[[left,top],[right,top],[left,bottom],[right,bottom]];
     const xs=corners.map(([u,v])=>x+u*cos-v*sin),ys=corners.map(([u,v])=>y+u*sin+v*cos);
     actors.push({z,bounds:[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],paint(){
       c.save();c.translate(x,y);c.rotate(angle);c.scale(s,s);
       c.globalAlpha=Math.min(1,(1-fall)*4);c.drawImage(model.cv,model.x,model.y-16,model.w,model.h);c.restore();
     }});
   }
   const spray=chopping&&swingTime>.68?(swingTime-.68)/.32:fall>0?fall:1;
   if(spray<1)actors.push({z,bounds:[x-36,y-40,x+40,y+18],paint(){
     c.save();c.translate(x,y);
     for(let j=0;j<10;j++){
       const angle=j*2.4,dist=3+spray*(12+j*2);
       c.globalAlpha=(1-spray)*.85;
       c.fillStyle=bush?(j%2?'#cef078':'#5d922c'):tree?(j%2?'#dec089':'#ac743e'):'#c3c7a6';
       c.fillRect(Math.cos(angle)*dist,Math.sin(angle)*dist*.52-8-Math.sin(spray*Math.PI)*12,2+j%3,2);
     }
     c.restore();
   }});
   const entering=1-clampUnit(elapsed/approach),leaving=clampUnit((elapsed-fallEnd)/(end-fallEnd));
   const travel=smoothStep(entering+leaving),lateral=side*(.19+.38*travel),front=.13+.34*travel;
   const gx=node.x+.5-lateral+front,gy=node.y+.5+lateral+front,[footX,footY]=iso(gx,gy);
   const heading=Math.atan2(-lateral-front,lateral-front)+(leaving?Math.PI:0);
   const pose={heading,activity:chopping?activity:travel?'walk':'idle',
     frame:Math.floor((chopping?swingTime:travel?(leaving||1-entering)%1:0)*villagerFrames)};
   const alpha=Math.min(1,elapsed/100,(end-elapsed)/130),variant=rand(node.x,node.y,527)<.5?0:1;
   actors.push(villagerActor(role,variant,pose,{x:footX,y:footY,z:gx+gy,size:1,alpha}));
 }
 return actors;
}
function selectedFootprint(){
 if(selection||UI.isModalOpen?.()||UI.isCatalogOpen?.())return null;
 if(activeB&&!activeB.stored){
   const {size,range}=types[activeB.type],[x,y]=iso(activeB.x+size/2,activeB.y+size/2);
   return {id:activeB.id,x,y,size,range};
 }
 if(!activeNode||!obstacleById(activeNode.id))return null;
 const {id,type}=activeNode,[x,y]=iso(activeNode.x+.5,activeNode.y+.5);
 return {id,x,y,size:type==='shrub'?.62:type==='rock'?.79:1};
}
function drawDefenseRange(ctx,range){
 const radius=range*TW/Math.SQRT2,band=Math.min(18,10/scale),extent=radius+band;
 ctx.save();ctx.scale(1,TH/TW);
 const rim=ctx.createRadialGradient(0,0,0,0,0,extent);
 rim.addColorStop(0,'#22acb211');
 rim.addColorStop((radius-band)/extent,'#22acb219');
 rim.addColorStop(radius/extent,'#7cf4ed86');
 rim.addColorStop(1,'#49d9e200');
 ctx.fillStyle=rim;ctx.beginPath();ctx.arc(0,0,extent,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#defef29e';ctx.lineWidth=1.6/scale;
 ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.stroke();ctx.restore();
}
function drawSelectionGround(ctx,mark,progress=1){
 const {x,y,size,range}=mark;
 ctx.save();ctx.translate(x,y);
 if(range)drawDefenseRange(ctx,range);
 const w=size*TW/2,h=size*TH/2;
 poly(ctx,[[0,-h],[w,0],[0,h],[-w,0]],'#dbffc542');
 const pad=Math.min(14,7/scale)+(1-progress)*Math.min(18,12/scale);
 const rx=w+pad,ry=h+pad*TH/TW;
 const corners=[[0,-ry],[rx,0],[0,ry],[-rx,0]];
 const length=Math.min(.34,17/Math.hypot(rx*scale,ry*scale));
 ctx.beginPath();
 for(let i=0;i<corners.length;i++){
   const [vx,vy]=corners[i],before=corners[(i+3)%4],after=corners[(i+1)%4];
   ctx.moveTo(vx+(before[0]-vx)*length,vy+(before[1]-vy)*length);
   ctx.lineTo(vx,vy);
   ctx.lineTo(vx+(after[0]-vx)*length,vy+(after[1]-vy)*length);
 }
 ctx.globalAlpha=.72+.28*progress;ctx.lineJoin='round';ctx.lineCap='round';
 ctx.lineWidth=6/scale;ctx.strokeStyle='#1b5554';ctx.stroke();
 ctx.lineWidth=3.5/scale;ctx.strokeStyle='#9bffe4';ctx.stroke();
 ctx.restore();
}
function drawPlacementGrid(ctx){
 const paths=!!editSession?.pathTool;
 const corners=[grid(0,0),grid(width,0),grid(width,height),grid(0,height)];
 const xs=corners.map(([x])=>x),ys=corners.map(([,y])=>y);
 const left=Math.max(0,Math.floor(Math.min(...xs))-1),right=Math.min(N,Math.ceil(Math.max(...xs))+1);
 const top=Math.max(0,Math.floor(Math.min(...ys))-1),bottom=Math.min(N,Math.ceil(Math.max(...ys))+1);
 ctx.save();ctx.strokeStyle='#f8f2d333';ctx.lineWidth=.8/scale;ctx.beginPath();
 for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
   if(land(x,y)<(paths?1:2)||landmarkAt(x,y))continue;
   ctx.moveTo(...iso(x,y));ctx.lineTo(...iso(x+1,y));ctx.lineTo(...iso(x+1,y+1));ctx.lineTo(...iso(x,y+1));ctx.closePath();
 }
 ctx.stroke();ctx.restore();
}
function drawPathPreview(ctx){
 const tool=editSession?.pathTool;
 if(!tool||!pathCursor)return;
 const cells=gesture?.kind==='path'?[...gesture.pathCells].map(key=>key.split(',').map(Number)):[pathCursor];
 ctx.save();
 ctx.lineWidth=2/scale;
 for(const [x,y] of cells){
  const valid=canEditPath(x,y,tool);
  if(!valid&&gesture?.kind==='path')continue;
  const [px,py]=iso(x,y);
  diamond(ctx,px,py,valid?(tool==='draw'?'#f6d28ecf':'#da7255a6'):'#78929b54');
  ctx.strokeStyle=valid?(tool==='draw'?'#fff5cc':'#ffe0ce'):'#ffe3d9';
  ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+TW/2,py+TH/2);
  ctx.lineTo(px,py+TH);ctx.lineTo(px-TW/2,py+TH/2);ctx.closePath();ctx.stroke();
 }
 ctx.restore();
}
function previewCells(){return pending?placementCells():hover?[hover]:[];}
function drawPlacementFootprint(ctx){
 if(!selection||!placement)return;
 for(const [x,y] of previewCells()){
   const ok=canPlace(selection,x,y,moving);
   footprint(selection,x,y,ok?'#9ad86370':'#fa806a7d',ok?'#dcffb4':'#ffc0a0',ctx);
 }
}
function movingBuildingActor(now,wallNow=Date.now()){
 if(!moving||!placement||!(pending||hover))return null;
 const [x,y]=pending||hover,type=moving.type;
 const o={x,y,type,l:moving.l,building:moving,alpha:1,z:x+y+types[type].size,
   options:{mask:types[type].wall?wallMask({x,y}):undefined,rotation:placement.rotation}};
 const b=objectBounds(o);
 return {z:o.z,bounds:[b.left-2,b.top-2,b.right+2,b.bottom+2],paint(){
   if(buildingPlotKind(type,o.l)==='plate')drawBuildingGround(o,c);
   if(o.building.buildEndsAt){
     drawConstructionSite(o,buildingPhase(o.building,wallNow).step);
     return;
   }
   drawObjectModel(o,c,now);
   if(rotorTypes.has(type))drawRotor(now,o);
   if(type==='tower')drawWatchtowerGuard(now,o);
   if(type==='quarry')for(const worker of quarryWorkActors(o))worker.paint();
 }};
}
function drawInteractionOverlay(now,list,nowTime=Date.now()){
 if(selection&&placement&&!moving){
  const cells=previewCells(),valid=placementInfo().valid;
  const sorted=cells.map(([x,y])=>({x,y,type:selection,l:placement.statueLevel||1,alpha:valid?.79:.52,options:{mask:types[selection].wall?wallMask({x,y},cells):undefined,rotation:placement.rotation}})).sort((a,b)=>a.x+a.y-b.x-b.y);
  for(const o of sorted)drawObjectModel(o,c,now);
 }
 for(const o of list){
  const b=o.building;
  if(!b||b.stored||b.id===moving?.id)continue;
  if(b.buildEndsAt){drawConstructionProgress(o,nowTime);continue;}
  if(!showsResourceBubble(b))continue;
  drawResourceBubble(...bubblePosition(b),types[b.type].yield);
 }
}

advanceSimulation();UI.init();ui();centerCamera();warmWorld();globalThis.CloudVillage?.boot();
let simulationTicks=0;
function refreshVillage(){
 if(document.hidden)return;
 const changed=advanceSimulation();
 UI.updateHUD();UI.refreshSelection();
 if(selection)UI.updatePlacement();
 if(changed||++simulationTicks%10===0)save(false);
}
setInterval(refreshVillage,1000);
document.addEventListener('visibilitychange',refreshVillage);
window.addEventListener('pagehide',save);
