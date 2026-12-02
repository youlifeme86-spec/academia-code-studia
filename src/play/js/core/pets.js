// Pet care in the nest (user request 2026-12-02 23:52 KST): feed, bond, exercise, growth stages and abilities.
// Pure rules on a plain save object so the nest screen and the tests agree.

/** Tunable pet numbers. */
export const PET = Object.freeze({
  maxLevel: 15,
  xpBase: 30, xpPerLevel: 10,           // xp to go from level L to L+1 = xpBase + xpPerLevel * L
  feed: { food: 'gel', full: 40, xp: 10, perDay: 3 },          // 먹이 주기: 젤 1개
  bond: { bond: 12, xp: 5, perDay: 2 },                       // 교감하기: free
  exercise: { gauge: 5, xp: 18, full: -15, minFull: 20, perDay: 2 },   // 운동시키기: 게이지 5
  decayFull: 30, decayBond: 5,          // per day without care
  hungryBelow: 25,
});

/** Growth stages by level. */
export const STAGES = Object.freeze([
  { min: 1, name: '아기', scale: 0.8 },
  { min: 5, name: '어린이', scale: 0.95 },
  { min: 10, name: '어른', scale: 1.1 },
]);

/**
 * Abilities by pet kind, unlocked at a level. Each adds to the run like a worn treasure
 * (seconds = explore time, hearts, attack, loot = extra material per chest/rock).
 */
export const PET_ABILITIES = Object.freeze({
  starter: [
    { level: 1, name: '새싹 응원', desc: '탐험 시간 +10초', seconds: 10 },
    { level: 5, name: '풀잎 방패', desc: '하트 +1', hearts: 1 },
    { level: 10, name: '새싹 폭풍', desc: '공격 +1', attack: 1 },
  ],
  rare: [
    { level: 1, name: '단어 탐지', desc: '탐험 시간 +20초', seconds: 20 },
    { level: 5, name: '단어 방패', desc: '하트 +1', hearts: 1 },
    { level: 10, name: '단어 폭풍', desc: '공격 +1', attack: 1 },
  ],
  epic: [
    { level: 1, name: '대화 버블', desc: '탐험 시간 +30초', seconds: 30 },
    { level: 5, name: '맞장구', desc: '상자·바위 재료 +1', loot: 1 },
    { level: 10, name: '유창한 일격', desc: '공격 +1, 하트 +1', attack: 1, hearts: 1 },
  ],
  legend: [
    { level: 1, name: '원어민의 감', desc: '탐험 시간 +45초', seconds: 45 },
    { level: 5, name: '완벽한 발음', desc: '하트 +1, 재료 +1', hearts: 1, loot: 1 },
    { level: 10, name: '전설의 문장', desc: '공격 +2', attack: 2 },
  ],
});

/** A newly hatched pet. */
export function newPet(day) { return { level: 1, xp: 0, full: 70, bond: 20, day, fed: 0, played: 0, walked: 0 }; }

/** XP needed to go from `level` to the next. */
export const xpToNext = (level) => PET.xpBase + PET.xpPerLevel * level;
/** Growth stage of a level. */
export const stageOf = (level) => [...STAGES].reverse().find((s) => level >= s.min);

/** Starts a new day for the pet: daily counters reset, fullness and bond drop per missed day. */
export function rollPetDay(p, day) {
  if (p.day === day) return p;
  const gap = Math.max(1, day - (p.day ?? day));
  p.full = Math.max(0, p.full - PET.decayFull * gap);
  p.bond = Math.max(0, p.bond - (p.played > 0 && gap === 1 ? 0 : PET.decayBond * gap));
  p.day = day; p.fed = 0; p.played = 0; p.walked = 0;
  return p;
}

function addXp(p, xp) {
  let up = 0;
  p.xp += xp;
  while (p.level < PET.maxLevel && p.xp >= xpToNext(p.level)) { p.xp -= xpToNext(p.level); p.level++; up++; }
  if (p.level >= PET.maxLevel) p.xp = 0;
  return up;
}

/**
 * One care action. kind 'feed' | 'bond' | 'exercise'.
 * @param {object} p pet state (changed in place)
 * @param {{food:number, gauge:number}} have materials / gauge the student has
 * @returns {{ok:boolean, why?:string, cost?:{food?:number, gauge?:number}, levelUps?:number}}
 */
export function care(p, kind, have) {
  if (kind === 'feed') {
    const r = PET.feed;
    if (p.fed >= r.perDay) return { ok: false, why: '오늘은 배불러요. 내일 또 줘요.' };
    if (p.full >= 100) return { ok: false, why: '지금은 배가 꽉 찼어요.' };
    if ((have.food ?? 0) < 1) return { ok: false, why: '먹이(젤)가 없어요. 숲길의 슬라임이 떨어뜨려요.' };
    p.fed++; p.full = Math.min(100, p.full + r.full);
    return { ok: true, cost: { food: 1 }, levelUps: addXp(p, r.xp) };
  }
  if (kind === 'bond') {
    const r = PET.bond;
    if (p.played >= r.perDay) return { ok: false, why: '오늘은 충분히 놀았어요. 내일 또 놀아요.' };
    p.played++; p.bond = Math.min(100, p.bond + r.bond);
    return { ok: true, cost: {}, levelUps: addXp(p, r.xp) };
  }
  if (kind === 'exercise') {
    const r = PET.exercise;
    if (p.walked >= r.perDay) return { ok: false, why: '오늘 운동은 끝! 푹 쉬어야 커요.' };
    if (p.full < r.minFull) return { ok: false, why: '배가 고파서 운동할 힘이 없어요. 먼저 먹이를 줘요.' };
    if ((have.gauge ?? 0) < r.gauge) return { ok: false, why: `포커스 게이지가 ${r.gauge} 필요해요.` };
    p.walked++; p.full = Math.max(0, p.full + r.full);
    return { ok: true, cost: { gauge: r.gauge }, levelUps: addXp(p, r.xp) };
  }
  return { ok: false, why: '?' };
}

/** Mood shown as an emote: 'heart' (happy), 'sweat' (hungry), 'swirl' (lonely), 'sparkle' (fine). */
export function moodOf(p) {
  if (p.full < PET.hungryBelow) return { emote: 'sweat', text: '배고파요' };
  if (p.bond < 20) return { emote: 'swirl', text: '심심해요' };
  if (p.full >= 70 && p.bond >= 60) return { emote: 'heart', text: '아주 행복해요' };
  return { emote: 'sparkle', text: '기분 좋아요' };
}

/**
 * Bonus the pet gives on runs: unlocked abilities; a hungry pet gives only its first ability.
 * @returns {{seconds:number, hearts:number, attack:number, loot:number}}
 */
export function petBonus(kind, p) {
  const list = (PET_ABILITIES[kind] ?? PET_ABILITIES.rare).filter((a) => p.level >= a.level);
  const use = p.full < PET.hungryBelow ? list.slice(0, 1) : list;
  return use.reduce((b, a) => ({ seconds: b.seconds + (a.seconds ?? 0), hearts: b.hearts + (a.hearts ?? 0), attack: b.attack + (a.attack ?? 0), loot: b.loot + (a.loot ?? 0) }),
    { seconds: 0, hearts: 0, attack: 0, loot: 0 });
}
