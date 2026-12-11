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
 const cells=placementCells(),t=types[selection],cost=moving||sandboxResources?{}:scaledCost(t.cost,cells.length);
 let reason=!pending?'Choose a place on the map':!cells.length?'These wall segments are already built':'';
 if(!reason)for(const[x,y]of cells){reason=placementProblem(selection,x,y,moving);if(reason)break;}
 let instant=null,seconds=0;
 if(!moving){
  const info=placement.statueId?null:buildInfo(selection);
  seconds=info?.seconds||0;
  if(!reason){
   if(state.buildings.length+cells.length>1200)reason='Village structure limit reached';
   else if(placement.statueId)reason=statuePlacementReason(readyStatue(placement.statueId));
   else if(info.blocker)reason=info.blocker;
   else if(info.count+cells.length>info.maxCount)reason='This line exceeds the building limit';
  }
  if(info?.instant)instant=instantQuote(info.seconds,cost,reason);
  if(!reason&&info&&!afford(cost))reason=placement.wall?'Not enough resources for the whole line':info.reason;
 }
 return {active:true,type:selection,name:t.name,moving:!!moving,valid:!reason,reason,cost,count:cells.length,wall:placement.wall,repeat:placement.repeat,canRotate:!!t.rotatable,pending:!!pending,seconds,fromStore:placement.fromStore,instant};
}
function startPlacement(type,b=null,statueId=null){
 if(!Object.hasOwn(types,type))return;
 const statue=statueId?readyStatue(statueId):null;
 if(!b){
  const info=statueId?null:buildInfo(type);
  const reason=statueId?statuePlacementReason(statue):info.instant?.allowed?'':info.reason;
  if(reason){toast(reason);return;}
 }
 cancelPlacement(false);UI.closeCatalog?.();UI.closeModal();UI.hideSelection();activeNode=null;
 if(editSession)editSession.pathTool='';
 selection=type;moving=b;placement={type,rotation:b?.r||0,wall:!!types[type].wall&&!b,path:[],repeat:!!types[type].wall&&!b,fromStore:!!b?.stored};
 if(statue){placement.statueId=statue.id;placement.statueLevel=statue.tier+1;}
 const centre=grid(width*.48,height*.50);pending=b&&!b.stored?[b.x,b.y]:findFree(type,...centre);hover=pending;
 if(placement.wall)placement.path=[pending];activeB=b||null;canvas.classList.add('place');markWorld();UI.updatePlacement();UI.updateEditToolbar();
 if(sandboxResources&&!b)canvas.focus({preventScroll:true});
}
function cancelPlacement(refresh=true){selection=null;moving=null;pending=null;hover=null;placement=null;canvas.classList.remove('place');markWorld();if(refresh&&typeof UI!=='undefined'){UI.updatePlacement();UI.updateEditToolbar();}}
function place(x,y){if(!placement)return false;pending=[x,y];if(placement.wall&&!placement.path.length)placement.path=[pending];return commitPlacement();}
function commitPlacement(instant=false){
 if(!placement)return false;
 const info=placementInfo(),quote=instant?info.instant:{allowed:info.valid,reason:info.reason,cost:info.cost};
 if(!quote?.allowed){toast(quote?.reason||'This construction is unavailable');return false;}
 const cells=placementCells(),type=selection,rotation=placement.rotation;
 if(moving){
  const b=moving,id=b.id;if(editSession)recordLayout('Move '+types[b.type].name);
  b.x=pending[0];b.y=pending[1];b.r=rotation;delete b.stored;
  GameAudio.play('place');
 if(editSession)touchLayout();else markWorld();cancelPlacement(false);activeB=getBuilding(id);ui(!editSession);UI.selectBuilding(activeB);toast(editSession?'Moved in draft layout':'Building moved');return true;
 }
 if(placement.statueId)return deployFinishedStatue(placement.statueId,...cells[0]);
 const repeat=placement.repeat;
 const now=Date.now();
 ensureDailyQuests(now);
 // Rechecked together immediately before mutation: an invalid line never partly builds.
 if(!spend(quote.cost))return false;
 const seconds=instant?0:info.seconds;
 const created=[];
 for(const[x,y]of cells){
  const b={id:'b'+state.nextId++,type,x,y,l:1,r:rotation,storedYield:0,lastProducedAt:now};
  if(seconds)Object.assign(b,{jobStartedAt:now,jobDuration:seconds*1000,buildEndsAt:now+seconds*1000,jobCost:{...types[type].cost}});
  state.buildings.push(b);created.push(b);
 }
 if(!seconds){
  grantBuildingXp(type,false,created.length);recordBuildingQuestProgress(type,false,created.length,now);
  if(typeof queueConstructionDust==='function')created.forEach(queueConstructionDust);
 }
 if(types[type].wall)state.stats.wallsBuilt+=created.length;
 GameAudio.play(instant||sandboxResources?'complete':'place');
 markWorld();cancelPlacement(false);ui();
 toast(created.length>1?created.length+' connected wall segments built':seconds?'Construction started':types[type].name+' placed');
 if(repeat&&buildInfo(type).allowed){startPlacement(type);pending=null;placement.path=[];UI.updatePlacement();}
 else if(created.length===1){activeB=created[0];UI.selectBuilding(activeB);}
 return true;
}
function confirmInstant(title,quote,commit){
 if(!quote?.allowed){toast(quote?.reason||'This work is unavailable');return;}
 UI.modal(title,'<p class="dialog-copy">Use crystals to complete this work immediately.</p><div class="cost-summary">'+UI.costMarkup(quote.cost,{large:true})+'</div>',[
  {label:'Cancel'},
  {label:'Instant',primary:true,onClick:()=>{UI.closeModal();commit(quote.cost.gems);}}
 ]);
}
function instantPlacement(){
 const draft=placement,location=JSON.stringify(placementCells()),info=placementInfo();
 confirmInstant('Build '+info.name+' now?',info.instant,gems=>{
  advanceSimulation();
  const current=placementInfo();
  if(draft!==placement||location!==JSON.stringify(placementCells())||current.instant?.cost.gems!==gems){
   toast('Construction has changed');return;
  }
  commitPlacement(true);
 });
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
 GameAudio.play('tap');
 touchLayout();
}
function enterEdit(){
 if(editSession)return;cancelPlacement(false);close();
 editSession={draft:deepCopy(state.buildings),paths:savedVillagePaths(),pathTool:'',undo:[],redo:[],revision:1,dirty:false};
 pathCursor=null;editSession.originalKey=layoutKey(layoutSnapshot());
 markWorld();ui(false);
}
function discardEdit(){cancelPlacement(false);editSession=null;activeB=null;UI.hideSelection();markWorld();ui(false);toast('Original layout restored');}
function cancelEdit(){if(!editSession)return;if(!editSession.dirty){discardEdit();return;}UI.modal('Discard layout changes?','<p>Your saved village will return to its original layout. Resources and upgrades are kept.</p>',[{label:'Keep editing',onClick:()=>UI.closeModal()},{label:'Discard changes',danger:true,onClick:()=>{UI.closeModal();discardEdit();}}]);}
function applyEdit(){
 if(!editSession)return false;const info=editInfo();if(!info.canApply){toast(info.stored.length?'Place every stored building before saving':'Finish placing this building first');return false;}
 for(const b of editSession.draft){const error=placementProblem(b.type,b.x,b.y,b);if(error){toast(error);return false;}}
 const positions=new Map(editSession.draft.map(b=>[b.id,b]));
 // Merge only layout fields. Completed upgrades and production cannot be overwritten by a draft.
 for(const b of state.buildings){const p=positions.get(b.id);if(p){b.x=p.x;b.y=p.y;b.r=p.r||0;}}
 if(editSession.paths!==savedVillagePaths())state.paths=[...editSession.paths].sort();
 editSession=null;activeB=null;UI.hideSelection();markWorld();ui(info.dirty);toast('Village layout saved');return true;
}
function undoLayout(){if(!editSession?.undo.length)return;cancelPlacement(false);const action=editSession.undo.pop();editSession.redo.push({label:action.label,data:layoutSnapshot()});restoreLayout(action.data);activeB=null;UI.hideSelection();ui(false);}
function redoLayout(){if(!editSession?.redo.length)return;cancelPlacement(false);const action=editSession.redo.pop();editSession.undo.push({label:action.label,data:layoutSnapshot()});restoreLayout(action.data);activeB=null;UI.hideSelection();ui(false);}
function stashBuilding(id){const b=getBuilding(id);if(!editSession||!b||b.type==='hq'||b.stored)return;cancelPlacement(false);recordLayout('Store '+types[b.type].name);b.stored=true;activeB=null;UI.hideSelection();touchLayout();ui(false);}
function stashAll(){if(!editSession)return;cancelPlacement(false);recordLayout('Store buildings');for(const b of editSession.draft)if(b.type!=='hq')b.stored=true;activeB=null;UI.hideSelection();touchLayout();ui(false);toast('Buildings are in the tray. Place them all before saving.');}
function startUpgrade(id,expectedLevel,instant=false,expectedGems){
 const now=Date.now();
 advanceSimulation(now);
 const b=getBuilding(id,true);
 if(!b||b.l!==expectedLevel){UI.refreshSelection();toast('Building level has changed');return;}
 const info=upgradeInfo(b);
 const quote=instant?info.instant:info;
 if(!quote?.allowed){UI.refreshSelection();toast(quote?.reason||'This upgrade is unavailable');return;}
 if(instant&&quote.cost.gems!==expectedGems){toast('Upgrade cost has changed');return;}
 if(!spend(quote.cost))return;
 if(info.seconds){
  b.jobStartedAt=now;
  b.jobDuration=info.seconds*1000;
  b.buildEndsAt=instant?now:b.jobStartedAt+b.jobDuration;
  b.upgradeTo=info.nextLevel;
  if(!instant)b.jobCost={...quote.cost};
  if(instant)advanceSimulation(now);
 }else{
  const gained=buildingStatLevel(b.type,info.nextLevel)-currentBuildingStatLevel(b);
  b.l=info.nextLevel;
  grantBuildingXp(b.type,true,gained);
  recordBuildingQuestProgress(b.type,true,1,now);
   if(typeof queueConstructionDust==='function')queueConstructionDust(b);
  if(b.type==='hq')state.level=b.l;
 }
 if(!instant)GameAudio.play(info.seconds?'place':'complete');
 markWorld();activeB=b;
 UI.selectBuilding(b);
 UI.closeBuildingPanel?.(id);
 queueUpgradeSpending(b,quote.cost);
 ui();
 UI.announceResourceChange?.(types[b.type].name+(info.seconds&&!instant?' upgrade started.':' upgraded.'));
}
function instantUpgrade(id,expectedLevel){
 const b=getBuilding(id,true);
 if(!b||b.l!==expectedLevel){toast('Building level has changed');return;}
 confirmInstant('Upgrade '+types[b.type].name+' now?',upgradeInfo(b).instant,gems=>startUpgrade(id,expectedLevel,true,gems));
}
function constructionJobName(job,key){
 return job.type?types[job.type].name:key==='gunboat'?'Gunboat':'Landing Craft';
}
function finishJob(key){
 advanceSimulation();
 const job=constructionJobAt(key),info=finishJobInfo(job);
 if(!info.remaining){toast(info.reason);return;}
 const deadline=job.buildEndsAt,name=constructionJobName(job,key);
 UI.modal('Finish '+name+' now?','<div class="job-dialog" data-finish-dialog="'+key+'" data-job-deadline="'+deadline+'">'+
  '<p class="job-dialog-time">Time remaining <strong data-countdown="'+deadline+'" data-finished-label="Complete">'+durationLabel(info.remaining)+'</strong></p>'+
  '<div class="job-dialog-price"><span>Finish now for</span><span class="job-finish-price">'+UI.costMarkup(info.cost,{large:true})+'</span></div>'+
  '<p class="requirement-note job-finish-reason"'+(info.reason?'':' hidden')+'>'+info.reason+'</p></div>',[
  {label:'Keep working'},{label:'Finish now',primary:true,
   disabled:()=>constructionJobAt(key)!==job||job.buildEndsAt!==deadline||!finishJobInfo(job).allowed,onClick:()=>{
   const now=Date.now();
   advanceSimulation(now);
   if(constructionJobAt(key)!==job||job.buildEndsAt!==deadline){toast('This job is no longer active');return;}
   const check=finishJobInfo(job);
   if(!check.allowed){toast(check.reason);return;}
   if((check.cost.gems||0)>(info.cost.gems||0)){toast('The finish cost has changed');return;}
   if(!spend(check.cost))return;
   const upgrading=!!job.upgradeTo;
   job.buildEndsAt=now;
   if(job.type)job.lastProducedAt=now;
   advanceSimulation(now);
   if(job.type&&upgrading)queueUpgradeSpending(job,check.cost);
   ui();UI.refreshSelection();
   if(upgrading)UI.announceResourceChange?.(name+' upgraded. Builder available.');
   else toast('Work completed · builder available');
  }}
 ],'clock');
}
function cancelJob(key){
 advanceSimulation();
 const job=constructionJobAt(key),deadline=job?.buildEndsAt;
 if(!deadline){toast('This job is already complete');return;}
 if(editSession){toast('Save your layout before cancelling work');return;}
 const upgrading=!!job.upgradeTo,name=constructionJobName(job,key),verb=upgrading?'upgrading':'building';
 const costLabel=job.jobCost?'original cost':'listed cost';
 const refund=Object.fromEntries(Object.entries(constructionJobCost(job,key)).map(([resource,amount])=>[resource,Math.floor(amount/2)]));
 UI.modal('Stop '+verb+' '+name+'?','<p class="dialog-copy">Do you really want to stop '+verb+' '+name+
  '? You’ll get back 50% of the '+costLabel+', rounded down.</p><div class="cost-summary">'+UI.costMarkup(refund,{large:true,reward:true,freeLabel:'No resources to refund'})+'</div>',[
  {label:'Keep working'},{label:'Stop '+verb,danger:true,onClick:()=>{
   const now=Date.now();
   advanceSimulation(now);
   if(constructionJobAt(key)!==job||job.buildEndsAt!==deadline){toast('This job is no longer active');return;}
   if(editSession){toast('Save your layout before cancelling work');return;}
   const {res,buildings,landingCraft}=state,previous={...job};
   state.res={...res};
   for(const [resource,amount] of Object.entries(refund))state.res[resource]=Math.min(1e12,res[resource]+amount);
   if(upgrading){
    for(const field of constructionJobFields)delete job[field];
    if(job.type)job.lastProducedAt=now;
   }else if(job.type)state.buildings=buildings.filter(building=>building!==job);
   else state.landingCraft=landingCraft.filter(craft=>craft!==job);
   if(!save()){
    state.res=res;state.buildings=buildings;state.landingCraft=landingCraft;Object.assign(job,previous);
    toast('Cancellation could not be saved');
    return;
   }
   if(!upgrading&&activeB===job)activeB=null;
   markWorld();UI.updateHUD();UI.refreshSelection();
   toast(upgrading?'Upgrade stopped · builder available':'Construction stopped · builder available');
  }}
 ],'close');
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
 ui(Object.keys(totals).length>0);UI.refreshSelection();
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
function tradeAtMarket(key,origin){
 const now=Date.now();
 advanceSimulation(now);
 const board=marketplaceBoard(now),offer=board&&marketplaceOffers(board).find(card=>card.key===key);
 const reason=offer?marketplaceTradeReason(offer,resourceCaps()):'This offer has changed';
 if(reason){toast(reason);UI.updateHUD();return false;}
 const {slot,payment,price,reward,amount}=offer;
 const previousQuests=deepCopy(state.dailyQuests);
 state.res[payment]-=price;
 state.res[reward]+=amount;
 board.used[slot]++;
 const rewardResources={[reward]:amount};
 const progress={['gather.'+reward]:amount};
 if(reward==='stone'||reward==='gold')progress['trade.'+reward]=amount;
 recordDailyQuestProgress(progress,now);
 if(!save()){
  state.res[payment]+=price;
  state.res[reward]-=amount;
  board.used[slot]--;
  state.dailyQuests=previousQuests;
  toast('Could not save your trade. Try again.');
  return false;
 }
 queueRewardFlights(rewardResources,origin);
 GameAudio.collect(rewardResources);
 UI.updateHUD();
 UI.announceResourceChange?.('Received '+amount.toLocaleString()+' '+reward);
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
function buildLandingCraft(instant=false,expectedBerth,expectedGems){
 const now=Date.now();
 advanceSimulation(now);
 const info=landingCraftBuildInfo();
 const quote=instant?info.instant:info;
 if(!quote?.allowed){toast(quote?.reason||'This order is unavailable');return false;}
 if((expectedBerth!==undefined&&expectedBerth!==info.berth.id)||(instant&&quote.cost.gems!==expectedGems)){
  toast('Landing craft order has changed');return false;
 }
 if(!spend(quote.cost))return false;
 const berth=info.berth.id,jobDuration=instant?0:info.seconds*1000;
 state.landingCraft.push({berth,l:1,...(jobDuration?{buildEndsAt:now+jobDuration,jobDuration,jobCost:{...quote.cost}}:{})});
 GameAudio.play(jobDuration?'place':'complete');
 if(placement)cancelPlacement(false);
 UI.closeCatalog?.();
 UI.closeModal();
 clearSelection();
 visitHarbour();
 ui();
 toast(jobDuration?'Landing craft under construction at berth '+berth:'Landing craft ready at berth '+berth);
 return true;
}
function instantLandingCraft(berth){
 const info=landingCraftBuildInfo();
 if(info.berth?.id!==berth){toast('Landing craft order has changed');return;}
 confirmInstant('Build Landing Craft now?',info.instant,gems=>buildLandingCraft(true,berth,gems));
}
function upgradeLandingCraft(berth,expectedLevel,instant=false,expectedGems){
 const now=Date.now();
 advanceSimulation(now);
 const craft=vesselAt(berth),info=landingCraftUpgradeInfo(craft,berth==='gunboat');
 const quote=instant?info.instant:info;
 if(info.level!==expectedLevel||instant&&quote?.cost.gems!==expectedGems){
  toast('The upgrade has changed');return false;
 }
 if(!quote?.allowed){toast(quote?.reason||'This upgrade is unavailable');return false;}
 if(!spend(quote.cost))return false;
 craft.upgradeTo=info.nextLevel;
 craft.jobDuration=instant?0:info.seconds*1000;
 craft.buildEndsAt=now+craft.jobDuration;
 if(craft.jobDuration){craft.jobCost={...quote.cost};GameAudio.play('place');}
 else advanceSimulation(now);
 ui();
 if(craft.buildEndsAt)finishJob(berth);
 else UI.closeModal();
 return true;
}
function instantLandingCraftUpgrade(berth,expectedLevel){
 const info=landingCraftUpgradeInfo(vesselAt(berth),berth==='gunboat');
 if(info.level!==expectedLevel){toast('The upgrade has changed');return;}
 confirmInstant(berth==='gunboat'?'Upgrade Gunboat now?':'Upgrade Landing Craft now?',info.instant,gems=>upgradeLandingCraft(berth,expectedLevel,true,gems));
}
function startGunboatResearch(type,expectedLevel){
 const now=Date.now();
 advanceSimulation(now);
 const info=gunboatResearchInfo(type,now);
 if(!info?.allowed||info.level!==expectedLevel){toast(info?.reason||'The upgrade has changed');return false;}
 const gold=state.res.gold,boat={...state.gunboat};
 if(!spend(info.cost))return false;
 if(sandboxResources)state.gunboat.abilityLevels={...boat.abilityLevels,[type]:info.level+1};
 else state.gunboat.abilityResearch={type,endsAt:now+info.next.minutes*60000};
 if(!save()){
  state.gunboat=boat;
  state.res.gold=gold;
  toast('Could not save this upgrade.');
  return false;
 }
 GameAudio.play(sandboxResources?'complete':'place');
 UI.updateHUD();
 return true;
}
function loadLandingSquad(berth,type,count){
 advanceSimulation();
 const craft=landingCraftAt(berth),quote=landingSquadQuote(craft,type,count);
 if(!quote.allowed){toast(quote.reason);return false;}
 const previousGold=state.res.gold,previousCraft={...craft};
 state.res.gold+=quote.refund-quote.cost;
 craft.squad={type,count,paid:quote.price};
 delete craft.lastTroopType;
 if(!save()){
  state.res.gold=previousGold;
  state.landingCraft[state.landingCraft.indexOf(craft)]=previousCraft;
  toast('Troop changes could not be saved.');
  return false;
 }
 if(!landingCraftFull(previousCraft))UI.animateLandingRampClose?.(craft);
 UI.closeTroopPicker?.(berth);
 GameAudio.play('place');
 dirty=true;
 UI.updateHUD();
 UI.refreshSelection();
 UI.announceResourceChange?.('Squad loaded aboard landing craft '+berth+'.');
 return true;
}
function reinforceLandingCrafts(confirmed){
 advanceSimulation();
 const {orders,gold,reason}=landingReinforcementQuote();
 if(reason){toast(reason);return false;}
 if(confirmed!==JSON.stringify(orders)){toast('Reinforcements changed. Review the updated order.');return false;}
 const previousGold=state.res.gold,previousCraft=deepCopy(state.landingCraft);
 state.res.gold-=gold;
 for(const {berth,type,count,price} of orders){
  const craft=landingCraftAt(berth);
  craft.squad={type,count,paid:(craft.squad?.paid??0)+price};
  delete craft.lastTroopType;
 }
 if(!save()){
  state.res.gold=previousGold;state.landingCraft=previousCraft;
  toast('Reinforcements could not be saved.');
  return false;
 }
 for(const {berth} of orders)UI.animateLandingRampClose?.(landingCraftAt(berth));
 GameAudio.play('place');
 dirty=true;UI.updateHUD();
 UI.refreshSelection();
 toast(orders.length===1?'1 landing craft reinforced':orders.length+' landing craft reinforced');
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
 if(!collectBuilding(b.id))GameAudio.play('tap');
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
 loadLandingSquad,reinforceLandingCrafts,instantUpgrade,instantPlacement,finishLandingCraft:finishJob,
 move:id=>{const b=getBuilding(id);if(b)startPlacement(b.type,b);},upgrade:startUpgrade,finishJob,cancelJob,collect:collectBuilding,stash:stashBuilding,
 rotate:()=>{if(placement&&types[selection].rotatable){placement.rotation=placement.rotation?0:1;UI.updatePlacement();dirty=true;}else if(editSession&&activeB&&types[activeB.type].rotatable){recordLayout('Rotate gate');activeB.r=activeB.r?0:1;touchLayout();UI.selectBuilding(activeB);}},
 confirm:()=>commitPlacement(),cancelPlacement,enterEdit,applyEdit,cancelEdit,editPaths:setLayoutTool,undo:undoLayout,redo:redoLayout,stashAll,restore:id=>{const b=getBuilding(id);if(editSession&&b?.stored)startPlacement(b.type,b);},
 clearSelection,clearTree:clearObstacle,center:centerCamera,overview:overviewCamera,zoom:zoomAt,visitHarbour,
 collectAll:()=>collectResources(),collectResource:key=>collectResources(key)[key]||0,train,claimDailyQuest,claimDailyReward,claimPreviousQuests,tradeAtMarket,
 setVillageProfile,
 setQuality:value=>{
  const quality=normalizeQualityMode(value);
  if(qualityMode===quality)return;
  qualityMode=quality;ambientMotion=quality!=='low'&&!sceneryMotionPreference.matches;
  saveVisualSettings();size();markWorld();UI.updateHUD();
 },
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
function showsResourceBubble(b,now=Date.now()){
 if(editSession||selection||b.stored||b.buildEndsAt||b.id===activeB?.id)return false;
 if(b.type==='market')return !state.marketplace?.seen||state.marketplace.day<dailyQuestDay(now);
 return !!types[b.type].yield&&b.storedYield>=producerCapacity(b.type,b.l)/10;
}
function hitResourceBubble(sx,sy){
 if(editSession||selection)return null;
 const wx=(sx-width/2)/scale-camera.x,wy=(sy-height/2)/scale-camera.y;
 const now=Date.now();
 return state.buildings.find(b=>{
  if(!showsResourceBubble(b,now))return false;
  const [x,y]=bubblePosition(b);
  return Math.abs(wx-x)<16/Math.sqrt(scale)&&Math.abs(wy-y)<15/Math.sqrt(scale);
 });
}
function clickAt(sx,sy){
 const[gx,gy]=grid(sx,sy),x=Math.floor(gx),y=Math.floor(gy);
 if(selection){pending=[x,y];if(placement.wall)placement.path=[pending];UI.updatePlacement();return;}
 const bubble=hitResourceBubble(sx,sy);
 if(bubble){
  if(bubble.type==='market'){GameAudio.play('tap');clearSelection();UI.showMarketplace();}
  else if(bubble.id===collectedProducer){GameAudio.play('tap');selectMapBuilding(bubble);}
  else collectProducerTap(bubble);
  return;
 }
 const berth=harbourHit(sx,sy);
 if(berth!==null){
  if(berth){GameAudio.play('tap');activeB=activeNode=collectedProducer=null;UI.selectLandingCraft(berth);dirty=true;}
  else clearSelection();
  return;
 }
 const hit=hitObject(sx,sy);if(hit?.type==='seaRuin'){clearSelection();return;}
 const plot=!hit&&at(x,y);
 const building=hit?.building||(plot?.type==='market'||types[plot?.type]?.yield?plot:null);
 if(building){
  const resource=types[building.type].yield;
  if(resource&&showsResourceBubble(building)&&building.id!==collectedProducer&&state.res[resource]<resourceCaps()[resource]){
   collectProducerTap(building);
   return;
  }
  GameAudio.play('tap');
  selectMapBuilding(building);
  return;
 }
 const n=hit?.node||nodeAt(x,y);
 if(n){GameAudio.play('tap');activeB=collectedProducer=null;activeNode=n;UI.selectObstacle(n);dirty=true;return;}
 clearSelection();
}
function dropBuilding(){
 const info=placementInfo();
 if(info.valid)return commitPlacement();
 toast(info.reason);cancelPlacement();
 return false;
}
let gesture=null,holdTimer=0,spaceDown=false;
const modalOpen=()=>villageLoading||UI.isModalOpen?.()||UI.isCatalogOpen?.();
function setPendingFromPointer(x,y){const g=grid(x,y);if(gesture?.origin&&gesture?.gridStart){pending=[gesture.origin[0]+Math.round(g[0]-gesture.gridStart[0]),gesture.origin[1]+Math.round(g[1]-gesture.gridStart[1])];}else pending=g.map(Math.floor);hover=pending;UI.updatePlacement();dirty=true;}
function extendPathStroke(cell){
 for(const point of pathLine(gesture.lastPathCell,cell))gesture.pathCells.add(point.join(','));
 gesture.lastPathCell=cell;
}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{e.preventDefault();if(villageRunning&&!modalOpen())zoomAt(Math.exp(-e.deltaY*.0015),...gameViewport.point(e.clientX,e.clientY));},{passive:false});
canvas.addEventListener('pointerdown',e=>{
 if(!villageRunning||modalOpen()||pointers.size>=2)return;if(e.button!==0&&e.button!==1&&e.button!==2)return;
 const [x,y]=gameViewport.point(e.clientX,e.clientY);
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x,y});
 if(pointers.size===2){clearTimeout(holdTimer);if(moving&&gesture?.kind==='place')cancelPlacement();const[a,b]=[...pointers.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2};gesture=dragging=null;return;}
 const g=grid(x,y);
 if(editSession?.pathTool&&!spaceDown&&e.button===0){
  pathCursor=pathCell(...g);
  gesture=dragging={id:e.pointerId,kind:'path',lastPathCell:pathCursor,pathCells:new Set([pathCursor.join(',')])};
  return;
 }
 const hit=!selection?hitObject(x,y):null;
 gesture={id:e.pointerId,sx:x,sy:y,x,y,gridStart:g,moved:false,kind:spaceDown||e.button!==0?'pan':selection?(placement.wall?'wall':'place'):hit?.building&&(editSession||activeB?.id===hit.building.id)?'building':'pan',building:hit?.building};
 dragging=gesture;
 if(gesture.kind==='wall'){placement.start=g.map(Math.floor);pending=placement.start;placement.path=[pending];UI.updatePlacement();}
 if(gesture.kind==='place'){gesture.origin=pending?[...pending]:null;}
 if(!selection&&!editSession?.pathTool&&hit?.building&&e.button===0){holdTimer=setTimeout(()=>{if(gesture&&!gesture.moved&&!pinch){const b=gesture.building;startPlacement(b.type,b);gesture.kind='place';gesture.held=true;gesture.origin=[b.x,b.y];gesture.gridStart=grid(gesture.x,gesture.y);}},350);}
});
canvas.addEventListener('pointermove',e=>{
 if(!villageRunning)return;
 const [x,y]=gameViewport.point(e.clientX,e.clientY);
 const p=pointers.get(e.pointerId);if(p){p.x=x;p.y=y;}
 if(pinch&&pointers.size===2){const[a,b]=[...pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;camera.x+=(mx-pinch.x)/scale;camera.y+=(my-pinch.y)/scale;if(pinch.d>0)zoomAt(d/pinch.d,mx,my);pinch={d,x:mx,y:my};return;}
 if(editSession?.pathTool)pathCursor=pathCell(...grid(x,y));
 if(!gesture||gesture.id!==e.pointerId){if(selection&&!pending){hover=grid(x,y).map(Math.floor);dirty=true;}return;}
 if(gesture.kind==='path'){extendPathStroke(pathCursor);return;}
 const dx=x-gesture.x,dy=y-gesture.y;
 if(Math.hypot(x-gesture.sx,y-gesture.sy)>5){gesture.moved=true;clearTimeout(holdTimer);}
 if(gesture.moved){
  if(gesture.kind==='building'){const b=gesture.building;startPlacement(b.type,b);gesture.kind='place';gesture.origin=[b.x,b.y];}
  if(gesture.kind==='pan'){camera.x+=dx/scale;camera.y+=dy/scale;clampCamera();canvas.classList.add('drag');}
  else if(gesture.kind==='wall'){pending=grid(x,y).map(Math.floor);placement.path=wallLine(placement.start,pending);UI.updatePlacement();dirty=true;}
  else if(gesture.kind==='place')setPendingFromPointer(x,y);
 }
 gesture.x=x;gesture.y=y;
});
function endPointer(e){
 if(!pointers.has(e.pointerId))return;clearTimeout(holdTimer);pointers.delete(e.pointerId);
 if(pinch){pinch=null;if(pointers.size===1){const[id,p]=pointers.entries().next().value;gesture={id,sx:p.x,sy:p.y,x:p.x,y:p.y,moved:true,kind:'pan'};dragging=gesture;}else gesture=dragging=null;return;}
 if(gesture?.id===e.pointerId){
  const g=gesture,cancelled=e.type==='pointercancel'||e.type==='lostpointercapture';
  const [x,y]=gameViewport.point(e.clientX,e.clientY);
  if(g.kind==='path'&&!cancelled)extendPathStroke(pathCell(...grid(x,y)));
  if(!cancelled&&g.kind==='place'&&(moving||sandboxResources)&&g.moved)setPendingFromPointer(x,y);
  gesture=dragging=null;canvas.classList.remove('drag');
  if(cancelled){if(moving&&g.kind==='place')cancelPlacement();return;}
  if(g.kind==='path')commitPath(g.pathCells);
  else if(g.kind==='place'&&selection){
    const tapped=!g.moved&&!g.held;
    if(tapped)pending=grid(x,y).map(Math.floor);
    if(moving&&(g.moved||!g.held))dropBuilding();
    else if(!sandboxResources||moving||!commitPlacement()){
      if(tapped)GameAudio.play('tap');
      UI.updatePlacement();
    }
  }
  else if(g.kind==='wall'){
    if(sandboxResources){
      pending=grid(x,y).map(Math.floor);placement.path=wallLine(placement.start,pending);
      if(commitPlacement())return;
    }
    if(!g.moved)GameAudio.play('tap');
    UI.updatePlacement();
  }
  else if(!g.moved&&!editSession?.pathTool)clickAt(x,y);
 }
}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',endPointer);canvas.addEventListener('lostpointercapture',endPointer);
function releaseWorldPointer(){
 clearTimeout(holdTimer);if(moving&&gesture?.kind==='place')cancelPlacement();
 pointers.clear();pinch=gesture=dragging=null;spaceDown=false;canvas.classList.remove('drag');
}
window.addEventListener('blur',releaseWorldPointer);
const pathArrows={ArrowLeft:[0,1],ArrowRight:[0,-1],ArrowUp:[-1,0],ArrowDown:[1,0]};
canvas.addEventListener('focus',()=>{
 if(editSession?.pathTool)pathCursor??=pathCell(...grid(width/2,height/2));
});
window.addEventListener('keydown',e=>{
 if(!villageRunning||villageLoading||e.defaultPrevented||typeof ArchipelagoView!=='undefined'&&ArchipelagoView.opened()||
     typeof BattleView!=='undefined'&&BattleView.opened())return;
 if(e.key==='Escape'){e.preventDefault();if(UI.isModalOpen?.()){UI.closeModal();return;}if(UI.isCatalogOpen?.()){UI.closeCatalog();return;}if(selection){cancelPlacement();return;}if(editSession?.pathTool){setLayoutTool('');return;}if(activeB||activeNode||collectedProducer||UI.selectedLandingCraft?.()){clearSelection();return;}if(editSession){cancelEdit();return;}}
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
for(const name of [...resourceKeys,'marketplace']){
 const source=name==='marketplace'?'data:image/svg+xml,'+encodeURIComponent(icon(name,64).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ')):
  document.getElementById(materialIconId(name))?.getAttribute('href');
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
   const mine=mineRules[activeB.type];
   return {id:activeB.id,x,y,size,range:mine?.splash??range,trigger:mine?.trigger};
 }
 const activeBerth=UI.selectedLandingCraft?.();
 if(activeBerth==='gunboat'){
   const [length,beam]=harbourBoatDimensions[currentGunboatTier()-1];
   const [x,y]=iso(harbourShipBerth.x+length*.5,harbourShipBerth.y);
   return {id:'gunboat',x,y,size:length,depth:beam};
 }
 const berth=activeBerth&&harbourBerths.find(slot=>slot.id===activeBerth);
 if(berth){
   const [length,beam]=landingCraftModelScales[harbourTier()-1];
   const [x,y]=iso(berth.x+1.72*length,berth.y);
   return {id:'craft-'+berth.id,x,y,size:3.44*length,depth:1.44*beam};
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
 const {x,y,size,depth=size,range,trigger}=mark;
 ctx.save();ctx.translate(x,y);
 if(range)drawDefenseRange(ctx,range);
 if(trigger){
   const radius=trigger*TW/Math.SQRT2;
   ctx.save();ctx.scale(1,TH/TW);ctx.setLineDash([5/scale,4/scale]);
   ctx.strokeStyle='#ffe09a';ctx.lineWidth=2/scale;
   ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.stroke();ctx.restore();
 }
 const w=(size+depth)*TW/4,h=(size+depth)*TH/4;
 const skewX=(size-depth)*TW/4,skewY=(size-depth)*TH/4;
 poly(ctx,[[-skewX,-h],[w,skewY],[skewX,h],[-w,-skewY]],'#dbffc542');
 const pad=Math.min(14,7/scale)+(1-progress)*Math.min(18,12/scale);
 const rx=w+pad,ry=h+pad*TH/TW;
 const corners=[[-skewX,-ry],[rx,skewY],[skewX,ry],[-rx,-skewY]];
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
  const cells=previewCells(),quote=placementInfo(),valid=quote.valid||quote.instant?.allowed;
  const sorted=cells.map(([x,y])=>({x,y,type:selection,l:placement.statueLevel||1,alpha:valid?.79:.52,options:{mask:types[selection].wall?wallMask({x,y},cells):undefined,rotation:placement.rotation}})).sort((a,b)=>a.x+a.y-b.x-b.y);
  for(const o of sorted)drawObjectModel(o,c,now);
 }
 for(const o of list){
  const b=o.building;
  if(!b||b.stored||b.id===moving?.id)continue;
  if(b.buildEndsAt){drawConstructionProgress(o,nowTime);continue;}
  if(!showsResourceBubble(b,nowTime))continue;
  drawResourceBubble(...bubblePosition(b),b.type==='market'?'marketplace':types[b.type].yield);
 }
}

let villageRunning=false,villageLoading=false,villagePaused=false;
function closeAccountSetup(){
 const setup=$('accountSetup');
 if(!setup||setup.hidden)return;
 setup.hidden=true;
 setup.replaceChildren();
}
function setVillagePaused(paused){
 villagePaused=paused;
 $('devicePause').hidden=!paused;
 $('loading').inert=paused;
 if(paused){
  if(typeof SceneTravel!=='undefined')SceneTravel.cancel();
  villageLoading=true;
  releaseWorldPointer();
  $('interfaceLayer').inert=true;
  $('requiredSignIn').hidden=true;
  closeAccountSetup();
  $('loadingMeter').hidden=true;
  if(villageRunning)$('loading').hidden=true;
  $('devicePlayHere').focus({preventScroll:true});
 }
 GameAudio.syncMix?.();
}
function showVillageLoading(message='Loading your village…',retry=null){
 villageLoading=true;
 if(typeof SceneTravel!=='undefined')SceneTravel.cancel();
 releaseWorldPointer();
 const loading=$('loading'),meter=$('loadingMeter'),signIn=$('requiredSignIn'),title=$('loadingTitle');
 if(loading)loading.hidden=false;
 if(meter)meter.hidden=false;
 if(signIn)signIn.hidden=true;
 closeAccountSetup();
 if(title)title.textContent=message;
 $('interfaceLayer')?.setAttribute('inert','');
 $('loadProgress')?.removeAttribute('value');
 const percent=$('loadingPercent'),button=$('retryVillageLoad');
 if(percent)percent.hidden=true;
 if(button){button.hidden=!retry;button.onclick=retry;}
}
function finishVillageLoading(){
 if(!villageRunning||!worldReady||villagePaused||globalThis.CloudVillage?.refreshing)return;
 villageLoading=false;
 $('interfaceLayer')?.removeAttribute('inert');
 const loading=$('loading');if(loading)loading.hidden=true;
 if(typeof resumeRendering==='function')resumeRendering();
}
function startVillage(){
 if(villageRunning)return;
 villageRunning=true;
 document.body.removeAttribute('data-account-locked');
 GameAudio.syncMix?.();
 showVillageLoading('Preparing your island…');
 advanceSimulation();UI.init();ui(false);centerCamera();
 if(worldReady)finishVillageLoading();else warmWorld();
}
function stopVillage(){
 closeAccountSetup();
 if(villageRunning){
  villageRunning=false;
  GameAudio.syncMix?.();
  releaseWorldPointer();
  cancelPlacement(false);
  editSession=null;
  clearSelection();
  UI.closeModal();
  if(typeof BattleView!=='undefined')BattleView.close();
  ArchipelagoView.close();
  $('interfaceLayer')?.setAttribute('inert','');
 }
 document.body.setAttribute('data-account-locked','');
 const loading=$('loading'),meter=$('loadingMeter');
 if(loading)loading.hidden=false;
 if(meter)meter.hidden=true;
}
if(globalThis.CloudVillage)CloudVillage.boot();
else startVillage();
let simulationTicks=0;
function refreshVillage(){
 if(!villageRunning||villageLoading||document.hidden)return;
 const changed=advanceSimulation();
 UI.updateHUD();UI.refreshSelection();
 if(selection)UI.updatePlacement();
 if(changed||++simulationTicks%10===0)save(false);
}
setInterval(refreshVillage,1000);
