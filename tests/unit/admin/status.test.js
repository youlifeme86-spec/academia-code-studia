import { describe, it, expect } from 'vitest';
import { studentStatus, weekKeys, dayKey, daysAway, streak, patrolOrder, STATUS_RULES } from '../../../src/admin/js/status.js';
import { kakaoText, entryNote } from '../../../src/admin/js/kakao.js';

// Thursday 2026-12-03 22:00 local
const NOW = new Date(2026, 11, 3, 22, 0);
const day = (offset) => dayKey(new Date(2026, 11, 3 + offset));
const iso = (offset, h = 20) => new Date(2026, 11, 3 + offset, h).toISOString();

describe('studentStatus', () => {
  it('weekKeys runs Monday to today', () => {
    expect(weekKeys(NOW)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03']);
  });
  it('is good when the goal is met and nothing else trips', () => {
    const daily = {}; for (let i = -3; i <= 0; i++) daily[day(i)] = { min: 60, bySubject: [20, 20, 20, 0, 0] };
    expect(studentStatus({ goal: 60, lastFinish: iso(0), daily }, NOW).level).toBe('good');
  });
  it('is danger after 48 hours without a finished timer', () => {
    const r = studentStatus({ goal: 60, lastFinish: iso(-2, 21), daily: {} }, NOW);
    expect(r.level).toBe('danger');
    expect(r.reasons[0]).toContain('2일째');
  });
  it('is danger from Thursday when the week is under 30% of the goal', () => {
    const daily = { [day(0)]: { min: 30, bySubject: [10, 10, 10] } };
    const r = studentStatus({ goal: 60, lastFinish: iso(0), daily }, NOW);
    expect(r.level).toBe('danger');
    expect(r.reasons.some((x) => x.startsWith('이번 주 목표'))).toBe(true);
  });
  it('flags caution for the evening, unsure answers, resets and one subject', () => {
    const daily = { [day(-3)]: { min: 100, bySubject: [100] }, [day(-2)]: { min: 100, bySubject: [100] }, [day(0)]: { min: 20, bySubject: [20], unsure: 2, resets: 3 } };
    const r = studentStatus({ goal: 60, lastFinish: iso(0), daily }, NOW);
    expect(r.level).toBe('caution');
    expect(r.reasons).toEqual(['오늘 20/60분', '모르겠음 2번', '중간에 그만둠 3번', '한 과목 100%']);
  });
  it('does not check the evening rule before 21:00', () => {
    const early = new Date(2026, 11, 3, 20, 59);
    const daily = { [day(-1)]: { min: 200, bySubject: [100, 100] }, [day(0)]: { min: 10, bySubject: [5, 5] } };
    expect(studentStatus({ goal: 60, lastFinish: iso(0, 10), daily }, early).level).toBe('good');
  });
  it('waits 48 hours before flagging a brand-new account', () => {
    expect(studentStatus({ goal: 60, lastFinish: null, created: day(-1), daily: {} }, new Date(2026, 11, 3, 10)).level).toBe('good');
    expect(studentStatus({ goal: 60, lastFinish: null, created: day(-3), daily: {} }, new Date(2026, 11, 3, 10)).reasons[0]).toBe('시작하고 아직 공부 기록 없음');
  });
  it('thresholds can be changed', () => {
    const r = studentStatus({ goal: 60, lastFinish: iso(-1, 21), daily: { [day(-1)]: { min: 300, bySubject: [100, 200] } } }, NOW, { ...STATUS_RULES, dangerHours: 24 });
    expect(r.level).toBe('danger');
  });
});

describe('days and order', () => {
  it('counts days away and the streak', () => {
    expect(daysAway({ lastFinish: iso(-3) }, NOW)).toBe(3);
    expect(streak({ daily: { [day(-1)]: { min: 30 }, [day(-2)]: { min: 30 }, [day(-4)]: { min: 30 } } }, NOW)).toBe(2);
  });
  it('puts danger first, longest away first, stamped last', () => {
    const list = [
      { id: 'a', cname: '가', lastFinish: iso(0), lv: 'good' },
      { id: 'b', cname: '나', lastFinish: iso(-2), lv: 'danger' },
      { id: 'c', cname: '다', lastFinish: iso(-5), lv: 'danger' },
      { id: 'd', cname: '라', lastFinish: iso(0), lv: 'caution' },
      { id: 'e', cname: '마', lastFinish: iso(-9), lv: 'danger', done: true },
    ];
    const out = patrolOrder(list, (s) => ({ level: s.lv }), (s) => !!s.done, NOW).map((s) => s.id);
    expect(out).toEqual(['c', 'b', 'd', 'a', 'e']);
  });
});

describe('kakao', () => {
  it('picks the line by days away and never uses a real name for parents', () => {
    expect(kakaoText('student', 1, { char: '별빛', link: 'L' })).toMatch(/^별빛, 어제/);
    expect(kakaoText('student', 4, { char: '별빛', link: 'L' })).toContain('4일째');
    expect(kakaoText('student', 9, { char: '별빛', link: 'L' })).toContain('일주일 만');
    const p = kakaoText('parent', 3, { char: '별빛', plink: 'P' });
    expect(p).toContain('자녀');
    expect(p).not.toContain('별빛');
    expect(p).toContain('P');
  });
  it('entry note has id, password and link', () => {
    const t = entryNote({ id: 'test01', pw: 'abc123', cname: '테스트연구원', link: 'L' });
    expect(t).toContain('test01'); expect(t).toContain('abc123'); expect(t).toContain('L');
  });
});
