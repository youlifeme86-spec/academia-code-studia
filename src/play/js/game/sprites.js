// Optional sprite sheets exported from Unity (menu: Academia → 웹용 스프라이트 시트 만들기).
// Put <name>.png + <name>.json in assets/sprites/ and list the name in assets/sprites/sheets.json,
// e.g. ["player"]. Missing files are fine: the code-drawn art is used instead.

/** Loaded sheets by name: {img, meta}. */
export const sheets = {};

/** Loads every sheet listed in assets/sprites/sheets.json (quietly skips anything missing). */
export async function loadSheets(base = 'assets/sprites/') {
  let names = [];
  try { const r = await fetch(base + 'sheets.json', { cache: 'no-cache' }); if (r.ok) names = await r.json(); } catch { return; }
  await Promise.all(names.map(async (n) => {
    try {
      const meta = await (await fetch(`${base}${n}.json`, { cache: 'no-cache' })).json();
      const img = new Image(); img.src = `${base}${n}.png`;
      await img.decode();
      sheets[n] = { img, meta };
    } catch { /* keep the code-drawn art */ }
  }));
}

/** Source rectangle of an animation frame: [sx, sy, sw, sh], or null when the sheet or animation is missing. */
export function frameRect(sheet, anim, t) {
  const m = sheet.meta, a = m.anims[anim] ?? m.anims.idle ?? Object.values(m.anims)[0];
  if (!a) return null;
  const f = Math.floor(t * m.fps) % a.frames;
  return [f * m.frameW, a.row * m.frameH, m.frameW, m.frameH];
}
