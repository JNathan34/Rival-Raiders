const {test}=require('node:test');
const {createCanvas}=require('@napi-rs/canvas');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');

test('Shock field keeps a clean narrow border at the real radius with no outside glow',()=>{
  const fx=runInNewContext(readFileSync('src/gunboat-effects.js','utf8')+'\nGunboatEffects;');
  const ctx=createCanvas(320,220).getContext('2d');
  const radius=2.5,rx=radius*Math.SQRT2*32,ry=rx/2,cx=160,cy=110;
  for(const motion of [false,true]){
    ctx.clearRect(0,0,320,220);
    fx.zone(ctx,{type:'shock',radius,starts:0,expires:100},cx,cy,30,motion);
    const alpha=(x,y)=>ctx.getImageData(Math.round(x),Math.round(y),1,1).data[3];
    for(const [x,y,ox,oy] of [[cx+rx,cy,5,0],[cx-rx,cy,-5,0],[cx,cy+ry,0,5],[cx,cy-ry,0,-5]]){
      assert(alpha(x,y)>150,'border must be visible at the actual edge');
      assert.equal(alpha(x+ox,y+oy),0,'no outer electrical halo suggests false coverage');
    }
    assert(alpha(cx+rx*.72,cy+ry*.34)<100,'field should not hide the terrain');
  }
});
