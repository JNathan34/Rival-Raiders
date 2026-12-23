const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {loadGame}=require('./local_game_harness.cjs');
const html=path.join(__dirname,'../dist/frontier-gameplay-v11.html');
const starter=require('./fixtures/v11-starter-village.json');
function village(){
  const game=loadGame(html,{width:900,height:500,dpr:1,saved:{'frontier-strategy-v11':JSON.stringify(starter)}});
  game.warm(320);
  return game;
}
function input(game,selector){
  const node=game.document.querySelector(selector);
  assert(node,selector);
  return node;
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('Quick Sell clears terrain once, saves, and ignores a pan or cancelled drag',()=>{
  const g=village(),run=g.run;
  run("A.enterEdit();state.res.gold=4000;state.res.wood=0;state.res.stone=0;");
  let saved;
  g.context.CloudVillage.notify=immediate=>{if(immediate)saved=run('JSON.stringify(state)');};
  const button=input(g,'[data-ui-arg="quickClear"]');
  button.click();
  assert.equal(button.getAttribute('aria-pressed'),'true');
  assert.match(input(g,'#editHelp').textContent,/Release to clear for gold.*Cannot undo/);
  assert.equal(run('editInfo().pathTool'),'quickSell');
  function target(type){
    return run(`(()=>{for(const o of sceneObjects()){
      if(!o.node||o.node.type!==${JSON.stringify(type)}||!obstacleById(o.node.id))continue;
      const b=o._bounds;camera.x=-(b.left+b.right)/2;camera.y=-(b.top+b.bottom)/2;
      for(const fx of [.4,.5,.6])for(const fy of [.35,.45,.55]){
        const x=width/2+(b.left+(b.right-b.left)*fx+camera.x)*scale,y=height/2+(b.top+(b.bottom-b.top)*fy+camera.y)*scale;
        if(quickClearNodeAt(x,y)?.id===o.node.id)return {id:o.node.id,x,y,cost:obstacleInfo(o.node,true).cost.gold};
      }
    }return null})()`);
  }
  function tap({x,y}){g.pointer('pointerdown',x,y,1,{pointerType:'touch'});g.pointer('pointerup',x,y,1,{pointerType:'touch'});}
  const first=target('pine');assert(first);
  const initial=run('state.res.gold');
  run(`window.dispatchEvent({type:'keydown',key:' ',target:canvas})`);
  g.pointer('pointerdown',first.x,first.y,1,{pointerType:'mouse'});
  g.pointer('pointermove',first.x+75,first.y+42,1,{pointerType:'touch'});
  g.pointer('pointerup',first.x+75,first.y+42,1,{pointerType:'mouse'});
  run(`window.dispatchEvent({type:'keyup',key:' ',target:canvas})`);
  assert.equal(run('state.res.gold'),initial);
  const tree=target('pine');
  g.pointer('pointerdown',tree.x,tree.y,1,{pointerType:'touch'});
  g.pointer('pointermove',tree.x+50,tree.y+20,1,{pointerType:'touch'});
  g.pointer('pointercancel',tree.x+50,tree.y+20,1,{pointerType:'touch'});
  assert.equal(run('state.res.gold'),initial);
  assert(!run(`clearedLookup.has('${tree.id}')`));
  tap(tree);
  assert.equal(run('state.res.gold'),initial-tree.cost);
  assert(run(`clearedLookup.has('${tree.id}')&&state.res.wood>0`));
  const afterTree=run('state.res.gold');
  run(`clearObstacle('${tree.id}',true)`);
  assert.equal(run('state.res.gold'),afterTree);
  const rock=target('rock');tap(rock);
  assert.equal(run('state.res.gold'),afterTree-650);
  assert(run(`clearedLookup.has('${rock.id}')&&state.res.stone===0`));
  assert(JSON.parse(saved).cleared.includes(rock.id));
  assert.equal(run('editInfo().canUndo'),false);
  const broke=target('tree');
  run('state.res.gold=0');tap(broke);
  assert(!run(`clearedLookup.has('${broke.id}')`));
  button.click();assert.equal(button.getAttribute('aria-pressed'),'false');
  run("state.res.gold=5000;state.level=state.buildings.find(b=>b.type==='hq').l=6");
  const preserved=target('rock');tap(preserved);
  assert(!run(`clearedLookup.has('${preserved.id}')`));
  button.click();tap(preserved);
  assert(run(`clearedLookup.has('${preserved.id}')&&state.res.stone>0`));
  run('A.cancelEdit()');
  run('A.enterEdit()');assert.equal(button.getAttribute('aria-pressed'),'false');
});

test('Quick Sell highlights a terrain sweep before charging and clearing on release',()=>{
  const g=village(),run=g.run;
  run("A.enterEdit();state.res.gold=10000;");
  input(g,'[data-ui-arg="quickClear"]').click();
  const points=run(`(()=>{
    const start=nodes.find(n=>n.type==='pine'&&obstacleById(n.id));
    const [cx,cy]=iso(start.x+.5,start.y+.5);camera.x=-cx;camera.y=-cy;
    const hits=new Map();
    for(let y=85;y<height-95;y+=8)for(let x=120;x<width-110;x+=8){
      const node=quickClearNodeAt(x,y);
      if(node&&!hits.has(node.id))hits.set(node.id,{x,y,id:node.id});
    }
    let closest=null,dist=Infinity;
    for(const a of hits.values())for(const b of hits.values()){
      if(a===b)continue;
      const n=Math.hypot(a.x-b.x,a.y-b.y);
      if(n>buildingDragThreshold+2&&n<dist){dist=n;closest=[a,b];}
    }
    return closest;
  })()`);
  assert(points,'two natural obstacles must be visible for a swipe');
  const [a,b]=points,initial=run('state.res.gold');
  g.pointer('pointerdown',a.x,a.y,1,{pointerType:'touch'});
  g.pointer('pointermove',b.x,b.y,1,{pointerType:'touch'});
  const quantities=run(`[...gesture.targets.values()].map(n=>[n.id,obstacleInfo(n,true).cost.gold])`);
  assert(quantities.some(([id])=>id===a.id)&&quantities.some(([id])=>id===b.id));
  for(const [id] of quantities)assert(!run(`clearedLookup.has('${id}')`));
  assert.equal(run('state.res.gold'),initial);
  g.pointer('pointerup',b.x,b.y,1,{pointerType:'touch'});
  for(const [id] of quantities)assert(run(`clearedLookup.has('${id}')`));
  assert.equal(run('state.res.gold'),initial-quantities.reduce((sum,[,cost])=>sum+cost,0));
});

function mockOnline(g){
  const cloud=g.context.CloudVillage;
  g.context.crypto={randomUUID:()=> 'test-gift-request'};
  Object.defineProperties(cloud,{verified:{value:true},link:{value:{island:'survival',player:{id:'me'}}}});
  return cloud;
}
test('owner gift credits immediately and does not need a button or an open popup',async()=>{
  const g=village(),cloud=mockOnline(g);
  let calls=0,finish;
  cloud.api=async path=>{assert.equal(path,'owner-gift');return {available:true};};
  cloud.claimOwnerGift=()=>{calls++;return new Promise(resolve=>{finish=resolve;});};
  g.run('UI.closeModal();UI.offerArrivalRewards()');
  await tick();
  assert.equal(calls,1);
  assert(!g.document.querySelector('[data-ui-action="claimOwnerGift"]'));
  g.run('UI.closeModal()');
  finish({item:'blueprint'});await tick();
  assert.equal(calls,1);
  assert(!g.run('UI.isModalOpen()') || input(g,'#paneltitle').textContent!=='A gift from the owner');
});

test('one Open gift click claims once, shows the actual reward, and survives immediate dismissal',async()=>{
  const g=village(),cloud=mockOnline(g);
  let calls=0,finish;
  cloud.api=async path=>{
    if(path==='friends')return {friends:[]};
    if(path==='friends/gifts')return {gifts:[{id:'test',name:'Captain',sentAt:Date.now()}]};
    if(path==='friends/notifications')return {gifts:0};
    throw new Error(path);
  };
  cloud.claimFriendGift=(id,requestId,expected,origin,present)=>{
    assert.equal(id,'test');assert.equal(requestId,'test-gift-request');assert.equal(expected,undefined);
    calls++;
    return new Promise(resolve=>{finish=()=>{present({gold:348,wood:207});resolve({endsAt:0});};});
  };
  async function open(){
    g.run('FriendNetworkUI.open()');await tick();
    input(g,'[data-friend-action="gifts"]').click();await tick();
    input(g,'[data-friend-action="open-test"]').click();
  }
  await open();
  assert.equal(calls,1);
  finish();await tick();
  assert.equal(input(g,'[data-gift-resource="gold"] strong').textContent,'348');
  assert(!g.document.querySelector('[data-friend-action="claim-gift"]'));
  g.run('UI.closeModal()');
  await open();
  g.run('UI.closeModal()');
  finish();await tick();
  assert.equal(calls,2);
  assert(!g.run('UI.isModalOpen()'));
});

test('Quick Clear offers only terrain selling and stores multiple buildings on drag release',()=>{
  const g=village(),run=g.run;
  const tiles=run(`(()=>{
    A.enterEdit();state.res.wood=1000;state.res.gold=1000;
    for(let y=30;y<54;y++)for(let x=17;x<45;x++){
      const cells=[[x,y],[x+1,y]];
      if(!cells.every(([x,y])=>canPlace('tower',x,y)))continue;
      for(let i=0;i<cells.length;i++){
        const [x,y]=cells[i],tower={id:'b90'+(i+1),type:'tower',x,y,l:i+2,r:0,storedYield:0};
        state.buildings.push(tower);editSession.draft.push({...tower});
      }
      editSession.originalKey=layoutKey(layoutSnapshot());markWorld();
      const [px,py]=iso(x+1,y+.5);camera.x=-px;camera.y=-py;
      return cells.map(([x,y])=>{const [u,v]=iso(x+.5,y+.5);return [width/2+(u+camera.x)*scale,height/2+(v+camera.y)*scale];});
    }
    return null;
  })()`);
  assert(tiles);
  input(g,'[data-ui-arg="quickClear"]').click();
  assert(!g.document.querySelector('#layoutTools [data-ui-arg="eraseWalls"]'));
  assert.deepEqual(g.document.querySelectorAll('#layoutPickerOptions button').map(n=>n.dataset.pickerKey),['quickSell','quickStore']);
  for(const p of tiles){g.pointer('pointerdown',...p);g.pointer('pointerup',...p);}
  assert(run("['b901','b902'].every(id=>getBuilding(id,true)&&!getBuilding(id,true).stored)"));
  input(g,'[data-picker-key="quickStore"]').click();
  assert.match(input(g,'#editHelp').textContent,/drag over finished buildings, then release/);
  const initial=run('JSON.stringify(state.res)');
  g.pointer('pointerdown',...tiles[0]);g.pointer('pointermove',...tiles[1]);
  assert(run("['b901','b902'].every(id=>!getBuilding(id,true).stored)"));
  g.pointer('pointerup',...tiles[1]);
  assert(run("getBuilding('b901',true).stored && getBuilding('b901',true).l===2"));
  assert(run("getBuilding('b902',true).stored && getBuilding('b902',true).l===3"));
  assert(run("state.buildings.some(b=>b.type==='hq'&&!b.stored)"));
  assert.equal(run('JSON.stringify(state.res)'),initial);
  run('A.undo()');
  assert(run("['b901','b902'].every(id=>!getBuilding(id,true).stored)"));
  input(g,'[data-picker-key="quickSell"]').click();
  assert.equal(run('editInfo().pathTool'),'quickSell');
  assert(!run('UI.isModalOpen()'));
});
