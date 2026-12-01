import { describe, it, expect } from 'vitest';
import { QuestBook, makeFieldQuest } from '../../src/play/js/core/fieldQuests.js';

describe('traveller quests', () => {
  it('finishes a kill quest exactly at its need', () => {
    const book = new QuestBook(), q = book.accept(makeFieldQuest('npc_2', '루미', 2, 1));
    for (let i = 0; i < q.need - 1; i++) expect(book.onKill().length).toBe(0);
    expect(book.onKill().length).toBe(1);
    expect(q.state).toBe(2);
    expect(book.onKill().length).toBe(0);
  });
  it('counts only the target material for a collect quest', () => {
    const book = new QuestBook(), q = book.accept(makeFieldQuest('npc_4', '토르', 4, 1));
    book.onCollect('clay', 5);
    expect(q.have).toBe(0);
    book.onCollect('copper', 2);
    expect(book.onCollect('copper', 2).length).toBe(1);
    expect(q.have).toBe(q.need);
  });
  it('keeps one quest when the same npc is accepted twice', () => {
    const book = new QuestBook();
    book.accept(makeFieldQuest('npc_6', '미아', 6, 2));
    book.accept(makeFieldQuest('npc_6', '미아', 6, 2));
    expect(book.quests.length).toBe(1);
    expect(book.quests[0].rewardId).toBe('boss_essence');
  });
  it('ignores progress made before accepting', () => {
    const book = new QuestBook();
    book.onKill(); book.onChest();
    expect(book.accept(makeFieldQuest('npc_2', '루미', 2, 1)).have).toBe(0);
  });
});
