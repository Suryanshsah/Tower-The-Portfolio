/* Runs first. Lets the opening picture appear, then starts the 3D engine and unpacks the first three scenes side by side with it. */
'use strict';
const TOWER = window.TOWER = { packs: {}, stages: {}, uniforms: {}, updates: [] };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
TOWER.phone = matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 560;
/** a short pause, so the page can draw and answer clicks between pieces of work */
TOWER.rest = () => new Promise(r => setTimeout(r));
/* every file in scenes/ calls this with its contents */
TOWER.pack = (name, meta, geo, img) => { TOWER.packs[name] = { meta, geo, img }; };
{
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); no(new Error('Could not load ' + src)); }; document.head.append(s); });
const bytes = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const b = atob(s), n = b.length, a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = b.charCodeAt(i); return a; };
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

/* Where the browser can, pictures are unpacked away from the page, so nothing stutters while a room arrives. Tried once on a tiny picture: it has to come back turned over and half the size. */
const turned = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const canUnpack = (async () => {
  const c = document.createElement('canvas'); c.width = 2; c.height = 4; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#f00'; x.fillRect(0, 0, 2, 2); x.fillStyle = '#00f'; x.fillRect(0, 2, 2, 2);
  const b = await createImageBitmap(await new Promise(r => c.toBlob(r)), Object.assign({ resizeWidth: 1, resizeHeight: 2, resizeQuality: 'medium' }, turned));
  x.clearRect(0, 0, 2, 4); x.drawImage(b, 0, 0); const p = x.getImageData(0, 0, 1, 2).data; return b.width === 1 && b.height === 2 && p[2] > 200 && p[4] > 200;
})().catch(() => false);

async function unpack(name) {
  const { meta, geo, img } = TOWER.packs[name]; delete TOWER.packs[name];
  await TOWER.rest(); const buf = bytes(geo).buffer; await TOWER.rest();
  /* phones get the pictures at half the size, to save memory */
  let pic = null, size = null; const smaller = p => p.width > 2048 ? { resizeWidth: p.width >> 1, resizeHeight: p.width >> 1, resizeQuality: 'medium' } : null;
  if (TOWER.phone) size = smaller(pic = await picture(img));
  if (await canUnpack) { const b = await createImageBitmap(new Blob([bytes(img.slice(img.indexOf(',') + 1))], { type: img.slice(5, img.indexOf(';')) }), Object.assign({}, size, turned)).catch(() => null); if (b) return { meta, buf, pic: b, turned: true }; }
  pic = pic || await picture(img); if (pic.decode) await pic.decode().catch(() => 0);
  if (size) { const c = document.createElement('canvas'); c.width = c.height = size.resizeWidth; c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height); pic = c; }
  return { meta, buf, pic, turned: false };
}

/** Download a scene and unpack it. Ask as often as you like, it happens once; E.load takes the result away. */
const coming = {}; let queue = Promise.resolve();
TOWER.get = name => coming[name] || (coming[name] = script(`scenes/${name}.js`).then(() => { const job = queue.then(() => unpack(name)); if (TOWER.phone) queue = job.catch(() => 0); /* one at a time there */ return job; }).catch(e => { delete coming[name]; throw e; }));
TOWER.take = async name => { const x = await TOWER.get(name); delete coming[name]; return x; };

/* On upright phones the whole tower stands above the words, however tall the screen is. This is where the camera goes for that: D away, looking at height y. */
TOWER.tall = () => innerWidth / innerHeight < .9;
TOWER.tallShot = () => { const H = innerHeight, el = document.getElementById('cover'), end = clamp(el ? el.offsetTop - 10 : H * .62, H * .42, H * .8), s = (end - 84) / 345, f = 40; return { f, D: clamp(H / (s * 2 * Math.tan(f * Math.PI / 360)), 520, 1250), y: 345 - (H / 2 - 84) / s }; };
/* The opening picture goes exactly where the camera will put the tower, so the live view can take over without a jump. It was taken from D 950, y -14, f 54.2. */
const place = () => {
  const img = document.querySelector('#still img'); if (!img) return; if (!TOWER.tall()) { img.style.cssText = ''; return; }
  const down = (h, { D, y, f }) => .5 - D * (h - y) / ((h - 40) * (y - 40) + D * D) / Math.tan(f * Math.PI / 360) / 2; /* how far down the picture something h high shows: 0 top, 1 bottom */
  const c = TOWER.tallShot(), was = { D: 950, y: -14, f: 54.2 }, top = down(345, c) * innerHeight, tall = (down(0, c) * innerHeight - top) / (down(0, was) - down(345, was));
  img.style.cssText = `inset:auto;left:50%;width:auto;max-width:none;transform:translateX(-50%);height:${tall.toFixed(1)}px;top:${Math.min(0, top - down(345, was) * tall).toFixed(1)}px`;
};
addEventListener('resize', place);

let on = false;
const start = () => {
  if (on) return; on = true;
  for (const n of ['plaza', 'lobby', 'cabin']) TOWER.get(n).catch(() => 0);
  for (const f of ['vendor/three.min.js', 'js/engine.js', 'js/world.js', 'js/journey.js', 'js/live.js', 'js/sound.js', 'js/screens.js', 'js/main.js']) { const s = document.createElement('script'); s.src = f; s.async = false; document.body.append(s); }
};
const letters = Promise.all(['800 40px "Big Shoulders Display"', '600 20px Mukta', '400 20px Mukta'].map(f => document.fonts.load(f))).catch(() => 0).then(() => { place(); document.getElementById('still').classList.add('on'); });
Promise.all([document.querySelector('#still img').decode().catch(() => 0), letters]).then(() => requestAnimationFrame(() => requestAnimationFrame(start))); setTimeout(start, 900);
}
