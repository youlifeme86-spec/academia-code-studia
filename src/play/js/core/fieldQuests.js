// Quests from travellers on the forest path. Live for one run; count only after accepting.

/** Quest kinds. */
export const QuestKind = { Kill: 0, Collect: 1, OpenChest: 2 };

/** The quest a traveller offers in a section. */
export function makeFieldQuest(npcId, giver, section, region) {
  const base = { npcId, giver, have: 0, state: 0 };   // rewards: rewardId × rewardN, plus balance questXp + questHeal (world.js)
  if (section === 2) return { ...base, kind: QuestKind.Kill, need: 4, target: 'slime', text: '노이즈 슬라임 때문에 길을 잃었어요. 4마리만 잡아 주세요!', rewardId: 'copper', rewardN: 5 };
  if (section === 4) {
    const iron = region >= 2;
    return { ...base, kind: QuestKind.Collect, need: 3, target: iron ? 'iron' : 'copper', text: (iron ? '철광석' : '구리 결정') + ' 3개만 캐다 줄래? 도끼를 고쳐야 하거든.', rewardId: 'clay', rewardN: 6 };
  }
  return { ...base, kind: QuestKind.OpenChest, need: 2, target: 'chest', text: '이 숲 상자 2개를 열어 보면 좋은 걸 줄게요.', rewardId: region >= 2 ? 'boss_essence' : 'iron', rewardN: region >= 2 ? 1 : 3 };
}

/** The quests of one run. */
export class QuestBook {
  constructor() { this.quests = []; }
  /** The quest of an NPC, or null. */
  for(npcId) { return this.quests.find((q) => q.npcId === npcId) ?? null; }
  /** Starts a quest once per NPC. */
  accept(q) {
    const have = this.for(q.npcId);
    if (have) return have;
    q.state = 1; q.have = 0; this.quests.push(q);
    return q;
  }
  /** A monster died. Returns quests that just finished. */
  onKill() { return this.#count(QuestKind.Kill, null, 1); }
  /** Materials picked up. */
  onCollect(id, n) { return this.#count(QuestKind.Collect, id, n); }
  /** A chest opened. */
  onChest() { return this.#count(QuestKind.OpenChest, null, 1); }
  /** Finished quest count. */
  get done() { return this.quests.filter((q) => q.state === 2).length; }
  #count(kind, id, n) {
    const fin = [];
    for (const q of this.quests) {
      if (q.state !== 1 || q.kind !== kind || (id !== null && q.target !== id)) continue;
      q.have = Math.min(q.need, q.have + n);
      if (q.have >= q.need) { q.state = 2; fin.push(q); }
    }
    return fin;
  }
}
