import { describe, it, expect } from 'vitest';
import { CLOTHES, closetOf, clothesFor, worn, clothesBonus, nextUnlock } from '../../src/play/js/core/outfits.js';

describe('outfits', () => {
  it('only the two 신입 bodies have a closet, with six of each slot', () => {
    expect(closetOf('hero_m')).toBe('m'); expect(closetOf('hero_f')).toBe('f'); expect(closetOf('wuxia')).toBe('');
    for (const set of ['m', 'f']) for (const slot of ['top', 'bottom', 'shoe']) expect(clothesFor(set, slot)).toHaveLength(6);
  });
  it('wears the default until an item is unlocked by study minutes', () => {
    const look = { body: 'hero_m', top: 'm_top_gym', bottom: 'm_bot_jeans', shoe: 'm_shoe_boots' };
    expect(worn(look, 100).top.id).toBe('m_top_blazer');
    expect(worn(look, 180).top.sheet).toBe('hero_m_gym');
    expect(worn(look, 180).shoe.id).toBe('m_shoe_loafers');
  });
  it('ignores clothes of the other set', () => {
    expect(worn({ body: 'hero_f', top: 'm_top_gym' }, 9999).top.id).toBe('f_top_blazer');
  });
  it('gives block from bottoms and speed from shoes, nothing for fixed bodies', () => {
    expect(clothesBonus({ body: 'hero_f', bottom: 'f_bot_leggings', shoe: 'f_shoe_boots' }, 900)).toEqual({ block: 5, speed: 0.06 });
    expect(clothesBonus({ body: 'loki' }, 900)).toEqual({ block: 0, speed: 0 });
  });
  it('names the next unlock', () => {
    expect(nextUnlock('m', 0).unlock).toBe(60);
    expect(nextUnlock('m', 900)).toBeNull();
  });
  it('every icon file exists for every item', async () => {
    const fs = await import('node:fs');
    for (const slot of Object.keys(CLOTHES)) for (const c of CLOTHES[slot]) expect(fs.existsSync(`src/play/assets/icons/clothes/${c.id}.png`)).toBe(true);
  });
});
