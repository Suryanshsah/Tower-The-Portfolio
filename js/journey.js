/* The visit: where the camera is, how it moves, and what happens when you press a lift button. */
'use strict';
{
const E = TOWER.engine, W = TOWER.world, V3 = THREE.Vector3, PI = Math.PI;
const J = TOWER.journey = { place: 'outside', floor: 0, busy: false, rate: 1, listeners: [] };
const on = J.on = f => J.listeners.push(f), tell = (what, data) => J.listeners.forEach(f => f(what, data));
const snd = (n, ...a) => TOWER.sound && TOWER.sound[n] && TOWER.sound[n](...a);

/* ---------- the building ---------- */
/* stand: where you stop when you walk in. look: what you face. dock: the thing you walk up to. */
const F = TOWER.floors = [
  { n: 'G', key: 'lobby', name: 'Reception', short: 'Reception', height: 0, dawn: 0 },
  { n: '1', key: 'frontend', name: 'Frontend', short: 'Frontend', height: 46, yaw: 0, dawn: .04, stand: [0, 3.35, 1.62], look: [0, 7.8, 1.18], fov: 62, dock: 'screen', go: 'Sit at my desk', pin: 'My computer', note: 'This is my room. The projects are on the computer.' },
  { n: '2', key: 'backend', name: 'Backend', short: 'Backend', height: 96, yaw: 0, dawn: .12, stand: [0, 3.2, 1.62], look: [0, 9, 1.28], fov: 64, dock: 'screen', go: 'Use the terminal', pin: 'The terminal', note: 'The part of a website nobody sees. Send the terminal a request and it answers.' },
  { n: '3', key: 'fullstack', name: 'Java and full stack', short: 'Full stack', height: 150, yaw: 0, dawn: .2, stand: [0, 3.15, 1.78], look: [0, 8.5, 1.5], fov: 70, dock: 'screen', go: 'Look at the screens', pin: 'The big screens', note: 'Java and web development, front to back, watched over from one room.' },
  { n: '4', key: 'opencv', name: 'OpenCV', short: 'OpenCV', height: 205, yaw: -1.42, dawn: .34, stand: [0, 3.15, 1.66], look: [0, 8.5, 1.52], fov: 70, dock: null, go: 'Test the vision lab', pin: 'The hand', note: 'The lab teaches computers to see. Point anywhere and the hand follows.' },
  { n: '5', key: 'video', name: 'Video editing', short: 'Video editing', height: 255, yaw: 0, dawn: .4, stand: [0, 3.1, 1.6], look: [0, 7.4, 1.32], fov: 66, dock: 'screen', go: 'Open the laptop', pin: 'My laptop', note: 'My edit suite. Premiere Pro is open on the laptop.' },
  { n: '6', key: 'photo', name: 'Photography', short: 'Photography', height: 312, yaw: -1.42, dawn: .72, stand: [0, 2.98, 1.66], look: [0, 7.6, 1.28], fov: 70, dock: 'screen', go: 'Pick up the camera', pin: 'My camera', note: 'The studio. Press the shutter to see my best photos.' },
  { n: '\u2605', key: 'dream', name: 'My dream', short: 'My dream', height: 345 }
];

/* ---------- time: tweens run on the drawing loop and can be hurried along with a click ---------- */
const jobs = [];
const ease = { io: t => t * t * t * (t * (t * 6 - 15) + 10), out: t => 1 - (1 - t) ** 3, in: t => t * t, line: t => t, soft: t => t * t * (3 - 2 * t) };
J.ease = ease;
const tween = J.tween = (secs, fn, e = ease.io, hurry = true) => new Promise(ok => { if (secs <= 0) { fn(1); return ok(); } jobs.push({ t: 0, secs, fn, e, ok, hurry }); });
const wait = J.wait = s => tween(s, () => 0);

/* ---------- camera ---------- */
const cam = J.cam = { p: new V3(-46, 30, 600), yaw: 0, pitch: 0, fov: 44, frame: null, lx: 0, ly: 0, dx: 0, dy: 0, free: 1, bob: 0, step: 0, shake: 0, shift: 0, shiftNow: 0, shiftX: 0, shiftXNow: 0, near: .5 };
const angles = (p, t) => { const d = t.clone().sub(p).normalize(); return [Math.atan2(-d.x, -d.z), Math.asin(clamp(d.y, -1, 1))]; };
const near = (a, b) => { while (a - b > PI) a -= 2 * PI; while (a - b < -PI) a += 2 * PI; return a; };
const b3 = a => P3(a[0], a[1], a[2]);
/** set the camera straight away. shot = {p, t, f} in three.js metres */
const cut = J.cut = s => { cam.p.copy(s.p); [cam.yaw, cam.pitch] = angles(s.p, s.t); cam.fov = s.f || cam.fov; };
/** move through one or more shots */
async function fly(shots, secs, { e = ease.io, bob = 0, rush = 0 } = {}) {
  if (!Array.isArray(shots)) shots = [shots]; const end = shots[shots.length - 1];
  if (E.calm) { await tween(.28, t => { E.film.uFade.value = 1 - t; }, ease.line); cut(end); await tween(.32, t => { E.film.uFade.value = t; }, ease.line); return; }
  const P = [cam.p.clone(), ...shots.map(s => s.p)], A = [[cam.yaw, cam.pitch]], f0 = cam.fov; let last = A[0];
  for (const s of shots) { const a = s.a || angles(s.p, s.t); a[0] = near(a[0], last[0]); A.push(a); last = a; }
  const fs = [f0, ...shots.map(s => s.f || f0)]; const n = P.length - 1, curve = n > 1 ? new THREE.CatmullRomCurve3(P, false, 'centripetal') : null;
  const at = shots.map(s => s.at); const T = [0, ...shots.map((s, i) => at[i] !== undefined ? at[i] : (i + 1) / n)]; const p0 = cam.p.clone(), old = new V3().copy(cam.p); let tl = 0;
  cam.free = Math.min(cam.free, .35);
  await tween(secs, (t, raw, dt) => {
    let i = 0; while (i < n - 1 && t > T[i + 1]) i++; const u = clamp((t - T[i]) / Math.max(1e-6, T[i + 1] - T[i]));
    if (curve) curve.getPoint((i + u) / n, cam.p); else cam.p.lerpVectors(P[0], P[1], t);
    const h = (k) => { const a = A[i][k], b = A[i + 1][k], pa = i ? A[i - 1][k] : a, nb = i < n - 1 ? A[i + 2][k] : b, m0 = i ? (b - pa) / 2 : 0, m1 = i < n - 1 ? (nb - a) / 2 : 0, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b + (u3 - u2) * m1; };
    if (n > 1) { cam.yaw = h(0); cam.pitch = h(1); } else { cam.yaw = mix(A[0][0], A[1][0], t); cam.pitch = mix(A[0][1], A[1][1], t); }
    cam.fov = mix(fs[i], fs[i + 1], ease.soft(u));
    const v = dt > 0 ? cam.p.distanceTo(old) / dt / J.rate : 0; old.copy(cam.p); if (rush) E.film.uRush.value = damp(E.film.uRush.value, clamp((v - 22) / 150) * rush, 6, dt);
    if (bob) { cam.step += Math.min(v, 3) * dt * J.rate; cam.bob = damp(cam.bob, Math.min(1, v / 1.2) * bob, 6, dt); const k = Math.floor(cam.step / .78); if (k !== cam.foot) { cam.foot = k; if (v > .5) snd('step', J.place); } }
  }, e);
  cam.bob = 0; E.film.uRush.value = 0;
}
J.fly = fly;
/** put the camera inside a moving thing (the lift) or back in the world, without a visible jump */
function frame(o) { const w = cam.frame ? cam.frame.localToWorld(cam.p.clone()) : cam.p.clone(), y = cam.yaw + (cam.frame ? cam.frame.rotation.y : 0); cam.frame = o; cam.p.copy(o ? o.worldToLocal(w) : w); cam.yaw = y - (o ? o.rotation.y : 0); }
/** wide shots on tall screens need a taller view */
const tall = TOWER.tall;
const fovFor = f => { const a = innerWidth / innerHeight; if (a >= 1.45) return f; const h = Math.tan(f * PI / 360) * 1.6, k = a < .9 ? .56 : .86; return clamp(Math.atan(h * k / a) * 360 / PI, f * .9, 88); };
const shot = (p, t, f, extra) => Object.assign({ p: b3(p), t: b3(t), f }, extra);
J.shot = shot;

const tallCover = () => { const c = TOWER.tallShot(); return { p: new V3(0, 40, c.D), t: new V3(0, c.y, 0), f: c.f }; };
/* ---------- fixed shots ---------- */
const S = J.shots = {
  cover: () => tall() ? tallCover() : { p: new V3(-46, 26, 590), t: new V3(-112, 158, 0), f: 43 },
  lobby: () => shot([0, 1.9, 1.68], [0, 10, 1.86], 60),
  host: () => tall() ? shot([0, 5.75, 1.56], [0, 8.6, 1.44], 44) : shot([.10, 5.85, 1.56], [.62, 8.6, 1.50], 44),
  liftDoor: () => shot([2.3, 5.5, 1.62], [5, 5.5, 1.52], 58),
  cabin: () => tall() ? shot([-.30, -1.98, 1.56], [.66, 0, 1.44], 58) : shot([-.24, -1.98, 1.58], [.33, 0, 1.57], 66)
};

/* ---------- lift ---------- */
const lift = J.lift = { open: 0, lobbyOpen: 0, at: 0, num: 0, lit: new Array(8).fill(0), target: null, dream: 0 };
const cabin = () => TOWER.stages.cabin, lobby = () => TOWER.stages.lobby, plaza = () => TOWER.stages.plaza;
function placeCabin(where) { const c = cabin().root; if (where === 'lobby') { c.position.set(5.22, 0, -5.5); c.rotation.y = PI / 2; } else { c.position.set(0, 0, 0); c.rotation.y = 0; } E.syncStage(cabin()); J.cabinAt = where; }
function doors(t) { const n = cabin().nodes; lift.open = t; n.doorL.position.x = n.doorL.x0 - t * .655; n.doorR.position.x = n.doorR.x0 + t * .655; }
function lobbyDoors(t) { const n = lobby().nodes; lift.lobbyOpen = t; n.lobbydoorL.position.z = n.lobbydoorL.z0 - t * .655; n.lobbydoorR.position.z = n.lobbydoorR.z0 + t * .655; }
function streetDoors(t) { const n = plaza().nodes; n.sdoorL.position.x = n.sdoorL.x0 - t * 1.26; n.sdoorR.position.x = n.sdoorR.x0 + t * 1.26; J.street = t; }
const moveDoors = async (to, both) => { if (Math.abs(lift.open - to) < .01) return; const a = lift.open, b = lift.lobbyOpen; snd('doors', to); await tween(1.25, t => { doors(mix(a, to, t)); if (both) lobbyDoors(mix(b, to, t)); }, ease.io); snd('thud'); };
/* light the rays of the rising sun over the door as the lift climbs */
function rays() { for (const st of [cabin(), lobby()]) if (st) for (let i = 0; i < 8; i++) { const m = st.nodes['ray_' + (st.name === 'cabin' ? 'cab' : 'lobby') + i]; if (!m) continue; const u = m.material.uniforms; if (!u.own) { u.uTint = { value: new THREE.Color(1, 1, 1) }; u.own = { value: 1 }; } const k = lift.lit[i]; u.uTint.value.setRGB(.55 + k * 4.2, .55 + k * 2.6, .55 + k * 1.25); } }

function show(space, room) {
  J.space = space; for (const n in TOWER.stages) { const st = TOWER.stages[n]; st.root.visible = space === 'street' ? ['plaza', 'lobby', 'cabin'].includes(n) : n === 'cabin' || n === room; }
  if (space === 'street') { placeCabin('lobby'); W.setView({ height: 0, yaw: 0, tower: true, dawn: 0 }); W.root.visible = true; }
  else { placeCabin('floor'); const f = F.find(f => f.key === room); if (f) { W.setView({ height: f.height, yaw: f.yaw, tower: false, dawn: f.dawn }); W.root.visible = true; } else W.root.visible = false; }
}
J.show = show;

/* ---------- loading: rooms arrive while you are already inside ---------- */
const loading = {};
const prepare = J.prepare = key => loading[key] || (loading[key] = (async () => {
  const st = await E.load(key); st.root.visible = false; E.scene.add(st.root);
  for (const n in st.nodes) { const m = st.nodes[n]; m.x0 = m.position.x; m.y0 = m.position.y; m.z0 = m.position.z; }
  return st;
})().catch(e => { delete loading[key]; throw e; }));
/* photograph a room for its reflections; only once, while nothing else is showing */
function reflectOnce(st, at) { if (st.done) return; st.done = true; const vis = []; for (const n in TOWER.stages) { const o = TOWER.stages[n].root; vis.push([o, o.visible]); o.visible = n === st.name || (st.name === 'lobby' && n === 'plaza') || (st.name === 'plaza' && n === 'lobby'); } E.syncStage(st); W.update({ position: st.envPos.value }); E.captureEnv(st, undefined, at); vis.forEach(([o, v]) => { o.visible = v; }); }
J.boot = async function (progress, outside) {
  const all = ['plaza', 'lobby', 'cabin']; let k = 0; for (const n of all) { const st = await prepare(n); await outside; await E.send(st); progress(++k / 4); }
  if (!E.phone) { E.addMirror(lobby(), lobby().nodes.floor, 0, .85); E.addMirror(plaza(), plaza().nodes.floor, -.45, .9); }
  show('street'); doors(0); lobbyDoors(0); streetDoors(0); lift.lit[0] = 1; rays();
  const roots = all.map(n => TOWER.stages[n].root); roots.forEach(r => { r.visible = false; }); /* the view from outside keeps moving while the rooms are finished */
  for (const n of all) { TOWER.live[n] && TOWER.live[n](TOWER.stages[n]); await TOWER.rest(); } await E.warm(...roots);
  for (const [st, at] of [[cabin()], [lobby()], [plaza(), new V3(0, 2.4, 12)]]) { reflectOnce(st, at); await TOWER.rest(); }
  roots.forEach(r => { r.visible = true; }); placeCabin('lobby'); progress(1); J.ready = true;
};
const nextRooms = async () => { if (E.phone) return; for (const f of F.slice(1, 7)) { await prepare(f.key).then(E.send).catch(() => 0); await new Promise(r => setTimeout(r, 250)); } };

/* ---------- actions ---------- */
const act = J.act = async (fn, ...a) => { if (J.busy) { J.rate = 2.6; return; } J.busy = true; J.rate = 1; tell('busy', true); try { await fn(...a); } catch (e) { console.error(e); tell('error', e); } J.busy = false; J.rate = 1; cam.free = 1; tell('busy', false); const next = J.next; J.next = null; if (next) next(); };
/** do this now, or as soon as the current move is over */
J.soon = fn => { if (J.busy) { J.rate = 2.6; J.next = fn; } else fn(); };
const arrive = (place, floor) => { J.place = place; if (floor !== undefined) J.floor = floor; tell('place', place); };

J.enter = () => act(async () => {
  tell('leave'); snd('wind', 6.2); nextRooms();
  const C = [{ p: new V3(-30, 250, 250), t: new V3(0, 262, 0), f: 50, at: .20 }, { p: new V3(-3, 318, 58), t: new V3(0, 262, -2), f: 60, at: .36 }, { p: new V3(0, 215, 40), t: new V3(0, 120, -2), f: 66, at: .52 }, { p: new V3(0, 92, 37), t: new V3(0, 18, -1), f: 66, at: .68 }, { p: new V3(0, 17, 33), t: new V3(0, 4.6, 0), f: 62, at: .83 }, { p: new V3(0, 1.35, 21), t: new V3(0, 3.7, 0), f: 56, at: 1 }];
  C.forEach(c => { c.f = fovFor(c.f); }); await fly(C, 8.2, { rush: .26, e: t => mix(ease.soft(t), t, .35) });
  await walkIn();
});
async function walkIn() {
  cam.near = .06; J.place = 'plaza'; const open = (async () => { await wait(1.5); snd('glass'); await tween(1.5, t => streetDoors(t), ease.io); })();
  const s = S.lobby(); s.f = fovFor(s.f); s.at = 1; snd('room', 'lobby', 3);
  await fly([shot([0, -6.6, 1.55], [0, 4, 2.0], fovFor(58), { at: .5 }), shot([0, -1.2, 1.66], [0, 9, 1.95], fovFor(60), { at: .78 }), s], 6.4, { bob: 1, e: ease.soft }); await open;
  tween(1.5, t => streetDoors(1 - t), ease.io, false); arrive('lobby', 0);
}
J.toLobby = () => act(async () => { cam.shift = 0; const s = S.lobby(); s.f = fovFor(s.f); await fly(s, 1.9, { bob: .8 }); arrive('lobby', 0); });
J.toHost = () => act(async () => { const s = S.host(); s.f = tall() ? fovFor(40) : s.f; await fly(s, 2.4, { bob: .8 }); arrive('host', 0); });
J.takeLift = () => act(async () => { cam.shift = 0;
  if (J.floor !== 0 || J.place === 'cabin') return; const s = S.liftDoor(); s.f = fovFor(s.f); if (J.place === 'host') await fly([shot([.9, 5.2, 1.62], [4, 5.5, 1.55], fovFor(56)), s], 2.4, { bob: .8 }); else await fly([shot([.9, 4.3, 1.64], [4.4, 5.6, 1.6], fovFor(58)), s], 2.7, { bob: .8 });
  const c = lobby().nodes.call; snd('click'); tween(.35, t => { c.position.x = c.x0 + .012 * Math.sin(t * PI); }); await wait(.3); snd('ding'); await moveDoors(1, true);
  await stepIn(true); arrive('cabin', 0); snd('room', 'cabin', 1.5);
});
/* walk into the lift and turn round to face the doors */
async function stepIn(turn) { frame(cabin().root); const s = S.cabin(); s.f = fovFor(s.f); if (turn) await fly([shot([0, -1.2, 1.6], [0, -2.3, 1.55], fovFor(62), { at: .52 }), Object.assign(s, { at: 1 })], 2.7, { bob: .7, e: ease.soft }); else await fly(s, 2.6, { bob: .8 }); }

const press = i => { const n = cabin().nodes['btn' + i]; if (n) tween(.4, t => { n.position.z = n.z0 - .011 * Math.sin(t * PI); }, ease.line); snd('click'); lift.target = i; };
J.press = i => act(async () => {
  press(i); if (i === 7) return dream(); if (i === J.floor && J.place === 'cabin') { if (lift.open < .5) { await wait(.4); await moveDoors(1, i === 0); } lift.target = null; return i === 0 ? out0() : outTo(i); }
  await ride(i);
});
async function ride(i, quick) {
  const from = J.floor; const f = F[i]; await wait(.25); await moveDoors(0, from === 0); tell('ride', i); arrive('riding'); const fromIdx = lift.num;
  const ready = i === 0 ? Promise.resolve() : prepare(f.key).then(async st => { if (!st.set) { st.set = true; TOWER.live[f.key] && TOWER.live[f.key](st); await E.send(st); await E.warm(st.root); } return st; });
  if (cam.frame !== cabin().root) frame(cabin().root); snd('motor', true, i > fromIdx ? 1 : -1); let loaded = false; ready.then(() => { loaded = true; }, () => { loaded = true; });
  const dist = Math.abs(i - fromIdx), secs = E.calm ? 1.2 : quick ? 2.0 : 1.7 + dist * .55; lift.moving = i > fromIdx ? 1 : -1;
  show('floors', null); await tween(secs * .86, t => { lift.num = mix(fromIdx, mix(fromIdx, i, .92), t); }, ease.soft);
  while (!loaded) await wait(.12); const a = lift.num;
  if (!await ready.then(() => 1, () => 0)) { /* the room never arrived: ride back to where we came from */
    await tween(secs * .5, t => { lift.num = mix(a, fromIdx, t); }, ease.soft); lift.num = fromIdx; lift.moving = 0; lift.target = null; snd('motor', false);
    if (from === 0) show('street'); else show('floors', F[from].key); tell('missed', f.short); arrive('cabin', from); return;
  }
  await tween(secs * .3, t => { lift.num = mix(a, i, t); }, ease.out); lift.num = i; lift.moving = 0; snd('motor', false);
  J.floor = i; lift.at = i; if (i === 0) { show('street'); } else { show('floors', f.key); reflectOnce(TOWER.stages[f.key]); E.syncStage(TOWER.stages[f.key]); placeCabin('floor'); }
  if (E.phone) for (const g of F.slice(1, 7)) if (g.key !== f.key && TOWER.stages[g.key]) { E.drop(g.key); delete loading[g.key]; }
  await wait(.35); snd('ding'); lift.target = null; await moveDoors(1, i === 0); snd('room', f.key, 1.5); await (i === 0 ? out0() : outTo(i));
}
/* out of the lift, through the glass door, into the room */
async function outTo(i) {
  const f = F[i]; frame(null); J.place = 'hall'; const g = TOWER.stages[f.key]; const opener = (async () => { await wait(1.15); snd('glass'); await tween(1.2, t => { g.doorOpen = t; }, ease.io); })();
  const end = shot(f.stand, f.look, fovFor(f.fov), { at: 1 }); await fly([shot([0, .3, 1.62], [0, 3, 1.6], fovFor(62), { at: .42 }), shot([0, 1.7, 1.64], [0, 5, 1.5], fovFor(62), { at: .70 }), end], 4.6, { bob: .8, e: ease.soft }); await opener; arrive('room', i);
}
async function out0() { frame(null); J.place = 'lobby'; const s = S.lobby(); s.f = fovFor(58); await fly([shot([3.4, 5.4, 1.64], [0, 5.6, 1.6], fovFor(60), { at: .4 }), shot([.6, 3.9, 1.66], [0, 9, 1.75], fovFor(60), { at: 1 })], 3.6, { bob: .8, e: ease.soft }); arrive('lobby', 0); tween(1.2, t => { doors(1 - t); lobbyDoors(1 - t); }, ease.io, false); }
J.back = () => act(async () => {
  tell('undock'); const f = F[J.floor]; const g = TOWER.stages[f.key]; const s = S.cabin(); J.place = 'hall'; E.film.uVisK.value = 0; if (lift.open < .5) doors(1);
  await fly([shot([0, 2.0, 1.63], [0, 6, 1.5], fovFor(62), { at: .42 }), shot([0, -.7, 1.6], [0, 4, 1.55], fovFor(62), { at: .80 }), shot([-.24, -1.98, 1.58], [.33, 0, 1.57], fovFor(66), { at: 1 })].map((q, k, A) => k === A.length - 1 ? Object.assign(s, { f: fovFor(s.f), at: 1 }) : q), 3.8, { bob: .7, e: ease.soft });
  frame(cabin().root); tween(.9, t => { g.doorOpen = 1 - t; }, ease.io, false); arrive('cabin', J.floor); snd('room', 'cabin', 1);
});
/* walk up to the screen until it fills the view */
const dockShot = J.dockShot = (st, name) => {
  const a = st.anchors[name], w = a.size[0] * a.scale.x, h = a.size[1] * a.scale.y, f = 40, asp = innerWidth / innerHeight, sheet = E.page(F[J.floor].key) === 'tall', n = new V3(0, 0, 1).applyQuaternion(a.quaternion), T = Math.tan(f * PI / 360);
  const oh = sheet ? .30 : .80, ow = sheet ? .94 : .86, d = Math.max(h / (2 * T * oh), w / (2 * T * asp * ow)); return { p: a.position.clone().addScaledVector(n, d), t: a.position.clone(), f };
};
const labShot = () => shot([0, 4.55, 1.62], [0, 8.6, 1.55], fovFor(60));
const dockShift = key => key === 'opencv' ? (E.side() ? 0 : innerWidth < 560 ? .17 : tall() ? .08 : 0) : E.page(key) === 'tall' ? .29 : 0;
/** the window changed shape, or a phone was turned: take the same view again */
J.settle = () => {
  if (J.busy) { J.next = J.next || J.settle; return; }
  const f = F[J.floor], p = J.place; let s = null; cam.shift = p === 'dock' ? dockShift(f.key) : 0;
  if (p === 'outside') s = S.cover(); else if (p === 'host') { s = S.host(); if (tall()) s.f = fovFor(40); } else if (p === 'cabin') { s = S.cabin(); s.f = fovFor(s.f); }
  else if (p === 'lobby') cam.fov = fovFor(60); else if (p === 'room') cam.fov = fovFor(f.fov);
  else if (p === 'dock') s = f.key === 'opencv' ? labShot() : dockShot(TOWER.stages[f.key], f.dock);
  if (s) cut(s);
};
J.dock = () => act(async () => {
  const f = F[J.floor], st = TOWER.stages[f.key]; if (J.place === 'dock') return;
  if (f.key === 'opencv') { cam.shift = dockShift(f.key); await fly(labShot(), 1.9, { bob: .7 }); arrive('dock', J.floor); return; }
  const s = dockShot(st, f.dock), via = s.p.clone().lerp(b3(f.stand), .45); via.y = Math.max(s.p.y + .10, 1.42); cam.shift = dockShift(f.key); await fly([{ p: via, t: st.anchors[f.dock].position.clone(), f: fovFor(54), at: .55 }, Object.assign(s, { at: 1 })], 2.7, { bob: .5, e: ease.soft }); arrive('dock', J.floor);
});
J.undock = () => act(async () => { tell('undock'); cam.shift = 0; const f = F[J.floor]; await fly(shot(f.stand, f.look, fovFor(f.fov)), 1.9, { bob: .5 }); arrive('room', J.floor); });

/* the button that doesn't work */
async function dream() {
  arrive('dreaming'); const c = cabin(), was = lift.num; if (lift.open > .5) await moveDoors(0, J.floor === 0); await wait(.35); lift.moving = 1; lift.dreaming = true; snd('dream');
  const y0 = cam.yaw, p0 = cam.pitch, up = E.calm ? 0 : tall() ? .40 : .50, tilt = k => { cam.pitch = p0 + up * k; cam.yaw = y0 - (E.calm ? 0 : .06) * k; };
  await tween(3.0, t => { lift.dream = t * t; tilt(ease.io(clamp(t * 1.25 - .25))); cam.shake = E.calm ? 0 : t * t * .9; lift.num = was + (6.62 - was) * ease.io(Math.min(1, t * 1.15)); }, ease.line); await tween(1.25, t => { lift.dream = 1 + .14 * Math.sin(t * 40); lift.num = 6.62 + .10 * Math.sin(t * 26) * (1 - t); cam.shake = E.calm ? 0 : .9; }, ease.line);
  snd('relay'); await tween(.16, t => { lift.dream = 1 - t; cam.shake = .9 * (1 - t); }, ease.line); lift.dreaming = false; lift.moving = 0; lift.notYet = 5.5; tell('dream'); await wait(.45); await tween(1.5, t => { lift.num = mix(6.62, was, t); tilt(1 - t); }, ease.io); lift.target = null; await wait(.3); arrive('cabin', J.floor);
}
/** straight to a floor, from anywhere */
J.jump = i => act(async () => {
  if (i === 7 && J.place === 'cabin') { press(7); return dream(); }
  tell('undock'); cam.shift = 0; E.film.uVisK.value = 0; await tween(.45, t => { E.film.uFade.value = 1 - t; }, ease.line);
  const s = S.cabin(); s.f = fovFor(s.f); cam.near = .06; nextRooms(); if (J.place === 'outside') tell('leave');
  if (i === 0) { frame(null); show('street'); doors(0); lobbyDoors(0); lift.num = 0; const l = S.lobby(); l.f = fovFor(l.f); cut(l); await tween(.6, t => { E.film.uFade.value = t; }, ease.line); arrive('lobby', 0); snd('room', 'lobby', 1); return; }
  for (const n in TOWER.stages) TOWER.stages[n].doorOpen = 0; show('floors', null); cam.frame = null; frame(cabin().root); cut(s); doors(0); lobbyDoors(0); J.place = 'cabin'; J.floor = J.floor === i ? 0 : J.floor; if (i === 7) { tween(.6, t => { E.film.uFade.value = t; }, ease.line); press(7); await dream(); return; }
  tween(.6, t => { E.film.uFade.value = t; }, ease.line); press(i); await ride(i, true);
});
/** leave the building and start again: back out through the front doors and over the water, to the very first view */
J.outside = () => act(async () => {
  tell('undock'); tell('out'); cam.shift = 0; const inside = !E.calm && (J.place === 'lobby' || J.place === 'host'), street = shot([0, -21, 2.2], [0, 0, 3.9], fovFor(56), { at: .47 }), cover = S.cover();
  if (!inside) { /* from upstairs, or when motion is turned down: fade first */
    await tween(.45, t => { E.film.uFade.value = 1 - t; }, ease.line); E.film.uVisK.value = 0; frame(null); show('street'); streetDoors(0); cut(E.calm ? cover : street); if (E.calm) cam.near = .5; tween(.8, t => { E.film.uFade.value = t; }, ease.line);
  }
  J.place = 'plaza'; J.floor = 0; lift.num = 0; lift.at = 0; lift.target = null; doors(0); lobbyDoors(0); snd('room', 'outside', 2.5);
  if (!E.calm) {
    const away = [{ p: new V3(-2, 9, 64), t: new V3(0, 26, 0), f: fovFor(54), at: inside ? .62 : .26 }, { p: new V3(tall() ? -4 : -20, 22, 230), t: new V3(tall() ? 0 : -26, 104, 0), f: fovFor(48), at: inside ? .80 : .62 }, Object.assign(cover, { at: 1 })];
    if (inside) { snd('glass'); tween(1.3, t => streetDoors(t), ease.io).then(() => wait(1.1)).then(() => tween(1.3, t => streetDoors(1 - t), ease.io)); }
    wait(inside ? 2.9 : .1).then(() => { cam.near = .5; tell('relight'); snd('wind', 3.4); });
    await fly([...(inside ? [shot([0, -.9, 1.66], [0, 9, 1.95], fovFor(60), { at: .20 }), shot([0, -7, 1.62], [0, 4, 2.2], fovFor(58), { at: .33 }), street] : []), ...away], inside ? 7.2 : 4.6, { rush: .18, e: ease.soft });
  } else { tell('relight'); await wait(.8); }
  tell('cover'); arrive('outside', 0);
});

/* ---------- pointer: look around ---------- */
const ptr = J.ptr = { x: 0, y: 0, down: false, id: null, sx: 0, sy: 0, moved: 0 };
addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; } else if (J.place === 'dock' || !ptr.down) { ptr.x = e.clientX / innerWidth * 2 - 1; ptr.y = e.clientY / innerHeight * 2 - 1; } if (ptr.down && e.pointerId === ptr.id) { const dx = e.clientX - ptr.sx, dy = e.clientY - ptr.sy; ptr.sx = e.clientX; ptr.sy = e.clientY; ptr.moved += Math.abs(dx) + Math.abs(dy); if (J.place !== 'dock') { const k = cam.fov / innerHeight * PI / 180 * 1.25; cam.dx = clamp(cam.dx + dx * k, -1.15, 1.15); cam.dy = clamp(cam.dy + dy * k, -.45, .55); } } });
TOWER.engine.renderer.domElement.addEventListener('pointerdown', e => { ptr.down = true; ptr.id = e.pointerId; ptr.sx = e.clientX; ptr.sy = e.clientY; ptr.moved = 0; if (J.busy) J.rate = 2.6; tell('press'); });
addEventListener('pointerup', e => { if (ptr.down && ptr.moved < 6 && e.target === TOWER.engine.renderer.domElement) tell('tap', e); ptr.down = false; }); addEventListener('pointercancel', () => { ptr.down = false; });

/* ---------- every frame ---------- */
const camera = E.camera, q = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'); let time = 0;
J.update = function (dt) {
  time += dt; const d2 = dt * J.rate;
  for (let i = 0; i < jobs.length; i++) { const j = jobs[i]; j.t += j.hurry ? d2 : dt; const r = clamp(j.t / j.secs); j.fn(j.e(r), r, dt); if (r >= 1) { jobs.splice(i--, 1); j.ok(); } }
  const docked = J.place === 'dock' && F[J.floor].key !== 'opencv', free = docked ? 0 : cam.free, out = J.place === 'outside';
  if (!ptr.down && (J.busy || docked)) { cam.dx = damp(cam.dx, 0, 2.4, dt); cam.dy = damp(cam.dy, 0, 2.4, dt); }
  cam.lx = damp(cam.lx, -ptr.x * (out ? .02 : .075) * free, 3.2, dt); cam.ly = damp(cam.ly, -ptr.y * (out ? .012 : .045) * free, 3.2, dt);
  cam.sway = docked || E.calm ? 0 : damp(cam.sway || 0, 1, 2, dt); const sh = cam.shake, sway = cam.sway; let yaw = cam.yaw + cam.lx + cam.dx + sway * Math.sin(time * .31) * .0035, pitch = clamp(cam.pitch + cam.ly + cam.dy + sway * Math.sin(time * .43 + 1) * .0028, -1.5, 1.5);
  if (lift.moving && !E.calm) { pitch += Math.sin(time * 31) * .0007; yaw += Math.sin(time * 23) * .0005; }
  camera.position.copy(cam.p); camera.position.y += (Math.abs(Math.sin(cam.step / .78 * PI)) - .5) * .028 * cam.bob * sway + sh * .004 * Math.sin(time * 57); camera.position.x += Math.sin(cam.step / .78 * PI) * .010 * cam.bob * sway + sh * .003 * Math.sin(time * 71);
  const drift = cam.drift = damp(cam.drift === undefined ? 1 : cam.drift, out && !J.busy ? 1 : 0, 1.7, dt); /* floats a little over the bay, and settles before it flies */
  if (drift > .0005) { camera.position.x += (Math.sin(time * .11) * 7 * sway - ptr.x * 9) * drift; camera.position.y += (Math.sin(time * .17) * 2 * sway + ptr.y * 4) * drift; }
  if (cam.frame) { cam.frame.localToWorld(camera.position); yaw += cam.frame.rotation.y; }
  eul.set(pitch, yaw, sh * .0016 * Math.sin(time * 43)); camera.quaternion.setFromEuler(eul); camera.near = damp(camera.near, cam.near, 20, dt); if (Math.abs(camera.near - cam.near) < .002) camera.near = cam.near; camera.fov = cam.fov;
  cam.shiftNow = damp(cam.shiftNow, cam.shift, 5, dt); if (Math.abs(cam.shiftNow - cam.shift) < .0004) cam.shiftNow = cam.shift; const w = innerWidth, h = innerHeight; if (Math.abs(cam.shiftNow) > .001) camera.setViewOffset(w, h, 0, cam.shiftNow * h, w, h); else if (camera.view) camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  E.mirrorY = J.space === 'street' && camera.position.z > .1 ? -.45 : 0;
  /* rays of the dial follow the lift */
  for (let i = 0; i < 8; i++) { let k = smooth(i - .75, i - .05, lift.num); if (i === 7) k = lift.dreaming ? lift.dream * .5 * (.6 + .4 * Math.sin(time * 37)) : 0; lift.lit[i] = damp(lift.lit[i], k, 9, dt); } if (cabin()) rays();
  if (lift.notYet > 0) lift.notYet -= dt;
};
J.fovFor = fovFor; J.frame = frame; J.reflectOnce = reflectOnce; J.cabin = cabin; J.tall = tall;
}
