// Review the actual departure layout without leaving the result or loading a save.
const IslandDefenseReport=(()=>{
  const text=value=>UI.escape(String(value));
  function overview(ctx,raid,selected){
    const {n,scale,ground}=raid.practiceTerrain;
    const point=(x,y)=>[100+(x-y)*2.1,8+(x+y)*.97];
    function block(x,y,size,color){
      ctx.fillStyle=color;
      ctx.beginPath();
      ctx.moveTo(...point(x,y));
      ctx.lineTo(...point(x+size,y));
      ctx.lineTo(...point(x+size,y+size));
      ctx.lineTo(...point(x,y+size));
      ctx.fill();
    }
    for(let x=0;x<n;x++)for(let y=0;y<n;y++){
      const tile=ground[x*n+y];
      if(tile!=='0')block(x,y,1.24,tile==='1'?'#ffe0a2':'#84b77b');
    }
    const center=b=>point(b.cx/scale,b.cy/scale);
    for(const b of raid.buildings)if(!b.defense&&!b.mine)
      block(b.x/scale,b.y/scale,b.size/scale,b.type==='hq'?'#126480':'#34594199');
    for(const b of raid.defenses){
      const [x,y]=center(b);
      ctx.beginPath();ctx.arc(x,y,b.mine?1.6:2.4,0,Math.PI*2);
      ctx.fillStyle=b.health<=0?'#a23c33':'#11374e';ctx.fill();
    }
    const [x,y]=center(selected);
    ctx.beginPath();ctx.arc(x,y,8,0,Math.PI*2);
    ctx.strokeStyle='#27374b';ctx.lineWidth=8;ctx.stroke();
    ctx.strokeStyle='#ffeb69';ctx.lineWidth=4;ctx.stroke();
    ctx.beginPath();ctx.arc(x,y,2.4,0,Math.PI*2);
    ctx.fillStyle='#ffeb69';ctx.fill();
  }
  function draw(canvas,raid,selected,art){
    const ctx=canvas.getContext('2d'),unit=raid.practiceTerrain.scale;
    ctx.setTransform(canvas.width/200,0,0,canvas.width/200,0,0);
    ctx.clearRect(0,0,200,140);
    const target=selected.nativeArt;
    if(!target||!art)return overview(ctx,raid,selected);
    // Use the same models and paths as the departure, even for a destroyed
    // defence. Preserve its neighbours so two similar towers are easy to place.
    const [x,y]=iso(selected.cx/unit,selected.cy/unit);
    const zoom=selected.mine ? .46 : .36;
    const left=x-100/zoom,top=y-84/zoom,right=left+200/zoom,bottom=top+140/zoom;
    const visible=actor=>{
      const box=actor._bounds;
      return !box||box.left<right&&box.right>left&&box.top<bottom&&box.bottom>top;
    };
    const actors=[...art.scenery,...art.byPosition.values()].filter(visible)
      .sort((a,b)=>a._sceneIndex-b._sceneIndex);
    ctx.save();
    ctx.scale(zoom,zoom);ctx.translate(-left,-top);
    ctx.fillStyle='#207e97';ctx.fillRect(left,top,right-left,bottom-top);
    ctx.drawImage(art.terrain,art.left,art.top,art.width,art.height);
    for(const actor of actors){
      if(actor.building){drawBuildingGround(actor,ctx);shadow(actor,ctx);}
      if(actor!==target)drawObjectModel(actor,ctx);
    }
    ctx.fillStyle='#0b2b4680';ctx.fillRect(left,top,right-left,bottom-top);
    const radius=Math.max(36,selected.size/unit*32+6);
    ctx.beginPath();ctx.ellipse(x,y,radius,radius*.5,0,0,2*Math.PI);
    ctx.fillStyle='#ffdf7266';ctx.fill();ctx.strokeStyle='#24324f';ctx.lineWidth=10;ctx.stroke();
    ctx.strokeStyle='#ffea72';ctx.lineWidth=6;ctx.stroke();
    drawObjectModel(target,ctx);
    ctx.restore();
    ctx.save();
    ctx.translate(131,4);ctx.scale(.32,.32);
    ctx.beginPath();ctx.roundRect(0,14,200,112,18);
    ctx.fillStyle='#102d42df';ctx.fill();
    ctx.strokeStyle='#aadbd6';ctx.lineWidth=3;ctx.stroke();
    overview(ctx,raid,selected);
    ctx.restore();
  }
  function open(raid,report,back,art){
    const rows=[...raid.defenses].sort((a,b)=>(b.damageDealt||0)-(a.damageDealt||0)||(b.shotsFired||0)-(a.shotsFired||0)||a.id-b.id);
    const stats=raid.result.summary;
    const name=b=>(types[b.type]?.name||'Defence')+' · L'+b.l;
    const status=b=>b.mine?(b.health<=0?'Triggered':'Intact'):b.health<=0?'Destroyed':b.shotsFired?'Standing':'Never fired';
    const entries=rows.map((b,i)=>'<button class="defense-line" type="button" aria-pressed="'+(!i)+'">'+
      '<span>'+text(name(b))+'<small>'+status(b)+'</small></span>'+
      '<span>'+Math.round(b.damageDealt||0).toLocaleString()+'</span><span>'+(b.stopped||0)+'</span></button>');
    const content='<div class="defense-review"><figure><canvas width="600" height="420" aria-hidden="true"></canvas>'+
      '<figcaption aria-live="polite"></figcaption></figure>'+
      '<div class="defense-table"><div class="defense-head"><span>Defence</span><span>Damage</span><span>Stopped</span></div>'+
      '<div class="defense-rows">'+entries.join('')+'</div></div></div>';
    const mines=stats.triggered+(stats.triggered===1?' mine':' mines');
    report('Defence report',stats.damage.toLocaleString()+' damage to troops · '+stats.stopped+
      ' stopped · '+mines+' triggered',{content,button:'Back to results',onClick:back});
    const panel=$('battleResult').querySelector('.defense-review');
    const buttons=panel.querySelectorAll('button');
    let previous=buttons[0];
    function show(i){
      const b=rows[i],shots=b.shotsFired||0;
      previous.setAttribute('aria-pressed','false');
      previous=buttons[i];previous.setAttribute('aria-pressed','true');
      panel.querySelector('figcaption').textContent=name(b)+' · '+(b.mine?status(b):shots+(shots===1?' shot':' shots'));
      draw(panel.querySelector('canvas'),raid,b,art);
    }
    buttons.forEach((button,i)=>button.onclick=()=>show(i));
    show(0);
  }
  return {open};
})();
