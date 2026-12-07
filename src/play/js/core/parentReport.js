// 보호자 리포트 (?p=code): turns the server's report data into plain numbers for parents.
// No game words, no name. Pure: the page in game/report.js draws what this returns.
import { SUBJECT_COUNT, subjectName } from './subjects.js';

/** Days shown in the daily chart. */
export const REPORT_DAYS = 28;

const utc = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const shift = (key, n) => {
  const t = new Date(utc(key) + n * 864e5);
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};
/** Monday (YYYY-MM-DD) of the week that holds key. */
export const mondayOf = (key) => shift(key, -((new Date(utc(key)).getUTCDay() + 6) % 7));

/**
 * @param {object} r server report {goal, daily{date:{min,bySubject,unsure,resets}}, scores, notes, quests, lastFinish}
 * @param {string} today 'YYYY-MM-DD' (Seoul)
 */
export function reportView(r, today) {
  const daily = r.daily ?? {}, goal = r.goal ?? 0;
  const day = (k) => daily[k] ?? { min: 0, bySubject: Array(SUBJECT_COUNT).fill(0), unsure: 0, resets: 0 };
  const mon = mondayOf(today), lastMon = shift(mon, -7);
  let thisWeek = 0, lastWeek = 0, thisDays = 0, lastSameDays = 0;
  const upto = Math.round((utc(today) - utc(mon)) / 864e5);   // 0 = Monday
  for (let i = 0; i < 7; i++) {
    const a = day(shift(mon, i)).min, b = day(shift(lastMon, i)).min;
    thisWeek += a; lastWeek += b; if (a > 0) thisDays++;
    if (i <= upto) lastSameDays += b;   // last week up to the same weekday, so Monday morning is not "behind"
  }
  const chart = [];
  for (let i = REPORT_DAYS - 1; i >= 0; i--) { const k = shift(today, -i); chart.push({ date: k, min: day(k).min, goal: goal > 0 && day(k).min >= goal }); }
  const studyDays = chart.filter((c) => c.min > 0).length, goalDays = chart.filter((c) => c.goal).length;
  let streak = 0; for (let k = day(today).min > 0 ? today : shift(today, -1); day(k).min > 0; k = shift(k, -1)) streak++;
  const subj = Array(SUBJECT_COUNT).fill(0); let done = 0, resets = 0, unsure = 0;
  for (const c of chart) { const d = day(c.date); d.bySubject.forEach((m, i) => { subj[i] += m; }); if (d.min > 0) done++; resets += d.resets; unsure += d.unsure; }
  const total = subj.reduce((a, b) => a + b, 0);
  const mix = subj.map((m, i) => ({ subject: subjectName(i), min: m, pct: total ? Math.round((m / total) * 100) : 0 })).filter((s) => s.min > 0).sort((a, b) => b.min - a.min);
  const q = r.quests ?? { asked: 0, ok: 0, waiting: 0 };
  return {
    goal, thisWeek, lastWeek, lastSameDays, diff: thisWeek - lastSameDays, thisDays, studyDays, goalDays, streak, total, chart, mix,
    resets, unsure, quests: q, questRate: q.asked - q.waiting > 0 ? Math.round((q.ok / (q.asked - q.waiting)) * 100) : null,
    scores: r.scores ?? [], notes: r.notes ?? [], school: r.school, grade: r.grade,
    lastStudy: [...chart].reverse().find((c) => c.min > 0)?.date ?? '',
  };
}

/** One friendly sentence for the top of the report (존댓말, no blame). */
export function headline(v) {
  if (v.studyDays === 0) return '최근 4주 동안 기록이 없어요. 오늘 30분부터 시작해 보도록 응원해 주세요.';
  if (v.diff > 0) return `이번 주는 지난주 같은 요일까지보다 ${v.diff}분 더 공부했어요.`;
  if (v.streak >= 3) return `${v.streak}일 연속으로 공부하고 있어요. 꾸준함을 칭찬해 주세요.`;
  return `최근 4주 중 ${v.studyDays}일 공부했어요. 짧게라도 매일 앉는 습관이 가장 중요해요.`;
}
