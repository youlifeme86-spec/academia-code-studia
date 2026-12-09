// 스터디코드 연구소: attendance gift box, achievements and the study feedback 차이안 gives.
// Notices and update notes are plain data in game/content.js.

/** Daily gift cycle (day 1..7 of a streak, then it repeats). [kind, amount]; kind 'gauge' or a material id. */
export const ATTENDANCE_GIFTS = Object.freeze([
  ['gauge', 10], ['copper', 5], ['gel', 3], ['gauge', 15], ['clay', 5], ['iron', 3], ['boss_essence', 1],
]);

/** Fresh attendance state. */
export const newAttendance = () => ({ lastDay: '', streak: 0, total: 0 });

/** True when today's box is still closed. */
export const canOpenGift = (att, today) => att.lastDay !== today;

/**
 * Opens today's gift box. A missed day restarts the streak at day 1, except once a week:
 * missing exactly one day (lastDay = dayBefore) uses the 연속 보호막 and keeps the streak (2026-12-07,
 * so one busy day does not wipe out weeks of effort).
 * @param {{dayBefore?:string, week?:number}} [opt] the day before yesterday and this week's number
 * @returns {{day:number, kind:string, amount:number, shield:boolean}|null} null when already opened today
 */
export function openGift(att, today, yesterday, opt = {}) {
  if (!canOpenGift(att, today)) return null;
  let shield = false;
  if (att.lastDay === yesterday) att.streak++;
  else if (opt.dayBefore && att.lastDay === opt.dayBefore && att.streak > 0 && att.shieldWeek !== opt.week) { att.streak++; att.shieldWeek = opt.week; shield = true; }
  else att.streak = 1;
  att.lastDay = today; att.total++;
  const [kind, amount] = ATTENDANCE_GIFTS[(att.streak - 1) % ATTENDANCE_GIFTS.length];
  return { day: att.streak, kind, amount, shield };
}

/** True when this week's 연속 보호막 is still unused. */
export const shieldReady = (att, week) => att.shieldWeek !== week;

/**
 * Achievements read from the save. Each: {id, name, desc, done}.
 * @param {object} s {totalMinutes, crafted, expeditions, weeklyBossWeek, unlockedRegion, caveCleared, trophies, attendanceTotal}
 */
export function achievements(s) {
  const list = [
    ['first_study', '첫 공부', '타이머로 처음 공부를 끝까지 했어요', s.totalMinutes > 0, '새싹 공부러'],
    ['ten_hours', '10시간의 벽', '누적 공부 600분', s.totalMinutes >= 600, '10시간 돌파자'],
    ['crafter', '대장장이 견습생', '작업대에서 장비를 처음 만들었어요', s.crafted > 0, '견습 대장장이'],
    ['explorer', '숲길 탐험가', '탐험 10회', s.expeditions >= 10, '숲길 탐험가'],
    ['weekly', '알림 차단', '주간 보스를 처음 쓰러뜨렸어요', s.weeklyBossWeek >= 0, '알림 차단러'],
    ['region2', '성벽 너머로', '2지역을 열었어요', s.unlockedRegion >= 2, '성벽을 넘은 자'],
    ['region3', '녹슨 도시로', '3지역을 열었어요', s.unlockedRegion >= 3, '톱니를 넘은 자'],
    ['region4', '두 개의 달', '4지역을 열었어요', s.unlockedRegion >= 4, '어제를 넘은 자'],
    ['cave', '시험의 동굴', '레어·준레어 던전을 처음 깼어요', s.caveCleared > 0, '동굴 개척자'],
    ['rise', '성적 상승', '성적 상승 트로피를 받았어요', s.trophies > 0, '상승 기류'],
    ['attend7', '7일 출석', '연구소 선물 상자를 7번 열었어요', s.attendanceTotal >= 7, '개근 요원'],
  ];
  return list.map(([id, name, desc, done, title]) => ({ id, name, desc, done: !!done, title }));
}

/** Titles (칭호) the student can wear: one per finished achievement. */
export const titlesOf = (achs) => achs.filter((a) => a.done).map((a) => ({ id: a.id, name: a.title }));

/**
 * One line of study feedback from today's numbers (before the teacher's own comments arrive from the server).
 * @param {{goal:number, studied:number, bySubject:number[], resets:number}} t
 */
export function studyFeedback(t) {
  if (t.goal <= 0) return '오늘 목표부터 정하자. 작게 시작해도 괜찮아. 30분도 목표야.';
  if (t.studied === 0) return '아직 0분이야. 모닥불 앞에서 30분만 먼저 해 보자. 시작이 제일 어려워.';
  const total = t.bySubject.reduce((a, b) => a + b, 0);
  const top = t.bySubject.indexOf(Math.max(...t.bySubject));
  if (total > 0 && t.bySubject[top] / total > 0.8 && total >= 90) return '한 과목만 많이 했어. 내일은 다른 과목도 30분 섞어 보자.';
  if (t.resets >= 3) return '오늘 타이머를 여러 번 멈췄네. 폰을 다른 방에 두고 30분짜리로 해 보자.';
  if (t.studied >= t.goal) return '오늘 목표 달성! 이 리듬이면 시험 동굴도 금방 열릴 거야.';
  return `목표까지 ${t.goal - t.studied}분 남았어. 한 번만 더 앉으면 돼.`;
}
