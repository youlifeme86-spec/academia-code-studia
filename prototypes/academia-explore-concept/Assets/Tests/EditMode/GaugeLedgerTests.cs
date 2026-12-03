// PROTOTYPE - NOT FOR PRODUCTION
using System.Collections.Generic;
using Academia.Core;
using NUnit.Framework;

namespace Academia.Tests
{
    public class GaugeLedgerTests
    {
        static Balance B() { return new Balance(); }

        [Test]
        public void StudyWithoutGoal_EarnsNothing()
        {
            var g = new GaugeLedger();
            Assert.AreEqual(0, g.AddStudy(Subject.Math, 60, true, B()));
            Assert.AreEqual(0, g.gauge);
        }

        [Test]
        public void FinishedTimer_FillsGaugeAndPaysGoalBonusOnce()
        {
            var b = B(); var g = new GaugeLedger();
            g.SetGoal(90, b);
            g.AddStudy(Subject.Math, 60, true, b);
            Assert.AreEqual(60, g.gauge);
            g.AddStudy(Subject.English, 30, true, b);
            Assert.AreEqual(90 + b.goalBonusGauge, g.gauge);   // 110, matches the doc example
            g.AddStudy(Subject.English, 30, true, b);
            Assert.AreEqual(110, g.gauge, "study beyond the goal is recorded but adds no gauge");
            Assert.AreEqual(120, g.studiedToday);
        }

        [Test]
        public void StoppedTimer_CountsWhole25MinuteUnitsOnly()
        {
            var b = B(); var g = new GaugeLedger();
            g.SetGoal(90, b);
            Assert.AreEqual(25, g.AddStudy(Subject.Math, 47, false, b));
            Assert.AreEqual(0, g.AddStudy(Subject.Math, 20, false, b));
        }

        [Test]
        public void NewDay_CarriesGaugeOverButNeverPastCap()
        {
            var b = B(); var g = new GaugeLedger();
            g.SetGoal(180, b); g.AddStudy(Subject.Math, 180, true, b);   // 200
            g.NewDay();
            Assert.AreEqual(200, g.gauge);
            Assert.IsFalse(g.HasGoal);
            g.SetGoal(180, b); g.AddStudy(Subject.Math, 180, true, b);
            Assert.AreEqual(b.gaugeCap, g.gauge);
        }

        [Test]
        public void SetGoal_RisesButNeverDropsWithinADay()
        {
            var b = B(); var g = new GaugeLedger();
            Assert.IsTrue(g.SetGoal(90, b));
            Assert.IsFalse(g.SetGoal(60, b));
            Assert.IsTrue(g.SetGoal(120, b));
            Assert.AreEqual(120, g.goalMinutes);
        }

        [Test]
        public void ClampGoal_Keeps30To180In30Steps()
        {
            var b = B();
            Assert.AreEqual(30, b.ClampGoal(5));
            Assert.AreEqual(180, b.ClampGoal(500));
            Assert.AreEqual(90, b.ClampGoal(95));
        }

        [Test]
        public void TrySpend_FailsWhenShort()
        {
            var g = new GaugeLedger { gauge = 20 };
            Assert.IsFalse(g.TrySpend(30));
            Assert.IsTrue(g.TrySpend(20));
            Assert.AreEqual(0, g.gauge);
        }

        [Test]
        public void DominantSubject_FollowsTodaysMinutes()
        {
            var b = B(); var g = new GaugeLedger();
            g.SetGoal(120, b);
            g.AddStudy(Subject.English, 30, true, b);
            g.AddStudy(Subject.Science, 60, true, b);
            Assert.AreEqual(Subject.Science, g.DominantSubjectToday());
        }
    }
}
