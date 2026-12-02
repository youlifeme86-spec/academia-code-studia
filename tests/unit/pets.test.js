import { describe, it, expect } from 'vitest';
import { PET, newPet, care, rollPetDay, xpToNext, stageOf, moodOf, petBonus } from '../../src/play/js/core/pets.js';

describe('pet care', () => {
  it('feeding uses one food, fills and gives xp, three times a day', () => {
    const p = newPet(10); p.full = 0;
    for (let i = 0; i < PET.feed.perDay; i++) expect(care(p, 'feed', { food: 5 })).toMatchObject({ ok: true, cost: { food: 1 } });
    expect(care(p, 'feed', { food: 5 }).ok).toBe(false);
    expect(p.full).toBe(100); expect(p.xp + 0).toBeGreaterThan(0);
  });
  it('refuses to feed without food and to exercise when hungry or without gauge', () => {
    const p = newPet(1);
    expect(care(p, 'feed', { food: 0 }).ok).toBe(false);
    p.full = 10; expect(care(p, 'exercise', { gauge: 100 }).ok).toBe(false);
    p.full = 80; expect(care(p, 'exercise', { gauge: 2 }).ok).toBe(false);
    expect(care(p, 'exercise', { gauge: 5 })).toMatchObject({ ok: true, cost: { gauge: 5 } });
    expect(p.full).toBe(65);
  });
  it('levels up across several levels and changes stage', () => {
    const p = newPet(1);
    expect(xpToNext(1)).toBe(40);
    p.xp = 39; care(p, 'bond', {}); expect(p.level).toBe(2);
    expect(stageOf(1).name).toBe('아기'); expect(stageOf(5).name).toBe('어린이'); expect(stageOf(12).name).toBe('어른');
  });
  it('gets hungry and lonely on days without care', () => {
    const p = newPet(1); p.full = 70; p.bond = 40; p.fed = 3;
    rollPetDay(p, 3);
    expect(p).toMatchObject({ full: 10, bond: 30, fed: 0, day: 3 });
    expect(moodOf(p).emote).toBe('sweat');
  });
  it('gives unlocked abilities, only the first while hungry', () => {
    const p = newPet(1); p.level = 10; p.full = 80;
    expect(petBonus('rare', p)).toEqual({ seconds: 20, hearts: 1, attack: 1, loot: 0 });
    p.full = 5; expect(petBonus('rare', p)).toEqual({ seconds: 20, hearts: 0, attack: 0, loot: 0 });
  });
});
