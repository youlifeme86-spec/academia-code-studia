// PROTOTYPE - NOT FOR PRODUCTION
using System;
using System.Collections.Generic;

namespace Academia.Core
{
    /// <summary>
    /// The focus gauge: today's goal sets how much study time can turn into gauge,
    /// unused gauge carries over fully but storage is capped (design v0.3, 12/1 decision).
    /// Pure logic, no Unity dependency, so it is unit-tested in EditMode.
    /// </summary>
    [Serializable]
    public class GaugeLedger
    {
        public int gauge;                 // stored gauge, 0..cap
        public int goalMinutes;           // 0 = goal not set today
        public int studiedToday;          // minutes credited today (all subjects)
        public int studyGaugeToday;       // gauge earned from study today (capped by goal)
        public bool goalBonusGiven;
        public int[] todayBySubject = new int[SubjectInfo.Count];
        public int[] totalBySubject = new int[SubjectInfo.Count];

        /// <summary>True once the student has set today's goal; the gauge only fills after that.</summary>
        public bool HasGoal { get { return goalMinutes > 0; } }

        /// <summary>Progress toward today's goal, 0..1.</summary>
        public float GoalProgress { get { return goalMinutes <= 0 ? 0f : Math.Min(1f, studiedToday / (float)goalMinutes); } }

        /// <summary>Sets (or raises) today's goal. A goal can only go up within a day.</summary>
        public bool SetGoal(int minutes, Balance b)
        {
            int clamped = b.ClampGoal(minutes);
            if (clamped < goalMinutes) return false;
            goalMinutes = clamped;
            return true;
        }

        /// <summary>
        /// Credits a finished or stopped timer. Returns gauge actually added.
        /// A stopped timer counts only whole interruptedUnitMinutes units.
        /// Study gauge per day is limited to the goal; the goal bonus is paid once at 100%.
        /// </summary>
        public int AddStudy(Subject subject, int minutes, bool completed, Balance b)
        {
            if (!HasGoal || minutes <= 0) return 0;
            int credited = completed ? minutes : (minutes / b.interruptedUnitMinutes) * b.interruptedUnitMinutes;
            if (credited <= 0) return 0;

            studiedToday += credited;
            todayBySubject[(int)subject] += credited;
            totalBySubject[(int)subject] += credited;

            int room = goalMinutes * b.gaugePerStudyMinute - studyGaugeToday;
            int fromStudy = Math.Max(0, Math.Min(room, credited * b.gaugePerStudyMinute));
            studyGaugeToday += fromStudy;
            int added = fromStudy;

            if (!goalBonusGiven && studiedToday >= goalMinutes)
            {
                goalBonusGiven = true;
                added += b.goalBonusGauge;
            }
            return Store(added, b);
        }

        /// <summary>Adds gauge for a confirmed quest.</summary>
        public int AddQuest(Balance b) { return Store(b.questGauge, b); }

        /// <summary>Adds gauge for a written study summary.</summary>
        public int AddSummary(Balance b) { return Store(b.summaryGauge, b); }

        /// <summary>Spends gauge if enough is stored.</summary>
        public bool TrySpend(int amount)
        {
            if (amount < 0 || gauge < amount) return false;
            gauge -= amount;
            return true;
        }

        /// <summary>Day rollover: gauge carries over fully (already capped), daily counters reset.</summary>
        public void NewDay()
        {
            goalMinutes = 0;
            studiedToday = 0;
            studyGaugeToday = 0;
            goalBonusGiven = false;
            todayBySubject = new int[SubjectInfo.Count];
        }

        /// <summary>The subject studied most today (used to bias crystal drops). Math if nothing yet.</summary>
        public Subject DominantSubjectToday()
        {
            int best = (int)Subject.Math, bestMin = 0;
            for (int i = 0; i < todayBySubject.Length; i++)
                if (todayBySubject[i] > bestMin) { bestMin = todayBySubject[i]; best = i; }
            return (Subject)best;
        }

        /// <summary>Copy of total minutes per subject, used to engrave crafted gear.</summary>
        public int[] SnapshotTotals() { return (int[])totalBySubject.Clone(); }

        private int Store(int amount, Balance b)
        {
            int before = gauge;
            gauge = Math.Min(b.gaugeCap, gauge + amount);
            return gauge - before;
        }
    }
}
