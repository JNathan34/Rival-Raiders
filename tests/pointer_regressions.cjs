#!/usr/bin/env node
/* Actual v11 canvas renderer, hit masks, transforms and pointer handlers.
 * UI is a recording adapter. Native Canvas + DOM-lite does not replace a real
 * touch/browser test; assertions exercise the shipped gesture algorithms. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {loadGame}=require('./local_game_harness.cjs');const root=path.resolve(__dirname,'..'),src=path.join(root,'src');
const files=['game-core.js','building-models.js','nature-models.js','coastal-models.js','wildlife-models.js','harbour-models.js','tank-model.js','raider-models.js','construction-models.js','model-renderer.js','environment.js','water-details.js','wildlife.js','construction.js','harbour.js','villager-troop-parts.js','villager-models.js','villagers.js','render-loop.js','ui-icons.js','game-actions.js','daily-quests.js','game-audio.js','archipelago.js','headquarters-progression.mjs','player-progression.mjs','raider-roster.mjs','mine-rules.mjs','defense-stats.mjs'];
const sourceTexts=Object.fromEntries(files.map(name=>[name,fs.readFileSync(path.join(src,name),'utf8')]));const read=name=>sourceTexts[name];
const adapter=`const __ui={last:null,modal:null,toasts:[]};const UI={init(){},updateHUD(){},updatePlacement(){},updateEditToolbar(){},closeCatalog(){},hideSelection(){__ui.last=null},selectBuilding(b){this.showBuilding(b)},selectObstacle(n){this.showObstacle(n)},showBuilding(b){__ui.last={kind:'building',id:b?.id}},showObstacle(n){__ui.last={kind:'obstacle',id:n?.id}},showArmy(){},selectLandingCraft(id){__ui.last={kind:'craft',id}},refreshSelection(){},toast(s){__ui.toasts.push(s)},closeModal(){__ui.modal=null},modal(title,html,buttons){__ui.modal={title,html,buttons}},isModalOpen(){return !!__ui.modal},isCatalogOpen(){return false}};`;
const engine=files.slice(1,files.indexOf('ui-icons.js')).map(read).join('\n'),script=read('game-core.js').replace('/*__HEADQUARTERS_PROGRESSION__*/',read('headquarters-progression.mjs').replace(/^export /gm,'')).replace('/*__MINE_RULES__*/',read('mine-rules.mjs').replace(/^export /gm,'')).replace('/*__DEFENSE_STATS__*/',read('defense-stats.mjs').replace(/^export /gm,'')).replace('/*__PLAYER_PROGRESSION__*/',read('player-progression.mjs').replace(/^export /gm,'')).replace('/*__RAIDER_ROSTER__*/',read('raider-roster.mjs').replace(/^export /gm,'')).replace('/*__ELEMENTAL_STATUES__*/',fs.readFileSync(path.join(src,'elemental-statues.js'),'utf8')).replace('/*__AUDIO_ENGINE__*/',read('game-audio.js')).replace('/*__DAILY_QUESTS__*/',read('daily-quests.js')).replace('/*__ARCHIPELAGO__*/',read('archipelago.js')).replace('/*__VISUAL_ENGINE__*/',engine).replace('/*__UI_ENGINE__*/',read('ui-icons.js')+'\n'+adapter).replace('/*__ACTIONS__*/',read('game-actions.js'));
const packagedGame=fs.readFileSync(path.join(root,'dist/frontier-gameplay-v11.html'),'utf8');
const materialIconSheet=packagedGame.match(/<svg id="material-icon-sheet"[^>]*>[\s\S]*?<\/svg>/)?.[0]||'';
const html='<body>'+materialIconSheet+'<canvas id="water"></canvas><canvas id="landscape"></canvas><canvas id="world"></canvas><div id="loading"><i id="loadProgress"></i></div><script>'+script+'</script></body>';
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
  assert.deepEqual(counts,[[12,6,1],[12,6,1]]);
});

test('tap selects the visible model without moving it or spending',()=>{reset();const id='b9',before=json('state'),p=point(id);tap(p);assert.equal(run('activeB.id'),id);assert.equal(run('__ui.last.kind'),'building');assert.deepEqual(json('state'),before);clean();return {building:id,screen:p}});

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
  const bubbles=json(`(()=>{
    const original=drawResourceBubble,results=[];
    try{
      for(const [type,info] of Object.entries(types)){
        if(!info.yield)continue;
        for(const l of [1,buildingLevelCap(type)]){
          const building={...getBuilding('b6'),type,l},limit=Math.ceil(producerCapacity(type,l)/10),drawn=[];
          drawResourceBubble=(_x,_y,resource)=>drawn.push(resource);
          building.storedYield=limit-1;
          drawInteractionOverlay(performance.now(),[{building}]);
          const before=drawn.splice(0);
          building.storedYield=limit;
          drawInteractionOverlay(performance.now(),[{building}]);
          results.push({type,l,limit,before,drawn,expected:info.yield});
        }
      }
    }finally{drawResourceBubble=original;}
    return results;
  })()`);
  for(const {before,drawn,expected} of bubbles){
    assert.deepEqual(before,[]);
    assert.deepEqual(drawn,[expected]);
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

test('Move action followed by a tap places the building immediately',()=>{reset();const id='b9',before=json('state'),p=freeTile('tower',`getBuilding('${id}')`);run(`A.move('${id}')`);tap(tilePoint(...p));assert.equal(run('selection'),null);assert.deepEqual(json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),p);assert.deepEqual(json('state.res'),before.res);clean()});

test('a selected building previews during drag and commits on release',()=>{
  reset();const id='b9',start=json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),stock=json('state.res'),p=point(id),to=freeTile('tower',`getBuilding('${id}')`);
  const [sx,sy]=tilePoint(...start),[tx,ty]=tilePoint(...to),end=[p[0]+tx-sx,p[1]+ty-sy];
  tap(p);pointer('pointerdown',...p);pointer('pointermove',...end);assert.equal(run('moving.id'),id);
  assert.deepEqual(json('pending'),to);assert.deepEqual(json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),start);
  pointer('pointerup',...end);assert.equal(run('selection'),null);
  assert.deepEqual(json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),to);
  assert.deepEqual(json('state.res'),stock);clean();
});

test('layout drag commits only to draft and supports undo',()=>{reset();run('A.enterEdit()');const id='b9',b=json(`getBuilding('${id}')`),p=point(id),dest=freeTile('tower',`getBuilding('${id}')`),delta=run(`(()=>{const a=iso(${b.x},${b.y}),b=iso(${dest[0]},${dest[1]});return [(b[0]-a[0])*scale,(b[1]-a[1])*scale]})()`),before=json('state');pointer('pointerdown',...p);pointer('pointermove',p[0]+delta[0],p[1]+delta[1]);pointer('pointerup',p[0]+delta[0],p[1]+delta[1]);assert.equal(run('selection'),null);assert.deepEqual(json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),dest);assert.deepEqual(json('state'),before);run('A.undo()');assert.deepEqual(json(`[getBuilding('${id}').x,getBuilding('${id}').y]`),[b.x,b.y]);clean();return {draftDestination:dest}});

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

test('holding a farm to move it keeps its detail and paints placement guides below scenery',()=>{
  reset();
  const p=point('b8');
  pointer('pointerdown',...p);
  game.tick(360);
  assert.equal(run('moving.type'),'farm');
  try{
    const passes=json(`(()=>{
      const result=[],grid=drawPlacementGrid,footprint=drawPlacementFootprint,model=drawObjectModel;
      drawPlacementGrid=ctx=>{result.push(['grid',ctx===sc]);grid(ctx);};
      drawPlacementFootprint=ctx=>{result.push(['footprint',ctx===sc]);footprint(ctx);};
      drawObjectModel=(o,...args)=>{if(o.building?.id===moving.id)result.push(['farm',o.alpha,args[1]!==null]);return model(o,...args);};
      try{screenLandscapeKey='';cancelAnimationFrame(renderRequest);draw(9200);}
      finally{drawPlacementGrid=grid;drawPlacementFootprint=footprint;drawObjectModel=model;}
      return result;
    })()`);
    assert.deepEqual(passes,[['grid',true],['footprint',true],['farm',1,true]]);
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

test('building footprints sit at grade, with thin plates under industrial models and earth under the quarry',()=>{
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
      earth:alpha('cottage',1),beforePlate:alpha('cottage',industrial-1),afterPlate:alpha('cottage',industrial),
      quarry:alpha('quarry',buildingLevelCap('quarry')),decoration:alpha('fountain',1),wall:alpha('wall',8),
      plateFits:plate.every(([x,y,z])=>x>0&&x<2&&y>0&&y<2&&z>=0&&z<.025),
      floor,cornerHit:modelHit('cottage',x,y,1,a+corner[0],b+corner[1]),
      previewHasPlate:modelSprite('cottage',industrial,buildingPreviewMode('cottage',industrial),2,{},null).faceCount>
        buildingMesh('cottage',industrial).length
    };
  })()`);
  assert(ground.earth>0&&ground.earth<80);
  assert(ground.beforePlate===ground.earth&&ground.afterPlate===255);
  assert(ground.quarry>0&&ground.quarry<80);
  assert(ground.decoration===0&&ground.wall===0);
  assert(ground.plateFits&&ground.previewHasPlate);
  assert(ground.floor<.015&&!ground.cornerHit);
});

test('a real building job shows four stages and crew in both scenery modes',()=>{
  reset();
  const [x,y]=freeTile('cottage');
  try{
    run(`state.level=getBuilding('b3').l=3;A.build('cottage');pending=[${x},${y}];A.confirm();[camera.x,camera.y]=iso(${x+1},${y+1}).map(n=>-n)`);
    const trace=json(`(()=>{
      const b=state.buildings.find(b=>b.buildEndsAt),o=sceneObjects().find(o=>o.building===b);
      const stages=[0,.24,.55,.92].map(f=>buildingPhase(b,b.jobStartedAt+b.jobDuration*f).step);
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
      return {stages,results,unchanged:JSON.stringify(saved)===JSON.stringify(state),
        stops:first.activity==='hammer'&&walking.activity==='walk'&&walking.x!==first.x,
        climbs:climbing.activity==='climb'&&climbing.deck>0&&climbing.deck<.75*.76,
        variants:new Set(sprites.map(m=>m.cv)).size};
    })()`);
    assert.deepEqual(trace.stages,[0,1,2,3]);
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

test('the Radar dish sweeps while its control room stays fixed',()=>{
  const radar=json(`(()=>{
    const o={type:'radar',l:1,x:30,y:30},previous=ambientMotion;
    try{
      ambientMotion=true;
      const neutral=scanningSprite(o,0),turned=scanningSprite(o,4500);
      const base=buildingMesh('radar'),sweep=buildingMesh('radar',1,{yaw:.59});
      const changed=base.map((face,index)=>JSON.stringify(face.p)!==JSON.stringify(sweep[index].p));
      ambientMotion=false;
      return {sweeps:neutral.cv.toDataURL()!==turned.cv.toDataURL(),pauses:scanningSprite(o,4500)===neutral,
        moving:changed.some(Boolean),baseFixed:base.every((face,index)=>face.p.some(p=>p[2]>.9)||!changed[index])};
    }finally{ambientMotion=previous;}
  })()`);
  assert.deepEqual(radar,{sweeps:true,pauses:true,moving:true,baseFixed:true});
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

test('actual drag creates a wall preview but never spends until confirmation',()=>{reset();const line=json("(()=>{for(let y=25;y<39;y++)for(let x=25;x<36;x++){const a=[[x,y],[x+1,y],[x+2,y]];if(a.every(([u,v])=>canPlace('wall',u,v)))return a;}return null})()");assert(line);const before=json('state');run("A.build('wall')");const a=tilePoint(...line[0]),b=tilePoint(...line[2]);pointer('pointerdown',...a);pointer('pointermove',...b);pointer('pointerup',...b);assert.deepEqual(json('placement.path'),line);assert.deepEqual(json('state'),before);assert.equal(run('placementInfo().count'),3);assert(run('A.confirm()'));assert.equal(run('state.buildings.length'),before.buildings.length+3);run('A.cancelPlacement()');clean();return {line}});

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

test('the watchtower guard stands at the modelled deck height behind foreground parts',()=>{
  const views=json(`(()=>{
    const samples=[],o={type:'tower',x:30,y:30};
    const ctx=watchGuardContext,alpha=()=>{
      const data=ctx.getImageData(0,0,watchGuardLayer.width,watchGuardLayer.height).data;
      let total=0;for(let i=3;i<data.length;i+=4)total+=data[i];return total;
    };
    for(const level of [1,6,12,19,25]){
      o.l=level;
      const pose=watchtowerPose(1000,o.x,o.y),[,origin]=iso(o.x,o.y);
      const deck=watchtowerDeckHeight(level);
      ctx.clearRect(watchGuardLeft,watchGuardTop,watchGuardWidth,watchGuardHeight);
      paintWatchtowerGuard(ctx,pose,level>=16?1:0);
      const raw=alpha(),bounds=drawWatchtowerGuard(1000,o);
      const anchored=Math.abs(bounds[1]-(origin+projectModel([pose.x,pose.y,deck])[1]+watchGuardTop))<1e-7;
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

test('working villagers use their mill, crop row and mine to produce visible effects',()=>{
  reset();
  const effects=json(`['woodworker','farmer','miner'].map(role=>{
    const plan=villageItineraries().find(plan=>plan.role===role);
    const leg=plan.outings[0].legs.find(leg=>leg.activity==='work');
    const cycle=role==='miner'?.83:role==='farmer'?.48:.55;
    const pose=villagerPose({...plan,phase:0},leg.start+2400*cycle),site=pose.worksite;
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

test('resident routes follow a moved sawmill and Low graphics hides NPCs',()=>{
  reset();
  try{
    const stop=()=>json("villageItineraries().find(plan=>plan.role==='woodworker').outings[0].legs.find(leg=>leg.activity==='work').a");
    const before=stop(),target=json("findFree('lumber',getBuilding('b6').x+5,getBuilding('b6').y+3)");
    run("A.move('b6')");
    tap(tilePoint(...target));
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
    tap(tilePoint(...target));
    assert(paintedAt(14240)>0);
    assert.notDeepEqual(workStop(),before);
    assert(run('editSession.dirty'));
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
  run(`state.level=getBuilding('b3').l=8;
    state.res.wood=10000;
    state.landingCraft=harbourBerths.map(({id})=>({berth:id,l:1}));
    visitHarbour();UI.hideSelection();`);
  const signs=json(`harbourBerths.map(berth=>{
    const sign=harbourUpgradeSign(berth,builderInfo().free);
    if(!sign)return null;
    return {status:sign.status,point:[width/2+(sign.x+camera.x)*scale,
      height/2+(sign.y-14*upgradeSignScale()+camera.y)*scale]};
  })`);
  assert.deepEqual(signs.map(sign=>sign?.status),['ready','ready','ready','ready']);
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
  assert(badges.every(badge=>badge.label==='Refit · 1m 27s'));
  assert(badges[0].progress>0&&badges[0].progress<badges[1].progress);
  tap(badges[0].point);
  assert.deepEqual(json('__ui.last'),{kind:'craft',id:1});
  tap(badges[1].point);
  assert.deepEqual(json('__ui.last'),{kind:'craft',id:'gunboat'});
  run('advanceSimulation(Date.now()+88000)');
  assert(run("!harbourJobMarker(1,Date.now())&&!harbourJobMarker('gunboat',Date.now())"));
  reset();
});

test('the pier and both boats change models at Headquarters levels four and eight',()=>{
  reset();run("A.build('landingCraft')");
  assert.equal(run("sceneObjects().filter(o=>o.type==='harbourPier').length"),9);
  assert(run('harbourBerths.every(b=>land(Math.floor(b.x),Math.floor(b.y))===0)'));
  const berthClear=run(`(()=>{const {x,y,length}=harbourShipBerth;
    if(length<5||!Array.from({length:6},(_,i)=>x+i).every(column=>land(Math.floor(column),Math.floor(y))===0))return false;
    return [1,2,3].every(tier=>{
      const model=mesh('harbourBoat',tier).flatMap(face=>face.p);
      const [boatLength,beam]=harbourBoatDimensions[tier-1];
      return Math.max(...model.map(p=>p[0]))>=boatLength*.98&&model.every(([px,py])=>
        Math.abs(py)<=beam*.55&&!harbourDocks.some(dock=>
          x+px>=dock.x&&x+px<=dock.x+1.58&&Math.abs(y+py-dock.y)<.86));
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
    const finished=harbourCraftView(berth,{berth:berth.id},0,now);
    const building=harbourCraftView(berth,job,0,now);
    const refit={...job,upgradeTo:2},upgrade=harbourCraftView(berth,refit,0,now);
    const [,worldY]=iso(berth.x,berth.y),[,markerY]=berthMarkerPosition(berth,refit);
    return building.model!==finished.model&&upgrade.model===finished.model&&upgrade.roll===finished.roll&&markerY<worldY+finished.model.y;
  })()`));
  const tiers=json(`[1,3,4,7,8,15].map(level=>{
    state.level=getBuilding('b3').l=level;
    const tier=harbourTier();
    const dock=sceneObjects().find(o=>o.type==='harbourPier').l;
    const craft=harbourCraftView(harbourBerths[0],{berth:1},0,Date.now()).model.w;
    const boat=harbourBoatView(0,tier).model.w;
    return {tier,dock,craft,boat};
  })`);
  assert.deepEqual(tiers.map(t=>[t.tier,t.dock]),[[1,1],[1,1],[2,2],[2,2],[3,3],[3,3]]);
  for(const key of ['craft','boat'])assert(tiers[0][key]<tiers[2][key]&&tiers[2][key]<tiers[4][key]);
  assert(run("landingTroopSprite('tank').faceCount>1500"));
  assert.equal(run("new Set(Object.entries(landingTroops).map(([type,troop])=>troop.artwork??landingTroopSprite(type,0,4).cv.toDataURL())).size"),
    run('Object.keys(landingTroops).length'));
  assert.notDeepEqual(json('harbourCraftMotion(1,0)'),json('harbourCraftMotion(1,3400)'));
  assert(run('Array.from({length:50},(_,i)=>harbourCraftMotion(1,i*240)).every(p=>Math.abs(p.lift)<1.7&&Math.abs(p.roll)<=.011)'));
  const animated=run('ambientMotion');
  run('ambientMotion=false');assert.deepEqual(json('harbourCraftMotion(1,3400)'),{lift:0,roll:0});
  run('ambientMotion='+animated+';advanceSimulation(Date.now()+landingCraftSeconds*1000)');
  assert.equal(run('harbourActors(4000).length'),4);
  game.frame(7700);
  reset();
});

test('docked craft raise the ramp and switch to green only when their squad is full',()=>{
  reset();
  const docked=json(`[1,4,8].map(level=>{
    state.level=level;
    const tier=harbourTier(),empty={l:1},full={l:1,squad:{type:'infantry',count:5}};
    const partial={...full,l:2};
    const heavy={l:1,squad:{type:'gunner',count:1}};
    const red=modelSprite('landingCraft',tier,'full',0,{ramp:true,lights:'red'});
    const green=modelSprite('landingCraft',tier,'full',0,{ramp:false,lights:'green'});
    const rampDown={ramp:true};
    const bow=options=>mesh('landingCraft',tier,options).reduce((x,face)=>Math.min(x,...face.p.map(p=>p[0])),Infinity);
    const stern=mesh('landingCraft',tier).reduce((x,face)=>Math.max(x,...face.p.map(p=>p[0])),-Infinity);
    return {
      missingCrew:red===dockedLandingCraftModel(empty,tier)&&red===dockedLandingCraftModel(partial,tier),
      fullSquad:green===dockedLandingCraftModel(full,tier)&&green===dockedLandingCraftModel(heavy,tier),
      distinctStates:red.cv.toDataURL()!==green.cv.toDataURL(),
      openRamp:bow(rampDown)<bow({})-.05,
      setback:harbourBerths.every(berth=>berth.x>berth.pierX+1.45)&&harbourBerths[0].x+stern<harbourPierX
    };
  })`);
  for(const [index,checks] of docked.entries())
    for(const [check,passed] of Object.entries(checks))assert(passed,'Harbour tier '+(index+1)+': '+check);
  assert(run(`(()=>{
    const craft={l:1,squad:{type:'infantry',count:5}},squad=craft.squad;
    const [length]=landingCraftModelScales[0];
    const crew=craftSquadSprites(squad,1);
    squad.count--;
    return crew.length===5&&crew.at(-1).x<projectModel([2*length,0,0])[0]&&
      craftSquadSprites(squad,1).length===4&&
      dockedLandingCraftModel(craft,1)===dockedLandingCraftModel({l:1},1);
  })()`),'A full utility craft keeps its rear row forward of the lights and updates after a casualty');
  const closing=json(`[1,2,3].map(tier=>{
    const craft={l:1,squad:{type:'infantry',count:5}},berth=harbourBerths[0];
    const now=performance.now(),wallNow=Date.now();
    beginLandingRampClose(craft);
    const started=landingRampClosings.get(craft);
    const open=dockedLandingCraftModel(craft,tier,0),closed=dockedLandingCraftModel(craft,tier);
    const initial=harbourCraftView(berth,craft,now,wallNow,tier).model;
    const middle=harbourCraftView(berth,craft,started+landingRampCloseMs/2,wallNow,tier).model;
    const finished=harbourCraftView(berth,craft,started+landingRampCloseMs+1,wallNow,tier).model;
    return {open:initial===open,intermediate:middle!==open&&middle!==closed,closed:finished===closed,
      cleared:!landingRampClosings.has(craft)};
  })`);
  for(const [index,checks] of closing.entries())
    for(const [check,passed] of Object.entries(checks))assert(passed,'Ramp tier '+(index+1)+': '+check);
  const scaffoldFree=run(`[1,2,3].every(tier=>[0,1,2,3].every(step=>{
    const height=landingCraftModelScales[tier-1][2];
    const hull=mesh('landingCraft',tier,{ramp:true,lights:'red'});
    const construction=step===3?hull:partialStructure(hull,[-.02,.34,.75,2][step]*height);
    return landingConstructionSprite(step,tier).faceCount===construction.length+siteProp('siteSupplies',0,0).length;
  }))`);
  assert(scaffoldFree,'Landing craft construction adds only supplies to each hull stage');
  reset();
});

const report={kind:'Actual v11 native Canvas render/hit/pointer handlers with recording UI adapter; not browser/touch-device compatibility',sources:files.map(file=>({file,sha256:createHash('sha256').update(read(file)).digest('hex')})),passed:results.filter(x=>x.ok).length,failed:results.filter(x=>!x.ok).length,results};const output=path.join(root,'tests/v11-pointer-results.json');fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({passed:report.passed,failed:report.failed,report:output}));process.exitCode=report.failed?1:0;
