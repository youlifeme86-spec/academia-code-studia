// Today's quests: three from the master, up to three the student adds (design doc v1.0 section 4).
import { Subject, subjectName } from './subjects.js';

/** Max self quests per day. */
export const MAX_SELF_PER_DAY = 3;

/** The master's quests. minutes > 0 = done by the timer; needsAccept = 인증하기 → master accepts. */
export const MASTER_QUESTS = [
  { title: '수학 과제 30분', subject: Subject.Math, minutes: 30, needsAccept: false },
  { title: '영단어 20개 암기', subject: Subject.English, minutes: 0, needsAccept: true },
  { title: '영어 과제 30분', subject: Subject.English, minutes: 30, needsAccept: false },
];

/** Kinds of self quest. */
export const SELF_KINDS = ['강의 듣기', '요약정리하기', '심화문제 풀기', '암기하기'];

/** True when the quest finishes by timer minutes. */
export const byTimer = (q) => q.minutes > 0;
/** A lecture is auto-confirmed; summary notes, hard problems and memorising need the master. */
export const selfNeedsAccept = (kind) => kind !== 0;
/** "수학 · 심화문제 풀기". */
export const selfTitle = (s, kind) => subjectName(s) + ' · ' + SELF_KINDS[kind];
/** True when today's minutes in the quest's subject reach its target. */
export const minutesMet = (q, today) => byTimer(q) && !!today && today[q.subject] >= q.minutes;

/** Marks timer quests done (0 → 2) when met. Returns the indexes that changed. */
export function completeByTimer(state, today) {
  const changed = [];
  for (let i = 0; i < MASTER_QUESTS.length && i < state.length; i++) {
    if (state[i] === 0 && minutesMet(MASTER_QUESTS[i], today)) { state[i] = 2; changed.push(i); }
  }
  return changed;
}

/** True when another self quest may be added today. */
export const canAddSelf = (count) => count < MAX_SELF_PER_DAY;
