// PROTOTYPE - NOT FOR PRODUCTION
using System;
using System.Collections.Generic;
using Academia.Core;
using NUnit.Framework;

namespace Academia.Tests
{
    public class MonstersTests
    {
        [Test]
        public void Pick_Section1_OnlySlimes()
        {
            var r = new Random(3);
            for (int i = 0; i < 200; i++) Assert.AreEqual(MonsterKind.Slime, Monsters.Pick(1, r));
        }

        [Test]
        public void Pick_Section7_AllKindsAppear()
        {
            var r = new Random(3); var seen = new HashSet<MonsterKind>();
            for (int i = 0; i < 500; i++) seen.Add(Monsters.Pick(7, r));
            Assert.AreEqual(Enum.GetValues(typeof(MonsterKind)).Length, seen.Count);
        }

        [Test]
        public void Pick_NeverBeforeFirstSection()
        {
            var r = new Random(9);
            for (int s = 1; s <= 7; s++)
                for (int i = 0; i < 200; i++)
                    Assert.LessOrEqual(Monsters.FirstSection(Monsters.Pick(s, r)), s);
        }

        [Test]
        public void Stats_GolemTougherThanBatAndHigherSectionsTougher()
        {
            Assert.Greater(Monsters.Stats(MonsterKind.Golem, 6).hp, Monsters.Stats(MonsterKind.Bat, 6).hp);
            Assert.Greater(Monsters.Stats(MonsterKind.Slime, 6).hp, Monsters.Stats(MonsterKind.Slime, 1).hp);
            Assert.AreEqual(0f, Monsters.Stats(MonsterKind.Mushroom, 3).speed);
        }

        [Test]
        public void Field_SpawnsCarryAKindAllowedInTheirSection()
        {
            var g = FieldGen.Generate(1, 7, 3, 77, Subject.Math, 3);
            foreach (var s in g.slimeSpawns)
            {
                Assert.AreEqual(3, s.Length);
                Assert.LessOrEqual(Monsters.FirstSection((MonsterKind)s[2]), FieldGen.SectionOf(s[1], 7));
            }
        }
    }
}
