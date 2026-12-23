/* Starts everything, keeps the picture moving and shows the right buttons for where you are. */
'use strict';
{
const $ = s => document.querySelector(s), C = window.CONTENT, body = document.body;
if (!TOWER.engine || !TOWER.engine.ok || !TOWER.journey || !TOWER.journey.update || !TOWER.live || !TOWER.live.update || !TOWER.ui) { /* no 3D on this device */
  const m = $('#plain'); $('#cover').hidden = false; $('#enter').hidden = true; $('#lede').textContent = `${C.role}. ${C.intro}`; if (TOWER.ui) TOWER.ui.plain('Your browser could not start the 3D view, so here is everything as a page.'); else $('#toPlain').outerHTML = `<a class="btn main" href="${C.contact.linkedin}">Find me on LinkedIn</a>`;
} else {
const E = TOWER.engine, W = TOWER.world, J = TOWER.journey, L = TOWER.live, S = TOWER.sound, UI = TOWER.ui, F = TOWER.floors, V3 = THREE.Vector3;
$('#lede').textContent = `${C.role}. This tower is my portfolio, with one floor for each thing I do.`;
E.scene.add(W.root); W.setView({}); W.uniforms.uLit.value = 0; E.resize(); J.cut(J.shots.cover());

/* ---------- markers that sit on things in the room ---------- */
const layer = $('#pins'), v = new V3(), pins = []; let keys = null;
const project = o => { o.getWorldPosition(v); v.project(E.camera); return v.z > 1 || v.z < -1 ? null : { x: (v.x * .5 + .5) * innerWidth, y: (.5 - v.y * .5) * innerHeight }; };
const pin = (label, anchor, dy, fn) => { const b = document.createElement('button'); b.className = 'pin'; b.type = 'button'; b.textContent = label; b.onclick = fn; layer.append(b); pins.push({ b, a: anchor, dy }); };
const topOf = a => { a.localToWorld(v.set(0, a.size[1] / 2, 0)); v.project(E.camera); return (.5 - v.y * .5) * innerHeight; };
const clearPins = () => { pins.splice(0).forEach(p => p.b.remove()); if (keys) { keys.forEach(k => k.b.remove()); keys = null; } if (L.rings) L.rings.forEach(r => { r.hover = 0; }); };
const liftKeys = () => { const st = TOWER.stages.cabin; keys = F.map((f, i) => { const b = document.createElement('button'); b.className = 'key'; b.type = 'button'; b.setAttribute('aria-label', i === 7 ? 'My dream, not working yet' : `Floor ${f.n}, ${f.name}`); b.onclick = () => J.press(i); b.onpointerenter = b.onfocus = () => { L.rings[i].hover = 1; }; b.onpointerleave = b.onblur = () => { L.rings[i].hover = 0; }; layer.append(b); return { b, a: st.anchors['btn' + i], i }; }).reverse(); keys.forEach(k => layer.append(k.b)); };
const movePins = () => {
  for (const p of pins) { const q = project(p.a), on = q && q.x > -60 && q.x < innerWidth + 60 && q.y > 40; p.b.style.visibility = on ? '' : 'hidden'; if (on) { const w = p.b.offsetWidth, x = clamp(q.x - w / 2, 10, innerWidth - w - 10), y = clamp(p.dy === null ? topOf(p.a) - 62 : q.y + p.dy, 66, innerHeight - 60); p.b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; } }
  if (keys) for (const k of keys) { const q = project(k.a); k.b.style.visibility = q ? '' : 'hidden'; if (!q) continue; k.a.getWorldPosition(v); const s = innerHeight / (2 * Math.tan(E.camera.fov * Math.PI / 360) * v.distanceTo(E.camera.position)), w = .40 * s, h = .134 * s; k.b.style.width = w + 'px'; k.b.style.height = h + 'px'; k.b.style.transform = `translate(${q.x - w / 2}px,${q.y - h / 2}px)`; }
};

/* ---------- the card in the corner ---------- */
const card = $('#card'), dock = $('#dock'), back = $('#stepBack'), chat = $('#chat'), hint = $('#hint');
const say = (title, text, btns) => { card.hidden = false; card.style.animation = 'none'; void card.offsetWidth; card.style.animation = ''; card.innerHTML = `<h2>${title}</h2><p>${text}</p><div class="row">${btns.map(([t], i) => `<button class="btn small ${i ? 'plain' : 'main'}" type="button" data-b="${i}">${t}</button>`).join('')}</div>`; card.onclick = e => { const b = e.target.closest('[data-b]'); if (b) btns[b.dataset.b][1](); }; };
let at = '';
const hide = () => { clearPins(); card.hidden = chat.hidden = dock.hidden = back.hidden = hint.hidden = true; card.className = ''; dock.innerHTML = ''; dock.className = ''; dock.removeAttribute('style'); at = ''; };
const focusIn = el => { const f = el.querySelector('[data-focus]'); if (f) f.focus({ preventScroll: true }); };
let told = false;
const place = p => {
  if (p === 'riding' || p === 'dreaming') { hide(); return; } hide(); const f = F[J.floor], st = TOWER.stages[f.key];
  if (p === 'lobby') { say('Reception', `Say hello at the desk, or go straight up. ${told ? '' : 'Drag to look around.'}`, [['Talk to ' + UI.esc(C.name.split(' ')[0]), J.toHost], ['Take the lift', J.takeLift]]); told = true; pin('Talk to me', st.anchors.host_face, -86, J.toHost); pin('Lift', st.anchors.lift, 0, J.takeLift); pin('Floor list', st.anchors.directory, 0, UI.floors); }
  else if (p === 'host') { UI.chat(); reframe(); }
  else if (p === 'cabin') { liftKeys(); const notYet = J.dreamed, missed = J.missed; J.dreamed = false; J.missed = null; say(notYet ? 'My dream' : missed ? 'That floor did not load' : 'Choose a floor', notYet ? `${UI.esc(C.dream)} One day these doors will open here.` : missed ? `Check your connection, then press ${missed} again.` : 'Press a button on the brass panel.', [['Floor list', UI.floors], ...(J.floor === 0 ? [['Back to reception', () => J.press(0)]] : [[`Back to ${f.short}`, () => J.press(J.floor)]])]); }
  else if (p === 'room') { say(f.name, f.note, [[f.go, J.dock], ['Back to the lift', J.back]]); pin(f.pin, f.key === 'opencv' ? st.anchors.hand : st.anchors[f.dock], f.key === 'photo' ? -84 : f.key === 'opencv' ? -150 : null, J.dock); }
  else if (p === 'dock') { if (f.key === 'opencv') { UI.lab(); focusIn(card); reframe(); return; } dock.hidden = back.hidden = false; UI.dock[f.key](dock); fit(); focusIn(dock); }
};
/* on upright phones a panel covers the lower part, so raise the view until the thing you came for is in the middle of what is left */
const clearOf = (thing, panel) => {
  if (!J.tall() || E.side()) return; E.scene.updateMatrixWorld(); const H = innerHeight, q = project(thing); if (!q) return;
  const top = H - Math.max(H - panel.getBoundingClientRect().top, parseFloat(getComputedStyle(panel).maxHeight) || 0); J.cam.shift = clamp((q.y + J.cam.shiftNow * H - (62 + top) / 2) / H, 0, .42);
};
const reframe = () => { if (J.place === 'host') clearOf(TOWER.stages.lobby.anchors.host_face, chat); else if (J.place === 'dock' && J.floor === 4) clearOf(TOWER.stages.opencv.anchors.hand, card); };
/* line the page up with the screen it is standing in for */
function fit() {
  if (J.place !== 'dock' || dock.hidden) return; const f = F[J.floor], st = TOWER.stages[f.key], a = st.anchors[f.dock];
  const how = E.page(f.key), put = css => { if (css === at) return; at = css; dock.style.cssText = css; back.style.right = E.side() ? innerWidth - $('#bar nav').getBoundingClientRect().left + 8 + 'px' : ''; back.style.top = how === 'tall' ? Math.round(innerHeight * .39) - 54 + 'px' : ''; back.style.bottom = how === 'tall' ? 'auto' : ''; };
  if (how === 'tall') return put(`left:0;right:0;bottom:0;top:${Math.round(innerHeight * .39)}px`);
  if (how === 'wide') return put('left:env(safe-area-inset-left,0px);right:env(safe-area-inset-right,0px);bottom:0;top:58px');
  const [w, h] = a.size, P = [[-w / 2, h / 2], [w / 2, -h / 2]].map(([x, y]) => { a.localToWorld(v.set(x, y, 0)).project(E.camera); return [(v.x * .5 + .5) * innerWidth, (.5 - v.y * .5) * innerHeight]; }); put(`left:${P[0][0].toFixed(1)}px;top:${P[0][1].toFixed(1)}px;width:${(P[1][0] - P[0][0]).toFixed(1)}px;height:${(P[1][1] - P[0][1]).toFixed(1)}px`);
}
J.on((what, x) => {
  if (what === 'place') { place(x); if (x === 'dock') setTimeout(fit, 60); }
  if (what === 'leave') { body.classList.remove('is-outside'); hide(); }
  if (what === 'out') { body.classList.add('is-leaving'); told = J.dreamed = false; J.missed = null; }
  if (what === 'relight') lit = 0; /* the name lights up again, letter by letter */
  if (what === 'cover') { hide(); body.classList.remove('is-leaving'); body.classList.add('is-outside'); $('#enter').focus({ preventScroll: true }); }
  if (what === 'undock') hide();
  if (what === 'busy') { if (x) { clearPins(); if (!card.hidden) card.hidden = true; chat.hidden = true; } }
  if (what === 'dream') J.dreamed = true;
  if (what === 'press' && J.floor === 4 && L.hand) L.hand.pinch = 1;
  if (what === 'missed') J.missed = x;
  if (what === 'error' && J.place !== 'outside') setTimeout(J.outside); /* anything unexpected: start again at the front */
});
addEventListener('pointerup', () => { if (L.hand) L.hand.pinch = 0; });

/* ---------- buttons that are always there ---------- */
const enter = $('#enter'), fill = $('#enterFill'), txt = $('#enterText'); let ready = false, wants = false;
const go = () => { S.start(); if (!ready) { wants = true; enter.classList.add('loading'); txt.textContent = 'Opening the doors'; return; } J.enter(); };
enter.onclick = go; $('#toPlain').onclick = () => UI.plain(); $('#openFloors').onclick = () => { if (ready) UI.floors(); else go(); }; $('#openContact').onclick = UI.contactBox; $('#home').onclick = $('#exit').onclick = () => J.soon(J.outside); back.onclick = () => J.undock();
const sb = $('#soundBtn'); sb.onclick = () => { S.set(!S.on); sb.setAttribute('aria-pressed', S.on); sb.textContent = S.on ? 'Sound on' : 'Sound off'; };
addEventListener('keydown', e => { if (document.querySelector('dialog[open]') || !$('#plain').hidden) return; if (/INPUT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range') return; if (e.key === 'Escape') { if (J.place === 'dock') J.undock(); else if (J.place === 'host') J.toLobby(); else if (J.place === 'room') J.back(); } if (J.place === 'cabin' && /^[0-7g]$/i.test(e.key)) J.press(/g/i.test(e.key) ? 0 : +e.key); });
addEventListener('wheel', e => { if (J.place === 'outside' && !J.busy && e.deltaY > 12 && ready && $('#plain').hidden && !document.querySelector('dialog[open]')) go(); }, { passive: true });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { E.resize(); J.settle(); requestAnimationFrame(() => requestAnimationFrame(() => { fit(); if (!J.busy) reframe(); })); }, 120); });

/* ---------- the loop ---------- */
let last = performance.now(), lit = 0; const U = TOWER.uniforms;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (!$('#plain').hidden || document.hidden) return; const dt = Math.min(.05, raw); U.uTime.value += dt;
  if (lit < 1) { lit = E.calm ? 1 : Math.min(1, lit + dt / 3.4); W.uniforms.uLit.value = lit; }
  J.update(dt); L.update(dt, U.uTime.value); W.update(E.camera); movePins(); if (J.place === 'dock') fit(); E.render(); S.tick(); if (ready) E.watch(raw); TOWER.frames = (TOWER.frames || 0) + 1;
}
/* first the outside, as soon as it can be drawn; then the rooms, while you are already looking at it */
const outside = E.warm(W.root, E.passes).then(() => new Promise(r => {
  requestAnimationFrame(t => { last = t; frame(t); $('#view').classList.add('on'); setTimeout(() => { const s = $('#still'); if (s) s.remove(); }, 1600); r(); });
  setTimeout(r, 400); /* in a tab nobody is looking at yet nothing is drawn, but the rooms can be made ready */
})); E.warm(E.walls);
E.renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); UI.plain('The 3D view stopped. Reload the page to try it again.'); });
document.fonts && Promise.all([document.fonts.load('800 40px "Big Shoulders Display"'), document.fonts.load('700 40px "Big Shoulders Display"'), document.fonts.load('600 20px Mukta'), document.fonts.load('400 20px Mukta')]).catch(() => 0).then(() => J.boot(k => { fill.style.transform = `scaleX(${k})`; }, outside)).then(() => { ready = true; enter.classList.remove('loading'); txt.textContent = 'Enter the building'; if (wants) J.enter(); }).catch(e => { console.error(e); UI.plain('Part of the tower did not load, so here is everything as a page.'); });
}
}
