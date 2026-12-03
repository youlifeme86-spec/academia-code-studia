// PROTOTYPE - NOT FOR PRODUCTION
using System.Collections.Generic;
using Academia.Core;
using NUnit.Framework;

namespace Academia.Tests
{
    public class LoadoutTests
    {
        static Recipe RecipeFor(string id)
        {
            foreach (var r in Catalog.Recipes) if (r.output.id == id) return r;
            return null;
        }

        [Test]
        public void StarterGear_ScoresZero()
        {
            Assert.AreEqual(0f, new Loadout().GearScore(new Balance()), 0.0001f);
        }

        [Test]
        public void Craft_UsesMaterialsEquipsAndEngravesStudyTime()
        {
            var l = new Loadout();
            l.Add("copper", 8); l.Add("gel", 3);
            var totals = new int[SubjectInfo.Count];
            totals[(int)Subject.Math] = 190; totals[(int)Subject.English] = 40;
            var g = l.Craft(RecipeFor("copper_blade"), totals, "2026-12-01");
            Assert.IsNotNull(g);
            Assert.AreEqual(0, l.Count("copper"));
            Assert.AreEqual("copper_blade", l.equipped[(int)Slot.Weapon]);
            Assert.AreEqual("영어 40분 · 수학 3시간 10분으로 만듦", g.engraving);
        }

        [Test]
        public void SecondCraft_EngravesOnlyNewStudyTime()
        {
            var l = new Loadout();
            l.Add("copper", 30); l.Add("gel", 10); l.Add("clay", 10);
            var t = new int[SubjectInfo.Count]; t[(int)Subject.Math] = 60;
            l.Craft(RecipeFor("copper_blade"), t, "d");
            t[(int)Subject.Math] = 90;
            var g = l.Craft(RecipeFor("copper_armor"), t, "d");
            Assert.AreEqual("수학 30분으로 만듦", g.engraving);
        }

        [Test]
        public void Craft_FailsWithoutMaterials()
        {
            var l = new Loadout();
            Assert.IsNull(l.Craft(RecipeFor("copper_blade"), new int[SubjectInfo.Count], "d"));
        }

        [Test]
        public void GearScore_AveragesWeaponArmorPet()
        {
            var l = new Loadout();
            l.equipped[(int)Slot.Weapon] = "iron_blade";      // 2
            l.equipped[(int)Slot.Armor] = "copper_armor";     // 1
            l.equipped[(int)Slot.Pet] = "gel_collar";         // 1
            l.equipped[(int)Slot.Tool] = "copper_pick";       // tool does not count
            Assert.AreEqual(4f / 3f, l.GearScore(new Balance()), 0.0001f);
        }

        [Test]
        public void CanUnlockNext_NeedsGearScoreAndBoss()
        {
            Assert.IsFalse(Loadout.CanUnlockNext(1, 1.0f, false));
            Assert.IsFalse(Loadout.CanUnlockNext(1, 0.67f, true));
            Assert.IsTrue(Loadout.CanUnlockNext(1, 1.0f, true));
        }
    }
}
