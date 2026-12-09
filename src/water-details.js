/* Coastal water detail. Call in world coordinates, after the terrain and shoreline.
   Shallow caustics and waterlilies are cached Canvas assets; only their placement,
   opacity and gentle motion update each frame. No external assets or pixel shaders. */
const FrontierCoastalWater = (() => {
  let cache = null;
  const seed = (n,s=0) => { let h=Math.imul(n+617,374761393)^Math.imul(s+129,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295; };
  function cachedCanvas(w,h,paint){const cv=document.createElement('canvas');cv.width=w*3;cv.height=h*3;const ctx=cv.getContext('2d');ctx.scale(3,3);paint(ctx);return cv;}
  function causticTexture(variant){
    return cachedCanvas(80,48,ctx=>{
      // Irregular Voronoi cells give refracted light a natural connected pattern,
      // avoiding the repeated square lattice of a water texture tile.
      const sites=[];
      for(let i=0;sites.length<16&&i<300;i++){
        const p=[seed(i,variant+17)*92-6,seed(i,variant+37)*60-6];
        if(sites.every(q=>Math.hypot(p[0]-q[0],p[1]-q[1])>9))sites.push(p);
      }
      const segments=new Map();
      for(let i=0;i<sites.length;i++){
        let polygon=[[-8,-8],[88,-8],[88,56],[-8,56]],p=sites[i];
        for(let j=0;j<sites.length&&polygon.length;j++)if(j!==i){
          const q=sites[j],nx=q[0]-p[0],ny=q[1]-p[1],cut=(q[0]*q[0]+q[1]*q[1]-p[0]*p[0]-p[1]*p[1])/2,out=[];
          for(let k=0;k<polygon.length;k++){
            const a=polygon[k],b=polygon[(k+1)%polygon.length],da=a[0]*nx+a[1]*ny-cut,db=b[0]*nx+b[1]*ny-cut;
            if(da<=0)out.push(a);
            if((da<=0)!==(db<=0)){const t=da/(da-db);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
          }polygon=out;
        }
        for(let k=0;k<polygon.length;k++){
          const a=polygon[k],b=polygon[(k+1)%polygon.length],ka=a.map(v=>v.toFixed(2)).join(','),kb=b.map(v=>v.toFixed(2)).join(',');
          segments.set([ka,kb].sort().join('|'),[a,b]);
        }
      }
      ctx.lineCap='round';ctx.lineJoin='round';let n=0;
      for(const [p,q] of segments.values()){
        const dx=q[0]-p[0],dy=q[1]-p[1],length=Math.hypot(dx,dy)||1,bend=(seed(n++,variant+91)-.5)*3.5;
        ctx.beginPath();ctx.moveTo(...p);ctx.quadraticCurveTo((p[0]+q[0])/2+dy/length*bend,(p[1]+q[1])/2-dx/length*bend,...q);
        ctx.strokeStyle='#9fe0c5';ctx.lineWidth=1.15;ctx.stroke();
        ctx.strokeStyle='#d0f2cf';ctx.lineWidth=.35;ctx.stroke();
      }
      ctx.globalCompositeOperation='destination-in';
      const fade=ctx.createRadialGradient(40,24,5,40,24,38);fade.addColorStop(0,'#ffffffd9');fade.addColorStop(.55,'#ffffff8c');fade.addColorStop(1,'#ffffff00');ctx.fillStyle=fade;ctx.fillRect(0,0,80,48);
    });
  }
  function lilyTexture(variant){
    return cachedCanvas(54,32,ctx=>{
      const leaf=(x,y,rx,ry,a,color)=>{
        ctx.save();ctx.translate(x,y);ctx.rotate(a);
        ctx.fillStyle='#164f5145';ctx.beginPath();ctx.ellipse(1,2,rx+1.6,ry+1,0,0,Math.PI*2);ctx.fill();
        // A small wedge and raised centre make the floating pad readable at game scale.
        ctx.fillStyle='#315c37';ctx.beginPath();ctx.moveTo(0,1);ctx.ellipse(0,1,rx,ry,0,.16,Math.PI*2-.19);ctx.closePath();ctx.fill();
        ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(0,0);ctx.ellipse(0,0,rx,ry,0,.16,Math.PI*2-.19);ctx.closePath();ctx.fill();
        ctx.strokeStyle='#aacb6d';ctx.lineWidth=.55;ctx.beginPath();ctx.ellipse(0,0,rx-.4,ry-.3,0,Math.PI*.95,Math.PI*1.85);ctx.stroke();
        ctx.strokeStyle='#a2bf6865';ctx.lineWidth=.4;
        for(let i=0;i<4;i++){const t=i*.7+1.5;ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(Math.cos(t)*rx*.8,Math.sin(t)*ry*.8);ctx.stroke();}
        ctx.restore();
      };
      leaf(13,20,7.2,3.6,-.12,'#638f4b');leaf(32,15,9.2,4.6,.18,'#739e50');leaf(43,25,5.2,2.6,-.32,'#789e58');
      // Pale rose waterflower with layered petals, seated on the central pad.
      const x=31,y=13;
      ctx.fillStyle='#40584765';ctx.beginPath();ctx.ellipse(x,y+1,4.5,2,0,0,Math.PI*2);ctx.fill();
      for(let layer=0;layer<2;layer++)for(let i=0;i<6;i++){
        const a=i/6*Math.PI*2+layer*.4,ex=x+Math.cos(a)*(layer?2.1:3.4),ey=y+Math.sin(a)*(layer?1.1:1.7)-(layer?2:1),wx=Math.sin(a)*1.25,wy=-Math.cos(a)*.7;
        ctx.fillStyle=layer?(i%2?'#f6dfd6':'#edc2ca'):(i%2?'#d898af':'#e6b1bf');ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(ex+wx,ey+wy,ex,ey-1);ctx.quadraticCurveTo(ex-wx,ey-wy,x,y);ctx.fill();
      }
      ctx.fillStyle='#eed18a';ctx.beginPath();ctx.ellipse(x,y-1.6,1.2,.8,0,0,Math.PI*2);ctx.fill();
    });
  }
  function prepare(){
    if(cache)return cache;
    const exterior=new Path2D();exterior.rect(-WORLD_OX-500,-WORLD_OY-500,WORLD_W+1000,WORLD_H+1000);exterior.addPath(coastPath);
    const anchors=[];
    for(const contour of coastContours)for(let i=0;i<contour.length;i++){
      const p=contour[i],prev=contour[(i+contour.length-1)%contour.length],next=contour[(i+1)%contour.length];
      const a=[(prev[0]+p[0])/2,(prev[1]+p[1])/2],b=[(p[0]+next[0])/2,(p[1]+next[1])/2];
      // Sample the same smoothed quadratic coastline used by the terrain renderer.
      const x=.25*a[0]+.5*p[0]+.25*b[0],y=.25*a[1]+.5*p[1]+.25*b[1];
      const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
      anchors.push({x,y,nx:dy/len,ny:-dx/len,tx:dx/len,ty:dy/len});
    }
    const take=(n,shift=0)=>Array.from({length:n},(_,i)=>anchors[Math.floor((i/n+shift)%1*anchors.length)]);
    cache={exterior,anchors,caustics:take(44,.013),foam:take(52,.029),ripples:take(24,.047),lilies:take(9,.12),textures:[0,1,2].map(causticTexture),lilyTextures:[0,1].map(lilyTexture)};
    return cache;
  }
  function water(ctx,now=0){
    const data=prepare(),t=now*.001;
    ctx.save();ctx.clip(data.exterior,'evenodd');ctx.lineCap='round';
    // Moving light lattices stay inside a narrow band outside the coastline.
    for(let i=0;i<data.caustics.length;i++){
      const p=data.caustics[i];if(!worldPointVisible(p.x,p.y,110))continue;const distance=23+seed(i,7)*18,wave=Math.sin(t*.48+i*1.8);
      ctx.save();ctx.translate(p.x+p.nx*distance+wave*1.2,p.y+p.ny*distance+Math.cos(t*.39+i)*.8+4);
      ctx.rotate(Math.atan2(p.ty,p.tx)*.22);ctx.scale(.8+seed(i,9)*.35, .74+Math.sin(t*.34+i)*.045);
      ctx.globalAlpha=.08+.045*(Math.sin(t*.67+i*2.1)+1)/2;
      ctx.drawImage(data.textures[i%3],-40,-24,80,48);ctx.restore();
    }
    // Broken, lightly curling surface waves are quieter than the shore wash.
    for(let i=0;i<data.ripples.length;i++){
      const p=data.ripples[i];if(!worldPointVisible(p.x,p.y,180))continue;const off=72+seed(i,82)*32,x=p.x+p.nx*off+Math.sin(t*.25+i)*2,y=p.y+p.ny*off+5;
      const w=18+seed(i,83)*20,alpha=.07+.055*(Math.sin(t*.71+i)+1)/2;
      ctx.strokeStyle=`rgba(170,230,211,${alpha})`;ctx.lineWidth=1.2;
      ctx.beginPath();ctx.moveTo(x-w,y);ctx.bezierCurveTo(x-w*.45,y+3,x+w*.25,y+3,x+w,y-1);ctx.stroke();
      ctx.strokeStyle=`rgba(211,246,220,${alpha*.7})`;ctx.lineWidth=.7;
      ctx.beginPath();ctx.moveTo(x-w*.55,y+4);ctx.quadraticCurveTo(x-w*.1,y+5.7,x+w*.3,y+4.2);ctx.stroke();
    }
    // Individual flecks break the continuous foam outline into a natural wash.
    for(let i=0;i<data.foam.length;i++){
      const p=data.foam[i];if(!worldPointVisible(p.x,p.y,60))continue;const phase=(t*.13+seed(i,146))%1,flow=Math.sin(phase*Math.PI),dist=3+phase*10;
      const x=p.x+p.nx*dist,y=p.y+p.ny*dist+4,len=3+seed(i,147)*5;
      ctx.globalAlpha=.10+flow*.29;ctx.strokeStyle='#e3f5d9';ctx.lineWidth=.8+flow*.7;
      ctx.beginPath();ctx.moveTo(x-p.tx*len,y-p.ty*len);ctx.quadraticCurveTo(x+p.nx*1.6,y+p.ny*1.6,x+p.tx*len,y+p.ty*len);ctx.stroke();
      if(i%2===0){ctx.fillStyle='#d7ecd2';ctx.beginPath();ctx.ellipse(x+p.tx*(len+2),y+p.ty*(len+2),.7,.4,0,0,Math.PI*2);ctx.fill();}
    }
    ctx.restore();
  }
  function plants(ctx,now=0){
    const data=prepare(),t=now*.001;
    ctx.save();ctx.clip(data.exterior,'evenodd');ctx.lineCap='round';
    for(let i=0;i<data.lilies.length;i++){
      const p=data.lilies[i];if(!worldPointVisible(p.x,p.y,95))continue;const x=p.x+p.nx*(29+i%2*8),y=p.y+p.ny*(29+i%2*8)+7+Math.sin(t*.55+i)*.45;
      ctx.strokeStyle='#a0dbbf28';ctx.lineWidth=.7;ctx.beginPath();ctx.ellipse(x,y+3,20+Math.sin(t*.6+i)*2,6,0,.3,Math.PI*1.7);ctx.stroke();
      ctx.drawImage(data.lilyTextures[i%2],x-27,y-16,54,32);
    }
    ctx.restore();
  }
  return {water,plants};
})();
function drawWaterDetails(ctx,now=0){FrontierCoastalWater.water(ctx,now);}
function drawCoastalDetails(ctx,now=0){FrontierCoastalWater.plants(ctx,now);}
