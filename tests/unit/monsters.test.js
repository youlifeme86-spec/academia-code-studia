import { describe, it, expect } from 'vitest';
import { Rng } from '../../src/play/js/core/rng.js';
import { Subject } from '../../src/play/js/core/subjects.js';
import * as M from '../../src/play/js/core/monsters.js';
import { generateField, sectionOf } from '../../src/play/js/core/maps.js';

describe('field monsters', () => {
  it('spawns only slimes in section 1', () => {
    const r = new Rng(3);
    for (let i = 0; i < 200; i++) expect(M.pickMonster(1, r)).toBe(M.MonsterKind.Slime);
  });
  it('lets every kind appear in section 7', () => {
    const r = new Rng(3), seen = new Set();
    for (let i = 0; i < 500; i++) seen.add(M.pickMonster(7, r));
    expect(seen.size).toBe(5);
  });
  it('never picks a kind before its first section', () => {
    const r = new Rng(9);
    for (let s = 1; s <= 7; s++) for (let i = 0; i < 200; i++) expect(M.firstSection(M.pickMonster(s, r))).toBeLessThanOrEqual(s);
  });
  it('makes golems tougher than bats and higher sections tougher', () => {
    expect(M.monsterStats(M.MonsterKind.Golem, 6).hp).toBeGreaterThan(M.monsterStats(M.MonsterKind.Bat, 6).hp);
    expect(M.monsterStats(M.MonsterKind.Slime, 6).hp).toBeGreaterThan(M.monsterStats(M.MonsterKind.Slime, 1).hp);
    expect(M.monsterStats(M.MonsterKind.Mushroom, 3).speed).toBe(0);
  });
  it('spawns field monsters allowed in their section', () => {
    const g = generateField(1, 7, 3, 77, Subject.Math, 3);
    for (const s of g.spawns) expect(M.firstSection(s[2])).toBeLessThanOrEqual(sectionOf(s[1], 7));
  });
});
