// Critter geometry is in the same tile units as the troop and building meshes.
const CritterModel=(()=>{
  const chassis=[];
  const head=[];
  const gold=0xeaa14b,metal=0x416375,dark=0x223e50;
  function shell(faces,rings,color,lit=false){
    const base=rings[0],top=rings.at(-1);
    faces.push({points:[...base].reverse(),color,lit},{points:top,color,lit});
    for(let i=1;i<rings.length;i++)for(let j=0;j<base.length;j++){
      const next=(j+1)%base.length;
      faces.push({points:[rings[i-1][j],rings[i-1][next],rings[i][next],rings[i][j]],color,lit});
    }
  }
  function panel(faces,cx,cy,z,rx,ry,height,color,lit=false){
    const ring=(x,y,h)=>[
      [-.7,-1],[.7,-1],[1,-.62],[1,.62],[.7,1],[-.7,1],[-1,.62],[-1,-.62]
    ].map(([u,v])=>[cx+x*u,cy+y*v,h]);
    shell(faces,[ring(rx*.86,ry*.86,z),ring(rx,ry,z+height*.28),
      ring(rx*.78,ry*.82,z+height)],color,lit);
  }
  panel(chassis,-.033,0,.048,.087,.064,.038,dark);
  panel(chassis,-.042,0,.069,.082,.064,.066,gold);
  panel(chassis,-.059,0,.123,.045,.043,.018,0xca7743);
  for(const side of [-1,1]){
    panel(chassis,-.044,side*.057,.069,.064,.018,.034,metal);
    panel(chassis,-.078,side*.039,.126,.010,.011,.008,0x81f7d3,true);
  }
  panel(head,.060,0,.055,.051,.052,.046,dark);
  panel(head,.053,0,.087,.051,.047,.035,metal);
  panel(head,.099,0,.074,.017,.043,.020,0x74efef,true);
  panel(head,.112,0,.058,.015,.042,.018,0xeaa85f);

  function arm(faces,[x,y,z],[ex,ey,ez],width,color){
    const dx=ex-x,dy=ey-y,length=Math.hypot(dx,dy)||1;
    const sx=-dy*width/length,sy=dx*width/length;
    const ring=(cx,cy,h)=>[
      [cx-sx,cy-sy,h-width],[cx+sx,cy+sy,h-width],
      [cx+sx,cy+sy,h+width],[cx-sx,cy-sy,h+width]
    ];
    shell(faces,[ring(x,y,z),ring(ex,ey,ez)],color);
  }
  function draw(ctx,{heading,phase,gait,strike}){
    const cos=Math.cos(heading),sin=Math.sin(heading);
    const faces=[],limbs=[];
    const bob=Math.cos(phase*2)*gait*.004;
    const tilt=strike*.58,pitch=Math.sin(tilt),lean=Math.cos(tilt);
    const lower=([x,y,z])=>[x,y,z+bob-strike*.007];
    const nod=([x,y,z])=>{
      const dx=x-.046,dz=z-.066;
      return [.046+dx*lean+dz*pitch+strike*.022,y,.066+dz*lean-dx*pitch+bob-strike*.004];
    };
    const rotate=([x,y,z])=>[x*cos-y*sin,x*sin+y*cos,z];
    function collect(mesh,pose){
      for(const {points,color,lit} of mesh){
        const world=points.map(point=>rotate(pose(point)));
        const [nx,ny,nz]=villagerFaceNormal(world);
        if(nx+ny+.8*nz<=0)continue;
        const lighting=lit?1:.83-.21*nx+.12*ny+.25*nz;
        const rgb=[color>>16,color>>8&255,color&255].map(n=>Math.min(255,Math.round(n*lighting)));
        const depth=world.reduce((sum,[x,y,z])=>sum+x+y+.8*z,0)/points.length;
        faces.push({points:world.map(projectModel),color:'rgb('+rgb.join(',')+')',depth});
      }
    }
    for(const side of [-1,1])for(const front of [-1,1]){
      const angle=phase+(side===front?0:Math.PI),heel=Math.cos(angle)*.042*gait;
      const lift=Math.max(0,Math.sin(angle))*.027*gait,x=front*.055-.023;
      const knee=[x+front*.036+heel*.46,side*.086,.055+lift*.42];
      const foot=[x+front*.034+heel,side*.105,.014+lift];
      arm(limbs,lower([x,side*.047,.078]),knee,.0145,metal);
      arm(limbs,knee,foot,.012,dark);
      panel(limbs,foot[0],foot[1],lift,.024,.022,.019,dark);
    }
    collect(limbs,point=>point);
    collect(chassis,lower);
    collect(head,nod);
    faces.sort((a,b)=>a.depth-b.depth);
    ctx.save();ctx.lineJoin='round';ctx.lineWidth=.32;
    for(const face of faces){
      ctx.beginPath();
      for(const [i,[x,y]] of face.points.entries())ctx[i?'lineTo':'moveTo'](x,y);
      ctx.closePath();
      ctx.fillStyle=ctx.strokeStyle=face.color;
      ctx.fill();ctx.stroke();
    }
    ctx.restore();
  }
  return {draw};
})();
