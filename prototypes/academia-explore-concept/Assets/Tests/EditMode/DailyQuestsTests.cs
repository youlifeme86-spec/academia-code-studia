// PROTOTYPE - NOT FOR PRODUCTION
using System.Collections.Generic;
using Academia.Core;
using NUnit.Framework;

namespace Academia.Tests
{
    public class DailyQuestsTests
    {
        static int[] Minutes(Subject s, int m) { var a = new int[SubjectInfo.Count]; a[(int)s] = m; return a; }

        [Test]
        public void Master_IsMathHomeworkWordsEnglishHomework()
        {
            Assert.AreEqual(3, DailyQuests.Master.Length);
            Assert.AreEqual("수학 과제 30분", DailyQuests.Master[0].title);
            Assert.AreEqual("영단어 20개 암기", DailyQuests.Master[1].title);
            Assert.AreEqual("영어 과제 30분", DailyQuests.Master[2].title);
            Assert.IsTrue(DailyQuests.Master[1].needsAccept);
        }

        [Test]
        public void CompleteByTimer_Math30Minutes_CompletesOnlyMathQuest()
        {
            var state = new List<int> { 0, 0, 0 };
            var changed = DailyQuests.CompleteByTimer(state, Minutes(Subject.Math, 30));
            CollectionAssert.AreEqual(new[] { 0 }, changed);
            CollectionAssert.AreEqual(new[] { 2, 0, 0 }, state);
        }

        [Test]
        public void CompleteByTimer_English29Minutes_CompletesNothing()
        {
            var state = new List<int> { 0, 0, 0 };
            Assert.AreEqual(0, DailyQuests.CompleteByTimer(state, Minutes(Subject.English, 29)).Count);
        }

        [Test]
        public void CompleteByTimer_AlreadyDone_IsNotPaidTwice()
        {
            var state = new List<int> { 2, 0, 0 };
            Assert.AreEqual(0, DailyQuests.CompleteByTimer(state, Minutes(Subject.Math, 90)).Count);
        }

        [Test]
        public void CompleteByTimer_WordsQuest_NeverByTimer()
        {
            var state = new List<int> { 0, 0, 0 };
            DailyQuests.CompleteByTimer(state, Minutes(Subject.English, 120));
            Assert.AreEqual(0, state[1]);
            Assert.AreEqual(2, state[2]);
        }

        [Test]
        public void SelfQuests_LectureAutoOthersNeedAccept_MaxThree()
        {
            Assert.AreEqual(4, DailyQuests.SelfKinds.Length);
            Assert.IsFalse(DailyQuests.SelfNeedsAccept(0));
            Assert.IsTrue(DailyQuests.SelfNeedsAccept(1) && DailyQuests.SelfNeedsAccept(2) && DailyQuests.SelfNeedsAccept(3));
            Assert.IsTrue(DailyQuests.CanAddSelf(2));
            Assert.IsFalse(DailyQuests.CanAddSelf(3));
            Assert.AreEqual("수학 · 심화문제 풀기", DailyQuests.SelfTitle(Subject.Math, 2));
        }
    }
}
