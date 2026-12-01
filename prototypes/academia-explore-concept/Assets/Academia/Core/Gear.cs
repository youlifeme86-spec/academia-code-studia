// PROTOTYPE - NOT FOR PRODUCTION
using System;
using System.Collections.Generic;

namespace Academia.Core
{
    /// <summary>Equipment slots. Weapon, Armor and Pet are the three "main" slots that gate region unlocks.</summary>
    public enum Slot { Weapon = 0, Armor = 1, Pet = 2, Tool = 3 }

    /// <summary>A craftable item definition.</summary>
    public class ItemDef
    {
        public string id, name, desc;
        public Slot slot;
        public int tier;
        public ItemDef(string id, string name, Slot slot, int tier, string desc) { this.id = id; this.name = name; this.slot = slot; this.tier = tier; this.desc = desc; }
    }

    /// <summary>A crafting recipe: material id → count.</summary>
    public class Recipe
    {
        public ItemDef output;
        public KeyValuePair<string, int>[] inputs;
        public Recipe(ItemDef output, params KeyValuePair<string, int>[] inputs) { this.output = output; this.inputs = inputs; }
    }

    /// <summary>One crafted piece of gear, engraved with the study time that made it.</summary>
    [Serializable]
    public class OwnedGear
    {
        public string id;
        public int enhance;
        public string engraving;   // e.g. "수학 3시간 10분 · 영어 40분으로 만듦"
        public string madeOn;      // yyyy-MM-dd
    }

    /// <summary>Static item and material tables for region 1 (캠퍼스 지하수로).</summary>
    public static class Catalog
    {
        public static readonly Dictionary<string, string> MaterialNames = new Dictionary<string, string>
        {
            { "dirt", "흙" }, { "clay", "점토" }, { "stone", "돌" }, { "copper", "구리 결정" }, { "iron", "철광석" },
            { "gel", "젤" }, { "boss_essence", "보스 정수" },
            { "crystal_korean", "국어 결정" }, { "crystal_english", "영어 결정" }, { "crystal_math", "수학 결정" },
            { "crystal_science", "과학 결정" }, { "crystal_social", "사회 결정" }, { "crystal_history", "한국사 결정" },
        };

        public static readonly ItemDef[] Starter =
        {
            new ItemDef("training_blade", "훈련용 블레이드", Slot.Weapon, 0, "입학 때 받은 연습용 검"),
            new ItemDef("uniform", "교복 재킷", Slot.Armor, 0, "평범한 교복"),
            new ItemDef("pet_ribbon", "파트너 리본", Slot.Pet, 0, "파트너에게 묶어 준 리본"),
            new ItemDef("old_pick", "낡은 곡괭이", Slot.Tool, 0, "창고에서 찾은 곡괭이"),
        };

        public static readonly Recipe[] Recipes =
        {
            R(new ItemDef("copper_blade", "구리 블레이드", Slot.Weapon, 1, "공격력 +1. 노이즈 슬라임을 두 번에 벤다"), M("copper", 8), M("gel", 3)),
            R(new ItemDef("copper_armor", "구리 전술 재킷", Slot.Armor, 1, "받는 피해를 가끔 막는다"), M("copper", 10), M("clay", 5)),
            R(new ItemDef("gel_collar", "젤 펫 목걸이", Slot.Pet, 1, "파트너가 길을 밝혀 탐험 시간이 20초 늘어난다"), M("gel", 6), M("copper", 3)),
            R(new ItemDef("copper_pick", "구리 곡괭이", Slot.Tool, 1, "돌과 광석을 한 번 덜 쳐도 된다"), M("copper", 6), M("clay", 3)),
            R(new ItemDef("iron_blade", "철 블레이드", Slot.Weapon, 2, "2지역 장비. 보스 정수가 필요하다"), M("iron", 8), M("boss_essence", 2)),
            R(new ItemDef("iron_armor", "철 전술 재킷", Slot.Armor, 2, "2지역 장비. 보스 정수가 필요하다"), M("iron", 10), M("boss_essence", 2)),
            R(new ItemDef("iron_collar", "철 펫 목걸이", Slot.Pet, 2, "2지역 장비. 보스 정수가 필요하다"), M("iron", 6), M("boss_essence", 2)),
        };

        /// <summary>Finds any item (starter or craftable) by id.</summary>
        public static ItemDef Find(string id)
        {
            foreach (var s in Starter) if (s.id == id) return s;
            foreach (var r in Recipes) if (r.output.id == id) return r.output;
            return null;
        }

        /// <summary>Display name of a material id.</summary>
        public static string MaterialName(string id) { string n; return MaterialNames.TryGetValue(id, out n) ? n : id; }

        static Recipe R(ItemDef d, params KeyValuePair<string, int>[] i) { return new Recipe(d, i); }
        static KeyValuePair<string, int> M(string id, int n) { return new KeyValuePair<string, int>(id, n); }
    }

    /// <summary>Inventory, crafting and the gear score that gates region unlocks.</summary>
    [Serializable]
    public class Loadout
    {
        public List<string> matIds = new List<string>();
        public List<int> matCounts = new List<int>();
        public List<OwnedGear> owned = new List<OwnedGear>();
        public string[] equipped = { "training_blade", "uniform", "pet_ribbon", "old_pick" };
        public int[] lastCraftTotals = new int[SubjectInfo.Count];

        /// <summary>How many of a material are held.</summary>
        public int Count(string id) { int i = matIds.IndexOf(id); return i < 0 ? 0 : matCounts[i]; }

        /// <summary>Adds (or with a negative n, removes) materials.</summary>
        public void Add(string id, int n)
        {
            int i = matIds.IndexOf(id);
            if (i < 0) { matIds.Add(id); matCounts.Add(0); i = matIds.Count - 1; }
            matCounts[i] = Math.Max(0, matCounts[i] + n);
        }

        /// <summary>True when every input of the recipe is held.</summary>
        public bool CanCraft(Recipe r)
        {
            foreach (var kv in r.inputs) if (Count(kv.Key) < kv.Value) return false;
            return true;
        }

        /// <summary>Crafts and auto-equips if better. The item is engraved with study time since the last craft.</summary>
        public OwnedGear Craft(Recipe r, int[] studyTotals, string today)
        {
            if (!CanCraft(r)) return null;
            foreach (var kv in r.inputs) Add(kv.Key, -kv.Value);
            var g = new OwnedGear { id = r.output.id, enhance = 0, madeOn = today, engraving = Engrave(studyTotals) };
            lastCraftTotals = (int[])studyTotals.Clone();
            owned.Add(g);
            var cur = Catalog.Find(equipped[(int)r.output.slot]);
            if (cur == null || r.output.tier >= cur.tier) equipped[(int)r.output.slot] = r.output.id;
            return g;
        }

        /// <summary>Average tier of the three main slots (weapon, armor, pet) plus enhance bonus.</summary>
        public float GearScore(Balance b)
        {
            float sum = 0;
            for (int s = 0; s < 3; s++)
            {
                var def = Catalog.Find(equipped[s]);
                if (def == null) continue;
                sum += def.tier + EnhanceOf(equipped[s]) * b.enhanceStep;
            }
            return sum / 3f;
        }

        /// <summary>Region n+1 opens when gear score ≥ n and region n's final boss is down.</summary>
        public static bool CanUnlockNext(int currentRegion, float gearScore, bool regionBossDefeated)
        {
            return gearScore >= currentRegion - 0.0001f && regionBossDefeated;
        }

        /// <summary>Builds the engraving text from study minutes since the previous craft.</summary>
        public string Engrave(int[] totals)
        {
            var parts = new List<string>();
            for (int i = 0; i < SubjectInfo.Count; i++)
            {
                int d = totals[i] - (i < lastCraftTotals.Length ? lastCraftTotals[i] : 0);
                if (d <= 0) continue;
                parts.Add(SubjectInfo.Name((Subject)i) + " " + FormatMinutes(d));
            }
            return parts.Count == 0 ? "공부 기록 없이 만듦" : string.Join(" · ", parts.ToArray()) + "으로 만듦";
        }

        /// <summary>"3시간 10분" style text.</summary>
        public static string FormatMinutes(int m)
        {
            if (m < 60) return m + "분";
            return (m / 60) + "시간" + (m % 60 > 0 ? " " + (m % 60) + "분" : "");
        }

        int EnhanceOf(string id)
        {
            for (int i = owned.Count - 1; i >= 0; i--) if (owned[i].id == id) return owned[i].enhance;
            return 0;
        }
    }
}
