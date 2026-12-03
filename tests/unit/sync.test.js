import { describe, it, expect } from 'vitest';
import { pickSave, makeRecord, summaryOf } from '../../src/play/js/core/sync.js';

describe('save sync', () => {
  it('keeps the newer save of the same student', () => {
    const local = { owner: 'a', savedAt: 5 }, srv = (t) => JSON.stringify({ owner: 'a', savedAt: t });
    expect(pickSave(local, srv(9), 'a').use).toBe('server');
    expect(pickSave(local, srv(3), 'a').use).toBe('local');
  });
  it('never plays another student\'s or a pre-login save', () => {
    expect(pickSave({ owner: 'b', savedAt: 99 }, null, 'a')).toEqual({ use: 'fresh', data: null });
    expect(pickSave({ owner: '', savedAt: 99 }, JSON.stringify({ owner: 'a', savedAt: 1 }), 'a').use).toBe('server');
    expect(pickSave(null, JSON.stringify({ owner: 'z', savedAt: 1 }), 'a').use).toBe('fresh');
    expect(pickSave(null, '{broken', 'a').use).toBe('fresh');
  });
  it('records a finished run in full and a stopped run in whole minutes reached', () => {
    const t = { subject: 2, minutes: 60, elapsed: 754, topic: '함수', understanding: 2 };
    const done = makeRecord(t, { done: true, note: '그래프' }, 0, () => 0.5);
    expect(done).toMatchObject({ subject: 2, minutes: 60, done: true, unsure: true, topic: '함수', note: '그래프', time: '1970-01-01T00:00:00.000Z' });
    expect(makeRecord(t, { done: false }, 0, () => 0.5)).toMatchObject({ minutes: 12, done: false, unsure: false });
    expect(makeRecord(t, { done: true }, 1, () => 0.1).rid).not.toBe(done.rid);
  });
  it('summarises goal, title and region for the teacher', () => {
    expect(summaryOf({ ledger: { goalMinutes: 90 }, title: 'first', progress: { unlockedRegion: 2 } })).toEqual({ goal: 90, title: 'first', region: 2 });
  });
});

describe('exam scores from the teacher', async () => {
  const { mergeExams, dayNumOf } = await import('../../src/play/js/core/sync.js');
  it('turns server rows into cave exams and keeps test-tool exams', () => {
    const out = mergeExams([{ id: 'local', certifiedDay: 1 }, { id: 'srv9' }], [{ no: 1, exam: '2학기 기말', ko: 80, en: 101, ma: 95, certified: '2026-12-03' }, { no: 2, exam: 'x', ko: 1, en: 2, ma: 3, certified: '' }]);
    expect(out.map((e) => e.id)).toEqual(['local', 'srv1', 'srv2']);
    expect(out[1]).toEqual({ id: 'srv1', name: '2학기 기말', scores: [80, 100, 95], certifiedDay: dayNumOf('2026-12-03') });
    expect(out[2].certifiedDay).toBe(-1);
  });
});
