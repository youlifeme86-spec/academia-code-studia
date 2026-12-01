import { describe, it, expect } from 'vitest';
import * as G from '../../src/play/js/core/gradeCave.js';

const DAY = 20000;
const exam = (id, scores, certifiedDay = DAY) => { const e = G.newExam(id, '2학기 중간', scores); if (certifiedDay >= 0) G.certify(e, certifiedDay); return e; };

describe('grade cave', () => {
  it('maps scores to rare tiers at the 80 / 90 / 100 boundaries', () => {
    expect(G.tierFor(79)).toBeNull();
    expect(G.tierFor(80).key).toBe('rare');
    expect(G.tierFor(89).key).toBe('rare');
    expect(G.tierFor(90).key).toBe('epic');
    expect(G.tierFor(99).key).toBe('epic');
    expect(G.tierFor(100).key).toBe('legend');
  });
  it('is locked until the master certifies, then open for openDays days', () => {
    const e = exam('a', [85, 70, 92], -1);
    expect(G.caveView([e], DAY).state).toBe('waiting');
    G.certify(e, DAY);
    expect(G.caveView([e], DAY).state).toBe('open');
    expect(G.caveView([e], DAY + G.CAVE.openDays - 1).daysLeft).toBe(1);
    expect(G.caveView([e], DAY + G.CAVE.openDays).state).toBe('closed');
    expect(G.caveView([], DAY).state).toBe('none');
  });
  it('offers one rare dungeon per subject at 80+, with the score in the reward text', () => {
    const d = G.rareDungeons(exam('a', [85, 70, 100]));
    expect(d.map((x) => x.subject)).toEqual([0, 2]);
    expect(d[1].tier).toBe('legend');
    expect(d[1].reward.desc).toContain('수학 100점');
    expect(d[0].reward.type).toBe('wing');
  });
  it('offers a 준레어 dungeon for each subject that rose 10+ points', () => {
    const prev = exam('p', [70, 80, 60], DAY - 60), now = exam('n', [80, 89, 69]);
    const semi = G.semiDungeons(now, prev);
    expect(semi.map((x) => x.subject)).toEqual([0]);
    expect(semi[0].diff).toBe(10);
    expect(semi[0].reward.desc).toContain('70점 → 80점');
    expect(G.semiDungeons(now, null)).toEqual([]);
  });
  it('uses the two newest certified exams', () => {
    const v = G.caveView([exam('p', [60, 60, 60], DAY - 90), exam('n', [75, 60, 60])], DAY);
    expect(v.rare).toEqual([]);
    expect(v.semi.length).toBe(1);
  });
  it('clamps scores to 0..100', () => {
    expect(G.newExam('x', 'n', [120, -5, 50.4]).scores).toEqual([100, 0, 50]);
  });
});
