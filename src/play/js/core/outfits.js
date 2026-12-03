// Clothes for the two 신입 bodies (user decision 2026-12-03 10:16 KST): a top swaps the whole drawn sheet,
// bottoms and shoes are icon + stat items only (too small to recolour on a 32 px hero).
// New clothes unlock in the closet as total study minutes grow.

/** Which gender set a body uses ('' = fixed outfit, no closet). */
export const closetOf = (bodyId) => (bodyId === 'hero_m' ? 'm' : bodyId === 'hero_f' ? 'f' : '');

/** Clothes per set. unlock = total study minutes. Tops name a sheet; bottoms add block %, shoes add speed. */
export const CLOTHES = Object.freeze({
  top: [
    { id: 'm_top_blazer', set: 'm', name: '교복 블레이저', sheet: 'hero_base', unlock: 0 },
    { id: 'm_top_hoodie', set: 'm', name: '편한 후드티', sheet: 'hero_m_hoodie', unlock: 60 },
    { id: 'm_top_gym', set: 'm', name: '파란 체육복', sheet: 'hero_m_gym', unlock: 180 },
    { id: 'm_top_knit', set: 'm', name: '크림 니트 조끼', sheet: 'hero_m_knit', unlock: 360 },
    { id: 'm_top_tech', set: 'm', name: '검은 테크 점퍼', sheet: 'hero_m_tech', unlock: 600 },
    { id: 'm_top_robe', set: 'm', name: '무협 도포', sheet: 'hero_m_robe', unlock: 900 },
    { id: 'f_top_blazer', set: 'f', name: '교복 블레이저', sheet: 'hero_f', unlock: 0 },
    { id: 'f_top_hoodie', set: 'f', name: '연보라 후드티', sheet: 'hero_f_hoodie', unlock: 60 },
    { id: 'f_top_gym', set: 'f', name: '빨간 체육복', sheet: 'hero_f_gym', unlock: 180 },
    { id: 'f_top_cardigan', set: 'f', name: '베이지 가디건', sheet: 'hero_f_cardigan', unlock: 360 },
    { id: 'f_top_sailor', set: 'f', name: '세일러복', sheet: 'hero_f_sailor', unlock: 600 },
    { id: 'f_top_tech', set: 'f', name: '테크 재킷', sheet: 'hero_f_tech', unlock: 900 },
  ],
  bottom: [
    { id: 'm_bot_school', set: 'm', name: '교복 바지', block: 2, unlock: 0 },
    { id: 'm_bot_shorts', set: 'm', name: '반바지', block: 2, unlock: 60 },
    { id: 'm_bot_jeans', set: 'm', name: '청바지', block: 3, unlock: 180 },
    { id: 'm_bot_gym', set: 'm', name: '체육복 바지', block: 3, unlock: 360 },
    { id: 'm_bot_cargo', set: 'm', name: '카고 바지', block: 4, unlock: 600 },
    { id: 'm_bot_robe', set: 'm', name: '무협 바지', block: 5, unlock: 900 },
    { id: 'f_bot_pleated', set: 'f', name: '교복 치마', block: 2, unlock: 0 },
    { id: 'f_bot_shorts', set: 'f', name: '반바지', block: 2, unlock: 60 },
    { id: 'f_bot_long', set: 'f', name: '롱스커트', block: 3, unlock: 180 },
    { id: 'f_bot_gym', set: 'f', name: '체육복 바지', block: 3, unlock: 360 },
    { id: 'f_bot_check', set: 'f', name: '체크 치마', block: 4, unlock: 600 },
    { id: 'f_bot_leggings', set: 'f', name: '레깅스', block: 5, unlock: 900 },
  ],
  shoe: [
    { id: 'm_shoe_loafers', set: 'm', name: '교복 로퍼', speed: 0.02, unlock: 0 },
    { id: 'm_shoe_sneakers', set: 'm', name: '운동화', speed: 0.03, unlock: 60 },
    { id: 'm_shoe_sandals', set: 'm', name: '샌들', speed: 0.03, unlock: 180 },
    { id: 'm_shoe_cloth', set: 'm', name: '헝겊신', speed: 0.04, unlock: 360 },
    { id: 'm_shoe_hightops', set: 'm', name: '하이탑', speed: 0.05, unlock: 600 },
    { id: 'm_shoe_boots', set: 'm', name: '부츠', speed: 0.06, unlock: 900 },
    { id: 'f_shoe_maryjane', set: 'f', name: '메리제인', speed: 0.02, unlock: 0 },
    { id: 'f_shoe_sneakers', set: 'f', name: '운동화', speed: 0.03, unlock: 60 },
    { id: 'f_shoe_flats', set: 'f', name: '플랫슈즈', speed: 0.03, unlock: 180 },
    { id: 'f_shoe_sandals', set: 'f', name: '샌들', speed: 0.04, unlock: 360 },
    { id: 'f_shoe_hightops', set: 'f', name: '하이탑', speed: 0.05, unlock: 600 },
    { id: 'f_shoe_boots', set: 'f', name: '부츠', speed: 0.06, unlock: 900 },
  ],
});
/** Slot names on screen. */
export const CLOTH_SLOTS = Object.freeze({ top: '상의', bottom: '하의', shoe: '신발' });

/** The clothes of a set for one slot. */
export const clothesFor = (set, slot) => CLOTHES[slot].filter((c) => c.set === set);
/** True when the item is unlocked at this many total study minutes. */
export const isUnlocked = (item, totalMin) => totalMin >= item.unlock;
/** Default (first) item of a slot for a set. */
const firstOf = (set, slot) => clothesFor(set, slot)[0]?.id ?? '';

/**
 * What the look wears: for each slot the chosen item when it fits the body and is unlocked, else the default.
 * @returns {{top:object|null, bottom:object|null, shoe:object|null}}
 */
export function worn(look, totalMin) {
  const set = closetOf(look?.body);
  if (!set) return { top: null, bottom: null, shoe: null };
  const pick = (slot) => {
    const c = CLOTHES[slot].find((x) => x.id === look?.[slot] && x.set === set && isUnlocked(x, totalMin));
    return c ?? CLOTHES[slot].find((x) => x.id === firstOf(set, slot));
  };
  return { top: pick('top'), bottom: pick('bottom'), shoe: pick('shoe') };
}

/** Stat bonus from bottoms (block %) and shoes (speed fraction). */
export function clothesBonus(look, totalMin) {
  const w = worn(look, totalMin);
  return { block: w.bottom?.block ?? 0, speed: w.shoe?.speed ?? 0 };
}

/** The next locked item of any slot for a set, to show "다음 옷까지 N분". */
export function nextUnlock(set, totalMin) {
  const locked = ['top', 'bottom', 'shoe'].flatMap((s) => clothesFor(set, s)).filter((c) => !isUnlocked(c, totalMin)).sort((a, b) => a.unlock - b.unlock);
  return locked[0] ?? null;
}
