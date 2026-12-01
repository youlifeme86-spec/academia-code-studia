import { describe, it, expect } from 'vitest';
import * as Lab from '../../src/play/js/core/lab.js';

describe('lab attendance and feedback', () => {
  it('opens the gift box once a day', () => {
    const a = Lab.newAttendance();
    expect(Lab.openGift(a, '2026-12-01', '2026-11-30').day).toBe(1);
    expect(Lab.openGift(a, '2026-12-01', '2026-11-30')).toBeNull();
  });
  it('grows the streak on consecutive days and restarts it after a gap', () => {
    const a = Lab.newAttendance();
    Lab.openGift(a, '2026-12-01', '2026-11-30');
    expect(Lab.openGift(a, '2026-12-02', '2026-12-01').day).toBe(2);
    expect(Lab.openGift(a, '2026-12-05', '2026-12-04').day).toBe(1);
    expect(a.total).toBe(3);
  });
  it('repeats the 7-day gift cycle', () => {
    const a = { lastDay: '2026-12-07', streak: 7, total: 7 };
    const g = Lab.openGift(a, '2026-12-08', '2026-12-07');
    expect(g.day).toBe(8);
    expect([g.kind, g.amount]).toEqual(Lab.ATTENDANCE_GIFTS[0]);
  });
  it('marks achievements from the save numbers', () => {
    const list = Lab.achievements({ totalMinutes: 600, crafted: 0, expeditions: 0, weeklyBossWeek: -1, unlockedRegion: 1, caveCleared: 0, trophies: 0, attendanceTotal: 0 });
    expect(list.find((x) => x.id === 'ten_hours').done).toBe(true);
    expect(list.find((x) => x.id === 'weekly').done).toBe(false);
  });
  it('asks for a goal first and warns about one-subject days', () => {
    expect(Lab.studyFeedback({ goal: 0, studied: 0, bySubject: [0, 0, 0], resets: 0 })).toContain('목표');
    expect(Lab.studyFeedback({ goal: 120, studied: 100, bySubject: [0, 0, 100], resets: 0 })).toContain('다른 과목');
  });
});

describe('titles', () => {
  it('unlocks one title per finished achievement', () => {
    const list = Lab.achievements({ totalMinutes: 30, crafted: 1, expeditions: 0, weeklyBossWeek: -1, unlockedRegion: 1, caveCleared: 0, trophies: 0, attendanceTotal: 0 });
    expect(Lab.titlesOf(list).map((t) => t.name)).toEqual(['새싹 공부러', '견습 대장장이']);
  });
});
