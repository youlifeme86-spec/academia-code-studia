import { describe, it, expect } from 'vitest';
import { Rng } from '../../src/play/js/core/rng.js';
import * as K from '../../src/play/js/core/perks.js';

describe('run perks', () => {
  it('levels up twice with enough xp and keeps the remainder', () => {
    const p = K.newPerks();
    expect(K.addXp(p, K.xpToNext(1) + K.xpToNext(2) + 1)).toBe(2);
    expect(p.level).toBe(3);
    expect(p.xp).toBe(1);
  });
  it('offers three different perks', () => {
    const p = K.newPerks(), r = new Rng(5);
    for (let i = 0; i < 50; i++) expect(new Set(K.offerPerks(p, r)).size).toBe(3);
  });
  it('stops offering orbs after three', () => {
    const p = K.newPerks(), r = new Rng(1);
    for (let i = 0; i < 3; i++) K.applyPerk(p, K.Perk.Orb);
    for (let i = 0; i < 50; i++) expect(K.offerPerks(p, r)).not.toContain(K.Perk.Orb);
  });
  it('changes the matching stat for each perk', () => {
    const p = K.newPerks();
    K.applyPerk(p, K.Perk.Attack); K.applyPerk(p, K.Perk.Speed); K.applyPerk(p, K.Perk.Reach);
    expect(p.attackBonus).toBe(1);
    expect(p.speedMul).toBeCloseTo(1.15);
    expect(p.reachMul).toBeCloseTo(1.25);
    expect(K.applyPerk(p, K.Perk.Heart)).toBe(1);
    expect(K.applyPerk(p, K.Perk.Heal)).toBe(2);
    expect(p.picked.length).toBe(5);
  });
});
