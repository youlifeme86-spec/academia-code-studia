import { CLOTHES, closetOf } from './outfits.js';

// Character looks: which body the student plays, its hair colour and the partner that follows.
// Bodies are sprite-gen sheets (assets/sprites/gen/<dir>). Hair colours are recoloured copies of a
// body's sheet in <dir>/hair/<id>.png, made on the art PC; only bodies with hair:true have them.

/** Playable bodies, in the order shown on the select screen. */
export const BODIES = [
  { id: 'hero_m', name: '신입 (남)', sheet: 'hero_base', hair: true, desc: '아카데미아에 막 들어온 신입생.' },
  { id: 'hero_f', name: '신입 (여)', sheet: 'hero_f', hair: true, desc: '아카데미아에 막 들어온 신입생.' },
  { id: 'wuxia', name: '서단휘', sheet: 'hero_wuxia', hair: false, desc: '머리를 높이 묶은 검객. 말수는 적지만 끝까지 해낸다.' },
  { id: 'han_seoyun', name: '한서윤', sheet: 'han_seoyun', hair: false, desc: '분석 담당. 헤드셋으로 노이즈를 읽는다.' },
  { id: 'kang_doyun', name: '강도윤', sheet: 'kang_doyun', hair: false, desc: '방패로 동료를 지키는 가디언.' },
  { id: 'loki', name: '로키 R-07', sheet: 'loki_r07', hair: false, desc: '연구소가 만든 작전 로봇.' },
  { id: 'yoon_harin', name: '윤하린', sheet: 'yoon_harin', hair: false, desc: '밝고 빠른 지원 담당.' },
  { id: 'baek_soyul', name: '백소율', sheet: 'baek_soyul', hair: false, desc: '차분한 기록 담당.' },
  { id: 'ma_dohyun', name: '마도현', sheet: 'ma_dohyun', hair: false, desc: '안경 너머로 계산하는 전략 담당.' },
  { id: 'pico', name: '피코 B-12', sheet: 'pico_b12', hair: false, desc: '작고 단단한 보조 로봇.' },
];

/**
 * Today's two AI party agents (ids): agents other than the student's own body, rotating by day.
 * Shared by the world (who walks with you) and the story (whose 인연 grows).
 */
export function todayParty(mine, day) {
  const pool = BODIES.filter((b) => b.id !== mine && !b.id.startsWith('hero_')), out = [];
  for (let i = 0; i < 2 && pool.length; i++) { const b = pool[(day + i * 3) % pool.length]; if (!out.includes(b)) out.push(b); }
  return out;
}

/** Hair colours: id = file name in <dir>/hair/, hex = swatch colour on the select screen. */
export const HAIR_COLORS = [
  { id: 'red', name: '빨강', hex: '#e0413a' }, { id: 'orange', name: '주황', hex: '#f08a2c' }, { id: 'yellow', name: '노랑', hex: '#f3cf3a' },
  { id: 'green', name: '초록', hex: '#3fae4f' }, { id: 'blue', name: '파랑', hex: '#3a7ee0' }, { id: 'indigo', name: '남색', hex: '#34418f' },
  { id: 'violet', name: '보라', hex: '#8a4cc9' }, { id: 'lavender', name: '연보라', hex: '#c7b0f0' }, { id: 'light_pink', name: '연핑크', hex: '#f7bfd3' },
  { id: 'hot_pink', name: '찐핑크', hex: '#ea3f95' }, { id: 'light_yellow', name: '연노랑', hex: '#fbefa3' }, { id: 'light_green', name: '연초록', hex: '#b8e8a6' },
  { id: 'pearl_white', name: '펄 화이트', hex: '#f3f1ec' }, { id: 'dark_gray', name: '찐회색', hex: '#4b4d55' }, { id: 'black', name: '검정', hex: '#1c1c22' },
];

/** Partners that follow the student (same help, different look and voice). */
export const PARTNERS = [
  { id: 'drone', name: '드론', sheet: 'drone', desc: '“집중 게이지 확인. 출발 가능합니다.”' },
  { id: 'fairy', name: '요정', sheet: 'fairy_partner', desc: '“오늘 공부 진짜 잘했어! 숲에 가 볼까?”' },
];

/** The look a new save starts with (picked:false shows the select screen once). */
export function newLook() { return { body: 'hero_m', hair: '', partner: 'drone', picked: false, top: '', bottom: '', shoe: '' }; }

/** The body entry for a look (falls back to the first body). */
export function bodyOf(look) { return BODIES.find((b) => b.id === look?.body) ?? BODIES[0]; }

/** The partner entry for a look (falls back to the drone). */
export function partnerOf(look) { return PARTNERS.find((p) => p.id === look?.partner) ?? PARTNERS[0]; }

/** True when this body has recoloured hair sheets and the colour id is known. */
export function canDye(body, hair) { return !!body.hair && HAIR_COLORS.some((h) => h.id === hair); }

/**
 * Which sheet to draw for a look: {key, base, file}. key names the loaded sheet;
 * file is the hair PNG (relative to the base sheet's folder) or '' for the original colours.
 */
export function heroSheetOf(look) {
  const b = bodyOf(look), top = topOf(look);
  if (top && top.sheet !== b.sheet) return { key: top.sheet, base: top.sheet, file: '' };   // outfit sheets have no hair recolours
  return canDye(b, look.hair) ? { key: `${b.sheet}@${look.hair}`, base: b.sheet, file: `hair/${look.hair}.png` } : { key: b.sheet, base: b.sheet, file: '' };
}

/** The worn top for a 신입 body (null for fixed-outfit bodies or the default blazer). */
export function topOf(look) {
  const set = closetOf(bodyOf(look).id);
  return set ? CLOTHES.top.find((c) => c.id === look?.top && c.set === set) ?? null : null;
}

/** True when the hair colour shows: a dyeable body still in its default top. */
export function hairShows(look) { const t = topOf(look); return !t || t.sheet === bodyOf(look).sheet; }

/** Cleans a saved look: unknown ids go back to defaults; a hair colour on a body without hair sheets is dropped. */
export function fixLook(look) {
  const f = newLook(), l = { ...f, ...(look ?? {}) };
  if (!BODIES.some((b) => b.id === l.body)) l.body = f.body;
  if (!PARTNERS.some((p) => p.id === l.partner)) l.partner = f.partner;
  if (!canDye(bodyOf(l), l.hair)) l.hair = '';
  const set = closetOf(l.body);
  for (const slot of ['top', 'bottom', 'shoe']) if (!CLOTHES[slot].some((c) => c.id === l[slot] && c.set === set)) l[slot] = '';
  l.picked = !!l.picked;
  return l;
}
