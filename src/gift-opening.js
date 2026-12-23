const GiftOpening=(()=>{
  const duration=1360;
  const clamp=value=>Math.max(0,Math.min(1,value));
  const ease=value=>1-(1-clamp(value))**3;
  const mix=(from,to,amount)=>from+(to-from)*amount;
  const rectangle=(cx,cy,z,w,d,corner)=>[
    [-w/2+corner,-d/2],[w/2-corner,-d/2],[w/2,-d/2+corner],[w/2,d/2-corner],
    [w/2-corner,d/2],[-w/2+corner,d/2],[-w/2,d/2-corner],[-w/2,-d/2+corner]
  ].map(([x,y])=>[cx+x,cy+y,z]);
  function rims(faces,from,to,colors){
    from.forEach((point,i)=>{
      const next=(i+1)%from.length;
      faces.push({color:colors[i%colors.length],p:[point,from[next],to[next],to[i]]});
    });
  }
  function solid(faces,x,y,z,w,d,h,colors,bevel=.045){
    const bottom=rectangle(x,y,z,w,d,bevel),wall=rectangle(x,y,z+h-bevel,w,d,bevel);
    const top=rectangle(x,y,z+h,w-bevel,d-bevel,bevel);
    rims(faces,bottom,wall,colors.slice(0,8));
    rims(faces,wall,top,[colors[8]]);
    faces.push({color:colors[8],p:top},{color:colors[0],p:bottom});
  }
  const paper=['#b62f42','#c83a4e','#a92c3d','#d54254','#d74755','#c23543','#bf3345','#cf4658','#ef6570'];
  const ribbon=['#bc731f','#edb23a','#b57423','#edb240','#f4be49','#da942a','#d29129','#dfa635','#ffdb71'];
  const interior=['#9b3f48','#a75451','#ac5650','#792638'];
  const ribbonSide='#e5a436',ribbonFront='#f6bc46';
  const base=[],lid=[];
  const bottom=rectangle(0,0,.05,1.37,1.23,.075),lip=rectangle(0,0,.67,1.44,1.30,.075);
  const inside=rectangle(0,0,.663,1.25,1.11,.045),floor=rectangle(0,0,.13,1.20,1.06,.045);
  rims(base,bottom,lip,paper.slice(0,8));
  rims(base,lip,inside,['#ff8280']);
  rims(base,inside,floor,interior);
  base.push({color:'#76273b',p:floor});

  // Leave the opening clear. The wrapping runs up the outside walls and crosses on the removable lid.
  for(const side of [-1,1]){
    base.push({color:ribbonSide,p:[[side*.689,-.103,.05],[side*.689,.103,.05],[side*.723,.103,.67],[side*.723,-.103,.67]]},
      {color:ribbonFront,p:[[-.103,side*.617,.05],[.103,side*.617,.05],[.103,side*.653,.67],[-.103,side*.653,.67]]});
    for(const pos of [-.43,.41]){
      base.push({color:'#ffac92',p:[[pos-.037,side*.644,.45],[pos,side*.647,.5],[pos+.037,side*.644,.45],[pos,side*.642,.4]]});
    }
  }
  solid(lid,0,0,0,1.55,1.41,.19,paper);
  solid(lid,0,0,.173,.218,1.42,.044,ribbon,.019);
  solid(lid,0,0,.178,1.56,.218,.044,ribbon,.019);
  solid(lid,0,0,.211,.23,.19,.102,ribbon,.035);
  for(const side of [-1,1]){
    const bow=Array.from({length:20},(_,index)=>{
      const a=index/20*Math.PI*2,reach=(1-Math.cos(a))/2;
      const x=side*(.05+.54*reach),y=side*.095*reach,z=.273+.16*reach+.121*Math.sin(a);
      return [[x,y-.085,z],[x,y+.085,z+.033*reach]];
    });
    rims(lid,bow.map(point=>point[0]),bow.map(point=>point[1]),ribbon);
    lid.push({color:side===1?'#f1b645':'#ffda70',p:[[0,.07,.28],[side*.14,.025,.24],[side*.52,.19,.229],
      [side*.36,.225,.229],[side*.43,.322,.226],[side*.12,.174,.24]]});
  }

  const ingotColors={
    gold:['#b9720c','#eea71c','#d58918','#efb339','#f8c84c','#c8861a','#dd931b','#e8a62b','#ffe184'],
    iron:['#384e61','#677f94','#4c6375','#819aaf','#9db4c7','#617b8f','#637b8b','#758e9e','#d1e3ee']
  };
  const models={gold:[],wood:[],stone:[],iron:[]};
  for(const [type,colors] of Object.entries(ingotColors)){
    for(const [x,y,z] of [[0,-.09,0],[0,.12,0],[0,.01,.09]])solid(models[type],x,y,z,.37,.177,.096,colors,.032);
  }
  for(const [x,z] of [[-.09,.081],[.087,.081],[0,.202]]){
    const end=y=>Array.from({length:10},(_,i)=>[x+Math.cos(i*Math.PI/5)*.092,y,z+Math.sin(i*Math.PI/5)*.091]);
    const back=end(-.189),front=end(.189);
    rims(models.wood,back,front,['#9b4d28','#ac5626','#c16b32','#cb7937','#a6592d']);
    models.wood.push({color:'#bb7c47',p:back},{color:'#f1b86f',p:front},
      {color:'#c88742',p:front.map(([px,y,pz])=>[mix(x,px,.58),y+.002,mix(z,pz,.58)])});
  }
  const rockColors=['#5d657a','#686f83','#7f899c','#8995ac','#a8b2c7','#8d96ac','#738199','#99a7bc','#c0cadd'];
  solid(models.stone,-.092,.025,0,.259,.27,.219,rockColors,.065);
  solid(models.stone,.108,-.076,.012,.28,.244,.174,rockColors,.07);

  function placed(target,faces,{x=0,y=0,z=0,pitch=0,spin=0,size=1,squash=1}={}){
    const pc=Math.cos(pitch),ps=Math.sin(pitch),sc=Math.cos(spin),ss=Math.sin(spin);
    for(const face of faces)target.push({color:face.color,p:face.p.map(([a,b,c])=>{
      const px=a*pc+c*ps,depth=b*sc+px*ss;
      return [x+(px*sc-b*ss)*size,y+depth*size,z+(c*pc-a*ps)*size*squash];
    })});
  }
  function openingGlow(ctx,t){
    const age=(t-.28)/.66;
    if(age<=0||age>=1)return;
    const radius=19+ease(age)*77;
    ctx.save();ctx.translate(160,101);
    ctx.globalAlpha=Math.min(1,age*9)*(1-age);
    const light=ctx.createRadialGradient(0,0,0,0,0,radius);
    light.addColorStop(0,'#fffce5');light.addColorStop(.28,'#ffe295cf');
    light.addColorStop(.68,'#facc744f');light.addColorStop(1,'#ffe79400');
    ctx.fillStyle=light;ctx.fillRect(-radius,-radius,radius*2,radius*2);
    ctx.beginPath();ctx.ellipse(0,18,radius*.87,radius*.31,0,0,Math.PI*2);
    ctx.lineWidth=2.6;ctx.strokeStyle='#fff9c6';ctx.stroke();
    ctx.restore();
  }
  function draw(ctx,materials,elapsed,pixels){
    const t=elapsed/1000,opening=ease((t-.22)/.76),scene=[];
    const lift=Math.sin(Math.PI*opening),anticipation=Math.sin(Math.PI*clamp(t/.38))*(1-opening);
    const spin=-.12+opening*.26,squash=1-.10*anticipation;
    placed(scene,base,{spin,squash});
    placed(scene,lid,{x:-1.63*opening,y:-.41*opening,z:mix(.66*squash,.105,opening)+lift*.73,
      pitch:-.44*lift-.04*opening,spin:spin-.22*opening});
    for(const [index,type] of materials.entries()){
      const progress=(t-.34-index*.085)/.68;
      if(progress<=0)continue;
      const spread=index-(materials.length-1)/2,fly=ease(progress),arc=Math.sin(Math.PI*clamp(progress));
      placed(scene,models[type],{x:spread*.62*fly,y:-spread*.62*fly,z:mix(.63,1.42+Math.cos(spread)*.18,fly)+.31*arc,
        spin:.72*fly+spread*.43,pitch:arc*.60,size:.57+1.07*fly});
    }
    const sceneScale=1.65;
    const sprite=rasterModel('gift',scene,Math.max(1,Math.round(pixels*sceneScale)),false,false);
    ctx.setTransform(pixels,0,0,pixels,0,0);
    ctx.clearRect(0,0,320,188);
    ctx.save();ctx.translate(160,150);ctx.scale(1,.32);
    const shadow=ctx.createRadialGradient(-10,0,6,-10,0,85);
    shadow.addColorStop(0,'#365a5d59');shadow.addColorStop(.64,'#365a5d2d');shadow.addColorStop(1,'#365a5d00');
    ctx.fillStyle=shadow;ctx.fillRect(-95,-85,170,170);ctx.restore();
    openingGlow(ctx,t);
    ctx.drawImage(sprite.cv,160+sprite.x*sceneScale,150+sprite.y*sceneScale,sprite.w*sceneScale,sprite.h*sceneScale);
    const colors=['#ffdc75','#fff7bf','#ff827a','#66cbc2','#ffab55'];
    for(let i=0;i<24;i++){
      const flight=(t-.30-(i%6)*.022)/(.64+(i%3)*.08);
      if(flight<=0||flight>=1)continue;
      const a=i*2.4,spread=ease(flight),spark=2.3+(i%3)*.61;
      const x=160+Math.cos(a)*(65+i%4*16)*spread;
      const y=106-(72+Math.sin(a)*59)*spread+(37+i%5*12)*flight**2;
      ctx.save();
      ctx.translate(x,y);ctx.rotate(a+flight*4);
      ctx.globalAlpha=Math.min(1,flight*9,2.9*(1-flight));
      ctx.fillStyle=colors[i%colors.length];
      if(i%4===0){
        ctx.beginPath();ctx.moveTo(0,-spark*2);ctx.lineTo(spark*.5,-spark*.5);
        ctx.lineTo(spark*1.55,0);ctx.lineTo(spark*.50,spark*.5);
        ctx.lineTo(0,spark*2);ctx.lineTo(-spark*.5,spark*.5);
        ctx.lineTo(-spark*1.55,0);ctx.lineTo(-spark*.5,-spark*.5);ctx.fill();
      }else ctx.fillRect(-spark*.55,-spark,spark*1.1,spark*2);
      ctx.restore();
    }
  }
  function play(canvas,loot,reward,onReady=()=>{}){
    const ctx=canvas.getContext('2d');
    if(!ctx){onReady();return;}
    const pixels=Math.min(2,Math.max(1,devicePixelRatio||1));
    canvas.width=Math.round(320*pixels);canvas.height=Math.round(188*pixels);
    const materials=Object.keys(reward).filter(type=>Object.hasOwn(models,type)&&reward[type]>0);
    const started=performance.now();
    if(!reducedMotion.matches)loot.classList.add('friend-gift-revealing');
    function frame(now){
      if(!canvas.isConnected)return;
      const elapsed=reducedMotion.matches?duration:Math.min(duration,Math.max(0,now-started));
      draw(ctx,materials,elapsed,pixels);
      if(elapsed<duration)requestAnimationFrame(frame);
      else{
        loot.classList.remove('friend-gift-revealing');
        onReady();
      }
    }
    frame(started);
  }
  return {play,revealDelay:()=>reducedMotion.matches?0:duration};
})();
