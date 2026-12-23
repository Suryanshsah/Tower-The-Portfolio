/* Things that move or change inside the baked rooms. One function per room. */
'use strict';
TOWER.live = {};
{
const E = TOWER.engine, J = TOWER.journey, C = window.CONTENT, L = TOWER.live, F = TOWER.floors, V3 = THREE.Vector3, PI = Math.PI, TAU = PI * 2;
const INK = '#2b1a30', CREAM = '#fbeedd', CORAL = '#e2876d', TEAL = '#2c7d78', MUST = '#e4b45c', PLUM = '#5a3560';
const BIG = (w, s) => `${w} ${s}px "Big Shoulders Display", Impact, sans-serif`, TXT = (w, s) => `${w} ${s}px Mukta, "Segoe UI", sans-serif`, MONO = s => `${s}px ui-monospace, "Cascadia Mono", Consolas, monospace`;
const filled = a => (a || []).filter(x => x && (x.title || x.src || x.file || x.link));
L.filled = filled;

const rr = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) { g.roundRect(x, y, w, h, r); return; } /* older phones */ r = Math.min(r, w / 2, h / 2); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
/* sunrise wallpaper, used on several screens */
const sunrise = L.sunrise = (g, w, h, k = .35, sun = true) => {
  const s = g.createLinearGradient(0, 0, 0, h); const m = (a, b) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], k))).join()})`; s.addColorStop(0, m([58, 42, 88], [96, 128, 170])); s.addColorStop(.45, m([140, 78, 114], [226, 150, 142])); s.addColorStop(.72, m([229, 138, 111], [255, 200, 140])); g.fillStyle = s; g.fillRect(0, 0, w, h);
  if (sun) { const cy = h * (.86 - k * .30), r = h * .19; g.save(); g.translate(w / 2, cy); g.fillStyle = 'rgba(255,226,178,.34)'; for (let i = 0; i < 15; i++) { const a = PI + PI * (i + .5) / 15, d = PI / 15 * .27; g.beginPath(); g.arc(0, 0, r * 1.22, a - d, a + d); g.arc(0, 0, r * (i % 2 ? 2.0 : 2.45), a + d, a - d, true); g.fill(); } g.fillStyle = '#ffe3b0'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore(); }
  const y = h * .84; const q = g.createLinearGradient(0, y, 0, h); q.addColorStop(0, m([112, 62, 98], [178, 122, 128])); q.addColorStop(1, m([48, 32, 66], [84, 80, 116])); g.fillStyle = q; g.fillRect(0, y, w, h - y);
};
/* an empty place, drawn so it looks intended */
const slot = (g, x, y, w, h, p, i, col = INK) => {
  g.save(); if (p && p.title) { g.fillStyle = [CORAL, TEAL, MUST, PLUM][i % 4]; rr(g, x, y, w, h, 10); g.fill(); if (p.img) { g.save(); rr(g, x, y, w, h * .74, 10); g.clip(); const im = p.img, s = Math.max(w / im.width, h * .74 / im.height); g.drawImage(im, x + (w - im.width * s) / 2, y, im.width * s, im.height * s); g.restore(); } g.fillStyle = CREAM; g.font = TXT(600, Math.max(15, h * .11)); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(p.title, x + 12, y + h * .87, w - 24); }
  else { g.globalAlpha = .5; g.strokeStyle = col; g.lineWidth = 2; g.setLineDash([9, 7]); rr(g, x + 1, y + 1, w - 2, h - 2, 10); g.stroke(); g.setLineDash([]); g.globalAlpha = .38; g.beginPath(); const cx = x + w / 2, cy = y + h / 2; g.moveTo(cx - 11, cy); g.lineTo(cx + 11, cy); g.moveTo(cx, cy - 11); g.lineTo(cx, cy + 11); g.stroke(); } g.restore();
};
/* addresses typed into content.js: spaces and backslashes in file names are fine, and links may leave out https:// */
const tidy = u => String(u == null ? '' : u).trim().replace(/\\/g, '/');
L.file = u => { u = tidy(u); if (/^https?:\/\//i.test(u)) return u; if (!u || /^[a-z][\w+.-]*:/i.test(u)) return ''; try { u = decodeURI(u); } catch (e) { /* keep it as typed */ } return encodeURI(u).replace(/#/g, '%23').replace(/\?/g, '%3F'); };
L.link = u => { u = tidy(u); if (/^(https?:\/\/|mailto:)/i.test(u)) return u; if (!u || /^[a-z][\w+.-]*:(?!\d)/i.test(u)) return '#'; return 'https://' + u.replace(/^\/+/, ''); };
/* When index.html is opened by double-click, browsers show pictures but do not let a page paint them onto 3D surfaces.
   The 3D screens then keep a plain card; the lists and the big viewer still show the picture. Online, both do. */
const picture = (src, ok) => { const im = new Image(); im.onload = () => { try { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 1; g.drawImage(im, 0, 0, 1, 1); g.getImageData(0, 0, 1, 1); } catch (e) { return; } ok(im); }; im.src = L.file(src); };
/* project pictures are loaded once and shared by the screens */
for (const k of ['frontend', 'backend', 'fullstack', 'opencv']) for (const p of C[k].projects) if (p.image) picture(p.image, im => { p.img = im; L.repaint && L.repaint(k); });

/* ---------- glass ---------- */
const clearGlass = st => E.shader(`out vec3 vW,vN; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`,
  `precision highp float; in vec3 vW,vN; out vec4 o; uniform samplerCube tEnv; uniform mat3 uToStage; void main(){ vec3 V=normalize(cameraPosition-vW),N=normalize(vN); if(dot(N,V)<0.) N=-N; float f=.05+.95*pow(1.-dot(N,V),5.); vec3 r=textureLod(tEnv,uToStage*reflect(-V,N),.8).rgb; o=vec4(r*f*.8+vec3(.006,.010,.010),f*.55+.05); }`,
  { tEnv: st.env, uToStage: st.toStage }, { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
/* sliding doors of ribbed glass at the entrance to every room */
function roomDoor(st) {
  const a = st.anchors.door; if (!a) return; const w = .72, h = 2.27, brass = E.solid(st, '#b98f4a', { metal: 1, gloss: .7 }), gl = E.shader(`out vec2 vUv; out vec3 vW,vN; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    `precision highp float; in vec2 vUv; in vec3 vW,vN; out vec4 o; uniform samplerCube tEnv; uniform mat3 uToStage; uniform vec3 uEnvPos,uBoxLo,uBoxHi; uniform float uGain; void main(){ vec3 V=normalize(vW-cameraPosition),N=normalize(vN); float x=vUv.x*17.,f=fract(x)*2.-1.; vec3 T=normalize(cross(vec3(0.,1.,0.),N)); vec3 d=normalize(V+T*f*.42); vec3 ps=uToStage*vW,rs=uToStage*d; if(rs.z<0.) ps.z=min(ps.z,uBoxHi.z-.01); vec3 t1=(uBoxHi-ps)/rs,t2=(uBoxLo-ps)/rs,tm=max(t1,t2); float k=min(min(tm.x,tm.y),tm.z); vec3 c=textureLod(tEnv,rs.z<0.?ps+rs*k-uEnvPos:rs,1.1).rgb; c*=mix(.62,1.,1.-f*f*.8); float e=smoothstep(.86,1.,abs(f)); c=c*(1.-e*.35)+vec3(1.,.86,.66)*(.015+.10*pow(max(0.,1.-abs(f-.35)*3.),3.)); o=vec4(c*vec3(.94,.98,.95)*uGain*1.05,1.); }`,
    { tEnv: st.env, uToStage: st.toStage, uEnvPos: st.envPos, uBoxLo: st.baseU.uBoxLo, uBoxHi: st.baseU.uBoxHi, uGain: st.gain }, { side: THREE.DoubleSide });
  const leaf = s => { const g = new THREE.Group(), bar = (x, y, bw, bh, d = .045) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d), brass); m.position.set(x, y, 0); g.add(m); return m; }; bar(-w / 2 + .02, 0, .04, h); bar(w / 2 - .02, 0, .04, h); bar(0, h / 2 - .03, w, .06); bar(0, -h / 2 + .05, w, .10); bar(0, -.35, w, .022, .05); const k = bar(-s * (w / 2 - .075), -.02, .018, .46, .018); k.position.z = .05; const p = new THREE.Mesh(new THREE.PlaneGeometry(w - .06, h - .1), gl); g.add(p); a.add(g); return g; };
  const l = leaf(-1), r = leaf(1); st.doorOpen = 0; st.updates.push(() => { l.position.x = -w / 2 - st.doorOpen * .70; r.position.x = w / 2 + st.doorOpen * .70; });
}
/* many tiny indicator lights */
function lamps(st, name = 'led', size = .011) {
  const P = st.points[name]; if (!P) return null; const n = P.length, pos = new Float32Array(n * 3), d = new Float32Array(n * 2); P.forEach((p, i) => { pos.set(p.slice(0, 3), i * 3); d[i * 2] = p[3]; d[i * 2 + 1] = p[4]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.BufferAttribute(d, 2));
  const m = E.shader(`in vec2 aD; uniform vec2 uRes; uniform float uTime,uPulse,uSize; out vec3 vC; void main(){ vec4 v=viewMatrix*modelMatrix*vec4(position,1.); gl_Position=projectionMatrix*v; float s=uSize*uRes.y*projectionMatrix[1][1]*.5/gl_Position.w; gl_PointSize=clamp(s,1.6,46.); float r=aD.y; float b=step(.35+.4*r,fract(uTime*(.35+2.1*r)+r*17.)); float k=aD.x<.5?.35+.65*b:aD.x<1.5?.55+.45*sin(uTime*(1.+r*2.)+r*40.):.25+.75*step(.8,fract(uTime*.7+r)); float w=exp(-pow((-position.z-uPulse)*1.5,2.)); vC=(aD.x<.5?vec3(.36,1.,.72):aD.x<1.5?vec3(1.,.66,.26):vec3(1.,.34,.26))*(k*1.9+w*7.)*min(1.,s/1.6+.35); }`,
    `precision highp float; in vec3 vC; out vec4 o; void main(){ float r=length(gl_PointCoord-.5)*2.; o=vec4(vC*(smoothstep(.62,.35,r)+.22*exp(-r*r*4.)*(1.-r)),1.); if(r>1.) discard; }`, { uRes: TOWER.uniforms.uRes, uTime: TOWER.uniforms.uTime, uPulse: { value: -99 }, uSize: { value: size } }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const p = new THREE.Points(g, m); p.frustumCulled = false; st.root.add(p); return m.uniforms;
}
const glowDot = (st, col, size) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3)); const m = E.shader(`uniform vec2 uRes; uniform float uS; void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=clamp(uS*uRes.y*projectionMatrix[1][1]*.5/gl_Position.w,2.,300.); }`, `precision highp float; out vec4 o; uniform vec3 uC; uniform float uK; void main(){ float r=length(gl_PointCoord-.5)*2.; o=vec4(uC*uK*(exp(-r*r*30.)*4.+exp(-r*r*5.)*.35*(1.-r))*step(r,1.),1.); }`, { uRes: TOWER.uniforms.uRes, uS: { value: size }, uC: { value: new THREE.Color(col) }, uK: { value: 1 } }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); const p = new THREE.Points(g, m); p.frustumCulled = false; st.root.add(p); return p; };
const begin = st => { st.updates = []; roomDoor(st); };

/* ---------- street ---------- */
/* the clipped bushes by the door: small leaves over the round shapes that were lit in Blender */
function bush(st, x, y, z, r) {
  let seed = 7919 + Math.round(x * 97); const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const P = [], N = [], D = [], I = [], dir = new V3(), side = new V3(), p = new V3(), q = new V3();
  const leaf = (at, n, s) => {
    dir.set(rnd() - .5, rnd() - .5, rnd() - .5).cross(n).normalize(); side.crossVectors(n, dir); const lift = .15 + rnd() * .75; dir.multiplyScalar(Math.cos(lift)).addScaledVector(n, Math.sin(lift));
    const k = P.length / 3, tint = rnd(), w = s * .27; for (const [l, o, d] of [[0, 0, 0], [.52, w, .75], [1, 0, 1], [.52, -w, .75]]) { q.copy(at).addScaledVector(dir, s * l).addScaledVector(side, o); P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); D.push(d, tint); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let i = 0, m = 1900; i < m; i++) { const h = 1 - 2 * (i + .5) / m, a = i * 2.39996; const n = new V3(Math.cos(a) * Math.sqrt(1 - h * h), h, Math.sin(a) * Math.sqrt(1 - h * h)); p.copy(n).multiplyScalar(r * (.93 + rnd() * .07)); p.y += y; leaf(p, n, .05 + rnd() * .03); }
  for (let i = 0; i < 420; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * .37, n = new V3(Math.cos(a) * .55, .8, Math.sin(a) * .55).normalize(); p.set(Math.cos(a) * d, .70 + (1 - d / .4) * .05, Math.sin(a) * d); leaf(p, n, .07 + rnd() * .04); }
  const g = new THREE.BufferGeometry(), f = (n, A, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(A), k)); f('position', P, 3); f('aN', N, 3); f('aD', D, 2); g.setIndex(new THREE.BufferAttribute(new Uint16Array(I), 1));
  const m = new THREE.Mesh(g, E.shader(`in vec3 aN; in vec2 aD; out vec3 vN; out vec2 vD; void main(){ vN=aN; vD=aD; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    `precision highp float; in vec3 vN; in vec2 vD; out vec4 o; void main(){ vec3 n=normalize(vN); float up=n.y*.5+.5; vec3 g=mix(vec3(.030,.105,.040),vec3(.105,.250,.060),vD.y); vec3 l=mix(vec3(.30,.20,.24),vec3(2.5,1.75,1.0),pow(up,1.8)); o=vec4(g*l*mix(.28,1.12,vD.x),1.); }`, {}, { side: THREE.DoubleSide }));
  m.position.set(x, 0, z); st.root.add(m);
}
L.plaza = st => { for (const s of [-1, 1]) bush(st, s * 3.3, 1.02, 4.8, .31);  st.updates = []; st.emit.static.material.uniforms.uPower.value = .62; const m = clearGlass(st); for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.86), m); p.position.set(s * .675, 1.5, 0); st.nodes[s < 0 ? 'sdoorL' : 'sdoorR'].add(p); } };

/* ---------- lobby and the receptionist ---------- */
L.lobby = st => {
  st.updates = []; st.emit.static.material.uniforms.uPower.value = .5; const N = st.nodes, head = N.host_head, face = E.panel(st, 'host_face', 300, 190, { power: 1.6, lift: .002, clear: true }); face.mesh.material.uniforms.uGain = { value: 1 }; st.root.updateWorldMatrix(true, true); head.attach(st.anchors.host_face);
  const me = L.host = { talk: 0, mood: 'calm', look: 0, blink: 2, wave: 0 }; let last = '', mouth = 0, bt = 0;
  const base = {}; for (const k of ['host_head', 'host_body', 'host_armL', 'host_armR']) base[k] = N[k].position.clone();
  st.updates.push((dt, t) => {
    me.talk = Math.max(0, me.talk - dt); bt -= dt; if (bt < -.13) bt = 2 + Math.random() * 3.5; const near = J.place === 'host', yaw = near ? J.ptr.x * .30 - .06 : clamp(Math.atan2(J.cam.p.x - 0, J.cam.p.z + 8.5), -.9, .9);
    me.look = damp(me.look, yaw, 4, dt); head.rotation.y = me.look; head.rotation.x = damp(head.rotation.x, near ? J.ptr.y * .14 : 0, 4, dt) ; head.rotation.z = Math.sin(t * .8) * .02 + (me.talk > 0 ? Math.sin(t * 5.2) * .025 : 0); head.position.y = base.host_head.y + Math.sin(t * 1.6) * .004 + (me.talk > 0 ? Math.abs(Math.sin(t * 7)) * .006 : 0); N.host_body.rotation.y = me.look * .25; N.host_body.position.y = base.host_body.y + Math.sin(t * 1.6) * .003;
    me.wave = Math.max(0, me.wave - dt); const w = smooth(0, .35, me.wave) * smooth(2.4, 2.0, me.wave); N.host_armR.rotation.x = -w * 1.7 + (me.talk > 0 ? Math.sin(t * 3.1) * .10 : 0); N.host_armR.rotation.z = w * (.45 + Math.sin(t * 11) * .28); N.host_armL.rotation.x = me.talk > 0 ? Math.sin(t * 2.7 + 1) * .10 : 0;
    mouth = me.talk > 0 ? .35 + .65 * Math.abs(Math.sin(t * 13) * Math.sin(t * 7.3)) : 0; const ex = Math.round(clamp(me.look * 26, -20, 20)), closed = bt < 0, key = [ex, closed, Math.round(mouth * 8), me.mood].join(); if (key === last) return; last = key;
    const g = face.ctx; g.clearRect(0, 0, 300, 190); g.fillStyle = '#ffd9a0'; g.strokeStyle = '#ffd9a0'; g.lineWidth = 9; g.lineCap = 'round';
    for (const s of [-1, 1]) { const x = 150 + s * 56 + ex, y = 78; if (closed) { g.beginPath(); g.moveTo(x - 17, y + 4); g.lineTo(x + 17, y + 4); g.stroke(); } else if (me.mood === 'happy') { g.beginPath(); g.arc(x, y + 14, 20, PI * 1.12, PI * 1.88); g.stroke(); } else { g.beginPath(); g.ellipse(x, y, 15, 22, 0, 0, TAU); g.fill(); } }
    g.beginPath(); if (mouth > .05) { g.ellipse(150 + ex * .7, 134, 22, 4 + mouth * 15, 0, 0, TAU); g.fill(); } else { g.arc(150 + ex * .7, 118, 24, PI * .18, PI * .82); g.stroke(); } face.show();
  });
  /* the board on the left wall */
  const b = E.panel(st, 'directory', 830, 950, { power: .92 }), g = b.ctx; L.board = () => {
    g.fillStyle = '#f6e6d0'; g.fillRect(0, 0, 830, 950); g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = BIG(800, 92); g.fillText('Suryansh', 64, 128); g.font = TXT(500, 34); g.fillStyle = '#7b4f57'; g.fillText('What is on each floor', 66, 182); g.fillStyle = INK; g.fillRect(64, 214, 702, 3);
    [...F].reverse().forEach((f, i) => { const y = 286 + i * 82; g.globalAlpha = f.key === 'dream' ? .62 : 1; g.fillStyle = f.key === 'lobby' ? CORAL : INK; g.font = BIG(700, 60); g.fillText(f.n, 66, y); g.font = TXT(600, 44); g.fillText(f.name, 158, y - 3); if (f.key === 'dream') { g.font = TXT(400, 30); g.textAlign = 'right'; g.fillText('not open yet', 764, y - 5); g.textAlign = 'left'; } if (f.key === 'lobby') { g.font = TXT(400, 30); g.textAlign = 'right'; g.fillText('you are here', 764, y - 5); g.textAlign = 'left'; } g.globalAlpha = .22; g.fillStyle = INK; g.fillRect(64, y + 22, 702, 1.5); g.globalAlpha = 1; }); b.show(); }; L.board();
};

/* ---------- lift ---------- */
L.cabin = st => {
  st.updates = []; const lift = J.lift, d = E.panel(st, 'display', 640, 164, { power: 1.7 }), lab = E.panel(st, 'labels', 280, 1164, { clear: true, power: .5 }), g = lab.ctx; g.clearRect(0, 0, 280, 1164); g.fillStyle = INK; g.textBaseline = 'middle'; g.textAlign = 'left';
  F.forEach((f, i) => { const y = 1164 - 85 + 15 - (i * 142 + (i === 7 ? 30 : 0)); g.fillStyle = '#1c0e18'; g.font = BIG(800, 60); g.fillText(f.short, 4, y, 272); }); lab.show();
  if (E.phone === false) E.addMirror(st, st.nodes.floor, 0, .55);
  let key = ''; const rings = [], dream = st.emit.dream; for (let i = 0; i < 8; i++) { const m = st.emit['ring' + i]; m.material.uniforms.uPower = { value: 0 }; rings.push({ u: m.material.uniforms.uPower, k: 0, hover: 0 }); } L.rings = rings; dream.material.uniforms.uPower = { value: 0 };
  /* a sliver of passing floors, seen between the doors */
  const gap = new THREE.Mesh(new THREE.PlaneGeometry(.012, 2.18), E.shader(`out vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, `precision highp float; in vec2 vUv; out vec4 o; uniform float uY,uK; void main(){ float p=fract(vUv.y*.7+uY); o=vec4(vec3(1.,.74,.45)*(.05+3.2*smoothstep(.0,.05,p)*smoothstep(.62,.5,p))*uK,1.); }`, { uY: { value: 0 }, uK: { value: 0 } })); gap.position.set(0, 1.1, .072); st.root.add(gap);
  st.updates.push((dt, t) => {
    rings.forEach((r, i) => { const want = lift.target === i ? (i === 7 && lift.dreaming ? 1 + Math.sin(t * 30) * .3 : 1) : r.hover ? .45 : (J.place === 'cabin' && i === J.floor ? .28 : 0); r.k = damp(r.k, want, 14, dt); r.u.value = r.k * 620; });
    dream.material.uniforms.uPower.value = lift.dream * lift.dream * 2600; st.emit.static.material.uniforms.uPower.value = 1 - lift.dream * .70; st.gain.value = 1 - lift.dream * .4 + (lift.moving ? Math.sin(t * 19) * .006 : 0); const v = lift.num * 1.0; gap.material.uniforms.uY.value = v; gap.material.uniforms.uK.value = damp(gap.material.uniforms.uK.value, lift.moving && !lift.dreaming ? 1 : 0, 5, dt); gap.visible = lift.open < .02;
    const n = lift.dreaming ? (Math.sin(t * 22) > 0 ? '\u2605' : '6') : lift.notYet > 0 ? 'Not yet' : F[clamp(Math.round(lift.num), 0, 7)].n, arrow = lift.moving ? Math.floor(t * 3) % 3 : -1, k = n + arrow + lift.moving; if (k === key) return; key = k;
    const c = d.ctx; c.fillStyle = '#170d14'; c.fillRect(0, 0, 640, 164); c.fillStyle = '#ffb765'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = BIG(700, n.length > 2 ? 108 : 136); c.fillText(n, n.length > 2 ? 320 : 380, 90); if (lift.moving) for (let i = 0; i < 3; i++) { c.globalAlpha = i === (lift.moving > 0 ? arrow : 2 - arrow) ? 1 : .25; c.beginPath(); const y = 122 - i * 34, s = lift.moving > 0 ? 1 : -1; c.moveTo(190, y + 10 * s); c.lineTo(216, y - 12 * s); c.lineTo(242, y + 10 * s); c.fill(); } c.globalAlpha = 1; d.show();
  });
};

/* ---------- 1 frontend ---------- */
L.frontend = st => {
  begin(st); const s = E.panel(st, 'screen', 1152, 720, { power: .84 }), g = s.ctx; L.sun = .35;
  const paint = () => { sunrise(g, 1152, 720, L.sun); g.fillStyle = 'rgba(43,26,48,.55)'; g.fillRect(0, 0, 1152, 40); g.fillStyle = CREAM; g.font = TXT(600, 20); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText('Suryansh', 22, 21); g.shadowColor = 'rgba(30,14,36,.4)'; g.shadowBlur = 40; g.shadowOffsetY = 14; g.fillStyle = '#fdf4e8'; rr(g, 150, 92, 852, 520, 16); g.fill(); g.shadowColor = 'transparent'; g.fillStyle = INK; g.font = BIG(800, 44); g.fillText('Frontend projects', 186, 144); C.frontend.projects.slice(0, 6).forEach((p, i) => slot(g, 186 + (i % 3) * 266, 186 + Math.floor(i / 3) * 206, 248, 186, p, i)); s.show(); };
  paint(); st.paint = paint; L.setSun = v => { L.sun = v; st.tint.value.setRGB(mix(.94, 1.12, v), mix(.93, 1.06, v), mix(1.0, .98, v)); TOWER.world.uniforms.uDawn.value = v * .9; paint(); };
  st.updates.push(dt => { st.nodes.fan.rotation.y += dt * 1.5; });
};

/* ---------- 2 backend ---------- */
L.backend = st => {
  begin(st); if (!E.phone) E.addMirror(st, st.nodes.floor, 0, .5); st.anchors.screen.size = [.815, .540]; const led = lamps(st), s = E.panel(st, 'screen', 960, 636, { power: 1.35 }), g = s.ctx; let blink = -1; const lines = ['suryansh@floor-2:~$ ls', 'about   skills   projects   contact', '', 'suryansh@floor-2:~$ '];
  st.paint = on => { g.fillStyle = '#25130f'; g.fillRect(0, 0, 960, 636); const r = g.createRadialGradient(480, 300, 60, 480, 318, 640); r.addColorStop(0, 'rgba(255,170,90,.10)'); r.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = r; g.fillRect(0, 0, 960, 636); g.fillStyle = '#ffc27d'; g.font = MONO(32); g.textAlign = 'left'; g.textBaseline = 'top'; lines.forEach((l, i) => g.fillText(l, 60, 70 + i * 50)); if (on) g.fillRect(60 + g.measureText(lines[3]).width, 220, 18, 34); s.show(); };
  const dot = glowDot(st, '#ffb060', .30); dot.visible = false; const P = (st.paths.pulse || []).map(p => new V3(...p)), curve = new THREE.CatmullRomCurve3(P); let run = -1;
  L.pulse = () => { run = 0; TOWER.sound && TOWER.sound.data && TOWER.sound.data(); };
  st.updates.push((dt, t) => { const b = Math.floor(t * 1.6) % 2; if (b !== blink) { blink = b; st.paint(b); } if (run >= 0) { run += dt * .62; dot.visible = run < 1; if (run < 1) dot.position.copy(curve.getPoint(ease(run))); led.uPulse.value = run < .55 ? 11 : mix(9.2, 2.2, (run - .55) / .9); if (run > 1.6) { run = -1; led.uPulse.value = -99; } } });
  const ease = t => t * t * (3 - 2 * t);
};

/* ---------- 3 full stack ---------- */
L.fullstack = st => {
  begin(st); const led = lamps(st, 'led', .02), beacon = glowDot(st, '#ff7a55', .16); beacon.position.copy(st.anchors.beacon.position); st.emit.static.material.uniforms.uPower.value = .5; const A = E.panel(st, 'screen', 1116, 630, { power: .95 }), B = E.panel(st, 'screenL', 1116, 630, { power: .74 }), D = E.panel(st, 'screenR', 1116, 630, { power: .74 }); let k = -1;
  const side = (p, i, title) => { const g = p.ctx; g.fillStyle = '#fbeedd'; g.fillRect(0, 0, 1116, 630); g.fillStyle = INK; g.font = BIG(800, 64); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(title, 60, 84); slot(g, 60, 150, 996, 420, C.fullstack.projects[i], i); p.show(); };
  const names = ['Browser', 'Java server', 'Database'];
  const mid = q => { const g = A.ctx; sunrise(g, 1116, 630, .25, false); g.fillStyle = CREAM; g.font = BIG(800, 64); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('One request, end to end', 60, 84); names.forEach((n, i) => { const x = 70 + i * 352, on = Math.abs(q - i) < .32; g.fillStyle = on ? MUST : 'rgba(253,244,232,.94)'; rr(g, x, 250, 272, 170, 18); g.fill(); g.fillStyle = INK; g.font = TXT(600, 38); g.textAlign = 'center'; g.fillText(n, x + 136, 338); if (i < 2) { g.strokeStyle = CREAM; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 280, 335); g.lineTo(x + 344, 335); g.stroke(); } }); const x = 206 + clamp(q, 0, 2) * 352; g.fillStyle = CORAL; g.beginPath(); g.arc(x, 470, 15, 0, TAU); g.fill(); A.show(); };
  st.paint = () => { side(B, 0, 'Project one'); side(D, 1, 'Project two'); mid(0); }; st.paint(); let acc = 0;
  st.updates.push((dt, t) => { beacon.material.uniforms.uK.value = .3 + .9 * smooth(.2, 1, Math.sin(t * 2.4)); acc += dt; if (acc > .05 && J.place !== 'dock') { acc = 0; const c = (t * .5) % 4.6, q = c < 2.3 ? Math.min(2, c) : Math.max(0, 4.3 - c); if (Math.abs(q - k) > .004) { k = q; mid(q); } } });
};

/* ---------- 4 opencv ---------- */
L.opencv = st => {
  begin(st); if (!E.phone) E.addMirror(st, st.nodes.floor, 0, .42); lamps(st, 'led', .02);
  const O = [[0, 0, 0], [-.036, .022, .004], [-.064, .047, .010], [-.084, .072, .013], [-.100, .094, .013], [-.026, .092, 0], [-.032, .136, .002], [-.034, .164, .003], [-.035, .188, .003], [0, .097, 0], [0, .146, .002], [0, .178, .003], [0, .203, .003], [.023, .091, 0], [.026, .136, .002], [.028, .165, .003], [.029, .188, .003], [.044, .079, 0], [.052, .112, .002], [.056, .134, .003], [.059, .154, .003]];
  const Q = [[0, 0, 0], [-.030, .026, .012], [-.046, .055, .030], [-.048, .082, .046], [-.043, .103, .056], [-.026, .092, 0], [-.036, .128, .024], [-.040, .124, .050], [-.041, .107, .060], [0, .097, 0], [.002, .142, .012], [.003, .172, .022], [.004, .194, .030], [.023, .091, 0], [.029, .134, .008], [.033, .162, .014], [.036, .184, .020], [.044, .079, 0], [.055, .110, .004], [.062, .131, .008], [.068, .150, .012]];
  const BN = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
  const jm = E.solid(st, '#e8795c', { gloss: .7, glow: .75 }), bm = E.solid(st, '#fff1dc', { gloss: .6, glow: .55 }), H = new THREE.Group(), js = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 18, 12), jm, 21), bs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), bm, BN.length); js.frustumCulled = bs.frustumCulled = false; H.add(js, bs); H.position.copy(st.anchors.hand.position); H.position.y -= .18; st.root.add(H);
  const P = O.map(() => new V3()), M = new THREE.Matrix4(), qq = new THREE.Quaternion(), up = new V3(0, 1, 0), sc = new V3(), mid = new V3(), dir = new V3(), base = H.position.clone(), S = 2.5; let pinch = 0, vx = 0, px = 0; const h = L.hand = { pinch: 0, x: 0, y: 0 };
  const scr = E.panel(st, 'screen', 1024, 576, { power: 1.1 }), g = scr.ctx, feed = document.createElement('canvas'); feed.width = 1024; feed.height = 576; { const f = feed.getContext('2d'), gr = f.createLinearGradient(0, 0, 0, 576); gr.addColorStop(0, '#6d5f86'); gr.addColorStop(.62, '#8e7ea3'); gr.addColorStop(.63, '#7b6e8f'); gr.addColorStop(1, '#5d5273'); f.fillStyle = gr; f.fillRect(0, 0, 1024, 576); f.save(); f.translate(806, 214); f.transform(1, .10, 0, 1, 0, 0); f.fillStyle = '#e9e2ea'; f.fillRect(-140, -112, 280, 220); f.fillStyle = '#3b3148'; for (let i = 0; i < 9; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2 === 0) f.fillRect(-126 + i * 28, -98 + j * 28, 28, 28); f.restore(); f.fillStyle = 'rgba(40,28,54,.35)'; f.fillRect(120, 300, 150, 100); }
  let acc = 0; st.updates.push((dt, t) => {
    const tx = clamp(J.ptr.x, -1, 1) * .62, ty = -clamp(J.ptr.y, -1, 1) * .30, live = J.place === 'dock' || J.place === 'room'; const gx = live ? tx : Math.sin(t * .6) * .15, gy = (live ? ty : 0) + Math.sin(t * 1.3) * .015; H.position.x = damp(H.position.x, base.x + gx, 7, dt); H.position.y = damp(H.position.y, base.y + gy, 7, dt); vx = damp(vx, (H.position.x - px) / Math.max(dt, .001), 8, dt); px = H.position.x; H.rotation.z = clamp(-vx * .28, -.5, .5); H.rotation.y = clamp(gx * .7, -.5, .5); H.rotation.x = -.10;
    pinch = damp(pinch, h.pinch, 12, dt); P.forEach((p, i) => { p.set(...O[i].map((v, k) => mix(v, Q[i][k], pinch))).multiplyScalar(S); p.y += Math.sin(t * 1.7 + i * .35) * .004 * (i % 4); p.x += Math.sin(t * 1.1 + i) * .002; M.compose(p, qq.identity(), sc.setScalar(i === 0 ? .034 : i % 4 === 0 ? .024 : .020)); js.setMatrixAt(i, M); });
    BN.forEach(([a, b], i) => { dir.subVectors(P[b], P[a]); const l = dir.length(); mid.addVectors(P[a], P[b]).multiplyScalar(.5); qq.setFromUnitVectors(up, dir.normalize()); M.compose(mid, qq, sc.set(.0095, l, .0095)); bs.setMatrixAt(i, M); }); js.instanceMatrix.needsUpdate = bs.instanceMatrix.needsUpdate = true;
    acc += dt; if (acc < .033) return; acc = 0; g.drawImage(feed, 0, 0); H.updateMatrix(); const pj = P.map(p => { const v = p.clone().applyMatrix4(H.matrix).sub(base); const z = 1 / (1 - v.z * .35); return [512 + v.x * 470 * z, 372 - v.y * 470 * z]; });
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pj.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }); x0 -= 26; y0 -= 26; x1 += 26; y1 += 26; g.lineWidth = 6; g.strokeStyle = '#fdf4e8'; g.lineCap = 'round'; BN.forEach(([a, b]) => { g.beginPath(); g.moveTo(...pj[a]); g.lineTo(...pj[b]); g.stroke(); }); pj.forEach(([x, y], i) => { g.fillStyle = i % 4 === 0 && i ? MUST : CORAL; g.beginPath(); g.arc(x, y, 9, 0, TAU); g.fill(); });
    g.strokeStyle = MUST; g.lineWidth = 4; g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.fillStyle = MUST; g.font = TXT(600, 26); const lbl = pinch > .5 ? 'Hand, pinching' : 'Hand, open', tw = g.measureText(lbl).width; g.fillRect(x0 - 2, y0 - 38, tw + 24, 38); g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(lbl, x0 + 10, y0 - 17); h.x = clamp((pj[9][0]) / 1024, 0, 1); h.y = clamp(pj[9][1] / 576, 0, 1); g.fillStyle = 'rgba(43,26,48,.66)'; rr(g, 24, 506, 330, 48, 10); g.fill(); g.fillStyle = CREAM; g.font = TXT(500, 25); g.fillText(`21 points   x ${h.x.toFixed(2)}   y ${h.y.toFixed(2)}`, 42, 531); scr.show();
  });
};

/* ---------- 5 video ---------- */
/* a film leader for reels that aren't here yet */
const leader = L.leader = (g, w, h, t, text, k = 1) => { g.fillStyle = '#e9d6bf'; g.fillRect(0, 0, w, h); const cx = w / 2, cy = h / 2, R = Math.min(w, h) * .40, a = (t % 1) * TAU - PI / 2; g.fillStyle = 'rgba(90,53,96,.20)'; g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, Math.hypot(w, h), -PI / 2, a); g.closePath(); g.fill(); g.strokeStyle = 'rgba(43,26,48,.72)'; g.lineWidth = Math.max(2, h * .006); g.beginPath(); g.moveTo(0, cy); g.lineTo(w, cy); g.moveTo(cx, 0); g.lineTo(cx, h); g.stroke(); for (const r of [R, R * .86]) { g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.stroke(); } g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R * 1.6, cy + Math.sin(a) * R * 1.6); g.stroke(); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = BIG(800, R * 1.15); g.fillText(String(5 - Math.floor(t % 5)), cx, cy + R * .06); if (text) { g.font = TXT(600, Math.max(15 * k, h * .052)); g.fillText(text, cx, h - Math.max(15 * k, h * .052) * .95); } };
L.video = st => {
  begin(st); st.emit.static.material.uniforms.uPower.value = .5; st.baseU.uSat.value = .84; const prog = E.panel(st, 'program', 1210, 510, { power: .95 }), lap = E.panel(st, 'screen', 900, 562, { power: 1.2 }), g = lap.ctx; let acc = 1; st.play = 0;
  st.paint = t => { g.fillStyle = '#241a2a'; g.fillRect(0, 0, 900, 562); g.fillStyle = '#33263b'; g.fillRect(0, 0, 900, 30); g.fillRect(12, 42, 250, 244); g.fillStyle = '#1a121f'; g.fillRect(274, 42, 614, 244); g.fillStyle = '#2b2033'; g.fillRect(12, 298, 876, 252); g.save(); g.translate(370, 52); leader(g, 420, 224, t); g.restore(); g.fillStyle = '#d9c7d6'; g.font = TXT(600, 15); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('Suryansh, showreel', 14, 16); C.video.skills.slice(0, 4).forEach((s, i) => { g.fillStyle = [CORAL, TEAL, MUST, '#9a6aa8'][i]; rr(g, 60 + i * 200, 340 + (i % 2) * 44, 190, 38, 5); g.fill(); g.fillStyle = i === 2 ? INK : CREAM; g.font = TXT(600, 16); g.fillText(s, 72 + i * 200, 360 + (i % 2) * 44); }); g.fillStyle = 'rgba(95,163,155,.55)'; for (let i = 0; i < 196; i++) { const a = 5 + 24 * Math.abs(Math.sin(i * .37) * Math.sin(i * .11 + 1)); g.fillRect(62 + i * 4.1, 478 - a, 2.6, a * 2); } const x = 60 + (t * 46) % 806; g.fillStyle = '#ffdca8'; g.fillRect(x, 304, 2.5, 240); lap.show(); };
  st.updates.push((dt, t) => { acc += dt; if (acc < .066) return; acc = 0; if (J.place !== 'dock') { leader(prog.ctx, 1210, 510, t); prog.show(); st.paint(t); } else if (Math.floor(t * 8) % 2) { leader(prog.ctx, 1210, 510, t); prog.show(); } });
};

/* ---------- 6 photo ---------- */
L.photo = st => {
  begin(st); const a = st.anchors.screen, rt = new THREE.WebGLRenderTarget(540, 360, { type: THREE.HalfFloatType, samples: 4 }), cam = new THREE.PerspectiveCamera(27, 1.5, .08, 60); cam.position.copy(P3(-.016, 5.19, 1.361)); cam.lookAt(P3(.10, 6.95, 1.06)); st.root.add(cam);
  const m = E.shader(`out vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D t; uniform float uK,uGain; void main(){ vec3 c=texture(t,vUv).rgb*1.05*uK; vec2 q=abs(fract(vUv*3.+.5)-.5)/max(fwidth(vUv)*3.,vec2(1e-5)), e=step(vec2(.17),min(vUv,1.-vUv)); float l=max((1.-smoothstep(.6,1.4,q.x))*e.x,(1.-smoothstep(.6,1.4,q.y))*e.y); c=mix(c,vec3(1.),l*.45); o=vec4(c*uGain,1.); }`, { t: { value: rt.texture }, uK: { value: 1 }, uGain: st.gain }); const lcd = new THREE.Mesh(new THREE.PlaneGeometry(a.size[0], a.size[1]), m); lcd.position.z = .0006; a.add(lcd);
  L.lens = () => { const r = E.renderer, v = st.root.visible, k = TOWER.world.root.visible; st.root.visible = true; lcd.visible = false; r.setRenderTarget(rt); r.render(E.scene, cam); r.setRenderTarget(null); lcd.visible = true; st.root.visible = v; };
  let shot = 0, seen = false; const fl = st.emit.flash && (st.emit.flash.material.uniforms.uPower = { value: 1 }); L.snap = () => { shot = 1; };
  C.photo.photos.slice(0, 6).forEach((p, i) => { if (!p.src) return; const an = st.anchors['print' + i]; picture(p.src, im => { const pn = E.panel(st, 'print' + i, 480 * an.size[0] / .47, 480 * an.size[1] / .47, { power: .82 }), g = pn.ctx, s = Math.max(pn.w / im.width, pn.h / im.height); g.drawImage(im, (pn.w - im.width * s) / 2, (pn.h - im.height * s) / 2, im.width * s, im.height * s); pn.show(); }); });
  st.updates.push(dt => { if (!seen) { seen = true; L.lens(); } shot = Math.max(0, shot - dt * 2.4); const k = shot * shot; if (fl) fl.value = 1 + k * 9; st.gain.value = 1 + k * .9; E.film.uFlash.value = smooth(.72, 1, shot) * .9; });
};

/* the room dims a little while you are at its screen */
const dims = { frontend: .80, backend: .86, fullstack: .80, video: .72 };
L.update = (dt, t) => { for (const n in TOWER.stages) { const st = TOWER.stages[n]; if (!st.root.visible || !st.updates) continue; if (dims[n]) st.gain.value = damp(st.gain.value, J.place === 'dock' ? dims[n] : 1, 3.5, dt); for (const f of st.updates) f(dt, t); } };
L.repaint = k => { const st = TOWER.stages[k]; if (st && st.paint) st.paint(0); };
}
