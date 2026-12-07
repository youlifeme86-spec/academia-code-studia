// Today's quests: three from the master, up to three the student adds (design doc v1.0 section 4).
import { Subject, subjectName } from './subjects.js';

/** Max self quests per day. */
export const MAX_SELF_PER_DAY = 3;

/** The master's quests. minutes > 0 = done by the timer; needsAccept = 인증하기 → master accepts. */
export const MASTER_QUESTS = [
  { id: 'm0', title: '수학 과제 30분', subject: Subject.Math, minutes: 30, needsAccept: false, kind: 2 },
  { id: 'm1', title: '영단어 20개 암기', subject: Subject.English, minutes: 0, needsAccept: true, kind: 3 },
  { id: 'm2', title: '영어 과제 30분', subject: Subject.English, minutes: 30, needsAccept: false, kind: 2 },
];

const KIND_TITLES = ['강의 듣기', '요약정리', '심화문제', '암기', '숙제'];

/**
 * Today's quests from the teacher's homework rows (server '숙제' tab, admin 숙제 의뢰).
 * how: 'timer' (minutes in the subject), 'done' (student ticks), 'accept' (student ticks, teacher checks).
 * @param {{no:number, days:number[], subject:number, how:string, kind:number|string, amount:number, label:string}[]} rows
 * @param {number} weekday 0 = Sunday
 */
export function homeworkQuests(rows, weekday) {
  return (rows ?? []).filter((h) => (h.days ?? []).includes(weekday)).map((h) => {
    const timer = h.how === 'timer', kind = timer ? 2 : (Number.isInteger(+h.kind) && h.kind !== '' ? +h.kind : 2);
    const title = h.label || (timer ? `${subjectName(h.subject)} ${h.amount}분` : `${subjectName(h.subject)} ${KIND_TITLES[kind] ?? '과제'}`);
    return { id: 'hw' + h.no, title, subject: +h.subject || 0, minutes: timer ? Math.max(1, +h.amount || 30) : 0, needsAccept: h.how === 'accept', kind, how: timer ? 'timer' : 'done' };
  });
}

/** Carries quest states over when today's list changes (the teacher edited homework): same id keeps its state. */
export function remapStates(oldIds, oldStates, list) {
  const by = {}; (oldIds ?? []).forEach((id, i) => { by[id] = oldStates?.[i] ?? 0; });
  return list.map((q) => by[q.id] ?? 0);
}

/**
 * Applies the teacher's answers to 인증하기 requests (server inbox.decisions) once each.
 * A waiting quest (state 1) with the same id becomes 2 (accepted) or 0 (sent back to redo).
 * @param {{quests:object[], states:number[], selfQuests:object[], decisions:{no:number,qid:string,day:string,ok:boolean}[], day:string, applied:number[]}} a
 * @returns {{quest:object, ok:boolean}[]} what changed (the caller pays gauge for ok)
 */
export function applyDecisions({ quests, states, selfQuests, decisions, day, applied }) {
  const out = [];
  for (const d of decisions ?? []) {
    if (d.day !== day || applied.includes(d.no)) continue;
    const i = quests.findIndex((q) => q.id === d.qid);
    if (i >= 0 && states[i] === 1) { states[i] = d.ok ? 2 : 0; out.push({ quest: quests[i], ok: d.ok }); applied.push(d.no); continue; }
    const s = selfQuests.find((q) => q.id === d.qid);
    if (s && s.state === 1) { s.state = d.ok ? 2 : 0; out.push({ quest: s, ok: d.ok }); applied.push(d.no); }
  }
  return out;
}

/** Kinds of self quest. */
export const SELF_KINDS = ['강의 듣기', '요약정리하기', '심화문제 풀기', '암기하기'];

/** True when the quest finishes by timer minutes. */
export const byTimer = (q) => q.minutes > 0;
/** 요약정리 and 암기 need the teacher's check; 강의 듣기 and 심화문제 are done when the student ticks them. */
export const selfNeedsAccept = (kind) => kind === 1 || kind === 3;

/**
 * Gauge a finished quest gives. Timer quests: b.questGauge (their minutes already gave gauge).
 * 과제 완료 quests: b.doneGauge by kind (강의 20, 요약정리 40, 심화문제 30, 암기 50, 숙제·문제집 30).
 */
export function questGauge(q, b) {
  const timer = q.how ? q.how === 'timer' : q.minutes > 0;
  return timer ? b.questGauge : (b.doneGauge[q.kind] ?? b.questGauge);
}
/** "수학 · 심화문제 풀기". */
export const selfTitle = (s, kind) => subjectName(s) + ' · ' + SELF_KINDS[kind];
/** True when today's minutes in the quest's subject reach its target. */
export const minutesMet = (q, today) => byTimer(q) && !!today && today[q.subject] >= q.minutes;

/** Marks timer quests done (0 → 2) when met. Returns the indexes that changed. */
export function completeByTimer(state, today, list = MASTER_QUESTS) {
  const changed = [];
  for (let i = 0; i < list.length && i < state.length; i++) {
    if (state[i] === 0 && minutesMet(list[i], today)) { state[i] = 2; changed.push(i); }
  }
  return changed;
}

/** How a self quest is checked: by the campfire timer (minutes in its subject) or by pressing 완료. */
export const SELF_HOW = { timer: '타이머', done: '과제 완료' };
/** Minute targets offered for a timer self quest. */
export const SELF_MINUTES = [20, 30, 45, 60, 90];

/**
 * A new self quest. Timer quests count only the minutes studied in their subject after they were added
 * (startMin = today's minutes in that subject now), so they never reuse time already spent on homework.
 */
export function newSelfQuest(subject, kind, how, minutes, todayBySubject) {
  const timer = how === 'timer';
  return {
    id: 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
    title: selfTitle(subject, kind) + (timer ? ` ${minutes}분` : ''), subject, kind, how: timer ? 'timer' : 'done',
    minutes: timer ? minutes : 0, startMin: timer ? (todayBySubject?.[subject] ?? 0) : 0,
    state: 0, needsAccept: !timer && selfNeedsAccept(kind),
  };
}

/** Minutes a timer self quest has so far (0 for 과제 완료 quests). */
export const selfProgress = (q, today) => (q.how === 'timer' ? Math.max(0, (today?.[q.subject] ?? 0) - (q.startMin ?? 0)) : 0);

/** Marks timer self quests done (0 → 2) when their minutes are met. Returns the indexes that changed. */
export function completeSelfByTimer(list, today) {
  const changed = [];
  list.forEach((q, i) => { if (q.state === 0 && q.how === 'timer' && selfProgress(q, today) >= q.minutes) { q.state = 2; changed.push(i); } });
  return changed;
}

/** True when another self quest may be added today. */
export const canAddSelf = (count) => count < MAX_SELF_PER_DAY;
