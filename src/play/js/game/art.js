// Pixel art drawn in code (no image files). 16 pixels = 1 map cell.
// Later these can be swapped for PNG sprite sheets exported from Unity/SPUM (see sprites.js).
import { isTypedWeapon } from '../core/weapons.js';
import { images } from './sprites.js';
import { T } from '../core/maps.js';

/** Pixels per map cell. */
export const PPU = 16;

const C = (rgb, a = 255) => [(rgb >> 16) & 255, (rgb >> 8) & 255, rgb & 255, a];
const shade = (c, f) => [Math.min(255, Math.max(0, c[0] * f)) | 0, Math.min(255, Math.max(0, c[1] * f)) | 0, Math.min(255, Math.max(0, c[2] * f)) | 0, c[3]];
function hash(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) & 0xffff) / 65535;
}
const INK = C(0x141428);
const same = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];

/** A small RGBA canvas with (0,0) at the bottom-left, like the Unity version. */
class Pix {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Array(w * h).fill(null); }
  set(x, y, c) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c; }
  get(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.px[y * this.w + x] : null; }
  fill(x, y, w, h, c) { for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) this.set(i, j, c); }
  ellipse(cx, cy, rx, ry, c) {
    for (let x = 0; x < this.w; x++) for (let y = 0; y < this.h; y++) {
      const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) this.set(x, y, c);
    }
  }
  outline(c) {
    const copy = this.px.slice();
    for (let x = 0; x < this.w; x++) for (let y = 0; y < this.h; y++) {
      if (copy[y * this.w + x]) continue;
      let near = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < this.w && ny < this.h && copy[ny * this.w + nx] && copy[ny * this.w + nx][3] > 0) near = true;
      }
      if (near) this.px[y * this.w + x] = c;
    }
  }
  /** Converts to a sprite: {img, w, h, ax, ay} with the pivot (ax, ay) measured from the bottom-left in pixels. */
  sprite(pivotX, pivotY) {
    const cv = document.createElement('canvas'); cv.width = this.w; cv.height = this.h;
    const ctx = cv.getContext('2d'); const id = ctx.createImageData(this.w, this.h);
    for (let x = 0; x < this.w; x++) for (let y = 0; y < this.h; y++) {
      const c = this.px[y * this.w + x]; if (!c) continue;
      const o = ((this.h - 1 - y) * this.w + x) * 4;
      id.data[o] = c[0]; id.data[o + 1] = c[1]; id.data[o + 2] = c[2]; id.data[o + 3] = c[3];
    }
    ctx.putImageData(id, 0, 0);
    return { img: cv, w: this.w, h: this.h, ax: pivotX * this.w, ay: pivotY * this.h };
  }
}

const cache = new Map();
const memo = (key, make) => { let s = cache.get(key); if (!s) { s = make(); cache.set(key, s); } return s; };

function noise(c, base, seed, amt) {
  for (let x = 0; x < c.w; x++) for (let y = 0; y < c.h; y++) c.set(x, y, shade(base, 1 - amt + hash(x >> 1, y >> 1, seed) * amt * 2));
}
function chest(c, body, latch) {
  c.fill(2, 1, 12, 7, body); c.fill(2, 8, 12, 4, shade(body, 1.2)); c.fill(2, 8, 12, 1, shade(body, 0.6));
  c.fill(7, 6, 2, 3, latch); c.outline(INK);
}
function boulder(c, col, ore, seed) {
  c.ellipse(8, 7, 7, 6, shade(col, 0.7)); c.ellipse(8, 8, 6.5, 5.5, col); c.ellipse(6, 10, 2.5, 1.6, shade(col, 1.3));
  if (ore) for (let i = 0; i < 3; i++) {
    const x = ((hash(i, 1, seed) * 8) | 0) + 4, y = ((hash(i, 2, seed) * 6) | 0) + 4;
    c.fill(x, y, 2, 2, ore); c.set(x, y + 1, shade(ore, 1.4));
  }
  c.outline(INK);
}

/**
 * Draws one 16x16 map cell into a Pix (ground + object). style 0 = green grass, 1 = sand (region 2), 2 = stone hall,
 * 3 = rusted iron yard (region 3: trees become gear towers, bushes scrap heaps, water oil),
 * 4 = moonlit lakeshore (region 4: blue-grey grass, willows, deep water with two moons' glints).
 * bossGate draws the red boss door on the Stairs cell.
 */
function mapCell(t, subjectRgb, style, bossGate, variant) {
  const c = new Pix(16, 16);
  const seed = t * 31 + 11 + variant * 7;
  const pick = (g, sand, rust, lake = g) => C(style === 4 ? lake : style === 3 ? rust : style === 1 ? sand : g);
  const grass = pick(0x76b04e, 0xc8a86a, 0x7e6650, 0x5f8a88), grassD = pick(0x5e9a3e, 0xb08f52, 0x6a5444, 0x4e7676), grassL = pick(0xa8d872, 0xe6cc90, 0xb07a4a, 0x9cc8c0);
  if (style === 2) {
    noise(c, C(0x6a6e7c), seed, 0.06); c.fill(0, 0, 16, 1, C(0x4e5260)); c.fill(0, 0, 1, 16, C(0x4e5260));
    if (hash(1, 1, variant) > 0.6) c.set(5, 9, C(0x4e5260));
  } else {
    noise(c, hash(variant, 3, 1) > 0.7 ? grassD : grass, seed, 0.05);
    for (let i = 0; i < 3; i++) { const x = (hash(i, variant, 5) * 15) | 0, y = (hash(variant, i, 6) * 15) | 0; c.set(x, y, grassL); c.set(x, y + 1, shade(grass, 0.85)); }
  }
  switch (t) {
    case T.Path:
      if (style === 3) {
        noise(c, C(0x8e8a84), seed, 0.05); c.fill(0, 0, 16, 1, C(0x6e6a66)); c.fill(0, 0, 1, 16, C(0x6e6a66));
        c.set(2, 2, C(0x5a5652)); c.set(13, 2, C(0x5a5652)); c.set(2, 13, C(0x5a5652)); c.set(13, 13, C(0x5a5652));
        if (variant % 3 === 0) c.fill(5 + (variant % 4), 7, 4, 2, C(0xb06a3a));
        break;
      }
      noise(c, C(style === 4 ? 0xd6d0bc : style === 1 ? 0xe2c48a : 0xc9a46a), seed, 0.07);
      for (let i = 0; i < 3; i++) c.fill((hash(i, 8, variant) * 14) | 0, (hash(8, i, variant) * 14) | 0, 2, 1, C(0xa88450));
      break;
    case T.Flower: {
      const fc = [C(0xff8fb0), C(0xffe07a), C(0xffffff), C(0xb89cff)];
      for (let i = 0; i < 3; i++) { const x = 2 + ((hash(i, 2, variant) * 11) | 0), y = 2 + ((hash(2, i, variant) * 11) | 0); c.set(x, y, fc[(i + variant) % 4]); c.set(x + 1, y, fc[(i + variant) % 4]); c.set(x, y - 1, C(0x3e7a2e)); }
      break;
    }
    case T.Tree: {
      if (style === 3) { gearTower(c, variant); break; }
      const dk = pick(0x2e6b3a, 0x6e7a3a, 0, 0x24525e), md = pick(0x3f8a4a, 0x8a9a48, 0, 0x34707a), lt = pick(0x5baa5e, 0xa8b85a, 0, 0x6aa8a8);
      c.fill(7, 0, 2, 3, C(0x6b4520));
      for (let row = 0; row < 3; row++) { const y = 2 + row * 4, half = 7 - row * 2; c.fill(8 - half, y, half * 2, 5, row === 0 ? dk : md); c.fill(8 - half + 1, y + 3, half * 2 - 3, 1, lt); }
      c.fill(7, 14, 2, 2, md);
      if (variant % 5 === 0) for (let x = 0; x < 16; x++) for (let y = 2; y < 16; y++) { const p = c.get(x, y); if (p && same(p, md)) c.set(x, y, C(0x9a5a5a)); }
      c.outline(INK);
      break;
    }
    case T.Fence:
      c.fill(0, 6, 16, 2, C(0x9b6a3c)); c.fill(0, 10, 16, 2, C(0x9b6a3c)); c.fill(2, 3, 2, 11, C(0x7a4e28)); c.fill(11, 3, 2, 11, C(0x7a4e28));
      break;
    case T.Wall:
      noise(c, C(0x3a3e4c), seed, 0.08);
      for (let y = 0; y < 16; y += 4) c.fill(0, y, 16, 1, C(0x2a2d38));
      for (let y = 0, k = 0; y < 16; y += 4, k++) for (let x = (k % 2) * 4; x < 16; x += 8) c.fill(x, y, 1, 4, C(0x2a2d38));
      c.fill(0, 15, 16, 1, C(0x5a5e70));
      break;
    case T.Water:
      noise(c, pick(0x5db3b0, 0x4e9a9a, 0x2e3440, 0x2c4a86), seed, 0.04);
      for (let i = 0; i < 3; i++) { const x = ((hash(i, 3, variant) * 10) | 0) + 1, y = 3 + i * 5; c.fill(x, y, 4, 1, style === 3 ? C(0x9a7ac8) : C(0xb8f0e8)); }
      if (style === 4 && variant % 4 === 1) { c.ellipse(5, 6, 1.6, 1.6, C(0xfff4c0)); c.ellipse(11, 11, 1.2, 1.2, C(0xd8e8ff)); }
      break;
    case T.Bush:
      if (style === 3) {
        c.ellipse(8, 9, 7, 5.5, C(0x6a5040)); c.fill(3, 6, 5, 3, C(0x9a9088)); c.fill(9, 5, 4, 4, C(0xb0602e));
        c.ellipse(11, 10, 2, 2, C(0x8a8a90)); c.set(11, 10, C(0x3a3a40)); c.outline(INK);
        break;
      }
      c.ellipse(8, 7.5, 7, 6.5, pick(0x3f8a4a, 0x7a8a3a, 0, 0x34707a)); c.ellipse(6, 9, 3.5, 3, pick(0x5baa5e, 0x9aaa4a, 0, 0x6aa8a8));
      c.set(10, 6, C(0xff6a8a)); c.set(4, 5, C(0xffe07a)); c.outline(INK);
      break;
    case T.Rock: boulder(c, C(0x9aa0ae), null, seed); break;
    case T.Copper: boulder(c, C(0x8a90a0), C(0xe08a3c), seed); break;
    case T.Iron: boulder(c, C(0x6a7084), C(0xe6eaf2), seed); break;
    case T.Crystal: {
      const cc = C(subjectRgb), hi = shade(cc, 1.5);
      c.fill(3, 3, 3, 7, cc); c.fill(7, 3, 3, 10, cc); c.fill(11, 3, 3, 6, cc); c.fill(7, 5, 1, 7, hi); c.fill(3, 4, 1, 5, hi);
      c.fill(2, 2, 13, 1, C(0x3a3550)); c.outline(INK);
      break;
    }
    case T.ChestWood: chest(c, C(0xb0703a), C(0xf2c14e)); break;
    case T.ChestIron: chest(c, C(0x7d8696), C(0x45e0ff)); break;
    case T.ChestGold: chest(c, C(0xe8b83a), C(0xffffff)); break;
    case T.Stairs:
      if (bossGate) { c.fill(2, 1, 12, 14, C(0x2a0a14)); c.ellipse(8, 8, 5, 6, C(0xff3b4e)); c.ellipse(8, 8, 3, 4, C(0x5a0a1a)); c.outline(INK); break; }
      c.fill(1, 1, 14, 14, C(0x7a6a58)); c.fill(2, 2, 12, 12, C(0x8e7e6a));
      c.ellipse(8, 8, 6, 6, C(0xfff2b0)); c.ellipse(8, 8, 4, 4, C(0xffffff)); c.ellipse(8, 8, 2.5, 2.5, C(0xffe07a));
      break;
    default: break;
  }
  return c;
}

/** Region 3 'tree': a rusted pillar topped with a big gear. */
function gearTower(c, variant) {
  const rust = C(0xa85a2e), dark = C(0x6a3a20), steel = C(0x8a8e96), hi = C(0xd0884a);
  c.fill(6, 8, 4, 8, steel); c.fill(6, 8, 1, 8, C(0xb0b4bc)); c.fill(9, 8, 1, 8, C(0x5a5e66));
  c.ellipse(8, 6, 6.5, 6.5, rust);
  for (let a = 0; a < 8; a++) { const r = (a + variant) * Math.PI / 4, x = Math.round(8 + Math.cos(r) * 6.5), y = Math.round(6 + Math.sin(r) * 6.5); c.fill(x - 1, y - 1, 2, 2, rust); }
  c.ellipse(8, 6, 4, 4, dark); c.ellipse(8, 6, 2, 2, steel); c.set(6, 3, hi); c.set(5, 4, hi);
  c.outline(INK);
}

/** Draws a 16x16 map cell straight into a 2D context at (dx, dy) top-left. */
export function paintCell(ctx, dx, dy, t, subjectRgb, style, bossGate, variant) {
  const key = `cell:${t}:${t === T.Crystal ? subjectRgb : 0}:${style}:${bossGate ? 1 : 0}:${variant}`;
  const s = memo(key, () => mapCell(t, subjectRgb, style, bossGate, variant).sprite(0, 0));
  ctx.drawImage(s.img, dx, dy);
}

/** The player (two walk frames, pivot at the feet). */
export const player = (frame) => memo('player' + frame, () => {
  const c = new Pix(18, 26);
  const hair = C(0x7a4a2a), skin = C(0xffd9b8), navy = C(0x23305e), pants = C(0x1c2238);
  const lift = frame === 1 ? 1 : 0;
  c.fill(5 + lift, 1, 2, 2, C(0x2a2a3a)); c.fill(10 - lift, 1, 2, 2, C(0x2a2a3a));
  c.fill(5 + lift, 3, 2, 4, pants); c.fill(10 - lift, 3, 2, 4, pants);
  c.fill(4, 7, 9, 7, navy); c.fill(7, 8, 3, 6, C(0xe8eef5)); c.fill(8, 9, 1, 4, C(0xe04848));
  c.fill(3, 8, 1, 5, navy); c.fill(13, 8, 1, 5, navy); c.set(3, 8, skin); c.set(13, 8, skin);
  c.fill(3, 12, 11, 10, hair);
  c.fill(5, 14, 7, 7, skin);
  c.fill(4, 19, 9, 3, hair); c.fill(3, 22, 11, 2, hair); c.fill(6, 23, 4, 1, C(0xa0683c));
  c.fill(10, 16, 1, 2, INK); c.fill(5, 16, 4, 2, C(0x35e0ff)); c.set(5, 17, C(0xb8f6ff));
  c.set(8, 15, C(0xd46a7a));
  c.outline(INK);
  return c.sprite(0.5, 1 / 26);
});

/** A noise slime in a subject colour. */
export const slime = (rgb, squash) => memo(`slime:${rgb}:${squash}`, () => {
  const c = new Pix(14, 11); const col = C(rgb, 235);
  if (squash) c.ellipse(7, 3.5, 6, 3.4, col); else c.ellipse(7, 4.5, 5.2, 4.4, col);
  const ey = squash ? 4 : 5;
  c.fill(4, ey, 2, 2, C(0xffffff)); c.set(5, ey, INK); c.fill(8, ey, 2, 2, C(0xffffff)); c.set(9, ey, INK);
  c.set(4, squash ? 6 : 8, shade(col, 1.6)); c.set(5, squash ? 6 : 8, shade(col, 1.6));
  c.outline(INK);
  return c.sprite(0.5, 1 / 11);
});

/** The partner drone. */
export const drone = () => memo('drone', () => {
  const c = new Pix(12, 9);
  c.ellipse(6, 4.5, 5, 3.5, C(0xaeb6c6)); c.fill(3, 4, 6, 2, C(0x1c2238)); c.fill(4, 4, 2, 2, C(0x45e0ff)); c.fill(7, 4, 1, 2, C(0x45e0ff));
  c.fill(5, 8, 2, 1, C(0xff5a5a)); c.outline(INK);
  return c.sprite(0.5, 0.5);
});

/** Bosses: 0 폰 유혹 킹, 1 첫 관문의 감시자, 2 크로노스. open = attacking face. */
export const boss = (kind, open) => memo(`boss:${kind}:${open}`, () => {
  const c = new Pix(46, 44); const red = C(0xff3b4e), redHi = C(0xffb0b8);
  if (kind === 0) {
    c.fill(9, 4, 28, 36, C(0x22253a)); c.fill(12, 9, 22, 26, open ? C(0xff5a6a) : C(0x2db8e8));
    c.fill(15, 22, 4, 3, INK); c.fill(27, 22, 4, 3, INK); c.fill(17, 15, 12, 2, INK); c.set(16, 16, INK); c.set(29, 16, INK);
    c.fill(20, 5, 6, 2, C(0x555a70));
    c.fill(11, 40, 24, 3, C(0xf2c14e)); for (let i = 0; i < 4; i++) c.fill(12 + i * 6, 43, 3, 1, C(0xf2c14e));
    c.ellipse(37, 34, 5, 5, red); c.fill(36, 33, 2, 2, C(0xffffff));
    c.fill(13, 0, 4, 4, C(0x22253a)); c.fill(29, 0, 4, 4, C(0x22253a));
  } else if (kind === 1) {
    c.ellipse(23, 19, 20, 17, C(0x3a3f5a)); c.ellipse(23, 19, 17, 14, C(0x4c5275));
    c.fill(6, 33, 5, 8, C(0x3a3f5a)); c.fill(35, 33, 5, 8, C(0x3a3f5a));
    c.ellipse(23, 20, 11, open ? 9 : 3, C(0xf4f1e8));
    c.ellipse(23, 20, 5, open ? 5 : 2, red); c.fill(21, 21, 2, 2, redHi);
    c.fill(8, 0, 6, 4, C(0x2a2e44)); c.fill(32, 0, 6, 4, C(0x2a2e44));
  } else {
    c.fill(8, 0, 30, 4, C(0x8a5a2a)); c.fill(8, 40, 30, 4, C(0x8a5a2a));
    for (let y = 4; y < 40; y++) { const half = 4 + ((Math.abs(y - 22) * 0.7) | 0); c.fill(23 - half, y, half * 2, 1, C(0xd9b56a)); }
    c.fill(10, 4, 3, 36, C(0x6b4520)); c.fill(33, 4, 3, 36, C(0x6b4520));
    c.ellipse(23, 22, 8, 8, C(0xf4f1e8)); c.ellipse(23, 22, open ? 5 : 3, open ? 5 : 3, red);
    c.fill(23, 22, 1, 6, INK); c.fill(23, 22, 5, 1, INK);
  }
  c.outline(INK);
  return c.sprite(0.5, 1 / 44);
});

/** Crack shown on a rock being mined. */
export const crack = () => memo('crack', () => {
  const c = new Pix(16, 16), k = C(0x000000, 170);
  const p = [8, 9, 7, 10, 6, 11, 5, 12, 9, 6, 10, 5, 11, 4, 7, 3];
  for (let i = 0; i < p.length - 1; i += 2) c.set(p[i], p[i + 1], k);
  c.fill(7, 7, 2, 2, k);
  return c.sprite(0.5, 0.5);
});

/** The student's house (5x4 cells plus roof, pivot bottom-left). */
const houseCode = () => memo('house', () => {
  const c = new Pix(80, 84);
  c.fill(2, 0, 76, 46, C(0xf2e2c0)); c.fill(2, 0, 76, 3, C(0xc9b08a));
  for (let x = 2; x < 78; x += 6) c.fill(x, 3, 1, 43, C(0xe0cca4));
  c.fill(33, 0, 14, 26, C(0x8a5a30)); c.fill(35, 2, 10, 22, C(0xa06a3a)); c.set(42, 12, C(0xf2c14e)); c.set(43, 12, C(0xf2c14e));
  for (const wx of [10, 56]) {
    c.fill(wx, 18, 14, 14, C(0x6b4520)); c.fill(wx + 2, 20, 10, 10, C(0x9fe0ff)); c.fill(wx + 6, 20, 2, 10, C(0x6b4520)); c.fill(wx + 2, 24, 10, 2, C(0x6b4520));
    c.fill(wx, 16, 14, 2, C(0x7cc060)); c.set(wx + 3, 17, C(0xff8fb0)); c.set(wx + 9, 17, C(0xffe07a));
  }
  for (let y = 46; y < 80; y++) { const inset = (((y - 46) * 38) / 34) | 0; c.fill(inset, y, 80 - inset * 2, 1, (y >> 2) % 2 === 0 ? C(0xc0504a) : C(0xa8403c)); }
  c.fill(56, 62, 8, 18, C(0x8a7a70)); c.fill(55, 78, 10, 3, C(0x6a5a50));
  c.outline(INK);
  return c.sprite(0, 0);
});

/** 스터디코드 연구소 (pivot bottom-left). */
const labCode = () => memo('lab', () => {
  const c = new Pix(96, 92);
  c.fill(2, 0, 92, 50, C(0xb8c0cc)); for (let y = 0; y < 50; y += 6) c.fill(2, y, 92, 1, C(0x9aa2b0));
  c.fill(40, 0, 16, 30, C(0x2e5e6e)); c.fill(42, 2, 12, 26, C(0x3e8a9a)); c.fill(47, 2, 2, 26, C(0x2e5e6e));
  for (const wx of [10, 70]) { c.fill(wx, 18, 16, 18, C(0x2e5e6e)); c.fill(wx + 2, 20, 12, 14, C(0x9ff4ff)); c.fill(wx + 2, 26, 12, 1, C(0x2e5e6e)); }
  for (let y = 50; y < 76; y++) { const inset = (((y - 50) * 30) / 26) | 0; c.fill(inset, y, 96 - inset * 2, 1, ((y / 3) | 0) % 2 === 0 ? C(0x2e7a8a) : C(0x256a78)); }
  c.fill(44, 76, 8, 6, C(0x8a93a6)); c.fill(45, 82, 6, 8, C(0x35e0ff)); c.fill(47, 84, 2, 5, C(0xc8faff)); c.fill(46, 90, 4, 2, C(0x35e0ff));
  c.fill(30, 38, 36, 8, C(0x6b4520)); c.fill(31, 39, 34, 6, C(0xe8c890));
  c.outline(INK);
  return c.sprite(0, 0);
});

/** People: 0 master (세라 킴 박사), 1 villager, 2 apprentice, 3 woodcutter, 4 merchant. */
export const npc = (kind) => memo('npc' + kind, () => {
  const hair = [0x2fb8b0, 0xe8a040, 0x8a5ad0, 0x5a3a20, 0xd04a6a], cloth = [0xf4f6fa, 0x6fa84a, 0x3a5ac0, 0xb0402a, 0x8a6a3a];
  const c = new Pix(16, 24), skin = C(0xffd9b8), h = C(hair[kind % 5]), cl = C(cloth[kind % 5]);
  c.fill(5, 0, 2, 3, C(0x2a2a3a)); c.fill(9, 0, 2, 3, C(0x2a2a3a));
  c.fill(4, 3, 8, 8, cl); if (kind === 0) { c.fill(7, 4, 2, 7, C(0x35c8f0)); c.fill(3, 3, 1, 7, cl); c.fill(12, 3, 1, 7, cl); }
  c.fill(3, 5, 1, 4, skin); c.fill(12, 5, 1, 4, skin);
  c.fill(4, 11, 8, 8, skin); c.fill(3, 16, 10, 5, h); c.fill(3, 12, 2, 5, h); c.fill(11, 12, 2, 5, h);
  c.fill(6, 13, 1, 2, INK); c.fill(9, 13, 1, 2, INK);
  if (kind === 0) { c.fill(5, 13, 3, 1, C(0x35e0ff)); c.fill(8, 13, 3, 1, C(0x35e0ff)); }
  if (kind === 3) c.fill(3, 20, 10, 2, C(0xc04a3a));
  if (kind === 4) { c.fill(2, 20, 12, 1, C(0x8a6a3a)); c.fill(4, 21, 8, 2, C(0x8a6a3a)); }
  c.outline(INK);
  return c.sprite(0.5, 1 / 24);
});

/** Campfire (two frames). */
const campfireCode = (frame) => memo('fire' + frame, () => {
  const c = new Pix(16, 20), f = frame % 2;
  c.ellipse(8, 4, 7, 3.5, C(0x6a6a70)); c.ellipse(8, 4.5, 5, 2.4, C(0x3a2a22)); c.fill(4, 4, 8, 2, C(0x8a5a30));
  c.ellipse(8, 9 + f, 4, 5 + f, C(0xff8a2a)); c.ellipse(8 - f, 9, 2.5, 3.5, C(0xffd24a)); c.ellipse(8, 8, 1.2, 2, C(0xffffff));
  c.outline(INK);
  return c.sprite(0.5, 0.15);
});

/** The expedition start circle. */
export const startCircle = (glow) => memo('start' + glow, () => {
  const c = new Pix(32, 32);
  c.fill(0, 0, 32, 32, C(0x9a7a52)); c.fill(1, 1, 30, 30, C(0xb08e62));
  c.ellipse(16, 16, 13, 13, C(0x5a4a3a)); c.ellipse(16, 16, 11, 11, glow ? C(0xfff2b0) : C(0xd8c890)); c.ellipse(16, 16, 8, 8, C(0x7a6a58)); c.ellipse(16, 16, 6, 6, glow ? C(0xffffff) : C(0xe8dcb0));
  return c.sprite(0.5, 0.5);
});

/** Bonus altar. */
export const altar = (used) => memo('altar' + used, () => {
  const c = new Pix(16, 22);
  c.fill(2, 0, 12, 4, C(0x6a6e7c)); c.fill(4, 4, 8, 6, C(0x8a8e9c)); c.fill(3, 10, 10, 2, C(0x6a6e7c));
  if (!used) { c.fill(6, 14, 4, 5, C(0x35e0ff)); c.fill(7, 13, 2, 7, C(0x35e0ff)); c.fill(7, 15, 1, 3, C(0xc8faff)); }
  c.outline(INK);
  return c.sprite(0.5, 1 / 22);
});

/** 졸음 박쥐. */
export const bat = (frame) => memo('bat' + (frame % 2), () => {
  const c = new Pix(18, 12), body = C(0x6a4a9a), wing = C(0x4a3478);
  c.ellipse(9, 6, 3.5, 3.5, body);
  if (frame % 2 === 0) { c.fill(1, 6, 5, 2, wing); c.fill(0, 8, 3, 2, wing); c.fill(12, 6, 5, 2, wing); c.fill(15, 8, 3, 2, wing); }
  else { c.fill(1, 4, 5, 2, wing); c.fill(0, 2, 3, 2, wing); c.fill(12, 4, 5, 2, wing); c.fill(15, 2, 3, 2, wing); }
  c.fill(7, 6, 2, 1, C(0xffe07a)); c.fill(10, 6, 2, 1, C(0xffe07a));
  c.fill(7, 9, 1, 2, body); c.fill(10, 9, 1, 2, body);
  c.outline(INK);
  return c.sprite(0.5, 0);
});

/** 미루기 버섯. */
export const mushroom = (puff) => memo('mush' + puff, () => {
  const c = new Pix(16, 16);
  c.fill(5, 0, 6, 6, C(0xf2e2c0)); c.fill(6, 2, 1, 2, INK); c.fill(9, 2, 1, 2, INK); c.fill(7, 1, 2, 1, C(0xc9b08a));
  const top = puff ? 10 : 12;
  c.ellipse(8, puff ? 7.5 : 8.5, 7.5, puff ? 3.5 : 4.5, C(0xc0504a));
  c.fill(4, top - 3, 2, 2, C(0xfff2e0)); c.fill(10, top - 2, 2, 2, C(0xfff2e0)); c.fill(7, top - 1, 2, 1, C(0xfff2e0));
  c.outline(INK);
  return c.sprite(0.5, 0);
});

/** 알림 벌 (flash = about to dash). */
export const bee = (frame, flash) => memo(`bee:${frame % 2}:${flash}`, () => {
  const c = new Pix(16, 14), y = flash ? C(0xffffff) : C(0xffc83a);
  c.ellipse(8, 6, 5, 4, y); c.fill(6, 3, 1, 6, INK); c.fill(9, 3, 1, 6, INK);
  const w = C(0xd8f4ff, 220);
  if (frame % 2 === 0) { c.ellipse(5, 11, 3, 2, w); c.ellipse(11, 11, 3, 2, w); } else { c.ellipse(5, 10, 3, 1.4, w); c.ellipse(11, 10, 3, 1.4, w); }
  c.fill(12, 5, 1, 1, INK); c.fill(13, 8, 3, 3, C(0xff3b4e)); c.set(14, 9, C(0xffffff));
  c.outline(INK);
  return c.sprite(0.5, 0);
});

/** 시험지 골렘. */
export const golem = (frame) => memo('golem' + (frame % 2), () => {
  const c = new Pix(22, 26), step = frame % 2;
  c.fill(4, step, 5, 5, C(0xd8d4c8)); c.fill(13, 1 - step, 5, 5, C(0xd8d4c8));
  c.fill(3, 5, 16, 14, C(0xf4f1e8)); for (let yy = 7; yy < 19; yy += 3) c.fill(5, yy, 12, 1, C(0xb8c4d8));
  c.fill(0, 9, 3, 8, C(0xe0dcd0)); c.fill(19, 9, 3, 8, C(0xe0dcd0));
  c.fill(5, 19, 12, 6, C(0xf4f1e8)); c.fill(7, 21, 2, 2, C(0xff3b4e)); c.fill(13, 21, 2, 2, C(0xff3b4e));
  c.fill(8, 13, 6, 1, C(0xff3b4e)); c.fill(13, 12, 1, 1, C(0xff3b4e)); c.fill(7, 14, 1, 1, C(0xff3b4e));
  c.outline(INK);
  return c.sprite(0.5, 0);
});

/** Mushroom spore. */
export const spore = () => memo('spore', () => {
  const c = new Pix(8, 8); c.ellipse(4, 4, 3.5, 3.5, C(0xb89cff, 230)); c.ellipse(3, 5, 1.4, 1.4, C(0xffffff)); c.outline(INK);
  return c.sprite(0.5, 0.5);
});

/** Focus orb (perk). */
export const orb = () => memo('orb', () => {
  const c = new Pix(8, 8); c.ellipse(4, 4, 3.6, 3.6, C(0x35e0ff, 230)); c.ellipse(3.5, 4.5, 1.6, 1.6, C(0xffffff));
  return c.sprite(0.5, 0.5);
});

/** Signpost. */
export const sign = () => memo('sign', () => {
  const c = new Pix(16, 18);
  c.fill(7, 0, 2, 10, C(0x6b4520)); c.fill(1, 9, 14, 7, C(0xb0803e)); c.fill(2, 10, 12, 5, C(0xc8945a)); c.fill(4, 12, 8, 1, C(0x6b4520));
  c.outline(INK);
  return c.sprite(0.5, 0);
});

/** Red warning ring for a boss slam (3 cells wide). */
export const telegraph = () => memo('tele', () => {
  const c = new Pix(48, 48); c.ellipse(24, 24, 23.5, 23.5, C(0xff3b4e, 200)); c.ellipse(24, 24, 21.5, 21.5, C(0xff3b4e, 70));
  return c.sprite(0.5, 0.5);
});

/** Shadow under characters. */
export const shadowBlob = () => memo('shadow', () => {
  const c = new Pix(14, 6); c.ellipse(7, 3, 6.5, 2.6, C(0x000000, 90));
  return c.sprite(0.5, 0.5);
});

/** Cave entrance of 시험의 동굴, 3 cells wide (pivot bottom-centre). open = glowing crystals. */
const caveCode = (open) => memo('cave' + open, () => {
  const c = new Pix(48, 36), rock = C(0x7a7480), dark = C(0x2a2230);
  c.ellipse(24, 10, 24, 22, shade(rock, 0.8)); c.ellipse(24, 12, 22, 20, rock);
  for (let i = 0; i < 9; i++) c.ellipse(4 + ((hash(i, 3, 7) * 40) | 0), 8 + ((hash(i, 4, 7) * 22) | 0), 2.5, 1.6, shade(rock, 1.25));
  c.ellipse(24, 3, 10, 13, dark); c.fill(14, 0, 21, 4, dark);
  const g = open ? C(0x8af6ff) : C(0x5a6a7a), y = open ? C(0xffe07a) : C(0x6a6a5a);
  c.fill(8, 4, 3, 6, g); c.fill(9, 10, 1, 2, g); c.fill(37, 5, 3, 5, y); c.fill(38, 10, 1, 2, y);
  if (!open) { c.fill(16, 2, 17, 2, C(0x8a5a30)); c.fill(16, 8, 17, 2, C(0x8a5a30)); c.fill(18, 0, 2, 12, C(0x6b4520)); c.fill(29, 0, 2, 12, C(0x6b4520)); }
  c.outline(INK);
  return c.sprite(0.5, 0);
});

/**
 * The 아지트 room seen from the front (192x108 px) with its furniture.
 * Hotspots: ROOM_SPOTS (x, y from the top-left in px) — the house screen puts buttons on them.
 */
export const ROOM_W = 192, ROOM_H = 108;
/** Furniture spots: x/y/w/h in code-room pixels, pct = [x, y, w, h] in % of the drawn interior (assets/rooms/home.png). */
export const ROOM_SPOTS = [
  { id: 'desk', label: '책상 · 오늘 할 일', x: 18, y: 50, w: 44, h: 36, pct: [8, 46, 26, 36] },
  { id: 'bench', label: '작업대', x: 70, y: 56, w: 34, h: 30, pct: [36, 50, 20, 32] },
  { id: 'chest', label: '가방 상자', x: 110, y: 70, w: 22, h: 18, pct: [57, 64, 12, 20] },
  { id: 'shelf', label: '트로피 장식장', x: 138, y: 18, w: 36, h: 44, pct: [72, 12, 20, 48] },
  { id: 'books', label: '도감 책장', x: 4, y: 12, w: 26, h: 36, pct: [2, 10, 14, 38] },
  { id: 'pet', label: '펫 쿠션', x: 140, y: 78, w: 30, h: 16, pct: [72, 72, 20, 20] },
  { id: 'calendar', label: '달력 · 기록', x: 86, y: 14, w: 22, h: 22, pct: [44, 10, 12, 22] },
];
export const room = (trophies) => memo('room' + Math.min(trophies, 6), () => {
  const c = new Pix(ROOM_W, ROOM_H), H = ROOM_H;
  const box = (x, yTop, w, h, col) => c.fill(x, H - yTop - h, w, h, col);
  // wall + wood floor
  box(0, 0, ROOM_W, 60, C(0x3a3f6a)); for (let x = 0; x < ROOM_W; x += 12) box(x, 0, 1, 60, C(0x343960));
  box(0, 58, ROOM_W, 3, C(0x5a4a3a));
  for (let y = 61; y < H; y += 6) { box(0, y, ROOM_W, 6, (y / 6) % 2 ? C(0x9a6a40) : C(0x8e6038)); box(((y * 37) % 50) + 10, y, 1, 6, C(0x6b4520)); box(((y * 53) % 60) + 90, y, 1, 6, C(0x6b4520)); }
  // window with night sky
  box(40, 12, 34, 26, C(0x6b4520)); box(42, 14, 30, 22, C(0x1a2450)); box(56, 14, 2, 22, C(0x6b4520)); box(42, 24, 30, 2, C(0x6b4520));
  c.set(46, H - 18, C(0xffffff)); c.set(66, H - 20, C(0xffe07a)); c.set(50, H - 30, C(0xffffff)); c.fill(62, H - 33, 4, 4, C(0xfff2b0));
  // rug
  box(72, 92, 64, 12, C(0x3a8a8a)); box(74, 94, 60, 8, C(0x4aa8a0)); box(76, 97, 56, 2, C(0xf2c14e));
  // bookshelf (도감)
  box(4, 12, 26, 36, C(0x6b4520)); box(6, 14, 22, 32, C(0x4a2e18));
  const bc = [0xd04a6a, 0x3d8bff, 0x3ddc84, 0xffd23d, 0xb36bff, 0xff8a3d];
  for (let r = 0; r < 3; r++) { box(6, 24 + r * 11, 22, 1, C(0x6b4520)); for (let i = 0; i < 6; i++) box(7 + i * 3 + (i > 2 ? 1 : 0), 15 + r * 11, 2, 9 - ((i + r) % 3), C(bc[(i + r) % 6])); }
  // calendar
  box(86, 14, 22, 22, C(0xf4f1e8)); box(86, 14, 22, 6, C(0xd04a6a)); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) box(89 + i * 5, 23 + j * 4, 3, 2, (i + j) % 3 === 0 ? C(0x3ddc84) : C(0xc8c4b8));
  // trophy shelf
  box(138, 18, 36, 44, C(0x6b4520)); box(140, 20, 32, 40, C(0x2a1e14)); box(140, 38, 32, 2, C(0x6b4520));
  const cups = Math.min(trophies, 6);
  for (let i = 0; i < 6; i++) {
    const x = 143 + (i % 3) * 10, y = i < 3 ? 26 : 45;
    if (i < cups) { box(x + 1, y, 5, 4, C(0xffd23d)); box(x, y + 1, 1, 2, C(0xffd23d)); box(x + 6, y + 1, 1, 2, C(0xffd23d)); box(x + 3, y + 4, 1, 3, C(0xd0a020)); box(x + 1, y + 7, 5, 2, C(0xd0a020)); box(x + 2, y + 1, 1, 2, C(0xfff2b0)); }
    else box(x + 2, y + 6, 3, 3, C(0x3a2e24));
  }
  // desk with lamp, books and a notebook
  box(18, 66, 44, 4, C(0xb0803e)); box(18, 70, 4, 16, C(0x8a5a30)); box(58, 70, 4, 16, C(0x8a5a30)); box(24, 70, 32, 8, C(0x9a6a36));
  box(22, 50, 3, 16, C(0x2a2a3a)); box(19, 50, 10, 4, C(0xffd23d)); box(20, 54, 8, 1, C(0xfff2b0));
  box(34, 60, 16, 6, C(0xf4f1e8)); box(41, 60, 1, 6, C(0xc8c4b8)); box(52, 58, 8, 8, C(0x3d8bff)); box(53, 56, 6, 2, C(0xd04a6a));
  // chair
  box(32, 72, 16, 3, C(0x6b4520)); box(32, 75, 3, 12, C(0x5a3a20)); box(45, 75, 3, 12, C(0x5a3a20));
  // workbench with anvil + hammer
  box(70, 70, 34, 4, C(0x8a6a4a)); box(72, 74, 4, 12, C(0x5a4a3a)); box(98, 74, 4, 12, C(0x5a4a3a));
  box(78, 62, 16, 4, C(0x6a6e7c)); box(82, 66, 8, 4, C(0x4a4e5c)); box(96, 56, 2, 14, C(0x8a5a30)); box(93, 56, 8, 4, C(0x8a8e9c));
  // chest (가방)
  box(110, 74, 22, 14, C(0x8a5a30)); box(110, 72, 22, 5, C(0xa06a3a)); box(110, 77, 22, 1, C(0x5a3a20)); box(119, 76, 4, 4, C(0xf2c14e));
  // pet cushion + egg
  box(140, 86, 30, 8, C(0xd04a6a)); box(142, 84, 26, 4, C(0xe86a8a));
  c.ellipse(155, H - 80, 4.5, 5.5, C(0xf4f1e8)); c.fill(152, H - 80, 2, 2, C(0x8af6ff)); c.fill(157, H - 77, 2, 2, C(0xffd23d));
  return c.sprite(0, 0);
});

/** A treasure chest picture for the attendance gift box (open = already taken today). */
export const chestSprite = (open) => memo('giftchest' + open, () => {
  const c = new Pix(16, 16);
  if (open) { c.fill(2, 1, 12, 7, C(0x8a5a30)); c.fill(2, 8, 12, 2, C(0x5a3a20)); c.fill(2, 11, 12, 4, C(0xa06a3a)); c.fill(4, 8, 8, 1, C(0xffe07a)); c.outline(INK); }
  else chest(c, C(0xd04a6a), C(0xffd23d));
  return c.sprite(0.5, 0);
});

// ---------- 16x16 item icons for the bag, 도감 and skill screens ----------
const TIER_RGB = { 0: 0xb08a5a, 1: 0xe08a3a, 2: 0x9aa6b8, rare: 0x6fb6ff, epic: 0xc38bff, legend: 0xffd24a, semi: 0x7fe0a0 };
const SUBJ_RGB = { korean: 0xffd23d, english: 0x3ddc84, math: 0x3d8bff, science: 0xb36bff, social: 0xff8a3d, history: 0xff6a6a };

function gem(c, rgb) {
  const m = C(rgb), d = shade(m, 0.65), l = shade(m, 1.35);
  for (let y = 0; y < 12; y++) { const w = y < 4 ? 2 + y * 2 : 10 - (y - 4); c.fill(8 - (w >> 1), 2 + y, Math.max(1, w), 1, y < 4 ? l : y < 8 ? m : d); }
}
function blade(c, rgb, gold) {
  const m = C(rgb), l = shade(m, 1.4);
  for (let i = 0; i < 9; i++) { c.fill(5 + i, 5 + i, 2, 2, m); c.set(6 + i, 6 + i, l); }
  c.fill(3, 4, 5, 2, gold ? C(0xffd24a) : C(0x6b4520)); c.fill(4, 3, 2, 5, gold ? C(0xffd24a) : C(0x6b4520)); c.fill(1, 1, 3, 3, C(0x5a3a20));
}
function jacket(c, rgb) {
  const m = C(rgb), d = shade(m, 0.7);
  c.fill(3, 1, 10, 10, m); c.fill(1, 6, 2, 5, m); c.fill(13, 6, 2, 5, m); c.fill(7, 1, 2, 10, d); c.fill(5, 10, 6, 2, C(0xffd9b8)); c.fill(6, 11, 4, 1, d);
}
function collar(c, rgb) { const m = C(rgb); c.ellipse(8, 8, 6, 5, m); c.ellipse(8, 8, 4, 3, null); c.fill(7, 2, 2, 3, C(0xffd24a)); }
function wing(c, rgb) {
  const m = C(rgb), l = shade(m, 1.35);
  for (let i = 0; i < 4; i++) { c.fill(2 + i * 3, 3 + i, 3, 9 - i * 2, i % 2 ? m : l); }
  c.fill(1, 10, 3, 3, m); c.fill(13, 9, 2, 2, l);
}
function egg(c, rgb) { c.ellipse(8, 7.5, 5.5, 7, C(0xf4f1e8)); c.fill(5, 6, 2, 2, C(rgb)); c.fill(9, 9, 3, 2, C(rgb)); c.fill(8, 4, 2, 1, C(rgb)); c.fill(6, 12, 1, 1, C(0xffffff)); }
function badge(c, rgb) { c.ellipse(8, 9, 6, 6, C(rgb)); c.ellipse(8, 9, 4, 4, shade(C(rgb), 1.3)); c.fill(4, 1, 3, 4, C(0xd04a6a)); c.fill(9, 1, 3, 4, C(0x3d8bff)); c.fill(7, 8, 2, 3, C(0xffffff)); }
function cup(c) { const g = C(0xffd23d), d = C(0xd0a020); c.fill(4, 8, 8, 6, g); c.fill(2, 10, 2, 3, g); c.fill(12, 10, 2, 3, g); c.fill(7, 4, 2, 4, d); c.fill(4, 2, 8, 2, d); c.fill(5, 10, 2, 3, C(0xfff2b0)); }

/**
 * The lab interior picture as a data URL: assets/rooms/lab.png when present (listed under "rooms" in images.json),
 * else a simple code-drawn room with the same furniture spots.
 */
export const labRoom = () => (images['room/lab'] ? images['room/lab'].src : memo('labroom', () => labRoomCode()).img.toDataURL());
/** The house interior picture as a data URL when assets/rooms/home.png is present, else null (code room is used). */
export const homeRoom = () => (images['room/home_empty'] ?? images['room/home'])?.src ?? null;
/** True when the house picture has an empty trophy cabinet (assets/rooms/home_empty.png), so earned items are drawn on its shelves. */
export const homeHasShelves = () => !!images['room/home_empty'];
/** Cabinet slots in % of the drawn house: [centre x, shelf surface y]; 3 shelves x 4 (two per glass pane), filled top-left first. */
export const SHELF_SLOTS = [32.8, 46.1, 59.4].flatMap((y) => [77.2, 81.2, 85.8, 89.9].map((x) => [x, y]));

function labRoomCode() {
  const W = 192, H = 108, c = new Pix(W, H), px = (x, y, w, h, col) => { const hh = Math.max(1, Math.round(h * H / 100)); c.fill(Math.round(x * W / 100), H - Math.round(y * H / 100) - hh, Math.max(1, Math.round(w * W / 100)), hh, col); };   // x/y/w/h in % from the top-left
  px(0, 0, 100, 60, C(0x1e4a55)); px(0, 60, 100, 40, C(0xcfdad8)); px(0, 58, 100, 3, C(0x9fb4b2));
  for (let x = 0; x < 100; x += 12) px(x, 61, 0.6, 39, C(0xb8c6c4));
  px(34, 8, 32, 32, C(0x0d2a33)); px(35.5, 10.5, 29, 27, C(0x35e0ff)); px(37, 14, 18, 2, C(0xe8fbff)); px(37, 19, 24, 2, C(0xbff4ff)); px(37, 24, 14, 2, C(0xbff4ff));
  px(4, 14, 18, 32, C(0x8a6a42)); px(5, 16, 16, 28, C(0xd8b87a)); px(7, 19, 6, 8, C(0xfff4d0)); px(14, 22, 5, 7, C(0xffd0d0)); px(8, 31, 9, 6, C(0xd0f0ff));
  px(76, 10, 20, 36, C(0x0d2a33)); px(77.5, 12, 17, 32, C(0x183c48)); [0, 1, 2, 3].forEach((i) => { px(79, 15 + i * 7, 13 - i * 2, 3, C([0xffd24a, 0xd8d8e8, 0xd89a5a, 0x6fb6ff][i])); });
  px(38, 66, 24, 14, C(0xeaf2f2)); px(38, 64, 24, 3, C(0xffffff)); px(40, 80, 2, 6, C(0x9fb4b2)); px(58, 80, 2, 6, C(0x9fb4b2)); px(44, 58, 10, 7, C(0x2b3a40)); px(45, 59, 8, 5, C(0x35e0ff));
  px(6, 72, 14, 16, C(0xe0413a)); px(12, 72, 2, 16, C(0xffd24a)); px(6, 77, 14, 2, C(0xffd24a)); px(9, 68, 8, 4, C(0xffd24a));
  px(80, 60, 12, 26, C(0x6a7a88)); px(81.5, 62, 9, 8, C(0x35e0ff)); px(82, 74, 8, 2, C(0x2b3a40));
  px(25, 50, 8, 24, C(0x9fb4b2)); px(26, 52, 6, 9, C(0xffffff)); px(27, 54, 4, 1, C(0x6a7a88)); px(27, 56, 4, 1, C(0x6a7a88));
  px(68, 30, 6, 30, C(0x2b3a40)); [0, 1, 2, 3, 4].forEach((i) => px(69, 33 + i * 5, 4, 1, C(i % 2 ? 0x7cffb2 : 0x35e0ff)));
  px(96, 40, 3, 20, C(0x3f8f4f)); px(1, 40, 3, 20, C(0x3f8f4f));
  return c.sprite(0, 0);
}

/** Item icon by id: materials, gear, cave treasures, pets, perks ('perk_0'..), 'trophy', 'emblem', 'medal', 'chest', 'anvil', 'unknown'. */
const iconCode = (id) => memo('icon:' + id, () => {
  const c = new Pix(16, 16);
  if (id.startsWith('crystal_')) gem(c, SUBJ_RGB[id.slice(8)] ?? 0x35e0ff);
  else switch (id) {
    case 'copper': gem(c, 0xe08a3a); break;
    case 'iron': c.ellipse(8, 7, 6.5, 5.5, C(0x6a6e7c)); c.fill(5, 7, 2, 2, C(0xd8dce8)); c.fill(9, 5, 3, 2, C(0xb8c0cc)); c.fill(8, 9, 2, 1, C(0xd8dce8)); break;
    case 'clay': c.ellipse(8, 6, 6.5, 4.5, C(0xb07a4a)); c.ellipse(7, 7, 3, 2, C(0xc8945a)); break;
    case 'gel': c.ellipse(8, 6, 6, 5, C(0x5ad06a)); c.ellipse(6, 8, 2, 1.5, C(0xc8ffd0)); c.fill(6, 6, 1, 1, INK); c.fill(10, 6, 1, 1, INK); break;
    case 'boss_essence': c.ellipse(8, 8, 6, 6, C(0x8a4ad0)); c.ellipse(8, 8, 4, 4, C(0xc38bff)); c.ellipse(7, 9, 1.5, 1.5, C(0xffffff)); break;
    case 'dirt': case 'stone': c.ellipse(8, 6, 6, 4.5, C(id === 'dirt' ? 0x8a6a4a : 0x8a8e9c)); break;
    case 'training_blade': blade(c, 0xc8a070); break;
    case 'copper_blade': blade(c, 0xe08a3a); break;
    case 'iron_blade': blade(c, 0xc8d0dc); break;
    case 'uniform': jacket(c, 0x3a4a8a); break;
    case 'copper_armor': jacket(c, 0xc0703a); break;
    case 'iron_armor': jacket(c, 0x8a93a6); break;
    case 'pet_ribbon': c.fill(3, 8, 10, 3, C(0xd04a6a)); c.fill(6, 5, 4, 8, C(0xe86a8a)); c.fill(7, 8, 2, 3, C(0xffd24a)); break;
    case 'gel_collar': collar(c, 0x5ad06a); break;
    case 'iron_collar': collar(c, 0x9aa6b8); break;
    case 'old_pick': case 'copper_pick': {
      const h = id === 'old_pick' ? 0x8a8e9c : 0xe08a3a;
      for (let i = 0; i < 10; i++) c.fill(3 + i, 2 + i, 2, 1, C(0x8a5a30));
      c.fill(5, 10, 9, 2, C(h)); c.fill(4, 9, 2, 2, C(h)); c.fill(13, 9, 2, 2, C(h)); break;
    }
    case 'drone': c.ellipse(8, 7, 6, 4, C(0x9aa6b8)); c.fill(5, 7, 6, 2, C(0x35e0ff)); c.fill(2, 12, 5, 1, C(0x6a6e7c)); c.fill(9, 12, 5, 1, C(0x6a6e7c)); c.fill(7, 10, 2, 2, C(0x6a6e7c)); break;
    case 'perk_0': blade(c, 0xff6a6a); break;
    case 'perk_1': c.fill(5, 4, 5, 9, C(0x8a5ad0)); c.fill(5, 2, 9, 3, C(0x8a5ad0)); c.fill(1, 8, 3, 1, C(0xffffff)); c.fill(1, 11, 3, 1, C(0xffffff)); break;
    case 'perk_2': c.ellipse(5.5, 10, 3.5, 3.5, C(0xff5a6a)); c.ellipse(10.5, 10, 3.5, 3.5, C(0xff5a6a)); for (let y = 2; y < 10; y++) c.fill(8 - (y - 2), y, 2 + (y - 2) * 2, 1, C(0xff5a6a)); break;
    case 'perk_3': c.ellipse(8, 8, 6.5, 6.5, C(0x35e0ff, 120)); c.ellipse(8, 8, 4, 4, C(0x35e0ff)); c.ellipse(7, 9, 1.5, 1.5, C(0xffffff)); break;
    case 'perk_4': c.fill(2, 7, 12, 2, C(0xffd24a)); c.fill(1, 6, 2, 4, C(0xffd24a)); c.fill(13, 6, 2, 4, C(0xffd24a)); c.fill(7, 2, 2, 12, C(0xffe07a)); break;
    case 'perk_5': c.fill(6, 2, 4, 12, C(0x7fe08a)); c.fill(2, 6, 12, 4, C(0x7fe08a)); c.fill(7, 3, 2, 10, C(0xc8ffd0)); break;
    case 'trophy': cup(c); break;
    case 'emblem': { // 칭호 emblem: a blue shield with a gold star (y-up)
      for (let y = 2; y < 15; y++) { const w = y < 7 ? Math.max(1, (y - 1) * 1.5) : 6; c.fill(Math.round(8 - w), y, Math.round(w * 2), 1, C(0x3a5ad0)); }
      c.fill(3, 13, 10, 1, C(0x6a8af0));
      c.fill(7, 6, 2, 6, C(0xffd23d)); c.fill(5, 9, 6, 2, C(0xffd23d)); c.fill(6, 7, 1, 1, C(0xffd23d)); c.fill(9, 7, 1, 1, C(0xffd23d)); break;
    }
    case 'buff_master': // a book with a glowing star (세라 킴 master buff)
      c.fill(2, 2, 12, 9, C(0x3a5ac0)); c.fill(3, 3, 10, 7, C(0xf4f1e8)); c.fill(7, 3, 2, 7, C(0x2e4a9a));
      c.fill(7, 11, 2, 4, C(0xffd24a)); c.fill(5, 12, 6, 2, C(0xffd24a)); c.set(8, 15, C(0xfff2b0)); break;
    case 'medal': c.fill(5, 9, 2, 6, C(0xd04a4a)); c.fill(9, 9, 2, 6, C(0x3a5ad0)); c.ellipse(8, 6, 4.5, 4.5, C(0xffd23d)); c.ellipse(8, 6, 2.5, 2.5, C(0xfff2b0)); break;
    case 'chest': c.fill(2, 2, 12, 7, C(0x8a5a30)); c.fill(2, 9, 12, 4, C(0xa86a3a)); c.fill(2, 8, 12, 1, C(0xffd23d)); c.fill(7, 6, 2, 4, C(0xffd23d)); break;
    case 'anvil': c.fill(3, 9, 11, 3, C(0x6a6e7c)); c.fill(1, 10, 3, 2, C(0x6a6e7c)); c.fill(6, 5, 4, 4, C(0x4a4e5c)); c.fill(4, 2, 8, 3, C(0x5a5e6c)); c.fill(4, 11, 8, 1, C(0xb8c0cc)); break;
    case 'unknown': c.fill(5, 12, 6, 2, C(0x8a7458)); c.fill(10, 8, 2, 4, C(0x8a7458)); c.fill(7, 6, 3, 2, C(0x8a7458)); c.fill(7, 3, 2, 2, C(0x8a7458)); break;
    default: {
      // cave treasures: "<type>:<tier>"
      const [type, tier] = id.split(':'), rgb = TIER_RGB[tier] ?? 0xcccccc;
      if (type === 'wing') wing(c, rgb); else if (type === 'egg') egg(c, rgb); else if (type === 'weapon') blade(c, rgb, tier === 'legend'); else if (type === 'badge') badge(c, rgb); else gem(c, rgb);
    }
  }
  if (id !== 'unknown') c.outline(INK);
  return c.sprite(0.5, 0);
});


// ---------- drawn PNG art (sprite-gen) replaces the code art when loaded ----------

/**
 * A loaded PNG in place of a code-drawn sprite: keeps the code sprite's width (so map footprints
 * and anchors stay the same) and scales the height by the PNG's aspect. frame/frames cut a horizontal strip.
 */
function swap(key, orig, frame = 0, frames = 1) {
  const im = images[key]; if (!im) return orig;
  const fw = Math.floor(im.naturalWidth / frames), fh = im.naturalHeight;
  const c = document.createElement('canvas'); c.width = fw; c.height = fh;
  c.getContext('2d').drawImage(im, (frame % frames) * fw, 0, fw, fh, 0, 0, fw, fh);
  const w = orig.w, h = Math.round(orig.w * fh / fw);
  return { img: c, w, h, ax: orig.ax * w / orig.w, ay: orig.ay * h / orig.h };
}
// the drawn crystals were coloured before the subject colours were matched, so pick the PNG whose colour fits SUBJ_RGB
const CRYSTAL_PNG = { crystal_korean: 'crystal_math', crystal_english: 'crystal_science', crystal_math: 'crystal_english', crystal_science: 'crystal_history', crystal_social: 'crystal_social', crystal_history: 'crystal_korean' };
const ICON_KEY = (id) => { if (CRYSTAL_PNG[id]) return CRYSTAL_PNG[id]; if (isTypedWeapon(id)) return 'weapons/' + id; const [type, tier] = id.split(':'); return tier ? (type === 'badge' ? 'badge_semi' : `${type}_${tier === 'semi' ? 'rare' : tier}`) : id; };

/** The student's house (나의 아지트). */
export const house = () => memo('house*', () => swap('building/house', houseCode()));
/** 스터디코드 연구소. */
export const lab = () => memo('lab*', () => swap('building/lab', labCode()));
/** 시험의 동굴, open or closed. */
export const cave = (open) => memo('cave*' + open, () => swap(open ? 'building/cave_open' : 'building/cave_closed', caveCode(open)));
/** Town campfire (4-frame strip when the PNG is loaded, else 2 code frames). */
export const campfire = (frame) => images['building/campfire_strip']
  ? memo('fire*' + (frame % 4), () => swap('building/campfire_strip', campfireCode(0), frame, 4)) : campfireCode(frame);
/** Item icon by id: materials, gear, cave treasures ('wing:epic'), pets, perks ('perk_0'..), 'trophy', 'emblem', 'medal', 'chest', 'anvil', 'unknown'. */
export const icon = (id) => memo('icon*' + id, () => swap('icon/' + ICON_KEY(id), iconCode(id)));

// ---------- 12/2 town extras (code art until the PNGs in assets/buildings are listed in images.json) ----------

/** Class blackboard on two legs (3 cells wide, pivot bottom-centre). */
const boardCode = () => memo('board', () => {
  const c = new Pix(48, 42), wood = C(0x8a5a30), dark = C(0x6b4520), slate = C(0x2f5a46);
  c.fill(6, 0, 3, 14, dark); c.fill(39, 0, 3, 14, dark);
  c.fill(2, 12, 44, 28, wood); c.fill(4, 14, 40, 24, slate);
  for (let i = 0; i < 3; i++) { const y = 32 - i * 7; c.fill(7, y, 4, 2, C([0xffd24a, 0xd8dde6, 0xe0a060][i])); c.fill(13, y, 18 - i * 3, 1, C(0xe8efe8)); c.fill(34, y, 6, 1, C(0xb8d8c8)); }
  c.fill(4, 12, 40, 2, C(0xa06a3a)); c.fill(30, 13, 4, 1, C(0xffffff));
  c.outline(INK);
  return c.sprite(0.5, 0);
});
/** Pet nest: a big straw nest with an egg (3 cells wide, pivot bottom-centre). */
const nestCode = () => memo('nest', () => {
  const c = new Pix(48, 30), straw = C(0xc9a04a), straw2 = C(0xa07a30);
  c.ellipse(24, 8, 22, 8, straw2); c.ellipse(24, 10, 20, 7, straw); c.ellipse(24, 12, 15, 4, C(0x6b4a22));
  for (let x = 4; x < 44; x += 3) c.fill(x, 4 + (x % 2), 2, 1, straw2);
  c.ellipse(20, 17, 5, 6.5, C(0xf4f1e8)); c.fill(18, 17, 2, 2, C(0x3ddc84)); c.fill(21, 20, 2, 1, C(0x3ddc84));
  c.ellipse(30, 15, 4, 5, C(0xffe9b0)); c.fill(29, 16, 2, 1, C(0xc38bff));
  c.outline(INK);
  return c.sprite(0.5, 0.1);
});
/** Town save stone: a small pillar with a glowing gem (pivot bottom-centre). */
const saveStoneCode = () => memo('savestone', () => {
  const c = new Pix(16, 30), st = C(0x9aa0ae), st2 = C(0x7a8090);
  c.fill(1, 0, 14, 4, st2); c.fill(3, 4, 10, 16, st); c.fill(3, 4, 2, 16, st2); c.fill(2, 20, 12, 2, st2);
  c.ellipse(8, 25, 4, 4.5, C(0x35e0ff)); c.ellipse(8, 25.5, 2, 2.5, C(0xc8faff));
  c.fill(6, 10, 4, 1, C(0x5a6070)); c.fill(6, 13, 4, 1, C(0x5a6070));
  c.outline(INK);
  return c.sprite(0.5, 0.05);
});
/** Field save stone (lit once used). */
const waystoneCode = (on) => memo('waystone' + on, () => {
  const c = new Pix(16, 24), st = C(0x8a8e9c), st2 = C(0x6a6e7c), glow = on ? C(0x7dffb0) : C(0x4a5a6a);
  c.fill(2, 0, 12, 3, st2); c.fill(4, 3, 8, 15, st); c.fill(4, 3, 2, 15, st2);
  c.fill(6, 8, 4, 6, glow); c.fill(7, 9, 2, 4, on ? C(0xe0fff0) : C(0x6a7a8a));
  c.ellipse(8, 20, 3.5, 3.5, glow);
  c.outline(INK);
  return c.sprite(0.5, 0.05);
});
/** Class blackboard. */
export const blackboard = () => memo('board*', () => swap('building/blackboard', boardCode()));
/** Pet nest. */
export const petNest = () => memo('nest*', () => swap('building/pet_nest', nestCode()));
/** Town save stone. */
export const saveStone = () => memo('save*', () => swap('building/save_town', saveStoneCode()));
/** Field save stone, lit or not. */
export const waystone = (on) => memo('way*' + on, () => swap(on ? 'building/save_field_on' : 'building/save_field', waystoneCode(on)));
