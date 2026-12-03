// PROTOTYPE - NOT FOR PRODUCTION
// Field monsters (2026-12-01): study distractions as creatures. New kinds join as the path climbs.
using System;

namespace Academia.Core
{
    /// <summary>Monster kinds on the field path.</summary>
    public enum MonsterKind { Slime, Bat, Mushroom, Bee, Golem }

    /// <summary>Stats for one monster kind at a given section.</summary>
    public struct MonsterStats
    {
        public int hp, xp;
        public float speed, aggroRange;
    }

    /// <summary>Which monsters appear where, and how strong they are.</summary>
    public static class Monsters
    {
        /// <summary>First section where each kind can appear.</summary>
        public static int FirstSection(MonsterKind k)
        {
            switch (k)
            {
                case MonsterKind.Bat: return 2;
                case MonsterKind.Mushroom: return 3;
                case MonsterKind.Bee: return 4;
                case MonsterKind.Golem: return 6;
                default: return 1;
            }
        }

        /// <summary>Picks a kind for a section: slimes stay common, newer kinds are mixed in.</summary>
        public static MonsterKind Pick(int section, Random r)
        {
            var kinds = (MonsterKind[])Enum.GetValues(typeof(MonsterKind));
            double total = 0;
            foreach (var k in kinds) total += Weight(k, section);
            double p = r.NextDouble() * total;
            foreach (var k in kinds) { p -= Weight(k, section); if (p < 0) return k; }
            return MonsterKind.Slime;
        }

        static double Weight(MonsterKind k, int section)
        {
            if (section < FirstSection(k)) return 0;
            switch (k)
            {
                case MonsterKind.Slime: return 3;
                case MonsterKind.Golem: return 1;
                default: return 2;
            }
        }

        /// <summary>Stats at a section (hp grows a little as you climb).</summary>
        public static MonsterStats Stats(MonsterKind k, int section)
        {
            int grow = section / 3;
            switch (k)
            {
                case MonsterKind.Bat: return new MonsterStats { hp = 1 + grow, xp = 1, speed = 3.2f, aggroRange = 4f };
                case MonsterKind.Mushroom: return new MonsterStats { hp = 3 + grow, xp = 2, speed = 0f, aggroRange = 6f };
                case MonsterKind.Bee: return new MonsterStats { hp = 2 + grow, xp = 2, speed = 9f, aggroRange = 6f };
                case MonsterKind.Golem: return new MonsterStats { hp = 6 + grow * 2, xp = 4, speed = 1.3f, aggroRange = 3.5f };
                default: return new MonsterStats { hp = 2 + grow, xp = 1, speed = 2.6f, aggroRange = 2.6f };
            }
        }

        /// <summary>Display name.</summary>
        public static string Name(MonsterKind k)
        {
            switch (k)
            {
                case MonsterKind.Bat: return "졸음 박쥐";
                case MonsterKind.Mushroom: return "미루기 버섯";
                case MonsterKind.Bee: return "알림 벌";
                case MonsterKind.Golem: return "시험지 골렘";
                default: return "노이즈 슬라임";
            }
        }
    }
}
