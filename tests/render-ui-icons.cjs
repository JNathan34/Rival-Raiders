/* Contact sheet for the game's shared material artwork and inline SVG icons. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
let Canvas;try{Canvas=require('@napi-rs/canvas')}catch(error){const modules=process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;if(!modules)throw error;Canvas=require(path.join(modules,'@napi-rs/canvas'));}
const root=path.resolve(__dirname,'..'),context=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(root,'src/ui-icons.js'),'utf8'),context);
const names=['gold','wood','stone','wheat','iron','gems','build','edit','oak','info','army','collect','map','settings','close','check','cancel','move','upgrade','rotate','undo','redo','stash','tree','lock','clock','shield','health','home','wall','flag','arrow','search','plus','minus','help','reset'];
(async()=>{
  const cv=Canvas.createCanvas(1080,Math.ceil(names.length/6)*162+50),c=cv.getContext('2d');
  c.fillStyle='#183f37';c.fillRect(0,0,cv.width,cv.height);
  c.fillStyle='#fff3d3';c.font='bold 20px sans-serif';c.fillText('Game icons · large and 28px sizes',22,31);
  const ids=new Set();
  for(const [i,name] of names.entries()){
    const markup=vm.runInContext(`icon('${name}',80)`,context);
    for(const m of markup.matchAll(/\bid="([^"]+)"/g)){
      if(ids.has(m[1]))throw Error('Duplicate paint ID '+m[1]);
      ids.add(m[1]);
    }
    const material=vm.runInContext(`materialIconId('${name}')`,context);
    const image=material
      ? await Canvas.loadImage(fs.readFileSync(path.join(root,'src/material-icons',name+'.webp')))
      : await Canvas.loadImage(Buffer.from(markup.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" ')));
    const x=(i%6)*180,y=50+Math.floor(i/6)*162;
    c.fillStyle='#f0ead5';c.beginPath();c.roundRect(x+8,y+8,164,146,12);c.fill();
    c.drawImage(image,x+28,y+18,80,80);c.drawImage(image,x+120,y+68,28,28);
    c.fillStyle='#35544a';c.font='bold 17px sans-serif';c.fillText(name,x+20,y+126);
  }
  const output=path.join(root,'tests/ui-icons-contact.png');
  fs.writeFileSync(output,cv.toBuffer('image/png'));
  console.log(JSON.stringify({icons:names.length,paintServerIDs:ids.size,output}));
})();
