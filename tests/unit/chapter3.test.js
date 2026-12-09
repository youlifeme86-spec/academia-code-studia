import { describe, it, expect } from 'vitest';
import { CHAPTERS, newStoryState, takeChapter, chapterOf } from '../../src/play/js/core/chapters.js';
import { isBodyOpen, BONDS, BOND_ACT_NEED, addBondDay, bondList, pagesFound, CAMPFIRE_TALKS, takeCampfireTalk, guardianHere, GUARDIANS } from '../../src/play/js/core/storyline.js';
import { bossForRegion } from '../../src/play/js/core/bosses.js';
import { LAST_BUILT_REGION, regionName } from '../../src/play/js/core/progress.js';
import { generateField, Field } from '../../src/play/js/core/maps.js';
import { achievements } from '../../src/play/js/core/lab.js';

// Story step 3 (chapter 3 녹슨 톱니 도시, story doc v1)
describe('chapter 3: 녹슨 톱니 도시', () => {
  it('region 3 is built and has its boss 톱니 기사 벨로크', () => {
    expect(LAST_BUILT_REGION).toBeGreaterThanOrEqual(3);
    expect(regionName(3)).toBe('녹슨 톱니 도시');
    const b = bossForRegion(3);
    expect(b.name).toBe('톱니 기사 벨로크');
    expect(b.kind).toBe(3);
    expect(b.hp).toBeGreaterThan(bossForRegion(2).hp);
  });
  it('has intro, mid and ending, with the half-fragment twist and the scarf', () => {
    const c = chapterOf(3);
    expect(c.title).toBe('3장 · 녹슨 톱니 도시');
    expect(c.intro.length).toBeGreaterThanOrEqual(4);
    expect(c.mid.length).toBeGreaterThanOrEqual(2);
    const end = JSON.stringify(c.ending);
    expect(end).toContain('반쪽');
    expect(end).toContain('목도리');
    expect(JSON.stringify(CHAPTERS)).not.toContain('마감의 폐허');
  });
  it('meeting 한서윤 (intro) and 서단휘 (mid) opens their looks', () => {
    const st = newStoryState();
    expect(isBodyOpen('han_seoyun', st)).toBe(false);
    takeChapter(st, 3, 'intro');
    expect(isBodyOpen('han_seoyun', st)).toBe(true);
    expect(isBodyOpen('wuxia', st)).toBe(false);
    takeChapter(st, 3, 'mid');
    expect(isBodyOpen('wuxia', st)).toBe(true);
  });
  it('lost pages 7-9 come with the three parts', () => {
    const st = newStoryState();
    for (const p of ['intro', 'mid', 'ending']) takeChapter(st, 3, p);
    expect(pagesFound(st).map((p) => p.id)).toEqual(['p7', 'p8', 'p9']);
  });
  it('벨로크 comes back to town after the ending', () => {
    const st = newStoryState();
    expect(guardianHere('guard_belloc', st)).toBe(false);
    takeChapter(st, 3, 'ending');
    expect(guardianHere('guard_belloc', st)).toBe(true);
    expect(GUARDIANS.guard_belloc.lines).toHaveLength(5);
  });
  it('campfire talks of 한서윤, 서단휘 and 벨로크 wait for their chapter part', () => {
    const ids = ['han1', 'wuxia1', 'belloc1'];
    for (const id of ids) expect(CAMPFIRE_TALKS.some((t) => t.id === id)).toBe(true);
    const st = newStoryState();
    const got = [];
    for (let d = 0; d < CAMPFIRE_TALKS.length; d++) got.push(takeCampfireTalk(st, d)?.id);
    for (const id of ids) expect(got).not.toContain(id);
  });
});

describe('한서윤 and 서단휘 인연', () => {
  it('한서윤 has 3 acts, 서단휘 acts 1-2 (act 3 after chapter 7)', () => {
    expect(BONDS.han_seoyun.acts.map((a) => Object.keys(a.reward))).toEqual([['title'], ['keepsake'], ['title', 'aura']]);
    expect(BONDS.wuxia.acts).toHaveLength(2);
    for (const id of ['han_seoyun', 'wuxia']) for (const a of BONDS[id].acts) for (const c of a.cards) {
      expect(c.text.length).toBeGreaterThan(5);
      for (const ch of c.choices ?? []) expect(ch.reply.text.length).toBeGreaterThan(5);
    }
  });
  it('bond days count only after meeting; act 3 of 서단휘 shows as not written', () => {
    const st = newStoryState();
    expect(addBondDay(st, ['han_seoyun'], 1)).toEqual([]);
    expect(st.bond.han_seoyun).toBeUndefined();
    takeChapter(st, 3, 'intro'); takeChapter(st, 3, 'mid');
    let opened = [];
    for (let d = 2; d < 2 + BOND_ACT_NEED[2]; d++) opened = opened.concat(addBondDay(st, ['han_seoyun', 'wuxia'], d));
    expect(opened).toContainEqual({ id: 'han_seoyun', act: 2 });
    expect(opened).toContainEqual({ id: 'wuxia', act: 1 });
    expect(opened).not.toContainEqual({ id: 'wuxia', act: 2 });
    const row = bondList(st).find((r) => r.id === 'wuxia');
    expect(row.acts[2].written).toBe(false);
  });
});

describe('region 3 field and achievement', () => {
  it('field generates for region 3', () => {
    const g = generateField(3, 7, 1, 1, 'math', 4);
    expect(g.region).toBe(3);
    expect(g.H).toBeGreaterThan(Field.SectionH);
  });
  it('3지역 achievement', () => {
    const a = achievements({ totalMinutes: 0, crafted: 0, expeditions: 0, weeklyBossWeek: -1, unlockedRegion: 3, caveCleared: 0, trophies: 0, attendanceTotal: 0 });
    expect(a.find((x) => x.id === 'region3').done).toBe(true);
  });
});
