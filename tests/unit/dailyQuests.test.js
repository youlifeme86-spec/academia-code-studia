import { describe, it, expect } from 'vitest';
import { Subject, zeroSubjects } from '../../src/play/js/core/subjects.js';
import * as Q from '../../src/play/js/core/dailyQuests.js';

const minutes = (s, m) => { const a = zeroSubjects(); a[s] = m; return a; };

describe('daily quests', () => {
  it('lists math homework, words and english homework from the master', () => {
    expect(Q.MASTER_QUESTS.map((q) => q.title)).toEqual(['수학 과제 30분', '영단어 20개 암기', '영어 과제 30분']);
    expect(Q.MASTER_QUESTS[1].needsAccept).toBe(true);
  });
  it('completes only the math quest after 30 math minutes', () => {
    const state = [0, 0, 0];
    expect(Q.completeByTimer(state, minutes(Subject.Math, 30))).toEqual([0]);
    expect(state).toEqual([2, 0, 0]);
  });
  it('completes nothing after 29 english minutes', () => {
    expect(Q.completeByTimer([0, 0, 0], minutes(Subject.English, 29))).toEqual([]);
  });
  it('does not pay an already finished quest twice', () => {
    expect(Q.completeByTimer([2, 0, 0], minutes(Subject.Math, 90))).toEqual([]);
  });
  it('never finishes the words quest by timer', () => {
    const state = [0, 0, 0];
    Q.completeByTimer(state, minutes(Subject.English, 120));
    expect(state[1]).toBe(0);
    expect(state[2]).toBe(2);
  });
  it('auto-confirms lectures, needs the master for the rest, max three a day', () => {
    expect(Q.SELF_KINDS.length).toBe(4);
    expect(Q.selfNeedsAccept(0)).toBe(false);
    expect([1, 3].every(Q.selfNeedsAccept)).toBe(true);   // 요약정리, 암기
    expect(Q.selfNeedsAccept(2)).toBe(false);             // 심화문제: student ticks it
    expect(Q.canAddSelf(2)).toBe(true);
    expect(Q.canAddSelf(3)).toBe(false);
    expect(Q.selfTitle(Subject.Math, 2)).toBe('수학 · 심화문제 풀기');
  });
});
