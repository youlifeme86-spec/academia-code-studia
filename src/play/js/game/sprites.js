// Optional sprite sheets.
//  - Unity/SPUM export (menu: Academia → 웹용 스프라이트 시트 만들기): <name>.png + <name>.json, listed as "name".
//  - sprite-gen output (github.com/aldegad/sprite-gen): a folder with sprite-sheet-alpha.png + manifest.json,
//    listed as {"name", "dir", "frameWorld"} — frameWorld = how many world tiles one cell covers.
// Everything is listed in assets/sprites/sheets.json. Missing files are fine: the code-drawn art is used instead.

/** Loaded sheets by name: {img, meta}. meta: {frameW, frameH, fps, frameWorld, pivotX, pivotY, facesLeft, scale?, anims:{name:{row, frames, fps?}}} */
export const sheets = {};

/**
 * Turns a sprite-gen manifest.json into the meta shape above.
 * sprite-gen draws characters facing right, standing on the cell's bottom margin.
 * @param {object} man manifest.json
 * @param {{frameWorld?:number}} entry the sheets.json entry
 */
export function metaFromGen(man, entry = {}) {
  const a = man.animation, anims = {};
  for (const [name, r] of Object.entries(a.rows)) anims[name] = { row: r.row, frames: r.frames, fps: r.fps, loop: r.loop };
  if (anims.walk && !anims.run) anims.run = anims.walk;
  const margin = man.cell?.safe_margin_y ?? man.cell?.safe_margin ?? Math.round(a.cellHeight * 0.094);
  return {
    frameW: a.cellWidth, frameH: a.cellHeight, fps: anims.idle?.fps ?? 8, scale: 1,
    frameWorld: entry.frameWorld ?? 1.3, pivotX: 0.5, pivotY: margin / a.cellHeight, facesLeft: false, anims,
  };
}

/** Single PNGs that replace code art, by key: 'icon/<id>' and 'building/<id>' (see assets/images.json). */
export const images = {};

/** Loads the PNGs listed in assets/images.json: {"icons": [ids], "buildings": [ids], "story": [ids]}. Missing files are skipped. */
export async function loadImages(base = 'assets/') {
  let list = {};
  try { const r = await fetch(base + 'images.json', { cache: 'no-cache' }); if (r.ok) list = await r.json(); } catch { return; }
  const jobs = [...(list.icons ?? []).map((id) => ['icon/' + id, `${base}icons/${id}.png`]), ...(list.buildings ?? []).map((id) => ['building/' + id, `${base}buildings/${id}.png`]),
    ...(list.story ?? []).map((id) => ['story/' + id, `${base}story/${id}.png`]), ...(list.rooms ?? []).map((id) => ['room/' + id, `${base}rooms/${id}.png`]), ...(list.ui ?? []).map((id) => ['ui/' + id, `${base}ui/${id}.png`]),
    ...(list.strips ?? []).map((id) => ['strip/' + id, `${base}sprites/gen/${id}/strip.png`])];
  await Promise.all(jobs.map(async ([key, src]) => { try { const im = new Image(); im.src = src; await im.decode(); images[key] = im; } catch { /* keep code art */ } }));
}

/** Loads every sheet listed in assets/sprites/sheets.json (quietly skips anything missing). */
export async function loadSheets(base = 'assets/sprites/') {
  let list = [];
  try { const r = await fetch(base + 'sheets.json', { cache: 'no-cache' }); if (r.ok) list = await r.json(); } catch { return; }
  await Promise.all(list.map(async (e) => {
    try {
      const gen = typeof e === 'object', name = gen ? e.name : e;
      const meta = gen ? metaFromGen(await (await fetch(`${base}${e.dir}/manifest.json`, { cache: 'no-cache' })).json(), e)
        : await (await fetch(`${base}${name}.json`, { cache: 'no-cache' })).json();
      const img = new Image(); img.src = gen ? `${base}${e.dir}/sprite-sheet-alpha.png` : `${base}${name}.png`;
      await img.decode();
      sheets[name] = { img, meta, dir: gen ? base + e.dir + '/' : '' };
    } catch { /* keep the code-drawn art */ }
  }));
}

/**
 * Loads a recoloured copy of a loaded sprite-gen sheet (same layout, e.g. hair/red.png) as sheets[key].
 * Resolves to the sheet, or to null when the base sheet or the file is missing.
 * @param {string} key name to store it under
 * @param {string} baseName the already loaded sheet it copies
 * @param {string} file PNG path relative to the base sheet's folder
 */
export function loadVariant(key, baseName, file) {
  if (sheets[key]) return Promise.resolve(sheets[key]);
  const b = sheets[baseName];
  if (!b?.dir) return Promise.resolve(null);
  return (pending[key] ??= (async () => {
    try { const img = new Image(); img.src = b.dir + file; await img.decode(); return (sheets[key] = { img, meta: b.meta, dir: b.dir }); }
    catch { return null; } finally { delete pending[key]; }
  })());
}
const pending = {};

/**
 * Source rectangle of an animation frame: [sx, sy, sw, sh], or null when the sheet or animation is missing.
 * Clips with loop:false hold their last frame.
 */
export function frameRect(sheet, anim, t) {
  const m = sheet.meta, a = m.anims[anim] ?? m.anims.idle ?? Object.values(m.anims)[0];
  if (!a) return null;
  const n = Math.floor(Math.max(0, t) * (a.fps ?? m.fps));
  const f = a.loop === false ? Math.min(n, a.frames - 1) : n % a.frames;
  return [f * m.frameW, a.row * m.frameH, m.frameW, m.frameH];
}

/** A data URL of one frame (for DOM pictures such as the lab portrait). Cached per sheet. */
export function frameUrl(sheet, anim = 'idle', t = 0) {
  const r = frameRect(sheet, anim, t); if (!r) return '';
  const key = anim + ':' + r.join(',');
  if ((sheet.urls ??= {})[key]) return sheet.urls[key];
  const c = document.createElement('canvas'); c.width = r[2]; c.height = r[3];
  c.getContext('2d').drawImage(sheet.img, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
  return (sheet.urls[key] = c.toDataURL());
}
