// Materials, gear, crafting and the gear score that opens regions.
import { BALANCE } from './balance.js';
import { SUBJECT_COUNT, subjectName, zeroSubjects } from './subjects.js';
import { NEW_TYPES, WEAPON_TYPES, WEAPON_TIERS, WEAPON_COSTS, weaponId } from './weapons.js';

/** Equipment slots. */
export const Slot = { Weapon: 0, Armor: 1, Pet: 2, Tool: 3 };
/** Display names of the slots. */
export const SLOT_NAMES = ['공격템', '방어템', '펫템', '도구'];

/** Material display names. */
export const MATERIAL_NAMES = {
  dirt: '흙', clay: '점토', stone: '돌', copper: '구리 결정', iron: '철광석', gel: '젤', boss_essence: '보스 정수',
  crystal_korean: '국어 결정', crystal_english: '영어 결정', crystal_math: '수학 결정',
  crystal_science: '과학 결정', crystal_social: '사회 결정', crystal_history: '한국사 결정',
};
/** Name of a material id. */
export const materialName = (id) => MATERIAL_NAMES[id] ?? id;

const item = (id, name, slot, tier, desc) => ({ id, name, slot, tier, desc });
/** Starting gear. */
export const STARTER = [
  item('training_blade', '훈련용 블레이드', Slot.Weapon, 0, '입학 때 받은 연습용 검'),
  item('uniform', '교복 재킷', Slot.Armor, 0, '평범한 교복'),
  item('pet_ribbon', '파트너 리본', Slot.Pet, 0, '파트너에게 묶어 준 리본'),
  item('old_pick', '낡은 곡괭이', Slot.Tool, 0, '창고에서 찾은 곡괭이'),
];
/** Craftable recipes. */
export const RECIPES = [
  { output: item('copper_blade', '구리 블레이드', Slot.Weapon, 1, '공격력 +1. 노이즈 슬라임을 두 번에 벤다'), inputs: [['copper', 8], ['gel', 3]] },
  { output: item('copper_armor', '구리 전술 재킷', Slot.Armor, 1, '받는 피해를 가끔 막는다'), inputs: [['copper', 10], ['clay', 5]] },
  { output: item('gel_collar', '젤 펫 목걸이', Slot.Pet, 1, '파트너가 길을 밝혀 탐험 시간이 20초 늘어난다'), inputs: [['gel', 6], ['copper', 3]] },
  { output: item('copper_pick', '구리 곡괭이', Slot.Tool, 1, '돌과 광석을 한 번 덜 쳐도 된다'), inputs: [['copper', 6], ['clay', 3]] },
  { output: item('iron_blade', '철 블레이드', Slot.Weapon, 2, '2지역 장비. 보스 정수가 필요하다'), inputs: [['iron', 8], ['boss_essence', 2]] },
  { output: item('iron_armor', '철 전술 재킷', Slot.Armor, 2, '2지역 장비. 보스 정수가 필요하다'), inputs: [['iron', 10], ['boss_essence', 2]] },
  { output: item('iron_collar', '철 펫 목걸이', Slot.Pet, 2, '2지역 장비. 보스 정수가 필요하다'), inputs: [['iron', 6], ['boss_essence', 2]] },
  // weapon types (core/weapons.js): 나무 · 구리 · 철 for each type; 희귀 and up come with later regions
  ...NEW_TYPES.flatMap((type) => WEAPON_TIERS.filter((t) => t.craftable).map((t) => ({
    output: item(weaponId(type, t.key), `${t.name} ${WEAPON_TYPES[type].name}`, Slot.Weapon, t.tier, WEAPON_TYPES[type].feel),
    inputs: WEAPON_COSTS[t.key],
  }))),
];

/** Item definition by id, or null. */
export function findItem(id) {
  return STARTER.find((s) => s.id === id) ?? RECIPES.find((r) => r.output.id === id)?.output ?? null;
}
/** Recipe by output id. */
export const recipeFor = (id) => RECIPES.find((r) => r.output.id === id) ?? null;

/** A fresh loadout (plain object for JSON saves). */
export function newLoadout() {
  return { mats: {}, owned: [], equipped: STARTER.map((s) => s.id), lastCraftTotals: zeroSubjects() };
}

/** How many of a material the student has. */
export const countOf = (lo, id) => lo.mats[id] ?? 0;
/** Adds (or removes, with a negative n) materials; never below 0. */
export function addMat(lo, id, n) { lo.mats[id] = Math.max(0, (lo.mats[id] ?? 0) + n); }
/** True when every input is in the bag. */
export const canCraft = (lo, r) => r.inputs.every(([id, n]) => countOf(lo, id) >= n);

/** "3시간 10분" style text. */
export function formatMinutes(m) {
  if (m < 60) return m + '분';
  return Math.floor(m / 60) + '시간' + (m % 60 > 0 ? ' ' + (m % 60) + '분' : '');
}

/** The engraving: study time since the last craft, e.g. "수학 3시간 10분 · 영어 40분으로 만듦". */
export function engrave(lo, totals) {
  const parts = [];
  for (let i = 0; i < SUBJECT_COUNT; i++) {
    const d = totals[i] - (lo.lastCraftTotals[i] ?? 0);
    if (d > 0) parts.push(subjectName(i) + ' ' + formatMinutes(d));
  }
  return parts.length === 0 ? '공부 기록 없이 만듦' : parts.join(' · ') + '으로 만듦';
}

/** Crafts a recipe: uses materials, engraves study time, equips it if not worse. Returns the gear or null. */
export function craft(lo, r, studyTotals, today) {
  if (!canCraft(lo, r)) return null;
  r.inputs.forEach(([id, n]) => addMat(lo, id, -n));
  const g = { id: r.output.id, enhance: 0, madeOn: today, engraving: engrave(lo, studyTotals) };
  lo.lastCraftTotals = studyTotals.slice();
  lo.owned.push(g);
  const cur = findItem(lo.equipped[r.output.slot]);
  if (!cur || r.output.tier >= cur.tier) lo.equipped[r.output.slot] = r.output.id;
  return g;
}

function enhanceOf(lo, id) {
  for (let i = lo.owned.length - 1; i >= 0; i--) if (lo.owned[i].id === id) return lo.owned[i].enhance;
  return 0;
}

/** Average of weapon, armor and pet (tier + enhance × step). The tool does not count. */
export function gearScore(lo, b = BALANCE) {
  let sum = 0;
  for (let s = 0; s < 3; s++) {
    const d = findItem(lo.equipped[s]);
    if (d) sum += d.tier + enhanceOf(lo, lo.equipped[s]) * b.enhanceStep;
  }
  return sum / 3;
}

/** The next region opens when the gear score reaches the region number and its boss is down. */
export const canUnlockNext = (region, score, bossDown) => score >= region - 0.0001 && bossDown;

/** Engraving of the newest owned copy of an item ('' if none). */
export function engravingOf(lo, id) {
  for (let i = lo.owned.length - 1; i >= 0; i--) if (lo.owned[i].id === id) return lo.owned[i].engraving;
  return '';
}

/** Equips an owned (or starter) item in its slot. Returns false if the student does not own it. */
export function equip(lo, id) {
  const it = findItem(id);
  if (!it) return false;
  if (!STARTER.some((s) => s.id === id) && !lo.owned.some((g) => g.id === id)) return false;
  lo.equipped[it.slot] = id;
  return true;
}
