import { describe, it, expect } from 'vitest';
import { playerStats, wornSlotOf } from '../../src/play/js/core/stats.js';
import { newLoadout, equip, RECIPES, STARTER } from '../../src/play/js/core/gear.js';
import { BALANCE } from '../../src/play/js/core/balance.js';

const NONE = { speed: 0, attack: 0, seconds: 0, hearts: 0 };

describe('player stats', () => {
  it('gives starter gear the base numbers and no extra', () => {
    const s = playerStats(newLoadout(), NONE);
    expect(s.base.hearts).toBe(BALANCE.playerHearts + STARTER[1].tier);
    expect(s.extra.attack).toBe(0);
    expect(s.total.speed).toBe(BALANCE.moveSpeed);
  });
  it('adds worn treasure bonuses on top of the gear', () => {
    const s = playerStats(newLoadout(), { speed: 0.1, attack: 2, seconds: 30, hearts: 1 });
    expect(s.total.attack).toBe(s.base.attack + 2);
    expect(s.total.seconds).toBe(s.base.seconds + 30);
    expect(s.extra.speed).toBeCloseTo(BALANCE.moveSpeed * 0.1);
  });
  it('puts wings in the wing slot and other treasures in the charm slot', () => {
    expect(wornSlotOf('wing')).toBe('wing');
    expect(wornSlotOf('egg')).toBe('charm');
  });
});

describe('equip', () => {
  it('only equips items the student owns', () => {
    const lo = newLoadout(), out = RECIPES[0].output;
    expect(equip(lo, out.id)).toBe(false);
    lo.owned.push({ id: out.id, enhance: 0, madeOn: '', engraving: '' });
    expect(equip(lo, out.id)).toBe(true);
    expect(lo.equipped[out.slot]).toBe(out.id);
  });
});
