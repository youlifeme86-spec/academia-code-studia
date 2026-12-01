// PROTOTYPE - NOT FOR PRODUCTION
using System.Collections.Generic;
using Academia.Core;
using NUnit.Framework;

namespace Academia.Tests
{
    public class WorldTests
    {
        [Test]
        public void Generate_IsDeterministicForASeed()
        {
            var a = WorldGrid.Generate(101, 7, Subject.Math);
            var b = WorldGrid.Generate(101, 7, Subject.Math);
            for (int x = 0; x < WorldGrid.W; x++)
                for (int y = 0; y < WorldGrid.H; y++)
                    Assert.AreEqual(a.tiles[x, y], b.tiles[x, y]);
        }

        [Test]
        public void Generate_HasOresChestsSlimesAndOpenSpawn()
        {
            var g = WorldGrid.Generate(101, 7, Subject.Math);
            int copper = 0, chests = 0, plat = 0;
            foreach (var t in g.tiles) { if (t == Tile.Copper) copper++; if (WorldGrid.IsChest(t)) chests++; if (t == Tile.Platform) plat++; }
            Assert.Greater(copper, 40);
            Assert.GreaterOrEqual(chests, 8);
            Assert.Greater(plat, 30);
            Assert.GreaterOrEqual(g.slimeSpawns.Count, 10);
            Assert.AreEqual(Tile.Air, g.tiles[g.spawnX, g.spawnY]);
            Assert.IsTrue(g.Solid(g.spawnX, g.spawnY - 1));
        }

        [Test]
        public void ResetWeekly_BringsBackOresKeepsDugDirt()
        {
            var changes = new List<CellChange>
            {
                new CellChange { x = 5, y = 50, original = (byte)Tile.Dirt, now = (byte)Tile.Air },
                new CellChange { x = 6, y = 50, original = (byte)Tile.Copper, now = (byte)Tile.Air },
                new CellChange { x = 7, y = 40, original = (byte)Tile.ChestWood, now = (byte)Tile.Air },
            };
            Assert.AreEqual(2, WorldGrid.ResetWeekly(changes));
            Assert.AreEqual(1, changes.Count);
            Assert.AreEqual((byte)Tile.Dirt, changes[0].original);
        }

        [Test]
        public void Hardness_BetterPickFewerHitsBedrockNever()
        {
            Assert.AreEqual(3, WorldGrid.Hardness(Tile.Copper, 0));
            Assert.AreEqual(2, WorldGrid.Hardness(Tile.Copper, 1));
            Assert.AreEqual(1, WorldGrid.Hardness(Tile.Dirt, 3));
            Assert.AreEqual(-1, WorldGrid.Hardness(Tile.Bedrock, 5));
        }

        [Test]
        public void Body_LandsOnSpawnGround()
        {
            var g = WorldGrid.Generate(101, 7, Subject.Math);
            var body = new Body(g.spawnX + 0.5f, g.spawnY + 2, 0.7f, 1.6f);
            for (int i = 0; i < 120; i++) body.Step(1f / 60f, g);
            Assert.IsTrue(body.grounded);
            Assert.AreEqual(g.spawnY, body.y, 0.01f);
        }

        [Test]
        public void OneWayPlatform_BlocksFallingNotRising()
        {
            var g = WorldGrid.Generate(1, 1, Subject.Math);
            for (int x = 0; x < WorldGrid.W; x++) for (int y = 1; y < WorldGrid.H; y++) g.tiles[x, y] = Tile.Air;
            for (int x = 0; x < WorldGrid.W; x++) { g.tiles[x, 0] = Tile.Bedrock; g.tiles[x, 3] = Tile.Platform; }
            var rising = new Body(10.5f, 1f, 0.7f, 1.6f) { vy = 18.5f };
            for (int i = 0; i < 12; i++) rising.Step(1f / 60f, g);
            Assert.Greater(rising.y, 3f, "jumps up through the platform");
            for (int i = 0; i < 120; i++) rising.Step(1f / 60f, g);
            Assert.AreEqual(4f, rising.y, 0.01f, "lands on top of it");
        }
    }
}
