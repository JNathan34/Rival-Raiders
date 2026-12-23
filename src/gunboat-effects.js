const GunboatEffects=(()=>{
  const styles={
    artillery:{glow:'#ffd18b',body:'#718d9a',lift:62,shape:'shell',length:21,width:9},
    flare:{glow:'#ff6253',body:'#b84540',lift:76,shape:'canister',length:17,width:6},
    medkit:{glow:'#9cf4cc',body:'#ebead1',lift:55,shape:'case',length:16,width:11},
    shock:{glow:'#8ae5ff',body:'#367cba',lift:69,shape:'canister',length:18,width:9},
    barrage:{glow:'#ffa65e',body:'#b14b38',lift:88,shape:'rocket',length:23,width:7},
    smoke:{glow:'#e0ede5',body:'#648c78',lift:64,shape:'canister',length:16,width:8},
    critters:{glow:'#ffd799',body:'#ba8c52',lift:61,shape:'case',length:19,width:12},
    mortar:{glow:'#ffcf88',body:'#62756c',lift:65,shape:'shell',length:15,width:8},
    defenseRocket:{glow:'#ffd09b',body:'#a28e6a',lift:33,shape:'rocket',length:17,width:6}
  };
  const circle=(ctx,x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
  const shape=(ctx,points)=>{
    ctx.beginPath();
    points.forEach(([x,y],index)=>ctx[index?'lineTo':'moveTo'](x,y));
    ctx.closePath();
  };
  const clamp=value=>Math.min(1,Math.max(0,value));
  const electricColor='#66dcff',electricCore='#e4fcff';
  function electricArc(ctx,x,y,ex,ey,seed,bend,weight=1){
    const dx=ex-x,dy=ey-y,length=Math.hypot(dx,dy)||1;
    ctx.beginPath();ctx.moveTo(x,y);
    for(let i=1;i<6;i++){
      const t=i/6,offset=Math.sin(seed+i*4.19)*bend*Math.sin(t*Math.PI);
      ctx.lineTo(x+dx*t-dy/length*offset,y+dy*t+dx/length*offset);
    }
    ctx.lineTo(ex,ey);
    ctx.strokeStyle='#2488e67a';ctx.lineWidth=4*weight;ctx.stroke();
    ctx.strokeStyle=electricColor;ctx.lineWidth=2.2*weight;ctx.stroke();
    ctx.strokeStyle=electricCore;ctx.lineWidth=weight;ctx.stroke();
  }
  function electricRing(ctx,rx,ry){
    ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2);ctx.stroke();
  }
  function shockField(ctx,rx,ry,age,motion){
    const time=motion?age:0,opacity=ctx.globalAlpha;
    ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
    ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2);
    ctx.fillStyle='#328cd638';ctx.fill();
    ctx.save();ctx.clip();
    for(let i=0;i<3;i++){
      const angle=i*Math.PI*2/3+time*.12,seed=i*3.19+Math.floor(time*1.8);
      const x=Math.cos(angle),y=Math.sin(angle);
      ctx.globalAlpha=opacity*(.50+.12*Math.sin(i+time*.5));
      electricArc(ctx,x*rx*.18,y*ry*.18,x*rx*.82,y*ry*.82,seed,Math.min(4,rx*.07),.39);
    }
    ctx.restore();
    // The continuous outline sits on the true effect boundary; sparks do not define it.
    ctx.strokeStyle='#123e64de';ctx.lineWidth=2.25;electricRing(ctx,rx,ry);
    ctx.strokeStyle='#c0f8ff';ctx.lineWidth=1.05;electricRing(ctx,rx,ry);
    ctx.restore();
  }
  function shockActor(ctx,x,y,width,height,clock,motion,phase){
    const time=motion?clock:0,seed=Math.floor(time*2)+phase*2.47;
    ctx.save();ctx.translate(x,y);ctx.lineJoin='round';ctx.lineCap='round';
    const side=Math.sin(time*.48+phase)*.25;
    ctx.globalAlpha*=.86;
    electricArc(ctx,-width*.32,-height*.28,width*.32,-height*(.66+side),seed,width*.11,.48);
    if(width>=14){
      ctx.globalAlpha*=.72;
      electricArc(ctx,width*.27,-height*.16,-width*.28,-height*.62,seed+2.5,width*.08,.39);
    }
    ctx.restore();
  }
  function shockImpact(ctx,x,y,progress,radius,motion){
    const rx=radius*Math.SQRT2*32,reach=motion?.24+.76*Math.sin(progress*Math.PI*.5):.84;
    ctx.save();ctx.translate(x,y);ctx.lineJoin='round';
    ctx.globalAlpha=(1-progress)*(motion?.76:.42);
    ctx.strokeStyle='#45bfff';ctx.lineWidth=2;
    electricRing(ctx,rx*reach,rx*reach*.5);
    ctx.strokeStyle=electricCore;ctx.lineWidth=1;electricRing(ctx,rx*reach,rx*reach*.5);
    if(motion){
      const rise=Math.sin(Math.PI*progress)*12;
      for(let i=0;i<5;i++){
        const angle=i*Math.PI*2/5;
        const ex=Math.cos(angle)*rx*reach,ey=Math.sin(angle)*rx*reach*.5;
        electricArc(ctx,0,-rise-4,ex,ey,i*4.31,5*(1-progress),.5);
        ctx.fillStyle=electricCore;circle(ctx,ex,ey-1,i%2?1.2:2);
      }
    }
    const core=ctx.createRadialGradient(0,-6,0,0,-6,23);
    core.addColorStop(0,'#f4ffff');core.addColorStop(.31,'#9bf7ffd9');core.addColorStop(1,'#39bafa00');
    ctx.fillStyle=core;ctx.globalAlpha*=(1-progress);circle(ctx,0,-6,23);
    ctx.restore();
  }
  function payload(ctx,type,look){
    const {shape:kind,body,glow,length,width}=look,l=length/2,w=width/2,tail=-l;
    const box=kind==='case',taper=kind==='shell'||kind==='rocket';
    if(kind==='rocket'){
      ctx.fillStyle='#30434d';ctx.strokeStyle='#20303c';ctx.lineWidth=1.2;
      shape(ctx,[[tail-2,-w*1.8],[tail+5,-w],[tail+5,w],[tail-2,w*1.8],[tail,-w*.25]]);
      ctx.fill();ctx.stroke();
    }
    shape(ctx,[[tail,-w*.63],[tail+2,-w],[l-(taper?7:2),-w],[l,-(taper?0:w*.57)],
      [l,w*(taper?.12:.64)],[l-(taper?6:2),w],[tail+2,w],[tail,w*.64]]);
    const metal=ctx.createLinearGradient(0,-w,0,w);
    metal.addColorStop(0,'#fffbd9');metal.addColorStop(.23,body);metal.addColorStop(.63,body);metal.addColorStop(1,'#283e46');
    ctx.fillStyle=metal;ctx.strokeStyle='#182e3b';ctx.lineWidth=1.2;ctx.fill();ctx.stroke();
    ctx.save();ctx.clip();
    ctx.fillStyle='#ffffffa0';ctx.fillRect(tail+3,-w+1,Math.max(4,length-(taper?10:6)),1);
    const band=box?'#66583f':glow;
    ctx.fillStyle=band;ctx.fillRect(tail+3,-w,2,width);
    if(box){
      ctx.fillRect(l-4,-w,1.5,width);
      if(type==='medkit'){
        ctx.fillStyle='#fbf6df';ctx.fillRect(-4,-3.5,8,7);
        ctx.fillStyle='#34864e';ctx.fillRect(-3,-1,6,2);ctx.fillRect(-1,-3,2,6);
      }else{
        ctx.fillStyle='#3c4f4f';ctx.fillRect(-4,-2.5,8,5);
        ctx.fillStyle='#ffda93';circle(ctx,-2,0,1.1);circle(ctx,2,0,1.1);
      }
    }else if(kind==='canister'){
      ctx.fillStyle='#223743';ctx.fillRect(l-3,-w,2,width);
      ctx.fillStyle=glow;circle(ctx,-.5,0,Math.min(2,w*.64));
    }
    ctx.restore();
  }
  function projectile(ctx,type,x,y,ex,ey,t){
    const look=styles[type],dx=ex-x,dy=ey-y,lift=look.lift;
    const point=p=>[x+dx*p,y+dy*p-Math.sin(Math.PI*p)*lift];
    const [px,py]=point(t),[tx,ty]=point(Math.max(0,t-.30));
    ctx.save();ctx.lineCap='round';
    const altitude=Math.sin(Math.PI*t)*lift;
    ctx.fillStyle=altitude<55?'#172b3a45':'#172b3a29';
    ctx.beginPath();ctx.ellipse(px,py+altitude,6+altitude*.06,2.5+altitude*.02,0,0,Math.PI*2);ctx.fill();
    if(t>.015&&Math.hypot(px-tx,py-ty)>1){
      const trail=ctx.createLinearGradient(tx,ty,px,py);
      trail.addColorStop(0,look.glow+'00');
      trail.addColorStop(.55,look.glow+'51');
      trail.addColorStop(1,look.glow+'d8');
      ctx.strokeStyle=trail;ctx.lineWidth=look.shape==='rocket'||type==='flare'?6:3.8;
      ctx.beginPath();ctx.moveTo(tx,ty);
      for(let i=1;i<=6;i++)ctx.lineTo(...point(Math.max(0,t-.30+i*.05)));
      ctx.stroke();
      if(look.shape==='rocket'||type==='flare'){
        for(let i=1;i<=4;i++){
          const [sx,sy]=point(Math.max(0,t-i*.042));
          ctx.fillStyle=i%2?'#fff2b095':'#ffd19779';circle(ctx,sx,sy-i*.7,3.1+i*.35);
        }
      }
    }
    ctx.translate(px,py);
    ctx.rotate(Math.atan2(dy-Math.cos(Math.PI*t)*Math.PI*lift,dx));
    if(look.shape==='rocket'||type==='flare'){
      ctx.fillStyle=look.glow;
      shape(ctx,[[-look.length*.45,-2.2],[-look.length*.75,0],[-look.length*.45,2.2]]);ctx.fill();
    }
    payload(ctx,type,look);
    ctx.restore();
  }

  // Back row, rising heart and cooler foreground curls. Coordinates are
  // relative to the projected cover so the banks follow the island zoom.
  const smokePuffs=[
    [-.66,-.52,.39],[-.29,-.83,.42],[.20,-.92,.46],[.56,-.61,.43],[.78,-.26,.34],
    [-.73,-.03,.37],[-.43,-.33,.49],[-.07,-.56,.61],[.36,-.39,.53],[.68,-.03,.42],
    [-.60,.31,.40],[-.28,.20,.47],[.12,.01,.53],[.46,.31,.42],
    [-.32,.63,.34],[.03,.58,.42],[.38,.61,.31]
  ];
  const puffImages={};
  function smokePuffSprite(signal=false,layer=1){
    const key=signal?'signal':'screen'+layer;
    if(puffImages[key])return puffImages[key];
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=160;
    const brush=canvas.getContext('2d');
    if(signal){
      const glow=brush.createRadialGradient(62.62,51.56,4.74,80,80,79);
      ['#ffe4c8ee','#ff9279dc','#e7564eb9','#b62f4069','#a5293e00'].forEach((color,i)=>
        glow.addColorStop([0,.4,.72,.91,1][i],color));
      brush.fillStyle=glow;circle(brush,80,80,79);
    }else{
      // Bake three softly lit, turbulent puffs once. Their translucent edges
      // blend into the next bank without drawing a ring around each puff.
      const pixels=brush.createImageData(160,160);
      const seed=layer*37;
      const ease=t=>t*t*(3-2*t);
      const hash=(x,y)=>{
        let h=Math.imul(x,374761393)+Math.imul(y,668265263)+seed;
        h=Math.imul(h^(h>>>13),1274126177);
        return ((h^(h>>>16))>>>0)/4294967296;
      };
      const noise=(x,y)=>{
        const i=Math.floor(x),j=Math.floor(y),u=ease(x-i),v=ease(y-j);
        return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v-.5;
      };
      for(let j=0;j<160;j++)for(let i=0;i<160;i++){
        const x=(i-80)/80,y=(j-80)/80,offset=(j*160+i)*4;
        const swirl=noise(x*3,y*3)+noise(x*7,y*7)*.46+noise(x*15,y*15)*.18+noise(x*29,y*29)*.07;
        const r=Math.sqrt(x*x+y*y)-swirl*.22;
        const density=ease(clamp((.93-r)*2.15))*ease(clamp((1-Math.max(Math.abs(x),Math.abs(y)))*9));
        const shade=clamp(.09+layer*.155+.34*r+.38*y+.09*x-.26*swirl);
        pixels.data[offset]=255-116*shade;
        pixels.data[offset+1]=255-90*shade;
        pixels.data[offset+2]=250-66*shade;
        pixels.data[offset+3]=255*density;
      }
      brush.putImageData(pixels,0,0);
    }
    return puffImages[key]=canvas;
  }
  function smokeField(ctx,rx,ry,age,life,motion){
    const time=motion?age:1,spread=motion?.46+.54*(1-(1-clamp(age/2.5))**3):1;
    const width=rx*spread,height=ry*spread;
    ctx.save();ctx.scale(1,.5);ctx.globalAlpha=1;
    const blanket=ctx.createRadialGradient(0,-width*.16,0,0,0,width*1.14);
    blanket.addColorStop(0,'#f1f5f1');blanket.addColorStop(.76,'#c6d6dc');
    blanket.addColorStop(.86,'#8ba5b0dc');blanket.addColorStop(1,'#233c5a00');
    ctx.fillStyle=blanket;circle(ctx,0,0,width*1.14);
    ctx.restore();
    // The higher bank thins first, leaving cover on the ground until expiry.
    ctx.globalAlpha=motion?.52+.48*life:1;
    for(let i=0;i<smokePuffs.length;i++){
      const [across,depth,size]=smokePuffs[i];
      const phase=i*2.39996+time*.17;
      const x=width*(across+Math.sin(phase)*.045);
      const y=height*(depth+Math.cos(phase*.8)*.058);
      const w=width*size*(1+Math.sin(phase*.69)*.09),h=w*(i<10?.96:.72);
      const puff=smokePuffSprite(false,i<5?0:i<14?1:2);
      ctx.drawImage(puff,x-w,y-h*1.11,w*2,h*2);
    }
    const wisp=smokePuffSprite(false,0);
    for(let i=0;i<9;i++){
      const rise=(i*.618+time*.065)%1,angle=i*2.4;
      const x=width*(Math.cos(angle)*.68+rise*.22);
      const y=height*(Math.sin(angle)*.62-rise*1.34);
      const size=width*(.11+rise*.19);
      ctx.globalAlpha=life*.45*Math.sin(rise*Math.PI);
      ctx.drawImage(wisp,x-size,y-size,size*2,size*2);
    }
  }

  function flareSignal(ctx,age,life,motion){
    const time=motion?age:3,build=motion?clamp(age/3.5):1;
    const skip=motion?Math.max(0,1-age/2.2):0;
    const x=-skip*8,y=-Math.sin(skip*Math.PI)*4;
    const puff=smokePuffSprite(true);
    const glow=ctx.createRadialGradient(x,y-2,1,x,y-2,23);
    glow.addColorStop(0,'#fff6c9');glow.addColorStop(.25,'#ffaf637a');glow.addColorStop(1,'#ef373f00');
    ctx.fillStyle=glow;circle(ctx,x,y-2,23);
    for(let i=10;i>=0;i--){
      const rise=(i/11+time*.073)%1;
      const px=x+rise*rise*24+Math.sin(i*2.4+time*.55)*rise*5;
      const py=y-5-rise*45*build;
      const size=4+rise*13*build;
      ctx.globalAlpha=life*build*(1-rise)**.85;
      ctx.drawImage(puff,px-size,py-size,size*2,size*2);
    }
    ctx.globalAlpha=life;
    ctx.save();ctx.translate(x,y);ctx.rotate(-.29-skip*2);
    payload(ctx,'flare',styles.flare);
    ctx.fillStyle='#ff6653';circle(ctx,7,0,4.4+Math.sin(time*2.6)*.65);
    ctx.fillStyle='#fff8d0';circle(ctx,7,0,2.5);
    ctx.restore();
    if(motion)for(let i=0;i<6;i++){
      const rise=(i/6+time*.24)%1;
      ctx.globalAlpha=life*(1-rise);
      ctx.fillStyle=i%2?'#ff805a':'#ffedab';
      circle(ctx,x+7+Math.cos(i*2.4)*rise*9,y-rise*(8+i*2),1.35-rise*.55);
    }
  }

  function zone(ctx,zone,x,y,clock,motion){
    const {type,radius,starts,expires}=zone;
    const age=Math.max(0,clock-(starts??zone.until)),life=Math.min(1,Math.max(0,(expires-clock)/5));
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=life;
    const glow=styles[type].glow;
    const rx=radius*Math.SQRT2*32,ry=rx*.5;
    if(type==='smoke'){
      smokeField(ctx,rx,ry,age,life,motion);
      ctx.restore();
      return;
    }
    if(type==='flare'){
      flareSignal(ctx,age,life,motion);
      ctx.restore();
      return;
    }
    if(type==='shock')shockField(ctx,rx,ry,age,motion);
    else if(radius>0){
      ctx.fillStyle=glow+'2c';ctx.strokeStyle=glow+'a8';ctx.lineWidth=1.4;
      ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
    ctx.save();
    ctx.translate(0,-2);ctx.rotate(-.26);ctx.scale(.81,.78);
    payload(ctx,type,styles[type]);
    ctx.restore();
    if(type==='medkit'){
      ctx.fillStyle='#ccffe7';
      for(let i=0;i<4;i++){
        const phase=motion?(age*.13+i*.24)%1:.45,heading=i*2.4;
        const px=Math.cos(heading)*rx*.60,py=Math.sin(heading)*ry*.60-phase*13;
        ctx.globalAlpha=life*(1-phase);ctx.fillRect(px-3,py-1,6,2);ctx.fillRect(px-1,py-3,2,6);
      }
    }
    ctx.restore();
  }

  function timers(ctx,zones,clock,zoom){
    const drawn=[];
    const scale=1/Math.max(.40,zoom),r=11*scale;
    for(const {type,cx,cy,radius,starts,expires} of zones){
      const remaining=Math.min(expires-starts,expires-clock);
      if(remaining<=0)continue;
      const [anchorX,anchorY]=raidProject(cx,cy);
      const x=anchorX+Math.min(23*scale,radius*17+8*scale);
      let y=anchorY-17*scale;
      while(drawn.some(([px,py])=>Math.hypot(px-x,py-y)<2.24*r))y-=r*2.32;
      drawn.push([x,y]);
      ctx.save();ctx.translate(x,y);ctx.scale(scale,scale);
      ctx.fillStyle='#0e2638f2';circle(ctx,0,0,11);
      ctx.beginPath();ctx.arc(0,0,10.1,0,Math.PI*2);
      ctx.strokeStyle='#c3dee76b';ctx.lineWidth=1;ctx.stroke();
      ctx.strokeStyle=styles[type].glow;ctx.lineWidth=2.3;ctx.lineCap='round';
      ctx.beginPath();ctx.arc(0,0,9.4,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp(remaining/(expires-starts)));
      ctx.stroke();
      ctx.fillStyle='#fff9e8';ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(String(Math.ceil(remaining*raidTickSeconds)),0,.5);
      ctx.restore();
    }
  }

  function impact(ctx,type,x,y,progress,radius=1.52,motion=true){
    if(type==='shock'){shockImpact(ctx,x,y,progress,radius,motion);return;}
    if(type==='smoke'||type==='flare'){
      const signal=type==='flare',puff=smokePuffSprite(signal);
      const reach=(signal?24:radius*Math.SQRT2*29)*(.18+.82*progress);
      ctx.save();ctx.translate(x,y);
      ctx.globalAlpha=(1-progress)**1.8;
      ctx.strokeStyle=signal?'#ffbc8a':'#fffcdf';
      ctx.lineWidth=signal?2.6:1.4;
      ctx.beginPath();ctx.ellipse(0,0,reach,reach*.46,0,0,Math.PI*2);ctx.stroke();
      if(motion)for(let i=0;i<9;i++){
        const angle=i*2.39996,px=Math.cos(angle)*reach,py=Math.sin(angle)*reach*.36;
        if(signal){
          ctx.fillStyle=i%2?'#ff884d':'#fff3bf';
          const sparkY=py-Math.sin(progress*Math.PI)*(3+i*2);
          ctx.beginPath();ctx.moveTo(px*.69,sparkY+2);ctx.lineTo(px,sparkY);ctx.stroke();
          circle(ctx,px,sparkY,1.2+(1-progress)*1.35);
        }else{
          const size=4+reach*(.19+i%3*.025);
          ctx.drawImage(puff,px-size,py-size-3,size*2,size*2);
        }
      }
      ctx.restore();
      return;
    }
    const explosive=type==='artillery'||type==='barrage',glow=styles[type].glow;
    const size=(explosive?19:13)*(1+progress*.62);
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=(1-progress)*(explosive?1:.76);
    ctx.strokeStyle=glow;ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(0,0,size,size*.48,0,0,Math.PI*2);ctx.stroke();
    if(explosive){
      ctx.globalAlpha=(1-progress)*.53;
      for(let i=0;i<5;i++){
        const angle=i*2.39996323;
        ctx.fillStyle=i%2?'#877166':'#414c50';
        circle(ctx,Math.cos(angle)*size*.55,Math.sin(angle)*size*.35-10-progress*13,4+progress*10);
      }
      ctx.globalAlpha=(1-progress)**2;
      const flash=ctx.createRadialGradient(0,-5,1,0,-5,size);
      flash.addColorStop(0,'#fffbd3');flash.addColorStop(.32,'#ffc660');flash.addColorStop(1,'#f6633600');
      ctx.fillStyle=flash;circle(ctx,0,-5,size);
      ctx.globalAlpha=1-progress;
      for(let i=0;i<9;i++){
        const angle=i*2.39996323;
        const px=Math.cos(angle)*size*(.5+progress),py=Math.sin(angle)*size*.73-8-progress*10;
        ctx.fillStyle=i%2?'#ffa55b':'#ffe3a1';circle(ctx,px,py,1.1+(1-progress)*2.3);
      }
    }else if(type==='critters'){
      ctx.save();ctx.translate(0,-8*(1-progress));ctx.rotate(-.33+progress*.36);
      payload(ctx,type,styles[type]);ctx.restore();
    }
    ctx.restore();
  }
  return {projectile,zone,timers,impact,shockActor};
})();
