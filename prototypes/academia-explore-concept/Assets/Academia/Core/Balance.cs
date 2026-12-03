// PROTOTYPE - NOT FOR PRODUCTION
using System;

namespace Academia.Core
{
    /// <summary>
    /// All tunable numbers for the prototype. Loaded from Resources/academia_balance.json
    /// when present (see BalanceLoader in Game), otherwise these defaults are used.
    /// Source: design doc v0.3, sections "오늘의 목표와 포커스 게이지" and "탐험·채굴·보물".
    /// </summary>
    [Serializable]
    public class Balance
    {
        // --- Daily goal (minutes) ---
        public int goalMin = 30;
        public int goalMax = 180;
        public int goalStep = 30;

        // --- Gauge earning ---
        public int gaugePerStudyMinute = 1;
        public int interruptedUnitMinutes = 25;   // a stopped timer only counts whole 25-min units
        public int questGauge = 10;
        public int summaryGauge = 5;
        public int goalBonusGauge = 20;
        public int gaugeCap = 300;                 // stored gauge never exceeds this (carry-over is 100%)

        // --- Timer rules ---
        public int maxPauses = 2;
        public int maxPauseSeconds = 600;

        // --- Exploration ---
        public int exploreCost = 30;
        public int exploreSeconds = 300;
        public int playerHearts = 5;
        public float deathKeepRatio = 0.5f;
        public float mineReach = 3.2f;
        public float attackReach = 2.6f;

        // --- Top-down dungeon ---
        public int dungeonFloors = 7;              // floors per region; the last one holds the region boss
        public int slimesBase = 3;                 // slimes on floor 1, +1 every two floors
        public float moveSpeed = 5.5f;
        public float breakReach = 1.7f;            // how close you must stand to hit a rock or chest

        // --- Bosses ---
        public int bossCost = 40;
        public int bossSeconds = 120;
        public float goalBuffMultiplier = 1.5f;   // today's goal reached → boss damage x1.5

        // --- Gear ---
        public float enhanceStep = 0.2f;

        /// <summary>Clamps a requested goal to the allowed range and step.</summary>
        public int ClampGoal(int minutes)
        {
            if (minutes < goalMin) minutes = goalMin;
            if (minutes > goalMax) minutes = goalMax;
            int steps = (int)Math.Round((minutes - goalMin) / (double)goalStep);
            return goalMin + steps * goalStep;
        }
    }
}
