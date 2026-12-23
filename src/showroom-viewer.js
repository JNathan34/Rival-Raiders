const ShowroomViewer=(()=>{
  const levels=cap=>Array.from({length:cap},(_,i)=>'Level '+(i+1));
  const dockLevels=['HQ 1–3','HQ 4–7','HQ 8+'];
  const groups={economy:'Economy',harbour:'Harbour',defense:'Defense',army:'Support',decor:'Decorations'};
  const models=Object.fromEntries(Object.entries(types)
    .filter(([type,info])=>activeBuildingType(type)||info.statueElement)
    .map(([type,info])=>[type,{name:info.name,group:info.category,levels:levels(buildingLevelCap(type))}]));
  Object.assign(models,{
    outpost:{name:'Outpost',group:'defense',levels:['Level 1','Levels 2–5','Levels 6–8','Level 9+']},
    harbourBoat:{name:'Gunboat',group:'harbour',levels:gunboatModelMilestones.map((start,index)=>{
      const end=(gunboatModelMilestones[index+1]??gunboatMaxLevel+1)-1;
      return start===end?'Level '+start:'Levels '+start+'–'+end;
    })},
    landingCraft:{name:'Landing Craft',group:'harbour',levels:levels(landingCraftMaxLevel)},
    harbourPier:{name:'Dock',group:'harbour',levels:dockLevels},
    harbourApproach:{name:'Harbour Approach',group:'harbour',levels:dockLevels},
    harbourBuoy:{name:'Mooring Buoy',group:'harbour',levels:['Harbour']},
    raidSupplies:{name:'Raid Supplies',group:'army',levels:['Small crate','Supply crate','Large crate']}
  });
  const featured=['hq','outpost','harbourBoat','landingCraft'];
  const catalog=[...featured,...Object.keys(models).filter(type=>!featured.includes(type))];

  function modelGeometry(type,level,ramp){
    const outpost=type==='outpost';
    if(outpost){type='hq';level=outpostStages[level-1];}
    let faces=mesh(type,level,{ramp,outpost,mask:type==='wall'?0:undefined});
    if(types[type]&&buildingPreviewMode(type,level)==='preview')faces=faces.concat(previewFoundation(type,level,outpost));
    if(type==='quarry'&&level===1)faces=faces.concat(quarryWorkerPreview());
    const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
    for(const face of faces)for(const point of face.p){
      for(let axis=0;axis<3;axis++){low[axis]=Math.min(low[axis],point[axis]);high[axis]=Math.max(high[axis],point[axis]);}
    }
    const center=low.map((v,i)=>(v+high[i])/2),radius=Math.hypot(...high.map((v,i)=>v-center[i]))||1;
    return {type,radius,faces:faces.map(face=>({...face,p:face.p.map(point=>point.map((v,i)=>(v-center[i])/radius))}))};
  }
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  function cameraAxes(yaw,pitch){
    const x=Math.sin(yaw),y=Math.cos(yaw),up=Math.sin(pitch),flat=Math.cos(pitch);
    return {right:[y,-x,0],up:[-x*up,-y*up,flat],forward:[x*flat,y*flat,up]};
  }

  function webglRenderer(canvas){
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true});
    if(!gl)return null;
    const shader=(kind,source)=>{
      const code=gl.createShader(kind);
      gl.shaderSource(code,source);gl.compileShader(code);
      if(!gl.getShaderParameter(code,gl.COMPILE_STATUS)){gl.deleteShader(code);throw Error('Model shader failed');}
      return code;
    };
    const program=gl.createProgram();
    const vertex=shader(gl.VERTEX_SHADER,`
      attribute vec3 position; attribute vec3 color;
      varying vec3 material;
      uniform vec3 right, up, forward;
      uniform vec2 scale, shift;
      void main() {
        vec2 view = vec2(dot(position,right),dot(position,up));
        gl_Position = vec4(view * scale + shift,-dot(position,forward)*0.8,1.0);
        material = color;
      }`);
    const fragment=shader(gl.FRAGMENT_SHADER,`
      precision mediump float;
      varying vec3 material;
      void main() { gl_FragColor = vec4(material,1.0); }`);
    gl.attachShader(program,vertex);gl.attachShader(program,fragment);gl.linkProgram(program);
    gl.deleteShader(vertex);gl.deleteShader(fragment);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);return null;}
    gl.useProgram(program);
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    for(const [name,offset] of [['position',0],['color',12]]){
      const loc=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,3,gl.FLOAT,false,24,offset);
    }
    const uniforms=Object.fromEntries(['right','up','forward','scale','shift'].map(key=>[key,gl.getUniformLocation(program,key)]));
    gl.clearColor(0,0,0,0);gl.enable(gl.DEPTH_TEST);
    let count=0;
    return {
      set(model){
        const data=new Float32Array(model.faces.reduce((n,face)=>n+Math.max(0,face.p.length-2)*18,0));
        let offset=0;
        for(const face of model.faces){
          const color=daylightRgb(model.type,face.color).map(value=>value/255);
          for(let i=1;i<face.p.length-1;i++)for(const point of [face.p[0],face.p[i],face.p[i+1]]){
            data.set(point,offset);data.set(color,offset+3);offset+=6;
          }
        }
        count=offset/6;
        gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
      },
      draw(camera,width,height,size,x,y){
        gl.viewport(0,0,canvas.width,canvas.height);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        for(const key of ['right','up','forward'])gl.uniform3fv(uniforms[key],camera[key]);
        gl.uniform2f(uniforms.scale,size/width,size/height);
        gl.uniform2f(uniforms.shift,x*2/width,-y*2/height);
        gl.drawArrays(gl.TRIANGLES,0,count);
      },
      dispose(){gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();}
    };
  }
  function canvasRenderer(canvas){
    const ctx=canvas.getContext('2d');
    let model,sprite,lastAxes;
    return {
      set(value){model=value;sprite=null;},
      draw(axes,width,height,size,x,y){
        const key=[...axes.right,...axes.up].join(',');
        if(!sprite||key!==lastAxes){
          lastAxes=key;
          sprite=rasterModel(model.type,model.faces,2,false,false,
            p=>[dot(p,axes.right)*120,-dot(p,axes.up)*120],p=>dot(p,axes.forward)*model.radius);
        }
        ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
        ctx.clearRect(0,0,width,height);ctx.imageSmoothingQuality='high';
        const factor=size/240;
        ctx.drawImage(sprite.cv,width/2+x+sprite.x*factor,height/2+y+sprite.y*factor,sprite.w*factor,sprite.h*factor);
      },
      dispose(){}
    };
  }

  function mount(stage,type,level){
    const pointers=new Map();
    let surface,renderer,model,frame=0,stopped=false,yaw=Math.PI/4,pitch=.54,zoom=1,x=0,y=0;
    function install(useWebgl){
      surface=document.createElement('canvas');surface.setAttribute('aria-hidden','true');
      renderer=null;
      try{if(useWebgl)renderer=webglRenderer(surface);}catch{}
      stage.dataset.renderer=renderer?'webgl':'canvas';
      if(!renderer){surface=document.createElement('canvas');surface.setAttribute('aria-hidden','true');renderer=canvasRenderer(surface);}
      stage.replaceChildren(surface);
      surface.addEventListener('webglcontextlost',()=>{
        if(stopped)return;
        install(false);renderer.set(model);schedule();
      },{once:true});
    }
    function draw(){
      frame=0;
      const width=Math.max(1,stage.clientWidth),height=Math.max(1,stage.clientHeight);
      const pixels=Math.min(2,devicePixelRatio||1),w=Math.round(width*pixels),h=Math.round(height*pixels);
      if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;}
      renderer.draw(cameraAxes(yaw,pitch),width,height,Math.min(width,height)*(type==='wall'?.53:.90)*zoom,x,y);
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw);};
    function orbit(dx,dy){
      yaw=(yaw+dx)%(Math.PI*2);pitch=Math.max(-.32,Math.min(1.49,pitch+dy));schedule();
    }
    function zoomBy(factor){zoom=Math.max(.48,Math.min(3.4,zoom*factor));schedule();}
    function pan(dx,dy){
      x=Math.max(-stage.clientWidth*.45,Math.min(stage.clientWidth*.45,x+dx));
      y=Math.max(-stage.clientHeight*.45,Math.min(stage.clientHeight*.45,y+dy));schedule();
    }
    const commands={
      left:()=>orbit(-Math.PI/8,0),right:()=>orbit(Math.PI/8,0),
      up:()=>orbit(0,.19),down:()=>orbit(0,-.19),
      in:()=>zoomBy(1.2),out:()=>zoomBy(1/1.2),
      reset:()=>{yaw=Math.PI/4;pitch=.54;zoom=1;x=y=0;schedule();}
    };
    stage.onpointerdown=event=>{
      if(event.button!==0&&event.button!==2)return;
      if(pointers.size>=2)return;
      stage.focus({preventScroll:true});
      pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,pan:event.button===2||event.shiftKey});
      stage.setPointerCapture?.(event.pointerId);stage.classList.add('dragging');
    };
    stage.onpointermove=event=>{
      const last=pointers.get(event.pointerId);
      if(!last)return;
      const x=event.clientX,y=event.clientY,dx=x-last.x,dy=y-last.y;
      if(pointers.size===2){
        const other=[...pointers.values()].find(point=>point!==last);
        const before=Math.hypot(last.x-other.x,last.y-other.y),after=Math.hypot(x-other.x,y-other.y);
        if(before>3)zoomBy(after/before);
      }else if(last.pan)pan(dx,dy);
      else orbit(dx*.012,dy*.009);
      last.x=x;last.y=y;
    };
    const finishDrag=event=>{
      pointers.delete(event.pointerId);
      stage.classList.toggle('dragging',pointers.size>0);
    };
    stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=finishDrag;
    stage.oncontextmenu=event=>event.preventDefault();
    stage.addEventListener('wheel',event=>{event.preventDefault();zoomBy(Math.exp(-event.deltaY*.0015));},{passive:false});
    stage.onkeydown=event=>{
      const action={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down','+':'in','=':'in','-':'out','0':'reset'}[event.key];
      if(action){event.preventDefault();commands[action]();}
    };
    const resize=typeof ResizeObserver==='function'?new ResizeObserver(schedule):null;
    resize?.observe(stage);
    function setModel(nextLevel,ramp=false){model=modelGeometry(type,nextLevel,ramp);renderer.set(model);schedule();}
    install(true);setModel(level);
    return {setModel,run:action=>commands[action]?.(),
      stop(){stopped=true;resize?.disconnect();if(frame)cancelAnimationFrame(frame);renderer.dispose();}};
  }
  return {groups,models,catalog,mount};
})();
