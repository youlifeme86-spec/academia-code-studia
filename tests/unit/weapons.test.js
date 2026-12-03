import { describe, it, expect } from 'vitest';
import { WEAPON_TYPES, NEW_TYPES, weaponTypeOf, isTypedWeapon, weaponId } from '../../src/play/js/core/weapons.js';
import { RECIPES, findItem, newLoadout, equip, Slot } from '../../src/play/js/core/gear.js';
import { playerStats } from '../../src/play/js/core/stats.js';

const NO_BONUS = { attack: 0, hearts: 0, speed: 0, seconds: 0 };

describe('weapon types', () => {
  it('has 7 types; blades and cave weapons count as swords', () => {
    expect(Object.keys(WEAPON_TYPES)).toHaveLength(7);
    expect(weaponTypeOf('copper_blade')).toBe('sword');
    expect(weaponTypeOf('weapon:epic')).toBe('sword');
    expect(weaponTypeOf('spear_iron')).toBe('spear');
    expect(isTypedWeapon('bow_legend')).toBe(true);
    expect(isTypedWeapon('bow_plastic')).toBe(false);
  });
  it('adds wood, copper and iron recipes for the 6 new types', () => {
    for (const t of NEW_TYPES) for (const k of ['wood', 'copper', 'iron']) expect(findItem(weaponId(t, k))?.slot).toBe(Slot.Weapon);
    expect(findItem('hammer_rare')).toBeNull();
    expect(RECIPES.filter((r) => NEW_TYPES.includes(weaponTypeOf(r.output.id)))).toHaveLength(18);
  });
  it('the equipped type changes the stats', () => {
    const lo = newLoadout();
    const sword = playerStats(lo, NO_BONUS).base;
    lo.owned.push({ id: 'hammer_copper', enhance: 0 });
    equip(lo, 'hammer_copper');
    const hammer = playerStats(lo, NO_BONUS).base;
    expect(hammer.attack).toBe(sword.attack + 2);   // tier 1 + hammer +1
    expect(hammer.pick).toBe(sword.pick + 1);
    expect(hammer.cooldown).toBeGreaterThan(sword.cooldown);
    lo.owned.push({ id: 'gauntlet_wood', enhance: 0 }); equip(lo, 'gauntlet_wood');
    expect(playerStats(lo, NO_BONUS).base.block).toBe(15);
  });
});
