import { describe, it, expect } from 'vitest';
import { newSelfQuest, selfProgress, completeSelfByTimer } from '../../src/play/js/core/dailyQuests.js';

describe('self quests: timer or 과제 완료', () => {
  it('a timer quest counts only minutes after it was added', () => {
    const today = [0, 0, 40, 0, 0, 0];
    const q = newSelfQuest(2, 2, 'timer', 30, today);
    expect(q.title).toBe('수학 · 심화문제 풀기 30분');
    expect(q.needsAccept).toBe(false);
    expect(selfProgress(q, today)).toBe(0);
    today[2] = 60;
    expect(completeSelfByTimer([q], today)).toEqual([]);
    today[2] = 70;
    expect(completeSelfByTimer([q], today)).toEqual([0]);
    expect(q.state).toBe(2);
  });
  it('a 과제 완료 quest keeps the accept rule of its kind', () => {
    expect(newSelfQuest(1, 0, 'done', 30, []).needsAccept).toBe(false);   // 강의 듣기
    expect(newSelfQuest(1, 3, 'done', 30, []).needsAccept).toBe(true);    // 암기하기
    expect(newSelfQuest(1, 3, 'done', 30, []).minutes).toBe(0);
  });
  it('old saved quests without a mode are 과제 완료', () => {
    expect(selfProgress({ title: 'x', state: 0 }, [9, 9, 9])).toBe(0);
    expect(completeSelfByTimer([{ title: 'x', state: 0 }], [99])).toEqual([]);
  });
});
