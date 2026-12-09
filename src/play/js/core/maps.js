// Top-down maps (2026-12-01 layout from the user's sketch). (0,0) is the bottom-left cell, y grows upward.
//   Town  : no combat. Student house, 스터디코드 연구소, north road = dungeons, east road = field.
//   Field : forest path walked UP in 7 sections, chests, rocks, monsters, quest NPCs, boss gate at the top.
//   Boss  : an open hall.
import { Rng } from './rng.js';
import { SUBJECT_COUNT, crystalId } from './subjects.js';
import { pickMonster } from './monsters.js';

/** Cell kinds. New kinds go at the end so saved values keep their meaning. */
export const T = {
  Floor: 0, Wall: 1, Water: 2, Bush: 3, Rock: 4, Copper: 5, Iron: 6, Crystal: 7, ChestWood: 8, ChestIron: 9, ChestGold: 10,
  Stairs: 11, Tree: 12, Path: 13, Flower: 14, Fence: 15, Block: 16,
};

/** Rocks, ores and chests can be hit. */
export const breakable = (t) => t >= T.Rock && t <= T.ChestGold;
/** Chest cells. */
export const isChest = (t) => t === T.ChestWood || t === T.ChestIron || t === T.ChestGold;

/** Hits needed with a pickaxe tier (chests 1, -1 = not breakable). */
export function hitsNeeded(t, pickTier) {
  let h;
  switch (t) {
    case T.Rock: h = 2; break;
    case T.Copper: case T.Crystal: h = 3; break;
    case T.Iron: h = 4; break;
    case T.ChestWood: case T.ChestIron: case T.ChestGold: return 1;
    default: return -1;
  }
  return Math.max(1, h - pickTier);
}

/** A tile map with spots (NPCs, doors, gates) and monster spawns. */
export class MapGrid {
  /** Creates an all-floor map. */
  constructor(w, h, id = '', region = 0) {
    this.W = w; this.H = h; this.id = id; this.region = region;
    this.tiles = new Uint8Array(w * h);
    this.crystal = new Uint8Array(w * h);
    this.spawns = [];   // [x, y, monsterKind]
    this.spots = [];    // {id, label, x, y, npc}
    this.spawnX = 0; this.spawnY = 0; this.gateX = -1; this.gateY = -1;
  }
  /** Bounds check. */
  in(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
  /** Tile at a cell (Tree outside). */
  get(x, y) { return this.in(x, y) ? this.tiles[y * this.W + x] : T.Tree; }
  /** Sets a cell. */
  set(x, y, t) { if (this.in(x, y)) this.tiles[y * this.W + x] = t; }
  /** Crystal subject of a cell. */
  crystalAt(x, y) { return this.crystal[y * this.W + x]; }
  /** Save key of a cell, used to remember broken rocks and opened chests for the week. */
  key(x, y) { return `${this.id}:${this.region}:${x}:${y}`; }
  /** Turns cells broken earlier this week back into floor. */
  apply(broken) {
    const set = new Set(broken);
    for (let x = 0; x < this.W; x++) for (let y = 0; y < this.H; y++)
      if (breakable(this.get(x, y)) && set.has(this.key(x, y))) this.set(x, y, T.Floor);
  }
  /** True when a cell blocks movement (outside counts as solid). */
  solid(x, y) {
    if (!this.in(x, y)) return true;
    const t = this.get(x, y);
    return !(t === T.Floor || t === T.Stairs || t === T.Path || t === T.Flower);
  }
  /** Material a broken rock drops (null for chests). */
  dropOf(x, y) {
    switch (this.get(x, y)) {
      case T.Rock: return 'clay';
      case T.Copper: return 'copper';
      case T.Iron: return 'iron';
      case T.Crystal: return crystalId(this.crystalAt(x, y));
      default: return null;
    }
  }
  /** Cells walkable from the spawn without breaking anything: reach[y*W+x]. */
  reachable() {
    const seen = new Uint8Array(this.W * this.H);
    const q = [[this.spawnX, this.spawnY]]; seen[this.spawnY * this.W + this.spawnX] = 1;
    while (q.length) {
      const [x, y] = q.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (!this.in(nx, ny) || seen[ny * this.W + nx] || this.solid(nx, ny)) continue;
        seen[ny * this.W + nx] = 1; q.push([nx, ny]);
      }
    }
    return seen;
  }
  /** Spot by id. */
  findSpot(id) { return this.spots.find((s) => s.id === id) ?? null; }
  /** Fills a rectangle. */
  fill(x0, y0, w, h, t) { for (let x = x0; x < x0 + w; x++) for (let y = y0; y < y0 + h; y++) this.set(x, y, t); }
}

/** The fixed town (house bottom-left, lab top-right, north and east roads). */
export const Town = { W: 30, H: 20, HouseX: 5, HouseY: 4, HouseW: 5, HouseH: 4, LabX: 19, LabY: 12, LabW: 6, LabH: 4, CaveX: 9, CaveY: 16 };

/** Cells of the town extras (object tile; board and nest are 3 tiles wide, centred here). */
export const TownExtras = Object.freeze({ board: [17, 13], nest: [22, 5], save: [11, 13], lua: [25, 7], toby: [6, 10], warden: [26, 13], chronos: [20, 8], belloc: [11, 5], rippla: [8, 13] });

/** Builds the town. */
export function generateTown() {
  const { W, H, HouseX, HouseY, HouseW, HouseH, LabX, LabY, LabW, LabH, CaveX, CaveY } = Town;
  const g = new MapGrid(W, H, 'town');
  const r = new Rng(4242);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
    const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
    const edge2 = x === 1 || y === 1 || x === W - 2 || y === H - 2;
    g.set(x, y, edge || (edge2 && r.next() < 0.5) ? T.Tree : r.next() < 0.07 ? T.Flower : T.Floor);
  }
  const midX = 13, midY = 10, hd = HouseX + Math.floor(HouseW / 2), ld = LabX + Math.floor(LabW / 2);
  g.fill(midX - 1, midY - 1, 4, 3, T.Path);
  g.fill(midX, midY, 2, H - midY, T.Path);
  g.fill(midX, midY, W - midX, 2, T.Path);
  g.fill(hd, HouseY - 1, midX - hd, 1, T.Path);
  g.fill(midX - 1, HouseY - 1, 1, midY - HouseY, T.Path);
  g.fill(ld, midY + 2, 1, LabY - midY - 2, T.Path);
  g.fill(4, 13, 4, 3, T.Water); g.set(4, 13, T.Floor); g.set(7, 15, T.Floor);
  g.fill(HouseX - 1, HouseY - 2, HouseW + 2, 1, T.Fence);
  g.fill(hd, 1, 1, HouseY - 2, T.Path);
  g.set(hd, HouseY - 2, T.Path);
  g.fill(HouseX, HouseY, HouseW, HouseH, T.Block);
  g.fill(LabX, LabY, LabW, LabH, T.Block);
  g.set(midX + 2, midY + 3, T.Bush); g.set(midX - 3, midY + 2, T.Bush);
  // 시험의 동굴 (top-left): rock face 3x2 + a path down to the square
  g.fill(CaveX - 1, CaveY, 3, 2, T.Block);
  g.fill(CaveX, midY + 1, 1, CaveY - midY - 1, T.Path);
  g.fill(CaveX, midY + 1, midX - 1 - CaveX, 1, T.Path);
  g.spawnX = hd; g.spawnY = HouseY - 1;
  g.spots.push({ id: 'house', label: '나의 아지트', x: hd, y: HouseY - 1, npc: false });
  g.spots.push({ id: 'lab', label: '스터디코드 연구소 · 세라 킴 박사', x: ld, y: LabY - 1, npc: false });
  g.spots.push({ id: 'cave', label: '시험의 동굴', x: CaveX, y: CaveY - 1, npc: false });
  g.spots.push({ id: 'gate_north', label: '던전 가는 길', x: midX, y: H - 2, npc: false });
  g.spots.push({ id: 'gate_east', label: '필드 탐험', x: W - 2, y: midY, npc: false });
  g.set(midX - 3, midY - 2, T.Block);
  g.spots.push({ id: 'campfire', label: '모닥불', x: midX - 3, y: midY - 2, npc: false });
  g.spots.push({ id: 'villager', label: '마을 주민 모모', x: midX + 3, y: midY - 3, npc: true });
  // 12/2 town extras: class blackboard (ranking), pet nest, save stone, two tip NPCs
  g.fill(TownExtras.board[0] - 1, TownExtras.board[1], 3, 1, T.Block);
  g.spots.push({ id: 'board', label: '반 랭킹 칠판', x: TownExtras.board[0], y: TownExtras.board[1], npc: false });
  g.fill(TownExtras.nest[0] - 1, TownExtras.nest[1], 3, 1, T.Block);
  g.spots.push({ id: 'nest', label: '펫 둥지', x: TownExtras.nest[0], y: TownExtras.nest[1], npc: false });
  g.set(TownExtras.save[0], TownExtras.save[1], T.Block);
  g.spots.push({ id: 'save', label: '저장 석상', x: TownExtras.save[0], y: TownExtras.save[1], npc: false });
  g.spots.push({ id: 'npc_lua', label: '사서 루아', x: TownExtras.lua[0], y: TownExtras.lua[1], npc: true });
  g.spots.push({ id: 'npc_toby', label: '시계공 토비', x: TownExtras.toby[0], y: TownExtras.toby[1], npc: true });
  // story step 2: guardians who come back after their chapter (hidden until then, see core/storyline.js GUARDIANS)
  g.spots.push({ id: 'guard_warden', label: '문지기 감시자', x: TownExtras.warden[0], y: TownExtras.warden[1], npc: true, guard: true });
  g.spots.push({ id: 'guard_chronos', label: '이름 기록관 크로노스', x: TownExtras.chronos[0], y: TownExtras.chronos[1], npc: true, guard: true });
  g.spots.push({ id: 'guard_rippla', label: '거울지기 리플라', x: TownExtras.rippla[0], y: TownExtras.rippla[1], npc: true, guard: true });
  g.spots.push({ id: 'guard_belloc', label: '게시판지기 벨로크', x: TownExtras.belloc[0], y: TownExtras.belloc[1], npc: true, guard: true });
  return g;
}

/** Field sections with a save stone (see core/town.js WAYSTONE_SECTIONS). */
const WAYSTONES = [3, 5];

/** The forest path. */
export const Field = { W: 22, SectionH: 18, Bottom: 4, Top: 7 };
/** Total height for a number of sections. */
export const fieldHeight = (sections) => Field.Bottom + sections * Field.SectionH + Field.Top;
/** Which section (1..sections) a row belongs to. */
export const sectionOf = (y, sections) => Math.max(1, Math.min(sections, 1 + Math.floor((y - Field.Bottom) / Field.SectionH)));
/** Traveller NPC name in a section. */
export const npcName = (s) => (s === 2 ? '길 잃은 견습생 루미' : s === 4 ? '나무꾼 토르' : '떠돌이 상인 미아');

function freeFor(g, x, y, reserved, y0, y1) {
  return x > 0 && x < g.W - 1 && y >= y0 && y <= y1 && y > 0 && y < g.H - 1 && !reserved[y * g.W + x] && g.get(x, y) === T.Floor;
}
function blob(g, r, reserved, t, radius, y0, y1) {
  const cx = r.int(2, g.W - 2), cy = r.int(y0, y1 + 1);
  for (let x = cx - 3; x <= cx + 3; x++) for (let y = cy - 3; y <= cy + 3; y++) {
    const dx = x - cx, dy = (y - cy) * 1.2;
    if (dx * dx + dy * dy <= radius * radius && freeFor(g, x, y, reserved, y0, y1)) g.set(x, y, t);
  }
}
function rollOre(g, r, section) {
  const p = r.next();
  const iron = g.region >= 2 ? 0.32 : section >= 3 ? 0.06 + section * 0.02 : 0;
  const crystal = 0.12, copper = g.region >= 2 ? 0.25 : 0.38;
  if (p < iron) return T.Iron;
  if (p < iron + crystal) return T.Crystal;
  if (p < iron + crystal + copper) return T.Copper;
  return T.Rock;
}
function placeOn(g, r, reach, reserved, t, y0, y1) {
  for (let i = 0; i < 2000; i++) {
    const x = r.int(1, g.W - 1), y = r.int(y0, y1 + 1);
    if (!g.in(x, y) || !reach[y * g.W + x] || !freeFor(g, x, y, reserved, y0, y1)) continue;
    g.set(x, y, t); return;
  }
}

/**
 * Builds the field. weekSeed fixes the layout for the week; daySeed + dominant decide crystal colours.
 * Quest NPCs stand beside the path in sections 2, 4 and 6; bonus altars in 3 and 6.
 */
export function generateField(region, sections, weekSeed, daySeed, dominant, slimesBase) {
  const { W, SectionH, Bottom } = Field;
  const H = fieldHeight(sections);
  const g = new MapGrid(W, H, 'field', region);
  const r = new Rng(weekSeed * 7919 + region * 131);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) g.set(x, y, r.next() < 0.06 ? T.Flower : T.Floor);
  for (let y = 0; y < H; y++) {
    const l = 2 + Math.round(1 + Math.sin(y * 0.31 + weekSeed) * 1.2), rr = 2 + Math.round(1 + Math.cos(y * 0.27 + weekSeed) * 1.2);
    for (let x = 0; x < l; x++) g.set(x, y, T.Tree);
    for (let x = W - rr; x < W; x++) g.set(x, y, T.Tree);
  }
  for (let x = 0; x < W; x++) { g.set(x, 0, T.Tree); g.set(x, H - 1, T.Tree); }

  const reserved = new Uint8Array(W * H);
  const res = (x, y) => { if (g.in(x, y)) reserved[y * W + x] = 1; };
  let px = W / 2;
  for (let y = 1; y < H - 1; y++) {
    if (y > H - 14) px += Math.sign(W / 2 - px);
    else if (y % 3 === 0) px = Math.max(6, Math.min(W - 7, px + r.int(-2, 3)));
    for (let x = px - 1; x <= px + 1; x++) g.set(x, y, T.Path);
    for (let x = px - 2; x <= px + 2; x++) res(x, y);
  }
  g.spawnX = W / 2; g.spawnY = 2; g.set(g.spawnX, g.spawnY, T.Path);
  for (let x = g.spawnX - 2; x <= g.spawnX + 2; x++) for (let y = 1; y <= 3; y++) res(x, y);
  g.gateX = W / 2; g.gateY = H - 3;
  g.fill(W / 2 - 3, H - 6, 7, 5, T.Floor);
  for (let x = W / 2 - 3; x <= W / 2 + 3; x++) for (let y = H - 6; y <= H - 2; y++) res(x, y);
  g.fill(W / 2 - 1, H - 6, 3, 3, T.Path);
  g.set(g.gateX, g.gateY, T.Stairs);

  for (let s = 1; s <= sections; s++) {
    const y0 = Bottom + (s - 1) * SectionH, y1 = y0 + SectionH - 1;
    for (let k = 0; k < 9; k++) blob(g, r, reserved, T.Tree, 1.3 + r.next() * 1.5, y0, y1);
    if (r.next() < (region === 4 ? 1 : 0.6)) blob(g, r, reserved, T.Water, (region === 4 ? 2 : 1.2) + r.next(), y0, y1);   // region 4 = 쌍달 호수: a pond in every section
    blob(g, r, reserved, T.Bush, 0.8, y0, y1);
    const clusters = 2 + Math.floor(s / 3);
    for (let c = 0; c < clusters; c++) {
      const cx = r.int(3, W - 3), cy = r.int(y0, y1 + 1), n = 2 + r.int(0, 3);
      for (let k = 0; k < n; k++) {
        const x = cx + r.int(-1, 2), y = cy + r.int(-1, 2);
        if (freeFor(g, x, y, reserved, y0, y1)) g.set(x, y, rollOre(g, r, s));
      }
    }
  }
  let reach = g.reachable();
  for (let s = 1; s <= sections; s++) {
    const y0 = Bottom + (s - 1) * SectionH, y1 = y0 + SectionH - 1;
    placeOn(g, r, reach, reserved, T.ChestWood, y0, y1);
    if (s >= 4) placeOn(g, r, reach, reserved, T.ChestIron, y0, y1);
    if (s === sections) placeOn(g, r, reach, reserved, T.ChestGold, y0, y1);
  }
  reach = g.reachable();
  for (let s = 1; s <= sections; s++) {
    const y0 = Bottom + (s - 1) * SectionH, y1 = y0 + SectionH - 1;
    const want = slimesBase + Math.floor((s - 1) / 2);
    let got = 0;
    for (let tries = 0; tries < 3000 && got < want; tries++) {
      const x = r.int(1, W - 1), y = r.int(Math.max(y0, 8), y1 + 1);
      if (!reach[y * W + x] || g.get(x, y) !== T.Floor) continue;
      g.spawns.push([x, y, pickMonster(s, r)]); got++;
    }
    if (s === 3 || s === 6) {
      const ay = y0 + SectionH / 2; let ax = -1;
      for (let x = 2; x < W - 2 && ax < 0; x++) if (g.get(x, ay) === T.Path) ax = x + 4;
      if (ax > W - 3) ax = W - 3;
      g.set(ax, ay, T.Floor);
      g.spots.push({ id: 'altar_' + s, label: '보너스 제단', x: ax, y: ay, npc: false });
    }
    if (WAYSTONES.includes(s) && s < sections) {
      // save stone beside the path near the start of the section: checkpoint + keeps the loot so far
      const wy = y0 + 4; let wx = -1;
      for (let x = W - 3; x > 1 && wx < 0; x--) if (g.get(x, wy) === T.Path) wx = x + 2;
      if (wx > W - 3) wx = W - 3;
      if (wx > 0) { g.set(wx, wy, T.Floor); g.spots.push({ id: 'save_' + s, label: '저장 지점', x: wx, y: wy, npc: false }); }
    }
    if (s % 2 === 0 && s < sections) {
      const ny = y0 + SectionH / 2; let nx = -1;
      for (let x = 2; x < W - 2 && nx < 0; x++) if (g.get(x, ny) === T.Path) nx = x - 2;
      if (nx < 1) nx = 1;
      g.set(nx, ny, T.Floor); g.set(nx + 1, ny, T.Floor);
      g.spots.push({ id: 'npc_' + s, label: npcName(s), x: nx, y: ny, npc: true });
    }
  }
  const dr = new Rng(weekSeed ^ daySeed);
  for (let i = 0; i < W * H; i++) g.crystal[i] = dr.next() < 0.7 ? dominant : dr.int(0, SUBJECT_COUNT);
  return g;
}

/** The boss hall size. */
export const BossRoom = { W: 26, H: 16 };
/** Builds the boss hall: walls around, four pillars. */
export function generateBossRoom(region) {
  const { W, H } = BossRoom;
  const g = new MapGrid(W, H, 'boss', region);
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) g.set(x, y, x === 0 || y === 0 || x === W - 1 || y === H - 1 ? T.Wall : T.Floor);
  for (const [x, y] of [[6, 4], [W - 7, 4], [6, H - 5], [W - 7, H - 5]]) g.set(x, y, T.Wall);
  g.spawnX = 4; g.spawnY = H / 2;
  return g;
}

/** A square body that slides along walls. (x, y) is the centre. */
export class TopBody {
  constructor(x, y, half) { this.x = x; this.y = y; this.half = half; }
  /** Moves one axis at a time in small steps. */
  move(dx, dy, map) {
    const steps = 1 + Math.floor(Math.max(Math.abs(dx), Math.abs(dy)) / 0.2);
    const sx = dx / steps, sy = dy / steps;
    for (let i = 0; i < steps; i++) {
      this.x += sx; if (this.blocked(map)) this.x -= sx;
      this.y += sy; if (this.blocked(map)) this.y -= sy;
    }
  }
  /** True if overlapping any solid cell. */
  blocked(map) {
    const x0 = Math.floor(this.x - this.half), x1 = Math.floor(this.x + this.half - 0.001);
    const y0 = Math.floor(this.y - this.half), y1 = Math.floor(this.y + this.half - 0.001);
    for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) if (map.solid(tx, ty)) return true;
    return false;
  }
  /** True if two bodies touch. */
  overlaps(o) { return Math.abs(this.x - o.x) < this.half + o.half && Math.abs(this.y - o.y) < this.half + o.half; }
  /** Distance to a point. */
  dist(ox, oy) { return Math.hypot(ox - this.x, oy - this.y); }
}

/** Chest contents as [[material, count], ...]. */
export function rollChest(t, r, dominant) {
  switch (t) {
    case T.ChestWood: return [['copper', r.int(2, 5)], ['gel', r.int(1, 3)]];
    case T.ChestIron: return [['copper', r.int(4, 7)], ['iron', r.int(1, 3)], [crystalId(dominant), 1]];
    case T.ChestGold: return [['iron', r.int(2, 4)], [crystalId(dominant), 2], ['boss_essence', 1]];
    default: return [];
  }
}
