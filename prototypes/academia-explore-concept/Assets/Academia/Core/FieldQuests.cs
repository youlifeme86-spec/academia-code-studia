// PROTOTYPE - NOT FOR PRODUCTION
// Quests from travellers met on the field path (user request 2026-12-01: "중간중간 엔피시랑 소통하고 퀘스트도 받게").
// Quests live for one field run; progress only counts after accepting; finishing pays out at once.
using System;
using System.Collections.Generic;

namespace Academia.Core
{
    /// <summary>What a quest asks for.</summary>
    public enum QuestKind { Kill, Collect, OpenChest }

    /// <summary>One traveller quest.</summary>
    public class FieldQuest
    {
        public string npcId, giver, text, target;
        public QuestKind kind;
        public int need, have;
        public int state;              // 0 offered, 1 active, 2 done
        public string rewardId; public int rewardN;

        /// <summary>Short progress text for the HUD.</summary>
        public string Progress { get { return have + "/" + need; } }
    }

    /// <summary>The quests of one field run.</summary>
    public class QuestBook
    {
        public readonly List<FieldQuest> quests = new List<FieldQuest>();

        /// <summary>The quest a traveller offers in a given section.</summary>
        public static FieldQuest Make(string npcId, string giver, int section, int region)
        {
            switch (section)
            {
                case 2:
                    return new FieldQuest { npcId = npcId, giver = giver, kind = QuestKind.Kill, need = 4, target = "slime",
                        text = "노이즈 슬라임 때문에 길을 잃었어요. 4마리만 잡아 주세요!", rewardId = "copper", rewardN = 5 };
                case 4:
                    return new FieldQuest { npcId = npcId, giver = giver, kind = QuestKind.Collect, need = 3, target = region >= 2 ? "iron" : "copper",
                        text = (region >= 2 ? "철광석" : "구리 결정") + " 3개만 캐다 줄래? 도끼를 고쳐야 하거든.", rewardId = "clay", rewardN = 6 };
                default:
                    return new FieldQuest { npcId = npcId, giver = giver, kind = QuestKind.OpenChest, need = 2, target = "chest",
                        text = "이 숲 상자 2개를 열어 보면 좋은 걸 줄게요.", rewardId = region >= 2 ? "boss_essence" : "iron", rewardN = region >= 2 ? 1 : 3 };
            }
        }

        /// <summary>The quest of an NPC, or null if they have not been met.</summary>
        public FieldQuest For(string npcId) { foreach (var q in quests) if (q.npcId == npcId) return q; return null; }

        /// <summary>Starts a quest (once per NPC per run). Returns the quest.</summary>
        public FieldQuest Accept(FieldQuest q)
        {
            var have = For(q.npcId);
            if (have != null) return have;
            q.state = 1; q.have = 0; quests.Add(q);
            return q;
        }

        /// <summary>Counts a slime kill. Returns quests that just finished.</summary>
        public List<FieldQuest> OnKill() { return Count(QuestKind.Kill, null, 1); }

        /// <summary>Counts materials picked up. Returns quests that just finished.</summary>
        public List<FieldQuest> OnCollect(string id, int n) { return Count(QuestKind.Collect, id, n); }

        /// <summary>Counts an opened chest. Returns quests that just finished.</summary>
        public List<FieldQuest> OnChest() { return Count(QuestKind.OpenChest, null, 1); }

        /// <summary>Number of finished quests.</summary>
        public int Done { get { int n = 0; foreach (var q in quests) if (q.state == 2) n++; return n; } }

        List<FieldQuest> Count(QuestKind kind, string id, int n)
        {
            var finished = new List<FieldQuest>();
            foreach (var q in quests)
            {
                if (q.state != 1 || q.kind != kind || (id != null && q.target != id)) continue;
                q.have = Math.Min(q.need, q.have + n);
                if (q.have >= q.need) { q.state = 2; finished.Add(q); }
            }
            return finished;
        }
    }
}
