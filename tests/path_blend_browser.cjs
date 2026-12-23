const test=require('node:test');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const {chromium}=require('playwright-core');

test('the packaged village renderer feathers the cobble/dirt join and keeps it inside the trail',async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.RR_EDGE?{executablePath:process.env.RR_EDGE}:{})});
  try{
    const page=await browser.newPage({viewport:{width:980,height:660}});
    await page.route(/^https?:/,route=>route.abort());
    await page.goto(pathToFileURL(path.resolve('dist/frontier-gameplay-v11.html')).href);
    const report=await page.evaluate(()=>{
      const paths=new Set(),styles={};
      const x0=31,y0=32;
      for(let x=x0;x<x0+6;x++)for(let y=y0;y<y0+2;y++){
        const key=x+','+y;paths.add(key);
        if(x<x0+3)styles[key]='cobble';
      }
      const cobble=organicCobble(styles,paths);
      const cache=cobble===organicCobble(styles,paths);
      const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      ctx.canvas.width=620;ctx.canvas.height=380;
      const [u,v]=iso(x0+3,y0+1);
      ctx.fillStyle='#92c83c';ctx.fillRect(0,0,620,380);
      ctx.setTransform(2.4,0,0,2.4,310-u*2.4,190-v*2.4);
      const pathOrigin=villagePaths,pathStyleOrigin=villagePathStyles;
      try{
        villagePaths=()=>paths;villagePathStyles=()=>styles;
        paintVillagePaths(ctx,'path-blend-test');
      }finally{villagePaths=pathOrigin;villagePathStyles=pathStyleOrigin;}
      const project=(x,y)=>{const [a,b]=iso(x,y);return [Math.round(310+(a-u)*2.4),Math.round(190+(b-v)*2.4)];};
      const pixel=(x,y)=>Array.from(ctx.getImageData(...project(x,y),1,1).data).slice(0,3);
      const {mask,x0:mx,y0:my}=mixedPathCover(paths,new Set(Object.keys(styles)));
      const maskCtx=mask.getContext('2d');
      const alpha=(x,y)=>maskCtx.getImageData(Math.floor((x-mx)*16),Math.floor((y-my)*16),1,1).data[3];
      const positions=[33.50,33.78,33.9,34,34.1,34.22,34.5];
      let shore;
      for(let x=1;x<N-1&&!shore;x++)for(let y=1;y<N-1&&!shore;y++){
        if(land(x,y)!==2||land(x+1,y)!==1)continue;
        const key=x+','+y,tiles=new Set([key]);
        const shape=mixedPathCover(tiles,tiles),coastCtx=shape.mask.getContext('2d');
        shore=[x+.55,x+.85,x+1,x+1.15,x+1.45].map(q=>coastCtx.getImageData(
          Math.floor((q-shape.x0)*16),Math.floor((y+.5-shape.y0)*16),1,1).data[3]);
      }
      return {cache,alpha:positions.map(x=>alpha(x,33.2)),colours:positions.map(x=>pixel(x,33.2)),
        shore,outside:pixel(34,34.32), png:ctx.canvas.toDataURL()};
    });
    assert(report.cache);
    assert.equal(report.alpha[0],255);
    assert.equal(report.alpha.at(-1),0);
    assert(report.alpha.slice(1).every((v,i)=>v<report.alpha[i]),JSON.stringify(report.alpha));
    assert(report.shore&&report.shore[0]===255&&report.shore.at(-1)===0,JSON.stringify(report.shore));
    assert(report.shore.slice(1).every((v,i)=>v<report.shore[i]),JSON.stringify(report.shore));
    assert(report.colours[0][0]-report.colours[0][2]<28,'cobble remains grey');
    assert(report.colours.at(-1)[0]-report.colours.at(-1)[2]>75,'dirt remains warm');
    assert.deepEqual(report.outside,[146,200,60]);
    const middle=report.colours[3];
    assert(middle[0]-middle[2]>=24&&middle[0]-middle[2]<=65,JSON.stringify(report.colours));
    if(process.env.RR_PATH_SHOT)fs.writeFileSync(process.env.RR_PATH_SHOT,Buffer.from(report.png.split(',')[1],'base64'));
  }finally{await browser.close();}
});
