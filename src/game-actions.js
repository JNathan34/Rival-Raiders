// Transactions, layout editing and input. Resource charges happen only on commit.
function getBuilding(id,committed=false){return (committed?state.buildings:worldBuildings()).find(b=>b.id===id);}
function close(){UI.closeModal();UI.closeCatalog?.();UI.hideSelection();activeB=activeNode=null;}
function placementProblem(type,x,y,ignore=null,ignoreOtherId=null){
 if(typeof type!=='string'||!Object.hasOwn(types,type)||!Number.isInteger(x)||!Number.isInteger(y))return 'Choose a tile on the island';
 const id=typeof ignore==='string'?ignore:ignore?.id,n=types[type].size;
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  const xx=x+i,yy=y+j;if(land(xx,yy)!==2)return 'Buildings need solid grass';
  if(landmarkAt(xx,yy))return 'The stone ruin occupies this space';
  const clearing=clearingEffects.find(effect=>effect.node.x===xx&&effect.node.y===yy&&effect.fallsAt>performance.now());
  if(clearing)return clearing.timing===clearanceTimings.tree?'Wait for the tree to fall':'Wait for clearing to finish';
  const b=at(xx,yy);if(b&&b.id!==id&&b.id!==ignoreOtherId)return 'Another building occupies this space';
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
function storedWallSegments(level,firstId){
 const walls=editSession?.draft.filter(b=>b.stored&&b.type==='wall'&&b.l===level)||[];
 const first=walls.findIndex(b=>b.id===firstId);
 if(first>0)walls.unshift(...walls.splice(first,1));
 return walls;
}
function wallPlacementLine(info,cells){
 if(placement.storedWall){
  const stock=storedWallSegments(placement.storedWall.level,placement.storedWall.id).length;
  const open=cells.filter(cell=>at(...cell)?.type!=='wall');
  return {cells:open.slice(0,stock),note:open.length>stock?'No more walls in this stack':''};
 }
 const room=Math.max(0,villageStructureLimit-state.buildings.length);
 const slots=Math.max(0,info.maxCount-info.count);
 let affordable=Infinity;
 for(const [resource,amount] of Object.entries(info.cost))if(amount>0)
  affordable=Math.min(affordable,Math.floor((state.res[resource]||0)/amount));
 const limit=Math.min(room,slots,affordable);
 let chosen=[];
 for(const cell of cells){
  if(at(...cell)?.type===selection)continue;
  if(chosen.length===limit){
   const note=limit===room?'Village structure limit reached':limit===slots?'Wall limit reached':'Not enough resources for more walls';
   return {cells:chosen,note};
  }
  chosen.push(cell);
 }
 return {cells:chosen,note:''};
}
function placementCells(){
 if(!placement||!pending)return [];
 const cells=placement.wall||placement.mine?(placement.path?.length?placement.path:[pending]):[pending];
 return placement.wall?wallPlacementLine(placement.storedWall?null:buildInfo(selection),cells).cells:cells;
}
function movableSwapBuilding(b){
 return !!b&&!b.stored&&!b.statue&&!b.buildEndsAt&&!b.upgradeTo&&types[b.type]?.size===2;
}
function eligibleSwap(mover,other){
 return !!editSession&&!editSession.layoutPreview&&!editSession.pathTool&&!friendScene&&
  movableSwapBuilding(mover)&&movableSwapBuilding(other)&&mover.id!==other.id&&
  editSession.draft.includes(mover)&&editSession.draft.includes(other)&&
  !placementProblem(mover.type,other.x,other.y,mover,other.id)&&
  !placementProblem(other.type,mover.x,mover.y,other,mover.id);
}
function pendingSwap(){
 if(!placement?.swapId||!pending)return null;
 const b=at(...pending);
 return b?.id===placement.swapId&&b.x===pending[0]&&b.y===pending[1]&&eligibleSwap(moving,b)?b:null;
}
function placementInfo(){
 if(!selection||!placement)return {active:false,cost:{},count:0};
 const t=types[selection],info=moving||placement.statueId||placement.storedWall?null:buildInfo(selection);
 const wall=placement.wall&&pending?wallPlacementLine(info,placement.path?.length?placement.path:[pending]):null;
 const cells=wall?wall.cells:placementCells();
 const cost=info?scaledCost(info.cost,cells.length):{};
 let reason=!pending?'Choose a place on the map':!cells.length?(wall?.note||'These wall segments are already built'):'';
 if(!reason&&!pendingSwap())for(const[x,y]of cells){reason=placementProblem(selection,x,y,moving);if(reason)break;}
 let payments={},seconds=0;
 if(!moving&&!placement.storedWall){
  seconds=info?.seconds||0;
  if(seconds&&placement.wall)seconds+=5*Math.max(0,cells.length-1);
  if(!reason){
   if(state.buildings.length+cells.length>villageStructureLimit)reason='Village structure limit reached';
   else if(placement.statueId)reason=statuePlacementReason(readyStatue(placement.statueId));
   else if(info.blocker)reason=info.blocker;
   else if(info.count+cells.length>info.maxCount){
    const slots=info.maxCount-info.count;
    reason='Only '+slots+' '+(placement.mine?'mine':'wall')+' '+(slots===1?'slot':'slots')+' available';
   }
  }
  if(info)payments=constructionPayments(seconds,cost,reason);
  if(!reason&&info&&!afford(cost))reason=placement.wall||placement.mine?'Not enough resources for the whole batch':info.reason;
 }
 return {active:true,type:selection,name:t.name,moving:!!moving,valid:!reason,reason,cost,count:cells.length,wall:placement.wall,limitNote:wall?.note||'',mine:placement.mine,slots:placement.mine&&info?Math.max(0,info.maxCount-info.count):null,repeat:placement.repeat,canRotate:!!t.rotatable,pending:!!pending,seconds,fromStore:placement.fromStore,...payments};
}
function startPlacement(type,b=null,statueId=null){
 if(!Object.hasOwn(types,type))return;
 const statue=statueId?readyStatue(statueId):null;
 if(!b){
  const info=statueId?null:buildInfo(type);
  const reason=statueId?statuePlacementReason(statue):info.supplies?'':info.reason;
  if(reason){toast(reason);return;}
 }
 cancelPlacement(false);UI.closeCatalog?.();UI.closeModal();UI.hideSelection();activeNode=null;
 if(editSession)editSession.pathTool='';
 const storedWall=type==='wall'&&b?.stored&&editSession?{id:b.id,level:b.l}:null;
 const wall=!!types[type].wall&&(!b||!!storedWall),mine=Object.hasOwn(mineRules,type)&&!b;
 selection=type;moving=storedWall?null:b;placement={type,rotation:b?.r||0,wall,mine,path:[],repeat:wall||mine,fromStore:!!b?.stored,storedWall};
 if(statue){placement.statueId=statue.id;placement.statueLevel=statue.tier+1;}
 const centre=grid(width*.48,height*.50);pending=b&&!b.stored?[b.x,b.y]:findFree(type,...centre);hover=pending;
 if(placement.wall||placement.mine)placement.path=[pending];activeB=b||null;canvas.classList.add('place');markWorld();UI.updatePlacement();UI.updateEditToolbar();
 if(b||sandboxResources)canvas.focus({preventScroll:true});
}
function cancelPlacement(refresh=true){selection=null;moving=null;pending=null;hover=null;placement=null;canvas.classList.remove('place');markWorld();if(refresh&&typeof UI!=='undefined'){UI.updatePlacement();UI.updateEditToolbar();}}
function place(x,y){if(!placement)return false;pending=[x,y];if(placement.mine||placement.wall&&!placement.path.length)placement.path=[pending];return commitPlacement();}
function commitPlacement(instant=false,{announceFailure=true,payment}={}){
 if(!placement||instant&&!payment)return false;
 const info=placementInfo();
 const quote=payment?(instant?info.instant:info.supplies):{allowed:info.valid,reason:info.reason,cost:info.cost};
 if(payment&&!sameConstructionPayment(payment,quote)){toast('Construction cost has changed');return false;}
 if(!quote?.allowed){
  if(announceFailure)toast(quote?.reason||'This construction is unavailable');
  return false;
 }
 const cells=placementCells(),type=selection,rotation=placement.rotation;
 if(placement.storedWall){
  if(!editSession||!cells.length)return false;
  const {id,level}=placement.storedWall;
  const stock=storedWallSegments(level,id);
  if(stock.length<cells.length)return false;
  recordLayout('Place stored walls');
  for(let i=0;i<cells.length;i++){
   const b=stock[i];
   [b.x,b.y]=cells[i];delete b.stored;delete b.pendingStorage;
  }
  // Move existing structures, never purchase or create new segments.
  GameAudio.play('place');touchLayout();
  cancelPlacement(false);ui(false);
  if(stock.length>cells.length){
   startPlacement(type,stock[cells.length]);pending=null;placement.path=[];UI.updatePlacement();
  }
  return true;
 }
 if(moving){
  const b=moving,id=b.id,swap=pendingSwap();
  if(swap){
   recordLayout('Swap '+types[b.type].name+' and '+types[swap.type].name);
   [b.x,swap.x]=[swap.x,b.x];[b.y,swap.y]=[swap.y,b.y];
  }else{
   if(editSession)recordLayout('Move '+types[b.type].name);
   b.x=pending[0];b.y=pending[1];b.r=rotation;delete b.stored;delete b.pendingStorage;
  }
  GameAudio.play('place');
  if(editSession)touchLayout();else markWorld();
  cancelPlacement(false);activeB=getBuilding(id);ui(!editSession);UI.selectBuilding(activeB);return true;
 }
 if(placement.statueId)return deployFinishedStatue(placement.statueId,...cells[0]);
 const repeat=placement.repeat;
 const now=Date.now();
 ensureDailyQuests(now);
 // Rechecked together immediately before mutation: an invalid line never partly builds.
 if(!spend(quote.cost))return false;
 const seconds=instant?0:info.seconds;
 const wall=types[type].wall,wallBuildGroup=seconds&&(wall||placement.mine)&&cells.length>1?'b'+state.nextId:null;
 const jobCost=seconds?structureBuildCost(type):null;
 const created=[];
 for(const[x,y]of cells){
  const b={id:'b'+state.nextId++,type,x,y,l:barracksDefenseLevel(type),r:rotation,storedYield:0,lastProducedAt:now};
  if(seconds)Object.assign(b,{jobStartedAt:now,jobDuration:seconds*1000,buildEndsAt:now+seconds*1000,jobCost:{...jobCost}});
  if(wallBuildGroup)b.wallBuildGroup=wallBuildGroup;
  state.buildings.push(b);created.push(b);
  if(editSession&&types[type].storableTree){
   editSession.draft.push({...b});
   // Keep a paid decoration on Undo/Redo, but store it when an older
   // arrangement already used that tile. Never restore an overlapping draft.
   const plot={id:b.id,x:b.x,y:b.y,r:b.r||0,stored:false};
   const size=types[b.type].size;
   const byId=new Map(state.buildings.map(other=>[other.id,other]));
   for(const action of [...editSession.undo,...editSession.redo]){
    const occupied=action.data.buildings.some(entry=>{
     if(entry.stored)return false;
     const other=byId.get(entry.id),n=types[other?.type]?.size??0;
     return n>0&&plot.x<entry.x+n&&plot.x+size>entry.x&&plot.y<entry.y+n&&plot.y+size>entry.y;
    });
    action.data.buildings.push({...plot,stored:occupied});
   }
  }
 }
 if(!seconds){
  if(wall)state.stats.wallsBuilt+=created.length;
  grantBuildingXp(type,false,created.length);recordBuildingQuestProgress(type,false,created.length,now);
  if(typeof queueConstructionDust==='function')created.forEach(queueConstructionDust);
 }
 GameAudio.play(instant||sandboxResources?'complete':'place');
 if(editSession&&types[type].storableTree)editSession.originalKey=layoutKey(layoutSnapshot());
 markWorld();cancelPlacement(false);ui();
 if(repeat&&buildInfo(type).allowed){startPlacement(type);pending=null;placement.path=[];UI.updatePlacement();}
 else if(created.length===1||wallBuildGroup){activeB=created[0];UI.selectBuilding(activeB);}
 return true;
}
function sameConstructionPayment(approved,current){
 return current?.allowed&&JSON.stringify(approved)===JSON.stringify(current);
}
function confirmConstructionPayment(action,name,quote,commit){
 if(!quote||(quote.reason&&quote.reason!=='Not enough crystals')){toast(quote?.reason||'This work is unavailable');return;}
 const shortageNote=quote.reason?'<p class="requirement-note job-finish-reason">'+quote.reason+'</p>':'';
 if(!quote.timeGems){
  const crystals=quote.cost.gems,price=crystals.toLocaleString('en-GB');
  const body='<div class="missing-resources">'+UI.costMarkup(quote.missing,{large:true,plain:true,reward:true})+shortageNote+'</div>';
  UI.modal('Missing resources',body,[{
   label:price,icon:'gems',aria:'Spend '+price+(crystals===1?' crystal':' crystals')+' to '+action.toLowerCase()+' '+name,
   primary:true,disabled:!quote.allowed,onClick:()=>commit(quote)
  }]);
  return;
 }
 const row=(title,cost,total=false)=>'<div class="'+(total?'job-dialog-price':'job-dialog-time')+'"><span>'+title+
  '</span>'+UI.costMarkup(cost,{large:true})+'</div>';
 const body='<div class="job-dialog">'+
  (Object.keys(quote.fromStorage).length?row('From your storage',quote.fromStorage):'')+
  (quote.resourceGems?row('Missing resources',quote.missing)+row('Buy missing resources',{gems:quote.resourceGems}):'')+
  row(action==='Build'?'Skip construction time':'Skip upgrade time',{gems:quote.timeGems})+
  row('Total crystals',{gems:quote.cost.gems},true)+
  shortageNote+'</div>';
 UI.modal(action+' '+name+' instantly?',body,[
  {label:'Cancel'}, {label:'Finish instantly',
   primary:true,disabled:!quote.allowed,onClick:()=>commit(quote)}
 ],'gems');
}
function requestPlacement(instant=false){
 if(!placement)return false;
 const draft=placement,location=JSON.stringify(placementCells()),rotation=draft?.rotation,info=placementInfo();
 const quote=instant?info.instant:info.supplies;
 if(!instant&&!quote)return commitPlacement();
 confirmConstructionPayment('Build',info.name,quote,payment=>{
  advanceSimulation();
  if(draft!==placement||rotation!==placement.rotation||location!==JSON.stringify(placementCells())){
   toast('Construction has changed');return;
  }
  commitPlacement(instant,{payment});
 });
 return false;
}
function wallMask(b,extra=[]){
 let mask=0;const points=new Set(extra.map(p=>p[0]+','+p[1]));
 for(const[dx,dy,bit]of [[1,0,1],[0,1,2],[-1,0,4],[0,-1,8]]){const n=at(b.x+dx,b.y+dy);if(n?.type==='wall'||points.has((b.x+dx)+','+(b.y+dy)))mask|=bit;}
 return mask;
}
function layoutSnapshot(){
 const buildings=editSession.draft.map(b=>({id:b.id,x:b.x,y:b.y,r:b.r||0,stored:!!b.stored,pendingStorage:!!b.pendingStorage}));
 return {buildings,paths:editSession.paths,pathStyles:editSession.pathStyles};
}
function layoutKey({buildings,paths,pathStyles}){return JSON.stringify([buildings,[...paths].sort(),Object.entries(pathStyles).sort()]);}
function recordLayout(label){if(!editSession)return;editSession.undo.push({label,data:layoutSnapshot()});if(editSession.undo.length>60)editSession.undo.shift();editSession.redo=[];}
function restoreLayout({buildings,paths,pathStyles}){
 if(gesture?.kind==='path'||gesture?.kind==='quickLayout')gesture=dragging=null;
 const current=new Map(state.buildings.map(b=>[b.id,b]));
 editSession.draft=buildings.flatMap(({id,x,y,r,stored,pendingStorage})=>{
  const building=current.get(id);
  if(!building)return [];
  const restored={...deepCopy(building),x,y,r};
  if(stored)restored.stored=true;else delete restored.stored;
  if(pendingStorage)restored.pendingStorage=true;else delete restored.pendingStorage;
  return [restored];
 });
 editSession.paths=paths;editSession.pathStyles=pathStyles;
 touchLayout();
}
function layoutNeedsPlacement(b){return b.stored&&!!b.pendingStorage;}
function touchLayout(){
 editSession.revision++;
 editSession.dirty=layoutKey(layoutSnapshot())!==editSession.originalKey;
 if(!editSession.layoutPreview&&editSession.dirty&&!editSession.draft.some(layoutNeedsPlacement))commitSavedLayout();
 markWorld();UI.updateEditToolbar();UI.updateHUD();
}
function editInfo(){
 if(!editSession)return {active:false,dirty:false,canUndo:false,canRedo:false,stored:[],canApply:false,moves:0};
 const stored=editSession.draft.filter(b=>b.stored);
 return {active:true,dirty:editSession.dirty,canUndo:!!editSession.undo.length,canRedo:!!editSession.redo.length,
  stored,unplaced:stored.filter(layoutNeedsPlacement).length,canApply:!stored.some(layoutNeedsPlacement)&&!placement,moves:editSession.undo.length,pathTool:editSession.pathTool,treePicker:!!editSession.treePicker,pathStyle:editSession.pathStyle,layoutName:editSession.layoutName};
}
let pathCursor=null;
function isQuickLayoutTool(tool){return tool==='quickStore'||tool==='quickSell';}
function setLayoutTool(tool,fromPicker=false){
 if(!editSession)return;
 if(tool==='quickClear')tool=isQuickLayoutTool(editSession.pathTool)&&!fromPicker?'':'quickSell';
 if(!['','draw','erase','trees','quickStore','quickSell'].includes(tool)||
    editSession.layoutPreview&&isQuickLayoutTool(tool))return;
 if(gesture?.kind==='path'||gesture?.kind==='quickLayout')gesture=dragging=null;
 if(placement)cancelPlacement(false);
 clearSelection();
 editSession.treePicker=tool==='trees';
 editSession.pathTool=editSession.treePicker?'':tool;
 pathCursor=null;dirty=true;
 UI.updatePlacement();
 UI.updateEditToolbar();
}
function pathCell(x,y){return [x,y].map(value=>Math.max(0,Math.min(N-1,Math.floor(value))));}
function layoutCellAt(x,y){return pathCell(...grid(x,y));}
function canEditPath(x,y,tool){
 if(tool==='erase')return isPath(x,y);
 return land(x,y)===2&&!at(x,y)&&!landmarkAt(x,y)&&!nodeAt(x,y)&&
  (!isPath(x,y)||effectivePathMaterial(editSession.pathStyles[x+','+y])!==editSession.pathStyle);
}
function commitPath(cells){
 const tool=editSession?.pathTool;
 if(!tool)return;
 const paths=new Set(editSession.paths),styles={...editSession.pathStyles};
 let changed=false;
 for(const key of cells){
  const [x,y]=key.split(',').map(Number);
  if(!canEditPath(x,y,tool))continue;
  if(tool==='erase'){paths.delete(key);delete styles[key];}
  else {paths.add(key);if(editSession.pathStyle==='dirt')delete styles[key];else styles[key]=editSession.pathStyle;}
  changed=true;
 }
 if(!changed)return;
 recordLayout(tool==='erase'?'Erase path':'Draw path');
 editSession.paths=paths;editSession.pathStyles=styles;
 GameAudio.play('click');
 touchLayout();
}
function commitLayoutStroke(cells){
 if(isQuickLayoutTool(editSession?.pathTool)){
  const find=editSession.pathTool==='quickSell'?nodeAt:at;
  applyQuickLayoutTargets([...cells].map(key=>find(...key.split(',').map(Number))));
  return;
 }
 commitPath(cells);
}
function captureBaseLayout(slot,name){
 if(!Number.isInteger(slot)||slot<0||slot>=baseLayoutSlots||editSession||placement||friendScene)return false;
 const previous=state.baseLayouts,slots=previous?.slice()||Array(baseLayoutSlots).fill(null);
 slots[slot]=[name,Date.now(),state.buildings.filter(b=>!b.stored).map(encodeBaseLayoutBuilding),
  [...savedVillagePaths()].map(tile=>{const [x,y]=tile.split(',').map(Number);return x*N+y;}),savedPathStyles()];
 const normalized=normalizeBaseLayouts(slots);
 if(!normalized?.[slot])return false;
 state.baseLayouts=normalized;
 if(!save()){
  if(previous)state.baseLayouts=previous;else delete state.baseLayouts;
  return false;
 }
 return true;
}
function renameBaseLayout(slot,name){
 if(!Number.isInteger(slot)||slot<0||slot>=baseLayoutSlots||editSession||placement||friendScene||
    typeof name!=='string'||!name||name!==name.trim()||name.length>28||/[\u0000-\u001f\u007f]/.test(name))return false;
 const previous=state.baseLayouts,current=previous?.[slot];
 if(!current)return false;
 if(current[0]===name)return true;
 const slots=previous.slice();
 slots[slot]=[name,...current.slice(1)];
 state.baseLayouts=slots;
 if(!save()){state.baseLayouts=previous;return false;}
 return true;
}
function previewBaseLayout(slot){
 const saved=state.baseLayouts?.[slot];
 if(!saved||editSession||placement||friendScene)return false;
 const [name,,layout,paths,styles]=saved;
 const targets=new Map(layout.map(value=>{const p=decodeBaseLayoutBuilding(value);return [p.id,p];}));
 if(!state.buildings.some(b=>targets.has(b.id))){toast('None of this layout’s buildings are on your island anymore.');return false;}
 // Reserve the Headquarters first so it can never be put into storage. Fit
 // remaining saved buildings before buildings added since the layout was saved.
 const ordered=[...state.buildings].sort((a,b)=>(b.type==='hq'?2:targets.has(b.id)?1:0)-(a.type==='hq'?2:targets.has(a.id)?1:0));
 const used=new Set(),positions=new Map();
 function tilesFor(b,p){
  const tiles=[],size=types[b.type].size;
  for(let i=0;i<size;i++)for(let j=0;j<size;j++){
   const x=p.x+i,y=p.y+j,key=x+','+y;
   if(land(x,y)!==2||used.has(key)||landmarkAt(x,y))return null;
   if(clearingEffects.some(effect=>effect.node.x===x&&effect.node.y===y&&effect.fallsAt>performance.now()))return null;
   const obstacle=nodeMap.get(key);
   if(obstacle&&!clearedLookup.has(key)&&(!obstacle.inlandRegrowth||state.coastalStart)&&
      !(x>=b.x&&x<b.x+size&&y>=b.y&&y<b.y+size))return null;
   tiles.push(key);
  }
  return tiles;
 }
 for(const b of ordered){
  if(b.stored&&!targets.has(b.id)){positions.set(b.id,{x:b.x,y:b.y,r:b.r||0,stored:true});continue;}
  const target=targets.get(b.id)||b;
  let final=target,tiles=tilesFor(b,target);
  if(!tiles&&target!==b&&!b.stored){final=b;tiles=tilesFor(b,b);}
  if(!tiles&&b.type==='hq'){toast('The Headquarters no longer fits in this layout.');return false;}
  if(tiles)for(const tile of tiles)used.add(tile);
  positions.set(b.id,{x:final.x,y:final.y,r:final.r||0,...(tiles?{}:{stored:true,...(!b.stored&&types[b.type].category!=='decor'&&b.type!=='wall'?{pendingStorage:true}:{})})});
 }
 const nextPaths=new Set(paths.map(tile=>Math.floor(tile/N)+','+tile%N)
  .filter(key=>{const [x,y]=key.split(',').map(Number);return land(x,y)!==0&&!landmarkAt(x,y);}));
 enterEdit();
 editSession.layoutPreview=true;
 editSession.layoutName=name;
 recordLayout('Preview '+name);
 editSession.draft=editSession.draft.map(b=>({...b,...positions.get(b.id)}));
 editSession.paths=nextPaths;editSession.pathStyles=normalizePathStyles(styles,nextPaths);
 touchLayout();
 toast(editSession.draft.some(layoutNeedsPlacement)?'Place the buildings in the tray before using this layout.':'Previewing '+name+'. Choose Use layout to apply it.');
 return true;
}
function enterEdit(){
 if(editSession)return;cancelPlacement(false);close();
 editSession={draft:deepCopy(state.buildings),paths:savedVillagePaths(),pathStyles:savedPathStyles(),pathStyle:'dirt',pathTool:'',undo:[],redo:[],revision:1,dirty:false};
 pathCursor=null;editSession.originalKey=layoutKey(layoutSnapshot());
 markWorld();ui(false);
}
function discardEdit(){void globalThis.CloudVillage?.flush?.().catch(()=>{});cancelPlacement(false);editSession=null;activeB=null;UI.hideSelection();markWorld();ui(false);}
function cancelEdit(){
 if(!editSession)return;
 if(editSession.layoutPreview){
  if(!editSession.dirty){discardEdit();return;}
  UI.modal('Exit layout preview?','<p>Your active island layout is unchanged.</p>',[{label:'Keep previewing'},{label:'Exit preview',onClick:discardEdit}]);
  return;
 }
 if(editSession.dirty&&editSession.draft.some(layoutNeedsPlacement)){
  UI.modal('Leave with buildings unplaced?','<p>Unfinished changes will be dropped. Every building stays in its last saved position.</p>',[
   {label:'Keep editing',onClick:()=>UI.closeModal()},{label:'Leave edit mode',onClick:discardEdit}
  ]);return;
 }
 if(editSession.dirty&&!commitSavedLayout())return;
 discardEdit();
}
function applyBaseLayout(){
 if(!editSession?.layoutPreview||!editInfo().canApply)return;
 const name=editSession.layoutName;
 if(!commitSavedLayout())return;
 discardEdit();toast('Using '+name);
}
function commitSavedLayout(){
 const draft=editSession.draft;
 if(draft.some(layoutNeedsPlacement))return false;
 const key=layoutKey(layoutSnapshot());
 if(key===editSession.originalKey)return true;
 for(const b of draft){if(b.stored)continue;const error=placementProblem(b.type,b.x,b.y,b);if(error){toast(error);return false;}}
 const nextIds=new Set(draft.map(b=>b.id));
 const {buildings,paths,pathStyles}=state, current=new Map(buildings.map(b=>[b.id,b]));
 // Copy only layout fields from the draft, preserving simulation state.
 const updated=draft.map(p=>{
   const b=current.get(p.id);
   if(!b)return null;
   if(b.x===p.x&&b.y===p.y&&(b.r||0)===(p.r||0)&&!!b.stored===!!p.stored)return b;
   const next={...b,x:p.x,y:p.y,r:p.r||0};
   if(p.stored)next.stored=true;else delete next.stored;
   if(!!b.stored!==!!p.stored)next.lastProducedAt=Date.now();
   return next;
 });
 if(updated.some(b=>!b))return false;
 state.buildings=[...updated,...buildings.filter(b=>!nextIds.has(b.id))];
 if(editSession.paths!==savedVillagePaths())state.paths=[...editSession.paths].sort();
 if(editSession.pathStyles!==savedPathStyles()){if(Object.keys(editSession.pathStyles).length)state.pathStyles=editSession.pathStyles;else delete state.pathStyles;}
 if(!save(true,450)){
  state.buildings=buildings;state.paths=paths;state.pathStyles=pathStyles;
  toast('Village layout could not be saved');return false;
 }
 editSession.originalKey=key;
 editSession.dirty=false;
 return true;
}
function undoLayout(){if(!editSession?.undo.length)return;cancelPlacement(false);const action=editSession.undo.pop();editSession.redo.push({label:action.label,data:layoutSnapshot()});restoreLayout(action.data);activeB=null;UI.hideSelection();ui(false);}
function redoLayout(){if(!editSession?.redo.length)return;cancelPlacement(false);const action=editSession.redo.pop();editSession.undo.push({label:action.label,data:layoutSnapshot()});restoreLayout(action.data);activeB=null;UI.hideSelection();ui(false);}
function decorationStoreReason(b){
 if(b.buildEndsAt)return 'Finish construction before storing';
 if(!b.statue)return '';
 if(editSession)return 'Exit Edit Island to store this statue';
 return state.elemental.stored.length>=statueStorageSlots()?(statueStorageSlots()?'Statue Storage is full':'Requires Statue Storage'):'';
}
function stashBuilding(id){
 const b=getBuilding(id);if(friendScene||!b||b.type==='hq'||b.stored)return;
 if(b.type==='wall'&&b.buildEndsAt){toast('Finish construction before storing');return;}
 const decor=types[b.type].category==='decor';
 if(decor){const reason=decorationStoreReason(b);if(reason){toast(reason);return;}}
 if(editSession){cancelPlacement(false);recordLayout('Store '+types[b.type].name);b.stored=true;if(!decor&&b.type!=='wall')b.pendingStorage=true;activeB=null;UI.hideSelection();touchLayout();ui(false);return;}
 if(!decor)return;
 const previous=state.buildings,statues=state.elemental.stored;
 if(b.statue){advanceSimulation();state.elemental.stored=[...statues,b.statue];state.buildings=previous.filter(other=>other.id!==id);}
 else b.stored=true;
 if(!save()){
   state.buildings=previous;state.elemental.stored=statues;delete b.stored;
   toast('Could not store '+types[b.type].name);return;
 }
 cancelPlacement(false);clearSelection();UI.closeModal();markWorld();UI.updateHUD();UI.updateEditToolbar();
 toast(types[b.type].name+' stored');
}
function stashAll(){if(!editSession)return;cancelPlacement(false);recordLayout('Store buildings');for(const b of editSession.draft)if(b.type!=='hq'&&types[b.type].category!=='decor'&&!(b.type==='wall'&&b.buildEndsAt)){b.stored=true;if(b.type!=='wall')b.pendingStorage=true;}activeB=null;UI.hideSelection();touchLayout();ui(false);}
function startUpgrade(id,expectedLevel,instant=false,payment){
 if(instant&&!payment)return false;
 const now=Date.now();
 advanceSimulation(now);
 const b=getBuilding(id,true);
 if(!b||b.l!==expectedLevel){UI.refreshSelection();toast('Building level has changed');return;}
 const info=upgradeInfo(b);
 if(!instant&&!payment&&info.supplies){
  return confirmConstructionPayment('Upgrade',types[b.type].name,info.supplies,approved=>startUpgrade(id,expectedLevel,false,approved));
 }
 const quote=instant?info.instant:payment?info.supplies:info;
 if(!quote?.allowed){UI.refreshSelection();toast(quote?.reason||'This upgrade is unavailable');return;}
 if(payment&&!sameConstructionPayment(payment,quote)){toast('Upgrade cost has changed');return;}
 if(!instant&&info.seconds&&!builderInfo().free){
  return offerBuilderFinish(b,id,types[b.type].name,quote,()=>upgradeInfo(b),
   ()=>startUpgrade(id,expectedLevel,false,payment));
 }
 if(!spend(quote.cost))return;
 if(info.seconds){
  b.jobStartedAt=now;
  b.jobDuration=info.seconds*1000;
  b.buildEndsAt=instant?now:b.jobStartedAt+b.jobDuration;
  b.upgradeTo=info.nextLevel;
  if(!instant)b.jobCost={...info.cost};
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
 confirmConstructionPayment('Upgrade',types[b.type].name,upgradeInfo(b).instant,payment=>startUpgrade(id,expectedLevel,true,payment));
}
function constructionJobName(job,key){
 return job.wallBuildGroup?(types[job.type].wall?'Wall line':types[job.type].name+' batch'):job.type?types[job.type].name:key==='gunboat'?'Gunboat':'Landing Craft';
}
function offerBuilderFinish(target,targetKey,name,quote,readInfo,resume){
 const now=Date.now();
 const jobs=[...activeBuildingJobs(now),...state.landingCraft,state.gunboat]
  .filter(job=>job?.buildEndsAt>now).sort((a,b)=>a.buildEndsAt-b.buildEndsAt);
 const first=jobs[0];
 if(!first){toast('Builder availability changed. Try again.');return false;}
 const level=target.l;
 finishJob(first.id??first.berth??'gunboat',{name,cost:quote.cost,resume,valid(){
  if(constructionJobAt(targetKey)!==target||target.l!==level)return false;
  const info=readInfo();
  const current=quote.resourceGems?info.supplies:info;
  return current?.allowed&&JSON.stringify(current.cost)===JSON.stringify(quote.cost);
 }});
 return false;
}
function finishJob(key,pendingUpgrade=null){
 advanceSimulation();
 const reserved=pendingUpgrade?.cost.gems||0;
 const job=constructionJobAt(key),info=finishJobInfo(job,reserved);
 if(!info.remaining){toast(info.reason);return;}
 const deadline=job.buildEndsAt,name=constructionJobName(job,key);
 const model=job.type||(key==='gunboat'?'harbourBoat':'landingCraft');
 const level=job.upgradeTo||job.l||1;
 const preview=pendingUpgrade?'<div class="builder-handoff"><img alt="" data-model="'+model+'" data-model-level="'+
  (key==='gunboat'?gunboatModelTier(level):level)+'"><div><p>Finish <strong>'+name+'</strong> now and start the <strong>'+
  pendingUpgrade.name+'</strong> upgrade?</p><div class="handoff-cost">Upgrade cost '+UI.costMarkup(pendingUpgrade.cost)+'</div></div></div>':'';
 UI.modal(pendingUpgrade?'Builders are busy':'Finish '+name+' now?','<div class="job-dialog" data-finish-dialog="'+key+
  '" data-reserved-gems="'+reserved+'" data-job-deadline="'+deadline+'">'+preview+
  '<p class="job-dialog-time">Time remaining <strong data-countdown="'+deadline+'" data-finished-label="Complete">'+durationLabel(info.remaining)+'</strong></p>'+
  '<div class="job-dialog-price"><span>Finish now for</span><span class="job-finish-price">'+UI.costMarkup(info.cost,{large:true})+'</span></div>'+
  '<p class="requirement-note job-finish-reason"'+(info.reason?'':' hidden')+'>'+info.reason+'</p></div>',[
  {label:pendingUpgrade?'Cancel':'Keep working'},{label:pendingUpgrade?'Finish & upgrade':'Finish now',primary:true,
   disabled:()=>constructionJobAt(key)!==job||job.buildEndsAt!==deadline||!finishJobInfo(job,reserved).allowed,onClick:()=>{
   const now=Date.now();
   advanceSimulation(now);
   if(constructionJobAt(key)!==job||job.buildEndsAt!==deadline){toast('This job is no longer active');return;}
   if(pendingUpgrade){
    if(!pendingUpgrade.valid()){toast('Upgrade changed. Please check the cost again.');return;}
    if(builderInfo().free)return pendingUpgrade.resume();
   }
   const check=finishJobInfo(job,reserved);
   if(!check.allowed){toast(check.reason);return;}
   if((check.cost.gems||0)>(info.cost.gems||0)){toast('The finish cost has changed');return;}
   if(!spend(check.cost))return;
   const upgrading=!!job.upgradeTo;
   for(const member of constructionJobMembers(job)){
    member.buildEndsAt=now;
    if(member.type)member.lastProducedAt=now;
   }
   advanceSimulation(now);
   if(job.type&&upgrading)queueUpgradeSpending(job,check.cost);
   if(pendingUpgrade)return pendingUpgrade.resume();
   ui();UI.refreshSelection();
   if(upgrading)UI.announceResourceChange?.(name+' upgraded. Builder available.');
   else toast('Work completed · builder available');
  }}
 ],pendingUpgrade?'builder':'clock');
}
function cancelJob(key){
 advanceSimulation();
 const job=constructionJobAt(key),deadline=job?.buildEndsAt;
 if(!deadline){toast('This job is already complete');return;}
 if(editSession){toast('Save your layout before cancelling work');return;}
 const upgrading=!!job.upgradeTo,name=constructionJobName(job,key),verb=upgrading?'upgrading':'building';
 const costLabel=job.jobCost?'original cost':'listed cost';
 const members=new Set(constructionJobMembers(job)),totalCost={};
 for(const member of members)for(const [resource,amount] of Object.entries(constructionJobCost(member,key)))
  totalCost[resource]=(totalCost[resource]||0)+amount;
 const refund=Object.fromEntries(Object.entries(totalCost).map(([resource,amount])=>[resource,Math.floor(amount/2)]));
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
   }else if(job.type)state.buildings=buildings.filter(building=>!members.has(building));
   else state.landingCraft=landingCraft.filter(craft=>craft!==job);
   if(!save()){
    state.res=res;state.buildings=buildings;state.landingCraft=landingCraft;Object.assign(job,previous);
    toast('Cancellation could not be saved');
    return;
   }
   if(!upgrading&&members.has(activeB))activeB=null;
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
   if(b.stored||!key||(resource&&key!==resource)||b.buildEndsAt||!b.storedYield||!producerUnlocked(b.type))continue;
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
function clearObstacle(key,quickClear=false,batch=false){
 if(quickClear&&(editSession?.pathTool!=='quickSell'||editSession.layoutPreview||placement||friendScene))return;
 const n=obstacleById(key);if(!n)return;const info=obstacleInfo(n,quickClear);if(!info.allowed){toast(info.reason);return;}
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
 const animate=ambientMotion&&resourceMotionEnabled(),timing=clearanceTimings[info.kind],delay=animate?timing.fallEnd:0;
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
 if(batch)return true;
 markWorld();clearSelection();ui();
 const recovered=Object.values(reward).some(amount=>amount>0);
 const noReward=info.kind==='rock'&&!Object.hasOwn(info.reward,'stone')?'No stone recovered.':'Storage is full.';
 UI.announceResourceChange?.(info.name+' cleared. '+(recovered?costText(reward)+' recovered.':noReward));
 return true;
}
function creditDailyChestReward(reward){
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
 if(sandboxResources)return false;
 const info=dailyRewardInfo();
 if(info.claimed||String(info.day)!==expectedDay){UI.updateHUD();return false;}
 const previous={gold:state.res.gold,gems:state.res.gems},lastClaim=state.dailyReward;
 if(!creditDailyChestReward(info.reward))return false;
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
function creditQuestReward(reward){
 // Quest claims can exceed storage capacity, but must still fit a cloud save.
 if(Object.entries(reward).some(([key,amount])=>key!=='gems'&&state.res[key]+amount>1e12)){
  toast('Your resource balance is too high to add this reward.');
  return false;
 }
 for(const [key,amount] of Object.entries(reward))state.res[key]+=amount;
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
function buyMarketItem(key,expectedDay){
 const now=Date.now();
 advanceSimulation(now);
 const board=marketplaceBoard(now),offer=marketItemOffer(key,board);
 if(!offer||board.day!==expectedDay){toast('The market has refreshed.');UI.updateHUD();return false;}
 if(offer.reason){toast(offer.reason);UI.updateHUD();return false;}
 const item=marketItems[key],before=state.marketItems,previousGems=state.res.gems;
 const items=normalizeMarketItems(before,now);
 if(items.day!==board.day){items.day=board.day;items.bought={};}
 items.bought[key]=1;
 items.stock[key]=(items.stock[key]||0)+1;
 state.marketItems=items;state.res.gems-=item.price;
 if(!save()){
  state.marketItems=before;state.res.gems=previousGems;
  toast('Could not save your purchase.');return false;
 }
 GameAudio.play('reward');UI.updateHUD();
 UI.announceResourceChange?.(item.name+' added to Inventory.');
 return true;
}
function useMarketItem(key,targetId,expectedLevel,origin){
 const now=Date.now();
 advanceSimulation(now);
 const reason=marketItemUseReason(key,now);
 if(reason){toast(reason);return false;}
 const item=marketItems[key],resource=item.resource;
 const b=key==='blueprint'?getBuilding(targetId,true):null;
 const quote=blueprintUpgradeQuote(b);
 if(key==='blueprint'&&(!b||b.l!==expectedLevel||quote.reason)){
  toast(quote?.reason||'That building has changed.');return false;
 }
 const previous=deepCopy(state),items=state.marketItems??(state.marketItems=normalizeMarketItems(undefined,now));
 if(!sandboxResources&&--items.stock[key]===0)delete items.stock[key];
 if(resource)state.res[resource]=resourceCaps()[resource];
 else if(key==='attackPlan')items.attackUntil=now+attackPlanDuration;
 else{
  b.buildEndsAt=now;b.upgradeTo=quote.nextLevel;
  advanceSimulation(now);
 }
 if(!save()){
  state=previous;syncLookups();markWorld();
  toast('Could not save this item use.');return false;
 }
 if(resource)queueRewardFlights({[resource]:state.res[resource]-previous.res[resource]},origin);
 if(key!=='blueprint')GameAudio.play('reward');
 UI.updateHUD();UI.refreshSelection();
 UI.announceResourceChange?.(resource?marketResourceLabel(resource)+' storage filled.':
  key==='attackPlan'?'Attack Plan active for 2 hours.':types[b.type].name+' upgraded for free.');
 return true;
}
function train(){
 const now=Date.now(),army=armyInfo(now);
 if(editSession){toast('Save the layout before training');return;}
 if(barracksUpgradeActive()){toast('Barracks upgrade in progress');return;}
 if(army.count>=army.capacity){toast('Build or upgrade barracks and camps for more troop spaces');return;}
 const previous=deepCopy(state);
 ensureDailyQuests(now);
 if(!spend(army.cost)){toast('Not enough resources');return;}
 state.troops++;
 recordDailyQuestProgress({'train.guards':1},now);
 if(!save()){state=previous;syncLookups();toast('Could not save this training.');return;}
 UI.updateHUD();UI.showArmy();
}
function buildLandingCraft(instant=false,expectedBerth,payment){
 if(instant&&!payment)return false;
 const now=Date.now();
 advanceSimulation(now);
 const info=landingCraftBuildInfo();
 if(expectedBerth!==undefined&&expectedBerth!==info.berth?.id){
  toast('Landing craft order has changed');return false;
 }
 if(!instant&&!payment&&info.supplies){
  confirmConstructionPayment('Build','Landing Craft',info.supplies,approved=>buildLandingCraft(false,info.berth.id,approved));
  return false;
 }
 const quote=instant?info.instant:payment?info.supplies:info;
 if(!quote?.allowed){toast(quote?.reason||'This order is unavailable');return false;}
 if(payment&&!sameConstructionPayment(payment,quote)){toast('Landing craft order has changed');return false;}
 if(!spend(quote.cost))return false;
 const berth=info.berth.id,jobDuration=instant?0:info.seconds*1000;
 const craft={berth,l:1,...(jobDuration?{buildEndsAt:now+jobDuration,jobDuration,jobCost:{...info.cost}}:{})};
 refillLandingCraft(craft,constructionHeadquarters(),now);
 state.landingCraft.push(craft);
 GameAudio.play(jobDuration?'place':'complete');
 if(placement)cancelPlacement(false);
 UI.closeCatalog?.();
 UI.closeModal();
 clearSelection();
 visitHarbour();
 ui();
 return true;
}
function instantLandingCraft(berth){
 const info=landingCraftBuildInfo();
 if(info.berth?.id!==berth){toast('Landing craft order has changed');return;}
 confirmConstructionPayment('Build','Landing Craft',info.instant,payment=>buildLandingCraft(true,berth,payment));
}
function upgradeLandingCraft(berth,expectedLevel,instant=false,payment){
 if(instant&&!payment)return false;
 const now=Date.now();
 advanceSimulation(now);
 const craft=vesselAt(berth),info=landingCraftUpgradeInfo(craft,berth==='gunboat');
 if(info.level!==expectedLevel){
  toast('The upgrade has changed');return false;
 }
 if(!instant&&!payment&&info.supplies){
  confirmConstructionPayment('Upgrade',berth==='gunboat'?'Gunboat':'Landing Craft',info.supplies,
   approved=>upgradeLandingCraft(berth,expectedLevel,false,approved));
  return false;
 }
 const quote=instant?info.instant:payment?info.supplies:info;
 if(!quote?.allowed){toast(quote?.reason||'This upgrade is unavailable');return false;}
 if(payment&&!sameConstructionPayment(payment,quote)){toast('Upgrade cost has changed');return false;}
 if(!instant&&info.seconds&&!builderInfo().free){
  return offerBuilderFinish(craft,berth,berth==='gunboat'?'Gunboat':'Landing Craft',quote,
   ()=>landingCraftUpgradeInfo(craft,berth==='gunboat'),()=>upgradeLandingCraft(berth,expectedLevel,false,payment));
 }
 if(!spend(quote.cost))return false;
 craft.upgradeTo=info.nextLevel;
 craft.jobDuration=instant?0:info.seconds*1000;
 craft.buildEndsAt=now+craft.jobDuration;
 if(craft.jobDuration){craft.jobCost={...info.cost};GameAudio.play('place');}
 else advanceSimulation(now);
 UI.refreshSelection();
 UI.closeModal();
 ui();
 return true;
}
function instantLandingCraftUpgrade(berth,expectedLevel){
 const info=landingCraftUpgradeInfo(vesselAt(berth),berth==='gunboat');
 if(info.level!==expectedLevel){toast('The upgrade has changed');return;}
 confirmConstructionPayment('Upgrade',berth==='gunboat'?'Gunboat':'Landing Craft',info.instant,
  payment=>upgradeLandingCraft(berth,expectedLevel,true,payment));
}
function startGunboatResearch(type,expectedLevel){
 const now=Date.now();
 advanceSimulation(now);
 const info=gunboatResearchInfo(type,now);
 if(!info?.allowed||info.level!==expectedLevel){toast(info?.reason||'The upgrade has changed');return false;}
 const gold=state.res.gold,boat={...state.gunboat},xp=state.playerXp;
 if(!spend(info.cost))return false;
 if(!info.seconds){
  state.gunboat.abilityLevels={...boat.abilityLevels,[type]:info.level+1};
  creditPlayerExperience(state,info.next.xp);
 }
 else{
  const jobDuration=info.seconds*1000;
  state.gunboat.abilityResearch={type,endsAt:now+jobDuration,jobDuration};
 }
 if(!save()){
  state.gunboat=boat;
  state.res.gold=gold;
  state.playerXp=xp;
  toast('Could not save this upgrade.');
  return false;
 }
 GameAudio.play(info.seconds?'place':'complete');
 UI.updateHUD();
 return true;
}
function startTroopResearch(type,expectedLevel){
 const now=Date.now();
 advanceSimulation(now);
 const info=troopResearchInfo(type,now);
 if(!info?.allowed||info.level!==expectedLevel){toast(info?.reason||'The upgrade has changed');return false;}
 const gold=state.res.gold,levels=state.troopLevels,xp=state.playerXp;
 if(!spend(info.cost))return false;
 if(!info.seconds){
  state.troopLevels={...levels,[type]:info.level+1};
  creditPlayerExperience(state,info.next.xp);
 }
 else{
  const jobDuration=info.seconds*1000;
  state.troopResearch={type,endsAt:now+jobDuration,jobDuration};
 }
 if(!save()){
  if(levels)state.troopLevels=levels;else delete state.troopLevels;
  delete state.troopResearch;
  state.res.gold=gold;
  state.playerXp=xp;
  toast('Could not save this upgrade.');
  return false;
 }
 GameAudio.play(info.seconds?'place':'complete');
 UI.updateHUD();
 return true;
}
function startDefenseResearch(type,expectedLevel){
 const now=Date.now();
 advanceSimulation(now);
 const info=defenseResearchInfo(type,now);
 if(!info?.allowed||info.level!==expectedLevel){toast(info?.reason||'The upgrade has changed');return false;}
 const resources={...state.res};
 if(!spend(info.cost))return false;
 const jobDuration=info.seconds*1000;
 state.defenseResearch={type,endsAt:now+jobDuration,jobDuration};
 if(!save()){
  delete state.defenseResearch;
  state.res=resources;
  toast('Could not save this upgrade.');
  return false;
 }
 if(!info.seconds){advanceSimulation(now);ui();}
 else{GameAudio.play('place');UI.updateHUD();}
 return true;
}
function loadLandingSquad(berth,type,count){
 advanceSimulation();
 const craft=landingCraftAt(berth),quote=landingSquadQuote(craft,type,count);
 if(!quote.allowed){toast(quote.reason);return false;}
 const previousGold=state.res.gold,previousCraft={...craft};
 state.res.gold+=quote.refund;
 craft.squad={type,count,paid:previousCraft.squad?.type===type?previousCraft.squad.paid??0:0};
 delete craft.lastTroopType;
 if(!save()){
  state.res.gold=previousGold;
  state.landingCraft[state.landingCraft.indexOf(craft)]=previousCraft;
  toast('Troop changes could not be saved.');
  return false;
 }
 if(!attackPlanActive())beginLandingRampClose(craft);
 UI.closeTroopPicker?.(berth);
 GameAudio.play('place');
 dirty=true;
 UI.updateHUD();
 UI.refreshSelection();
 UI.announceResourceChange?.('Squad loaded aboard landing craft '+berth+'.');
 return true;
}
function zoomAt(f,sx=width/2,sy=height/2){const old=scale;scale=Math.max(fit*.20,Math.min(fit*4,scale*f));camera.x+=(sx-width/2)*(1/scale-1/old);camera.y+=(sy-height/2)*(1/scale-1/old);clampCamera();}
function clampCamera(){camera.x=Math.max(-1450,Math.min(1450,camera.x));camera.y=Math.max(-820,Math.min(820,camera.y));dirty=true;}
function centerCamera(){
  const hall=worldBuildings().find(b=>b.type==='hq');
  const [x,y]=hall?iso(hall.x+1.5,hall.y+1.5):[0,0];
  const portrait=width<600&&height>width;
  let zoom=portrait?1.60:1.27,offsetX=portrait?0:.043,offsetY=portrait?.034:-.065;
  if(renderedVillage().coastalStart&&[coastalHallStart,newHeadquartersStart].some(([gx,gy])=>hall?.x===gx&&hall.y===gy)){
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
 const [inner,outer]=harbourFleetDepth(),depth=Math.max(inner,outer);
 const [x,y]=iso(harbourApproach.x+(outer?7.8:4.9),harbourPierRow+1.35-depth*.77);
 scale=Math.max(fit*.20,Math.min(fit*4,width/(outer?1060:720),height/(outer?565:410)));
 camera.x=-x;camera.y=-y;
 clampCamera();
}
function visitResourceBoat(){
 clearSelection();
 const [x,y]=iso(resourceBoatBerth.x+1.9*buildingVisualScale,resourceBoatBerth.y);
 scale=Math.max(fit*.20,Math.min(fit*3,width/740,height/400));
 camera.x=-x;camera.y=-y+55;
 clampCamera();
 // The chart shortcut should land on a boat ready to tap, even on first visit.
 refreshDelivery(performance.now(),Date.now());
 delivery.until=0;delivery.offset=0;
}
let cargoPreview=null;
function closeCargoPreview(){
 if(!cargoPreview)return;
 cargoPreview.panel.remove();
 cargoPreview=null;
 dirty=true;
}
function refreshCargoPreview(){
 if(!cargoPreview)return;
 const {panel,rows,collect,chart}=cargoPreview,boat=shownResourceBoat;
 if(!boat?.keys.length||chart!==state.archipelago||friendScene||editSession||modalOpen()){
  closeCargoPreview();return;
 }
 const totals=islandCargo().totals,caps=resourceCaps();
 const keys=resourceBoatKeys(totals);
 if(!keys.length){closeCargoPreview();return;}
 collect.disabled=!keys.some(key=>state.res[key]<caps[key]);
 const signature=keys.map(key=>key+':'+totals[key]+':'+(state.res[key]>=caps[key])).join('|');
 if(signature===cargoPreview.signature&&!boat.shift&&cargoPreview.docked)return;
 cargoPreview.docked=!boat.shift;
 cargoPreview.signature=signature;
 const html=keys.map(key=>'<div'+(state.res[key]>=caps[key]?' class="cargo-full"':'')+'>'+
   icon(key,23)+'<span class="visually-hidden">'+key+' </span><strong>'+
   Math.floor(totals[key]).toLocaleString('en-GB')+'</strong></div>').join('');
 rows.innerHTML=html;
 const x=width/2+(boat.x+camera.x)*scale,y=height/2+(boat.y+camera.y)*scale;
 const w=panel.offsetWidth,h=panel.offsetHeight;
 const left=Math.max(8,Math.min(width-w-8,x-w/2));
 const below=y-44-h<8&&y+38+h<=height-8;
 panel.classList.toggle('cargo-below',below);
 panel.style.left=left+'px';
 panel.style.top=Math.max(8,Math.min(height-h-8,below?y+38:y-44-h))+'px';
 panel.style.setProperty('--cargo-tip',Math.max(16,Math.min(w-16,x-left))+'px');
}
function showCargoPreview(){
 clearSelection();
 const panel=document.createElement('section'),rows=document.createElement('div'),collect=document.createElement('button');
 panel.className='cargo-preview';
 panel.setAttribute('aria-label','Resource boat cargo');
 collect.type='button';collect.className='ui-button primary';collect.textContent='Collect';
 // Touch browsers can retarget the opening press's synthetic click to this new button.
 let pressed=false;
 collect.onpointerdown=()=>{pressed=true;};
 collect.onpointercancel=()=>{pressed=false;};
 collect.onclick=event=>{
  if(cargoPreview?.panel!==panel||(!pressed&&event.detail!==0))return;
  closeCargoPreview();
  unloadResourceBoat();
 };
 panel.append(rows,collect);
 document.body.append(panel);
 cargoPreview={panel,rows,collect,chart:state.archipelago};
 refreshCargoPreview();
}
window.addEventListener('pointerdown',event=>{
 if(cargoPreview&&event.target!==canvas&&!cargoPreview.panel.contains(event.target))closeCargoPreview();
},true);
function unloadResourceBoat(){
 clearSelection();
 const boat=shownResourceBoat;
 if(!boat?.keys.length||!resourceBoatKeys().length)return;
 const added=collectIslandCargo();
 delivery.until=0;
 if(!added){toast('Could not save the delivery. Your cargo is safe.');return;}
 if(!Object.keys(added).length)return;
 let delay=0;
 for(const [type,amount] of Object.entries(added)){
   queueResourceFlight(type,amount,[boat.x,boat.y-22],{delay});
   delay+=95;
 }
 GameAudio.collect(added);
 UI.updateHUD();
 UI.announceResourceChange?.('Collected '+costText(added));
}
let collectedProducer=null;
function clearSelection(){activeB=activeNode=collectedProducer=null;UI.hideSelection();dirty=true;}
function collectProducerTap(b){
 clearSelection();
 if(!collectBuilding(b.id))GameAudio.play('click');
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
function captureHomePracticeArt(field){
 const sample=.67,left=-2160,top=-1130,width=4320,height=2390;
 const terrain=document.createElement('canvas');
 terrain.width=Math.ceil(width*sample);terrain.height=Math.ceil(height*sample);
 const ctx=terrain.getContext('2d');
 ctx.setTransform(sample,0,0,sample,-left*sample,-top*sample);
 if(field&&!field.front.rectangular){
   // A recording may predate the wider beach. Keep the village cache intact
   // while matching the rendered waterline to the stored ramp positions.
   const ground=(x,y)=>x>=0&&x<field.n&&y>=0&&y<field.n?Number(field.ground[x*field.n+y]):0;
   const coast=traceIslandCoast(ground);
   paintIslandGround(ctx,coast,contourPath(coast),ground);
 }else{
   if(terrainCoastalStart!==renderedVillage().coastalStart)buildTerrain();
   const view={x:-left*sample,y:-top*sample,zoom:sample};
   ctx.save();ctx.setTransform(1,0,0,1,0,0);
   for(const {tile,w,h,gutter,x,y} of terrainTiles)
     paintTile(ctx,tile,gutter,gutter,w,h,x,y,w/TERRAIN_SAMPLE,h/TERRAIN_SAMPLE,view);
   ctx.restore();
 }
 paintVillagePaths(ctx,currentWorldKey());
 const byPosition=new Map(),scenery=[];
 for(const o of sceneObjects()){
   const snapshot=structuredClone(o),b=o.building,decoration=!!b&&isRaidDecoration(b.type);
   if(decoration)snapshot.battleDecoration=true;
   if(!b||decoration||b.type==='armycamp'||b.type==='builderhut'||b.buildEndsAt&&!b.upgradeTo)
     scenery.push(snapshot);
   else byPosition.set(o.x+','+o.y,snapshot);
 }
 return {terrain,left,top,width,height,byPosition,scenery};
}
function testHomeDefences(){
 IslandBattles.practice();
}
const A={
 testHomeDefences,
 build:type=>type==='landingCraft'?buildLandingCraft():startPlacement(type),
 loadLandingSquad,instantUpgrade,instantPlacement:()=>requestPlacement(true),finishLandingCraft:finishJob,
 move:id=>{const b=getBuilding(id);if(b)startPlacement(b.type,b);},upgrade:startUpgrade,finishJob,cancelJob,collect:collectBuilding,stash:stashBuilding,
 rotate:()=>{if(placement&&types[selection].rotatable){placement.rotation=placement.rotation?0:1;UI.updatePlacement();dirty=true;}else if(editSession&&activeB&&types[activeB.type].rotatable){recordLayout('Rotate gate');activeB.r=activeB.r?0:1;touchLayout();UI.selectBuilding(activeB);}},
 confirm:()=>requestPlacement(),cancelPlacement,enterEdit,cancelEdit,applyBaseLayout,editPaths:setLayoutTool,undo:undoLayout,redo:redoLayout,stashAll,restore:id=>{const b=getBuilding(id);if(editSession&&b?.stored)startPlacement(b.type,b);},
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
 return !!types[b.type].yield&&producerUnlocked(b.type)&&b.storedYield>=producerCapacity(b.type,b.l)/10;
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
let blueprintHover=null;
function clearBlueprintHover(){
 if(blueprintHover){blueprintHover=null;dirty=true;}
}
function blueprintBuildingAt(sx,sy){
 const [gx,gy]=grid(sx,sy);
 return hitObject(sx,sy)?.building||at(Math.floor(gx),Math.floor(gy))||hitResourceBubble(sx,sy);
}
function quickDispositionReason(b){
 if(!b||b.stored)return 'Choose a placed building';
 if(b.type==='hq')return 'The Headquarters stays on the island';
 if(b.statue||types[b.type].statueElement)return 'Use the statue storage controls';
 if(b.buildEndsAt)return 'Finish construction or upgrading first';
 if(!canPersistBuildingStorage(b))return 'This structure cannot be stored';
 if(b.type==='barracks'&&barracksResearchJob())return 'Finish Barracks research first';
 if(b.type==='sculptor'&&state.elemental?.craft)return 'Finish crafting the statue first';
 return '';
}
function applyQuickLayoutTargets(targets){
 const tool=editSession?.pathTool;
 if(!isQuickLayoutTool(tool)||editSession.layoutPreview||placement||friendScene)return;
 const unique=[...new Map(targets.filter(Boolean).map(target=>[target.id,target])).values()];
 if(tool==='quickSell'){
  const terrain=unique.filter(target=>obstacleById(target.id)===target);
  if(terrain.length===1){clearObstacle(terrain[0].id,true);return;}
  let cleared=0,reason='';
  for(const target of terrain){
   const info=obstacleInfo(target,true);
   if(!info.allowed){reason||=info.reason;continue;}
   if(clearObstacle(target.id,true,true))cleared++;
  }
  if(cleared){
   markWorld();clearSelection();ui();
   UI.announceResourceChange?.(cleared+' terrain obstacles cleared.');
  }
  if(reason)toast(reason);
  return;
 }
 const stored=unique.map(target=>getBuilding(target.id)).filter(target=>!quickDispositionReason(target));
 if(!stored.length){
  if(unique.length===1&&getBuilding(unique[0].id))toast(quickDispositionReason(getBuilding(unique[0].id)));
  return;
 }
 recordLayout(stored.length===1?'Store '+types[stored[0].type].name:'Store '+stored.length+' items');
 for(const target of stored){target.stored=true;delete target.pendingStorage;}
 clearSelection();touchLayout();ui();
}
function applyQuickLayoutTarget(target){applyQuickLayoutTargets([target]);}
function quickTargetAt(sx,sy,preferPlot=false){
 if(editSession?.pathTool==='quickSell')return quickClearNodeAt(sx,sy);
 const plot=at(...grid(sx,sy).map(Math.floor));
 if(preferPlot&&plot)return plot;
 const hit=hitObject(sx,sy);
 if(hit?.node||hit?.type==='seaRuin')return null;
 return hit?.building||plot||null;
}
function quickClearNodeAt(sx,sy,hit=hitObject(sx,sy)){
 if(hit?.building||hit?.type==='seaRuin')return null;
 const [x,y]=grid(sx,sy).map(Math.floor);
 return hit?.node||nodeAt(x,y)||null;
}
function clickAt(sx,sy){
 if(moving&&!placement.fromStore){
  if(!hitMovePreview(sx,sy)){cancelPlacement();clearSelection();}
  return;
 }
 const[gx,gy]=grid(sx,sy),x=Math.floor(gx),y=Math.floor(gy);
 if(selection){pending=[x,y];if(placement.wall)placement.path=[pending];UI.updatePlacement();return;}
 if(UI.blueprintPicking()){
  const target=blueprintBuildingAt(sx,sy);
  UI.pickBlueprintBuilding(target);
  return;
 }
 const bubble=hitResourceBubble(sx,sy);
 if(bubble){
  if(bubble.type==='market'){GameAudio.play('click');clearSelection();UI.showMarketplace();}
  else if(bubble.id===collectedProducer){GameAudio.play('click');selectMapBuilding(bubble);}
  else collectProducerTap(bubble);
  return;
 }
 const berth=harbourHit(sx,sy);
 if(berth!==null){
  if(berth==='resourceBoat')unloadResourceBoat();
  else if(berth){GameAudio.play('click');activeB=activeNode=collectedProducer=null;UI.selectLandingCraft(berth);dirty=true;}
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
  GameAudio.play('click');
  selectMapBuilding(building);
  return;
 }
 const n=hit?.node||nodeAt(x,y);
 if(n){GameAudio.play('click');activeB=collectedProducer=null;activeNode=n;UI.selectObstacle(n);dirty=true;return;}
 clearSelection();
}
let gesture=null,holdTimer=0,spaceDown=false;
const modalOpen=()=>villageLoading||UI.isModalOpen?.()||UI.isCatalogOpen?.();
function hitMovePreview(sx,sy){
 const o=movingBuildingObject();
 const [gx,gy]=grid(sx,sy),size=types[o.type].size;
 if(gx>=o.x&&gx<o.x+size&&gy>=o.y&&gy<o.y+size)return true;
 const wx=(sx-width/2)/scale-camera.x,wy=(sy-height/2)/scale-camera.y;
 if(o.building.buildEndsAt){
  const [x,y]=iso(o.x,o.y),stage=buildingPhase(o.building,Date.now()).step;
  return spriteHit(constructionSprite(o,stage),wx-x,wy-y);
 }
 return modelHit(o.type,o.x,o.y,o.l,wx,wy,o.options);
}
const buildingHoldMs=350,buildingDragThreshold=5;
function draggedBuildingCell(origin,start,point){
 return origin.map((value,i)=>value+Math.round(point[i]-start[i]));
}
function setPendingFromPointer(x,y){
 const g=grid(x,y);
 delete placement.swapId;
 if(moving&&gesture?.moved&&editSession&&!editSession.layoutPreview&&movableSwapBuilding(moving)){
  const other=at(Math.floor(g[0]),Math.floor(g[1]));
  if(other&&Math.abs(g[0]-other.x-1)<.75&&Math.abs(g[1]-other.y-1)<.75&&eligibleSwap(moving,other)){
   placement.swapId=other.id;
  }
 }
 if(placement.swapId){const other=at(Math.floor(g[0]),Math.floor(g[1]));pending=[other.x,other.y];}
 else if(gesture?.origin&&gesture?.gridStart)pending=draggedBuildingCell(gesture.origin,gesture.gridStart,g);
 else pending=g.map(Math.floor);
 hover=pending;UI.updatePlacement();dirty=true;
}
function extendPathStroke(cell){
 for(const point of pathLine(gesture.lastPathCell,cell))gesture.pathCells.add(point.join(','));
 gesture.lastPathCell=cell;
}
function extendMineStroke(stroke,cell){
 if(stroke.mineCells.size&&stroke.lastMineCell.every((value,i)=>value===cell[i]))return;
 const points=pathLine(stroke.lastMineCell,cell);
 for(const point of points){
  if(stroke.mineCells.size>=100)break;
  stroke.mineCells.set(point.join(','),point);
 }
 stroke.lastMineCell=cell;
 pending=cell;placement.path=[...stroke.mineCells.values()];
 UI.updatePlacement();dirty=true;
}
function extendQuickLayoutStroke(stroke,x,y){
 const dx=x-stroke.x,dy=y-stroke.y;
 const add=(sx,sy)=>{
  const target=quickTargetAt(sx,sy,stroke.sweeping);
  if(target)stroke.targets.set(target.id,target);
 };
 if(!stroke.sweeping&&Math.hypot(x-stroke.sx,y-stroke.sy)>buildingDragThreshold){
  stroke.sweeping=true;
  stroke.targets.clear();
  add(stroke.sx,stroke.sy);
 }
 if(!stroke.sweeping){stroke.targets.clear();add(stroke.sx,stroke.sy);dirty=true;return;}
 const count=Math.min(180,Math.max(1,Math.ceil(Math.hypot(dx,dy)/Math.max(3,TH*scale*.32))));
 for(let i=1;i<=count;i++)add(stroke.x+dx*i/count,stroke.y+dy*i/count);
 stroke.x=x;stroke.y=y;dirty=true;
}
function restoreMineStroke(stroke){
 if(stroke?.kind!=='mine'||!placement?.mine)return;
 pending=stroke.previousPending;placement.path=stroke.previousPath;
 UI.updatePlacement();dirty=true;
}
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{e.preventDefault();closeCargoPreview();if(villageRunning&&!modalOpen())zoomAt(Math.exp(-e.deltaY*.0015),...gameViewport.point(e.clientX,e.clientY));},{passive:false});
canvas.addEventListener('pointerleave',clearBlueprintHover);
canvas.addEventListener('wheel',clearBlueprintHover,{passive:true});
canvas.addEventListener('pointerdown',e=>{
 clearBlueprintHover();
 if(!villageRunning||modalOpen()||pointers.size>=2)return;if(e.button!==0&&e.button!==1&&e.button!==2)return;
 const [x,y]=gameViewport.point(e.clientX,e.clientY);
 canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x,y});
 if(pointers.size===2){clearTimeout(holdTimer);restoreMineStroke(gesture);if(gesture?.startedPlacement)cancelPlacement();const[a,b]=[...pointers.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),x:(a.x+b.x)/2,y:(a.y+b.y)/2};gesture=dragging=null;pathCursor=null;dirty=true;return;}
 const g=grid(x,y);
 if(cargoPreview){
  closeCargoPreview();
  // Consume the dismissal even if the tap lands directly on the boat.
  gesture=dragging={id:e.pointerId,sx:x,sy:y,x,y,kind:'pan',dismissed:true};
  return;
 }
 if(!UI.blueprintPicking()&&!selection&&!editSession&&!spaceDown&&e.button===0&&shownResourceBoat?.keys.length&&harbourHit(x,y)==='resourceBoat'){
  const press=gesture=dragging={id:e.pointerId,sx:x,sy:y,x,y,kind:'pan'};
  holdTimer=setTimeout(()=>{
   if(gesture!==press||press.moved||pinch||modalOpen()||!shownResourceBoat?.keys.length)return;
   press.held=true;
   showCargoPreview();
  },400);
  return;
 }
 if(editSession?.pathTool&&!isQuickLayoutTool(editSession.pathTool)&&!spaceDown&&e.button===0){
  pathCursor=layoutCellAt(x,y);
  gesture=dragging={id:e.pointerId,kind:'path',lastPathCell:pathCursor,pathCells:new Set([pathCursor.join(',')])};
  return;
 }
 if(isQuickLayoutTool(editSession?.pathTool)&&!selection&&!spaceDown&&e.button===0){
  gesture=dragging={id:e.pointerId,kind:'quickLayout',sx:x,sy:y,x,y,targets:new Map()};
  extendQuickLayoutStroke(gesture,x,y);
  return;
 }
 const hit=!selection?hitObject(x,y):null;
 let kind='pan';
 if(!spaceDown&&e.button===0){
  if(moving&&!placement.fromStore){if(hitMovePreview(x,y))kind='place';}
  else if(selection){
   // Grab the ghost to move it; dragging anywhere else pans the island.
   const size=types[selection].size,grab=pending&&g.every((value,index)=>value>=pending[index]&&value<pending[index]+size);
   kind=placement.wall?'wall':placement.mine?'mine':grab?'place':'placement-pan';
  }
  else if(!UI.blueprintPicking()&&!isQuickLayoutTool(editSession?.pathTool)&&hit?.building&&(editSession||activeB?.id===hit.building.id))kind='building';
 }
 gesture={id:e.pointerId,sx:x,sy:y,x,y,gridStart:g,moved:false,kind,building:hit?.building};
 dragging=gesture;
 if(gesture.kind==='wall'){placement.start=g.map(Math.floor);pending=placement.start;placement.path=[pending];UI.updatePlacement();}
 if(gesture.kind==='mine'){
  gesture.previousPending=pending;gesture.previousPath=placement.path;
  gesture.mineCells=new Map();gesture.lastMineCell=g.map(Math.floor);
  extendMineStroke(gesture,gesture.lastMineCell);
 }
 if(gesture.kind==='place'){gesture.origin=pending?[...pending]:null;}
 if(!UI.blueprintPicking()&&!selection&&!editSession?.pathTool&&hit?.building&&e.button===0){holdTimer=setTimeout(()=>{if(gesture&&!gesture.moved&&!pinch){const b=gesture.building;startPlacement(b.type,b);gesture.kind='place';gesture.startedPlacement=true;gesture.held=true;gesture.origin=[b.x,b.y];gesture.gridStart=grid(gesture.x,gesture.y);}},buildingHoldMs);}
});
canvas.addEventListener('pointermove',e=>{
 if(!villageRunning)return;
 const [x,y]=gameViewport.point(e.clientX,e.clientY);
 if(UI.blueprintPicking()&&e.pointerType==='mouse'&&!gesture&&!pinch&&!modalOpen()){
  const b=blueprintBuildingAt(x,y);const next=b?{id:b.id,blocked:!!blueprintUpgradeQuote(b).reason}:null;
  if(next?.id!==blueprintHover?.id||next?.blocked!==blueprintHover?.blocked){blueprintHover=next;dirty=true;}
 }else clearBlueprintHover();
 const p=pointers.get(e.pointerId);if(p){p.x=x;p.y=y;}
 if(pinch&&pointers.size===2){const[a,b]=[...pointers.values()],d=Math.hypot(a.x-b.x,a.y-b.y),mx=(a.x+b.x)/2,my=(a.y+b.y)/2;camera.x+=(mx-pinch.x)/scale;camera.y+=(my-pinch.y)/scale;if(pinch.d>0)zoomAt(d/pinch.d,mx,my);pinch={d,x:mx,y:my};return;}
 if(gesture?.kind==='quickLayout'&&gesture.id===e.pointerId){extendQuickLayoutStroke(gesture,x,y);return;}
 if(isQuickLayoutTool(editSession?.pathTool)){
  const target=quickTargetAt(x,y);
  pathCursor=target?[target.x,target.y]:null;dirty=true;
 }else if(editSession?.pathTool)pathCursor=layoutCellAt(x,y);
 if(!gesture||gesture.id!==e.pointerId){if(selection&&!pending){hover=grid(x,y).map(Math.floor);dirty=true;}return;}
 if(gesture.held&&gesture.kind==='pan')return;
 if(gesture.kind==='path'){extendPathStroke(pathCursor);return;}
 const startingPlacementPan=gesture.kind==='placement-pan'&&!gesture.moved;
 const dx=x-(startingPlacementPan?gesture.sx:gesture.x),dy=y-(startingPlacementPan?gesture.sy:gesture.y);
 if(Math.hypot(x-gesture.sx,y-gesture.sy)>buildingDragThreshold){gesture.moved=true;clearTimeout(holdTimer);}
 if(gesture.moved){
  if(gesture.kind==='building'){const b=gesture.building;startPlacement(b.type,b);gesture.kind='place';gesture.startedPlacement=true;gesture.origin=[b.x,b.y];}
  if(gesture.kind==='pan'||gesture.kind==='placement-pan'){camera.x+=dx/scale;camera.y+=dy/scale;clampCamera();canvas.classList.add('drag');}
  else if(gesture.kind==='wall'){pending=grid(x,y).map(Math.floor);placement.path=wallLine(placement.start,pending);UI.updatePlacement();dirty=true;}
  else if(gesture.kind==='mine')extendMineStroke(gesture,grid(x,y).map(Math.floor));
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
  if(g.kind==='path'&&!cancelled)extendPathStroke(layoutCellAt(x,y));
  if(!cancelled&&g.kind==='place'&&placement&&g.moved)setPendingFromPointer(x,y);
  if(!cancelled&&g.kind==='mine'&&placement?.mine)extendMineStroke(g,grid(x,y).map(Math.floor));
  if(!cancelled&&g.kind==='quickLayout')extendQuickLayoutStroke(g,x,y);
  gesture=dragging=null;canvas.classList.remove('drag');
  if(cancelled){restoreMineStroke(g);if(g.startedPlacement||placement?.swapId)cancelPlacement();if(g.kind==='quickLayout'){pathCursor=null;dirty=true;}return;}
  if(g.kind==='path')commitLayoutStroke(g.pathCells);
  else if(g.kind==='quickLayout'){pathCursor=null;applyQuickLayoutTargets([...g.targets.values()]);}
  else if(selection&&(g.kind==='place'||g.kind==='placement-pan'&&!g.moved)){
    if(g.held&&!g.moved)return;
    const tapped=!g.moved;
    if(tapped&&moving&&!placement.fromStore){clickAt(x,y);return;}
    if(tapped)pending=grid(x,y).map(Math.floor);
    if((placement.fromStore||moving||sandboxResources&&!placement.mine)&&commitPlacement(false,{announceFailure:false}))return;
    if(tapped)GameAudio.play('click');
    UI.updatePlacement();
  }
  else if(g.kind==='mine'){
    if(!g.moved)GameAudio.play('click');
  }
  else if(g.kind==='wall'){
    if(sandboxResources||placement.storedWall){
      pending=grid(x,y).map(Math.floor);placement.path=wallLine(placement.start,pending);
      if(commitPlacement(false,{announceFailure:false}))return;
    }
    if(!g.moved)GameAudio.play('click');
    UI.updatePlacement();
  }
  else if(g.kind!=='placement-pan'&&!g.moved&&!g.held&&!g.dismissed&&!editSession?.pathTool){
    clickAt(x,y);
  }
 }
}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',endPointer);canvas.addEventListener('lostpointercapture',endPointer);
function releaseWorldPointer(){
 closeCargoPreview();
 restoreMineStroke(gesture);
 if(gesture?.kind==='quickLayout'){pathCursor=null;dirty=true;}
 clearTimeout(holdTimer);if(gesture?.startedPlacement)cancelPlacement();
 pointers.clear();pinch=gesture=dragging=null;spaceDown=false;canvas.classList.remove('drag');
}
window.addEventListener('blur',releaseWorldPointer);
const tileArrows={ArrowLeft:[0,1],ArrowRight:[0,-1],ArrowUp:[-1,0],ArrowDown:[1,0]};
canvas.addEventListener('focus',()=>{
 if(editSession?.pathTool)pathCursor??=pathCell(...grid(width/2,height/2));
});
window.addEventListener('keydown',e=>{
 if(!villageRunning||villageLoading||e.defaultPrevented||typeof ArchipelagoView!=='undefined'&&ArchipelagoView.opened()||
     typeof BattleView!=='undefined'&&BattleView.opened())return;
 if(cargoPreview&&(e.key==='Escape'||e.key in tileArrows)){
  closeCargoPreview();
  if(e.key==='Escape'){e.preventDefault();return;}
 }
 if(e.key==='Escape'){e.preventDefault();if(UI.isModalOpen?.()){UI.closeModal();return;}if(UI.isCatalogOpen?.()){UI.closeCatalog();return;}if(UI.endBlueprintPicker())return;if(selection){cancelPlacement();return;}if(editSession?.pathTool){setLayoutTool('');return;}if(activeB||activeNode||collectedProducer||UI.selectedLandingCraft?.()){clearSelection();return;}if(editSession){cancelEdit();return;}}
 const tag=e.target?.tagName;if(['INPUT','TEXTAREA','SELECT','BUTTON','A'].includes(tag)||e.target?.isContentEditable||e.target?.closest?.('button,a,[role="button"]'))return;
 if(modalOpen())return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&editSession){e.preventDefault();e.shiftKey?redoLayout():undoLayout();return;}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'&&editSession){e.preventDefault();redoLayout();return;}
 if(e.key===' '){spaceDown=true;e.preventDefault();}
 if(selection&&(moving||placement.storedWall)&&e.target===canvas&&Object.hasOwn(tileArrows,e.key)){
  e.preventDefault();
  delete placement.swapId;
  const size=types[selection].size,[dx,dy]=tileArrows[e.key];
  const origin=pending??grid(width/2,height/2).map(Math.floor);
  pending=[origin[0]+dx,origin[1]+dy].map(value=>Math.max(0,Math.min(N-size,value)));
  if(placement.storedWall)placement.path=[pending];
  const [x,y]=iso(pending[0]+size/2,pending[1]+size/2);
  if(!worldPointVisible(x,y,-40)){camera.x=-x;camera.y=-y;clampCamera();}
  dirty=true;
  return;
 }
 if(editSession?.pathTool&&e.target===canvas&&(e.key==='Enter'||Object.hasOwn(tileArrows,e.key))){
  e.preventDefault();
  pathCursor??=pathCell(...grid(width/2,height/2));
  if(e.key==='Enter')commitLayoutStroke([pathCursor.join(',')]);
  else{
   const [dx,dy]=tileArrows[e.key];
   pathCursor=pathCell(pathCursor[0]+dx,pathCursor[1]+dy);
   const [x,y]=iso(pathCursor[0]+.5,pathCursor[1]+.5);
   if(!worldPointVisible(x,y,-40)){camera.x=-x;camera.y=-y;clampCamera();}
  }
  return;
 }
 if(e.key==='Enter'&&selection){e.preventDefault();requestPlacement();}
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
const storageFullFill='#ff9186',storageFullRim='#8e3435';
function drawResourceBubble(x,y,type,full=false){
 c.save();c.translate(x,y);c.scale(1/Math.sqrt(scale),1/Math.sqrt(scale));
 c.beginPath();c.moveTo(-5,11);c.quadraticCurveTo(-15,11,-15,2);c.lineTo(-15,-5);
 c.quadraticCurveTo(-15,-14,-6,-14);c.lineTo(6,-14);c.quadraticCurveTo(15,-14,15,-5);
 c.lineTo(15,2);c.quadraticCurveTo(15,11,5,11);c.lineTo(0,17);c.closePath();
 c.fillStyle=full?storageFullFill:'#fff1b8';c.fill();c.strokeStyle=full?storageFullRim:'#694215';c.lineWidth=2;c.lineJoin='round';c.stroke();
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
// Collection feedback is gameplay UI; Low only disables ambient scenery.
function resourceMotionEnabled(){return !reducedMotion.matches;}
function queueResourceFlight(type,amount,origin,{delay=0,outgoing=false,viewport=false,count=Math.min(amount,qualityMode==='low'?1:amount<30?2:3)}={}){
 if(amount<=0||!resourceMotionEnabled()||resourceFlights.length>=(outgoing?40:32))return;
 const hud=UI.resourceTarget?.(type);
 if(!hud)return;
 const [x,y]=viewport?origin:[width/2+(origin[0]+camera.x)*scale,height/2+(origin[1]+camera.y)*scale];
 const distance=Math.hypot(x-hud[0],y-hud[1]);
 const duration=viewport?Math.min(1000,Math.max(580,520+distance*.55)):
   outgoing?Math.min(740,Math.max(460,380+distance*.42)):Math.min(1550,Math.max(1100,930+distance*.62));
 const flight={type,amount,origin,duration,count,outgoing,viewport,gap:viewport?75:outgoing?70:125,started:performance.now()+delay,pulsed:false};
 resourceFlights.push(flight);
 return flight;
}
function queueRewardFlights(reward,origin,startDelay=0){
 if(!origin||!rewardContext||!resourceMotionEnabled())return 0;
 let delay=startDelay,endsAt=0;
 for(const [type,amount] of Object.entries(reward)){
   const point=typeof origin==='function'?origin(type):origin;
   if(!point)continue;
   const flight=queueResourceFlight(type,amount,point,{delay,viewport:true});
   if(!flight)continue;
   endsAt=Math.max(endsAt,flight.started+flight.duration+(flight.count-1)*flight.gap);
   delay+=95;
 }
 return endsAt;
}
function queueUpgradeSpending(b,cost){
 if(sandboxResources||!ambientMotion||!resourceMotionEnabled()||!UI.resourceTarget)return;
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
function drawResourceEffects(now,viewportOnly=false){
 const hadFlights=viewportOnly?resourceFlights.some(f=>f.viewport):resourceFlights.length>0;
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
   const f=resourceFlights[i];
   if(viewportOnly&&!f.viewport)continue;
   const elapsed=now-f.started,hud=UI.resourceTarget(f.type);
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
   if(elapsed>=end||!ambientMotion||!resourceMotionEnabled()){clearingEffects.splice(i,1);continue;}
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
function buildingSelectionMark(b){
 const {size}=types[b.type],[x,y]=iso(b.x+size/2,b.y+size/2);
 const active=!b.buildEndsAt||!!b.upgradeTo||b.buildEndsAt<=Date.now();
 const mine=active&&mineRules[b.type],weapon=active&&defenseStatsFor(b.type,b.l);
 return {id:b.id,x,y,size,range:mine?.splash??weapon?.range,minimum:weapon?.minimum,trigger:mine?.trigger};
}
function selectedFootprint(){
 if(selection||UI.isModalOpen?.()||UI.isCatalogOpen?.())return null;
 if(UI.blueprintPicking()){
  const b=blueprintHover&&getBuilding(blueprintHover.id);
  return b&&!b.stored?{...buildingSelectionMark(b),range:0,minimum:0,trigger:0,blueprint:blueprintHover.blocked?'blocked':'ready'}:null;
 }
 if(activeB&&!activeB.stored)return buildingSelectionMark(activeB);
 const activeBerth=UI.selectedLandingCraft?.();
 if(activeBerth==='gunboat'){
   const [length,beam]=harbourBoatDimensions[currentGunboatTier()-1].map(size=>size*buildingVisualScale);
   const [x,y]=iso(harbourShipBerth.x+length*.5,harbourShipBerth.y);
   return {id:'gunboat',x,y,size:length,depth:beam};
 }
 const berth=activeBerth&&harbourBerths.find(slot=>slot.id===activeBerth);
 if(berth){
   const [length,beam]=landingCraftScale(landingCraftLevel(landingCraftAt(berth.id))).map(size=>size*buildingVisualScale);
   const size=landingCraftHullLength*length;
   const [x,y]=iso(berth.x+size/2,berth.y);
   return {id:'craft-'+berth.id,x,y,size,depth:1.18*beam};
 }
 if(!activeNode||!obstacleById(activeNode.id))return null;
 const {id,type}=activeNode,[x,y]=iso(activeNode.x+.5,activeNode.y+.5);
 return {id,x,y,size:type==='shrub'?.62:type==='rock'?.79:1};
}
function drawSelectionGround(ctx,mark,progress=1){
 const {x,y,size,depth=size,range,minimum,trigger,blueprint}=mark;
 ctx.save();ctx.translate(x,y);
 ArchipelagoArt.drawDefenseRange(ctx,0,0,scale,range,minimum,trigger);
 const w=(size+depth)*TW/4,h=(size+depth)*TH/4;
 const skewX=(size-depth)*TW/4,skewY=(size-depth)*TH/4;
 poly(ctx,[[-skewX,-h],[w,skewY],[skewX,h],[-w,-skewY]],blueprint==='blocked'?'#ff997855':blueprint?'#79fff477':'#dbffc542');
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
 ctx.lineWidth=6/scale;ctx.strokeStyle=blueprint==='blocked'?'#592c2b':'#1b5554';ctx.stroke();
 ctx.lineWidth=3.5/scale;ctx.strokeStyle=blueprint==='blocked'?'#ffa489':blueprint?'#c7fff5':'#9bffe4';ctx.stroke();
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
 if(!tool)return;
 const sweeping=gesture?.kind==='quickLayout';
 if(!sweeping&&!pathCursor)return;
 const cells=sweeping?[...gesture.targets.values()].flatMap(target=>{
  const size=tool==='quickStore'?types[target.type].size:1;
  return Array.from({length:size*size},(_,i)=>[target.x+i%size,target.y+Math.floor(i/size)]);
 }):gesture?.kind==='path'?[...gesture.pathCells].map(key=>key.split(',').map(Number)):[pathCursor];
 ctx.save();
 ctx.lineWidth=2/scale;
 for(const [x,y] of cells){
  const target=tool==='quickSell'?nodeAt(x,y):null;
  const valid=tool==='quickSell'?!!target&&obstacleInfo(target,true).allowed:
    isQuickLayoutTool(tool)?!quickDispositionReason(at(x,y)):canEditPath(x,y,tool);
  if(!valid&&gesture?.kind==='path')continue;
  const [px,py]=iso(x,y);
  diamond(ctx,px,py,valid?(tool==='draw'?'#f6d28ecf':tool==='quickStore'?'#5ab2ef9d':'#da7255a6'):'#78929b54');
  ctx.strokeStyle=valid?(tool==='draw'?'#fff5cc':tool==='quickStore'?'#d6f0ff':'#ffe0ce'):'#ffe3d9';
  ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(px+TW/2,py+TH/2);
  ctx.lineTo(px,py+TH);ctx.lineTo(px-TW/2,py+TH/2);ctx.closePath();ctx.stroke();
 }
 ctx.restore();
}
function previewCells(){return pending?placementCells():hover?[hover]:[];}
function drawPlacementFootprint(ctx,cells,valid){
 for(const [x,y] of cells){
   const ok=valid??canPlace(selection,x,y,moving);
   footprint(selection,x,y,ok?'#59d94d91':'#e74b3e9c',ok?'#2f9e34':'#c72830',ctx);
 }
}
function movingBuildingObject(){
 const [x,y]=pending,type=moving.type;
 return {x,y,type,l:moving.l,building:moving,alpha:1,z:x+y+types[type].size,
   options:{mask:types[type].wall?wallMask({x,y}):undefined,rotation:placement.rotation}};
}
function movingBuildingActor(now,wallNow=Date.now()){
 if(!moving||!pending)return null;
 const o=movingBuildingObject(),{x,y,type}=o;
 const swapping=!!pendingSwap();
 const valid=swapping||canPlace(type,x,y,moving);
 const b=objectBounds(o);
 // Keep an obstructed preview visible above the building or tree blocking it.
 return {z:valid&&!swapping?o.z:Infinity,bounds:[b.left-2,b.top-2,b.right+2,b.bottom+2],paint(){
   if(valid&&buildingPlotKind(type,o.l)==='plate')drawBuildingGround(o,c);
   if(swapping)footprint(type,x,y,'#49d9e2a3','#137c91',c);
   else drawPlacementFootprint(c,[[x,y]],valid);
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
  const cells=previewCells(),quote=placementInfo(),valid=quote.valid||!!quote.supplies?.allowed;
  drawPlacementFootprint(c,cells,pending?valid:undefined);
  const level=placement.storedWall?.level??placement.statueLevel??barracksDefenseLevel(selection);
  const sorted=cells.map(([x,y])=>({x,y,type:selection,l:level,alpha:valid?.79:.52,options:{mask:types[selection].wall?wallMask({x,y},cells):undefined,rotation:placement.rotation}})).sort((a,b)=>a.x+a.y-b.x-b.y);
  for(const o of sorted)drawObjectModel(o,c,now);
 }
 const swap=pendingSwap();
 if(swap){
  footprint(moving.type,moving.x,moving.y,'#49d9e273','#137c91',c);
  const [x,y]=iso(swap.x+1,swap.y+1);
  c.save();
  const text='Swap with '+types[swap.type].name,h=Math.max(13,14/scale);
  c.font='bold '+h+'px sans-serif';c.textAlign='center';c.textBaseline='middle';
  const labelY=y-58-h*.5,box=c.measureText(text).width+h;
  roundBox(c,x-box/2,labelY-h*.76,box,h*1.52,h*.42,'#163f4e','#a6f5f6');
  c.fillStyle='#fff';c.fillText(text,x,labelY);c.restore();
 }
 drawVillageBuildingMarkers(list,nowTime);
}
function drawVillageBuildingMarkers(list,nowTime,readOnly=false){
 const wallGroups=new Set();
 let caps;
 for(const o of list){
  const b=o.building;
  if(!b||b.stored||(!readOnly&&b.id===moving?.id))continue;
  if(b.buildEndsAt){
   if(!b.wallBuildGroup||!wallGroups.has(b.wallBuildGroup))drawConstructionProgress(o,nowTime);
   if(b.wallBuildGroup)wallGroups.add(b.wallBuildGroup);
   continue;
  }
  if(readOnly||!showsResourceBubble(b,nowTime))continue;
  const key=types[b.type].yield;
  const full=!!key&&state.res[key]>=(caps??=resourceCaps())[key];
  drawResourceBubble(...bubblePosition(b),key||'marketplace',full);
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
 if(title)title.textContent=(!retry&&typeof GameUpdates!=='undefined'&&GameUpdates.loadingTitle)||message;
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
 if(typeof GameUpdates!=='undefined')GameUpdates.finishLoading();
 if(typeof resumeRendering==='function')resumeRendering();
 UI.offerArrivalRewards?.();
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
// A spectator uses the battle renderer without booting a cloud session or a village.
if(globalThis.CloudVillage){
 CloudVillage.boot();
 GameUpdates.start();
}else startVillage();
let simulationTicks=0;
function refreshVillage(){
 if(!villageRunning||villageLoading||document.hidden)return;
 UI.offerDefenceEventNotice?.();
 const changed=advanceSimulation();
 refreshCargoPreview();
 UI.updateHUD();UI.refreshSelection();
 if(selection)UI.updatePlacement();
 if(changed||++simulationTicks%10===0)save(false);
}
setInterval(refreshVillage,1000);
