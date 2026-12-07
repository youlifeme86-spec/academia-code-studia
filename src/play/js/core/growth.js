// "나의 성장" (2026-12-07): the student is compared with their own past, never with others.
// Keeps the last 14 days and last week's minutes so the 기록 tab can say "지난주보다 +40분".

/** Days kept in the history. */
export const KEEP_DAYS = 14;

/** A fresh growth state (saved as D.growth). days = {'YYYY-MM-DD': {m: minutes, g: goal met}}. */
export const newGrowth = () => ({ days: {}, lastWeekMin: 0, bestWeekMin: 0, weeks: 0 });

/** Stores one finished day (called at the day roll) and drops the oldest past KEEP_DAYS. */
export function recordDay(g, day, minutes, goalMet) {
  if (!day) return;
  g.days[day] = { m: Math.max(0, Math.round(minutes)), g: !!goalMet };
  const keys = Object.keys(g.days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete g.days[k];
}

/** Closes a week (called at the week roll). Returns true when it was a new personal best. */
export function rollWeek(g, weekMin) {
  g.lastWeekMin = weekMin; g.weeks++;
  if (weekMin > g.bestWeekMin) { g.bestWeekMin = weekMin; return weekMin > 0; }
  return false;
}

/**
 * What the 나의 성장 card shows.
 * @param {object} g growth state
 * @param {{weekMin:number, todayMin:number, todayGoal:boolean, recentDays:string[]}} now recentDays = the 6 days before today
 * @returns {{weekMin, lastWeekMin, diff, bestWeekMin, goalDays, studyDays, bars:number[], line:string}}
 */
export function growthView(g, now) {
  const past = now.recentDays.map((d) => g.days[d] ?? { m: 0, g: false });
  const bars = [...past.map((d) => d.m), now.todayMin];
  const goalDays = past.filter((d) => d.g).length + (now.todayGoal ? 1 : 0);
  const studyDays = bars.filter((m) => m > 0).length;
  const diff = now.weekMin - g.lastWeekMin;
  let line;
  if (g.weeks === 0) line = '이번 주가 첫 기록이야. 다음 주부터 지난주의 나와 비교해 줄게.';
  else if (diff > 0) line = `지난주의 나보다 ${diff}분 더 했어. 어제의 나를 이기는 중!`;
  else if (now.weekMin > 0) line = `지난주까지 ${-diff}분 남았어. 하루 ${Math.ceil(-diff / 3)}분씩이면 3일 안에 따라잡아.`;
  else line = '이번 주 첫 공부를 시작해 보자. 10분이어도 기록이 돼.';
  return { weekMin: now.weekMin, lastWeekMin: g.lastWeekMin, diff, bestWeekMin: Math.max(g.bestWeekMin, now.weekMin), goalDays, studyDays, bars, line };
}
