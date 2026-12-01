// PROTOTYPE - NOT FOR PRODUCTION
using System.Collections.Generic;
using Academia.Core;
using NUnit.Framework;

namespace Academia.Tests
{
    public class DungeonTests
    {
        static DungeonFloor Make(int region, int floor, int week = 3)
        {
            var b = new Balance();
            return DungeonFloor.Generate(region, floor, week, 77, Subject.Math, DungeonFloor.SlimeCount(floor, b), b.dungeonFloors);
        }

        [Test]
        public void Generate_SameWeek_SameLayout()
        {
            var a = Make(1, 2); var c = Make(1, 2);
            for (int x = 0; x < DungeonFloor.W; x++)
                for (int y = 0; y < DungeonFloor.H; y++)
                    Assert.AreEqual(a.tiles[x, y], c.tiles[x, y]);
        }

        [Test]
        public void Generate_NewWeek_NewLayout()
        {
            var a = Make(1, 2, 3); var c = Make(1, 2, 4);
            int diff = 0;
            for (int x = 0; x < DungeonFloor.W; x++)
                for (int y = 0; y < DungeonFloor.H; y++)
                    if (a.tiles[x, y] != c.tiles[x, y]) diff++;
            Assert.Greater(diff, 10);
        }

        [Test]
        public void Generate_AnyFloor_StairsReachableFromSpawn()
        {
            for (int week = 0; week < 20; week++)
                for (int region = 1; region <= 2; region++)
                    for (int floor = 1; floor <= 7; floor++)
                    {
                        var g = Make(region, floor, week);
                        Assert.IsTrue(g.Reachable()[g.stairsX, g.stairsY], "week " + week + " region " + region + " floor " + floor);
                        Assert.AreEqual(DTile.Stairs, g.tiles[g.stairsX, g.stairsY]);
                    }
        }

        [Test]
        public void Generate_SlimesMatchCountAndAvoidSpawn()
        {
            var b = new Balance();
            for (int floor = 1; floor <= 7; floor++)
            {
                var g = Make(1, floor);
                Assert.AreEqual(DungeonFloor.SlimeCount(floor, b), g.slimeSpawns.Count);
                foreach (var s in g.slimeSpawns) Assert.GreaterOrEqual(System.Math.Abs(s[0] - g.spawnX) + System.Math.Abs(s[1] - g.spawnY), 7);
            }
        }

        [Test]
        public void Generate_RocksAndChests_LastFloorHasGoldChest()
        {
            var first = Make(1, 1); var last = Make(1, 7);
            int rocks = 0, gold = 0;
            foreach (var t in first.tiles) if (t >= DTile.Rock && t <= DTile.Crystal) rocks++;
            foreach (var t in last.tiles) if (t == DTile.ChestGold) gold++;
            Assert.Greater(rocks, 6);
            Assert.AreEqual(1, gold);
        }

        [Test]
        public void Generate_IronOnlyDeeperInRegion1ButEverywhereInRegion2()
        {
            int iron1 = 0, iron2 = 0;
            for (int week = 0; week < 10; week++)
            {
                foreach (var t in Make(1, 1, week).tiles) if (t == DTile.Iron) iron1++;
                foreach (var t in Make(2, 1, week).tiles) if (t == DTile.Iron) iron2++;
            }
            Assert.AreEqual(0, iron1);
            Assert.Greater(iron2, 5);
        }

        [Test]
        public void Apply_BrokenThisWeek_BecomesFloor()
        {
            var g = Make(1, 1);
            int bx = -1, by = -1;
            for (int x = 0; x < DungeonFloor.W && bx < 0; x++)
                for (int y = 0; y < DungeonFloor.H; y++)
                    if (DungeonFloor.Breakable(g.tiles[x, y])) { bx = x; by = y; break; }
            g.Apply(new List<string> { DungeonFloor.Key(1, 1, bx, by) });
            Assert.AreEqual(DTile.Floor, g.tiles[bx, by]);
        }

        [Test]
        public void Hits_BetterPickaxe_FewerHitsChestsOneHit()
        {
            Assert.AreEqual(4, DungeonFloor.Hits(DTile.Iron, 0));
            Assert.AreEqual(2, DungeonFloor.Hits(DTile.Iron, 2));
            Assert.AreEqual(1, DungeonFloor.Hits(DTile.Rock, 5));
            Assert.AreEqual(1, DungeonFloor.Hits(DTile.ChestGold, 0));
            Assert.AreEqual(-1, DungeonFloor.Hits(DTile.Water, 0));
        }

        [Test]
        public void TopBody_WalkIntoWall_StopsButSlides()
        {
            var g = DungeonFloor.GenerateBossRoom(1);
            var body = new TopBody(2f, 8f, 0.35f);
            body.Move(-3f, 1f, g);
            Assert.GreaterOrEqual(body.x - body.half, 1f - 0.0001f);
            Assert.AreEqual(9f, body.y, 0.01f);
        }

        [Test]
        public void BossRoom_HasNoRocksOrSlimes()
        {
            var g = DungeonFloor.GenerateBossRoom(2);
            foreach (var t in g.tiles) Assert.IsFalse(DungeonFloor.Breakable(t));
            Assert.AreEqual(0, g.slimeSpawns.Count);
            Assert.IsFalse(g.Solid(g.spawnX, g.spawnY));
        }
    }
}
