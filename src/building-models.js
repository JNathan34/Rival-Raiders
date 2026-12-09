/* Frontier Islands — individually authored architectural meshes.
   Units: one tile. Buildings have actual layered faces, never screen cut-outs.
   Lighting is deliberately baked into the palette for the fixed isometric sun. */
function buildingMesh(type, lv = 1, options = {}) {
  const F = [], PI = Math.PI;
  lv = Math.max(1, Math.min(5, lv | 0));
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  const tint = (hex, m = 1) => {
    const v = parseInt(hex.slice(1), 16);
    return '#' + [v >> 16, v >> 8 & 255, v & 255].map(n => Math.round(clamp(n*m,0,255)).toString(16).padStart(2,'0')).join('');
  };
  const rnd = (a,b=0) => { const n = Math.sin(a*127.1+b*311.7+13.91)*43758.5453;return n-Math.floor(n); };
  function face(p,color,bias=0) { if(p.length<3)return; F.push({p,color,bias,d:p.reduce((s,v)=>s+v[0]+v[1]+v[2]*.8,0)/p.length+bias}); }
  const add=(a,b)=>a.map((n,i)=>n+b[i]);
  const mul=(a,s)=>a.map(n=>n*s);
  const sub=(a,b)=>a.map((n,i)=>n-b[i]);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>mul(a,1/(Math.hypot(...a)||1));
  function box(x,y,z,w,d,h,col,top=col) {
    if(w<=0||d<=0||h<=0)return;
    face([[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]],tint(top,1.10));
    face([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]],tint(col,.72));
    face([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]],tint(col,.94));
  }
  function bevel(x,y,z,w,d,h,col,e=.022) {
    e=Math.min(e,w*.19,d*.19,h*.37);
    box(x,y,z,w,d,h-e,col);
    face([[x,y,z+h-e],[x+w,y,z+h-e],[x+w-e,y+e,z+h],[x+e,y+e,z+h]],tint(col,.97));
    face([[x+w,y,z+h-e],[x+w,y+d,z+h-e],[x+w-e,y+d-e,z+h],[x+w-e,y+e,z+h]],tint(col,.91));
    face([[x,y+d,z+h-e],[x+w,y+d,z+h-e],[x+w-e,y+d-e,z+h],[x+e,y+d-e,z+h]],tint(col,1.12));
    face([[x,y,z+h-e],[x,y+d,z+h-e],[x+e,y+d-e,z+h],[x+e,y+e,z+h]],tint(col,1.04));
    face([[x+e,y+e,z+h],[x+w-e,y+e,z+h],[x+w-e,y+d-e,z+h],[x+e,y+d-e,z+h]],tint(col,1.16));
  }
  function tube(a,b,r1,r2,col,n=12,cap=true) {
    const axis=norm(sub(b,a)),u=norm(cross(axis,Math.abs(axis[2])<.9?[0,0,1]:[0,1,0])),v=cross(axis,u),A=[],B=[];
    for(let i=0;i<n;i++){const q=2*PI*i/n,r=add(mul(u,Math.cos(q)),mul(v,Math.sin(q)));A.push(add(a,mul(r,r1)));B.push(add(b,mul(r,r2)));}
    for(let i=0;i<n;i++) {const j=(i+1)%n,q=2*PI*(i+.5)/n,nn=add(mul(u,Math.cos(q)),mul(v,Math.sin(q)));const light=.76+.19*nn[2]-.12*nn[0]+.09*nn[1];face([A[i],A[j],B[j],B[i]],tint(col,light));}
    if(cap){face(A,tint(col,.83));face(B,tint(col,1.10));}
  }
  const cyl=(x,y,z,r,h,col,n=12,r2=r)=>tube([x,y,z],[x,y,z+h],r,r2,col,n);
  const beam=(a,b,r,col)=>tube(a,b,r,r,col,4);
  function ellipsoid(x,y,z,rx,ry,rz,col,seg=10,rings=5,rough=0) {
    const p=(i,j)=>{const a=2*PI*i/seg,b=-PI/2+PI*j/rings,k=1+rough*(rnd(i,j)-.5);return [x+rx*Math.cos(b)*Math.cos(a)*k,y+ry*Math.cos(b)*Math.sin(a)*k,z+rz*Math.sin(b)*k];};
    for(let j=0;j<rings;j++)for(let i=0;i<seg;i++){const a=2*PI*(i+.5)/seg,b=-PI/2+PI*(j+.5)/rings,l=.83+.20*Math.sin(b)-.14*Math.cos(a)*Math.cos(b)+.10*Math.sin(a)*Math.cos(b);face([p(i,j),p(i+1,j),p(i+1,j+1),p(i,j+1)],tint(col,l));}
  }
  function stone(x,y,z,w,d,h,col='#acb1a3',unit=.25) {
    box(x,y,z,w,d,h,tint(col,.65));
    const rows=Math.ceil(h/.17),rh=h/rows;
    for(let j=0;j<rows;j++) {
      for(let i=-1;i<Math.ceil(w/unit)+1;i++) {const a=Math.max(0,i*unit+(j%2)*unit*.5),b=Math.min(w,(i+1)*unit+(j%2)*unit*.5);if(b-a>.015)bevel(x+a+.006,y+d-.024,z+j*rh+.007,b-a-.012,.041,rh-.013,tint(col,.93+rnd(i,j)*.14),.012);}
      for(let i=-1;i<Math.ceil(d/unit)+1;i++) {const a=Math.max(0,i*unit+(j%2)*unit*.5),b=Math.min(d,(i+1)*unit+(j%2)*unit*.5);if(b-a>.015)bevel(x+w-.024,y+a+.006,z+j*rh+.007,.041,b-a-.012,rh-.013,tint(col,.83+rnd(j,i)*.12),.012);}
    }
    // A separate coping course catches the sun, including chipped corners.
    box(x+.008,y+.008,z+h-.012,w-.016,d-.016,.016,tint(col,1.03));
  }
  function plank(x,y,z,w,d,h,col='#9e663c',along='y') {
    bevel(x,y,z,w,d,h,col,.012);
    const n=along==='y'?Math.floor(w/.17):Math.floor(d/.17);
    for(let i=1;i<=n;i++) {
      if(along==='y')box(x+i*w/(n+1),y+.005,z+h+.001,.009,d-.01,.002,tint(col,.62));
      else box(x+.005,y+i*d/(n+1),z+h+.001,w-.01,.009,.002,tint(col,.62));
    }
  }
  function nail(x,y,z,r=.012,col='#d4c7a5') {ellipsoid(x,y,z,r,r*.6,r,col,6,3);}
  function facade(side,x,y) {
    const P=(u,z,t=0)=>side==='x'?[x+t,y+u,z]:[x+u,y+t,z];
    return {
      quad:(u,z,w,h,col,t=0)=>face([P(u,z,t),P(u+w,z,t),P(u+w,z+h,t),P(u,z+h,t)],col,.001),
      slab:(u,z,w,h,depth,col,t=0)=>{if(side==='x')box(x+t,y+u,z,depth,w,h,col);else box(x+u,y+t,z,w,depth,h,col);},
      beam:(u,z,uu,zz,r,col,t=.02)=>beam(P(u,z,t),P(uu,zz,t),r,col),
      p:P
    };
  }
  function windowAt(side,x,y,z,w=.3,h=.4,shutters=false,flowerbox=false) {
    const s=facade(side,x,y),dark='#3c3027',trim='#a77b4c';
    s.slab(-.043,z-.045,w+.086,h+.09,.032,dark);
    s.quad(0,z,w,h,'#d49a48',.035);
    s.quad(.013,z+h*.12,w*.42,h*.82,'#ffdb85',.037);
    s.quad(w*.54,z+.015,w*.40,h*.89,'#efb85f',.038);
    s.quad(.026,z+h*.6,w*.31,h*.26,'#fff0b0',.039);
    for(const u of [-.031,w-.005])s.slab(u,z-.024,.037,h+.054,.054,trim);
    for(const zz of [z-.03,z+h-.005])s.slab(-.032,zz,w+.069,.04,.054,trim);
    s.slab(w*.48,z,.028,h,.055,'#80562f');s.slab(0,z+h*.47,w,.025,.057,'#80562f');
    s.slab(-.065,z-.072,w+.13,.043,.10,'#ba9768');
    if(shutters)for(const u of [-w*.31-.06,w+.062]){
      s.slab(u,z-.015,w*.27,h+.03,.048,'#457987');
      for(let i=1;i<4;i++)s.quad(u+.006,z+i*h/4,w*.25,.013,'#2c5358',.052);
      s.slab(u+.01,z+.035,w*.25,.027,.060,'#89a6a0');s.slab(u+.01,z+h-.06,w*.25,.027,.060,'#89a6a0');
    }
    if(flowerbox){const a=s.p(-.06,z-.18,.03);planter(a[0],a[1],a[2],side==='x'?.18:w+.12,side==='x'?w+.12:.18);}
  }
  function door(side,x,y,z,w=.4,h=.65,arch=false) {
    const s=facade(side,x,y);s.slab(-.045,z-.02,w+.09,h+.06,.027,'#382c22');s.slab(0,z,w,h,.042,'#89502d');
    for(let i=1;i<5;i++)s.quad(w*i/5,z+.02,.008,h-.03,'#5e3825',.045);
    for(const zz of [z+h*.17,z+h*.75]){s.slab(.023,zz,w-.046,.037,.056,'#655448');for(const xx of [.052,w-.06]){const p=s.p(xx,zz+.019,.061);nail(...p,.012,'#c6ae78');}}
    s.slab(-.037,z,.035,h,.075,'#c29259');s.slab(w+.003,z,.036,h,.075,'#c29259');s.slab(-.048,z+h-.005,w+.096,.056,.08,'#b3834b');
    const hpos=s.p(w*.77,z+h*.48,.068);ellipsoid(...hpos,.027,.019,.035,'#d4ad57',8,4);s.quad(w*.76,z+h*.43,.012,.07,'#342b24',.095);
    if(arch){for(let i=0;i<7;i++){const a=PI*i/6,b=PI*(i+1)/6;face([s.p(w/2+Math.cos(a)*(w/2+.05),z+h+Math.sin(a)*.12,.02),s.p(w/2+Math.cos(b)*(w/2+.05),z+h+Math.sin(b)*.12,.02),s.p(w/2+Math.cos(b)*(w/2+.09),z+h+Math.sin(b)*.17,.03),s.p(w/2+Math.cos(a)*(w/2+.09),z+h+Math.sin(a)*.17,.03)],'#b4aa8c');}}
  }
  function flower(x,y,z,col='#e8a1af',s=1) {
    beam([x,y,z],[x+.014*s,y,z+.13*s],.009*s,'#437840');
    for(let k=0;k<5;k++){let a=k*PI*2/5,dx=Math.cos(a),dy=Math.sin(a);face([[x+dx*.009*s,y+dy*.009*s,z+.132*s],[x+dx*.029*s-dy*.018*s,y+dy*.029*s+dx*.018*s,z+.143*s],[x+dx*.051*s,y+dy*.051*s,z+.135*s],[x+dx*.029*s+dy*.018*s,y+dy*.029*s-dx*.018*s,z+.129*s]],col);}
    face(Array.from({length:6},(_,i)=>[x+Math.cos(i*PI/3)*.016*s,y+Math.sin(i*PI/3)*.016*s,z+.145*s]),'#ffe0a0');
  }
  function shrub(x,y,z,r=.16,flowers=false) {
    for(let i=0;i<5;i++){const a=i*2.4;ellipsoid(x+Math.cos(a)*r*.45,y+Math.sin(a)*r*.45,z+r*.5+(i%2)*r*.2,r*.63,r*.6,r*.55,i%2?'#568745':'#6e9a4c',7,3,.12);}
    if(flowers)for(let i=0;i<5;i++){const a=i*2.3;flower(x+Math.cos(a)*r*.45,y+Math.sin(a)*r*.5,z+r*.8,['#f4cfd1','#f2af76','#f2e5ac'][i%3],.6);}
  }
  function planter(x,y,z,w=.45,d=.19) {
    box(x,y,z,w,d,.12,'#714c30');plank(x-.015,y+d-.04,z+.03,w+.03,.045,.11,'#b37e49','x');
    for(const xx of [x+.015,x+w-.045])box(xx,y-.015,z,.034,d+.03,.15,'#d0a667');
    for(let i=0;i<Math.max(2,Math.floor(w/.14));i++){const xx=x+.07+i*(w-.12)/Math.max(1,Math.floor(w/.14)-1);shrub(xx,y+d*.48,z+.13,.08);flower(xx,y+d*.55,z+.2,['#efc7c6','#ef9b9a','#f9db91'][i%3],.6);}
  }
  function lantern(x,y,z,s=1) {
    box(x-.065*s,y-.062*s,z,.13*s,.124*s,.022*s,'#403e33');
    box(x-.045*s,y-.043*s,z+.022*s,.09*s,.086*s,.14*s,'#ffc16a','#ffe9a2');
    for(const [dx,dy] of [[-.058,-.055],[.046,-.055],[-.058,.043],[.046,.043]])box(x+dx*s,y+dy*s,z+.01*s,.015*s,.015*s,.17*s,'#5c5943');
    tube([x,y,z+.168*s],[x,y,z+.225*s],.095*s,.022*s,'#5b5847',4);cyl(x,y,z+.226*s,.017*s,.035*s,'#bc9b58',8);
  }
  function flag(x,y,z,col='#317f70',s=1) {
    cyl(x,y,z,.024*s,.83*s,'#ad7843',8,.018*s);ellipsoid(x,y,z+.86*s,.042*s,.042*s,.046*s,'#d8b45d',8,4);
    const pts=[[x+.022*s,y,z+.78*s],[x+.19*s,y-.035*s,z+.80*s],[x+.39*s,y+.025*s,z+.74*s],[x+.38*s,y+.024*s,z+.40*s],[x+.20*s,y-.025*s,z+.34*s],[x+.022*s,y,z+.40*s]];
    face([pts[0],pts[1],pts[4],pts[5]],tint(col,1.05));face([pts[1],pts[2],pts[3],pts[4]],tint(col,.85));
    // Gold leaf crest on the standard.
    face([[x+.17*s,y+.008*s,z+.61*s],[x+.23*s,y+.009*s,z+.68*s],[x+.28*s,y+.01*s,z+.60*s],[x+.23*s,y+.01*s,z+.48*s]],'#e8c473',.02);
  }
  function roofTile(P, u0,u1,v0,v1,col) {
    const low=[P(u0,v0),P(u1,v0),P(u1,v1),P(u0,v1)];
    const high=low.map(p=>[p[0],p[1],p[2]+.026]);
    face(high,col);
    face([low[2],low[3],high[3],high[2]],tint(col,.62));
    face([low[1],low[2],high[2],high[1]],tint(col,.79));
    // Thin sunlit bevel, rather than a flat checkerboard on the roof.
    const aa=P(u0,v1-.018),bb=P(u1,v1-.018);aa[2]+=.027;bb[2]+=.027;
    face([aa,bb,high[2],high[3]],tint(col,1.13),.001);
    const seed=rnd(u0*39,v0*53);
    if(seed>.35){const u=u0+(u1-u0)*(.21+seed*.50),du=(u1-u0)*.014;const a=P(u,v0+(v1-v0)*.24),b=P(u+du,v0+(v1-v0)*.24),cc=P(u+du,v1-.024),dd=P(u,v1-.024);for(const p of [a,b,cc,dd])p[2]+=.027;face([a,b,cc,dd],tint(col,.88),.002);}
    if(seed>.72){const a=P(u1-(u1-u0)*.07,v1),b=P(u1,v1-(v1-v0)*.14),cc=P(u1,v1);for(const p of [a,b,cc])p[2]+=.028;face([a,b,cc],tint(col,1.22),.003);}
  }
  function roof(x,y,z,w,d,h,col,hip=false) {
    const e=.09;x-=e;y-=e;w+=e*2;d+=e*2;
    const ridgeX=x+w*.5;
    const panels = hip ? [
      [[x,y,z],[x+w,y,z],[x+w*.65,y+d*.40,z+h],[x+w*.35,y+d*.40,z+h]],
      [[x+w,y,z],[x+w,y+d,z],[x+w*.65,y+d*.60,z+h],[x+w*.65,y+d*.40,z+h]],
      [[x+w,y+d,z],[x,y+d,z],[x+w*.35,y+d*.60,z+h],[x+w*.65,y+d*.60,z+h]],
      [[x,y+d,z],[x,y,z],[x+w*.35,y+d*.40,z+h],[x+w*.35,y+d*.60,z+h]]
    ] : [
      [[x,y,z],[x,y+d,z],[ridgeX,y+d,z+h],[ridgeX,y,z+h]],
      [[x+w,y+d,z],[x+w,y,z],[ridgeX,y,z+h],[ridgeX,y+d,z+h]]
    ];
    if(!hip) {
      face([[x,y+d,z],[x+w,y+d,z],[ridgeX,y+d,z+h]],'#bc9569');
      for(let i=0;i<5;i++){const zz=z+(i+.1)*h/5,half=w*.5*(1-(zz-z)/h);face([[ridgeX-half,y+d+.004,zz],[ridgeX+half,y+d+.004,zz],[ridgeX+half,y+d+.004,zz+.012],[ridgeX-half,y+d+.004,zz+.012]],'#956d47');}
      beam([x,y+d+.016,z],[ridgeX,y+d+.016,z+h],.035,'#5f442e');beam([ridgeX,y+d+.016,z+h],[x+w,y+d+.016,z],.035,'#5f442e');beam([ridgeX,y+d+.02,z],[ridgeX,y+d+.02,z+h-.035],.026,'#785536');
    }
    panels.forEach((q,j)=>{
      face(q,tint(col,.55));
      const P=(u,v)=>q[0].map((_,k)=>(q[0][k]*(1-u)+q[1][k]*u)*(1-v)+(q[3][k]*(1-u)+q[2][k]*u)*v);
      const span=Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1]);const cols=Math.max(3,Math.ceil(span/.21)),rows=Math.max(4,Math.ceil(h/.15));
      for(let row=0;row<rows;row++)for(let i=-1;i<cols;i++) {
        const shift=(row%2)*.5,u0=Math.max(0,(i+shift)/cols+.004),u1=Math.min(1,(i+1+shift)/cols-.004);
        if(u1-u0<.01)continue;
        const v0=row/rows+.006,v1=Math.min(1,(row+1)/rows+.036), l=(j===1?.85:1.02)+rnd(i+row*7,j)*.15;
        roofTile(P,u0,u1,v0,v1,tint(col,l));
      }
    });
    // Eave fascia and a separate drip edge keep the roof silhouette crisp.
    box(x,y,z-.045,w,d,.045,'#4d3a2e');box(x,y+d-.032,z-.065,w,.045,.07,'#ad8350');box(x+w-.032,y,z-.065,.045,d,.07,'#8b643d');
    if(hip){
      bevel(x+w*.35,y+d*.40,z+h,.30*w,.20*d,.056,tint(col,1.12),.015);
      for(const [corner,end] of [[[x,y,z],[x+w*.35,y+d*.40,z+h]],[[x+w,y,z],[x+w*.65,y+d*.40,z+h]],[[x+w,y+d,z],[x+w*.65,y+d*.60,z+h]],[[x,y+d,z],[x+w*.35,y+d*.60,z+h]]])beam(corner.map((n,k)=>k===2?n+.035:n),end.map((n,k)=>k===2?n+.035:n),.026,tint(col,1.12));
    } else {
      const n=Math.ceil(d/.19);for(let i=0;i<n;i++)tube([ridgeX,y+i*d/n,z+h+.025],[ridgeX,y+(i+1)*d/n-.008,z+h+.025],.048,.049,tint(col,1.12),8);
    }
  }
  function house(x,y,w,d,h,rc,wall='#d5b88d',opts={}) {
    const z=opts.z||.19;
    stone(x-.03,y-.03,0,w+.06,d+.06,z,'#a9aa99');box(x,y,z,w,d,h,wall);
    const front=facade('y',x,y+d),side=facade('x',x+w,y);
    for(const s of [front,side]) {
      const wide=s===front?w:d;
      for(let i=1;i<Math.ceil(h/.18);i++)s.quad(.045,z+i*.18,wide-.09,.009,tint(wall,.81),.002);
      s.slab(0,z,wide,.07,.048,'#875631');s.slab(0,z+h-.075,wide,.07,.052,'#936b43');
      for(const u of [.035,wide-.10]){s.slab(u,z,.066,h,.055,'#8e6038');s.quad(u+.006,z+.045,.011,h-.09,'#bb925b',.057);s.quad(u+.043,z+.08,.004,h*.36,'#664c32',.058);s.quad(u+.031,z+h*.64,.003,h*.25,'#6b4d30',.058);face(Array.from({length:9},(_,i)=>s.p(u+.036+Math.cos(i*PI*2/9)*.009,z+h*.43+Math.sin(i*PI*2/9)*.023,.059)),'#725335',.002);}
      if(wide>1.4)s.slab(wide*.50-.027,z,.055,h,.05,'#92623a');
      for(const u of [.035,wide-.10])for(const zz of [z+.09,z+h-.105]) {const pp=s.p(u+.032,zz,.06);nail(...pp,.012,'#d8bc81');}
    }
    if(opts.door!==false)door('y',x+w*.43,y+d+.01,z+.02,w*.24,h*.76);
    if(opts.windows!==false){windowAt('y',x+w*.12,y+d+.014,z+h*.33,w*.20,h*.38,!!opts.shutters,!!opts.flowers);if(w>1.45)windowAt('y',x+w*.75,y+d+.014,z+h*.36,w*.14,h*.34);windowAt('x',x+w+.014,y+d*.30,z+h*.36,d*.25,h*.38,!!opts.shutters);}
    roof(x,y,z+h,w,d,opts.roofH||w*.46,rc,!!opts.hip);
    return {x,y,w,d,h,z,top:z+h};
  }
  function barrel(x,y,z=.0,r=.14,h=.31) {
    const a=[z,z+h*.2,z+h*.78,z+h],rs=[r*.88,r,r,r*.88];
    for(let k=0;k<3;k++)tube([x,y,a[k]],[x,y,a[k+1]],rs[k],rs[k+1],'#b08049',12);
    for(const zz of [z+h*.18,z+h*.77])cyl(x,y,zz,r*1.025,.032,'#5a645a',12);
    cyl(x,y,z+h+.003,r*.85,.014,'#c2965e',12);
    for(let i=0;i<6;i++){const ang=(i+.5)*2*PI/12,xx=x+Math.cos(ang)*r,yy=y+Math.sin(ang)*r;beam([xx,yy,z+.04],[xx,yy,z+h-.04],.005,'#775331');}
    box(x-.01,y-r*.7,z+h+.019,.012,r*1.4,.003,'#82603e');
  }
  function crate(x,y,z=0,s=.27) {
    box(x,y,z,s,s,s,'#9e6c3b');plank(x,y,z+s-.025,s,s,.025,'#be9257');
    for(const side of ['x','y']){const a=side==='x'?facade('x',x+s,y):facade('y',x,y+s);for(const u of [.015,s-.06])a.slab(u,z+.01,.04,s-.02,.025,'#c39a61');a.slab(.01,z+.01,s-.02,.04,.027,'#c39a61');a.slab(.01,z+s-.05,s-.02,.04,.027,'#c39a61');a.beam(.038,z+.05,s-.038,z+s-.05,.018,'#c19a63',.035);}
  }
  function sack(x,y,z=0,s=.15,col='#d7bd86') {
    ellipsoid(x,y,z+s*.85,s*.83,s*.70,s*.88,col,10,6,.1);cyl(x,y,z+s*1.48,s*.34,s*.23,tint(col,.86),9,s*.27);cyl(x,y,z+s*1.60,s*.32,s*.05,'#846543',9);}
  function log(x,y,z,r=.105,len=.53) {
    tube([x,y,z+r],[x,y+len,z+r],r,r,'#8b5f36',12);
    const yy=y+len+.004;for(let i=0;i<4;i++){const rr=r*(1-i*.22);face(Array.from({length:16},(_,j)=>[x+Math.cos(j*PI/8)*rr,yy+i*.001,z+r+Math.sin(j*PI/8)*rr]),i%2?'#a57844':'#d6b77d',.002);}
    for(let i=0;i<4;i++){const a=i*PI/2+.5;beam([x+Math.cos(a)*r,y,z+r+Math.sin(a)*r],[x+Math.cos(a)*r,y+len-.015,z+r+Math.sin(a)*r],.007,'#b0824e');}
  }
  function stairs(x,y,w,count=.3) { for(let i=0;i<3;i++)bevel(x,y+i*.115,.006,w,.135,.25-i*.075,'#b9b8a5',.014); }
  function chimney(x,y,z,w=.27,h=.7) {stone(x,y,z,w,w,h,'#8e8f84',.15);bevel(x-.038,y-.038,z+h-.025,w+.076,w+.076,.074,'#b8ae95',.012);box(x+.035,y+.035,z+h+.051,w-.07,w-.07,.003,'#403f3c');}
  function post(x,y,z=0,h=.52) {bevel(x-.047,y-.047,z,.094,.094,h,'#ab7845',.022);bevel(x-.065,y-.065,z+h-.02,.13,.13,.08,'#d1a465',.022);box(x-.05,y+.048,z+.08,.10,.017,.033,'#75634b');}
  function fence(a,b,h=.42) {const d=Math.hypot(a[0]-b[0],a[1]-b[1]),n=Math.max(1,Math.round(d/.38));for(let i=0;i<=n;i++)post(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,0,h);for(const z of [.15,.31])beam([a[0],a[1],z],[b[0],b[1],z],.034,'#986639');}
  function wheel(x,y,z,r=.37,axis='x') {
    const P=(u,v,t=0)=>axis==='x'?[x+t,y+u,z+v]:[x+u,y+t,z+v];
    for(let side=0;side<2;side++)for(let i=0;i<16;i++){const a=i*2*PI/16,b=(i+1)*2*PI/16;beam(P(Math.cos(a)*r,Math.sin(a)*r,side*.13),P(Math.cos(b)*r,Math.sin(b)*r,side*.13),.035,'#b17d43');}
    for(let i=0;i<8;i++){let a=i*PI/4;beam(P(0,0,.15),P(Math.cos(a)*r*.91,Math.sin(a)*r*.91,.15),.025,'#c99b59');}
    for(let i=0;i<12;i++){const a=i*PI/6,rr=r*.95;const p=P(Math.cos(a)*rr,Math.sin(a)*rr);tube(p,P(Math.cos(a)*rr,Math.sin(a)*rr,.16),.067,.067,'#946239',4);}
    tube(P(0,0,-.03),P(0,0,.19),.085,.085,'#725238',12);tube(P(0,0,.19),P(0,0,.22),.043,.043,'#d2a35c',10);
  }
  function rock(x,y,z,r=.23,col='#a2aaa1') {ellipsoid(x,y,z+r*.55,r,r*.83,r*.63,col,7,4,.28);}
  function pavers(x,y,w,d) {box(x,y,0,w,d,.05,'#6b786d');for(let i=0;i<Math.ceil(w/.22);i++)for(let j=0;j<Math.ceil(d/.22);j++){const ww=Math.min(.21,w-i*.22),dd=Math.min(.21,d-j*.22);if(ww>0&&dd>0)bevel(x+i*.22,y+j*.22,.04,ww,dd,.046,tint('#a8ae9d',.94+rnd(i,j)*.12),.016);}}
  function blade(a,b,width,col) {const v=norm(sub(b,a)),u=norm(cross(v,[0,1,0]));face([add(a,mul(u,width*.25)),add(a,mul(u,-width*.25)),add(b,mul(u,-width*.5)),add(b,mul(u,width*.5))],col);}
  function shield(x,y,z,s=.2,col='#2f7380') {
    face([[x-s*.48,y,z+s],[x+s*.48,y,z+s],[x+s*.44,y,z+s*.30],[x,y,z],[x-s*.44,y,z+s*.30]],'#c8ae6d');face([[x-s*.35,y+.006,z+s*.87],[x+s*.35,y+.006,z+s*.87],[x+s*.31,y+.006,z+s*.35],[x,y+.006,z+s*.14],[x-s*.31,y+.006,z+s*.35]],col,.002);face([[x-.018,y+.012,z+s*.29],[x+.018,y+.012,z+s*.29],[x+.018,y+.012,z+s*.75],[x-.018,y+.012,z+s*.75]],'#e4d296',.003);
  }

  // V11 construction kit. All six faces are emitted for pieces that may turn or
  // join in either grid direction; the original fixed-view architecture stays intact.
  function solidBox(x,y,z,w,d,h,col,top=col) {
    box(x,y,z,w,d,h,col,top);
    face([[x,y,z],[x,y+d,z],[x,y+d,z+h],[x,y,z+h]],tint(col,.83));
    face([[x,y,z],[x+w,y,z],[x+w,y,z+h],[x,y,z+h]],tint(col,.76));
    face([[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]],tint(col,.60));
  }
  function solidPost(x,y,z=0,h=.64,col='#b58a50') {
    solidBox(x-.058,y-.058,z,.116,.116,h,col);
    solidBox(x-.080,y-.080,z+h-.025,.16,.16,.055,'#d6b16d');
    tube([x,y,z+h+.02],[x,y,z+h+.12],.104,.016,'#bf9557',4);
    for(const zz of [z+.10,z+h-.12])solidBox(x-.062,y-.062,zz,.124,.124,.031,'#777a5c');
  }
  function ring(x,y,z,outer,inner,h,col,n=16) {
    for(let i=0;i<n;i++){
      const a=i*2*PI/n,b=(i+1)*2*PI/n;
      const P=(r,t,zz)=>[x+Math.cos(t)*r,y+Math.sin(t)*r,zz];
      const A=P(outer,a,z),B=P(outer,b,z),C=P(inner,b,z),D=P(inner,a,z);
      face([A,B,P(outer,b,z+h),P(outer,a,z+h)],tint(col,.79+.12*Math.sin((a+b)/2)));
      face([C,D,P(inner,a,z+h),P(inner,b,z+h)],tint(col,.65));
      face([P(outer,a,z+h),P(outer,b,z+h),P(inner,b,z+h),P(inner,a,z+h)],tint(col,1.12));
    }
  }
  function coins(x,y,z=.1,count=4,r=.055){
    for(let i=0;i<count;i++)cyl(x,y,z+i*.025,r,.021,i%2?'#dba93d':'#ebc45d',12);
    cyl(x,y,z+count*.025,r*.64,.004,'#f8d98a',12);
  }
  function masonryArm(dx,dy,lv){
    const h=.45+(lv-1)*.025;
    const x=dx<0?0:.5,y=dy<0?0:.5,w=dx?.5:.24,d=dy?.5:.24;
    const xx=dx?x:.38,yy=dy?y:.38;
    solidBox(xx,yy,.08,w,d,h,'#777f75');
    const rows=3,rh=h/rows;
    for(let row=0;row<rows;row++)for(let j=0;j<3;j++){
      const start=j/6+.004,len=.158;
      if(dx){const bx=dx>0?.5+start:.5-start-len;
        solidBox(bx,.376,.09+row*rh,len,.248,rh-.012,tint('#b1b6a4',.91+rnd(row,j)*.11));
      }else{const by=dy>0?.5+start:.5-start-len;
        solidBox(.376,by,.09+row*rh,.248,len,rh-.012,tint('#adb4a3',.9+rnd(j,row)*.13));
      }
    }
    solidBox(xx-.016,yy-.016,h+.08,w+.032,d+.032,.055,'#c7c5b0');
    for(let j=1;j<=2;j++){
      const u=j*.215;
      solidBox(.5+dx*u-.066,.5+dy*u-.066,h+.134,.132,.132,.13,'#c1c1ac');
    }
  }
  function connectingWall(stoneWall=false){
    const raw=Number.isInteger(options.mask)?options.mask:5,mask=raw&15;
    if(stoneWall){
      solidBox(.31,.31,0,.38,.38,.10,'#929b8e');
      for(const [bit,dx,dy] of [[1,1,0],[2,0,1],[4,-1,0],[8,0,-1]])if(mask&bit)masonryArm(dx,dy,lv);
      solidBox(.35,.35,.08,.30,.30,.60+(lv-1)*.025,'#a7af9d');
      for(let j=0;j<4;j++){
        const z=.10+j*.14;
        solidBox(.344,.344,z,.312,.312,.012,'#788575');
      }
      solidBox(.32,.32,.67+(lv-1)*.025,.36,.36,.08,'#d0ccb3');
      for(const [x,y]of [[.32,.32],[.55,.32],[.32,.55],[.55,.55]])solidBox(x,y,.75+(lv-1)*.025,.13,.13,.11,'#c7c5ae');
    }else{
      for(const [bit,dx,dy]of [[1,1,0],[2,0,1],[4,-1,0],[8,0,-1]])if(mask&bit){
        for(const z of [.20,.46])beam([.5,.5,z],[.5+dx*.5,.5+dy*.5,z],.038,'#8e673b');
        for(let i=1;i<=3;i++){
          const x=.5+dx*i*.145,y=.5+dy*i*.145;
          solidBox(x-(dx?.055:.037),y-(dy?.055:.037),.11,dx?.11:.074,dy?.11:.074,.49+(lv-1)*.012,'#ba9055');
          tube([x,y,.60+(lv-1)*.012],[x,y,.665+(lv-1)*.012],.065,.012,'#cfa76b',4);
          for(const zz of [.23,.49]){if(dx)nail(x,y+.042,zz,.012,'#d6c48f');else nail(x+.042,y,zz,.012,'#d6c48f');}
        }
      }
      solidPost(.5,.5,0,.68+(lv-1)*.012);
    }
  }

  switch(type) {
    case 'hq': {
      pavers(.06,.06,2.88,2.88);stone(.16,.16,.08,2.66,2.49,.20,'#a8ae9e');
      house(.28,.27,2.37,2.10,1.02,'#3d8d78','#dec59a',{z:.30,hip:true,roofH:.95,door:false,windows:false});
      // Substantial corner pilasters, a raised entrance and warm glazed windows.
      for(const [x,y] of [[.28,2.29],[2.53,.30],[2.53,2.28]]){stone(x-.03,y-.025,.28,.17,.17,.55,'#bcbbaa',.17);bevel(x-.05,y-.05,.81,.22,.22,.075,'#d3c7a6',.014);}
      door('y',1.18,2.395,.34,.55,.79,true);windowAt('y',.52,2.39,.63,.39,.48,false,true);windowAt('y',1.98,2.39,.65,.34,.44,false,true);
      windowAt('x',2.665,.56,.64,.40,.46,false,true);windowAt('x',2.665,1.52,.64,.42,.46);
      for(let i=0;i<3;i++)bevel(1.05,2.48+i*.14,.018, .88,.16,.29-i*.086,'#c3bda6',.015);
      // Front canopy with small carved corbels.
      roof(1.05,2.24,1.15,.83,.38,.32,'#397e68');beam([1.10,2.51,.84],[1.10,2.51,1.16],.026,'#9d7845');beam([1.82,2.51,.84],[1.82,2.51,1.16],.026,'#9d7845');
      // Central square bell tower. Its masonry intersects the roof intentionally.
      stone(1.07,.73,1.74,.66,.66,.72,'#b6bbac',.22);box(1.05,.71,2.34,.70,.70,.15,'#635a43');
      for(const side of ['y','x']){const s=side==='y'?facade('y',1.11,1.402):facade('x',1.742,.77);s.quad(.09,2.03,.33,.30,'#4c5042',.004);s.slab(.08,1.995,.35,.04,.04,'#ccbd8f');}
      for(const [x,y] of [[1.035,.695],[1.56,.695],[1.035,1.22],[1.56,1.22]])bevel(x,y,2.46,.23,.23,.23,'#d1c7a8',.025);
      flag(1.39,1.065,2.45,'#388475',.91);
      for(const x of [.97,1.98]){bevel(x-.04,2.46,.25,.16,.16,.12,'#b2a487');lantern(x+.04,2.54,.37,1.12);}
      for(const [x,y] of [[.35,2.73],[2.49,2.73],[2.82,1.04]])shrub(x,y,.10,.16,true);
      if(lv>1){shield(1.45,2.663,1.19,.28,'#2a7d70');for(let i=0;i<lv-1;i++)cyl(.6+i*.16,2.45,1.24,.022,.05,'#d2b45e',6);}
      break;
    }
    case 'cottage': {
      pavers(.13,.13,1.73,1.72);house(.25,.22,1.36,1.22,.77,'#b6694f','#e5cda8',{shutters:true,flowers:true,roofH:.74});
      chimney(.33,.40,1.08,.23,.62);stairs(.77,1.46,.45);planter(.15,1.63,.06,.45,.20);shrub(1.72,1.64,.04,.17,true);lantern(1.16,1.49,.62,.75);
      barrel(1.74,.77,.05,.105,.26);roof(.74,.97,1.30,.48,.36,.25,'#b96d51');windowAt('y',.82,1.352,1.27,.22,.23,false);
      if(lv>=3)flag(.22,.29,1.15,'#568d91',.55);
      break;
    }
    case 'barracks': {
      pavers(.06,.06,1.88,1.88);house(.18,.17,1.55,1.27,.78,'#b54d40','#c6aa7f',{roofH:.65,door:false,windows:false});
      door('y',.78,1.452,.23,.50,.66);windowAt('y',.32,1.46,.47,.25,.34);windowAt('x',1.745,.55,.48,.34,.34);
      roof(.58,1.21,.98,.86,.40,.27,'#a84c3d');shield(1.01,1.66,1.13,.30,'#316d89');
      // Crossed swords on the gable, forged pommels and a metal rack.
      beam([.82,1.491,1.12],[1.17,1.491,1.48],.016,'#dfd9c4');beam([1.18,1.493,1.12],[.84,1.493,1.48],.016,'#c9d4cb');
      for(const x of [.76,1.23])bevel(x,1.45,.08,.09,.11,.85,'#ab7a43',.012);
      crate(.16,1.59,.08,.27);crate(.44,1.64,.08,.22);barrel(1.77,1.72,.08,.12,.28);
      flag(1.76,.28,.48,'#a74437',.9);lantern(.68,1.53,.49,.85);stairs(.80,1.49,.45);
      // Practice target, clearly a prop rather than a village character.
      beam([.29,1.83,.08],[.29,1.83,.60],.026,'#8f6943');
      for(let i=0;i<4;i++){const r=.135-i*.032;face(Array.from({length:16},(_,j)=>[.29+Math.cos(j*PI/8)*r,1.85+i*.001,.52+Math.sin(j*PI/8)*r]),i%2?'#b8503d':'#e8d0a1',.01);}
      break;
    }
    case 'lumber': {
      pavers(.08,.10,1.78,1.78);house(.18,.18,1.24,1.16,.70,'#4c86a3','#c7aa7a',{roofH:.64,shutters:false});
      // Heavy water wheel: two hoops, spokes, axle and individual buckets.
      const rotorStart = F.length;
      wheel(1.50,.95,.55,.43,'x');
      beam([1.35,.95,.55],[1.80,.95,.55],.065,'#c19755');
      for (let i = rotorStart; i < F.length; i++) F[i].part = 'rotor';
      for(let j=0;j<3;j++)for(let i=0;i<3-j;i++)log(.25+i*.23+j*.115,1.35,.09+j*.182,.105,.51);
      for(const x of [.18,.93])bevel(x,1.31,.06,.06,.60,.13,'#6c5234',.008);
      crate(1.41,1.58,.07,.25);sack(1.73,1.69,.09,.13);lantern(.99,1.405,.53,.8);
      // Handsaw and a timber work bench against the workshop.
      plank(1.17,1.42,.37,.19,.43,.045,'#bc935a');for(const y of [1.44,1.78])box(1.19,y,.08,.052,.052,.30,'#7b5735');
      blade([1.25,1.47,.43],[1.25,1.76,.43],.07,'#c6cfc8');
      break;
    }
    case 'mine': {
      pavers(.08,.10,1.83,1.79);house(.19,.19,1.30,1.12,.63,'#c39442','#d0b68a',{roofH:.59,door:false,windows:false});
      stone(.30,1.29,.13,1.06,.08,.58,'#b3ab95',.21);door('y',.56,1.395,.20,.48,.48,true);windowAt('x',1.505,.48,.40,.33,.28);
      // Open timber bin full of individual ore and gold nuggets.
      box(.30,1.49,.09,1.15,.40,.08,'#6d5031');plank(.28,1.84,.12,1.20,.055,.24,'#ad8047','x');
      for(const x of [.29,.83,1.43])bevel(x,1.80,.10,.065,.095,.31,'#cca15e',.014);
      for(let j=0;j<3;j++)for(let i=0;i<6;i++){let x=.41+i*.177+((j%2)*.02),y=1.55+j*.11,z=.24+.08*Math.sin((i+1)*.6)+j*.016;ellipsoid(x,y,z,.081,.068,.068,['#e5b84c','#f0c866','#d8a43a'][(i+j)%3],8,4,.2);}
      barrel(1.73,1.55,.08,.12,.28);sack(1.70,1.84,.09,.12);lantern(.44,1.43,.52,.85);
      shield(.86,1.41,1.03,.22,'#ba8d32');rock(1.72,.54,.07,.17,'#8f9890');
      break;
    }
    case 'quarry': {
      pavers(.08,.10,1.82,1.80);
      for(const [x,y,z,r] of [[.55,.68,.10,.39],[1.12,.70,.12,.33],[.59,1.28,.08,.32],[1.23,1.28,.10,.27]])rock(x,y,z,r,'#afb7ae');
      for(let i=0;i<2;i++)for(let j=0;j<2;j++)bevel(1.33+i*.23,.28+j*.28,.08,.22,.26,.22+j*.08,'#bec2b5',.03);
      for(const x of [.22,1.76]){bevel(x,.27,.07,.13,.14,1.26,'#9d7448',.018);box(x-.015,.255,.17,.16,.17,.05,'#5c6559');box(x-.015,.255,1.15,.16,.17,.045,'#5c6559');}
      plank(.16,.24,1.26,1.75,.21,.15,'#bd925a','x');
      beam([.32,.34,.87],[.68,.34,1.28],.046,'#a67d49');beam([1.75,.34,.87],[1.36,.34,1.28],.046,'#a67d49');
      wheel(.97,.42,1.27,.13,'y');beam([.99,.45,1.27],[.99,.45,.67],.012,'#6b5e40');
      bevel(.82,.30,.48,.34,.28,.28,'#c4c4b4',.025);beam([.81,.40,.73],[1.17,.40,.73],.013,'#7c6a43');
      crate(.14,1.64,.08,.24);barrel(1.77,1.69,.08,.13,.30);
      // Pickaxe lying beside the cut blocks.
      beam([1.38,1.62,.11],[1.71,1.34,.18],.019,'#bd9558');beam([1.53,1.37,.17],[1.83,1.48,.17],.031,'#7e8d8a');
      break;
    }
    case 'farm': {
      bevel(.09,.09,0,1.82,1.82,.08,'#896646',.02);
      for(let i=0;i<5;i++)bevel(.18+i*.33,.17,.08,.25,1.62,.038,i%2?'#694b31':'#775237',.012);
      // Wheat has real stems, two leaves and paired grains on its seed head.
      for(let row=0;row<4;row++)for(let j=0;j<6;j++){
        const x=.28+row*.33+(rnd(row,j)-.5)*.04,y=.25+j*.26,z=.11,h=.36+rnd(j,row)*.14;
        beam([x,y,z],[x+.025,y,z+h],.011,'#a4a34c');
        blade([x,y,z+.09],[x-.09,y-.025,z+.24],.042,'#718345');blade([x+.008,y,z+.18],[x+.09,y+.025,z+.31],.035,'#889747');
        for(let k=0;k<4;k++)for(const s of [-1,1])ellipsoid(x+.025+s*.020,y,z+h-.12+k*.031,.022,.018,.033,k%2?'#d8ba63':'#edcf7b',5,2);
        beam([x+.025,y,z+h],[x+.028,y,z+h+.07],.004,'#e7d48c');
      }
      for(let j=0;j<5;j++){const x=1.63,y=.29+j*.30;ellipsoid(x,y,.20,.115,.105,.095,'#cf8844',9,5,.04);cyl(x,y,.28,.016,.05,'#697345',6);for(let k=0;k<3;k++){const a=k*2.1;blade([x,y,.14],[x+Math.cos(a)*.13,y+Math.sin(a)*.13,.17],.075,'#4d7942');}}
      fence([.11,.11],[1.90,.11],.35);fence([1.90,.11],[1.90,1.89],.35);fence([.11,1.90],[.62,1.90],.35);fence([1.37,1.90],[1.90,1.90],.35);
      sack(.28,1.77,.11,.13);beam([1.57,1.80,.10],[1.65,1.69,.55],.017,'#ac8450');
      if(lv>2)shrub(.12,.13,.06,.12,true);
      break;
    }
    case 'windmill': {
      pavers(.17,.17,1.66,1.66);stone(.50,.47,.08,.96,.99,.16,'#a7ad9e');
      const z=.24,h=1.23; tube([.98,.96,z],[.98,.96,z+h],.43,.32,'#dfcba7',12);
      for(let i=0;i<8;i++){const a=(i+.5)*2*PI/8;beam([.98+Math.cos(a)*.435,.96+Math.sin(a)*.435,z],[.98+Math.cos(a)*.324,.96+Math.sin(a)*.324,z+h],.027,'#967047');}
      for(const zz of [.30,.86,1.43])cyl(.98,.96,zz,.43-(zz-.24)*.09,.045,'#a78251',12);
      cyl(.98,.96,1.48,.405,.47,'#8f6c41',16,.025);for(let i=0;i<8;i++){let a=i*PI/4;beam([.98+Math.cos(a)*.41,.96+Math.sin(a)*.41,1.49],[.98,.96,1.96],.012,'#c09a64');}
      door('y',.81,1.385,.25,.33,.49);windowAt('x',1.355,.78,.89,.25,.32);
      // Linen sails and timber lattice: each blade is a separate framed assembly.
      const cx=.98,cy=1.43,cz=1.36,phase=.63;
      const rotorStart = F.length;
      for(let i=0;i<4;i++) {
        const a=phase+i*PI/2,dir=[Math.cos(a),Math.sin(a)],per=[-dir[1],dir[0]];
        const P=(r,t,zoff=0)=>[cx+dir[0]*r+per[0]*t,cy+zoff,cz+dir[1]*r+per[1]*t];
        face([P(.23,-.11),P(.91,-.11),P(.91,.13),P(.23,.13)],'#e9ddba');
        for(const t of [-.13,.14])beam(P(.10,t,.016),P(.94,t,.016),.018,'#9d794b');
        for(let j=0;j<7;j++)beam(P(.25+j*.105,-.13,.020),P(.25+j*.105,.14,.020),.011,'#bda273');
        beam(P(0,0,.028),P(.94,0,.028),.027,'#8b633e');
      }
      tube([cx,cy-.05,cz],[cx,cy+.08,cz],.105,.105,'#bb9356',12);tube([cx,cy+.081,cz],[cx,cy+.10,cz],.048,.048,'#e0c38b',10);
      for (let i = rotorStart; i < F.length; i++) F[i].part = 'rotor';
      planter(.38,1.62,.08,.52,.19);sack(1.49,1.62,.08,.15);barrel(1.69,1.23,.08,.12,.30);lantern(1.27,1.39,.51,.75);
      break;
    }
    case 'forge': {
      pavers(.06,.08,1.88,1.85);house(.15,.15,1.32,1.17,.70,'#596e73','#b0a58a',{roofH:.55,door:false,windows:false});
      stone(.30,1.27,.09,.74,.18,.68,'#969a8d',.19);const f=facade('y',.40,1.458);f.quad(0,.23,.49,.41,'#302c26');f.quad(.045,.25,.40,.30,'#d4772d',.008);f.quad(.085,.25,.31,.20,'#f6b752',.01);f.quad(.14,.25,.21,.12,'#ffe29a',.012);
      for(let i=0;i<4;i++)beam([.43+i*.105,1.49,.27],[.43+i*.105,1.49,.37],.012,'#47463c');
      chimney(.87,.26,.85,.35,1.03);windowAt('x',1.485,.52,.48,.29,.31);
      // Supported timber lean-to above the outdoor forge bench.
      for(const x of [1.48,1.83])bevel(x,1.60,.08,.07,.07,.78,'#8b683e',.014);
      roof(1.42,1.22,.88,.43,.52,.20,'#8d6b42');
      // Silhouette of a real anvil: horn, waist, heel and four-footed base.
      bevel(1.26,1.58,.08,.35,.32,.16,'#795b3e',.018);box(1.38,1.67,.24,.11,.13,.18,'#555d5b');
      face([[1.22,1.65,.42],[1.57,1.65,.42],[1.69,1.71,.44],[1.58,1.78,.47],[1.22,1.78,.47]],'#a6afaa');
      face([[1.22,1.65,.42],[1.22,1.78,.47],[1.22,1.78,.53],[1.22,1.65,.53]],'#687470');box(1.23,1.65,.46,.34,.13,.065,'#85918c');
      barrel(.18,1.77,.08,.12,.28);sack(.45,1.76,.08,.13,'#8c8b76');
      for(let j=0;j<2;j++)for(let i=0;i<3-j;i++)bevel(1.59+i*.11,.76,.10+j*.065,.10,.23,.06,'#a4b3ac',.012);
      beam([1.04,1.70,.12],[1.22,1.65,.15],.014,'#bb935d');box(1.18,1.60,.13,.10,.08,.07,'#637572');lantern(1.10,1.39,.61,.8);
      break;
    }
    case 'tower': {
      stone(.06,.06,.015,.88,.88,.16,'#9fa99d',.22);stone(.17,.17,.17,.66,.66,1.12,'#b4b8a7',.21);
      bevel(.11,.11,1.22,.78,.78,.13,'#c1bba3',.017);plank(.17,.17,1.34,.66,.66,.06,'#9d8054');
      for(const [x,y] of [[.09,.09],[.67,.09],[.09,.67],[.67,.67]])stone(x,y,1.36,.24,.24,.25,'#c7c5b2',.24);
      for(const [x,y,w,d] of [[.31,.09,.36,.18],[.09,.31,.18,.36],[.71,.31,.18,.36],[.31,.71,.36,.18]])box(x,y,1.35,w,d,.10,'#9c9f91');
      door('y',.37,.846,.19,.25,.45,true);
      const f=facade('x',.849,.17);f.quad(.27,.86,.10,.30,'#454b43');f.slab(.24,.84,.16,.033,.02,'#d1cbb5');
      const ff=facade('y',.17,.85);ff.quad(.25,.87,.16,.28,'#454b43');ff.slab(.235,.85,.19,.03,.02,'#d1cbb5');
      shield(.51,.888,.75,.30,'#a94c41');flag(.45,.35,1.50,'#b14e3c',.68);lantern(.22,.79,.50,.63);
      if(lv>=3)for(const p of [[.12,.12],[.72,.12],[.12,.72],[.72,.72]])cyl(...p,1.62,.024,.08,'#cfb866',8);
      break;
    }
    case 'cannon': {
      pavers(.045,.045,.91,.91);stone(.08,.10,.08,.84,.77,.12,'#b2b6a4',.21);
      for(const x of [.23,.67]){plank(x,.21,.20,.10,.54,.12,'#9f7041');beam([x+.05,.28,.26],[x+.05,.65,.47],.052,'#bb8d50');}
      for(const x of [.21,.81])wheel(x,.43,.31,.17,'x');
      tube([.51,.24,.46],[.51,.86,.70],.18,.145,'#536a70',18);tube([.51,.77,.666],[.51,.88,.708],.177,.177,'#a4b5ad',18);
      tube([.51,.876,.709],[.51,.893,.716],.130,.130,'#303c3b',18);
      const A=[.51,.895,.717],D=norm([0,.62,.24]),U=[1,0,0],V=cross(D,U);face(Array.from({length:20},(_,i)=>add(A,add(mul(U,Math.cos(i*PI/10)*.105),mul(V,Math.sin(i*PI/10)*.105)))),'#1f2d2d',.003);
      tube([.51,.29,.48],[.51,.34,.499],.19,.19,'#bba16b',18);ellipsoid(.51,.19,.44,.11,.07,.10,'#687b77',10,5);cyl(.51,.37,.64,.022,.035,'#b6a778',8);
      for(const [x,y,z] of [[.19,.78,.25],[.31,.86,.24],[.23,.86,.35]])ellipsoid(x,y,z,.068,.068,.068,'#4c5c56',10,5);
      break;
    }
    case 'mortar': {
      pavers(.04,.04,.92,.92);stone(.08,.08,.08,.84,.84,.12,'#b1b6a5',.21);
      for(const x of [.18,.65])plank(x,.20,.20,.17,.58,.16,'#a57b45');plank(.18,.26,.30,.64,.15,.09,'#b38b52','x');
      tube([.50,.47,.34],[.50,.56,.75],.23,.27,'#5d7475',20);tube([.50,.544,.68],[.50,.568,.80],.285,.285,'#b3bdb0',20);
      const A=[.50,.569,.804],D=norm([0,.09,.41]),U=[1,0,0],V=cross(D,U);
      face(Array.from({length:24},(_,i)=>add(A,add(mul(U,Math.cos(i*PI/12)*.225),mul(V,Math.sin(i*PI/12)*.225)))),'#2b3a36',.004);
      const B=add(A,mul(D,.003));face(Array.from({length:24},(_,i)=>add(B,add(mul(U,Math.cos(i*PI/12)*.165),mul(V,Math.sin(i*PI/12)*.165)))),'#172a25',.005);
      tube([.50,.48,.37],[.50,.496,.44],.255,.255,'#bba16a',18);for(const [x,y,z] of [[.18,.77,.26],[.30,.85,.25],[.24,.82,.37]])ellipsoid(x,y,z,.065,.065,.065,'#52615a',10,5);
      break;
    }
    case 'statue': {
      stone(.10,.10,0,.80,.80,.13,'#a9afa0',.20);bevel(.19,.19,.13,.62,.62,.12,'#c2c4b2',.025);stone(.28,.28,.25,.44,.44,.27,'#b1b8a6',.22);
      bevel(.24,.24,.49,.52,.52,.075,'#d0ceb8',.018);
      // Winged owl guardian with layered stone feathers, ears, beak and talons.
      ellipsoid(.50,.50,.78,.17,.13,.25,'#bcc6b3',12,7);ellipsoid(.50,.51,1.035,.19,.15,.15,'#c5cdba',12,6);
      tube([.37,.50,1.10],[.34,.49,1.22],.07,.007,'#bbc6b0',7);tube([.63,.50,1.10],[.66,.49,1.22],.07,.007,'#bbc6b0',7);
      for(const xx of [.42,.58]){ellipsoid(xx,.637,1.05,.075,.023,.073,'#e0e0c7',10,5);ellipsoid(xx,.659,1.047,.025,.010,.033,'#657565',8,4);}
      tube([.5,.661,1.015],[.5,.72,.961],.035,.005,'#9fa78f',7);
      for(const s of [-1,1])for(let i=0;i<5;i++){
        const a=[.5+s*.13,.49,.79+i*.035],b=[.5+s*(.36-i*.028),.48,.98+i*.041];beam(a,b,.035-i*.002,'#bac5b1');
        tube([b[0],b[1],b[2]],[b[0]+s*.04,b[1],b[2]+.035],.028,.005,'#d0d6bf',6);
      }
      for(const xx of [.44,.56])for(let i=0;i<3;i++)beam([xx,.52,.58],[xx+(i-1)*.026,.63,.55],.015,'#9caa94');
      for(const [x,y] of [[.14,.81],[.83,.76],[.79,.14]])shrub(x,y,.02,.10,true);
      break;
    }
    case 'warehouse': {
      pavers(.07,.08,1.86,1.84);
      house(.18,.18,1.55,1.28,.82,'#537d8e','#cbb387',{roofH:.67,door:false,windows:false});
      // Broad double barn doors, heavy metal braces, and a raised hay-loft hatch.
      door('y',.57,1.473,.21,.78,.70);box(.945,1.53,.22,.035,.035,.69,'#c89b5e');
      windowAt('x',1.745,.60,.58,.38,.31,true);
      const g=facade('y',.18,1.475);g.quad(.61,1.17,.32,.27,'#594735',.002);g.slab(.60,1.15,.34,.035,.03,'#d1b17c');
      g.beam(.62,1.19,.92,1.40,.016,'#bf965c',.037);g.beam(.92,1.19,.62,1.40,.016,'#bf965c',.037);
      for(const x of [.50,1.38])lantern(x,1.54,.60,.72);
      crate(.14,1.61,.08,.27);crate(.42,1.64,.08,.23);crate(.21,1.65,.35,.21);
      barrel(1.75,1.65,.08,.13,.30);barrel(1.74,1.30,.08,.11,.28);sack(1.44,1.78,.08,.15);
      stairs(.70,1.49,.54);
      for(let i=0;i<3;i++)log(.27+i*.14,.13,.11,.062,.38);
      // A small blue roof vent adds a distinct silhouette to the storage barn.
      box(.80,.63,1.60,.32,.31,.24,'#c1a476');
      for(let i=0;i<3;i++)face([[.83,.946,1.64+i*.05],[1.09,.946,1.64+i*.05],[1.09,.946,1.663+i*.05],[.83,.946,1.663+i*.05]],'#5c5b46');
      roof(.77,.60,1.84,.38,.37,.19,'#426a79');
      break;
    }
    case 'goldstorage': {
      pavers(.08,.08,1.84,1.84);stone(.22,.22,.08,1.55,1.54,.20,'#a3ae9c');
      cyl(1,.95,.27,.64,.78,'#9fa990',12);
      for(let i=0;i<12;i++){
        const a=(i+.5)*PI/6,x=1+Math.cos(a)*.65,y=.95+Math.sin(a)*.65;
        beam([x,y,.28],[x,y,1.07],.024,'#8f7c4d');
      }
      for(const z of [.32,.64,1.02])ring(1,.95,z,.672,.635,.042,'#bc9855',12);
      // Copper-gold dome is assembled from curved gores with raised ribs.
      const dome=(a,t)=>[1+Math.cos(a)*.69*Math.cos(t),.95+Math.sin(a)*.69*Math.cos(t),1.09+.51*Math.sin(t)];
      for(let i=0;i<16;i++)for(let j=0;j<5;j++){
        const a=i*PI/8,b=(i+1)*PI/8,t=j*PI/10,u=(j+1)*PI/10;
        face([dome(a,t),dome(b,t),dome(b,u),dome(a,u)],tint('#b78e43',.84+.18*Math.sin((a+b)/2)+.15*j/5));
      }
      for(let i=0;i<8;i++)for(let j=0;j<5;j++)beam(dome(i*PI/4,j*PI/10),dome(i*PI/4,(j+1)*PI/10),.010,'#d5b264');
      cyl(1,.95,1.60,.052,.11,'#e4c16f',10,.033);ellipsoid(1,.95,1.73,.065,.065,.065,'#e4c981',10,5);
      // Iron vault hatch, bronze frame and wheel lock.
      const doorFace=facade('y',.70,1.595);doorFace.slab(-.05,.27,.64,.66,.033,'#665d41');doorFace.slab(0,.30,.54,.58,.054,'#536b64');
      for(const x of [.735,1.205])for(const z of [.36,.80])nail(x,1.661,z,.018,'#e1c37e');
      const lockY=1.674,lockZ=.59,lockX=.97;
      for(let i=0;i<12;i++){const a=i*PI/6,b=(i+1)*PI/6;beam([lockX+Math.cos(a)*.145,lockY,lockZ+Math.sin(a)*.145],[lockX+Math.cos(b)*.145,lockY,lockZ+Math.sin(b)*.145],.014,'#dab367');}
      for(let i=0;i<4;i++){const a=i*PI/2;beam([lockX,lockY+.008,lockZ],[lockX+Math.cos(a)*.135,lockY+.008,lockZ+Math.sin(a)*.135],.012,'#e3c584');}
      tube([lockX,lockY-.01,lockZ],[lockX,lockY+.035,lockZ],.040,.040,'#aa8444',10);
      stairs(.72,1.66,.52);crate(.16,1.60,.08,.26);barrel(1.77,1.53,.08,.105,.27);
      box(1.38,1.66,.08,.35,.23,.10,'#876438');
      for(let i=0;i<3;i++)coins(1.44+i*.11,1.76,.20,3+i%2,.048);
      if(lv>2)shield(.99,1.665,.91,.25,'#c69837');
      break;
    }
    case 'armycamp': {
      pavers(.08,.09,1.84,1.82);
      // A canvas field tent with separate flaps and stitched timber ridge.
      const L=[.19,.26,.11],R=[1.49,.26,.11],LB=[.19,1.39,.11],RB=[1.49,1.39,.11],T=[.84,.26,1.12],TB=[.84,1.39,1.12];
      face([L,LB,TB,T],'#c8bb8e');face([R,T,TB,RB],'#eee0b4');
      face([[.27,1.395,.12],[1.41,1.395,.12],[.84,1.395,1.06]],'#514e3c');
      face([[.20,1.41,.12],[.51,1.41,.12],[.83,1.41,1.10]],'#d1bd8b');
      face([[.84,1.415,1.10],[1.18,1.415,.13],[1.49,1.415,.12]],'#f0dfac');
      for(let j=0;j<=5;j++){
        const y=.26+j*1.13/5;
        beam([.19,y,.12],[.84,y,1.125],.007,'#b29a6b');beam([.84,y,1.125],[1.49,y,.12],.007,'#f5e9c4');
      }
      beam(T,TB,.028,'#8e7046');beam([.84,1.41,.12],[.84,1.41,1.20],.025,'#9f7f50');
      for(const [x,y,tx,ty]of [[.10,.17,.40,.30],[1.65,.17,1.25,.30],[.10,1.62,.42,1.35],[1.63,1.62,1.27,1.35]]){
        beam([x,y,.06],[tx,ty,.52],.006,'#b8a279');cyl(x,y,.03,.021,.15,'#82633e',7);
      }
      flag(1.74,.29,.10,'#436d99',1.0);
      // Practice dummy is visibly a straw training prop, with a wooden crossbar.
      beam([1.72,.92,.08],[1.72,.92,.70],.035,'#987343');beam([1.48,.92,.53],[1.91,.92,.53],.028,'#a88a55');
      ellipsoid(1.72,.92,.56,.12,.095,.17,'#bbab72',9,4);ellipsoid(1.72,.92,.81,.085,.07,.085,'#d5c68b',9,4);shield(1.72,1.026,.42,.24,'#4d789b');
      crate(.23,1.66,.08,.25);barrel(.60,1.76,.08,.11,.26);sack(.90,1.78,.08,.13);
      for(let i=0;i<3;i++){const x=1.23+i*.10;beam([x,1.72,.10],[x-.045,1.68,.63],.011,'#a08252');tube([x-.045,1.68,.63],[x-.06,1.67,.75],.031,.003,'#b9c6bd',6);}
      if(lv>=3)shield(.78,1.43,.88,.22,'#3a6e90');
      break;
    }
    case 'market': {
      pavers(.06,.08,1.88,1.83);
      for(const [x,y] of [[.20,.30],[1.79,.30],[.20,1.49],[1.79,1.49]])bevel(x-.035,y-.035,.08,.07,.07,.96,'#987341',.012);
      plank(.14,1.41,.40,1.72,.25,.075,'#bd9258','x');plank(1.55,.40,.40,.28,1.04,.075,'#a77f4b');
      for(const x of [.22,.82,1.72])box(x,1.48,.08,.075,.10,.36,'#8e643b');
      // Fabric canopy: curved alternating panels with scalloped hanging valance.
      const stripColors=['#ad5748','#eee0b7'];
      const roofPoint=(x,y)=>[x,y,1.17+.20*Math.sin((y-.18)/1.48*PI)];
      for(let i=0;i<8;i++){
        const x=.10+i*.225,xx=x+.225,col=stripColors[i%2];
        for(let j=0;j<6;j++){const y=.18+j*1.48/6,yy=y+1.48/6;face([roofPoint(x,y),roofPoint(xx,y),roofPoint(xx,yy),roofPoint(x,yy)],tint(col,.97+j*.008));}
        face([[x,1.66,1.17],[xx,1.66,1.17],[xx,1.66,1.06],[x+.16,1.66,1.015],[x+.065,1.66,1.015],[x,1.66,1.06]],tint(col,.89));
      }
      for(const y of [.18,1.66])beam([.10,y,1.17],[1.90,y,1.17],.021,'#8b6d43');
      // Three separate produce bins on the market counter.
      for(let i=0;i<3;i++){
        const x=.29+i*.47;box(x,1.40,.48,.39,.26,.065,'#694c2d');
        for(const yy of [1.39,1.64])plank(x-.01,yy,.49,.41,.025,.10,'#bd945a','x');
        for(let j=0;j<4;j++)for(let k=0;k<2;k++)ellipsoid(x+.055+j*.088,1.46+k*.10,.60+((j+k)%2)*.024,.046,.043,.045,['#ba5e43','#d5b657','#719c4b'][i],7,4);
      }
      crate(.13,1.70,.08,.24);sack(1.72,1.75,.08,.14);barrel(.29,.35,.08,.115,.30);
      coins(1.60,.65,.49,4,.047);lantern(1.81,1.52,.73,.75);
      beam([.34,.34,1.10],[.34,.34,.82],.009,'#63573d');bevel(.24,.32,.70,.22,.05,.16,'#a17b47',.009);shield(.35,.381,.72,.12,'#bd9344');
      break;
    }
    case 'fountain': {
      pavers(.12,.12,1.76,1.76);
      cyl(1,1,.08,.80,.08,'#a1ac9d',16);ring(1,1,.16,.74,.59,.21,'#aab8aa',16);
      cyl(1,1,.19,.60,.014,'#327d88',28);
      for(let i=0;i<16;i++){
        const a=i*PI/8,b=(i+1)*PI/8;
        face([[1,1,.209],[1+Math.cos(a)*.59,1+Math.sin(a)*.59,.209],[1+Math.cos(b)*.59,1+Math.sin(b)*.59,.209]],i%2?'#58a5a7':'#67b7b4');
      }
      ring(1,1,.36,.77,.59,.065,'#cad0ba',16);
      // Carved central stem, upper bowl, and eight individually modelled water arcs.
      cyl(1,1,.21,.17,.10,'#c0c8b4',12);cyl(1,1,.31,.115,.35,'#a4b3a4',12,.082);
      cyl(1,1,.63,.12,.12,'#bcc9b6',12,.29);ring(1,1,.74,.30,.22,.075,'#cbd2bb',16);
      cyl(1,1,.754,.225,.01,'#68c5c1',20);cyl(1,1,.77,.035,.26,'#7ecfca',10,.018);
      ellipsoid(1,1,1.04,.041,.041,.056,'#b6eee0',10,5);
      for(let i=0;i<8;i++){
        const a=i*PI/4;
        const P=t=>[1+Math.cos(a)*(.17+t*.36),1+Math.sin(a)*(.17+t*.36),.82+.16*Math.sin(t*PI)-t*.56];
        for(let j=0;j<6;j++)tube(P(j/6),P((j+1)/6),.012,.010,j%2?'#92d9ce':'#c0eee0',5);
        const p=P(1);ring(p[0],p[1],.214,.055,.043,.002,'#a4e0d2',10);
      }
      for(const [x,y]of [[.21,.29],[1.80,.29],[.23,1.75],[1.77,1.76]])shrub(x,y,.07,.105,true);
      break;
    }
    case 'flowerbed': {
      cyl(.5,.5,.01,.45,.075,'#8c947c',12);ring(.5,.5,.08,.44,.355,.115,'#b6ad8a',12);cyl(.5,.5,.082,.357,.009,'#665438',16);
      for(let i=0;i<7;i++){
        const a=i*2.399,r=i===0?0:.22;
        shrub(.5+Math.cos(a)*r,.5+Math.sin(a)*r,.13,.10,false);
      }
      for(let i=0;i<16;i++){
        const a=i*2.399,r=.07+.24*Math.sqrt(i/16),x=.5+Math.cos(a)*r,y=.5+Math.sin(a)*r,z=.20+(i%3)*.035;
        flower(x,y,z,['#efb4c5','#fff0bd','#b5aad8','#ed997d'][i%4],1.0+(i%3)*.12);
        blade([x,y,.18],[x+Math.cos(a)*.11,y+Math.sin(a)*.11,.25],.045,'#57884a');
      }
      break;
    }
    case 'lantern': {
      stone(.23,.23,.01,.54,.54,.09,'#a8b09e',.27);bevel(.30,.30,.10,.40,.40,.10,'#c7c5ae',.025);
      cyl(.5,.5,.20,.085,.12,'#6d7158',10,.062);cyl(.5,.5,.32,.045,.65,'#5b6b5b',10,.034);
      for(const z of [.34,.88])cyl(.5,.5,z,.067,.045,'#c2a361',10);
      lantern(.5,.5,.97,1.70);
      // Forged brackets, hanging ring, and a few flowers at the stone footing.
      for(const side of [-1,1]){
        beam([.5,.5,.69],[.5+side*.19,.5,.84],.014,'#6b7356');
        beam([.5+side*.19,.5,.84],[.5+side*.11,.5,1.01],.014,'#7a7b57');
      }
      shrub(.22,.73,.02,.10,true);flower(.74,.74,.035,'#f3d0af',.8);
      break;
    }
    case 'builderhut': {
      pavers(.08,.09,1.83,1.82);
      house(.16,.17,1.27,1.14,.66,'#5b8c76','#cbb184',{roofH:.56,door:false,windows:false});
      door('y',.59,1.325,.22,.40,.55);windowAt('x',1.445,.48,.42,.32,.30,true);
      // Carpenter's hammer plaque on the front gable.
      const plaque=facade('y',.68,1.33);plaque.slab(0,1.02,.25,.22,.026,'#c8ac76');
      beam([.74,1.37,1.04],[.86,1.37,1.20],.013,'#77583a');solidBox(.78,1.354,1.17,.16,.035,.060,'#71827a');
      // Workbench, vice and handsaw are separate crafted parts in the front yard.
      for(const [x,y]of [[.20,1.56],[1.10,1.56],[.20,1.79],[1.10,1.79]])box(x,y,.08,.055,.055,.33,'#8f683d');
      plank(.15,1.52,.40,1.06,.36,.065,'#c0965c','x');
      plank(.25,1.57,.465,.62,.17,.035,'#d8b274','x');blade([.39,1.63,.51],[.88,1.66,.51],.065,'#bac8bc');
      solidBox(1.00,1.69,.47,.13,.13,.085,'#65746a');beam([1.11,1.71,.50],[1.22,1.71,.50],.012,'#aab4a3');
      // A timber ladder leans against the workshop side.
      for(const y of [.52,.81])beam([1.73,y,.10],[1.47,y,1.23],.025,'#b58d53');
      for(let i=0;i<7;i++){const t=(i+.5)/7;beam([1.73-.26*t,.52,.10+1.13*t],[1.73-.26*t,.81,.10+1.13*t],.020,'#d1ac6d');}
      crate(1.48,1.51,.08,.29);barrel(1.76,1.36,.08,.11,.28);sack(1.77,1.75,.08,.12);
      for(let i=0;i<3;i++)log(1.50+i*.12,.91,.08,.051,.32);
      lantern(1.10,1.36,.50,.70);flag(.27,.24,1.08,'#6e9976',.57);
      break;
    }
    case 'wall': {
      connectingWall(false);
      break;
    }
    case 'stonewall': {
      connectingWall(true);
      break;
    }
    case 'gate': {
      // A complete two-sided gate is safe to turn through ninety degrees.
      for(const x of [.12,.88]){
        solidBox(x-.10,.39,0,.20,.22,.17,'#a8af9b');solidPost(x,.5,.17,.77,'#a9844f');
      }
      for(let i=0;i<6;i++){
        const x=.22+i*.103,h=.60+.11*Math.sin((i+.5)/6*PI);
        solidBox(x,.465,.16,.096,.070,h,'#ac8049');
      }
      for(const z of [.28,.61])solidBox(.20,.449,z,.60,.104,.052,'#647361');
      for(const x of [.25,.75])for(const z of [.30,.63]){
        ellipsoid(x,.558,z,.018,.012,.018,'#d5b675',7,4);ellipsoid(x,.44,z,.018,.012,.018,'#d5b675',7,4);
      }
      beam([.20,.565,.21],[.80,.565,.70],.024,'#d0a76b');
      beam([.12,.5,.96],[.50,.5,1.13],.055,'#a68049');beam([.50,.5,1.13],[.88,.5,.96],.055,'#a68049');
      shield(.50,.565,.88,.24,'#477d73');
      solidBox(.465,.55,.43,.07,.03,.09,'#c3a064');tube([.50,.575,.49],[.50,.601,.49],.021,.021,'#e4c78b',10);
      if((options.rotation|0)&1){
        for(const f of F){f.p=f.p.map(([x,y,z])=>[1-y,x,z]);f.d=f.p.reduce((n,p)=>n+p[0]+p[1]+p[2]*.8,0)/f.p.length+(f.bias||0);}
      }
      break;
    }
    default: throw new Error('Unknown building model: '+type);
  }
  // Higher levels acquire crafted bronze corner fittings instead of arbitrary recolouring.
  if(lv>1 && ['hq','cottage','barracks','lumber','mine','forge','warehouse','goldstorage','armycamp','market','builderhut'].includes(type)) {
    const s=type==='hq'?3:2;
    for(let i=0;i<Math.min(3,lv-1);i++)cyl(s*.45+i*.09,s-.12,.095,.026,.014,'#d1b470',8);
  }
  return F;
}

// Optional animated geometry. The complete default model is retained for catalog
// thumbnails and selection masks. Static scene sprites may filter part !== 'rotor'.
function buildingRotorPivot(type) {
  if (type === 'windmill') return { position: [.98, 1.43, 1.36], axis: 'y' };
  if (type === 'lumber') return { position: [1.50, .95, .55], axis: 'x' };
  return null;
}
function buildingRotor(type, lv = 1, angle = 0) {
  const rotor = buildingRotorPivot(type);
  if (!rotor) return [];
  const [cx, cy, cz] = rotor.position, co = Math.cos(angle), si = Math.sin(angle);
  return buildingMesh(type, lv).filter(f => f.part === 'rotor').map(f => {
    const p = f.p.map(([x, y, z]) => {
      const dx = x - cx, dy = y - cy, dz = z - cz;
      return rotor.axis === 'y'
        ? [cx + dx * co + dz * si, y, cz - dx * si + dz * co]
        : [x, cy + dy * co - dz * si, cz + dy * si + dz * co];
    });
    return { ...f, p, d: p.reduce((s, v) => s + v[0] + v[1] + v[2] * .8, 0) / p.length + (f.bias || 0) };
  });
}
