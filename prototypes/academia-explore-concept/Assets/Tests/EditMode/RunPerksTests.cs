// PROTOTYPE - NOT FOR PRODUCTION
using System;
using Academia.Core;
using NUnit.Framework;

namespace Academia.Tests
{
    public class RunPerksTests
    {
        [Test]
        public void AddXp_EnoughForTwoLevels_LevelsUpTwiceKeepsRemainder()
        {
            var p = new RunPerks();
            int need = RunPerks.XpToNext(1) + RunPerks.XpToNext(2);
            Assert.AreEqual(2, p.AddXp(need + 1));
            Assert.AreEqual(3, p.level);
            Assert.AreEqual(1, p.xp);
        }

        [Test]
        public void Offer_GivesThreeDifferentPerks()
        {
            var p = new RunPerks(); var r = new Random(5);
            for (int i = 0; i < 50; i++)
            {
                var o = p.Offer(r);
                Assert.AreEqual(3, o.Length);
                Assert.AreNotEqual(o[0], o[1]); Assert.AreNotEqual(o[1], o[2]); Assert.AreNotEqual(o[0], o[2]);
            }
        }

        [Test]
        public void Offer_AfterThreeOrbs_NoMoreOrb()
        {
            var p = new RunPerks(); var r = new Random(1);
            for (int i = 0; i < 3; i++) p.Apply(Perk.Orb);
            for (int i = 0; i < 50; i++) CollectionAssert.DoesNotContain(p.Offer(r), Perk.Orb);
        }

        [Test]
        public void Apply_EachPerk_ChangesItsStat()
        {
            var p = new RunPerks();
            p.Apply(Perk.Attack); p.Apply(Perk.Speed); p.Apply(Perk.Reach);
            Assert.AreEqual(1, p.attackBonus);
            Assert.AreEqual(1.15f, p.speedMul, 0.001f);
            Assert.AreEqual(1.25f, p.reachMul, 0.001f);
            Assert.AreEqual(1, p.Apply(Perk.Heart));
            Assert.AreEqual(2, p.Apply(Perk.Heal));
            Assert.AreEqual(5, p.picked.Count);
        }
    }
}
