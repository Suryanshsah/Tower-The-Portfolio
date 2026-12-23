/* The engine: loads the baked rooms, draws them, and finishes the picture.
   Rooms were lit in Blender; the browser adds reflections, fine surface detail and glow. */
'use strict';
/* Blender coordinates (x right, y away, z up) to three.js */
const P3 = (x, y, z) => new THREE.Vector3(x, z, -y);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));

{
const E = TOWER.engine = {};
const canvas = document.getElementById('view');
E.phone = TOWER.phone;
/** a phone held on its side */
E.side = () => innerWidth >= 560 && innerHeight <= 500;
/** where the page of a screen goes: 'tall' = lower part of an upright phone, 'wide' = all of a phone on its side, '' = on the screen in the room */
E.page = key => E.side() ? (key === 'photo' ? '' : 'wide') : innerWidth < 760 ? 'tall' : '';
E.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

const renderer = E.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.autoClear = true;
renderer.setClearColor(0x000000, 1);
/* This check makes the page wait for every drawing program in turn. Without it they are all prepared at once, in the background (see E.warm). */
renderer.debug.checkShaderErrors = false;
const rest = TOWER.rest;
const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

const scene = E.scene = new THREE.Scene();
const camera = E.camera = new THREE.PerspectiveCamera(50, 1, .05, 4000);

/* ---------- shared uniforms ---------- */
const U = TOWER.uniforms = {
  uTime: { value: 0 },
  uRes: { value: new THREE.Vector2(1, 1) },
  tDet: { value: null },
  uDetail: { value: 0 }
};

/* ---------- procedural surface detail: one tile per material, stored around mid grey ----------
   Nothing outside needs it, so it is made on a second thread while the tower is already showing. This function has to stand on its own for that. */
async function makeDetail(S, L, pause) {
  const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const out = new Uint8Array(S * S * 4 * L), cv = self.document ? document.createElement('canvas') : new OffscreenCanvas(S, S); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true });
  let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lat = new Float64Array(65536); for (let i = 0; i < 65536; i++) lat[i] = rnd();
  const N = (x, y, px, py) => { // tiling value noise
    const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const a = xi % px * 131, b = (xi + 1) % px * 131, c = yi % py * 977, d = (yi + 1) % py * 977, p = lat[a + c & 65535], q = lat[a + d & 65535];
    const m = p + (lat[b + c & 65535] - p) * u; return m + (q + (lat[b + d & 65535] - q) * u - m) * v;
  };
  let since = performance.now();
  const put = async (k, f) => {
    let o = k * S * S * 4; for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) { const c = f(x / S, y / S); if (c.length) { out[o++] = c[0]; out[o++] = c[1]; out[o++] = c[2]; } else { out[o++] = c; out[o++] = c; out[o++] = c; } out[o++] = 255; }
      if (pause && performance.now() - since > 10) { await pause(); since = performance.now(); }
    }
  };
  const grey = v => clamp(v, 0, 255);
  await put(0, () => 128);
  // 1 terrazzo: stone chips in cement
  g.fillStyle = 'rgb(128,127,125)'; g.fillRect(0, 0, S, S);
  const chips = ['172,166,156', '150,118,108', '84,112,108', '108,98,92', '186,182,174', '162,138,104', '120,122,128'];
  for (let i = 0; i < 1500; i++) {
    const x = rnd() * S, y = rnd() * S, r = S * (.0045 + .017 * rnd() ** 2.4), n = 5 + (rnd() * 3 | 0), a0 = rnd() * 6.3, c = chips[rnd() * chips.length | 0];
    const pts = []; for (let k = 0; k < n; k++) { const a = a0 + k / n * 6.283, q = r * (.55 + .6 * rnd()); pts.push([Math.cos(a) * q, Math.sin(a) * q]); }
    g.fillStyle = `rgb(${c})`;
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -r || x + dx > S + r || y + dy < -r || y + dy > S + r) continue; g.beginPath(); pts.forEach((p, k) => g[k ? 'lineTo' : 'moveTo'](x + dx + p[0], y + dy + p[1])); g.fill(); }
  }
  out.set(g.getImageData(0, 0, S, S).data, S * S * 4);
  // 2 wood grain running along X
  const grain = (u, v, o) => { const w = N(u * 3, v * 6 + o, 3, 64) * 1.6, r = N(u * 3, v * 120 + w * 3.2 + o * 7, 3, 120 * 8), f = N(u * 14, v * 380 + o, 14, 4096), b = N(u * 2, v * 26 + w * .9 + o, 2, 256); return 128 + (r - .5) * 34 + (f - .5) * 30 + (b - .5) * 26; };
  await put(2, (u, v) => { const q = grain(u, v, 0); return [q + 1, q, q - 3]; });
  // 3 plaster
  await put(3, (u, v) => grey(128 + (N(u * 6, v * 6, 6, 6) - .5) * 3.5 + (N(u * 40, v * 40, 40, 40) - .5) * 5 + (N(u * 190, v * 190, 190, 190) - .5) * 9));
  // 4 woven cloth
  await put(4, (u, v) => { const k = 64, a = Math.sin(u * k * 6.283), b = Math.sin(v * k * 6.283), c = ((u * k | 0) + (v * k | 0)) & 1; return grey(128 + (c ? a * a : b * b) * 34 - 18 + (N(u * 128, v * 128, 128, 128) - .5) * 26); });
  // 5 brushed metal, streaks along X
  await put(5, (u, v) => grey(128 + (N(u * 3, v * 400, 3, 400) - .5) * 26 + (N(u * 9, v * 150, 9, 150) - .5) * 14));
  // 6 foam
  await put(6, (u, v) => grey(124 + (N(u * 150, v * 150, 150, 150) - .5) * 46 + (N(u * 60, v * 60, 60, 60) - .5) * 18));
  // 7 floor planks along Y, 12 across
  await put(7, (u, v) => {
    const n = 12, c = Math.floor(u * n), off = lat[c * 37 + 11], w = (v * 1.4 + off) * 1, row = Math.floor(((v + off) % 1) * 2), id = c * 17 + row * 5, fu = u * n - c, fv = (((v + off) % 1) * 2) % 1;
    const edge = Math.min(fu, 1 - fu) < .022 || Math.min(fv, 1 - fv) < .0028 ? .55 : 1, q = grain(v, u * .8, lat[id] * 40) + (lat[id * 3 + 7] - .5) * 40, h = (lat[id * 7 + 3] - .5) * 8;
    return [clamp((q + h) * edge, 0, 255), clamp(q * edge, 0, 255), clamp((q - h) * edge, 0, 255)];
  });
  return out;
}
const onSecondThread = (S, L) => new Promise((ok, no) => {
  const url = URL.createObjectURL(new Blob([`(${makeDetail})(${S},${L}).then(o=>postMessage(o,[o.buffer]),()=>postMessage(0))`], { type: 'text/javascript' })), w = new Worker(url), end = (f, x) => { clearTimeout(late); w.terminate(); URL.revokeObjectURL(url); f(x); }, late = setTimeout(() => end(no), 9000);
  w.onmessage = e => e.data ? end(ok, e.data) : end(no); w.onerror = e => { e.preventDefault(); end(no); };
});
E.detailed = (async (S, L) => {
  const out = await onSecondThread(S, L).catch(() => makeDetail(S, L, rest)); /* no second thread here: in small pieces instead */
  const t = new THREE.DataArrayTexture(out, S, S, L); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = maxAniso; t.needsUpdate = true; U.tDet.value = t; /* E.render fades it in */
})(E.phone ? 512 : 1024, 8);

/* ---------- baked surface material ---------- */
const BAKED_VS = `
in vec4 aNor; in vec4 aCol; in vec4 aMat; in vec2 aUv;
uniform vec3 uLo,uSp; out vec2 vUv; out vec3 vW,vN,vCol,vLocal; out vec2 vGM; flat out int vDet;
void main(){ vec3 p=uLo+position*uSp; vLocal=p; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=mat3(modelMatrix)*aNor.xyz; vUv=aUv; vCol=pow(aCol.rgb,vec3(2.2)); vGM=vec2(aCol.a,aMat.x); vDet=int(aMat.y*255./16.+.5); gl_Position=projectionMatrix*viewMatrix*w; }`;
const BAKED_FS = `
precision highp float; precision highp sampler2DArray;
in vec2 vUv; in vec3 vW,vN,vCol,vLocal; in vec2 vGM; flat in int vDet; out vec4 o;
uniform sampler2D tBake; uniform samplerCube tEnv; uniform sampler2DArray tDet; uniform sampler2D tMirror; uniform vec2 uRes; uniform float uGain,uMirror,uDetail,uSat; uniform vec3 uTint,uEnvPos,uBoxLo,uBoxHi; uniform mat3 uToStage;
const float SC[8]=float[8](1.,.77,1.1,.62,2.9,1.7,3.2,.595);
const float ST[8]=float[8](0.,1.,.9,.8,.8,.7,1.,1.);
void main(){
  vec3 b=texture(tBake,vUv).rgb; vec3 N=normalize(vN),V=normalize(cameraPosition-vW); float d=1.;
  if(vDet>0&&uDetail>0.){ vec3 a=abs(N),w=pow(a,vec3(10.)),q=vLocal*SC[vDet],dx=dFdx(q),dy=dFdy(q),t=vec3(0.); w/=w.x+w.y+w.z; float l=float(vDet),s=0.; // project from three sides and blend, so round things have no seam
    if(w.y>.03){ t+=w.y*textureGrad(tDet,vec3(q.xz,l),dx.xz,dy.xz).rgb; s+=w.y; } if(w.x>.03){ t+=w.x*textureGrad(tDet,vec3(q.zy,l),dx.zy,dy.zy).rgb; s+=w.x; } if(w.z>.03){ t+=w.z*textureGrad(tDet,vec3(q.xy,l),dx.xy,dy.xy).rgb; s+=w.z; } t*=2./s; t*=t; b*=mix(vec3(1.),t,ST[vDet]*uDetail); d=mix(1.,t.g,uDetail); }
  float nv=clamp(dot(N,V),0.,1.), gl=vGM.x, me=vGM.y;
  vec3 R=reflect(-V,N); // reflections, corrected for the size of the room
  vec3 rs=uToStage*R, ps=uToStage*vW; vec3 t1=(uBoxHi-ps)/rs,t2=(uBoxLo-ps)/rs,tm=max(t1,t2); float k=min(min(tm.x,tm.y),tm.z); vec3 rd=(k>0.&&k<200.)?ps+rs*k-uEnvPos:rs;
  float lod=mix(5.5,.6,gl); vec3 e=textureLod(tEnv,rd,lod).rgb;
  float fr=.035+.965*pow(1.-nv,5.);
  if(uMirror>0.){ vec2 s=gl_FragCoord.xy/uRes; float bl=mix(4.,1.2,gl); vec3 m=(textureLod(tMirror,vec2(s.x,s.y)+(d-1.)*.006,bl).rgb*2.+textureLod(tMirror,s,bl*.45).rgb)/3.; e=m; fr=mix(.07,.75,pow(1.-nv,3.2)); b*=.97; vec3 mc=b+e*fr*gl*uMirror; o=vec4(mix(vec3(dot(mc,vec3(.3,.59,.11))),mc,uSat)*uTint*uGain,1.); return; }
  vec3 diel=b+e*fr*gl*1.15; float occ=clamp(dot(b,vec3(.33))/max(dot(vCol,vec3(.33)),.02)*1.6,.12,1.); vec3 met=b*.42+e*vCol*1.55*mix(.55,1.,occ)*mix(1.,d,.5)+e*fr*.4;
  vec3 c=mix(diel,met,me); o=vec4(mix(vec3(dot(c,vec3(.3,.59,.11))),c,uSat)*uTint*uGain,1.);
}`;
const EMIT_VS = `in vec4 aGlow; out vec4 vG; void main(){ vG=aGlow; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const EMIT_FS = `precision highp float; in vec4 vG; out vec4 o; uniform float uGain,uPower; uniform vec3 uTint; void main(){ vec3 c=vG.rgb*vG.a; float m=max(max(c.r,c.g),c.b); c=mix(c,vec3(m),clamp(m*.035,0.,.55)); o=vec4(c*uGain*uTint*uPower,1.); }`;
const shader = E.shader = (vs, fs, uniforms, extra = {}) => new THREE.ShaderMaterial(Object.assign({ vertexShader: vs, fragmentShader: fs, uniforms, glslVersion: THREE.GLSL3, toneMapped: false }, extra));

const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
const blackCube = new THREE.WebGLCubeRenderTarget(4);

/* ---------- loading (start.js downloads and unpacks) ---------- */
/** Load one baked scene and build it. Returns a stage: {root, nodes, emit, anchors, points, paths, mat} */
E.load = async function (name) {
  if (TOWER.stages[name]) return TOWER.stages[name];
  const { meta, buf, pic, turned } = await TOWER.take(name); await rest();
  const tex = new THREE.Texture(pic); tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = !turned; tex.anisotropy = maxAniso; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  const box = meta.box || [[-5, 0, -5], [5, 4, 5]];
  const st = { name, root: new THREE.Group(), nodes: {}, emit: {}, anchors: {}, points: meta.points || {}, paths: meta.paths || {}, tex, box,
    env: { value: blackCube.texture }, gain: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) }, envPos: { value: new THREE.Vector3((box[0][0] + box[1][0]) / 2, Math.min(1.5, (box[0][1] + box[1][1]) / 2), (box[0][2] + box[1][2]) / 2) }, toStage: { value: new THREE.Matrix3() }, mirrors: [] };
  st.root.name = name;
  const baseU = { tBake: { value: tex }, tEnv: st.env, uGain: st.gain, uTint: st.tint, uEnvPos: st.envPos, uBoxLo: { value: new THREE.Vector3(...box[0]) }, uBoxHi: { value: new THREE.Vector3(...box[1]) }, uToStage: st.toStage, uSat: { value: 1 }, tDet: U.tDet, uDetail: U.uDetail, uRes: U.uRes, tMirror: { value: black }, uMirror: { value: 0 } };
  st.baseU = baseU;
  for (const n of meta.nodes) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Uint16Array(buf, n.pos, n.nv * 4), 4, true));
    g.setAttribute('aNor', new THREE.BufferAttribute(new Int8Array(buf, n.nor, n.nv * 4), 4, true));
    g.setAttribute('aUv', new THREE.BufferAttribute(new Uint16Array(buf, n.uv, n.nv * 2), 2, true));
    const m8 = new Uint8Array(buf, n.mat, n.nv * 8), c = new Uint8Array(n.nv * 4), q = new Uint8Array(n.nv * 4);
    for (let i = 0; i < n.nv; i++) for (let k = 0; k < 4; k++) { c[i * 4 + k] = m8[i * 8 + k]; q[i * 4 + k] = m8[i * 8 + 4 + k]; }
    g.setAttribute('aCol', new THREE.BufferAttribute(c, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(q, 4, true));
    g.setIndex(new THREE.BufferAttribute(n.i32 ? new Uint32Array(buf, n.idx, n.ni) : new Uint16Array(buf, n.idx, n.ni), 1));
    const lo = new THREE.Vector3(...n.lo), sp = new THREE.Vector3(...n.sp);
    g.boundingSphere = new THREE.Sphere(lo.clone().addScaledVector(sp, .5), sp.length() / 2);
    const u = Object.assign({}, baseU, { uLo: { value: lo }, uSp: { value: sp } });
    const m = new THREE.Mesh(g, shader(BAKED_VS, BAKED_FS, u)); m.position.set(...n.pivot); m.name = n.name; st.root.add(m); st.nodes[n.name] = m;
  }
  for (const n of meta.emit || []) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf, n.pos, n.n * 3), 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(new Float32Array(buf, n.col, n.n * 4), 4));
    const m = new THREE.Mesh(g, shader(EMIT_VS, EMIT_FS, { uGain: st.gain, uTint: st.tint, uPower: { value: 1 } }, { side: THREE.DoubleSide })); m.position.set(...n.pivot); m.name = n.name;
    (st.nodes[n.name] && n.name !== 'static' ? (st.nodes[n.name].add(m), m.position.set(0, 0, 0)) : st.root.add(m)); st.emit[n.name] = m;
  }
  for (const k in meta.anchors) { const a = meta.anchors[k], o = new THREE.Object3D(); new THREE.Matrix4().fromArray(a.m).decompose(o.position, o.quaternion, o.scale); o.size = a.size; o.name = k; st.root.add(o); st.anchors[k] = o; }
  TOWER.stages[name] = st; return st;
};

/** Hand a room's picture to the graphics card in slices, so whatever is showing keeps moving. */
E.send = st => st.sent || (st.sent = (async () => {
  const tex = st.tex, pic = tex.image; if (!window.ImageBitmap || !(pic instanceof ImageBitmap)) { renderer.initTexture(tex); return; }
  tex.source.dataReady = false; renderer.initTexture(tex); /* makes the room for it, still empty */
  const gl = renderer.getContext(), on = renderer.properties.get(tex).__webglTexture, N = 512, as = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  for (let y = 0; y < pic.height; y += N) {
    const part = await createImageBitmap(pic, 0, y, pic.width, Math.min(N, pic.height - y), as); renderer.state.bindTexture(gl.TEXTURE_2D, on);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, part); part.close(); await rest();
  }
  renderer.state.bindTexture(gl.TEXTURE_2D, on); gl.generateMipmap(gl.TEXTURE_2D); pic.close();
})());

/** Photograph the room once from its middle; that picture is what shiny things reflect. */
E.captureEnv = function (st, size = E.phone ? 64 : 128, at) {
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cc = new THREE.CubeCamera(.05, 3000, rt); st.root.updateWorldMatrix(true, true);
  if (at) st.envPos.value.copy(at);
  cc.position.copy(st.envPos.value).applyMatrix4(st.root.matrixWorld);
  const v = st.root.visible; st.root.visible = true; for (const n in TOWER.stages) TOWER.stages[n].mirrors.forEach(m => { m.u.uMirror.value = 0; m.u.tMirror.value = black; }); cc.update(renderer, scene);
  st.root.visible = v; st.env.value = rt.texture; st.rt = rt;
};
E.syncStage = st => { st.root.updateWorldMatrix(true, true); const m = new THREE.Matrix4().copy(st.root.matrixWorld).invert(); st.toStage.value.setFromMatrix4(m); st.shift = m; };

/* ---------- planar mirrors for polished floors ---------- */
/* not every phone can draw into every kind of picture, so try the smoothest kind first and keep what works */
E.samples = [E.phone ? 2 : 4, 0].find(samples => {
  const t = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples, depthBuffer: true }), gl = renderer.getContext(); renderer.setRenderTarget(t);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; renderer.setRenderTarget(null); t.dispose(); return ok;
});
if (E.samples === undefined) throw new Error('This device cannot draw the tower, so the plain page is shown.');

const mirCam = new THREE.PerspectiveCamera(), mirRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
E.addMirror = function (st, mesh, y, strength = 1) { const u = mesh.material.uniforms; u.uMirror = { value: strength }; u.tMirror = { value: mirRT.texture }; mesh.material.uniformsNeedUpdate = true; st.mirrors.push({ mesh, y, u, strength }); };
const plane = new THREE.Plane(), clip = new THREE.Vector4(), qv = new THREE.Vector4();
const frus = new THREE.Frustum(), fm = new THREE.Matrix4(), ball = new THREE.Sphere(); E.mirrorY = 0;
/* All floors at the same height share one mirror picture, so only one extra drawing is needed. */
function drawMirrors() {
  const use = []; fm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frus.setFromProjectionMatrix(fm);
  for (const n in TOWER.stages) { const s = TOWER.stages[n]; if (!s.root.visible || !s.root.parent) continue; for (const m of s.mirrors) { const wy = m.mesh.matrixWorld.elements[13] - m.mesh.position.y + m.y; m.u.uMirror.value = 0; m.u.tMirror.value = black; if (Math.abs(wy - E.mirrorY) > .02 || !m.mesh.visible) continue; ball.copy(m.mesh.geometry.boundingSphere).applyMatrix4(m.mesh.matrixWorld); if (frus.intersectsSphere(ball)) use.push(m); } }
  const y = E.mirrorY; if (!use.length || camera.position.y < y + .02) return;
  mirCam.copy(camera, false); mirCam.position.y = 2 * y - camera.position.y;
  const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion); f.y *= -1; up.y *= -1;
  mirCam.up.copy(up); mirCam.lookAt(mirCam.position.clone().add(f)); mirCam.updateMatrixWorld(); mirCam.matrixWorldInverse.copy(mirCam.matrixWorld).invert(); mirCam.projectionMatrix.copy(camera.projectionMatrix);
  // flip horizontally so the picture lines up with the screen
  const p = mirCam.projectionMatrix; p.elements[0] *= -1; p.elements[4] *= -1; p.elements[8] *= -1; p.elements[12] *= -1;
  plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, y + .001, 0)).applyMatrix4(mirCam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  const e = p.elements; qv.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(qv)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; p.elements[3] = 0; p.elements[7] = 0; p.elements[11] = -1; p.elements[15] = 0; mirCam.projectionMatrixInverse.copy(p).invert();
  use.forEach(m => { m.mesh.visible = false; });
  E.inMirror = true; renderer.setRenderTarget(mirRT); E.flipFaces(true); renderer.render(scene, mirCam); E.flipFaces(false); renderer.setRenderTarget(null); E.inMirror = false;
  use.forEach(m => { m.mesh.visible = true; m.u.uMirror.value = m.strength; m.u.tMirror.value = mirRT.texture; });
}
/* mirroring reverses triangle winding, so front and back faces swap for that pass */
E.flipFaces = on => scene.traverseVisible(o => { const m = o.material; if (!m || m.side === THREE.DoubleSide) return; m.side = on ? (m.side === THREE.FrontSide ? THREE.BackSide : THREE.FrontSide) : (m.side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide); });

/* ---------- finishing: glow, film curve, grain ---------- */
const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
const QVS = `out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const pass = (fs, u) => shader(QVS, 'precision highp float; in vec2 vUv; out vec4 o;\n' + fs, u, { depthTest: false, depthWrite: false });
const draw = (m, rt) => { quad.material = m; renderer.setRenderTarget(rt); renderer.render(qs, qc); };
const down = pass(`uniform sampler2D t; uniform vec2 px; uniform float first; void main(){ vec3 a=texture(t,vUv+px*vec2(-1,-1)).rgb,b=texture(t,vUv+px*vec2(1,-1)).rgb,c=texture(t,vUv+px*vec2(-1,1)).rgb,d=texture(t,vUv+px*vec2(1,1)).rgb,e=texture(t,vUv).rgb; vec3 s=(a+b+c+d)*.125+e*.5; if(first>.5){ float m=max(max(s.r,s.g),s.b); s*=smoothstep(.86,1.7,m); s=min(s,vec3(14.)); } o=vec4(s,1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
const up = pass(`uniform sampler2D t,b; uniform vec2 px; uniform float k; void main(){ vec3 s=texture(t,vUv).rgb*4.; s+=(texture(t,vUv+px*vec2(1,0)).rgb+texture(t,vUv-px*vec2(1,0)).rgb+texture(t,vUv+px*vec2(0,1)).rgb+texture(t,vUv-px*vec2(0,1)).rgb)*2.; s+=texture(t,vUv+px).rgb+texture(t,vUv-px).rgb+texture(t,vUv+px*vec2(1,-1)).rgb+texture(t,vUv+px*vec2(-1,1)).rgb; o=vec4(texture(b,vUv).rgb+s/16.*k,1.); }`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } });
const F = E.film = { uBloom: { value: .40 }, uVig: { value: .32 }, uGrain: { value: .018 }, uFade: { value: 1 }, uRush: { value: 0 }, uExpo: { value: 1 }, uLift: { value: new THREE.Color(0, 0, 0) }, uSat: { value: 1.04 }, uWarm: { value: 0 }, uFlash: { value: 0 }, uVision: { value: 0 }, uVisK: { value: 0 } };
const final = pass(`uniform sampler2D t,g; uniform vec2 uRes; uniform float uTime,uBloom,uVig,uGrain,uFade,uRush,uExpo,uSat,uWarm,uFlash,uVision,uVisK; uniform vec3 uLift;
float lum(vec2 p){ return dot(min(texture(t,p).rgb,vec3(1.2)),vec3(.3,.59,.11)); }
vec3 ramp(float x){ x=clamp(x,0.,1.); vec3 a=vec3(.10,.03,.16),b=vec3(.45,.06,.24),c=vec3(.90,.30,.16),d=vec3(1.,.72,.25),e=vec3(1.,.97,.82); return x<.25?mix(a,b,x*4.):x<.5?mix(b,c,x*4.-1.):x<.75?mix(c,d,x*4.-2.):mix(d,e,x*4.-3.); }
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 curve(vec3 c){ vec3 x=max(c-.72,0.); vec3 r=min(c,vec3(.72))+.28*(1.-exp(-x/.28*.92)); float m=max(max(c.r,c.g),c.b); return mix(r,vec3(max(max(r.r,r.g),r.b)),smoothstep(1.4,7.,m)*.55); }
void main(){ vec2 c=vUv-.5; float r2=dot(c,c); vec3 s;
 if(uRush>.002){ s=vec3(0.); for(int i=0;i<9;i++){ float f=float(i)/8.; s+=texture(t,.5+c*(1.-uRush*f*(.35+r2*1.6))).rgb; } s/=9.; }
 else { vec2 k=c*r2*.0020; s=vec3(texture(t,vUv+k).r,texture(t,vUv).g,texture(t,vUv-k).b); }
 s=s*uExpo+texture(g,vUv).rgb*uBloom; s*=1.-uVig*smoothstep(.12,.78,r2*1.35); s+=uLift; s=curve(s); float l=dot(s,vec3(.2126,.7152,.0722)); s=mix(vec3(l),s,uSat); s*=mix(vec3(1.),vec3(1.05,1.,.93),uWarm); s=mix(s,vec3(1.,.97,.92),uFlash);

 if(uVisK>.001){ vec2 p=1.3/uRes*max(1.,uRes.y/900.); vec3 q=s; float L=lum(vUv);
  if(uVision<1.5){ float a=lum(vUv-p),b=lum(vUv+vec2(0.,-p.y)),c2=lum(vUv+vec2(p.x,-p.y)),d=lum(vUv+vec2(-p.x,0.)),f=lum(vUv+vec2(p.x,0.)),g2=lum(vUv+vec2(-p.x,p.y)),h2=lum(vUv+vec2(0.,p.y)),i=lum(vUv+p); float gx=c2+2.*f+i-a-2.*d-g2,gy=g2+2.*h2+i-a-2.*b-c2; float e=length(vec2(gx,gy))/(.05+L*.9); q=mix(vec3(.035,.014,.045),vec3(1.,.86,.66),smoothstep(.28,.75,e)); }
  else if(uVision<2.5){ q=mix(vec3(.055,.02,.06),vec3(.95,.80,.64),smoothstep(-.012,.012,L-.27)); }
  else q=ramp(pow(L,.62)*1.02);
  s=mix(s,q,uVisK*step(vUv.x,uVisK*1.3)); }
 s=mix(12.92*s,1.055*pow(max(s,0.),vec3(1./2.4))-.055,step(.0031308,s)); float n=h(gl_FragCoord.xy+fract(uTime)*311.)-.5; s+=n*uGrain*(1.-l*.6)+n/255.; o=vec4(s*uFade,1.); }`, Object.assign({ t: { value: null }, g: { value: null }, uRes: U.uRes, uTime: U.uTime }, F));
/** Get everything these things are drawn with ready, all at once and in the background, so the first picture of them does not freeze the page. */
E.warm = (...things) => Promise.race([Promise.all(things.map(t => renderer.compileAsync(t, camera, scene))), new Promise(r => setTimeout(r, 6000))]).catch(() => 0);
E.passes = new THREE.Group(); for (const m of [down, up, final]) E.passes.add(new THREE.Mesh(quad.geometry, m));
/* every room is drawn with these two, so they can be made ready before the first room is here */
E.walls = new THREE.Group(); E.walls.add(new THREE.Mesh(quad.geometry, shader(BAKED_VS, BAKED_FS, {})), new THREE.Mesh(quad.geometry, shader(EMIT_VS, EMIT_FS, {}, { side: THREE.DoubleSide })));
let main, mips = [];
E.resize = function () {
  const w = innerWidth, h = innerHeight, pr = E.ratio; renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
  const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)); U.uRes.value.set(W, H); camera.aspect = w / h; camera.updateProjectionMatrix();
  main && main.dispose(); mips.forEach(m => m.forEach(r => r.dispose()));
  main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: E.samples, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  mips = []; let a = W, b = H; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; mips.push([new THREE.WebGLRenderTarget(a, b, o), new THREE.WebGLRenderTarget(a, b, o)]); }
  mirRT.setSize(Math.max(2, W >> 1), Math.max(2, H >> 1)); E.onResize && E.onResize();
};
E.ratio = Math.min(devicePixelRatio || 1, E.phone ? 1.6 : 1.75);
E.render = function () {
  if (U.tDet.value && U.uDetail.value < 1) U.uDetail.value = Math.min(1, U.uDetail.value + .03);
  drawMirrors();
  renderer.setRenderTarget(main); renderer.render(scene, camera);
  let src = main.texture, sw = main.width, sh = main.height;
  mips.forEach((m, i) => { down.uniforms.t.value = src; down.uniforms.px.value.set(1 / sw, 1 / sh); down.uniforms.first.value = i ? 0 : 1; draw(down, m[0]); src = m[0].texture; sw = m[0].width; sh = m[0].height; });
  let acc = mips[5][0].texture; for (let i = 4; i >= 0; i--) { up.uniforms.t.value = acc; up.uniforms.b.value = mips[i][0].texture; up.uniforms.px.value.set(1 / mips[i + 1][0].width, 1 / mips[i + 1][0].height); up.uniforms.k.value = .9; draw(up, mips[i][1]); acc = mips[i][1].texture; }
  final.uniforms.t.value = main.texture; final.uniforms.g.value = acc; draw(final, null);
};
/** Something live placed in a room, lit by a photograph of that room. */
const LIVE_VS = `in vec3 iCol; out vec3 vN,vW,vC; uniform vec3 uCol; void main(){ vec4 w=vec4(position,1.);
#ifdef USE_INSTANCING
 w=instanceMatrix*w; vN=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*normal);
#else
 vN=normalize(mat3(modelMatrix)*normal);
#endif
#ifdef USE_INSTANCING_COLOR
 vC=instanceColor;
#else
 vC=uCol;
#endif
 w=modelMatrix*w; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`.replace('in vec3 iCol; ', '');
const LIVE_FS = `precision highp float; in vec3 vN,vW,vC; out vec4 o; uniform samplerCube tEnv; uniform mat3 uToStage; uniform float uGain,uMetal,uGloss,uGlow; void main(){ vec3 N=normalize(vN),V=normalize(cameraPosition-vW); vec3 d=textureLod(tEnv,uToStage*N,5.).rgb*1.15, r=textureLod(tEnv,uToStage*reflect(-V,N),mix(5.,.8,uGloss)).rgb; float f=.04+.96*pow(1.-max(dot(N,V),0.),5.); vec3 c=mix(vC*d+r*f*uGloss,vC*r*1.35+r*f*.3,uMetal)+vC*uGlow; o=vec4(c*uGain,1.); }`;
E.solid = (st, col, { metal = 0, gloss = .3, glow = 0 } = {}) => shader(LIVE_VS, LIVE_FS, { uCol: { value: new THREE.Color(col) }, tEnv: st.env, uToStage: st.toStage, uGain: st.gain, uMetal: { value: metal }, uGloss: { value: gloss }, uGlow: { value: glow } });

/** A picture on a screen in the room: draw on `ctx`, then call `show()`. */
E.panel = function (st, name, w, h, { power = 1, clear = false, lift = .0006, size } = {}) {
  const a = st.anchors[name], cv = document.createElement('canvas'), k = E.phone ? .6 : 1; cv.width = Math.round(w * k); cv.height = Math.round(h * k); const ctx = cv.getContext('2d'); ctx.scale(k, k);
  const t = new THREE.CanvasTexture(cv); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = maxAniso; const s = size || a.size;
  const m = shader(`out vec2 vUv; out vec3 vW,vN; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }`,
    `precision highp float; in vec2 vUv; in vec3 vW,vN; out vec4 o; uniform sampler2D t; uniform samplerCube tEnv; uniform mat3 uToStage; uniform float uPower,uGain,uClear; void main(){ vec4 c=texture(t,vUv); vec3 l=pow(c.rgb,vec3(2.2))*uPower; if(uClear>.5){ if(c.a<.02) discard; o=vec4(l*uGain,c.a); return; } vec3 N=normalize(vN),V=normalize(cameraPosition-vW); float f=.03+.6*pow(1.-max(dot(N,V),0.),4.); o=vec4((l+textureLod(tEnv,uToStage*reflect(-V,N),2.).rgb*f*.6)*uGain,1.); }`,
    { t: { value: t }, tEnv: st.env, uToStage: st.toStage, uPower: { value: power }, uGain: st.gain, uClear: { value: clear ? 1 : 0 } }, clear ? { transparent: true, depthWrite: false } : {});
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s[0], s[1]), m); mesh.position.z = lift; a.add(mesh);
  return { w, h, ctx, mesh, mat: m, tex: t, show() { t.needsUpdate = true; } };
};
/** Take a room out of memory (phones keep only the one you are in). */
E.drop = function (name) { const st = TOWER.stages[name]; if (!st) return; st.root.parent && st.root.parent.remove(st.root); st.root.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); }); st.tex.dispose(); if (st.rt) st.rt.dispose(); delete TOWER.stages[name]; };

/* drop resolution a little if the device can't keep up. 30 pictures a second is fine: that is all a phone gives in battery saver */
let slow = 0, frames = 0;
E.watch = dt => { if (++frames < 40) return; slow = damp(slow, dt > .036 ? 1 : 0, 1.2, dt); if (slow > .75 && E.ratio > .7) { E.ratio = Math.max(.7, E.ratio * .8); slow = 0; frames = 0; E.resize(); } };
E.ok = true; /* everything above worked, so this device can show the tower */
}
