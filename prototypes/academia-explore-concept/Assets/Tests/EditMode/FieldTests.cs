// PROTOTYPE - NOT FOR PRODUCTION
using System.Collections.Generic;
using Academia.Core;
using NUnit.Framework;

namespace Academia.Tests
{
    public class FieldTests
    {
        const int Sections = 7;
        static MapGrid Make(int region = 1, int week = 3) { return FieldGen.Generate(region, Sections, week, 77, Subject.Math, 3); }

        [Test]
        public void Generate_SameWeek_SameLayout()
        {
            var a = Make(); var b = Make();
            for (int x = 0; x < a.W; x++) for (int y = 0; y < a.H; y++) Assert.AreEqual(a.tiles[x, y], b.tiles[x, y]);
        }

        [Test]
        public void Generate_NewWeek_NewLayout()
        {
            var a = Make(1, 3); var b = Make(1, 4); int diff = 0;
            for (int x = 0; x < a.W; x++) for (int y = 0; y < a.H; y++) if (a.tiles[x, y] != b.tiles[x, y]) diff++;
            Assert.Greater(diff, 30);
        }

        [Test]
        public void Generate_AnyWeek_GateAtTopReachableFromBottom()
        {
            for (int week = 0; week < 25; week++)
                for (int region = 1; region <= 2; region++)
                {
                    var g = Make(region, week);
                    Assert.Greater(g.gateY, g.H - 6);
                    Assert.Less(g.spawnY, 4);
                    Assert.IsTrue(g.Reachable()[g.gateX, g.gateY], "week " + week + " region " + region);
                }
        }

        [Test]
        public void Generate_EverySectionHasAChestAndSlimes()
        {
            var g = Make();
            var chests = new int[Sections + 1]; var slimes = new int[Sections + 1];
            for (int x = 0; x < g.W; x++) for (int y = 0; y < g.H; y++) if (MapGrid.IsChest(g.tiles[x, y])) chests[FieldGen.SectionOf(y, Sections)]++;
            foreach (var s in g.slimeSpawns) slimes[FieldGen.SectionOf(s[1], Sections)]++;
            for (int s = 1; s <= Sections; s++) { Assert.GreaterOrEqual(chests[s], 1, "section " + s); Assert.GreaterOrEqual(slimes[s], 3, "section " + s); }
            int gold = 0; foreach (var t in g.tiles) if (t == DTile.ChestGold) gold++;
            Assert.AreEqual(1, gold);
        }

        [Test]
        public void Generate_QuestNpcsAndAltarsStandOnReachableCells()
        {
            var g = Make();
            var reach = g.Reachable();
            Assert.AreEqual(5, g.spots.Count);   // 3 travellers + 2 altars
            foreach (var s in g.spots)
            {
                Assert.AreEqual(s.id.StartsWith("npc_"), s.npc);
                Assert.IsTrue(reach[s.x, s.y] || reach[s.x + 1, s.y], s.id);
            }
        }

        [Test]
        public void Generate_IronOnlyHigherInRegion1ButEverywhereInRegion2()
        {
            var g1 = Make(1); var g2 = Make(2);
            for (int x = 0; x < g1.W; x++)
                for (int y = 0; y < FieldGen.Bottom + 2 * FieldGen.SectionH; y++)
                    Assert.AreNotEqual(DTile.Iron, g1.tiles[x, y]);
            int iron2 = 0; foreach (var t in g2.tiles) if (t == DTile.Iron) iron2++;
            Assert.Greater(iron2, 5);
        }

        [Test]
        public void Apply_BrokenThisWeek_BecomesFloor()
        {
            var g = Make(); int bx = -1, by = -1;
            for (int x = 0; x < g.W && bx < 0; x++) for (int y = 0; y < g.H; y++) if (MapGrid.Breakable(g.tiles[x, y])) { bx = x; by = y; break; }
            g.Apply(new List<string> { g.Key(bx, by) });
            Assert.AreEqual(DTile.Floor, g.tiles[bx, by]);
        }

        [Test]
        public void Hits_BetterPickaxe_FewerHitsChestsOneHit()
        {
            Assert.AreEqual(4, MapGrid.Hits(DTile.Iron, 0));
            Assert.AreEqual(2, MapGrid.Hits(DTile.Iron, 2));
            Assert.AreEqual(1, MapGrid.Hits(DTile.Rock, 5));
            Assert.AreEqual(1, MapGrid.Hits(DTile.ChestGold, 0));
            Assert.AreEqual(-1, MapGrid.Hits(DTile.Tree, 0));
        }

        [Test]
        public void TopBody_WalkIntoWall_StopsButSlides()
        {
            var g = BossRoomGen.Generate(1);
            var body = new TopBody(2f, 8f, 0.35f);
            body.Move(-3f, 1f, g);
            Assert.GreaterOrEqual(body.x - body.half, 1f - 0.0001f);
            Assert.AreEqual(9f, body.y, 0.01f);
        }

        [Test]
        public void Town_RoadsAndDoorsAreWalkableFromTheHouse()
        {
            var g = TownGen.Generate();
            var reach = g.Reachable();
            foreach (var id in new[] { "house", "lab", "gate_north", "gate_east" })
            {
                var s = g.FindSpot(id);
                Assert.IsTrue(reach[s.x, s.y], id);
            }
            foreach (var t in g.tiles) Assert.IsFalse(MapGrid.Breakable(t));
            Assert.AreEqual(0, g.slimeSpawns.Count);
        }
    }

    public class QuestBookTests
    {
        [Test]
        public void Kill_AfterAccept_FinishesAtNeed()
        {
            var book = new QuestBook();
            var q = book.Accept(QuestBook.Make("npc_2", "루미", 2, 1));
            for (int i = 0; i < q.need - 1; i++) Assert.AreEqual(0, book.OnKill().Count);
            Assert.AreEqual(1, book.OnKill().Count);
            Assert.AreEqual(2, q.state);
            Assert.AreEqual(0, book.OnKill().Count);
        }

        [Test]
        public void Collect_OnlyCountsTheTargetMaterial()
        {
            var book = new QuestBook();
            var q = book.Accept(QuestBook.Make("npc_4", "토르", 4, 1));
            book.OnCollect("clay", 5);
            Assert.AreEqual(0, q.have);
            book.OnCollect("copper", 2);
            Assert.AreEqual(1, book.OnCollect("copper", 2).Count);
            Assert.AreEqual(q.need, q.have);
        }

        [Test]
        public void Accept_SameNpcTwice_KeepsOneQuest()
        {
            var book = new QuestBook();
            book.Accept(QuestBook.Make("npc_6", "미아", 6, 2));
            book.Accept(QuestBook.Make("npc_6", "미아", 6, 2));
            Assert.AreEqual(1, book.quests.Count);
            Assert.AreEqual("boss_essence", book.quests[0].rewardId);
        }

        [Test]
        public void Progress_BeforeAccept_DoesNotCount()
        {
            var book = new QuestBook();
            book.OnKill(); book.OnChest();
            var q = book.Accept(QuestBook.Make("npc_2", "루미", 2, 1));
            Assert.AreEqual(0, q.have);
        }
    }
}
