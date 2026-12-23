// Keep village placement, practice, recorded orders and the Worker on one coastline.
export const homeGridSize=64;
export function southwestBeachWeight(x,y){
 const along=(x+y-72)/18,across=(y-x-37)/15;
 return Math.max(0,1-along*along-across*across);
}
export function landingBeachWeight(x,y){
 const along=(x-34)/13,across=(y-x-26)/24;
 return Math.max(0,1-along*along-across*across)*Math.max(0,Math.min(1,(y-50)/9));
}
function originalIslandLand(x,y){
 if(x<0||y<0||x>=homeGridSize||y>=homeGridSize)return 0;
 const u=(x-31.5)/29,v=(y-31.5)/28;
 const r=Math.sqrt(u*u+v*v)+.025*Math.sin(x*.57)+.018*Math.cos(y*.67)+.013*Math.sin((x+y)*.41);
 // Widen the sand seaward so all previously buildable ground stays usable.
 if(r<.89)return 2;
 return r<1+.19*southwestBeachWeight(x,y)+.085*landingBeachWeight(x,y)?1:0;
}

// Widen only the water side of the island. No grass or buildable tile moves.
// The straight section leaves sand beyond both ends of the deployment box.
export const islandLandingArea={left:14,right:44,top:57,bottom:62.75};
export function land(x,y){
 const cell=originalIslandLand(x,y);
 if(cell||x<0||x>=homeGridSize||y<0||y>=homeGridSize)return cell;
 const distance=Math.max(0,islandLandingArea.left-1-x,x-islandLandingArea.right);
 return y>=55&&y<63-2*distance?1:0;
}

// One byte per cell locally. Record the exact mask as a string so playback
// doesn't need to re-evaluate terrain noise or access either player's village.
export function homePracticeTerrain(rectangular=true){
 const n=homeGridSize,scale=12/n,shore=[];
 let ground='';
 for(let x=0;x<n;x++){
   let last=-1;
   for(let y=0;y<n;y++){
     const cell=rectangular?land(x,y):originalIslandLand(x,y);
     ground+=cell;
     if(cell)last=y;
   }
   shore.push((last+1)*scale);
 }
 // Older recordings used a front clipped to each column of the original coast.
 const {left,right,top,bottom}=islandLandingArea;
 const front=rectangular?{left:left*scale,right:right*scale,top:top*scale,bottom:bottom*scale,rectangular:true}:
   {left:24*scale,right:44*scale,top:55*scale,bottom:62*scale};
 return {version:2,n,scale,ground,shore,front};
}
