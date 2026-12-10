/* Frontier Islands — individually authored architectural meshes.
   Units: one tile. Buildings have actual layered faces, never screen cut-outs.
   Lighting is deliberately baked into the palette for the fixed isometric sun. */
const importedMeshCache=new Map();
const buildingStyleLevels=[1,5,10,15,20];
const wallHeightScale=.55,wallThicknessScale=.65;
function buildingStyleTier(level){return level<5?0:level<10?1:level<15?2:level<20?3:4;}
function buildingPlotKind(type,level){
  const spec=types[type];
  if(!spec?.category||spec.category==='decor'||spec.wall||spec.retired||spec.replacedBy||spec.plot===false)return null;
  return buildingModelLevel(type,level)>20&&type!=='quarry'?'plate':'earth';
}

// The old plot heights are the datum for the models' doors, feet and fixtures.
const plinthHeights={
  cottage:.098,barracks:.114,ironmine:.092,woodstorage:.104,farm:.037,
  armycamp:.105,forge:.107,market:.105,builderhut:.105
};
function buildingPlinthHeight(type,level){
  if(type==='lumber')return level<5?.077:.104;
  if(type==='goldstorage')return level<3?0:.145;
  return plinthHeights[type]||0;
}

// The villager entrance and the cottage mesh use the same floor plan.
const cottageLayouts=[
    ['gable',   1.02,.93,.68,.43,'cedar',     '#377c91','steps'],
    ['saltbox', 1.13,.99,.72,.47,'cedar',     '#4b8b80','stove'],
    ['gable',   1.16,1.02,.65,.58,'cedar',    '#356c87','porch'],
    ['gable',   1.13,1.04,.80,.42,'brick',    '#3e83a1','masonry'],
    ['hip',     1.28,1.03,.84,.31,'lime',     '#a5573d','garden'],
    ['gambrel', 1.15,1.08,.72,.62,'stone',    '#3f7895','dormer'],
    ['arch',    1.17,1.10,.64,.52,'lime',     '#347e9e','round'],
    ['vault',   1.22,1.02,.66,.60,'stone',    '#2d6d92','skylight'],
    ['arch',    1.18,1.13,.78,.55,'lime',     '#4b938b','sunroom'],
    ['hip',     1.29,1.00,.93,.42,'brick',    '#8c6662','bay'],
    ['shed',    1.31,1.03,.90,.42,'lime',     '#4b7885','sideyard'],
    ['gable',   1.13,1.08,.86,.51,'stone',    '#41859f','wing'],
    ['hip',     1.30,.97,1.00,.36,'lime',     '#4e8e86','veranda'],
    ['butterfly',1.35,1.12,.87,.36,'coastal', '#507479','terrace'],
    ['saltbox', 1.22,1.07,1.02,.47,'coastal', '#3a7d9a','corner'],
    ['deck',    1.37,1.14,.94,.15,'coastal',  '#4f7b77','loft'],
    ['hip',     1.38,1.08,1.04,.28,'lime',    '#a26147','upperdeck'],
    ['clerestory',1.25,1.12,.97,.43,'coastal','#4c797f','pergola'],
    ['butterfly',1.38,1.17,1.02,.36,'coastal','#577881','glazing'],
    ['gable',   1.20,1.10,1.07,.57,'coastal', '#306782','twingable'],
    ['saltbox', 1.25,1.15,1.15,.49,'coastal', '#4c888b','balcony'],
    ['shed',    1.39,1.13,1.19,.36,'coastal', '#4a717c','cantilever'],
    ['deck',    1.35,1.14,.97,.14,'coastal',  '#3d777f','penthouse']
];
const cottageDoorWidth=.287;
function cottageDoorway(level){
  level=buildingModelLevel('cottage',level);
  const floor=buildingPlinthHeight('cottage',level);
  if(level===1)return [.304+1.097*.48,.406+.91,.109-floor];
  if(level===2)return [.304+1.190*.43,.251+1.13,.19-floor];
  const [,w,d]=cottageLayouts[level-3];
  return [.28+w*.177+cottageDoorWidth/2,.278+d,.221-floor];
}

// Structure, deck height and width, roof profile, and the lookout fittings.
const watchtowerLayouts=[
  ['oak',    1.256,.789,'open',  'pennant'],
  ['oak',    1.292,.835,'open',  'sacks'],
  ['oak',    1.356,.853,'open',  'screen'],
  ['oak',    1.401,.893,'awning','lantern'],
  ['timber', 1.365,.865,'shed',  'cargo'],
  ['timber', 1.439,.854,'gable', 'pennant'],
  ['timber', 1.421,.912,'hip',   'screen'],
  ['timber', 1.478,.879,'split', 'landing'],
  ['timber', 1.514,.907,'shed',  'signal'],
  ['masonry',1.468,.864,'hip',   'lantern'],
  ['masonry',1.527,.892,'gable', 'landing'],
  ['masonry',1.500,.915,'shed',  'shutters'],
  ['masonry',1.564,.869,'split', 'beacon'],
  ['masonry',1.583,.911,'hip',   'landing'],
  ['masonry',1.548,.924,'offset','signal'],
  ['marine', 1.588,.892,'gable', 'shutters'],
  ['marine', 1.622,.913,'crown', 'beacon'],
  ['marine', 1.582,.926,'offset','antenna'],
  ['marine', 1.672,.901,'hip',   'optic'],
  ['marine', 1.637,.927,'split', 'signal'],
  ['alloy',  1.662,.909,'offset','beacon'],
  ['alloy',  1.619,.932,'crown', 'optic'],
  ['alloy',  1.698,.921,'split', 'antenna'],
  ['alloy',  1.667,.937,'hip',   'landing'],
  ['alloy',  1.721,.925,'crown', 'dispatch']
];
function watchtowerDeckHeight(level){
  level=buildingModelLevel('tower',level);
  return watchtowerLayouts[level-1][1]+(level>20?.024:0);
}

// Mount, paint, barrel profile, radius, reach, barrel height and fittings.
const cannonLayouts=[
  ['cast',   'olive','stub',   .113,.781,.444,'cap'],
  ['cast',   'olive','cuff',   .119,.799,.461,'wheel'],
  ['cast',   'olive','sleeve', .125,.833,.468,'straps'],
  ['tripod', 'olive','long',   .130,.881,.478,'loop'],
  ['tripod', 'moss', 'cuff',   .135,.852,.489,'fork'],
  ['tripod', 'moss', 'sleeve', .138,.872,.506,'hinge'],
  ['tripod', 'moss', 'ribbed', .141,.891,.495,'wheel'],
  ['bed',    'moss', 'cuff',   .147,.868,.524,'saddle'],
  ['bed',    'moss', 'long',   .151,.909,.533,'straps'],
  ['bed',    'moss', 'flare',  .155,.895,.542,'rear'],
  ['stone',  'navy', 'sleeve', .161,.891,.553,'fork'],
  ['stone',  'navy', 'long',   .164,.915,.565,'wheel'],
  ['stone',  'navy', 'ribbed', .169,.903,.592,'rear'],
  ['turret', 'navy', 'sleeve', .171,.916,.581,'straps'],
  ['turret', 'navy', 'flare',  .176,.901,.614,'saddle'],
  ['turret', 'oxide','long',   .181,.919,.595,'cheeks'],
  ['turret', 'oxide','ribbed', .187,.914,.621,'brace'],
  ['turret', 'oxide','flare',  .192,.899,.633,'mantlet'],
  ['outrigger','oxide','cuff', .196,.911,.608,'cheeks'],
  ['outrigger','oxide','long', .198,.924,.626,'arch'],
  ['block',  'oxide','flare',  .201,.889,.629,'hood'],
  ['block',  'ember','sleeve', .203,.909,.657,'mantlet'],
  ['block',  'ember','ribbed', .207,.917,.635,'arch'],
  ['block',  'ember','long',   .210,.925,.677,'hood'],
  ['block',  'ember','flare',  .216,.910,.657,'crown']
];

// Mount, barrel profile, radius, crown height, rake and service fittings.
const mortarLayouts=[
  ['skids', 'cast',    .145,.790,.195,'bare'],
  ['skids', 'cuff',    .154,.838,.231,'pin'],
  ['crib',  'cast',    .162,.876,.184,'wheel'],
  ['stone', 'cuff',    .170,.937,.240,'pin'],
  ['stone', 'flare',   .177,.914,.208,'struts'],
  ['iron',  'sleeve',  .182,.944,.196,'spring'],
  ['iron',  'cuff',    .187,.989,.249,'wheel'],
  ['iron',  'sleeve',  .195,.974,.219,'reservoir'],
  ['iron',  'flare',   .201,1.010,.235,'struts'],
  ['brass', 'sleeve',  .202,1.042,.195,'spring'],
  ['brass', 'flare',   .205,1.081,.242,'reservoir'],
  ['copper','sleeve',  .214,1.058,.251,'duplex'],
  ['copper','shield',  .215,1.091,.219,'yoke'],
  ['copper','flare',   .222,1.102,.246,'duplex'],
  ['copper','shield',  .228,1.080,.216,'shroud'],
  ['drum',  'sleeve',  .234,1.042,.205,'wheel'],
  ['drum',  'shield',  .240,1.009,.178,'shroud'],
  ['drum',  'flare',   .246,1.051,.209,'reservoir'],
  ['deck',  'jacket',  .254,1.025,.196,'struts'],
  ['deck',  'shield',  .257,.934,.161,'yoke'],
  ['armor', 'jacket',  .264,.808,.138,'spring'],
  ['armor', 'flare',   .269,.878,.171,'shroud'],
  ['armor', 'jacket',  .273,.833,.144,'duplex'],
  ['armor', 'shield',  .278,.801,.161,'yoke'],
  ['armor', 'crown',   .283,.895,.183,'shroud']
];

// Mount, armour profile, width, roof height, muzzle reach and fittings.
const machineGunLayouts=[
  ['tripod','open',    .252,.550,.855,'box'],
  ['tripod','open',    .285,.604,.882,'loops'],
  ['sand',  'open',    .308,.580,.895,'rail'],
  ['sand',  'half',    .396,.658,.869,'box'],
  ['sand',  'wings',   .448,.701,.899,'louvers'],
  ['sand',  'mantlet', .476,.743,.894,'rail'],
  ['sand',  'wings',   .499,.767,.918,'rack'],
  ['ring',  'arch',    .482,.781,.905,'vent'],
  ['ring',  'mantlet', .527,.811,.902,'hatch'],
  ['ring',  'casemate',.549,.852,.886,'rack'],
  ['stone', 'casemate',.574,.875,.901,'hatch'],
  ['stone', 'brow',    .592,.856,.923,'port'],
  ['stone', 'casemate',.591,.908,.897,'vent'],
  ['stone', 'brow',    .617,.878,.918,'cupola'],
  ['ringed','cowl',    .644,.764,.908,'rack'],
  ['ringed','cowl',    .655,.799,.917,'vent'],
  ['ringed','split',   .674,.773,.891,'box'],
  ['ringed','cowl',    .663,.817,.904,'cupola'],
  ['braced','split',   .694,.782,.914,'louvers'],
  ['braced','brow',    .700,.820,.915,'signal'],
  ['forged','twin',    .685,.859,.907,'rack'],
  ['forged','cluster', .729,.809,.909,'port'],
  ['forged','cluster', .706,.903,.901,'shields'],
  ['forged','cluster', .749,.855,.883,'signal'],
  ['forged','cluster', .757,.897,.912,'visor']
];

// Mount, casing, canisters, width, crown height, reach and fittings.
const flamethrowerLayouts=[
  ['field','kettle','single',  .363,.555,.772,'bolts'],
  ['field','kettle','single',  .392,.593,.790,'handle'],
  ['field','lidded','reserve', .409,.606,.796,'hatch'],
  ['field','cowl',  'reserve', .432,.630,.817,'fins'],
  ['iron', 'lidded','pair',    .450,.610,.810,'hatch'],
  ['iron', 'cowl',  'pair',    .477,.649,.826,'handle'],
  ['iron', 'hood',  'tall',    .480,.683,.822,'ports'],
  ['iron', 'cowl',  'pair',    .510,.664,.831,'grille'],
  ['bed',  'hood',  'tall',    .535,.677,.845,'fins'],
  ['bed',  'lidded','pair',    .542,.620,.841,'ports'],
  ['bed',  'hood',  'pair',    .564,.694,.855,'hatch'],
  ['bed',  'mantle','tall',    .576,.716,.840,'fins'],
  ['rim',  'hood',  'pair',    .589,.707,.852,'grille'],
  ['rim',  'cowl',  'tall',    .610,.683,.852,'hatch'],
  ['rim',  'mantle','pair',    .618,.727,.847,'brace'],
  ['rim',  'hood',  'tall',    .613,.749,.857,'ports'],
  ['rim',  'mantle','pair',    .666,.688,.844,'handle'],
  ['deck', 'gantry','crossbar',.640,.684,.846,'grille'],
  ['deck', 'hood',  'crossbar',.660,.727,.849,'fins'],
  ['deck', 'gantry','double',  .680,.670,.838,'ports'],
  ['alloy','arc',   'crossbar',.671,.703,.852,'hatch'],
  ['alloy','mantle','double',  .689,.666,.846,'brace'],
  ['alloy','arc',   'crossbar',.710,.741,.841,'ports'],
  ['alloy','vault', 'double',  .735,.684,.836,'fins'],
  ['alloy','vault', 'crossbar',.747,.725,.843,'crown']
];

// Foundation, enclosure, pod layout, width, reach, height and fittings.
const rocketLauncherLayouts=[
  ['skids', 'open',  'triad',  .91,1.493,.766,'holding bars'],
  ['skids', 'open',  'triad',  .99,1.551,.804,'counterweight'],
  ['tripod','wedge', 'offset',1.04,1.527,.851,'strap saddle'],
  ['tripod','wedge', 'four',  1.08,1.626,.883,'hood'],
  ['stone', 'rack',  'four',  1.13,1.608,.923,'struts'],
  ['stone', 'rack',  'rise',  1.19,1.641,.965,'louvers'],
  ['stone', 'rack',  'drop',  1.26,1.594,1.01,'scope'],
  ['ring',  'shell', 'rise',  1.28,1.650,.984,'hatch'],
  ['ring',  'shell', 'six',   1.33,1.662,1.04,'twin grilles'],
  ['ring',  'shell', 'six',   1.38,1.631,1.09,'signal'],
  ['ring',  'split', 'banks', 1.37,1.653,1.03,'bridge'],
  ['deck',  'split', 'banks', 1.44,1.689,1.10,'shields'],
  ['deck',  'split', 'eight', 1.45,1.643,1.15,'clamps'],
  ['deck',  'split', 'eight', 1.50,1.675,1.18,'twin optics'],
  ['deck',  'split', 'eight', 1.46,1.704,1.22,'crown']
];
const rocketPodPatterns={
  triad:[[-.24,-.11],[.24,-.11],[0,.21]],
  offset:[[-.26,-.13],[.20,-.13],[.13,.22]],
  four:[[-.23,-.15],[.23,-.15],[-.23,.17],[.23,.17]],
  rise:[[-.17,-.16],[.17,-.16],[-.33,.17],[0,.22],[.33,.17]],
  drop:[[-.32,-.18],[0,-.21],[.32,-.18],[-.19,.15],[.19,.15]],
  six:[[-.32,-.16],[0,-.16],[.32,-.16],[-.32,.16],[0,.16],[.32,.16]],
  banks:[[-.38,-.12],[-.16,-.12],[-.27,.19],[.16,-.12],[.38,-.12],[.27,.19]],
  eight:[[-.40,-.17],[-.21,-.17],[-.40,.15],[-.21,.15],[.21,-.17],[.40,-.17],[.21,.15],[.40,.15]]
};

// Lens radius, emitter height, mount, power cells and housing.
const empLauncherLayouts=[
  [.180,.515,'skids',  0,'open'],
  [.188,.535,'skids',  1,'open'],
  [.196,.567,'tripod', 1,'open'],
  [.202,.584,'tripod', 2,'open'],
  [.212,.600,'tripod', 2,'shields'],
  [.216,.624,'tripod', 3,'shields'],
  [.220,.657,'deck',   3,'shields'],
  [.226,.680,'deck',   3,'cowl'],
  [.232,.695,'deck',   4,'cowl'],
  [.238,.725,'deck',   4,'crown']
];

function roundedRing(x,y,z,w,d,radius){
  const r=Math.min(radius,w*.25,d*.25);
  const centers=[[x+w-r,y+r],[x+w-r,y+d-r],[x+r,y+d-r],[x+r,y+r]];
  return centers.flatMap(([cx,cy],corner)=>Array.from({length:4},(_,i)=>{
    const angle=(corner-1+i/3)*Math.PI*.5;
    return [cx+r*Math.cos(angle),cy+r*Math.sin(angle),z];
  }));
}

const plateMeshes=new Map();
function buildingPlateFaces(size){
  if(plateMeshes.has(size))return plateMeshes.get(size);
  const faces=[],inset=size===1?.038:.054,radius=size===1?.106:.157;
  const ring=(offset,z)=>{
    const edge=inset+offset,span=size-edge*2;
    return roundedRing(edge,edge,z,span,span,radius-offset*.78);
  };
  const join=(outer,inner,colors)=>{
    for(let i=0;i<outer.length;i++){
      const j=(i+1)%outer.length;
      faces.push({p:[outer[i],outer[j],inner[j],inner[i]],color:colors[Math.floor(i/4)]});
    }
  };
  // The surface is less than one projected pixel above grade at the base scale.
  const base=ring(0,0),rim=ring(.018,.018),seam=ring(.059,.018),panel=ring(.083,.018);
  join(base,rim,['#557779','#4f6d72','#5e7b7c','#648384']);
  join(rim,seam,['#739495','#6a8d8f','#719391','#739595']);
  join(seam,panel,['#5c7d80','#56787c','#597b7c','#5c7d80']);
  faces.push({p:panel,color:'#6d8e90'});
  const corner=inset+.117,r=size===1?.023:.029;
  for(const x of [corner,size-corner])for(const y of [corner,size-corner]){
    const bolt=(radius,z)=>Array.from({length:8},(_,i)=>{
      const angle=i*Math.PI/4;
      return [x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,z];
    });
    faces.push({p:bolt(r,.020),color:'#53767a'});
    faces.push({p:bolt(r*.64,.023),color:'#94afab'});
  }
  plateMeshes.set(size,faces);
  return faces;
}

// Cutter center and radius are shared by the workshop mesh, its hit mask and animation.
const sawmillLayouts=[
  [[1.02,1.157,.390],.218,'bench','timber','offcuts',.739,.592],
  [[1.01,1.177,.412],.232,'bench','timber','trestle',.821,.617],
  [[1.06,1.187,.455],.243,'bench','timber','vice',.854,.660],
  [[1.02,1.272,.486],.263,'bench','timber','roller',.933,.694],
  [[1.10,1.385,.526],.297,'gable','cedar','plankrack',1.280,.855,1.014,.426],
  [[1.11,1.405,.557],.310,'saltbox','cedar','water',1.337,.882,.972,.429],
  [[1.08,1.428,.575],.319,'shed','masonry','shroud',1.364,.895,1.014,.388],
  [[1.14,1.432,.592],.328,'gable','masonry','flue',1.340,.930,1.054,.458],
  [[1.17,1.457,.606],.339,'bent','masonry','feed',1.385,.924,1.091,.433],
  [[1.12,1.471,.619],.346,'saltbox','copper','monitor',1.406,.949,1.139,.423],
  [[1.09,1.477,.638],.352,'saw','copper','extractor',1.445,.945,1.173,.489],
  [[1.16,1.476,.649],.356,'offset','copper','landing',1.401,.951,1.170,.480],
  [[1.14,1.481,.662],.360,'bent','iron','boiler',1.438,.981,1.150,.503],
  [[1.12,1.489,.670],.363,'gable','iron','belthouse',1.450,.916,1.198,.552],
  [[1.17,1.500,.689],.370,'saw','iron','gantry',1.412,1.003,1.240,.522],
  [[1.09,1.506,.704],.374,'shed','iron','chute',1.458,1.025,1.276,.446],
  [[1.18,1.493,.711],.380,'bent','marine','cyclone',1.436,.960,1.222,.560],
  [[1.13,1.491,.724],.382,'deck','marine','bridge',1.455,1.007,1.304,.181],
  [[1.16,1.503,.729],.385,'offset','marine','crane',1.468,.970,1.306,.527],
  [[1.10,1.522,.737],.386,'saw','marine','pair',1.460,.987,1.320,.561],
  [[1.18,1.518,.747],.393,'saltbox','enamel','gantryhood',1.471,1.035,1.391,.503],
  [[1.14,1.503,.759],.396,'bent','enamel','tanks',1.448,1.020,1.370,.593],
  [[1.17,1.510,.773],.400,'offset','enamel','duplex',1.477,1.040,1.412,.552],
  [[1.12,1.513,.785],.405,'shed','enamel','gallery',1.480,.995,1.438,.448],
  [[1.14,1.507,.799],.416,'deck','enamel','dispatch',1.489,1.021,1.394,.224]
];
function importedMesh(type,level,library=coastalModels){
  const variants=library[type],variant=(level-1)%variants.length,key=type+':'+variant;
  if(importedMeshCache.has(key))return importedMeshCache.get(key);
  const bytes=Uint8Array.from(atob(variants[variant]),value=>value.charCodeAt(0));
  const data=new DataView(bytes.buffer),pointCount=data.getUint16(0,true),faceCount=data.getUint16(2,true);
  const points=[];let offset=4;
  for(let i=0;i<pointCount;i++,offset+=6)points.push([data.getInt16(offset,true)/1000,data.getInt16(offset+2,true)/1000,data.getInt16(offset+4,true)/1000]);
  const faces=[];
  for(let i=0;i<faceCount;i++,offset+=9){
    const color='#'+((bytes[offset]<<16)|(bytes[offset+1]<<8)|bytes[offset+2]).toString(16).padStart(6,'0');
    faces.push({color,p:[points[data.getUint16(offset+3,true)],points[data.getUint16(offset+5,true)],points[data.getUint16(offset+7,true)]]});
  }
  importedMeshCache.set(key,faces);
  return faces;
}
const newBuildingModels=new Set(['hq','lumber','cottage','mine','ironmine','quarry','barracks','armycamp','radar','forge','tower','cannon','mortar','machinegun','flamethrower','rocketlauncher','emplauncher','landmine','antitankmine','empmine','wall','goldstorage','woodstorage','stonestorage','ironstorage','bunker','market','builderhut']);
function buildingMesh(type, level = 1, options = {}) {
  const lv=buildingModelLevel(type,level);
  const imported=!newBuildingModels.has(type)&&typeof coastalModels!=='undefined'&&Object.hasOwn(coastalModels,type)?coastalModels[type].length:0;
  if(imported&&lv===1)return importedMesh(type,lv);
  const F=imported?importedMesh(type,Math.min(lv,imported)).map(face=>({...face})):[],PI=Math.PI;
  const plinthHeight=buildingPlinthHeight(type,lv);
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  const tint = (hex, m = 1) => {
    const v = parseInt(hex.slice(1), 16);
    return '#' + [v >> 16, v >> 8 & 255, v & 255].map(n => Math.round(clamp(n*m,0,255)).toString(16).padStart(2,'0')).join('');
  };
  const rnd = (a,b=0) => { const n = Math.sin(a*127.1+b*311.7+13.91)*43758.5453;return n-Math.floor(n); };
  function face(p,color,bias=0) {
    if(p.length<3)return;
    if(plinthHeight)p=p.map(([x,y,z])=>[x,y,Math.max(0,z-plinthHeight)]);
    F.push({p,color,bias,d:p.reduce((s,v)=>s+v[0]+v[1]+v[2]*.8,0)/p.length+bias});
  }
  const add=(a,b)=>a.map((n,i)=>n+b[i]);
  const mul=(a,s)=>a.map(n=>n*s);
  const sub=(a,b)=>a.map((n,i)=>n-b[i]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>mul(a,1/(Math.hypot(...a)||1));
  function box(x,y,z,w,d,h,col,top=col) {
    if(w<=0||d<=0||h<=0)return;
    face([[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]],tint(top,1.10));
    face([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]],tint(col,.72));
    face([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]],tint(col,.94));
  }
  function bevel(x,y,z,w,d,h,col,e=.022) {
    e=Math.min(e,w*.19,d*.19,h*.37);
    box(x,y,z,w,d,h-e,col);
    face([[x,y,z+h-e],[x+w,y,z+h-e],[x+w-e,y+e,z+h],[x+e,y+e,z+h]],tint(col,.97));
    face([[x+w,y,z+h-e],[x+w,y+d,z+h-e],[x+w-e,y+d-e,z+h],[x+w-e,y+e,z+h]],tint(col,.91));
    face([[x,y+d,z+h-e],[x+w,y+d,z+h-e],[x+w-e,y+d-e,z+h],[x+e,y+d-e,z+h]],tint(col,1.12));
    face([[x,y,z+h-e],[x,y+d,z+h-e],[x+e,y+d-e,z+h],[x+e,y+e,z+h]],tint(col,1.04));
    face([[x+e,y+e,z+h],[x+w-e,y+e,z+h],[x+w-e,y+d-e,z+h],[x+e,y+d-e,z+h]],tint(col,1.16));
  }
  function tube(a,b,r1,r2,col,n=12,cap=true) {
    const axis=norm(sub(b,a)),u=norm(cross(axis,Math.abs(axis[2])<.9?[0,0,1]:[0,1,0])),v=cross(axis,u),A=[],B=[];
    for(let i=0;i<n;i++){const q=2*PI*i/n,r=add(mul(u,Math.cos(q)),mul(v,Math.sin(q)));A.push(add(a,mul(r,r1)));B.push(add(b,mul(r,r2)));}
    for(let i=0;i<n;i++) {const j=(i+1)%n,q=2*PI*(i+.5)/n,nn=add(mul(u,Math.cos(q)),mul(v,Math.sin(q)));const light=.76+.19*nn[2]-.12*nn[0]+.09*nn[1];face([A[i],A[j],B[j],B[i]],tint(col,light));}
    if(cap){face(A,tint(col,.83));face(B,tint(col,1.10));}
  }
  const cyl=(x,y,z,r,h,col,n=12,r2=r)=>tube([x,y,z],[x,y,z+h],r,r2,col,n);
  const beam=(a,b,r,col,n=4)=>tube(a,b,r,r,col,n);
  function ellipsoid(x,y,z,rx,ry,rz,col,seg=10,rings=5,rough=0) {
    const p=(i,j)=>{const a=2*PI*i/seg,b=-PI/2+PI*j/rings,k=1+rough*(rnd(i,j)-.5);return [x+rx*Math.cos(b)*Math.cos(a)*k,y+ry*Math.cos(b)*Math.sin(a)*k,z+rz*Math.sin(b)*k];};
    for(let j=0;j<rings;j++)for(let i=0;i<seg;i++){const a=2*PI*(i+.5)/seg,b=-PI/2+PI*(j+.5)/rings,l=.83+.20*Math.sin(b)-.14*Math.cos(a)*Math.cos(b)+.10*Math.sin(a)*Math.cos(b);face([p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1)],tint(col,l));}
  }
  function stone(x,y,z,w,d,h,col='#acb1a3',unit=.25) {
    box(x,y,z,w,d,h,tint(col,.65));
    const rows=Math.ceil(h/.24),rh=h/rows;
    for(let j=0;j<rows;j++) {
      for(let i=-1;i<Math.ceil(w/unit)+1;i++) {const a=Math.max(0,i*unit+(j%2)*unit*.5),b=Math.min(w,(i+1)*unit+(j%2)*unit*.5);if(b-a>.015)bevel(x+a+.006,y+d-.024,z+j*rh+.007,b-a-.012,.041,rh-.013,tint(col,.93+rnd(i,j)*.14),.012);}
      for(let i=-1;i<Math.ceil(d/unit)+1;i++) {const a=Math.max(0,i*unit+(j%2)*unit*.5),b=Math.min(d,(i+1)*unit+(j%2)*unit*.5);if(b-a>.015)bevel(x+w-.024,y+a+.006,z+j*rh+.007,.041,b-a-.012,rh-.013,tint(col,.83+rnd(j,i)*.12),.012);}
    }
    // A separate coping course catches the sun, including chipped corners.
    box(x+.008,y+.008,z+h-.012,w-.016,d-.016,.016,tint(col,1.03));
  }
  function plank(x,y,z,w,d,h,col='#9e663c',along='y') {
    bevel(x,y,z,w,d,h,col,.012);
    const n=along==='y'?Math.floor(w/.17):Math.floor(d/.17);
    for(let i=1;i<=n;i++) {
      if(along==='y')box(x+i*w/(n+1),y+.005,z+h+.001,.009,d-.01,.002,tint(col,.62));
      else box(x+.005,y+i*d/(n+1),z+h+.001,w-.01,.009,.002,tint(col,.62));
    }
  }
  function nail(x,y,z,r=.012,col='#d4c7a5') {ellipsoid(x,y,z,r,r*.6,r,col,6,3);}
  function facade(side,x,y) {
    const P=(u,z,t=0)=>side==='x'?[x+t,y+u,z]:[x+u,y+t,z];
    return {
      quad:(u,z,w,h,col,t=0)=>face([P(u,z,t),P(u+w,z,t),P(u+w,z+h,t),P(u,z+h,t)],col,.001),
      slab:(u,z,w,h,depth,col,t=0)=>{if(side==='x')box(x+t,y+u,z,depth,w,h,col);else box(x+u,y+t,z,w,depth,h,col);},
      beam:(u,z,uu,zz,r,col,t=.02)=>beam(P(u,z,t),P(uu,zz,t),r,col),
      p:P
    };
  }
  function windowAt(side,x,y,z,w=.3,h=.4,shutters=false,flowerbox=false) {
    const s=facade(side,x,y),dark='#3c3027',trim='#a77b4c';
    s.slab(-.043,z-.045,w+.086,h+.09,.032,dark);
    s.quad(0,z,w,h,'#d49a48',.035);
    s.quad(.013,z+h*.12,w*.42,h*.82,'#ffdb85',.037);
    s.quad(w*.54,z+.015,w*.40,h*.89,'#efb85f',.038);
    s.quad(.026,z+h*.6,w*.31,h*.26,'#fff0b0',.039);
    for(const u of [-.031,w-.005])s.slab(u,z-.024,.037,h+.054,.054,trim);
    for(const zz of [z-.03,z+h-.005])s.slab(-.032,zz,w+.069,.04,.054,trim);
    s.slab(w*.48,z,.028,h,.055,'#80562f');s.slab(0,z+h*.47,w,.025,.057,'#80562f');
    s.slab(-.065,z-.072,w+.13,.043,.10,'#ba9768');
    if(shutters)for(const u of [-w*.31-.06,w+.062]){
      s.slab(u,z-.015,w*.27,h+.03,.048,'#457987');
      for(let i=1;i<4;i++)s.quad(u+.006,z+i*h/4,w*.25,.013,'#2c5358',.052);
      s.slab(u+.01,z+.035,w*.25,.027,.060,'#89a6a0');s.slab(u+.01,z+h-.06,w*.25,.027,.060,'#89a6a0');
    }
    if(flowerbox){const a=s.p(-.06,z-.18,.03);planter(a[0],a[1],a[2],side==='x'?.18:w+.12,side==='x'?w+.12:.18);}
  }
  function door(side,x,y,z,w=.4,h=.65,arch=false) {
    const s=facade(side,x,y);s.slab(-.045,z-.02,w+.09,h+.06,.027,'#382c22');s.slab(0,z,w,h,.042,'#89502d');
    for(let i=1;i<5;i++)s.quad(w*i/5,z+.02,.008,h-.03,'#5e3825',.045);
    for(const zz of [z+h*.17,z+h*.75]){s.slab(.023,zz,w-.046,.037,.056,'#655448');for(const xx of [.052,w-.06]){const p=s.p(xx,zz+.019,.061);nail(...p,.012,'#c6ae78');}}
    s.slab(-.037,z,.035,h,.075,'#c29259');s.slab(w+.003,z,.036,h,.075,'#c29259');s.slab(-.048,z+h-.005,w+.096,.056,.08,'#b3834b');
    const hpos=s.p(w*.77,z+h*.48,.068);ellipsoid(...hpos,.027,.019,.035,'#d4ad57',8,4);s.quad(w*.76,z+h*.43,.012,.07,'#342b24',.095);
    if(arch){for(let i=0;i<7;i++){const a=PI*i/6,b=PI*(i+1)/6;face([s.p(w/2+Math.cos(a)*(w/2+.05),z+h+Math.sin(a)*.12,.02),s.p(w/2+Math.cos(b)*(w/2+.05),z+h+Math.sin(b)*.12,.02),s.p(w/2+Math.cos(b)*(w/2+.09),z+h+Math.sin(b)*.17,.03),s.p(w/2+Math.cos(a)*(w/2+.09),z+h+Math.sin(a)*.17,.03)],'#b4aa8c');}}
  }
  function flower(x,y,z,col='#e8a1af',s=1) {
    beam([x,y,z],[x+.014*s,y,z+.13*s],.009*s,'#437840');
    for(let k=0;k<5;k++){let a=k*PI*2/5,dx=Math.cos(a),dy=Math.sin(a);face([[x+dx*.009*s,y+dy*.009*s,z+.132*s],[x+dx*.029*s-dy*.018*s,y+dy*.029*s+dx*.018*s,z+.143*s],[x+dx*.051*s,y+dy*.051*s,z+.135*s],[x+dx*.029*s+dy*.018*s,y+dy*.029*s-dx*.018*s,z+.129*s]],col);}
    face(Array.from({length:6},(_,i)=>[x+Math.cos(i*PI/3)*.016*s,y+Math.sin(i*PI/3)*.016*s,z+.145*s]),'#ffe0a0');
  }
  function shrub(x,y,z,r=.16,flowers=false) {
    for(let i=0;i<5;i++){const a=i*2.4;ellipsoid(x+Math.cos(a)*r*.45,y+Math.sin(a)*r*.45,z+r*.5+(i%2)*r*.2,r*.63,r*.6,r*.55,i%2?'#568745':'#6e9a4c',7,3,.12);}
    if(flowers)for(let i=0;i<5;i++){const a=i*2.3;flower(x+Math.cos(a)*r*.45,y+Math.sin(a)*r*.5,z+r*.8,['#f4cfd1','#f2af76','#f2e5ac'][i%3],.6);}
  }
  function planter(x,y,z,w=.45,d=.19) {
    box(x,y,z,w,d,.12,'#714c30');plank(x-.015,y+d-.04,z+.03,w+.03,.045,.11,'#b37e49','x');
    for(const xx of [x+.015,x+w-.045])box(xx,y-.015,z,.034,d+.03,.15,'#d0a667');
    for(let i=0;i<Math.max(2,Math.floor(w/.14));i++){const xx=x+.07+i*(w-.12)/Math.max(1,Math.floor(w/.14)-1);shrub(xx,y+d*.48,z+.13,.08);flower(xx,y+d*.55,z+.2,['#efc7c6','#ef9b9a','#f9db91'][i%3],.6);}
  }
  function lantern(x,y,z,s=1) {
    box(x-.065*s,y-.062*s,z,.13*s,.124*s,.022*s,'#403e33');
    box(x-.045*s,y-.043*s,z+.022*s,.09*s,.086*s,.14*s,'#ffc16a','#ffe9a2');
    for(const [dx,dy] of [[-.058,-.055],[.046,-.055],[-.058,.043],[.046,.043]])box(x+dx*s,y+dy*s,z+.01*s,.015*s,.015*s,.17*s,'#5c5943');
    tube([x,y,z+.168*s],[x,y,z+.225*s],.095*s,.022*s,'#5b5847',4);cyl(x,y,z+.226*s,.017*s,.035*s,'#bc9b58',8);
  }
  function flag(x,y,z,col='#317f70',s=1) {
    cyl(x,y,z,.024*s,.83*s,'#ad7843',8,.018*s);ellipsoid(x,y,z+.86*s,.042*s,.042*s,.046*s,'#d8b45d',8,4);
    const pts=[[x+.022*s,y,z+.78*s],[x+.19*s,y-.035*s,z+.80*s],[x+.39*s,y+.025*s,z+.74*s],[x+.38*s,y+.024*s,z+.40*s],[x+.20*s,y-.025*s,z+.34*s],[x+.022*s,y,z+.40*s]];
    face([pts[0],pts[1],pts[4],pts[5]],tint(col,1.05));face([pts[1],pts[2],pts[3],pts[4]],tint(col,.85));
    // Gold leaf crest on the standard.
    face([[x+.17*s,y+.008*s,z+.61*s],[x+.23*s,y+.009*s,z+.68*s],[x+.28*s,y+.01*s,z+.60*s],[x+.23*s,y+.01*s,z+.48*s]],'#e8c473',.02);
  }
  function roofTile(P, u0,u1,v0,v1,col) {
    const low=[P(u0,v0),P(u1,v0),P(u1,v1),P(u0,v1)];
    const high=low.map(p=>[p[0],p[1],p[2]+.038]);
    face(high,col);
    face([low[2],low[3],high[3],high[2]],tint(col,.62));
    face([low[1],low[2],high[2],high[1]],tint(col,.79));
    // Thin sunlit bevel, rather than a flat checkerboard on the roof.
    const aa=P(u0,v1-.022),bb=P(u1,v1-.022);aa[2]+=.039;bb[2]+=.039;
    face([aa,bb,high[2],high[3]],tint(col,1.13),.001);
  }
  function roof(x,y,z,w,d,h,col,hip=false) {
    const e=.115;x-=e;y-=e;w+=e*2;d+=e*2;
    const glaze={
      '#4c86a3':'#3d91ac','#b54d40':'#c46046','#a84c3d':'#bd6045',
      '#b6694f':'#c8724a','#b96d51':'#d28355','#c39442':'#d29e41',
      '#3d8d78':'#218c80','#397e68':'#298c7b'
    };
    col=glaze[col]||col;
    const ridgeX=x+w*.5;
    const panels = hip ? [
      [[x,y,z],[x+w,y,z],[x+w*.65,y+d*.40,z+h],[x+w*.35,y+d*.40,z+h]],
      [[x+w,y,z],[x+w,y+d,z],[x+w*.65,y+d*.60,z+h],[x+w*.65,y+d*.40,z+h]],
      [[x+w,y+d,z],[x,y+d,z],[x+w*.35,y+d*.60,z+h],[x+w*.65,y+d*.60,z+h]],
      [[x,y+d,z],[x,y,z],[x+w*.35,y+d*.40,z+h],[x+w*.35,y+d*.60,z+h]]
    ] : [
      [[x,y,z],[x,y+d,z],[ridgeX,y+d,z+h],[ridgeX,y,z+h]],
      [[x+w,y+d,z],[x+w,y,z],[ridgeX,y,z+h],[ridgeX,y+d,z+h]]
    ];
    if(!hip) {
      face([[x,y+d,z],[x+w,y+d,z],[ridgeX,y+d,z+h]],'#bc9569');
      for(let i=0;i<5;i++){const zz=z+(i+.1)*h/5,half=w*.5*(1-(zz-z)/h);face([[ridgeX-half,y+d+.004,zz],[ridgeX+half,y+d+.004,zz],[ridgeX+half,y+d+.004,zz+.012],[ridgeX-half,y+d+.004,zz+.012]],'#956d47');}
      beam([x,y+d+.016,z],[ridgeX,y+d+.016,z+h],.035,'#5f442e');beam([ridgeX,y+d+.016,z+h],[x+w,y+d+.016,z],.035,'#5f442e');beam([ridgeX,y+d+.02,z],[ridgeX,y+d+.02,z+h-.035],.026,'#785536');
    }
    panels.forEach((q,j)=>{
      face(q,tint(col,.55));
      const P=(u,v)=>q[0].map((_,k)=>(q[0][k]*(1-u)+q[1][k]*u)*(1-v)+(q[3][k]*(1-u)+q[2][k]*u)*v);
      const span=Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]);const cols=Math.max(3,Math.ceil(span/.32)),rows=Math.max(3,Math.ceil(h/.22));
      for(let row=0;row<rows;row++)for(let i=-1;i<cols;i++) {
        const shift=(row%2)*.5,u0=Math.max(0,(i+shift)/cols+.004),u1=Math.min(1,(i+1+shift)/cols-.004);
        if(u1-u0<.01)continue;
        const v0=row/rows+.006,v1=Math.min(1,(row+1)/rows+.036), l=(j===1?.85:1.02)+rnd(i+row*7,j)*.15;
        roofTile(P,u0,u1,v0,v1,tint(col,l));
      }
    });
    // Eave fascia and a separate drip edge keep the roof silhouette crisp.
    box(x,y,z-.045,w,d,.045,'#4d3a2e');box(x,y+d-.032,z-.065,w,.045,.07,'#ad8350');box(x+w-.032,y,z-.065,.045,d,.07,'#8b643d');
    if(hip){
      bevel(x+w*.35,y+d*.40,z+h,.30*w,.20*d,.056,tint(col,1.12),.015);
      for(const [corner,end] of [[[x,y,z],[x+w*.35,y+d*.40,z+h]],[[x+w,y,z],[x+w*.65,y+d*.40,z+h]],[[x+w,y+d,z],[x+w*.65,y+d*.60,z+h]],[[x,y+d,z],[x+w*.35,y+d*.60,z+h]]])beam(corner.map((n,k)=>k===2?n+.035:n),end.map((n,k)=>k===2?n+.035:n),.026,tint(col,1.12));
    } else {
      const n=Math.ceil(d/.19);for(let i=0;i<n;i++)tube([ridgeX,y+i*d/n,z+h+.025],[ridgeX,y+(i+1)*d/n-.008,z+h+.025],.048,.049,tint(col,1.12),8);
    }
  }
  function barrel(x,y,z=.0,r=.14,h=.31) {
    const a=[z,z+h*.2,z+h*.78,z+h],rs=[r*.88,r,r,r*.88];
    for(let k=0;k<3;k++)tube([x,y,a[k]],[x,y,a[k+1]],rs[k],rs[k+1],'#b08049',12);
    for(const zz of [z+h*.18,z+h*.77])cyl(x,y,zz,r*1.025,.032,'#5a645a',12);
    cyl(x,y,z+h+.003,r*.85,.014,'#c2965e',12);
    for(let i=0;i<6;i++){const ang=(i+.5)*2*PI/12,xx=x+Math.cos(ang)*r,yy=y+Math.sin(ang)*r;beam([xx,yy,z+.04],[xx,yy,z+h-.04],.005,'#775331');}
    box(x-.01,y-r*.7,z+h+.019,.012,r*1.4,.003,'#82603e');
  }
  function crate(x,y,z=0,s=.27) {
    box(x,y,z,s,s,s,'#9e6c3b');plank(x,y,z+s-.025,s,s,.025,'#be9257');
    for(const side of ['x','y']){const a=side==='x'?facade('x',x+s,y):facade('y',x,y+s);for(const u of [.015,s-.06])a.slab(u,z+.01,.04,s-.02,.025,'#c39a61');a.slab(.01,z+.01,s-.02,.04,.027,'#c39a61');a.slab(.01,z+s-.05,s-.02,.04,.027,'#c39a61');a.beam(.038,z+.05,s-.038,z+s-.05,.018,'#c19a63',.035);}
  }
  function sack(x,y,z=0,s=.15,col='#d7bd86') {
    ellipsoid(x,y,z+s*.85,s*.83,s*.70,s*.88,col,10,6,.1);cyl(x,y,z+s*1.48,s*.34,s*.23,tint(col,.86),9,s*.27);cyl(x,y,z+s*1.60,s*.32,s*.05,'#846543',9);}
  function log(x,y,z,r=.105,len=.53) {
    tube([x,y,z+r],[x,y+len,z+r],r,r,'#8b5f36',12);
    const yy=y+len+.004;for(let i=0;i<4;i++){const rr=r*(1-i*.22);face(Array.from({length:16},(_,j)=>[x+Math.cos(j*PI/8)*rr,yy+i*.001,z+r+Math.sin(j*PI/8)*rr]),i%2?'#a57844':'#d6b77d',.002);}
    for(let i=0;i<4;i++){const a=i*PI/2+.5;beam([x+Math.cos(a)*r,y,z+r+Math.sin(a)*r],[x+Math.cos(a)*r,y+len-.015,z+r+Math.sin(a)*r],.007,'#b0824e');}
  }
  function stairs(x,y,w,count=.3) { for(let i=0;i<3;i++)bevel(x,y+i*.115,.006,w,.135,.25-i*.075,'#b9b8a5',.014); }
  function chimney(x,y,z,w=.27,h=.7) {stone(x,y,z,w,w,h,'#8e8f84',.15);bevel(x-.038,y-.038,z+h-.025,w+.076,w+.076,.074,'#b8ae95',.012);box(x+.035,y+.035,z+h+.051,w-.07,w-.07,.003,'#403f3c');}
  function post(x,y,z=0,h=.52) {bevel(x-.047,y-.047,z,.094,.094,h,'#ab7845',.022);bevel(x-.065,y-.065,z+h-.02,.13,.13,.08,'#d1a465',.022);box(x-.05,y+.048,z+.08,.10,.017,.033,'#75634b');}
  function fence(a,b,h=.42) {const d=Math.hypot(a[0]-b[0],a[1]-b[1]),n=Math.max(1,Math.round(d/.38));for(let i=0;i<=n;i++)post(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,0,h);for(const z of [.15,.31])beam([a[0],a[1],z],[b[0],b[1],z],.034,'#986639');}
  function wheel(x,y,z,r=.37,axis='x') {
    const P=(u,v,t=0)=>axis==='x'?[x+t,y+u,z+v]:[x+u,y+t,z+v];
    for(let side=0;side<2;side++)for(let i=0;i<16;i++){const a=i*2*PI/16,b=(i+1)*2*PI/16;beam(P(Math.cos(a)*r,Math.sin(a)*r,side*.13),P(Math.cos(b)*r,Math.sin(b)*r,side*.13),.035,'#b17d43');}
    for(let i=0;i<8;i++){let a=i*PI/4;beam(P(0,0,.15),P(Math.cos(a)*r*.91,Math.sin(a)*r*.91,.15),.025,'#c99b59');}
    for(let i=0;i<12;i++){const a=i*PI/6,rr=r*.95;const p=P(Math.cos(a)*rr,Math.sin(a)*rr);tube(p,P(Math.cos(a)*rr,Math.sin(a)*rr,.16),.067,.067,'#946239',4);}
    tube(P(0,0,-.03),P(0,0,.19),.085,.085,'#725238',12);tube(P(0,0,.19),P(0,0,.22),.043,.043,'#d2a35c',10);
  }
  function rock(x,y,z,r=.23,col='#a2aaa1') {ellipsoid(x,y,z+r*.55,r,r*.83,r*.63,col,7,4,.28);}
  function pavers(x,y,w,d) {box(x,y,0,w,d,.05,'#8f876b');for(let i=0;i<Math.ceil(w/.27);i++)for(let j=0;j<Math.ceil(d/.27);j++){const ww=Math.min(.256,w-i*.27),dd=Math.min(.256,d-j*.27);if(ww>0&&dd>0)bevel(x+i*.27,y+j*.27,.04,ww,dd,.055,tint('#c2b899',.96+rnd(i,j)*.105),.021);}}
  function blade(a,b,width,col) {const v=norm(sub(b,a)),u=norm(cross(v,[0,1,0]));face([add(a,mul(u,width*.25)),add(a,mul(u,-width*.25)),add(b,mul(u,-width*.5)),add(b,mul(u,width*.5))],col);}
  function shield(x,y,z,s=.2,col='#2f7380') {
    face([[x-s*.48,y,z+s],[x+s*.48,y,z+s],[x+s*.44,y,z+s*.30],[x,y,z],[x-s*.44,y,z+s*.30]],'#c8ae6d');face([[x-s*.35,y+.006,z+s*.87],[x+s*.35,y+.006,z+s*.87],[x+s*.31,y+.006,z+s*.35],[x,y+.006,z+s*.14],[x-s*.31,y+.006,z+s*.35]],col,.002);face([[x-.018,y+.012,z+s*.29],[x+.018,y+.012,z+s*.29],[x+.018,y+.012,z+s*.75],[x-.018,y+.012,z+s*.75]],'#e4d296',.003);
  }

  // V11 construction kit. All six faces are emitted for pieces that may turn or
  // join in either grid direction; the original fixed-view architecture stays intact.
  function solidBox(x,y,z,w,d,h,col,top=col) {
    box(x,y,z,w,d,h,col,top);
    face([[x,y,z],[x,y+d,z],[x,y+d,z+h],[x,y,z+h]],tint(col,.83));
    face([[x,y,z],[x+w,y,z],[x+w,y,z+h],[x,y,z+h]],tint(col,.76));
    face([[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]],tint(col,.60));
  }
  function ring(x,y,z,outer,inner,h,col,n=16) {
    for(let i=0;i<n;i++){
      const a=i*2*PI/n,b=(i+1)*2*PI/n;
      const P=(r,t,zz)=>[x+Math.cos(t)*r,y+Math.sin(t)*r,zz];
      const A=P(outer,a,z),B=P(outer,b,z),C=P(inner,b,z),D=P(inner,a,z);
      face([A,B,P(outer,b,z+h),P(outer,a,z+h)],tint(col,.79+.12*Math.sin((a+b)/2)));
      face([C,D,P(inner,a,z+h),P(inner,b,z+h)],tint(col,.65));
      face([P(outer,a,z+h),P(outer,b,z+h),P(inner,b,z+h),P(inner,a,z+h)],tint(col,1.12));
    }
  }
  function coins(x,y,z=.1,count=4,r=.055){
    for(let i=0;i<count;i++)cyl(x,y,z+i*.025,r,.021,i%2?'#dba93d':'#ebc45d',12);
    cyl(x,y,z+count*.025,r*.64,.004,'#f8d98a',12);
  }
  function ribbedRoof(x,y,z,w,d,rise,color){
    const sheets=Math.max(4,Math.round(w/.12)),edge=.07;
    const at=(u,v,off=0)=>[x+u*(w+edge*2)-edge,y+v*(d+edge*2)-edge,z+rise*(1-v)+off];
    for(let i=0;i<sheets;i++){
      const a=i/sheets,b=(i+1)/sheets;
      face([at(a,0),at(b,0),at(b,1),at(a,1)],tint(color,i%3===0?1.035:.99));
      beam(at(a,0,.012),at(a,1,.012),.012,tint(color,1.12),4);
    }
    beam(at(0,1,-.025),at(1,1,-.025),.034,tint(color,.68),4);
    face([[x,y+d,z],[x,y,z+rise],[x,y,z]],tint(color,.67));
    face([[x+w,y+d,z],[x+w,y,z],[x+w,y,z+rise]],tint(color,.79));
    face([[x,y,z],[x+w,y,z],[x+w,y,z+rise],[x,y,z+rise]],tint(color,.73));
  }
  function glassBand(side,x,y,z,width,height,panes){
    const f=facade(side,x,y);
    f.slab(0,z,width,height,.025,'#465c5d');
    for(let i=0;i<panes;i++){
      const span=width/panes;
      f.quad(span*i+.020,z+.028,span-.040,height-.055,i%3===1?'#98c2c6':'#6b9da5',.033);
      f.quad(span*i+.034,z+height*.60,span*.45,.019,'#cee1d4',.037);
    }
    f.slab(-.018,z-.009,width+.036,.035,.041,'#b9c6be');
  }
  function rooftopDish(x,y,z,r,{angle=.86,tone='#c6cec1'}={}){
    cyl(x,y,z,r*.405,.073,'#344854',16,r*.366);
    cyl(x,y,z+.06,r*.282,.137,'#6b8893',14,r*.245);
    const center=[x,y,z+.287];
    const across=[Math.sin(angle),-Math.cos(angle),0];
    const normal=norm([Math.cos(angle)*.67,Math.sin(angle)*.67,.742]);
    const up=cross(across,normal);
    const radial=a=>add(mul(across,Math.cos(a)*1.108),mul(up,Math.sin(a)));
    const pt=(t,a,depth=0)=>add(add(center,mul(radial(a),r*t)),mul(normal,r*(.481*t*t+depth)));
    const bowl=[0,.16,.34,.53,.71,.86,.96,1],segments=36;
    for(let i=0;i<segments;i++){
      const a=i*2*PI/segments,b=(i+1)*2*PI/segments;
      const direction=norm(radial((a+b)*.5));
      for(let j=0;j<bowl.length-1;j++){
        const u=bowl[j],v=bowl[j+1];
        const n=norm(sub(normal,mul(direction,(u+v)*.49)));
        const light=.67-.29*n[0]+.14*n[1]+.29*n[2]+.085*((u+v)*.5);
        face([pt(u,a),pt(v,a),pt(v,b),pt(u,b)],tint(tone,light));
        face([pt(u,a,-.082),pt(u,b,-.082),pt(v,b,-.082),pt(v,a,-.082)],tint('#729398',.82+direction[2]*.16));
      }
      face([pt(1,a,-.082),pt(1,b,-.082),pt(1.014,b,.008),pt(1.014,a,.008)],tint('#96b0b0',1+direction[2]*.15));
      face([pt(1.014,a,.008),pt(1.014,b,.008),pt(.966,b,.014),pt(.966,a,.014)],tint('#e2e1d5',.94+direction[2]*.13));
    }
    // A welded fork and a single offset feed keep the front of the dish open.
    for(const side of [-1,1])
      beam([x+side*.088,y,z+.105],pt(.40,side*.24+PI*.5,-.070),.035,'#496b78',8);
    const receiver=add(add(center,mul(normal,r*.82)),mul(across,r*.122));
    const hinge=pt(.87,PI*.34);
    beam(hinge,receiver,.022,'#344d58',8);
    beam(pt(.83,PI*.63),add(receiver,mul(normal,-.025)),.013,'#586d73',6);
    tube(add(receiver,mul(normal,-.056)),add(receiver,mul(normal,.038)),r*.13,r*.095,'#cd9959',12);
    tube(add(receiver,mul(normal,.037)),add(receiver,mul(normal,.053)),r*.096,r*.088,'#e9dfba',12);
    for(const a of [0,1.8,3.52,5.06]){
      const bolt=pt(.941,a,.013);
      ellipsoid(...bolt,.016,.016,.014,'#9cb4ac',8,4);
    }
  }
  function roofVent(x,y,z,w,d,color){
    bevel(x,y,z,w,d,.13,color,.024);
    for(let i=0;i<5;i++)box(x+.042+i*(w-.08)*.20,y+d-.006,z+.046,(w-.08)*.12,.023,.041,'#3f5757');
    bevel(x-.022,y-.016,z+.114,w+.044,d+.027,.058,tint(color,1.12),.021);
  }
  function rail(a,b,color,height=.18){
    const span=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.ceil(span/.28);
    for(let i=0;i<=count;i++){
      const p=a.map((v,k)=>v+(b[k]-v)*i/count);
      beam(p,[p[0],p[1],p[2]+height],.018,color);
    }
    for(const z of [.08,height])beam([a[0],a[1],a[2]+z],[b[0],b[1],b[2]+z],.017,color);
  }
  function clippedRing(x,y,z,w,d,corner){
    const c=Math.min(corner,w*.25,d*.25);
    return [[x+c,y,z],[x+w-c,y,z],[x+w,y+c,z],[x+w,y+d-c,z],
      [x+w-c,y+d,z],[x+c,y+d,z],[x,y+d-c,z],[x,y+c,z]];
  }
  function slopedCourse(x,y,z,w,d,h,setback,color){
    const base=clippedRing(x,y,z,w,d,setback*.81);
    const top=clippedRing(x+setback,y+setback,z+h,w-2*setback,d-2*setback,setback*.66);
    const shades=[.86,.91,.79,.96,1.03,1.10,1.03,1.06];
    for(let i=0;i<8;i++){
      const n=(i+1)%8;
      face([base[i],base[n],top[n],top[i]],tint(color,shades[i]));
    }
    face(top,tint(color,1.15));
  }
  function shellCourse(lower,upper,col,light=.89){
    for(let i=0;i<lower.length;i++){
      const j=(i+1)%lower.length;
      const normal=norm(cross(sub(lower[j],lower[i]),sub(upper[i],lower[i])));
      face([lower[i],lower[j],upper[j],upper[i]],tint(col,light+normal[1]*.13-normal[0]*.10+normal[2]*.20));
    }
  }
  function fieldSandbag(x,y,z,angle,tone,segments=14,rings=7){
    const length=.193,width=.108,height=.072;
    const shape=(value,exp)=>Math.sign(value)*Math.abs(value)**exp;
    const point=(i,j)=>{
      const a=2*PI*i/segments,b=PI*(j/rings-.5);
      const flatten=shape(Math.cos(b),.61),crease=1+(.095*(rnd(i,j)-.5));
      const u=length*shape(Math.cos(a),.56)*flatten*crease;
      const v=width*shape(Math.sin(a),.69)*flatten*crease;
      return [x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle),z+height+height*shape(Math.sin(b),.72)*crease];
    };
    for(let i=0;i<segments;i++){
      for(let j=0;j<rings;j++){
        const a=(i+.5)*2*PI/segments+angle,b=PI*((j+.5)/rings-.5);
        const light=.84+Math.sin(b)*.21-.13*Math.cos(a)+.075*Math.sin(a);
        face([point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1)],tint(tone,light));
      }
    }
    const seam=Math.floor(rings/2);
    for(let i=0;i<segments;i++){
      if(i===5||i===12)continue;
      beam(point(i,seam),point(i+1,seam),.006,tint(tone,.76),4);
    }
  }
  function archCanopy(x,y,z,w,d,height,color){
    const steps=10,end=y+d;
    const arch=(i,at,offset=0)=>{
      const a=(1-i/steps)*PI;
      return [x+w*.5+(w*.5+offset)*Math.cos(a),at,z+(height+offset)*Math.sin(a)];
    };
    for(let i=0;i<steps;i++){
      const a=arch(i,y),b=arch(i+1,y),c=arch(i+1,end),e=arch(i,end);
      face([a,b,c,e],tint(color,.73+.30*Math.sin((i+.5)*PI/steps)));
      for(const yy of [y+.026,y+d*.38,y+d*.68,end-.026])
        beam(arch(i,yy,.016),arch(i+1,yy,.016),.016,tint(color,1.22),5);
    }
  }
  function blockStripes(x,y,z,width,height,color){
    const f=facade('y',x,y);
    for(let i=0;i<4;i++){
      const offset=i*width*.25;
      face([f.p(offset,z,.013),f.p(offset+width*.115,z,.013),
        f.p(offset+width*.215,z+height,.013),f.p(offset+width*.10,z+height,.013)],color,.004);
    }
  }
  function headquartersProgression(){
    // Body width and roof pitch change independently of the equipment. This keeps
    // the coastal command post recognizable without repeating the same shell.
    const layouts=[
      ['lime',    2.02,1.72,.805,.352,'cedar',  'hip',   'stairs'],
      ['lime',    1.93,1.82,.869,.413,'cedar',  'shed',  'hood'],
      ['stone',   2.09,1.76,.906,.303,'amber',  'offset','porch'],
      ['stone',   2.11,1.81,.941,.374,'copper', 'split', 'stairs'],
      ['lime',    2.08,1.83,.993,.391,'cedar',  'hip',   'hood'],
      ['lime',    2.13,1.78,1.018,.328,'harbor','split', 'porch'],
      ['stone',   2.02,1.91,1.042,.388,'tide',  'shed',  'ramp'],
      ['concrete',2.17,1.83,1.064,.332,'harbor','crown', 'hatch'],
      ['concrete',2.14,1.87,1.092,.385,'tide',  'offset','porch'],
      ['concrete',2.16,1.87,1.114,.351,'harbor','split', 'ramp'],
      ['concrete',2.10,1.90,1.155,.380,'ocean', 'hip',   'hatch'],
      ['steel',   2.16,1.77,1.186,.351,'tide',  'shed',  'hatch'],
      ['concrete',2.17,1.91,1.195,.392,'harbor','crown', 'ramp'],
      ['steel',   2.10,1.90,1.211,.338,'tide',  'offset','hatch'],
      ['concrete',2.20,1.83,1.228,.366,'ocean', 'split', 'porch'],
      ['steel',   2.19,1.90,1.251,.327,'harbor','crown', 'ramp'],
      ['concrete',2.22,1.84,1.271,.454,'tide',  'offset','hatch'],
      ['steel',   2.14,1.91,1.290,.336,'ocean', 'split', 'ramp'],
      ['concrete',2.22,1.94,1.313,.373,'harbor','hip',   'hatch'],
      ['steel',   2.19,1.85,1.327,.336,'tide',  'crown', 'ramp'],
      ['concrete',2.24,1.94,1.348,.368,'ocean', 'offset','hatch'],
      ['steel',   2.23,1.91,1.366,.353,'storm', 'split', 'hatch'],
      ['concrete',2.21,1.96,1.384,.388,'harbor','hip',   'ramp'],
      ['steel',   2.25,1.89,1.405,.338,'tide',  'shed',  'hatch'],
      ['steel',   2.24,1.92,1.424,.393,'storm', 'crown', 'ramp']
    ];
    const [material,w,d,head,rise,paint,profile,entrance]=layouts[lv-1];
    const palette={
      cedar: ['#bc824b','#efbc74','#61524a'],
      amber: ['#ca8644','#eabe76','#775640'],
      copper:['#ad6845','#e4a66a','#714e42'],
      harbor:['#287a9e','#8ed0d5','#405f6d'],
      tide:  ['#278984','#88cec0','#3a5d62'],
      ocean: ['#326fa4','#8ec2d8','#39526e'],
      storm: ['#345e83','#90c6d8','#314e66']
    }[paint];
    const wall={
      lime:'#efdbb5',stone:'#c6b397',concrete:'#e3d9be',steel:'#bdd3ce'
    }[material];
    const x=1.48-w*.5,y=1.285-d*.5;
    hqHull(x,y,w,d,head,entrance,material,wall,palette);
    const deck=hqRoof(x,y,w,d,head,rise,profile,palette,lv<=5);
    hqEquipment(deck,palette,wall);
  }

  function hqHull(x,y,w,d,head,entrance,material,wall,[paint,trim,dark]){
    const early=lv<=5,front=y+d,right=x+w;
    const plinth=roundedRing(x-.15,y-.114,0,w+.30,d+.254,.315);
    const flared=roundedRing(x-.14,y-.103,.105,w+.28,d+.231,.314);
    const masonry=roundedRing(x-.086,y-.051,.204,w+.172,d+.107,.271);
    const sill=roundedRing(x,y,.303,w,d,.254);
    const top=roundedRing(x+.078,y+.063,head+.014,w-.156,d-.126,.201);
    shellCourse(plinth,flared,early?'#897960':'#4a5c62');
    shellCourse(flared,masonry,early?'#b9a17b':paint,.94);
    shellCourse(masonry,sill,early?'#878775':dark);
    shellCourse(sill,top,wall,.99);
    face(top,tint(wall,1.06));
    const taper=z=>(z-.303)/(head-.289);
    const surface=(side,u,z,offset=0)=>side==='x'
      ?[right-.078*taper(z)+offset,y+u,z]
      :[x+u,front-.063*taper(z)+offset,z];
    // Stone and cast panels get a visible edge at the join, with the same
    // light direction as the hull underneath.
    for(const side of ['x','y']){
      const span=side==='x'?d:w,rows=material==='stone'?3:2;
      for(let row=0;row<rows;row++){
        const low=.326+(head-.352)*row/rows,high=.309+(head-.352)*(row+1)/rows;
        const unit=span/(material==='stone'?5:3);
        for(let b=.218-(row%2)*unit*.49;b<span-.22;b+=unit){
          const u=Math.max(.218,b+.012),v=Math.min(span-.22,b+unit-.014);
          if(v-u<.09)continue;
          const tone=(side==='x'?.77:.96)+rnd(b,lv+row)*.125;
          face([surface(side,u,low,.013),surface(side,v,low,.013),
            surface(side,v,high,.013),surface(side,u,high,.013)],tint(wall,tone));
          face([surface(side,u,high,.013),surface(side,v,high,.013),
            surface(side,v-.008,high+.013,.003),surface(side,u+.008,high+.013,.003)],tint(wall,tone*1.11));
        }
      }
    }
    const doorOffset=entrance==='porch'?.226:.382;
    const doorW=entrance==='ramp'?.808:early?.602:.688,doorX=x+w*doorOffset;
    hqEntrance(doorX,front,doorW,head,entrance,wall,[paint,trim,dark]);

    for(const [xx,yy] of [[x+.045,front-.237],[right-.238,front-.221],[right-.241,y+.181]]){
      const height=early?.307:Math.min(head-.196,.57+(lv-6)*.026);
      const lower=roundedRing(xx-.055,yy-.044,.139,.305,.307,.091);
      const elbow=roundedRing(xx-.032,yy-.025,.391,.263,.267,.082);
      const cap=roundedRing(xx+.054,yy+.050,.185+height,.154,.163,.044);
      if(cap[0][2]>elbow[0][2]){
        shellCourse(lower,elbow,early?'#98836a':dark,.91);
        shellCourse(elbow,cap,early?'#b7a080':tint(paint,.87),.98);
        face(cap,early?'#c9b38e':tint(trim,.92));
      }
      if(lv>=11){
        const f=facade('y',xx+.025,yy+.229);
        f.slab(.030,.335,.102,.207,.028,'#8b9e99');
        f.slab(.046,.414,.067,.044,.033,'#e5b566');
      }
    }

    // The glass, door and service plates follow the battered facade.
    const viewZ=head-.337;
    const frontWindow=doorX+doorW+.191;
    if(frontWindow+.431<right-.11){
      hqWindow('y',frontWindow,front-.028,viewZ,.437,.165,early?'#b18c5d':'#778c8d',2);
    }
    if(doorX-x>.62)hqWindow('y',x+.253,front-.032,viewZ-.012,.336,.161,early?'#b18c5d':'#778c8d',2);
    hqWindow('x',right-.028,y+.38,viewZ,.452,.159,early?'#b59265':'#869c9c',2);
    if(lv>=7)hqWindow('x',right-.027,y+1.07,viewZ+.019,.457,.167,'#8ca3a1',2);
    if(lv<=9)hqSupplies(x,front,right,early);
    else if(lv<15||(lv<20&&lv%2===1))hqServiceBank(right,y+.56,head,paint,trim);
    else hqPowerWing(right,lv%2===0?y+.498:front-1.015,head,paint,trim,dark);
    if(lv>=17){
      const a=[x+.094,front+.12,.408],b=[x+.094,front+.12,head-.173];
      beam(a,b,.028,'#c99459',8);
      beam(b,[x+.094,front+.12,head-.051],.035,'#d1c0a1',8);
      box(x+.026,front+.100,head-.262,.137,.081,.103,'#517f83');
      box(x+.055,front+.180,head-.238,.077,.013,.028,'#8fc4ba');
    }
    if(lv>=21){
      const bx=x+.10,by=front+.132;
      const skirt=roundedRing(bx-.052,by-.105,.031,.356,.313,.078);
      const pad=roundedRing(bx-.018,by-.064,.246,.293,.233,.066);
      shellCourse(skirt,pad,dark,.98);
      face(pad,tint(trim,.84));
      bevel(bx+.019,by-.030,.210,.218,.174,.087,paint,.023);
      cyl(bx+.176,by+.089,.298,.027,.016,'#d1bc8b',8);
    }
  }

  function hqWindow(side,x,y,z,w,h,frame,count){
    const f=facade(side,x,y);
    f.slab(-.034,z-.025,w+.068,h+.05,.043,frame);
    f.quad(-.004,z-.003,w+.008,h+.005,'#31494d',.048);
    for(let i=0;i<count;i++){
      const span=w/count,u=i*span+.014;
      f.quad(u,z+.025,span-.028,h-.052,i%2?'#577e80':'#739a9b',.051);
      const p=(a,v)=>f.p(u+a*span,z+v*h,.053);
      face([p(.14,.67),p(.80,.39),p(.80,.62),p(.14,.82)],'#add0c7');
    }
    f.slab(-.036,z-.026,w+.073,.028,.072,tint(frame,1.14));
  }

  function hqEntrance(x,y,w,head,style,wall,[paint,trim,dark]){
    const timber=lv<=5,opening=Math.min(.788,head-.282);
    const base=.211,top=base+opening,hoodY=y+.137;
    const f=facade('y',x,y-.036);
    f.slab(-.086,base-.005,w+.172,opening+.085,.069,'#393e37');
    const door=timber?'#91623f':lv<12?'#437279':'#586f70';
    for(let i=0;i<2;i++){
      const u=i*w*.5+.011,span=w*.5-.021;
      f.slab(u,base+.032,span,opening-.038,.076,tint(door,i===0?1.13:.87));
      for(const v of [.18,.71])
        f.slab(u+.023,base+opening*v,span-.044,.033,.090,timber?'#b48755':trim);
      if(timber){
        for(const v of [.31,.66])
          f.beam(u+span*v,base+.063,u+span*v,top-.039,.007,'#6e523b',.079);
      }else{
        f.slab(u+.036,top-.241,span-.071,.101,.088,'#384f57');
        f.quad(u+.055,top-.216,span-.109,.053,'#80aba8',.092);
      }
      f.slab(u+span*(i===0?.73:.14),base+opening*.44,.064,.038,.105,'#d5ae63');
    }
    for(const side of [-1,1]){
      const at=side<0?x-.103:x+w+.103;
      const bottom=roundedRing(at-.097,y-.051,.171,.194,.263,.062);
      const shoulder=roundedRing(at-.085,y-.042,top-.090,.170,.208,.058);
      const arch=roundedRing(at-.064-side*.027,y-.031,top+.040,.128,.170,.044);
      shellCourse(bottom,shoulder,timber?'#af865d':wall,.98);
      shellCourse(shoulder,arch,timber?'#bb9869':tint(trim,.91));
      face(arch,tint(trim,.92));
      if(lv>=8)hqWindow('y',at-.030,y+.166,top-.222,.059,.101,dark,1);
    }

    if(style==='porch'){
      const left=x-.193,right=x+w+.177;
      for(const xx of [left,right]){
        bevel(xx-.054,y+.331,.131,.108,.104,top-.097,timber?'#94734e':dark,.026);
        beam([xx,y+.361,top-.239],[xx,y+.122,top+.004],.028,timber?'#b18a61':trim,8);
      }
      hqAwning(left-.12,y+.062,top-.027,right-left+.247,.375,.148,paint,timber);
    }else{
      const wide=w+(style==='ramp'?.373:.326);
      hqAwning(x-(wide-w)*.5,y+.007,top-.008,wide,style==='hood'?.329:.265,.175,paint,timber);
      const beamColor=timber?'#ae845a':dark;
      for(const at of [x-.058,x+w+.057])
        beam([at,y+.096,top-.297],[at,hoodY+.115,top-.013],.031,beamColor,6);
    }
    if(style==='ramp'){
      const yy=y+.082,d=.277,left=x-.060,right=x+w+.059;
      face([[left,yy,.250],[right,yy,.250],[right+.047,yy+d,.019],[left-.048,yy+d,.019]],'#a6a9a0');
      for(const xx of [left+.043,right-.043])
        beam([xx,yy,.271],[xx,yy+d,.047],.029,dark,7);
      for(let i=1;i<4;i++){
        const t=i/4;
        beam([left+.073,yy+d*t,.263-.232*t],[right-.075,yy+d*t,.263-.232*t],.013,'#c9c5a5',5);
      }
    }else{
      for(let i=0;i<3;i++){
        const xx=x-.105-i*.023,yy=y+.088+i*.118;
        bevel(xx,yy,.018,w+.210+i*.046,.129,.232-i*.074,timber?'#b98654':'#c1b298',.024);
        beam([xx+.045,yy+.110,.250-i*.074],[xx+w+.157+i*.046,yy+.110,.250-i*.074],.009,timber?'#d7a36b':'#e0cfac',5);
      }
    }
  }

  function hqAwning(x,y,z,w,d,rise,paint,timber){
    const point=(u,v,offset=0)=>[x+w*u,y+d*v,z+rise*(1-v)+offset];
    const count=timber?5:3;
    for(let i=0;i<count;i++){
      roofTile(point,i/count+.007,(i+1)/count-.007,.032,.973,tint(paint,(timber?.83:1.05)+rnd(i,8)*.14));
    }
    beam(point(.016,1,-.012),point(.984,1,-.012),.030,tint(paint,.70),7);
    for(const u of [.10,.90])cyl(...point(u,.77,.039),.025,.018,timber?'#c5b491':'#aec5c1',8);
  }

  function hqSupplies(x,y,right,early){
    const a=x+.116,b=y+.178;
    fieldSandbag(a,b,.027,-.30,'#c8ab78');
    fieldSandbag(a+.180,b+.122,.028,.18,'#d5b787');
    fieldSandbag(a+.049,b-.057,.147,.34,'#e2c493');
    fieldSandbag(right-.120,y+.193,.026,-.35,'#bea174');
    fieldSandbag(right-.009,y+.057,.032,.62,'#d1b484');
    if(lv>=3)fieldSandbag(right-.070,y+.109,.144,.14,'#d6bc8f');
    for(const [z,offset] of [[.049,0],[.240,.041]])
      crate(right+.078+offset,1.640+offset,z,early?.216:.239);
    if(lv<=4)flag(x-.148,y+.147,.040,'#3b938c',.98+lv*.036);
    else lantern(x-.094,y+.200,.054,.742);
  }

  function hqServiceBank(x,y,head,paint,trim){
    const z=.212,outer=x+.219,depth=.935;
    const foot=roundedRing(x-.047,y,z-.081,.409,depth,.099);
    const ledge=roundedRing(x-.025,y+.022,z+.083,.390,depth-.044,.094);
    shellCourse(foot,ledge,'#56696b',.97);
    face(ledge,tint(trim,.81));
    for(let i=0;i<3;i++){
      const yy=y+.177+i*.290;
      const top=z+.324+(lv-9)*.017+(i%2)*.051;
      tube([outer,yy,z+.087],[outer,yy,top],.099,.086,i===1?'#cf9a62':'#a1b3ab',14);
      cyl(outer,yy,z+.183,.109,.053,'#5e777b',14);
      cyl(outer,yy,top-.048,.102,.055,paint,14,.092);
      beam([outer,yy,top],[outer,yy,top+.082],.051,'#799796',9);
      beam([outer,yy,top+.082],[x-.029,yy,top+.082],.049,'#90a6a1',9);
    }
    if(lv>=15){
      const first=roundedRing(x-.025,y+.056,head-.353,.365,depth-.103,.074);
      const last=roundedRing(x+.018,y+.090,head-.252,.289,depth-.173,.066);
      shellCourse(first,last,paint);
      face(last,tint(paint,1.21));
      for(const at of [.145,.473,.764])cyl(x+.205,y+at,head-.249,.022,.020,trim,8);
    }
    fieldSandbag(x+.018,y+.981,.035,.41,'#c4aa81');
  }

  function hqPowerWing(x,y,head,paint,trim,dark){
    const depth=lv>=21?1.091:.949;
    const height=head*(lv>=21?.81:.71);
    const floor=roundedRing(x-.072,y-.033,.014,.420,depth+.066,.108);
    const toe=roundedRing(x-.054,y-.019,.134,.390,depth+.039,.100);
    const waist=roundedRing(x-.052,y+.013,height*.43,.369,depth-.006,.096);
    const shoulder=roundedRing(x-.039,y+.047,height*.85,.326,depth-.089,.086);
    const top=roundedRing(x+.009,y+.073,height,.232,depth-.139,.070);
    shellCourse(floor,toe,tint(dark,.85));
    shellCourse(toe,waist,paint,1);
    shellCourse(waist,shoulder,lv%2===0?'#9eb3b0':'#8ba6aa',.98);
    shellCourse(shoulder,top,tint(paint,1.08));
    face(top,tint(paint,1.18));
    const plate=facade('x',x+.303,y+.101);
    const grilleZ=height*.47;
    const grilleL=depth-.232;
    plate.slab(.012,grilleZ,grilleL,.228,.024,'#405c64');
    for(let i=0;i<4;i++){
      const ll=grilleL-.059-i*.010;
      plate.slab(.032,grilleZ+.038+i*.049,ll,.022,.035,i===0?'#b0bdad':'#819c9d');
    }
    for(const u of [.041,grilleL-.043]){
      for(const z of [grilleZ-.043,grilleZ+.254]){
        ellipsoid(...plate.p(u,z,.034),.016,.022,.020,trim,8,4);
      }
    }
    const cap=facade('y',x-.006,y+depth-.009);
    cap.slab(.061,.274,.158,.135,.029,'#5a7378');
    for(const u of [.088,.158])cap.slab(u,.316,.031,.042,.031,'#b4d1bb');
    if(lv>=21){
      // Wide coolant elbows and two banded housings sit proud of the armour.
      const outer=x+.303;
      for(const [at,color] of [[.204,'#b47d4c'],[.302,'#d09860']]){
        tube([outer,y+at,.216],[outer,y+at,height*.45],.036,.035,color,10);
        beam([outer,y+at,height*.45],[outer,y+at+.083,height*.493],.035,color,8);
        beam([outer,y+at+.083,height*.493],[x+.237,y+at+.095,height*.493],.032,'#8ba4a3',8);
        tube([outer,y+at,height*.32],[outer,y+at,height*.38],.046,.046,'#6c8689',9);
      }
      const ventX=x+.098,ventY=y+depth-.313;
      for(const dy of [0,.125]){
        cyl(ventX,ventY+dy,height-.004,.061,.071,trim,12,.054);
        cyl(ventX,ventY+dy,height+.067,.038,.009,'#41575c',12);
      }
    }
  }

  function hqRoof(x,y,w,d,z,h,profile,[paint,trim,dark],wood){
    // A deep curved eave, a convex slope, and a smaller crown form a continuous
    // roof. Offset and split crowns create asymmetric shoulders through the series.
    const profiles={
      hip:   [.251,.223,.00,.021,.48],
      shed:  [.236,.257,-.179,-.072,.54],
      offset:[.226,.297,.158,-.104,.46],
      split: [.183,.245,-.091,-.019,.53],
      crown: [.154,.196,.000,.008,.53]
    };
    const [insetX,insetY,offsetX,offsetY,knee]=profiles[profile];
    const fascia=roundedRing(x-.089,y-.076,z-.107,w+.178,d+.154,.294);
    const lip=roundedRing(x-.167,y-.151,z-.036,w+.335,d+.302,.320);
    const shoulder=roundedRing(x-.134,y-.129,z+.042,w+.269,d+.258,.300);
    const kneeRing=roundedRing(x+.015+offsetX*.34,y+.024+offsetY*.34,z+h*knee,w-.030,d-.049,.237);
    const crown=roundedRing(x+insetX+offsetX,y+insetY+offsetY,z+h,w-insetX*2,d-insetY*2,.159);
    shellCourse(fascia,lip,tint(dark,.90),.93);
    shellCourse(lip,shoulder,wood?tint(paint,.84):tint(paint,.91),.97);
    shellCourse(shoulder,kneeRing,tint(paint,.87),.98);
    shellCourse(kneeRing,crown,tint(paint,.94),1);
    face(crown,tint(paint,1.102));

    for(const i of [3,7,11,15]){
      const far=(i+1)%16,n=wood?6:4;
      const light=i===3?.87:i===7?1.12:1.0;
      const path=(u,v,offset=0)=>{
        const a=v<=knee?shoulder:kneeRing,b=v<=knee?kneeRing:crown;
        const mix=(p,q,t)=>add(mul(p,1-t),mul(q,t));
        const step=v<=knee?v/knee:(v-knee)/(1-knee);
        return add(mix(mix(a[i],a[far],u),mix(b[i],b[far],u),step),[0,0,offset]);
      };
      for(let k=0;k<n;k++){
        const u=k/n+.005,v=(k+1)/n-.007;
        for(const [start,end] of [[.019,knee],[knee+.017,.987]]){
          const tintValue=light*(.94+rnd(k,i)*.158);
          hqRoofPanel(path,u,v,start,end,tint(paint,tintValue));
        }
        if(lv>=16&&(i===3||i===7)&&(k===0||k===n-1)){
          const mid=(u+v)*.5;
          const strap=[path(mid-.026,.012,.042),path(mid+.026,.012,.042),
            path(mid+.023,.439,.044),path(mid-.022,.467,.044)];
          face(strap,tint(trim,.89));
          beam(path(mid-.020,.074,.045),path(mid-.020,.419,.045),.007,tint(trim,1.03),5);
        }
        if(i!==11){
          for(const a of [.26,.76]){
            const t=u+(v-u)*a;
            const p=path(t,.118,.039);
            cyl(...p,wood?.019:.023,.016,wood?'#cdb992':trim,8);
          }
        }
        if(wood){
          const start=u+(v-u)*.62;
          for(const [a,b] of [[.184,.268],[.620,.843]])
            beam(path(start-.008,a,.041),path(start+.006,b,.039),.005,tint(paint,.67),5);
        }
      }
    }
    if(wood){
      const left=x+insetX+offsetX+.084,right=x+w-insetX+offsetX-.083;
      const begin=y+insetY+offsetY+.055,length=d-insetY*2-.11,count=7;
      for(let i=0;i<count;i++){
        const width=(right-left)/count;
        bevel(left+i*width,begin+(i%2)*.021,z+h+.012,width-.015,length-.034,.035,tint(paint,1+rnd(i,9)*.19),.010);
      }
    }else if(profile==='split'||profile==='crown'){
      const yy=y+insetY+offsetY+.246,xx=x+insetX+offsetX+.131;
      for(let i=0;i<3;i++)bevel(xx,yy+i*.293,z+h+.009,w-insetX*2-.262,.061,.042,tint(paint,1.20),.008);
    }
    return z+h;
  }

  function hqRoofPanel(p,u,v,a,b,paint){
    const edge=.013,off=.034;
    const A=p(u,a),B=p(v,a),C=p(v,b),D=p(u,b);
    const high=[p(u+edge,a+edge,off),p(v-edge,a+edge,off),p(v-edge,b-edge,off),p(u+edge,b-edge,off)];
    face([A,B,high[1],high[0]],tint(paint,.87));
    face([B,C,high[2],high[1]],tint(paint,.72));
    face([C,D,high[3],high[2]],tint(paint,1.18));
    face([D,A,high[0],high[3]],tint(paint,.91));
    face(high,paint);
  }

  function hqEquipment(deck,[paint,trim,dark],wall){
    const coal='#4d6571',copper='#c4905a',teal='#4a9898';
    const solid=(x,y,w,d,h,z=deck-.064)=>hqBridge(x,y,z,w,d,h,paint,trim,wall);
    switch(lv){
      case 1:
        // An open roof from which the harbour watch can signal incoming boats.
        signalCabinet(.630,.776,deck-.012,.607,.438,.216,'#458688');
        hqAntenna(.924,.940,deck+.237,.610,copper);
        roofVent(1.761,1.268,deck-.017,.377,.313,'#8c9a82');
        break;
      case 2:
        solid(.569,.609,1.060,.804,.378,deck-.070);
        lamp(.797,1.430,deck+.339,.064);
        aerialFrame(1.786,1.141,deck-.078,.754,.573,coal);
        break;
      case 3:
        hqAntenna(1.816,.850,deck-.016,.789,copper);
        solid(.701,1.186,.859,.682,.324,deck-.040);
        roofVent(1.699,1.635,deck-.077,.561,.273,teal);
        break;
      case 4:
        signalCupola(1.147,.979,deck-.052,.495,.570,paint);
        weatherHood(1.703,1.059,deck-.115,.526,.572,.341,'#5e8d88');
        aerialFrame(1.920,.695,deck-.025,.548,.508,coal);
        break;
      case 5:
        solid(.603,.553,1.531,.903,.557,deck-.114);
        hqAntenna(1.044,.805,deck+.583,.611,teal);
        ventedStack(2.155,1.738,deck-.116,deck+.404,copper);
        rail([.649,1.820,deck+.030],[1.961,1.820,deck+.030],'#b18b63',.232);
        break;
      case 6:
        solid(1.261,.558,.942,1.106,.413,deck-.045);
        aerialFrame(.893,.788,deck+.019,.791,.766,coal);
        hqSignalLamp(1.808,1.135,deck+.522,.186,trim);
        roofVent(.679,1.445,deck-.031,.488,.347,paint);
        break;
      case 7:
        signalCupola(.985,.983,deck-.048,.433,.713,teal);
        solid(1.449,1.173,.828,.689,.361,deck-.100);
        hqAntenna(1.752,.682,deck-.004,.869,trim);
        break;
      case 8:
        solid(.636,.585,1.295,.841,.408,deck+.049);
        rooftopDish(.926,1.008,deck+.590,.353,{angle:.65});
        weatherHood(1.765,1.492,deck-.067,.511,.481,.342,copper);
        break;
      case 9:
        solid(.673,.728,1.597,.946,.642,deck-.102);
        hqAntenna(1.817,.979,deck+.655,.629,trim);
        hqSignalLamp(.968,1.073,deck+.656,.201,'#88b3a2');
        break;
      case 10:
        signalCupola(1.829,.918,deck+.005,.467,.781,paint);
        solid(.551,1.089,.930,.689,.404,deck-.090);
        rooftopDish(1.752,.987,deck+.970,.366,{angle:.86,tone:'#b5c6bf'});
        break;
      case 11:
        solid(.683,.520,1.448,.756,.536,deck-.086);
        solid(1.316,1.371,.886,.604,.264,deck-.052);
        rooftopDish(1.034,.822,deck+.603,.409,{angle:.93});
        roofArray(.649,1.490,deck-.032,.572,.386,'#497988');
        break;
      case 12:
        solid(.645,.581,.887,1.209,.771,deck-.157);
        ventedStack(2.108,.689,deck-.025,deck+.663,teal);
        ventedStack(2.129,1.358,deck-.062,deck+.490,copper);
        aerialFrame(1.031,1.313,deck+.704,.577,.592,trim);
        break;
      case 13:
        solid(.991,.530,1.282,.984,.457,deck-.015);
        rooftopDish(1.684,1.068,deck+.575,.414,{angle:.78});
        hqAntenna(.865,.886,deck-.053,.814,copper);
        hqSignalLamp(.865,1.583,deck+.109,.198,teal);
        break;
      case 14:
        bridgePiers(.781,.692,1.392,.731,deck-.148,.469,dark);
        solid(.609,.559,1.771,.813,.389,deck+.286);
        hqSignalLamp(1.833,1.058,deck+.777,.271,trim);
        aerialFrame(1.042,.815,deck+.759,.620,.490,coal);
        break;
      case 15:
        solid(.687,.629,1.060,1.043,.741,deck-.112);
        rooftopDish(1.241,1.072,deck+.769,.450,{angle:.83,tone:'#b7c9c0'});
        ventedStack(2.061,1.406,deck-.022,deck+.548,copper);
        roofArray(1.721,.730,deck+.020,.523,.559,'#347881');
        break;
      case 16:
        solid(.666,.551,1.617,.721,.523,deck-.076);
        hqAntenna(2.096,.807,deck+.590,1.002,trim);
        solid(.890,1.359,1.145,.625,.297,deck-.100);
        rooftopDish(1.148,.941,deck+.578,.372,{angle:1.08});
        break;
      case 17:
        signalCupola(1.820,.914,deck+.075,.526,.695,teal);
        solid(.555,1.306,1.405,.733,.409,deck-.114);
        rooftopDish(1.821,.905,deck+.969,.464,{angle:.79,tone:'#b9ccc4'});
        hqSignalLamp(.861,1.650,deck+.415,.191,trim);
        break;
      case 18:
        solid(.633,.519,1.044,1.036,.750,deck-.095);
        solid(1.635,1.278,.664,.733,.369,deck-.104);
        hqPanelArray(1.177,.922,deck+.795,.884,.639,trim);
        ventedStack(2.066,.687,deck+.020,deck+.607,copper);
        break;
      case 19:
        solid(.685,.568,1.526,.893,.665,deck-.025);
        rooftopDish(1.465,1.031,deck+.780,.486,{angle:.69,tone:'#d1d1af'});
        roofArray(.827,1.516,deck+.068,1.120,.541,'#39797b');
        rail([.621,1.909,deck+.040],[2.201,1.909,deck+.040],trim,.236);
        break;
      case 20:
        solid(1.111,.519,1.162,.925,.781,deck-.015);
        hqAntenna(1.875,.867,deck+.889,1.041,trim);
        rooftopDish(.943,1.535,deck+.231,.452,{angle:.82,tone:'#c8d5c7'});
        ventedStack(2.319,1.481,deck+.033,deck+.474,copper);
        break;
      case 21:
        signalCupola(1.447,.972,deck+.051,.553,.775,paint);
        hqPanelArray(1.408,.927,deck+1.036,1.138,.730,trim);
        solid(.669,1.555,1.550,.523,.266,deck-.071);
        hqSignalLamp(.843,.932,deck+.132,.180,'#c6a061');
        break;
      case 22:
        solid(.617,.507,1.353,.817,.802,deck-.032);
        rooftopDish(1.071,.899,deck+.897,.462,{angle:1.11,tone:'#becdc7'});
        solid(1.631,1.403,.731,.559,.408,deck-.050);
        hqPanelArray(2.044,1.641,deck+.512,.592,.486,trim);
        break;
      case 23:
        solid(.704,.575,1.569,1.121,.641,deck-.008);
        hqSignalLamp(1.495,1.063,deck+.732,.466,trim);
        ventedStack(.658,1.519,deck-.018,deck+.672,copper);
        hqAntenna(2.160,.749,deck+.432,.954,trim);
        break;
      case 24:
        solid(.711,.606,1.530,.728,.798,deck-.043);
        hqPanelArray(1.495,.962,deck+.895,1.156,.764,trim);
        solid(.810,1.469,1.279,.570,.412,deck-.078);
        rooftopDish(2.099,1.582,deck+.436,.376,{angle:.77});
        break;
      case 25:
        solid(.623,.584,1.720,.890,.695,deck-.023);
        hqAtlasBeacon(1.341,.966,deck+.793,paint,trim);
        solid(.566,1.528,1.656,.490,.326,deck-.058);
        hqAntenna(2.181,.956,deck+.655,.982,trim);
        rail([.626,1.997,deck+.052],[2.222,1.997,deck+.052],trim,.218);
        break;
    }
  }

  function hqBridge(x,y,z,w,d,h,paint,trim,wall){
    const foot=roundedRing(x-.048,y-.039,z,w+.096,d+.078,.161);
    const base=roundedRing(x+.036,y+.027,z+.123,w-.072,d-.054,.139);
    const sill=roundedRing(x,y,z+h*.53,w,d,.171);
    const glass=roundedRing(x+.030,y+.020,z+h*.88,w-.060,d-.041,.157);
    const eave=roundedRing(x-.051,y-.057,z+h*.91,w+.102,d+.114,.198);
    const cap=roundedRing(x+.065,y+.052,z+h+.105,w-.130,d-.103,.143);
    shellCourse(foot,base,'#536f77');
    shellCourse(base,sill,wall,.98);
    shellCourse(sill,glass,'#315565',.91);
    shellCourse(glass,eave,tint(paint,.74));
    shellCourse(eave,cap,paint,1.08);
    face(cap,tint(paint,1.16));
    for(const i of [3,7]){
      const j=(i+1)%16,count=i===3?3:w>1.4?5:4;
      const point=(u,v,offset)=>{
        const q=add(mul(sill[i],1-u),mul(sill[j],u));
        const p=add(mul(glass[i],1-u),mul(glass[j],u));
        return add(add(mul(q,1-v),mul(p,v)),i===3?[offset,0,0]:[0,offset,0]);
      };
      for(let k=0;k<count;k++){
        const a=k/count+.024,b=(k+1)/count-.026;
        face([point(a,.14,.009),point(b,.14,.009),point(b,.84,.010),point(a,.84,.010)],k%2?'#6c9c9f':'#82adaf');
        face([point(a,.62,.012),point(b,.36,.012),point(b,.56,.012),point(a,.81,.012)],'#a8c6c3');
      }
      beam(point(.017,.037,.020),point(.985,.037,.020),.023,trim,7);
    }
    for(const [u,v] of [[.21,.18],[.79,.18],[.21,.79],[.79,.79]]){
      cyl(x+w*u,y+d*v,z+h+.103,.025,.020,trim,8);
    }
    const f=facade('y',x,y+d-.005);
    f.slab(.171,z+.147,w-.342,.063,.029,'#87a6a2');
    for(const u of [.138,w-.231])
      f.slab(u,z+.123,.082,.101,.038,tint(wall,.81));
  }

  function hqAntenna(x,y,z,h,color){
    cyl(x,y,z,.125,.061,'#62777a',10,.103);
    for(let i=0;i<3;i++){
      const a=(i+.08)*2*PI/3,dx=Math.cos(a),dy=Math.sin(a);
      const p=(t,r)=>[x+dx*r,y+dy*r,z+h*t];
      beam(p(.07,.158),p(.58,.067),.020,color,6);
      beam(p(.07,.158),p(.39,.069),.009,'#6d7772',5);
      cyl(x+dx*.157,y+dy*.157,z+.007,.036,.036,'#97a598',8);
    }
    tube([x,y,z+.092],[x,y,z+h],.035,.019,'#687d7d',9);
    for(const [t,r] of [[.62,.148],[.78,.216],[.91,.108]]){
      beam([x-r,y-.039,z+h*t],[x+r,y+.039,z+h*t],.017,color,6);
      for(const dir of [-1,1])cyl(x+dir*r,y+dir*.039,z+h*t,.025,.064,dir>0?'#a9bcc2':'#cf9d62',8,.016);
    }
    cyl(x,y,z+h-.026,.028,.039,'#dcb675',8,.023);
  }

  function hqSignalLamp(x,y,z,r,trim){
    cyl(x,y,z,r*1.15,.112,'#435e65',16,r);
    cyl(x,y,z+.085,r,.085,trim,16,r*.91);
    ellipsoid(x,y,z+.167,r*.87,r*.87,r*.81,'#81bab2',18,9);
    for(const a of [.15,2.25,4.32]){
      const px=x+Math.cos(a)*r*.96,py=y+Math.sin(a)*r*.96;
      beam([px,py,z+.127],[x+Math.cos(a)*r*.80,y+Math.sin(a)*r*.80,z+.220],.018,'#9bb7af',6);
    }
  }

  function hqPanelArray(x,y,z,width,height,trim){
    const tangent=norm([.90,-.43,0]),vertical=norm([-.15,-.31,.93]),out=norm(cross(vertical,tangent));
    const center=[x,y,z+height*.61];
    const p=(u,v,offset=0)=>add(add(add(center,mul(tangent,u*width)),mul(vertical,v*height)),mul(out,offset));
    cyl(x,y,z,.151,.197,'#637f83',12,.129);
    for(const u of [-.32,.32])beam([x+u*.3,y,z+.118],p(u,-.38,-.035),.034,'#6c848a',8);
    face([p(-.51,-.49),p(.51,-.49),p(.47,.48),p(-.47,.48)],'#46616e');
    face([p(-.458,-.438,.018),p(.458,-.438,.018),p(.42,.427,.018),p(-.42,.427,.018)],'#acc2b5');
    for(const v of [-.30,-.18,-.06,.06,.18,.30])
      beam(p(-.386,v,.026),p(.386,v,.026),.022,'#227986',6);
    for(const u of [-.458,.459])beam(p(u,-.446,.028),p(u*.92,.450,.027),.028,trim,7);
  }

  function hqAtlasBeacon(x,y,z,paint,trim){
    // An offset copper hoop supports an enclosed lens over the harbour bridge.
    const center=[x,y,z+.452];
    const across=norm([.73,-.68,0]),up=norm([-.25,-.27,.93]);
    const p=(angle,r)=>add(add(center,mul(across,r*Math.cos(angle))),mul(up,r*.902*Math.sin(angle)));
    const r=.508;
    cyl(x,y,z,.310,.111,'#4e6a76',20,.275);
    cyl(x,y,z+.095,.266,.169,paint,20,.212);
    for(const dir of [-1,1]){
      const foot=add([x,y,z+.176],mul(across,dir*.152));
      beam(foot,p(dir>.0?-.601:3.756,r),.061,paint,9);
    }
    for(let i=0;i<18;i++){
      const a=-.39+PI*1.60*i/18,b=-.39+PI*1.60*(i+1)/18;
      beam(p(a,r),p(b,r),.055,i%4===0?'#d8bd83':'#bb9462',8);
      if(i%3===0)beam(p(a,r+.017),p(b,r+.017),.023,'#f2cd8f',6);
    }
    ellipsoid(...center,.342,.304,.320,'#79c8c8',26,12);
    const view=add(center,[.104,.169,.108]);
    ellipsoid(...view,.202,.157,.164,'#b6e7dc',20,10);
    beam(p(1.15,r),add(center,[0,0,.304]),.031,trim,8);
    hqSignalLamp(x+.183,y-.077,z+.809,.079,trim);
  }

  function aerialFrame(x,y,z,w,h,color){
    const l=x-w*.5,r=x+w*.5;
    for(const x of [l,r]){
      bevel(x-.073,y-.065,z,.146,.136,.056,'#677d75',.018);
      beam([x,y,z+.027],[x,y,z+h],.022,'#748582',5);
    }
    for(const f of [.37,.68,.96])beam([l,y,z+h*f],[r,y,z+h*f],.019,color,5);
    beam([l,y-.008,z+h*.34],[r,y-.008,z+h*.89],.017,'#a0b1a1',5);
    for(const u of [.29,.70]){
      const x=l+w*u;
      tube([x,y,z+h*.66],[x,y,z+h+.073],.012,.012,'#aabea9',6);
    }
  }
  function bridgePiers(x,y,w,d,z,h,color){
    for(const xx of [x,x+w-.29]){
      slopedCourse(xx,y,z,.294,d,h,.072,color);
      for(const yy of [y+.171,y+d-.186]){
        bevel(xx+.232,yy,z+.068,.070,.097,h-.110,'#adbaaa',.019);
      }
    }
  }


  function commandPod(x,y,z,w,d,h,color,walls,roof='armour'){
    const footing=roundedRing(x-.051,y-.047,z,w+.102,d+.094,.132);
    const base=roundedRing(x,y,z+.087,w,d,.123);
    const upper=z+h,front=y+d;
    const wallTop=roundedRing(x+.030,y+.025,upper+.01,w-.060,d-.050,.101);
    shellCourse(footing,base,'#4d6876');
    shellCourse(base,wallTop,walls,1.01);
    const lintel=facade('y',x,front+.023);
    glassBand('y',x+.14,front+.026,upper-.266,w-.28,.163,w>=1.55?5:3);
    glassBand('x',x+w+.016,y+.115,upper-.265,d-.23,.157,d>=1?3:2);
    for(const u of [.046,w-.120]){
      lintel.slab(u,z+.113,.077,h-.15,.068,'#7a958d');
    }
    lintel.slab(.085,z+.113,w-.168,.055,.057,'#a5aea0');
    const fascia=roundedRing(x-.076,y-.065,upper-.066,w+.152,d+.13,.154);
    const eave=roundedRing(x-.086,y-.078,upper-.005,w+.172,d+.156,.154);
    const cap=roundedRing(x+.044,y+.036,upper+.119,w-.088,d-.072,.110);
    shellCourse(fascia,eave,tint(color,.69));
    shellCourse(eave,cap,color,1);
    face(cap,tint(color,1.18));
    for(const u of [.18,w-.18])cyl(x+u,front-.078,upper+.093,.018,.019,'#acbab4',8);
    if(roof==='canopy'){
      for(const t of [.20,.48,.76])
        beam([x+w*t,y+.06,upper+.123],[x+w*t,y+d-.053,upper+.123],.021,'#d09a72',5);
    }
    if(roof==='bridge'){
      bevel(x+.06,y+d+.031,upper-.121,w-.12,.137,.072,'#748f90',.020);
      for(const u of [.19,w-.231])lintel.slab(u,upper-.162,.041,.037,.14,'#dfba81');
    }
    if(roof==='stacked'){
      slopedCourse(x+.094,y+.102,upper+.114,w-.188,d-.195,.098,.067,tint(color,1.17));
      const panel=facade('x',x+w+.026,y+.178);
      for(const u of [.02,.26,.50])panel.slab(u,z+.21,.152,.055,.043,'#829e93');
    }
    box(x+.159,y+.160,upper+.121,w-.318,.047,.016,tint(color,.72));
    box(x+.159,y+d-.191,upper+.121,w-.318,.047,.016,tint(color,.73));
  }
  function signalCabinet(x,y,z,w,d,h,color){
    bevel(x-.020,y-.022,z,w+.040,d+.044,.062,'#8b7456',.020);
    bevel(x,y,z+.036,w,d,h-.036,color,.043);
    slopedCourse(x-.012,y-.008,z+h-.032,w+.024,d+.016,.089,.043,color);
    const f=facade('y',x,y+d+.006);
    f.slab(.062,z+h*.31,w-.124,h*.435,.025,'#425f64');
    f.slab(.094,z+h*.409,w*.38,.060,.046,'#a2c2ad');
    for(let i=0;i<2;i++)
      ellipsoid(...f.p(w*(.67+i*.14),z+h*.515,.042),.023,.017,.023,i?'#deb975':'#a2cbaa',8,4);
  }
  function weatherHood(x,y,z,w,d,h,color){
    bevel(x,y,z,w,d,h*.67,'#667e7f',.037);
    slopedCourse(x-.019,y-.013,z+h*.58,w+.038,d+.026,h*.51,.056,color);
    const f=facade('y',x,y+d+.007);
    for(let i=0;i<3;i++)f.slab(.040+i*(w-.08)/3,z+.035,(w-.081)*.22,h*.31,.035,'#9cad9f');
  }
  function signalCupola(x,y,z,r,h,color){
    cyl(x,y,z,r*1.14,.089,'#5d747e',8,r*1.085);
    cyl(x,y,z+.084,r*1.087,.070,color,8,r);
    tube([x,y,z+.144],[x,y,z+h+.095],r,r*.825,'#b0b9a8',8,false);
    const point=(angle,t,offset=0)=>{
      const radius=r*(1-.175*t)+offset;
      return [x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,z+.144+(h-.049)*t];
    };
    for(let i=0;i<8;i++){
      const a=i*PI*.25,b=(i+1)*PI*.25;
      const pane=(u,t,off)=>add(mul(point(a,t,off),1-u),mul(point(b,t,off),u));
      face([pane(.10,.63,.012),pane(.90,.63,.012),pane(.89,.86,.014),pane(.11,.86,.014)],'#364f59');
      face([pane(.19,.667,.015),pane(.81,.667,.015),pane(.80,.824,.017),pane(.20,.824,.017)],i%3?'#6b9299':'#98b6b2');
      beam(point(a,.091,.014),point(a,.93,.019),.015,'#7b918e',5);
      beam(pane(.15,.626,.024),pane(.85,.626,.024),.016,color,5);
    }
    cyl(x,y,z+h+.056,r*.960,.059,tint(color,.76),8,r*.956);
    cyl(x,y,z+h+.112,r*.956,.105,color,8,r*.655);
  }
  function roofArray(x,y,z,width,depth,color){
    const rise=.15;
    for(const xPos of [x+.09,x+width-.09]){
      beam([xPos,y+.11,z],[xPos,y+.11,z+.055],.028,'#7c8b84');
      beam([xPos,y+depth-.085,z],[xPos,y+depth-.085,z+rise],.027,'#7c8b84');
    }
    const point=(u,v,off=0)=>[x+width*u,y+depth*v,z+.043+rise*v+off];
    face([point(0,0),point(1,0),point(1,1),point(0,1)],color);
    for(const [a,b] of [[point(0,0),point(1,0)],[point(0,1),point(1,1)],[point(0,0),point(0,1)],[point(1,0),point(1,1)]]){
      beam(a,b,.022,'#aebcaf',5);
    }
    for(let i=1;i<4;i++)beam(point(i/4,0,.012),point(i/4,1,.012),.009,'#83a9a7');
    beam(point(0,.53,.011),point(1,.53,.011),.011,'#83a9a7');
  }
  function ventedStack(x,y,z,top,color){
    slopedCourse(x-.019,y-.061,z,.241,.29,.182,.054,'#829795');
    bevel(x,y-.036,z+.159,.179,.233,top-z-.143,'#657d7c',.037);
    bevel(x-.018,y-.049,top-.051,.219,.251,.108,color,.036);
    for(const k of [.33,.52,.71])box(x+.179,y-.008,z+k*(top-z),.041,.168,.042,'#a6afa0');
  }
  function roofLadder(x,y,z,top,color){
    for(const off of [-.103,.110])beam([x,y+off,z],[x-.048,y+off,top],.021,color,5);
    const steps=Math.floor((top-z)/.126);
    for(let i=0;i<steps;i++){
      const t=(i+.60)/steps,xx=x-t*.048,zz=z+t*(top-z);
      beam([xx,y-.101,zz],[xx,y+.107,zz],.018,'#adbdab',5);
    }
  }


  function stairRail(a,b,color){
    for(const p of [a,b])beam(p,[p[0],p[1],p[2]+.19],.017,color);
    beam([a[0],a[1],a[2]+.19],[b[0],b[1],b[2]+.19],.018,color);
  }
  function signalMast(x,y,z,h){
    cyl(x,y,z,.117,.098,'#8a9585',10);
    beam([x,y,z+.08],[x,y,z+h],.022,'#64797b',6);
    for(const [height,span] of [[.63,.16],[.80,.17],[.94,.11]])
      beam([x-span,y,z+h*height],[x+span,y,z+h*height],.012,'#ced5c7');
    cyl(x,y,z+h-.037,.038,.047,'#c18058',8,.032);
  }


  function sawmillProgression(){
    const [pivot,radius,profile,material,fitting,w,d,eave=0,rise=0]=sawmillLayouts[lv-1];
    const [x,y,z]=pivot;
    const open=profile==='bench';
    const palettes={
      timber:['#bc854e','#976b46','#ad855d'],
      cedar:['#ba733b','#8e6748','#ac8d68'],
      masonry:['#bd773e','#66777a','#b2a68e'],
      copper:['#be7943','#58727b','#99a9a3'],
      iron:['#ad6b44','#4c6c76','#93a19d'],
      marine:['#af7648','#3e6977','#a6b8b2'],
      enamel:['#b67b4e','#386073','#a2b7b6']
    };
    const [paint,frame,wall]=palettes[material];
    if(open){
      sawTable(x,y,z,w,d,.077,frame,false);
      const left=lv===4?.492:.542;
      log(left,1.274,.083,.095,.411);
      log(left+.180,1.366,.081,.077,.378);
      if(lv>=3)log(left+.077,1.326,.230,.075,.469);
      if(lv===1){
        plank(.630,.606,.085,.259,.307,.044,'#c59961','x');
        plank(.721,.579,.082,.205,.185,.041,'#d7ab70');
      }
    }else{
      sawmillShop(.251,.222,w,d,eave,rise,profile,paint,frame,wall);
      sawmillDrive(x,y,z,radius,frame,wall);
      sawTable(x,y,z,lv<10?.845:lv<20?.935:1.018,lv<15?.686:.775,.104,frame,lv>=7);
      const front=y-radius;
      // The bed runs into the shop. The forked outlet gives the blade a clear
      // kerf and leaves cut boards and offcuts visible outside the building.
      bevel(x-.331,front-.220,.107,.255,.338,z*.60,frame,.034);
      for(let i=0;i<3;i++){
        const a=.115*i;
        tube([x-.345,front-a,z-.084+a*.091],[x-.054,front-a,z-.084+a*.091],.022,.022,'#a9aaa0',9);
      }
      if(lv<=14){
        for(const [xx,yy,r] of [[.445,1.265,.089],[.564,1.357,.076]])log(xx,yy,.107,r,.430);
        if(lv>=8)log(.492,1.288,.242,.073,.451);
      }else{
        bevel(.341,1.074,.113,.304,.664,.121,frame,.037);
        for(const yy of [1.267,1.441,1.614])beam([.360,yy,.234],[.626,yy,.234],.023,wall,7);
        log(.455,1.144,.236,.091,.553);
        log(.575,1.361,.237,.074,.412);
      }
      if(lv>=8){
        const start=Math.min(y+.37,1.845);
        const x0=x+.329;
        bevel(x0,start-.033,.105,.286,.120,.053,'#596f73',.014);
        for(let i=0;i<3;i++){
          const xx=x0+.024+i*.079;
          face([[xx,start-.016,.160],[xx+.044,start-.016,.160],[xx+.076,start+.069,.160],[xx+.036,start+.069,.160]],'#f1c079',.003);
        }
      }
    }
    sawmillFittings(fitting,{x,y,z,eave,top:eave+rise,paint,frame,wall});
    for(const face of sawBladeFaces(level,0))F.push(face);
  }

  function sawTable(x,y,z,w,d,floor,frame,steel){
    const left=x-w*.40,right=x+w*.60,back=y-d*.58,front=y+d*.42;
    if(steel){
      const supports=lv<14
        ?[[left+.056,back+.074,w-.125,d-.141]]
        :[[left+.063,back+.080,w-.139,.206],[left+.053,front-.311,w-.122,.211]];
      for(const [xx,yy,width,depth] of supports){
        const bottom=roundedRing(xx,yy,floor,width,depth,.077);
        const flange=roundedRing(xx+.022,yy+.027,z-.064,width-.045,depth-.056,.046);
        shellCourse(bottom,flange,tint(frame,.93));
        face(flange,frame);
      }
      for(const at of [back+.115,front-.112])
        bevel(left+.017,at-.047,floor,w-.042,.094,.089,tint(frame,1.14),.018);
      if(lv>=14){
        const at=y-.079,axisZ=z*.55;
        tube([left+.092,at,axisZ],[right-.063,at,axisZ],.092,.092,'#687e80',12);
        tube([right-.073,at,axisZ],[right-.013,at,axisZ],.088,.066,'#95ada9',12);
      }
      if(lv>=20){
        for(const xx of [left+.077,right-.088]){
          beam([xx,front-.064,floor+.118],[xx,front-.271,z-.099],.042,'#b68255',7);
          beam([xx,back+.092,floor+.120],[xx,back+.323,z-.111],.034,'#6f9395',7);
        }
      }
    }else{
      for(const xx of [left+.091,right-.089])for(const yy of [back+.071,front-.065])
        bevel(xx-.047,yy-.048,floor,.094,.096,z-floor-.046,frame,.018);
      for(const xx of [left+.088,right-.088]){
        beam([xx,back+.071,floor+.056],[xx,front-.067,z-.087],.027,frame,5);
        beam([xx,back+.059,z-.116],[xx,front-.042,z-.116],.022,tint(frame,1.15),5);
      }
    }
    for(const [xx,len] of [[left,x-left-.037],[x+.037,right-x-.037]]){
      const material=steel?'#a0b1ad':'#c79862';
      plank(xx,back,z-.058,len,d,.058,material,'y');
      for(const yy of [back+.056,front-.053]){
        cyl(xx+.052,yy,z+.001,.014,.012,steel?'#526b70':'#bdac84',8);
        cyl(xx+len-.047,yy,z+.001,.014,.012,steel?'#526b70':'#bdac84',8);
      }
    }
    // Guide rails run beside the blade so the top of the cutter stays exposed.
    for(const xx of [left+.032,right-.033]){
      const top=z+.030;
      beam([xx,back+.029,top],[xx,front-.028,top],steel?.021:.013,steel?frame:'#a5784c',6);
    }
    if(steel){
      const f=facade('y',right-.298,front+.006);
      f.slab(0,z-.210,.242,.146,.041,frame);
      f.quad(.027,z-.180,.075,.064,'#d2ab62',.047);
      for(const u of [.140,.182])f.slab(u,z-.163,.025,.025,.052,'#9fb6b3');
      if(lv>=16){
        const guard=facade('x',right-.030,back+.313);
        guard.slab(0,z-.219,.207,.154,.069,'#526d75');
        for(let i=0;i<3;i++)guard.slab(.029,z-.189+i*.037,.149,.015,.077,'#a2b5ab');
      }
    }
  }

  function sawmillDrive(x,y,z,radius,frame,wall){
    const yy=y-radius-.116,axle=z-.094;
    bevel(x-.117,yy-.173,.111,.382,.325,z-.182,frame,.043);
    tube([x-.252,yy,axle],[x+.297,yy,axle],.099,.099,wall,12);
    tube([x+.280,yy,axle],[x+.376,yy,axle],.119,.073,frame,12);
    for(const shift of [-.145,.041,.195]){
      tube([x+shift,yy,axle],[x+shift+.041,yy,axle],.107,.107,frame,12);
    }
    if(lv>=8){
      beam([x+.330,yy,axle+.035],[x+.330,yy+.143,axle+.172],.034,'#b38156',7);
      beam([x+.330,yy+.143,axle+.172],[x+.234,yy+.143,axle+.172],.029,'#b38156',7);
    }
  }

  function sawmillShop(x,y,w,d,eave,rise,profile,paint,frame,wall){
    const floor=.108,front=y+d,right=x+w;
    bevel(x-.038,y-.032,floor,w+.074,d+.068,.130,lv<=6?'#9e906e':'#677d7f',.033);
    const posts=[x+.075,right-.075],bays=[y+.077,front-.087];
    for(const xx of posts)for(const yy of bays){
      const wide=lv<=6?.106:.139;
      bevel(xx-wide*.5,yy-wide*.5,floor,wide,wide,eave-floor+.049,frame,.026);
      if(lv>=7){
        bevel(xx-.091,yy-.085,.131,.182,.171,.222,wall,.031);
        for(const z of [.394,eave-.213])
          bevel(xx-.073,yy-.074,z,.146,.148,.051,tint(frame,1.16),.011);
      }
    }
    bevel(x+.041,y+.052,.217,w-.082,.124,eave-.243,tint(wall,.70),.025);
    const side=facade('x',right-.042,y+.113);
    const rightWall=d*(lv<10?.53:.67);
    side.slab(0,.233,rightWall,eave-.260,.061,wall);
    for(let i=0;i<4;i++){
      if(lv<10){
        const zz=.306+i*(eave-.321)*.22;
        side.slab(.014,zz,rightWall-.028,.019,.067,tint(frame,.93));
      }else{
        const yy=.028+i*(rightWall-.058)/4;
        side.slab(yy,.298,.037,eave-.329,.077,frame);
      }
    }
    if(lv>=10){
      side.slab(.053,eave-.291,rightWall-.100,.155,.082,'#536d75');
      for(let i=0;i<4;i++)
        side.quad(.085+i*(rightWall-.16)/4,eave-.254,(rightWall-.17)/5,.058,'#91b0ad',.087);
    }
    const header=facade('y',x+.03,front-.013);
    header.slab(0,eave-.184,w-.060,.156,.036,frame);
    if(lv>=7)for(const u of [.083,w-.224])
      header.slab(u,eave-.148,.081,.060,.043,'#b2b6a4');
    for(const xx of posts){
      beam([xx,front-.066,eave-.372],[xx+(xx===posts[0]?.225:-.215),front-.066,eave-.088],.035,frame,6);
      if(lv>=11)lamp(xx,front+.002,eave-.206,.041);
    }
    sawmillRoof(x-.071,y-.065,w+.142,d+.135,eave,rise,profile,paint,frame,wall,posts,bays);
  }

  function sawmillRoof(x,y,w,d,eave,rise,profile,paint,frame,wall,posts,bays){
    const sections={
      gable:[[0,0],[.53,1],[1,0]],
      saltbox:[[0,.10],[.34,1],[1,0]],
      shed:[[0,.998],[1,.04]],
      bent:[[0,0],[.106,.455],[.29,.878],[.46,1],[.65,.94],[.86,.63],[1,0]],
      saw:[[0,.08],[.52,1],[.52,.44],[1,.17]],
      offset:[[0,.09],[.46,1],[.64,.82],[.76,.43],[1,.23]],
      deck:[[0,0],[.11,.82],[.89,1],[1,.23]]
    };
    const section=sections[profile],seams=lv<8?5:4;
    const P=([u,v],t,off=0)=>[x+w*u,y+d*t,eave+rise*v+off];
    for(const xx of posts){
      const u=(xx-x)/w,j=section.findIndex(pt=>pt[0]>u),[a,b]=section.slice(j-1,j+1);
      const height=P([u,a[1]+(b[1]-a[1])*(u-a[0])/(b[0]-a[0])],0)[2];
      if(height>eave+.049)for(const yy of bays)
        bevel(xx-.049,yy-.053,eave-.027,.098,.106,height-eave+.029,frame,.014);
    }
    for(let i=0;i<section.length-1;i++){
      const a=section[i],b=section[i+1],shade=1+clamp((a[1]-b[1])*.21,-.20,.22);
      if(a[0]===b[0]){
        face([P(a,.028),P(b,.028),P(b,.966),P(a,.966)],wall);
        const p=P(b,.115,.055);
        cottageGlazing('x',p[0]+.004,p[1],p[2],d*.73,rise*(a[1]-b[1])-.105,3);
        continue;
      }
      const mix=(u,v)=>P([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u],v);
      for(let j=0;j<seams;j++){
        const near=j/seams,far=(j+1)/seams;
        roofTile(mix,.002,.998,near+.004,far-.004,tint(paint,shade*(.95+.12*rnd(i,j))));
        if(lv>=8)for(const t of [.14,.85]){
          const p=mix(t,far-.027);
          ellipsoid(p[0],p[1],p[2]+.043,.013,.013,.011,'#c5bdac',7,4);
        }
      }
      const eaveColor=lv<8?tint(paint,1.16):tint(frame,1.26);
      for(const t of [.014,.986]){
        face([P(a,t,-.023),P(b,t,-.023),P(b,t,.042),P(a,t,.042)],eaveColor);
        beam(P(a,t,.035),P(b,t,.035),.018,eaveColor,6);
      }
      for(const yy of bays)beam(P(a,(yy-y)/d,-.026),P(b,(yy-y)/d,-.026),.024,frame,6);
    }
    if(lv>=12){
      for(const pt of [section[0],section.at(-1)])
        beam(P(pt,.052,-.017),P(pt,.946,-.017),.022,tint(frame,.93),6);
    }
  }

  function sawmillFittings(fitting,{x,y,z,eave,top,paint,frame,wall}){
    const wood='#ab7b50',steel='#8a9d9c',dark='#526e77',amber='#d3945f';
    const duct=(xx,yy,a,b)=>{
      cyl(xx,yy,a,.106,b-a,steel,12,.087);
      cyl(xx,yy,b-.030,.113,.045,frame,12,.105);
      cyl(xx,yy,b+.016,.074,.008,'#35484d',12);
    };
    const loft=(xx,yy,height,width,depth)=>{
      const roof=height+.287;
      bevel(xx,yy,height,width,depth,.282,wall,.036);
      ribbedRoof(xx-.018,yy-.023,roof,width+.036,depth+.044,.160,paint);
      glassBand('y',xx+.069,yy+depth+.011,height+.101,width-.139,.115,2);
    };
    switch(fitting){
      case 'offcuts':
        for(const [xx,yy,w,d] of [[1.37,1.475,.111,.276],[1.49,1.541,.063,.201]])
          plank(xx,yy,.082,w,d,.031,'#c29968');
        break;
      case 'trestle':
        for(const yy of [.775,1.016]){
          bevel(.464,yy,.083,.102,.072,.299,wood,.016);
          bevel(.706,yy,.083,.095,.072,.299,wood,.016);
          beam([.449,yy+.030,.370],[.829,yy+.030,.370],.047,wood,6);
        }
        log(.551,.717,.409,.077,.401);
        break;
      case 'vice':
        toolbox(1.380,.768,.088,'#55828b');
        bevel(x+.301,y-.306,z-.023,.174,.213,.125,steel,.026);
        beam([x+.439,y-.213,z+.034],[x+.564,y-.213,z+.034],.023,dark,6);
        beam([x+.562,y-.284,z+.034],[x+.562,y-.148,z+.034],.015,steel,6);
        break;
      case 'roller':
        conveyor(.587,.551,.403,.615,.506,.057);
        for(const xx of [.66,.721,.792])plank(xx,.511,.458,.055,.463,.031,'#c29463');
        break;
      case 'plankrack':
        truss(.279,.808,.118,.327,.592,.526,wood);
        ribbedRoof(.255,.765,.652,.378,.683,.145,paint);
        for(const xx of [.318,.428,.538])
          plank(xx,1.049,.170,.099,.531,.039,'#c69a64','y');
        break;
      case 'water':
        wheel(1.597,.785,.456,.282,'x');
        bevel(1.459,.415,.112,.349,.302,.186,frame,.034);
        break;
      case 'shroud':
        bevel(1.487,.779,.117,.302,.382,.486,frame,.064);
        tube([1.623,1.134,.534],[1.623,1.221,.602],.105,.094,steel,12);
        break;
      case 'flue':
        chimney(.478,.473,eave+.132,.200,.599);
        toolbox(1.428,1.625,.110,'#7d9391');
        break;
      case 'feed':
        conveyor(.291,.353,.502,.391,.687,.104);
        log(.476,.383,.583,.074,.519);
        rail([.261,.363,.504],[.261,.998,.609],frame,.151);
        break;
      case 'monitor':
        loft(.601,.393,top-.244,.670,.612);
        break;
      case 'extractor':
        duct(1.438,.501,eave+.112,top+.286);
        tube([1.437,.504,top+.220],[1.136,.504,top+.092],.075,.076,steel,12);
        break;
      case 'landing':
        plank(1.444,.348,.734,.423,.745,.075,wood);
        rail([1.838,.403,.803],[1.838,1.048,.803],amber,.194);
        roofLadder(1.833,.972,.130,.854,steel);
        break;
      case 'boiler':
        cyl(1.563,.798,.168,.195,.596,frame,14,.171);
        cyl(1.563,.798,.737,.198,.142,steel,14,.118);
        duct(1.599,.834,.848,eave+.463);
        break;
      case 'belthouse':
        bevel(1.565,.714,.126,.284,.425,.421,frame,.067);
        bevel(1.630,.766,.547,.220,.337,.748,frame,.047);
        for(const [yy,zz,r] of [[.928,.467,.169],[.902,1.165,.113]]){
          tube([1.755,yy,zz],[1.911,yy,zz],r,r*.86,steel,14);
          tube([1.909,yy,zz],[1.926,yy,zz],r*.55,r*.51,dark,12);
          tube([1.924,yy,zz],[1.947,yy,zz],r*.19,r*.18,amber,10);
        }
        bevel(1.746,.823,.565,.137,.168,.506,'#9e7955',.046);
        break;
      case 'gantry':
        truss(.293,.655,.104,.318,.429,1.018,frame);
        beam([.460,.581,1.151],[.460,1.457,1.151],.047,amber,6);
        break;
      case 'chute':
        conveyor(1.539,.398,.766,.316,.623,-.302);
        for(const yy of [.485,.923])bevel(1.646,yy,.115,.083,.092,.421,frame,.020);
        break;
      case 'cyclone':
        cyl(.447,.397,eave-.195,.125,.361,steel,12,.186);
        cyl(.447,.397,eave+.144,.188,.211,frame,12,.189);
        duct(.447,.396,eave+.333,top+.273);
        beam([.445,.398,eave+.268],[.813,.542,eave+.268],.074,steel,12);
        break;
      case 'bridge':
        commandPod(.453,.387,top-.092,.873,.661,.400,frame,wall,'bridge');
        break;
      case 'crane':
        truss(.244,.420,.106,.320,.469,1.510,frame);
        beam([.403,.469,1.653],[.403,1.490,1.653],.052,amber,6);
        beam([.404,1.434,1.641],[.404,1.434,.746],.013,dark,6);
        tube([.404,1.434,.733],[.441,1.434,.699],.028,.027,steel,8);
        break;
      case 'pair':
        duct(1.458,.375,eave+.076,top+.228);
        duct(1.630,.582,eave+.061,top+.028);
        tube([1.429,.375,eave+.355],[1.244,.436,eave+.170],.049,.054,steel,10);
        tube([1.629,.582,eave+.169],[1.629,.832,eave+.035],.053,.049,frame,10);
        cyl(1.629,.832,eave-.263,.056,.312,steel,10);
        break;
      case 'gantryhood':
        truss(.369,.911,.112,.771,.272,1.170,frame);
        ribbedRoof(.353,.863,1.262,.806,.346,.176,paint);
        break;
      case 'tanks':
        for(const yy of [.386,.832]){
          bevel(1.546,yy,.113,.336,.286,.089,frame,.026);
          cyl(1.702,yy+.145,.185,.136,.594,dark,12);
          cyl(1.702,yy+.145,.753,.137,.124,steel,12,.087);
          duct(1.703,yy+.145,.873,1.014);
        }
        beam([1.703,.531,1.014],[1.703,.976,1.014],.068,steel,10);
        break;
      case 'duplex':
        loft(.343,.345,top-.168,.588,.550);
        loft(1.056,.336,top-.323,.479,.529);
        break;
      case 'gallery':
        bevel(.383,.307,eave+.180,1.166,.335,.257,frame,.046);
        rail([.431,.614,eave+.454],[1.490,.614,eave+.454],amber,.165);
        duct(1.419,.441,eave+.434,top+.365);
        break;
      case 'dispatch':
        commandPod(.422,.361,top-.137,1.017,.719,.558,frame,wall,'stacked');
        rail([.401,1.068,top-.034],[1.543,1.068,top-.034],amber,.208);
        duct(1.456,.421,top-.151,top+.393);
        roofVent(.449,.903,eave+.108,.360,.269,paint);
        break;
    }
  }

  const tier=buildingStyleTier(lv),stage=lv-buildingStyleLevels[tier];
  const galvanised='#819397',iron='#516367',naval='#467582',amber='#c8894e',plaster='#ded1af',brick='#a55e43';
  function vent(x,y,z,w,d=.16){
    bevel(x,y,z,w,d,.10,iron,.018);
    for(let i=0;i<4;i++)box(x+.035+w*i*.20,y+.029,z+.10,w*.09,d-.055,.019,galvanised);
  }
  function rollingDoor(x,y,z,w,h,col=galvanised){
    const f=facade('y',x,y);
    f.slab(-.030,z-.025,w+.06,h+.06,.037,'#454a43');
    f.quad(0,z,w,h,col,.04);
    for(let i=1;i<6;i++)f.quad(.016,z+i*h/6,w-.032,.014,tint(col,.74),.047);
    f.slab(w*.43,z+.08,w*.14,.029,.06,'#dac7a1');
  }
  function lamp(x,y,z,r=.055){
    box(x-r,y-.035,z-r,r*2,.077,r*2,iron);
    box(x-r*.66,y+.031,z-r*.58,r*1.32,.036,r*1.16,'#ffcf85');
  }
  function truss(x,y,z,w,d,h,col){
    for(const xx of [x,x+w])for(const yy of [y,y+d])beam([xx,yy,z],[xx,yy,z+h],.046,col);
    for(const yy of [y,y+d]){
      beam([x,yy,z+h],[x+w,yy,z+h],.055,col);
      beam([x,yy,z+h*.46],[x+w,yy,z+h*.46],.031,col);
      beam([x,yy,z+h*.46],[x+w,yy,z+h],.026,col);
    }
    for(const xx of [x,x+w])beam([xx,y,z+h],[xx,y+d,z+h],.045,col);
  }
  function toolbox(x,y,z,color=brick){
    bevel(x,y,z,.246,.156,.120,color,.021);
    box(x+.073,y+.066,z+.118,.101,.029,.04,iron);
    box(x+.103,y+.153,z+.038,.038,.016,.04,'#d7c595');
  }
  function cottageProgression(){
    if(lv<=2){
      cottageShelter(lv===2);
      return;
    }
    // A compact floor plan carries through the series. The roof and room layout
    // change independently so later homes can add floors, decks and extensions.
    const [profile,w,d,eave,rise,wall,paint,detail]=cottageLayouts[lv-3];
    const [doorCenter,front]=cottageDoorway(level);
    const x=.28,y=.278,right=x+w,top=eave+rise;
    const finish={
      cedar:['#bd9465','#876a4c'],brick:['#b78266','#d5b08e'],
      lime:['#dfcbab','#ac9375'],stone:['#bfb5a0','#9c9581'],
      coastal:['#e2d4b7','#927556']
    };
    const [body,trim]=finish[wall];
    const side=facade('x',right,y),facing=facade('y',x,front);
    bevel(x-.047,y-.042,.094,w+.089,d+.083,.132,lv<6?'#967757':'#989382',.036);
    if(wall==='brick'||wall==='stone'){
      stone(x,y,.197,w,d,eave-.194,body,wall==='brick'?.177:.262);
    }else{
      bevel(x,y,.194,w,d,eave-.194,body,.037);
      if(wall==='cedar'){
        for(let n=0;n<4;n++){
          const z=.215+n*(eave-.211)*.22;
          facing.slab(.021,z,w-.042,.016,.016,trim);
          side.slab(.019,z,d-.038,.016,.015,tint(trim,.94));
        }
        for(const u of [.046,w-.114])facing.slab(u,.193,.065,eave-.192,.045,'#99734e');
      }
      if(wall==='coastal'){
        facing.slab(.030,.244,w-.060,.037,.030,'#80948e');
        side.slab(.033,.242,d-.066,.042,.043,'#80948e');
        for(let i=0;i<4;i++)side.slab(d-.225+i*.051,.30,.025,eave-.394,.043,trim);
      }
    }
    cottageRoof(x,y,w,d,eave,rise,profile,paint,body);
    const doorWidth=cottageDoorWidth,doorX=doorCenter-doorWidth/2,doorHeight=Math.min(.626,eave-.257);
    if(lv<12)door('y',doorX,front+.024,.221,doorWidth,doorHeight,lv===9);
    else{
      const entry=facade('y',doorX,front+.023);
      entry.slab(-.037,.207,doorWidth+.074,doorHeight+.056,.044,'#5a5a43');
      const color=lv>=16?'#557f83':'#946c45';
      entry.slab(-.008,.226,doorWidth+.016,doorHeight,.050,color);
      entry.slab(.172,.354,.033,.103,.069,'#d0a269');
      entry.quad(.058,.418,.068,doorHeight-.221,'#94b3b4',.052);
      lamp(doorX-.116,front+.036,.546,.034);
    }
    for(let i=0;i<2;i++)bevel(doorX-.051,front+.063+i*.093,.101,doorWidth+.137,.115,.121-i*.061,'#bca078',.018);
    if(lv>=6&&lv!==15)bevel(doorX+.044,front+.310,.101,.228,.126,.036,'#b0ae9a',.022);
    if(lv<12){
      windowAt('y',x+w*.64,front+.023,.369,w*.205,.173,lv>=6&&lv<=8);
      windowAt('x',right+.023,y+d*.288,.361,d*.257,.188,lv===7);
    }else{
      cottageGlazing('y',x+w*.568,front+.025,.383,w*.347,.284,2);
      cottageGlazing('x',right+.025,y+d*.188,.411,d*.492,.261,lv<16?2:3);
    }
    if(lv>=6&&lv!==15)planter(x+w*.584,front+.181,.103,w*.344,.179);
    if(lv>=10&&lv%2===0)shrub(.266,1.594,.102,.093,true);
    cottageAddition(detail,{x,y,w,d,front,right,eave,rise,top,paint});
  }

  function cottageShelter(raised){
    const floor=raised?.19:.109,depth=raised?1.13:.91,start=raised?.251:.406;
    const x=.304,w=raised?1.190:1.097,peak=raised?.91:.802;
    const [ridge,front]=cottageDoorway(level),end=x+w;
    if(raised){
      plank(x+.037,start+.061,.114,w-.053,depth+.116,.088,'#987449');
      plank(x+.308,front+.115,.102,.425,.23,.049,'#a67f53');
    }
    for(const [edge,tone] of [[x,'#4d8d8d'],[end,'#417e90']]){
      const point=(u,v)=>{
        const stretch=.036*Math.sin(PI*u)*Math.sin(PI*v);
        return [edge+(ridge-edge)*u,start+depth*v,floor+(peak-floor)*u-stretch];
      };
      for(let i=0;i<6;i++){
        const a=i/6,b=(i+1)/6;
        for(let j=0;j<6;j++){
          const v=j/6,n=(j+1)/6;
          face([point(a,v),point(b,v),point(b,n),point(a,n)],tint(tone,.94+.13*a+.065*rnd(i,j)));
        }
      }
      for(const v of [0,.49,1])beam(point(.03,v),point(.98,v),.010,'#8fb7aa',5);
      for(const [yy,out] of [[start,-.111],[front,.154]]){
        const pegX=edge+(edge===x?-.130:.143),pegY=yy+out;
        beam([edge+(ridge-edge)*.21,yy,floor+(peak-floor)*.21],[pegX,pegY,.141],.011,'#d1bb8e',5);
        cyl(pegX,pegY,.098,.031,.076,'#9e784e',8,.025);
      }
    }
    face([[x,start,floor],[end,start,floor],[ridge,start,peak]],'#48695f');
    face([[x,front,floor],[end,front,floor],[ridge,front,peak]],'#394e48');
    face([[x,front+.007,floor],[ridge-.152,front+.025,floor+.017],[ridge,front+.021,peak-.040]],'#689ba1');
    face([[end,front+.008,floor],[ridge+.142,front+.038,floor+.020],[ridge,front+.021,peak-.040]],'#557e8e');
    beam([ridge,start-.06,peak],[ridge,front+.066,peak],.025,'#9c7c53',6);
    beam([ridge+.146,front-.073,floor],[ridge+.146,front-.073,peak-.16],.020,'#a7885d',6);
    if(raised){
      const u=ridge-.192,v=ridge+.278;
      face([[u,front-.019,peak-.090],[v,front-.019,peak-.090],[v+.073,front+.249,peak-.262],[u-.055,front+.249,peak-.262]],'#749e9a');
      for(const [x,endcap] of [[u,u-.055],[v,v+.073]])
        beam([x,front,peak-.097],[endcap,front+.244,peak-.257],.019,'#c0aa7d',6);
      beam([v+.073,front+.244,.117],[v+.073,front+.244,peak-.262],.026,'#a98658');
      crate(1.580,1.468,.107,.216);
    }else{
      lantern(1.645,1.591,.103,.53);
      blanketRoll(1.563,.870,.098,'#c29e66');
    }
  }

  function blanketRoll(x,y,z,color){
    const r=.072;
    tube([x,y,z+r],[x,y+.251,z+r],r,r,color,12);
    for(const yy of [y+.061,y+.186])tube([x,yy,z+r],[x,yy+.022,z+r],r+.008,r+.008,'#735f46',12);
    tube([x,y+.249,z+r],[x,y+.257,z+r],.039,.039,'#99744e',12);
  }

  function cottageRoof(x,y,w,d,eave,rise,profile,paint,wall){
    if(profile==='gable'||profile==='hip'){
      roof(x,y,eave,w,d,rise,paint,profile==='hip');
      return;
    }
    if(profile==='deck'){
      slopedCourse(x-.06,y-.05,eave-.018,w+.12,d+.10,rise,.077,paint);
      return;
    }
    const shapes={
      saltbox:[[0,.187],[.385,1],[1,0]],
      gambrel:[[0,0],[.15,.56],[.39,1],[.62,1],[.85,.56],[1,0]],
      shed:[[0,0],[1,1]],
      butterfly:[[0,1],[.56,.06],[1,.89]],
      clerestory:[[0,.09],[.61,1],[.61,.34],[1,.29]]
    };
    const arced=profile==='vault'||profile==='arch';
    const section=shapes[profile]||Array.from({length:15},(_,i)=>{
      const a=i*PI/14;
      return [(1-Math.cos(a))*.5,Math.sin(a)**(profile==='arch'?.71:1)];
    });
    const back=y-.082,front=y+d+.098;
    const point=([u,v],yy,offset=0)=>[x-.085+u*(w+.170),yy,eave+v*rise+offset];
    const sideFill=(u,xx)=>{
      const index=section.findIndex(([t])=>t>u);
      const [a,b]=section.slice(index-1,index+1);
      const height=eave+rise*(a[1]+(b[1]-a[1])*(u-a[0])/(b[0]-a[0]));
      face([[xx,y,eave-.036],[xx,y+d,eave-.036],[xx,y+d,height],[xx,y,height]],tint(wall,xx===x?.83:.87));
    };
    if(!arced){
      const inset=.085/(w+.170);
      sideFill(inset,x);
      sideFill(1-inset,x+w);
    }
    for(let i=1;i<section.length;i++){
      const a=section[i-1],b=section[i];
      const A=point(a,back),B=point(b,back),C=point(b,front),D=point(a,front);
      const light=1.02+.24*(a[1]-b[1])/(Math.hypot(b[0]-a[0],b[1]-a[1])||1);
      face([A,B,C,D],a[0]===b[0]?wall:tint(paint,light));
      face([point(a,y),point(b,y),[B[0],y,eave-.041],[A[0],y,eave-.041]],tint(wall,.83));
      face([point(a,y+d),point(b,y+d),[C[0],y+d,eave-.041],[D[0],y+d,eave-.041]],tint(wall,1.02));
      if(a[0]===b[0]){
        cottageGlazing('x',A[0]+.003,y+.118,eave+b[1]*rise+.033,d-.22,(a[1]-b[1])*rise-.088,3);
        continue;
      }
      for(const q of arced?[.021,.352,.696,.978]:[.021,.205,.388,.571,.754,.937]){
        const yy=back+(front-back)*q,highlight=arced&&(q<.03||q>.95)?'#a3b9b3':tint(paint,1.22);
        beam(point(a,yy,.018),point(b,yy,.018),arced?.026:.014,highlight,6);
      }
    }
    for(const edge of [section[0],section.at(-1)])
      beam(point(edge,back,-.011),point(edge,front,-.011),.024,tint(paint,.68),6);
  }

  function cottageGlazing(side,x,y,z,w,h,divisions){
    const f=facade(side,x,y);
    f.slab(-.026,z-.026,w+.052,h+.054,.039,'#46585c');
    for(let i=0;i<divisions;i++){
      const pane=w/divisions,u=i*pane+.015;
      f.quad(u,z+.021,pane-.031,h-.042,i%2?'#7fb7b3':'#8eafb2',.043);
      const q=(du,dz)=>f.p(u+du,z+dz,.045);
      face([q(.013,h*.54),q(pane-.044,h*.77),q(pane-.044,h*.87),q(.013,h*.68)],'#bcd5cc');
    }
    f.slab(-.041,z-.029,w+.083,.032,.076,'#d9cbb0');
  }

  function cottageAddition(kind,{x,y,w,d,front,right,eave,rise,top,paint}){
    const sand='#d0b792',wood='#a47c56',linen='#dfd2b4',ink='#49666c';
    const awning=(x,y,z,w,d)=>ribbedRoof(x,y,z,w,d,.135,paint);
    const stack=(x,y,z,h)=>chimney(x,y,z,.162,h);
    const bay=(xx,yy,z,width,depth,height)=>{
      bevel(xx,yy,z,width,depth,height,linen,.035);
      cottageGlazing('x',xx+width+.008,yy+.073,z+.088,depth-.146,height*.61,2);
      slopedCourse(xx-.045,yy-.034,z+height-.036,width+.089,depth+.068,.123,.035,paint);
    };
    const terrace=(xx,yy,z,width,depth)=>{
      plank(xx,yy,z,width,depth,.082,sand);
      rail([xx+.032,yy+depth-.028,z+.081],[xx+width-.025,yy+depth-.028,z+.081],ink,.181);
    };
    switch(kind){
      case 'steps':
        barrel(1.585,.911,.103,.097,.204);
        planter(1.036,1.557,.103,.410,.164);
        break;
      case 'stove':
        tube([1.079,.524,eave+.098],[1.079,.524,top+.223],.066,.064,'#6d7774',12);
        cyl(1.079,.524,top+.207,.083,.040,'#798887',12);
        for(let i=0;i<3;i++)log(1.533+i*.124,1.058,.104,.056,.375);
        const attic=facade('y',.573,front+.012);
        attic.slab(0,eave+.097,.243,.158,.033,'#865e40');
        for(let i=0;i<3;i++)attic.slab(.022,eave+.115+i*.038,.200,.016,.044,'#ba9268');
        break;
      case 'porch':
        plank(.351,front+.120,.112,.786,.266,.109,wood);
        for(const xx of [.390,1.059])beam([xx,front+.332,.196],[xx,front+.332,.684],.027,wood,6);
        awning(.349,front-.052,.632,.770,.319);
        break;
      case 'masonry':
        stack(.566,.563,eave+.171,.473);
        break;
      case 'garden':
        terrace(1.018,.917,.108,.782,.344);
        planter(1.596,.584,.103,.225,.295);
        stack(.886,.592,eave+.157,.313);
        break;
      case 'dormer':
        bevel(.608,.905,top-.358,.470,.464,.327,linen,.038);
        roof(.607,.905,top-.038,.472,.459,.199,paint);
        cottageGlazing('y',.695,1.377,top-.246,.290,.144,2);
        break;
      case 'round':
        awning(.376,front-.061,.638,.457,.261);
        tube([.676,front+.018,eave+.251],[.676,front+.057,eave+.251],.129,.113,'#a39176',16);
        tube([.676,front+.052,eave+.251],[.676,front+.063,eave+.251],.087,.087,'#739ea5',16);
        break;
      case 'skylight':
        stack(.536,.465,eave+.285,.412);
        cottageRoofWindow(x,y,w,d,eave,rise,'vault');
        break;
      case 'sunroom':
        bay(1.176,.641,.137,.594,.650,.584);
        cottageRoofWindow(x,y,w,d,eave,rise,'arch');
        break;
      case 'bay':
        bay(right-.222,.354,.151,.516,.839,.747);
        stack(.572,.545,eave+.188,.408);
        break;
      case 'sideyard':
        awning(1.350,.440,.588,.465,.716);
        for(const yy of [.470,1.124])beam([1.766,yy,.117],[1.766,yy,.642],.026,wood,6);
        break;
      case 'wing':
        bevel(1.163,.544,.113,.593,.718,.653,linen,.041);
        roof(1.181,.559,.766,.572,.686,.311,paint);
        cottageGlazing('x',1.768,.641,.392,.43,.222,2);
        stack(.640,.392,eave+.131,.542);
        break;
      case 'veranda':
        terrace(.371,front+.118,.114,1.198,.351);
        awning(.339,front-.048,.752,1.230,.416);
        for(const xx of [.382,1.469])beam([xx,front+.317,.193],[xx,front+.317,.781],.034,wood,6);
        break;
      case 'terrace':
        terrace(1.514,.581,.127,.358,.756);
        bay(1.219,.455,.146,.608,.525,.561);
        break;
      case 'corner':
        bay(right-.219,.621,.137,.494,.677,.739);
        stack(.716,.435,eave+.195,.511);
        break;
      case 'loft':
        terrace(.517,.74,eave+.111,.893,.663);
        bevel(.401,.324,eave+.072,1.047,.648,.540,linen,.041);
        cottageRoof(.401,.324,1.047,.648,eave+.612,.197,'shed',paint,linen);
        cottageGlazing('y',.528,.987,eave+.303,.620,.221,3);
        break;
      case 'upperdeck':
        bay(right-.257,.566,.238,.491,.634,.549);
        terrace(1.307,.546,.877,.514,.672);
        stack(.647,.429,eave+.147,.403);
        break;
      case 'pergola':
        plank(1.327,.483,.118,.515,.899,.087,sand);
        for(const yy of [.510,1.342])beam([1.815,yy,.186],[1.815,yy,.829],.027,wood,6);
        beam([1.811,.459,.825],[1.811,1.375,.825],.042,wood,6);
        for(let i=0;i<6;i++)beam([1.366,.481+i*.167,.862],[1.855,.481+i*.167,.862],.020,wood,5);
        break;
      case 'glazing':
        bay(1.171,.505,.140,.617,.851,.724);
        terrace(.901,front+.203,.117,.835,.230);
        break;
      case 'twingable':
        bevel(1.128,.410,.119,.629,.951,.831,linen,.038);
        roof(1.147,.412,.948,.611,.948,.411,'#498795');
        cottageGlazing('x',1.772,.549,.438,.662,.272,3);
        break;
      case 'balcony':
        terrace(.884,front+.025,.802,.769,.385);
        cottageGlazing('y',.948,front+.012,.922,.497,.197,3);
        awning(.837,front-.097,1.185,.850,.337);
        break;
      case 'cantilever':
        bay(.988,.633,.481,.783,.676,.656);
        for(let i=0;i<5;i++)bevel(1.773,.695+i*.111,.372,.047,.022,.803,wood,.008);
        break;
      case 'penthouse':
        terrace(.492,.933,eave+.107,1.127,.461);
        bevel(.384,.311,eave+.107,1.067,.791,.588,linen,.061);
        cottageGlazing('y',.505,1.116,eave+.278,.771,.342,3);
        cottageGlazing('x',1.466,.441,eave+.286,.504,.322,2);
        cottageRoof(.384,.311,1.067,.791,eave+.695,.217,'butterfly',paint,linen);
        for(let i=0;i<4;i++)bevel(1.388,.380+i*.139,eave+.129,.152,.031,.546,wood,.012);
        break;
    }
  }

  function cottageRoofWindow(x,y,w,d,eave,rise,profile){
    const q=(a,v,offset)=>[
      x-.085+(1-Math.cos(a))*.5*(w+.170),
      y+d*v,eave+rise*Math.sin(a)**(profile==='arch'?.71:1)+offset
    ];
    const a=PI*.61,b=PI*.79,back=.368,front=.602;
    face([q(a,back,.020),q(b,back,.024),q(b,front,.024),q(a,front,.020)],'#345a69');
    for(const xx of [a,b])beam(q(xx,back,.041),q(xx,front,.041),.019,'#c1cdc0',6);
    for(const yy of [back,front])for(let i=0;i<4;i++)
      beam(q(a+(b-a)*i/4,yy,.042),q(a+(b-a)*(i+1)/4,yy,.042),.019,'#c1cdc0',6);
    face([q(a+.028,back+.023,.022),q(b-.032,back+.023,.029),q(b-.032,front-.022,.029),q(a+.028,front-.022,.022)],'#84b3b7',.008);
  }
  function goldMine(){
    const x=.87,y=tier>=2?1.08:.98,open=.38+stage*.012+tier*.021;
    const rim=.12+tier*.026;
    const gravel='#9b8d70',strata='#b5a890';
    // An open shaft has a below-rim floor and broken stone around its mouth.
    cyl(x,y,.026,open,.016,'#292a23',14);
    for(let i=0;i<14;i++){
      const a=i*PI/7,b=(i+1)*PI/7;
      const px=(r,t,z)=>[x+Math.cos(t)*r,y+Math.sin(t)*r,z];
      const edge=open+.11+i%3*.028,high=rim+(i%4)*.025;
      face([px(open,a,high),px(open,b,high),px(open*.84,b,.045),px(open*.84,a,.045)],'#514638');
      face([px(open,a,high),px(open,b,high),px(edge,b,.087),px(edge,a,.083)],i%2?gravel:strata);
      face([px(edge,a,.083),px(edge,b,.087),px(edge,b,.015),px(edge,a,.015)],'#87785e');
    }
    for(const [xx,yy,rr] of [[.43,.59,.22],[1.38,.87,.25],[1.47,1.37,.19],[.47,1.46,.18],[.68,.42,.20]])rock(xx,yy,.03,rr,'#ab9c80');
    for(const [xx,yy,rr] of [[.52,1.26,.077],[.45,1.33,.065],[1.31,1.20,.095],[1.36,1.28,.075]])ellipsoid(xx,yy,.16,rr,rr*.89,rr,'#e8b94d',7,4,.18);
    if(tier===0){
      if(lv>=3)for(const xx of [.70,1.02])beam([xx,1.18,.062],[xx,1.41,.19],.022,'#b2885d');
      toolbox(1.48,1.58,.025);
      return;
    }
    const h=.73+tier*.15+stage*.027;
    truss(.31,.52,.11,1.05,.74,h,tier===1?'#ac7f4a':iron);
    const upper=h+.10;
    if(tier<=2){
      ribbedRoof(.28,.36,upper,1.22,.58,.23,tier===1?'#7a9b91':'#b77b49');
      if(tier===2)slopedCourse(.32,.47,.14,.32,.29,.36,.073,'#9c9783');
    }
    else{
      slopedCourse(.24,.43,upper,1.38,.35,.195,.065,'#b6774f');
      for(const xx of [.39,1.42])bevel(xx,.48,.13,.13,.17,h+.04,iron,.029);
      wheel(1.32,.69,upper+.18,.15,'x');
      if(tier===4)vent(.39,.41,upper+.18,.49,.30);
      const frameY=1.28,platform=upper-.28;
      bevel(.23,frameY,platform,1.32,.16,.13,'#6d8b87',.029);
      rail([.28,frameY+.12,platform+.13],[1.48,frameY+.12,platform+.13],'#93a491',.162);
    }
    wheel(.90,.98,upper-.10,.13,'x');
    beam([.91,.99,upper-.05],[.91,.99,.25],.010,'#625345');
    bevel(.72,.85,.21,.36,.31,.12,iron,.021);
    for(const xx of [.80,1.00])beam([xx,1.31,.084],[xx,1.91,.071],.017,galvanised);
    for(let i=0;i<4;i++)box(.748,1.42+i*.135,.045,.31,.037,.035,'#91714f');
    if(tier>=2){
      slopedCourse(1.40,.36,.11,.48,.50,.43,.079,'#4d7c84');
      vent(1.51,.49,.53,.27);
      for(const yy of [1.55,1.72])coins(1.46,yy,.115,2+tier,.062);
    }
  }
  function ironMineProgression(){
    const levels=[
      ['lean',   .550,.51,.797,.285,'bloomery','handcart'],
      ['offset', .579,.54,.849,.32, 'bloomery','sorting'],
      ['ridge',  .603,.57,.929,.377,'bloomery','braces'],
      ['lean',   .625,.61,.985,.408,'brick',   'windlass'],
      ['offset', .646,.63,1.048,.463,'brick',   'platform'],
      ['ridge',  .666,.68,1.095,.52,'kettle',  'siding'],
      ['arch',   .645,.70,1.176,.588,'kettle',  'air tanks'],
      ['split',  .694,.71,1.161,.547,'stack',   'hopper'],
      ['offset', .723,.74,1.195,.663,'stack',   'flues'],
      ['deck',   .704,.76,1.249,.728,'stack',   'transfer'],
      ['ridge',  .745,.77,1.290,.718,'column',  'headframe'],
      ['split',  .718,.79,1.251,.783,'column',  'side bay'],
      ['arch',   .735,.81,1.265,.810,'kettle',  'grilles'],
      ['offset', .767,.82,1.319,.821,'twin',    'blower'],
      ['deck',   .785,.81,1.357,.897,'column',  'gantry'],
      ['ridge',  .776,.84,1.354,.882,'stack',   'conveyor'],
      ['split',  .793,.85,1.397,.933,'twin',    'annex'],
      ['monitor',.782,.87,1.435,.982,'column',  'scrubber'],
      ['arch',   .805,.86,1.447,.979,'blast',   'platform'],
      ['deck',   .795,.87,1.493,1.033,'stack',  'walkway'],
      ['split',  .822,.88,1.511,1.051,'twin',   'return pipes'],
      ['offset', .806,.90,1.532,1.113,'blast',  'air tanks'],
      ['arch',   .835,.90,1.556,1.174,'column', 'crusher'],
      ['deck',   .812,.91,1.577,1.138,'twin',   'drive'],
      ['monitor',.857,.92,1.609,1.248,'blast',  'headhouse']
    ];
    const [roof,span,archHeight,rockHeight,stackHeight,kiln,fitting]=levels[lv-1];
    const palettes=[
      ['#c4a67e','#3fa9a7','#a2754b','#768886','#c78048'],
      ['#b2a184','#3c9f9d','#77786b','#a1ada1','#c38b60'],
      ['#9e9b86','#47a4a8','#5b7176','#a8b8b3','#bc8259'],
      ['#a2a18e','#409a9b','#496f74','#a4b9b8','#c88b5d'],
      ['#969f90','#479cad','#47667e','#a9c0c5','#d09469']
    ];
    const [bedrock,paint,frame,metal,copper]=palettes[Math.floor((lv-1)/5)];
    const x=.684+(lv%3)*.022,y=1.026+(lv%2)*.031,z=.092;
    ironMineShaft(x,y,z,span,archHeight,rockHeight,bedrock,frame,metal);
    const canopy=ironMineCanopy(roof,x,y,z+archHeight+.044,span+.202,paint,frame);
    ironMineRails(x,y,z,frame,metal,paint,lv<=8||lv%4===0||lv%5===0);
    const furnace=[1.556,.894+(lv%3)*.048,z];
    ironMineFurnace(...furnace,stackHeight,kiln,frame,metal,copper);
    ironMineFittings(fitting,x,y,z,canopy,furnace,stackHeight,paint,frame,metal,copper);
    if(lv>=11)ironMineHeadworks(x,z,canopy,fitting,paint,frame,metal,copper);
  }

  function ironMineShaft(x,y,z,w,h,high,color,frame,metal){
    // The entrance opens onto a short, recessed gallery inside the rock.
    const entrance=[[-1,0],[-1,.53],[-.75,.84],[-.28,1],[.31,1],[.77,.84],[1,.53],[1,0]];
    const bank=[[-1,0],[-.99,.385],[-.83,.754],[-.42,.941],[.29,1],[.84,.758],[1,.442],[1,0]];
    const lining=entrance.map(([dx,dz])=>[x+dx*w*.5,y,z+dz*h]);
    const tunnel=entrance.map(([dx,dz])=>[x+dx*w*.371,y-.307,z+.014+dz*h*.80]);
    const ridge=lv<=10?high:h+(high-h)*(lv<=16?.72:.43);
    const shoulder=bank.map(([dx,dz],i)=>[x+dx*(w*.5+.181),y-.228+rnd(i,lv)*.061,z+dz*ridge]);
    const rear=bank.map(([dx,dz],i)=>[x+.055+dx*(w*.5+.132),.257+i%2*.058,z+dz*ridge*.89]);
    const shade=['#5d5043','#655b4b','#828174','#8b8980','#6d7168','#4b5551','#444e47'];
    face(tunnel,'#343d3b');
    for(let i=0;i<lining.length-1;i++){
      const j=i+1,variation=.93+rnd(i,lv)*.14;
      face([lining[i],lining[j],tunnel[j],tunnel[i]],shade[i]);
      face([lining[i],shoulder[i],shoulder[j],lining[j]],tint(color,variation*.97));
      const rockFace=[shoulder[i],rear[i],rear[j],shoulder[j]];
      face(rockFace.slice(0,3),tint(color,variation*(i>=4?.86:1.09)));
      face([rockFace[0],rockFace[2],rockFace[3]],tint(color,variation*(i>=4?.93:1.04)));
      const a=add(lining[i],[0,.016,0]),b=add(lining[j],[0,.016,0]);
      beam(a,b,lv<=4?.056:lv<=9?.067:.074,frame,lv<=4?4:6);
      if(lv>=5){
        const edge=mul(add(a,b),.5);
        tube(edge,add(edge,[0,.033,0]),.021,.016,metal,8);
      }
    }
    face(rear,tint(color,.77));
    face([lining[0],tunnel[0],tunnel.at(-1),lining.at(-1)],'#675f53');
    for(const [dx,py,pr] of [[-.44,.61,.143],[.473,.66,.164],[.533,1.056,.127],[-.397,1.113,.125],[.361,.463,.165]]){
      rock(x+dx,py,z+.023,pr,tint(color,.9+rnd(dx,lv)*.16));
    }
    for(const [i,v] of [1,3,4,5,6].entries()){
      const p=add(mul(shoulder[v],.37),mul(rear[v],.63));
      rock(p[0],p[1],Math.max(z,p[2]-.063),.105+rnd(i,lv)*.072,tint(color,.91+rnd(i,2)*.18));
    }
    if(lv<15){
      const ledge=add(mul(shoulder[5],.42),mul(rear[5],.58));
      for(let i=0;i<3;i++)
        rock(ledge[0]+.027+i*.037,ledge[1]+i*.077,ledge[2]-.010-i*.081,.060+i*.008,i===1?'#bc835c':'#8a7965');
    }
    if(lv>=10)for(const u of [-1,1]){
      const edge=x+u*(w*.52+.052),base=edge-.064;
      slopedCourse(base,y-.047,z,.127,.196,h*.68,.030,frame);
      bevel(base-.018,y+.008,z+.043,.162,.176,.093,metal,.024);
    }
  }

  function ironMineCanopy(profile,x,y,z,width,paint,frame){
    const ribs={
      lean:[[0,0],[1,.067]],offset:[[0,.03],[.30,.048],[.65,.231],[1,.182]],
      ridge:[[0,.013],[.53,.233],[1,.02]],arch:[[0,.017],[.17,.143],[.44,.243],[.72,.209],[1,.028]],
      split:[[0,.052],[.30,.24],[.55,.112],[.77,.152],[1,.034]],
      deck:[[0,.033],[.16,.143],[.86,.143],[1,.032]],
      monitor:[[0,.035],[.22,.196],[.62,.247],[.79,.133],[1,.057]]
    }[profile];
    const front=y+.272+(lv>=16?.075:0)+(lv%3)*.019,back=y-.071,run=front-back;
    const rain=profile==='lean'?.175:profile==='offset'?.106:profile==='deck'?.043:.069;
    const seam=(u,h,v)=>[x+(u-.5)*width,back+run*v,z+h+rain*(1-v)];
    for(let i=1;i<ribs.length;i++){
      const [u0,h0]=ribs[i-1],[u1,h1]=ribs[i];
      const p=(u,v)=>seam(u0+(u1-u0)*u,h0+(h1-h0)*u,v);
      face([p(0,0),p(1,0),p(1,1),p(0,1)],tint(paint,.67));
      const count=Math.max(2,Math.ceil((u1-u0)*6));
      for(let j=0;j<count;j++){
        const a=j/count+.006,b=(j+1)/count-.008;
        if(lv<7)roofTile(p,a,b,.004,.991,tint(paint,.90+rnd(i,j+lv)*.25));
        else for(let row=0;row<2;row++)
          roofTile(p,a,b,row*.5+.004,(row+1)*.5-.009,tint(paint,.90+row*.047+rnd(j,i+lv)*.16));
      }
      beam(add(p(0,1),[0,0,.006]),add(p(1,1),[0,0,.006]),.033,frame,4);
      if(lv>=9)beam(add(p(0,1),[0,.018,.023]),add(p(1,1),[0,.018,.023]),.011,tint(paint,1.30),4);
    }
    for(const u of [0,1]){
      const h=ribs[u*(ribs.length-1)][1];
      beam(seam(u,h,0),seam(u,h,1),.046,frame,6);
      const foot=x+(u-.5)*(width-.061);
      if(lv<=9){
        beam([foot,front-.057,.138],[foot,front-.093,z+h-.022],.048,frame,4);
        beam([foot,front-.058,z+h-.243],[foot,front-.277,z+h-.014],.032,frame,4);
      }else slopedCourse(foot-.057,front-.165,.130,.113,.142,z+h-.131,.024,frame);
    }
    if(lv<=10){
      const socket=x-width*.32,xx=socket+.034,yy=front+.016;
      beam([socket,front-.036,z-.028],[xx,yy,z-.104],.021,frame,6);
      bevel(xx-.041,yy-.032,z-.176,.079,.077,.077,'#e6a450',.015);
      cyl(xx,yy,z-.100,.051,.025,frame,8,.034);
    }
    return z+rain*.62+Math.max(...ribs.map(([,h])=>h));
  }

  function ironMineRails(x,y,z,frame,metal,paint,cart){
    const sweep=lv%3===0?.219:lv%3===1?-.158:.066;
    const railPoint=(t,side=0,height=0)=>[x+t*t*sweep+side*.106,y-.155+t*(1.837-y+.155),z+height];
    for(let i=0;i<=8;i++){
      const [xx,yy]=railPoint(i/8);
      bevel(xx-.173,yy-.033,z-.004,.346,.062,.037,lv<=8?'#946b46':frame,.011);
    }
    for(const side of [-1,1])for(let i=0;i<6;i++)
      beam(railPoint(i/6,side,.042),railPoint((i+1)/6,side,.042),.024,metal,4);
    if(cart){
      const [xx,yy]=railPoint(.71);
      for(const offset of [-.084,.079]){
        tube([xx-.150,yy+offset,z+.075],[xx+.150,yy+offset,z+.075],.059,.059,frame,10);
        tube([xx+.139,yy+offset,z+.075],[xx+.167,yy+offset,z+.075],.027,.025,metal,8);
      }
      bevel(xx-.149,yy-.139,z+.100,.298,.279,.144,paint,.031);
      bevel(xx-.158,yy-.146,z+.211,.317,.292,.051,frame,.020);
      for(const [dx,dy,r] of [[-.066,-.035,.092],[.060,.023,.088],[.007,.068,.065]])
        rock(xx+dx,yy+dy,z+.223,r,'#8298a3');
    }else{
      for(const offset of [-.06,.065]){
        const [xx,yy]=railPoint(.919,offset);
        bevel(xx-.043,yy-.039,z+.035,.087,.079,.123,lv>=16?'#b08458':frame,.018);
      }
    }
  }

  function ironMineFurnace(x,y,z,h,kind,frame,metal,copper){
    const r=kind==='bloomery'?.139:kind==='brick'?.174:kind==='kettle'?.199:kind==='twin'?.174:.196;
    const foot=z+.105,top=foot+h,wall=kind==='brick'?'#977157':copper;
    slopedCourse(x-.239,y-.226,z,.473,.464,.125,.058,frame);
    cyl(x,y,foot,r*1.16,.099,frame,12,r);
    if(kind==='kettle'){
      tube([x,y,foot+.088],[x,y,foot+h*.51],r*.72,r,wall,16,false);
      tube([x,y,foot+h*.51],[x,y,top-.083],r,r*.87,wall,16,false);
    }else tube([x,y,foot+.089],[x,y,top-.083],r,r*.86,wall,16,false);
    if(kind==='bloomery'||kind==='brick'){
      const courses=kind==='bloomery'?2:3;
      for(let row=0;row<courses;row++){
        const radius=r*(1.03-row*.036),bottom=foot+.079+row*(h-.098)/courses;
        for(let i=0;i<8;i++){
          const a=(i+(row%2)*.5+.045)*PI/4,b=a+.71;
          const p=(angle,z)=>[x+Math.cos(angle)*radius,y+Math.sin(angle)*radius,z];
          face([p(a,bottom),p(b,bottom),p(b,bottom+.052),p(a,bottom+.052)],tint(wall,.82+rnd(i,row)*.30));
        }
      }
    }else if(lv>=6){
      for(const t of [.25,.71])cyl(x,y,foot+h*t,r*1.046,.038,metal,14);
    }
    ring(x,y,top-.084,r*(kind==='kettle'?.96:1.02),r*.56,.089,frame,16);
    cyl(x,y,top-.043,r*.553,.014,'#ed7938',14);
    cyl(x+.022,y-.021,top-.027,r*.346,.012,'#ffc055',12);
    cyl(x+.039,y-.036,top-.015,r*.181,.005,'#fff091',10);
    for(const t of [.07,.37,.68]){
      const a=t*2*PI;
      cyl(x+Math.cos(a)*r*.767,y+Math.sin(a)*r*.767,top+.006,.019,.018,metal,8);
    }
    const apron=facade('y',x-.126,y+r*.782),s=foot+Math.min(.17,h*.24);
    apron.slab(0,s,.249,.129,.068,frame);
    apron.slab(.029,s+.031,.192,.070,.032,'#e77b3e',.071);
    apron.quad(.059,s+.045,.133,.043,'#ffd078',.107);
    if(lv>=8){
      const stem=kind==='twin'?.233:.153,side=1.783,behind=y-.167;
      tube([side,behind,foot+.023],[side,behind,top+stem],.068,.057,copper,10);
      cyl(side,behind,top+stem-.028,.077,.055,metal,10,.064);
      cyl(side,behind,top+stem+.027,.043,.008,'#3d4c52',10);
      for(const dz of [.115,h*.59])beam([x+r*.41,behind,foot+dz],[side,behind,foot+dz],.033,metal,8);
    }
    if(kind==='twin'||kind==='blast'){
      const port=[x-.104,y-.265,foot],head=add(port,[0,0,h*.88+.086]);
      tube(port,head,.092,.071,copper,12);
      tube(head,add(head,[0,0,.066]),.078,.065,frame,12);
      tube(add(head,[0,0,.067]),add(head,[0,0,.071]),.046,.043,'#4c585c',10);
      for(const a of [foot+.293,top-.198])beam([port[0],port[1],a],[x,y-.093,a+.050],.041,metal,9);
      if(kind==='blast'){
        const pipe=[x+.108,y+.093,top-.064],bend=[1.844,y+.104,top-.121];
        beam(pipe,bend,.054,copper,10);
        tube(bend,[1.844,y+.104,foot+.184],.053,.047,copper,10);
        cyl(1.844,y+.104,foot+.217,.068,.042,metal,12);
        for(const height of [foot+.392,top-.275]){
          cyl(1.844,y+.104,height,.067,.047,frame,12);
          bevel(x-.189,y+.105,height-.031,.079,.094,.097,metal,.025);
        }
      }
    }
  }

  function ironMineFittings(fitting,x,y,z,roof,furnace,h,paint,frame,metal,copper){
    const [fx,fy]=furnace;
    const ore=(xx,yy,base)=>{for(let i=0;i<3;i++)rock(xx+(i%2)*.105,yy+i*.064,base,.092-i*.013,'#8798a1');};
    ore(1.394,1.473,z+.013);
    for(const [xx,yy] of [[1.614,1.484],[1.487,1.643]])slopedCourse(xx,yy,z+.012,.169,.105,.060,.022,'#a2b3bd');
    switch(fitting){
      case 'sorting':
      case 'platform':
      case 'siding':
        plank(.183,1.299,z+.012,.336,.371,.065,'#b6915f','x');
        if(fitting==='sorting')crate(.203,1.450,z+.072,.218);
        else ore(.266,1.363,z+.078);
        if(fitting==='siding')rail([.207,1.317,z+.080],[.200,1.656,z+.080],frame,.167);
        break;
      case 'braces':
      case 'windlass':
        for(const xx of [.231,1.161])beam([xx,y+.211,z+.027],[xx,y-.019,z+.601],.042,frame,4);
        if(fitting==='windlass')wheel(x+.281,y+.083,z+.538,.111,'x');
        break;
      case 'air tanks':
      case 'blower':
      case 'scrubber':
        for(const xx of [1.401,1.638]){
          cyl(xx,1.386,z+.029,.083,fitting==='scrubber'?.402:.285,metal,12,.072);
          cyl(xx,1.386,z+(fitting==='scrubber'?.420:.301),.092,.061,copper,12,.077);
          beam([xx,1.383,z+.253],[fx,fy+.073,z+.310],.030,frame,8);
        }
        break;
      case 'hopper':
      case 'crusher':
        slopedCourse(.125,1.209,z,.336,.352,.443,.068,frame);
        bevel(.110,1.190,z+.412,.374,.387,.121,paint,.041);
        box(.167,1.250,z+.531,.257,.262,.008,'#435860');
        ore(.227,1.317,z+.516);
        if(fitting==='crusher')tube([.143,1.491,z+.36],[.473,1.491,z+.36],.052,.050,metal,10);
        break;
      case 'flues':
      case 'return pipes':
        for(const yy of [fy-.324,fy-.498]){
          cyl(1.549,yy,z+.145,.062,h+.164,copper,12,.047);
          cyl(1.549,yy,z+h+.263,.071,.067,frame,12,.059);
          cyl(1.549,yy,z+h+.331,.041,.008,'#455157',10);
        }
        break;
      case 'transfer':
      case 'conveyor':
      case 'drive':
        quarryConveyor([1.286,1.728,z+.112],[1.424,1.216,z+h*.514],.209,metal,copper);
        if(fitting==='drive')box(1.309,1.220,z+h*.502,.216,.174,.156,paint);
        break;
      case 'side bay':
      case 'annex':
        stone(.142,1.135,z,.324,.407,.271,metal,.181);
        ribbedRoof(.123,1.125,z+.339,.358,.451,fitting==='annex'?.176:.128,paint);
        break;
      case 'grilles':roofVent(.474,.533,roof,.335,.266,frame);break;
      case 'walkway':
        bevel(.392,.668,roof-.022,.695,.229,.105,frame,.026);
        rail([.412,.871,roof+.086],[1.041,.871,roof+.086],copper,.142);
        break;
    }
  }

  function ironMineHeadworks(x,z,canopy,fitting,paint,frame,metal,copper){
    const platform=canopy+(fitting==='gantry'?.220:lv>=21?.117:.022);
    const left=x-.362,right=x+.365,back=.307,front=.826;
    if(['headframe','grilles','gantry','platform'].includes(fitting)){
      const h=fitting==='gantry'?.225:.306,head=platform+h;
      for(const xx of [left,right]){
        const inward=xx<x?xx+.062:xx-.062;
        beam([xx,front,platform-.330],[inward,.668,head],.041,frame,4);
        beam([xx,back,platform-.321],[inward,.547,head],.037,frame,4);
        beam([xx,front,platform-.060],[inward,.547,head-.048],.023,metal,4);
      }
      bevel(left-.035,.472,head-.056,.797,.254,.106,paint,.028);
      const start=[x-.271,.630,head+.107],end=[x+.278,.630,head+.107];
      tube(start,end,.089,.089,copper,14);
      tube(add(end,[-.057,0,0]),add(end,[.030,0,0]),.105,.083,metal,14);
      beam([x+.198,.716,head+.1],[x+.198,.879,platform-.006],.016,copper,6);
      return;
    }

    const full=['annex','scrubber','walkway','return pipes','crusher','headhouse'].includes(fitting);
    const width=full?.804:.514,depth=fitting==='drive'?.533:.414;
    const start=x-width*.43,base=platform-.064,top=base+(lv>=22?.327:.244);
    const outer=start+width-.052,near=back+depth+.032;
    for(const yy of [back+.065,near]){
      bevel(outer-.088,yy-.075,z,.179,.155,.114,frame,.026);
      beam([outer,yy,z+.105],[outer,yy,base+.072],.056,frame,4);
      beam([start+.067,yy,base-.358],[start+.067,yy,base+.049],.041,frame,4);
    }
    beam([outer,back+.069,base-.332],[outer,near,base+.019],.031,metal,4);
    beam([outer,near,base-.345],[outer,back+.069,base+.012],.031,metal,4);
    slopedCourse(start-.032,back,base,width+.092,depth+.086,.098,.024,frame);
    bevel(start,back+.031,base+.089,width,depth,top-base-.056,paint,.055);
    const vent=facade('y',start,back+.031+depth);
    vent.slab(.089,base+.151,width-.178,.125,.038,frame);
    for(let i=0;i<(full?6:3);i++)vent.slab(.125+i*.094,base+.162,.036,.102,.051,metal);

    if(fitting==='headhouse'||fitting==='scrubber'){
      const vaultRadius=fitting==='headhouse'?.203:.156;
      const tank=[x+.116,.562,top+.117];
      tube([start+.053,tank[1],tank[2]],[start+width-.038,tank[1],tank[2]],vaultRadius,vaultRadius,paint,14);
      for(const xx of [start+.081,start+width-.085])
        tube([xx-.032,tank[1],tank[2]],[xx+.034,tank[1],tank[2]],vaultRadius+.024,vaultRadius+.024,frame,14);
      tube([start+width-.027,tank[1],tank[2]],[start+width+.024,tank[1],tank[2]],.094,.087,metal,12);
      bevel(start+.096,.651,top-.021,width-.196,.121,.108,copper,.025);
      cyl(x+.066,.474,top+.271,.064,.165,metal,10,.047);
      cyl(x+.066,.474,top+.429,.079,.037,frame,10,.062);
      if(fitting==='headhouse'){
        const feeder=[outer,.706,base+.065],turn=[outer+.164,.748,base-.047];
        tube(feeder,turn,.066,.064,copper,10);
        tube(turn,[outer+.164,.748,z+.38],.063,.064,copper,10);
        tube(add(turn,[0,0,-.312]),add(turn,[0,0,-.262]),.081,.081,metal,10);
      }
    }else{
      const split=fitting==='drive'||fitting==='crusher';
      ribbedRoof(start-.031,back+.007,top-.002,width+.057,depth+.052,full?.125:.082,paint);
      const units=split?[start+.128,start+width-.131]:[start+width*.63];
      for(const xx of units){
        const h=fitting==='blower'?.247:split?.199:.140;
        cyl(xx,.483,top+.041,.064,h,copper,10,.053);
        cyl(xx,.483,top+.038+h,.081,.037,frame,10,.069);
      }
    }
  }

  function quarryProgression(){
    const levels=[
      ['hand',  .386,.402,.171,.45,'cedar', 'tools'],
      ['yard',  .419,.436,.226,.53,'cedar', 'barrow'],
      ['winch', .462,.451,.257,.71,'cedar', 'ramp'],
      ['lift',  .470,.490,.286,.87,'plum',  'awning'],
      ['crane', .507,.475,.328,1.02,'plum', 'cart'],
      ['yard',  .516,.512,.341,.76,'plum',  'belt'],
      ['mast',  .502,.535,.383,1.08,'plum', 'compressor'],
      ['crane', .550,.486,.378,1.21,'umber','carriage'],
      ['mast',  .530,.523,.411,1.24,'umber','treads'],
      ['bridge',.532,.562,.433,1.31,'umber','rollers'],
      ['mast',  .566,.549,.462,1.38,'naval','feed rails'],
      ['crane', .555,.572,.472,1.36,'naval','crusher'],
      ['bridge',.577,.552,.481,1.49,'naval','walkway'],
      ['mast',  .553,.579,.498,1.54,'naval','silo'],
      ['crane', .584,.555,.516,1.52,'naval','counterweight'],
      ['bridge',.570,.591,.530,1.58,'marine','hopper'],
      ['mast',  .594,.580,.547,1.65,'marine','twin cylinders'],
      ['crane', .581,.605,.552,1.60,'marine','gravel chute'],
      ['bridge',.602,.567,.563,1.73,'marine','twin rails'],
      ['mast',  .601,.581,.585,1.72,'marine','pumps'],
      ['crane', .616,.594,.580,1.70,'slate','cutter guard'],
      ['bridge',.583,.618,.600,1.81,'slate','service deck'],
      ['mast',  .608,.625,.621,1.88,'slate','cased mast'],
      ['crane', .606,.603,.635,1.72,'slate','ram'],
      ['bridge',.623,.617,.648,1.90,'slate','drill tower']
    ];
    const [rig,rx,ry,depth,height,finish,fitting]=levels[lv-1];
    const [paint,frame,metal,trim]={
      cedar:['#b38a56','#966d45','#757765','#d4b87d'],
      plum:['#8b75a4','#795f58','#76817c','#cfa975'],
      umber:['#957ca5','#625e66','#88978d','#d8a35e'],
      naval:['#578b96','#4b646e','#a0afa8','#d8a259'],
      marine:['#5f8f89','#467074','#a5b1a7','#dda659'],
      slate:['#536b87','#3e5770','#a3b2b0','#efb85e']
    }[finish];
    const cx=1.151+((lv-1)%3-1)*.028,cy=.896+(lv%2)*.042;
    quarryCut(cx,cy,rx,ry,depth);
    const footing=lv<=4?'#b79261':lv<=9?'#9f9c84':'#9b9580';
    slopedCourse(.144,.735,.02,lv<=4?.53:.611,.705,.202,.055,footing);
    if(lv===1)quarryMasonry(1.49,1.52,.048,2,'#c6c2a9');
    else quarryMasonry(.98,1.558,.048,lv<5?3:lv<16?4:5,'#c6c2a9');
    if(lv===1)rock(1.39,1.25,.075,.205,'#bdb19a');
    quarryMachinery(rig,fitting,cx,cy,.222,height,paint,frame,metal,trim);
  }

  function quarryCut(cx,cy,rx,ry,depth){
    // The lower near edge opens onto the loading apron. Terraces step down
    // toward the floor, with no surface spanning the opening.
    const plan=[[-.76,-.69,.79],[-.36,-.973,1.00],[.163,-.988,.998],
      [.625,-.754,.93],[.972,-.494,.78],[.984,.092,.60],[.807,.549,.39],
      [.427,.871,.16],[-.063,1.022,.07],[-.546,.844,.15],[-.882,.470,.31],[-1.01,-.111,.47]];
    const grounds=plan.map(([x,y],i)=>[.989+x*(.853+.029*rnd(i,lv)),
      1.008+y*(.825+.032*rnd(i+2,lv)),.004+.021*rnd(i,1)]);
    const floorZ=.025;
    const ledge=(scale,height)=>plan.map(([x,y,rim],i)=>{
      const edge=scale*(.966+.065*rnd(i+4,lv));
      const z=.057+(depth*rim+.037*rnd(i,lv))*height;
      return [cx+x*rx*edge,cy+y*ry*edge,z];
    });
    const brow=ledge(1.074,1.0),first=ledge(.925,.62),bench=ledge(lv<10?.79:.756,.583),
      second=ledge(.644,.274),foot=ledge(.543,0).map(([x,y])=>[x,y,floorZ]);
    for(let i=0;i<plan.length;i++){
      const j=(i+1)%plan.length,shade=.88+rnd(i,7)*.22;
      const edge=grounds[i],next=grounds[j];
      face([edge,next,brow[j],brow[i]],tint('#c6a779',shade));
      const wall=tint('#a48764',shade*.91);
      if(i<6||i>9){
        const a=add(mul(brow[i],.47),mul(first[i],.53));
        const b=add(mul(brow[j],.46),mul(first[j],.54));
        const c=add(mul(brow[j],.27),mul(first[j],.73));
        const d=add(mul(brow[i],.23),mul(first[i],.77));
        face([brow[i],brow[j],b,a],wall);
        face([a,b,c,d],tint(i%3===1?'#c1a887':'#b79976',shade));
        face([d,c,first[j],first[i]],wall);
      }else face([brow[i],brow[j],first[j],first[i]],wall);
      face([first[i],first[j],bench[j],bench[i]],tint(lv<10?'#ddb883':'#d3bc99',shade));
      face([bench[i],bench[j],second[j],second[i]],tint('#8c765d',shade*.95));
      face([second[i],second[j],foot[j],foot[i]],tint('#a18a6d',shade));
      face([foot[i],foot[j],[cx,cy,floorZ]],tint('#766754',shade));
    }
    for(const i of [0,1,2,3,5,6,10,11]){
      const p=add(mul(brow[i],.34),mul(grounds[i],.66));
      const size=.077+rnd(i,lv)*.078+(lv<=4&&(i===2||i===3)?.052:0);
      rock(p[0],p[1],p[2]-.021,size,i%3?'#c4ae8c':'#ad9e86');
    }
    for(const [dx,dy,r] of [[-.10,.008,.085],[.072,-.104,.092],[.18,.048,.051],[-.050,.183,.054]])
      rock(cx+dx,cy+dy,floorZ,r,'#a09580');
    const rampIn=add(mul(first[8],.56),mul(first[9],.44)),rampOut=add(mul(grounds[8],.57),mul(grounds[9],.43));
    const rampSpan=sub(rampOut,rampIn),across=mul(norm(cross(rampSpan,[0,0,1])),lv<=5?.080:.108);
    const stair=(t,side,z)=>add(add(add(rampIn,mul(rampSpan,t)),mul(across,side)),[0,0,z]);
    for(let i=0;i<4;i++){
      const a=i/4,b=(i+1)/4,offset=.022+(1-a)*.018;
      face([stair(a,-1,offset),stair(a,1,offset),stair(b,1,offset*.69),stair(b,-1,offset*.69)],
        tint(lv<=4?'#b48c61':'#c0ab90',.93+i*.035));
      if(lv<=4)beam(stair(b,-1,offset*.61),stair(b,1,offset*.61),.014,'#a07a53',6);
    }
  }

  function quarryMasonry(x,y,z,count,stoneColor){
    for(let i=0;i<count;i++){
      const px=x+i%3*.187,py=y+Math.floor(i/3)*.175,h=.094+(i%3)*.037;
      bevel(px,py,z,.159,.144,h,tint(stoneColor,.91+rnd(i,lv)*.18),.025);
      if(i===1||i===3)bevel(px+.013,py+.012,z+h,.136,.123,.075,tint(stoneColor,.97),.019);
    }
  }

  function quarryMachinery(rig,fitting,cx,cy,z,top,paint,frame,metal,trim){
    const u=.441,v=1.105,shaft=[cx,cy,.075],engine=[cx-.035,cy,top-.295];
    const heel=[u,v,z+.28],head=[cx-.05,cy+.02,top-.073];
    if(rig==='hand'||rig==='yard'){
      for(const x of [.250,.586])for(const y of [1.057,1.251])
        bevel(x,y,z-.012,.067,.075,.164,frame,.015);
      plank(.228,1.035,z+.145,.432,.299,.047,'#be945f','y');
      box(.257,1.254,z+.101,.368,.046,.039,frame);
      const pick=[.28,1.295,.421],neck=[.520,1.102,.432];
      beam(pick,neck,.017,'#9b6d46',6);
      tube([.413,1.052,.427],neck,.011,.030,metal,7);
      tube(neck,[.651,1.154,.429],.036,.006,metal,7);
      bevel(.281,1.071,z+.194,.119,.093,.059,'#b9b7a1',.015);
      if(fitting==='barrow')quarryCart(.296,1.544,.087,paint,frame,metal,true);
      if(fitting==='belt'){
        for(const x of [.29,.67])beam([x,1.01,z+.041],[x,1.01,top],.036,frame);
        ribbedRoof(.247,.937,top,.472,.282,.141,paint);
        quarryConveyor([.505,1.73,.21],[.729,1.21,.53],.226,metal,trim);
      }
    }else if(rig==='winch'||rig==='lift'){
      plank(.224,.835,z,.42,.456,.058,'#bf985d','x');
      const hook=[.947,cy+.099,.311],axle=[.486,cy+.117,top-.123];
      for(const yy of [v-.21,v+.10]){
        beam([.270,yy,z],[.422,yy,top-.032],.041,frame,4);
        beam([.646,yy,z],[.422,yy,top-.032],.041,frame,4);
      }
      tube([.422,v-.249,top],[.422,v+.137,top],.061,.061,frame,6);
      beam([.40,v-.13,top-.024],[hook[0],hook[1],top-.019],.050,frame,4);
      tube(axle,add(axle,[0,.19,0]),.099,.099,metal,12);
      wheel(axle[0],axle[1]+.164,axle[2],.118,'y');
      beam([hook[0],hook[1],top-.015],hook,.014,'#655d52',7);
      if(rig==='lift'){
        const [x,y,h]=hook;
        bevel(x-.102,y-.079,h-.107,.204,.158,.116,'#bdb5a1',.021);
        for(const dx of [-.081,.081])beam([x+dx,y,h-.083],[x,y,h+.070],.013,frame,6);
        ribbedRoof(.239,.927,top+.093,.405,.320,.129,paint);
      }else{
        plank(.639,1.191,.19,.329,.290,.040,'#a98355','x');
        quarryCart(.227,1.536,.081,paint,frame,metal,false);
      }
    }else{
      quarryRigBase(u,v,z,paint,frame,metal,trim,rig==='crane'||fitting==='treads');
      if(rig==='crane'){
        const bend=[.663,v-.117,top-(lv===24?.208:.298)];
        for(const delta of [-.091,.091]){
          const p=[0,delta,0];
          beam(add(heel,p),add(bend,p),lv>=15?.061:.047,paint,4);
          beam(add(bend,p),add(head,p),lv>=15?.056:.044,paint,4);
        }
        tube(add(bend,[0,-.137,0]),add(bend,[0,.142,0]),.073,.069,trim,12);
        tube(add(heel,[.078,.058,-.080]),add(bend,[.047,.033,-.045]),.049,.033,metal,10);
        if(lv>=8)quarryDrill(shaft,[cx-.05,cy,top-.219],paint,metal,trim);
        else{
          beam(head,[cx-.05,cy,.304],.014,frame,8);
          bevel(cx-.146,cy-.08,.231,.216,.177,.126,'#c3bfad',.023);
        }
        if(lv>=15){
          beam(add(bend,[-.073,.067,.038]),add(head,[-.047,.068,.109]),.028,trim,6);
          for(const [p,r] of [[heel,.073],[head,.061]])
            tube(add(p,[0,.097,0]),add(p,[0,.142,0]),r,r*.85,metal,10);
        }
      }else if(rig==='mast'){
        const base=[cx-.34,cy+.098,.318],peak=[cx-.173,cy-.035,top];
        slopedCourse(base[0]-.110,base[1]-.124,.194,.220,.248,.165,.031,frame);
        for(const offset of [-.085,.085]){
          beam(add(base,[0,offset,0]),add(peak,[0,offset,0]),lv>=20?.068:.047,paint,4);
          tube([u+.061,v+offset,.455],add(peak,[-.103,offset,-.237]),.038,.030,metal,9);
        }
        tube(add(peak,[0,-.129,-.047]),add(peak,[0,.126,-.047]),.060,.060,trim,10);
        tube(add(peak,[.019,0,-.087]),add(engine,[0,0,.087]),.030,.026,frame,8);
        quarryDrill(shaft,engine,paint,metal,trim);
        if(fitting==='cased mast'){
          slopedCourse(peak[0]-.158,peak[1]-.153,top-.406,.306,.322,.413,.051,paint);
          const plate=facade('x',peak[0]+.131,peak[1]-.084);
          for(let i=0;i<3;i++)plate.slab(.013,top-.348+i*.061,.165,.043,.030,metal);
          lamp(peak[0]-.053,peak[1]+.140,top-.253,.055);
        }
      }else{
        const far=.822,end=1.592;
        for(const [x,y,spread] of [[.530,1.039,-.08],[1.637,.621,.082]]){
          slopedCourse(x-.143,y-.133,.144,.286,.266,.213,.038,frame);
          beam([x+spread,y,.329],[x,y,top-.100],lv>=19?.078:.057,paint,4);
          beam([x+spread,y+.142,.333],[x,y,top-.322],.037,metal,6);
          beam([x,y-.113,top-.078],[x,y+.122,top-.078],.069,frame,4);
        }
        for(const yy of [far-.098,far+.097])beam([.479,yy+.124,top],[end+.068,yy-.142,top],.062,paint,4);
        if(lv>=19){
          const crossbeam=t=>[.488+t*1.144,far+.223-.264*t,top];
          const braces=lv===25?4:3;
          const deck=t=>add(crossbeam(t),[0,.012,-.144]);
          beam(deck(.018),deck(.991),.054,frame,4);
          for(let i=0;i<braces;i++){
            const a=i/braces,b=(i+1)/braces;
            beam(deck(a),add(crossbeam(b),[0,.016,.023]),.028,lv>=22?trim:metal,6);
          }
          for(const [x,y] of [[.521,1.038],[1.643,.644]]){
            bevel(x-.106,y-.102,top-.319,.209,.199,.258,frame,.036);
            bevel(x-.105,y-.104,top-.065,.212,.213,.069,metal,.024);
          }
        }
        bevel(cx-.199,far-.155,top-.208,.393,.303,.223,frame,.043);
        beam([cx,far,top-.199],[cx-.035,cy,top-.224],.039,metal,8);
        quarryDrill(shaft,[cx-.019,cy,top-.299],paint,metal,trim);
        if(lv>=16)rail([.58,far+.18,top+.056],[1.54,far-.03,top+.056],trim,.143);
      }
    }

    switch(fitting){
      case 'cart':quarryCart(.246,1.556,.084,trim,frame,metal,false);break;
      case 'compressor':roofVent(.237,1.484,.139,.402,.263,paint);break;
      case 'carriage':
      case 'rollers':
      case 'feed rails':
        quarryLoadingBelt([.487,1.804,.18],[.798,1.216,.468],.266,frame,metal,trim);
        break;
      case 'twin cylinders':
      case 'pumps':{
        const h=fitting==='pumps'?.336:.238;
        for(const x of [.287,.489]){
          cyl(x,1.553,.137,.076,h,metal,12,.065);
          cyl(x,1.553,.131+h,.089,.067,trim,12,.074);
          beam([x,1.55,.332],[x+.076,1.213,.399],.025,frame,7);
        }
        break;
      }
      case 'crusher':
      case 'hopper':
        slopedCourse(.197,1.414,.142,.49,.375,.402,.092,frame);
        bevel(.185,1.400,.519,.515,.398,.168,paint,.041);
        box(.251,1.481,.685,.382,.217,.008,'#4d5655');
        for(const x of [.280,.439])rock(x,1.600,.642,.088,metal);
        break;
      case 'walkway':
      case 'service deck':
      case 'drill tower':{
        const wide=fitting==='drill tower';
        bevel(.365,.843,top-.151,fitting==='walkway'?.426:.638,wide?.325:.235,.105,frame,.024);
        if(wide){
          roofVent(.339,.752,top+.035,.512,.353,paint);
          tube([.529,1.104,top+.113],[.811,1.100,top+.113],.062,.063,trim,10);
          for(const x of [.412,.886])lamp(x,1.145,top-.052,.047);
        }
        else rail([.396,1.057,top-.046],[.746,1.057,top-.046],trim,.194);
        break;
      }
      case 'twin rails':
        for(const y of [.718,.829])beam([.524,y+.139,top+.049],[1.553,y-.075,top+.049],.031,metal,6);
        break;
      case 'silo':
      case 'counterweight':
        cyl(.310,1.464,.142,.147,.416,paint,12,.132);
        cyl(.310,1.464,.538,.155,.112,metal,12,.061);
        break;
      case 'gravel chute':
      case 'cutter guard':
      case 'ram':
        quarryLoadingBelt([.537,1.793,.20],[cx-.212,1.22,lv>=24?.647:.506],.330,frame,metal,trim);
        if(fitting==='cutter guard'){
          ring(cx-.035,cy,.578,.175,.134,.118,paint,14);
          for(const yy of [cy-.152,cy+.152])beam([cx-.120,yy,.624],[cx-.293,yy,.894],.028,trim,7);
        }
        if(fitting==='ram'){
          const pin=[.464,1.07,.421],rod=[.813,.968,top-.368];
          tube(pin,add(pin,mul(sub(rod,pin),.64)),.088,.076,paint,12);
          tube(add(pin,mul(sub(rod,pin),.64)),rod,.047,.040,metal,10);
        }
        break;
    }
  }

  function quarryRigBase(x,y,z,paint,frame,metal,trim,tracks){
    if(tracks){
      for(const dx of [-.177,.174]){
        bevel(x+dx-.104,y-.265,z-.038,.206,.513,.141,frame,.048);
        for(let i=0;i<6;i++)box(x+dx-.090,y-.236+i*.082,z+.100,.178,.041,.025,metal);
        for(const dy of [-.157,.142]){
          const hub=[x+dx+.094,y+dy,z+.029];
          tube(hub,add(hub,[.046,0,0]),.055,.050,metal,10);
          tube(add(hub,[.044,0,0]),add(hub,[.061,0,0]),.027,.024,trim,9);
        }
      }
    }else bevel(x-.284,y-.237,z-.014,.568,.485,.125,frame,.046);
    const deck=z+.109;
    slopedCourse(x-.252,y-.204,deck,.506,.447,.197,.057,paint);
    bevel(x-.167,y-.173,deck+.134,.334,.320,.157,paint,.033);
    glassBand('y',x-.134,y+.153,deck+.185,.248,.080,2);
    glassBand('x',x+.169,y-.134,deck+.184,.245,.081,2);
    blockStripes(x-.191,y+.254,deck-.005,.381,.066,trim);
    if(lv>=9)for(const x1 of [x-.195,x+.167])lamp(x1,y+.217,deck+.186,.042);
  }

  function quarryDrill(tip,motor,paint,metal,trim){
    const span=sub(motor,tip),axis=norm(span),u=norm(cross(axis,[0,1,0])),v=cross(axis,u);
    const on=t=>add(tip,mul(span,t));
    const shaftRadius=lv>=16?.052:.038,bitRadius=lv>=16?.113:.084;
    tube(on(.07),on(.99),shaftRadius,shaftRadius,metal,12);
    tube(tip,on(.125),.027,bitRadius*.70,'#687576',11);
    const coils=lv>=17?24:18;
    const edge=(i,r,layer)=>{
      const angle=PI*i/4;
      return add(on(.135+i/coils*.562+layer),add(mul(u,Math.cos(angle)*r),mul(v,Math.sin(angle)*r)));
    };
    for(let i=0;i<coils;i++){
      const a=edge(i,bitRadius,0),b=edge(i+1,bitRadius,0);
      face([edge(i,shaftRadius,-.004),a,b,edge(i+1,shaftRadius,-.004)],tint(metal,.78+i%8*.062));
      face([a,b,edge(i+1,bitRadius,.018),edge(i,bitRadius,.018)],tint(trim,1.03));
    }
    const cap=add(motor,mul(axis,.172)),r=lv>=19?.139:.108;
    tube(on(.744),motor,r*.71,r,tint(metal,.69),12);
    tube(motor,cap,r,r*.91,paint,12);
    tube(add(cap,mul(axis,-.023)),add(cap,mul(axis,.031)),r*1.03,r*.91,trim,12);
    if(lv>=13)for(const t of [0,PI*.69,PI*1.36]){
      const radial=add(mul(u,Math.cos(t)*r*.69),mul(v,Math.sin(t)*r*.69));
      const p=add(cap,add(radial,mul(axis,.028)));
      tube(p,add(p,mul(axis,.024)),.020,.019,metal,8);
    }
  }

  function quarryLoadingBelt(from,to,width,frame,metal,trim){
    const span=sub(to,from),across=mul(norm(cross(span,[0,0,1])),width*.5);
    const at=(t,side,lift=0)=>add(add(add(from,mul(span,t)),mul(across,side)),[0,0,lift]);
    const belt='#424c4b';
    face([at(0,-1),at(0,1),at(1,1),at(1,-1)],belt);
    face([at(1,-1,-.073),at(1,1,-.073),at(0,1,-.073),at(0,-1,-.073)],'#343e40');
    for(const end of [0,1]){
      tube(at(end,-1.035,-.034),at(end,1.035,-.034),.045,.045,belt,12);
      tube(at(end,-1.22,-.034),at(end,1.22,-.034),.016,.016,metal,8);
    }
    for(const side of [-1,1]){
      face([at(0,side,-.084),at(1,side,-.084),at(1,side,.04),at(0,side,.04)],frame);
      beam(at(.024,side,.031),at(.976,side,.031),.015,metal);
      for(const t of [.09,.49,.89]){
        const p=at(t,side,-.030);
        tube(p,add(p,mul(across,side*.16)),.019,.019,trim,7);
      }
      for(const t of [.13,.78]){
        const head=at(t,side,-.072),foot=at(t,side*1.28);
        bevel(foot[0]-.049,foot[1]-.045,.031,.098,.090,.063,frame,.015);
        beam(head,[foot[0],foot[1],.08],.026,frame);
      }
    }
    for(let i=1;i<9;i++)beam(at(i/9,-.88,.008),at(i/9,.88,.008),.011,'#687371',5);
    for(const [t,side,r] of [[.29,.15,.043],[.65,-.29,.053],[.73,.35,.036]])
      rock(...at(t,side,.01),r,'#c2b79d');
  }

  function quarryConveyor(from,to,width,metal,trim){
    const v=sub(to,from),right=mul(norm(cross(v,[0,0,1])),width*.5);
    const at=(t,side,lift=0)=>add(add(add(from,mul(v,t)),mul(right,side)),[0,0,lift]);
    face([at(0,-1),at(0,1),at(1,1),at(1,-1)],'#4e5b59');
    for(const side of [-1,1])beam(at(0,side,.031),at(1,side,.031),.030,trim,6);
    for(let i=0;i<=6;i++)tube(at(i/6,-.85,.006),at(i/6,.85,.006),.027,.027,metal,8);
    const support=at(.81,0);
    beam(add(support,[0,0,.006]),[support[0],support[1],.168],.035,metal,6);
    rock(...at(.63,.101,.013),.076,'#c5b89c');
  }

  function quarryCart(x,y,z,paint,frame,metal,barrow){
    const length=barrow?.209:.303;
    slopedCourse(x,y,z+.069,.304,length,.146,.035,paint);
    box(x+.047,y+.037,z+.213,.215,length-.063,.009,frame);
    rock(x+.105,y+.084,z+.183,.098,'#bdb49b');
    rock(x+.210,y+.115,z+.193,.072,'#cabda2');
    if(barrow){
      tube([x+.123,y-.045,z+.058],[x+.184,y-.045,z+.058],.055,.055,metal,10);
      for(const u of [.058,.239])beam([x+u,y+.111,z+.142],[x+u,y+length+.129,z+.117],.021,frame,4);
    }else for(const yy of [y+.068,y+length-.063]){
      tube([x-.016,yy,z+.040],[x+.323,yy,z+.040],.054,.054,frame,10);
      tube([x+.323,yy,z+.040],[x+.345,yy,z+.040],.035,.034,metal,9);
    }
  }
  function barracksProgression(){
    // The 2×2 plot leaves a clear front entrance and a narrow equipment bay.
    // Each level has a separate shell, accent colour and piece of training equipment.
    const levels=[
      ['peak',   1.02,1.08,.31,.57,'canvas', 'bench'],
      ['lean',   1.11,1.02,.57,.31,'canvas', 'rack'],
      ['loft',   1.12,1.11,.52,.40,'timber', 'porch'],
      ['peak',   1.19,1.15,.63,.41,'timber', 'chimney'],
      ['gambrel',1.25,1.12,.61,.44,'timber', 'cupola'],
      ['lean',   1.17,1.26,.85,.29,'painted','awning'],
      ['loft',   1.30,1.13,.69,.49,'painted','clerestory'],
      ['gambrel',1.26,1.25,.78,.40,'painted','extension'],
      ['vault',  1.32,1.27,.57,.61,'painted','toolpit'],
      ['vault',  1.28,1.31,.68,.60,'steel',  'blower'],
      ['vault',  1.38,1.23,.71,.50,'steel',  'skylight'],
      ['loft',   1.38,1.28,.79,.55,'steel',  'tower'],
      ['vault',  1.33,1.30,.76,.56,'metal',  'sidebay'],
      ['gambrel',1.39,1.22,.81,.60,'metal',  'monitor'],
      ['vault',  1.39,1.32,.78,.64,'metal',  'landing'],
      ['arch',   1.43,1.21,.80,.67,'metal',  'crane'],
      ['arch',   1.38,1.25,.83,.65,'slate',  'generator'],
      ['vault',  1.37,1.30,.84,.65,'slate',  'raisedbay'],
      ['gambrel',1.45,1.20,.90,.59,'slate',  'scaffold'],
      ['arch',   1.39,1.33,.86,.68,'slate',  'bridge'],
      ['vault',  1.41,1.25,.88,.73,'armour', 'intakes'],
      ['loft',   1.44,1.28,.93,.72,'armour', 'overlook'],
      ['arch',   1.36,1.33,.91,.69,'armour', 'loading'],
      ['gambrel',1.43,1.28,.99,.63,'armour', 'duct'],
      ['arch',   1.42,1.30,.99,.74,'armour', 'command']
    ];
    const [profile,w,d,eave,rise,material,fitting]=levels[lv-1];
    const palettes={
      canvas:['#477d84','#5d8b89','#c3a478','#886344'],
      timber:['#7d845a','#bbc297','#ac865b','#a57a52'],
      painted:['#337f9b','#94b7a9','#bebea1','#a48b68'],
      steel:['#2d7394','#8ca8ab','#aeb5ac','#a9b3a9'],
      metal:['#2a749d','#acc5c7','#a6babe','#9aacae'],
      slate:['#456d8b','#a6b6be','#9faab3','#8b9ca6'],
      armour:['#246887','#9bb9c3','#a9bdc3','#a3afb3']
    };
    const [paint,rim,wall,frame]=palettes[material];
    const x=.214,y=.162,front=y+d,right=x+w,crest=eave+rise;
    const timber=lv<=8,fabric=lv<=2;
    if(!fabric){
      bevel(x,y,.114,w,d,eave-.112,wall,.035);
      bevel(x-.025,y-.018,.120,w+.050,d+.047,.145,lv<=8?'#786c57':'#65787d',.025);
      const side=facade('x',right,.237);
      for(let i=0;i<(timber?4:3);i++){
        const yy=.032+i*(d-.11)/(timber?4:3);
        side.slab(yy,.264,.032,eave-.278,.024,frame);
      }
      if(timber){
        for(let n=0;n<4;n++){
          const z=.267+n*(eave-.256)*.23;
          side.slab(.031,z,d-.122,.011,.015,'#80694e');
        }
      }
      const sill=eave-.253;
      glassBand('x',right+.008,.383,sill,.407,.143,2);
    }else{
      for(const xx of [x+.047,right-.047])for(const yy of [y+.043,front-.042]){
        beam([xx,yy,.12],[xx,yy,eave+.021],.028,'#a48051',6);
        bevel(xx-.037,yy-.037,.119,.074,.074,.037,'#6f7057',.012);
      }
      box(x+.016,y+.038,.121,w-.032,.055,eave-.120,'#4b6360');
      box(right-.06,y+.040,.124,.038,d-.081,eave-.123,'#63847e');
      plank(x+.028,y+.050,.123,w-.059,d-.085,.036,'#ae8859','y');
    }
    barracksRoof(x,y,w,d,eave,rise,profile,paint,rim,wall,fabric);
    const openingWidth=(lv<5?.46:lv<13?.54:.63),door=x+w*.46-openingWidth*.5;
    barracksEntry(door,front+.024,openingWidth,Math.max(.402,eave-.185),paint,frame,timber,fabric);
    if(lv<=2){
      flag(.255,front+.229,.120,'#b8744a',.68);
      fieldSandbag(.466,1.690,.121,.32,'#c6ad7b');
    }
    if(lv>=5){
      for(const xx of [x+.088,x+w-.101]){
        lamp(xx,front+.038,eave-.066,.041);
        if(lv>=13){
          const height=lv>=21?.372:.249;
          slopedCourse(xx-.078,front-.002,.120,.156,.267,height,.046,frame);
          for(const u of [-.037,.037])beam([xx+u,front+.228,.186],[xx+u*.71,front+.148,.138+height],.015,'#6e8790',6);
        }
      }
    }
    if(lv<=15){
      crate(1.635,1.659,.120,.216);
      if(lv>=7)crate(1.685,1.680,.335,.142);
    }
    if(lv>=9)barracksGable(x,front,w,eave,rise,paint,rim);
    barracksEquipment(fitting,{right,front,eave,crest,paint,rim});
  }

  function barracksGable(x,y,w,eave,rise,paint,rim){
    const width=w*(lv<13?.34:.51),center=x+w*.46,left=center-width*.5;
    const z=eave+rise*.19,height=rise*.40;
    const frame=facade('y',left,y+.012);
    bevel(left-.037,y+.011,z-.018,width+.074,.066,height+.045,rim,.026);
    frame.quad(.013,z+.016,width-.026,height-.020,'#405b65',.069);
    for(let i=0;i<4;i++){
      frame.slab(.043,z+.031+i*(height-.045)*.24,width-.086,.018,.071,tint(paint,1.16));
    }
    if(lv>=13){
      for(const xx of [center-w*.378,center+w*.378]){
        const foot=[xx,y+.019,eave-.164],cap=[xx+(center-xx)*.33,y+.032,eave+rise*.31];
        beam(foot,cap,.027,tint(rim,.75),6);
        ellipsoid(foot[0],foot[1]+.024,foot[2]+.030,.015,.013,.015,tint(rim,1.22),8,4);
      }
    }
  }

  function barracksRoof(x,y,w,d,eave,rise,profile,paint,rim,wall,fabric){
    const profiles={
      peak:[[0,0],[.50,1],[1,0]],
      lean:[[0,.12],[.69,1],[1,.69]],
      loft:[[0,0],[.33,1],[.68,.98],[1,.12]],
      gambrel:[[0,0],[.11,.47],[.30,.86],[.46,1],[.62,.97],[.85,.61],[1,0]]
    };
    const arc=Array.from({length:17},(_,i)=>{
      const a=i*PI/16;
      return [(1-Math.cos(a))*.5,Math.sin(a)**(profile==='arch'?.68:1)];
    });
    const section=profiles[profile]||arc;
    const p=([u,v],yy,offset=0)=>[x-.044+u*(w+.088),yy,eave+v*rise+offset];
    const near=y-.041,far=y+d+.049;
    const ribOffsets=fabric?[.07,.54,.95]:lv<9?[.023,.37,.69,.98]:[.027,.33,.67,.976];
    for(let i=0;i<section.length-1;i++){
      const a=section[i],b=section[i+1];
      const width=(b[0]-a[0])*(w+.088),slope=(b[1]-a[1])*rise;
      const facing=slope/Math.hypot(width,slope);
      const light=1.07-facing*.20;
      if(!fabric||profile==='lean'){
        face([[p(a,y)[0],y,eave-.008],[p(b,y)[0],y,eave-.008],p(b,y),p(a,y)],tint(wall,.71));
        const fill=fabric?'#5b7c75':tint(wall,1.02);
        face([[p(a,y+d)[0],y+d,eave-.008],[p(b,y+d)[0],y+d,eave-.008],p(b,y+d),p(a,y+d)],fill);
      }
      const panels=lv<9?7:4;
      for(let j=0;j<panels;j++){
        const back=near+(far-near)*j/panels,front=near+(far-near)*(j+1)/panels;
        const shade=light*(.94+rnd(j,profile==='vault'?2:7)*.11);
        face([p(a,back),p(b,back),p(b,front-.006),p(a,front-.006)],tint(paint,shade));
        face([p(a,front-.006),p(b,front-.006),p(b,front),p(a,front)],tint(paint,shade*.74));
      }
      for(const t of ribOffsets){
        const yy=near+(far-near)*t,half=fabric?.009:lv<9?.015:.033;
        const rimColor=t<.1||t>.9?rim:tint(paint,lv<9?1.20:1.28);
        face([p(a,yy-half),p(b,yy-half),p(b,yy-half,.026),p(a,yy-half,.026)],tint(rimColor,light*.70));
        face([p(a,yy-half,.026),p(b,yy-half,.026),p(b,yy+half,.026),p(a,yy+half,.026)],tint(rimColor,light*1.14));
        face([p(a,yy+half,.026),p(b,yy+half,.026),p(b,yy+half),p(a,yy+half)],tint(rimColor,light*.90));
        if(!fabric&&(section.length<7||i%3===0)){
          const center=[(a[0]+b[0])*.5,(a[1]+b[1])*.5];
          const rivet=p(center,yy,.034);
          ellipsoid(...rivet,.014,.014,.012,tint(rim,1.12),7,4);
        }
      }
    }
    for(const end of [section[0],section.at(-1)])
      beam(p(end,near,-.014),p(end,far,-.014),fabric?.024:.033,tint(paint,.73),7);
  }

  function barracksEntry(x,y,w,h,paint,frame,timber,fabric){
    const gate=facade('y',x,y);
    const entrance=timber?'#463e35':'#263a43';
    const level=.139;
    gate.slab(-.025,level,w+.05,h,.022,entrance);
    if(!fabric){
      const count=timber?4:6;
      for(let i=0;i<count;i++){
        if(timber)gate.slab(.019+i*(w-.034)/count,level+.018,(w-.039)/count-.007,h-.031,.029,tint(frame,.72+rnd(i,4)*.32));
        else gate.slab(.018,level+.023+i*(h-.028)/count,w-.036,(h-.031)/count-.013,.036,tint('#86999e',.77+i*.045));
      }
    }
    for(const u of [-.087,w+.017]){
      bevel(x+u,y-.025,level,.072,.097,h+.043,frame,.021);
      if(lv>=12)for(const z of [level+.049,level+h-.042])
        ellipsoid(...gate.p(u+.038,z,.075),.015,.011,.015,'#bdccc6',7,4);
    }
    bevel(x-.113,y-.019,level+h,w+.226,.116,lv<9?.073:.104,paint,.023);
    for(const u of [.11,w-.11])gate.slab(u-.026,level+h+.023,.052,.023,.103,'#bfc0a3');
    if(timber){
      for(let i=0;i<2;i++)bevel(x-.041,y+.043+i*.087,.118,w+.082,.103,.084-i*.041,'#b99662',.015);
    }else{
      const a=[x-.071,y+.036,.236],b=[x+w+.071,y+.036,.236];
      const c=[x+w+.102,y+.271,.123],d=[x-.102,y+.271,.123];
      face([a,b,c,d],'#a5aca4');
      for(const [u,v] of [[a,d],[b,c]])beam(u,v,.026,'#61777e',6);
      for(let i=0;i<2;i++){
        const yy=y+.120+i*.059,z=.199-i*.028;
        beam([x+.039,yy,z],[x+w-.039,yy,z],.010,'#657b81',5);
      }
      if(lv>=13){
        const q=(u,v)=>[x+w*u,y+.042+.064*v,.236-.031*v];
        face([q(0,0),q(1,0),q(1,1),q(0,1)],'#374b53');
        for(let i=0;i<5;i++){
          const u=i*.18+.015;
          face([q(u,0),q(u+.082,0),q(u+.163,1),q(u+.081,1)],'#e3b66b',.003);
        }
      }
    }
  }

  function barracksEquipment(kind,{right,front,eave,crest,paint,rim}){
    const steel='#6f8790',charcoal='#405760',timber='#a47a4e',amber='#d0a164';
    const sideVent=(yy,top)=>{
      const wallTop=top+.061;
      bevel(1.43,yy,.121,.36,.43,top-.116,steel,.059);
      slopedCourse(1.403,yy-.022,top-.020,.414,.472,.118,.045,paint);
      const side=facade('x',1.791,yy);
      for(let j=0;j<3;j++)side.slab(.072,wallTop-.113-j*.058,.282,.026,.025,charcoal);
      for(const a of [.093,.303])cyl(1.608,yy+a,top+.089,.041,.160,steel,8,.033);
    };
    const shed=(yy,length,top)=>{
      bevel(1.35,yy,.124,.489,length,top-.124,'#809193',.048);
      rollingDoor(1.446,yy+length+.015,.192,.277,top-.233,'#78929b');
      ribbedRoof(1.372,yy-.005,top,.437,length,.180,paint);
      for(const k of [.15,.36])lamp(1.35+k,yy+length+.015,top-.080,.029);
      const service=facade('x',1.837,yy);
      service.slab(.114,top-.373,length-.228,.224,.029,'#536f7c');
      for(let k=0;k<4;k++)
        service.slab(.148+k*(length-.282)/4,top-.324,(length-.282)*.16,.12,.044,rim);
      beam([1.854,yy+.061,.209],[1.854,yy+length-.061,.209],.024,steel,7);
    };
    const rooftopBox=(xx,yy,top,width,depth,metal)=>{
      const collar=roundedRing(xx-.031,yy-.027,top,width+.062,depth+.054,.082);
      const lid=roundedRing(xx,yy,top+.167,width,depth,.068);
      shellCourse(collar,lid,metal);
      face(lid,tint(metal,1.16));
      for(let i=0;i<4;i++){
        bevel(xx+.058+i*(width-.10)/4,yy+.050,top+.169,(width-.117)/5,depth-.100,.012,charcoal,.004);
      }
    };
    switch(kind){
      case 'bench':
        for(const yy of [.66,1.074])bevel(1.486,yy,.123,.303,.059,.236,timber,.013);
        plank(1.461,.616,.326,.362,.565,.061,'#b99058');
        toolbox(1.534,.789,.387,'#557a82');
        tube([1.631,.650,.426],[1.754,.650,.426],.023,.023,steel,6);
        break;
      case 'rack':
        truss(1.493,.494,.122,.281,.671,.381,timber);
        bevel(1.446,.457,.470,.361,.754,.057,'#839677',.018);
        crate(1.516,.695,.134,.190);
        break;
      case 'porch':
        truss(.282,front+.156,.121,.854,.065,.542,timber);
        ribbedRoof(.245,front-.062,.653,.935,.275,.111,paint);
        break;
      case 'chimney':
        chimney(.390,.39,eave+.172,.189,.44);
        toolbox(1.572,.892,.122);
        break;
      case 'cupola':
        bevel(.569,.385,crest-.154,.537,.416,.347,'#bdac82',.044);
        glassBand('y',.641,.815,crest+.039,.384,.117,2);
        slopedCourse(.520,.339,crest+.181,.637,.508,.127,.087,paint);
        break;
      case 'awning':
        truss(1.508,.40,.113,.277,.580,.562,timber);
        ribbedRoof(1.458,.364,.701,.358,.677,.167,paint);
        crate(1.537,.899,.126,.216);
        break;
      case 'clerestory':
        bevel(.591,.324,crest-.146,.52,.894,.282,'#9bafa5',.059);
        glassBand('x',1.125,.411,crest-.004,.637,.112,3);
        slopedCourse(.541,.299,crest+.110,.621,.949,.129,.069,paint);
        break;
      case 'extension':
        shed(.66,.748,.655);
        break;
      case 'toolpit':
        toolbox(1.597,.799,.125);
        for(const yy of [.628,.954])
          beam([right-.032,yy,.290],[1.860,yy,.498],.026,steel,6);
        break;
      case 'blower':
        sideVent(.67,.469);
        break;
      case 'skylight':
        rooftopBox(.766,.574,crest-.080,.492,.511,'#929fa0');
        rail([.829,1.157,crest-.022],[1.226,1.157,crest-.022],rim,.139);
        break;
      case 'tower':
        sideVent(.317,1.031);
        break;
      case 'sidebay':
        shed(.635,.827,.823);
        break;
      case 'monitor':
        rooftopBox(.549,.357,crest-.063,.602,.781,steel);
        sideVent(.456,.438);
        break;
      case 'landing':
        bevel(.263,front+.036,.122,.39,.320,.159,steel,.028);
        rail([.288,front+.31,.275],[.603,front+.31,.275],rim,.206);
        rail([.288,front+.31,.275],[.288,front+.065,.275],rim,.206);
        signalMast(.584,.455,crest-.051,.328);
        break;
      case 'crane':
        truss(1.560,.548,.124,.226,.596,.896,steel);
        beam([1.675,.536,1.048],[1.675,1.457,1.048],.051,amber,6);
        beam([1.675,1.397,1.034],[1.675,1.397,.621],.014,charcoal,6);
        ring(1.675,1.397,.587,.059,.035,.025,steel,10);
        break;
      case 'generator':
        sideVent(.754,.777);
        for(const yy of [.831,1.019])
          beam([1.478,yy,.609],[1.307,yy,eave+.181],.042,amber,8);
        break;
      case 'raisedbay':
        shed(.42,.917,1.030);
        break;
      case 'scaffold':
        truss(1.47,.337,.127,.321,.575,1.196,charcoal);
        bevel(1.425,.296,1.287,.411,.660,.082,steel,.021);
        rail([1.469,.891,1.369],[1.797,.891,1.369],amber,.209);
        roofLadder(1.833,.727,.135,1.461,rim);
        break;
      case 'bridge':
        commandPod(.681,.607,crest-.109,.697,.694,.358,paint,'#a4bab8','bridge');
        break;
      case 'intakes':
        rooftopBox(.495,.289,crest-.112,.476,.381,steel);
        rooftopBox(.747,.729,crest-.049,.496,.372,rim);
        break;
      case 'overlook':
        bevel(.421,.325,crest-.315,.784,.662,.579,steel,.059);
        commandPod(.418,.335,crest+.213,.796,.610,.356,paint,'#a8bcb9','armour');
        break;
      case 'loading':
        shed(.603,.805,1.067);
        rail([1.823,1.562,.195],[1.823,1.814,.195],amber,.214);
        rooftopBox(.617,.393,crest-.137,.595,.404,steel);
        break;
      case 'duct':
        sideVent(.365,1.100);
        tube([1.618,.555,1.205],[1.615,.555,crest+.120],.079,.069,steel,12);
        tube([1.615,.555,crest+.120],[1.044,.555,crest+.120],.068,.068,rim,12);
        rooftopBox(.652,.357,crest-.076,.428,.450,paint);
        break;
      case 'command':
        shed(.46,.957,.937);
        commandPod(.418,.298,crest-.118,.807,.804,.514,paint,'#afc1bd','bridge');
        signalMast(.725,.548,crest+.523,.381);
        rail([1.118,1.24,crest-.226],[1.449,1.24,crest-.226],rim,.179);
        for(const yy of [.562,.926]){
          const foot=roundedRing(1.695,yy,.122,.219,.231,.039);
          const head=roundedRing(1.735,yy+.041,1.021,.169,.149,.031);
          shellCourse(foot,head,paint);
          face(head,tint(paint,1.28));
        }
        break;
    }
  }

  function armyCamp(){
    const width=1.44;
    if(tier===0){
      const z=.70+stage*.043,a=.27,b=1.70,y=.18,d=1.10;
      face([[a,y,.14],[b,y,.14],[1.00,y,z]],'#777e52');
      face([[a,y,.14],[1,y,z],[1,y+d,z],[a,y+d,.14]],'#a7af78');
      face([[1,y,z],[b,y,.14],[b,y+d,.14],[1,y+d,z]],'#a0a574');
      face([[a,y+d,.14],[b,y+d,.14],[1.00,y+d,z]],'#7d8758');
      face([[.72,y+d+.008,.15],[1.24,y+d+.008,.15],[1.00,y+d+.008,z*.77]],'#3f4a36');
      for(const x of [.23,1.76])beam([1,1.01,z],[x,1.37,.11],.012,'#e2c6a1');
    }else{
      const h=.74+tier*.10+stage*.024,col=tier>=2?plaster:'#aa9974';
      const d=.92;
      bevel(.18,.20,.11,width,d,h-.11,col,.047);
      if(tier<2)ribbedRoof(.18,.20,h,width,d,.24,'#78875e');
      else{
        const roofColor=tier>=3?'#597b69':'#708877';
        slopedCourse(.139,.177,h-.031,width+.12,d+.084,.192,.075,roofColor);
        vent(.51,.42,h+.135,.56,.31);
        if(tier>=3){
          bevel(.26,.25,h+.11,.68,.57,.28,'#b7b69b',.040);
          bevel(.22,.23,h+.377,.75,.64,.103,roofColor,.028);
          glassBand('x',.945,.37,h+.22,.30,.112,2);
        }
        if(tier===4){
          beam([.61,.63,h+.47],[.61,.63,h+.86],.026,iron);
          for(const z of [h+.67,h+.81])beam([.44,.63,z],[.78,.63,z],.012,galvanised);
        }
      }
      glassBand('y',.31,.212+d,.45,.43,.22,2);
      glassBand('x',.187+width,.41,.45,.43,.19,2);
      rollingDoor(.89,.22+d,.16,.50,.52,'#798173');
      if(tier>=2)lamp(1.48,.21+d,.69);
    }
    const x=.36,y=1.50;
    for(const xx of [x,x+.43]){
      beam([xx,y,.12],[xx,y,.35+tier*.045],.026,'#816345');
      beam([xx,y+.17,.12],[xx,y+.17,.35+tier*.045],.026,'#816345');
      beam([xx,y,.35+tier*.045],[xx,y+.17,.35+tier*.045],.022,amber);
    }
    beam([x,y,.34+tier*.045],[x+.43,y,.34+tier*.045],.024,iron);
    for(let i=0;i<2;i++){
      const tx=1.39+i*.30,z=.47+stage*.017;
      beam([tx,1.70,.11],[tx,1.70,z],.022,'#8b6749');
      for(let j=0;j<3;j++)tube([tx,1.7+j*.011,z],[tx,1.72+j*.011,z],.11-j*.026,.11-j*.026,j%2?'#ac5750':'#ebd7a5',12);
    }
    if(tier>=3){
      bevel(.24,.99,.10,.85,.43,.08,'#aa9270',.021);
      for(const xx of [.34,.61,.88]){
        beam([xx,1.08,.14],[xx,1.08,.43],.023,'#896a48');
        beam([xx,1.10,.35],[xx,1.32,.35],.021,'#b38355');
      }
      for(const y of [1.32,1.46])box(.18,y,.11,.91,.039,.016,'#e8d1a2');
      for(const y of [.31,.58,.85])slopedCourse(1.54,y,.122,.23,.202,.212,.047,'#898e73');
    }
    flag(1.36,.25,.12,'#ba7957',1.13+tier*.08);
  }
  function foundry(){
    const h=.76+tier*.11+stage*.028;
    const metal=tier>=2?'#647976':'#806349';
    const d=tier>=3?1.25:1.10;
    bevel(.19,.24,.11,1.50,d,h-.11,tier>1?'#a49784':'#ae9877',.045);
    if(tier>=3){
      slopedCourse(.145,.20,h-.038,1.61,d+.08,.182,.078,'#566f72');
      for(const x of [.32,1.25])roofVent(x,.77,h+.16,.33,.33,'#747e72');
    }else ribbedRoof(.18,.23,h,1.53,d,.23,tier>=2?'#546766':'#8e624c');
    const y=.24+d;
    const fires=facade('y',.33,y+.033);
    fires.slab(0,.20,.52,.52,.04,'#48392d');
    fires.quad(.047,.24,.42,.40,'#402925',.045);
    fires.quad(.068,.265,.38,.22,'#e38537',.050);
    fires.quad(.10,.275,.31,.09,'#ffcf75',.053);
    for(let i=0;i<4;i++)fires.slab(.064+i*.105,.25,.023,.21,.058,iron);
    glassBand('x',1.703,.75,.51,.38,.22,2);
    rollingDoor(1.02,y+.037,.15,.49,.47,metal);
    for(let i=0;i<(tier>=3?2:1);i++){
      const x=.48+i*.35,z=h+.22;
      chimney(x,.39,z,.24,.38+tier*.08+stage*.029);
      if(tier>=3)box(x-.028,.615,z+.17,.296,.059,.092,'#a97659');
    }
    if(tier<=1){
      bevel(.28,1.62,.105,.41,.22,.18,'#79573f',.023);
      bevel(.38,1.675,.27,.19,.10,.16,iron,.013);
      tube([.38,1.711,.405],[.28,1.711,.405],.063,.021,galvanised,8);
    }else{
      bevel(.27,1.58,.106,.44,.25,.27,iron,.030);
      wheel(.64,1.72,.42,.12,'x');
      if(tier>=3){
        const start=[1.47,.70,h+.12],knee=[1.82,.71,h+.25],end=[1.82,.71,.42];
        tube(start,knee,.095,.095,galvanised,9);
        tube(knee,end,.094,.094,iron,9);
        for(const z of [.58,.91,h+.21])cyl(1.82,.71,z,.111,.054,'#b9a58a',10);
      }
    }
    for(let j=0;j<3;j++)bevel(1.15+j*.175,1.65,.113,.14,.19,.072+j*.045,galvanised,.012);
    if(tier===4)vent(1.11,.53,h+.18,.46,.28);
  }
  function watchtowerProgression(){
    const [material,,span,profile,detail]=watchtowerLayouts[lv-1];
    const [frame,wall,deckPaint,coverPaint,trim]={
      oak:['#976746','#ad8b69','#cba16c','#658b76','#d3b789'],
      timber:['#866749','#989b7a','#bf9b70','#4d827b','#b6b09a'],
      masonry:['#65706a','#a5a596','#aca083','#46877e','#c0c1aa'],
      marine:['#3e5a63','#537b7d','#8ca49e','#3a8488','#caa071'],
      alloy:['#374c62','#416b7a','#94b3af','#28858e','#c3a579']
    }[material];
    const roof=lv===5?'#667575':lv===6?'#689174':coverPaint;
    const deck=watchtowerDeckHeight(level),ground=lv>20?.024:0,edge=(1-span)/2,front=1-edge;
    if(lv<10)towerScaffold(ground,deck,frame,trim);
    else towerPier(ground,deck,wall,frame,trim);

    const runner=lv<10?'#9b7850':trim,ladderX=lv<6?.343:lv<13?.586:.636;
    for(const x of [ladderX,ladderX+.161])beam([x,.910,ground+.061],[x,front-.036,deck-.015],.022,frame,6);
    const rungs=Math.floor(deck/.137);
    for(let i=0;i<rungs;i++){
      const t=(i+.62)/rungs,y=.910+(front-.946)*t,z=ground+.061+(deck-ground-.077)*t;
      beam([ladderX,y,z],[ladderX+.161,y,z],.015,runner,6);
    }
    slopedCourse(edge+.028,edge+.028,deck-.172,span-.056,span-.056,.083,.021,frame);
    bevel(edge,edge,deck-.091,span,span,.091,deckPaint,.020);
    for(let i=1;i<=5;i++){
      const x=edge+span*i/6;
      box(x,edge+.025,deck,lv<10?.009:.006,span-.050,.004,tint(frame,.81));
    }
    const railInset=edge+.040,far=front-.041,railZ=lv<5?.184:lv<16?.223:.250;
    if(detail==='screen'||detail==='shutters'){
      const screen=facade('y',railInset+.034,railInset);
      for(let i=0;i<4;i++)screen.slab(.034,deck+.076+i*.067,span-.211,.052,.057,i%2?roof:frame);
    }else if(detail==='sacks'){
      fieldSandbag(.326,.211,deck,-.10,'#c9ad7c');
      fieldSandbag(.646,.201,deck+.006,.042,'#ccb589');
    }else if(detail==='cargo'){
      crate(railInset+.068,railInset+.083,deck,.207);
    }
    if(lv>=16){
      const rear=facade('y',railInset+.025,railInset);
      rear.slab(0,deck+.038,span-.142,.339,.063,wall);
      rear.slab(.022,deck+.306,span-.184,.062,.079,frame);
      for(const at of [.049,span-.229])rear.slab(at,deck+.082,.060,.222,.076,trim);
    }
    if(profile==='open'&&detail==='pennant')flag(.198,.209,deck+.058,'#428c87',.58);
    if(lv<10)rail([railInset,railInset,deck],[railInset,far,deck],frame,railZ);
    // The near rail, posts and roof form the guard's occlusion mask.
    const coverStart=F.length;
    rail([far,railInset,deck],[far,far,deck],frame,railZ);
    rail([railInset,far,deck],[ladderX-.030,far,deck],frame,railZ);
    if(ladderX+.191<far)rail([ladderX+.191,far,deck],[far,far,deck],frame,railZ);
    if(lv>=7){
      bevel(far-.041,railInset+.053,deck+.077,.058,span-.206,.097,roof,.015);
      bevel(railInset+.061,far-.043,deck+.055,ladderX-railInset-.091,.063,.108,roof,.014);
    }
    if(lv>=16){
      const side=facade('x',far-.025,railInset+.051),length=span-.185,armor=lv>=21?.181:.143;
      side.slab(0,deck+.039,length,armor,.071,wall);
      side.slab(.013,deck+armor+.021,length-.021,.054,.084,frame);
      side.slab(.024,deck+armor+.062,length*.388,.247,.049,frame);
      side.slab(.047,deck+armor+.102,length*.316,.131,.061,roof);
      const frontFace=facade('y',railInset,far-.030),width=ladderX-railInset-.032;
      frontFace.slab(.016,deck+.046,width-.024,armor*.90,.066,wall);
      for(const u of [.036,width-.071])frontFace.slab(u,deck+.074,.038,armor*.56,.077,trim);
    }
    if(detail==='landing'){
      const lip=Math.min(.974,front+.044);
      plank(lip-.128,.318,deck-.075,.128,.355,.075,deckPaint);
      rail([lip-.013,.358,deck],[lip-.013,.653,deck],trim,railZ);
    }
    if(detail==='lantern')lantern(front-.126,far-.018,deck+railZ,.59);
    if(profile!=='open'){
      const eave=deck+.587+(lv%3)*.025+(lv>=16?.025:0),hoodDepth=profile==='awning'?.477:span+.030;
      const roofWidth=Math.min(.949,span+.029),roofX=(1-roofWidth)*.5,roofY=edge-.017,hoodFront=roofY+hoodDepth;
      for(const x of [railInset+.011,far-.021])for(const y of [railInset+.008,hoodFront-.063]){
        beam([x,y,deck+.046],[x,y,eave+.017],lv<10?.027:.034,frame,6);
        bevel(x-.036,y-.037,deck+.117,.072,.074,.099,trim,.009);
        beam([x,y,eave-.155],[x,y+(y<.5?.109:-.105),eave+.008],.021,trim,6);
      }
      const mount=towerRoof(profile,roofX,roofY,roofWidth,hoodDepth,eave,roof,frame,trim);
      towerLookoutFittings(detail,mount,frame,trim);
    }
    for(let i=coverStart;i<F.length;i++)F[i].part='watch-cover';
  }

  function towerScaffold(ground,deck,frame,trim){
    const fortified=lv>=5,foot=fortified?.209:.173,top=deck-.13;
    for(const x of [foot,1-foot])for(const y of [foot,1-foot]){
      const cap=fortified?.111:.071;
      bevel(x-.086,y-.084,ground,.172,.168,cap,'#a39d84',.024);
      beam([x,y,ground+cap],[.5+(x-.5)*.84,.5+(y-.5)*.84,top],fortified?.062:.052,frame);
      bevel(x-.065,y-.068,ground+cap+.005,.130,.135,fortified?.171:.073,tint(trim,.83),.012);
      if(lv>=2)nail(x+.061,y+.055,ground+cap+.077,.014,trim);
    }
    for(const y of [foot,1-foot]){
      beam([foot,y,ground+.275],[.77,y,top-.044],.034,tint(frame,1.18));
      if(lv>=3)beam([1-foot,y,ground+.315],[.225,y,top-.028],.027,tint(frame,.87));
    }
    for(const x of [foot,1-foot]){
      beam([x,foot,ground+.287],[x,.774,top-.023],.032,tint(frame,.93));
      if(lv>=6)beam([x,.780,ground+.341],[x,.229,top-.026],.032,tint(frame,1.13));
    }
    if(fortified){
      for(const z of [ground+.244,deck-.433]){
        beam([.169,.786,z],[.827,.786,z],.032,trim,5);
        beam([.821,.221,z],[.821,.788,z],.032,trim,5);
      }
    }
    if(lv===7||lv===9){
      for(let i=0;i<3;i++)bevel(.214+i*.185,.168,ground+.139,.168,.133,.486-i*.036,frame,.020);
    }
    if(lv===4||lv===6)rock(.228,.768,ground+.016,.109,'#aeab93');
  }

  function towerPier(ground,deck,wall,frame,trim){
    const stoneBuilt=lv<16,wide=lv>=21?.868:.797;
    const at=(z,w,cut)=>clippedRing(.5-w/2,.5-w/2,z,w,w,cut);
    const pads=at(ground,wide,.107),foot=at(ground+.167,wide-.046,.090),
      lower=at(ground+.260,wide-.112,.084),upper=at(deck-.349,stoneBuilt?.543:.638,.061),
      ring=at(deck-.181,stoneBuilt?.646:.718,.075);
    shellCourse(pads,foot,frame);
    shellCourse(foot,lower,trim);
    shellCourse(lower,upper,wall);
    shellCourse(upper,ring,frame);
    face(ring,tint(frame,1.12));
    const sections=stoneBuilt?4:3,rows=stoneBuilt?4:2;
    for(const side of [2,4]){
      const j=(side+1)%8;
      const P=(u,v,inset=.012)=>{
        const lo=lower[side].map((n,i)=>n+(lower[j][i]-n)*u);
        const hi=upper[side].map((n,i)=>n+(upper[j][i]-n)*u);
        return add(lo.map((n,i)=>n+(hi[i]-n)*v),side===2?[inset,0,0]:[0,inset,0]);
      };
      for(let row=0;row<rows;row++)for(let col=0;col<sections;col++){
        const a=col/sections+.014,b=(col+1)/sections-.014,c=row/rows+.010,d=(row+1)/rows-.014;
        face([P(a,c),P(b,c),P(b,d),P(a,d)],tint(wall,.88+rnd(col+side,row+lv)*.23));
        if(!stoneBuilt)nail(...P(b-.035,d-.056,.019),.013,trim);
      }
      if(!stoneBuilt)for(const [u,v] of [[.18,.59],[.48,.73],[.71,.61]])
        beam(P(u,v),P(u+.10,v-.042),.015,frame,6);
    }
    if(stoneBuilt){
      bevel(.305,.787,ground+.055,.308,.114,.112,trim,.020);
      door('y',.352,.795,ground+.160,.244,.463,lv%2===0);
    }else{
      const plate=facade('y',.349,.783);
      plate.slab(0,ground+.244,.258,.403,.048,frame);
      for(let i=0;i<4;i++)plate.slab(.037,ground+.303+i*.069,.181,.034,.060,tint(wall,1.17));
    }
    for(const [x,y] of [[.157,.252],[.788,.252],[.784,.733]]){
      bevel(x-.037,y-.039,ground,.105,.104,.131,trim,.020);
      beam([x,y,ground+.103],[.5+(x-.5)*.69,.5+(y-.5)*.72,deck-.436],.033,frame,6);
    }
    if(lv>=21)for(const x of [.157,.829]){
      bevel(x-.057,.815,ground,.114,.111,.123,frame,.026);
      beam([x,.875,ground+.105],[.5+(x-.5)*.74,.789,ground+.482],.033,trim,6);
    }
  }

  function towerRoof(profile,x,y,w,d,eave,roof,frame,trim){
    const h=lv<7?.157:lv<15?.216:.251;
    if(profile==='hip'||profile==='crown'){
      const low=clippedRing(x,y,eave,w,d,.142);
      const brim=clippedRing(x+.023,y+.023,eave+.055,w-.046,d-.046,.121);
      const inset=profile==='hip'?.161:.122;
      const slab=clippedRing(x+inset+.069,y+inset-.021,eave+h,w-2*inset,d-2*inset,.086);
      shellCourse(low,brim,frame);shellCourse(brim,slab,roof);face(slab,tint(roof,1.18));
      for(const i of [2,4,6])beam(brim[i],slab[i],.016,tint(trim,1.08),6);
      bevel(.354,.304,eave+h,.324,.375,.057,tint(roof,1.15),.025);
      return [.502,.477,eave+h+.055];
    }
    const peak=profile==='offset'?.625:.5;
    const slope=(u,v)=>{
      if(profile==='awning'||profile==='shed')return 1-v;
      const ridge=u<=peak?u/peak:(1-u)/(1-peak);
      return profile==='split'?ridge*(v>.55?.71:1):ridge;
    };
    const P=(u,v)=>[x+w*u,y+d*v,eave+h*slope(u,v)];
    const panels=[0,peak*.333,peak*.667,peak,peak+(1-peak)*.333,peak+(1-peak)*.667,1];
    for(let i=0;i<panels.length-1;i++){
      const a=panels[i],b=panels[i+1],shade=tint(roof,.93+rnd(i,lv)*.19);
      const sections=profile==='split'?[0,.54,.56,1]:[0,.51,1];
      for(let j=0;j<sections.length-1;j++)roofTile(P,a,b,sections[j],sections[j+1],shade);
      if(lv>=7)beam(add(P(a,.025),[0,0,.047]),add(P(a,.520),[0,0,.047]),.012,trim,5);
    }
    if(profile!=='awning'&&profile!=='shed')
      beam(add(P(peak,.040),[0,0,.048]),add(P(peak,.961),[0,0,.048]),.024,frame,6);
    for(const u of [0,1])
      beam(add(P(u,.029),[0,0,.013]),add(P(u,.941),[0,0,.013]),.021,frame,6);
    return [x+w*peak,y+d*.155,eave+h*(profile==='shed'||profile==='awning'?.847:1)+.036];
  }

  function towerLookoutFittings(kind,[x,y,z],frame,trim){
    if(kind==='pennant'){
      flag(x-.163,y+.052,z,'#499486',.398);
    }else if(kind==='signal'||kind==='antenna'){
      signalMast(x-.030,y+.116,z-.040,kind==='antenna'?.378:.280);
      if(kind==='antenna')beam([x+.212,y+.037,z-.038],[x+.212,y+.017,z+.246],.019,trim,6);
    }else if(kind==='beacon'){
      cyl(x,y,z-.024,.077,.081,frame,10);
      ellipsoid(x,y,z+.099,.062,.055,.056,'#edb063',10,5);
      for(const zBand of [z+.068,z+.128])ring(x,y,zBand,.071,.055,.019,trim,10);
    }else if(kind==='optic'||kind==='dispatch'){
      bevel(x-.146,y-.132,z-.048,.300,.252,.096,frame,.024);
      const back=[x-.040,y-.037,z+.093],window=[x+.102,y+.055,z+.134];
      tube(back,window,.062,.083,frame,10);
      tube(window,add(window,[.029,.019,.008]),.086,.083,trim,10);
      tube(add(window,[.029,.019,.008]),add(window,[.033,.023,.009]),.060,.058,'#8bc3bd',10);
      if(kind==='dispatch'){
        cyl(x-.197,y+.154,z-.023,.050,.186,frame,10);
        cyl(x-.197,y+.154,z+.159,.052,.039,'#e7b776',10);
        for(const at of [x-.026,x+.138])beam([at,y+.148,z+.017],[at,y+.254,z+.017],.016,trim,6);
      }
    }
  }
  function barrelMouth(from,tip,radius,wall,col,depth=.075,sides=16){
    const axis=norm(sub(tip,from)),u=norm(cross(axis,Math.abs(axis[2])<.9?[0,0,1]:[0,1,0])),v=cross(axis,u);
    const at=(center,r,i)=>{const a=2*PI*i/sides;return add(center,add(mul(u,r*Math.cos(a)),mul(v,r*Math.sin(a))));};
    const inside=radius-wall,back=add(tip,mul(axis,-depth));
    for(let i=0;i<sides;i++){
      face([at(tip,radius,i),at(tip,radius,i+1),at(tip,inside,i+1),at(tip,inside,i)],tint(col,1.01+i%3*.08));
      face([at(tip,inside,i),at(tip,inside,i+1),at(back,inside*.87,i+1),at(back,inside*.87,i)],'#353e3b');
    }
    face(Array.from({length:sides},(_,i)=>at(back,inside*.88,i)),'#252b28');
  }
  function turnBuildingTop(head,yaw=options.yaw){
    if(!yaw)return;
    const sin=Math.sin(yaw),cos=Math.cos(yaw),pivot=types[type].size/2;
    for(let i=head;i<F.length;i++){
      F[i].p=F[i].p.map(([x,y,z])=>[pivot+(x-pivot)*cos-(y-pivot)*sin,pivot+(x-pivot)*sin+(y-pivot)*cos,z]);
    }
  }
  function carvedStone(x,y,z,r,h,color){
    const ring=Array.from({length:6},(_,i)=>[x+r*Math.cos(i*PI/3),y+r*Math.sin(i*PI/3),z+h*.42]);
    for(let i=0;i<ring.length;i++){
      const next=ring[(i+1)%ring.length];
      face([[x,y,z+h],ring[i],next],tint(color,i%2?.88:1.19));
      face([[x,y,z],next,ring[i]],tint(color,i%2?.65:.82));
    }
  }
  function statueWorkshop(storage){
    const base='#53696b',trim='#c7aa7c',metal='#546e87',roofPaint=storage?'#3c8196':'#a95737';
    bevel(.11,.13,0,1.78,1.74,.14,base,.05);
    const depth=storage?1.33:1.04;
    for(const x of [.22,1.60])for(const y of [.25,.25+depth]){
      bevel(x,y,.13,.17,.17,.91,lv>=5?metal:trim,.022);
      box(x-.02,y-.02,.21,.21,.21,.10,base);
    }
    bevel(.24,.25,.18,1.50,.14,.77,storage?'#718899':'#75654e',.025);
    roof(.09,.13,1.00,1.82,depth+.37,.38,roofPaint,true);
    if(storage){
      for(let i=0;i<Math.min(lv+1,6);i++){
        const x=.38+i%3*.52,y=.63+Math.floor(i/3)*.53;
        bevel(x-.14,y-.12,.14,.29,.29,.17,'#82776b',.038);
        if(i%2===0)carvedStone(x,y,.31,.12,.35,['#7daaac','#a5bcc1','#559999'][i%3]);
      }
    }else{
      bevel(.38,1.14,.14,1.18,.43,.24,trim,.035);
      carvedStone(.76,1.37,.38,.23,.54,'#5baca3');
      box(1.13,1.30,.38,.32,.085,.055,metal);
      box(1.32,1.28,.425,.16,.12,.09,trim);
      for(let i=0;i<Math.min(lv,5);i++)box(.23+i*.28,.46,.28,.17,.13,.10,'#a0c1bb');
    }
    if(lv>=3)bevel(.69,.30,1.21,.62,.26,.12,trim,.04);
    if(lv>=6)carvedStone(1,.44,1.32,.16,.37,roofPaint);
  }
  function elementalStatue(element){
    const pigment=statueElements[element].color,pale=element==='air'?'#f4f4e6':tint(pigment,1.35);
    const cap=.19+.075*lv,height=.40+.22*lv;
    bevel(.17,.19,0,.66,.62,.13,'#606d73',.07);
    bevel(.24,.25,.13,.52,.50,cap-.13,pigment,.055);
    box(.31,.72,.17,.38,.038,.073,'#c7a874');
    if(element==='earth'){
      bevel(.28,.29,cap,.44,.43,height*.45,pigment,.08);
      carvedStone(.5,.52,cap+height*.31,.22,height*.70,pale);
    }else if(element==='water'){
      for(let i=0;i<lv+2;i++)cyl(.5+.043*Math.sin(i),.5,cap+i*.11,.19-i*.014,.10,i%2?pigment:pale,10);
      carvedStone(.52,.49,cap+(lv+2)*.11,.16,height*.43,pale);
    }else if(element==='fire'){
      carvedStone(.49,.49,cap,.23,height,pale);
      carvedStone(.70,.56,cap,.13,height*.65,pigment);
      carvedStone(.30,.55,cap,.105,height*.55,'#d98253');
    }else{
      carvedStone(.5,.51,cap,.19,height,pale);
      carvedStone(.27,.46,cap+height*.32,.14,height*.44,'#c7dbe1');
      carvedStone(.73,.46,cap+height*.32,.14,height*.44,'#c7dbe1');
    }
    if(lv===3)cyl(.5,.5,cap+.03,.33,.065,'#d1af67',12);
  }
  function radarStation(){
    const [roof,radius,roofPaint,rim]=[
      [.68,.63,'#508c83','#bd814c'],
      [.75,.66,'#427c80','#c6814b'],
      [.84,.71,'#3d7780','#cf9353'],
      [.94,.74,'#346479','#df9d59'],
      [1.12,.78,'#305e73','#e2a460']
    ][lv-1];
    const steel='#4b626b',light='#9fb3b5',trim='#dbcab0';
    const x=.30,y=.32,w=1.4,d=1.18,front=y+d,right=x+w;
    bevel(x-.045,y-.035,0,w+.09,d+.090,.135,'#a8a08e',.035);
    bevel(x,y,.111,w,d,roof-.115,lv<3?'#c3b6a1':'#b5c4bf',.052);
    glassBand('y',x+.14,front,.34,.44,.188,2);
    glassBand('x',right,y+.25,.36,.53,.17,2);
    door('y',x+.82,front+.008,.121,.316,.427);
    bevel(x+.77,front,.014,.425,.246,.096,trim,.027);
    bevel(x+.78,front-.036,.572,.415,.145,.067,rim,.021);
    slopedCourse(x-.041,y-.044,roof-.033,w+.082,d+.09,.153,.072,roofPaint);
    bevel(.721,.714,roof+.106,.558,.572,.085,steel,.044);
    cyl(1,1,roof+.189,.218,.076,light,15,.187);
    for(const xx of [.49,1.53])cyl(xx,.50,roof+.101,.049,.035,trim,8);
    if(lv>=2){
      const z=.096,h=lv>=4?.39:.27;
      bevel(1.67,.46,z,.254,.60,h,roofPaint,.035);
      const casing=facade('x',1.922,.46);
      for(let i=0;i<4;i++)casing.slab(.11,z+.062+i*h*.16,.36,.017,.016,steel);
      beam([1.82,.58,z+h],[1.66,.58,roof+.11],.018,light,6);
    }
    if(lv>=3){
      rail([.337,.411,roof+.093],[.337,1.184,roof+.093],trim,.158);
      const antenna=[1.51,.51,roof+.54];
      beam([1.51,.51,roof+.113],antenna,.024,steel,7);
      beam([1.37,.51,roof+.431],[1.62,.51,roof+.431],.012,light,6);
      ellipsoid(...antenna,.036,.036,.043,'#ec9972',7,4);
    }
    if(lv===5){
      bevel(.34,.41,.561,1.32,1.05,.165,steel,.038);
      glassBand('y',.45,front,.802,1.07,.175,4);
      glassBand('x',right,.52,.80,.77,.176,3);
    }

    // These parts turn together on the roof bearing, including the dish feed.
    const head=F.length,center=[1,1,roof+.67];
    const axis=norm([.48,.65,.59]),u=norm(cross(axis,[0,0,1])),v=cross(u,axis);
    const focus=offset=>add(center,mul(axis,offset));
    const back=focus(-.08);
    cyl(1,1,roof+.246,.166,.292,roofPaint,14,.126);
    tube([1,1,roof+.469],back,.111,.117,steel,10);
    const segments=18,depth=radius*.34;
    const ringPoint=(r,i,shift=0)=>{
      const angle=i*2*PI/segments;
      return add(focus(depth*r*r+shift),add(mul(u,radius*r*Math.cos(angle)),mul(v,radius*r*Math.sin(angle))));
    };
    for(let i=0;i<segments;i++){
      const dark=.88+.12*Math.sin(i*2*PI/segments);
      const a=ringPoint(.54,i),b=ringPoint(.54,i+1),c=ringPoint(1,i),d=ringPoint(1,i+1);
      face([center,a,b],tint('#a9bcbc',dark));
      face([a,c,d,b],tint('#d9e3d9',dark));
      face([ringPoint(0,i,-.064),ringPoint(.56,i,-.057),ringPoint(.56,i+1,-.057)],tint(steel,dark));
      face([ringPoint(.56,i,-.057),ringPoint(1,i,-.034),ringPoint(1,i+1,-.034),ringPoint(.56,i+1,-.057)],tint(roofPaint,dark));
      tube(c,d,.024,.024,i%6===0?trim:rim,5);
    }
    const receiver=focus(radius*.92);
    for(const i of [2,8,14])beam(ringPoint(.87,i),receiver,.018,steel,6);
    tube(add(receiver,mul(axis,-.066)),receiver,.059,.059,steel,10);
    tube(receiver,add(receiver,mul(axis,.057)),.061,.043,'#8eddd0',10);
    turnBuildingTop(head);
  }
  function cannonProgression(){
    const [mount,finish,profile,radius,reach,height,fitting]=cannonLayouts[lv-1];
    const [foot,steel,paint,highlight,bright,trim]={
      olive:['#777365','#516367','#8b9053','#a2a56c','#abb7b3','#c4a164'],
      moss: ['#5e6869','#53686c','#507f65','#77a58b','#b6c4c4','#cb9a60'],
      navy: ['#59646b','#465963','#436681','#6f8c9e','#adbfc6','#d19d69'],
      oxide:['#4c5961','#40546b','#3d5b74','#617f94','#bacbcc','#c56854'],
      ember:['#405361','#415a6e','#35556d','#6d8da0','#b3c7cc','#c87056']
    }[finish];
    const grade=lv>20?.024:0,gunZ=grade+height,deck=cannonMount(mount,grade,foot,highlight,bright);
    const head=F.length,pivot=lv<8?.156:lv<16?.196:.223;
    cyl(.5,.5,deck,pivot,.059,steel,16,pivot*.87);
    cyl(.5,.5,deck+.051,pivot*.86,.032,highlight,14,pivot*.78);

    const heel=[.554,.259,gunZ-.058],tip=[.432,reach,gunZ+.037];
    const along=t=>add(heel,mul(sub(tip,heel),t));
    if(lv<16)cannonCradle(deck,along(.43),radius,steel,paint,bright);
    else cannonArmor(fitting,deck,gunZ,steel,paint,highlight,trim,bright);

    const [jacket,taper,nozzle]={
      stub:[.642,.822,.889],cuff:[.536,.786,.930],sleeve:[.599,.874,.841],
      long:[.486,.852,.782],ribbed:[.585,.824,.896],flare:[.536,.792,1.018]
    }[profile];
    const jacketR=radius*(lv<10?1.091:1.154),shoulder=radius*.99,mouth=radius*nozzle;
    tube(along(-.044),along(.078),radius*.82,radius*.94,steel,16);
    tube(along(.053),along(.184),radius*.94,jacketR,highlight,16,false);
    tube(along(.172),along(jacket),jacketR,shoulder,paint,16,false);
    if(lv>=2){
      tube(along(jacket-.063),along(jacket+.025),shoulder+.023,shoulder+.013,trim,16,false);
    }
    tube(along(jacket),along(.801),shoulder,radius*taper,steel,16,false);
    tube(along(jacket+.054),along(.843),radius*taper+.009,radius*taper,bright,16,false);
    if(profile==='ribbed'||profile==='sleeve'){
      for(const t of [.238,.367]){
        const hoop=jacketR+(shoulder-jacketR)*(t-.172)/(jacket-.172);
        tube(along(t),along(t+.028),hoop+.010,hoop+.006,highlight,16,false);
      }
    }
    tube(along(.800),along(.889),radius*taper,mouth,highlight,16,false);
    tube(along(.887),along(.963),mouth,mouth,bright,16,false);
    tube(along(.961),tip,mouth,mouth-.008,steel,16,false);
    barrelMouth(heel,tip,mouth-.008,radius*.28,bright,.085+radius*.18);
    if(lv<16)cannonFittings(fitting,deck,along,steel,highlight,trim,bright);
    turnBuildingTop(head);
  }
  function cannonMount(style,z,foot,highlight,bright){
    if(style==='cast'||style==='tripod'){
      const cast=style==='cast';
      const top=z+(cast?.190:.214),radius=cast?.139:.174;
      cyl(.5,.5,z+.064,radius+.044,top-z-.091,foot,12,radius+.014);
      cyl(.5,.5,top-.035,radius+.015,.035,highlight,12,radius);
      for(const angle of [.21,2.23,4.37]){
        const reach=cast?.308+lv*.012:.365;
        const x=.5+Math.cos(angle)*reach,y=.5+Math.sin(angle)*reach;
        const toe=[x,y,z+(cast?.058:.074)],heel=[.5,.5,top-.058];
        tube(heel,toe,cast?.087:.103,cast?.051:.067,foot,6);
        cyl(x,y,z+.002,cast?.073:.092,cast?.052:.057,highlight,9,cast?.059:.074);
        if(lv>=3)cyl(x,y,z+.052,.028,.022,bright,7);
      }
      return top;
    }
    if(style==='bed'||style==='stone'||style==='turret'){
      const stone=style==='stone',r=stone?.372:style==='bed'?.333:.389;
      const bearing=stone?.260:style==='turret'?.273:.251;
      cyl(.5,.5,z,r,.065,foot,stone?10:14,r-.017);
      cyl(.5,.5,z+.062,r-.017,.054,stone?'#a4a699':highlight,stone?10:14,r-.067);
      cyl(.5,.5,z+.112,bearing,.097,foot,16,bearing-.030);
      ring(.5,.5,z+.161,bearing-.015,bearing-.052,.027,highlight,16);
      for(const angle of [.24,1.68,3.24,4.81]){
        const x=.5+Math.cos(angle)*(r-.049),y=.5+Math.sin(angle)*(r-.049);
        bevel(x-.058,y-.049,z+.026,.116,.104,stone?.073:.081,foot,.015);
        cyl(x,y,z+.101,.025,.019,bright,7);
      }
      return z+.205;
    }
    if(style==='outrigger'){
      cyl(.5,.5,z,.348,.087,foot,14,.335);
      cyl(.5,.5,z+.082,.331,.074,highlight,14,.277);
      cyl(.5,.5,z+.149,.257,.073,foot,16,.224);
      for(const angle of [.43,2.23,3.73,5.43]){
        const x=.5+Math.cos(angle)*.366,y=.5+Math.sin(angle)*.366;
        tube([.5,.5,z+.113],[x,y,z+.079],.106,.072,foot,6);
        bevel(x-.075,y-.055,z+.008,.149,.116,.099,highlight,.020);
        cyl(x,y,z+.105,.027,.023,bright,7);
      }
      return z+.218;
    }
    const edge=.090,span=.820;
    const shape=(inset,h,corner)=>clippedRing(edge+inset,edge+inset,z+h,span-2*inset,span-2*inset,corner);
    const base=shape(0,0,.161),lip=shape(.011,.053,.150),top=shape(.044,.110,.132);
    shellCourse(base,lip,foot);shellCourse(lip,top,highlight);
    face(top,foot);
    cyl(.5,.5,z+.106,.326,.131,foot,16,.271);
    ring(.5,.5,z+.183,.311,.278,.031,highlight,16);
    for(const [x,y] of [[.245,.237],[.751,.242],[.247,.771],[.746,.762]]){
      bevel(x-.049,y-.052,z+.073,.098,.104,.066,highlight,.013);
      cyl(x,y,z+.134,.026,.025,bright,7);
    }
    if(lv>=23)for(const x of [.242,.664]){
      bevel(x,.789,z+.019,.091,.105,.081,foot,.011);
      box(x+.011,.844,z+.092,.069,.024,.016,bright);
    }
    return z+.232;
  }
  function cannonCradle(deck,[x,y,z],radius,steel,paint,bright){
    const arm=lv<4?.050:lv<9?.064:.073,span=radius*(lv<5?.88:1.07);
    for(const side of [-1,1]){
      const a=x+side*span;
      beam([a,.526,deck+.057],[a,y,z-.024],arm,paint,6);
      tube([a-side*.031,y,z-.017],[a+side*.041,y,z-.017],arm*1.21,arm*1.18,steel,12);
      tube([a+side*.042,y,z-.017],[a+side*.053,y,z-.017],arm*.64,arm*.56,bright,10);
      if(lv>=8)beam([a,.679,deck+.038],[a,y+.030,z-.043],.034,bright,6);
    }
  }
  function cannonFittings(fitting,deck,along,steel,highlight,trim,bright){
    const [x,y,z]=along(.01);
    tube([x,y-.061,z],[x,y+.012,z],.064,.079,steel,12);
    if(fitting==='cap'||fitting==='wheel'){
      const r=fitting==='wheel'?.093:.061;
      tube([x,y-.078,z],[x,y-.062,z],r,r*.94,bright,12);
      tube([x,y-.091,z],[x,y-.076,z],r*.49,r*.63,highlight,10);
    }
    if(fitting==='loop'||fitting==='straps'){
      const back=add(along(.126),[0,0,.102]),front=add(along(.313),[0,0,.111]);
      beam(back,add(back,[0,0,.043]),.016,steel,6);
      beam(add(back,[0,0,.043]),add(front,[0,0,.043]),.019,trim,7);
      beam(front,add(front,[0,0,.043]),.016,steel,6);
    }
    if(fitting==='straps'&&lv<10){
      bevel(.640,.316,deck+.071,.106,.167,.115,'#8b794f',.017);
      box(.682,.458,deck+.115,.043,.031,.052,bright);
    }
    if(fitting==='fork'||fitting==='saddle'||fitting==='hinge'){
      const anchor=along(.336),low=deck+.052;
      for(const side of [-1,1]){
        const k=.5+side*(lv<9?.171:.215);
        beam([k,.367,low],[k,anchor[1],anchor[2]+.023],.032,highlight,6);
        tube([k-.032,anchor[1],anchor[2]+.023],[k+.032,anchor[1],anchor[2]+.023],.045,.042,bright,9);
      }
    }
    if(fitting==='rear'||fitting==='saddle'){
      bevel(.635,.210,deck+.081,.164,.246,.121,steel,.022);
      for(const at of [.676,.732,.777])box(at,.261,deck+.201,.020,.136,.014,bright);
    }
  }
  function cannonArmor(profile,deck,z,steel,paint,highlight,trim,bright){
    const [outer,splay,crest]={
      cheeks:[.337,.32,.099],brace:[.366,.37,.147],mantlet:[.344,.48,.182],
      arch:[.362,.20,.153],hood:[.373,.40,.199],crown:[.383,.43,.240]
    }[profile];
    const inner=lv<21?.146:.158,front=lv<21?.649:.682;
    slopedCourse(.251,.244,deck+.070,.498,.396,.128,.038,steel);
    if(lv>=21){
      const body=profile==='crown'?.626:lv===21?.505:.559,x=(1-body)/2;
      const low=clippedRing(x+.035,.232,deck+.128,body-.070,.365,.086);
      const brim=clippedRing(x,.196,z+.095,body,.418,.121);
      const lidTop=z+(profile==='mantlet'?.243:profile==='crown'?.208:lv===24?.251:.175);
      const lid=clippedRing(x+.039,.229,lidTop,body-.078,.345,.082);
      shellCourse(low,brim,paint);shellCourse(brim,lid,highlight);
      face(lid,tint(paint,1.17));
      if(profile==='crown'){
        bevel(x-.009,.247,lidTop-.008,body+.018,.315,.065,highlight,.026);
        bevel(.329,.264,lidTop+.049,.341,.142,.047,paint,.014);
        box(.373,.314,lidTop+.093,.254,.036,.013,bright);
      }else{
        const port=profile==='mantlet'?.290:lv===24?.315:.210;
        const y=profile==='arch'?.306:.251;
        bevel(.5-port/2,y,lidTop-.011,port,.153,.051,steel,.019);
        for(let i=0;i<4;i++)box(.5-port*.37+i*port*.20,y+.036,lidTop+.037,.016,.073,.012,bright);
      }
      if(lv===22||lv===24){
        const h=lv===24?.245:.182;
        bevel(.729,.281,deck+.175,.126,.243,h,steel,.020);
        bevel(.737,.312,deck+.172+h,.124,.184,.064,highlight,.018);
        for(const y of [.361,.420,.474])box(.839,y,deck+.211,.029,.020,h*.55,bright);
      }
    }
    for(const side of [-1,1]){
      const lip=deck+.092,h=z+crest-(side<0?.021:0);
      const P=(u,v)=>[.5+side*u,front-(u-inner)*splay,v];
      const skin=[P(inner,lip+.033),P(outer-.066,lip),P(outer,lip+.071),
        P(outer-.012,h-.114),P(inner+.104,h),P(inner,h-.044)];
      const shell=skin.map(([x,y,z])=>[x,y-.062,z-.016]);
      shellCourse(shell,skin,paint,.93);
      face(shell,tint(steel,.92));
      face(skin,tint(trim,side>0?.95:1.10));
      beam(P(outer-.028,lip+.099),P(outer-.032,h-.124),.014,highlight,6);
      for(const p of [P(inner+.046,h-.084),P(outer-.051,lip+.089)]){
        tube(add(p,[0,-.006,0]),add(p,[0,.018,0]),.023,.018,bright,7);
      }
      if(profile==='brace'||profile==='mantlet'||profile==='crown'){
        const a=add(P(inner+.039,lip+.136),[0,.009,0]),b=add(P(outer-.055,h-.147),[0,.009,0]);
        beam(a,b,.021,profile==='crown'?bright:paint,6);
      }
    }
    if(profile==='arch'||profile==='crown'){
      bevel(.352,front-.112,z+crest-.067,.296,.098,.071,paint,.026);
      box(.402,front-.105,z+crest+.002,.196,.041,.019,highlight);
    }
  }
  function mortarProgression(){
    const [mount,profile,radius,height,rake,fitting]=mortarLayouts[lv-1];
    const [foot,paint,steel,collar,edge]={
      skids:['#9f734d','#b7964f','#4d656b','#aa9675','#c7bf9e'],
      crib: ['#926d4e','#b5934c','#4e6168','#ae9257','#d6c5a2'],
      stone:['#827968','#bd944d','#4b5f66','#c59a4a','#e3c98a'],
      iron: ['#58656a','#b8944b','#52656e','#c19c52','#dbca9c'],
      brass:['#515f64','#b28d42','#435a66','#c8a35a','#e8c984'],
      copper:['#525c5f','#ae6b42','#465b65','#c28053','#e3b685'],
      drum: ['#455259','#a66345','#415765','#bf7756','#d39872'],
      deck: ['#465862','#a85a45','#3d5365','#c57055','#d3a283'],
      armor:['#3f5261','#ab5847','#3d5264','#d5745d','#d5aaa0']
    }[mount];
    const ground=lv>20?.024:0;
    const deck=mortarMount(mount,ground,foot,paint,edge);
    const head=F.length;
    cyl(.5,.5,deck-.006,radius*1.27,.064,steel,16,radius*1.16);
    cyl(.5,.5,deck+.056,radius*1.12,.024,collar,16,radius*1.07);

    const from=[.5,.424,deck+.074],tip=[.537,.424+rake,ground+height];
    const axis=norm(sub(tip,from));
    const along=t=>add(from,mul(sub(tip,from),t));
    const [heel,waist,lip]={
      cast:[1.03,.89,.94],cuff:[1.12,.84,1.02],flare:[1.12,.86,1.14],
      sleeve:[1.17,1.01,1.04],shield:[1.17,.99,1.12],jacket:[1.25,1.04,1.12],
      crown:[1.19,.98,1.16]
    }[profile].map(r=>r*radius);
    const breech=lv<12?.36:lv<19?.42:.55;
    const body=lv<6||mount==='armor'?steel:paint;
    tube(from,along(.14),heel*.91,heel,steel,16,false);
    tube(along(.14),along(breech),heel,waist,body,16,false);
    tube(along(breech),along(.82),waist,radius*.88,steel,16,false);
    if(lv>=2){
      const band=along(breech-.027);
      tube(band,along(breech+.059),waist+.020,waist+.018,collar,16,false);
    }
    if(profile==='sleeve'||profile==='jacket'||profile==='shield'){
      tube(along(.53),along(.655),waist+.010,radius*.96,paint,16,false);
    }
    tube(along(.80),along(.88),radius*.88,lip,collar,16,false);
    tube(along(.88),along(.965),lip,lip,collar,16,false);
    tube(along(.965),tip,lip,lip-.012,edge,16,false);
    barrelMouth(from,tip,lip-.012,.034+radius*.13,edge,.13+radius*.24);

    // The cradle and its fittings travel with the barrel above the fixed bearing.
    if(lv<16){
      const pivot=along(.44),span=radius*.95;
      for(const dir of [-1,1]){
        const x=.5+span*dir;
        beam([x,.575,deck+.049],[x,pivot[1],pivot[2]],lv<5?.042:.058,paint,5);
        tube([x-dir*.031,pivot[1],pivot[2]],[x+dir*.041,pivot[1],pivot[2]],.062,.054,steel,10);
      }
    }else{
      const radiusOfCast=radius*1.27;
      tube([.5,.482,deck+.043],[.5,.482,deck+.134],radiusOfCast,radiusOfCast*.95,paint,16);
      ring(.5,.482,deck+.132,radiusOfCast*.95,radiusOfCast*.84,.033,collar,16);
    }
    mortarFittings(fitting,deck,along(.40),steel,paint,edge);
    if(profile==='crown'){
      for(const side of [-1,1]){
        const flange=add(along(.67),[side*radius*.94,-.029,-.026]);
        tube(add(flange,[0,-.011,-.072]),flange,.048,.037,collar,8);
      }
    }
    turnBuildingTop(head);
  }
  function mortarMount(mount,z,foot,paint,edge){
    if(mount==='skids'||mount==='crib'){
      const crib=mount==='crib',width=crib?.166:.128;
      for(const x of [.184,.816-width]){
        bevel(x,.105,z,width,.771,.109,foot,.023);
        for(const dx of [.03,width-.036])box(x+dx,.152,z+.109,.007,.104,.004,tint(foot,.79));
        if(lv>=2)bevel(x-.011,.739,z+.021,width+.022,.106,.113,crib?'#7d8279':'#85775d',.012);
      }
      for(let i=0;i<(crib?3:2);i++)bevel(.176,.264+i*.134,z+.092,.648,.127,.058,i%2?'#a98054':'#bb9362',.016);
      cyl(.5,.5,z+.148,crib?.334:.292,.061,paint,12,crib?.311:.267);
      return z+.208;
    }
    if(mount==='stone'||mount==='iron'||mount==='brass'||mount==='copper'){
      const stone=mount==='stone',span=stone?.784:mount==='copper'?.865:.829,x=(1-span)/2;
      const corner=stone?.072:.149,ringAt=(inset,height)=>
        clippedRing(x+inset,x+inset,z+height,span-2*inset,span-2*inset,corner-inset*.60);
      const upper=ringAt(.048,.132),railHeight=stone?.084:.062,baseRim=ringAt(.009,railHeight);
      shellCourse(ringAt(0,0),baseRim,foot);
      shellCourse(baseRim,upper,stone?'#a29779':tint(foot,1.16));
      face(upper,tint(foot,1.13));
      const skirt=stone?.314:lv>=10?.362:.338;
      cyl(.5,.5,z+.134,skirt,.092,paint,lv>=10?14:10,skirt-.037);
      const step=stone?.087:.128;
      for(const [px,py] of [[x+step,x+step],[1-x-step,x+step],[x+step,1-x-step],[1-x-step,1-x-step]]){
        if(stone)bevel(px-.030,py-.031,z+.078,.060,.071,.072,edge,.013);
        else cyl(px,py,z+.123,.028,.025,edge,6,.022);
      }
      if(lv>=9){
        bevel(.395,.854,z+.008,.210,.072,.091,foot,.013);
        box(.449,.927,z+.032,.102,.009,.023,tint(edge,.82));
      }
      return z+.225;
    }
    const armored=mount==='armor',outer=armored?.449:mount==='drum'?.413:.439;
    cyl(.5,.5,z,outer,.094,foot,armored?20:12,outer-.010);
    cyl(.5,.5,z+.093,outer-.011,.083,paint,16,outer-.057);
    cyl(.5,.5,z+.171,outer-.067,.066,foot,16,outer-.096);
    ring(.5,.5,z+.187,outer-.065,outer-.108,.030,edge,16);
    if(armored)mortarArmor(z,paint,edge);
    else for(const angle of [.34,1.86,3.43,4.97]){
      const x=.5+Math.cos(angle)*.371,y=.5+Math.sin(angle)*.371;
      cyl(x,y,z+.041,.049,.112,tint(foot,1.05),8,.039);
      cyl(x,y,z+.151,.027,.028,edge,8);
    }
    if(lv===19){
      bevel(.652,.682,z+.030,.202,.184,.130,'#657782',.019);
      for(const x of [.703,.766,.827])box(x,.720,z+.153,.022,.097,.014,'#9fadb0');
    }
    if(lv===20)for(const x of [.121,.753]){
      bevel(x,.568,z+.021,.126,.284,.177,'#697b83',.019);
      tube([x+.064,.760,z+.186],[x+.064,.841,z+.215],.030,.024,edge,8);
    }
    return z+.237;
  }
  function mortarArmor(z,paint,edge){
    const [spread,gauge,panels]=[
      [.300,.255,[.26,1.83,3.39,4.97]],
      [.207,.304,[.24,1.49,2.71,4.00,5.22]],
      [.335,.247,[.53,2.10,3.67,5.24]],
      [.215,.319,[.25,1.30,2.34,3.39,4.44,5.48]],
      [.273,.323,[.30,1.56,2.81,4.08,5.34]]
    ][lv-21];
    for(const angle of panels){
      const P=(a,r,h)=>[.5+Math.cos(angle+a)*r,.5+Math.sin(angle+a)*r,z+h];
      const band=(lo,hi,r0,h0,r1,h1,color)=>face([P(lo,r0,h0),P(hi,r0,h0),P(hi,r1,h1),P(lo,r1,h1)],color);
      const tone=tint('#8799a1',.91-.15*Math.cos(angle)+.10*Math.sin(angle));
      band(-spread,spread,.417,.008,.483,.061,tint(paint,.86));
      band(-spread,spread,.483,.061,.474,.102,paint);
      band(-spread,spread,.474,.102,.414,gauge,tone);
      band(-spread,spread,.414,gauge,.364,gauge+.040,tint(tone,1.15));
      band(-spread,spread,.364,gauge+.040,.359,gauge+.015,tint(tone,.79));
      const armorPoint=(f,a,bias)=>P(a,.474-.060*f+bias,.102+(gauge-.102)*f);
      for(const notch of [-.47,.08,.60]){
        const a=spread*notch;
        face([armorPoint(.22,a-.027,.003),armorPoint(.22,a+.027,.003),
          armorPoint(.77,a+.027,.003),armorPoint(.77,a-.027,.003)],'#414c55');
      }
      for(const offset of [-.51,.51]){
        const [x,y,h]=P(spread*offset,.391,gauge+.023);
        cyl(x,y,h,.021,.017,edge,6);
      }
    }
  }
  function mortarFittings(fitting,z,pivot,steel,paint,edge){
    if(fitting==='bare')return;
    if(fitting==='pin'||fitting==='wheel'){
      const [x,y,h]=[lv<5?.687:.741,pivot[1]+.017,pivot[2]-.033];
      tube([x-.043,y,h],[x+.010,y,h],.039,.049,steel,10);
      if(fitting==='pin'){
        beam([x,y,h],[x+.003,y+.083,h-.094],.016,edge,6);
      }else{
        const r=lv<8?.071:.082;
        tube([x,y,h],[x+.022,y,h],r,r*.91,paint,10);
        tube([x+.022,y,h],[x+.035,y,h],r*.43,r*.41,edge,8);
        for(const corner of [0,2,4]){
          const a=corner*PI/3;
          tube([x+.013,y+Math.cos(a)*r*.85,h+Math.sin(a)*r*.85],
            [x+.027,y+Math.cos(a)*r*.85,h+Math.sin(a)*r*.85],.012,.010,edge,6);
        }
      }
      return;
    }
    if(fitting==='reservoir'||fitting==='duplex'){
      const positions=fitting==='duplex'?[[.290,.316],[.710,.321]]:[[.737,.364]];
      for(const [x,y] of positions){
        const h=lv>=21?.184:lv>=12?.298:.228;
        const r=lv>=21?.065:.058;
        cyl(x,y,z+.044,r+.018,.046,steel,10);
        cyl(x,y,z+.082,r,h,paint,12,r*.86);
        cyl(x,y,z+.072+h,r*.94,.044,edge,10,r*.73);
        beam([x,y,z+.056],[x,.522,z+.124],.020,steel,7);
      }
      return;
    }
    if(fitting==='shroud'||fitting==='yoke'){
      const length=fitting==='shroud'?.333:.229,top=z+(lv>=21?.167:.248);
      const cheeks=lv>=21?[.238,.639]:[.193,.685];
      for(const x of cheeks){
        slopedCourse(x,.389,z+.044,.122,length,top-z-.044,.027,paint);
        for(const y of [.434,.526])bevel(x+.026,y,top-.018,.073,.026,.038,edge,.008);
      }
      return;
    }
    const rods=fitting==='spring'?[.696]:[.295,.705];
    for(const x of rods){
      const a=[x,.699,z+.048],b=[x,pivot[1]-.003,pivot[2]-.042];
      const at=t=>add(a,mul(sub(b,a),t));
      tube(a,at(.67),.038,.035,steel,10);
      tube(at(.62),b,.025,.025,edge,10);
      for(const t of fitting==='spring'?[.18,.35,.51]:[.17,.58]){
        tube(at(t),at(t+.062),.046,.045,edge,10);
      }
    }
  }
  function machineGunProgression(){
    const [mount,profile,span,height,reach,fitting]=machineGunLayouts[lv-1];
    const [foot,steel,paint,trim]={
      tripod:['#586065','#4a5a5d','#848c55','#c7bc87'],
      sand:  ['#737064','#515f62','#778853','#c2bd88'],
      ring:  ['#7d8176','#4a5b61','#74865d','#c6c89a'],
      stone: ['#898c7e','#4f6269','#628068','#bec8a8'],
      ringed:['#4b616c','#526870','#557e68','#acc7ae'],
      braced:['#415966','#526874','#4c7962','#a7c6af'],
      forged:['#435d69','#5b727b','#488471','#bad2bb']
    }[mount];
    const grade=lv>20?.024:0,top=grade+height;
    const deck=machineGunMount(mount,grade,foot,steel,paint);
    const head=F.length;
    const open=lv<10,pods=lv>=21;
    const gunZ=top-(lv<4?.108:open?.229:pods?.264:.313);
    const pivotR=open?.106:lv<15?.188:.219;
    const skirt=deck+(pods?.078:.091);
    const pivotTop=open?gunZ-.052:skirt+.009;
    cyl(.5,.5,deck,pivotR,Math.max(.05,pivotTop-deck),steel,14,pivotR*.90);
    cyl(.5,.5,deck+.009,pivotR+.015,.032,paint,14,pivotR+.009);
    if(open){
      const receiver=lv<4?span:.285+((lv-4)*.012);
      const y=lv===3?.224:.249;
      const roof=gunZ+.088;
      machineGunShell('open',receiver,y,.359,roof,gunZ-.086,paint,steel,trim);
      if(profile!=='open')machineGunShields(profile,span,top,gunZ,steel,trim);
      machineGunTube(.5,gunZ,reach,steel,paint,trim,lv>=5);
      machineGunFittings(fitting,roof,receiver,.581,steel,paint,trim);
    }else{
      const width=pods?span*.64:span;
      const front=profile==='brow'?.633:profile==='split'?.626:.655;
      machineGunShell(profile,width,pods?.205:.229,front-(pods?.205:.229),top,skirt,paint,steel,trim);
      if(pods){
        const offset=span*.297;
        machineGunPod(.5-offset,gunZ,reach-.023,profile,steel,paint,trim);
        machineGunPod(.5+offset,gunZ+.012,reach,profile,steel,paint,trim);
      }else{
        const separation=lv>=17?.089:0;
        const barrels=separation?[.5-separation,.5+separation]:[.50];
        for(const x of barrels)machineGunTube(x,gunZ,reach,steel,paint,trim,!separation);
      }
      machineGunFittings(fitting,top,width,front,steel,paint,trim);
    }
    turnBuildingTop(head);
  }
  function machineGunMount(mount,z,foot,steel,paint){
    if(mount==='tripod'){
      const stem=lv===1?.241:.264;
      cyl(.5,.5,z+.042,.058,stem-.021,steel,10,.071);
      for(const angle of [.20,2.28,4.32]){
        const span=lv===1?.316:.356,x=.5+Math.cos(angle)*span,y=.5+Math.sin(angle)*span;
        beam([.5,.5,z+.200],[x,y,z+.044],.041,foot,6);
        bevel(x-.059,y-.048,z+.003,.118,.104,.059,steel,.016);
        if(lv===2){
          beam([.5,.5,z+.092],[(x+.5)/2,(y+.5)/2,z+.124],.025,paint,5);
          cyl(x,y,z+.057,.026,.025,'#a7a59a',7);
        }
      }
      return z+stem;
    }
    if(mount==='sand'){
      cyl(.5,.5,z,.257,.100,foot,10,.230);
      cyl(.5,.5,z+.092,.176,.119,steel,12,.136);
      const bags=[[.244,.638,2.04],[.441,.762,.05],[.673,.726,-.64],[.771,.519,1.56]];
      const count=lv===3?3:4;
      for(let i=0;i<count;i++){
        const [x,y,angle]=bags[i];
        fieldSandbag(x,y,z+.009,angle+(lv-3)*.045,i%2?'#cfb684':'#bea47c',10,4);
      }
      if(lv>=6)fieldSandbag(.680,.494,z+.078,1.98,'#d0ba8a',10,4);
      return z+.207;
    }
    if(mount==='ring'||mount==='stone'){
      const rubble=mount==='ring';
      const span=rubble?.737:.800,edge=(1-span)/2,corner=rubble?.127:.167;
      const low=clippedRing(edge,edge,z,span,span,corner);
      const rim=clippedRing(edge+.012,edge+.012,z+.043,span-.024,span-.024,corner);
      const top=clippedRing(edge+.052,edge+.052,z+.084,span-.104,span-.104,corner*.82);
      shellCourse(low,rim,foot);shellCourse(rim,top,tint(foot,1.20));
      face(top,tint(foot,1.05));
      cyl(.5,.5,z+.079,rubble?.257:.290,.097,steel,14,.227);
      const inset=rubble?.213:.177;
      for(const [x,y] of [[inset,inset+.02],[1-inset-.065,1-inset-.041],[inset,1-inset-.052]]){
        bevel(x,y,z+.045,rubble?.095:.112,.068,rubble?.055:.073,paint,.014);
      }
      if(lv>=12)bevel(.680,.719,z+.074,.119,.092,.075,steel,.017);
      return z+.175;
    }
    const forged=mount==='forged',r=forged?.419:mount==='braced'?.410:.385;
    cyl(.5,.5,z,r,.074,foot,16,r-.010);
    cyl(.5,.5,z+.071,r-.013,.065,tint(steel,.93),16,r-.065);
    cyl(.5,.5,z+.131,r-.076,.056,foot,16,r-.103);
    ring(.5,.5,z+.142,r-.067,r-.104,.027,paint,16);
    const anchors=forged?[.48,1.68,3.11,4.77]:[.82,2.34,4.0,5.50];
    for(const a of anchors){
      const x=.5+Math.cos(a)*(r-.040),y=.5+Math.sin(a)*(r-.040);
      bevel(x-.062,y-.055,z+.017,.124,.110,forged?.114:.092,paint,.017);
      cyl(x,y,z+(forged?.129:.106),.020,.022,'#acb8a9',7);
    }
    if(lv===20||lv===24)for(const x of [.216,.686]){
      bevel(x,.749,z+.007,.098,.110,.086,foot,.013);
      box(x+.019,.796,z+.090,.062,.020,.010,'#b3b99b');
    }
    return z+.183;
  }
  function machineGunShell(profile,w,y,d,top,bottom,paint,steel,trim){
    const x=(1-w)/2,open=profile==='open',cowl=profile==='cowl'||profile==='split';
    const tintBand=cowl?tint(paint,1.18):paint;
    const middle=top-(open?.039:profile==='casemate'?.113:.093);
    const eave=profile==='brow'?.054:profile==='cowl'?.041:.017;
    const waist=profile==='brow'?.117:profile==='split'?.085:open?.037:.064;
    const a=clippedRing(x+waist,y+.047,bottom,w-waist*2,d-.093,.073);
    const b=clippedRing(x,y,middle-.046,w,d,open?.038:.100);
    const c=clippedRing(x-.013,y-.011,middle,w+.026,d+eave,open?.035:.111);
    const crown=clippedRing(x+.020,y+.019,top,w-.040,d+eave-.052,open?.024:.093);
    shellCourse(a,b,open?paint:steel,.91);
    shellCourse(b,c,tintBand,.94);
    shellCourse(c,crown,tintBand,1.01);
    face(crown,tint(tintBand,1.14));
    if(open){
      bevel(.459,y+.057,top-.016,.077,.196,.031,trim,.009);
    }else{
      const mouth=facade('y',.5,y+d-.002),visor=Math.min(.302,w*.60);
      mouth.slab(-visor/2,middle-.119,visor,.071,.027,tint(steel,.51));
      mouth.slab(-visor/2+.013,middle-.061,visor-.026,.016,.032,trim);
      if(profile==='split')mouth.slab(-.014,middle-.118,.028,.072,.035,paint);
      const faceX=x+w-.008;
      for(let i=0;i<(profile==='cowl'?4:3);i++){
        const yy=y+.081+i*.050;
        bevel(faceX-.015,yy,middle-.161,.036,.029,.095,tint(steel,.76),.008);
      }
      if(profile==='casemate'||profile==='brow'){
        const sweep=profile==='brow'?.143:.179;
        const low=[faceX-.045,y+.108,bottom+.044],lip=[faceX+.010,y+.108,bottom+sweep];
        const step=[0,d*.51,0],frontEdge=[-.030,.014,0];
        face([low,add(low,step),add(lip,step),lip],tint(steel,1.11));
        face([lip,add(lip,step),add(add(lip,step),frontEdge),add(lip,frontEdge)],tint(trim,.83));
        if(profile==='brow'){
          beam(add(low,[.014,0,.017]),add(lip,[.009,0,.017]),.016,trim,5);
        }
      }
      if(cowl){
        for(const edge of [x-.028,x+w-.079]){
          bevel(edge,y+.084,bottom+.052,.107,d*.61,.178,steel,.020);
          bevel(edge+.006,y+.061,bottom+.209,.101,d*.72,.059,paint,.018);
          for(const f of [.15,.70])cyl(edge+.055,y+.083+d*.61*f,bottom+.267,.020,.026,trim,7);
        }
        const sill=facade('y',.5,y+d+.016);
        sill.slab(-w*.31,bottom+.040,w*.62,.045,.023,tint(trim,.80));
      }
    }
  }
  function machineGunShields(profile,w,top,gunZ,steel,trim){
    const inner=profile==='mantlet'?.078:.102;
    for(const dir of [-1,1]){
      const outer=w/2,h=top-(profile==='half'&&dir<0?.058:0);
      const P=(u,z)=>[.5+u*dir,.636-(u-inner)*.43,z];
      const shield=[P(inner,gunZ-.111),P(outer-.032,gunZ-.131),P(outer,gunZ-.057),
        P(outer-.019,h-.079),P(inner+.031,h),P(inner,h-.036)];
      const back=shield.map(([x,y,z])=>[x,y-.050,z-.010]);
      shellCourse(back,shield,steel,.96);
      face(back,tint(steel,.81));
      face(shield,tint(steel,dir>0?1.00:1.16));
      const bottom=P(outer-.024,gunZ-.067),side=P(outer-.030,h-.100);
      beam(bottom,side,.012,trim,5);
      for(const p of [P(inner+.041,h-.065),P(inner+.031,gunZ-.070)]){
        tube(add(p,[0,-.009,0]),add(p,[0,.017,0]),.019,.016,trim,7);
      }
    }
    if(profile==='arch'){
      bevel(.366,.516,top-.045,.268,.103,.058,steel,.016);
      box(.440,.572,top+.009,.118,.053,.014,trim);
    }
  }
  function machineGunTube(x,z,reach,steel,paint,trim,vented){
    const start=[x,.563,z-.021],tip=[x,reach,z+.031],at=t=>add(start,mul(sub(tip,start),t));
    const r=vented?.067:.051;
    tube(start,at(.21),r*1.15,r*1.06,paint,12);
    tube(at(.21),at(.81),r,r*.83,steel,12,false);
    tube(at(.77),at(.91),r*.87,r*.70,tint(steel,.87),12,false);
    tube(at(.885),tip,r*.77,r*.76,trim,12,false);
    barrelMouth(start,tip,r*.76,r*.28,trim,.047,12);
    if(vented)for(const t of [.29,.46,.62]){
      const p=add(at(t),[r*(1-.210*t),0,.015]);
      tube(add(p,[-.008,0,0]),p,.014,.014,'#2e4248',8);
    }
  }
  function machineGunPod(x,z,reach,profile,steel,paint,trim){
    const cluster=profile==='cluster',r=cluster?.104:.084;
    const front=reach-.068,center=[x,.291,z-.042],nose=[x,front,z];
    tube(center,add(center,[0,.307,.033]),r*1.17,r*1.16,paint,12);
    tube([x,.525,z-.012],nose,r*1.01,r,steel,12,true);
    tube([x,front-.036,z-.004],nose,r*1.12,r*1.09,trim,12);
    if(cluster){
      tube(nose,[x,reach-.008,z+.012],r*1.045,r*1.005,steel,16);
      for(const dx of [-.034,.034])for(const dz of [-.034,.034]){
        const behind=[x+dx,reach-.010,z+dz+.011],lip=[x+dx,reach+.008,z+dz+.014];
        tube(behind,lip,.029,.027,trim,8,false);
        barrelMouth(behind,lip,.027,.009,trim,.009,8);
      }
    }else{
      const cap=[x,reach,z+.011];
      tube(nose,cap,r*.82,r*.69,steel,12,false);
      barrelMouth(nose,cap,r*.69,r*.25,trim,.032,12);
    }
    if(lv>=23){
      for(const yy of [.387,.464])cyl(x,yy,z+r*.88,.034,.039,trim,8,.026);
    }
    if(lv===23||lv===25){
      const side=x<.5?-1:1;
      const heel=[x+side*.041,.326,z+r*.61],cap=[x+side*.044,.561,z+r*.88];
      beam(heel,cap,.037,paint,6);
      beam(add(heel,[side*.020,0,.021]),add(cap,[side*.021,0,.025]),.013,trim,5);
    }
  }
  function machineGunFittings(fitting,top,w,front,steel,paint,trim){
    if(fitting==='box'||fitting==='louvers'){
      const x=.50+w*.40,side=facade('x',x+.102,.347),base=top-(lv<10?.165:.252);
      bevel(x,.321,base,.108,.188,.153,tint(steel,.93),.018);
      if(fitting==='box'){
        side.slab(.018,base+.112,.134,.035,.014,trim);
        side.slab(.067,base+.058,.038,.050,.019,paint);
      }else{
        for(let i=0;i<4;i++)side.slab(i*.036,base+.028,.015,.086,.021,trim);
      }
      return;
    }
    if(fitting==='loops'||fitting==='rail'||fitting==='rack'){
      const r=w*(fitting==='rack'?.295:.266),a=.5-r,b=.5+r,near=fitting==='loops'?.290:.362;
      const h=top+(lv<10?.046:.065);
      const loops=fitting==='loops'?[a,b]:[b];
      for(const x of loops){
        beam([x,near,top-.025],[x,near,h],.016,steel,6);
        beam([x,near,h],[x,near+.163,h],.018,trim,6);
        beam([x,near+.163,h],[x,near+.163,top-.020],.016,steel,6);
      }
      if(fitting==='rack')bevel(a-.039,near-.014,top-.008,.093,.182,.067,tint(paint,.93),.012);
      return;
    }
    if(fitting==='vent'){
      const y=lv<10?.336:.279;
      bevel(.366,y,top-.011,.261,.151,.056,steel,.014);
      for(let i=0;i<4;i++)box(.405+i*.050,y+.033,top+.041,.019,.082,.010,trim);
      return;
    }
    if(fitting==='port'||fitting==='signal'){
      bevel(.382,.309,top-.005,.225,.167,.051,steel,.018);
      const blue=lv>=20?'#84b7ad':'#a1bcb0';
      bevel(.423,.340,top+.041,.139,.089,.039,blue,.013);
      if(fitting==='signal'){
        beam([.654,.337,top-.052],[.643,.329,top+.123],.013,trim,7);
        ellipsoid(.643,.329,top+.128,.028,.027,.033,'#eab96f',8,4);
      }
      return;
    }
    if(fitting==='shields'||fitting==='visor'){
      bevel(.5-w*.53,front-.146,top-.051,w*1.06,.157,.107,paint,.023);
      if(fitting==='visor')box(.390,front-.058,top+.014,.220,.065,.032,trim);
      return;
    }
    const r=fitting==='cupola'?.130:.091,y=fitting==='cupola'?.427:.373;
    cyl(.489,y,top-.006,r,.045,steel,12);
    cyl(.489,y,top+.035,r*.87,.043,paint,12,r*.73);
    beam([.489-r*.50,y,top+.073],[.489+r*.50,y,top+.073],.015,trim,5);
  }
  function flamethrowerProgression(){
    const [mount,profile,canisters,width,height,reach,detail]=flamethrowerLayouts[lv-1];
    const [foot,steel,copper,edge,bright]={
      field:['#777468','#586469','#a87154','#d29b6b','#c3ba9e'],
      iron: ['#686d66','#4f6066','#ac694f','#d49461','#b8c0af'],
      bed:  ['#616c6d','#4b606a','#a96753','#d39868','#b2c5c2'],
      rim:  ['#50636a','#3e5663','#a46a55','#d29563','#b1c5c2'],
      deck: ['#4d606b','#485965','#b27650','#dfa66d','#bdcac4'],
      alloy:['#425764','#455b6a','#bb8056','#ddaa75','#c2d1ce']
    }[mount];
    const grade=lv>20?.024:0,deck=flamethrowerMount(mount,grade,foot,steel,bright);
    const head=F.length,top=grade+height,low=deck+.062;
    cyl(.5,.5,deck,width*.348,.069,steel,16,width*.311);
    cyl(.5,.5,deck+.052,width*.324,.034,edge,16,width*.311);
    flamethrowerCase(profile,width,low,top,steel,copper,edge,bright);
    flamethrowerCanisters(canisters,deck,top,steel,copper,edge,bright);
    flamethrowerTrim(detail,width,low,top,steel,copper,edge,bright);
    const light=lv<10?['#ee993e','#ffcb6b']:['#56c2cd','#b8f3e4'];
    const emitters=lv>=22?[.399,.593]:[.483],emitterZ=low+(top-low)*.42;
    for(const x of emitters)flamethrowerEmitter(x,emitterZ,reach,steel,copper,bright,light);
    turnBuildingTop(head,-1.43+(options.yaw||0));
  }
  function flamethrowerMount(kind,z,foot,steel,bright){
    if(kind==='alloy'){
      const base=clippedRing(.085,.103,z,.830,.794,.186);
      const rim=clippedRing(.101,.117,z+.057,.798,.766,.169);
      const top=clippedRing(.149,.151,z+.112,.702,.698,.134);
      shellCourse(base,rim,foot);shellCourse(rim,top,steel,1.02);
      face(top,foot);
      cyl(.5,.5,z+.106,.312,.110,steel,16,.258);
      ring(.5,.5,z+.182,.291,.249,.023,bright,16);
      for(const [x,y] of [[.230,.232],[.773,.236],[.232,.769],[.769,.768]]){
        bevel(x-.040,y-.040,z+.071,.082,.087,.063,foot,.012);
        cyl(x,y,z+.129,.025,.023,bright,7);
      }
      if(lv>=23)for(const x of [.230,.621]){
        bevel(x,.806,z+.019,.149,.075,.079,steel,.013);
        box(x+.022,.851,z+.091,.102,.016,.014,bright);
      }
      return z+.214;
    }
    const [radius,sides,lip]={
      field:[.274,11,.044],iron:[.309,12,.052],bed:[.351,12,.074],
      rim:[.370,16,.085],deck:[.408,14,.071]
    }[kind];
    cyl(.5,.5,z,radius,lip,foot,sides,radius-.007);
    cyl(.5,.5,z+lip-.005,radius-.013,.067,steel,sides,radius-.064);
    cyl(.5,.5,z+lip+.057,radius-.070,.111-lip,foot,14,radius-.087);
    ring(.5,.5,z+.124,radius-.065,radius-.110,.023,bright,14);
    if(lv>=3){
      const pegs=kind==='deck'?[.18,1.48,2.85,4.73]:[.55,2.67,4.81];
      for(const at of pegs){
        const x=.5+Math.cos(at)*(radius-.024),y=.5+Math.sin(at)*(radius-.024);
        cyl(x,y,z+.022,lv>=13?.063:.052,lv>=18?.086:.065,foot,8,.044);
        cyl(x,y,z+(lv>=18?.109:.085),.025,.029,bright,7,.020);
      }
    }
    return z+.176;
  }
  function flamethrowerCase(profile,width,low,top,steel,copper,edge,bright){
    const round=profile==='kettle'||profile==='lidded',r=width*.5,h=top-low;
    if(round){
      cyl(.48,.469,low,r*.92,h*.188,steel,14,r);
      cyl(.48,.469,low+h*.183,r,h*.568,copper,16,r*.955);
      cyl(.48,.469,low+h*.744,r*1.029,h*.123,edge,16,r*1.037);
      cyl(.48,.469,low+h*.850,r*1.036,h*.150,steel,16,r*.886);
      cyl(.48,.469,top-.014,r*.669,.023,copper,12,r*.610);
      return;
    }
    const depth={cowl:.407,hood:.424,mantle:.498,gantry:.489,arc:.457,vault:.517}[profile];
    const x=.49-width*.5,y=.456-depth*.5;
    const setback=profile==='arc'?.093:profile==='hood'?.103:.041;
    const clip=(inset,height,corner,forward=0)=>
      clippedRing(x+inset,y+inset,height,width-2*inset,depth-2*inset+forward,corner);
    const heel=clip(.081,low,.095),body=clip(profile==='mantle'?0:.017,low+h*.301,.144);
    const collar=clip(0,low+h*.643,.159,.037),brim=clip(.009,low+h*.722,.153,.043);
    const lid=clip(setback,top,.099,.046);
    shellCourse(heel,body,steel);shellCourse(body,collar,copper);
    shellCourse(collar,brim,edge,.96);shellCourse(brim,lid,steel,1.06);
    face(lid,tint(steel,1.22));
    if(profile==='cowl'||profile==='gantry'){
      bevel(.314,.457,top-.020,.350,.196,.043,edge,.018);
      bevel(.334,.477,top+.019,.310,.155,.023,steel,.009);
    }
    if(profile==='mantle'||profile==='arc'||profile==='vault'){
      for(const side of [-1,1]){
        const x=.49+side*(r-.024);
        const y=profile==='arc'?.365:.412;
        const roof=[x,.545,low+h*.752],foot=[x-side*.028,y,low+h*.180];
        beam(foot,roof,.035,steel,6);
        beam(add(foot,[side*.018,.010,.013]),add(roof,[side*.018,.010,.004]),.016,bright,6);
        tube([x-side*.022,.548,low+h*.712],[x+side*.015,.548,low+h*.712],.033,.026,edge,7);
      }
    }
    if(profile==='vault'){
      bevel(x+.025,y+.108,top-.045,width-.050,depth*.60,.061,steel,.029);
      for(const side of [-1,1]){
        const xx=.49+side*(r-.118);
        bevel(xx-.047,.585,low+h*.353,.094,.137,.125,edge,.017);
        box(xx-.023,.706,low+h*.442,.046,.023,.041,bright);
      }
    }
    const front=y+depth-.037,f=facade('y',.49,front);
    f.slab(-.139,low+h*.166,.278,h*.251,.040,tint(steel,.87));
    f.slab(-.088,low+h*.246,.176,.020,.043,edge);
  }
  function flamethrowerCanisters(kind,deck,top,steel,copper,edge,bright){
    if(kind==='crossbar'||kind==='double'){
      const wide=lv>=23?.266:.242,band=kind==='double'?.084:.105;
      const z=top+(lv===25?.174:.115),y=lv>=23?.251:.222;
      for(const x of [.331,.638]){
        beam([x,.333,top-.124],[x,y,z-.053],.042,steel,6);
      }
      if(kind==='double'){
        for(const x of [.362,.639]){
          tube([x-.116,y+.039,z],[x+.116,y+.039,z],band,band,steel,12);
          for(const dir of [-1,1]){
            tube([x+dir*.103,y+.039,z],[x+dir*.135,y+.039,z],band*1.07,band*.92,copper,12);
          }
        }
      }else{
        tube([.49-wide,y,z],[.49+wide,y,z],band,band,steel,16);
        for(const dir of [-1,1]){
          tube([.49+dir*(wide-.043),y,z],[.49+dir*(wide+.022),y,z],band*1.10,band*.96,copper,16);
          tube([.49+dir*(wide+.022),y,z],[.49+dir*(wide+.037),y,z],band*.78,band*.70,edge,12);
        }
      }
      for(const x of [.371,.609]){
        const center=kind==='double'?y+.039:y;
        tube([x-.019,center,z],[x+.023,center,z],band*1.086,band*1.086,bright,12,false);
      }
      return;
    }
    const units=kind==='single'?[[.312,.263,.091,1]]:
      kind==='reserve'?[[.266,.280,.088,.96],[.495,.220,.060,.68]]:
      [[.270,.260,.093,kind==='tall'?1.28:1],[.493,.215,.081,kind==='tall'?1.16:.97]];
    for(const [x,y,r,scale] of units){
      const z=deck+.052,lid=z+(lv<5?.313:.354)*scale;
      beam([x,y+.026,z+.026],[x,.396,z+.049],r*.53,steel,7);
      cyl(x,y,z,r*.88,.049,steel,12);
      cyl(x,y,z+.044,r,lid-z-.055,copper,14,r*.95);
      cyl(x,y,z+.112,r*1.059,.038,steel,14);
      cyl(x,y,lid-.061,r*1.042,.039,edge,14);
      cyl(x,y,lid-.023,r*.97,.059,copper,14,r*.679);
      cyl(x,y,lid+.034,r*.53,.040,bright,10,r*.47);
      if(lv>=5)for(const offset of [-.023,.025]){
        cyl(x+offset,y,lid+.069,.014,.019,steel,7);
      }
    }
  }
  function flamethrowerTrim(detail,width,low,top,steel,copper,edge,bright){
    if(detail==='bolts'||detail==='hatch'){
      const radius=detail==='hatch'?width*.208:width*.171;
      cyl(.48,.501,top-.010,radius+.022,.035,edge,12);
      cyl(.48,.501,top+.024,radius,.037,copper,12,radius-.015);
      for(const x of [.48-radius*.55,.48+radius*.55])cyl(x,.501,top+.061,.015,.013,bright,6);
    }else if(detail==='handle'||detail==='brace'){
      const y=detail==='brace'?.515:.462,span=detail==='brace'?.169:.130;
      for(const x of [.49-span,.49+span])beam([x,y,top-.027],[x,y,top+.059],.024,steel,6);
      beam([.49-span,y,top+.059],[.49+span,y,top+.059],.027,edge,7);
    }else if(detail==='grille'||detail==='crown'){
      const w=detail==='crown'?.349:.243;
      bevel(.49-w/2,.418,top-.019,w,.196,.050,edge,.015);
      bevel(.513-w/2,.444,top+.027,w-.046,.142,.025,steel,.010);
      for(const y of [.467,.506,.544])box(.523-w*.5,y,top+.050,w-.067,.016,.010,bright);
      if(detail==='crown')bevel(.430,.571,top+.029,.124,.067,.034,'#76bac0',.012);
    }else{
      const fins=detail==='fins',span=width*.49;
      for(const x of [.49-span,.49+span-.051]){
        bevel(x,.362,low+.098,.058,.221,.115,steel,.010);
        for(const y of [.390,.451,.511])box(x-.006,y,low+.138,.066,.022,fins?.122:.063,fins?edge:bright);
      }
    }
  }
  function flamethrowerEmitter(x,z,reach,steel,copper,bright,[glow,light]){
    const twin=lv>=22,r=twin?.075:lv<5?.066:.087;
    const start=[x,.565,z+.050],heel=[x,reach-.112,z+.012],tip=[x,reach-.018,z-.044];
    tube(start,heel,r*1.16,r,steel,12);
    tube(add(heel,[0,-.024,.010]),add(heel,[0,.019,-.009]),r*1.22,r*1.14,copper,12);
    tube(heel,tip,r*.95,r*.79,bright,12,false);
    barrelMouth(heel,tip,r*.79,r*.21,steel,.040,12);
    // A small game-art glow sits at the lip and turns with the casing.
    const root=[x,reach-.039,z-.042],bulb=[x,reach+.008,z-.052],spark=[x-.012,reach+.053,z+.021];
    tube(root,bulb,r*.44,r*.54,glow,10,false);
    tube(bulb,spark,r*.54,.007,light,10,true);
  }
  function rocketLauncherProgression(){
    const level=Math.min(lv,rocketLauncherLayouts.length);
    const [mount,enclosure,pattern,width,reach,height,fitting]=rocketLauncherLayouts[level-1];
    const [foot,steel,paint,trim]={
      skids: ['#9a8666','#505f62','#b9894a','#dec38e'],
      tripod:['#7d8070','#4e6368','#b68d50','#d5bd86'],
      stone: ['#918e79','#4b6871','#447d7a','#d8b372'],
      ring:  ['#647779','#476068','#367b80','#d6a95d'],
      deck:  ['#526b74','#415c69','#397787','#dfac68']
    }[mount];
    const deck=rocketLauncherMount(mount,foot,steel,trim),head=F.length;
    const rear=.43+(level%3)*.020,packDepth=reach-rear-.29;
    const hub=deck+.118,base=height-.254,top=height+.219;
    cyl(1,1,deck,.265+width*.06,.086,steel,16,.248+width*.06);
    ring(1,1,deck+.068,.284+width*.06,.232+width*.06,.029,level<8?trim:'#8faaa8',16);
    for(const x of [1-width*.29,1+width*.29]){
      beam([1+(x-1)*.58,1.07,hub-.025],[x,.91,base+.071],.086,steel,8);
      tube([x-.069,.91,base+.056],[x+.071,.91,base+.056],.153,.139,paint,12);
      tube([x+.066,.91,base+.056],[x+.090,.91,base+.056],.080,.063,trim,9);
    }
    if(enclosure==='open'){
      bevel(1-width*.37,rear-.029,base-.037,width*.74,packDepth+.033,.172,steel,.035);
      for(const x of [1-width*.38,1+width*.31]){
        bevel(x,rear,base+.047,.083,packDepth,.109,trim,.019);
      }
    }else if(enclosure==='split'){
      const gap=width*.30;
      for(const x of [1-gap,1+gap])rocketPack(x,rear,width*.417,packDepth,base,top+(x>1?.028:0),paint,steel,trim,'shell');
      bevel(1-width*.19,.68,base+.015,width*.38,.474,.172,steel,.034);
    }else rocketPack(1,rear,width*.90,packDepth,base,top,paint,steel,trim,enclosure);

    const pods=rocketPodPatterns[pattern],radius={triad:.153,offset:.150,four:.142,rise:.125,drop:.128,six:.119,banks:.117,eight:.106}[pattern];
    for(const [i,[offset,lift]] of pods.entries()){
      const x=1+offset*width,z=height+lift;
      const tip=reach-(i%3)*.024+(enclosure==='split'&&x>1?.017:0);
      rocketPod(x,rear,tip,z,radius,steel,paint,trim,i);
    }
    rocketLauncherFittings(fitting,width,rear,packDepth,base,top,paint,steel,trim);
    turnBuildingTop(head,-.26+(options.yaw||0));
  }
  function rocketLauncherMount(style,foot,steel,trim){
    if(style==='skids'){
      const spread=lv===1?.259:.302;
      for(const x of [1-spread,1+spread]){
        bevel(x-.112,.34,0,.224,1.30,.118,foot,.034);
        for(const y of [.470,1.523])cyl(x,y,.118,.041,.029,trim,8);
      }
      bevel(.617,.655,.088,.766,.690,.112,steel,.037);
      cyl(1,1,.188,.366,.082,foot,13,.320);
      return .270;
    }
    if(style==='tripod'){
      cyl(1,1,0,.475,.115,foot,12,.428);
      cyl(1,1,.104,.392,.175,steel,14,.329);
      for(const angle of [.34,2.38,4.47]){
        const span=lv===3?.679:.759,x=1+Math.cos(angle)*span,y=1+Math.sin(angle)*span;
        beam([1,1,.223],[x,y,.114],.100,foot,7);
        bevel(x-.097,y-.103,.008,.194,.206,.130,steel,.032);
        cyl(x,y,.139,.047,.033,trim,9);
      }
      return .279;
    }
    const radius=style==='stone'?.563:style==='ring'?.605:.629;
    const outer=style==='stone'?.695:style==='ring'?.742:.676;
    cyl(1,1,0,outer,.092,foot,style==='stone'?12:16,outer-.031);
    cyl(1,1,.087,outer-.035,.049,style==='stone'?foot:steel,16,radius+.015);
    cyl(1,1,.127,radius,.078,steel,16,radius-.033);
    ring(1,1,.202,radius-.036,radius-.104,.036,style==='stone'?trim:'#829b9a',16);
    cyl(1,1,.205,radius-.102,.102,steel,16,radius-.176);
    if(style==='deck'){
      for(const x of [.35,1.65])for(const y of [.42,1.58]){
        const at=[x,y,.117],joint=[1+(x-1)*.55,1+(y-1)*.55,.165];
        beam(joint,at,.098,steel,7);
        bevel(x-.117,y-.107,.008,.234,.214,.090,foot,.025);
        bevel(x-.086,y-.070,.084,.172,.140,.062,trim,.022);
        cyl(x,y,.144,.039,.029,steel,8);
      }
      for(const x of [.694,1.118])bevel(x,1.541,.021,.117,.245,.082,steel,.014);
    }else{
      const angles=style==='stone'?[.49,2.58,4.68]:[.52,2.09,3.68,5.25];
      for(const angle of angles){
        const x=1+Math.cos(angle)*outer*.93,y=1+Math.sin(angle)*outer*.93;
        bevel(x-.088,y-.085,.033,.176,.170,.114,steel,.026);
        cyl(x,y,.144,.035,.023,trim,8);
      }
    }
    return .307;
  }
  function rocketPack(cx,y,w,d,base,top,paint,steel,trim,enclosure){
    const inset=enclosure==='wedge'?.081:.049;
    const bottom=clippedRing(cx-w/2,y,base,w,d,.095);
    const body=clippedRing(cx-w/2,y,top-.104,w,d,.091);
    const lid=clippedRing(cx-w/2+inset,y+.028,top,w-2*inset,d-.053,.072);
    shellCourse(bottom,body,steel);
    shellCourse(body,lid,paint,.96);
    face(lid,tint(paint,1.13));
    for(const side of [-1,1]){
      const x=cx+side*(w*.5-.053);
      bevel(x-.035,y+.047,base+.069,.070,d-.086,.086,trim,.020);
      beam([x,y+.073,top-.067],[x,y+d-.085,top-.065],.027,paint,6);
      const flank=cx+side*(w*.5+.006),panelY=y+.092,panelZ=base+.181;
      bevel(flank-(side<0?.033:0),panelY,panelZ,.037,d*.644,.147,tint(steel,.70),.018);
      for(let i=0;i<4;i++){
        const relief=panelY+.034+i*d*.139;
        beam([flank+side*.023,relief,panelZ+.032],[flank+side*.023,relief+.024,panelZ+.113],.014,trim,5);
      }
      for(const end of [y+.038,y+d-.064])nail(flank,end,top-.158,.021,'#bac5af');
    }
    bevel(cx-w*.29,y-.028,base+.108,w*.58,.066,.124,paint,.018);
  }
  function rocketPod(x,rear,reach,z,r,steel,paint,trim,slot){
    const start=[x,rear,z-.178],end=[x,reach,z],along=t=>add(start,mul(sub(end,start),t));
    tube(start,along(.134),r*.92,r*1.08,steel,12);
    tube(along(.132),along(.751),r*1.04,r*.96,paint,12,false);
    const hoop=slot%2===0?.29:.415;
    tube(along(hoop),along(hoop+.069),r*1.11,r*1.08,trim,12,false);
    tube(along(.748),along(.919),r*.99,r*.86,steel,12,false);
    tube(along(.918),end,r*.93,r*.89,trim,12,false);
    barrelMouth(start,end,r*.89,r*.19,steel,.069,12);
    // Amber inset covers make the individual pods legible at village scale.
    tube(along(.960),along(.981),r*.51,r*.46,slot%2?'#da8a38':'#f0ab54',10);
  }
  function rocketLauncherFittings(kind,w,y,d,base,top,paint,steel,trim){
    const rear=y+.157,center=y+d*.46;
    if(kind==='holding bars'||kind==='strap saddle'||kind==='struts'||kind==='clamps'||kind==='shields'){
      const shield=kind==='shields',height=shield?.289:kind==='clamps'?.185:.145;
      for(const side of [-1,1]){
        const x=1+side*w*.467;
        bevel(x-.052,center-.130,base+.026,.104,shield?.372:.248,height,shield?paint:trim,.029);
        beam([x,center-.089,base+.037],[x,center+.076,base+height+.102],.039,steel,7);
        nail(x,center+.114,base+height+.044,.026,trim);
      }
    }else if(kind==='counterweight'){
      bevel(.724,y-.120,base-.035,.553,.209,.237,trim,.040);
      bevel(.794,y-.109,base+.171,.398,.129,.056,steel,.022);
      for(const x of [.757,1.242]){
        beam([x,y-.071,base+.164],[x,y+.114,base+.323],.047,steel,8);
        cyl(x,y+.082,base+.273,.059,.071,trim,9);
      }
    }else if(kind==='hood'||kind==='hatch'||kind==='louvers'||kind==='twin grilles'){
      const hatch=kind==='hatch',twin=kind==='twin grilles',panelWidth=hatch?.429:.510;
      bevel(1-panelWidth/2,rear-.058,top-.033,panelWidth,.257,.083,trim,.027);
      bevel(1-panelWidth*.38,rear-.024,top+.044,panelWidth*.76,.181,.027,steel,.012);
      if(hatch){
        beam([.889,rear+.129,top+.066],[1.108,rear+.129,top+.066],.017,trim,6);
      }else for(let i=0;i<(twin?6:4);i++){
        box(1-panelWidth*.31+i*(twin?.056:.079),rear+.002,top+.071,.029,.126,.013,paint);
      }
    }else{
      const crown=kind==='crown',two=kind==='twin optics'||crown,high=kind==='signal'?top+.231:top+.139;
      const panelWidth=crown?.676:kind==='twin optics'?.528:.386;
      bevel(1-panelWidth*.50,rear-.029,top-.028,panelWidth,.292,crown?.166:.093,paint,.032);
      for(const x of two?[.809,1.191]:[.988]){
        const scopeZ=high+(crown?.058:0);
        cyl(x,rear+.086,top+.055,.074,scopeZ-top-.055,steel,10,.063);
        tube([x,rear+.084,scopeZ],[x,rear+.208,scopeZ+.024],.063,.072,trim,10);
        tube([x,rear+.200,scopeZ+.021],[x,rear+.233,scopeZ+.029],.051,.043,'#8cc6be',10);
      }
      if(kind==='signal'){
        beam([1.148,rear+.059,top+.013],[1.196,rear+.052,top+.292],.019,steel,6);
        beam([1.143,rear+.052,top+.278],[1.248,rear+.052,top+.278],.020,trim,6);
      }
      if(kind==='bridge'||crown)for(const x of [.738,1.164]){
        bevel(x,rear+.068,top+(crown?.121:-.032),.104,.217,.074,trim,.018);
      }
    }
  }
  function empLauncherProgression(){
    const [r,z,mount,cells,housing]=empLauncherLayouts[Math.min(lv,empLauncherLayouts.length)-1];
    const slate='#3d515a',teal='#356f74',steel='#72938e',copper='#ba7647',brass='#e4b079';
    const light='#66dfd9',glass='#298f98',dark='#24414c';
    const deck=empLauncherMount(mount,slate,steel,copper,teal);
    const head=F.length;
    cyl(.5,.5,deck,.140,.056,slate,12,.129);
    ring(.5,.5,deck+.042,.136,.114,.023,brass,12);
    for(const side of [-1,1]){
      const x=.5+side*r*.88;
      beam([.5+side*.106,.51,deck+.042],[x,.514,z-.054],.060,teal,6);
      tube([x-.034,.51,z-.053],[x+.034,.51,z-.053],.079,.079,steel,10);
      nail(x+side*.036,.513,z-.053,.032,brass);
    }

    const rear=[.5,.360,z-.053],front=[.5,.714+lv*.007,z+.022],axis=norm(sub(front,rear));
    const along=t=>add(rear,mul(sub(front,rear),t));
    const across=[1,0,0],up=cross(across,axis);
    const radial=(t,dist,angle)=>add(along(t),add(mul(across,dist*Math.cos(angle)),mul(up,dist*Math.sin(angle))));
    // A split copper yoke wraps around the teal ceramic housing.
    tube(along(-.11),along(.22),r*.57,r*.79,slate,10);
    tube(along(.20),along(.86),r*.81,r*.98,teal,10);
    for(const angle of [0,.69,1.38,2.06,2.75,3.44,5.56]){
      const points=[radial(.12,r*.74,angle),radial(.37,r*1.07,angle),radial(.67,r*1.11,angle),radial(.83,r,angle)];
      for(let i=1;i<points.length;i++)beam(points[i-1],points[i],.032,copper,5);
      beam(points[1],points[2],.020,brass,5);
    }
    tube(along(.84),along(1.01),r*1.05,r*.97,slate,12);
    tube(along(.99),along(1.073),r*.91,r*.86,housing==='open'?brass:steel,12);
    tube(along(1.069),along(1.096),r*.71,r*.69,dark,8);
    tube(along(1.096),along(1.15),r*.57,r*.48,glass,6,false);
    // Six facets converge on the luminous focus of the projector.
    for(let i=0;i<6;i++){
      const a=i*PI/3,b=(i+1)*PI/3;
      face([radial(1.15,r*.48,a),radial(1.15,r*.48,b),along(1.205)],tint(light,i%2?.86:1.10));
    }
    for(const angle of [0,2*PI/3,4*PI/3]){
      tube(radial(1.072,r*.78,angle),radial(1.11,r*.78,angle),.020,.015,brass,6);
    }

    const powerCells=[[.361,.385,.138],[.627,.378,.154],[.500,.319,.203],[.697,.452,.073]];
    for(const [x,y,height] of powerCells.slice(0,cells)){
      const foot=[x,y,z-.047],tip=[x+(x-.5)*.22,y-.077,z+height];
      const mid=add(foot,mul(sub(tip,foot),.34)),neck=add(foot,mul(sub(tip,foot),.79));
      tube(foot,mid,.059,.057,slate,9);
      tube(mid,neck,.058,.047,lv<6?copper:glass,9);
      tube(neck,tip,.055,.033,brass,9);
      beam(foot,[x,.474,z-.119],.025,dark,6);
    }
    if(housing!=='open')for(const side of [-1,1]){
      const x=.5+side*r*1.02;
      bevel(x-.048,.519,z-.163,.096,.229,.129,teal,.018);
      for(const y of [.567,.628,.689])box(x-.041,y,z-.034,.082,.022,.013,light);
      if(housing==='shields')continue;
      beam([x,.517,z+.033],[x,.685,z+.138],.040,steel,6);
      beam([x,.685,z+.138],[.5+side*r*.7,.769,z+.177],.035,copper,6);
      bevel(x-.041,.744,z+.010,.083,.107,.081,slate,.021);
    }
    if(housing==='crown'){
      const arc=[radial(.67,r*1.02,.43),radial(.70,r*1.32,1.10),radial(.70,r*1.32,2.05),radial(.67,r*1.02,2.72)];
      for(let i=1;i<arc.length;i++)beam(arc[i-1],arc[i],.040,teal,6);
      nail(.5,.557,z+r*1.27,.038,light);
    }
    turnBuildingTop(head,-.59+(options.yaw||0));
  }
  function empLauncherMount(mount,slate,steel,copper,teal){
    if(mount==='skids'){
      for(const x of [.267,.598])bevel(x,.208,0,.135,.584,.082,copper,.024);
      bevel(.268,.323,.064,.465,.354,.104,slate,.025);
      return .168;
    }
    const deck=mount==='deck',pads=deck?[[.211,.224],[.789,.224],[.211,.776],[.789,.776]]:
      [[.5,.204],[.219,.694],[.781,.694]];
    cyl(.5,.50,0,deck?.338:.281,.081,slate,deck?12:9);
    for(const [x,y] of pads){
      beam([.5,.5,.145],[x,y,.103],.066,slate,6);
      bevel(x-.084,y-.080,0,.168,.160,.088,steel,.023);
      cyl(x,y,.088,.029,.025,copper,8);
    }
    cyl(.5,.5,.067,.239,.129,teal,12,.187);
    ring(.5,.5,.17,.204,.170,.028,copper,12);
    return .197;
  }
  function landMine(){
    const foot=clippedRing(.230,.246,0,.540,.508,.144);
    const rim=clippedRing(.210,.222,.045,.580,.556,.160);
    const top=clippedRing(.263,.270,.115,.474,.460,.127);
    shellCourse(foot,rim,'#364943');
    shellCourse(rim,top,'#608052');
    face(top,'#84a261');

    const slate='#374854',amber='#ffb63d';
    cyl(.484,.480,.114,.153,.033,slate,8,.139);
    cyl(.484,.480,.147,.114,.038,'#dd8337',4,.085);
    cyl(.484,.480,.184,.085,.018,amber,4,.058);
    face([[.484,.431,.203],[.527,.479,.203],[.484,.480,.205]],'#ffe6a0');
    for(const [x,y] of [[.335,.350],[.650,.353],[.648,.630],[.332,.630]]){
      cyl(x,y,.115,.024,.016,'#495952',6);
    }
    for(const x of [.422,.548]){
      beam([x,.734,.095],[x,.762,.066],.014,'#bbc48b',4);
    }
  }
  function antiTankMine(){
    const base=clippedRing(.147,.170,0,.706,.660,.156);
    const rim=clippedRing(.134,.153,.059,.732,.694,.166);
    const shoulder=clippedRing(.170,.181,.116,.660,.638,.150);
    const lid=clippedRing(.218,.222,.170,.564,.552,.131);
    shellCourse(base,rim,'#3d484e');
    shellCourse(rim,shoulder,'#863f38');
    shellCourse(shoulder,lid,'#be6652',.98);
    face(lid,'#c67a5d');

    for(const [x,y] of [[.235,.284],[.649,.284],[.235,.625],[.649,.625]]){
      bevel(x,y,.128,.116,.095,.080,'#546169',.021);
      cyl(x+.058,y+.048,.207,.024,.011,'#9b9e93',7);
    }
    bevel(.314,.368,.166,.372,.257,.057,'#91483c',.032);
    bevel(.343,.390,.209,.314,.209,.031,'#3c4c53',.014);
    for(const [x,length] of [[.390,.128],[.525,.085]]){
      bevel(x,.426,.238,.070,length,.031,'#ffb94c',.010);
    }
    for(const x of [.425,.507]){
      beam([x,.742,.161],[x,.777,.124],.015,'#e7c698',4);
    }
  }
  function empMine(){
    const bronze='#97653c',brass='#c99a61',slate='#394b55',teal='#2c879a';
    cyl(.5,.5,0,.279,.047,slate,10,.300);
    cyl(.5,.5,.046,.301,.040,bronze,10);
    cyl(.5,.5,.085,.300,.046,brass,10,.239);
    cyl(.5,.5,.130,.151,.045,slate,10,.148);
    ring(.5,.5,.167,.150,.117,.021,teal,10);

    // The stylized crystal is a bright, faceted silhouette above the cradle.
    const point=(i,r,z)=>[.5+r*Math.cos(i*PI/3+.18),.5+r*Math.sin(i*PI/3+.18),z];
    const faces=['#6be4ff','#cafaff','#8ceaff','#49bcf1','#309dcf','#52cee9'];
    for(let i=0;i<6;i++){
      const next=(i+1)%6,color=faces[i];
      face([point(i,.087,.171),point(next,.087,.171),point(next,.126,.265),point(i,.126,.265)],tint(color,.87));
      face([point(i,.126,.265),point(next,.126,.265),point(next,.068,.354),point(i,.068,.354)],color);
    }
    face(faces.map((_,i)=>point(i,.068,.354)),'#dcffff');
    for(const angle of [.30,2.38,4.48]){
      const at=(r,z)=>[.5+r*Math.cos(angle),.5+r*Math.sin(angle),z];
      const foot=at(.231,.115);
      cyl(foot[0],foot[1],foot[2],.045,.036,bronze,8,.039);
      beam(foot,at(.178,.215),.035,brass,6);
      beam(at(.178,.215),at(.142,.239),.028,slate,6);
      nail(...at(.186,.207),.020,'#7fe6ef');
    }
  }
  function goldStorageProgression(){
    const layouts=[
      ['flat',    1.04,.83,.54,'cedar',     'runners'],
      ['pitched', 1.15,.93,.58,'cedar',     'sleeve'],
      ['coffer',  1.20,.98,.65,'oak',       'corner shoes'],
      ['flat',    1.29,1.03,.74,'oak',      'hinges'],
      ['shoulder',1.25,1.08,.79,'ironwood', 'sill'],
      ['buttress',1.33,1.13,.91,'ironwood', 'stone piers'],
      ['shoulder',1.39,1.08,.96,'limestone','deposit tray'],
      ['buttress',1.36,1.18,1.02,'limestone','lintel'],
      ['hull',    1.34,1.16,1.04,'bronze',  'door collar'],
      ['crown',   1.40,1.16,1.08,'bronze',  'split crown'],
      ['hull',    1.45,1.18,1.10,'steel',   'roof grille'],
      ['drum',    1.39,1.20,1.09,'steel',   'hoops'],
      ['shoulder',1.46,1.12,1.16,'steel',   'bullion drawer'],
      ['stepped', 1.43,1.25,1.21,'bronze',  'roof ribs'],
      ['crown',   1.46,1.18,1.23,'naval',   'piston locks'],
      ['drum',    1.43,1.25,1.18,'naval',   'roof grille'],
      ['hull',    1.47,1.19,1.26,'naval',   'return pipes'],
      ['stepped', 1.43,1.24,1.29,'naval',   'saddle'],
      ['shoulder',1.48,1.17,1.32,'enamel',  'bullion drawer'],
      ['drum',    1.48,1.25,1.27,'enamel',  'door collar'],
      ['crown',   1.47,1.21,1.33,'enamel',  'twin vents'],
      ['hull',    1.49,1.25,1.39,'enamel',  'piston locks'],
      ['stepped', 1.48,1.28,1.40,'slate',   'return pipes'],
      ['drum',    1.52,1.27,1.36,'slate',   'saddle'],
      ['crown',   1.51,1.29,1.46,'slate',   'split crown']
    ];
    const [profile,w,d,h,material,fitting]=layouts[lv-1];
    const [wall,roof,frame,badge]={
      cedar:['#956337','#ce9448','#8a5d34','#e9b760'],
      oak:['#9e6f42','#c1904f','#55635f','#ecc27a'],
      ironwood:['#a27b49','#bc9553','#69726a','#ffd084'],
      limestone:['#ae9b78','#a39568','#686f65','#edbe68'],
      bronze:['#967442','#bc9855','#525b58','#ffcd6f'],
      steel:['#7f8170','#a48f5d','#535f60','#edba75'],
      naval:['#637d7a','#5f8582','#495d64','#e6b866'],
      enamel:['#668b87','#568781','#445b65','#ffcf72'],
      slate:['#52686c','#3e6b76','#394e56','#f4c16b']
    }[material];
    const x=1-w/2,y=.30+(1.15-d)*.21,front=y+d,right=x+w;
    const z=lv<=2?.092:.145;
    if(lv<=2){
      for(const xx of [x+.11,right-.249])bevel(xx,y-.033,0,.139,d+.101,z+.018,'#866039',.029);
      bevel(x-.028,y-.026,z-.029,w+.053,d+.055,.098,wall,.028);
    }
    if(lv<=4)goldStrongbox(x,y,z,w,d,h,profile,wall,roof,frame,badge);
    else goldVault(x,y,z,w,d,h,profile,wall,roof,frame,badge);
    goldVaultFittings(fitting,x,y,z,w,d,h,frame,badge);

    const sealHeight=z+h*.43,sealY=y+d*.643;
    const sealDepth=lv>=5&&profile==='buttress'?.041:.017;
    const seal=facade('x',right-sealDepth,sealY-.172);
    const stamp=[[0,-.058],[.064,-.119],[.29,-.119],[.369,-.055],
      [.367,.064],[.281,.124],[.078,.124],[0,.061]];
    for(const [factor,depth,color] of [[1,.038,frame],[.88,.053,badge],[.71,.057,'#494639']])
      face(stamp.map(([u,v])=>seal.p(.184+(u-.184)*factor,sealHeight+v*factor,depth)),color);
    for(const [u,v] of [[.091,-.046],[.186,-.046],[.139,.014]]){
      face([[0,0],[.083,0],[.070,.049],[.013,.049]].map(([a,b])=>seal.p(u+a,sealHeight+v+b,.063)),badge);
    }

    const pileY=Math.min(front+.158,1.776);
    coins(x+.172,pileY+.080,0,lv<=3?2:3,.065);
    coins(x+.317,pileY+.145,0,1,.063);
    coins(x+.384,pileY-.013,0,lv<=4?3:4,.067);
    if(lv>=5){
      for(const [dx,dy,dz] of [[.058,-.600,.006],[.063,-.477,.006],[.066,-.540,.080]])
        slopedCourse(right+dx,y+d+dy,dz,.142,.103,.072,.021,'#e2ae39');
    }
    if(lv>=21){
      const status=facade('y',x+.15,front);
      status.slab(0,h*.56+z,.16,.079,.046,frame,.037);
      status.quad(.027,h*.56+z+.019,.106,.030,'#acd9be',.087);
    }
  }

  function goldStrongbox(x,y,z,w,d,h,profile,wood,lid,metal,brass){
    const right=x+w,front=y+d,top=z+h;
    solidBox(x,y,z,w,d,h-.055,tint(wood,.69));
    for(const [side,along,span] of [['x',facade('x',right,y),d],['y',facade('y',x,front),w]]){
      const count=side==='x'?4:5;
      for(let i=0;i<count;i++){
        const width=span/count,u=i*width+.006,col=tint(wood,.86+rnd(i,lv+span)*.36);
        along.slab(u,z+.077,width-.013,h-.167,.022,col);
        for(let grain=0;grain<2;grain++){
          const start=z+.120+rnd(i,grain+lv)*.07;
          along.quad(u+.036+grain*.047,start,.011,h*.306,tint(col,grain?.83:1.18),.026);
        }
      }
      for(const base of [z+.045,top-.108])along.slab(-.017,base,span+.036,.067,.058,metal);
      for(const u of [-.026,span-.064]){
        along.slab(u,z+.035,.092,h-.035,.067,metal);
        for(const j of [.20,.80]){
          const p=along.p(u+.046,z+j*h,.070);
          tube(p,add(p,side==='x'?[.017,0,0]:[0,.017,0]),.022,.017,brass,8);
        }
      }
    }

    const rise=profile==='flat'?0:profile==='pitched'?.113:.072;
    const rim=clippedRing(x-.057,y-.057,top-.036,w+.114,d+.114,.054);
    const panel=clippedRing(x-.045,y-.045,top+.046,w+.09,d+.09,.047)
      .map(([xx,yy,zz])=>[xx,yy,zz+rise*(1-(yy-y+.045)/(d+.09))]);
    shellCourse(rim,panel,lid);
    face(panel,tint(lid,.77));
    const p=(u,v)=>[x+w*u,y+d*v,top+.043+rise*(1-(d*v+.045)/(d+.09))];
    const boards=lv<=2?5:6;
    for(let i=0;i<boards;i++)
      roofTile(p,i/boards+.006,(i+1)/boards-.008,.038,.96,tint(lid,.92+rnd(i,lv)*.23));
    if(profile==='coffer'){
      for(const u of [.235,.742])beam(add(p(u,.066),[0,0,.046]),add(p(u,.934),[0,0,.046]),.043,metal,4);
    }else{
      const raised=(u,v)=>add(p(u,v),[0,0,.048]);
      beam(raised(.14,.78),raised(.79,.18),.041,lv===1?'#a6743b':metal,4);
      for(const [u,v] of [[.14,.78],[.79,.18]])cyl(...raised(u,v),.024,.019,brass,8);
    }
    const lock=facade('y',x+w*.47,front);
    lock.slab(-.109,z+h*.33,.21,.230,.057,'#554d3d',.031);
    lock.slab(-.073,z+h*.47,.135,h*.46,.075,metal,.044);
    lock.slab(-.092,z+h*.328,.166,.128,.079,brass,.070);
    lock.quad(-.016,z+h*.39,.030,.062,'#554633',.151);
  }

  function goldVault(x,y,z,w,d,h,profile,wall,roof,frame,brass){
    const crown={
      shoulder:[[.57,1,1,.104],[.76,.94,.93,.105],[1,.69,.74,.100]],
      buttress:[[.48,1,1,.072],[.72,.84,.95,.066],[1,.79,.83,.079]],
      hull:[[.58,1,1,.145],[.73,1,.98,.164],[.90,.87,.88,.199],[1,.71,.70,.177]],
      crown:[[.56,1,1,.151],[.66,1,1,.155],[.82,.75,.77,.143],[1,.55,.59,.141]],
      drum:[[.49,1,1,.217],[.65,.98,.98,.239],[.87,.86,.88,.292],[1,.68,.74,.162]],
      stepped:[[.60,1,1,.101],[.71,.96,.95,.144],[.74,.75,.78,.112],[1,.69,.70,.120]]
    }[profile];
    const section=profile==='drum'?roundedRing:clippedRing;
    const side=profile==='drum'?3:2,frontPanel=profile==='drum'?7:4;
    const ringAt=(height,width,depth,cut)=>{
      const offset=profile==='stepped'&&height>=.74?.089:0;
      return section(x+(1-width)*w/2+offset,y+(1-depth)*d/2-offset,z+height*h,width*w,depth*d,cut);
    };
    const low=ringAt(0,.96,.96,.087),foot=ringAt(.095,1.025,1.023,.128);
    shellCourse(low,foot,frame);
    face(low,tint(frame,.64));
    let last=foot;
    for(const [i,course] of crown.entries()){
      const edge=ringAt(...course);
      shellCourse(last,edge,i===0?wall:i===1?frame:roof);
      if(i===0)goldArmorPanels(last,edge,side,lv<11?3:2,wall,frame,lv>=7);
      if(i===1)for(const j of [side,frontPanel])beam(edge[j],edge[j+1],.024,lv<=8?frame:brass,6);
      if(i===crown.length-1){
        goldArmorPanels(last,edge,side,2,roof,lv<=8?frame:brass,lv>=7);
        if(lv>=9)goldArmorPanels(last,edge,frontPanel,profile==='stepped'?2:3,roof,brass,true);
      }
      last=edge;
    }
    face(last,tint(roof,1.19));
    const front=y+d;
    if(lv<9){
      const back=y+d*.30,deck=last[0][2];
      for(let i=0;i<4;i++){
        const yy=back+i*d*.101,span=w*(profile==='buttress'?.64:.57);
        bevel(x+(w-span)/2,yy,deck-.001,span,d*.092,.026,tint(roof,.88+rnd(i,lv)*.29),.011);
      }
      const lintel=facade('y',x+w*.47,front);
      lintel.slab(-.277,z+.037,.574,h*.58,.106,frame,-.008);
      lintel.slab(-.220,z+.077,.458,h*.465,.039,lv===5?tint(wall,1.10):'#a19377',.104);
      for(const u of [-.137,.005,.147])lintel.quad(u,z+.081,.014,h*.445,tint(frame,.78),.146);
      for(const zz of [z+.155,z+h*.463])lintel.slab(-.26,zz,.526,.057,.064,frame,.112);
      lintel.slab(-.052,z+h*.27,.125,.129,.075,brass,.151);
      lintel.quad(-.002,z+h*.295,.033,.061,'#50453a',.228);
      return;
    }
    const doorX=x+w*(lv===13||lv===19?.411:.468),doorZ=z+h*.344,r=.252+(lv-9)*.004,portal=lv>=17?.139:.104;
    slopedCourse(doorX-r-.091,front-.118,z+.006,(r+.091)*2,.225,h*.72,.052,frame);
    const collar=[doorX,front+portal-.058,doorZ],edge=[doorX,front+portal+.028,doorZ];
    const disk=add(edge,[0,.035,0]);
    tube(collar,edge,r+.071,r+.046,frame,18);
    tube(edge,disk,r+.039,r+.011,brass,18);
    tube(disk,add(disk,[0,.035,0]),r*.958,r*.903,lv<=14?'#97a5a2':'#829a9d',20);
    const hub=add(disk,[0,.069,0]);
    tube(add(hub,[0,-.036,0]),hub,r*.39,r*.327,frame,12);
    const dial=add(hub,[0,.022,0]);
    tube(hub,dial,r*.243,r*.210,brass,12);
    for(let i=0;i<6;i++){
      const a=(i+.5)*PI/3,offset=[Math.cos(a)*(r+.026),.003,Math.sin(a)*(r+.026)];
      const p=add(disk,offset);
      if(lv>=17&&i%2===0){
        const inner=add(disk,[Math.cos(a)*r*.790,.035,Math.sin(a)*r*.790]);
        beam(add(p,[0,.031,0]),inner,.034,frame,6);
        tube(inner,add(inner,[0,.037,0]),.027,.022,brass,9);
      }else tube(p,add(p,[0,.020,0]),.018,.017,'#d4ceaf',7);
    }
    for(let i=0;i<3;i++){
      const a=PI*(i*2/3+(lv%3)*.18),u=Math.cos(a),v=Math.sin(a);
      const handle=[doorX+u*r*.704,dial[1],doorZ+v*r*.704];
      beam(dial,handle,.021,brass,8);
      tube(handle,add(handle,[0,.020,0]),.026,.021,frame,9);
    }
  }

  function goldArmorPanels(lower,upper,side,panels,paint,rivet,bolts){
    const a=lower[side],b=lower[side+1],c=upper[side],d=upper[side+1];
    const baseSpan=sub(b,a),topSpan=sub(d,c),normal=norm(cross(baseSpan,sub(c,a)));
    const at=(u,v,lift)=>{
      const base=add(a,mul(baseSpan,u)),top=add(c,mul(topSpan,u));
      return add(add(base,mul(sub(top,base),v)),mul(normal,lift));
    };
    for(let i=0;i<panels;i++){
      const left=i/panels+.031,right=(i+1)/panels-.030;
      const panel=(l,r,bot,top,lift)=>[[l+.027,bot],[r-.027,bot],[r,bot+.094],
        [r,top-.094],[r-.027,top],[l+.027,top],[l,top-.094],[l,bot+.094]].map(([u,v])=>at(u,v,lift));
      face(panel(left,right,.108,.879,.007),tint(paint,.64));
      face(panel(left+.014,right-.013,.156,.836,.011),tint(paint,(side===2||side===3?.79:.98)+i*.065));
      if(bolts)for(const [u,v] of [[left+.041,.255],[right-.045,.745]]){
        const p=at(u,v,.012);
        tube(p,add(p,mul(normal,.019)),.015,.011,rivet,7);
      }
    }
  }

  function goldVaultFittings(fitting,x,y,z,w,d,h,metal,brass){
    const right=x+w,front=y+d,top=z+h;
    const bracket=(xx,yy,zz,height,color=metal)=>slopedCourse(xx,yy,zz,.165,.218,height,.030,color);
    const hinge=(xx,yy,zz)=>{
      bevel(xx-.064,yy,zz,.127,.175,.051,metal,.018);
      tube([xx-.081,yy+.13,zz+.041],[xx+.081,yy+.13,zz+.041],.037,.037,brass,10);
    };
    const outlet=(xx,yy,zz,r)=>{
      cyl(xx,yy,zz,r,.112,metal,12,r*.94);
      cyl(xx,yy,zz+.106,r*1.09,.035,brass,12,r*.97);
      cyl(xx,yy,zz+.140,r*.64,.007,'#344b50',12);
    };
    const drawer=()=>{
      bevel(right-.18,y+.176,z+.274,.308,.414,.236,metal,.030);
      bevel(right-.031,y+.197,z+.501,.176,.372,.071,brass,.029);
      for(const yy of [y+.251,y+.371,y+.489])box(right+.128,yy,z+.372,.010,.058,.053,'#bc9b66');
      slopedCourse(right+.052,y+.271,z+.513,.11,.177,.056,.019,'#c88e46');
    };
    switch(fitting){
      case 'runners':
        bevel(x-.042,front-.081,.028,w+.080,.137,.059,'#ad8050',.025);
        break;
      case 'sleeve':
        for(const xx of [x+.135,right-.23]){
          bevel(xx,front-.229,top+.064,.133,.287,.040,brass,.010);
          bevel(xx,front+.043,z+.186,.133,.035,h*.650,metal,.015);
        }
        break;
      case 'corner shoes':
        for(const xx of [x-.063,right-.091])for(const yy of [y-.045,front-.151])bracket(xx,yy,z-.032,.192);
        break;
      case 'hinges':
        for(const xx of [x+.195,right-.208])hinge(xx,front-.066,top+.077);
        bevel(right-.036,y+.113,z+.247,.103,.180,.230,metal,.029);
        break;
      case 'sill':
        bevel(x+.123,front+.030,.093,w-.246,.151,.114,'#aa9b7c',.028);
        break;
      case 'stone piers':
        for(const xx of [x-.061,right-.115])bracket(xx,front-.169,z-.032,h*.75,'#a49c82');
        break;
      case 'deposit tray':
      case 'bullion drawer':
        drawer();
        break;
      case 'lintel':
        slopedCourse(x+.045,front-.032,z+h*.635,w-.090,.213,.111,.050,brass);
        for(const xx of [x+.114,right-.223])bracket(xx,front-.051,z-.029,.262);
        break;
      case 'door collar':
        for(const xx of [x+.054,right-.195]){
          bracket(xx,front-.019,z-.054,.276);
          hinge(xx+.074,front-.081,z+h*.54);
        }
        if(lv>=20)outlet(x+w*.60,y+d*.61,top,.123);
        break;
      case 'split crown':
        for(const side of [-1,1]){
          const xx=x+w*.5+side*.238;
          slopedCourse(xx-.154,y+d*.5-.298,top-.096,.307,.630,lv>=25?.255:.169,.058,brass);
          for(const yy of [y+d*.5-.190,y+d*.5+.218])cyl(xx,yy,top+(lv>=25?.157:.070),.032,.023,metal,8);
        }
        if(lv>=25){
          bevel(x+w*.5-.092,y+d*.5-.180,top-.034,.184,.368,.132,metal,.040);
          for(const yy of [y+d*.5-.091,y+d*.5+.092]){
            beam([x+w*.5-.169,yy,top+.091],[x+w*.5+.169,yy,top+.091],.034,'#9bb2ac',8);
            bevel(x+w*.5-.047,yy-.052,top+.101,.094,.104,.041,'#d4a955',.015);
          }
          for(const yy of [y+.165,front-.169])bracket(right-.036,yy,z-.034,h*.405,'#8d9c96');
        }
        break;
      case 'roof grille':
        roofVent(x+w*.5-.232,y+d*.48-.103,top-.016,.464,.285,brass);
        if(lv>=16){
          const air=[x+w*.70,y+d*.64,top-.036],bend=add(air,[0,0,.234]);
          tube(air,bend,.047,.047,metal,9);
          tube(bend,add(bend,[0,.112,.034]),.049,.055,brass,10);
        }
        break;
      case 'hoops':
        for(const xx of [x+.103,right-.275]){
          bracket(xx,front-.304,z,.329);
          const u=xx+.126;
          const arc=[[u,y+d*.89,z+h*.39],[u,y+d*.80,z+h*.74],[u,y+d*.67,z+h*.95],
            [u,y+d*.44,top+.026],[u,y+d*.25,z+h*.90],[u,y+d*.135,z+h*.63]];
          for(let i=1;i<arc.length;i++)beam(arc[i-1],arc[i],.052,brass,4);
        }
        break;
      case 'roof ribs':
        for(const xx of [x+w*.31,x+w*.51,x+w*.71])
          bevel(xx-.063,y+.28,top-.019,.126,d-.56,.113,brass,.028);
        break;
      case 'piston locks':
        for(const xx of [x+.119,right-.121]){
          tube([xx,front+.016,z+.062],[xx,front-.038,z+h*.578],.061,.047,brass,10);
          hinge(xx,front-.132,z+h*.528);
        }
        if(lv>=22)outlet(x+w*.65,y+d*.38,top-.017,.103);
        break;
      case 'return pipes':
        for(const yy of [y+d*.36,y+d*.56]){
          beam([right-.072,yy,z+.291],[right+.108,yy,z+.395],.036,brass,8);
          tube([right+.108,yy,z+.395],[right+.108,yy,z+h*.733],.041,.032,brass,10);
          beam([right+.108,yy,z+h*.733],[right-.130,yy,z+h*.786],.036,brass,8);
        }
        break;
      case 'saddle':
        slopedCourse(x+w*.18,y+d*.31,top-.126,w*.64,d*.495,.245,.078,metal);
        bevel(x+w*.32,y+d*.43,top+.097,w*.36,d*.25,.066,brass,.020);
        break;
      case 'twin vents':
        for(const side of [-1,1])outlet(x+w*.5+side*.224,y+d*.55,top-.037,.121);
        break;
    }
  }
  function resourceBunker(){
    // Width, depth, retaining wall and hatch positions vary independently
    // within the same 2×2 plot, with a low entrance on the front.
    const stages=[
      ['planks', 'earth',  1.00,.700,.419,-.052,'timbersteps'],
      ['shed',   'earth',  1.15,.731,.465,.087,'braces'],
      ['planks', 'earth',  1.23,.692,.501,-.096,'supply'],
      ['hip',    'stone',  1.25,.732,.510,.046,'chimney'],
      ['shed',   'stone',  1.29,.787,.551,-.089,'lane'],
      ['planks', 'stone',  1.20,.856,.593,.123,'rail'],
      ['offset', 'stone',  1.32,.800,.608,-.134,'sidecell'],
      ['hip',    'slate',  1.35,.779,.590,.088,'filter'],
      ['arch',   'slate',  1.24,.865,.569,-.034,'wheel'],
      ['offset', 'slate',  1.34,.851,.615,.132,'retainer'],
      ['shed',   'navy',   1.39,.802,.639,-.107,'manifold'],
      ['hip',    'navy',   1.40,.899,.615,.123,'split'],
      ['crown',  'navy',   1.37,.891,.598,-.075,'drum'],
      ['arch',   'slate',  1.46,.896,.687,.092,'upperrail'],
      ['cap',    'navy',   1.38,.911,.631,.132,'coupler'],
      ['offset', 'navy',   1.45,.861,.704,-.096,'servicehouse'],
      ['crown',  'steel',  1.49,.897,.668,.123,'airlock'],
      ['cap',    'steel',  1.41,.932,.731,-.143,'filterbank'],
      ['hip',    'navy',   1.47,.936,.748,.098,'doublewall'],
      ['arch',   'steel',  1.50,.879,.736,-.128,'pressure'],
      ['crown',  'marine', 1.48,.910,.740,-.083,'lightwell'],
      ['offset', 'steel',  1.49,.959,.810,.143,'auxiliary'],
      ['cap',    'marine', 1.481,.913,.790,-.135,'control'],
      ['arch',   'navy',   1.50,.946,.801,.088,'twinvent'],
      ['crown',  'marine', 1.51,.964,.825,-.124,'sealed']
    ];
    const [profile,material,w,d,head,offset,fitting]=stages[lv-1];
    const [floor,wall,cladding,trim]={
      earth: ['#b3a172','#a7875d','#4d898d','#bd9465'],
      stone: ['#a59f87','#b5a68c','#397f9a','#afa793'],
      slate: ['#919d97','#b4b9ac','#46768c','#a4bdbb'],
      navy:  ['#879a96','#b3c0b6','#316f91','#96b9c3'],
      steel: ['#849293','#a1b3b0','#466c82','#a4b5b8'],
      marine:['#849c9b','#a9c2bd','#2e777c','#9ac9c4']
    }[material];
    const x=1-w*.5,y=.206,end=y+d,entry=1+offset;
    const dirt=lv<5;
    const foot=roundedRing(x-.058,y-.038,.008,w+.116,d+.076,.161);
    const sill=roundedRing(x-.032,y-.015,.194,w+.064,d+.034,.152);
    const collar=roundedRing(x+.015,y+.018,head-.034,w-.030,d-.037,.129);
    shellCourse(foot,sill,dirt?'#8f7356':'#647c81');
    shellCourse(sill,collar,wall,1.02);
    face(collar,tint(wall,1.10));
    const lip=roundedRing(x-.073,y-.062,head-.075,w+.146,d+.103,.157);
    const eave=roundedRing(x-.078,y-.070,head-.013,w+.156,d+.111,.161);
    shellCourse(lip,eave,tint(cladding,.72),.90);
    bunkerRoof(x,y,w,d,head,profile,cladding,trim);

    const width=lv<7?.567:lv<15?.625:.676;
    const reach=lv%3===0?1.820:lv%3===1?1.782:1.862;
    bunkerAccess(entry,end+.027,reach,width,head,floor,wall,trim,dirt);
    bunkerDoor(entry,end+.007,width-.049,head-.109,trim,dirt);
    if(dirt){
      for(const [xx,yy,angle,tone] of [[x-.072,.678,1.03,'#c5a576'],[x-.044,.953,1.27,'#d6b582'],
        [x+w+.073,.580,1.32,'#bfa471'],[x+w+.098,.889,1.54,'#cfaf7b']]){
        fieldSandbag(xx,yy,0,angle,tone);
      }
      fieldSandbag(x+w+.027,.782,.17,1.51,'#d5b683');
    }
    if(lv>=8){
      const side=facade('x',x+w+.007,y+.063);
      const extent=d-.164;
      side.slab(0,head-.213,extent,.080,.037,'#5b7279');
      for(const u of [.061,extent-.104])
        side.slab(u,head-.191,.045,.036,.043,'#b3c4ba');
      if(lv>=10)bunkerSkirts(x,y,w,d,head,cladding,trim);
    }
    bunkerFittings(fitting,x,y,w,d,head,entry,end,reach,cladding,trim);
  }

  function bunkerRoof(x,y,w,d,z,profile,paint,trim){
    const bluePanels=profile==='planks'||profile==='shed'||profile==='arch';
    if(bluePanels){
      const height=profile==='arch'?.212:profile==='shed'?.191:.119;
      const arch=profile==='arch';
      const P=(u,t)=>[x-.079+(w+.158)*u,y-.066+(d+.106)*t,
        z+height*(arch?(.13+.87*Math.sin(PI*u)):1-t)];
      const columns=profile==='planks'?6:4,rows=arch?3:2;
      for(let i=0;i<columns;i++){
        for(let j=0;j<rows;j++){
          roofTile(P,i/columns+.005,(i+1)/columns-.005,j/rows+.005,(j+1)/rows-.007,
            tint(paint,1.03+(rnd(i,j+lv)-.5)*.21-.017*i));
        }
      }
      for(const u of [0,1]){
        const back=P(u,0),front=P(u,1);
        face([back,front,[front[0],front[1],z-.051],[back[0],back[1],z-.051]],
          tint(paint,u?.73:.84));
      }
      for(const t of [.064,.950]){
        for(let i=0;i<columns;i++){
          const a=P(i/columns,t),b=P((i+1)/columns,t);
          face([a,b,[b[0],b[1],z-.049],[a[0],a[1],z-.049]],tint(paint,t>.5?.89:.73));
        }
      }
      if(profile==='planks'){
        for(const u of [0,.167,.333,.50,.667,.833,1]){
          const p=P(u,.022),q=P(u,.981);
          beam([p[0],p[1],p[2]+.028],[q[0],q[1],q[2]+.026],.014,tint(paint,1.09),5);
        }
        for(const t of [.145,.780]){
          const a=P(.04,t),b=P(.96,t);
          beam([a[0],a[1],a[2]+.036],[b[0],b[1],b[2]+.036],.011,'#8f9c82',6);
        }
      }
      for(const u of [.049,.249,.751,.952]){
        const p=P(u,.840);
        cyl(p[0],p[1],p[2]+.037,.016,.014,trim,8);
      }
      return;
    }
    const offsetX=profile==='offset'?.151:0;
    const height=profile==='crown'?.134:profile==='cap'?.086:.154;
    const eave=roundedRing(x-.080,y-.071,z-.018,w+.159,d+.127,.161);
    const top=roundedRing(x+.019+offsetX,y+.027,z+height,w-.038-offsetX,d-.071,.135);
    shellCourse(eave,top,paint,.99);
    face(top,tint(paint,1.12));
    for(const t of [.28,.72]){
      const xx=x+w*t+offsetX*.37;
      beam([xx,y+.081,z+height+.012],[xx,y+d-.092,z+height+.012],.023,tint(trim,.87),6);
    }
    if(profile==='crown'||profile==='cap'){
      const center=x+w*(lv%2===0?.55:.462),back=y+d*.440;
      const radius=profile==='crown'?.330+(lv-13)*.006:.267+(lv-15)*.006;
      bunkerCrown(center,back,z+height-.008,radius,paint,trim);
    }
  }

  function bunkerCrown(x,y,z,r,paint,trim){
    const collar=r*1.15;
    cyl(x,y,z,collar,.088,'#4b6570',24,r*1.075);
    cyl(x,y,z+.072,r*1.063,.081,paint,24,r*.962);
    const profile=[[.959,.128],[.925,.184],[.815,.234],[.677,.272],[.483,.291]];
    const shades=['#8ca5a9','#a8bab8','#9eb1ad','#a3b9b3'];
    for(let i=0;i<profile.length-1;i++){
      const [r1,h1]=profile[i],[r2,h2]=profile[i+1];
      tube([x,y,z+h1],[x,y,z+h2],r*r1,r*r2,shades[i],24,false);
    }
    cyl(x,y,z+.283,r*.487,.038,'#576e76',18,r*.435);
    for(let i=0;i<6;i++){
      const a=(i+.3)*PI/3;
      cyl(x+Math.cos(a)*r*.846,y+Math.sin(a)*r*.846,z+.198,.029,.024,trim,9,.026);
    }
    const cx=x+.032,yy=y-.030;
    bevel(cx-.081,yy-.039,z+.311,.165,.079,.064,'#506875',.014);
    for(const xx of [cx-.067,cx+.065])beam([xx,yy,z+.363],[xx,yy,z+.449],.023,trim,7);
    beam([cx-.066,yy,z+.449],[cx+.066,yy,z+.449],.026,'#c6a475',7);
  }

  function bunkerSkirts(x,y,w,d,head,paint,trim){
    const outer=x+w;
    const reach=lv>=19?.218:.162;
    for(const yy of [y+.098,y+d-.379]){
      const p=roundedRing(outer-.103,yy,.024,reach+.101,.334,.065);
      const collar=roundedRing(outer-.078,yy+.019,.135,reach+.051,.294,.063);
      const q=roundedRing(outer-.076,yy+.069,head*(lv%2?.59:.69),reach-.002,.204,.046);
      shellCourse(p,collar,'#526970',.89);
      shellCourse(collar,q,paint,.98);
      face(q,tint(paint,1.16));
      if(lv>=18){
        cyl(outer+.022,yy+.154,q[0][2],.033,.024,trim,9);
        bevel(outer+reach-.062,yy+.067,.158,.056,.161,.080,'#71858a',.017);
      }
    }
  }

  function bunkerAccess(x,y,end,width,h,floor,wall,trim,dirt){
    const length=end-y;
    const point=(side,t,inset=0,z=.033+.049*t)=>[x+side*(width*.5 +.090*t+inset),y+length*t,z];
    for(const side of [-1,1]){
      for(const [a,b] of [[0,.32],[.32,.66],[.66,1]]){
        const edge=t=>.094+(h*.52-.066)*(1-t);
        const innerA=point(side,a,.018,edge(a)),innerB=point(side,b,.018,edge(b));
        const outerA=point(side,a,.176,edge(a)*.86),outerB=point(side,b,.176,edge(b)*.86);
        face([point(side,a),point(side,b),innerB,innerA],tint(wall,(side<0?.68:.77)+a*.14));
        face([innerA,innerB,outerB,outerA],tint(dirt?floor:wall,1.12));
        face([outerA,outerB,point(side,b,.246,.043),point(side,a,.246,.043)],tint(floor,side<0?.90:.79));
        if(!dirt)beam(innerA,innerB,.017,trim,6);
      }
      face([point(side,1,0,.083),point(side,1,.018,.094),
        point(side,1,.176,.081),point(side,1,.246,.043),point(side,1,0,.022)],tint(floor,.86));
    }
    const steps=dirt?5:6;
    for(let n=0;n<steps;n++){
      const a=n/steps,b=(n+1)/steps,z=.029+n*.015;
      const L=point(-1,a,.001,z),R=point(1,a,.001,z),Q=point(1,b,.001,z),P=point(-1,b,.001,z);
      face([L,R,Q,P],tint(dirt?'#a77d52':'#8f9f9c',.66+n*.089));
      if(n>0)face([L,R,point(1,a,.001,z-.015),point(-1,a,.001,z-.015)],
        tint(dirt?'#b78f62':'#a9b5ad',.71+n*.064));
      if(n===steps-1){
        face([P,Q,point(1,1,.001,.018),point(-1,1,.001,.018)],tint(floor,.77));
        beam(P,Q,.016,dirt?'#b69164':'#a3b6ae',7);
      }
    }
  }

  function bunkerDoor(x,y,w,h,trim,wood){
    const offset=(u,v,depth=0)=>[x+u*w,y+.076*(1-v)+depth,.052+v*h];
    const border=[[-.53,0],[.53,0],[.60,.276],[.60,.79],[.41,1.055],[-.41,1.055],[-.60,.79],[-.60,.276]];
    face(border.map(([u,v])=>offset(u,v,.040)),wood?'#5e4e39':'#3c5058');
    for(let i=0;i<border.length;i++){
      const a=border[i],b=border[(i+1)%border.length];
      beam(offset(...a,.050),offset(...b,.050),.026,wood?'#97724b':trim,7);
    }
    if(wood){
      for(let i=0;i<5;i++){
        const u=-.475+i*.190,v=u+.176;
        face([offset(u,.027,.047),offset(v,.027,.047),offset(v,.888,.047),offset(u,.888,.047)],
          tint('#ac8253',.86+rnd(i,lv)*.25));
      }
      for(const t of [.251,.693])
        beam(offset(-.472,t,.059),offset(.477,t,.059),.019,'#5b654f',7);
      beam(offset(-.403,.19,.067),offset(.391,.724,.065),.021,'#c19c65',5);
    }else{
      const p=[[-.453,.063],[.447,.063],[.489,.767],[.325,.920],[-.326,.920],[-.482,.764]];
      face(p.map(([u,v])=>offset(u,v,.058)),lv>=15?'#789096':'#7e9291');
      for(const [a,b] of [[-.34,-.14],[.10,.34]])
        face([offset(a,.718,.061),offset(b,.718,.061),offset(b,.843,.061),offset(a,.843,.061)],'#455f68');
      for(const u of [-.365,.363]){
        beam(offset(u,.077,.067),offset(u,.672,.067),.014,trim,6);
      }
    }
    if(lv>=9){
      const center=offset(.099,.474,.081),remote=add(center,[0,.054,0]);
      tube(center,remote,.101,.098,wood?'#6f7769':'#4b6570',16);
      for(let i=0;i<3;i++){
        const a=(i+.13)*2*PI/3;
        beam(remote,add(remote,[Math.cos(a)*.099,.014,Math.sin(a)*.099]),.011,trim,6);
      }
      tube(remote,add(remote,[0,.025,0]),.032,.031,'#d4a56a',9);
    }else{
      const a=offset(.230,.463,.072),b=offset(.381,.463,.072);
      beam(a,b,.022,wood?'#a69873':'#c8b888',8);
    }
  }

  function bunkerFittings(fitting,x,y,w,d,h,entry,front,reach,paint,trim){
    const steel='#689096',ore='#c2a375';
    const pipe=(xx,yy,z,high,color=steel)=>{
      cyl(xx,yy,z,.087,high,color,12,.068);
      cyl(xx,yy,z+high-.023,.091,.046,trim,12,.080);
      cyl(xx,yy,z+high+.024,.051,.009,'#405a60',12);
    };
    const left=x+.151,right=x+w-.151;
    const railing=(side,height)=>{
      const xx=entry+side*.468;
      rail([xx,front+.193,height],[xx+side*.034,reach-.108,.141],trim,.202);
    };
    switch(fitting){
      case 'timbersteps':
        crate(.437,1.403,.031,.153);
        break;
      case 'braces':
        for(const xx of [x-.038,x+w+.042]){
          beam([xx,front-.095,.188],[xx,front-.311,.639],.034,ore,6);
        }
        break;
      case 'supply':
        crate(x+w+.077,1.141,.040,.196);
        crate(x+w+.111,1.210,.224,.151);
        break;
      case 'chimney':
        pipe(left+.067,y+.332,h+.017,.310,'#947e62');
        break;
      case 'lane':
        for(const xx of [entry-.491,entry+.493]){
          bevel(xx-.063,reach-.218,.062,.126,.157,.092,ore,.024);
          cyl(xx,reach-.141,.154,.034,.032,'#a9ad90',8);
        }
        break;
      case 'rail':
        railing(-1,.256);
        break;
      case 'sidecell':
        slopedCourse(x+w-.172,.667,.091,.314,.472,.258,.051,steel);
        roofVent(x+w-.133,.739,.341,.269,.294,paint);
        break;
      case 'filter':
        roofVent(left+.103,y+.203,h+.119,.493,.382,trim);
        break;
      case 'wheel':
        pipe(right-.066,y+.191,h+.122,.157);
        railing(1,.241);
        break;
      case 'retainer':
        for(const xx of [entry-.493,entry+.493]){
          bevel(xx-.057,reach-.315,.077,.114,.209,.142,steel,.036);
          lamp(xx,reach-.107,.196,.038);
        }
        break;
      case 'manifold':
        for(const dy of [.384,.571]){
          pipe(right-.039,y+dy,h+.026,.162,ore);
          beam([right-.037,y+dy,h+.118],[right-.198,y+dy,h+.111],.039,steel,10);
        }
        break;
      case 'split':
        roofVent(left+.055,y+.161,h+.126,.364,.375,steel);
        roofVent(right-.306,y+.334,h+.106,.345,.218,paint);
        break;
      case 'drum':
        pipe(left+.050,y+.557,h+.088,.256);
        break;
      case 'upperrail':
        rail([left,y+.160,h+.112],[left+.04,y+d-.194,h+.112],trim,.229);
        break;
      case 'coupler':
        bevel(right-.072,y+.320,h+.060,.179,.302,.216,steel,.044);
        pipe(right+.016,y+.431,h+.261,.129,ore);
        break;
      case 'servicehouse':
        slopedCourse(left+.026,y+.213,h+.049,.531,.563,.266,.072,paint);
        hqWindow('y',left+.149,y+.771,h+.155,.304,.103,trim,2);
        break;
      case 'airlock':
        railing(-1,.280);
        railing(1,.280);
        break;
      case 'filterbank':
        for(const xx of [left+.021,right-.097])roofVent(xx,y+.203,h+.066,.277,.376,steel);
        break;
      case 'doublewall':
        for(const xx of [entry-.610,entry+.615]){
          slopedCourse(xx-.091,front+.248,.051,.178,.381,.281,.047,steel);
          beam([xx,front+.290,.336],[xx,front+.538,.274],.020,trim,6);
        }
        break;
      case 'pressure':
        cyl(right-.010,y+.342,h+.087,.146,.333,'#5e7e85',16,.101);
        pipe(right-.010,y+.342,h+.410,.095);
        break;
      case 'lightwell':
        hqSignalLamp(left+.039,y+.574,h+.099,.124,trim);
        break;
      case 'auxiliary':
        slopedCourse(right-.202,y+.370,h-.010,.415,.509,.235,.061,paint);
        pipe(right-.004,y+.459,h+.228,.175,ore);
        break;
      case 'control':
        commandPod(left-.048,y+.133,h+.013,.417,.532,.368,paint,trim,'armour');
        break;
      case 'twinvent':
        pipe(left+.031,y+.431,h+.138,.298);
        pipe(right-.044,y+.538,h+.151,.384);
        break;
      case 'sealed':
        for(const xx of [left+.016,right-.026]){
          bevel(xx-.114,y+.276,h+.025,.230,.517,.129,steel,.030);
          pipe(xx,y+.428,h+.149,.182,paint);
          lamp(xx,y+.796,h+.162,.041);
        }
        railing(1,.298);
        break;
    }
  }

  function woodStorageProgression(){
    // The first three racks leave their stock exposed. After that the open
    // loading bay stays visible as the shelter grows around the lumber.
    const layouts=[
      ['rack',  1.07,.75,.55,.13,2,'cedar', 'skids'],
      ['rack',  1.24,.97,.65,.27,3,'cedar', 'sorting'],
      ['lean',  1.20,1.11,.64,.28,3,'cedar', 'divider'],
      ['gable', 1.16,1.04,.70,.35,3,'burnt', 'stack'],
      ['salt',  1.31,.99,.73,.40,4,'burnt', 'retainer'],
      ['gable', 1.30,1.14,.76,.37,4,'copper','sidebay'],
      ['lean',  1.30,1.12,.84,.36,4,'copper','extension'],
      ['ridge', 1.39,1.19,.77,.44,5,'rust',  'chimney'],
      ['split', 1.37,1.17,.83,.46,5,'rust',  'rainhood'],
      ['salt',  1.38,1.16,.89,.43,5,'rust',  'monitor'],
      ['gable', 1.33,1.22,.94,.45,6,'steel', 'railbay'],
      ['saw',   1.38,1.17,.88,.54,6,'steel', 'tower'],
      ['ridge', 1.44,1.23,.95,.55,6,'steel', 'landing'],
      ['split', 1.44,1.14,1.00,.51,6,'steel','canopy'],
      ['lean',  1.39,1.15,.99,.48,6,'slate', 'loader'],
      ['saw',   1.43,1.20,1.00,.55,7,'slate','silo'],
      ['gable', 1.39,1.17,1.04,.53,7,'slate','duct'],
      ['roof',  1.44,1.28,1.08,.16,7,'slate','overlook'],
      ['split', 1.42,1.18,1.09,.55,7,'navy', 'hoist'],
      ['ridge', 1.45,1.23,1.11,.56,7,'navy', 'gallery'],
      ['saw',   1.41,1.24,1.14,.53,8,'navy', 'ventbank'],
      ['salt',  1.46,1.20,1.17,.57,8,'navy', 'rails'],
      ['split', 1.41,1.23,1.19,.55,8,'navy', 'twobay'],
      ['lean',  1.46,1.22,1.23,.59,8,'navy', 'shelter'],
      ['roof',  1.50,1.26,1.24,.20,8,'navy', 'dispatch']
    ];
    const [profile,w,d,head,rise,rows,material,fitting]=layouts[lv-1];
    const [roof,frame,wall]={
      cedar:['#bb8247','#966643','#b48c60'],burnt:['#bc7138','#876b50','#a39171'],
      copper:['#c67c3f','#77877c','#ac9b7b'],rust:['#ae6136','#5e777a','#9daba1'],
      steel:['#b77c4a','#567782','#9caaa8'],slate:['#a2714d','#597781','#acb9ad'],
      navy:['#ad7b52','#426a78','#b0bcb1']
    }[material];
    const x=.248,y=.211,right=x+w,front=y+d,back=lv<=2?y+.11:y;
    if(lv>=4)bevel(x-.041,y-.031,.104,w+.084,d+.067,.114,lv<=7?'#a39778':'#697f80',.033);

    const backY=y+.105,postY=lv<=2?y+d*.54:front-.067;
    const uprights=lv<=2?[backY]:[backY,postY];
    for(const xx of [x+.055,right-.055])for(const yy of uprights){
      const height=head-(yy===backY?0:.052),thick=lv<6?.108:.134;
      bevel(xx-thick*.5,yy-thick*.5,.107,thick,thick,height-.107,frame,.024);
      if(lv>=4){
        bevel(xx-.09,yy-.088,.112,.180,.176,.201,wall,.029);
        bevel(xx-.071,yy-.071,height-.175,.142,.142,.056,tint(frame,1.18),.010);
      }
      const endY=yy<postY?yy+.226:yy-.205;
      beam([xx,yy,height-.29],[xx,endY,height-.071],.027,frame,6);
    }
    for(const yy of uprights)beam([x+.049,yy,head-.055],[right-.050,yy,head-.055],lv<6?.041:.059,frame,6);
    bevel(x+.045,back+.024,.141,w-.09,.065,head-.141,lv<6?'#8f6e4d':'#6c807d',.018);
    if(lv>=3){
      const skin=facade('x',right-.035,back+.083);
      const wallDepth=(front-back)*(lv<8?.52:.69);
      skin.slab(0,.273,wallDepth,head-.304,.065,wall);
      if(lv<8){
        for(let i=0;i<4;i++)skin.slab(.032,.284+i*(head-.276)*.23,wallDepth-.061,.021,.070,'#887059');
      }else{
        for(let i=1;i<4;i++)skin.slab(wallDepth*i/4-.020,.238,.040,head-.237,.082,frame);
        skin.slab(.046,head-.184,wallDepth-.092,.086,.080,'#637b80');
        for(let i=0;i<4;i++)skin.slab(.089+i*(wallDepth-.17)/4,head-.165,.065,.032,.087,'#93a297');
      }
    }
    const roofFront=lv<=2?postY+.067:front+.058;
    const crest=woodStorageRoof(x-.054,y-.050,w+.108,roofFront-y+.050,head,rise,profile,roof,frame,wall,uprights);
    if(lv>=4){
      const lip=facade('y',x+.042,front+.012);
      lip.slab(0,head-.151,w-.084,.100,.051,frame);
      for(const u of [.071,w-.22])lip.slab(u,head-.135,.069,.045,.061,'#b9b7a0');
    }
    const loading=lv<4?front+.201:front+.253;
    woodStack(x+.108,y+.210,w-.226,loading-y-.215,lv<4?.17:.233,rows);
    if(lv>=10){
      const yy=Math.min(loading-.08,1.641);
      const left=x+.146,width=w-.292;
      bevel(left-.056,yy,.113,width+.112,.270,.084,'#8d9791',.025);
      for(let i=0;i<5;i++){
        const a=left+i*width/5,b=a+width*.083;
        face([[a,yy+.176,.199],[b,yy+.176,.199],[b+.063,yy+.251,.199],[a+.064,yy+.251,.199]],'#f2bd64',.005);
      }
    }
    woodStorageFittings(fitting,{x,front,right,head,crest,roof,frame});
  }

  function woodStack(x,y,w,d,z,rows){
    const colors=['#b8804b','#d0a169','#bc8b56','#c89a61'];
    for(const at of [.123,d-.216])bevel(x-.027,y+at,z-.052,w+.054,.078,.061,'#876647',.010);
    const count=Math.max(2,Math.round(w/.23));
    const size=w/count;
    for(let row=0;row<rows;row++){
      const columns=count-(row===rows-1?1:0),top=z+row*.071;
      for(let i=0;i<columns;i++){
        const xx=x+(i+(count-columns)*.5)*size;
        const offset=rnd(i,row)*.091+(row===0?.045:0);
        const length=d-offset-(row===rows-1?.145:0)-rnd(row,i)*.113;
        const tone=colors[(row+i)%colors.length];
        bevel(xx,y+offset,top,size-.025,length,.058,tone,.011);
        for(const u of [.042,size-.080]){
          const depth=.13+rnd(u,i*5+row)*.23;
          beam([xx+u,y+offset+length-depth,top+.061],[xx+u+.015,y+offset+length-.035,top+.061],.004,tint(tone,.74),4);
        }
        box(xx+.019,y+offset+length+.001,top+.029,size-.059,.003,.009,tint(tone,1.14));
      }
    }
    if(rows>=4){
      const zz=z+rows*.071-.009,strap=rows<7?'#7a7251':'#63817e';
      const inset=size*.5;
      for(const at of [.30,d-.295]){
        beam([x-.013,y+at,z],[x-.013,y+at,zz-.073],.013,strap);
        beam([x-.013,y+at,zz-.073],[x+inset,y+at,zz],.013,strap);
        beam([x+inset,y+at,zz],[x+w-inset,y+at,zz],.013,strap);
        beam([x+w-inset,y+at,zz],[x+w-.010,y+at,zz-.073],.013,strap);
        beam([x+w-.010,y+at,zz-.073],[x+w-.010,y+at,z],.013,strap);
      }
    }
  }

  function woodStorageRoof(x,y,w,d,head,rise,profile,roof,frame,wall,uprights){
    const sections={
      rack:[[0,.26],[1,.91]],lean:[[0,1],[1,0]],
      gable:[[0,0],[.50,1],[1,0]],salt:[[0,.21],[.33,1],[1,0]],
      ridge:[[0,0],[.44,.91],[.55,1],[.67,.77],[1,0]],
      split:[[0,.13],[.35,.85],[.45,1],[.57,.49],[1,.12]],
      saw:[[0,.13],[.55,1],[.55,.41],[1,.16]],
      roof:[[0,0],[.12,.90],[.85,1],[1,.17]]
    };
    const full=uprights.length>1,section=sections[profile],panels=full?5:3;
    const p=([u,v],t,off=0)=>[x+w*u,y+d*t,head+rise*v+off];
    for(const at of uprights){
      const t=(at-y)/d;
      for(const u of [.109/w,1-.109/w]){
        const j=section.findIndex(([v])=>v>u);
        const [a,b]=section.slice(j-1,j+1);
        const height=p([u,a[1]+(b[1]-a[1])*(u-a[0])/(b[0]-a[0])],t)[2];
        beam([x+w*u,at,head-.091],[x+w*u,at,height-.019],lv<6?.043:.058,frame,6);
      }
      for(let i=0;i<section.length-1;i++){
        const a=section[i],b=section[i+1];
        beam(p(a,t,-.027),p(b,t,-.027),lv>=6?.030:.025,frame,5);
      }
      if(full&&profile!=='lean'&&profile!=='roof'){
        const top=section.reduce((highest,next)=>next[1]>highest[1]?next:highest,section[0]);
        beam([x+w*.144,at,head-.075],p(top,t,-.056),.026,frame,6);
        beam(p(top,t,-.056),[x+w*.842,at,head-.075],.026,frame,6);
      }
    }
    for(let i=0;i<section.length-1;i++){
      const a=section[i],b=section[i+1],light=.96+(a[1]-b[1])*.19;
      if(a[0]===b[0]){
        face([p(a,.01),p(b,.01),p(b,.99),p(a,.99)],wall);
        const f=facade('x',x+w*a[0]+.003,y);
        for(let j=0;j<4;j++){
          f.slab(.114+j*(d-.24)/4,head+rise*b[1]+.045,(d-.26)/4-.020,rise*(a[1]-b[1])-.086,.032,frame);
          f.quad(.127+j*(d-.24)/4,head+rise*b[1]+.063,(d-.26)/4-.046,.082,'#98bdba',.035);
        }
      }else{
        const apron=.032;
        for(let j=0;j<panels;j++){
          const near=j/panels,far=(j+1)/panels-.006;
          const paint=tint(roof,light*(.94+.14*rnd(i,j)));
          roofTile((u,v)=>p([a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u],v),.004,.996,near,far,paint);
          if(lv>=6){
            for(const t of [.16,.81]){
              const u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t;
              ellipsoid(...p([u,v],far-.020,.042),.014,.014,.010,tint(frame,1.21),7,4);
            }
          }
        }
        if(full){
          face([p(a,1,-.024),p(b,1,-.024),p(b,1,apron),p(a,1,apron)],tint(lv>=6?frame:roof,1.09));
          if(lv>=6)beam(p(a,.97,.042),p(b,.97,.042),.019,tint(frame,1.15),6);
        }
      }
    }
    for(const edge of [section[0],section.at(-1)])
      beam(p(edge,0,.023),p(edge,1,.023),.021,tint(frame,.86),6);
    return head+rise;
  }

  function woodStorageFittings(kind,{x,y,w,front,right,head,crest,roof,frame}){
    const warm='#b38758',yellow='#d4a762',silver='#9eaea6';
    const hopper=(xx,yy,z,height)=>{
      bevel(xx,yy,z,.27,.281,height,frame,.040);
      bevel(xx-.013,yy-.009,z+height-.053,.296,.302,.076,silver,.022);
      const grille=facade('y',xx+.031,yy+.283);
      for(let j=0;j<3;j++)grille.slab(.011,z+height-.112-j*.047,.177,.022,.025,'#4e666b');
    };
    const bay=(xx,yy,z,width,depth,high)=>{
      truss(xx,yy,z,width,depth,high,frame);
      ribbedRoof(xx-.024,yy-.018,z+high,width+.048,depth+.037,.129,roof);
    };
    switch(kind){
      case 'skids':
        for(const xx of [.339,.652])plank(xx,1.241,.110,.174,.392,.066,warm);
        break;
      case 'sorting':
        bay(1.585,.451,.116,.178,.526,.407);
        woodStack(1.570,1.059,.278,.562,.168,1);
        break;
      case 'divider':
        bevel(1.512,.433,.112,.115,1.121,.37,warm,.023);
        for(const yy of [.601,1.335])beam([1.621,yy,.165],[1.621,yy,.633],.030,warm,6);
        crate(1.665,1.494,.108,.198);
        break;
      case 'stack':
        for(const xx of [1.531,1.703])log(xx,.819,.112,.069,.564);
        break;
      case 'retainer':
        bay(1.459,.631,.106,.342,.594,.537);
        crate(1.570,1.435,.109,.209);
        break;
      case 'sidebay':
        woodStack(1.514,.726,.325,.613,.213,3);
        bay(1.543,.669,.114,.256,.678,.635);
        break;
      case 'extension':
        bay(.399,front-.025,.127,.673,.291,.583);
        break;
      case 'chimney':
        hopper(.507,.477,crest-.142,.389);
        break;
      case 'rainhood':
        bay(.491,front-.032,.135,.722,.241,.674);
        hopper(1.187,.447,crest-.261,.271);
        break;
      case 'monitor':
        bevel(.574,.426,crest-.211,.594,.534,.336,silver,.035);
        roofVent(.536,.405,crest+.085,.661,.586,frame);
        for(const yy of [.733,1.116])bevel(right+.025,yy,.336,.077,.221,.075,silver,.012);
        break;
      case 'railbay':
        for(const dx of [.36,.67])beam([x+dx,front-.087,.196],[x+dx,1.853,.196],.020,frame,6);
        woodStack(.599,1.409,.458,.388,.244,2);
        break;
      case 'tower':
        hopper(1.385,.344,head+.094,.685);
        lamp(right-.077,front+.030,head-.222,.044);
        break;
      case 'landing':
        plank(1.472,.662,.618,.439,.669,.067,warm);
        rail([1.880,.686,.685],[1.880,1.310,.685],yellow,.190);
        roofLadder(1.879,1.232,.115,.758,silver);
        break;
      case 'canopy':
        bay(.539,front-.037,.118,.752,.301,.849);
        roofVent(.884,.434,crest-.043,.362,.349,frame);
        break;
      case 'loader':
        truss(1.515,.650,.116,.308,.507,.935,frame);
        beam([1.679,.544,1.069],[1.679,1.572,1.069],.050,yellow,6);
        beam([1.679,1.524,1.062],[1.679,1.524,.458],.014,frame,6);
        break;
      case 'silo':
        cyl(1.612,.634,.116,.181,.777,frame,12);
        cyl(1.612,.634,.883,.191,.231,silver,12,.095);
        for(const z of [.325,.693])cyl(1.612,.634,z,.189,.044,'#b9a47e',12);
        tube([1.608,.634,1.070],[1.473,.634,head+.257],.048,.047,frame,10);
        break;
      case 'duct':
        hopper(.493,.377,crest-.120,.293);
        tube([.638,.568,crest+.155],[1.254,.568,crest+.179],.072,.072,silver,12);
        tube([1.255,.568,crest+.179],[1.255,.568,crest-.205],.070,.074,frame,12);
        break;
      case 'overlook':
        commandPod(.421,.423,crest-.045,.750,.591,.425,frame,'#acb9ac','bridge');
        rail([.403,1.263,crest-.023],[1.578,1.263,crest-.023],yellow,.172);
        break;
      case 'hoist':
        beam([right-.173,.569,head+.349],[right-.164,1.799,head+.349],.056,yellow,6);
        bevel(right-.235,1.651,head+.212,.150,.131,.128,frame,.026);
        beam([right-.154,1.713,head+.213],[right-.154,1.713,.576],.012,'#46565a',6);
        break;
      case 'gallery':
        plank(.309,.444,crest-.183,1.190,.291,.093,warm);
        rail([.340,.707,crest-.090],[1.449,.707,crest-.090],yellow,.175);
        hopper(1.290,.366,crest-.171,.384);
        break;
      case 'ventbank':
        hopper(.586,.389,crest-.034,.292);
        hopper(.735,.741,crest-.051,.241);
        lamp(right-.077,front+.030,head-.212,.042);
        break;
      case 'rails':
        bay(.434,front-.044,.123,1.071,.315,.898);
        for(const dx of [.465,1.386])beam([x+dx-.28,front-.080,.218],[x+dx-.28,1.891,.192],.023,frame,6);
        break;
      case 'twobay':
        bay(1.232,.433,.122,.565,.931,.884);
        woodStack(1.453,.608,.296,.762,.185,4);
        break;
      case 'shelter':
        plank(1.447,.547,.131,.468,.894,.097,warm);
        bay(1.273,.505,.124,.530,.976,.991);
        rail([1.895,.604,.223],[1.895,1.397,.223],yellow,.187);
        break;
      case 'dispatch':
        commandPod(.482,.347,crest-.038,1.005,.729,.487,frame,'#b7c6ba','canopy');
        signalMast(.677,.625,crest+.561,.297);
        rail([.467,1.254,crest-.003],[1.541,1.254,crest-.003],yellow,.204);
        for(const xx of [.385,1.560])lamp(xx,front+.057,head-.252,.050);
        break;
    }
  }
  function ironStorageProgression(){
    // The loading bay stays open as the storage rack gains a canopy and armour.
    // The dimensions are the body width, depth, eave height, and roof rise.
    const designs=[
      ['open',   1.162,.826,.318,0,   'yard', 'skids'],
      ['visor',  1.219,.837,.443,.344,'zinc', 'pallet'],
      ['round',  1.246,.900,.450,.428,'zinc', 'rack'],
      ['folded', 1.271,.954,.535,.365,'zinc', 'rollers'],
      ['vault',  1.320,.988,.494,.512,'jade', 'braces'],
      ['round',  1.344,1.032,.512,.474,'jade', 'vent'],
      ['shoulder',1.316,1.071,.548,.469,'jade','rail'],
      ['vault',  1.365,1.094,.496,.572,'jade', 'annex'],
      ['crown',  1.351,1.089,.553,.524,'slate','shelves'],
      ['round',  1.406,1.151,.546,.565,'slate','hoist'],
      ['folded', 1.412,1.087,.589,.504,'slate','rollers'],
      ['shoulder',1.390,1.212,.531,.553,'slate','awning'],
      ['vault',  1.436,1.122,.562,.609,'slate','vent'],
      ['crown',  1.401,1.174,.568,.583,'steel','annex'],
      ['round',  1.446,1.211,.578,.612,'steel','braces'],
      ['folded', 1.360,1.241,.575,.560,'steel','transfer'],
      ['shoulder',1.464,1.151,.577,.665,'steel','inspection'],
      ['vault',  1.472,1.224,.575,.637,'steel','hoist'],
      ['crown',  1.413,1.257,.613,.634,'steel','rail'],
      ['round',  1.474,1.195,.601,.671,'steel','awning'],
      ['vault',  1.458,1.254,.599,.668,'naval','annex'],
      ['folded', 1.489,1.213,.647,.620,'naval','rollers'],
      ['shoulder',1.476,1.271,.620,.698,'naval','inspection'],
      ['round',  1.527,1.224,.616,.728,'naval','hoist'],
      ['crown',  1.492,1.295,.644,.696,'naval','dispatch']
    ];
    const [profile,w,d,head,rise,material,gear]=designs[lv-1];
    const [paint,frame,trim]={
      yard:['#668b88','#695e51','#a8a995'],
      zinc:['#489499','#58686b','#b3c0b8'],
      jade:['#418c94','#4e6771','#bbc8bf'],
      slate:['#3b7688','#415665','#96adb0'],
      steel:['#347487','#3d5968','#afc2bf'],
      naval:['#246d83','#2e485d','#c0d1cc']
    }[material];
    const ground=buildingPlotKind(type,level)==='plate'?.024:0,grade=ground+(lv===1?.043:.062);
    const x=(2-w)/2-(gear==='annex'?.070:.032),y=lv===1?.352:.246,front=y+d,right=x+w;
    slopedCourse(x-.059,y-.042,ground,w+.119,d+.168,grade-ground,.028,lv===1?'#90806a':frame);
    // Two load-bearing skids and inset deck planks keep the platform flush with the yard.
    for(const xx of [x+.041,right-.154]){
      bevel(xx,y-.011,ground,.116,d+.210,.086,frame,.022);
      for(const yy of [y+.043,front+.133])cyl(xx+.058,yy,ground+.082,.021,.013,trim,8);
    }
    for(let i=0;i<5;i++){
      const run=(w-.311)/5,xx=x+.153+i*run;
      plank(xx,y+.012,grade-.013,run-.011,d+.137,.020,tint(paint,.80+rnd(i,lv)*.18));
    }
    if(profile==='open'){
      for(const xx of [x+.052,right-.086])for(const yy of [y+.049,front-.051]){
        bevel(xx-.035,yy-.038,grade,.106,.110,head-.046,frame,.022);
        bevel(xx-.044,yy-.048,grade+head-.054,.124,.132,.038,trim,.012);
      }
      for(const xx of [x+.077,right-.069])beam([xx,y+.071,grade+.195],[xx,front-.033,grade+.195],.040,frame,6);
      plank(x+.099,y+.060,grade+.072,w-.197,.091,.193,'#838677','x');
      for(const xx of [x+.119,right-.162])plank(xx,front+.094,ground+.021,.082,.186,.061,'#9e8668');
      ironIngotPallet(x+.259,y+.214,grade,.645,.421,2);
      return;
    }

    const eave=grade+head,sideDepth=d-(lv<=3?.216:.087),sideHeight=head*(lv<=3?.46:.98);
    bevel(x+.013,y+.061,grade,.112,sideDepth,head*.94,frame,.021);
    bevel(right-.108,y+.059,grade,.119,sideDepth,sideHeight,paint,.024);
    const outer=facade('x',right+.012,y+.068);
    for(let i=0;i<(lv<8?2:3);i++){
      const length=(sideDepth-.118)/(lv<8?2:3);
      outer.slab(.022+i*length,grade+.043,length-.037,sideHeight-.095,.024,tint(paint,.89+rnd(i,lv)*.19));
    }
    outer.slab(.005,grade+.018,sideDepth-.046,.042,.027,trim);
    if(lv>=21){
      for(const yy of [y+.294,front-.260]){
        bevel(right-.008,yy-.065,ground,.147,.132,.129,frame,.022);
        bevel(right+.026,yy-.017,ground+.074,.100,.076,.101,trim,.010);
        beam([right+.096,yy,ground+.148],[right-.042,yy,eave+rise*.247],.035,trim,6);
      }
    }
    for(const xx of [x+.007,right-.123]){
      bevel(xx-.022,front-.065,grade,.158,.128,head+.043,frame,.031);
      bevel(xx-.034,front-.072,ground,.181,.154,.143,trim,.025);
      bevel(xx-.032,front-.084,eave-.127,.175,.160,.080,tint(trim,.86),.015);
    }
    ironDepotRoof(x,y,w,d,grade,eave,rise,profile,paint,frame,trim);
    ironDepotRamp(x+w*.172,front,w*.656,ground,grade,trim);
    ironIngotPallet(x+w*.19,front-.487,grade,w*.548,.423,lv<6?2:3);
    const cargoX=right-.278;
    ironIngotPallet(cargoX,front+.083,ground+.023,.286,.218,lv>=9?2:1);
    ironDepotGear(gear,{x,y,right,front,eave,rise,grade,paint,frame,trim});
  }

  function ironIngotPallet(x,y,z,w,d,layers){
    for(const xx of [x+.030,x+w-.079])bevel(xx,y,z,.049,d,.035,'#8d765a',.007);
    bevel(x,y+.005,z+.030,w,d-.010,.022,'#9f8a6e',.007);
    const bright=['#a5b4b9','#bdcbd0','#95a5aa','#c5cdcb'];
    const columns=w<.40?2:4;
    for(let row=0;row<layers;row++){
      const count=columns-(row===2?1:0),width=w/columns;
      for(let i=0;i<count;i++){
        const dx=x+.016+(i+(columns-count)*.50)*width,dy=y+.019+(i%2)*.025+row*.016;
        const zz=z+.053+row*.060;
        const length=d-.074-row*.025,shade=bright[(i+row+lv)%bright.length];
        slopedCourse(dx,dy,zz,width-.026,length,.067,.017,shade);
        box(dx+.025,dy+.034,zz+.067,width-.075,length-.073,.004,tint(shade,1.09));
      }
    }
  }

  function ironDepotRoof(x,y,w,d,floor,eave,rise,profile,paint,frame,trim){
    const polygon={
      visor:[[0,.16],[.10,.54],[.30,.88],[.58,1],[.80,.90],[.93,.56],[1,.07]],
      folded:[[0,0],[.082,.40],[.22,.83],[.39,1],[.70,.94],[.89,.59],[1,.04]],
      shoulder:[[0,0],[.081,.39],[.205,.70],[.426,.89],[.61,1],[.78,.87],[.918,.54],[1,.04]],
      crown:[[0,0],[.081,.40],[.217,.71],[.342,.74],[.392,.955],[.59,1],[.72,.84],[.825,.66],[.929,.47],[1,.02]]
    };
    const section=polygon[profile]||Array.from({length:15},(_,i)=>{
      const a=PI*i/14,t=(1-Math.cos(a))/2,high=Math.sin(a);
      return [t+(profile==='vault'?.063:0)*high,high**(profile==='vault'?.71:1.08)];
    });
    const rear=y-.034,nose=y+d+.029,span=nose-rear;
    const P=([u,v],yy,height=0)=>[x-.037+(w+.074)*u,yy,eave+v*rise+height];
    const ribs=lv<5?[rear+.030,nose-.030]:[rear+.033,rear+span*(lv%2?.47:.58),nose-.034];
    if(lv>=21)ribs.splice(2,0,rear+span*.775);
    const ribHeight=lv>=21?.045:.029;
    for(let i=0;i<section.length-1;i++){
      const a=section[i],b=section[i+1];
      const dx=(b[0]-a[0])*w,dz=(b[1]-a[1])*rise;
      const light=1.03-.22*dz/Math.hypot(dx,dz);
      const panels=lv<5?4:3;
      for(let j=0;j<panels;j++){
        const start=rear+span*j/panels,end=rear+span*(j+1)/panels;
        const tone=light*(.94+rnd(i+1,j+lv)*.095);
        face([P(a,start),P(b,start),P(b,end-.009),P(a,end-.009)],tint(paint,tone));
        face([P(a,end-.009),P(b,end-.009),P(b,end),P(a,end)],tint(paint,tone*.72));
      }
      face([P(a,rear,-.037),P(b,rear,-.037),P(b,nose,-.037),P(a,nose,-.037)],tint(paint,.73));
      face([P(a,nose,-.037),P(b,nose,-.037),P(b,nose,.003),P(a,nose,.003)],tint(trim,.91));
      const p=P(a,y),q=P(b,y);
      face([[p[0],y,floor],[q[0],y,floor],q,p],tint(frame,.71));
      for(const [index,rib] of ribs.entries()){
        const tip=lv<5?.026:.042,color=index===0||index===ribs.length-1?trim:tint(paint,1.34);
        face([P(a,rib-tip),P(b,rib-tip),P(b,rib-tip,ribHeight),P(a,rib-tip,ribHeight)],tint(color,light*.82));
        face([P(a,rib-tip,ribHeight),P(b,rib-tip,ribHeight),P(b,rib+tip,ribHeight),P(a,rib+tip,ribHeight)],tint(color,light*1.08));
        face([P(a,rib+tip,ribHeight),P(b,rib+tip,ribHeight),P(b,rib+tip),P(a,rib+tip)],tint(color,light*.92));
        if((i+index)%3===0&&lv>=4){
          const rivet=P([(a[0]+b[0])*.5,(a[1]+b[1])*.5],rib,ribHeight+.003);
          ellipsoid(...rivet,.016,.016,.009,trim,7,3);
        }
      }
    }
    for(const end of [section[0],section.at(-1)])beam(P(end,rear,-.008),P(end,nose,-.008),.022,tint(paint,.68),6);
  }

  function ironDepotRamp(x,front,w,ground,floor,metal){
    const start=front-.028,end=front+.268;
    const P=(u,t)=>[x+w*u+(u-.5)*.078*t,start+(end-start)*t,floor+.031+(ground+.017-floor-.031)*t];
    const a=P(0,0),b=P(1,0),c=P(1,1),d=P(0,1);
    face([a,b,c,d],tint(metal,.92));
    for(const [p,q] of [[a,d],[b,c]]){
      face([p,q,[q[0],q[1],ground],[p[0],p[1],ground]],tint(metal,.63));
      beam(p,q,.015,tint(metal,.70),5);
    }
    for(let i=1;i<=3;i++){
      const t=i*.24;
      beam(P(.027,t),P(.973,t),.009,tint(metal,.66),5);
    }
    if(lv<10)return;
    for(let i=0;i<5;i++){
      const u=.06+i*.182,raised=(xx,t)=>add(P(xx,t),[0,0,.004]);
      face([raised(u,.39),raised(u+.073,.39),raised(u+.127,.64),raised(u+.054,.64)],'#dda756',.004);
    }
  }

  function ironDepotGear(kind,{x,y,right,front,eave,rise,grade,paint,frame,trim}){
    const zTop=eave+rise,side=Math.min(1.586,right-.071),amber='#d59b57';
    if(kind==='pallet'||kind==='rack'||kind==='shelves'){
      const height=kind==='pallet'?.045:kind==='rack'?.238:.349,yy=front-.416;
      for(const dy of [0,.315])bevel(side,yy+dy,grade,.106,.092,height+.039,frame,.019);
      bevel(side-.065,yy-.008,grade+height,.304,.407,.055,trim,.016);
      ironIngotPallet(side-.053,yy+.032,grade+height+.054,.267,.282,kind==='shelves'?2:1);
    }else if(kind==='braces'||kind==='rail'){
      for(const yy of [y+.278,front-.171]){
        bevel(right-.015,yy-.063,grade,.159,.133,.113,trim,.022);
        beam([right+.111,yy,grade+.103],[right-.105,yy,eave+rise*.51],.042,frame,6);
        if(kind==='rail')beam([right+.102,yy,grade+.281],[right+.097,front+.051,grade+.281],.023,trim,6);
      }
    }else if(kind==='rollers'){
      const wheelY=front+.142;
      for(const xx of [x+.078,right-.077])bevel(xx-.057,wheelY-.080,grade,.114,.171,.128,frame,.022);
      for(const yy of [wheelY-.040,wheelY+.055])tube([x+.187,yy,grade+.067],[right-.182,yy,grade+.067],.021,.021,trim,10);
    }else if(kind==='vent'||kind==='inspection'){
      const xx=(x+right)/2-(kind==='inspection'?.095:0),yy=y+.344;
      bevel(xx-.162,yy-.104,zTop-.069,.329,.242,.106,frame,.027);
      cyl(xx,yy,zTop+.034,.105,.055,trim,12);
      for(let l=0;l<4;l++)beam([xx-.069,yy-.061+l*.039,zTop+.092],[xx+.068,yy-.061+l*.039,zTop+.092],.012,frame,6);
      if(kind==='inspection'){
        roofVent(.951,front-.408,zTop-.064,.300,.239,trim);
        lamp(right-.096,front+.008,eave-.118,.044);
      }
    }else if(kind==='annex'){
      const yy=y+.374,top=grade+eave*.68;
      bevel(side-.026,yy,grade,.340,.601,top-grade,frame,.032);
      slopedCourse(side-.060,yy-.028,top-.009,.380,.657,.093,.028,paint);
      const vents=facade('x',side+.329,yy+.084);
      for(let i=0;i<4;i++)vents.slab(.012,top-.101-i*.057,.408,.026,.030,trim);
    }else if(kind==='transfer'){
      const yy=front-.444,head=eave+.140;
      bevel(side-.042,yy,grade,.354,.556,.110,frame,.024);
      ironIngotPallet(side-.009,yy+.157,grade+.112,.282,.338,2);
      for(const dy of [.043,.480]){
        bevel(side+.226,yy+dy,grade,.087,.087,head-grade,trim,.016);
        beam([side+.267,yy+dy,head-.12],[side+.081,yy+dy,head-.017],.023,frame,6);
      }
      slopedCourse(side-.081,yy-.041,head,.423,.598,.105,.031,paint);
      lamp(side+.202,yy+.550,head-.071,.032);
    }else if(kind==='hoist'||kind==='dispatch'){
      const xx=right-.093,base=front-.116,top=eave+rise*.91;
      bevel(xx-.087,base-.051,grade,.169,.119,top-grade,frame,.024);
      beam([xx,base,top+.019],[xx-.491,front+.139,top+.039],.046,trim,6);
      beam([xx,base,top-.151],[xx-.356,front+.060,top+.020],.023,frame,6);
      wheel(xx-.466,front+.137,top+.002,.064,'x');
      beam([xx-.466,front+.137,top-.047],[xx-.466,front+.137,top-.309],.012,frame,6);
      bevel(xx-.512,front+.091,top-.346,.095,.105,.075,amber,.017);
      if(kind==='dispatch'){
        bevel(.660,y+.249,zTop-.029,.584,.465,.119,frame,.025);
        roofVent(.735,y+.310,zTop+.091,.398,.342,trim);
        for(const xx of [x+.140,right-.103])lamp(xx,front+.039,eave+.031,.046);
        blockStripes(right-.073,front+.032,grade+.146,.122,.34,amber);
      }
    }else if(kind==='awning'){
      slopedCourse(x+.162,front-.048,eave+.089,right-x-.325,.231,.085,.034,paint);
      for(const xx of [x+.209,right-.207]){
        beam([xx,front-.025,eave-.071],[xx,front+.148,eave+.113],.031,trim,6);
        lamp(xx,front+.158,eave+.078,.031);
      }
    }
  }

  function stoneStorageProgression(){
    // Keep the front open and the right return low so the stored stone stays visible.
    // Each row sets the enclosure, rear height, return lengths, stock, and handling gear.
    const designs=[
      ['timber',.23,.92,.69,'loose','skids'],
      ['timber',.36,1.16,.77,'mixed','bench'],
      ['timber',.44,1.27,1.02,'split','divider'],
      ['footed',.39,1.34,.80,'mixed','steps'],
      ['footed',.57,1.23,1.13,'blocks','ramp'],
      ['masonry',.55,1.39,.87,'split','sling'],
      ['masonry',.73,1.42,1.21,'loose','divider'],
      ['masonry',.67,1.24,.96,'blocks','trolley'],
      ['iron',.81,1.34,1.16,'slabs','ramp'],
      ['iron',.75,1.26,.90,'split','jib'],
      ['iron',.88,1.39,1.22,'blocks','rack'],
      ['iron',.93,1.42,1.12,'mixed','scale'],
      ['cast',.80,1.31,.92,'slabs','gantry'],
      ['cast',.97,1.42,1.30,'split','trolley'],
      ['cast',.86,1.27,1.00,'blocks','bridge'],
      ['cast',1.00,1.42,1.18,'loose','jib'],
      ['cast',.91,1.31,.95,'slabs','scale'],
      ['cast',1.06,1.39,1.25,'blocks','rack'],
      ['cast',.97,1.37,1.12,'mixed','gantry'],
      ['cast',1.04,1.42,1.26,'slabs','bridge'],
      ['alloy',.93,1.27,.97,'split','trolley'],
      ['alloy',1.08,1.40,1.28,'blocks','gantry'],
      ['alloy',.99,1.42,1.08,'slabs','rack'],
      ['alloy',1.11,1.32,1.22,'mixed','jib'],
      ['alloy',1.04,1.43,1.16,'slabs','bridge']
    ];
    const [family,backHeight,leftRun,rightRun,stock,handling]=designs[lv-1];
    const [wall,frame,cap,deck]={
      timber:['#b48752','#835e40','#d8af74','#baa77b'],
      footed:['#aa8057','#646778','#c8b7a1','#c2b397'],
      masonry:['#999986','#536773','#c3bc9e','#b9b299'],
      iron:['#777989','#4c5c76','#a4aaa9','#aeb1a5'],
      cast:['#6d8891','#3e606f','#aebcb7','#adb6ad'],
      alloy:['#4d8691','#305564','#bbd2ca','#859d9b']
    }[family];
    const timber=family==='timber'||family==='footed',metal=!timber&&family!=='masonry';
    const plated=buildingPlotKind(type,level)==='plate',ground=plated?.024:0,grade=ground+.033;
    const left=lv===1?.294:.229,right=lv===1?1.586:1.652,back=lv===1?.391:.257;
    const thickness=timber?.101:.143;
    slopedCourse(left-.071,back-.066,ground,right-left+thickness+.139,
      Math.max(leftRun,rightRun)+.267,grade-ground,.025,deck);
    const walls=[
      ['y',left,back,right-left+thickness,backHeight],
      ['x',left,back+.094,leftRun,backHeight*.81],
      ['x',right,back+.094,rightRun,backHeight*.49]
    ];
    for(const [side,x,y,run,height] of walls){
      const w=side==='x'?thickness:run,d=side==='x'?run:thickness;
      const length=u=>side==='x'?y+u:x+u;
      const surface=facade(side,side==='x'?x+thickness:x,side==='y'?y+thickness:y);
      if(timber){
        if(family==='footed')bevel(x-.023,y-.025,grade,w+.046,d+.050,.083,cap,.021);
        const count=lv===1?1:lv===2?2:3,course=height/count;
        for(let i=0;i<count;i++){
          const tone=tint(wall,.93+.08*(i%2));
          plank(x,y,grade+.014+i*course,w,d,course-.020,tone,side==='x'?'y':'x');
        }
      }else if(metal){
        bevel(x,y,grade,w,d,height,frame,.026);
        const count=Math.ceil(run/.43),span=run/count;
        for(let i=0;i<count;i++){
          surface.slab(i*span+.021,grade+.077,span-.042,height-.118,.017,wall);
          surface.beam(i*span+.057,grade+.164,i*span+span-.065,grade+height-.072,.018,cap,.022);
        }
        surface.slab(.014,grade+.036,run-.027,.066,.031,frame);
        bevel(x-.017,y-.017,grade+height-.043,w+.034,d+.034,.065,cap,.016);
      }else{
        stone(x,y,grade,w,d,height,wall,.32);
        bevel(x-.016,y-.017,grade+height-.026,w+.033,d+.034,.064,cap,.018);
      }
      const supports=metal&&run>1.22?[.062,run*.5,run-.064]:[.068,run-.057];
      for(const at of supports){
        const px=side==='x'?x+thickness*.59:length(at),py=side==='y'?y+thickness*.60:length(at);
        if(family!=='timber')bevel(px-.097,py-.094,ground,.194,.184,.111,cap,.024);
        const post=metal?.139:.117;
        bevel(px-post/2,py-post/2,grade,post,post,height+.056,frame,.024);
        bevel(px-post*.53,py-post*.53,grade+height+.012,post*1.06,post*1.06,.047,cap,.014);
        if(lv>=3)bevel(px-post*.53,py-post*.53,grade+height*.63,post*1.06,post*1.06,.040,cap,.009);
        if(metal)for(const zz of [grade+.154,grade+height-.027])nail(px+.065,py+.069,zz,.019,'#d3d8c6');
      }
    }
    stoneStorageStock(stock,grade);
    stoneStorageGear(handling,grade,backHeight,frame,cap);
  }

  function stoneStorageStock(kind,z){
    const piles={
      loose:[[.70,.78,.270,.431],[1.08,.72,.265,.312],[1.16,1.10,.328,.388],[.64,1.23,.198,.271]],
      mixed:[[.67,.71,.257,.383],[1.03,.75,.293,.418],[.75,1.12,.232,.320]],
      split:[[.64,.77,.264,.380],[.90,.66,.235,.465],[.66,1.13,.212,.292]],
      blocks:[[.69,.71,.267,.415],[.99,.79,.228,.358],[.62,1.17,.190,.274]],
      slabs:[[.62,.73,.250,.450],[.93,.59,.241,.362],[.64,1.07,.223,.281]]
    };
    const tones=['#c0b89e','#aeaaa0','#c7bfa8','#a3a798'];
    for(const [i,[x,y,radius,height]] of piles[kind].entries()){
      const color=tones[(i+lv)%tones.length],seed=lv*3+i;
      const ring=(size,dx,dy,high,roughness)=>Array.from({length:7},(_,j)=>{
        const a=j*2*PI/7+rnd(seed)*.53,r=radius*size*(.88+.23*rnd(seed,j));
        return [x+dx+Math.cos(a)*r,y+dy+Math.sin(a)*r*.86,z+high+roughness*(rnd(j,seed)-.5)];
      });
      const base=ring(.72,0,0,0,0),side=ring(1,0,0,height*.34,.044),
        neck=ring(.77,.020,-.019,height*.80,.076),top=ring(.52,.048,-.030,height,.030);
      shellCourse(base,side,color,.79);shellCourse(side,neck,color,.95);shellCourse(neck,top,color,1.07);
      face(top,tint(color,1.14));
    }
    if(kind==='mixed'||kind==='split'){
      for(let i=0;i<2;i++)bevel(1.032+i*.244,1.204-i*.150,z,.228,.231,.161+i*.051,tones[i],.039);
      if(kind==='split')bevel(1.158,.881,z,.321,.291,.263,'#b9c0b2',.045);
    }
    if(kind==='blocks'||kind==='slabs'){
      const slabs=kind==='slabs',layers=slabs?4:2,x=slabs?1.000:1.020,y=.966,w=slabs?.550:.486,d=slabs?.326:.439;
      for(const xx of [x+.041,x+w-.102])bevel(xx,y-.043,z,.060,d+.085,.049,'#8b7258',.010);
      for(let i=0;i<layers;i++){
        const height=slabs?.071:.137,lit=i===layers-1?'#d1cab4':'#b6b5a7';
        bevel(x+i*.016,y-i*.019,z+.050+i*height,w-i*.028,d-i*.019,height-.012,lit,.025);
      }
      if(!slabs)bevel(1.298,1.439,z,.258,.198,.141,'#a9afa0',.029);
    }
    for(const [x,y,r] of [[.484,1.434,.078],[.805,1.414,.074],[1.473,.610,.081],[.957,.508,.056]])
      rock(x,y,z,r,'#a9ab96');
  }

  function stoneStorageGear(kind,z,backHeight,frame,cap){
    const yellow='#dca052',dark='#485960',wood='#a38053';
    const rails=(x,y,width,run)=>{
      for(let i=0;i<5;i++)bevel(x-.078,y+run*i/5,z,width+.157,.039,.031,wood,.008);
      for(const xx of [x,x+width])beam([xx,y,z+.039],[xx,y+run,z+.039],.019,cap,6);
    };
    if(kind==='skids'){
      for(const x of [.661,.955])plank(x,1.391,z,.106,.411,.060,wood);
    }else if(kind==='bench'){
      plank(.380,1.443,z,.555,.243,.088,wood);
      bevel(.438,1.481,z+.089,.241,.146,.124,'#a7aaa0',.018);
      beam([.758,1.502,z+.174],[.883,1.600,z+.092],.018,'#9d6f45',6);
    }else if(kind==='divider'){
      bevel(1.038,.400,z,.096,.848,.178,frame,.018);
      for(const y of [.492,1.176])bevel(1.018,y,z,.134,.117,.227,cap,.023);
    }else if(kind==='steps'){
      for(let i=0;i<3;i++)bevel(.423,1.703-i*.085,z,.449,.111,.061+i*.049,cap,.015);
    }else if(kind==='ramp'||kind==='scale'){
      slopedCourse(.742,1.388,z,.779,.511,.088,.031,dark);
      for(const x of [.789,1.453])bevel(x,1.414,z+.089,.035,.457,.015,yellow,.004);
      for(let i=0;i<5;i++)box(.848,1.477+i*.063,z+.090,.518,.012,.010,cap);
      if(kind==='scale'){
        bevel(.604,1.547,z,.114,.112,.454,frame,.017);
        bevel(.570,1.536,z+.424,.189,.132,.125,cap,.020);
        facade('y',.586,1.672).quad(.012,z+.453,.135,.052,'#f3bf70');
      }
    }else if(kind==='sling'){
      for(const x of [.412,1.538])beam([x,1.472,z],[x,1.472,z+.316],.031,frame,6);
      beam([.412,1.472,z+.299],[1.538,1.472,z+.299],.019,yellow,6);
      crate(.483,1.597,z,.212);
    }else if(kind==='trolley'){
      rails(.565,.863,.302,1.037);
      oreCart(.500,1.463,z+.025,'#82938b','#cbc7b0');
    }else if(kind==='rack'){
      for(const y of [.478,.946])bevel(1.412,y,z,.164,.112,.517,frame,.028);
      for(const h of [.12,.46]){
        bevel(1.233,.470,z+h,.415,.601,.053,cap,.017);
        bevel(1.268,.535,z+h+.055,.303,.432,.127,'#c8c5b1',.027);
      }
    }else if(kind==='jib'){
      const x=.405,y=.476,head=z+backHeight+.404,tipX=1.243,tipY=.812;
      bevel(x-.124,y-.091,z,.253,.235,.147,frame,.026);
      bevel(x-.071,y-.056,z+.131,.146,.127,head-z-.131,frame,.022);
      bevel(x-.156,y-.130,head-.092,.289,.219,.204,yellow,.031);
      beam([x,y,head+.066],[tipX,tipY,head+.011],.053,cap,6);
      beam([x,y,head-.199],[1.008,.717,head+.027],.033,frame,6);
      wheel(tipX,tipY,head-.010,.077,'x');
      beam([tipX,tipY,head-.070],[tipX,tipY,head-.332],.010,dark,6);
      beam([tipX,tipY,head-.332],[tipX+.040,tipY+.035,head-.369],.022,yellow,6);
    }else{
      const bridge=kind==='bridge',dispatch=bridge&&lv>20;
      const y=dispatch?.701:bridge?.616:.469,head=z+backHeight+(bridge?.430:.321);
      for(const x of [.278,1.696]){
        bevel(x-.087,y-.066,z,.174,.159,head-z,frame,.025);
        beam([x,y+.220,z+backHeight*.72],[x,y,head-.012],.031,cap,6);
      }
      for(const shift of bridge?[0,.207]:[0]){
        bevel(.220,y+shift-.056,head-.004,1.530,.127,.106,cap,.024);
        bevel(.271,y+shift-.036,head+.081,1.429,.087,.039,frame,.010);
      }
      if(bridge)for(const x of [.230,1.637])bevel(x,y,head+.011,.113,.269,.088,frame,.019);
      const headX=bridge?1.085:.701;
      bevel(headX-.124,y-.073,head-.097,.249,bridge?.336:.200,.127,yellow,.028);
      wheel(headX+.128,y+.056,head-.026,.061,'x');
      beam([headX,y+.062,head-.091],[headX,y+.062,head-.314],.015,dark,6);
      bevel(headX-.073,y+.003,head-.356,.146,.128,.072,frame,.018);
      if(bridge){
        rails(.820,1.301,.359,.561);
        bevel(.717,1.580,z,.575,.312,.096,frame,.020);
        for(const x of [.753,1.226])box(x,1.617,z+.098,.040,.246,.012,yellow);
      }
      if(dispatch){
        blockStripes(.758,1.884,z+.025,.495,.057,'#edb958');
        bevel(1.343,y+.024,head+.112,.242,.225,.150,frame,.025);
        for(const yy of [y+.058,y+.146])tube([1.363,yy,head+.225],[1.558,yy,head+.225],.044,.044,cap,10);
        lamp(1.691,y+.224,head-.182,.040);
      }
    }
  }
  function market(){
    const h=.70+tier*.114+stage*.027,green='#53845f',bright='#85ac70';
    if(tier===0){
      truss(.28,.40,.105,1.42,.81,h,'#957456');
      bevel(.25,.80,.13,1.47,.40,.35,'#ba9260',.037);
      bevel(.24,.77,.43,1.49,.46,.08,'#cda779',.024);
    }else{
      bevel(.18,.26,.105,1.60,1.19,h-.105,plaster,.049);
      ribbedRoof(.17,.24,h,1.62,1.18,.20,tier>=3?green:'#947a54');
      glassBand('y',.27,1.459,.29,.56,.42,2);
      glassBand('y',1.08,1.459,.28,.58,.42,2);
      glassBand('x',1.789,.46,.33,.68,.38,3);
      door('y',.81,1.457,.17,.25,.55);
      bevel(.34,1.43,h-.10,1.32,.075,.16,green,.020);
      for(let i=0;i<3;i++)box(.88+i*.105,1.506,h-.045,.067,.019,.059,'#e8dcad');
      if(tier>=3)vent(1.02,.48,h+.194,.46,.30);
      if(tier>=2){
        for(const x of [.208,1.682])slopedCourse(x,1.358,.103,.145,.178,.41,.034,'#78917d');
        if(tier===4)bevel(.29,.47,h+.076,.65,.47,.14,'#739584',.033);
      }
    }
    const front=tier===0?1.63:1.77,back=tier===0?.37:1.42,w=1.56;
    const canopy=tier===0?h+.105:.76+tier*.055;
    for(let i=0;i<9;i++){
      const a=.22+w*i/9,b=.22+w*(i+1)/9,col=i%2?'#f0dfac':bright;
      face([[a,back,canopy+.25],[b,back,canopy+.25],[b,front,canopy],[a,front,canopy]],col);
      face([[a,front,canopy],[b,front,canopy],[b,front,canopy-.083],[a,front,canopy-.083]],tint(col,.84));
    }
    for(const [x,y] of [[.34,1.64],[1.32,1.62]]) {
      crate(x,y,.108,.19);
      for(let i=0;i<4;i++)ellipsoid(x+.044+(i%2)*.10,y+.043+Math.floor(i/2)*.092,.311,.041,.039,.045,i%2?'#d7944e':'#be6449',6,4);
    }
    if(tier===4){bevel(.21,.46,h+.12,.28,.29,.175,'#849780',.025);lamp(1.55,1.50,.54,.052);}
  }
  function buildersLodge(){
    const h=.71+tier*.116+stage*.029,d=.95+tier*.039;
    if(tier===0){
      truss(.26,.32,.11,1.28,.84,h,'#99734c');
      ribbedRoof(.25,.29,h+.10,1.40,.91,.26,amber);
      plank(.44,.48,.14,1.03,.21,.50,'#ab8255','x');
    }else{
      bevel(.20,.26,.105,1.34,d,h-.105,tier<3?'#bb9a72':plaster,.048);
      ribbedRoof(.16,.23,h,1.44,d,.24,tier>=3?naval:'#a6714b');
      glassBand('y',.34,.275+d,.54,.39,.23,2);
      door('y',.95,.279+d,.16,.38,.51);
      if(tier>=2)chimney(1.16,.40,h+.17,.22,.30+stage*.05);
      if(tier>=3){
        truss(1.53,.74,.12,.24,.78,.76,iron);
        ribbedRoof(1.45,.71,.87,.37,.83,.16,amber);
        for(let j=0;j<3;j++)plank(1.60,.72+j*.18,.25,.18,.41,.046,'#c79964');
        slopedCourse(1.45,.79,.11,.39,.675,.14,.065,'#8f9887');
      }
    }
    for(const x of [.30,.90])bevel(x,1.56,.104,.094,.10,.28,'#9d764d',.015);
    bevel(.23,1.48,.38,.83,.32,.089,'#ba915d',.025);
    toolbox(.32,1.55,.48);
    box(.62,1.58,.472,.29,.17,.012,'#c7cdd2');
    for(let i=0;i<3;i++)box(.65,1.62+i*.029,.486,.156,.009,.004,'#738f96');
    if(tier===4){flag(1.48,.31,h+.06,'#b87952',.72);vent(.52,.41,h+.21,.35,.26);}
  }
  function wallProgression(){
    // Each pier course gives its height, width, depth, corner cut and material.
    // The optional offsets shift the upper faces of split timber and rough stone.
    const designs=[
      {link:[.171,.44,'#a06c3c','#d9a66a'],pier:[ // Split oak with rope lashings
        [0,.290,.240,.062,'#77634a'],[.085,.265,.228,.056,'#9d683b'],
        [.318,.253,.216,.052,'#b6844f'],[.351,.282,.245,.059,'#c3a071'],
        [.421,.278,.241,.059,'#d8b479'],[.448,.260,.221,.053,'#af8554'],
        [.573,.243,.210,.049,'#ba8650'],[.699,.113,.115,.028,'#d9a365',-.028,.022],
        [.726,.048,.066,.017,'#e3b87d',-.042,.022]
      ]},
      {link:[.246,.47,'#8d8476','#af9d86'],pier:[ // Rough fieldstone
        [0,.426,.337,.116,'#746f63'],[.086,.437,.349,.107,'#9c9380'],
        [.219,.387,.309,.086,'#a69b88',-.009], [.236,.340,.284,.093,'#615d54',-.009],
        [.259,.391,.332,.102,'#a99a86',.029], [.421,.352,.308,.089,'#a49682',.021],
        [.447,.311,.274,.079,'#6e6257',.010], [.476,.371,.343,.101,'#beac95',-.015],
        [.628,.334,.309,.091,'#b0a28f',-.026], [.733,.262,.251,.087,'#d0bfaa',-.036,.011]
      ]},
      {link:[.278,.50,'#a39e92','#c5bdac'],pier:[ // Dressed limestone
        [0,.429,.395,.066,'#7c837d'],[.105,.439,.409,.067,'#8e968d'],
        [.172,.382,.365,.058,'#a4a69a'],[.567,.362,.337,.057,'#b0a898'],
        [.717,.333,.305,.053,'#bbb4a4',.010,-.006],
        [.801,.261,.240,.060,'#d1c8b7',.017,-.017]
      ]},
      {link:[.295,.534,'#666c60','#a4a28a'],pier:[ // Dark ashlar with a stepped coping
        [0,.493,.429,.067,'#626d61'],[.104,.498,.454,.072,'#7c8170'],
        [.160,.432,.390,.059,'#9a967d'],[.556,.390,.363,.045,'#747765'],
        [.606,.409,.382,.049,'#8b8872'],[.645,.473,.426,.052,'#aaa48d'],
        [.729,.438,.397,.051,'#bdaf90'],[.773,.337,.320,.041,'#68675e'],
        [.845,.272,.249,.033,'#8b8775']
      ]},
      {link:[.285,.570,'#434d55','#68797b'],pier:[ // Narrow basalt with a pale chisel-hewn crown
        [0,.442,.386,.091,'#434e4d'],[.092,.450,.408,.101,'#535d5a'],
        [.180,.381,.342,.091,'#606867'],[.638,.346,.311,.101,'#404b51'],
        [.738,.350,.313,.110,'#637273'],[.839,.298,.265,.073,'#9d998b',-.014,.004],
        [.916,.230,.201,.067,'#bcb09b',-.037,.013]
      ]},
      {link:[.318,.61,'#526171','#81919e'],pier:[ // Riveted iron over a slate core
        [0,.518,.444,.089,'#414b52'],[.116,.506,.454,.088,'#74838b'],
        [.207,.411,.379,.071,'#5c6571'],[.566,.356,.353,.070,'#4e5d70'],
        [.614,.417,.402,.092,'#8a9aa6'],[.703,.415,.396,.100,'#617282'],
        [.767,.361,.343,.079,'#303f52'],[.890,.325,.293,.072,'#465568'],
        [.961,.217,.204,.053,'#657d8d']
      ]},
      {link:[.339,.65,'#515b55','#7f8980'],pier:[ // Buttressed charcoal granite
        [0,.540,.448,.101,'#454f4b'],[.140,.472,.415,.104,'#626d66'],
        [.362,.408,.363,.107,'#707f75'],[.718,.345,.329,.089,'#475653',-.012,.005],
        [.853,.355,.326,.085,'#677168',-.020,.010],
        [.949,.276,.259,.062,'#9c9d88',-.052,-.004],
        [.997,.186,.189,.045,'#b1aa96',-.067,-.011]
      ]},
      {link:[.349,.69,'#3b586c','#7c9ba7'],pier:[ // Blue enamel and a silver crown
        [0,.572,.502,.087,'#40505c'],[.101,.569,.520,.074,'#788992'],
        [.167,.477,.438,.066,'#455e75'],[.201,.484,.445,.066,'#54ccdc'],
        [.241,.470,.423,.064,'#258caa'],[.379,.406,.374,.065,'#307197'],
        [.674,.369,.359,.062,'#42617d'],[.730,.404,.372,.061,'#557790'],
        [.812,.408,.380,.068,'#b5cacb'],[.946,.366,.339,.055,'#a9b7c3'],
        [1.036,.292,.272,.045,'#dce8e6']
      ]}
    ];
    const level=Math.min(lv,designs.length),{link,pier}=designs[level-1];
    const mask=(Number.isInteger(options.mask)?options.mask:5)&15;
    for(const [bit,dx,dy] of [[1,1,0],[2,0,1],[4,-1,0],[8,0,-1]])
      if(mask&bit)wallLink(dx,dy,level,link);

    const pierStart=F.length;
    let previous;
    for(const [z,w,d,corner,color,x=0,y=0] of pier){
      const contour=clippedRing(.5+x-w/2,.5+y-d/2,z,w,d,corner);
      if(previous)shellCourse(previous,contour,color);
      else face(contour.slice().reverse(),tint(color,.65));
      previous=contour;
    }
    face(previous,tint(pier.at(-1)[4],1.12));

    if(level===1){
      // Rope ridges and the exposed splits break up the broad oak faces.
      for(const z of [.365,.387,.409]){
        beam([.395,.627,z],[.599,.626,z+.011],.010,'#a98250',6);
        beam([.641,.407,z],[.641,.593,z+.008],.010,'#b18b5a',6);
      }
      beam([.477,.614,.125],[.483,.617,.279],.011,'#8d603d',5);
      beam([.552,.610,.495],[.549,.604,.574],.008,'#96643a',5);
    }else if(level===2){
      for(const [x,y,r] of [[.723,.638,.061],[.331,.724,.050],[.212,.426,.054]])rock(x,y,.012,r,'#a7997e');
    }else if(level===3){
      const surface=facade('y',.363,.679);
      surface.beam(0,.227,.081,.203,.008,'#7d8075',.004);
      surface.beam(.081,.203,.130,.210,.007,'#878779',.004);
      surface.beam(.205,.543,.282,.556,.008,'#d0c6b0',-.007);
    }else if(level===4){
      const plaque=facade('y',.461,.684);
      plaque.slab(0,.376,.092,.123,.013,'#545d55');
      plaque.beam(.020,.394,.069,.478,.012,'#c7a579',.017);
    }else if(level===5){
      const seam=facade('y',.384,.659);
      seam.beam(.036,.213,.048,.607,.013,'#697a79',.008);
      seam.beam(.164,.242,.159,.466,.009,'#556762',.011);
    }else if(level===6){
      for(const x of [.382,.616]){
        tube([x,.686,.479],[x,.716,.479],.024,.019,'#c09a63',8);
        tube([x,.698,.281],[x,.733,.281],.027,.021,'#b7915c',8);
      }
      const plate=facade('x',.710,.397);
      plate.beam(.012,.199,.153,.387,.019,'#88a1a8');
    }else if(level===7){
      for(const [x,y,w,d,h] of [[.267,.595,.159,.165,.334],[.604,.625,.163,.168,.392],[.607,.262,.164,.156,.279]])
        slopedCourse(x,y,.027,w,d,h,.035,'#81908a');
      rock(.782,.725,.013,.068,'#75817b');
    }else{
      const plate=facade('y',.357,.680);
      plate.slab(.037,.448,.214,.123,.019,'#324b63');
      plate.slab(.071,.478,.144,.037,.023,'#7ed5db',.007);
      plate.slab(.100,.515,.086,.020,.029,'#a0e2e1',.006);
      bevel(.423,.423,1.024,.154,.154,.036,'#94adba',.016);
    }
    for(const {p,color,bias} of F.splice(pierStart)){
      face(p.map(([x,y,z])=>[
        .5+(x-.5)*wallThicknessScale,.5+(y-.5)*wallThicknessScale,z*wallHeightScale
      ]),color,bias);
    }
  }

  function wallLink(dx,dy,level,[width,height,body,coping]){
    // Runs end exactly on the tile edge so different heights can meet cleanly.
    const point=(distance,offset,z)=>[
      .50+dx*distance-dy*offset*wallThicknessScale,
      .50+dy*distance+dx*offset*wallThicknessScale,
      z*wallHeightScale
    ];
    const course=(w,bottom,top,color,from=0,to=.5)=>{
      const half=w/2,cut=Math.min(.025,(top-bottom)*.40);
      const profile=[[-half,bottom],[half,bottom],[half,top-cut],[half-cut,top],[-half+cut,top],[-half,top-cut]];
      const start=profile.map(([u,z])=>point(from,u,z)),end=profile.map(([u,z])=>point(to,u,z));
      for(let i=0;i<profile.length;i++){
        const j=(i+1)%profile.length;
        const normal=norm(cross(sub(start[j],start[i]),sub(end[i],start[i])));
        face([start[i],start[j],end[j],end[i]],tint(color,.87+normal[2]*.22+normal[1]*.11-normal[0]*.096));
      }
      face(start.slice().reverse(),tint(color,.79));
      face(end,tint(color,.88+dy*.11-dx*.096));
    };
    if(level===1){
      course(.102,.146,.223,body);
      course(.104,.333,.402,body);
      for(const [distance,top] of [[.272,height+.084],[.418,height+.018]]){
        course(width,.019,top,body,distance-.066,distance+.062);
        course(width+.016,top-.064,top,coping,distance-.062,distance+.058);
      }
      return;
    }
    course(width+.039,0,.093,tint(body,.87));
    course(width,.076,height-.047,body);
    course(width+.025,height-.067,height,coping);
    if(level===2){
      course(width+.023,.105,.236,tint(body,1.09),.192,.353);
      course(width+.018,.260,height-.080,tint(coping,.93),.288,.473);
    }else if(level===3||level===4){
      course(width+.006,.275,.295,tint(body,.72));
    }else if(level===6){
      course(width+.014,.340,.371,'#ad956e',.206,.472);
    }else if(level===7){
      course(width+.041,.092,.153,'#879387',.216,.431);
    }else if(level===8){
      course(width+.014,.179,.211,'#60c7d8');
    }
  }


  function oreCart(x,y,z,material,ore='#b4b7a5'){
    for(const dx of [.02,.30])for(const dy of [.033,.26]){
      tube([x+dx-.018,y+dy,z+.045],[x+dx+.017,y+dy,z+.045],.058,.058,'#536661',8);
    }
    bevel(x,y,z+.061,.32,.29,.125,material,.022);
    for(const dx of [.02,.28])bevel(x+dx-.008,y+.007,z+.067,.033,.274,.132,'#738984',.010);
    for(const [dx,dy,r] of [[.085,.091,.058],[.22,.185,.065],[.11,.218,.057],[.234,.087,.042]])rock(x+dx,y+dy,z+.178,r,ore);
    beam([x+.051,y+.285,z+.138],[x+.269,y+.285,z+.138],.012,'#ceb58c',5);
  }
  function stockRack(x,y,z,w,d,h,material){
    for(const xx of [x,x+w])for(const yy of [y,y+d])beam([xx,yy,z],[xx,yy,z+h],.023,material);
    for(const t of [.14,.58,.97])plank(x-.027,y-.026,z+h*t,w+.054,d+.052,.048,tint(material,1.12),'x');
    beam([x,y,z+.13],[x+w,y,z+h-.02],.015,material);
  }
  function conveyor(x,y,z,w,d,slant=0){
    const rollerCount=5;
    for(let i=0;i<rollerCount;i++){
      const t=i/(rollerCount-1),yy=y+t*d,zz=z+slant*t;
      tube([x,yy,zz],[x+w,yy,zz],.034,.034,i%2?galvanised:iron,8);
    }
    for(const xx of [x,x+w])beam([xx,y-.036,z-.025],[xx,y+d+.036,z+slant-.025],.027,amber);
    for(const xx of [x+.04,x+w-.04])beam([xx,y+d,.14],[xx,y+d,z+slant-.04],.027,iron);
  }
  function crateStacks(x,y,z,count,color='#a57f58'){
    for(let i=0;i<count;i++){
      const s=.22-i*.016,xx=x+i*.015,yy=y+i*.014;
      bevel(xx,yy,z,s,s*.79,s*.73,color,.024);
      box(xx+.037,yy+s*.79-.002,z+s*.45,s-.074,.014,.032,'#dac292');
      z+=s*.70;
    }
  }
  function buildingFittings(){
    switch(type){
      case 'mine': {
        if(lv>=2){
          const cap=.16+stage*.023;
          for(const x of [.51,1.26]){
            plank(x,.58,.07,.13,.78,cap,'#94724c');
            for(const y of [.66,1.24])nail(x+.07,y,cap+.077,.018,'#70827a');
          }
        }
        if(lv>=4&&lv<=7){
          truss(.70,1.02,.105,.51,.20,.49,'#a27c53');
          wheel(1.19,1.27,.53,.10,'x');
          beam([.91,1.26,.52],[.91,1.26,.24],.010,'#655d4e');
        }
        if(lv>=6)oreCart(.74,1.56,.069,lv<15?'#a48358':naval,'#d7ae54');
        if(lv>=9)crateStacks(.18,1.38,.077,lv>=17?3:2);
        if(lv>=11){
          const z=.29+stage*.033;
          tube([1.50,.57,.25],[1.56,1.03,z+.22],.073,.073,galvanised,9);
          tube([1.56,1.03,z+.22],[1.56,1.42,z+.22],.074,.074,iron,9);
        }
        if(lv>=14)conveyor(.30,.67,.22,.25,.51,.23);
        if(lv>=17){
          bevel(.21,.19,.12,.40,.32,.24,amber,.042);
          vent(.26,.25,.365,.27,.21);
        }
        if(lv>=21){
          const top=1.38+stage*.032;
          rail([1.39,.54,top],[1.75,.54,top],iron,.235);
          rail([1.75,.54,top],[1.75,1.14,top],iron,.235);
          for(let i=0;i<6;i++)beam([1.52,1.13,.33+i*.187],[1.73,1.13,.33+i*.187],.018,'#a9b3a6');
        }
        if(lv>=24)lamp(1.79,1.38,.62,.057);
        break;
      }
      case 'forge': {
        const y=lv>=15?1.49:1.35;
        for(const x of [.32,.93,1.58])bevel(x,y+.025,.11,.097,.097,.13,'#79776a',.021);
        if(lv<=5){
          bevel(.95,1.65,.11,.24,.20,.09,'#9a865f',.025);
          for(const x of [1.00,1.08])beam([x,1.69,.20],[x+.07,1.85,.203],.012,'#687c77',5);
        }
        if(lv>=3)stockRack(1.48,.54,.116,.27,.50,.43+stage*.024,'#866f55');
        if(lv>=6){
          bevel(1.23,1.63,.115,.44,.20,.25,iron,.031);
          wheel(1.64,1.77,.39,.09,'y');
        }
        if(lv>=9)toolbox(.75,1.53,.111);
        if(lv>=12){
          cyl(.29,.44,.115,.133,.48,iron,10);
          cyl(.29,.44,.595,.103,.072,amber,10);
          tube([.30,.44,.64],[.30,.79,.64],.055,.055,galvanised,8);
        }
        if(lv>=16)roofVent(.92,.50,1.25+stage*.028,.52,.37,'#708581');
        if(lv>=19){
          rail([1.17,.36,1.31],[1.76,.36,1.31],iron,.185);
          rail([1.76,.36,1.31],[1.76,.87,1.31],iron,.185);
        }
        if(lv>=22){
          const h=1.38+stage*.031;
          tube([.94,.91,h],[.94,1.38,h+.19],.085,.072,'#85958d',10);
          tube([.94,1.38,h+.19],[.94,1.68,h+.19],.067,.067,iron,10);
        }
        break;
      }
      case 'armycamp': {
        if(lv<=6){
          const board=.30;
          for(const xx of [board,board+.25])beam([xx,1.47,.11],[xx,1.47,.37],.017,'#916d4d');
          bevel(board-.022,1.44,.35,.29,.096,.083,'#a48961',.018);
          for(let i=0;i<3;i++)box(board+.032+i*.073,1.53,.379,.031,.017,.021,'#d0bb8c');
        }
        if(lv>=3)for(const y of [1.57,1.72])sack(.25,y,.115,.090,'#b5ad86');
        if(lv>=6)crateStacks(1.49,1.46,.11,2);
        if(lv>=9){
          const xx=.17,y=.32;
          for(const yy of [y,y+.28])beam([xx,yy,.115],[xx,yy,.46],.021,'#937459');
          beam([xx,y,.42],[xx,y+.28,.42],.026,'#a2835a');
          box(xx-.03,y+.032,.34,.083,.205,.053,'#738476');
        }
        if(lv>=12){
          truss(1.49,.67,.106,.28,.53,.61,'#838a71');
          ribbedRoof(1.44,.63,.69,.34,.60,.15,'#748975');
        }
        if(lv>=14){
          lamp(.37,1.56,.79,.046);
          roofVent(.75,.49,1.08+stage*.028,.28,.30,'#75877d');
        }
        if(lv>=17){
          rail([.42,.27,.12],[.42,.78,.12],'#918a68',.23);
          for(const y of [.48,.72])toolbox(1.58,y,.124,amber);
        }
        if(lv>=21){
          beltPlatform(.29,1.60,.52,'#a28d6a');
          signalMast(1.50,.49,1.51,.26+stage*.065);
        }
        if(lv>=24)lamp(1.70,1.53,.97,.060);
        break;
      }
      case 'market': {
        if(lv<=6){
          bevel(.85,1.65,.114,.23,.16,.105,'#a48662',.022);
          for(let i=0;i<3;i++)ellipsoid(.885+i*.074,1.72,.233,.045,.041,.043,i%2?'#c37f54':'#92a766',6,4);
        }
        if(lv>=2)for(const x of [.33,1.34]){
          box(x,1.66,.291,.17,.043,.068,'#c8ad7b');
          box(x+.038,1.705,.308,.094,.016,.033,'#e9d9a6');
        }
        if(lv>=5)planter(.17,1.33,.104,.17,.31);
        if(lv>=8){
          bevel(1.69,1.51,.12,.17,.27,.10,'#a78b63',.017);
          bevel(1.69,1.57,.20,.16,.12,.27,'#678565',.025);
          for(let i=0;i<3;i++)box(1.716,1.682,.28+i*.055,.096,.025,.027,'#e2d5ac');
        }
        if(lv>=11)stockRack(1.55,.49,.11,.25,.51,.52,'#7f8a6c');
        if(lv>=15)for(const x of [.37,1.53])lamp(x,1.543,.78,.044);
        if(lv>=18){
          bevel(.58,.43,1.22+stage*.028,.52,.35,.18,'#829884',.020);
          glassBand('y',.63,.782,1.26+stage*.027,.42,.10,3);
        }
        if(lv>=22)roofVent(1.42,.60,1.28+stage*.03,.25,.37,'#82958b');
        if(lv>=24)crateStacks(.36,1.76,.11,2);
        break;
      }
      case 'builderhut': {
        if(lv<=6){
          bevel(.98,1.62,.475,.104,.134,.080,iron,.014);
          beam([1.065,1.688,.519],[1.17,1.688,.519],.011,'#aab6a9',6);
        }
        if(lv>=2)for(const x of [.31,.89])beam([x,1.63,.12],[.65,1.63,.34],.021,'#95704d');
        if(lv>=5)for(let i=0;i<3;i++)log(1.47+i*.102,1.50,.108,.045,.31);
        if(lv>=8)stockRack(1.60,.38,.110,.20,.57,.48,'#9e8661');
        if(lv>=11){
          bevel(.26,1.39,.116,.16,.44,.15,iron,.025);
          wheel(.41,1.60,.21,.066,'x');
        }
        if(lv>=15)for(const y of [.71,1.00,1.27])beam([1.69,y,.39],[1.54,y,.63],.025,iron);
        if(lv>=18){lamp(1.20,1.43,.76,.049);rail([1.57,.72,.26],[1.83,.72,.26],iron,.17);}
        if(lv>=21)roofVent(.53,.61,1.45+stage*.026,.42,.30,'#86958e');
        if(lv>=24)plank(1.57,1.01,.33,.28,.46,.057,'#bd9666','x');
        break;
      }
      case 'statue': {
        if(lv>=3)for(const x of [.27,.74])bevel(x-.046,.78,.035,.092,.10,.14,'#a0a68e',.017);
        if(lv>=7)for(let i=0;i<4;i++)box(.35+i*.079,.779,.12,.066,.024,.030,'#b5b897');
        if(lv>=11)for(const y of [.30,.49,.69])bevel(.79,y,.037,.09,.097,.10,'#a2a995',.017);
        if(lv>=15)planter(.12,.22,.024,.13,.42);
        if(lv>=19)for(const [x,y] of [[.24,.63],[.74,.27]])rock(x,y,.05,.059,'#b4bca8');
        if(lv>=23)for(const x of [.31,.70])lamp(x,.79,.22,.034);
        break;
      }
      case 'fountain': {
        for(let i=0;i<12;i++){
          const a=i*PI/6,x=1+Math.cos(a)*.704,y=1+Math.sin(a)*.704;
          bevel(x-.054,y-.030,.418,.108,.059,.031,'#a5b0a0',.012);
        }
        for(const z of [.325,.432,.571])ring(1,1,z,.126,.096,.022,'#bec9b5',12);
        break;
      }
      case 'flowerbed': {
        for(let i=0;i<12;i++){
          const a=(i+.5)*PI/6,x=.5+Math.cos(a)*.414,y=.5+Math.sin(a)*.414;
          rock(x,y,.187,.026,'#c7b894');
        }
        break;
      }
      case 'lantern': {
        for(const [x,y] of [[.33,.36],[.67,.35],[.33,.64],[.67,.64]])cyl(x,y,.198,.027,.044,'#929781',8);
        ring(.50,.50,.708,.058,.042,.029,'#bca36c',9);
        break;
      }
    }
  }
  function beltPlatform(x,y,width,color){
    bevel(x,y,.109,width,.22,.088,color,.020);
    for(let i=0;i<3;i++)box(x+.038+i*width*.26,y+.20,.176,width*.16,.025,.028,'#dcc298');
  }


  function finishedBuilding(){
    buildingFittings();
    return F;
  }
  if(type==='hq'){headquartersProgression();return F;}
  if(type==='lumber'){sawmillProgression();return F;}

  switch(type){
    case 'cottage': cottageProgression(); return F;
    case 'mine': goldMine(); return finishedBuilding();
    case 'ironmine': ironMineProgression(); return F;
    case 'quarry': quarryProgression(); return F;
    case 'barracks': barracksProgression(); return F;
    case 'armycamp': armyCamp(); return finishedBuilding();
    case 'radar': radarStation(); return F;
    case 'sculptor': statueWorkshop(false); return F;
    case 'statuestorage': statueWorkshop(true); return F;
    case 'earthstatue': case 'waterstatue': case 'firestatue': case 'airstatue': elementalStatue(types[type].statueElement); return F;
    case 'forge': foundry(); return finishedBuilding();
    case 'cannon': cannonProgression(); return F;
    case 'mortar': mortarProgression(); return F;
    case 'machinegun': machineGunProgression(); return F;
    case 'flamethrower': flamethrowerProgression(); return F;
    case 'rocketlauncher': rocketLauncherProgression(); return F;
    case 'emplauncher': empLauncherProgression(); return F;
    case 'landmine': landMine(); return F;
    case 'antitankmine': antiTankMine(); return F;
    case 'empmine': empMine(); return F;
    case 'wall': wallProgression(); return F;
    case 'goldstorage': goldStorageProgression(); return F;
    case 'woodstorage': woodStorageProgression(); return F;
    case 'stonestorage': stoneStorageProgression(); return F;
    case 'ironstorage': ironStorageProgression(); return F;
    case 'bunker': resourceBunker(); return F;
    case 'market': market(); return finishedBuilding();
    case 'builderhut': buildersLodge(); return finishedBuilding();
    case 'tower': watchtowerProgression(); return F;
  }

  // Each era adds equipment and structural parts on the original footprint.
  function upgradeStructure(){
    const era=Math.floor((lv-1)/5),step=(lv-1)%5;
    const [frame,trim,light]=[
      ['#9b643d','#cba976','#f6d18c'],
      ['#677e7c','#b5b5a2','#ffb660'],
      ['#314f64','#8babbc','#ffac78'],
      ['#285369','#689da9','#63e3c4'],
      ['#223959','#b6cee0','#7af6df']
    ][era];
    if(era){
      for(const f of F){
        const i=parseInt(f.color.slice(1),16),r=i>>16,g=i>>8&255,b=i&255,value=Math.max(r,g,b);
        if(value<55)continue;
        const target=parseInt(tint(r>b*1.2&&r>g*1.09?trim:frame,.55+value/350).slice(1),16);
        f.color='#'+[16,8,0].map(s=>Math.round((i>>s&255)*(1-era*.17)+(target>>s&255)*era*.17).toString(16).padStart(2,'0')).join('');
      }
    }
    const h=.39+era*.22+step*.037,depth=.075+step*.028+era*.049;
    const duct=(x,y,z,w,d,height)=>{
      bevel(x,y,z,w,d,height,frame,.046);
      bevel(x+.02,y+.02,z+height-.018,w-.04,d-.04,.076,trim,.033);
      const f=facade('y',x,y+d);
      f.slab(w*.13,z+height*.29,w*.74,height*.34,.02,'#243743');
      for(let j=0;j<=era;j++)f.slab(w*(.20+j*.14),z+height*.37,w*.075,height*.17,.025,light);
    };
    const cell=(x,y,z,r,height)=>{
      cyl(x,y,z,r,height,frame,12,r*.94);
      for(const band of [.15,.81])ring(x,y,z+height*band,r+.023,r-.016,.041,trim,12);
      cyl(x,y,z+height,r*.57,.065,light,10);
      if(era>=3)beam([x,y+r,z+height*.32],[x,y+r,z+height*.67],.024,light);
    };
    const beacon=(x,y,z,height)=>{
      cyl(x,y,z,.07,height,frame,8,.04);
      ring(x,y,z+height,.12,.078,.045,trim,10);
      tube([x,y,z+height],[x,y,z+height+.13+step*.023],.067,.031,light,8);
    };
    const pipe=(a,b)=>beam(a,b,.031+era*.005,trim);
    const span=type==='statue'?1:2;
    bevel(.15,span-.24,.07,span-.30,.16,depth,frame,.024);
    bevel(.17,span-.232,.058+depth,span-.34,.144,.038,trim,.012);
    for(let j=0;j<=step;j++)box(.188+j*(span-.36)/(step+1),span-.096,.075,.035,.029,depth*.68,light);
    if(!era)return;

    switch(type){
      case 'windmill':
        duct(1.55,.24,.12,.32,.37,h*.81);
        if(era>=2)cell(.34,.44,.13,.15,h*.59);
        if(era>=3)pipe([.34,.44,h*.57],[.97,.67,1.26]);
        break;
      case 'statue':
        if(era>=2)ring(span*.5,span*.5,.20+h*.19,span*.43,span*.37,.038,light,16);
        duct(span-.33,.20,.10,.20,.24,h*.41);
        if(era>=3)beacon(span-.24,.32,.10+h*.41,h*.16);
        break;
    }
  }

  if(!imported)switch(type) {
    case 'farm': {
      const open=lv<4,rows=open?4:5,spacing=open?.36:.33;
      const x=open?.16:.09,y=open?.19:.09,w=open?1.60:1.82,d=open?1.48:1.82;
      const soil=roundedRing(x,y,.072,w,d,.105);
      const bank=roundedRing(x-.045,y-.045,.037,w+.09,d+.09,.145);
      shellCourse(bank,soil,'#a17c51');
      face(soil,'#926b49');
      const beds=Array.from({length:rows},(_,row)=>{
        const x=(open?.25:.18)+row*spacing;
        const y=open?.25+(row%2)*.048:.17;
        const end=open?1.59-(row%2)*.072:1.79;
        // Leave room for the late farm's machinery at the back of the outer row.
        const start=lv>=14&&row===rows-1?1.18:y;
        return {x,y:start,end};
      });
      for(const [row,bed] of beds.entries()){
        const depth=bed.end-bed.y;
        bevel(bed.x,bed.y,.067,.24,depth,.047,row%2?'#6f5035':'#805936',.018);
        for(let j=0;j<3;j++)box(bed.x+.025,bed.y+.095+j*depth*.28,.11,.16,.022,.011,'#9b6a42');
      }
      const cropStart=F.length;
      const wheat=typeof coastalModels!=='undefined'&&Object.hasOwn(coastalModels,'wheatClump');
      for(const [row,bed] of beds.entries()){
        const depth=bed.end-bed.y,margin=.12,spacing=lv<10?.27:.24;
        const count=Math.max(2,Math.ceil((depth-margin)/spacing));
        for(let j=0;j<count;j++){
          const x=bed.x+.12+(rnd(row,j)-.5)*.061;
          const y=bed.y+margin+j*(depth-2*margin)/(count-1)+(rnd(j,row)-.5)*.034;
          const z=.114,size=(open?.66+lv*.035:.78)+rnd(j,row)*.20+stage*.012;
          if(wheat){
            for(const grain of importedMesh('wheatClump',1+(row+j*2)%3)){
              face(grain.p.map(([a,b,c])=>[x+(a-.5)*size,y+(b-.5)*size,z+c*size]),grain.color);
            }
          }else{
            beam([x,y,z],[x+.025,y,z+.35],.018,'#a0a251');
            ellipsoid(x+.025,y,z+.34,.05,.04,.09,'#e5ba61',7,4);
          }
        }
      }
      for(let i=cropStart;i<F.length;i++)F[i].part='crops';
      if(!open){
        fence([.11,.11],[1.90,.11],.35);
        fence([1.90,.11],[1.90,1.89],.35);
        fence([.11,1.90],[.62,1.90],.35);
        fence([1.37,1.90],[1.90,1.90],.35);
      }
      sack(.32,1.73,open?.018:.105,.103);
      beam([1.57,1.82,.08],[1.63,1.57,.12],.015,'#9d7852');
      tube([1.54,1.555,.117],[1.72,1.565,.114],.018,.017,'#7d8880',6);
      for(let i=0;i<3;i++)beam([1.55+i*.069,1.555,.117],[1.55+i*.069,1.526,.065],.009,iron);
      if(lv>=2)for(let n=0;n<4;n++)bevel(.737+n*.14,1.76,.03,.12,.12,.034+stage*.010,'#c5aa7d',.012);
      if(lv>=6)barrel(1.77,1.83,.12,.096,.19+tier*.056+stage*.026);
      if(lv>=8){
        const h=.47+tier*.055+stage*.023;
        beam([.20,.33,.11],[.20,.33,h],.034,'#8b7354');
        beam([.20,1.46,.11],[.20,1.46,h],.034,'#8b7354');
        beam([.20,.33,h],[.20,1.46,h],.021,'#a1835f');
      }
      if(lv>=11){
        bevel(.23,.17,.097,.67,.115,.078,'#819493',.022);
        for(const x of [.30,.52,.74])box(x,.20,.172,.11,.055,.016,'#66a3a7');
      }
      if(lv>=14)truss(1.48,.36,.104,.28,.66,.50+stage*.021,'#9d7955');
      if(lv>=16)ribbedRoof(1.44,.31,.72+stage*.025,.35,.79,.17,naval);
      if(lv>=18)plank(1.44,.79,.25,.34,.33,.057,'#a48051');
      if(lv>=20){
        const h=.44+stage*.046;
        cyl(1.65,.59,.13,.15,h,'#aab5a4',10);
        cyl(1.65,.59,.13+h,.163,.17,naval,10,.04);
        for(const z of [.28,.46])cyl(1.65,.59,z,.158,.038,'#7c8c80',10);
      }
      if(lv>=23)crate(1.58,1.02,.115,.18);
      break;
    }
    case 'windmill': {
      pavers(.17,.17,1.66,1.66);stone(.50,.47,.08,.96,.99,.16,'#a7ad9e');
      const z=.24,h=1.23; tube([.98,.96,z],[.98,.96,z+h],.43,.32,'#dfcba7',12);
      for(let i=0;i<8;i++){const a=(i+.5)*2*PI/8;beam([.98+Math.cos(a)*.435,.96+Math.sin(a)*.435,z],[.98+Math.cos(a)*.324,.96+Math.sin(a)*.324,z+h],.027,'#967047');}
      for(const zz of [.30,.86,1.43])cyl(.98,.96,zz,.43-(zz-.24)*.09,.045,'#a78251',12);
      cyl(.98,.96,1.48,.405,.47,'#8f6c41',16,.025);for(let i=0;i<8;i++){let a=i*PI/4;beam([.98+Math.cos(a)*.41,.96+Math.sin(a)*.41,1.49],[.98,.96,1.96],.012,'#c09a64');}
      door('y',.81,1.385,.25,.33,.49);windowAt('x',1.355,.78,.89,.25,.32);
      // Linen sails and timber lattice: each blade is a separate framed assembly.
      const cx=.98,cy=1.43,cz=1.36,phase=.63;
      const rotorStart = F.length;
      for(let i=0;i<4;i++) {
        const a=phase+i*PI/2,dir=[Math.cos(a),Math.sin(a)],per=[-dir[1],dir[0]];
        const P=(r,t,zoff=0)=>[cx+dir[0]*r+per[0]*t,cy+zoff,cz+dir[1]*r+per[1]*t];
        face([P(.23,-.11),P(.91,-.11),P(.91,.13),P(.23,.13)],'#e9ddba');
        for(const t of [-.13,.14])beam(P(.10,t,.016),P(.94,t,.016),.018,'#9d794b');
        for(let j=0;j<7;j++)beam(P(.25+j*.105,-.13,.020),P(.25+j*.105,.14,.020),.011,'#bda273');
        beam(P(0,0,.028),P(.94,0,.028),.027,'#8b633e');
      }
      tube([cx,cy-.05,cz],[cx,cy+.08,cz],.105,.105,'#bb9356',12);tube([cx,cy+.081,cz],[cx,cy+.10,cz],.048,.048,'#e0c38b',10);
      for (let i = rotorStart; i < F.length; i++) F[i].part = 'rotor';
      planter(.38,1.62,.08,.52,.19);sack(1.49,1.62,.08,.15);barrel(1.69,1.23,.08,.12,.30);lantern(1.27,1.39,.51,.75);
      break;
    }
    case 'statue': {
      stone(.10,.10,0,.80,.80,.13,'#a9afa0',.20);bevel(.19,.19,.13,.62,.62,.12,'#c2c4b2',.025);stone(.28,.28,.25,.44,.44,.27,'#b1b8a6',.22);
      bevel(.24,.24,.49,.52,.52,.075,'#d0ceb8',.018);
      // Winged owl guardian with layered stone feathers, ears, beak and talons.
      ellipsoid(.50,.50,.78,.17,.13,.25,'#bcc6b3',12,7);ellipsoid(.50,.51,1.035,.19,.15,.15,'#c5cdba',12,6);
      tube([.37,.50,1.10],[.34,.49,1.22],.07,.007,'#bbc6b0',7);tube([.63,.50,1.10],[.66,.49,1.22],.07,.007,'#bbc6b0',7);
      for(const xx of [.42,.58]){ellipsoid(xx,.637,1.05,.075,.023,.073,'#e0e0c7',10,5);ellipsoid(xx,.659,1.047,.025,.010,.033,'#657565',8,4);}
      tube([.5,.661,1.015],[.5,.72,.961],.035,.005,'#9fa78f',7);
      for(const s of [-1,1])for(let i=0;i<5;i++){
        const a=[.5+s*.13,.49,.79+i*.035],b=[.5+s*(.36-i*.028),.48,.98+i*.041];beam(a,b,.035-i*.002,'#bac5b1');
        tube([b[0],b[1],b[2]],[b[0]+s*.04,b[1],b[2]+.035],.028,.005,'#d0d6bf',6);
      }
      for(const xx of [.44,.56])for(let i=0;i<3;i++)beam([xx,.52,.58],[xx+(i-1)*.026,.63,.55],.015,'#9caa94');
      for(const [x,y] of [[.14,.81],[.83,.76],[.79,.14]])shrub(x,y,.02,.10,true);
      break;
    }
    case 'fountain': {
      pavers(.12,.12,1.76,1.76);
      cyl(1,1,.08,.80,.08,'#a1ac9d',16);ring(1,1,.16,.74,.59,.21,'#aab8aa',16);
      cyl(1,1,.19,.60,.014,'#327d88',28);
      for(let i=0;i<16;i++){
        const a=i*PI/8,b=(i+1)*PI/8;
        face([[1,1,.209],[1+Math.cos(a)*.59,1+Math.sin(a)*.59,.209],[1+Math.cos(b)*.59,1+Math.sin(b)*.59,.209]],i%2?'#58a5a7':'#67b7b4');
      }
      ring(1,1,.36,.77,.59,.065,'#cad0ba',16);
      // Carved central stem, upper bowl, and eight individually modelled water arcs.
      cyl(1,1,.21,.17,.10,'#c0c8b4',12);cyl(1,1,.31,.115,.35,'#a4b3a4',12,.082);
      cyl(1,1,.63,.12,.12,'#bcc9b6',12,.29);ring(1,1,.74,.30,.22,.075,'#cbd2bb',16);
      cyl(1,1,.754,.225,.01,'#68c5c1',20);cyl(1,1,.77,.035,.26,'#7ecfca',10,.018);
      ellipsoid(1,1,1.04,.041,.041,.056,'#b6eee0',10,5);
      for(let i=0;i<8;i++){
        const a=i*PI/4;
        const P=t=>[1+Math.cos(a)*(.17+t*.36),1+Math.sin(a)*(.17+t*.36),.82+.16*Math.sin(t*PI)-t*.56];
        for(let j=0;j<6;j++)tube(P(j/6),P((j+1)/6),.012,.010,j%2?'#92d9ce':'#c0eee0',5);
        const p=P(1);ring(p[0],p[1],.214,.055,.043,.002,'#a4e0d2',10);
      }
      for(const [x,y]of [[.21,.29],[1.80,.29],[.23,1.75],[1.77,1.76]])shrub(x,y,.07,.105,true);
      break;
    }
    case 'flowerbed': {
      cyl(.5,.5,.01,.45,.075,'#8c947c',12);ring(.5,.5,.08,.44,.355,.115,'#b6ad8a',12);cyl(.5,.5,.082,.357,.009,'#665438',16);
      for(let i=0;i<7;i++){
        const a=i*2.399,r=i===0?0:.22;
        shrub(.5+Math.cos(a)*r,.5+Math.sin(a)*r,.13,.10,false);
      }
      for(let i=0;i<16;i++){
        const a=i*2.399,r=.07+.24*Math.sqrt(i/16),x=.5+Math.cos(a)*r,y=.5+Math.sin(a)*r,z=.20+(i%3)*.035;
        flower(x,y,z,['#efb4c5','#fff0bd','#b5aad8','#ed997d'][i%4],1.0+(i%3)*.12);
        blade([x,y,.18],[x+Math.cos(a)*.11,y+Math.sin(a)*.11,.25],.045,'#57884a');
      }
      break;
    }
    case 'lantern': {
      stone(.23,.23,.01,.54,.54,.09,'#a8b09e',.27);bevel(.30,.30,.10,.40,.40,.10,'#c7c5ae',.025);
      cyl(.5,.5,.20,.085,.12,'#6d7158',10,.062);cyl(.5,.5,.32,.045,.65,'#5b6b5b',10,.034);
      for(const z of [.34,.88])cyl(.5,.5,z,.067,.045,'#c2a361',10);
      lantern(.5,.5,.97,1.70);
      // Forged brackets, hanging ring, and a few flowers at the stone footing.
      for(const side of [-1,1]){
        beam([.5,.5,.69],[.5+side*.19,.5,.84],.014,'#6b7356');
        beam([.5+side*.19,.5,.84],[.5+side*.11,.5,1.01],.014,'#7a7b57');
      }
      shrub(.22,.73,.02,.10,true);flower(.74,.74,.035,'#f3d0af',.8);
      break;
    }
    default: throw new Error('Unknown building model: '+type);
  }
  if(lv>1&&(type==='windmill'||type==='statue'))upgradeStructure();
  return finishedBuilding();
}

// Optional animated geometry. The complete default model is retained for catalog
// thumbnails and selection masks. Static scene sprites may filter part !== 'rotor'.
function buildingRotorPivot(type, level = 1) {
  if (type === 'windmill') return { position: [.98, 1.43, 1.36], axis: 'y' };
  if (type === 'lumber') {
    const lv=buildingModelLevel(type,level);
    const [[x,y,z],radius]=sawmillLayouts[lv-1];
    return { position:[x,y,z-buildingPlinthHeight(type,lv)], axis:'x', radius };
  }
  return null;
}
function sawBladeFaces(level, angle) {
  const {position:[cx, cy, cz], radius} = buildingRotorPivot('lumber', level);
  const limit = cz - .009, half = radius * .063;
  const toothCount = radius < .31 ? 17 : 23, section = Math.PI * 2 / toothCount, faces = [];
  const point = (x, r, a) => [cx + x, cy + r * Math.cos(a), cz + r * Math.sin(a)];
  function face(points, color, bias = 0) {
    const p = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      if (a[2] >= limit) p.push(a);
      if ((a[2] >= limit) !== (b[2] >= limit)) {
        const t = (limit - a[2]) / (b[2] - a[2]);
        p.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, limit]);
      }
    }
    if (p.length < 3) return;
    const d = p.reduce((sum, v) => sum + v[0] + v[1] + v[2] * .8, 0) / p.length + bias;
    faces.push({p, color, d, part:'rotor'});
  }
  for (let i = 0; i < toothCount; i++) {
    const a = angle + i * section, b = a + section, r = radius * .84;
    for (const side of [-half, half]) {
      face([point(side, 0, a), point(side, r, a), point(side, r, b)], side>0?'#89a7ad':'#739097', side * .35);
      face([point(side, r, a), point(side, radius, a + section * .32),
        point(side, radius * .97, a + section * .59), point(side, r, b)], '#d3e5e3', side * .35);
    }
    const tip = a + section * .32, trailing = a + section * .59;
    face([point(-half, radius, tip), point(half, radius, tip),
      point(half, radius*.97, trailing), point(-half, radius*.97, trailing)], '#b2c8c8');
    if (i % 4 === 0) {
      face([point(half+.001, radius * .44, a), point(half+.001, radius * .71, a + section * .24),
        point(half+.001, radius * .65, a + section * .78), point(half+.001, radius * .40, a + section * .56)], '#4e6773', .022);
    }
  }
  return faces;
}
function buildingRotor(type, lv = 1, angle = 0) {
  if (type === 'lumber') return sawBladeFaces(lv, angle);
  const rotor = buildingRotorPivot(type);
  if (!rotor) return [];
  const [cx, cy, cz] = rotor.position, co = Math.cos(angle), si = Math.sin(angle);
  return buildingMesh(type, lv).filter(f => f.part === 'rotor').map(f => {
    const p = f.p.map(([x, y, z]) => {
      const dx = x - cx, dy = y - cy, dz = z - cz;
      return rotor.axis === 'y'
        ? [cx + dx * co + dz * si, y, cz - dx * si + dz * co]
        : [x, cy + dy * co - dz * si, cz + dy * si + dz * co];
    });
    return { ...f, p, d: p.reduce((s, v) => s + v[0] + v[1] + v[2] * .8, 0) / p.length + (f.bias || 0) };
  });
}
