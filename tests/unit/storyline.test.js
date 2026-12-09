import { describe, it, expect } from 'vitest';
import { newStoryState, takeChapter } from '../../src/play/js/core/chapters.js';
import { fixStory, isBodyOpen, bodiesMetAt, markSeen, MEET_AT, meetLabel, takeCampfireTalk, CAMPFIRE_TALKS, addBondDay, bondList, BOND_ACT_NEED, pagesFound, LOST_PAGES } from '../../src/play/js/core/storyline.js';
import { BODIES, todayParty } from '../../src/play/js/core/looks.js';

describe('meeting unlocks', () => {
  it('only the two 신입 bodies are open at the start', () => {
    const st = newStoryState();
    expect(BODIES.filter((b) => isBodyOpen(b.id, st)).map((b) => b.id)).toEqual(['hero_m', 'hero_f']);
  });
  it('every agent has a place to be met', () => {
    for (const b of BODIES) if (!b.id.startsWith('hero_')) expect(MEET_AT[b.id]).toBeTruthy();
  });
  it('opens 피코 after the opening and 강도윤 at chapter 2', () => {
    const st = newStoryState();
    expect(markSeen(st, 'open')).toBe(true);
    expect(markSeen(st, 'open')).toBe(false);
    expect(isBodyOpen('pico', st)).toBe(true);
    expect(isBodyOpen('kang_doyun', st)).toBe(false);
    takeChapter(st, 2, 'intro');
    expect(isBodyOpen('kang_doyun', st)).toBe(true);
    expect(bodiesMetAt('r2mid')).toEqual(['loki']);
    expect(meetLabel('r3in')).toBe('3장');
    expect(meetLabel('open')).toBe('오프닝');
  });
  it('old saves keep the look they already picked', () => {
    const st = fixStory({ seen: ['r1in'] }, { body: 'ma_dohyun', picked: true });
    expect(isBodyOpen('ma_dohyun', st)).toBe(true);
    expect(st.seen).toContain('open');
    expect(st.bond).toEqual({});
    expect(fixStory(undefined, { body: 'hero_m', picked: false })).toEqual(newStoryState());
  });
});

describe('campfire talks', () => {
  it('one per day, unseen first, only after their chapter', () => {
    const st = newStoryState();
    expect(takeCampfireTalk(st, 10).id).toBe('partner1');
    expect(takeCampfireTalk(st, 10)).toBeNull();
    expect(takeCampfireTalk(st, 11).id).toBe('partner1');   // nothing else unlocked yet: repeats
    markSeen(st, 'open');
    expect(takeCampfireTalk(st, 12).id).toBe('pico1');
  });
  it('every talk has lines', () => {
    expect(CAMPFIRE_TALKS).toHaveLength(12);
    for (const t of CAMPFIRE_TALKS) for (const c of t.cards) expect(c.text.length).toBeGreaterThan(5);
  });
});

describe('bonds', () => {
  it('counts once a day, only for met agents, and opens act 1 at 3', () => {
    const st = newStoryState();
    expect(addBondDay(st, ['kang_doyun'], 1)).toEqual([]);
    expect(st.bond.kang_doyun).toBeUndefined();   // not met yet
    takeChapter(st, 2, 'intro');
    addBondDay(st, ['kang_doyun', 'pico'], 2);
    addBondDay(st, ['kang_doyun'], 2);   // same day: ignored
    addBondDay(st, ['kang_doyun'], 3);
    expect(addBondDay(st, ['kang_doyun'], 4)).toEqual([{ id: 'kang_doyun', act: 0 }]);
    expect(st.bond.kang_doyun).toBe(BOND_ACT_NEED[0]);
    const row = bondList(st).find((b) => b.id === 'kang_doyun');
    expect(row.acts.map((a) => a.open)).toEqual([true, false, false]);
  });
});

describe('lost pages', () => {
  it('are found as chapter parts are seen', () => {
    const st = newStoryState();
    expect(pagesFound(st)).toEqual([]);
    takeChapter(st, 1, 'intro'); takeChapter(st, 1, 'mid');
    expect(pagesFound(st).map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(LOST_PAGES).toHaveLength(12);
  });
});

describe('today party', () => {
  it('is two agents, never the student body or a 신입', () => {
    for (let d = 0; d < 20; d++) {
      const p = todayParty('loki', d);
      expect(p).toHaveLength(2);
      expect(p.some((b) => b.id === 'loki' || b.id.startsWith('hero_'))).toBe(false);
    }
  });
});

import { markBondSeen, bondRewards, bondRewardText, BONDS, GUARDIANS, guardianHere, guardianLine } from '../../src/play/js/core/storyline.js';
import { generateTown } from '../../src/play/js/core/maps.js';

describe('bond acts 2-3 and rewards (story step 2)', () => {
  it('강도윤 and 로키 have all three acts with a reward each', () => {
    for (const id of ['kang_doyun', 'loki']) {
      expect(BONDS[id].acts).toHaveLength(3);
      expect(BONDS[id].acts.map((a) => Object.keys(a.reward))).toEqual([['title'], ['keepsake'], ['title', 'aura']]);
      for (const a of BONDS[id].acts) for (const c of a.cards) expect(c.text.length).toBeGreaterThan(5);
    }
  });
  it('rewards count only after the act was watched, once', () => {
    const st = newStoryState();
    expect(bondRewards(st)).toEqual({ titles: [], keepsakes: [], auras: {} });
    expect(markBondSeen(st, 'kang_doyun', 0)).toBe(true);
    expect(markBondSeen(st, 'kang_doyun', 0)).toBe(false);
    markBondSeen(st, 'kang_doyun', 1); markBondSeen(st, 'kang_doyun', 2);
    const r = bondRewards(st);
    expect(r.titles.map((t) => t.name)).toEqual(['성벽의 이웃', '교대 보초']);
    expect(r.keepsakes.map((k) => k.name)).toEqual(['낙서된 방패']);
    expect(r.auras.kang_doyun).toMatch(/^#/);
    expect(bondRewardText(BONDS.loki.acts[1].reward)).toBe('아지트 장식 「질문 상자」');
  });
  it('acts 2 and 3 open at 인연 6 and 10', () => {
    const st = newStoryState();
    takeChapter(st, 2, 'intro');
    let opened = [];
    for (let d = 1; d <= 10; d++) opened = opened.concat(addBondDay(st, ['kang_doyun'], d));
    expect(opened).toEqual([{ id: 'kang_doyun', act: 0 }, { id: 'kang_doyun', act: 1 }, { id: 'kang_doyun', act: 2 }]);
  });
});

describe('guardians back in town', () => {
  it('appear only after their chapter ends', () => {
    const st = newStoryState();
    expect(guardianHere('guard_warden', st)).toBe(false);
    takeChapter(st, 1, 'ending');
    expect(guardianHere('guard_warden', st)).toBe(true);
    expect(guardianHere('guard_chronos', st)).toBe(false);
    expect(guardianLine('guard_chronos', 3)).toBe(GUARDIANS.guard_chronos.lines[3]);
  });
  it('stand on free town cells', () => {
    const g = generateTown();
    for (const id of Object.keys(GUARDIANS)) {
      const s = g.spots.find((x) => x.id === id);
      expect(s?.guard).toBe(true);
      expect(g.spots.filter((o) => o !== s && Math.abs(o.x - s.x) + Math.abs(o.y - s.y) < 2)).toEqual([]);
    }
  });
});
