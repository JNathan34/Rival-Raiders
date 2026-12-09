#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path'),{performance}=require('node:perf_hooks');
const {loadGame}=require('./local_game_harness.cjs');
const root=path.resolve(__dirname,'..'),reportPath=file=>path.relative(root,file).split(path.sep).join('/');
const input=path.resolve(process.argv[2]||'dist/frontier-gameplay-v11.html');
const out=path.resolve(process.argv[3]||'tests/final-renders');fs.mkdirSync(out,{recursive:true});
const game=loadGame(input,{width:1440,height:900,dpr:2});
const report={kind:'Native Canvas renders; HTML/CSS not included; not browser or device performance',input:reportPath(input),sourceSha256:game.sourceSha256,initMs:game.initMs,warm:game.warm(320),views:[]};
let time=8000;
for(const [width,height,name] of [[1440,900,'desktop'],[390,844,'phone'],[844,390,'landscape']]){
  const cv=game.ids.get('world');cv.clientWidth=width;cv.clientHeight=height;
  game.run('width=0;size();centerCamera()');
  game.frame(time+=50);
  const samples=[];
  for(let i=0;i<24;i++){const start=performance.now();game.frame(time+=17);samples.push(performance.now()-start)}
  samples.sort((a,b)=>a-b);
  const image=path.join(out,`v11-${name}-canvas.png`);fs.writeFileSync(image,game.composite().toBuffer('image/png'));
  report.views.push({name,width,height,image:reportPath(image),canvasPixels:[cv.width,cv.height],scale:game.run('scale'),models:game.run('modelCache.size'),sceneObjects:game.run('sceneObjects().length'),medianFrameMs:samples[12],p95FrameMs:samples[22],maxFrameMs:samples[23]});
  console.log(JSON.stringify(report.views.at(-1)));
}
const overview=game.ids.get('world');overview.clientWidth=1440;overview.clientHeight=900;
game.run('width=0;size();expansionMode=true;overviewCamera()');game.frame(time+=50);
const overviewImage=path.join(out,'v11-overview-canvas.png');fs.writeFileSync(overviewImage,game.composite().toBuffer('image/png'));
report.overview={image:reportPath(overviewImage),regions:game.run('allRegions().length'),obstacles:game.run('nodes.length'),tiles:game.run('sceneryTiles.size'),sceneryMiB:game.run('sceneryTileBytes/1024/1024')};
game.run('expansionMode=false');
// One inspection view verifies that the 8x model bucket is used when zoomed in.
const main=game.ids.get('world');main.clientWidth=1440;main.clientHeight=900;
game.run("width=0;size();scale=3;const hq=state.buildings.find(b=>b.type==='hq'),p=iso(hq.x+1.5,hq.y+1.5);camera.x=-p[0];camera.y=-p[1]+45");
game.frame(time+=50);
const inspectionImage=path.join(out,'v11-inspection-canvas.png');fs.writeFileSync(inspectionImage,game.composite().toBuffer('image/png'));
report.inspection={image:reportPath(inspectionImage),ratio:game.run("modelSprite('hq',1).ratio"),scale:game.run('scale'),dpr:game.run('dpr')};
report.cachedRasterMiB=game.run('[...modelCache.values()].reduce((n,m)=>n+m.cv.width*m.cv.height*8+m.shadow.cv.width*m.shadow.cv.height*4,0)/1024/1024');
fs.writeFileSync(path.join(out,'render-report.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify({warm:report.warm,cachedRasterMiB:report.cachedRasterMiB}));
