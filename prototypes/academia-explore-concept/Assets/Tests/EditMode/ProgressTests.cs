// PROTOTYPE - NOT FOR PRODUCTION
using System.Collections.Generic;
using Academia.Core;
using NUnit.Framework;

namespace Academia.Tests
{
    public class ProgressTests
    {
        [Test]
        public void RegionBoss_NeedsGearScoreOfRegionNumber()
        {
            var p = new Progress();
            Assert.IsFalse(p.CanFightRegionBoss(0.67f));
            Assert.IsTrue(p.CanFightRegionBoss(1f));
        }

        [Test]
        public void TryUnlockNext_NeedsBossAndGear_ThenResetsBossFlag()
        {
            var p = new Progress();
            Assert.IsFalse(p.TryUnlockNext(1f));
            p.OnRegionBossDefeated();
            Assert.IsFalse(p.TryUnlockNext(0.9f));
            Assert.IsTrue(p.TryUnlockNext(1f));
            Assert.AreEqual(2, p.unlockedRegion);
            Assert.IsFalse(p.regionBossDefeated);
        }

        [Test]
        public void TryUnlockNext_StopsAtLastBuiltRegion()
        {
            var p = new Progress { unlockedRegion = Progress.LastBuiltRegion, regionBossDefeated = true };
            Assert.IsFalse(p.TryUnlockNext(5f));
        }

        [Test]
        public void WeeklyBoss_PaysOncePerWeek()
        {
            var p = new Progress();
            Assert.IsTrue(p.CanFightWeekly(48));
            p.OnWeeklyBossDefeated(48);
            Assert.IsFalse(p.CanFightWeekly(48));
            Assert.IsTrue(p.CanFightWeekly(49));
        }

        [Test]
        public void Arena_IsClosedAndUndiggable()
        {
            var g = WorldGrid.GenerateArena();
            Assert.AreEqual(Tile.Air, g.tiles[g.spawnX, g.spawnY]);
            Assert.IsTrue(g.Solid(g.spawnX, g.spawnY - 1));
            Assert.IsTrue(g.Solid(WorldGrid.ArenaLeft - 1, g.spawnY));
            Assert.IsTrue(g.Solid(WorldGrid.ArenaRight + 1, g.spawnY));
        }

        [Test]
        public void Apply_OnlyUsesChangesOfThatRegion()
        {
            var changes = new List<CellChange>
            {
                new CellChange { x = 5, y = 50, original = (byte)Tile.Dirt, now = (byte)Tile.Air, region = 0 },
                new CellChange { x = 6, y = 50, original = (byte)Tile.Dirt, now = (byte)Tile.Air, region = 2 },
            };
            var r1 = WorldGrid.Generate(1001, 1, Subject.Math, 1); r1.tiles[5, 50] = Tile.Dirt; r1.tiles[6, 50] = Tile.Dirt;
            r1.Apply(changes, 1);
            Assert.AreEqual(Tile.Air, r1.tiles[5, 50]);
            Assert.AreEqual(Tile.Dirt, r1.tiles[6, 50]);
        }

        [Test]
        public void Region2_HasIronNearTheSurface()
        {
            var g = WorldGrid.Generate(1002, 1, Subject.Math, 2);
            int iron = 0;
            for (int x = 0; x < WorldGrid.W; x++) for (int y = 46; y < 58; y++) if (g.tiles[x, y] == Tile.Iron) iron++;
            Assert.Greater(iron, 10);
        }
    }
}
