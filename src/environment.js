// Continuous painted land beneath the placement grid; vegetation has real height.
const WORLD_W=3400,WORLD_H=2000,WORLD_OX=1700,WORLD_OY=1000;
const TERRAIN_SAMPLE=1.25;
const terrain=document.createElement('canvas');terrain.width=WORLD_W*TERRAIN_SAMPLE;terrain.height=WORLD_H*TERRAIN_SAMPLE;
const tc=terrain.getContext('2d');tc.scale(TERRAIN_SAMPLE,TERRAIN_SAMPLE);tc.translate(WORLD_OX,WORLD_OY);
function diamond(ctx,x,y,color){poly(ctx,[[x,y],[x+32,y+16],[x,y+32],[x-32,y+16]],color);}
function traceContours(test){
  const edges=new Map(),key=(x,y)=>x+','+y;
  function edge(x,y,a,b){edges.set(key(x,y),[a,b]);}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(test(x,y)){
    if(!test(x,y-1))edge(x,y,x+1,y);
    if(!test(x+1,y))edge(x+1,y,x+1,y+1);
    if(!test(x,y+1))edge(x+1,y+1,x,y+1);
    if(!test(x-1,y))edge(x,y+1,x,y);
  }
  const contours=[];
  while(edges.size){
    const start=edges.keys().next().value;let current=start,pts=[],guard=0;
    do{const [x,y]=current.split(',').map(Number);pts.push(iso(x,y));const next=edges.get(current);edges.delete(current);if(!next)break;current=key(...next);}while(current!==start&&guard++<4000);
    if(pts.length>2)contours.push(pts);
  }
  return contours;
}
function contourPath(contours,dx=0,dy=0,expand=1){
  const path=new Path2D();
  for(const raw of contours){
    const points=raw.map(p=>[p[0]*expand+dx,p[1]*expand+dy]);
    const a=points[0],b=points[points.length-1];path.moveTo((a[0]+b[0])/2,(a[1]+b[1])/2);
    for(let i=0;i<points.length;i++){const p=points[i],q=points[(i+1)%points.length];path.quadraticCurveTo(p[0],p[1],(p[0]+q[0])/2,(p[1]+q[1])/2);}
    path.closePath();
  }
  return path;
}
const coastContours=traceContours((x,y)=>x>=0&&y>=0&&x<N&&y<N&&land(x,y)>0);
const grassContours=traceContours((x,y)=>x>=0&&y>=0&&x<N&&y<N&&land(x,y)===2);
const trailContours=traceContours((x,y)=>x>=0&&y>=0&&x<N&&y<N&&isPath(x,y));
const coastPath=contourPath(coastContours),grassPath=contourPath(grassContours),trailPath=contourPath(trailContours);
let sceneryCache=[],sceneryKey='',sceneKey='';
let ambientMotion=!matchMedia('(prefers-reduced-motion: reduce)').matches,qualityMode='high',worldReady=false,renderActive=true;
try{const settings=JSON.parse(localStorage.getItem('frontier-visual-settings')||'{}');if(typeof settings.motion==='boolean')ambientMotion=settings.motion;qualityMode=settings.quality==='balanced'?'balanced':'high';}catch{}
function saveVisualSettings(){try{localStorage.setItem('frontier-visual-settings',JSON.stringify({motion:ambientMotion,quality:qualityMode}));}catch{}}
function buildTerrain(){
  tc.clearRect(-WORLD_OX,-WORLD_OY,WORLD_W,WORLD_H);
  // Sand visible through the lagoon. The broad translucent rim is baked once.
  tc.lineJoin='round';tc.lineCap='round';
  for(let i=9;i>0;i--){tc.strokeStyle=`rgba(76,203,181,${.018+(9-i)*.004})`;tc.lineWidth=i*13;tc.stroke(contourPath(coastContours,0,8));}
  tc.fillStyle='#6f8970';tc.fill(contourPath(coastContours,2,12));
  tc.fillStyle='#bba776';tc.fill(contourPath(coastContours,1,7));
  const sand=tc.createLinearGradient(-600,-800,800,800);sand.addColorStop(0,'#f2dfa6');sand.addColorStop(.5,'#e1cd90');sand.addColorStop(1,'#e8d8a9');
  tc.fillStyle=sand;tc.fill(coastPath);
  tc.save();tc.clip(coastPath);
  for(let i=0;i<36000;i++){
    const x=rand(i,740)*3100-1550,y=rand(i,741)*1650-825;
    tc.fillStyle=i%3?'#a38c5320':'#fff8cf65';tc.fillRect(x,y,.4+rand(i,742)*1.5,.3+rand(i,743)*.7);
  }
  tc.restore();
  tc.fillStyle='#739346';tc.fill(contourPath(grassContours,0,3));
  const turf=tc.createLinearGradient(-1000,-800,1000,800);turf.addColorStop(0,'#689a4a');turf.addColorStop(.4,'#86ac52');turf.addColorStop(.75,'#84a94c');turf.addColorStop(1,'#6d9e45');tc.fillStyle=turf;tc.fill(grassPath);
  tc.save();tc.clip(grassPath);
  // Soft uneven ground coloration, without visible diamond seams.
  for(let i=0;i<480;i++){
    const x=rand(i,76)*3000-1500,y=rand(i,77)*1600-800,r=20+rand(i,78)*90;
    const grad=tc.createRadialGradient(x,y,0,x,y,r);const light=i%3===0;
    grad.addColorStop(0,light?'#c3cb6a20':'#2f74351b');grad.addColorStop(1,light?'#c3cb6a00':'#2f743500');tc.fillStyle=grad;tc.fillRect(x-r,y-r,r*2,r*2);
  }
  for(let i=0;i<65000;i++){
    const x=rand(i,900)*3100-1550,y=rand(i,901)*1650-825;
    tc.fillStyle=['#3c773126','#caD77d3b','#b6c76637','#65983b44'][i%4];
    tc.beginPath();tc.ellipse(x,y,.45+rand(i,902)*1.3,.22+rand(i,903)*.55,-.4,0,Math.PI*2);tc.fill();
  }
  tc.restore();
  // Worn village lanes with scalloped edges, pebbles and individual stepping stones.
  tc.strokeStyle='#688d3d6b';tc.lineWidth=4;tc.stroke(trailPath);
  tc.fillStyle='#cbb67c';tc.fill(trailPath);tc.save();tc.clip(trailPath);
  const road=tc.createLinearGradient(0,-600,0,600);road.addColorStop(0,'#e7d297');road.addColorStop(1,'#d8bf80');tc.fillStyle=road;tc.fillRect(-WORLD_OX,-WORLD_OY,WORLD_W,WORLD_H);
  for(let i=0;i<6000;i++){
    const x=rand(i,911)*1500-750,y=rand(i,912)*850-425;tc.fillStyle=i%4===0?'#8b814647':'#fff0c054';tc.fillRect(x,y,.6+rand(i,913)*2,.5+rand(i,914));
  }
  for(let y=3;y<N-3;y++)for(let x=3;x<N-3;x++)if(isPath(x,y)){
    const [a,b]=iso(x+.5,y+.5);
    for(let i=0;i<2;i++){
      const xx=a+(rand(x,y,950+i)-.5)*24,yy=b+(rand(x,y,952+i)-.5)*12;
      const w=4.5+rand(x,y,954+i)*4,h=2.5+rand(x,y,956+i)*2;
      const p=[[xx-w,yy],[xx-w*.5,yy-h],[xx+w*.65,yy-h*.7],[xx+w,yy+h*.2],[xx+w*.3,yy+h],[xx-w*.65,yy+h*.8]];
      tc.fillStyle='#7a805c45';tc.beginPath();p.forEach(([px,py],j)=>j?tc.lineTo(px,py+1):tc.moveTo(px,py+1));tc.closePath();tc.fill();
      poly(tc,p,['#c5c5a4','#d5ceb0','#ddd8b9'][Math.floor(rand(x,y,958+i)*3)]);
      tc.strokeStyle='#eff0d589';tc.lineWidth=.7;tc.beginPath();tc.moveTo(p[0][0],p[0][1]);tc.lineTo(...p[1]);tc.lineTo(...p[2]);tc.stroke();
    }
  }
  tc.restore();
  // Small rocks on the beach have lit tops and an underwater contact rim.
  for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++)if(land(x,y)===1&&rand(x,y,969)<.29){
    const [a,b]=iso(x+.42,y+.48);let r=2+rand(x,y,970)*3;
    tc.fillStyle='#746f5340';tc.beginPath();tc.ellipse(a+1,b+2,r+1,r*.55,0,0,Math.PI*2);tc.fill();
    poly(tc,[[a-r,b],[a-r*.3,b-r*.55],[a+r*.7,b-r*.45],[a+r,b+r*.2],[a+r*.1,b+r*.5]],'#aeb5a1');
    poly(tc,[[a-r,b],[a-r*.3,b-r*.55],[a+r*.7,b-r*.45],[a+r*.3,b]],'#d1d0b1');
  }
}
function environmentObjects(){
  const layout=worldBuildings();
  const key=qualityMode+'|'+layout.map(b=>[b.id,b.x,b.y,b.stored].join(',')).join(';')+'|'+state.cleared.join(';')+'|'+state.unlocked.join(';');
  if(key===sceneryKey)return sceneryCache;
  sceneryKey=key;const list=[];
  const add=(type,x,y,v=1,s=1)=>list.push({type,x,y,l:v,decor:true,s,z:x+y+1});
  for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){
    const t=land(x,y),r=rand(x,y,1001);
    if(t===1){
      const shore=land(x+1,y)===0||land(x,y+1)===0||land(x-1,y)===0||land(x,y-1)===0;
      if(shore&&r<.17)add('rock',x+.12,y+.05,1+Math.floor(rand(x,y,1002)*3),.40+rand(x,y,1003)*.38);
      else if(r<.22&&(land(x+1,y)===0||land(x,y+1)===0))add('reeds',x,y,1+Math.floor(rand(x,y,1002)*3),.72+rand(x,y,1003)*.35);
      else if(!shore&&r>.67){add('grass',x,y,1+Math.floor(rand(x,y,1004)*3),.8);if(r>.91)add('flowers',x+.05,y+.1,1+Math.floor(rand(x,y,1005)*3),.65);}
      continue;
    }
    if(t!==2||at(x,y))continue;
    const path=isPath(x,y),node=nodeAt(x,y),owned=isUnlocked(x,y);
    if(!path){
      // The woodland floor is mostly beneath the canopy. Avoid spending memory
      // and repaint work on thousands of grass sprites that cannot be seen.
      const count=node?(owned&&r<.28?1:0):owned?(qualityMode==='balanced'?1:2):(r<.70?1:0);
      for(let i=0;i<count;i++)add('grass',x+(rand(x,y,1020+i)-.5)*.52,y+(rand(x,y,1030+i)-.5)*.52,1+Math.floor(rand(x,y,1040+i)*3),.75+rand(x,y,1050+i)*.5);
      if(!node&&r<.14)add('flowers',x+.03,y+.08,1+Math.floor(rand(x,y,1060)*3),.85+rand(x,y,1061)*.25);
      else if(!node&&r>.86)add('shrub',x,y,1+Math.floor(rand(x,y,1070)*3),.70+rand(x,y,1071)*.3);
      else if(r>.76&&r<.83)add('fern',x+.1,y+.1,1+Math.floor(rand(x,y,1080)*3),.76);
      if(owned&&node&&node.type!=='rock'&&r>.72)add('flowers',x-.28,y+.22,1+Math.floor(rand(x,y,1090)*3),.6);
    }else if(r<.23){
      add('grass',x-.35,y-.25,1+Math.floor(rand(x,y,1091)*3),.5);
    }
  }
  sceneryCache=list;return list;
}
const shoreSamples=[];
for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(land(x,y)===1&&(land(x+1,y)===0||land(x,y+1)===0)){
  const [a,b]=iso(x+.5,y+.5);shoreSamples.push({x,y,a,b});
}
function worldViewBounds(padding=0){return {left:-width/(2*scale)-camera.x-padding,right:width/(2*scale)-camera.x+padding,top:-height/(2*scale)-camera.y-padding,bottom:height/(2*scale)-camera.y+padding};}
function worldPointVisible(x,y,pad=40){const v=worldViewBounds(pad);return x>=v.left&&x<=v.right&&y>=v.top&&y<=v.bottom;}
function drawWater(now,c=waterContext){
  const time=ambientMotion?now*.001:0;
  const g=c.createLinearGradient(0,0,width,height);g.addColorStop(0,'#156e87');g.addColorStop(.5,'#1e91a1');g.addColorStop(1,'#237f93');c.fillStyle=g;c.fillRect(0,0,width,height);
  c.save();c.translate(width/2,height/2);c.scale(scale,scale);c.translate(camera.x,camera.y);
  const count=qualityMode==='balanced'?190:360;
  c.lineCap='round';
  for(let i=0;i<count;i++){
    const x=rand(i,1200)*4200-2100+Math.sin(time*.18+i)*5,y=rand(i,1201)*2500-1250+Math.sin(time*.35+i)*2;
    if(!worldPointVisible(x,y,40))continue;
    const len=8+rand(i,1202)*29,alpha=.055+.075*(Math.sin(time*1.2+i)+1)/2;
    c.strokeStyle=`rgba(163,233,215,${alpha})`;c.lineWidth=.7+rand(i,1203);
    c.beginPath();c.moveTo(x-len/2,y);c.quadraticCurveTo(x,y+2.2,x+len/2,y);c.stroke();
    if(i%5===0){c.strokeStyle=`rgba(222,255,230,${alpha*.8})`;c.beginPath();c.moveTo(x-3,y+3);c.lineTo(x+4,y+3);c.stroke();}
  }
  c.restore();
}
function drawShore(now){
  const time=ambientMotion?now*.001:0;
  c.save();c.lineJoin='round';c.lineCap='round';
  // Two out-of-phase washes advance and recede instead of a static white outline.
  for(let j=0;j<2;j++){
    const phase=(time*.18+j*.5)%1,offset=5+phase*13,alpha=Math.sin(phase*Math.PI)*.19;
    c.strokeStyle=`rgba(218,255,227,${alpha})`;c.lineWidth=1.3+phase;
    c.stroke(contourPath(coastContours,0,offset,1+phase*.012));
  }
  for(const {x,y,a,b} of shoreSamples){
    if(!worldPointVisible(a,b,50))continue;
    const phase=time*1.1+rand(x,y,1300)*Math.PI*2;
    c.strokeStyle=`rgba(230,255,228,${.18+.12*Math.sin(phase)})`;c.lineWidth=1.2;
    c.beginPath();c.ellipse(a+Math.sin(phase)*1.2,b+15+Math.cos(phase)*1.6,7+rand(x,y,1301)*9,1.6,.12,0,Math.PI);c.stroke();
  }
  c.restore();
}
function drawAtmosphere(now){
  const time=ambientMotion?now*.001:0;
  for(const b of worldBuildings()){
    if(b.stored||b.id===moving?.id||b.buildEndsAt)continue;
    if(b.type==='forge'||b.type==='cottage'){
      const [x,y]=iso(b.x+(b.type==='forge'?1.045:.445),b.y+(b.type==='forge'?.435:.515));
      if(!worldPointVisible(x,y,120))continue;
      const roof=b.type==='forge'?1.94:1.73;
      for(let i=0;i<5;i++){
        const phase=((time*.14+i*.2)%1),r=1.1+phase*5;
        c.globalAlpha=(1-phase)*.17;c.fillStyle='#e3e1c3';c.beginPath();c.ellipse(x+phase*14+Math.sin(phase*5+i)*1.6,y-roof*40-phase*34,r,r*.78,0,0,Math.PI*2);c.fill();
      }
      c.globalAlpha=1;
    }
  }
  // Tiny drifting motes sit in world space; they never intercept a pointer.
  for(let i=0;i<(qualityMode==='balanced'?6:16);i++){
    const gx=N/2-7+rand(i,1400)*14,gy=N/2-7+rand(i,1401)*14;
    const [a,b]=iso(gx,gy),x=a+Math.sin(time*.35+i)*8,y=b-8+Math.cos(time*.5+i)*5;
    c.fillStyle=`rgba(248,238,164,${.25+.15*Math.sin(time+i)})`;c.beginPath();c.ellipse(x,y,.65,.9,0,0,Math.PI*2);c.fill();
  }
}

// Expansion is a land claim, not a change of scale. The forest stays visible
// through the restrained shade so players can plan what they will clear next.
let regionVisualKey='',regionVisuals=[],ownedFrontierPath=null;
function worldRegionVisuals(){
  const key=(typeof worldRevision==='undefined'?0:worldRevision)+'|'+state.unlocked.join(';');
  if(key===regionVisualKey)return regionVisuals;
  regionVisualKey=key;
  regionVisuals=allRegions().map(value=>{
    const source=typeof value==='string'?regionInfo(value):value;
    const r=source.owned===undefined?regionInfo(source.id):source;
    const id=r.id,parts=id.split(',').map(Number),x=Number.isFinite(r.x)?r.x:parts[0]*8,y=Number.isFinite(r.y)?r.y:parts[1]*8,size=r.size||8;
    const corners=[iso(x,y),iso(x+size,y),iso(x+size,y+size),iso(x,y+size)],path=new Path2D();path.moveTo(...corners[0]);for(let i=1;i<4;i++)path.lineTo(...corners[i]);path.closePath();
    return {...r,x,y,size,path,corners,center:iso(x+size/2,y+size/2)};
  });
  ownedFrontierPath=contourPath(traceContours((x,y)=>x>=0&&y>=0&&x<N&&y<N&&land(x,y)===2&&isUnlocked(x,y)));
  return regionVisuals;
}
function drawLockedGround(ctx){
  const regions=worldRegionVisuals();ctx.save();ctx.clip(grassPath);
  for(const r of regions){
    if(!r.owned){ctx.fillStyle='#153c2a16';ctx.fill(r.path);}
    if(r.id===selectedRegion){ctx.fillStyle=r.owned?'#b9d8892a':'#e2cb8125';ctx.fill(r.path);}
    else if(expansionMode&&r.adjacent&&!r.owned){ctx.fillStyle='#ddce8b12';ctx.fill(r.path);}
  }
  if(ownedFrontierPath){ctx.strokeStyle='#e4e0ac51';ctx.lineWidth=1.15;ctx.stroke(ownedFrontierPath);}
  ctx.restore();
}
function regionRoundedRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function drawRegionOverlays(ctx){
  if(!expansionMode&&!selectedRegion)return;
  const view=worldViewBounds(100),regions=worldRegionVisuals();
  for(const r of regions){
    const selected=r.id===selectedRegion;
    if(!selected&&(!expansionMode||r.owned||!r.adjacent))continue;
    const [x,y]=r.center;if(x<view.left-200||x>view.right+200||y<view.top-160||y>view.bottom+160)continue;
    ctx.save();ctx.clip(grassPath);ctx.strokeStyle=selected?'#f3d88ce6':r.adjacent?'#dbe1ac9c':'#c4c9a373';ctx.lineWidth=(selected?2:1.15)/scale;ctx.setLineDash(selected?[8/scale,5/scale]:[5/scale,6/scale]);ctx.stroke(r.path);ctx.setLineDash([]);ctx.restore();
    const compact=scale<.46&&!selected;
    ctx.save();ctx.translate(x,y-10);ctx.scale(1/scale,1/scale);
    const w=compact?34:136,h=compact?34:53,left=-w/2,top=-h/2;
    ctx.shadowColor='#062a2860';ctx.shadowBlur=12;ctx.shadowOffsetY=4;regionRoundedRect(ctx,left,top,w,h,compact?17:12);ctx.fillStyle='#173f3bec';ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    ctx.strokeStyle=selected?'#ead08b':'#a3b390';ctx.lineWidth=1.5;ctx.stroke();
    if(compact){
      ctx.strokeStyle='#ead795';ctx.lineWidth=2.5;ctx.beginPath();ctx.arc(0,-4,4.3,Math.PI,0);ctx.stroke();regionRoundedRect(ctx,-6,-3,12,10,2.5);ctx.fillStyle='#e5ca80';ctx.fill();ctx.fillStyle='#44674f';ctx.fillRect(-.8,0,1.6,3.5);
    }else{
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 11px "Trebuchet MS",system-ui,sans-serif';ctx.fillStyle='#e8f0d8';
      const title=r.owned?'CLAIMED LAND':selected?'CLAIM THIS REGION':'FOREST REGION';ctx.fillText(title,0,top+14,w-16);
      const price=typeof r.cost==='number'?r.cost:r.cost?.gold||0;
      if(r.owned){ctx.font='700 13px "Trebuchet MS",system-ui,sans-serif';ctx.fillStyle='#a6d69b';ctx.fillText('Your village',0,top+34);}
      else if(!r.adjacent){ctx.font='600 11px "Trebuchet MS",system-ui,sans-serif';ctx.fillStyle='#c6d2bc';ctx.fillText('Claim adjoining land first',0,top+34);}
      else{
        ctx.font='800 15px "Trebuchet MS",system-ui,sans-serif';const value=Math.round(price).toLocaleString(),coinX=-ctx.measureText(value).width*.46-12;ctx.beginPath();ctx.arc(coinX,top+34,6.2,0,Math.PI*2);ctx.fillStyle='#e3b642';ctx.fill();ctx.strokeStyle='#ffe6a0';ctx.lineWidth=1.2;ctx.stroke();ctx.fillStyle='#fff0bc';ctx.fillText(value,8,top+35);
      }
    }
    ctx.restore();
  }
}
