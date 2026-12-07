import { describe, it, expect } from 'vitest';
import { CHAPTERS, newStoryState, takeChapter, chapterList, chapterCards } from '../../src/play/js/core/chapters.js';
import { newGrowth, recordDay, rollWeek, growthView, KEEP_DAYS } from '../../src/play/js/core/growth.js';
import { newAttendance, openGift, shieldReady } from '../../src/play/js/core/lab.js';

describe('chapters', () => {
  it('plays each part once', () => {
    const st = newStoryState();
    expect(takeChapter(st, 1, 'intro')).toBe(CHAPTERS[0].intro);
    expect(takeChapter(st, 1, 'intro')).toBeNull();
    expect(takeChapter(st, 1, 'ending')).toBe(CHAPTERS[0].ending);
  });
  it('plays the middle once and keeps the old part keys', () => {
    const st = newStoryState();
    expect(takeChapter(st, 2, 'mid')).toBe(CHAPTERS[1].mid);
    expect(takeChapter(st, 2, 'mid')).toBeNull();
    takeChapter(st, 1, 'ending');
    expect(st.seen).toEqual(['r2mid', 'r1end']);
  });
  it('no longer mentions the old region 3 name', () => {
    expect(JSON.stringify(CHAPTERS)).not.toContain('마감의 폐허');
  });
  it('has no story for unwritten regions', () => {
    const st = newStoryState();
    expect(takeChapter(st, 3, 'intro')).toBeNull();
    expect(st.seen).toEqual([]);
    expect(chapterCards(3, 'intro')).toBeNull();
  });
  it('lists replays, open only after seen', () => {
    const st = newStoryState();
    takeChapter(st, 1, 'intro');
    const list = chapterList(st);
    expect(list).toHaveLength(CHAPTERS.length * 3);   // intro, mid, ending
    expect(list.filter((c) => c.open).map((c) => c.part)).toEqual(['intro']);
  });
  it('every card has text', () => {
    for (const c of CHAPTERS) for (const card of [...c.intro, ...c.mid, ...c.ending]) {
      expect(card.text.length).toBeGreaterThan(5);
      for (const ch of card.choices ?? []) expect(ch.reply.text.length).toBeGreaterThan(5);
      if (card.choices) expect(card.choices).toHaveLength(2);
    }
  });
});

describe('growth', () => {
  const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'];
  it('first week explains there is nothing to compare yet', () => {
    const v = growthView(newGrowth(), { weekMin: 60, todayMin: 30, todayGoal: false, recentDays: days });
    expect(v.line).toContain('첫 기록');
    expect(v.bars).toHaveLength(7);
  });
  it('compares with last week and counts goal days', () => {
    const g = newGrowth();
    recordDay(g, '2026-12-05', 90, true); recordDay(g, '2026-12-06', 40, false);
    expect(rollWeek(g, 200)).toBe(true);
    const v = growthView(g, { weekMin: 240, todayMin: 60, todayGoal: true, recentDays: days });
    expect(v.diff).toBe(40);
    expect(v.goalDays).toBe(2);
    expect(v.studyDays).toBe(3);
    expect(v.bestWeekMin).toBe(240);
    expect(v.line).toContain('40분 더');
  });
  it('a lower week is not a new best', () => {
    const g = newGrowth(); rollWeek(g, 300);
    expect(rollWeek(g, 100)).toBe(false);
    expect(g.bestWeekMin).toBe(300);
  });
  it('keeps only the last days', () => {
    const g = newGrowth();
    for (let d = 1; d <= KEEP_DAYS + 5; d++) recordDay(g, `2026-11-${String(d).padStart(2, '0')}`, d, false);
    expect(Object.keys(g.days)).toHaveLength(KEEP_DAYS);
    expect(g.days['2026-11-01']).toBeUndefined();
  });
});

describe('attendance streak shield', () => {
  it('one missed day keeps the streak once a week', () => {
    const a = newAttendance();
    openGift(a, '2026-12-01', '2026-11-30');
    openGift(a, '2026-12-02', '2026-12-01');
    const g = openGift(a, '2026-12-04', '2026-12-03', { dayBefore: '2026-12-02', week: 5 });
    expect(g.shield).toBe(true);
    expect(a.streak).toBe(3);
    expect(shieldReady(a, 5)).toBe(false);
    const h = openGift(a, '2026-12-06', '2026-12-05', { dayBefore: '2026-12-04', week: 5 });
    expect(h.shield).toBe(false);
    expect(a.streak).toBe(1);
  });
  it('two missed days restart the streak', () => {
    const a = newAttendance();
    openGift(a, '2026-12-01', '2026-11-30');
    openGift(a, '2026-12-04', '2026-12-03', { dayBefore: '2026-12-02', week: 5 });
    expect(a.streak).toBe(1);
  });
});
