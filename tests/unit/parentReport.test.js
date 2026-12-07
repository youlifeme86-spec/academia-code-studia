import { describe, it, expect } from 'vitest';
import { reportView, headline, mondayOf, REPORT_DAYS } from '../../src/play/js/core/parentReport.js';

const d = (min, subject = 2, extra = {}) => { const bySubject = [0, 0, 0, 0, 0, 0]; bySubject[subject] = min; return { min, bySubject, unsure: 0, resets: 0, ...extra }; };

describe('parent report', () => {
  it('finds the Monday of a week', () => {
    expect(mondayOf('2026-12-07')).toBe('2026-12-07');   // Monday
    expect(mondayOf('2026-12-10')).toBe('2026-12-07');
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');   // Sunday
  });
  it('compares this week with last week up to the same weekday', () => {
    const r = { goal: 60, daily: { '2026-12-07': d(60), '2026-12-08': d(30, 1), '2026-11-30': d(40), '2026-12-01': d(10), '2026-12-05': d(100) } };
    const v = reportView(r, '2026-12-08');
    expect(v.thisWeek).toBe(90);
    expect(v.lastWeek).toBe(150);
    expect(v.lastSameDays).toBe(50);
    expect(v.diff).toBe(40);
    expect(headline(v)).toContain('40분 더');
  });
  it('counts study days, goal days, streak and subject mix over 4 weeks', () => {
    const r = { goal: 60, daily: { '2026-12-06': d(60), '2026-12-07': d(30, 1, { resets: 2, unsure: 1 }), '2026-12-08': d(90) } };
    const v = reportView(r, '2026-12-08');
    expect(v.chart).toHaveLength(REPORT_DAYS);
    expect(v.studyDays).toBe(3); expect(v.goalDays).toBe(2); expect(v.streak).toBe(3);
    expect(v.mix[0]).toMatchObject({ subject: '수학', min: 150, pct: 83 });
    expect(v.resets).toBe(2); expect(v.unsure).toBe(1);
  });
  it('streak still counts when today has no record yet', () => {
    const v = reportView({ goal: 60, daily: { '2026-12-06': d(20), '2026-12-07': d(20) } }, '2026-12-08');
    expect(v.streak).toBe(2);
  });
  it('quest rate leaves out requests still waiting', () => {
    const v = reportView({ goal: 0, daily: {}, quests: { asked: 5, ok: 3, waiting: 1 } }, '2026-12-08');
    expect(v.questRate).toBe(75);
    expect(headline(v)).toContain('기록이 없어요');
  });
});
