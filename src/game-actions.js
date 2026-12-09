// Transactions, layout editing and input. Resource charges happen only on commit.
function getBuilding(id,committed=false){return (committed?state.buildings:worldBuildings()).find(b=>b.id===id);}
function close(){UI.closeModal();UI.closeCatalog?.();UI.hideInspector();activeB=activeNode=null;selectedRegion=null;}
function placementProblem(type,x,y,ignore=null){
 if(typeof type!=='string'||!Object.hasOwn(types,type)||!Number.isInteger(x)||!Number.isInteger(y))return 'Choose a tile on the island';
 const id=typeof ignore==='string'?ignore:ignore?.id,n=types[type].size;
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  const xx=x+i,yy=y+j;if(land(xx,yy)!==2)return 'Buildings need solid grass';
  if(!isUnlocked(xx,yy))return 'Claim this forest region before building';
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
 if(!reason&&!moving){const info=buildInfo(selection);if(!info.allowed)reason=info.reason;else if(info.count+cells.length>info.maxCount)reason='This line exceeds the building limit';else if(state.buildings.length+cells.length>1200)reason='Village structure limit reached';else if(!afford(cost))reason='Not enough resources for the whole line';}
 return {active:true,type:selection,name:t.name,moving:!!moving,valid:!reason,reason,cost,count:cells.length,wall:placement.wall,repeat:placement.repeat,canRotate:!!t.rotatable,pending:!!pending,seconds:t.buildSeconds,fromStore:placement.fromStore};
}
function startPlacement(type,b=null){
 if(!Object.hasOwn(types,type))return;
 if(!b){const info=buildInfo(type);if(!info.allowed){toast(info.reason);return;}}
 cancelPlacement(false);UI.closeCatalog?.();UI.closeModal();UI.hideInspector();activeNode=null;selectedRegion=null;expansionMode=false;
 selection=type;moving=b;placement={type,rotation:b?.r||0,wall:!!types[type].wall&&!b,path:[],repeat:!!types[type].wall&&!b,fromStore:!!b?.stored};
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
  if(editSession)touchLayout();else markWorld();cancelPlacement(false);activeB=getBuilding(id);ui();UI.showBuilding(activeB);toast(editSession?'Moved in draft layout':'Building moved');return true;
 }
 const repeat=placement.repeat;
 // Rechecked together immediately before mutation: an invalid line never partly builds.
 if(!spend(info.cost))return false;
 const now=Date.now(),created=[];
 for(const[x,y]of cells){const b={id:'b'+state.nextId++,type,x,y,l:1,r:rotation,storedYield:0,lastProducedAt:now};if(types[type].buildSeconds){b.jobStartedAt=now;b.jobDuration=types[type].buildSeconds*1000;b.buildEndsAt=now+b.jobDuration;}state.buildings.push(b);created.push(b);}
 if(types[type].wall)state.stats.wallsBuilt+=created.length;
 markWorld();cancelPlacement(false);ui();
 toast(created.length>1?created.length+' connected wall segments built':types[type].buildSeconds?'Construction started':types[type].name+' placed');
 if(repeat&&buildInfo(type).allowed){startPlacement(type);pending=null;placement.path=[];UI.updatePlacement();}
 else if(created.length===1){activeB=created[0];UI.showBuilding(activeB);}
 return true;
}
function wallMask(b,extra=[]){
 let mask=0;const points=new Set(extra.map(p=>p[0]+','+p[1]));
 for(const[dx,dy,bit]of [[1,0,1],[0,1,2],[-1,0,4],[0,-1,8]]){const n=at(b.x+dx,b.y+dy);if(n&&(types[n.type].wall||n.type==='gate'&&(n.r===1?dy!==0:dx!==0))||points.has((b.x+dx)+','+(b.y+dy)))mask|=bit;}
 return mask;
}
function layoutSnapshot(){return editSession.draft.map(b=>({id:b.id,x:b.x,y:b.y,r:b.r||0,stored:!!b.stored}));}
function layoutKey(snapshot){return JSON.stringify(snapshot);}
function recordLayout(label){if(!editSession)return;editSession.undo.push({label,data:layoutSnapshot()});if(editSession.undo.length>60)editSession.undo.shift();editSession.redo=[];}
function restoreLayout(snapshot){const rows=new Map(snapshot.map(v=>[v.id,v]));for(const b of editSession.draft){const v=rows.get(b.id);if(v){b.x=v.x;b.y=v.y;b.r=v.r;v.stored?b.stored=true:delete b.stored;}}touchLayout();}
function touchLayout(){editSession.revision++;editSession.dirty=layoutKey(layoutSnapshot())!==editSession.originalKey;markWorld();UI.updateEditToolbar();UI.updateHUD();}
function editInfo(){if(!editSession)return {active:false,dirty:false,canUndo:false,canRedo:false,stored:[],canApply:false,moves:0};const stored=editSession.draft.filter(b=>b.stored);return {active:true,dirty:editSession.dirty,canUndo:!!editSession.undo.length,canRedo:!!editSession.redo.length,stored,canApply:stored.length===0&&!placement,moves:editSession.undo.length};}
function enterEdit(){
 if(editSession)return;cancelPlacement(false);close();expansionMode=false;
 editSession={draft:deepCopy(state.buildings),undo:[],redo:[],revision:1,dirty:false};editSession.originalKey=layoutKey(layoutSnapshot());
 markWorld();ui();toast('Layout mode: drag buildings. Save layout when you are done.');
}
function discardEdit(){cancelPlacement(false);editSession=null;activeB=null;UI.hideInspector();markWorld();ui();toast('Original layout restored');}
function cancelEdit(){if(!editSession)return;if(!editSession.dirty){discardEdit();return;}UI.modal('Discard layout changes?','<p>Your saved village will return to its original layout. Resources and upgrades are kept.</p>',[{label:'Keep editing',onClick:()=>UI.closeModal()},{label:'Discard changes',danger:true,onClick:()=>{UI.closeModal();discardEdit();}}]);}
function applyEdit(){
 if(!editSession)return false;const info=editInfo();if(!info.canApply){toast(info.stored.length?'Place every stored building before saving':'Finish placing this building first');return false;}
 for(const b of editSession.draft){const error=placementProblem(b.type,b.x,b.y,b);if(error){toast(error);return false;}}
 const positions=new Map(editSession.draft.map(b=>[b.id,b]));
 // Merge only layout fields. Completed upgrades and production cannot be overwritten by a draft.
 for(const b of state.buildings){const p=positions.get(b.id);if(p){b.x=p.x;b.y=p.y;b.r=p.r||0;}}
 editSession=null;activeB=null;UI.hideInspector();markWorld();ui();toast('Village layout saved');return true;
}
function undoLayout(){if(!editSession?.undo.length)return;cancelPlacement(false);const action=editSession.undo.pop();editSession.redo.push({label:action.label,data:layoutSnapshot()});restoreLayout(action.data);activeB=null;UI.hideInspector();ui();}
function redoLayout(){if(!editSession?.redo.length)return;cancelPlacement(false);const action=editSession.redo.pop();editSession.undo.push({label:action.label,data:layoutSnapshot()});restoreLayout(action.data);activeB=null;UI.hideInspector();ui();}
function stashBuilding(id){const b=getBuilding(id);if(!editSession||!b||b.type==='hq'||b.stored)return;cancelPlacement(false);recordLayout('Store '+types[b.type].name);b.stored=true;activeB=null;UI.hideInspector();touchLayout();ui();}
function stashAll(){if(!editSession)return;cancelPlacement(false);recordLayout('Store buildings');for(const b of editSession.draft)if(b.type!=='hq')b.stored=true;activeB=null;UI.hideInspector();touchLayout();ui();toast('Buildings are in the tray. Place them all before saving.');}
function startUpgrade(id){
 advanceSimulation();const b=getBuilding(id,true);if(!b)return;const info=upgradeInfo(b);if(!info.allowed){toast(info.reason);return;}
 UI.modal('Upgrade '+types[b.type].name,
  UI.upgradeMarkup(b,info),
  [{label:'Cancel',onClick:()=>UI.closeModal()},{label:'Start upgrade',primary:true,onClick:()=>{const live=getBuilding(id,true),check=live&&upgradeInfo(live);if(!check?.allowed){toast(check?.reason||'Building unavailable');UI.closeModal();return;}advanceSimulation();if(!spend(check.cost))return;const now=Date.now();if(check.seconds){live.jobStartedAt=now;live.jobDuration=check.seconds*1000;live.buildEndsAt=now+live.jobDuration;live.upgradeTo=check.nextLevel;}else{live.l=check.nextLevel;if(live.type==='hq')state.level=live.l;}markWorld();UI.closeModal();activeB=live;ui();UI.showBuilding(live);toast(check.seconds?'Upgrade started':'Wall upgraded');}}]);
}
function finishJob(id){
 advanceSimulation();const b=getBuilding(id,true),info=finishJobInfo(b);if(!info.allowed){toast(info.reason);return;}
 UI.modal('Finish '+types[b.type].name+' now?','<p class="dialog-copy">Complete this construction or upgrade immediately and free its builder.</p><div class="region-price">'+UI.costMarkup(info.cost,{large:true})+'</div>',[{label:'Keep building',onClick:()=>UI.closeModal()},{label:'Finish now',primary:true,onClick:()=>{advanceSimulation();const live=getBuilding(id,true),check=finishJobInfo(live);if(!check.allowed){UI.closeModal();toast(check.reason);return;}if(!spend(check.cost))return;live.buildEndsAt=Date.now();live.lastProducedAt=Date.now();advanceSimulation();UI.closeModal();activeB=live;ui();UI.showBuilding(live);toast('Work completed · builder available');}}]);
}
function collectBuilding(id,silent=false){const b=getBuilding(id,true),t=b&&types[b.type];if(!b||!t.yield||!(b.storedYield>0))return 0;const added=addResources({[t.yield]:b.storedYield})[t.yield];b.storedYield-=added;const draft=editSession?.draft.find(v=>v.id===id);if(draft)draft.storedYield=b.storedYield;if(!silent){ui();UI.refreshSelection();toast(added?'Collected '+added.toLocaleString()+' '+t.yield:'Storage is full');}return added;}
function collectAll(){advanceSimulation();let total=0;for(const b of state.buildings)total+=collectBuilding(b.id,true);ui();UI.refreshSelection();toast(total?'Collected '+total.toLocaleString()+' resources':'Nothing to collect, or storage is full');}
function sellBuilding(id){
 const b=getBuilding(id,true);if(!b||b.type==='hq')return;if(editSession){toast('Save your layout before selling buildings');return;}if(b.buildEndsAt){toast('Finish construction before selling');return;}
 const refund=scaledCost(types[b.type].cost,.5);
 UI.modal('Sell '+types[b.type].name+'?','<p>Remove this building and recover <strong>'+costText(refund)+'</strong>.</p><p>Upgrades and uncollected output are not refunded.</p>',[{label:'Keep building',onClick:()=>UI.closeModal()},{label:'Sell building',danger:true,onClick:()=>{if(editSession)return;const live=getBuilding(id,true);if(!live||live.buildEndsAt)return;state.buildings=state.buildings.filter(v=>v.id!==id);addResources(refund);state.troops=Math.min(state.troops,armyInfo().capacity);activeB=null;UI.closeModal();UI.hideInspector();markWorld();ui();toast('Building sold');}}]);
}
function unlockRegion(id){
 const region=regionInfo(id);if(!region?.allowed){toast(region?.reason||'This region is unavailable');return;}
 UI.modal('Claim '+region.name+'?','<p>Spend <strong>'+costText(region.cost)+'</strong> to claim <strong>'+region.grassTiles+' buildable tiles</strong>.</p><p>'+region.treeCount+' trees and boulders remain. Clearing them is paid separately, so you can choose where to build.</p>',[{label:'Cancel',onClick:()=>UI.closeModal()},{label:'Claim region',primary:true,onClick:()=>{const current=regionInfo(id);if(!current?.allowed){UI.closeModal();toast(current?.reason||'Region unavailable');return;}if(!spend(current.cost))return;state.unlocked.push(id);state.stats.regionsClaimed++;syncLookups();markWorld();UI.closeModal();ui();selectedRegion=id;UI.showExpansion(id);toast('Region claimed. Clear trees to make room for buildings.');}}]);
}
function clearTree(key){
 const n=nodeMap.get(key);if(!n||!nodeAt(n.x,n.y))return;const info=obstacleInfo(n);if(!info.allowed){toast(info.reason);return;}
 if(!spend(info.cost))return;state.cleared.push(key);state.stats.treesCleared++;clearedLookup.add(key);addResources(info.reward);markWorld();activeNode=null;UI.hideInspector();ui();toast((info.kind==='tree'?'Tree cleared':'Boulder removed')+' · '+costText(info.reward)+' recovered');
}
function clearRegion(id){
 const r=regionInfo(id);if(!r?.owned||editSession){toast('Claim the region and finish layout editing first');return;}
 if(!r.treeCount){toast('This region is already clear');return;}if(!afford(r.clearCost)){toast('Not enough gold to clear the whole region');return;}
 UI.modal('Clear the entire region?','<p>Remove <strong>'+r.treeCount+' trees and boulders</strong> in '+r.name+' for <strong>'+costText(r.clearCost)+'</strong>.</p><p>You can also clear individual trees to spend less.</p>',[{label:'Cancel',onClick:()=>UI.closeModal()},{label:'Clear region',danger:true,onClick:()=>{const current=regionInfo(id);if(!current?.owned||editSession||!current.treeCount||!spend(current.clearCost)){UI.closeModal();return;}for(const n of nodes)if(regionId(n.x,n.y)===id&&nodeAt(n.x,n.y)){const reward=obstacleInfo(n).reward;state.cleared.push(n.id);clearedLookup.add(n.id);state.stats.treesCleared++;addResources(reward);}markWorld();UI.closeModal();ui();UI.showExpansion(id);toast('Region cleared');}}]);
}
function claimGoal(id){const goal=goalInfo().find(g=>g.id===id);if(!goal?.ready)return;state.claimedGoals.push(id);addResources(goal.reward);ui();UI.showObjectives();toast('Goal complete · '+costText(goal.reward));}
function train(){const army=armyInfo();if(editSession){toast('Save the layout before training');return;}if(army.count>=army.capacity){toast('Build or upgrade barracks and camps for more troop spaces');return;}if(!spend(army.cost)){toast('Not enough resources');return;}state.troops++;ui();UI.showArmy();toast('Guard trained');}
function zoomAt(f,sx=width/2,sy=height/2){const old=scale;scale=Math.max(fit*.20,Math.min(fit*4,scale*f));camera.x+=(sx-width/2)*(1/scale-1/old);camera.y+=(sy-height/2)*(1/scale-1/old);clampCamera();}
function clampCamera(){camera.x=Math.max(-1450,Math.min(1450,camera.x));camera.y=Math.max(-820,Math.min(820,camera.y));dirty=true;}
function centerCamera(){const hq=worldBuildings().find(b=>b.type==='hq'),p=hq?iso(hq.x+1.5,hq.y+1.5):[0,0];camera.x=-p[0];camera.y=-p[1]+35;scale=fit*(width<600&&height>width?1.65:1.05);clampCamera();}
function overviewCamera(){camera.x=0;camera.y=10;scale=Math.max(fit*.20,Math.min((width-48)/2850,(height-170)/1550));clampCamera();}
function toggleExpansion(){cancelPlacement(false);if(editSession){toast('Save your layout before expanding');return;}expansionMode=!expansionMode;activeB=activeNode=null;UI.hideInspector();if(expansionMode){overviewCamera();toast('Select a neighbouring region to see its unlock cost');}else centerCamera();dirty=true;UI.updateHUD();}
function inspectRegion(id){if(!regionInfo(id))return;selectedRegion=id;activeB=activeNode=null;dirty=true;UI.showExpansion(id);}
function clearSelection(){activeB=activeNode=null;selectedRegion=null;UI.hideInspector();dirty=true;}
const A={
 build:type=>startPlacement(type),move:id=>{const b=getBuilding(id);if(b)startPlacement(b.type,b);},upgrade:startUpgrade,finishJob,collect:collectBuilding,sell:sellBuilding,stash:stashBuilding,
 rotate:()=>{if(placement&&types[selection].rotatable){placement.rotation=placement.rotation?0:1;UI.updatePlacement();dirty=true;}else if(editSession&&activeB&&types[activeB.type].rotatable){recordLayout('Rotate gate');activeB.r=activeB.r?0:1;touchLayout();UI.showBuilding(activeB);}},
 confirm:commitPlacement,cancelPlacement,enterEdit,applyEdit,cancelEdit,undo:undoLayout,redo:redoLayout,stashAll,restore:id=>{const b=getBuilding(id);if(editSession&&b?.stored)startPlacement(b.type,b);},
 toggleExpansion,inspectRegion,clearSelection,unlock:unlockRegion,clearTree,clearRegion,center:centerCamera,overview:overviewCamera,zoom:zoomAt,collectAll,train,claimGoal,
 returnMenu:()=>{if(editSession?.dirty){UI.modal('Leave layout editing?','<p>Save your layout or discard it before returning to the menu.</p>',[{label:'Keep editing',onClick:()=>UI.closeModal()},{label:'Discard and leave',danger:true,onClick:()=>{UI.closeModal();discardEdit();save();if(parent!==window)parent.postMessage('frontier:return-menu','*');}}]);return;}cancelPlacement();if(editSession)discardEdit();save();UI.closeModal();if(parent!==window)parent.postMessage('frontier:return-menu','*');else toast('Use the full game file to return to the main menu');},
 newVillage:()=>UI.modal('Start a new village?','<p>This replaces your current v11 village, resources and claimed regions. Your older v10 save stays untouched.</p>',[{label:'Keep village',onClick:()=>UI.closeModal()},{label:'Start fresh',danger:true,onClick:()=>{state=fresh();editSession=null;cancelPlacement(false);syncLookups();markWorld();close();ui();centerCamera();toast('A fresh start in Oakhaven');}}]),
 setQuality:value=>{qualityMode=value==='balanced'?'balanced':'high';saveVisualSettings();markWorld();UI.updateHUD();},setMotion:value=>{ambientMotion=!!value;saveVisualSettings();dirty=true;}
};

function hitObject(sx,sy){const wx=(sx-width/2)/scale-camera.x,wy=(sy-height/2)/scale-camera.y;return objects().reverse().find(o=>{const m=objectModelSprite(o,'full',4),[a,b]=iso(o.x,o.y);if(wx<a+m.x||wx>a+m.x+m.w||wy<b+m.y||wy>b+m.y+m.h)return false;return modelHit(o.type,o.x,o.y,o.l,wx,wy,o.options);});}
function bubblePosition(b){const [x,y]=iso(b.x,b.y),m=objectModelSprite({type:b.type,x:b.x,y:b.y,l:b.l,building:b},'full',4);return [x+m.x+m.w*.5,y+m.y-12];}
function hitResourceBubble(sx,sy){if(editSession||selection||expansionMode)return null;const wx=(sx-width/2)/scale-camera.x,wy=(sy-height/2)/scale-camera.y;return state.buildings.find(b=>{if(!types[b.type].yield||!b.storedYield||b.buildEndsAt)return false;const[x,y]=bubblePosition(b);return Math.abs(wx-x)<15/Math.sqrt(scale)&&Math.abs(wy-y)<13/Math.sqrt(scale);});}
function hitRegionBadge(sx,sy){
 if(!expansionMode&&!selectedRegion)return null;
 for(const r of [...worldRegionVisuals()].reverse()){
  const selected=r.id===selectedRegion;if(!selected&&(!expansionMode||r.owned||!r.adjacent))continue;
  const compact=scale<.46&&!selected,[wx,wy]=r.center,x=width/2+(wx+camera.x)*scale,y=height/2+(wy-10+camera.y)*scale;
  if(Math.abs(sx-x)<(compact?22:68)&&Math.abs(sy-y)<(compact?22:27))return r.id;
 }
 return null;
}
function clickAt(sx,sy){
 const[gx,gy]=grid(sx,sy),x=Math.floor(gx),y=Math.floor(gy);
 if(selection){pending=[x,y];if(placement.wall)placement.path=[pending];UI.updatePlacement();return;}
 const bubble=hitResourceBubble(sx,sy);if(bubble){collectBuilding(bubble.id);return;}
 const badge=hitRegionBadge(sx,sy);if(badge){inspectRegion(badge);return;}
 if(expansionMode){const id=regionId(x,y);if(regionInfo(id))inspectRegion(id);return;}
 const hit=hitObject(sx,sy);if(hit?.building){activeB=hit.building;activeNode=null;selectedRegion=null;UI.showBuilding(activeB);dirty=true;return;}
 const n=hit?.node||nodeAt(x,y);
 if(n){activeB=null;activeNode=n;if(!isUnlocked(n.x,n.y))inspectRegion(regionId(n.x,n.y));else UI.showObstacle(n);return;}
 if(land(x,y)===2&&!isUnlocked(x,y)){inspectRegion(regionId(x,y));return;}
 activeB=activeNode=null;selectedRegion=null;UI.hideInspector();dirty=true;
}
let gesture=null,holdTimer=0,spaceDown=false;
const modalOpen=()=>UI.isModalOpen?.()||UI.isCatalogOpen?.();
function setPendingFromPointer(e){const g=grid(e.clientX,e.clientY);if(gesture?.origin&&gesture?.gridStart){pending=[gesture.origin[0]+Math.round(g[0]-gesture.gridStart[0]),gesture.origin[1]+Math.round(g[1]-gesture.gridStart[1])];}else pending=g.map(Math.floor);hover=pending;UI.updatePlacement();dirty=true;}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{e.preventDefault();if(!modalOpen())zoomAt(Math.exp(-e.deltaY*.0015),e.clientX,e.clientY);},{passive:false});
canvas.addEventListener('pointerdown',e=>{
 if(modalOpen()||pointers.size>=2)return;if(e.button!==0&&e.button!==1&&e.button!==2)return;
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size===2){clearTimeout(holdTimer);const[a,b]=[...pointers.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2};gesture=dragging=null;return;}
 const g=grid(e.clientX,e.clientY),hit=!selection?hitObject(e.clientX,e.clientY):null;
 gesture={id:e.pointerId,sx:e.clientX,sy:e.clientY,x:e.clientX,y:e.clientY,gridStart:g,moved:false,kind:spaceDown||e.button!==0?'pan':selection?(placement.wall?'wall':'place'):hit?.building&&(editSession||activeB?.id===hit.building.id)?'building':'pan',building:hit?.building};
 dragging=gesture;
 if(gesture.kind==='wall'){placement.start=g.map(Math.floor);pending=placement.start;placement.path=[pending];UI.updatePlacement();}
 if(gesture.kind==='place'){gesture.origin=pending?[...pending]:null;}
 if(!selection&&hit?.building&&e.button===0){holdTimer=setTimeout(()=>{if(gesture&&!gesture.moved&&!pinch){const b=gesture.building;startPlacement(b.type,b);gesture.kind='place';gesture.held=true;gesture.origin=[b.x,b.y];gesture.gridStart=grid(gesture.x,gesture.y);}},350);}
});
canvas.addEventListener('pointermove',e=>{
 const p=pointers.get(e.pointerId);if(p){p.x=e.clientX;p.y=e.clientY;}
 if(pinch&&pointers.size===2){const[a,b]=[...pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;camera.x+=(mx-pinch.x)/scale;camera.y+=(my-pinch.y)/scale;if(pinch.d>0)zoomAt(d/pinch.d,mx,my);pinch={d,x:mx,y:my};return;}
 if(!gesture||gesture.id!==e.pointerId){if(selection&&!pending){hover=grid(e.clientX,e.clientY).map(Math.floor);dirty=true;}return;}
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
  const g=gesture;gesture=dragging=null;canvas.classList.remove('drag');
  if(e.type==='pointercancel'||e.type==='lostpointercapture'){if(selection&&moving&&editSession)cancelPlacement();return;}
  if(g.kind==='place'&&selection){if(!g.moved){if(!g.held)pending=grid(e.clientX,e.clientY).map(Math.floor);UI.updatePlacement();}else if(editSession){if(placementInfo().valid)commitPlacement();else{toast(placementInfo().reason);cancelPlacement();}}}
  else if(g.kind==='wall'){UI.updatePlacement();}
  else if(!g.moved)clickAt(e.clientX,e.clientY);
 }
}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',endPointer);canvas.addEventListener('lostpointercapture',endPointer);
window.addEventListener('blur',()=>{clearTimeout(holdTimer);pointers.clear();pinch=gesture=dragging=null;spaceDown=false;canvas.classList.remove('drag');});
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented)return;const tag=e.target?.tagName;if(['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes(tag)||e.target?.isContentEditable||e.target?.closest?.('button,a,[role="button"]'))return;
 if(e.key==='Escape'){e.preventDefault();if(UI.isModalOpen?.()){UI.closeModal();return;}if(UI.isCatalogOpen?.()){UI.closeCatalog();return;}if(selection){cancelPlacement();return;}if(activeB||activeNode||selectedRegion){activeB=activeNode=null;selectedRegion=null;UI.hideInspector();return;}if(editSession){cancelEdit();return;}if(expansionMode){toggleExpansion();return;}}
 if(modalOpen())return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&editSession){e.preventDefault();e.shiftKey?redoLayout():undoLayout();return;}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'&&editSession){e.preventDefault();redoLayout();return;}
 if(e.key===' '){spaceDown=true;e.preventDefault();}
 if(e.key==='Enter'&&selection){e.preventDefault();commitPlacement();}
 if(e.key.toLowerCase()==='r')A.rotate();
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='ArrowLeft')camera.x+=30;if(e.key==='ArrowRight')camera.x-=30;if(e.key==='ArrowUp')camera.y+=30;if(e.key==='ArrowDown')camera.y-=30;clampCamera();}
});
window.addEventListener('keyup',e=>{if(e.key===' ')spaceDown=false;});

function roundBox(ctx,x,y,w,h,r,fill,stroke){ctx.beginPath();if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);else ctx.rect(x,y,w,h);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}}
const resourceBubbleArt=new Map();
for(const name of ['gold','wood','stone']){
 const img=new Image();img.onload=()=>{dirty=true;};
 img.src='data:image/svg+xml;base64,'+btoa(icon(name,64).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '));resourceBubbleArt.set(name,img);
}
function drawResourceSymbol(ctx,type){
 const img=resourceBubbleArt.get(type);if(img?.complete&&(img.naturalWidth||img.width)){ctx.drawImage(img,-10,-11,20,20);return;}
 // The same materials remain legible while the small SVG image is decoding.
 ctx.lineWidth=1.1;ctx.strokeStyle='#4c5542';
 if(type==='gold'){ctx.fillStyle='#ce922c';ctx.beginPath();ctx.ellipse(1,0,6,8,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#f3cb60';ctx.beginPath();ctx.ellipse(-1,-1,6,8,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.strokeStyle='#fff2a6';ctx.beginPath();ctx.ellipse(-1,-1,3.7,5.5,0,0,Math.PI*2);ctx.stroke();}
 else if(type==='wood'){poly(ctx,[[-7,-2],[2,-8],[8,-3],[0,7]],'#9b663e');ctx.fillStyle='#ebc38b';ctx.beginPath();ctx.ellipse(-3,2,4.7,6,-.4,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.strokeStyle='#b38350';ctx.beginPath();ctx.ellipse(-3,2,2.4,3.5,-.4,0,Math.PI*2);ctx.stroke();}
 else{poly(ctx,[[-8,5],[-5,-4],[1,-6],[7,-3],[9,5],[1,9]],'#839d94');poly(ctx,[[-5,-4],[1,-6],[7,-3],[1,2]],'#c4d5c6');poly(ctx,[[1,2],[7,-3],[9,5],[1,9]],'#a1b8ab');}
}
function drawInteractionOverlay(now,list){
 if(editSession||selection){c.save();c.lineWidth=.65;c.strokeStyle='#f8f2d333';for(const id of state.unlocked){const[sx,sy]=id.split(',').map(Number);for(let y=sy*8;y<sy*8+8;y++)for(let x=sx*8;x<sx*8+8;x++){if(land(x,y)!==2)continue;const[a,b]=iso(x,y);c.beginPath();c.moveTo(a,b);c.lineTo(a+32,b+16);c.lineTo(a,b+32);c.lineTo(a-32,b+16);c.closePath();c.stroke();}}c.restore();}
 if(activeB&&!activeB.stored&&!selection)footprint(activeB.type,activeB.x,activeB.y,'#f4da7025','#f5e4a0');
 if(activeNode){const[a,b]=iso(activeNode.x,activeNode.y);c.strokeStyle='#f9db8b';c.lineWidth=1.5;c.beginPath();c.ellipse(a,b+16,25,12,0,0,Math.PI*2);c.stroke();}
 if(selection&&placement){
  const cells=pending?placementCells():hover?[hover]:[],valid=placementInfo().valid;
  for(const[x,y]of cells){const ok=canPlace(selection,x,y,moving);footprint(selection,x,y,ok?'#8cd1a84d':'#e878684d',ok?'#daf9c7':'#ffaaa0');}
  const sorted=cells.map(([x,y])=>({x,y,type:selection,l:moving?.l||1,alpha:valid?.79:.52,options:{mask:types[selection].wall?wallMask({x,y},cells):undefined,rotation:placement.rotation}})).sort((a,b)=>a.x+a.y-b.x-b.y);
  for(const o of sorted)drawObjectModel(o,c);
 }
 const nowTime=Date.now();
 for(const o of list){const b=o.building;if(!b||b.stored||b.id===moving?.id)continue;const[p,q]=bubblePosition(b);
  if(b.buildEndsAt){const remaining=Math.max(0,Math.ceil((b.buildEndsAt-nowTime)/1000)),progress=Math.max(0,Math.min(1,1-(b.buildEndsAt-nowTime)/(b.jobDuration||1)));c.save();c.translate(p,q-2);c.scale(1/Math.sqrt(scale),1/Math.sqrt(scale));roundBox(c,-31,-10,62,19,7,'#153e38e8','#d9c491');c.fillStyle='#fff5d7';c.font='bold 9px system-ui';c.textAlign='center';c.fillText((b.upgradeTo?'↑ ':'')+remaining+'s',0,2);roundBox(c,-25,6,50,3,1.5,'#263b33');roundBox(c,-25,6,50*progress,3,1.5,'#cfe19a');c.restore();}
  else if(!editSession&&!selection&&!expansionMode&&types[b.type].yield&&b.storedYield>0){c.save();c.translate(p,q);c.scale(1/Math.sqrt(scale),1/Math.sqrt(scale));roundBox(c,-13,-12,26,23,7,'#fff1ccef','#89704c');poly(c,[[-4,10],[0,15],[4,10]],'#fff1cc');drawResourceSymbol(c,types[b.type].yield);c.restore();}
 }
}

UI.init();advanceSimulation();ui();centerCamera();warmWorld();
let simulationTicks=0;
setInterval(()=>{if(!renderActive||document.hidden)return;const changed=advanceSimulation();UI.updateHUD();UI.refreshSelection();if(selection)UI.updatePlacement();if(changed||++simulationTicks%10===0)save();},1000);
window.addEventListener('pagehide',save);
