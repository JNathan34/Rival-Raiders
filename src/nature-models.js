/* Frontier Islands — individually modelled vegetation. No image dependencies.
   All local units are village tiles. Geometry is deterministic for every variant. */
function natureMesh(type, variant = 1) {
  const faces = [];
  const V = ((Math.floor(variant) - 1) % 3 + 3) % 3;
  let seed = (92841 + V * 516937 + [...type].reduce((n, s) => n * 31 + s.charCodeAt(0), 0)) >>> 0;
  const rnd = () => { seed = Math.imul(seed ^ seed >>> 15, 1 | seed); seed ^= seed + Math.imul(seed ^ seed >>> 7, 61 | seed); return ((seed ^ seed >>> 14) >>> 0) / 4294967296; };
  const mix = (a, b, q) => a.map((v, i) => v + (b[i] - v) * q);
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const mul = (a, n) => a.map(v => v * n);
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
  const shade = (hex, k) => '#' + [1, 3, 5].map(i => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k)))).map(v => v.toString(16).padStart(2, '0')).join('');
  const sun = unit([-0.6, 0.25, 1]);
  function face(p, color, k = 1, bias = 0) {
    faces.push({ p, color: k === 1 ? color : shade(color, k), bias, d: p.reduce((n, v) => n + v[0] + v[1] + v[2] * .8, 0) / p.length + bias });
  }
  function lit(p, color, normal, k = 1, bias = 0) {
    const light = .72 + .38 * Math.max(0, dot(unit(normal), sun));
    face(p, color, light * k, bias);
  }
  function tube(a, b, r1, r2, color, n = 7, bark = false) {
    const axis = unit(sub(b, a));
    const u = unit(cross(axis, Math.abs(axis[2]) > .8 ? [0, 1, 0] : [0, 0, 1]));
    const v = cross(axis, u), aa = [], bb = [];
    for (let j = 0; j < n; j++) {
      const t = j / n * Math.PI * 2, q = add(mul(u, Math.cos(t)), mul(v, Math.sin(t)));
      aa.push(add(a, mul(q, r1))); bb.push(add(b, mul(q, r2)));
    }
    for (let j = 0; j < n; j++) {
      const k = (j + 1) % n, normal = unit(sub(mix(aa[j], aa[k], .5), a));
      lit([aa[j], aa[k], bb[k], bb[j]], color, normal, bark ? .88 + (j % 3) * .09 : 1);
      if (bark && j % 2 === 0) {
        const q1 = mix(aa[j], aa[k], .24), q2 = mix(aa[j], aa[k], .34), q3 = mix(bb[j], bb[k], .38), q4 = mix(bb[j], bb[k], .29);
        face([add(q1, mul(normal, .001)), add(q2, mul(normal, .001)), add(q3, mul(normal, .001)), add(q4, mul(normal, .001))], '#513d26', 1, .003);
      }
    }
    lit(bb, color, axis, 1.08);
  }
  // An irregular, triangular-surface ellipsoid, used as a dense inner leaf mass.
  function lobe(cx, cy, cz, rx, ry, rz, color, rings = 4, seg = 9, irregular = .12) {
    const vert = [], phase = rnd() * 6.28;
    for (let i = 0; i <= rings; i++) {
      const theta = Math.PI * i / rings, ring = [];
      for (let j = 0; j < seg; j++) {
        const phi = Math.PI * 2 * j / seg + phase + (i % 2) * .15;
        const k = 1 + (rnd() - .5) * irregular;
        ring.push([cx + Math.sin(theta) * Math.cos(phi) * rx * k, cy + Math.sin(theta) * Math.sin(phi) * ry * k, cz + Math.cos(theta) * rz * k]);
      }
      vert.push(ring);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
      const j2 = (j + 1) % seg, ps = [vert[i][j], vert[i + 1][j], vert[i + 1][j2], vert[i][j2]];
      const center = ps.reduce((n, p) => add(n, mul(p, .25)), [0, 0, 0]);
      const normal = [(center[0] - cx) / rx, (center[1] - cy) / ry, (center[2] - cz) / rz];
      lit(ps, color, normal, .94 + rnd() * .12);
    }
  }
  // Folded leaf with a raised central vein and dark underside, not a texture decal.
  function leaf(origin, direction, length, width, color, roll = 0) {
    const d = unit(direction), side = unit(cross(d, [0, 0, 1]));
    const tilt = [0, 0, width * (.25 + roll)], tip = add(origin, mul(d, length));
    const middle = add(origin, mul(d, length * .48));
    const left = add(middle, mul(side, width)), right = add(middle, mul(side, -width));
    const ridge = add(middle, tilt);
    face([origin, left, ridge], color, .84);
    face([left, tip, ridge], color, .98);
    face([tip, right, ridge], color, 1.14);
    face([right, origin, ridge], color, 1.02);
  }
  function blade(x, y, z, angle, height, width, color, bend = .35) {
    const dir = [Math.cos(angle), Math.sin(angle), 0], right = [-Math.sin(angle), Math.cos(angle), 0];
    let prevA = null, prevB = null;
    for (let i = 0; i <= 4; i++) {
      const t = i / 4, ctr = [x + dir[0] * height * bend * t * t, y + dir[1] * height * bend * t * t, z + height * (t - t * t * .09)];
      const w = width * (1 - t) * (1 + t * .25), a = add(ctr, mul(right, w)), b = add(ctr, mul(right, -w));
      if (i) {
        const ridgeA = mix(prevA, prevB, .5), ridgeB = mix(a, b, .5); ridgeA[2] += width * .25; ridgeB[2] += width * .25;
        face([prevA, a, ridgeB, ridgeA], color, .85 + t * .12);
        face([prevB, ridgeA, ridgeB, b], color, 1.03 + t * .11);
      }
      prevA = a; prevB = b;
    }
  }
  function grassClump(x, y, count = 8, h = .18, col = '#698d36', radius = .055) {
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * radius;
      blade(x + Math.cos(a) * r, y + Math.sin(a) * r, .007, a + (rnd() - .5), h * (.5 + rnd() * .6), .009 + rnd() * .008, col, .32 + rnd() * .55);
    }
  }
  function petals(x, y, z, r, color, n = 5) {
    for (let j = 0; j < n; j++) {
      const a = j / n * Math.PI * 2, u = [Math.cos(a), Math.sin(a), .15], o = [x + Math.cos(a) * r * .09, y + Math.sin(a) * r * .09, z];
      leaf(o, u, r, r * .37, color, .3);
    }
    lobe(x, y, z + r * .12, r * .23, r * .23, r * .17, '#e2b94c', 2, 6, .02);
  }
  function flowerPlant(x, y, h, color, r = .045) {
    const lean = (rnd() - .5) * .06, bend = [x + lean, y - lean * .3, h];
    tube([x, y, .006], bend, .008, .004, '#3f6b37', 5);
    for(let j=0;j<3;j++){
      const a=j*2.399+rnd()*.4;
      leaf([x,y,.018+j*.005],[Math.cos(a),Math.sin(a),.28],.10+rnd()*.025,.035,'#5c8c42');
    }
    leaf([x + lean * .4, y, h * .35], [-1, .5, .3], .10, .032, '#608d43');
    leaf([x + lean * .65, y, h * .55], [.7, .5, .3], .085, .028, '#709d4a');
    petals(...bend, r*1.2, color, 5 + (V === 1 ? 1 : 0));
    if(rnd()<.35){
      const side=[bend[0]+.048,bend[1]+.025,h*.8];tube([x+lean*.4,y,h*.46],side,.004,.002,'#608347',4);petals(...side,r*.72,color,5);
    }
  }
  function oak() {
    const h = [1.72, 1.87, 1.65][V], tilt = (V - 1) * .045;
    const a = [.5, .5, .02], b = [.47 + tilt, .49, .55], top = [.51 + tilt, .51, 1.18];
    tube(a, b, .105, .073, '#88603b', 10, true);
    tube(b, top, .075, .037, '#93673c', 9, true);
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.4 + V, root = [.5 + Math.cos(angle) * (.20 + rnd() * .07), .5 + Math.sin(angle) * (.20 + rnd() * .07), .012];
      tube(root, [.5, .5, .13], .024, .052, '#795433', 5, true);
    }
    const branches = [
      [-.28, -.13, .98], [.29, -.12, 1.09], [-.17, .26, 1.07], [.26, .24, 1.12], [0, -.19, 1.34]
    ];
    for (let i = 0; i < branches.length; i++) {
      const [dx, dy, z] = branches[i], end = [.5 + dx, .5 + dy, z * h / 1.72];
      tube([.48, .5, .55 + i * .06], end, .049 - i * .003, .016, '#92623c', 7, true);
      tube(mix([.48, .5, .7], end, .63), [end[0] + dx * .24, end[1] - .08, end[2] + .16], .018, .009, '#7f5936', 5);
    }
    const lobes = [];
    for (let level = 0; level < 3; level++) {
      const count = [8, 7, 4][level], ring = [.32, .25, .11][level];
      for (let i = 0; i < count; i++) {
        const angle = i / count * Math.PI * 2 + .45 * level + V * .3, x = .5 + Math.cos(angle) * ring, y = .5 + Math.sin(angle) * ring;
        const z = (.99 + level * .24 + rnd() * .09) * h / 1.72;
        const r = (.22 + rnd() * .05) * (level === 2 ? .88 : 1), rz = .23 + rnd() * .045;
        lobes.push([x, y, z, r, r * (.88 + rnd() * .15), rz]);
      }
    }
    const colors = ['#4b843d', '#498240', '#52893e'];
    for (const [x, y, z, rx, ry, rz] of lobes) {
      lobe(x, y, z, rx, ry, rz, colors[V], 4, 9, .2);
      for (let k = 0; k < 48; k++) {
        let az, el, sx, sy, sz; do { az = rnd() * Math.PI * 2; el = .12 + rnd() * 2.75; sx = Math.cos(az) * Math.sin(el); sy = Math.sin(az) * Math.sin(el); sz = Math.cos(el); } while(sx+sy+sz*.8 < -.1);
        const pos = [x + sx * rx * 1.03, y + sy * ry * 1.03, z + sz * rz * 1.03];
        const d = [sx * .65 + (rnd() - .5) * .3, sy * .65 + (rnd() - .5) * .3, .12 + sz * .5];
        leaf(pos, d, .10 + rnd() * .045, .039 + rnd() * .016, ['#629b48', '#588f43', '#78a951', '#4e8740'][k % 4]);
      }
    }
    grassClump(.35, .58, 6, .12, '#638c39');
    grassClump(.64, .58, 5, .10, '#5b8137');
  }
  function evergreen() {
    const height = [1.87, 1.68, 1.96][V];
    tube([.5, .5, .01], [.5, .5, height - .1], .07, .015, '#765238', 8, true);
    for (let q = 0; q < 6; q++) {
      const z = (.44 + q * .235) * height / 1.87, radius = .49 * (1 - q / 7), count = q < 4 ? 8 : 6;
      for (let i = 0; i < count; i++) {
        const a = i / count * Math.PI * 2 + q * .53 + V * .25, dir = [Math.cos(a), Math.sin(a), 0], side = [-Math.sin(a), Math.cos(a), 0];
        const stem = [.5, .5, z + .17], tip = add([.5, .5, z - .02 - rnd() * .045], mul(dir, radius));
        tube(stem, tip, .018, .006, '#685038', 5);
        // Each branch is a drooping, folded spray of overlapping needle fans.
        for (let j = 0; j < 4; j++) {
          const t = .25 + j * .19, center = mix(stem, tip, t), w = radius * (.29 - .052 * j), forward = radius * .28;
          const back = add(center, mul(dir, -.11 * radius)), end = add(center, mul(dir, forward)); end[2] -= .06;
          const l = add(center, mul(side, w)), r = add(center, mul(side, -w)); l[2] -= .045; r[2] -= .045;
          const ridge = add(center, [0, 0, .10 - j * .011]);
          const base = ['#2e6545', '#35714a', '#3d7a4e'][V];
          face([back, l, ridge], base, .82 + q * .025);
          face([l, end, ridge], base, .96 + q * .022);
          face([end, r, ridge], base, 1.13 + q * .018);
          face([r, back, ridge], base, .94 + q * .02);
          for (let k = 0; k < 2; k++) {
            for (const s of [-1, 1]) {
              const origin = add(center, mul(dir, (k - 1) * radius * .07)); origin[2] += .035;
              const leafdir = add(mul(dir, .6), mul(side, s * (.8 - k * .08))); leafdir[2] = -.23;
              leaf(origin, leafdir, radius * (.28 - j * .025), radius * .047, ['#4b8a58', '#4d8a52', '#55925b'][(j + k) % 3]);
            }
          }
        }
      }
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 6.28 / 5;
      leaf([.5, .5, height - .27], [Math.cos(a) * .23, Math.sin(a) * .23, 1], .32, .035, '#5b9860');
    }
    grassClump(.48, .64, 5, .1, '#5c803b');
  }
  function boulder() {
    const groups = V === 0 ? [[.51,.48,.32,.29,.42],[.27,.65,.15,.14,.18],[.75,.62,.13,.13,.16]] : V === 1 ? [[.39,.49,.28,.27,.38],[.70,.53,.20,.20,.26],[.48,.77,.12,.12,.13]] : [[.49,.51,.38,.29,.31],[.21,.57,.13,.12,.16]];
    function surfacePoint(tri,u,v,normal,offset=.001){return add(add(mul(tri[0],1-u-v),add(mul(tri[1],u),mul(tri[2],v))),mul(normal,offset));}
    function mossPatch(tri,u,v,r,normal,color){
      const ps=[];for(let i=0;i<7;i++){const a=i/7*6.28,rr=r*(.75+rnd()*.3);ps.push(surfacePoint(tri,u+Math.cos(a)*rr,v+Math.sin(a)*rr,normal,.003));}
      face(ps,color,1,.004);
      if(r>.08){const mid=surfacePoint(tri,u,v,normal,.009);for(let i=0;i<7;i+=2)face([ps[i],ps[(i+1)%7],mid],color,1.16,.004);}
    }
    for (const [x,y,rx,ry,h] of groups) {
      const rings=[],n=7,phase=rnd()*6.28;
      const angles=Array.from({length:n},(_,i)=>phase+i/n*6.28+(rnd()-.5)*.21);
      const edgeJitter=Array.from({length:n},()=>.78+rnd()*.34);
      for(let k=0;k<4;k++){
        const rr=[.77,1,.79,.28][k],zz=[.015,.20,.76,1][k]*h,ring=[];
        for(let i=0;i<n;i++){
          const a=angles[i]+(k===2?.055:0),r=rr*edgeJitter[i]*(.9+rnd()*.18);
          ring.push([x+Math.cos(a)*rx*r+k*.011,y+Math.sin(a)*ry*r-k*.005,Math.max(.004,zz+(k>0?(rnd()-.5)*h*.19:0))]);
        }rings.push(ring);
      }
      const triangles=[];
      for(let k=0;k<3;k++)for(let i=0;i<n;i++){
        const j=(i+1)%n,p=[rings[k][i],rings[k][j],rings[k+1][j],rings[k+1][i]];
        if((k+i)%3===0){
          let center=p.reduce((n,v)=>add(n,mul(v,.25)),[0,0,0]);const normal=unit([center[0]-x,center[1]-y,(center[2]/h-.5)*rx]);center=add(center,mul(normal,.018));
          for(let t=0;t<4;t++)triangles.push([p[t],p[(t+1)%4],center]);
        }else {triangles.push([p[0],p[1],p[2]],[p[0],p[2],p[3]]);}
      }
      const cap=[x+.025,y-.012,h*1.025];for(let i=0;i<n;i++)triangles.push([rings[3][i],rings[3][(i+1)%n],cap]);
      for(let ti=0;ti<triangles.length;ti++){
        const p=triangles[ti],mid=p.reduce((a,v)=>add(a,mul(v,1/3)),[0,0,0]);
        let normal=unit(cross(sub(p[1],p[0]),sub(p[2],p[0])));if(dot(normal,[mid[0]-x,mid[1]-y,mid[2]-h*.4])<0)normal=mul(normal,-1);
        lit(p,['#a1a298','#979d93','#9fa297'][V],normal,.93+rnd()*.13);
        // Thin branching mineral fractures follow the surface of the actual plane.
        if(ti%7===1&&h>.2){
          const a=surfacePoint(p,.22,.18,normal),b=surfacePoint(p,.39,.28,normal),c=surfacePoint(p,.3,.51,normal),d=surfacePoint(p,.50,.40,normal);
          const across=mul(unit(sub(p[1],p[0])),.0038);
          for(const [u,v] of [[a,b],[b,c],[b,d]])face([add(u,across),sub(u,across),sub(v,across),add(v,across)],'#6b766d',1,.006);
        }
        if(mid[2]>h*.58&&normal[2]>-.05){
          if(ti%3===0)mossPatch(p,.28,.29,.10+ rnd()*.05,normal,['#637d46','#788c53','#899363'][ti%3]);
          if(ti%2===0)for(let q=0;q<3;q++)mossPatch(p,.17+rnd()*.30,.18+rnd()*.21,.025+rnd()*.025,normal,q===1?'#b1b89b':'#8e9c70');
        }
      }
    }
    grassClump(.70,.72,7,.15,'#6b8b3d');grassClump(.27,.42,5,.12,'#729144');
  }
  function bush() {
    // Small interlocking lobes prevent the large exposed planar centers of the old shrub.
    const masses=[[.28,.45,.28,.15],[.44,.28,.31,.16],[.68,.34,.29,.15],[.76,.54,.27,.14],[.63,.70,.29,.16],[.39,.71,.27,.15],[.28,.61,.36,.14],[.49,.46,.47,.17],[.62,.51,.45,.16]];
    function broadLeaf(o,d,len,w,color){
      d=unit(d);const side=unit(cross(d,[0,0,1])),mid=add(o,mul(d,len*.48)),tip=add(o,mul(d,len));
      const left=add(add(mid,mul(side,w)),[0,0,-w*.35]),right=add(add(mid,mul(side,-w)),[0,0,-w*.35]);
      face([o,left,tip],color,.92);face([o,tip,right],color,1.10);
    }
    for(let i=0;i<masses.length;i++){
      const [x,y,z,r]=masses[i];tube([.51,.51,.005],[x,y,z],.012,.005,'#6c5634',5);
      lobe(x,y,z,r,r*.92,r*.85,['#568344','#5b8642','#498041'][V],3,7,.18);
      // Fibonacci placement distributes separate leaves evenly over the visible surface.
      for(let j=0;j<48;j++){
        const zz=1-2*(j+.5)/48,a=j*2.399963+V*.7+i*.4,sq=Math.sqrt(1-zz*zz),dx=Math.cos(a)*sq,dy=Math.sin(a)*sq;
        if(dx+dy+zz*.8<-.22)continue;
        const o=[x+dx*r*1.025,y+dy*r*.95,z+zz*r*.88];
        broadLeaf(o,[dx*.75+(rnd()-.5)*.2,dy*.75+(rnd()-.5)*.2,.10+zz*.48],.088+rnd()*.035,.034+rnd()*.014,['#739d50','#679546','#81a456','#5d8e43'][j%4]);
      }
    }
    if(V!==2)for(let i=0;i<5;i++){
      const a=i*2.4,r=.16+rnd()*.14,x=.5+Math.cos(a)*r,y=.5+Math.sin(a)*r;
      petals(x,y,.49+rnd()*.045,.035,V===0?'#e4abb9':'#f0dfa7');
    }
  }
  function meadow() {
    const cols = V===0?['#e9b8bd','#f0e3b7','#e9cfda']:V===1?['#b3a1cf','#e8dcad','#dca3bd']:['#f0daa0','#f1d9cc','#c5b3d8'];
    for(let i=0;i<9;i++){
      const a=i*2.399+V*.5,r=.12+Math.sqrt(rnd())*.28,x=.5+Math.cos(a)*r,y=.5+Math.sin(a)*r;
      flowerPlant(x,y,.16+rnd()*.22,cols[i%3],.035+rnd()*.022);
    }
    for(let i=0;i<5;i++){
      const a=i*2.4;grassClump(.5+Math.cos(a)*.28,.5+Math.sin(a)*.28,4,.13,'#638d3c',.05);
    }
  }
  function fieldGrass() {
    for(let i=0;i<5;i++){
      const a=i*2.399+V*.4,r=.10+Math.sqrt(rnd())*.27;
      grassClump(.5+Math.cos(a)*r,.5+Math.sin(a)*r,6,.15+rnd()*.085,['#6e913c','#809d43','#618538'][V],.06);
    }
    if(V===1)for(let i=0;i<3;i++){
      const x=.4+rnd()*.2,y=.4+rnd()*.2,h=.19+rnd()*.08;
      tube([x,y,.02],[x+.02,y,h],.003,.002,'#99a85c',4);
      for(let j=0;j<4;j++)leaf([x+.02,y,h-j*.015],[(j%2?1:-1)*.4,.1,.4],.035,.007,'#aeb76e');
    }
  }
  function fern() {
    const color=['#4d873c','#598e45','#417f43'][V];
    for(let i=0;i<8;i++){
      const angle=i/8*6.28+V*.3,dir=[Math.cos(angle),Math.sin(angle),0],side=[-Math.sin(angle),Math.cos(angle),0],length=.31+rnd()*.16;
      const curve=t=>[.5+dir[0]*length*t,.5+dir[1]*length*t,.015+Math.sin(t*2.4)*.18];
      let previous=[.5,.5,.015];
      for(let j=1;j<=8;j++){
        const t=j/8,center=curve(t);tube(previous,center,.006*(1-t*.65),.004*(1-t*.65),'#7fa653',4);previous=center;
        if(j===8){leaf(center,[dir[0],dir[1],-.1],.06,.013,color);continue}
        for(const s of [-1,1]){
          const leafDirection=add(mul(side,s),mul(dir,.45));leafDirection[2]=.06;
          leaf(center,leafDirection,.105*Math.sin(t*2.8)+.01,.018*(1-t*.5),color);
        }
      }
    }
    for(let i=0;i<3;i++)blade(.49+rnd()*.03,.49+rnd()*.03,.01,rnd()*6.28,.29,.012,'#78a153',.13);
  }
  function reeds() {
    for(let i=0;i<9;i++){
      const a=i*2.399,r=.08+rnd()*.23,x=.5+Math.cos(a)*r,y=.5+Math.sin(a)*r,h=.33+rnd()*.34;
      const lean=(rnd()-.5)*.06,top=[x+lean,y,h];
      tube([x,y,.005],top,.005,.003,'#7a8d45',5);
      if(i%2===0){tube([top[0],top[1],h-.07],[top[0],top[1],h+.035],.020,.017,'#765437',7);tube([top[0],top[1],h+.035],[top[0],top[1],h+.08],.002,.001,'#8b754c',4)}
      blade(x,y,.01,a,h*.8,.018,['#769247','#8f9e4d','#668945'][V],.46);
      blade(x,y,.025,a+2.3,h*.65,.015,'#93a55c',.6);
    }
  }
  switch(type){
    case 'tree': oak(); break;
    case 'pine': evergreen(); break;
    case 'rock': boulder(); break;
    case 'shrub': bush(); break;
    case 'flowers': meadow(); break;
    case 'grass': fieldGrass(); break;
    case 'fern': fern(); break;
    case 'reeds': reeds(); break;
    default: return null;
  }
  return faces;
}
