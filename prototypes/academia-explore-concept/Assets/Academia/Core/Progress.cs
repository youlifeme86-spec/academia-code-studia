// PROTOTYPE - NOT FOR PRODUCTION
using System;

namespace Academia.Core
{
    /// <summary>
    /// Region and boss progress (design v0.3: next region opens when the main-gear average reaches the
    /// region number AND the region's final boss is down; the weekly boss pays boss essence once a week).
    /// </summary>
    [Serializable]
    public class Progress
    {
        public const int LastBuiltRegion = 2;
        public int unlockedRegion = 1;
        public bool regionBossDefeated;
        public int weeklyBossWeek = -1;

        /// <summary>The region boss can be challenged once gear score reaches the region number.</summary>
        public bool CanFightRegionBoss(float gearScore) { return !regionBossDefeated && gearScore >= unlockedRegion - 0.0001f; }

        /// <summary>The weekly boss can be beaten for rewards once per week.</summary>
        public bool CanFightWeekly(int week) { return weeklyBossWeek != week; }

        /// <summary>Records a weekly boss win for this week.</summary>
        public void OnWeeklyBossDefeated(int week) { weeklyBossWeek = week; }

        /// <summary>Records the region boss win.</summary>
        public void OnRegionBossDefeated() { regionBossDefeated = true; }

        /// <summary>Opens the next region when both conditions hold. Returns true if it opened.</summary>
        public bool TryUnlockNext(float gearScore)
        {
            if (unlockedRegion >= LastBuiltRegion) return false;
            if (!Loadout.CanUnlockNext(unlockedRegion, gearScore, regionBossDefeated)) return false;
            unlockedRegion++;
            regionBossDefeated = false;
            return true;
        }

        /// <summary>Region display name.</summary>
        public static string RegionName(int region)
        {
            switch (region)
            {
                case 1: return "캠퍼스 지하수로";
                case 2: return "망각의 성벽";
                case 3: return "마감의 폐허";
                default: return region + "지역";
            }
        }
    }
}
