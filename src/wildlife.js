// Wildlife routes are in tile coordinates, independent of the camera and village save.
const shoreWildlife=[
  {type:'crab',gx:58.41,gy:41.47,dx:.21,dy:-.37,heading:.70,seed:2,scale:1.12},
  {type:'crab',gx:57.40,gy:43.46,dx:.35,dy:-.38,heading:.50,seed:6,scale:1.05},
  {type:'crab',gx:54.66,gy:47.50,dx:.34,dy:.30,heading:-.45,seed:3,scale:1.17},
  {type:'crab',gx:12.37,gy:53.65,dx:.47,dy:.22,heading:1.12,seed:7,scale:1.12},
  {type:'crab',gx:6.55,gy:26.44,dx:.31,dy:.60,heading:2.48,seed:8,scale:1.09},
  {type:'crab',gx:23.72,gy:6.44,dx:.54,dy:.26,heading:-1.86,seed:1,scale:1.07},
  {type:'turtle',gx:58.18,gy:42.47,dx:.55,dy:-.27,heading:-.45,seed:13,scale:1.06}
];
const swimmingWildlife=[
  {type:'turtle',gx:63.9,gy:39.2,rx:1.75,ry:1.65,period:39,seed:3,count:1,scale:1.37},
  {type:'turtle',gx:33.35,gy:65.05,rx:2.25,ry:1.70,period:47,seed:12,count:1,scale:1.28},
  {type:'fish',gx:62.78,gy:37.68,rx:1.65,ry:3.00,period:26,seed:4,count:5,scale:1.08},
  {type:'fish',gx:46.80,gy:58.91,rx:2.30,ry:1.43,period:31,seed:8,count:5,scale:1.14},
  {type:'fish',gx:4.60,gy:15.20,rx:1.55,ry:2.40,period:29,seed:13,count:4,scale:1.11},
  {type:'fish',gx:58.30,gy:9.47,rx:2.60,ry:1.90,period:34,seed:15,count:5,scale:1.06}
];
const wildlifeTurn=Math.PI*2;
const wildlifeFacing=heading=>(Math.round(heading*6/Math.PI)+12)%12;

function beachWildlifePose(animal,seconds){
  const {type,gx,gy,dx=0,dy=0,heading,seed,scale}=animal;
  const phase=seconds+seed;
  const slow=type==='turtle',cycle=(phase/(slow?19:9.2))%1;
  const returned=cycle>=.5,step=Math.max(0,Math.min(1,((cycle*2)%1-.16)/.68));
  const eased=step*step*(3-2*step),travel=(returned?1-eased:eased)-.5;
  const moving=step>0&&step<1;
  return {type,gx:gx+dx*travel,gy:gy+dy*travel,scale,
    heading:heading+(slow&&returned?Math.PI:0),pose:moving&&Math.sin(phase*(slow?6.4:22))>0?2:1,
    bob:moving?-.43*Math.sin(phase*(slow?5.1:18)):0};
}
function swimmingWildlifePose(school,index,seconds){
  const {type,gx,gy,rx,ry,period,seed,scale}=school;
  const angle=(seconds/period+seed*.071)*wildlifeTurn-index*.146;
  const spread=index?(.94+index%3*.12):1;
  return {type,gx:gx+rx*Math.cos(angle)*spread,gy:gy+ry*Math.sin(angle)*spread,
    heading:Math.atan2(ry*Math.cos(angle),-rx*Math.sin(angle)),scale:scale*(1-index*.044),
    pose:Math.sin(seconds*(type==='fish'?19:6.7)+index*.85+seed)>0?2:1,bob:0};
}
function wildlifeSprite(actor){
  const [x,y]=iso(actor.gx,actor.gy),s=actor.scale;
  const model=modelSprite(actor.type,actor.pose,'full',0,{rotation:wildlifeFacing(actor.heading)});
  return {model,x,y,s,z:actor.gx+actor.gy,type:actor.type,heading:actor.heading,bob:actor.bob};
}
function visibleBeachWildlife(now){
  const seconds=ambientMotion?now*.001:0,visible=[];
  for(const animal of shoreWildlife){
    if(!worldPointVisible(...iso(animal.gx,animal.gy),85))continue;
    visible.push(wildlifeSprite(beachWildlifePose(animal,seconds)));
  }
  return visible;
}
function beachActors(now){
  return visibleBeachWildlife(now).map(animal=>{
    const {x,y,model,s,bob,z}=animal;
    // The bounds include the contact shadow.
    return {z,bounds:[x+Math.min(-16,model.x)*s,y+Math.min(-6,model.y)*s+bob,
      x+Math.max(16,model.x+model.w)*s,y+Math.max(6,model.y+model.h)*s+bob],
      paint:()=>drawBeachAnimal(animal)};
  });
}
function drawWildlifeBody(ctx,actor){
  const {model,x,y,s,bob}=actor;
  ctx.drawImage(model.cv,x+model.x*s,y+model.y*s+bob,model.w*s,model.h*s);
}
function drawBeachAnimal(actor){
  const {x,y,s,type}=actor;
  c.fillStyle=type==='crab'?'#48342136':'#48372242';
  c.beginPath();c.ellipse(x,y,s*(type==='crab'?6:15),s*(type==='crab'?2.8:4.9),.16,0,wildlifeTurn);c.fill();
  drawWildlifeBody(c,actor);
}
function drawSwimmerWake(ctx,actor,now,opacity=1){
  const {heading,x,y,s}=actor,cos=Math.cos(heading),sin=Math.sin(heading);
  const angle=Math.atan2((cos+sin)*TH,(cos-sin)*TW);
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  for(let i=0;i<2;i++){
    const phase=(now*.00075+i*.54)%1,spread=s*(3+phase*8),tail=s*(9+phase*15);
    ctx.globalAlpha=Math.sin(phase*Math.PI)*.40*opacity;ctx.lineWidth=1.05;ctx.strokeStyle='#d1f9ea';
    ctx.beginPath();ctx.moveTo(-tail+5,-spread);ctx.quadraticCurveTo(-tail,0,-tail+4,spread);ctx.stroke();
  }
  ctx.restore();
}
function drawSwimmingWildlife(ctx,now){
  const seconds=ambientMotion?now*.001:0;
  ctx.save();
  for(const school of swimmingWildlife){
    if(!worldPointVisible(...iso(school.gx,school.gy),240))continue;
    for(let i=school.count-1;i>=0;i--){
      const actor=wildlifeSprite(swimmingWildlifePose(school,i,seconds));
      const turtle=actor.type==='turtle';
      ctx.globalAlpha=turtle?.91:.65+.12*Math.sin(seconds*.95+i);
      drawWildlifeBody(ctx,actor);
      if(turtle&&ambientMotion)drawSwimmerWake(ctx,actor,now);
    }
  }
  ctx.restore();
}
