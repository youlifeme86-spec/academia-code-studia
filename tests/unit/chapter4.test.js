import { describe, it, expect } from 'vitest';
import { newStoryState, takeChapter, chapterOf, RIPPLA_TINT } from '../../src/play/js/core/chapters.js';
import { isBodyOpen, BONDS, BOND_ACT_NEED, addBondDay, pagesFound, CAMPFIRE_TALKS, takeCampfireTalk, guardianHere, GUARDIANS } from '../../src/play/js/core/storyline.js';
import { bossForRegion } from '../../src/play/js/core/bosses.js';
import { LAST_BUILT_REGION, regionName } from '../../src/play/js/core/progress.js';
import { generateField, T } from '../../src/play/js/core/maps.js';
import { achievements } from '../../src/play/js/core/lab.js';

// Story step 4 (chapter 4 쌍달 호수, story doc v1)
const countWater = (g) => { let n = 0; for (let x = 0; x < g.W; x++) for (let y = 0; y < g.H; y++) if (g.get(x, y) === T.Water) n++; return n; };

describe('chapter 4: 쌍달 호수', () => {
  it('region 4 is built and its boss is 물그림자 여왕 리플라', () => {
    expect(LAST_BUILT_REGION).toBe(4);
    expect(regionName(4)).toBe('쌍달 호수');
    const b = bossForRegion(4);
    expect(b.name).toBe('물그림자 여왕 리플라');
    expect(b.kind).toBe(4);
    expect(b.hp).toBeGreaterThan(bossForRegion(3).hp);
  });
  it('has intro, mid and ending; the last mirror shows the night the clock stopped', () => {
    const c = chapterOf(4);
    expect(c.title).toBe('4장 · 쌍달 호수');
    expect(c.intro.length).toBeGreaterThanOrEqual(4);
    expect(c.mid.length).toBeGreaterThanOrEqual(2);
    const end = JSON.stringify(c.ending);
    expect(end).toContain('스위치');
    expect(end).toContain('어제의');
    expect(JSON.stringify(c)).toContain(RIPPLA_TINT);   // 리플라 = the student's own look in water
  });
  it('meeting 윤하린 in the intro opens her look', () => {
    const st = newStoryState();
    expect(isBodyOpen('yoon_harin', st)).toBe(false);
    takeChapter(st, 4, 'intro');
    expect(isBodyOpen('yoon_harin', st)).toBe(true);
  });
  it('lost pages 10-12 come with the three parts', () => {
    const st = newStoryState();
    for (const p of ['intro', 'mid', 'ending']) takeChapter(st, 4, p);
    expect(pagesFound(st).map((p) => p.id)).toEqual(['p10', 'p11', 'p12']);
  });
  it('리플라 comes back to town as a mirror of the student', () => {
    const st = newStoryState();
    expect(guardianHere('guard_rippla', st)).toBe(false);
    takeChapter(st, 4, 'ending');
    expect(guardianHere('guard_rippla', st)).toBe(true);
    expect(GUARDIANS.guard_rippla.mirror).toBe(true);
  });
  it('campfire talks of 윤하린 and 리플라 wait for their chapter part', () => {
    const st = newStoryState(), got = [];
    for (let d = 0; d < CAMPFIRE_TALKS.length; d++) got.push(takeCampfireTalk(st, d)?.id);
    expect(got).not.toContain('harin1');
    expect(got).not.toContain('rippla1');
  });
  it('the lake field has more water than the forest', () => {
    let lake = 0, forest = 0;
    for (let w = 1; w <= 4; w++) { lake += countWater(generateField(4, 7, w, 1, 'math', 4)); forest += countWater(generateField(1, 7, w, 1, 'math', 4)); }
    expect(lake).toBeGreaterThan(forest);
  });
  it('4지역 achievement', () => {
    const a = achievements({ totalMinutes: 0, crafted: 0, expeditions: 0, weeklyBossWeek: -1, unlockedRegion: 4, caveCleared: 0, trophies: 0, attendanceTotal: 0 });
    expect(a.find((x) => x.id === 'region4').done).toBe(true);
  });
});

describe('윤하린 인연', () => {
  it('has 3 acts: title, keepsake, title + aura', () => {
    expect(BONDS.yoon_harin.acts.map((a) => Object.keys(a.reward))).toEqual([['title'], ['keepsake'], ['title', 'aura']]);
    for (const a of BONDS.yoon_harin.acts) for (const c of a.cards) {
      expect(c.text.length).toBeGreaterThan(5);
      for (const ch of c.choices ?? []) expect(ch.reply.text.length).toBeGreaterThan(5);
    }
  });
  it('opens all three acts after meeting her', () => {
    const st = newStoryState();
    takeChapter(st, 4, 'intro');
    let opened = [];
    for (let d = 1; d <= BOND_ACT_NEED[2]; d++) opened = opened.concat(addBondDay(st, ['yoon_harin'], d));
    expect(opened).toEqual([0, 1, 2].map((act) => ({ id: 'yoon_harin', act })));
  });
});
