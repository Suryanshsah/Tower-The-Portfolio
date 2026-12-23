/* Every sound is made by the browser. Nothing plays until someone presses a button. */
'use strict';
{
const S = TOWER.sound = { on: true }; let c, out, wet, noise, room = null, motor = null, lastV = 0, nextNote = 0, beat = 0;
const now = () => c.currentTime, live = () => c && S.on && c.state === 'running';
const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
const G = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; };
function tone(f, { t = now(), a = .005, d = .4, v = .2, type = 'sine', to, w = .3, slide = d } = {}) { const o = c.createOscillator(), g = G(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + slide); env(g, t, a, v, d); o.connect(g); g.connect(out); if (w) { const x = G(w); g.connect(x); x.connect(wet); } o.start(t); o.stop(t + a + d + .05); }
function hiss({ t = now(), a = .01, d = .3, v = .2, f = 1200, q = .8, to, type = 'bandpass', w = .2 } = {}) { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = G(); s.buffer = noise; s.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + a + d); env(g, t, a, v, d); s.connect(b); b.connect(g); g.connect(out); if (w) { const x = G(w); g.connect(x); x.connect(wet); } s.start(t, Math.random()); s.stop(t + a + d + .05); }
S.start = () => {
  if (c) { c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { c = new A(); } catch (e) { return; }
  out = G(S.on ? .62 : 0); const lim = c.createDynamicsCompressor(); out.connect(lim); lim.connect(c.destination); const n = c.sampleRate * 2; noise = c.createBuffer(1, n, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const ir = c.createBuffer(2, c.sampleRate * 1.9, c.sampleRate); for (let k = 0; k < 2; k++) { const x = ir.getChannelData(k); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 3.2; } const cv = c.createConvolver(); cv.buffer = ir; wet = G(.5); wet.connect(cv); cv.connect(out); c.resume(); S.room(S.want || 'outside', 2);
};
S.set = v => { S.on = v; if (v) S.start(); if (c) out.gain.setTargetAtTime(v ? .62 : 0, now(), .12); };
/* slow chords, a different one for each floor, a little brighter the higher you are */
const N = n => 440 * 2 ** ((n - 69) / 12), CH = { outside: [38, 45, 54, 61, 64], lobby: [43, 50, 59, 66], cabin: [41, 48], frontend: [40, 47, 56, 63, 66], backend: [36, 43, 51, 58], fullstack: [39, 46, 55, 62], opencv: [42, 49, 58, 65, 68], video: [37, 44, 52, 59, 63], photo: [45, 52, 61, 68, 71] };
S.room = (name, secs = 2) => {
  S.want = name; if (!c || (room && room.name === name)) return; const t = now(); if (room) { const r = room; r.g.gain.setTargetAtTime(0, t, secs / 3); setTimeout(() => r.stop.forEach(o => { try { o.stop(); } catch (e) { } }), secs * 2200); }
  const g = G(0), f = c.createBiquadFilter(), stop = []; f.type = 'lowpass'; f.frequency.value = name === 'cabin' ? 240 : 620; (CH[name] || CH.lobby).forEach((k, i) => { for (const d of [-5, 5]) { const o = c.createOscillator(), v = G(.040 / (1 + i * .22)); o.type = i ? 'triangle' : 'sine'; o.frequency.value = N(k); o.detune.value = d + i; o.connect(v); v.connect(f); o.start(); stop.push(o); } });
  const l = c.createOscillator(), lg = G(160); l.frequency.value = .07; l.connect(lg); lg.connect(f.frequency); l.start(); stop.push(l); f.connect(g); g.connect(out); const x = G(.5); g.connect(x); x.connect(wet);
  if (name === 'outside' || name === 'lobby') { const s = c.createBufferSource(), b = c.createBiquadFilter(), v = G(name === 'outside' ? .055 : .010), lf = c.createOscillator(), la = G(name === 'outside' ? .03 : .004); s.buffer = noise; s.loop = true; b.type = 'lowpass'; b.frequency.value = 520; lf.frequency.value = .11; lf.connect(la); la.connect(v.gain); s.connect(b); b.connect(v); v.connect(g); s.start(); lf.start(); stop.push(s, lf); }
  if (name === 'backend') { const s = c.createBufferSource(), b = c.createBiquadFilter(), v = G(.03); s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.frequency.value = 340; b.Q.value = 1.4; s.connect(b); b.connect(v); v.connect(g); s.start(); stop.push(s); }
  g.gain.setTargetAtTime(1, t, secs / 3); room = { name, g, stop }; nextNote = t + .6; beat = 0;
};
/* lift music: a small vibraphone that only plays inside the lift */
const TUNE = [[65, 0, 76, 0, 72, 69, 0, 72], [62, 0, 74, 0, 69, 65, 0, 69], [67, 0, 74, 0, 70, 65, 0, 70], [60, 0, 76, 0, 70, 67, 0, 64]];
S.tick = () => { if (!live() || !room || room.name !== 'cabin') return; while (nextNote < now() + .25) { const bar = TUNE[Math.floor(beat / 8) % 4], n = bar[beat % 8]; if (n) { tone(N(n + 12), { t: nextNote, a: .004, d: 1.1, v: .034, w: .5 }); tone(N(n + 24), { t: nextNote, a: .003, d: .35, v: .009, w: .5 }); } if (beat % 8 === 0) tone(N(bar[0] - 24), { t: nextNote, a: .02, d: 1.2, v: .06, type: 'triangle', w: .1 }); nextNote += beat % 2 ? .20 : .30; beat++; } };
const fx = (n, f) => { S[n] = (...a) => { if (live()) f(...a); }; };
fx('click', () => { hiss({ d: .03, v: .16, f: 2600, w: .1 }); tone(190, { d: .06, v: .10, to: 120, w: .1 }); });
fx('ding', () => { tone(1318, { d: 1.5, v: .11, w: .8 }); tone(2637, { d: .7, v: .03, w: .8 }); tone(1046, { t: now() + .20, d: 1.8, v: .10, w: .8 }); });
fx('doors', () => { hiss({ a: .35, d: .85, v: .085, f: 520, to: 900, w: .5 }); tone(74, { a: .2, d: 1, v: .05, type: 'triangle' }); });
fx('thud', () => { tone(88, { d: .22, v: .22, to: 46, w: .5 }); hiss({ d: .08, v: .05, f: 420 }); });
fx('glass', () => { hiss({ a: .25, d: .9, v: .045, f: 1700, to: 2600, w: .5 }); });
fx('step', p => { const soft = p === 'room' || p === 'hall'; hiss({ d: soft ? .07 : .06, v: soft ? .045 : .075, f: soft ? 320 : 900 + Math.random() * 300, q: 1.1, w: soft ? .15 : .7 }); });
fx('wind', secs => { hiss({ a: secs * .45, d: secs * .5, v: .34, f: 260, to: 1100, q: .5, w: .2 }); hiss({ a: secs * .5, d: secs * .4, v: .10, f: 1800, to: 3400, q: .7 }); });
fx('shutter', () => { hiss({ d: .025, v: .30, f: 3400 }); hiss({ t: now() + .07, d: .05, v: .24, f: 1800 }); tone(150, { t: now() + .07, d: .05, v: .16 }); hiss({ t: now() + .1, a: .3, d: .8, v: .02, f: 5200, w: 0 }); });
fx('data', () => { for (let i = 0; i < 9; i++) tone(620 + (i * 137) % 700, { t: now() + i * .055, d: .06, v: .028, type: 'triangle', w: .5 }); });
fx('key', () => { hiss({ d: .018, v: .05, f: 2900 + Math.random() * 900, w: .05 }); });
fx('voice', ch => { const t = now(); if (t - lastV < .055) return; lastV = t; const k = (ch || 'a').toLowerCase().charCodeAt(0) % 12; tone(250 + k * 14, { d: .075, v: .05, type: 'triangle', to: 220 + k * 18, w: .15 }); });
fx('dream', () => { const t = now(); [50, 57, 62, 66, 69].forEach((n, i) => tone(N(n), { t: t + i * .28, a: 1.6, d: 2.0 - i * .1, v: .05, type: 'triangle', w: .9 })); tone(42, { a: 2.4, d: 1.3, v: .25, to: 66, type: 'sawtooth', w: 0, slide: 3.4 }); });
fx('relay', () => { hiss({ d: .05, v: .34, f: 1500 }); tone(120, { d: .3, v: .3, to: 34 }); });
S.motor = (on, dir = 1) => { if (!c) return; const t = now(); if (on && !motor) { const g = G(0), f = c.createBiquadFilter(), a = c.createOscillator(), b = c.createOscillator(); f.type = 'lowpass'; f.frequency.value = 260; a.type = 'sawtooth'; b.type = 'triangle'; a.frequency.setValueAtTime(38, t); a.frequency.linearRampToValueAtTime(dir > 0 ? 62 : 54, t + 1.4); b.frequency.setValueAtTime(76, t); b.frequency.linearRampToValueAtTime(dir > 0 ? 125 : 107, t + 1.4); a.connect(f); b.connect(f); f.connect(g); g.connect(out); g.gain.setTargetAtTime(.085, t, .4); a.start(); b.start(); motor = { g, a, b }; } else if (!on && motor) { const m = motor; motor = null; for (const o of [m.a, m.b]) { o.frequency.cancelScheduledValues(t); o.frequency.setTargetAtTime(30, t, .3); } m.g.gain.setTargetAtTime(0, t, .22); setTimeout(() => { m.a.stop(); m.b.stop(); }, 1800); } };
document.addEventListener('visibilitychange', () => { if (c) document.hidden ? c.suspend() : S.on && c.resume(); });
}
