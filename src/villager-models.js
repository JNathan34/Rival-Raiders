// Animated character meshes use the same projection and depth buffer as the village.
const villagerKits={
  resident:[['#a54d55','#44445d','#e9ba89','#674637','#e1bfa0'],['#7061a1','#484e64','#ac7254','#3e302c','#a9b4bf']],
  farmer:[['#759250','#525b38','#c5895a','#705037','#d6ac61'],['#839859','#565447','#ddaa81','#7b5138','#e3bb70']],
  woodworker:[['#a65f3e','#4a5363','#e4a37c','#614237','#53848a'],['#a36849','#514539','#996149','#473630','#435f68']],
  miner:[['#54778e','#3b5065','#c68960','#3e342a','#e5af4c'],['#6b728d','#4c4a62','#e4b68d','#593e33','#df9850']],
  trader:[['#955b87','#414d58','#dfa981','#51342d','#d9b76c'],['#a86e47','#4a555e','#aa765a','#392e2b','#d9bc79']],
  builder:[['#436a88','#3f5060','#e4aa7d','#563b2c','#f2bd4c'],['#327c7d','#485568','#ba815c','#48352c','#efab3e']],
  guard:[['#387e82','#354f60','#d99c73','#593e36','#338687'],['#3f777a','#3f5463','#ac7455','#4d3529','#3f8b86']]
};
const villagerDirections=12,villagerFrames=8,villagerTurn=Math.PI*2,villagerSprites=new Map();
const villagerToolArc=[1.05,1.55,1.92,1.84,1.32,.59,-.08,.45];
const harvestReach=[.12,.55,1,.94,.46,.16,.12,.08];
const millReach=[.28,.68,1,.95,.72,.51,.64,.31];
const landingTroopKits={
  infantry:[['#3b778a','#394e56','#dba779','#674b3d','#d0ae66']],
  gunner:[['#625e44','#3d4745','#ac7555','#362e2c','#bf7546']],
  rocketeer:[['#63567f','#4a4668','#e3ab85','#4d3934','#b48070']],
  engineer:[['#3e7e75','#455756','#bb845e','#3d362f','#e3ad51']],
  medic:[['#688c80','#3d5e63','#dcaa86','#79503b','#ebdcc2']]
};

function villagerMesh(role,variant,direction,action,frame){
  const unit=landingTroopKits[role],heavy=role==='gunner';
  const [shirt,trousers,skin,hair,hat]=(unit||villagerKits[role])[variant];
  const faces=[],angle=direction*villagerTurn/villagerDirections;
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const phase=frame*villagerTurn/villagerFrames;
  const climbing=action==='climb',inspecting=action==='inspect';
  const walking=action==='walk'||action==='carry'||climbing,working=action==='work',delivering=action==='deliver';
  const hammering=action==='hammer',chopping=action==='chop',breakingRock=action==='breakRock',pruning=action==='prune';
  const mining=action==='mining',swinging=hammering||chopping||breakingRock||mining,toolAngle=villagerToolArc[frame];
  const toolX=swinging?Math.cos(toolAngle):0,toolZ=swinging?Math.sin(toolAngle):0;
  const greeting=action==='wave',harvesting=action==='harvest',feeding=action==='feed'||action==='feedHigh';
  const step=walking?Math.sin(phase):0;
  const reach=harvesting?harvestReach[frame]:delivering?frame/(villagerFrames-1):working?(1-Math.cos(phase))*.5:0;
  const lift=walking?.014*Math.abs(Math.cos(phase)):0;
  const bend=.070*reach+(feeding?.039*millReach[frame]:0)+(climbing?.022:0)+(swinging?.023*Math.max(0,toolX):0);
  const boot='#594432',leather='#73503a';

  function face(points,material){
    const p=points.map(([x,y,z])=>[x*cos-y*sin,x*sin+y*cos,z]);
    const [a,b,c]=p,u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]);
    const nx=u[1]*v[2]-u[2]*v[1],ny=u[2]*v[0]-u[0]*v[2],nz=u[0]*v[1]-u[1]*v[0];
    const normal=Math.hypot(nx,ny,nz);
    if(normal<1e-10)return;
    const light=.88+(-.21*nx+.12*ny+.20*nz)/normal;
    const hex=parseInt(material.slice(1),16);
    const color='#'+[hex>>16,hex>>8&255,hex&255].map(value=>Math.min(255,Math.round(value*light)).toString(16).padStart(2,'0')).join('');
    faces.push({p,color});
  }
  function shell(rings,color){
    face(rings[0].slice().reverse(),color);
    for(let j=1;j<rings.length;j++)for(let i=0;i<rings[j].length;i++){
      const next=(i+1)%rings[j].length;
      face([rings[j-1][i],rings[j-1][next],rings[j][next],rings[j][i]],color);
    }
    face(rings.at(-1),color);
  }
  function profile(x,y,rows,color,sides=8){
    shell(rows.map(([z,rx,ry])=>Array.from({length:sides},(_,i)=>{
      const t=(i+.5)*villagerTurn/sides;
      return [x+rx*Math.cos(t),y+ry*Math.sin(t),z];
    })),color);
  }
  function oval(x,y,z,rx,ry,rz,color,sides=8){
    profile(x,y,[-1,-.66,0,.66,1].map(t=>{
      const width=Math.max(.11,Math.sqrt(1-t*t));
      return [z+t*rz,width*rx,width*ry];
    }),color,sides);
  }
  function box(x,y,z,w,d,h,color){
    shell([roundedRing(x,y,z,w,d,.015),roundedRing(x,y,z+h*.73,w,d,.015),
      roundedRing(x+.009,y+.009,z+h,w-.018,d-.018,.013)],color);
  }
  function limb(start,end,radius,tip,color,sides=6){
    const axis=end.map((v,i)=>v-start[i]),length=Math.hypot(...axis);
    const [a,b,c]=axis.map(v=>v/length);
    const side=Math.abs(c)<.9?[b,-a,0]:[-c,0,a],size=Math.hypot(...side);
    const [u,v,w]=side.map(value=>value/size),out=[b*w-c*v,c*u-a*w,a*v-b*u];
    shell([[start,radius],[end,tip]].map(([position,r])=>Array.from({length:sides},(_,i)=>{
      const t=i*villagerTurn/sides;
      return position.map((value,j)=>value+r*([u,v,w][j]*Math.cos(t)+out[j]*Math.sin(t)));
    })),color);
  }

  for(const side of [-1,1]){
    const stride=step*side*(climbing?.040:.107),high=walking?Math.max(0,side*Math.cos(phase))*(climbing?.125:.059):0;
    const y=side*.060,foot=[stride,y,.065+high],knee=[stride*.58+.019,y,.159+high*.45];
    limb([-.008,y,.256+lift],knee,.047,.040,trousers);
    limb(knee,foot,.040,.033,trousers);
    box(stride-.044,y-.043,high,.135,.086,.074,boot);
  }
  oval(bend*.34,0,.263+lift,.072,.106,.060,trousers);
  profile(bend*.76,0,[[.263+lift,.071,.100],[.313+lift,.082,.114],[.42+lift-reach*.022,.091,.128],
    [.463+lift-reach*.027,.071,.087]],shirt);
  profile(bend*.30,0,[[.270+lift,.075,.105],[.294+lift,.080,.109]],leather);
  box(bend*.3+.069,-.028,.271+lift,.035,.056,.026,'#c8a878');
  if(role==='builder'){
    const vest=variant?'#e4a645':'#ed9947';
    profile(bend*.73,0,[[.318+lift,.087,.116],[.385+lift,.093,.128],[.435+lift,.082,.115]],vest);
    profile(bend*.73,0,[[.345+lift,.093,.124],[.365+lift,.095,.128]],'#f9db8a');
    box(-.088+bend,-.099,.27+lift,.058,.069,.086,'#6f543b');
  }else if(role==='woodworker'){
    box(bend*.8+.064,-.090,.252+lift,.045,.180,.168,'#b47d54');
    box(bend*.8+.094,-.062,.299+lift,.023,.124,.046,'#8f5a3f');
  }else if(role==='resident'){
    oval(-.054,.092,.305+lift,.068,.058,.067,'#a77752');
    limb([.042,-.088,.442+lift],[.089,.077,.291+lift],.014,.015,'#d0a477',5);
  }else if(role==='guard'){
    box(bend+.065,-.071,.350+lift,.045,.144,.071,'#54989a');
    box(bend+.102,-.018,.384+lift,.023,.036,.028,'#dbb568');
  }else if(unit){
    box(.050,-.113,.28,.064,.226,.142,heavy?'#827653':'#626a55');
    for(const y of [-.082,.020])box(.104,y,.30,.032,.061,.063,'#989476');
    box(-.124,-.090,.274,.086,.181,.153,role==='medic'?'#dacaaa':'#5a655a');
    for(const y of [-.08,.06])limb([-.068,y,.435],[.100,y,.290],.014,.014,'#a28755',5);
  }else{
    box(bend*.8+.067,-.078,.315+lift,.043,.156,.086,role==='farmer'?'#57693f':'#516272');
  }

  const binoculars=role==='guard'&&action==='look',holding=action==='carry'||delivering;
  const cargoDrop=delivering?.10*reach:0;
  const feedGrip=[.15+.20*(millReach[frame]||0),0,action==='feedHigh'?.53:.35];
  const harvestGrip=[.15+.19*reach,0,.363-.116*reach];
  const grip=[.18+.065*toolX,hammering?.14:.065,.412+.145*toolZ];
  for(const side of [-1,1]){
    const swing=-step*side*.077,shoulder=[bend,side*.113,.419+lift-reach*.028];
    const waving=greeting&&side===1;
    const elbow=[bend+swing+.020,side*.158,.333+lift+(waving?.10:holding?.021:0)];
    let hand=[bend+swing*1.48+.025+reach*.087,side*.144,.253+lift+reach*.038];
    if(waving)hand=[.034,.19+Math.sin(phase)*.051,.560+Math.cos(phase)*.015];
    if(binoculars)hand=[.155,side*.060,.548+lift];
    if(holding)hand=[.167+bend,side*.083,.337+lift-cargoDrop];
    if(feeding)hand=[feedGrip[0],side*(frame>1&&frame<7?.121:.067),feedGrip[2]];
    if(harvesting)hand=[harvestGrip[0],side*.068,harvestGrip[2]];
    if(climbing)hand=[.165,side*.102,.467-side*step*.116+lift];
    if(inspecting)hand=[.167,side*.088,.358];
    if(pruning)hand=[.178,side*.092,.265+Math.cos(phase)*.024];
    if(role==='infantry'||heavy)hand=[side===1?.15:.24,.087,.365];
    if(role==='rocketeer')hand=[side===1?.12:.24,-.101,.486];
    if(role==='medic'||role==='engineer')hand=[.181,side*.102,.325];
    if(swinging&&(side===1||!hammering))hand=side===1?grip:
      [grip[0]-.103*toolX,grip[1]-.046,grip[2]-.103*toolZ];
    limb(shoulder,elbow,.043,.032,shirt);
    limb(elbow,hand,.029,.024,skin);
    oval(...hand,.030,.027,.031,skin,6);
    if(role==='guard'||unit)oval(...shoulder,.056,heavy?.076:.060,.045,unit?hat:'#497f88',7);
    if(binoculars)limb([.128,side*.042,.564+lift],[.241,side*.042,.564+lift],.027,.033,'#46576a');
  }
  if(feeding&&(frame<2||frame===7)){
    const [x,,z]=feedGrip;
    box(x-.097,-.089,z-.015,frame===7?.236:.315,frame===7?.117:.183,.050,frame===7?'#d2a06a':'#af7748');
  }else if(harvesting&&frame>=3){
    const [x,,z]=harvestGrip;
    for(const y of [-.068,-.032,.020,.063]){
      const tip=[x+.075,y*1.13,z+.139];
      limb([x-.039,y,z-.062],tip,.009,.013,'#ba883a',5);
      oval(...tip,.021,.024,.046,'#eac463',6);
    }
  }else if(holding&&(!delivering||frame<villagerFrames-1)){
    if(role==='woodworker'){
      const x=.122+bend,z=.331+lift-cargoDrop;
      box(x,-.160,z,.097,.327,.046,'#b77d46');
      box(x+.013,-.144,z+.047,.095,.300,.039,'#d4a36c');
      box(x+.005,.024,z,.107,.028,.088,'#756045');
    }else if(role==='farmer'){
      for(const y of [-.065,-.021,.036,.076]){
        limb([.127,y,.287+lift-cargoDrop],[.219,y*.82,.449+lift-cargoDrop],.011,.013,'#ba883a',5);
        oval(.224,y*.82,.443+lift-cargoDrop,.023,.022,.047,'#eac463',6);
      }
      box(.138,-.067,.328+lift-cargoDrop,.061,.132,.023,'#a47e40');
    }else if(role==='miner'){
      const z=lift-cargoDrop;
      profile(.187,0,[[.226+z,.073,.086],[.310+z,.100,.119],[.356+z,.100,.119]],'#6d8290',7);
      oval(.190,-.020,.358+z,.066,.071,.042,'#cbb575',7);
    }else if(role==='trader'){
      box(.184,-.105,.278+lift-cargoDrop,.115,.21,.107,'#9b643a');
      box(.19,-.11,.379+lift-cargoDrop,.111,.216,.021,'#d5a46f');
    }
  }else if(role==='farmer'&&working){
    limb([.15+bend,.155,.14],[.25+bend,.144,.34+lift],.012,.013,'#a27853',5);
    limb([.15+bend,.114,.134],[.15+bend,.203,.134],.024,.024,'#73868a',5);
  }else if(role==='miner'&&working){
    const end=[.165+bend+reach*.10,.141,.25-reach*.08];
    limb([bend+.012,.156,.34],end,.014,.017,leather,5);
    limb([end[0],.100,end[2]],[end[0],.193,end[2]+.025],.022,.019,'#869398',5);
  }
  if(swinging){
    const [gx,gy,gz]=grip,length=hammering?.165:.235;
    const head=[gx+length*toolX,gy,gz+length*toolZ];
    limb([gx-.143*toolX,gy,gz-.143*toolZ],head,.018,.014,'#8c6341');
    const [hx,hy,hz]=head;
    const across=n=>[hx-toolZ*n,hy,hz+toolX*n];
    if(hammering){
      limb(across(-.071),across(.082),.038,.044,'#7e929f');
      limb(across(.076),across(.105),.045,.043,'#c6d6db');
    }else if(chopping){
      const edge=[[-.042,-.036],[.035,-.038],[.056,.081],[-.039,.105],[-.065,.061]];
      shell([-.015,.015].map(y=>edge.map(([along,width])=>[
        hx+toolX*along-toolZ*width,hy+y,hz+toolZ*along+toolX*width
      ])),'#b9cdd2');
    }else if(breakingRock||mining){
      const tip=across(.13),back=across(-.085);
      limb(back,head,.020,.028,'#879ca7');
      limb(head,tip.map((value,i)=>value+.044*[toolX,0,toolZ][i]),.028,.008,'#c0cdd1');
    }
  }else if(inspecting){
    box(.127,-.096,.352,.164,.192,.024,'#4d717d');
    box(.140,-.084,.376,.138,.168,.020,'#c8e3df');
    box(.164,-.053,.395,.066,.027,.018,'#789eaa');
  }else if(pruning){
    const opening=.027+.056*(1+Math.sin(phase))*.5;
    for(const side of [-1,1]){
      limb([.15,side*.09,.270],[.25,side*.03,.254],.017,.013,'#625948',5);
      limb([.246,side*.026,.254],[.364,side*opening,.222],.018,.005,'#aabdbd',5);
    }
  }
  if(role==='infantry'){
    box(.071,.060,.353,.230,.054,.073,'#514c45');
    box(.151,.054,.368,.135,.065,.087,'#78828a');
    limb([.265,.087,.407],[.430,.087,.407],.019,.012,'#415464');
    box(.190,.069,.322,.044,.038,.059,'#374d59');
    box(.234,.075,.453,.021,.021,.026,'#c9b067');
  }else if(heavy){
    box(.087,.048,.327,.141,.097,.093,'#465162');
    for(const [y,z] of [[.059,.405],[.106,.405],[.085,.367]]){
      limb([.187,y,z],[.459,y,z],.025,.019,'#415360',7);
      limb([.413,y,z],[.456,y,z],.025,.025,'#a3afb0',7);
    }
    for(let i=0;i<6;i++)box(.052-i*.022,.132,.375-i*.013,.029,.023,.024,'#dbb05d');
  }else if(role==='rocketeer'){
    limb([-.146,-.101,.529],[.352,-.101,.529],.052,.041,'#535b62',9);
    limb([-.133,-.101,.529],[-.076,-.101,.529],.058,.058,'#a67b57',9);
    limb([.325,-.101,.529],[.365,-.101,.529],.051,.048,'#b29766',9);
    limb([.362,-.101,.529],[.368,-.101,.529],.038,.038,'#263845',9);
    box(.112,-.146,.465,.05,.083,.046,'#414b53');
  }else if(role==='engineer'||role==='medic'){
    const cloth=role==='medic'?'#e2d9bb':'#bc944e';
    box(.136,-.105,.263,.136,.210,.134,cloth);
    box(.145,-.097,.382,.117,.194,.035,role==='medic'?'#a6bda9':'#6f785f');
    limb([.199,-.062,.416],[.199,.062,.416],.013,.013,'#495a55',6);
    for(const y of [-.076,.060])box(.249,y,.311,.030,.026,.047,'#818e79');
    if(role==='medic'){
      box(.268,-.019,.296,.010,.038,.072,'#388d7d');
      box(.268,-.036,.316,.010,.072,.031,'#388d7d');
    }else{
      limb([-.089,.097,.324],[-.122,.094,.596],.024,.019,'#a3a7a5');
      box(-.158,.059,.558,.083,.079,.036,'#5d6d75');
    }
  }

  const headX=.012+bend*1.27,headZ=.547+lift-reach*.066;
  oval(headX,0,headZ,.090,.094,.102,skin,10);
  oval(headX-.049,0,headZ+.024,.064,.093,.076,hair);
  oval(headX+.089,0,headZ-.012,.023,.025,.026,skin,6);
  for(const side of [-1,1]){
    oval(headX-.011,side*.088,headZ-.013,.022,.022,.032,skin,6);
    oval(headX+.078,side*.039,headZ+.011,.015,.011,.012,'#3b3331',6);
  }
  if(role==='builder'){
    profile(headX+.010,0,[[headZ+.044,.122,.109],[headZ+.067,.129,.112],[headZ+.085,.110,.099]],hat);
    profile(headX-.010,0,[[headZ+.076,.096,.100],[headZ+.116,.088,.091],[headZ+.150,.059,.063]],hat);
    box(headX-.077,-.017,headZ+.146,.131,.035,.021,'#f8da79');
  }else if(role==='farmer'){
    profile(headX,0,[[headZ+.051,.155,.167],[headZ+.075,.154,.164],[headZ+.085,.103,.108]],hat,10);
    profile(headX,0,[[headZ+.078,.096,.100],[headZ+.102,.089,.095],[headZ+.144,.067,.077]],hat);
    profile(headX,0,[[headZ+.088,.093,.101],[headZ+.107,.090,.098]],'#96723f');
  }else if(unit){
    const band=heavy?'#944c32':role==='medic'?'#388d7d':'#4b665d';
    profile(headX,0,[[headZ+.049,.119,.112],[headZ+.065,.126,.114],[headZ+.079,.119,.111]],band,10);
    profile(headX-.012,0,[[headZ+.075,.110,.110],[headZ+.118,.102,.102],[headZ+.162,.064,.072]],hat,10);
    box(headX+.077,-.022,headZ+.083,.044,.045,.031,role==='medic'?'#f4f0e2':'#9d8256');
    if(heavy)oval(headX+.039,0,headZ-.053,.067,.073,.045,hair,8);
    if(role==='engineer')for(const y of [-.041,.041])oval(headX+.080,y,headZ+.011,.022,.031,.025,'#789ca5');
  }else{
    const visor=role==='guard'||role==='miner';
    profile(headX+.014,0,[[headZ+.049,visor?.111:.102,.103],[headZ+.073,visor?.118:.105,.107]],hat);
    profile(headX-.010,0,[[headZ+.069,.100,.103],[headZ+.105,.093,.100],
      [headZ+(visor?.153:.121),.059,.064]],hat);
    if(visor)oval(headX+.103,0,headZ+.098,.029,.029,.031,role==='miner'?'#f6dd8b':'#ccb571',7);
  }
  if(!heavy)return faces;
  return faces.map(face=>({...face,p:face.p.map(([x,y,z])=>[x*1.15,y*1.15,z*1.07])}));
}

const landingTroopSprites=new Map();
function landingTroopSprite(type,direction=0){
  const key=type+':'+direction;
  if(!landingTroopSprites.has(key)){
    let faces;
    if(type==='tank'){
      const angle=direction*villagerTurn/villagerDirections,cos=Math.cos(angle),sin=Math.sin(angle);
      faces=importedMesh('tank',1,tankModels).map(face=>({
        ...face,p:face.p.map(([x,y,z])=>[x*cos-y*sin,x*sin+y*cos,z])
      }));
    }else faces=villagerMesh(type,0,direction,'idle',0);
    landingTroopSprites.set(key,rasterModel(type,faces,12,false,false));
  }
  return landingTroopSprites.get(key);
}

function villagerSprite(role,variant,heading,action,frame){
  const facing=Math.round(heading*villagerDirections/villagerTurn);
  const direction=(facing%villagerDirections+villagerDirections)%villagerDirections;
  const key=[role,variant,direction,action,frame].join(':');
  const cached=villagerSprites.get(key);
  if(cached)return cached;
  const {cv,x,y,w,h}=rasterModel('villager',villagerMesh(role,variant,direction,action,frame),3,false,false);
  const sprite={cv,x,y,w,h};
  if(villagerSprites.size>=256)villagerSprites.delete(villagerSprites.keys().next().value);
  villagerSprites.set(key,sprite);
  return sprite;
}

function paintVillager(ctx,sprite,x,y,size,alpha=1,shadow=true){
  ctx.save();
  ctx.globalAlpha*=alpha;
  ctx.translate(x,y);ctx.scale(size,size);
  if(shadow){
    ctx.fillStyle='#30452d45';
    ctx.beginPath();ctx.ellipse(.8,.8,6.6,3.0,0,0,villagerTurn);ctx.fill();
  }
  ctx.drawImage(sprite.cv,sprite.x,sprite.y,sprite.w,sprite.h);
  ctx.restore();
}

function villagerActor(role,variant,{heading,activity,frame},{x,y,z,size=1,alpha=1,shadow=true}){
  const sprite=villagerSprite(role,variant,heading,activity,frame);
  return {z,bounds:[x+Math.min(-8,sprite.x)*size,y+sprite.y*size,
    x+Math.max(8,sprite.x+sprite.w)*size,y+Math.max(5,sprite.y+sprite.h)*size],
    paint(){paintVillager(c,sprite,x,y,size,alpha,shadow);}};
}
