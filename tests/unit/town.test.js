import { describe, it, expect } from 'vitest';
import { rankRows, boardFor, CLASS_GROUPS, SAMPLE_CLASSMATES, tipFor, TIP_NPCS, buffOffer, buffReady, activeBuff, buffBonus, MASTER_BUFFS, hatchProgress, HATCH_MINUTES } from '../../src/play/js/core/town.js';

describe('blackboard ranking', () => {
  it('sorts by weekly minutes and shares a rank on a full tie', () => {
    const r = rankRows([{ name: 'b', week: 100, streak: 1 }, { name: 'a', week: 300, streak: 2 }, { name: 'c', week: 100, streak: 1 }]);
    expect(r.map((x) => x.name)).toEqual(['a', 'b', 'c']);
    expect(r.map((x) => x.rank)).toEqual([1, 2, 2]);
  });
  it('breaks a minutes tie by streak', () => {
    const r = rankRows([{ name: 'x', week: 50, streak: 1 }, { name: 'y', week: 50, streak: 4 }]);
    expect(r[0].name).toBe('y'); expect(r[1].rank).toBe(2);
  });
  it('adds me only to my own group', () => {
    const me = { name: '나', group: '영수', week: 999, streak: 0 };
    expect(boardFor('영수', SAMPLE_CLASSMATES, me)[0]).toMatchObject({ name: '나', me: true, rank: 1 });
    expect(boardFor('국영수', SAMPLE_CLASSMATES, me).some((x) => x.me)).toBe(false);
  });
  it('every sample classmate is in a known group', () => {
    for (const c of SAMPLE_CLASSMATES) expect(CLASS_GROUPS).toContain(c.group);
  });
});

describe('NPC tips', () => {
  it('cycle by day and handle negative days', () => {
    const n = TIP_NPCS.npc_lua.tips.length;
    expect(tipFor('npc_lua', 0)).toBe(tipFor('npc_lua', n));
    expect(tipFor('npc_lua', -1)).toBe(TIP_NPCS.npc_lua.tips[n - 1]);
    expect(tipFor('nobody', 3)).toBe('');
  });
});

describe('master buff', () => {
  it('offers three different buffs a day', () => {
    for (let d = 0; d < 8; d++) { const o = buffOffer(d); expect(o).toHaveLength(3); expect(new Set(o.map((b) => b.id)).size).toBe(3); }
  });
  it('is ready after the goal or after all teacher quests', () => {
    expect(buffReady({ goal: 60, studied: 60, questStates: [0, 0] }).ok).toBe(true);
    expect(buffReady({ goal: 60, studied: 10, questStates: [2, 2, 2] }).ok).toBe(true);
    expect(buffReady({ goal: 60, studied: 10, questStates: [2, 1] }).ok).toBe(false);
    expect(buffReady({ goal: 0, studied: 0, questStates: [] }).ok).toBe(false);
  });
  it('lasts only for the day it was picked', () => {
    expect(activeBuff({ day: '2026-12-02', id: 'power' }, '2026-12-02')?.attack).toBe(1);
    expect(activeBuff({ day: '2026-12-01', id: 'power' }, '2026-12-02')).toBeNull();
    expect(buffBonus(null)).toEqual({ speed: 0, attack: 0, seconds: 0, hearts: 0, loot: 0 });
    expect(buffBonus(MASTER_BUFFS[0]).seconds).toBe(60);
  });
});

describe('pet nest', () => {
  it('hatches after the study minutes since the egg went in', () => {
    expect(hatchProgress({ start: 100 }, 250)).toMatchObject({ done: 150, ready: false, pct: 50 });
    expect(hatchProgress({ start: 100 }, 100 + HATCH_MINUTES + 40)).toMatchObject({ done: HATCH_MINUTES, ready: true, pct: 100 });
  });
});

describe('town NPC friendship', () => {
  it('rises once a day and hands each gift once', async () => {
    const { talkToNpc, TIP_NPCS } = await import('../../src/play/js/core/town.js');
    const st = { bond: 2 };
    expect(talkToNpc('npc_lua', st, 1)).toMatchObject({ first: true, gift: TIP_NPCS.npc_lua.gifts[0] });
    expect(talkToNpc('npc_lua', st, 1)).toEqual({ first: false, gift: null });
    expect(talkToNpc('npc_lua', st, 2).gift).toBeNull();
    expect(st.bond).toBe(4);
  });
});
