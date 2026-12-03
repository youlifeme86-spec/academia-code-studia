import { describe, it, expect } from 'vitest';
import { Subject, zeroSubjects } from '../../src/play/js/core/subjects.js';
import * as G from '../../src/play/js/core/gear.js';

describe('gear and crafting', () => {
  it('scores starter gear as zero', () => {
    expect(G.gearScore(G.newLoadout())).toBeCloseTo(0);
  });
  it('uses materials, equips and engraves study time when crafting', () => {
    const lo = G.newLoadout();
    G.addMat(lo, 'copper', 8); G.addMat(lo, 'gel', 3);
    const t = zeroSubjects(); t[Subject.Math] = 190; t[Subject.English] = 40;
    const g = G.craft(lo, G.recipeFor('copper_blade'), t, '2026-12-01');
    expect(g).not.toBeNull();
    expect(G.countOf(lo, 'copper')).toBe(0);
    expect(lo.equipped[G.Slot.Weapon]).toBe('copper_blade');
    expect(g.engraving).toBe('영어 40분 · 수학 3시간 10분으로 만듦');
  });
  it('engraves only new study time on the second craft', () => {
    const lo = G.newLoadout();
    G.addMat(lo, 'copper', 30); G.addMat(lo, 'gel', 10); G.addMat(lo, 'clay', 10);
    const t = zeroSubjects(); t[Subject.Math] = 60;
    G.craft(lo, G.recipeFor('copper_blade'), t, 'd');
    t[Subject.Math] = 90;
    expect(G.craft(lo, G.recipeFor('copper_armor'), t, 'd').engraving).toBe('수학 30분으로 만듦');
  });
  it('fails to craft without materials', () => {
    expect(G.craft(G.newLoadout(), G.recipeFor('copper_blade'), zeroSubjects(), 'd')).toBeNull();
  });
  it('averages weapon, armor and pet but not the tool', () => {
    const lo = G.newLoadout();
    lo.equipped = ['iron_blade', 'copper_armor', 'gel_collar', 'copper_pick'];
    expect(G.gearScore(lo)).toBeCloseTo(4 / 3);
  });
  it('needs both gear score and the boss to unlock the next region', () => {
    expect(G.canUnlockNext(1, 1.0, false)).toBe(false);
    expect(G.canUnlockNext(1, 0.67, true)).toBe(false);
    expect(G.canUnlockNext(1, 1.0, true)).toBe(true);
  });
});
