/* Coastal water detail. Call in world coordinates, after the terrain and shoreline.
   Shallow caustics use cached Canvas textures; only their placement,
   opacity and gentle motion update each frame. No external assets or pixel shaders. */
const FrontierCoastalWater = (() => {
  let cache = null;
  const seed = (n,s=0) => { let h=Math.imul(n+617,374761393)^Math.imul(s+129,668265263);h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967295; };
  function cachedCanvas(w,h,paint){const cv=document.createElement('canvas');cv.width=w*3;cv.height=h*3;const ctx=cv.getContext('2d');ctx.scale(3,3);paint(ctx);return cv;}
  let oceanTile=null;
  const oceanPatterns=new WeakMap();
  function oceanTexture(){
    const tile=document.createElement('canvas');tile.width=512;tile.height=256;
    const ctx=tile.getContext('2d');
    // Paint wraparound copies so shifting the surface never exposes a grid seam.
    for(let i=0;i<115;i++){
      const x=seed(i,403)*512,y=seed(i,404)*256,rx=9+seed(i,409)*22,ry=2+seed(i,411)*5;
      for(let ix=-1;ix<=1;ix++)for(let iy=-1;iy<=1;iy++){
        const xx=x+ix*512,yy=y+iy*256;
        if(xx+rx<0||xx-rx>512||yy+ry*2<0||yy-ry*2>256)continue;
        ctx.save();ctx.translate(xx,yy);ctx.rotate(-.16+seed(i,412)*.22);ctx.scale(1,ry/rx);
        const sheen=ctx.createRadialGradient(0,0,0,0,0,rx);
        sheen.addColorStop(0,i%4===0?'#9df8e82e':'#08457c36');sheen.addColorStop(1,'#76e4d000');
        ctx.fillStyle=sheen;ctx.fillRect(-rx,-rx,rx*2,rx*2);ctx.restore();
        if(i%4!==0)continue;
        ctx.strokeStyle='#cbfff329';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(xx-rx*.57,yy+ry*.6);
        ctx.bezierCurveTo(xx-rx*.15,yy-ry*.5,xx+rx*.28,yy+ry*.72,xx+rx*.59,yy-ry*.28);ctx.stroke();
      }
    }
    return tile;
  }
  function ocean(ctx,time){
    let pattern=oceanPatterns.get(ctx);
    if(!pattern){
      oceanTile??=oceanTexture();
      pattern=ctx.createPattern(oceanTile,'repeat');
      if(pattern)oceanPatterns.set(ctx,pattern);
    }
    if(!pattern)return;
    const view=worldViewBounds(2);
    ctx.save();ctx.fillStyle=pattern;
    for(let i=0;i<2;i++){
      const shiftX=(time*(i?8:-17)+i*131)%512,shiftY=(time*(i?-4:7)+i*92)%256;
      ctx.save();ctx.translate(shiftX,shiftY);ctx.globalAlpha=i?.46:.88;
      ctx.fillRect(view.left-shiftX,view.top-shiftY,view.right-view.left,view.bottom-view.top);ctx.restore();
    }
    ctx.restore();
  }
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
  function prepare(){
    if(cache)return cache;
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
    cache={caustics:take(64,.013),foam:take(74,.029),ripples:take(40,.047),textures:[0,1,2].map(causticTexture)};
    return cache;
  }
  function water(ctx,now=0){
    const data=prepare(),t=now*.001;
    ocean(ctx,t);
    // Opaque land and terrain details composite above this canvas.
    ctx.save();ctx.lineCap='round';
    // Moving light lattices stay inside a narrow band outside the coastline.
    for(let i=0;i<data.caustics.length;i++){
      const p=data.caustics[i];if(!worldPointVisible(p.x,p.y,110))continue;const distance=23+seed(i,7)*18,wave=Math.sin(t*.48+i*1.8);
      ctx.save();ctx.translate(p.x+p.nx*distance+wave*1.2,p.y+p.ny*distance+Math.cos(t*.39+i)*.8+4);
      ctx.rotate(Math.atan2(p.ty,p.tx)*.22);ctx.scale(.8+seed(i,9)*.35, .74+Math.sin(t*.34+i)*.045);
      ctx.globalAlpha=.22+.10*(Math.sin(t*.67+i*2.1)+1)/2;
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
  return {water};
})();
function drawWaterDetails(ctx,now=0){FrontierCoastalWater.water(ctx,now);}
