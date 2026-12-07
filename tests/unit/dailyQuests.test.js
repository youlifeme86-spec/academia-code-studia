import { describe, it, expect } from 'vitest';
import { Subject, zeroSubjects } from '../../src/play/js/core/subjects.js';
import * as Q from '../../src/play/js/core/dailyQuests.js';
import { BALANCE } from '../../src/play/js/core/balance.js';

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

describe('teacher homework from the server', async () => {
  const { homeworkQuests, remapStates, applyDecisions } = await import('../../src/play/js/core/dailyQuests.js');
  const rows = [
    { no: 1, to: 'all', days: [1, 3], subject: 2, how: 'timer', kind: '', amount: 30, label: '수학 30분' },
    { no: 2, to: 'all', days: [1], subject: 1, how: 'accept', kind: 3, amount: 0, label: '' },
    { no: 3, to: 'all', days: [2], subject: 0, how: 'done', kind: 0, amount: 0, label: '국어 인강' },
  ];
  it('lists only the weekday\'s homework with the right check mode', () => {
    const q = homeworkQuests(rows, 1);
    expect(q.map((x) => x.id)).toEqual(['hw1', 'hw2']);
    expect(q[0]).toMatchObject({ minutes: 30, how: 'timer', needsAccept: false });
    expect(q[1]).toMatchObject({ title: '영어 암기', minutes: 0, needsAccept: true, kind: 3 });
    expect(homeworkQuests(rows, 0)).toEqual([]);
  });
  it('a 숙제·문제집 homework needs no time: tick → instant gauge 30', () => {
    const [q] = homeworkQuests([{ no: 4, to: 'all', days: [5], subject: 2, how: 'done', kind: 4, amount: 0, label: '' }], 5);
    expect(q).toMatchObject({ title: '수학 숙제', minutes: 0, how: 'done', needsAccept: false, kind: 4 });
    expect(Q.questGauge(q, BALANCE)).toBe(30);
  });
  it('keeps states by quest id when the list changes', () => {
    expect(remapStates(['hw1', 'hw2'], [2, 1], homeworkQuests(rows, 1).slice(1))).toEqual([1]);
  });
  it('applies each decision once and sends rejected quests back to 할 일', () => {
    const quests = homeworkQuests(rows, 1), states = [0, 1], selfQuests = [{ id: 's1', state: 1 }], applied = [];
    const decisions = [{ no: 7, qid: 'hw2', day: 'D', ok: true }, { no: 8, qid: 's1', day: 'D', ok: false }, { no: 9, qid: 'hw1', day: 'old', ok: true }];
    expect(applyDecisions({ quests, states, selfQuests, decisions, day: 'D', applied }).map((c) => c.ok)).toEqual([true, false]);
    expect(states).toEqual([0, 2]); expect(selfQuests[0].state).toBe(0); expect(applied).toEqual([7, 8]);
    selfQuests[0].state = 1;
    expect(applyDecisions({ quests, states, selfQuests, decisions, day: 'D', applied })).toEqual([]);
    expect(selfQuests[0].state).toBe(1);
  });
});
