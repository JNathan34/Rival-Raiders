#!/usr/bin/env node
/* Actual v11 canvas renderer, hit masks, transforms and pointer handlers.
 * UI is a recording adapter. Native Canvas + DOM-lite does not replace a real
 * touch/browser test; assertions exercise the shipped gesture algorithms. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {loadGame}=require('./local_game_harness.cjs');const root=path.resolve(__dirname,'..'),src=path.join(root,'src');
const files=['game-core.js','building-models.js','nature-models.js','coastal-models.js','wildlife-models.js','harbour-models.js','tank-model.js','raider-models.js','construction-models.js','model-renderer.js','environment.js','water-details.js','wildlife.js','construction.js','harbour.js','villager-troop-parts.js','villager-models.js','villagers.js','render-loop.js','ui-icons.js','game-actions.js','daily-quests.js','game-audio.js','activity-log-rules.js','archipelago.js','headquarters-progression.mjs','player-progression.mjs','raider-roster.mjs','mine-rules.mjs','defense-stats.mjs','island-terrain.mjs'];
const sourceTexts=Object.fromEntries(files.map(name=>[name,fs.readFileSync(path.join(src,name),'utf8')]));const read=name=>sourceTexts[name];
const adapter=`const __ui={last:null,modal:null,toasts:[]};const UI={blueprintPicking(){return false},endBlueprintPicker(){return false},init(){},costMarkup(){return ""},updateHUD(){},barracksUpgradeReady(){return false;},barracksUpgradeLabel(){return '';},updatePlacement(){},updateEditToolbar(){},closeCatalog(){},hideSelection(){__ui.last=null},selectBuilding(b){this.showBuilding(b)},selectObstacle(n){this.showObstacle(n)},showBuilding(b){__ui.last={kind:'building',id:b?.id}},showObstacle(n){__ui.last={kind:'obstacle',id:n?.id}},showArmy(){},selectLandingCraft(id){__ui.last={kind:'craft',id}},refreshSelection(){},toast(s){__ui.toasts.push(s)},closeModal(){__ui.modal=null},modal(title,html,buttons){__ui.modal={title,html,buttons}},isModalOpen(){return !!__ui.modal},isCatalogOpen(){return false}};`;
const engine=files.slice(1,files.indexOf('ui-icons.js')).map(read).join('\n'),script=read('game-core.js').replace('/*__ISLAND_TERRAIN__*/',read('island-terrain.mjs').replace(/^export /gm,'')).replace('/*__HEADQUARTERS_PROGRESSION__*/',read('headquarters-progression.mjs').replace(/^export /gm,'')).replace('/*__MINE_RULES__*/',read('mine-rules.mjs').replace(/^export /gm,'')).replace('/*__DEFENSE_STATS__*/',read('defense-stats.mjs').replace(/^export /gm,'')).replace('/*__PLAYER_PROGRESSION__*/',read('player-progression.mjs').replace(/^export /gm,'')).replace('/*__RAIDER_ROSTER__*/',read('raider-roster.mjs').replace(/^export /gm,'')).replace('/*__ELEMENTAL_STATUES__*/',fs.readFileSync(path.join(src,'elemental-statues.js'),'utf8')).replace('/*__AUDIO_ENGINE__*/',read('game-audio.js')).replace('/*__DAILY_QUESTS__*/',read('daily-quests.js')).replace('/*__ARCHIPELAGO__*/',read('activity-log-rules.js')+'\n'+read('archipelago.js')).replace('/*__VISUAL_ENGINE__*/',engine).replace('/*__UI_ENGINE__*/',read('ui-icons.js')+'\n'+adapter).replace('/*__ACTIONS__*/',read('game-actions.js'));
const packagedGame=fs.readFileSync(path.join(root,'dist/frontier-gameplay-v11.html'),'utf8');
const materialIconSheet=packagedGame.match(/<svg id="material-icon-sheet"[^>]*>[\s\S]*?<\/svg>/)?.[0]||'';
const fullscreen=fs.readFileSync(path.join(src,'fullscreen.js'),'utf8');
const html='<head><script>'+fullscreen+'</script></head><body>'+materialIconSheet+'<canvas id="water"></canvas><canvas id="landscape"></canvas><canvas id="world"></canvas><div id="loading"><i id="loadProgress"></i></div><output id="gameFps"></output><script>'+script+'</script></body>';
const saved={'frontier-strategy-v11':JSON.stringify(require('./fixtures/v11-starter-village.json'))};
const game=loadGame(path.join(src,'game-core.js'),{width:1280,height:800,dpr:1,now:1800000000000,html,saved}),{run,pointer}=game;
const json=s=>JSON.parse(run('JSON.stringify('+s+')')),results=[];
function test(name,fn){try{const detail=fn();results.push({name,ok:true,detail});console.log('PASS',name)}catch(e){results.push({name,ok:false,error:e.stack});console.error('FAIL',name,e.message)}}
function reset(){run("window.dispatchEvent({type:'blur'});state=deepCopy(__baseline);editSession=null;activeB=activeNode=null;cancelPlacement(false);syncLookups();markWorld();centerCamera();UI.closeModal();UI.hideSelection()")}
function point(id){const p=json(`(()=>{const b=getBuilding('${id}'),o={type:b.type,x:b.x,y:b.y,l:b.l,building:b},m=objectModelSprite(o,'full',4),[x,y]=iso(b.x,b.y);for(const v of [.35,.45,.55,.65,.25,.75])for(const u of [.5,.4,.6,.3,.7,.2,.8]){const sx=width/2+(x+m.x+m.w*u+camera.x)*scale,sy=height/2+(y+m.y+m.h*v+camera.y)*scale;if(sx<15||sy<15||sx>width-15||sy>height-15)continue;const hit=hitObject(sx,sy);if(hit?.building?.id===b.id&&!hitResourceBubble(sx,sy))return [sx,sy];}return null})()`);assert(p,'No exposed selectable pixel for '+id);return p}
function tilePoint(x,y){return Array.from(run(`(()=>{const[a,b]=iso(${x+.5},${y+.5});return [width/2+(a+camera.x)*scale,height/2+(b+camera.y)*scale]})()`))}
function blankPoint(){const p=json("(()=>{for(let sy=180;sy<700;sy+=40)for(let sx=160;sx<1100;sx+=40)if(!hitObject(sx,sy)&&!hitResourceBubble(sx,sy))return [sx,sy];return [60,200]})()");return p}
function freeTile(type='tower',ignore='null'){const p=json(`(()=>{for(let y=25;y<39;y++)for(let x=25;x<39;x++)if(canPlace('${type}',x,y,${ignore})&&(!${ignore}||x!==${ignore}.x||y!==${ignore}.y))return[x,y];return null})()`);assert(p);return p}
function tap(p,id=1){pointer('pointerdown',...p,id);pointer('pointerup',...p,id)}
function dragMovePreview(dest){
  const start=tilePoint(...json('pending')),end=tilePoint(...dest);
  pointer('pointerdown',...start);pointer('pointermove',...end);pointer('pointerup',...end);
}
function clean(){assert.equal(run('pointers.size'),0);assert.equal(run('gesture'),null);assert.equal(run('dragging'),null);assert.equal(run('pinch'),null);assert(!game.ids.get('world').classList.contains('drag'))}

test('actual visual engine warms at full island size',()=>{const warm=game.warm(320);assert(run('worldReady'));assert(game.ids.get('loading').hidden);assert(game.pendingFrames()>0);run('__baseline=deepCopy(state)');fs.writeFileSync(path.join(root,'tests/v11-input-world.png'),game.composite().toBuffer('image/png'));return warm});

test('both graphics settings render every 120 Hz frame and keep ocean effects aligned during a pan',()=>{
  const counts=json(`(()=>{
    const oldQuality=qualityMode,oldMotion=ambientMotion,oldCameraX=camera.x,oldTime=lastRenderTime,originalWater=drawWater;
    const results=[];
    try{
      ambientMotion=true;
      for(const quality of ['high','balanced']){
        qualityMode=quality;
        let waterFrames=0,sceneFrames=0;
        drawWater=()=>{waterFrames++};
        cancelAnimationFrame(renderRequest);
        const start=lastRenderTime+1000;
        for(let i=0;i<12;i++){
          const time=start+i*1000/120;
          draw(time);cancelAnimationFrame(renderRequest);
          if(lastRenderTime===time)sceneFrames++;
        }
        const beforePan=waterFrames;
        camera.x+=4;
        draw(start+11.5*1000/120);cancelAnimationFrame(renderRequest);
        results.push([sceneFrames,beforePan,waterFrames-beforePan]);
      }
    }finally{
      drawWater=originalWater;camera.x=oldCameraX;qualityMode=oldQuality;ambientMotion=oldMotion;
      lastRenderTime=oldTime;renderRequest=0;waterViewKey='';resumeRendering();
    }
    return results;
  })()`);
  assert.deepEqual(counts,[[12,3,1],[12,3,1]]);
});

test('only overlapping foreground models fade while placing, even on cached graphics',()=>{
  reset();
  const result=json(`(()=>{
    const previous=qualityMode,drawObject=drawObjectModel;
    const seen={};
    try{
      qualityMode='low';markWorld();
      const hq=state.buildings.find(b=>b.type==='hq');
      selection='cottage';placement={type:'cottage',rotation:0,path:[]};
      const list=visibleSceneObjects();
      let target=null;
      for(let x=hq.x-3;x<=hq.x;x++)for(let y=hq.y-3;y<=hq.y;y++){
        pending=[x,y];
        if(placementOccluders(list,Date.now()).has(hq.id))target=[x,y];
      }
      if(!target)return {missing:true};
      pending=target;
      const before=JSON.stringify(state),legal=canPlace(selection,...pending);
      drawObjectModel=(o,...args)=>{if(o.building?.id===hq.id)seen.blocked=o.alpha;return drawObject(o,...args);};
      paintVillageFrame(8000,null);
      const unaffected=Array.from(placementOccluders(list,Date.now())).every(id=>list.find(o=>o.building?.id===id).z>pending[0]+pending[1]+2);
      pending=[2,2];const far=placementOccluders(list,Date.now()).size;
      paintVillageFrame(8017,null);
      const cachedKey=screenLandscapeKey;
      cancelPlacement(false);paintVillageFrame(8034,null);
      return {faded:seen.blocked,unaffected,far,cached:!!cachedKey,unchanged:JSON.stringify(state)===before,
        invalidStill:legal===false,cleared:placementOccluders(list,Date.now()).size};
    }finally{drawObjectModel=drawObject;qualityMode=previous;cancelPlacement(false);markWorld();}
  })()`);
  assert.deepEqual(result,{faded:.32,unaffected:true,far:0,cached:true,unchanged:true,invalidStill:true,cleared:0});
});

test('tap selects the visible model without moving it or spending',()=>{reset();const id='b9',before=json('state'),p=point(id);tap(p);assert.equal(run('activeB.id'),id);assert.equal(run('__ui.last.kind'),'building');assert.deepEqual(json('state'),before);clean();return {building:id,screen:p}});

test('only the selected building pulses lighter and darker without rebuilding Low scenery',()=>{
  reset();tap(point('b9'));
  const report=json(`(()=>{
    const model=drawObjectModel,style=paintBuildingPulse,oldQuality=qualityMode,oldMotion=ambientMotion,reduced=reducedMotion.matches;
    let phase=null,trace=null;
    const result={};
    try{
      drawObjectModel=(o,...args)=>{
        if(phase!==null&&o.building)trace.push([o.building.id,phase]);
        return model(o,...args);
      };
      paintBuildingPulse=(brightness,paint)=>{phase=brightness;try{style(brightness,paint);}finally{phase=null;}};
      function frame(now){trace=[];paintVillageFrame(now,selectedFootprint());return trace;}
      for(const preset of ['high','low']){
        qualityMode=preset;ambientMotion=preset!=='low';markedId=null;markWorld();
        frame(10000);const start=sceneryTileBuilds;
        const up=frame(10362.5),down=frame(11087.5),end=sceneryTileBuilds;
        result[preset]={up,down,sceneryRebuilt:end!==start};
      }
      reducedMotion.matches=true;result.reduced=frame(12500);
      reducedMotion.matches=false;activeB=null;result.deselected=frame(12516);
      return result;
    }finally{drawObjectModel=model;paintBuildingPulse=style;qualityMode=oldQuality;ambientMotion=oldMotion;
      reducedMotion.matches=reduced;markWorld();}
  })()`);
  for(const mode of ['high','low']){
    const {up,down}=report[mode];
    assert.equal(up.length,1);assert.equal(down.length,1);
    assert.equal(up[0][0],'b9');assert.equal(down[0][0],'b9');
    assert(up[0][1]>1.10&&down[0][1]<.90);
  }
  assert.equal(report.low.sceneryRebuilt,false);
  assert.deepEqual(report.reduced,[]);assert.deepEqual(report.deselected,[]);
});

test('tapping a producer collects its resource and a second tap selects even after production refills',()=>{
  reset();run("getBuilding('b1').storedYield=60");
  const collected=run("(()=>{const b=getBuilding('b4');return b.storedYield=Math.ceil(producerCapacity(b.type,b.l)/10);})()");
  const target=point('b4'),wallet=json('state.res'),millStock=run("getBuilding('b6').storedYield");
  tap(target);
  assert.equal(run('activeB'),null);
  assert.equal(run('__ui.last'),null);
  assert.deepEqual(json('state.res'),{...wallet,gold:wallet.gold+collected+60});
  assert.deepEqual(json("[getBuilding('b1').storedYield,getBuilding('b4').storedYield,getBuilding('b6').storedYield]"),[0,0,millStock]);
  const refill=run("(()=>{const b=getBuilding('b4');return b.storedYield=Math.ceil(producerCapacity(b.type,b.l)/10);})()");
  tap(target);
  assert.deepEqual(json('__ui.last'),{kind:'building',id:'b4'});
  assert.equal(run("getBuilding('b4').storedYield"),refill);
  assert.equal(run('state.res.gold'),wallet.gold+collected+60);
  clean();
});

test('every producer draws its resource bubble at ten percent of its current capacity',()=>{
  reset();
  run("state.level=getBuilding('b3').l=10");
  const bubbles=json(`(()=>{
    const original=drawResourceBubble,results=[];
    try{
      for(const [type,info] of Object.entries(types)){
        if(!info.yield)continue;
        for(const l of [1,buildingLevelCap(type)]){
          const building={...getBuilding('b6'),type,l},limit=Math.ceil(producerCapacity(type,l)/10),drawn=[];
          const originalBalance=state.res[info.yield];
          state.res[info.yield]=resourceCaps()[info.yield]-1;
          drawResourceBubble=(_x,_y,resource,full)=>drawn.push([resource,full]);
          building.storedYield=limit-1;
          drawInteractionOverlay(performance.now(),[{building}]);
          const before=drawn.splice(0);
          building.storedYield=limit;
          drawInteractionOverlay(performance.now(),[{building}]);
          state.res[info.yield]++;
          drawInteractionOverlay(performance.now(),[{building}]);
          state.res[info.yield]=originalBalance;
          results.push({type,l,limit,before,drawn,expected:info.yield});
        }
      }
    }finally{drawResourceBubble=original;}
    return results;
  })()`);
  for(const {before,drawn,expected} of bubbles){
    assert.deepEqual(before,[]);
    assert.deepEqual(drawn,[[expected,false],[expected,true]]);
  }
  for(let i=0;i<bubbles.length;i+=2)assert(bubbles[i+1].limit>bubbles[i].limit);
});

test('hidden bubbles do not collect and full storage opens the producer menu immediately',()=>{
  reset();const target=point('b6');
  run("state.res.wood=resourceCaps().wood");
  const stock=run("getBuilding('b6').storedYield");
  tap(target);
  assert.deepEqual(json('__ui.last'),{kind:'building',id:'b6'});
  assert.equal(run("getBuilding('b6').storedYield"),stock);
  run("A.clearSelection();state.res.wood=0");
  const bubble=json("(()=>{const [x,y]=bubblePosition(getBuilding('b6'));return [width/2+(x+camera.x)*scale,height/2+(y+camera.y)*scale]})()");
  const threshold=run("Math.ceil(producerCapacity('lumber',getBuilding('b6').l)/10)");
  run(`getBuilding('b6').storedYield=${threshold-1}`);
  assert(!run(`hitResourceBubble(${bubble.join(',')})`));
  tap(target);
  assert.equal(run('activeB.id'),'b6');
  assert.equal(run('state.res.wood'),0);
  assert.equal(run("getBuilding('b6').storedYield"),threshold-1);
  run('A.clearSelection()');
  run(`getBuilding('b6').storedYield=${threshold}`);
  assert.equal(run(`hitResourceBubble(${bubble.join(',')}).id`),'b6');
  tap(bubble);
  assert.equal(run('activeB'),null);
  assert.equal(run('state.res.wood'),threshold);
  assert(!run(`hitResourceBubble(${bubble.join(',')})`));
  tap(target);
  assert.equal(run('activeB.id'),'b6');
  run(`A.clearSelection();getBuilding('b6').storedYield=${threshold}`);
  tap(target);
  assert.equal(run('activeB'),null);
  assert.equal(run('state.res.wood'),threshold*2);
  clean();
});

test('holding a roof selects Move but releasing keeps the original footprint',()=>{reset();const id='b3',b=json(`getBuilding('${id}')`),p=point(id),before=json('state');pointer('pointerdown',...p);game.tick(360);assert.equal(run('moving.id'),id);assert(run('gesture.held'));pointer('pointerup',...p);assert.deepEqual(json('pending'),[b.x,b.y]);const after=json('state');delete before.lastTick;delete after.lastTick;assert.deepEqual(after,before);run('A.cancelPlacement()');clean()});

test('tapping a moving building keeps the preview and tapping elsewhere cancels without saving',()=>{
  reset();const id='b9',before=json('state'),p=freeTile('tower');
  run(`A.move('${id}')`);
  const start=json('pending');
  tap(tilePoint(...start));
  assert.deepEqual(json('pending'),start);
  tap(tilePoint(...p));
  assert.equal(run('selection'),null);
  assert.equal(run('activeB'),null);
  assert.deepEqual(json('state'),before);
  clean();
});

test('a selected building previews during drag and commits on release',()=>{
  reset();const id='b9',start=json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),stock=json('state.res'),p=point(id),to=freeTile('tower',`getBuilding('${id}')`);
  const [sx,sy]=tilePoint(...start),[tx,ty]=tilePoint(...to),end=[p[0]+tx-sx,p[1]+ty-sy];
  tap(p);pointer('pointerdown',...p);pointer('pointermove',...end);assert.equal(run('moving.id'),id);
  assert.deepEqual(json('pending'),to);assert.deepEqual(json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),start);
  pointer('pointerup',...end);assert.equal(run('selection'),null);
  assert.deepEqual(json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),to);
  assert(!json('__ui.toasts').includes('Building moved'));
  assert.deepEqual(json('state.res'),stock);clean();
});

test('an invalid release keeps its red preview and can be dragged again to a valid tile',()=>{
  reset();run('A.enterEdit()');
  const id='b9',p=point(id),start=json(`[getBuilding('${id}').x,getBuilding('${id}').y]`);
  const blocked=json("[getBuilding('b3').x,getBuilding('b3').y]");
  const dest=freeTile('tower'),before=json('state');
  const [sx,sy]=tilePoint(...start),[bx,by]=tilePoint(...blocked),[dx,dy]=tilePoint(...dest);
  const blockedPoint=[p[0]+bx-sx,p[1]+by-sy];
  const destPoint=[p[0]+dx-sx,p[1]+dy-sy];
  pointer('pointerdown',...p);
  pointer('pointermove',...blockedPoint);
  assert(!run('placementInfo().valid'));
  pointer('pointerup',...blockedPoint);
  assert.equal(run('moving.id'),id);
  assert.deepEqual(json('pending'),blocked);
  assert.deepEqual(json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),start);
  assert.equal(run('editSession.undo.length'),0);
  assert.equal(run('editInfo().canApply'),false);
  clean();

  pointer('pointerdown',...blockedPoint,1);
  pointer('pointerdown',blockedPoint[0]+80,blockedPoint[1],2);
  pointer('pointerup',...blockedPoint,1);
  pointer('pointerup',blockedPoint[0]+80,blockedPoint[1],2);
  assert.deepEqual(json('pending'),blocked);
  clean();

  pointer('pointerdown',...blockedPoint);
  pointer('pointermove',...destPoint);
  assert.deepEqual(json('pending'),dest);
  assert(run('placementInfo().valid'));
  pointer('pointerup',...destPoint);
  assert.equal(run('selection'),null);
  assert.deepEqual(json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),dest);
  assert.deepEqual(json(`[getBuilding('${id}',true).x,getBuilding('${id}',true).y]`),dest);
  assert.deepEqual(json('state.res'),before.res);
  assert.equal(run('editSession.undo.length'),1);
  clean();
});

test('layout drag autosaves and supports undo',()=>{reset();run('A.enterEdit()');const id='b9',b=json(`getBuilding('${id}')`),p=point(id),dest=freeTile('tower',`getBuilding('${id}')`),delta=run(`(()=>{const a=iso(${b.x},${b.y}),b=iso(${dest[0]},${dest[1]});return [(b[0]-a[0])*scale,(b[1]-a[1])*scale]})()`),before=json('state');pointer('pointerdown',...p);pointer('pointermove',p[0]+delta[0],p[1]+delta[1]);pointer('pointerup',p[0]+delta[0],p[1]+delta[1]);assert.equal(run('selection'),null);assert.deepEqual(json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),dest);assert.deepEqual(json(`[getBuilding('${id}',true).x,getBuilding('${id}',true).y]`),dest);assert.deepEqual(json('state.res'),before.res);run('A.undo()');assert.deepEqual(json(`[getBuilding('${id}',true).x,getBuilding('${id}',true).y]`),[b.x,b.y]);clean();return {draftDestination:dest}});

test('a Quick Store drag stores finished walls, supports undo and restores without cost',()=>{
  reset();
  const cells=json(`(()=>{
    for(let y=27;y<39;y++)for(let x=26;x<36;x++){
      const cells=[[x,y],[x+1,y],[x+2,y]];
      if(cells.every(([a,b])=>canPlace('wall',a,b)))return cells;
    }
  })()`);
  run(`for(const [x,y] of ${JSON.stringify(cells)})state.buildings.push({id:'b'+state.nextId++,type:'wall',x,y,l:1,r:0,storedYield:0});markWorld();A.enterEdit();A.editPaths('quickStore')`);
  const start=tilePoint(...cells[0]),end=tilePoint(...cells.at(-1));
  const wallCount=()=>run("state.buildings.filter(b=>b.type==='wall'&&!b.stored).length"),before=wallCount();
  pointer('pointerdown',...start);pointer('pointermove',...end);pointer('pointercancel',...end);
  assert.equal(wallCount(),before);
  assert.equal(run("state.buildings.filter(b=>b.type==='wall'&&b.stored).length"),0);
  pointer('pointerdown',...start);pointer('pointermove',...end);pointer('pointerup',...end);
  assert.equal(wallCount(),before-3);
  assert.equal(run("state.buildings.filter(b=>b.type==='wall'&&b.stored).length"),3);
  assert.equal(run('editInfo().unplaced'),0);
  assert.equal(run('editSession.dirty'),false);
  assert.equal(run('editSession.undo.length'),1);
  run('A.undo()');
  assert.equal(wallCount(),before);
  assert.equal(run("state.buildings.filter(b=>b.type==='wall'&&b.stored).length"),0);
  run('A.redo()');
  assert.equal(wallCount(),before-3);
  const stashed=json("state.buildings.find(b=>b.type==='wall'&&b.stored)");
  const wallet=json('state.res');
  assert(run("validateVillage(deepCopy(state)).buildings.some(b=>b.id==='"+stashed.id+"'&&b.stored)"));
  run(`A.restore('${stashed.id}');pending=[${stashed.x},${stashed.y}];A.confirm()`);
  assert.equal(wallCount(),before-2);
  assert.deepEqual(json('state.res'),wallet);
  assert.equal(run(`getBuilding('${stashed.id}',true).l`),stashed.l);
  clean();reset();
});

test('a fast path drag previews and fills a continuous run of grid tiles',()=>{
  reset();run("A.enterEdit();A.editPaths('draw')");
  const cells=json(`(()=>{
    for(let y=40;y<54;y++)for(let x=17;x<35;x++){
      const cells=pathLine([x,y],[x+3,y+2]);
      if(cells.every(([a,b])=>canEditPath(a,b,'draw')))return cells;
    }
  })()`);
  assert.equal(cells.length,6);
  assert(cells.slice(1).every(([x,y],i)=>Math.abs(x-cells[i][0])+Math.abs(y-cells[i][1])===1));
  const visibleCells=()=>json(`[${cells.map(([x,y])=>`isPath(${x},${y})`)}]`);
  const start=tilePoint(...cells[0]),end=tilePoint(...cells.at(-1));
  pointer('pointerdown',...start);
  pointer('pointermove',...end);
  assert.deepEqual(json('[...gesture.pathCells]'),cells.map(cell=>cell.join(',')));
  assert(visibleCells().every(value=>!value));
  pointer('pointercancel',...end);
  assert(visibleCells().every(value=>!value));
  pointer('pointerdown',...start);
  pointer('pointermove',...end);
  pointer('pointerup',...end);
  assert(visibleCells().every(Boolean));
  assert.equal(run('editSession.undo.length'),1);
  run("A.editPaths('erase')");
  tap(tilePoint(...cells[2]));
  assert.equal(visibleCells()[2],false);
  run('A.undo()');
  assert(visibleCells().every(Boolean));
  run('A.undo()');
  assert(visibleCells().every(value=>!value));
  clean();reset();
});

test('soft path outlines keep joins continuous, round corners and preserve gaps',()=>{
  const result=json(`(()=>{
    const ctx=document.createElement('canvas').getContext('2d');
    const bend=villagePathSurface(new Set(['20,20','21,20','22,20','22,21','22,22']));
    const touching=villagePathSurface(new Set(['20,20','21,21']));
    const loop=villagePathSurface(new Set(['20,20','21,20','22,20','20,21','22,21','20,22','21,22','22,22']));
    const contains=(surface,x,y)=>ctx.isPointInPath(surface,...iso(x,y));
    return {
      joins:contains(bend,21,20.5)&&contains(bend,22.5,21),
      corner:contains(bend,22.75,20.25)&&!contains(bend,22.97,20.03),
      separate:contains(touching,20.5,20.5)&&contains(touching,21.5,21.5)&&!contains(touching,21,21),
      opening:contains(loop,20.5,21.5)&&!contains(loop,21.5,21.5)
    };
  })()`);
  assert.deepEqual(result,{joins:true,corner:true,separate:true,opening:true});
});

test('nearby paths join the actual doorstep and follow changes to the village layout',()=>{
  reset();
  try{
    const checks=json(`(()=>{
      const hall=getBuilding('b3');
      const radar={id:'b100',type:'radar',x:25,y:41,l:1};
      const tower={id:'b101',type:'tower',x:28,y:44,l:12};
      const quarry={id:'b102',type:'quarry',x:26,y:46,l:1};
      const tent={id:'b104',type:'cottage',x:19,y:40,l:1};
      const barracks={id:'b105',type:'barracks',x:28,y:40,l:1};
      const camp={id:'b106',type:'armycamp',x:30,y:43,l:1};
      state.buildings=[hall,radar,tower,quarry,tent,barracks,camp];
      state.cleared=nodes.map(node=>node.id);
      state.paths=['23,47','26,43','28,45','27,48','21,43','22,43','28,42','30,45'];
      syncLookups();markWorld();
      const ctx=document.createElement('canvas').getContext('2d');
      const contains=(x,y)=>ctx.isPointInPath(pathSurface,...iso(x,y));
      const render=()=>paintVillagePaths(ctx,currentWorldKey());
      const access=b=>buildingPathAccess(b,villagePaths());
      const front=access(hall),scanner=access(radar);
      const sample=point=>contains(point.doorX,point.doorY+.07);
      const paths=JSON.stringify(state.paths);
      render();
      const initial=sample(front)&&sample(scanner)&&contains(23.5,47.5);
      const exceptions=access(tower)===null&&access(quarry)===null;
      const entranceOnly=buildingPathAccess(radar,new Set(['26,40','24,42','26,44']))===null;
      const doorsByModel=!!buildingDoorstep('cottage',2)&&!!buildingDoorstep('cottage',3)&&
        !buildingDoorstep('market',1)&&!!buildingDoorstep('market',2);
      const canvasEntries=sample(access(barracks))&&sample(access(camp));
      const disconnected=!access(tent);
      startPlacement(tent.type,tent);
      const placed=place(21,41);
      render();
      const tentJoined=disconnected&&placed&&sample(access(tent))&&JSON.stringify(state.paths)===paths;
      barracks.l=buildingLevelCap('barracks');
      markWorld();
      render();
      const upgradedPath=sample(access(barracks))&&!buildingPlotKind('barracks',barracks.l);
      hall.l=buildingLevelCap('hq');
      markWorld();
      const plate=sceneObjects().find(o=>o.building===hall),plateAccess=plate.doorAccess;
      const [px,py]=iso(plateAccess.doorX,plateAccess.doorY+.07);
      ctx.save();ctx.translate(128-px,64-py);drawBuildingGround(plate,ctx);ctx.restore();
      const platePath=Array.from(ctx.getImageData(128,64,1,1).data).join(',')==='239,208,147,255';
      hall.l=1;
      hall.y=48;markWorld();render();
      const moved=!sample(front)&&sample(scanner)&&JSON.stringify(state.paths)===paths;
      hall.y=44;markWorld();
      const blocker={id:'b103',type:'wall',x:23,y:47,l:1};
      state.buildings.push(blocker);markWorld();render();
      const blocked=!access(hall)&&!sample(front);
      state.buildings.pop();markWorld();
      A.enterEdit();setLayoutTool('erase');commitPath(new Set(['23,47']));render();
      const erased=!sample(front)&&sample(scanner)&&!state.paths.includes('23,47')&&state.paths.length===JSON.parse(paths).length-1;
      A.undo();render();
      return {initial,exceptions,entranceOnly,doorsByModel,canvasEntries,tentJoined,upgradedPath,platePath,moved,blocked,erased,undo:sample(front)};
    })()`);
    assert.deepEqual(checks,{initial:true,exceptions:true,entranceOnly:true,doorsByModel:true,
      canvasEntries:true,tentJoined:true,upgradedPath:true,platePath:true,moved:true,blocked:true,erased:true,undo:true});
  }finally{reset();}
});

test('dragging empty terrain pans without opening an inspector',()=>{reset();const p=blankPoint(),before=run('camera.x');pointer('pointerdown',...p);pointer('pointermove',p[0]+80,p[1]+40);pointer('pointerup',p[0]+80,p[1]+40);assert(run('camera.x')!==before);assert.equal(run('__ui.last'),null);assert.equal(run('selection'),null);clean()});

test('holding and panning keeps detailed scenery and animated wheat',()=>{
  reset();
  const p=blankPoint();
  try{
    run('cancelAnimationFrame(renderRequest);draw(7900)');
    const initial=run('screenLandscapeKey');
    assert(run('liveSceneryEnabled()'));
    pointer('pointerdown',...p);
    run('cancelAnimationFrame(renderRequest);draw(7900)');
    assert.equal(run('screenLandscapeKey'),initial);
    pointer('pointermove',p[0]+50,p[1]+26);
    const wheat=json(`(()=>{
      const paint=drawFoliage,bends=[];
      drawFoliage=function(o,now,part,...rest){
        if(o.type==='farm'&&part==='crops')bends.push(foliageBend(o.type,o.x,o.y,now));
        return paint(o,now,part,...rest);
      };
      try{for(const time of [8050,9150]){cancelAnimationFrame(renderRequest);draw(time);}}
      finally{drawFoliage=paint;}
      return bends;
    })()`);
    assert(run('liveSceneryEnabled()'));
    assert(wheat.length>=2&&new Set(wheat).size>1,'Wheat should continue swaying while the camera moves');
  }finally{pointer('pointerup',p[0]+50,p[1]+26);reset();}
  clean();
});

test('the wheat layer is separate in cached farms and moving previews',()=>{
  const modes=json(`(()=>{
    const modes=[],model=drawModel,foliage=drawFoliage;
    const building=getBuilding('b8');
    drawModel=(...args)=>{modes.push(args[7]);return model(...args);};
    drawFoliage=(...args)=>{modes.push(args[2]);return foliage(...args);};
    try{
      drawObjectModel({type:'farm',x:building.x,y:building.y,l:building.l,building},sc);
      drawObjectModel({type:'farm',x:building.x,y:building.y,l:building.l,alpha:.79},c,9000);
    }finally{drawModel=model;drawFoliage=foliage;}
    return modes;
  })()`);
  assert.deepEqual(modes,['base','crops','base','crops']);
});

test('holding a farm to move it paints the grid below scenery and the footprint below the farm',()=>{
  reset();
  const p=point('b8');
  pointer('pointerdown',...p);
  game.tick(360);
  assert.equal(run('moving.type'),'farm');
  try{
    const passes=json(`(()=>{
      const result=[],grid=drawPlacementGrid,footprint=drawPlacementFootprint,model=drawObjectModel;
      drawPlacementGrid=ctx=>{result.push(['grid',ctx===sc]);grid(ctx);};
      drawPlacementFootprint=(ctx,cells,valid)=>{result.push(['footprint',ctx===c,valid]);footprint(ctx,cells,valid);};
      drawObjectModel=(o,...args)=>{if(o.building?.id===moving.id)result.push(['farm',o.alpha,args[1]!==null]);return model(o,...args);};
      try{screenLandscapeKey='';cancelAnimationFrame(renderRequest);draw(9200);}
      finally{drawPlacementGrid=grid;drawPlacementFootprint=footprint;drawObjectModel=model;}
      return result;
    })()`);
    assert.deepEqual(passes,[['grid',true],['footprint',true,true],['farm',1,true]]);
    assert(run('liveSceneryEnabled()'));
  }finally{pointer('pointercancel',...p);reset();}
  clean();
});

test('all Headquarters levels fit the three-tile footprint and the compact Sawmill blade spins above the bench',()=>{
  const geometry=json(`(()=>{
    const fits=Array.from({length:buildingLevelCap('hq')},(_,i)=>buildingMesh('hq',i+1).every(f=>f.p.every(([x,y])=>x>=0&&x<=3&&y>=0&&y<=3)));
    const height=level=>Math.max(...buildingMesh('lumber',level).flatMap(f=>f.p.map(p=>p[2])));
    const sawmills=Array.from({length:buildingLevelCap('lumber')},(_,i)=>{
      const level=i+1,table=buildingRotorPivot('lumber',level).position[2];
      const rest=buildingRotor('lumber',level,0),turned=buildingRotor('lumber',level,.4);
      return {
        fits:buildingMesh('lumber',level).every(f=>f.p.every(([x,y,z])=>x>=0&&x<=2&&y>=0&&y<=2&&z>=0)),
        spins:rest.length>0&&turned.length>0&&JSON.stringify(rest)!==JSON.stringify(turned),
        clipped:turned.every(f=>f.p.every(([x,y,z])=>x>=0&&x<=2&&y>=0&&y<=2&&z>=table-.009))
      };
    });
    return {fits,sawmills,bench:height(1),hut:height(5)};
  })()`);
  assert(geometry.fits.every(Boolean));
  assert(geometry.bench<.75&&geometry.hut-geometry.bench>.8);
  for(const [i,level] of geometry.sawmills.entries())
    assert(level.fits&&level.spins&&level.clipped,`Sawmill level ${i+1}: ${JSON.stringify(level)}`);
});

test('only upgraded defenses and late headquarters have fitted foundations',()=>{
  const ground=json(`(()=>{
    const cv=document.createElement('canvas');cv.width=160;cv.height=100;
    const ctx=cv.getContext('2d'),x=29,y=29,[a,b]=iso(x,y);
    ctx.translate(80-a,12-b);
    const alpha=(type,l)=>{
      ctx.clearRect(a-80,b-12,160,100);
      drawBuildingGround({type,x,y,l,building:{}},ctx);
      return ctx.getImageData(80,44,1,1).data[3];
    };
    const corner=projectModel([.20,1.73,.096]);
    const plate=buildingPlateFaces(2).flatMap(f=>f.p);
    const industrial=buildingModelLevels.cottage.findIndex(level=>level>20)+1;
    const [, ,floor]=buildingMesh('cottage',1).flatMap(f=>f.p).reduce((lowest,p)=>p[2]<lowest[2]?p:lowest,[0,0,1]);
    return {
      materials:[1,6,7,9,13].map(l=>foundationMaterial('tower',l)),
      hq:[foundationMaterial('hq',22),foundationMaterial('hq',23),foundationMaterial('hq',25,true)],
      fits:Object.keys(defenseFootings).every(type=>{
        const size=types[type].size;
        return !previewFoundation(type,1).length&&previewFoundation(type,buildingLevelCap(type)).length>0&&
          previewFoundation(type,buildingLevelCap(type)).every(f=>f.p.every(([x,y])=>
            x>size*.08&&x<size*.92&&y>size*.08&&y<size*.92));
      }),
      wood:alpha('cottage',1),beforePlate:alpha('cottage',industrial-1),afterPlate:alpha('cottage',industrial),
      quarry:alpha('quarry',buildingLevelCap('quarry')),decoration:alpha('fountain',1),wall:alpha('wall',8),
      plateFits:plate.every(([x,y,z])=>x>0&&x<2&&y>0&&y<2&&z>=0&&z<.025),
      floor,cornerHit:modelHit('cottage',x,y,1,a+corner[0],b+corner[1]),
      previewHasPlate:modelSprite('cottage',industrial,buildingPreviewMode('cottage',industrial),2,{},null).faceCount>
        buildingMesh('cottage',industrial).length
    };
  })()`);
  assert.deepEqual(ground.materials,[null,null,'wood','stone','metal']);
  assert.deepEqual(ground.hq,[null,'metal',null]);
  assert(ground.fits);
  assert(ground.wood===0&&ground.beforePlate===0&&ground.afterPlate===0);
  assert(ground.quarry>0&&ground.quarry<80);
  assert(ground.decoration===0&&ground.wall===0);
  assert(ground.plateFits&&!ground.previewHasPlate);
  assert(ground.floor<.015&&!ground.cornerHit);
});

test('a real building job shows four stages and crew in both scenery modes',()=>{
  reset();
  const [x,y]=freeTile('cottage');
  try{
    run(`state.level=getBuilding('b3').l=3;A.build('cottage');pending=[${x},${y}];A.confirm();[camera.x,camera.y]=iso(${x+1},${y+1}).map(n=>-n)`);
    const trace=json(`(()=>{
      const b=state.buildings.find(b=>b.buildEndsAt),o=sceneObjects().find(o=>o.building===b);
      const phases=[0,.24,.55,.92].map(f=>buildingPhase(b,b.jobStartedAt+b.jobDuration*f));
      const stages=phases.map(phase=>phase.step),labels=phases.map(constructionLabel);
      const saved=deepCopy(state);
      const results=[],site=drawConstructionSite,sprite=villagerSprite,paint=paintVillager,crew=new Map();
      drawConstructionSite=(job,step)=>{results.push(['site',step]);site(job,step);};
      villagerSprite=(...args)=>{const result=sprite(...args);if(args[0]==='builder')crew.set(result,args[3]);return result;};
      paintVillager=(...args)=>{if(crew.has(args[1]))results.push(['builder',crew.get(args[1])]);paint(...args);};
      try{
        for(const zoom of [fit*1.08,fit*.63]){
          scale=zoom;
          results.push(liveSceneryEnabled());
          const time=lastRenderTime+85;
          cancelAnimationFrame(renderRequest);draw(time);
        }
      }finally{drawConstructionSite=site;villagerSprite=sprite;paintVillager=paint;}
      const route=siteCrewRoute(2,0),first=crewPose(route,0),walking=crewPose(route,2130);
      const ladder=scaffoldCrewRoute(2,.75),climbing=crewPose(ladder,1330);
      const sprites=stages.map(step=>constructionSprite(o,step));
      return {stages,labels,results,unchanged:JSON.stringify(saved)===JSON.stringify(state),
        stops:first.activity==='hammer'&&walking.activity==='walk'&&walking.x!==first.x,
        climbs:climbing.activity==='climb'&&climbing.deck>0&&climbing.deck<.75*.76,
        variants:new Set(sprites.map(m=>m.cv)).size};
    })()`);
    assert.deepEqual(trace.stages,[0,1,2,3]);
    assert(trace.labels.every(label=>label.startsWith('Building · ')));
    assert.deepEqual(trace.results.filter(v=>typeof v==='boolean'),[true,false]);
    assert.equal(trace.results.filter(v=>v[0]==='site').length,2);
    assert.equal(trace.results.filter(v=>v[0]==='builder').length,4);
    assert(trace.unchanged&&trace.stops&&trace.climbs&&trace.variants===4);
    game.tick(run('types.cottage.buildSeconds')*1000+1);
    assert(run('!state.buildings.some(b=>b.buildEndsAt)'));
  }finally{reset();}
});

test('idle defense heads turn independently while their mounts stay fixed',()=>{
  const swept=json(`(()=>{
    const previous=ambientMotion;
    ambientMotion=true;
    try{
      const poses=type=>[0,1200,4000,6400,9100,12000,16000].map(t=>defenseYaw(type,31,33,t));
      const headChanges=[...scanningDefenses].flatMap(type=>{
        const sweep=type==='cannon'?.375:.315;
        const size=types[type].size;
        return Array.from({length:buildingLevelCap(type)},(_,i)=>i+1).flatMap(level=>{
          const straight=buildingMesh(type,level);
          return [-sweep,sweep].map(yaw=>{
            const turned=buildingMesh(type,level,{yaw});
            const shifted=i=>JSON.stringify(straight[i].p)!==JSON.stringify(turned[i].p);
            return {
              sameMount:straight.every((face,i)=>face.p.some(p=>p[2]>.165)||!shifted(i)),
              movingHead:straight.some((_,i)=>shifted(i)),
              fits:turned.every(face=>face.p.every(([x,y,z])=>x>=0&&x<=size&&y>=0&&y<=size&&z>=0))
            };
          });
        });
      });
      const phases=[...scanningDefenses].map(poses);
      const independent=phases[0].some((a,i)=>a!==defenseYaw('cannon',29,31,[0,1200,4000,6400,9100,12000,16000][i]));
      ambientMotion=false;
      return {headChanges,phases,independent,still:[...scanningDefenses].flatMap(poses).every(a=>a===0)};
    }finally{ambientMotion=previous;}
  })()`);
  assert(swept.headChanges.every(v=>v.sameMount&&v.movingHead&&v.fits));
  for(const angles of swept.phases){
    assert(angles.includes(0)&&angles.some(a=>Math.abs(a)>.1)&&angles.every(a=>Math.abs(a)<.4));
  }
  assert(swept.independent&&swept.still);
});

test('Machine Gun refits appear across playable upgrades and stay inside the defense tile',()=>{
  const result=json(`(()=>{
    const levels=Array.from({length:buildingLevelCap('machinegun')},(_,i)=>i+1);
    const designs=levels.map(level=>machineGunRefit(buildingModelLevel('machinegun',level)).kind);
    const artCount=new Set(levels.map(level=>art('machinegun',level))).size;
    return {levels:levels.length,designs:[...new Set(designs)],artCount};
  })()`);
  assert.deepEqual(result.designs,['field','finned','cheeks','arch','mantlet','vented','sentry','casemate','cupola','duplex','pods','rotary']);
  assert.equal(result.artCount,result.levels,'All playable levels have distinct rendered art');
});

test('the Radar dish advances on each frame while its control room and antenna stay fixed',()=>{
  const radar=json(`(()=>{
    const o={type:'radar',l:3,x:30,y:30},previous=ambientMotion;
    const [x,y]=iso(o.x,o.y);
    const pose=now=>{
      c.save();
      c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);
      c.setTransform(3,0,0,3,220-x*3,240-y*3);
      scanningActor(o,now,null).paint();
      c.restore();
      return canvas.toDataURL();
    };
    try{
      ambientMotion=true;
      const neutral=pose(0),turned=pose(4500);
      const frames=Array.from({length:10},(_,i)=>radarRoofFrame(3,i*1000/120));
      const base=buildingMesh('radar',3),sweep=buildingMesh('radar',3,{yaw:.59});
      const changed=base.map((face,index)=>JSON.stringify(face.p)!==JSON.stringify(sweep[index].p));
      ambientMotion=false;
      return {sweeps:neutral!==turned,pauses:pose(4500)===pose(0),
        continuous:new Set(frames.map(frame=>JSON.stringify(frame.faces))).size===frames.length,
        moving:changed.some(Boolean),baseFixed:base.every((face,index)=>!changed[index]||
          ['radar-dish','radar-panel','radar-back','radar-feed'].includes(face.part))};
    }finally{ambientMotion=previous;}
  })()`);
  assert.deepEqual(radar,{sweeps:true,pauses:true,continuous:true,moving:true,baseFixed:true});
});

test('Rocket and EMP Launcher upgrades change both geometry and rendered artwork',()=>{
  for(const [type,count] of [['rocketlauncher',15],['emplauncher',10]]){
    const progression=json(`(()=>{
      const type='${type}';
      const levels=Array.from({length:buildingLevelCap(type)},(_,i)=>i+1);
      const meshes=levels.map(level=>buildingMesh(type,level));
      const sprites=levels.map(level=>modelSprite(type,level,'full',2,{},null));
      return {
        geometry:new Set(meshes.map(faces=>JSON.stringify(faces.map(face=>face.p)))).size,
        artwork:new Set(sprites.map(sprite=>sprite.cv.toDataURL('image/png'))).size
      };
    })()`);
    assert.deepEqual(progression,{geometry:count,artwork:count},type);
  }
});

test('Rocket Launcher tube clusters change at the intended refits',()=>{
  const progression=json(`Array.from({length:buildingLevelCap('rocketlauncher')},(_,i)=>{
    const level=i+1,{tier,tubes}=rocketLauncherRefit(level);
    const staysOnTile=Array.from({length:32},(_,pose)=>
      buildingMesh('rocketlauncher',level,{yaw:pose*Math.PI/16,kick:.075})
        .every(face=>face.p.every(([x,y,z])=>x>=0&&x<=2&&y>=0&&y<=2&&z>=0)));
    return {tier,tubes:tubes.length,fits:staysOnTile.every(Boolean)};
  })`);
  assert.deepEqual(progression.map(stage=>stage.tier),[1,2,3,3,5,6,7,7,7,7,7,7,13,14,14]);
  assert.deepEqual(progression.map(stage=>stage.tubes),[3,3,4,4,5,5,5,5,5,5,5,5,6,6,6]);
  assert(progression.every(stage=>stage.fits));
});

test('resource outposts have four model stages, independent team colors and a selectable lantern',()=>{
  const result=json(`(()=>{
    const tower=(l,enemy=true)=>modelSprite('hq',l,'full',3,{outpost:true,enemy});
    const models=[1,2,5,6,8,9,25].map(l=>tower(l));
    return [models.map(m=>models.indexOf(m)),new Set(models.map(m=>m.faceCount)).size,
      [1,2,6,9].every(l=>{
        const blue=tower(l,false).pixels;
        return tower(l).pixels.some((v,i)=>v!==blue[i]);
      }),
      tower(9)!==modelSprite('hq',9,'full',3,{enemy:true}),
      spriteHit(tower(9),0,-14)];
  })()`);
  assert.deepEqual(result,[[0,1,1,3,3,5,5],4,true,true,true]);
});

test('every Headquarters upgrade visibly adds detail',()=>{
  const changes=json(`(()=>{
    const models=Array.from({length:buildingLevelCap('hq')},(_,i)=>modelSprite('hq',i+1,'full',2,{},null));
    const pixel=(model,x,y)=>{
      const px=x-model.x*model.ratio,py=y-model.y*model.ratio,w=model.cv.width,h=model.cv.height;
      const i=(py*w+px)*4;
      return px>=0&&py>=0&&px<w&&py<h&&model.pixels[i+3]>220?i:-1;
    };
    return models.slice(1).map((next,i)=>{
      const before=models[i],r=before.ratio;
      const left=Math.min(before.x,next.x)*r,top=Math.min(before.y,next.y)*r;
      const right=Math.max(before.x+before.w,next.x+next.w)*r,bottom=Math.max(before.y+before.h,next.y+next.h)*r;
      let occupied=0,changed=0;
      for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
        const a=pixel(before,x,y),b=pixel(next,x,y);
        if(a<0&&b<0)continue;
        occupied++;
        if(a<0||b<0||[0,1,2].some(channel=>Math.abs(before.pixels[a+channel]-next.pixels[b+channel])>22))changed++;
      }
      return changed/occupied;
    });
  })()`);
  assert.equal(changes.length,24);
  assert(changes.every(change=>change>.003),JSON.stringify(changes));
});

test('starter farms have open edges and gain their first fence at level three',()=>{
  const height=json(`[1,2,3].map(level=>Math.max(0,...buildingMesh('farm',level)
    .filter(face=>face.part!=='crops').flatMap(face=>face.p.filter(([x,y])=>x>1.84&&y>.30&&y<1.50).map(p=>p[2]))))`);
  assert(height.slice(0,2).every(z=>z<.12));
  assert(height[2]>=.30);
});

test('wheat fills both ends of the planted rows at every farm level',()=>{
  const gaps=json(`(()=>{
    const gaps=[];
    for(let level=1;level<=buildingLevelCap('farm');level++){
      const roots=buildingMesh('farm',level).filter(face=>face.part==='crops')
        .flatMap(face=>face.p.filter(p=>Math.abs(p[2]-.077)<.001));
      const model=buildingModelLevel('farm',level),open=model<4,rows=open?4:5;
      for(let row=0;row<rows;row++){
        const center=open?.37+row*.36:.30+row*.33;
        const plants=roots.filter(([x])=>Math.abs(x-center)<.13);
        const front=plants.some(([,y])=>y>1.37);
        const back=plants.some(([,y])=>y<.53);
        const machineRow=model>=14&&row===rows-1;
        if(!front||(!back&&!machineRow))gaps.push([level,row]);
      }
    }
    return gaps;
  })()`);
  assert.deepEqual(gaps,[]);
});

test('dragging a Storage wall stack lays existing segments and stops at the stack count',()=>{
  reset();
  run(`state.buildings.push(...[1,2,3].map(i=>({id:'storedWall'+i,type:'wall',x:24,y:40,l:i===3?4:3,stored:true})));
    syncLookups();markWorld();A.enterEdit();A.restore('storedWall1');`);
  const before=json('state.res'),nextId=run('state.nextId');
  const start=json(`(()=>{for(let y=34;y<47;y++)for(let x=21;x<34;x++)
    if([0,1,2,3].every(i=>canPlace('wall',x+i,y)))return [x,y];return null})()`);
  assert(start,'need clear ground for four wall segments');
  const end=[start[0]+3,start[1]],p=tilePoint(...start),q=tilePoint(...end);
  pointer('pointerdown',...p);pointer('pointermove',...q);
  assert.equal(run('placementInfo().count'),2);
  assert.match(run('placementInfo().limitNote'),/No more walls/);
  pointer('pointerup',...q);
  assert.deepEqual(json(`state.buildings.filter(b=>b.id.startsWith('storedWall')).map(b=>[b.id,b.l,!!b.stored,b.x,b.y])`),[
    ['storedWall1',3,false,...start],['storedWall2',3,false,start[0]+1,start[1]],['storedWall3',4,true,24,40]
  ]);
  assert.deepEqual(json('state.res'),before);
  assert.equal(run('state.nextId'),nextId);
  assert.equal(run('selection'),null);
  run('A.undo()');
  assert(run(`state.buildings.filter(b=>b.id.startsWith('storedWall')).every(b=>b.stored)`));
  clean();
});

test('stored towers place on touch tap or drag release and a pan never places one',()=>{
  for(const pointerType of ['mouse','touch']){
    reset();
    run("getBuilding('b9').l=3;A.enterEdit();A.stash('b9');A.restore('b9')");
    assert.equal(run('placement.fromStore'),true);
    const before=json('state.res'),pendingTile=json('pending');
    const air=blankPoint();
    assert.notDeepEqual(air,tilePoint(...pendingTile));
    pointer('pointerdown',...air,1,{pointerType});
    pointer('pointermove',air[0]+60,air[1]+30,1,{pointerType});
    pointer('pointerup',air[0]+60,air[1]+30,1,{pointerType});
    assert(run("getBuilding('b9').stored"));
    const target=freeTile('tower',"getBuilding('b9')");
    const end=tilePoint(...target);
    if(pointerType==='touch'){
      pointer('pointerdown',...end,1,{pointerType});pointer('pointerup',...end,1,{pointerType});
    }else{
      const start=tilePoint(...pendingTile);
      pointer('pointerdown',...start,1,{pointerType});pointer('pointermove',...end,1,{pointerType});
      pointer('pointerup',...end,1,{pointerType});
    }
    assert.deepEqual(json("[getBuilding('b9',true).x,getBuilding('b9',true).y]"),target);
    assert.equal(run("getBuilding('b9',true).l"),3);
    assert(!run("getBuilding('b9',true).stored"));
    assert.equal(run('selection'),null);
    assert.deepEqual(json('state.res'),before);
    clean();
  }
});

test('pinch zoom can finish either pointer order without tapping an object',()=>{for(const first of [1,2]){reset();const scale=run('scale');pointer('pointerdown',500,400,1);pointer('pointerdown',700,400,2);pointer('pointermove',750,400,2);assert(run('scale')>scale);pointer('pointerup',first===1?500:750,400,first);pointer('pointerup',first===1?750:500,400,first===1?2:1);assert.equal(run('__ui.last'),null);clean()}return {releaseOrders:[[1,2],[2,1]]}});

test('after a pinch the remaining finger pans without triggering a tap',()=>{reset();pointer('pointerdown',500,400,1);pointer('pointerdown',700,400,2);pointer('pointermove',750,400,2);pointer('pointerup',500,400,1);const x=run('camera.x');pointer('pointermove',790,420,2);assert(run('camera.x')>x);pointer('pointerup',790,420,2);assert.equal(run('__ui.last'),null);clean()});

test('pointer cancellation during edit dragging restores the committed footprint',()=>{reset();run('A.enterEdit()');const before=json('state'),id='b9',p=point(id);pointer('pointerdown',...p);pointer('pointermove',p[0]+65,p[1]+32);assert.equal(run('moving.id'),id);pointer('pointercancel',p[0]+65,p[1]+32);assert.equal(run('selection'),null);assert.deepEqual(json('state'),before);assert.deepEqual(json('editSession.draft'),before.buildings);clean()});

test('pointer cancellation during pinch releases the remaining gesture cleanly',()=>{reset();pointer('pointerdown',500,400,1);pointer('pointerdown',700,400,2);pointer('pointermove',740,410,2);pointer('pointercancel',500,400,1);pointer('pointercancel',740,410,2);assert.equal(run('__ui.last'),null);clean()});

test('blur clears a pending hold so it cannot later start moving a building',()=>{reset();const p=point('b3');pointer('pointerdown',...p);run("window.dispatchEvent({type:'blur'})");game.tick(500);assert.equal(run('selection'),null);clean()});

test('zoom preserves the exact world point beneath the cursor',()=>{reset();const p=[750,420],before=Array.from(run(`grid(${p})`));run(`zoomAt(1.3,${p})`);const after=Array.from(run(`grid(${p})`));assert(Math.abs(before[0]-after[0])<1e-9);assert(Math.abs(before[1]-after[1])<1e-9)});

test('a sideways mobile viewport maps both world and framed canvas coordinates',()=>{
  run(`navigator.standalone=true;innerWidth=390;innerHeight=844;
    document.body.getBoundingClientRect=()=>({top:0,right:390});
    window.dispatchEvent({type:'resize'});`);
  try{
    assert(run('gameViewport.sideways'));
    assert.deepEqual(json('gameViewport.point(330,120)'),[120,60]);
    assert.deepEqual(json(`gameViewport.canvasPoint({clientX:270,clientY:160},
      {getBoundingClientRect:()=>({top:40,right:330,width:120,height:240})},480,240)`),[240,120]);
  }finally{
    run(`delete navigator.standalone;innerWidth=1280;innerHeight=800;
      delete document.body.getBoundingClientRect;window.dispatchEvent({type:'resize'});`);
  }
  assert(!run('gameViewport.sideways'));
  assert.deepEqual(json('gameViewport.point(330,120)'),[330,120]);
});

test('mouse and touch can pan during building placement and tap a new tile without spending',()=>{
  for(const pointerType of ['mouse','touch']){
    reset();
    run("state.buildings=state.buildings.filter(b=>b.type!=='tower');state.res.wood=1000;syncLookups();markWorld();A.build('tower')");
    assert.equal(run('selection'),'tower');
    const original=json('pending'),cameraBefore=json('camera'),before=json('state');
    const start=tilePoint(original[0]+4,original[1]+4),end=[start[0]+90,start[1]+30];
    for(const [event,p] of [['pointerdown',start],['pointermove',end],['pointerup',end]])
      pointer(event,...p,1,{pointerType});
    assert.notDeepEqual(json('camera'),cameraBefore);
    assert.deepEqual(json('pending'),original);
    assert.deepEqual(json('state'),before);
    clean();
    const dest=freeTile('tower').join(',')===original.join(',')?[original[0]+2,original[1]]:freeTile('tower');
    const target=tilePoint(...dest);
    for(const event of ['pointerdown','pointerup'])pointer(event,...target,1,{pointerType});
    assert.deepEqual(json('pending'),dest);
    const cameraAfter=json('camera'),ghost=tilePoint(...dest),dragged=tilePoint(dest[0]+1,dest[1]);
    for(const [event,p] of [['pointerdown',ghost],['pointermove',dragged],['pointerup',dragged]])
      pointer(event,...p,1,{pointerType});
    assert.deepEqual(json('camera'),cameraAfter);
    assert.deepEqual(json('pending'),[dest[0]+1,dest[1]]);
    assert.deepEqual(json('state'),before);
    clean();
  }
});

test('actual drag creates a wall preview but never spends until confirmation',()=>{
  reset();run("state.buildings=state.buildings.filter(b=>b.type!=='wall');markWorld()");
  const line=json("(()=>{for(let y=25;y<39;y++)for(let x=25;x<36;x++){const a=[[x,y],[x+1,y],[x+2,y]];if(a.every(([u,v])=>canPlace('wall',u,v)))return a;}return null})()");
  assert(line);
  const before=json('state');
  run("A.build('wall')");
  const a=tilePoint(...line[0]),b=tilePoint(...line[2]);
  pointer('pointerdown',...a);pointer('pointermove',...b);pointer('pointerup',...b);
  assert.deepEqual(json('placement.path'),line);
  assert.deepEqual(json('state'),before);
  assert.equal(run('placementInfo().count'),3);
  assert(run('A.confirm()'));
  const added=json('state.buildings').slice(before.buildings.length);
  assert.equal(added.length,3);
  assert(added.every(b=>!b.jobDuration&&!b.wallBuildGroup&&!b.buildEndsAt));
  assert.equal(run('state.stats.wallsBuilt'),before.stats.wallsBuilt+3);
  run('A.cancelPlacement()');clean();
  return {line};
});

test('fractional camera positions align neighbouring tiles to shared physical pixels',()=>{
  reset();
  try{
    const rects=json("(()=>{dpr=1.73;scale=1.37;camera={x:-13.24,y:44.61};const rects=[];const ctx={drawImage(...args){rects.push(args.slice(5));}};paintTile(ctx,null,0,0,640,640,-512,-512,512,512);paintTile(ctx,null,0,0,640,640,0,-512,512,512);paintTile(ctx,null,0,0,640,640,-512,0,512,512);return rects;})()");
    for(const rectangle of rects)assert(rectangle.every(Number.isInteger));
    assert.equal(rects[0][0]+rects[0][2],rects[1][0]);
    assert.equal(rects[0][1]+rects[0][3],rects[2][1]);
  }finally{run('dpr=1');reset();}
});

test('the zoomed-out landscape repaints its scenery after the canvas is restored',()=>{
  reset();
  try{
    run('camera={x:82.25,y:-48.5};scale=fit*.54;');
    assert.equal(run('liveSceneryEnabled()'),false);
    game.frame(9200);
    const expected=game.ids.get('landscape').toBuffer('image/png');
    assert(run('sceneryTiles.size>0&&sceneryTileBytes<=SCENERY_CACHE_LIMIT'));
    run('sc.clearRect(0,0,screenLandscape.width,screenLandscape.height);screenLandscape.dispatchEvent({type:"contextrestored"});');
    game.frame(9217);
    assert(game.ids.get('landscape').toBuffer('image/png').equals(expected),'Trees and buildings should repaint at the same zoom');
    run(`screenLandscapeKey='';const originalSceneryTile=sceneryTile;
      sceneryTile=(...args)=>{
        const tile=originalSceneryTile(...args);
        if(!tile)return tile;
        sceneryTile=originalSceneryTile;
        return undefined;
      };`);
    game.frame(9234);
    assert.equal(run('screenLandscapeKey'),'','An unfinished wide view should be painted again');
    game.frame(9251);
    assert(game.ids.get('landscape').toBuffer('image/png').equals(expected),'The next frame restores the missing tile');
  }finally{reset();}
});

test('high-detail panning across the coast skips empty water tiles',()=>{
  reset();
  try{
    run('camera={x:-790,y:-520};scale=1.45;dragging={};');
    assert(run('liveSceneryEnabled()'),'Close views must stay detailed while panning');
    const coverage=json("(()=>{const v=worldViewBounds(1);let land=0,water=0;for(let y=Math.floor(v.top/BUCKET_H);y<=Math.floor(v.bottom/BUCKET_H);y++)for(let x=Math.floor(v.left/BUCKET_W);x<=Math.floor(v.right/BUCKET_W);x++){if(sceneBuckets.has(x+','+y))land++;else water++;}return {land,water};})()");
    assert(coverage.land>0&&coverage.water>0,'Viewport must show both land and open water');
    game.frame(9500);
    assert(run('renderRequest>0&&sceneryTileBytes<=SCENERY_CACHE_LIMIT'));
    return coverage;
  }finally{run('dragging=null');reset();}
});

test('coastal panning draws water effects beneath the island',()=>{
  reset();
  run("camera={x:-620,y:-490};scale=1.24;");
  const p=blankPoint(),before=run('camera.x');
  pointer('pointerdown',...p);
  try{
    pointer('pointermove',p[0]+65,p[1]-25);
    assert(run('camera.x')!==before);
    const strokes=json(`(()=>{
      let water=0,foregroundContours=0;
      const worldStroke=c.stroke,waterStroke=waterContext.stroke;
      c.stroke=function(path){if(path instanceof Path2D)foregroundContours++;return worldStroke.apply(this,arguments);};
      waterContext.stroke=function(){water++;return waterStroke.apply(this,arguments);};
      cancelAnimationFrame(renderRequest);
      try{draw(9850);}finally{c.stroke=worldStroke;waterContext.stroke=waterStroke;}
      return {water,foregroundContours};
    })()`);
    assert(strokes.water>0);
    assert.equal(strokes.foregroundContours,0);
    assert.equal(run('selection'),null);
  }finally{
    pointer('pointerup',p[0]+65,p[1]-25);
    reset();
  }
  clean();
});

test('the western beach has palms and rocks while the lower approach stays open',()=>{
  reset();
  const props=json(`(()=>{
    const scenery=environmentObjects();
    const western=scenery.filter(o=>o.x>=8&&o.x<=15&&o.y>=48&&o.y<=54&&land(Math.floor(o.x),Math.floor(o.y))===1);
    return {palms:western.filter(o=>o.type==='palm').length,rocks:western.filter(o=>o.type==='rock').length,
      approach:scenery.filter(o=>isLandingApproach(Math.floor(o.x),Math.floor(o.y))).length};
  })()`);
  assert(props.palms>=3&&props.rocks>=3&&props.approach===0);
});

test('coastal wildlife stays in its habitat and swimmers draw on the water canvas',()=>{
  reset();
  const result=json(`(()=>{
    const bad=[];
    for(let seconds=0;seconds<60;seconds+=.2){
      for(const anchor of shoreWildlife){
        const {gx,gy}=beachWildlifePose(anchor,seconds);
        if(land(Math.floor(gx),Math.floor(gy))!==1||isLandingApproach(Math.floor(gx),Math.floor(gy)))bad.push(anchor.type);
      }
      for(const school of swimmingWildlife)for(let index=0;index<school.count;index++){
        const {gx,gy}=swimmingWildlifePose(school,index,seconds);
        if(land(Math.floor(gx),Math.floor(gy))!==0)bad.push(school.type);
      }
    }
    camera={x:-540,y:-563};scale=1.53;
    const original=drawWildlifeBody,seen={sand:new Set(),water:new Set()};
    drawWildlifeBody=function(ctx,animal){
      seen[ctx===waterContext?'water':'sand'].add(animal.type);
      original(ctx,animal);
    };
    cancelAnimationFrame(renderRequest);
    try{draw(10860);}finally{drawWildlifeBody=original;}
    return {bad,sand:[...seen.sand].sort(),water:[...seen.water].sort()};
  })()`);
  assert.deepEqual(result,{bad:[],sand:['crab','turtle'],water:['fish','turtle']});
  reset();
});

test('a paid lumberjack is drawn behind foreground trees in both scenery modes',()=>{
  reset();
  try{
    const result=json(`(()=>{
      const node=nodeMap.get('35,19'),[x,y]=iso(node.x+.5,node.y+.5);
      camera={x:-x,y:-y+25};scale=2.1;
      UI.resourceTarget=()=>null;
      A.clearTree(node.id);
      const effect=clearingEffects.at(-1),now=effect.started+155;
      const actor=clearingActors(now).at(-1),[left,top,right,bottom]=actor.bounds;
      const foreground=new Set(visibleSceneObjects().filter(o=>o.z>actor.z&&['tree','pine'].includes(o.type)&&
        o._bounds.left<right&&o._bounds.right>left&&o._bounds.top<bottom&&o._bounds.bottom>top));
      const sprite=villagerSprite,paint=paintVillager,foliage=drawFoliage,object=drawObjectModel,workers=new Set();
      const modes=[];
      try{
        villagerSprite=(...args)=>{const result=sprite(...args);if(args[0]==='woodworker')workers.add(result);return result;};
        for(const cached of [false,true]){
          scale=cached?.45:2.1;
          const seen=[];
          paintVillager=(...args)=>{if(workers.has(args[1]))seen.push('worker');paint(...args);};
          drawFoliage=(o,...args)=>{if(foreground.has(o))seen.push('tree');foliage(o,...args);};
          drawObjectModel=(o,ctx,...args)=>{if(ctx===c&&foreground.has(o))seen.push('tree');object(o,ctx,...args);};
          cancelAnimationFrame(renderRequest);draw(now);
          modes.push({cached,worker:seen.indexOf('worker'),foreground:seen.lastIndexOf('tree')});
        }
      }finally{villagerSprite=sprite;paintVillager=paint;drawFoliage=foliage;drawObjectModel=object;}
      return modes;
    })()`);
    for(const mode of result)assert(mode.worker>=0&&mode.foreground>mode.worker,JSON.stringify(mode));
  }finally{
    run('delete UI.resourceTarget;clearingEffects.length=0;dragging=null');
    reset();
  }
});

test('tree, bush and rock clearance use animated villagers with distinct tools',()=>{
  reset();
  run("state.level=getBuilding('b3').l=6");
  try{
    const workers=json(`(()=>{
      UI.resourceTarget=()=>null;
      const sprite=villagerSprite,poses=[];
      villagerSprite=(role,variant,heading,activity,frame)=>{
        const model=sprite(role,variant,heading,activity,frame);
        poses.push({role,activity,frame,raster:model.cv.toDataURL()});
        return model;
      };
      try{
        for(const type of ['tree','shrub','rock']){
          const node=[...nodeMap.values()].find(node=>node.type===type&&obstacleById(node.id));
          const [x,y]=iso(node.x+.5,node.y+.5);
          camera={x:-x,y:-y};
          A.clearTree(node.id);
          const {started,timing}=clearingEffects.at(-1);
          clearingActors(started+timing.approach+timing.strike*.18);
          clearingActors(started+timing.approach+timing.strike*.76);
          clearingEffects.length=0;
        }
      }finally{villagerSprite=sprite;}
      return poses.map((pose,i)=>({role:pose.role,activity:pose.activity,frame:pose.frame,changed:i%2===1&&pose.raster!==poses[i-1].raster}));
    })()`);
    assert.deepEqual(workers.map(pose=>[pose.role,pose.activity]),[
      ['woodworker','chop'],['woodworker','chop'],['woodworker','prune'],['woodworker','prune'],['miner','breakRock'],['miner','breakRock']
    ]);
    assert(workers.filter((_,i)=>i%2).every(pose=>pose.changed));
  }finally{
    run('delete UI.resourceTarget;clearingEffects.length=0');
    reset();
  }
});

test('distant trees are selectable and their markers are drawn beneath the cached scenery',()=>{
  reset();
  run('overviewCamera()');
  const result=json("(()=>{for(const o of visibleSceneObjects()){if(!o.node||!['pine','tree'].includes(o.type)||treeDistance(o.node)<18)continue;const b=o._bounds;for(const fx of [.4,.5,.6])for(const fy of [.35,.45,.55]){const x=width/2+(b.left+(b.right-b.left)*fx+camera.x)*scale,y=height/2+(b.top+(b.bottom-b.top)*fy+camera.y)*scale;if(hitObject(x,y)?.node===o.node)return {id:o.node.id,x,y};}}return null;})()");
  assert(result,'A distant tree should have a selectable silhouette');
  tap([result.x,result.y]);
  assert.equal(run('activeNode.id'),result.id);
  assert.equal(run('__ui.last.kind'),'obstacle');
  const painted=json(`(()=>{
    const ground=drawSelectionGround,tiles=paintSceneryTiles,seen=[];
    try{
      drawSelectionGround=(ctx,mark,...args)=>{seen.push(ctx===sc&&mark.id===activeNode.id?'ground':'wrong layer');ground(ctx,mark,...args);};
      paintSceneryTiles=ctx=>{seen.push('scenery');return tiles(ctx);};
      draw(9700);
      draw(9740);
    }finally{drawSelectionGround=ground;paintSceneryTiles=tiles;}
    return seen;
  })()`);
  assert.deepEqual(painted,['ground','scenery']);
  reset();
});

test('watchtower guard waits at lookout posts and walks between them',()=>{
  const poses=json("(()=>{const tower=getBuilding('b9'),offset=rand(tower.x,tower.y,451)*watchCycle;return [100,3800,4420,5600,2550].map(time=>watchtowerPose(watchCycle-offset+time,tower.x,tower.y));})()");
  assert.deepEqual(poses[0],poses[1]);
  assert.equal(poses[0].activity,'idle');
  assert.equal(poses[2].activity,'walk');
  assert.notEqual(poses[2].frame,0);
  assert.notEqual(poses[3].x,poses[0].x);
  assert.equal(poses[3].activity,'idle');
  assert.equal(poses[4].activity,'look');
  assert.notEqual(poses[4].heading,poses[0].heading);
});

test('Storage upgrades and door access fit a single tile',()=>{
  const storage=json(`['goldstorage','woodstorage','stonestorage','ironstorage','statuestorage'].map(type=>{
    const levels=Array.from({length:buildingLevelCap(type)},(_,i)=>i+1);
    const fits=levels.every(level=>buildingMesh(type,level).every(face=>
      face.p.every(([x,y,z])=>x>=0&&x<=1&&y>=0&&y<=1&&z>=0)));
    const level=levels.at(-1);
    const door=buildingDoorstep(type,level);
    const legacy=modelSprite(type,level,'full',3,{legacyStorage:true});
    const compact=modelSprite(type,level,'full',3);
    return {type,footprint:types[type].size,fits,door,
      sameDoor:JSON.stringify(door)===JSON.stringify(buildingDoorstep(type,level)),
      legacyWider:legacy.w>compact.w};
  })`);
  for(const {type,footprint,fits,door,sameDoor,legacyWider} of storage){
    assert.equal(footprint,1,type);
    assert(fits&&sameDoor&&legacyWider,type);
    if(door)assert(door.x>=0&&door.x<=1&&door.y>=0&&door.y<=1,type);
  }
});

test('Battle rubble has distinct materials and fits its original building tile',()=>{
  const rubble=json(`['timber','stone','metal','roof','supplies'].flatMap(material=>[1,2,3].map(variant=>{
    const faces=buildingMesh('raidRubble',variant,{material});
    return {fits:faces.every(face=>face.p.every(([x,y,z])=>x>=0&&x<=1&&y>=0&&y<=1&&z>=0&&z<.075)),
      art:rasterModel('raidRubble',faces,2,true,false).cv.toDataURL()};
  }))`);
  assert(rubble.every(piece=>piece.fits));
  assert.equal(new Set(rubble.map(piece=>piece.art)).size,rubble.length);
});

test('Island models and the compact Rocket Launcher stay centered in their tiles',()=>{
  const result=json(`(()=>{
    const measurements=['tower','goldstorage','market','hq','raidSupplies','rocketlauncher'].map(type=>{
      const authored=buildingMesh(type,1),visual=mesh(type,1),size=types[type]?.size??1;
      const factor=type==='rocketlauncher'?.51:.8;
      const matches=authored.every((face,i)=>face.p.every(([x,y,z],j)=>{
        const [a,b,c]=visual[i].p[j];
        return Math.abs(a-(size*.5+(x-size*.5)*factor))<1e-9&&
          Math.abs(b-(size*.5+(y-size*.5)*factor))<1e-9&&Math.abs(c-z*factor)<1e-9;
      }));
      return [type,matches];
    });
    const options={mask:15};
    return {measurements,joined:JSON.stringify(mesh('wall',1,options))===JSON.stringify(buildingMesh('wall',1,options))};
  })()`);
  assert(result.joined);
  for(const [type,matches] of result.measurements)assert(matches,type);
});

test('Watchtower reuses the same art and deck between the nine refits',()=>{
  const progression=json(`Array.from({length:buildingLevelCap('tower')},(_,i)=>{
    const level=i+1, [tier,deck]=watchtowerRefit(level);
    const mesh=buildingMesh('tower',level);
    const art=mode=>modelSprite('tower',level,mode,2).cv.toDataURL();
    return {tier,deck,art:art('full'),mask:art('watch-cover'),
      fits:mesh.every(face=>face.p.every(([x,y,z])=>x>=0&&x<=1&&y>=0&&y<=1&&z>=0))};
  })`);
  assert.deepEqual(progression.map(stage=>stage.tier),[1,2,3,3,6,6,8,8,11,14,14,14,18,22,22]);
  assert.equal(new Set(progression.map(stage=>stage.art)).size,9);
  for(const stage of progression){
    assert(stage.fits,`Refit ${stage.tier} extends past its tile`);
    assert.deepEqual(stage,progression.find(first=>first.tier===stage.tier));
  }
});

test('the watchtower guard stands at the modelled deck height behind foreground parts',()=>{
  const views=json(`(()=>{
    const samples=[],o={type:'tower',x:30,y:30};
    const ctx=watchGuardContext,alpha=()=>{
      const data=ctx.getImageData(0,0,watchGuardLayer.width,watchGuardLayer.height).data;
      let total=0;for(let i=3;i<data.length;i+=4)total+=data[i];return total;
    };
    for(const level of [1,2,3,5,7,9,10,13,14]){
      o.l=level;
      const pose=watchtowerPose(1000,o.x,o.y),[,origin]=iso(o.x,o.y);
      const deck=watchtowerDeckHeight(level);
      ctx.clearRect(watchGuardLeft,watchGuardTop,watchGuardWidth,watchGuardHeight);
      paintWatchtowerGuard(ctx,pose,level>=16?1:0);
      const raw=alpha(),bounds=drawWatchtowerGuard(1000,o);
      const perch=buildingVisualPoint('tower',[pose.x,pose.y,deck]);
      const anchored=Math.abs(bounds[1]-(origin+projectModel(perch)[1]+watchGuardTop))<1e-7;
      samples.push({level,anchored,raw,visible:alpha()});
    }
    return samples;
  })()`);
  assert(views.every(view=>view.anchored&&view.visible>0&&view.visible<=view.raw),JSON.stringify(views));
  assert(views.some(view=>view.visible<view.raw),JSON.stringify(views));
});

test('residents visit cottages and workers reach their own jobs along clear routes',()=>{
  reset();
  const report=json(`(()=>{
    const plans=villageItineraries(),map=villageWalkMap(),bad=[],visits={};
    let arriving=0,inside=0;
    for(const plan of plans)for(const outing of plan.outings){
      (visits[plan.role]??=[]).push(...outing.visits);
      for(const leg of outing.legs){
        if(leg.b[3]===0&&leg.a[3]===1)arriving++;
        if(leg.a[3]===0&&leg.b[3]===0&&leg.activity==='idle')inside++;
        for(let step=0;step<=4;step++){
          const t=step/4,x=Math.floor(leg.a[0]+(leg.b[0]-leg.a[0])*t),y=Math.floor(leg.a[1]+(leg.b[1]-leg.a[1])*t);
          if(map[y*N+x])continue;
          const b=at(x,y),entry=b?.type==='cottage'&&(b.id===plan.start||outing.visits.includes(b.id));
          const work=b&&plan.role===villageJobRoles[b.type]&&outing.visits.includes(b.id);
          if(land(x,y)!==2||(!entry&&!work))bad.push([plan.role,x,y]);
        }
      }
    }
    return {visits,arriving,inside,bad};
  })()`);
  assert(report.visits.resident.includes('b2'));
  assert(report.visits.farmer.includes('b8'));
  assert(report.visits.miner.includes('b4'));
  assert(report.visits.woodworker.includes('b6'));
  assert(report.arriving>0&&report.inside>0);
  assert.deepEqual(report.bad,[]);
});

test('villagers stroll at a slower pace, vary their outings and deliver what they produce',()=>{
  reset();
  const plans=json(`villageItineraries().map(plan=>({
    role:plan.role,visits:plan.outings.map(outing=>outing.visits.join(',')),
    activities:plan.outings.flatMap(outing=>outing.legs.map(leg=>leg.activity)),
    pace:Math.max(...plan.outings.flatMap(outing=>outing.legs.map(leg=>leg.walkDistance*1000/(leg.end-leg.start)))),
    continuous:plan.outings.every(outing=>outing.legs[0].a.every((value,i)=>value===outing.legs.at(-1).b[i]))
  }))`);
  assert(plans.every(plan=>plan.pace>.35&&plan.pace<.55&&plan.continuous),JSON.stringify(plans));
  assert(plans.filter(plan=>plan.role==='resident').every(plan=>new Set(plan.visits).size>=2));
  for(const role of ['farmer','woodworker','miner']){
    const worker=plans.find(plan=>plan.role===role);
    assert(['work','carry','deliver'].every(activity=>worker.activities.includes(activity)),role);
    assert(new Set(worker.visits).size>=2,role);
  }
  assert(run("villageItineraries().every(plan=>[0,.5,1,2,5,10].every(lap=>Number.isFinite(villagerPose(plan,lap*plan.duration).x)))"));
});

test('villagers use smooth lighting and rerender at higher resolution when zoomed in',()=>{
  const result=json(`(()=>{
    const oldScale=scale,oldDpr=dpr;
    try{
      const farmer=()=>villagerSprite('farmer',0,0,'idle',0);
      dpr=2;scale=1;
      const normal=farmer();
      scale=2;
      const close=farmer();
      scale=4;
      const closer=farmer();
      scale=1;
      const face={p:[[0,0,0],[10,0,0],[0,10,0]],color:'#c08050',light:[.65,1.15,.65]};
      const {pixels,cv}=rasterModel('villager',[face],3,false,false,([x,y])=>[x,y],()=>0);
      const channel=x=>pixels[(12*cv.width+9+x)*4];
      return {
        samples:[normal,close,closer].map(sprite=>sprite.cv.width/sprite.w),
        sameBounds:[close,closer].every(sprite=>['x','y','w','h'].every(axis=>sprite[axis]===normal[axis])),
        reused:farmer()===normal,shading:[channel(2),channel(10),channel(18)]
      };
    }finally{scale=oldScale;dpr=oldDpr;}
  })()`);
  assert.deepEqual(result.samples,[3,6,10]);
  assert(result.sameBounds&&result.reused);
  assert(result.shading[0]<result.shading[1]&&result.shading[1]<result.shading[2],JSON.stringify(result.shading));
});

test('working villagers use their mill, crop row and mine to produce visible effects',()=>{
  reset();
  const effects=json(`['woodworker','farmer','miner'].map(role=>{
    const plan=villageItineraries().find(plan=>plan.role===role);
    const leg=plan.outings[0].legs.find(leg=>leg.activity==='work');
    const cycle=role==='miner'?.83:role==='farmer'?.48:.55;
    const duration=role==='miner'?miningCycleMs:2400;
    const pose=villagerPose({...plan,phase:0},leg.start+duration*cycle),site=pose.worksite;
    const effect=villageWorkActor(site,pose.cycle);
    const [x,y]=iso(site.x,site.y),sprite=villagerSprite(role,plan.variant,pose.heading,site.kind,pose.frame);
    c.save();c.setTransform(1,0,0,1,64-x,64-y);c.clearRect(x-64,y-64,128,128);
    effect.paint();
    const pixels=c.getImageData(0,0,128,128).data.filter((alpha,index)=>index%4===3&&alpha>0).length;
    c.restore();
    return {kind:site.kind,pixels,animated:sprite!==villagerSprite(role,plan.variant,pose.heading,'work',pose.frame),
      dormant:villageWorkActor(site,.05)===null};
  })`);
  assert.deepEqual(effects.map(effect=>effect.kind),['feed','harvest','mining']);
  assert(effects.every(effect=>effect.pixels>0&&effect.animated&&effect.dormant),JSON.stringify(effects));
});

test('mine and quarry workers share the full swing and release chips at impact',()=>{
  reset();
  const swing=json(`(()=>{
    const plan=villageItineraries().find(plan=>plan.role==='miner');
    const leg=plan.outings[0].legs.find(leg=>leg.worksite?.kind==='mining');
    const frames=Array.from({length:miningFrames},(_,i)=>
      villagerPose({...plan,phase:0},leg.start+(i+.5)*miningCycleMs/miningFrames).frame);
    const phase=miningImpactFrame/miningFrames;
    const angles=frames.map(miningToolAngle);
    const original=villagerActor,clock=villageClock,quarryFrames=[];
    villagerActor=(_role,_variant,pose)=>{quarryFrames.push(pose.frame);return {paint(){}};};
    try{
      for(let i=0;i<miningFrames;i++){
        villageClock=(i+.5)*miningCycleMs/miningFrames;
        quarryWorkActors({x:26,y:41,l:1,z:69});
      }
    }finally{villagerActor=original;villageClock=clock;}
    return {frames,quarryFrames,duration:miningCycleMs,before:villageWorkActor(leg.worksite,phase-.01)===null,
      after:!!villageWorkActor(leg.worksite,phase+.01),impact:angles[miningImpactFrame],
      range:Math.max(...angles)-Math.min(...angles)};
  })()`);
  assert.deepEqual(swing.frames,Array.from({length:30},(_,i)=>i));
  assert.equal(new Set(swing.quarryFrames).size,30);
  assert.equal(swing.duration,1200);
  assert(swing.before&&swing.after&&swing.impact<0&&swing.range>2);
});

test('neighbours have distinct outfits and recurring habits',()=>{
  reset();
  run("state.level=getBuilding('b3').l=9;getBuilding('b8').l=3;markWorld()");
  const villagers=json(`(()=>{
    const residents=villageItineraries().filter(plan=>plan.role==='resident');
    return residents.slice(0,4).map(plan=>({variant:plan.variant,
      habits:plan.outings.some(outing=>outing.legs.some(leg=>leg.activity===residentHabits[plan.variant][0])),
      sprite:villagerSprite('resident',plan.variant,0,'idle',0,3).cv.toDataURL()}));
  })()`);
  assert.deepEqual(villagers.map(person=>person.variant),[0,1,2,3]);
  assert(villagers.every(person=>person.habits));
  assert.equal(new Set(villagers.map(person=>person.sprite)).size,4);
});

test('resident routes follow a moved sawmill and Low graphics hides NPCs',()=>{
  reset();
  try{
    const stop=()=>json("villageItineraries().find(plan=>plan.role==='woodworker').outings[0].legs.find(leg=>leg.activity==='work').a");
    const before=stop(),target=json("findFree('lumber',getBuilding('b6').x+5,getBuilding('b6').y+3)");
    run("A.move('b6')");
    dragMovePreview(target);
    assert.deepEqual(json("[getBuilding('b6').x,getBuilding('b6').y]"),target);
    const after=stop();
    assert.notDeepEqual(after,before);
    assert(Math.hypot(after[0]-target[0]-1,after[1]-target[1]-1)<2);
    const painted=json(`(()=>{
      const paint=paintVillager,counts=[];
      try{
        for(const size of [1.25,.28]){
          scale=size;let workers=0;
          paintVillager=(...args)=>{if(args[0]===c)workers++;return paint(...args);};
          cancelAnimationFrame(renderRequest);
          draw(13000+counts.length*550);
          counts.push(workers);
        }
      }finally{paintVillager=paint;}
      return counts;
    })()`);
    assert(painted.every(value=>value>0));
    run("A.setQuality('low')");
    const paused=run('villageClock');
    assert.equal(run('villageActors(15500).length+villageActors(15900).length'),0);
    assert.equal(run('villageClock'),paused);
    const rendered=json(`(()=>{
      const guard=drawWatchtowerGuard,worker=paintVillager;
      let guards=0,workers=0;
      drawWatchtowerGuard=(...args)=>{guards++;return guard(...args);};
      paintVillager=(...args)=>{workers++;return worker(...args);};
      try{cancelAnimationFrame(renderRequest);draw(16000);}
      finally{drawWatchtowerGuard=guard;paintVillager=worker;}
      return [guards,workers];
    })()`);
    assert.deepEqual(rendered,[0,0]);
    clean();
  }finally{run("A.setQuality('high')");reset();}
});

test('villagers keep animating during a move and reroute around draft layouts',()=>{
  reset();
  const paintedAt=time=>run(`(()=>{
    const paint=paintVillager;
    let count=0;
    try{
      paintVillager=(...args)=>{if(args[0]===c)count++;return paint(...args);};
      draw(${time});
    }finally{paintVillager=paint;}
    return count;
  })()`);
  const workStop=()=>json("villageItineraries().find(plan=>plan.role==='woodworker').outings[0].legs.find(leg=>leg.activity==='work').a");
  const before=workStop();
  try{
    run("A.move('b6')");
    assert(paintedAt(14000)>0);
    const clock=run('villageClock');
    assert(paintedAt(14060)>0);
    assert(run('villageClock')>clock);
    run('A.cancelPlacement();A.enterEdit()');
    assert(paintedAt(14120)>0);
    const target=json("findFree('lumber',getBuilding('b6').x+5,getBuilding('b6').y+3)");
    run("A.move('b6')");
    assert(paintedAt(14180)>0);
    dragMovePreview(target);
    assert(paintedAt(14240)>0);
    assert.notDeepEqual(workStop(),before);
    assert(run('!editSession.dirty&&editInfo().canUndo'));
    assert.deepEqual(json("[getBuilding('b6',true).x,getBuilding('b6',true).y]"),target);
    run('A.undo()');
    assert.deepEqual(workStop(),before);
  }finally{reset();}
});

test('each retained Headquarters, Residence and production model renders distinct artwork',()=>{
  const counts=json(`['hq','cottage','mine','lumber','quarry','ironmine'].map(type=>{
    const cap=buildingLevelCap(type);
    const models=Array.from({length:cap},(_,i)=>modelSprite(type,i+1,'full',2,{},null).cv.toDataURL());
    return {type,cap,unique:new Set(models).size};
  })`);
  for(const {type,cap,unique} of counts)assert.equal(unique,cap,type);
});

test('offshore islets and the stone ruin are scenery and foliage wind is gentle',()=>{
  reset();
  const props=json("sceneObjects().filter(o=>o.type==='offshoreIslet'||o.type==='seaRuin').map(o=>({type:o.type,decor:o.decor,land:land(Math.floor(o.x),Math.floor(o.y))}))");
  assert.equal(props.filter(o=>o.type==='offshoreIslet'&&o.decor&&o.land===0).length,4);
  assert.equal(props.filter(o=>o.type==='seaRuin'&&o.decor&&o.land===2).length,1);
  assert(run("Array.from({length:50},(_,i)=>foliageBend('palm',3,5,i*1000)).every(bend=>Math.abs(bend)<=.011)"));
  assert.notEqual(run("foliageBend('tree',3,5,0)"),run("foliageBend('tree',3,5,4000)"));
  assert(run("modelSprite('farm',25,'crops').faceCount>0"));
});

test('tapping an occupied berth selects its craft and the pier stays clear',()=>{
  reset();run('visitHarbour()');
  const dock=json('(()=>{const [x,y]=iso(harbourApproach.x+1.9,harbourApproach.y);return [width/2+(x+camera.x)*scale,height/2+(y+camera.y-16)*scale]})()');
  tap(dock);
  assert.equal(run('__ui.last'),null);
  const marker=json('(()=>{const [x,y]=berthMarkerPosition(harbourBerths[2]);return [width/2+(x+camera.x)*scale,height/2+(y+camera.y)*scale]})()');
  run('__ui.last=null');
  tap(marker);
  assert.equal(run('__ui.last'),null);
  assert.equal(run('selection'),null);
  assert.equal(run('state.landingCraft.length'),0);
  run('__ui.last=null');
  const before=json('camera');
  pointer('pointerdown',...marker,1);pointer('pointermove',marker[0]+28,marker[1]+10,1);pointer('pointerup',marker[0]+28,marker[1]+10,1);
  assert.notDeepEqual(json('camera'),before);
  assert.equal(run('__ui.last'),null);
  assert(run("A.build('landingCraft')"));
  const buildMarker=json('(()=>{const [x,y]=berthMarkerPosition(harbourBerths[0]);return [width/2+(x+camera.x)*scale,height/2+(y+camera.y)*scale]})()');
  tap(buildMarker);
  assert.deepEqual(json('__ui.last'),{kind:'craft',id:1});
  reset();
});

test('each eligible landing craft has a tappable upgrade sign on its dock',()=>{
  reset();
  run(`state.level=getBuilding('b3').l=20;
    state.res.wood=10000;
    state.landingCraft=harbourBerths.map(({id})=>({berth:id,l:1}));
    visitHarbour();UI.hideSelection();`);
  const signs=json(`harbourBerths.map(berth=>{
    const sign=harbourUpgradeSign(berth,builderInfo().free);
    if(!sign)return null;
    return {status:sign.status,point:[width/2+(sign.x+camera.x)*scale,
      height/2+(sign.y-14*upgradeSignScale()+camera.y)*scale]};
  })`);
  assert.deepEqual(signs.map(sign=>sign?.status),Array(8).fill('ready'));
  const wood=run('state.res.wood');
  for(const [index,sign] of signs.entries()){
    tap(sign.point);
    assert.deepEqual(json('__ui.last'),{kind:'craft',id:index+1});
  }
  assert.equal(run('state.res.wood'),wood);
  assert(run('state.landingCraft.every(craft=>!craft.buildEndsAt)'));
  run('state.res.wood=0');
  assert.equal(run('harbourUpgradeSign(harbourBerths[0],1).status'),'unaffordable');
  assert(run('!harbourUpgradeSign(harbourBerths[0],0)'));
  run('state.landingCraft[0].buildEndsAt=Date.now()+60000');
  assert(run('!harbourUpgradeSign(harbourBerths[0],1)'));
  assert(run('!!harbourJobMarker(1,Date.now())'));
  run("state.level=getBuilding('b3').l=1");
  assert(run('!harbourUpgradeSign(harbourBerths[1],1)'));
  reset();
});

test('both vessel refits keep their countdown and progress at the harbour after deselection',()=>{
  reset();
  run(`(()=>{
    const buildEndsAt=Date.now()+87000;
    state.landingCraft=[{berth:1,l:1,upgradeTo:2,buildEndsAt,jobDuration:120000}];
    state.gunboat={l:1,upgradeTo:2,buildEndsAt,jobDuration:180000};
    visitHarbour();UI.hideSelection();
  })()`);
  const badges=json(`(()=>{
    const original=drawConstructionProgressBadge,drawn=[];
    drawConstructionProgressBadge=(x,y,label,progress,size)=>{
      drawn.push({label,progress,point:[width/2+(x+camera.x)*scale,height/2+(y-5*size+camera.y)*scale]});
      return original(x,y,label,progress,size);
    };
    try{drawHarbourMarkers(Date.now());}finally{drawConstructionProgressBadge=original;}
    return drawn;
  })()`);
  assert.equal(badges.length,2);
  assert(badges.every(badge=>badge.label==='Upgrading · 1m 27s'));
  assert(badges[0].progress>0&&badges[0].progress<badges[1].progress);
  tap(badges[0].point);
  assert.deepEqual(json('__ui.last'),{kind:'craft',id:1});
  tap(badges[1].point);
  assert.deepEqual(json('__ui.last'),{kind:'craft',id:'gunboat'});
  run('advanceSimulation(Date.now()+88000)');
  assert(run("!harbourJobMarker(1,Date.now())&&!harbourJobMarker('gunboat',Date.now())"));
  reset();
});

test('every raid landing craft hull fits inside a single approach lane',()=>{
  const width=json(`Array.from({length:landingCraftMaxLevel},(_,i)=>i+1).map(level=>
    Math.max(...[false,true].map(ramp=>{
      const cross=mesh('landingCraft',level,{rotation:3,ramp}).flatMap(face=>face.p.map(point=>point[0]));
      return (Math.max(...cross)-Math.min(...cross))*.52;
    })))`);
  assert(Math.max(...width)<.91,'Adjacent rally berths leave a gap even at max level');
});

test('the pier, gunboat and landing craft follow separate visual upgrades',()=>{
  reset();run("A.build('landingCraft')");
  assert.equal(run("sceneObjects().filter(o=>o.type==='harbourPier').length"),2);
  assert(run('harbourBerths.every(b=>land(Math.floor(b.x),Math.floor(b.y))===0)'));
  const berthClear=run(`(()=>{const {x,y}=harbourShipBerth;
    if(!Array.from({length:6},(_,i)=>x+i).every(column=>land(Math.floor(column),Math.floor(y))===0))return false;
    return gunboatModelMilestones.every((_,i)=>{
      const tier=i+1;
      const model=mesh('harbourBoat',tier).flatMap(face=>face.p);
      const [boatLength,beam]=harbourBoatDimensions[tier-1];
      return Math.max(...model.map(p=>p[0]))>=boatLength*.98&&model.every(([px,py])=>
        Math.abs(py)<=beam*.55&&!harbourDecks().some(deck=>
          x+px*buildingVisualScale>=deck.x+deck.left-.30&&x+px*buildingVisualScale<=deck.x+deck.right+.30&&
          y+py*buildingVisualScale>=deck.y+deck.back-.30&&y+py*buildingVisualScale<=deck.y+deck.front+.30));
    });
  })()`);
  assert(berthClear,'The cutter points across the dock and clears the pier at every tier');
  assert(run("modelSprite('landingCraft').faceCount>300"));
  const rampPoses=json(`(()=>{
    const bow=options=>mesh('landingCraft',1,options).reduce((x,face)=>Math.min(x,...face.p.map(point=>point[0])),Infinity);
    const raisedBow=mesh('landingCraft',1).flatMap(face=>face.p).filter(([x])=>x<.27);
    const raised=modelSprite('landingCraft',1,'full',3,{rotation:3});
    const lowered=modelSprite('landingCraft',1,'full',3,{rotation:3,ramp:true});
    return {
      raisedFaces:raised.faceCount,loweredFaces:lowered.faceCount,
      height:Math.max(...raisedBow.map(point=>point[2])),
      openReach:bow({})-bow({ramp:true}),distinct:raised.cv.toDataURL()!==lowered.cv.toDataURL()
    };
  })()`);
  assert(rampPoses.raisedFaces>1000&&rampPoses.loweredFaces>1000);
  assert(rampPoses.height>=.68&&rampPoses.height<=.74,'The closed ramp tops out just above the side rails');
  assert(rampPoses.openReach>.25&&rampPoses.distinct,'The lowered ramp still reaches forward');
  assert(run(`(()=>{
    const berth=harbourBerths[0],now=Date.now();
    const job={berth:berth.id,buildEndsAt:now+60000,jobDuration:120000};
    const finished=harbourCraftView({berth:berth.id,l:1},0,now);
    const building=harbourCraftView(job,0,now);
    const refit={...job,upgradeTo:2},upgrade=harbourCraftView(refit,0,now);
    const [,worldY]=iso(berth.x,berth.y),[,markerY]=berthMarkerPosition(berth,refit);
    const completed=harbourCraftView({berth:berth.id,l:2},0,now);
    return building.model!==finished.model&&upgrade.model===finished.model&&upgrade.roll===finished.roll&&
      markerY<worldY+finished.model.y&&completed.model!==finished.model;
  })()`));
  const tiers=json(`[[1,1],[15,1],[15,8],[15,9],[15,10],[15,13]].map(([hq,gunboat])=>{
    state.level=getBuilding('b3').l=hq;
    state.gunboat.l=gunboat;
    markWorld();
    const tier=harbourTier();
    const dock=sceneObjects().find(o=>o.type==='harbourPier').l;
    const craft=harbourCraftView({berth:1,l:1},0,Date.now()).model.w;
    const boat=harbourBoatView(0,currentGunboatTier()).model.w;
    return {tier,dock,craft,boat};
  })`);
  assert.deepEqual(tiers.map(t=>[t.tier,t.dock]),[[1,1],[1,1],[1,1],[2,2],[2,2],[3,3]]);
  assert.equal(tiers[0].boat,tiers[1].boat,'Headquarters level alone does not change the Gunboat');
  assert(tiers[0].boat<tiers[2].boat&&tiers[2].boat===tiers[3].boat,'Completing level 9 changes the pier while the Gunboat retains its level 8 hull');
  assert(tiers[3].boat<tiers[4].boat&&tiers[4].boat<tiers[5].boat);
  assert(run(`(()=> {
    const refits=gunboatModelMilestones.map(level=>modelSprite('harbourBoat',gunboatModelTier(level)));
    return refits.length===8&&refits.every((sprite,index)=>!index||sprite.w>refits[index-1].w);
  })()`),'Every Gunboat refit has a longer silhouette');
  assert(tiers.every(t=>t.craft===tiers[0].craft));
  assert.deepEqual(json(`(()=>{
    const now=Date.now(),dock=()=>sceneObjects().find(o=>o.type==='harbourPier').l;
    Object.assign(state.gunboat,{l:8,upgradeTo:9,buildEndsAt:now+60000});
    markWorld();
    const before=dock();
    advanceSimulation(now+60000);
    return [before,dock()];
  })()`),[1,2]);
  const refits=json(`[1,2,5,9,13,17,21,25].map(level=>{
    const model=modelSprite('landingCraft',level);
    return {tier:landingCraftHullTier(level),width:model.w,image:model.cv.toDataURL()};
  })`);
  assert.deepEqual(refits.map(refit=>refit.tier),[0,1,2,3,4,5,6,7]);
  assert(refits.at(-1).width>refits[0].width*1.23,'The last refit has a substantially larger hull');
  assert.equal(new Set(refits.map(({image})=>image)).size,refits.length);
  assert(run(`[1,2,5,9,13,17,21,25].every(level=>{
    const closed=mesh('landingCraft',level),open=mesh('landingCraft',level,{ramp:true});
    const bow=faces=>Math.min(...faces.flatMap(face=>face.p.map(point=>point[0])));
    return bow(open)<bow(closed)-.05&&closed.some(face=>face.statusLight)&&open.some(face=>face.statusLight);
  })`),'Every hull retains the working ramp and status lights');
  assert(run("landingTroopSprite('tank').faceCount>1500"));
  assert.equal(run("new Set(Object.entries(landingTroops).map(([type,troop])=>troop.artwork??landingTroopSprite(type,0,4).cv.toDataURL())).size"),
    run('Object.keys(landingTroops).length'));
  assert.notDeepEqual(json('harbourCraftMotion(1,0)'),json('harbourCraftMotion(1,3400)'));
  assert(run('Array.from({length:50},(_,i)=>harbourCraftMotion(1,i*240)).every(p=>Math.abs(p.lift)<1.7&&Math.abs(p.roll)<=.011)'));
  const animated=run('ambientMotion');
  run('ambientMotion=false');assert.deepEqual(json('harbourCraftMotion(1,3400)'),{lift:0,roll:0});
  run('ambientMotion='+animated+';advanceSimulation(Date.now()+landingCraftSeconds*1000)');
  run('state.res.gold=0;state.archipelago.villages.driftwood.stock=499;delivery=null');
  assert.equal(run('harbourActors(3000).length'),4);
  assert.equal(run('shownResourceBoat'),null);
  run('state.archipelago.villages.driftwood.stock=500');
  assert.equal(run('harbourActors(4000,Date.now()+1000).length'),5);
  assert(run("shownResourceBoat.keys.includes('gold')"),'Village gold arrives on the fifth boat');
  game.frame(7700);
  reset();
});

test('holding either boat target inspects cargo without collecting on release or dismissal',()=>{
  reset();
  run('state.res.gold=0;state.archipelago.villages.driftwood.stock=1250;visitResourceBoat();harbourActors(performance.now())');
  const [marker,hull]=json('[shownResourceBoat.marker,shownResourceBoat].map(p=>[width/2+(camera.x+p.x)*scale,height/2+(camera.y+p.y)*scale])');
  for(const target of [marker,hull]){
    pointer('pointerdown',...target);
    game.tick(450);
    pointer('pointerup',...target);
    game.tick(1500);
    assert(run("cargoPreview.rows.textContent.includes('1,250')"));
    run("cargoPreview.panel.querySelector('button').onclick({detail:1})");
    assert(run('!!cargoPreview&&state.res.gold===0'),'release click must not collect');
    tap(hull);
    assert(run('!cargoPreview&&state.res.gold===0&&islandCargo().totals.gold===1250'));
    clean();
  }
  pointer('pointerdown',...marker);
  pointer('pointercancel',...marker);
  game.tick(450);
  assert(run('!cargoPreview&&state.res.gold===0'));
  tap(marker);
  assert(run('state.res.gold===1250'));
  reset();
});

test('the harbour grows with occupied berths and its walkways meet edge to edge',()=>{
  reset();
  const layouts=json(`(()=>{
    getBuilding('b3').l=state.level=25;
    return [0,1,2,3,4,5,6,7,8].map(count=>{
      state.landingCraft=harbourBerths.slice(0,count).map(({id})=>({berth:id,l:1}));
      const decks=harbourDecks(),rects=decks.map(({x,y,left,right,back,front})=>[x+left,x+right,y+back,y+front]);
      const overlaps=rects.some(([left,right,back,front],i)=>rects.slice(i+1).some(([a,b,c,d])=>
        Math.min(right,b)-Math.max(left,a)>.001&&Math.min(front,d)-Math.max(back,c)>.001));
      const slotDecks=harbourBerths.slice(0,count).every(slot=>decks.some(dock=>
        dock.type==='harbourPier'&&dock.x===slot.pierX&&dock.y===slot.y));
      return {decks:decks.map(dock=>dock.type),overlaps,slotDecks};
    });
  })()`);
  assert.deepEqual(layouts.map(layout=>layout.decks.length),[3,4,5,8,9,10,12,13,14]);
  assert(layouts.every(layout=>!layout.overlaps&&layout.slotDecks));
  assert(layouts.slice(0,3).every(layout=>!layout.decks.includes('harbourLink')));
  assert(layouts.at(-1).decks.includes('harbourEnd'));
});

test('docked craft raise the ramp and switch to green only when their squad is full',()=>{
  reset();
  const docked=json(`[1,12,25].map(level=>{
    const empty={l:level},full={l:level,squad:{type:'infantry',count:landingDeckCapacity(level)}};
    const partial={...full,squad:{...full.squad,count:full.squad.count-1}};
    const heavy={l:level,squad:{type:'gunner',count:landingSquadCapacity('gunner',level)}};
    const red=modelSprite('landingCraft',level,'full',0,{ramp:true,lights:'red'});
    const redClosed=modelSprite('landingCraft',level,'full',0,{lights:'red'});
    const green=modelSprite('landingCraft',level,'full',0,{ramp:false,lights:'green'});
    const rampDown={ramp:true};
    const bow=options=>mesh('landingCraft',level,options).reduce((x,face)=>Math.min(x,...face.p.map(p=>p[0])),Infinity);
    const stern=mesh('landingCraft',level).reduce((x,face)=>Math.max(x,...face.p.map(p=>p[0])),-Infinity);
    return {
      missingCrew:red===dockedLandingCraftModel(empty)&&red===dockedLandingCraftModel(partial),
      fullSquad:green===dockedLandingCraftModel(full)&&green===dockedLandingCraftModel(heavy),
      distinctStates:redClosed.cv.toDataURL()!==green.cv.toDataURL(),
      openRamp:bow(rampDown)<bow({})-.05,
      setback:harbourBerths.every(berth=>berth.x>berth.pierX+1.45)&&harbourBerths[0].x+stern<harbourPierX
    };
  })`);
  for(const [index,checks] of docked.entries())
    for(const [check,passed] of Object.entries(checks))assert(passed,'Harbour tier '+(index+1)+': '+check);
  assert(run(`(()=>{
    const craft={l:1,squad:{type:'infantry',count:5}},squad=craft.squad;
    const crew=craftSquadSprites(squad,1);
    squad.count--;
    return crew.length===5&&crew.at(-1).x<projectModel([2,0,0])[0]&&
      craftSquadSprites(squad,1).length===4&&
      dockedLandingCraftModel(craft)===dockedLandingCraftModel({l:1});
  })()`),'A full utility craft keeps its rear row forward of the lights and updates after a casualty');
  const closing=json(`[1,12,25].map(level=>{
    const craft={berth:1,l:level,squad:{type:'infantry',count:landingDeckCapacity(level)}};
    const now=performance.now(),wallNow=Date.now();
    beginLandingRampClose(craft);
    const started=landingRampClosings.get(craft);
    const open=dockedLandingCraftModel(craft,0),closed=dockedLandingCraftModel(craft);
    const initial=harbourCraftView(craft,now,wallNow).model;
    const middle=harbourCraftView(craft,started+landingRampCloseMs/2,wallNow).model;
    const finished=harbourCraftView(craft,started+landingRampCloseMs+1,wallNow).model;
    return {open:initial===open,intermediate:middle!==open&&middle!==closed,closed:finished===closed,
      cleared:!landingRampClosings.has(craft)};
  })`);
  for(const [index,checks] of closing.entries())
    for(const [check,passed] of Object.entries(checks))assert(passed,'Ramp tier '+(index+1)+': '+check);
  const scaffoldFree=run(`[0,1,2,3].every(step=>{
    const hull=mesh('landingCraft',1,{ramp:true,lights:'red'});
    const construction=step===3?hull:partialStructure(hull,[-.02,.34,.75][step]);
    return landingConstructionSprite(step).faceCount===construction.length+siteProp('siteSupplies',0,0).length;
  })`);
  assert(scaffoldFree,'Landing craft construction adds only supplies to each hull stage');
  reset();
});

test('docked infantry pack two and three abreast with every indicator pixel clear',()=>{
  const decks=json(`Array.from({length:landingCraftMaxLevel},(_,i)=>i+1).map(level=>{
    const count=landingDeckCapacity(level),craft={l:level,squad:{type:'infantry',count}};
    const crew=craftSquadSprites(craft.squad,level),hull=dockedLandingCraftModel(craft),light=hull.statusLights;
    const columns=Math.max(...crew.map(seat=>crew.filter(other=>other.along===seat.along).length));
    const modelCanvas=document.createElement('canvas');
    modelCanvas.width=hull.cv.width;modelCanvas.height=hull.cv.height;
    const ctx=modelCanvas.getContext('2d'),r=hull.ratio;
    ctx.drawImage(hull.cv,0,0);
    ctx.setTransform(r,0,0,r,-hull.x*r,-hull.y*r);
    for(const seat of crew)paintVillager(ctx,deckTroopSprite(seat.type),seat.x,seat.y,seat.size,1,true);
    const x=Math.round((light.x-hull.x)*r),y=Math.round((light.y-hull.y)*r);
    const expected=light.cv.getContext('2d').getImageData(0,0,light.cv.width,light.cv.height).data;
    const covered=()=>{
      const pixels=ctx.getImageData(x,y,light.cv.width,light.cv.height).data;
      let count=0;
      for(let i=0;i<expected.length;i+=4)if(expected[i+3]&&[0,1,2].some(c=>pixels[i+c]!==expected[i+c]))count++;
      return count;
    };
    const dockedOverlap=covered();
    ctx.fillStyle='#000';ctx.fillRect(light.x,light.y,light.w,light.h);
    const obscured=covered();
    paintLandingCraftLights(ctx,hull,0,0);
    return {count:crew.length,columns,dockedOverlap,obscured,restored:covered()===0};
  })`);
  assert.deepEqual([2,8,13,19,25].map(level=>[decks[level-1].count,decks[level-1].columns]),[[6,2],[12,2],[17,3],[23,3],[29,3]]);
  assert(decks.every(deck=>deck.dockedOverlap===0&&deck.obscured>0&&deck.restored));
});

const report={kind:'Actual v11 native Canvas render/hit/pointer handlers with recording UI adapter; not browser/touch-device compatibility',sources:files.map(file=>({file,sha256:createHash('sha256').update(read(file)).digest('hex')})),passed:results.filter(x=>x.ok).length,failed:results.filter(x=>!x.ok).length,results};const output=path.join(root,'tests/v11-pointer-results.json');fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.passed,failed:report.failed,report:output}));process.exitCode=report.failed?1:0;
