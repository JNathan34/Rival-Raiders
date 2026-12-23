// Animated character meshes use the same projection and depth buffer as the village.
const troopStyledVillagers=true; // Switch off to restore the original village models.
const villagerKits={
  resident:[['#b64e47','#50596c','#e6a284','#513226','#dd935e'],['#40817e','#5a4d63','#96644c','#35262d','#b8bb82'],
    ['#bd823c','#45597d','#d9a179','#50322a','#d8c47a'],['#7064a7','#474b58','#c58b67','#443036','#3c708a']],
  farmer:[['#759250','#525b38','#c5895a','#705037','#d6ac61'],['#587f80','#665f43','#e2ad89','#70513f','#ebbe73']],
  woodworker:[['#a65f3e','#4a5363','#e4a37c','#614237','#53848a'],['#a36849','#514539','#996149','#473630','#435f68']],
  miner:[['#54778e','#3b5065','#c68960','#3e342a','#e5af4c'],['#6b728d','#4c4a62','#e4b68d','#593e33','#df9850']],
  trader:[['#955b87','#414d58','#dfa981','#51342d','#d9b76c'],['#a86e47','#4a555e','#aa765a','#392e2b','#d9bc79']],
  builder:[['#436a88','#3f5060','#e4aa7d','#563b2c','#f2bd4c'],['#327c7d','#485568','#ba815c','#48352c','#efab3e']],
  guard:[['#387e82','#354f60','#d99c73','#593e36','#338687'],['#3f777a','#3f5463','#ac7455','#4d3529','#3f8b86']]
};
const villagerWorkwear={
  resident:{accent:'#ffd2a1',trim:'#813844'},
  farmer:{accent:'#f0c66f',trim:'#917044'},
  woodworker:{accent:'#df9864',trim:'#81404b',palette:[
    ['#b66a48','#4a5363','#e4a37c','#614237','#883545'],
    ['#986249','#5b5358','#996149','#473630','#477581']
  ]},
  miner:{accent:'#d9c2a0',trim:'#263e4f',boots:'#313244',palette:[
    ['#69475e','#46516a','#c68960','#3e342a','#34596c'],
    ['#437677','#505773','#e4b68d','#6b4b37','#9a6543']
  ]},
  trader:{accent:'#f2c77d',trim:'#683752',palette:[
    ['#8e5785','#414d58','#dfa981','#51342d','#75416c'],
    ['#9a586d','#4a555e','#aa765a','#392e2b','#7e435f']
  ]},
  builder:{accent:'#f6d388',trim:'#a45625',boots:'#765039',palette:[
    ['#416c8b','#3f5060','#e4aa7d','#563b2c','#ffbf35'],
    ['#427d83','#485568','#ba815c','#48352c','#f6b62f']
  ]},
  guard:{accent:'#f0a234',trim:'#415e7b'}
};
const villagerDirections=12,villagerFrames=8,villagerTurn=Math.PI*2,villagerSprites=new Map();
const villagerSpriteBudget=24*1024*1024;
let villagerSpriteBytes=0;
const villagerToolArc=[1.05,1.55,1.92,1.84,1.32,.59,-.08,.45];
const miningFrames=30,miningCycleMs=1200,miningImpactFrame=21,miningHeading=-Math.PI/2;
const miningArc=[[0,.46],[5,1.12],[12,1.94],[15,1.79],[18,.91],[miningImpactFrame,-.47],[24,-.21],[miningFrames,.46]];

function miningToolAngle(frame){
  const index=miningArc.findIndex(([end])=>frame<end);
  const [from,angle]=miningArc[index-1], [to,next]=miningArc[index];
  return angle+(next-angle)*(frame-from)/(to-from);
}
const harvestReach=[.12,.55,1,.94,.46,.16,.12,.08];
const millReach=[.28,.68,1,.95,.72,.51,.64,.31];
const landingTroopKits={
  infantry:[['#3b778a','#394e56','#dba779','#674b3d','#d0ae66']],
  gunner:[['#625e44','#3d4745','#ac7555','#362e2c','#bf7546']],
  rocketeer:[['#63567f','#4a4668','#e3ab85','#4d3934','#b48070']],
  engineer:[['#3e7e75','#455756','#bb845e','#3d362f','#e3ad51']],
  medic:[['#688c80','#3d5e63','#dcaa86','#79503b','#ebdcc2']]
};

function villagerFaceNormal([a,b,c]){
  const [ux,uy,uz]=b.map((value,i)=>value-a[i]),[vx,vy,vz]=c.map((value,i)=>value-a[i]);
  const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,length=Math.hypot(x,y,z);
  return length>1e-10?[x/length,y/length,z/length]:[0,0,0];
}

function smoothVillagerNormals(polygons){
  const normals=polygons.map(villagerFaceNormal),connected=new Map();
  polygons.forEach((points,i)=>{
    for(const point of points){
      if(!connected.has(point))connected.set(point,[]);
      connected.get(point).push(normals[i]);
    }
  });
  return polygons.map((points,i)=>{
    const [nx,ny,nz]=normals[i];
    return points.map(point=>{
      let x=0,y=0,z=0;
      for(const [a,b,c] of connected.get(point)){
        // Soften curves while preserving folds and sharp rims.
        if(nx*a+ny*b+nz*c<.57)continue;
        x+=a;y+=b;z+=c;
      }
      const length=Math.hypot(x,y,z)||1;
      return [x/length,y/length,z/length];
    });
  });
}

const villagerPartMeshes=new Map();
const villagerPartScales={head:[.33,.32,.286],helmet:[.33,.32,.286],uniform:[.30,.33,.307]};
function villagerPartMesh(part,fittedHead){
  const key=part+(fittedHead?':fitted':'');
  if(villagerPartMeshes.has(key))return villagerPartMeshes.get(key);
  const [vertices,triangles]=villagerTroopParts[part], [sx,sy,sz]=villagerPartScales[part];
  const points=[],polygons=[];
  for(let i=0;i<vertices.length;i+=3){
    const height=vertices[i+1]/1000,crown=fittedHead?Math.max(0,height-1.74):0,width=1-crown*.72;
    points.push([vertices[i+2]*sx*width/1000,vertices[i]*sy*width/1000,(height-crown*.58)*sz]);
  }
  for(let i=0;i<triangles.length;i+=4)polygons.push([points[triangles[i]],points[triangles[i+1]],points[triangles[i+2]]]);
  const mesh={polygons,normals:smoothVillagerNormals(polygons)};
  villagerPartMeshes.set(key,mesh);
  return mesh;
}

function villagerMesh(role,variant,direction,action,frame){
  const unit=landingTroopKits[role],heavy=role==='gunner';
  const troopStyle=troopStyledVillagers&&!unit;
  const workwear=troopStyle?villagerWorkwear[role]:null;
  const [shirt,trousers,skin,hair,hat]=(workwear?.palette||unit||villagerKits[role])[variant];
  const faces=[],angle=direction*villagerTurn/villagerDirections;
  const cos=Math.cos(angle),sin=Math.sin(angle);
  const mining=action==='mining';
  const phase=frame*villagerTurn/(mining?miningFrames:villagerFrames);
  const climbing=action==='climb',inspecting=action==='inspect';
  const walking=action==='walk'||action==='carry'||climbing,working=action==='work',delivering=action==='deliver';
  const hammering=action==='hammer',chopping=action==='chop',breakingRock=action==='breakRock',pruning=action==='prune';
  const swinging=hammering||chopping||breakingRock||mining,toolAngle=mining?miningToolAngle(frame):villagerToolArc[frame];
  const toolX=swinging?Math.cos(toolAngle):0,toolZ=swinging?Math.sin(toolAngle):0;
  const greeting=action==='wave',stretching=action==='stretch',harvesting=action==='harvest',feeding=action==='feed'||action==='feedHigh';
  const step=walking?Math.sin(phase):0;
  const reach=harvesting?harvestReach[frame]:delivering?frame/(villagerFrames-1):working?(1-Math.cos(phase))*.5:0;
  const strike=mining?Math.max(0,1-Math.abs(frame-miningImpactFrame)/6):0;
  const stretch=stretching?(1-Math.cos(phase))*.5:0;
  const lift=(walking?.014*Math.abs(Math.cos(phase)):0)+.024*stretch-.017*strike;
  const bend=.070*reach+(feeding?.039*millReach[frame]:0)+(climbing?.022:0)+(swinging?.023*Math.max(0,toolX):0)+.036*strike;
  const boot=workwear?.boots??'#594432',leather='#73503a';

  const lightX=-.21*cos+.12*sin,lightY=.21*sin+.12*cos;
  const lighting=([nx,ny,nz])=>.88+lightX*nx+lightY*ny+.20*nz;
  function face(points,material,normals){
    const p=points.map(([x,y,z])=>[x*cos-y*sin,x*sin+y*cos,z]);
    if(normals){faces.push({p,color:material,light:normals.map(lighting)});return;}
    const normal=villagerFaceNormal(points);
    if(!normal.some(Boolean))return;
    const light=lighting(normal);
    const hex=parseInt(material.slice(1),16);
    const color='#'+[hex>>16,hex>>8&255,hex&255].map(value=>Math.min(255,Math.round(value*light)).toString(16).padStart(2,'0')).join('');
    faces.push({p,color});
  }
  function shell(rings,color,smooth=false){
    face(rings[0].slice().reverse(),color);
    const sides=[];
    for(let j=1;j<rings.length;j++)for(let i=0;i<rings[j].length;i++){
      const next=(i+1)%rings[j].length;
      sides.push([rings[j-1][i],rings[j-1][next],rings[j][next],rings[j][i]]);
    }
    const normals=smooth?smoothVillagerNormals(sides):null;
    sides.forEach((points,i)=>face(points,color,normals?.[i]));
    face(rings.at(-1),color);
  }
  function profile(x,y,rows,color,sides=8){
    if(!unit)sides=Math.ceil(sides*1.5);
    shell(rows.map(([z,rx,ry])=>Array.from({length:sides},(_,i)=>{
      const t=(i+.5)*villagerTurn/sides;
      return [x+rx*Math.cos(t),y+ry*Math.sin(t),z];
    })),color,!unit);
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
    if(!unit)sides=Math.ceil(sides*1.5);
    const axis=end.map((v,i)=>v-start[i]),length=Math.hypot(...axis);
    const [a,b,c]=axis.map(v=>v/length);
    const side=Math.abs(c)<.9?[b,-a,0]:[-c,0,a],size=Math.hypot(...side);
    const [u,v,w]=side.map(value=>value/size),out=[b*w-c*v,c*u-a*w,a*v-b*u];
    shell([[start,radius],[end,tip]].map(([position,r])=>Array.from({length:sides},(_,i)=>{
      const t=i*villagerTurn/sides;
      return position.map((value,j)=>value+r*([u,v,w][j]*Math.cos(t)+out[j]*Math.sin(t)));
    })),color,!unit);
  }
  function troopPart(part,origin){
    const [,triangles,tints]=villagerTroopParts[part];
    const colors={shirt,skin,hair,hat,...workwear};
    const fittedHead=part==='head'&&role!=='resident'&&role!=='guard';
    const {polygons,normals}=villagerPartMesh(part,fittedHead);
    const palette=tints.map(tint=>{
      if(typeof tint==='string')return '#'+tint;
      const [channel,shade]=tint,rgb=parseInt(colors[channel].slice(1),16),light=.68+shade/320;
      return '#'+[rgb>>16,rgb>>8&255,rgb&255].map(value=>
        Math.min(255,Math.round(value*light)).toString(16).padStart(2,'0')).join('');
    });
    polygons.forEach((points,i)=>face(points.map(([x,y,z])=>[x+origin[0],y+origin[1],z+origin[2]]),
      palette[triangles[i*4+3]],normals[i]));
  }

  function workClothes(){
    const x=bend*.71,z=lift-reach*.022;
    if(role==='builder'){
      // Two bright panels and contrasting tape make the vest read at village zoom.
      for(const y of [-.092,.026]){
        box(x+.071,y,.287+z,.065,.066,.145,'#e8792d');
        box(x+.133,y,.332+z,.018,.065,.029,'#ffe6a1');
      }
      box(x-.138,-.105,.300+z,.070,.210,.124,'#d96d2e');
      box(x-.143,-.097,.343+z,.020,.194,.029,'#ffe6a1');
      box(x-.037,.088,.247+z,.113,.077,.093,'#835539');
      box(x-.028,.092,.319+z,.096,.065,.022,'#c68849');
      box(x+.117,-.029,.264+z,.034,.058,.025,'#f2c16d');
    }else if(role==='miner'){
      box(x-.192,-.100,.252+z,.113,.200,.179,'#3c4e60');
      box(x-.202,-.077,.278+z,.033,.154,.110,'#7f6651');
      box(x-.193,-.089,.415+z,.105,.178,.032,'#665171');
      for(const y of [-.080,.080]){
        limb([x+.133,y,.287+z],[x+.072,y,.442+z],.018,.025,'#8e7159',6);
        box(x+.120,y-.016,.345+z,.032,.032,.040,'#d2a66a');
      }
      box(x+.090,-.043,.306+z,.042,.086,.057,'#394659');
    }else if(role==='farmer'){
      box(x+.077,-.091,.272+z,.055,.182,.118,'#a97545');
      box(x+.130,-.045,.289+z,.024,.090,.046,'#ce9b63');
      for(const y of [-.070,.070])
        limb([x+.125,y,.377+z],[x+.047,y,.436+z],.015,.019,'#d4a56a',6);
    }else if(role==='woodworker'){
      box(x+.076,-.092,.248+z,.060,.184,.150,'#815139');
      box(x+.130,-.075,.279+z,.024,.149,.045,'#bb8556');
      box(x+.139,-.009,.274+z,.016,.026,.057,'#ead3a4');
      for(const y of [-.068,.068])
        limb([x+.117,y,.371+z],[x+.046,y,.443+z],.012,.016,'#c39162',6);
    }else if(role==='trader'){
      limb([x-.044,-.093,.445+z],[x+.120,.075,.311+z],.017,.019,'#e8ae70',6);
      box(x-.094,.065,.277+z,.132,.094,.107,'#997455');
      box(x+.030,.083,.319+z,.021,.062,.041,'#ddae6f');
    }else if(role==='resident'){
      if(variant===1||variant===2){
        oval(x-.059,.097,.299+z,.067,.062,.063,variant===1?'#ab7353':'#6b5143');
        limb([x+.035,-.090,.439+z],[x+.110,.077,.289+z],.015,.016,variant===1?'#e4b78c':'#d5a65f',6);
      }else{
        limb([x+.108,-.091,.431+z],[x+.107,.067,.418+z],.024,.027,variant===0?'#f0bc76':'#c19cc4',7);
        oval(x+.129,-.062,.402+z,.028,.035,.028,variant===0?'#e9ae6e':'#b590ae',7);
      }
    }else if(role==='guard'){
      box(x+.083,-.076,.333+z,.049,.152,.067,'#4f9095');
      box(x+.130,-.061,.380+z,.020,.061,.025,'#dfb765');
      box(x-.097,.090,.271+z,.088,.066,.108,'#3c596c');
    }
  }

  for(const side of [-1,1]){
    const stride=step*side*(climbing?.040:.107),high=walking?Math.max(0,side*Math.cos(phase))*(climbing?.125:.059):0;
    const y=side*.060,foot=[stride,y,.065+high],knee=[stride*.58+.019,y,.159+high*.45];
    limb([-.008,y,.256+lift],knee,.047,.040,trousers);
    limb(knee,foot,.040,.033,trousers);
    if(troopStyle)profile(stride+.022,y,[[high,.055,.049],[high+.020,.085,.055],
      [high+.061,.080,.052],[high+.089,.054,.045]],boot);
    else box(stride-.044,y-.043,high,.135,.086,.074,boot);
    if(troopStyle&&role==='miner')oval(knee[0]+.028,y,knee[2],.034,.047,.034,'#7b8595',7);
  }
  oval(bend*.34,0,.263+lift,.072,.106,.060,trousers);
  if(troopStyle)troopPart('uniform',[bend*.71,0,.143+lift-reach*.022]);
  else{
    profile(bend*.76,0,[[.263+lift,.071,.100],[.313+lift,.082,.114],[.42+lift-reach*.022,.091,.128],
      [.463+lift-reach*.027,.071,.087]],shirt);
    profile(bend*.30,0,[[.270+lift,.075,.105],[.294+lift,.080,.109]],leather);
    box(bend*.3+.069,-.028,.271+lift,.035,.056,.026,'#c8a878');
  }
  if(troopStyle)workClothes();
  else if(role==='builder'){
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
  const toolSide=troopStyle?(hammering?.226:.199):(hammering?.14:.065);
  const grip=[.18+.065*toolX+.034*strike,toolSide,.412+.145*toolZ-.026*strike];
  for(const side of [-1,1]){
    const swing=-step*side*.077,shoulder=[bend,side*.113,.419+lift-reach*.028];
    const waving=greeting&&side===1;
    const elbow=[bend+swing+.020,side*(.158+.108*stretch),.333+lift+(waving?.10:holding?.021:0)+.162*stretch];
    let hand=[bend+swing*1.48+.025+reach*.087,side*.144,.253+lift+reach*.038];
    if(waving)hand=[.034,.19+Math.sin(phase)*.051,.560+Math.cos(phase)*.015];
    if(stretching)hand=[.028,side*(.151+.212*stretch),.253+lift+.281*stretch];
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
    limb(shoulder,elbow,troopStyle?.056:.043,.032,shirt);
    limb(elbow,hand,.029,.024,skin);
    const workGloves=workwear&&role!=='resident'&&role!=='trader';
    oval(...hand,troopStyle?.039:.030,troopStyle?.036:.027,.031,workGloves?leather:skin,6);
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
  if(troopStyle){
    const origin=[headX,0,headZ-.405];
    troopPart('head',origin);
    const hatProfile=(rings,color,x=0,y=0,sides=12)=>profile(headX+x,y,
      rings.map(([z,depth,width])=>[headZ+z,depth,width]),color,sides);
    if(role==='builder'){
      // Forward brim, domed crown and raised rib of a construction hard hat.
      hatProfile([[.092,.192,.169],[.111,.212,.179],[.127,.169,.164]],'#d6811f',.037);
      hatProfile([[.111,.169,.165],[.158,.165,.163],[.206,.134,.147],[.234,.085,.099],
        [.243,.043,.056]],hat,-.006);
      limb([headX+.143,0,headZ+.163],[headX+.073,0,headZ+.232],.022,.019,'#ffdc6b',6);
      limb([headX+.073,0,headZ+.232],[headX-.091,0,headZ+.235],.019,.017,'#ffdc6b',6);
      box(headX+.161,-.032,headZ+.134,.030,.064,.025,'#fff1be');
    }else if(role==='miner'){
      // Low steel shell with a deep rim and a forward-mounted round lamp.
      hatProfile([[.079,.173,.177],[.115,.174,.181],[.134,.165,.173]],variant?'#624238':'#202d3d',.010,0,10);
      hatProfile([[.111,.166,.172],[.153,.161,.169],[.187,.137,.151],[.205,.091,.106],
        [.207,.060,.077]],hat,-.011,0,10);
      limb([headX+.138,0,headZ+.145],[headX+.211,0,headZ+.145],.040,.054,'#354457',10);
      limb([headX+.209,0,headZ+.145],[headX+.227,0,headZ+.145],.054,.049,'#bfb6a1',10);
      limb([headX+.227,0,headZ+.145],[headX+.237,0,headZ+.145],.037,.033,'#ffedbd',10);
      for(const y of [-.166,.166])oval(headX+.012,y,headZ+.084,.057,.026,.055,variant?'#ad7954':'#354257',8);
    }else if(role==='farmer'){
      // Wide turned brim with two woven bands around a short straw crown.
      hatProfile([[.083,.239,.252],[.096,.260,.276],[.112,.264,.272],[.122,.227,.234]],'#bc8641',.018,0,16);
      hatProfile([[.106,.260,.272],[.118,.254,.264],[.128,.218,.222]],'#ecc37a',.019,0,16);
      hatProfile([[.111,.155,.159],[.178,.142,.149],[.199,.121,.128],[.209,.091,.098]],hat,-.011,0,14);
      hatProfile([[.127,.153,.159],[.154,.148,.154]],variant?'#477581':'#93613b',-.009,0,14);
      oval(headX+.004,.143,headZ+.143,.034,.020,.024,'#e8ba6e',7);
    }else if(role==='woodworker'){
      // Fitted bandana and a tied knot off to one side.
      hatProfile([[.086,.162,.171],[.106,.168,.174],[.119,.159,.167]],variant?'#334f5b':'#592e3e',.004);
      hatProfile([[.105,.166,.173],[.153,.151,.158],[.185,.124,.136],[.198,.065,.087]],hat,-.011);
      limb([headX+.131,-.069,headZ+.139],[headX+.059,-.135,headZ+.173],.009,.010,'#be6d68',6);
      oval(headX-.118,.157,headZ+.101,.045,.047,.025,variant?'#7aacac':'#b75e64',8);
      limb([headX-.123,.157,headZ+.095],[headX-.178,.180,headZ+.027],.023,.010,hat,6);
      limb([headX-.122,.168,headZ+.096],[headX-.139,.202,headZ+.044],.023,.010,'#693641',6);
    }else if(role==='trader'){
      // Soft asymmetric beret with an edge band and a small gilt clasp.
      hatProfile([[.105,.158,.161],[.126,.166,.167]],'#4d2d54',-.011);
      hatProfile([[.123,.174,.180],[.151,.189,.196],[.182,.170,.186],[.195,.128,.151],
        [.205,.069,.100]],hat,-.029,.026);
      oval(headX+.135,-.084,headZ+.148,.022,.038,.031,'#e5b869',8);
      oval(headX+.154,-.085,headZ+.153,.010,.016,.014,'#fff1b1',6);
    }else if(role==='resident'){
      if(variant===0){
        oval(headX-.037,0,headZ+.128,.137,.152,.071,hair,10);
        oval(headX+.036,-.052,headZ+.141,.127,.093,.060,'#80503a',10);
        oval(headX+.079,.050,headZ+.110,.073,.071,.044,hair,9);
        oval(headX-.010,-.132,headZ+.061,.057,.030,.055,hair,8);
      }else if(variant===1){
        oval(headX-.045,0,headZ+.118,.145,.158,.094,hair,10);
        for(const y of [-.115,-.042,.042,.115])
          oval(headX+.046,y,headZ+.147,.102,.058,.063,'#483337',7);
        oval(headX-.143,0,headZ+.136,.087,.133,.085,hair,8);
      }else if(variant===2){
        oval(headX-.047,0,headZ+.119,.143,.160,.070,hair,10);
        oval(headX-.012,.067,headZ+.127,.153,.103,.062,'#694436',9);
        limb([headX-.165,.034,headZ+.097],[headX-.211,.055,headZ+.061],.035,.032,'#d49a58',8);
        oval(headX-.222,.068,headZ-.009,.052,.045,.083,hair,8);
        oval(headX-.203,.087,headZ-.097,.037,.035,.055,'#684335',8);
      }else{
        hatProfile([[.073,.166,.178],[.103,.185,.186],[.133,.164,.170]],'#325b75',-.005);
        hatProfile([[.107,.178,.184],[.167,.163,.170],[.199,.115,.133],[.216,.065,.081]],hat,-.021);
        limb([headX+.112,-.105,headZ+.151],[headX+.038,-.162,headZ+.117],.021,.018,'#80a9b6',8);
        oval(headX-.164,.101,headZ+.115,.060,.048,.039,hat,8);
        limb([headX-.170,.117,headZ+.107],[headX-.196,.161,headZ+.026],.027,.015,'#56869c',8);
      }
    }else if(role==='guard'){
      troopPart('helmet',origin);
    }
    return faces;
  }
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
function raiderSprite(character,direction=0,resolution=12){
  const key=character+':'+direction+':'+resolution;
  const cached=landingTroopSprites.get(key);
  if(cached)return cached;
  const models=character==='tank'?tankModels:raiderModels;
  const angle=direction*villagerTurn/villagerDirections,cos=Math.cos(angle),sin=Math.sin(angle);
  const mesh=importedMesh(character,1,models);
  const faces=direction?mesh.map(face=>({...face,p:face.p.map(([x,y,z])=>[x*cos-y*sin,x*sin+y*cos,z])})):mesh;
  const sprite=rasterModel(character,faces,resolution,false,false);
  landingTroopSprites.set(key,sprite);
  return sprite;
}
function landingTroopSprite(type,direction=0,resolution=12){
  const character=type==='tank'?type:landingTroops[type]?.character;
  if(character)return raiderSprite(character,direction,resolution);
  const key=type+':'+direction+':'+resolution;
  if(!landingTroopSprites.has(key)){
    const role=Object.hasOwn(landingTroopKits,type)?type:'infantry';
    landingTroopSprites.set(key,rasterModel(type,villagerMesh(role,0,direction,'idle',0),resolution,false,false));
  }
  return landingTroopSprites.get(key);
}

const landingTroopSheets=new Map();
const troopSheetCell=128;
function landingTroopSheet(type,variant='sheets'){
  const artwork=landingTroops[type]?.artwork;
  const url=typeof troopArtwork==='undefined'?null:troopArtwork[artwork]?.[variant];
  if(!url)return null;
  const key=type+':'+variant;
  if(!landingTroopSheets.has(key)){
    const image=new Image();
    image.src=url;
    landingTroopSheets.set(key,image);
  }
  return landingTroopSheets.get(key);
}
function landingTroopFrame(type,heading,walkFrame=-1,actionFrame=-1){
  const direction=(Math.round(heading*villagerDirections/villagerTurn)+villagerDirections)%villagerDirections;
  let sheet=actionFrame<0?null:landingTroopSheet(type,'actions');
  let row=actionFrame;
  if(!sheet?.complete||sheet.naturalWidth!==12*troopSheetCell||sheet.naturalHeight!==12*troopSheetCell){
    sheet=landingTroopSheet(type);
    if(!sheet?.complete||sheet.naturalWidth!==12*troopSheetCell||sheet.naturalHeight!==9*troopSheetCell)
      return landingTroopSprite(type,direction,3);
    row=walkFrame<0?0:1+walkFrame%villagerFrames;
  }
  return {cv:sheet,source:[direction*troopSheetCell,row*troopSheetCell,troopSheetCell,troopSheetCell],
    x:-32,y:-148/3,w:64,h:64,headY:-33};
}

function villagerSample(size=1){
  const pixels=scale*dpr*size;
  return pixels<=2.5?3:pixels<=5?6:10;
}

let minerSheet;
function preloadMinerAnimation(){
  if(!minerSheet&&typeof minerArtwork!=='undefined'){
    minerSheet=new Image();
    minerSheet.src=minerArtwork.url;
  }
}

function villagerSprite(role,variant,heading,action,frame,sample=villagerSample()){
  const facing=Math.round(heading*villagerDirections/villagerTurn);
  const direction=(facing%villagerDirections+villagerDirections)%villagerDirections;
  if(role==='miner'&&action==='mining'&&direction===villagerDirections*3/4&&troopStyledVillagers&&typeof minerArtwork!=='undefined'){
    preloadMinerAnimation();
    const {frames,columns,sample,x,y,w,h}=minerArtwork;
    if(minerSheet.complete&&minerSheet.naturalWidth===columns*w*sample&&frames===miningFrames){
      const index=variant*frames+frame,cellWidth=w*sample,cellHeight=h*sample;
      return {cv:minerSheet,x,y,w,h,source:[index%columns*cellWidth,Math.floor(index/columns)*cellHeight,cellWidth,cellHeight]};
    }
    if(!minerSheet.complete)frame=0;
  }
  const key=[role,variant,direction,action,frame,sample].join(':');
  const cached=villagerSprites.get(key);
  if(cached){
    villagerSprites.delete(key);
    villagerSprites.set(key,cached);
    return cached;
  }
  const {cv,x,y,w,h}=rasterModel('villager',villagerMesh(role,variant,direction,action,frame),sample,false,false);
  const sprite={cv,x,y,w,h,bytes:cv.width*cv.height*4};
  while(villagerSprites.size>=256||villagerSpriteBytes+sprite.bytes>villagerSpriteBudget){
    const [oldest,unused]=villagerSprites.entries().next().value;
    villagerSpriteBytes-=unused.bytes;
    villagerSprites.delete(oldest);
  }
  villagerSprites.set(key,sprite);
  villagerSpriteBytes+=sprite.bytes;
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
  if(sprite.source)ctx.drawImage(sprite.cv,...sprite.source,sprite.x,sprite.y,sprite.w,sprite.h);
  else ctx.drawImage(sprite.cv,sprite.x,sprite.y,sprite.w,sprite.h);
  ctx.restore();
}

function villagerActor(role,variant,{heading,activity,frame},{x,y,z,size=1,alpha=1,shadow=true}){
  const sprite=villagerSprite(role,variant,heading,activity,frame,villagerSample(size));
  return {z,bounds:[x+Math.min(-8,sprite.x)*size,y+sprite.y*size,
    x+Math.max(8,sprite.x+sprite.w)*size,y+Math.max(5,sprite.y+sprite.h)*size],
    paint(){paintVillager(c,sprite,x,y,size,alpha,shadow);}};
}
