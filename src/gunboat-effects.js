const GunboatEffects=(()=>{
  const styles={
    artillery:{glow:'#ffd18b',body:'#b5c3c7',lift:47},
    flare:{glow:'#ff6253',body:'#dc5038',lift:61},
    medkit:{glow:'#a4ffe7',body:'#f1e7cf',lift:57,case:true},
    shock:{glow:'#98e4ff',body:'#3998de',lift:59},
    barrage:{glow:'#ffa55f',body:'#d95e46',lift:74},
    smoke:{glow:'#e0ede5',body:'#829173',lift:51},
    critters:{glow:'#ffe1a3',body:'#cf8744',lift:64,case:true}
  };
  const circle=(ctx,x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
  function projectile(ctx,type,x,y,ex,ey,t){
    const look=styles[type],dx=ex-x,dy=ey-y,lift=look.lift;
    const point=p=>[x+dx*p,y+dy*p-Math.sin(Math.PI*p)*lift];
    const [px,py]=point(t),[tx,ty]=point(Math.max(0,t-.22));
    ctx.save();
    if(t>.015&&Math.hypot(px-tx,py-ty)>1){
      const trail=ctx.createLinearGradient(tx,ty,px,py);
      trail.addColorStop(0,look.glow+'00');
      trail.addColorStop(.72,look.glow+'7e');
      trail.addColorStop(1,look.glow);
      ctx.strokeStyle=trail;ctx.lineWidth=type==='flare'?5:3;ctx.lineCap='round';
      ctx.beginPath();ctx.moveTo(tx,ty);
      ctx.lineTo(...point(Math.max(0,t-.11)));ctx.lineTo(px,py);ctx.stroke();
    }
    ctx.translate(px,py);ctx.rotate(Math.atan2(dy-Math.cos(Math.PI*t)*Math.PI*lift,dx));
    if(look.case){
      ctx.fillStyle='#203c47';ctx.fillRect(-6,-4.5,12,9);
      ctx.fillStyle=look.body;ctx.fillRect(-5,-3.5,10,7);
      ctx.fillStyle=type==='medkit'?'#ce464c':'#745538';
      ctx.fillRect(-3,-1,6,2);ctx.fillRect(-1,-3,2,6);
    }else{
      ctx.fillStyle='#233748';ctx.beginPath();ctx.ellipse(0,0,7,3.5,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=look.body;ctx.beginPath();ctx.ellipse(.5,-.4,5.5,2.6,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=look.glow;ctx.fillRect(type==='flare'?-5:1,-2,2.5,4);
      if(type==='barrage'){
        ctx.fillStyle='#ffe3ab';ctx.beginPath();ctx.moveTo(-2,0);ctx.lineTo(-8,4);ctx.lineTo(-6,0);
        ctx.lineTo(-8,-4);ctx.closePath();ctx.fill();
      }
      if(type==='flare'){ctx.fillStyle='#fff1ba';circle(ctx,-5,0,2.3);}
    }
    ctx.restore();
  }

  function zone(ctx,zone,x,y,clock,motion){
    const {type,radius,starts,expires}=zone;
    const age=Math.max(0,clock-(starts??zone.until)),life=Math.min(1,Math.max(0,(expires-clock)/5));
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=life;
    const glow=styles[type].glow;
    const rx=radius*Math.SQRT2*32,ry=rx*.5;
    if(radius>0){
      ctx.fillStyle=glow+'2c';ctx.strokeStyle=glow+'a8';ctx.lineWidth=1.4;
      ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2);ctx.fill();ctx.stroke();
    }
    if(type==='flare'||type==='smoke'){
      const haze=type==='flare'?'#ff7464':'#dae9e1',time=motion?age:0;
      for(let i=0;i<7;i++){
        const drift=(i*3.85+time*.64)%26;
        const px=(type==='flare'?0:Math.cos(i*2.4)*rx*.60)+Math.sin(i*2.4+drift*.11)*drift*.30;
        const py=(type==='flare'?-9:Math.sin(i*2.4)*ry*.48)-drift*.78;
        const size=4+drift*.30+(type==='smoke'?8:0);
        const fog=ctx.createRadialGradient(px,py,1,px,py,size);
        fog.addColorStop(0,haze+(type==='smoke'?'cd':'ba'));
        fog.addColorStop(1,haze+'00');ctx.fillStyle=fog;circle(ctx,px,py,size);
      }
      if(type==='flare'){
        ctx.fillStyle='#d7473d';ctx.fillRect(-3,-5,6,4);
        ctx.fillStyle=glow;circle(ctx,0,-5,3.8);ctx.fillStyle='#fff1bf';circle(ctx,0,-6,1.7);
      }
    }else if(type==='shock'){
      const phase=motion?age*.26:0;
      ctx.strokeStyle='#ccf6ff';ctx.lineWidth=1.7;
      for(let i=0;i<3;i++){
        const heading=phase+i*Math.PI*2/3;
        ctx.beginPath();ctx.moveTo(Math.cos(heading)*rx*.20,Math.sin(heading)*ry*.20);
        ctx.lineTo(Math.cos(heading+.27)*rx*.54,Math.sin(heading+.27)*ry*.54);
        ctx.lineTo(Math.cos(heading-.18)*rx*.68,Math.sin(heading-.18)*ry*.68);
        ctx.lineTo(Math.cos(heading)*rx,Math.sin(heading)*ry);ctx.stroke();
      }
    }else if(type==='medkit'){
      ctx.fillStyle='#ccffe7';
      for(let i=0;i<4;i++){
        const phase=motion?(age*.13+i*.24)%1:.45,heading=i*2.4;
        const px=Math.cos(heading)*rx*.60,py=Math.sin(heading)*ry*.60-phase*13;
        ctx.globalAlpha=life*(1-phase);ctx.fillRect(px-3,py-1,6,2);ctx.fillRect(px-1,py-3,2,6);
      }
    }
    ctx.restore();
  }

  function impact(ctx,type,x,y,progress){
    const explosive=type==='artillery'||type==='barrage',glow=styles[type].glow;
    const size=(explosive?19:13)*(1+progress*.62);
    ctx.save();ctx.translate(x,y);ctx.globalAlpha=(1-progress)*(explosive?1:.76);
    ctx.strokeStyle=glow;ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(0,0,size,size*.48,0,0,Math.PI*2);ctx.stroke();
    if(explosive){
      for(let i=0;i<7;i++){
        const angle=i*2.39996323;
        const px=Math.cos(angle)*size*.65,py=Math.sin(angle)*size*.48-8-progress*12;
        ctx.fillStyle=i%2?'#ffa55b':'#ffe3a1';circle(ctx,px,py,2.2+(1-progress)*2.3);
      }
    }
    ctx.restore();
  }
  return {projectile,zone,impact};
})();
