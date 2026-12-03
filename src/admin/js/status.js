// Student status for the teacher screen (admin plan v2, section 학생 상태): 위험 · 주의 · 좋음.
// Pure functions: everything they need (records, now, thresholds) is passed in.

/** Thresholds. The server keeps the live values in the sheet's settings; these are the defaults. */
export const STATUS_RULES = {
  dangerHours: 48,        // no finished timer for this many hours
  weekMinRatio: 0.3,      // from Thursday, week minutes under this share of the goal for the week's finished days
  weekCheckFromDay: 4,    // 0 = Sunday ... 4 = Thursday
  eveningHour: 21,        // at or after this hour today ...
  eveningRatio: 0.5,      // ... under this share of today's goal
  unsurePerDay: 2,        // '모르겠음' answers in one day
  resetsPerDay: 3,        // timers stopped halfway in one day
  oneSubjectShare: 0.8,   // one subject above this share of the week ...
  oneSubjectMinMinutes: 60, // ... once the week has at least this many minutes
};

/** 'YYYY-MM-DD' of a Date in local time. */
export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The Monday-to-today day keys of the week that holds `now`. */
export function weekKeys(now) {
  const back = (now.getDay() + 6) % 7, out = [];
  for (let i = back; i >= 0; i--) out.push(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  return out;
}

/** Sum of a day's minutes (0 when the day has no record). */
const minOf = (rec) => (rec ? rec.min || 0 : 0);

/**
 * Status of one student.
 * @param {{goal:number, lastFinish:string|null, daily:Object<string,{min:number, bySubject?:number[], unsure?:number, resets?:number}>}} s
 * @param {Date} now
 * @returns {{level:'danger'|'caution'|'good', reasons:string[], weekMin:number, todayMin:number}}
 */
export function studentStatus(s, now, rules = STATUS_RULES) {
  const danger = [], caution = [];
  const today = s.daily?.[dayKey(now)];
  const week = weekKeys(now).map((k) => s.daily?.[k]);
  const weekMin = week.reduce((a, r) => a + minOf(r), 0), todayMin = minOf(today);
  const goal = s.goal || 0;

  // a new account is measured from the day it was made, not flagged at once
  const since = s.lastFinish ? new Date(s.lastFinish) : s.created ? new Date(s.created + 'T00:00:00') : null;
  const hours = since ? (now - since) / 3600000 : Infinity;
  if (hours >= rules.dangerHours) danger.push(s.lastFinish ? `${daysAway(s, now)}일째 공부 기록 없음` : '시작하고 아직 공부 기록 없음');
  // the week goal counts the finished days of this week since the account was made (today is still running)
  const goalDays = weekKeys(now).slice(0, -1).filter((k) => !s.created || k >= s.created).length;
  if (goal > 0 && goalDays >= 2 && now.getDay() >= rules.weekCheckFromDay && weekMin < goal * goalDays * rules.weekMinRatio)
    danger.push(`이번 주 목표의 ${Math.round(100 * weekMin / (goal * goalDays))}%`);

  if (goal > 0 && now.getHours() >= rules.eveningHour && todayMin < goal * rules.eveningRatio) caution.push(`오늘 ${todayMin}/${goal}분`);
  if ((today?.unsure || 0) >= rules.unsurePerDay) caution.push(`모르겠음 ${today.unsure}번`);
  if ((today?.resets || 0) >= rules.resetsPerDay) caution.push(`중간에 그만둠 ${today.resets}번`);
  if (weekMin >= rules.oneSubjectMinMinutes) {
    const by = [];
    for (const r of week) (r?.bySubject ?? []).forEach((m, i) => { by[i] = (by[i] || 0) + m; });
    const top = Math.max(0, ...by.map((m) => m || 0));
    if (top / weekMin > rules.oneSubjectShare) caution.push(`한 과목 ${Math.round(100 * top / weekMin)}%`);
  }
  const level = danger.length ? 'danger' : caution.length ? 'caution' : 'good';
  return { level, reasons: [...danger, ...caution], weekMin, todayMin };
}

/** Whole days since the last finished timer (0 when it was today or never measured yet). */
export function daysAway(s, now) {
  if (!s.lastFinish) return 99;
  const a = new Date(s.lastFinish), d0 = new Date(a.getFullYear(), a.getMonth(), a.getDate()), d1 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((d1 - d0) / 86400000);
}

/** Days in a row up to today (or yesterday) with a finished timer. */
export function streak(s, now) {
  let n = 0, d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!minOf(s.daily?.[dayKey(d)])) d.setDate(d.getDate() - 1);
  while (minOf(s.daily?.[dayKey(d)]) > 0) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

const RANK = { danger: 0, caution: 1, good: 2 };
/**
 * Patrol order: 위험 first (longest away first), then 주의, then students still waiting for today's stamp, then done.
 * @param {{id:string}[]} students
 * @param {(s:object)=>{level:string}} statusOf
 * @param {(s:object)=>boolean} stamped  true when today's stamp or message was already sent
 */
export function patrolOrder(students, statusOf, stamped, now) {
  return [...students].sort((a, b) => {
    const sa = statusOf(a), sb = statusOf(b);
    const da = stamped(a) ? 1 : 0, db = stamped(b) ? 1 : 0;
    return da - db || RANK[sa.level] - RANK[sb.level] || daysAway(b, now) - daysAway(a, now) || String(a.cname).localeCompare(String(b.cname));
  });
}
