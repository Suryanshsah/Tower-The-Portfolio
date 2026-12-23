/* The world outside: sky before sunrise, the bay, the city, and the tower itself.
   Everything here is drawn live with shaders. Units are metres; the street door is at the origin,
   the sea is towards +z and the tower stands behind z = 0. */
'use strict';
{
const E = TOWER.engine, W = TOWER.world = {}, U = TOWER.uniforms;
const G = W.root = new THREE.Group(); G.name = 'world';
const COLS = 24, ROWS = 96, CW = 2.4, RH = 3.4, BASE = 14, HALF = COLS * CW / 2, TOP = BASE + ROWS * RH;
W.size = { HALF, TOP, BASE, CW, RH };
const fl = v => (Number.isInteger(v) ? v + '.' : String(+v.toFixed(4))); // a number GLSL accepts as a float

/* ---------- the name, one letter per ten storeys ---------- */
const GLYPH = {
  S: '.######.|########|##....##|##......|#######.|.#######|......##|##....##|########|.######.',
  U: '##....##|##....##|##....##|##....##|##....##|##....##|##....##|##....##|########|.######.',
  R: '#######.|########|##....##|##....##|#######.|######..|##.###..|##..##..|##...##.|##....##',
  Y: '##....##|##....##|##....##|.##..##.|.######.|..####..|...##...|...##...|...##...|...##...',
  A: '...##...|..####..|..####..|.##..##.|.##..##.|##....##|########|########|##....##|##....##',
  N: '##....##|###...##|####..##|####..##|##.##.##|##.##.##|##..####|##..####|##...###|##....##',
  H: '##....##|##....##|##....##|##....##|########|########|##....##|##....##|##....##|##....##'
};
function nameTexture(word) {
  const d = new Uint8Array(COLS * ROWS * 4);
  [...word].forEach((ch, i) => (GLYPH[ch] || '').split('|').forEach((line, r) => [...line].forEach((c, k) => {
    if (c !== '#') return; const row = ROWS - 1 - (i * 12 + 1 + r);
    for (const q of [0, 1]) { const o = (row * COLS + 4 + k * 2 + q) * 4; d[o] = 255; d[o + 1] = Math.round((i + .5) / 8 * 255); }
  })));
  const t = new THREE.DataTexture(d, COLS, ROWS); t.magFilter = t.minFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
const glow = nameTexture('SURYANSH'); const soft = nameTexture('SURYANSH'); soft.magFilter = soft.minFilter = THREE.LinearFilter;

const X = W.uniforms = {
  uTime: U.uTime, uDawn: { value: 0 }, uLit: { value: 1 }, uSun: { value: new THREE.Vector3(.30, .030, -.95).normalize() }, uRot: { value: new THREE.Matrix3() }, uEye: { value: new THREE.Vector3() },
  tName: { value: glow }, tSoft: { value: soft }, uSea: { value: 1 }
};

const COMMON = `
precision highp float;
uniform float uTime,uDawn,uLit; uniform vec3 uSun,uEye; uniform mat3 uRot; uniform sampler2D tName,tSoft;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 h3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
/* sky colour in a direction, without clouds */
vec3 sky(vec3 d){
  vec3 zen=mix(vec3(.047,.045,.135),vec3(.16,.21,.40),uDawn), mid=mix(vec3(.235,.105,.225),vec3(.62,.38,.47),uDawn), low=mix(vec3(.72,.27,.215),vec3(1.12,.62,.42),uDawn), hor=mix(vec3(1.02,.52,.29),vec3(1.5,1.02,.66),uDawn);
  float a=max(d.y,0.); float toward=.5+.5*dot(normalize(d.xz+1e-5),normalize(uSun.xz));
  low=mix(low*vec3(.52,.62,.92),low,smoothstep(0.,.95,toward)); hor=mix(hor*vec3(.42,.46,.74),hor,smoothstep(.1,1.,toward));
  vec3 c=mix(hor,low,smoothstep(0.,.085,a)); c=mix(c,mid,smoothstep(.05,.30,a)); c=mix(c,zen,smoothstep(.20,.78,a));
  float s=max(dot(d,uSun),0.); c+=vec3(1.,.50,.24)*(pow(s,5.)*.16+pow(s,40.)*.42+pow(s,420.)*1.1)*(.65+uDawn*1.2);
  return c;
}
vec3 haze(vec3 c,vec3 p,float k){ vec3 v=p-uEye; float d=length(v); float y=max(0.,min(p.y,uEye.y)*.35+p.y*.65); float f=1.-exp(-d*k*.00062*(1.25*exp(-y/70.)+.22)); vec3 q=normalize(vec3(v.x,abs(v.y)*.25+.018*d,v.z)); return mix(c,sky(q)*.86,clamp(f,0.,.97)); }
/* is the window at (col,row) part of the name, and is it lit yet */
float named(vec2 c){ if(c.x<0.||c.x>=${COLS}.||c.y<0.||c.y>=${ROWS}.) return 0.; vec4 t=texelFetch(tName,ivec2(c),0); return t.r*smoothstep(0.,.05,uLit*1.12-t.g-.05*h1(c+3.)-.02); }
const vec3 WARM=vec3(1.,.60,.27);
`;
const mk = (vs, fs, extra = {}, uni = {}) => E.shader(vs, COMMON + fs, Object.assign({}, X, uni), extra);

/* ---------- sky ---------- */
{
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
  const m = new THREE.Mesh(g, mk(`out vec3 vD; void main(){ vec2 p=position.xy; vD=transpose(mat3(viewMatrix))*vec3((p.x+projectionMatrix[2][0])/projectionMatrix[0][0],(p.y+projectionMatrix[2][1])/projectionMatrix[1][1],-1.); gl_Position=vec4(p,.99999,1.); }`,
  `in vec3 vD; out vec4 o; void main(){ vec3 d=normalize(uRot*vD); vec3 c=sky(d); float a=d.y;
    if(a>0.){ vec2 q=d.xz/(a+.10); float n=fbm(q*vec2(.55,1.25)+vec2(uTime*.0035,0.)), n2=fbm(q*vec2(1.3,3.1)+7.+uTime*.005);
      float cl=smoothstep(.50,.86,n*.72+n2*.36)*smoothstep(.015,.12,a)*(1.-smoothstep(.55,.95,a)); float t=max(dot(d,uSun),0.); vec3 lit=mix(vec3(.42,.19,.31),vec3(1.25,.58,.38),pow(t,2.2))*(.85+uDawn*.7); c=mix(c,lit*(.55+.75*n2),cl*.62);
      vec2 g=d.xz/(1.+a)*180.; vec2 id=floor(g); float r=h1(id); vec2 f=fract(g)-.5-(h3(id).xy-.5)*.7; float s=smoothstep(.055,.0,length(f))*step(.94,r)*smoothstep(.22,.62,a)*(1.-uDawn)*(1.-cl); c+=vec3(.95,.88,1.)*s*(.35+.65*h1(id+9.))*(.75+.25*sin(uTime*(1.+r*3.)+r*90.)); }
    float az=atan(d.x,-d.z); float ridge=.014+.022*vn(vec2(az*7.,1.))+.010*vn(vec2(az*23.,4.)); if(a<ridge) c=mix(c,sky(normalize(vec3(d.x,.10,d.z)))*vec3(.62,.58,.74),smoothstep(ridge,ridge-.0025,a)*.75);
    if(a<0.) c=sky(normalize(vec3(d.x,.004,d.z)))*.72; o=vec4(c,1.); }`, { depthWrite: false, depthTest: true, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = -10; G.add(m); W.sky = m;
}

/* ---------- the tower ---------- */
const FACADE = `
/* p = point on the wall, n = wall normal, returns colour. hw = half width of this face */
vec3 ambient(vec3 n){ float s=max(dot(normalize(n.xz+1e-4),normalize(uSun.xz)),0.)*(1.-abs(n.y)); return mix(vec3(.17,.105,.13),mix(vec3(.17,.125,.24),vec3(.34,.36,.55),uDawn),n.y*.5+.5)*1.15+vec3(1.05,.46,.26)*s*(.72+uDawn*.8)+vec3(.06,.03,.04); }
float up(float y,float b,float k){ return y<b?0.:exp(-(y-b)/k); }
vec3 roomInside(vec2 cell,vec3 ro,vec3 rd,vec3 id,float power,float far){
  vec3 S=vec3(${CW}*2.,${RH},4.6); ro.x+=mod(cell.x,2.)*${CW}; vec3 t=(mix(vec3(0.),S,step(0.,rd))-ro)/rd; float k=min(min(t.x,t.y),t.z); vec3 h=ro+rd*k;
  vec3 wall=id.x<.30?vec3(.95,.80,.62):id.x<.52?vec3(.93,.60,.46):id.x<.72?vec3(.62,.76,.68):id.x<.86?vec3(.95,.74,.42):vec3(.72,.55,.68);
  vec3 lamp=vec3(S.x*.5,S.y*.92,2.0); float L=1./(.55+.38*dot(h-lamp,h-lamp)); vec3 c=wall;
  if(k==t.z){ vec2 q=h.xy; float art=step(abs(q.x-S.x*(.3+.4*id.y))-.55,0.)*step(abs(q.y-1.85)-.38,0.); c=mix(c,vec3(.32,.22,.30)+.45*id.zxy,art*.8); c*=1.-.45*step(q.y,.9)*step(.25,id.z)*step(abs(q.x-S.x*.5)-1.35,0.); }
  else if(k==t.y) c=rd.y>0.?vec3(1.05):vec3(.42,.27,.2);
  c*=.42+L*2.2; float fig=step(.72,h1(cell+41.)); if(fig>0.){ float z=(1.7-ro.z)/rd.z; if(z>0.&&z<k){ vec2 q=(ro+rd*z).xy-vec2(S.x*(.3+.4*h1(cell+5.)),0.); float b=min(length((q-vec2(0.,1.52))*vec2(1.,.86))-.13,max(abs(q.x)-.21+.05*q.y,abs(q.y-.65)-.68)); c*=mix(.20,1.,smoothstep(0.,.03,b)); } }
  return mix(c,wall*.92,far)*WARM*1.5*power;
}
vec3 facade(vec3 p,vec3 n,float hw,float y0,float face,float namedOn){
  vec3 V=normalize(p-uEye); float dist=length(p-uEye); vec3 T=abs(n.x)>.5?vec3(0.,0.,-sign(n.x)):vec3(sign(n.z),0.,0.); float u=dot(p,T)+hw, v=p.y-y0; vec2 g=vec2(u/${CW},v/${RH}), c=floor(g), f=g-c; vec2 w=fwidth(g)+1e-4;
  vec3 stone=vec3(.70,.54,.44), amb=ambient(n); vec2 a=smoothstep(vec2(.11,.20)-w,vec2(.11,.20)+w,f)*smoothstep(vec2(.11,.12)-w,vec2(.11,.12)+w,1.-f); float win=a.x*a.y;
  float groove=1.-.22*smoothstep(.05+w.y,.0,abs(f.y-.10))*step(w.y,.3); vec3 sp=mix(stone,vec3(.20,.42,.41),step(f.y,.20)*step(.11,f.x)*step(f.x,.89)*.55); vec3 col=sp*amb*groove*(.92+.16*vn(p.xy*.35+p.zz*.35));
  vec3 id=h3(c+face*37.+hw); float nm=named(vec2(c.x,c.y))*namedOn; float quiet=namedOn>.5?.045:.16; float other=step(1.-quiet,id.z)*(.18+.30*id.x)*(1.-nm); float power=nm*(1.05+.28*id.y)+other; power*=1.-.55*step(.93,fract(id.x*7.+uTime*.013))*(1.-nm);
  vec3 R=reflect(V,n); vec3 glass=sky(normalize(vec3(R.x,abs(R.y)*.8+.02,R.z)))*mix(.22,.70,pow(1.-max(dot(-V,n),0.),2.))*vec3(.82,.86,1.)+vec3(.012,.010,.02);
  if(win>0.){ if(power>.02){ vec3 rd=vec3(dot(V,T),V.y,max(dot(V,-n),.02)); vec3 q=roomInside(c,vec3(f*vec2(${CW},${RH}),0.),rd,id,power,smoothstep(60.,170.,dist)); float bl=step(1.-.42*step(.55,h1(c+13.))*h1(c+17.),f.y); q=mix(q,vec3(.62,.40,.24)*power*1.35,bl*.8); float bar=smoothstep(.018+w.x,.018-w.x*.2,abs(f.x-.5))*step(w.x,.2); glass=glass*.35+q*(1.-bar*.8); } col=mix(col,glass,win); }
  /* light spilling from lit windows onto the frame, and floodlights on the setbacks */
  col+=stone*WARM*nm*(1.-win)*.55; return col;
}`;
const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const VS = `out vec3 vP,vN; void main(){ vec4 w=vec4(position,1.);
#ifdef USE_INSTANCING
 w=instanceMatrix*w; vN=normalize(mat3(instanceMatrix)*normal);
#else
 w=modelMatrix*w; vN=normalize(mat3(modelMatrix)*normal);
#endif
 vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*wPos; }`;
/* world-space positions are kept relative to the group so the same tower can be seen from any floor */
const VSg = VS.replace(' vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*wPos;', ` vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*uGroup*w;`).replace(' w=modelMatrix*w; vN=normalize(mat3(modelMatrix)*normal);', ' w=uLocal*w; vN=normalize(mat3(uLocal)*normal);').replace('out vec3 vP,vN;', 'uniform mat4 uGroup,uLocal; out vec3 vP,vN;');
X.uGroup = { value: G.matrixWorld };
const tower = W.tower = new THREE.Group(); G.add(tower);
const place = (geo, x, y, z, mat) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.updateMatrix(); mat.uniforms.uLocal = { value: m.matrix }; m.frustumCulled = false; tower.add(m); return m; };
const FLOOD = `vec3 flood(vec3 p,vec3 n){ float s=0.; float side=step(${(HALF + 1).toFixed(1)}-.5,abs(p.x)); if(p.y>${BASE}.) s+=(1.-side)*.62*up(p.y,${BASE}.,17.)*max(n.z,0.); if(abs(n.x)>.5) s+=.95*up(p.y,226.,15.)*step(abs(p.x),31.)+.95*up(p.y,132.,15.)*step(abs(p.x),43.); s+=.9*up(p.y,${fl(TOP + 2)},12.); return vec3(1.,.56,.27)*s; }`;
{
  /* masses: main shaft and two pairs of shoulders, each a little further back */
  const masses = [[HALF + .6, TOP, 58, 0, 0, 1], [42, 226, 46, -8, 0, 0], [54, 132, 38, -13, 0, 0]];
  for (const [hw, top, d, z, , nm] of masses) {
    const h = top - (BASE - .2), y0 = BASE - .2;
    const m = mk(VSg, FACADE + FLOOD + `in vec3 vP,vN; out vec4 o; uniform float uHw,uNm,uDz; void main(){ vec3 n=normalize(vN); vec3 c; if(n.y>.5) c=vec3(.42,.32,.34)*ambient(n)*.9; else { bool sd=abs(n.x)>.5; float hw=sd?uDz*.5:uHw; vec3 p=vP; if(sd) p.z+=uDz*.5-uHw*0.; vec3 q=vP; if(sd) q.z-=(${z.toFixed(1)}-uDz*.5); else q.x=vP.x; c=facade(q,n,sd?floor(hw/${CW}/2.)*${CW}*2.:floor(uHw/${CW})*${CW},${BASE}.,n.x*3.+n.z*5.+uHw,sd?0.:uNm); vec3 st=vec3(.70,.54,.44); c+=st*flood(vP,n)*(.8); } o=vec4(haze(c,vP,1.),1.); }`, {}, { uHw: { value: nm ? HALF : hw }, uNm: { value: nm }, uDz: { value: d } });
    place(boxGeo(hw * 2, h, d), 0, y0 + h / 2, z - d / 2, m);
  }
  /* low wings beside the entrance hall */
  for (const s of [-1, 1]) { const m = mk(VSg, FACADE + FLOOD + `in vec3 vP,vN; out vec4 o; void main(){ vec3 n=normalize(vN); vec3 c=facade(vP-vec3(${fl(s * 42.6)},0.,-8.),n,12.,0.,n.x*3.+9.,0.); if(n.y>.5) c=vec3(.42,.32,.34)*ambient(n); o=vec4(haze(c,vP,1.),1.); }`); place(boxGeo(23.4, BASE, 44), s * 42.6, BASE / 2, -30, m); }
  /* stone fins: real depth, so the wall comes alive when you fall past it */
  const fins = [], add = (x, z, w, d, y0, y1) => fins.push([x, z, w, d, y0, y1]);
  for (let i = 0; i <= COLS / 2; i++) { const x = -HALF + i * CW * 2, big = i === 0 || i === COLS / 2; add(x, .5, big ? 1.7 : .62, big ? 1.8 : 1.15, BASE, TOP + (big ? 5 : 2.4)); }
  for (const s of [-1, 1]) {
    for (let i = 0; i <= 11; i++) add(s * (HALF + .6), -2 - i * CW * 2, .9, .62, 132, TOP + 2);
    for (let i = 0; i < 3; i++) add(s * (HALF + 2.6 + i * CW * 2), -7.6, .62, 1.0, 0, 226 + 2.4); for (let i = 0; i < 9; i++) add(s * 42, -9 - i * CW * 2, .9, .62, 132, 228);
    for (let i = 0; i < 3; i++) add(s * (43.2 + i * CW * 2), -12.6, .62, 1.0, 0, 134.4); for (let i = 0; i < 8; i++) add(s * 54, -14 - i * CW * 2, .9, .62, 0, 134);
  }
  const g = boxGeo(1, 1, 1), m = mk(VSg, FACADE + FLOOD + `in vec3 vP,vN; out vec4 o; void main(){ vec3 n=normalize(vN); vec3 st=vec3(.76,.60,.49); vec3 c=st*ambient(n)*(.93+.14*vn(vP.xy*.6+vP.z)); c+=st*flood(vP,n)*1.05;
    if(vP.z>-1.&&abs(vP.x)<${(HALF + 1.2).toFixed(1)}){ float r=floor((vP.y-${BASE}.)/${RH}); float q=(vP.x+${HALF.toFixed(2)})/${CW}; if(abs(n.x)>.5){ float k=named(vec2(floor(q+sign(n.x)*.5),r)); c+=st*WARM*k*1.25*smoothstep(1.3,-.3,vP.z); } else { float k=max(named(vec2(floor(q+.45),r)),named(vec2(floor(q-.45),r))); c+=st*WARM*k*.16; } }
    float j=smoothstep(.05,.0,abs(fract((vP.y-${BASE}.)/${RH * 2}.)-.5)*${(RH * 2).toFixed(1)}-.02); c*=1.-.18*j*step(length(vP-uEye),90.); o=vec4(haze(c,vP,1.),1.); }`.replace(`/${RH * 2}.)`, `/${(RH * 2).toFixed(1)})`));
  m.uniforms.uLocal = { value: new THREE.Matrix4() };
  const im = new THREE.InstancedMesh(g, m, fins.length), M4 = new THREE.Matrix4(); fins.forEach(([x, z, w, d, y0, y1], i) => im.setMatrixAt(i, M4.makeScale(w, y1 - y0, d).setPosition(x, (y0 + y1) / 2, z))); im.frustumCulled = false; tower.add(im);
}

/* ---------- the top: still being built ---------- */
{
  const B = []; const bar = (a, b, w = .5, k = 0) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b), L = A.distanceTo(D), m = new THREE.Matrix4().compose(A.clone().add(D).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().sub(A).normalize()), new THREE.Vector3(w, L, w)); B.push([m, k]); };
  const Y = TOP, tiers = [[24, 15, 2], [17, 15, 1], [10.5, 17, 0]]; let y = Y;
  const slab = (hx, hz, yy, t, k) => B.push([new THREE.Matrix4().makeScale(hx * 2, t, hz * 2).setPosition(0, yy, -29), k]);
  slab(HALF + 1.2, 30, Y + .6, 1.6, 1);
  tiers.forEach(([h, H, done], i) => {
    const n = 5 - i, z0 = -29; slab(h, h, y + 1.2, .5, 1);
    if (done === 2) { slab(h - .8, h - .8, y + H / 2, H, 1); for (let a = 0; a <= 8; a++) for (const s of [-1, 1]) { const t = -h + 2 * h * a / 8; bar([t, y, z0 + s * h], [t, y + H + 1.5, z0 + s * h], 1.0, 1); bar([s * h, y, z0 + t], [s * h, y + H + 1.5, z0 + t], 1.0, 1); } }
    else for (let a = 0; a <= n; a++) for (let b = 0; b <= n; b++) { const x = -h + 2 * h * a / n, z = z0 - h + 2 * h * b / n; if (a % n && b % n && i < 2) continue; const top = y + H * (done ? 1 : .55 + .45 * (((a * 7 + b * 5) % 4) / 3)); bar([x, y, z], [x, top, z], .55); }
    if (done !== 2) for (const f of done ? [.5, 1] : [.55]) for (let a = 0; a <= n; a++) { const t = -h + 2 * h * a / n; if (done || a < n) { bar([-h, y + H * f, z0 + t], [h, y + H * f, z0 + t], .42); bar([t, y + H * f, z0 - h], [t, y + H * f, z0 + h], .42); } }
    y += H;
  });
  /* the crane */
  const cx = 9.5, cz = -25, ct = Y + 78; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bar([cx + a, Y, cz + b], [cx + a, ct, cz + b], .28, 2);
  for (let i = 0; i < 26; i++) { const y0 = Y + i * 3, s = i % 2 ? 1 : -1; bar([cx - s, y0, cz + 1], [cx + s, y0 + 3, cz + 1], .16, 2); bar([cx + 1, y0, cz - s], [cx + 1, y0 + 3, cz + s], .16, 2); }
  const J = new THREE.Vector3(-.93, 0, .37), jib = (t, up = 0, o = 0) => [cx + J.x * t - J.z * o, ct + up, cz + J.z * t + J.x * o];
  for (const o of [-.9, .9]) bar(jib(-16, 0, o), jib(46, 0, o), .26, 2); bar(jib(-14, 2.2), jib(45, 1.6), .26, 2); for (let t = -14; t < 45; t += 3) { bar(jib(t, 0, -.9), jib(t + 1.5, 2, 0), .13, 2); bar(jib(t + 1.5, 2, 0), jib(t + 3, 0, .9), .13, 2); }
  bar([cx, ct, cz], [cx, ct + 9, cz], .5, 2); bar([cx, ct + 9, cz], jib(38, 1.7), .10, 2); bar([cx, ct + 9, cz], jib(-15, 1), .10, 2); B.push([new THREE.Matrix4().makeScale(3, 3.4, 3).setPosition(...jib(-14, -1.4)), 2]); bar(jib(27), jib(27, -31), .08, 2); B.push([new THREE.Matrix4().makeScale(6.5, .5, .5).setPosition(...jib(27, -31.5)), 0]);
  W.lamp = new THREE.Vector3(0, Y + 34.5, -29);
  const m = mk(VSg.replace('out vec3 vP,vN;', 'in float aK; flat out float vK; out vec3 vP,vN;').replace('void main(){', 'void main(){ vK=aK;'), FACADE + `in vec3 vP,vN; flat in float vK; out vec4 o; uniform vec3 uLamp; uniform float uDream; void main(){ vec3 n=normalize(vN); vec3 a=vK<.5?vec3(.34,.20,.20):vK<1.5?vec3(.70,.54,.44):vec3(.72,.32,.20); vec3 c=a*ambient(n); vec3 L=uLamp-vP; float d=dot(L,L); c+=a*vec3(1.,.62,.30)*max(dot(n,normalize(L)),0.)*150./(d+16.)*(1.+uDream*3.); if(vK>.5&&vK<1.5&&n.y<.5) c+=a*vec3(1.,.56,.27)*.75*exp(-(vP.y-${fl(TOP)})/9.); o=vec4(haze(c,vP,1.),1.); }`, {}, { uLamp: { value: W.lamp }, uDream: { value: 0 } });
  m.uniforms.uLocal = { value: new THREE.Matrix4() }; W.crown = m.uniforms;
  const g = boxGeo(1, 1, 1); g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(B.map(b => b[1])), 1)); const im = new THREE.InstancedMesh(g, m, B.length); B.forEach((b, i) => im.setMatrixAt(i, b[0])); im.frustumCulled = false; tower.add(im);
}

/* ---------- shoreline, city, sea ---------- */
const shore = x => 66 + Math.min(1, (x / 760) ** 2) * 560;
{
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, N = E.phone ? 620 : 1150, list = [];
  while (list.length < N) {
    const x = (rnd() * 2 - 1) * 1500, d = 26 + rnd() ** 1.6 * 1150, z = shore(x) - d; if (Math.abs(x) < 112 && z > -150) continue;
    const core = Math.exp(-((Math.abs(x) - 330) ** 2) / 90000), h = (14 + rnd() ** 2.6 * 95 * (.45 + core)) * (d < 90 ? .55 : 1) * (Math.abs(x) < 230 ? .72 : 1), w = 13 + rnd() * 20, q = 13 + rnd() * 18;
    list.push([x, z, w, h, q]); if (h > 40 && rnd() < .75) list.push([x, z, w * .66, h * 1.16, q * .66]); if (h > 62 && rnd() < .7) list.push([x, z, w * .34, h * 1.30, q * .34]); if (h > 74 && rnd() < .5) list.push([x, z, .9, h * 1.62, .9]);
  }
  const m = mk(VSg.replace('out vec3 vP,vN;', 'flat out float vI; out vec3 vP,vN;').replace('void main(){', 'void main(){ vI=float(gl_InstanceID);'), FACADE + `in vec3 vP,vN; flat in float vI; out vec4 o; void main(){ vec3 n=normalize(vN); vec3 id=h3(vec2(vI,7.)); vec3 a=mix(vec3(.50,.38,.40),vec3(.62,.46,.38),id.x)*(.7+.4*id.y); vec3 c=a*ambient(n); if(n.y<.5){ float u=abs(n.x)>.5?vP.z:vP.x; vec2 g=vec2(u/3.1+id.z*7.,vP.y/3.4),k=floor(g),f=g-k,w=fwidth(g); float fade=1.-smoothstep(.35,1.1,max(w.x,w.y)); float on=step(.90-.13*id.y*id.x,h1(k+vI)); vec2 r=smoothstep(vec2(.26,.36)-w,vec2(.26,.36)+w,f)*smoothstep(vec2(.26,.20)-w,vec2(.26,.20)+w,1.-f); float q=r.x*r.y; vec3 lc=mix(WARM,vec3(1.,.80,.56),h1(k*3.+vI))*(.22+.62*h1(k+vI*2.)); c=mix(c,mix(c*.62,lc,on),q*fade)+(1.-fade)*WARM*.04; c*=.80+.20*smoothstep(0.,30.,vP.y); } o=vec4(haze(c,vP,1.55),1.); }`);
  m.uniforms.uLocal = { value: new THREE.Matrix4() };
  const im = W.city = new THREE.InstancedMesh(boxGeo(1, 1, 1), m, list.length), M4 = new THREE.Matrix4(); list.forEach(([x, z, w, h, d], i) => im.setMatrixAt(i, M4.makeScale(w, h, d).setPosition(x, h / 2 - 2, z))); im.frustumCulled = false; G.add(im);
  /* land under the city */
  const sh = [], N2 = 60; for (let i = 0; i <= N2; i++) { const x = -1700 + 3400 * i / N2; sh.push(x, -.9, shore(x) - 2.6, x * 3, -.9, -5200); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sh), 3)); const ix = []; for (let i = 0; i < N2; i++) { const a = i * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } lg.setIndex(ix);
  const lm = mk(`uniform mat4 uGroup; out vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*uGroup*vec4(position,1.); }`, `in vec3 vP; out vec4 o; void main(){ vec3 c=vec3(.10,.065,.085)*(1.+uDawn)+WARM*.05*vn(vP.xz*.03); o=vec4(haze(c,vP,1.4),1.); }`, { side: THREE.DoubleSide }); const land = new THREE.Mesh(lg, lm); land.frustumCulled = false; G.add(land);
  /* the string of lights along the bay */
  const L = [], C = []; for (let x = -1100; x <= 1100; ) { const z = shore(x) - 3, z2 = shore(x + 1) - 3; if (Math.abs(x) > 46) { L.push(x, 5.2, z); C.push(1); } const step = (Math.abs(x) < 60 ? 17 : 13) / Math.hypot(1, z2 - z); x += step; }
  { const st = 9; for (let i = 0; i < 260; i++) { const x = (rnd() * 2 - 1) * 1200, z = shore(x) - 14 - rnd() * 60; if (Math.abs(x) < 110) continue; L.push(x, 3 + rnd() * 7, z); C.push(.35 + rnd() * .4); } }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(L), 3)); pg.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(C), 1));
  const pm = mk(`uniform mat4 uGroup; uniform vec3 uEye; uniform vec2 uRes; in float aP; out float vF; void main(){ gl_Position=projectionMatrix*viewMatrix*uGroup*vec4(position,1.); float d=gl_Position.w; float s=2.6*uRes.y*abs(projectionMatrix[1][1])*.5/max(d,1.); gl_PointSize=clamp(s,2.2,60.); vF=aP*min(1.,s/2.2)*exp(-d*.00042); }`, `in float vF; out vec4 o; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=exp(-r*r*7.)-.0009; o=vec4(vec3(1.,.68,.36)*max(a,0.)*vF*3.4,1.); }`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, { uRes: U.uRes }); const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; G.add(pts); W.lights = pts;
  /* the bay: sky and tower mirrored in small waves */
  const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2);
  const sm = mk(`uniform mat4 uGroup; out vec3 vP; void main(){ vP=vec3(position.x*5200.,-2.2,position.z*3200.+1600.+20.); gl_Position=projectionMatrix*viewMatrix*uGroup*vec4(vP,1.); }`, FACADE + `in vec3 vP; out vec4 o;
  float wv(vec2 p){ float t=uTime; return vn(p*.11+vec2(t*.10,-t*.16))*.9+vn(p*.29+vec2(-t*.22,-t*.30))*.42+vn(p*.83+vec2(t*.36,-t*.50))*.17; }
  void main(){ float sh=66.+min(1.,(vP.x/760.)*(vP.x/760.))*560.; if(vP.z<sh-2.6) discard; vec3 V=vP-uEye; float d=length(V); V/=d; float e=.35+d*.004; vec2 p=vP.xz; float a=wv(p),b=wv(p+vec2(e,0.)),c=wv(p+vec2(0.,e)); float k=1.15/(1.+d*.0032); vec3 n=normalize(vec3((a-b)/e*k,1.,(a-c)/e*k)); vec3 R=reflect(V,n); R.y=abs(R.y);
    vec3 r=sky(normalize(vec3(R.x,R.y+.01,R.z))); float fr=.03+.97*pow(1.-max(dot(-V,n),0.),4.2);
    float t=(1.-vP.z)/min(R.z,-.0001); vec3 q=vP+R*t; if(R.z<0.){ float w=step(abs(q.x),${(HALF + .6).toFixed(1)}); vec2 g=vec2((q.x+${HALF.toFixed(2)})/${CW * COLS}.,(q.y-${BASE}.)/${(RH * ROWS).toFixed(1)}); vec3 body=vec3(.17,.105,.145)*(1.+uDawn); float sho=step(abs(q.x),42.)*step(q.y,226.)+step(abs(q.x),54.)*step(q.y,132.); if(w*step(q.y,${fl(TOP)})>0.||sho>0.) r=mix(r,body,.86);
      if(w>0.&&g.y>0.&&g.y<1.){ vec4 s=texture(tSoft,g); r+=WARM*1.55*s.r*smoothstep(0.,.06,uLit*1.12-s.g/max(s.r,.05)-.04); } r+=vec3(1.,.62,.32)*2.0*exp(-max(q.y-6.,0.)/5.)*smoothstep(46.,18.,abs(q.x)); r+=vec3(1.,.60,.30)*.75*exp(-abs(q.y-5.)/2.6)*step(46.,abs(q.x))*smoothstep(700.,40.,abs(q.x)); }
    vec3 deep=mix(vec3(.030,.030,.062),vec3(.07,.10,.16),uDawn); vec3 col=mix(deep,r,clamp(fr*1.12+.10,0.,1.)); col*=mix(1.,.86,smoothstep(.5,.0,a)); float f=1.-exp(-d*.00055); o=vec4(mix(col,sky(normalize(vec3(V.x,.012,V.z)))*.86,f*f),1.); }`.replace(`/${CW * COLS}.,`, `/${(CW * COLS).toFixed(1)},`)); const sea = W.sea = new THREE.Mesh(sg, sm); sea.frustumCulled = false; G.add(sea);
}

/* small soft glows: the lamp on the unfinished floor, the crane's beacon */
{
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([W.lamp.x, W.lamp.y, W.lamp.z + 12, 9.5, TOP + 88, -25, -33, TOP + 79, -8]), 3)); g.setAttribute('aC', new THREE.BufferAttribute(new Float32Array([1, .62, .3, 26, 1, .25, .18, 7, 1, .25, .18, 5]), 4));
  const m = mk(`uniform mat4 uGroup; uniform vec2 uRes; uniform float uTime,uDream; in vec4 aC; out vec3 vC; void main(){ gl_Position=projectionMatrix*viewMatrix*uGroup*vec4(position,1.); float w=aC.w>20.?1.+uDream*2.:.25+.75*smoothstep(.3,1.,sin(uTime*2.2)); vC=aC.rgb*w; gl_PointSize=clamp(aC.w*(aC.w>20.?1.+uDream*1.4:1.)*uRes.y*abs(projectionMatrix[1][1])*.5/gl_Position.w,3.,420.); }`, `in vec3 vC; out vec4 o; void main(){ float r=length(gl_PointCoord-.5)*2.; o=vec4(vC*(exp(-r*r*26.)*3.+exp(-r*r*5.)*.20*(1.-r))*step(r,1.),1.); }`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, { uRes: U.uRes, uDream: W.crown.uDream }); const p = new THREE.Points(g, m); p.frustumCulled = false; tower.add(p);
}

/** Put the outside where this floor needs it: height above the street, and which way the window faces. */
W.setView = ({ height = 0, yaw = 0, tower: show = true, dawn } = {}) => { G.position.set(0, -height, 0); G.rotation.y = yaw; if (yaw) G.position.set(0, -height, 0); tower.visible = show; X.uRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationY(-yaw)); G.updateMatrixWorld(true); X.uGroup.value = G.matrixWorld; if (dawn !== undefined) X.uDawn.value = dawn; };
W.update = cam => { X.uEye.value.copy(cam.position).applyMatrix4(new THREE.Matrix4().copy(G.matrixWorld).invert()); };
W.shore = shore;
}
