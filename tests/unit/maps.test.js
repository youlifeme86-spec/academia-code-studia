import { describe, it, expect } from 'vitest';
import { Subject } from '../../src/play/js/core/subjects.js';
import * as M from '../../src/play/js/core/maps.js';

const SECTIONS = 7;
const make = (region = 1, week = 3) => M.generateField(region, SECTIONS, week, 77, Subject.Math, 3);

describe('forest field', () => {
  it('builds the same layout for the same week', () => {
    expect(Array.from(make().tiles)).toEqual(Array.from(make().tiles));
  });
  it('builds a new layout for a new week', () => {
    const a = make(1, 3), b = make(1, 4);
    let diff = 0; a.tiles.forEach((t, i) => { if (t !== b.tiles[i]) diff++; });
    expect(diff).toBeGreaterThan(30);
  });
  it('puts the gate at the top, reachable from the bottom, for any week', () => {
    for (let week = 0; week < 25; week++) for (let region = 1; region <= 2; region++) {
      const g = make(region, week);
      expect(g.gateY).toBeGreaterThan(g.H - 6);
      expect(g.spawnY).toBeLessThan(4);
      expect(g.reachable()[g.gateY * g.W + g.gateX], 'week ' + week + ' region ' + region).toBe(1);
    }
  });
  it('gives every section a chest and at least three monsters, and one gold chest', () => {
    const g = make();
    const chests = new Array(SECTIONS + 1).fill(0), mons = new Array(SECTIONS + 1).fill(0);
    for (let x = 0; x < g.W; x++) for (let y = 0; y < g.H; y++) if (M.isChest(g.get(x, y))) chests[M.sectionOf(y, SECTIONS)]++;
    g.spawns.forEach((s) => mons[M.sectionOf(s[1], SECTIONS)]++);
    for (let s = 1; s <= SECTIONS; s++) { expect(chests[s]).toBeGreaterThanOrEqual(1); expect(mons[s]).toBeGreaterThanOrEqual(3); }
    expect(g.tiles.filter((t) => t === M.T.ChestGold).length).toBe(1);
  });
  it('stands quest npcs and altars on reachable cells', () => {
    const g = make(), reach = g.reachable();
    expect(g.spots.length).toBe(7);   // 3 quest npcs, 2 altars, 2 save stones (sections 3 and 5);
    for (const s of g.spots) {
      expect(s.npc).toBe(s.id.startsWith('npc_'));
      expect(reach[s.y * g.W + s.x] || reach[s.y * g.W + s.x + 1]).toBeTruthy();
    }
  });
  it('keeps iron out of the low sections in region 1 but spreads it in region 2', () => {
    const g1 = make(1), g2 = make(2);
    for (let x = 0; x < g1.W; x++) for (let y = 0; y < M.Field.Bottom + 2 * M.Field.SectionH; y++) expect(g1.get(x, y)).not.toBe(M.T.Iron);
    expect(g2.tiles.filter((t) => t === M.T.Iron).length).toBeGreaterThan(5);
  });
  it('turns cells broken this week back into floor', () => {
    const g = make();
    const i = g.tiles.findIndex(M.breakable), x = i % g.W, y = Math.floor(i / g.W);
    g.apply([g.key(x, y)]);
    expect(g.get(x, y)).toBe(M.T.Floor);
  });
  it('needs fewer hits with a better pickaxe and one hit for chests', () => {
    expect(M.hitsNeeded(M.T.Iron, 0)).toBe(4);
    expect(M.hitsNeeded(M.T.Iron, 2)).toBe(2);
    expect(M.hitsNeeded(M.T.Rock, 5)).toBe(1);
    expect(M.hitsNeeded(M.T.ChestGold, 0)).toBe(1);
    expect(M.hitsNeeded(M.T.Tree, 0)).toBe(-1);
  });
  it('stops a body at a wall but lets it slide along', () => {
    const g = M.generateBossRoom(1), b = new M.TopBody(2, 8, 0.35);
    b.move(-3, 1, g);
    expect(b.x - b.half).toBeGreaterThanOrEqual(1 - 0.0001);
    expect(b.y).toBeCloseTo(9, 2);
  });
});

describe('town', () => {
  it('connects the 아지트, lab, cave, campfire and roads with nothing breakable', () => {
    const g = M.generateTown(), reach = g.reachable();
    for (const id of ['house', 'lab', 'cave', 'gate_north', 'gate_east']) {
      const s = g.findSpot(id);
      expect(reach[s.y * g.W + s.x], id).toBe(1);
    }
    const fire = g.findSpot('campfire');   // the fire itself is solid; the student sits on its right
    expect(reach[fire.y * g.W + fire.x + 1]).toBe(1);
    expect(Array.from(g.tiles).some(M.breakable)).toBe(false);
    expect(g.spawns.length).toBe(0);
  });
});
