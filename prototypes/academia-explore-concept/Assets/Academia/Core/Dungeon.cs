// PROTOTYPE - NOT FOR PRODUCTION
// Top-down floor dungeon (decided 2026-12-01: replaces the side-view digging map).
// Each region is a tower of floors seen from above. Clear the slimes on a floor and the stairs open.
using System;
using System.Collections.Generic;

namespace Academia.Core
{
    /// <summary>Cell kinds in a top-down dungeon floor.</summary>
    public enum DTile : byte
    {
        Floor, Wall, Water, Bush, Rock, Copper, Iron, Crystal, ChestWood, ChestIron, ChestGold, Stairs
    }

    /// <summary>One floor of a region dungeon, generated from a seed so a week's layout stays the same.</summary>
    public class DungeonFloor
    {
        public const int W = 26, H = 16;
        public readonly DTile[,] tiles = new DTile[W, H];
        public readonly Subject[,] crystalSubject = new Subject[W, H];
        public readonly List<int[]> slimeSpawns = new List<int[]>();
        public int spawnX, spawnY, stairsX, stairsY;
        public int region, floor;
        public bool bossRoom;

        /// <summary>Save key of one cell, used to remember broken rocks and opened chests for the week.</summary>
        public static string Key(int region, int floor, int x, int y) { return region + ":" + floor + ":" + x + ":" + y; }

        /// <summary>Number of slimes on a floor: base + one more every two floors.</summary>
        public static int SlimeCount(int floor, Balance b) { return b.slimesBase + (floor - 1) / 2; }

        /// <summary>
        /// Builds a floor. weekSeed fixes the layout for the week; daySeed + dominant decide crystal colours
        /// (70% the subject studied most today). The last floor also holds a gold chest.
        /// </summary>
        public static DungeonFloor Generate(int region, int floor, int weekSeed, int daySeed, Subject dominant, int slimeCount, int lastFloor)
        {
            var g = new DungeonFloor { region = region, floor = floor };
            var r = new Random(weekSeed * 7919 + region * 131 + floor * 17);
            g.FillBorder();

            // spawn on one side, stairs on the other (sides swap every floor)
            bool flip = floor % 2 == 0;
            g.spawnX = flip ? W - 4 : 3; g.spawnY = r.Next(4, H - 4);
            g.stairsX = flip ? 3 : W - 4; g.stairsY = r.Next(3, H - 3);

            // reserved path from spawn to stairs: nothing may block it
            var reserved = new bool[W, H];
            int px = g.spawnX, py = g.spawnY;
            while (px != g.stairsX || py != g.stairsY)
            {
                Reserve(reserved, px, py);
                if (px != g.stairsX && (py == g.stairsY || r.NextDouble() < 0.7)) px += Math.Sign(g.stairsX - px);
                else py += Math.Sign(g.stairsY - py);
            }
            Reserve(reserved, px, py);

            // ponds and bushes (scenery that blocks movement)
            int ponds = 1 + r.Next(0, 2), bushes = 2 + r.Next(0, 3);
            for (int i = 0; i < ponds; i++) g.Blob(r, reserved, DTile.Water, 1.4 + r.NextDouble() * 1.4);
            for (int i = 0; i < bushes; i++) g.Blob(r, reserved, DTile.Bush, 0.8 + r.NextDouble() * 0.8);

            // ore rocks in clusters, richer with depth
            int clusters = 6 + floor / 2;
            for (int c = 0; c < clusters; c++)
            {
                int cx = r.Next(2, W - 2), cy = r.Next(2, H - 2), n = 3 + r.Next(0, 4);
                for (int k = 0; k < n; k++)
                {
                    int x = cx + r.Next(-1, 2), y = cy + r.Next(-1, 2);
                    if (!g.FreeFor(x, y, reserved)) continue;
                    g.tiles[x, y] = g.RollOre(r);
                }
            }

            // chests on reachable cells off the path
            var reach = g.Reachable();
            g.PlaceOn(r, reach, reserved, DTile.ChestWood);
            if (floor >= 4) g.PlaceOn(r, reach, reserved, DTile.ChestIron);
            if (floor >= lastFloor) g.PlaceOn(r, reach, reserved, DTile.ChestGold);

            // slimes away from the spawn point
            reach = g.Reachable();
            for (int tries = 0; tries < 4000 && g.slimeSpawns.Count < slimeCount; tries++)
            {
                int x = r.Next(1, W - 1), y = r.Next(1, H - 1);
                if (!reach[x, y] || g.tiles[x, y] != DTile.Floor) continue;
                if (Math.Abs(x - g.spawnX) + Math.Abs(y - g.spawnY) < 7) continue;
                g.slimeSpawns.Add(new[] { x, y });
            }

            g.tiles[g.stairsX, g.stairsY] = DTile.Stairs;
            g.Paint(dominant, weekSeed ^ daySeed);
            return g;
        }

        /// <summary>Boss room: an open hall with four pillars, no rocks or slimes.</summary>
        public static DungeonFloor GenerateBossRoom(int region)
        {
            var g = new DungeonFloor { region = region, floor = 0, bossRoom = true };
            g.FillBorder();
            foreach (var p in new[] { new[] { 6, 4 }, new[] { W - 7, 4 }, new[] { 6, H - 5 }, new[] { W - 7, H - 5 } })
                g.tiles[p[0], p[1]] = DTile.Wall;
            g.spawnX = 4; g.spawnY = H / 2; g.stairsX = -1; g.stairsY = -1;
            return g;
        }

        /// <summary>Removes cells that were broken or opened earlier this week.</summary>
        public void Apply(List<string> brokenThisWeek)
        {
            for (int x = 0; x < W; x++)
                for (int y = 0; y < H; y++)
                    if (Breakable(tiles[x, y]) && brokenThisWeek.Contains(Key(region, floor, x, y))) tiles[x, y] = DTile.Floor;
        }

        /// <summary>True when the cell stops movement. Outside the floor counts as solid.</summary>
        public bool Solid(int x, int y)
        {
            if (!In(x, y)) return true;
            var t = tiles[x, y];
            return t != DTile.Floor && t != DTile.Stairs;
        }

        /// <summary>Rocks, ores and chests can be hit to break or open.</summary>
        public static bool Breakable(DTile t) { return t >= DTile.Rock && t <= DTile.ChestGold; }

        /// <summary>True for chest cells.</summary>
        public static bool IsChest(DTile t) { return t == DTile.ChestWood || t == DTile.ChestIron || t == DTile.ChestGold; }

        /// <summary>Hits needed to break a rock with a pickaxe of the given tier (chests open in one hit, -1 = not breakable).</summary>
        public static int Hits(DTile t, int pickTier)
        {
            int h;
            switch (t)
            {
                case DTile.Rock: h = 2; break;
                case DTile.Copper: case DTile.Crystal: h = 3; break;
                case DTile.Iron: h = 4; break;
                case DTile.ChestWood: case DTile.ChestIron: case DTile.ChestGold: return 1;
                default: return -1;
            }
            return Math.Max(1, h - pickTier);
        }

        /// <summary>Material a broken rock drops (null for chests and scenery).</summary>
        public string DropOf(int x, int y)
        {
            switch (tiles[x, y])
            {
                case DTile.Rock: return "stone";
                case DTile.Copper: return "copper";
                case DTile.Iron: return "iron";
                case DTile.Crystal: return SubjectInfo.CrystalId(crystalSubject[x, y]);
                default: return null;
            }
        }

        /// <summary>Bounds check.</summary>
        public bool In(int x, int y) { return x >= 0 && y >= 0 && x < W && y < H; }

        /// <summary>Cells the player can walk to from the spawn point without breaking anything.</summary>
        public bool[,] Reachable()
        {
            var seen = new bool[W, H];
            var q = new Queue<int>();
            seen[spawnX, spawnY] = true; q.Enqueue(spawnX * H + spawnY);
            while (q.Count > 0)
            {
                int v = q.Dequeue(), x = v / H, y = v % H;
                for (int d = 0; d < 4; d++)
                {
                    int nx = x + (d == 0 ? 1 : d == 1 ? -1 : 0), ny = y + (d == 2 ? 1 : d == 3 ? -1 : 0);
                    if (!In(nx, ny) || seen[nx, ny] || Solid(nx, ny)) continue;
                    seen[nx, ny] = true; q.Enqueue(nx * H + ny);
                }
            }
            return seen;
        }

        DTile RollOre(Random r)
        {
            double p = r.NextDouble();
            double iron = region >= 2 ? 0.25 : (floor >= 3 ? 0.06 + floor * 0.02 : 0);
            double crystal = 0.12, copper = region >= 2 ? 0.25 : 0.35;
            if (p < iron) return DTile.Iron;
            if (p < iron + crystal) return DTile.Crystal;
            if (p < iron + crystal + copper) return DTile.Copper;
            return DTile.Rock;
        }

        void FillBorder()
        {
            for (int x = 0; x < W; x++)
                for (int y = 0; y < H; y++)
                    tiles[x, y] = (x == 0 || y == 0 || x == W - 1 || y == H - 1) ? DTile.Wall : DTile.Floor;
        }

        static void Reserve(bool[,] res, int x, int y)
        {
            for (int dx = -1; dx <= 1; dx++)
                for (int dy = -1; dy <= 1; dy++)
                {
                    int nx = x + dx, ny = y + dy;
                    if (nx >= 0 && ny >= 0 && nx < W && ny < H) res[nx, ny] = true;
                }
        }

        bool FreeFor(int x, int y, bool[,] reserved)
        {
            return x > 0 && y > 0 && x < W - 1 && y < H - 1 && !reserved[x, y] && tiles[x, y] == DTile.Floor;
        }

        void Blob(Random r, bool[,] reserved, DTile t, double radius)
        {
            int cx = r.Next(3, W - 3), cy = r.Next(3, H - 3);
            for (int x = cx - 3; x <= cx + 3; x++)
                for (int y = cy - 3; y <= cy + 3; y++)
                {
                    double dx = x - cx, dy = (y - cy) * 1.3;
                    if (dx * dx + dy * dy <= radius * radius && FreeFor(x, y, reserved)) tiles[x, y] = t;
                }
        }

        void PlaceOn(Random r, bool[,] reach, bool[,] reserved, DTile t)
        {
            for (int tries = 0; tries < 2000; tries++)
            {
                int x = r.Next(1, W - 1), y = r.Next(1, H - 1);
                if (!reach[x, y] || !FreeFor(x, y, reserved)) continue;
                tiles[x, y] = t; return;
            }
        }

        void Paint(Subject dominant, int seed)
        {
            var dr = new Random(seed);
            for (int x = 0; x < W; x++)
                for (int y = 0; y < H; y++)
                    crystalSubject[x, y] = dr.NextDouble() < 0.7 ? dominant : (Subject)dr.Next(0, SubjectInfo.Count);
        }
    }

    /// <summary>A square body that moves on a dungeon floor and slides along walls. (x, y) is the centre.</summary>
    public class TopBody
    {
        public float x, y, half;

        /// <summary>Creates a body of the given half size at a position.</summary>
        public TopBody(float x, float y, float half) { this.x = x; this.y = y; this.half = half; }

        /// <summary>Moves one axis at a time in small steps; a blocked axis stops, the other keeps going.</summary>
        public void Move(float dx, float dy, DungeonFloor f)
        {
            int steps = 1 + (int)(Math.Max(Math.Abs(dx), Math.Abs(dy)) / 0.2f);
            float sx = dx / steps, sy = dy / steps;
            for (int i = 0; i < steps; i++)
            {
                x += sx; if (Blocked(f)) x -= sx;
                y += sy; if (Blocked(f)) y -= sy;
            }
        }

        /// <summary>True if the body overlaps any solid cell.</summary>
        public bool Blocked(DungeonFloor f)
        {
            int x0 = (int)Math.Floor(x - half), x1 = (int)Math.Floor(x + half - 0.001f);
            int y0 = (int)Math.Floor(y - half), y1 = (int)Math.Floor(y + half - 0.001f);
            for (int tx = x0; tx <= x1; tx++)
                for (int ty = y0; ty <= y1; ty++)
                    if (f.Solid(tx, ty)) return true;
            return false;
        }

        /// <summary>True if two bodies touch.</summary>
        public bool Overlaps(TopBody o) { return Math.Abs(x - o.x) < half + o.half && Math.Abs(y - o.y) < half + o.half; }

        /// <summary>Distance between centres.</summary>
        public float Dist(float ox, float oy) { float dx = ox - x, dy = oy - y; return (float)Math.Sqrt(dx * dx + dy * dy); }
    }

    /// <summary>Chest contents for the dungeon (same tables as the old map, deterministic given the Random).</summary>
    public static class DungeonLoot
    {
        /// <summary>Rolls a chest's contents into the given list of (material, count).</summary>
        public static void Roll(DTile chest, Random r, Subject dominant, List<KeyValuePair<string, int>> into)
        {
            switch (chest)
            {
                case DTile.ChestWood: Loot.Roll(Tile.ChestWood, r, dominant, into); break;
                case DTile.ChestIron: Loot.Roll(Tile.ChestIron, r, dominant, into); break;
                case DTile.ChestGold: Loot.Roll(Tile.ChestGold, r, dominant, into); break;
            }
        }
    }
}
