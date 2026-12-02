// Focus gauge bookkeeping: study minutes → gauge, goal bonus, carry-over, cap.
import { BALANCE, clampGoal } from './balance.js';
import { Subject, zeroSubjects } from './subjects.js';

/** A fresh ledger (plain object so it saves as JSON). */
export function newLedger() {
  return { gauge: 0, goalMinutes: 0, studiedToday: 0, studyGaugeToday: 0, goalBonusGiven: false,
    todayBySubject: zeroSubjects(), totalBySubject: zeroSubjects() };
}

/** True when today's goal is set. */
export const hasGoal = (L) => L.goalMinutes > 0;
/** 0..1 progress toward today's goal. */
export const goalProgress = (L) => (L.goalMinutes <= 0 ? 0 : Math.min(1, L.studiedToday / L.goalMinutes));

/** Sets or raises today's goal. Returns false when it would go down. */
export function setGoal(L, minutes, b = BALANCE) {
  const c = clampGoal(minutes, b);
  if (c < L.goalMinutes) return false;
  L.goalMinutes = c;
  return true;
}

/**
 * Lowest goal today's goal may be lowered to: one step above what was already studied
 * (so lowering can never finish the goal by itself and pay the goal bonus), and at least goalMin.
 */
export function lowestGoal(L, b = BALANCE) {
  if (L.studiedToday <= 0) return b.goalMin;
  return Math.max(b.goalMin, b.goalMin + Math.ceil((L.studiedToday + 1 - b.goalMin) / b.goalStep) * b.goalStep);
}

/** Changes today's goal up or down (down only to lowestGoal, never after the goal bonus). Returns false when refused. */
export function changeGoal(L, minutes, b = BALANCE) {
  const c = clampGoal(minutes, b);
  if (c >= L.goalMinutes) return setGoal(L, c, b);
  if (L.goalBonusGiven || c < lowestGoal(L, b)) return false;
  L.goalMinutes = c;
  L.studyGaugeToday = Math.min(L.studyGaugeToday, c * b.gaugePerStudyMinute);
  return true;
}

function store(L, amount, b) {
  const before = L.gauge;
  L.gauge = Math.min(b.gaugeCap, L.gauge + amount);
  return L.gauge - before;
}

/**
 * Records study. A finished timer counts all minutes; a stopped one only whole 25-minute units.
 * Study gauge is capped at the goal; the goal bonus is paid once. Returns the gauge actually added.
 */
export function addStudy(L, subject, minutes, completed, b = BALANCE) {
  if (!hasGoal(L) || minutes <= 0) return 0;
  const credited = completed ? minutes : Math.floor(minutes / b.interruptedUnitMinutes) * b.interruptedUnitMinutes;
  if (credited <= 0) return 0;
  L.studiedToday += credited;
  L.todayBySubject[subject] += credited;
  L.totalBySubject[subject] += credited;
  const room = L.goalMinutes * b.gaugePerStudyMinute - L.studyGaugeToday;
  const fromStudy = Math.max(0, Math.min(room, credited * b.gaugePerStudyMinute));
  L.studyGaugeToday += fromStudy;
  let added = fromStudy;
  if (!L.goalBonusGiven && L.studiedToday >= L.goalMinutes) { L.goalBonusGiven = true; added += b.goalBonusGauge; }
  return store(L, added, b);
}

/** A finished quest (amount defaults to b.questGauge). Returns gauge added. */
export const addQuest = (L, b = BALANCE, amount = b.questGauge) => store(L, amount, b);
/** A written one-line summary. Returns gauge added. */
export const addSummary = (L, b = BALANCE) => store(L, b.summaryGauge, b);

/** Spends gauge if there is enough. */
export function trySpend(L, amount) {
  if (amount < 0 || L.gauge < amount) return false;
  L.gauge -= amount;
  return true;
}

/** Starts a new day: goal and today's counters reset, the gauge carries over. */
export function newDay(L) {
  L.goalMinutes = 0; L.studiedToday = 0; L.studyGaugeToday = 0; L.goalBonusGiven = false;
  L.todayBySubject = zeroSubjects();
}

/** The subject studied most today (Math when nothing yet). */
export function dominantSubjectToday(L) {
  let best = Subject.Math, bestMin = 0;
  L.todayBySubject.forEach((m, i) => { if (m > bestMin) { bestMin = m; best = i; } });
  return best;
}
