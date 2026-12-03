// Weapon types (art plan v1, section 무기): every weapon belongs to one type, and the type decides
// how it attacks. Tiers follow the regions; the first three can be crafted now, rare/epic/legend
// come with regions 3-5. Icons: assets/icons/weapons/<type>_<tier>.png (swords use the blade icons).

/**
 * Weapon types. reach / cooldown are multipliers and seconds; attack is added to the tier attack;
 * pick is added to the pickaxe level (breaking rocks); block is added percent; splash = radius that
 * also hits monsters around the target (half damage); ranged = drawn as a shot, not a slash.
 */
export const WEAPON_TYPES = {
  sword: { name: '검', reach: 1, cooldown: 0.28, attack: 0, pick: 0, block: 0, splash: 0, ranged: false, feel: '기본, 균형. 처음이면 추천' },
  hammer: { name: '해머', reach: 0.9, cooldown: 0.46, attack: 1, pick: 1, block: 0, splash: 0, ranged: false, feel: '느리지만 세게. 바위와 상자를 한 번 덜 쳐요' },
  spear: { name: '창', reach: 1.45, cooldown: 0.34, attack: 0, pick: 0, block: 0, splash: 0, ranged: false, feel: '길게 찔러요. 사거리 1.5배' },
  bow: { name: '활', reach: 2.3, cooldown: 0.38, attack: 0, pick: 0, block: 0, splash: 0, ranged: true, feel: '멀리서 쏴요. 대신 느려요' },
  staff: { name: '지팡이', reach: 1.7, cooldown: 0.42, attack: 0, pick: 0, block: 0, splash: 1.3, ranged: true, feel: '빛 구슬이 터져 주변 몬스터도 맞아요' },
  daggers: { name: '쌍단검', reach: 0.8, cooldown: 0.16, attack: 0, pick: 0, block: 0, splash: 0, ranged: false, feel: '사거리는 짧지만 공격 속도 거의 2배' },
  gauntlet: { name: '건틀릿', reach: 0.75, cooldown: 0.22, attack: 0, pick: 0, block: 15, splash: 0, ranged: false, feel: '빠른 주먹. 피해를 막을 확률 +15%' },
};

/** Tiers in region order. tier = gear tier (counts for the gear score). craftable = has a recipe now. */
export const WEAPON_TIERS = [
  { key: 'wood', name: '나무', tier: 0, craftable: true },
  { key: 'copper', name: '구리', tier: 1, craftable: true },
  { key: 'iron', name: '철', tier: 2, craftable: true },
  { key: 'rare', name: '희귀', tier: 3, craftable: false },
  { key: 'epic', name: '영웅', tier: 4, craftable: false },
  { key: 'legend', name: '전설', tier: 5, craftable: false },
];

/** Materials per craftable tier (same cost for every type). */
export const WEAPON_COSTS = {
  wood: [['clay', 4], ['gel', 2]],
  copper: [['copper', 8], ['gel', 3]],
  iron: [['iron', 8], ['boss_essence', 2]],
};

/** The types that have their own items (the sword keeps its blade items). */
export const NEW_TYPES = ['hammer', 'spear', 'bow', 'staff', 'daggers', 'gauntlet'];

/** Item id of a weapon: 'hammer_copper'. */
export const weaponId = (type, tierKey) => `${type}_${tierKey}`;

const ID_RE = new RegExp(`^(${NEW_TYPES.join('|')})_(${WEAPON_TIERS.map((t) => t.key).join('|')})$`);

/** True for an id like 'spear_iron' (uses the PNG in icons/weapons/). */
export const isTypedWeapon = (id) => ID_RE.test(id ?? '');

/** The type key of any weapon id (blades and cave weapons are swords). */
export function weaponTypeOf(id) {
  const m = ID_RE.exec(id ?? '');
  return m ? m[1] : 'sword';
}

/** The type entry of a weapon id. */
export const weaponType = (id) => WEAPON_TYPES[weaponTypeOf(id)];
