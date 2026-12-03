// 시험의 동굴 (grade cave): after a 중간/기말 exam the master enters 국어·영어·수학 scores and certifies them.
// For CAVE.openDays days the cave offers two kinds of dungeon:
//   레어 던전   — one per subject scoring 80+ (80s 레어, 90s 에픽, 100 레전드). Reward: an item or pet egg whose text records the score.
//   준레어 던전 — one per subject that rose CAVE.riseNeed+ points since the previous exam. Reward: a 준레어 item + a 성적 상승 트로피.
// Each dungeon can be cleared once per exam. Outside the open window (or before certification) the cave is locked.
import { subjectName } from './subjects.js';

/** Tunable cave rules. */
export const CAVE = Object.freeze({
  subjects: [0, 1, 2],          // 국어, 영어, 수학
  openDays: 14,
  riseNeed: 10,
  tiers: [                      // highest first
    { key: 'legend', name: '레전드', min: 100, hp: 60 },
    { key: 'epic', name: '에픽', min: 90, hp: 48 },
    { key: 'rare', name: '레어', min: 80, hp: 36 },
  ],
  semiHp: 30,
  // reward shape per subject: 국어 → 날개, 영어 → 펫 알, 수학 → 무기
  rewardBySubject: {
    0: { type: 'wing', names: { rare: '문장의 날개', epic: '시인의 날개', legend: '황금 문장의 날개' } },
    1: { type: 'egg', names: { rare: '단어 펫 알', epic: '반짝이는 회화 펫 알', legend: '전설의 원어민 펫 알' } },
    2: { type: 'weapon', names: { rare: '공식의 검', epic: '미적분 블레이드', legend: '만점의 증명검' } },
  },
  semiNames: { 0: '성장의 깃펜 브로치', 1: '성장의 단어 배지', 2: '성장의 계산 배지' },
  typeNames: { wing: '날개', egg: '펫 알', weapon: '무기', badge: '장신구' },
});

/** Exam names the master can pick. */
export const EXAM_NAMES = ['1학기 중간', '1학기 기말', '2학기 중간', '2학기 기말'];

/** Rare tier for a score, or null below 80. */
export function tierFor(score) { return CAVE.tiers.find((t) => score >= t.min) ?? null; }

/**
 * A new exam record (scores = [국어, 영어, 수학]). Not open until certify() is called.
 * @param {string} id unique id, e.g. "2026-2-final"
 */
export function newExam(id, name, scores) {
  return { id, name, scores: scores.map((s) => Math.max(0, Math.min(100, Math.round(s)))), certifiedDay: -1 };
}
/** The master certifies the scores on a day number (days since epoch). */
export function certify(exam, day) { exam.certifiedDay = day; }

/** True while a certified exam's cave window is open. */
export function isOpen(exam, day) {
  return !!exam && exam.certifiedDay >= 0 && day >= exam.certifiedDay && day < exam.certifiedDay + CAVE.openDays;
}
/** Days left in the window (0 when closed). */
export function daysLeft(exam, day) { return isOpen(exam, day) ? exam.certifiedDay + CAVE.openDays - day : 0; }

/** The newest certified exam and the certified one before it (prev may be null). */
export function latestPair(exams) {
  const done = exams.filter((e) => e.certifiedDay >= 0);
  return { exam: done.at(-1) ?? null, prev: done.at(-2) ?? null };
}

/** 레어 던전 list for an exam. */
export function rareDungeons(exam) {
  const out = [];
  for (const s of CAVE.subjects) {
    const score = exam.scores[s], tier = tierFor(score);
    if (!tier) continue;
    const r = CAVE.rewardBySubject[s];
    out.push({
      key: `${exam.id}:rare:${s}`, kind: 'rare', subject: s, score, tier: tier.key, tierName: tier.name, hp: tier.hp,
      reward: {
        id: `cave_${exam.id}_${s}`, type: r.type, name: r.names[tier.key], grade: tier.name,
        desc: `${exam.name} ${subjectName(s)} ${score}점 달성 기념 · ${tier.name} 등급 ${CAVE.typeNames[r.type]}`,
      },
    });
  }
  return out;
}

/** 준레어 던전 list: subjects that rose riseNeed+ points since prev. */
export function semiDungeons(exam, prev) {
  if (!prev) return [];
  const out = [];
  for (const s of CAVE.subjects) {
    const before = prev.scores[s], now = exam.scores[s], diff = now - before;
    if (diff < CAVE.riseNeed) continue;
    out.push({
      key: `${exam.id}:semi:${s}`, kind: 'semi', subject: s, score: now, before, diff, tier: 'semi', tierName: '준레어', hp: CAVE.semiHp,
      reward: {
        id: `cave_${exam.id}_semi_${s}`, type: 'badge', name: CAVE.semiNames[s], grade: '준레어',
        desc: `${exam.name} ${subjectName(s)} ${before}점 → ${now}점 (+${diff}) 상승 기념 · 준레어 장신구`,
      },
      trophy: `${exam.name} ${subjectName(s)} +${diff}점 상승`,
    });
  }
  return out;
}

/**
 * What the cave shows today.
 * @returns {{state:'none'|'waiting'|'closed'|'open', exam, daysLeft:number, rare:Array, semi:Array}}
 *   none = no exam entered, waiting = scores entered but not certified, closed = window over, open = enterable
 */
export function caveView(exams, day) {
  const pending = exams.at(-1);
  const { exam, prev } = latestPair(exams);
  if (!pending) return { state: 'none', exam: null, daysLeft: 0, rare: [], semi: [] };
  if (pending.certifiedDay < 0) return { state: 'waiting', exam: pending, daysLeft: 0, rare: [], semi: [] };
  if (!isOpen(exam, day)) return { state: 'closed', exam, daysLeft: 0, rare: [], semi: [] };
  return { state: 'open', exam, daysLeft: daysLeft(exam, day), rare: rareDungeons(exam), semi: semiDungeons(exam, prev) };
}

/** The boss of a cave dungeon (fed to the boss arena). */
export function caveBoss(d) {
  const kind = d.kind === 'semi' ? 2 : 1;
  return {
    id: 'cave_' + d.key, name: `${subjectName(d.subject)} 시험관 (${d.tierName})`, subtitle: d.kind === 'semi' ? '준레어 던전' : '레어 던전',
    kind, hp: d.hp, weekly: false, region: 0, cave: d, rewards: [['boss_essence', 1]],
    flavor: d.reward.desc,
  };
}

/** Tier key of a reward grade name. */
export const TIER_OF_GRADE = Object.freeze({ 레어: 'rare', 에픽: 'epic', 레전드: 'legend', 준레어: 'semi' });

/**
 * What an equipped cave treasure adds (kept small: it records effort, it does not replace gear).
 * wing → move speed, weapon → attack, egg → explore seconds, badge → hearts.
 * @returns {{speed:number, attack:number, seconds:number, hearts:number}}
 */
export function treasureBonus(type, tier) {
  const step = { semi: 0, rare: 0, epic: 1, legend: 2 }[tier] ?? 0;
  const b = { speed: 0, attack: 0, seconds: 0, hearts: 0 };
  if (type === 'wing') b.speed = [0.05, 0.08, 0.12][step];
  else if (type === 'weapon') b.attack = step === 2 ? 2 : 1;
  else if (type === 'egg') b.seconds = [15, 20, 30][step];
  else if (type === 'badge') b.hearts = 1;
  return b;
}

/** Sum of the bonuses of equipped treasures. */
export function sumBonus(list) {
  return list.reduce((a, t) => { const b = treasureBonus(t.type, TIER_OF_GRADE[t.grade]); return { speed: a.speed + b.speed, attack: a.attack + b.attack, seconds: a.seconds + b.seconds, hearts: a.hearts + b.hearts }; },
    { speed: 0, attack: 0, seconds: 0, hearts: 0 });
}
