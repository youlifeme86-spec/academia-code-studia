import { describe, it, expect } from 'vitest';
import { BODIES, HAIR_COLORS, PARTNERS, newLook, fixLook, heroSheetOf, canDye } from '../../src/play/js/core/looks.js';

describe('looks', () => {
  it('offers 10 bodies, 15 hair colours and 2 partners', () => {
    expect(BODIES).toHaveLength(10);
    expect(HAIR_COLORS).toHaveLength(15);
    expect(PARTNERS.map((p) => p.id)).toEqual(['drone', 'fairy']);
  });
  it('a new look is the male hero with the drone, not yet picked', () => {
    expect(newLook()).toEqual({ body: 'hero_m', hair: '', partner: 'drone', picked: false, top: '', bottom: '', shoe: '' });
  });
  it('uses the hair sheet only for bodies that have one', () => {
    expect(heroSheetOf({ body: 'hero_f', hair: 'red' })).toEqual({ key: 'hero_f@red', base: 'hero_f', file: 'hair/red.png' });
    expect(heroSheetOf({ body: 'hero_m', hair: '' })).toEqual({ key: 'hero_base', base: 'hero_base', file: '' });
    expect(heroSheetOf({ body: 'wuxia', hair: 'red' }).file).toBe('');
    expect(canDye(BODIES[0], 'nope')).toBe(false);
  });
  it('fixLook repairs unknown or old saves', () => {
    expect(fixLook(undefined)).toEqual(newLook());
    expect(fixLook({ body: 'ghost', hair: 'red', partner: 'cat', picked: 1 })).toEqual({ body: 'hero_m', hair: 'red', partner: 'drone', picked: true, top: '', bottom: '', shoe: '' });
    expect(fixLook({ body: 'loki', hair: 'red', picked: true }).hair).toBe('');
  });
  it('a non-blazer top swaps the sheet and hides the hair colour', async () => {
    const { hairShows } = await import('../../src/play/js/core/looks.js');
    const look = { body: 'hero_m', hair: 'red', top: 'm_top_gym' };
    expect(heroSheetOf(look)).toEqual({ key: 'hero_m_gym', base: 'hero_m_gym', file: '' });
    expect(hairShows(look)).toBe(false);
    expect(heroSheetOf({ ...look, top: 'm_top_blazer' }).key).toBe('hero_base@red');
  });
  it('fixLook drops clothes from the other set or on fixed bodies', () => {
    expect(fixLook({ body: 'hero_f', top: 'm_top_gym', shoe: 'f_shoe_boots' })).toMatchObject({ top: '', shoe: 'f_shoe_boots' });
    expect(fixLook({ body: 'loki', top: 'm_top_gym' }).top).toBe('');
  });
});
