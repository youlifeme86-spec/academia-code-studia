// PROTOTYPE - NOT FOR PRODUCTION
// Top-down maps (2026-12-01 layout from the user's sketch):
//   Town (no combat): student house, 스터디코드 연구소, north road = dungeons, east road = field.
//   Field: a forest path you walk UP through, in 7 sections, with chests, rocks, slimes and quest NPCs;
//          the region boss gate waits at the top.
//   Boss room: an open hall.
using System;
using System.Collections.Generic;

namespace Academia.Core
{
    /// <summary>Cell kinds in a top-down map. New kinds go at the end so saved values keep their meaning.</summary>
    public enum DTile : byte
    {
        Floor, Wall, Water, Bush, Rock, Copper, Iron, Crystal, ChestWood, ChestIron, ChestGold, Stairs,
        Tree, Path, Flower, Fence, Block
    }

    /// <summary>Something you can talk to or use in a map (an NPC, a door, a gate).</summary>
    public class Spot
    {
        public string id;       // "master", "house", "gate_north", "gate_east", "npc_2", ...
        public string label;    // shown above it
        public int x, y;
        public bool npc;        // true = draw a person; false = a door or a gate
    }

    /// <summary>A top-down tile map. (0,0) is the bottom-left cell.</summary>
    public class MapGrid
    {
        public readonly int W, H;
        public readonly DTile[,] tiles;
        public readonly Subject[,] crystalSubject;
        public readonly List<int[]> slimeSpawns = new List<int[]>();   // x, y, MonsterKind
        public readonly List<Spot> spots = new List<Spot>();
        public int spawnX, spawnY, gateX = -1, gateY = -1;
        public int region;
        public string id = "";    // "town", "field", "boss"

        /// <summary>Creates an empty map filled with grass floor.</summary>
        public MapGrid(int w, int h)
        {
            W = w; H = h; tiles = new DTile[w, h]; crystalSubject = new Subject[w, h];
        }

        /// <summary>Save key of one cell, used to remember broken rocks and opened chests for the week.</summary>
        public string Key(int x, int y) { return id + ":" + region + ":" + x + ":" + y; }

        /// <summary>Removes cells that were broken or opened earlier this week.</summary>
        public void Apply(List<string> brokenThisWeek)
        {
            var set = new HashSet<string>(brokenThisWeek);
            for (int x = 0; x < W; x++)
                for (int y = 0; y < H; y++)
                    if (Breakable(tiles[x, y]) && set.Contains(Key(x, y))) tiles[x, y] = DTile.Floor;
        }

        /// <summary>True when the cell stops movement. Outside the map counts as solid.</summary>
        public bool Solid(int x, int y)
        {
            if (!In(x, y)) return true;
            var t = tiles[x, y];
            return !(t == DTile.Floor || t == DTile.Stairs || t == DTile.Path || t == DTile.Flower);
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

        /// <summary>Material a broken rock drops (null for chests and scenery). Plain rocks give clay.</summary>
        public string DropOf(int x, int y)
        {
            switch (tiles[x, y])
            {
                case DTile.Rock: return "clay";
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

        /// <summary>Spot with the given id, or null.</summary>
        public Spot FindSpot(string spotId) { foreach (var s in spots) if (s.id == spotId) return s; return null; }

        internal void Fill(int x0, int y0, int w, int h, DTile t)
        {
            for (int x = x0; x < x0 + w; x++) for (int y = y0; y < y0 + h; y++) if (In(x, y)) tiles[x, y] = t;
        }
    }

    /// <summary>The fixed town layout (the user's sketch: house bottom-left, lab top-right, north and east roads).</summary>
    public static class TownGen
    {
        public const int W = 30, H = 20;
        public const int HouseX = 5, HouseY = 4, HouseW = 5, HouseH = 4;     // footprint, door at the bottom middle
        public const int LabX = 19, LabY = 12, LabW = 6, LabH = 4;

        /// <summary>Builds the town. Trees ring the edge except where the two roads leave.</summary>
        public static MapGrid Generate()
        {
            var g = new MapGrid(W, H) { id = "town" };
            var r = new Random(4242);
            for (int x = 0; x < W; x++)
                for (int y = 0; y < H; y++)
                {
                    bool edge = x == 0 || y == 0 || x == W - 1 || y == H - 1;
                    bool edge2 = x == 1 || y == 1 || x == W - 2 || y == H - 2;
                    g.tiles[x, y] = edge || (edge2 && r.NextDouble() < 0.5) ? DTile.Tree : (r.NextDouble() < 0.07 ? DTile.Flower : DTile.Floor);
                }
            // roads: plaza in the middle, north road, east road, paths to the two buildings
            int midX = 13, midY = 10;
            g.Fill(midX - 1, midY - 1, 4, 3, DTile.Path);
            g.Fill(midX, midY, 2, H - midY, DTile.Path);                     // north road (leaves the map)
            g.Fill(midX, midY, W - midX, 2, DTile.Path);                     // east road (leaves the map)
            g.Fill(HouseX + HouseW / 2, HouseY - 1, 1, 1, DTile.Path);
            g.Fill(HouseX + HouseW / 2, HouseY - 1, midX - HouseX - HouseW / 2, 1, DTile.Path);
            g.Fill(midX - 1, HouseY - 1, 1, midY - HouseY, DTile.Path);
            g.Fill(LabX + LabW / 2, midY + 2, 1, LabY - midY - 2, DTile.Path);
            // pond and fences for a cozy look
            g.Fill(4, 13, 4, 3, DTile.Water); g.tiles[4, 13] = DTile.Floor; g.tiles[7, 15] = DTile.Floor;
            g.Fill(HouseX - 1, HouseY - 2, HouseW + 2, 1, DTile.Fence); g.tiles[HouseX + HouseW / 2, HouseY - 2] = DTile.Path;
            for (int y = HouseY - 2; y < HouseY - 1; y++) { g.tiles[HouseX - 1, y] = DTile.Fence; }
            g.tiles[HouseX + HouseW / 2, HouseY - 2] = DTile.Path;
            g.Fill(HouseX + HouseW / 2, 1, 1, HouseY - 2, DTile.Path);
            // buildings are solid blocks; the art is drawn as one big sprite on top
            g.Fill(HouseX, HouseY, HouseW, HouseH, DTile.Block);
            g.Fill(LabX, LabY, LabW, LabH, DTile.Block);
            g.tiles[midX + 2, midY + 3] = DTile.Bush; g.tiles[midX - 3, midY + 2] = DTile.Bush;

            g.spawnX = HouseX + HouseW / 2; g.spawnY = HouseY - 1;
            g.spots.Add(new Spot { id = "house", label = "학생 집", x = HouseX + HouseW / 2, y = HouseY - 1 });
            g.spots.Add(new Spot { id = "master", label = "마스터 차이안", x = LabX + LabW / 2 - 1, y = LabY - 1, npc = true });
            g.spots.Add(new Spot { id = "lab", label = "스터디코드 연구소", x = LabX + LabW / 2, y = LabY - 1 });
            g.spots.Add(new Spot { id = "gate_north", label = "던전 가는 길", x = midX, y = H - 2 });
            g.spots.Add(new Spot { id = "gate_east", label = "필드 탐험", x = W - 2, y = midY });
            g.tiles[midX - 3, midY - 2] = DTile.Block;
            g.spots.Add(new Spot { id = "campfire", label = "모닥불", x = midX - 3, y = midY - 2 });
            g.spots.Add(new Spot { id = "villager", label = "마을 주민 모모", x = midX + 3, y = midY - 3, npc = true });
            return g;
        }
    }

    /// <summary>The forest path you walk up through. Sections are stacked bottom to top; the boss gate is at the top.</summary>
    public static class FieldGen
    {
        public const int W = 22, SectionH = 18, Bottom = 4, Top = 7;

        /// <summary>Total height for a number of sections.</summary>
        public static int Height(int sections) { return Bottom + sections * SectionH + Top; }

        /// <summary>Which section (1..sections) a row belongs to.</summary>
        public static int SectionOf(int y, int sections) { return Math.Max(1, Math.Min(sections, 1 + (y - Bottom) / SectionH)); }

        /// <summary>
        /// Builds the field. weekSeed fixes the layout for the week; daySeed + dominant decide crystal colours.
        /// Quest NPCs stand beside the path in sections 2, 4 and 6.
        /// </summary>
        public static MapGrid Generate(int region, int sections, int weekSeed, int daySeed, Subject dominant, int slimesBase)
        {
            int H = Height(sections);
            var g = new MapGrid(W, H) { id = "field", region = region };
            var r = new Random(weekSeed * 7919 + region * 131);
            for (int x = 0; x < W; x++)
                for (int y = 0; y < H; y++)
                    g.tiles[x, y] = r.NextDouble() < 0.06 ? DTile.Flower : DTile.Floor;

            // forest edges: 1-3 trees thick, wavy
            for (int y = 0; y < H; y++)
            {
                int l = 2 + (int)Math.Round(1 + Math.Sin(y * 0.31 + weekSeed) * 1.2), rr = 2 + (int)Math.Round(1 + Math.Cos(y * 0.27 + weekSeed) * 1.2);
                for (int x = 0; x < l; x++) g.tiles[x, y] = DTile.Tree;
                for (int x = W - rr; x < W; x++) g.tiles[x, y] = DTile.Tree;
            }
            for (int x = 0; x < W; x++) { g.tiles[x, 0] = DTile.Tree; g.tiles[x, H - 1] = DTile.Tree; }

            // winding path from the bottom to the gate at the top
            var reserved = new bool[W, H];
            int px = W / 2;
            for (int y = 1; y < H - 1; y++)
            {
                if (y > H - 14) px += Math.Sign(W / 2 - px);
                else if (y % 3 == 0) px = Math.Max(6, Math.Min(W - 7, px + r.Next(-2, 3)));
                for (int x = px - 1; x <= px + 1; x++) { g.tiles[x, y] = DTile.Path; }
                for (int x = px - 2; x <= px + 2; x++) reserved[x, y] = true;
            }
            g.spawnX = W / 2; g.spawnY = 2; g.tiles[g.spawnX, g.spawnY] = DTile.Path;
            for (int x = g.spawnX - 2; x <= g.spawnX + 2; x++) for (int y = 1; y <= 3; y++) reserved[x, y] = true;
            // clearing at the top with the gate
            g.gateX = W / 2; g.gateY = H - 3;
            g.Fill(W / 2 - 3, H - 6, 7, 5, DTile.Floor);
            for (int x = W / 2 - 3; x <= W / 2 + 3; x++) for (int y = H - 6; y <= H - 2; y++) reserved[x, y] = true;
            g.Fill(W / 2 - 1, H - 6, 3, 3, DTile.Path);
            g.tiles[g.gateX, g.gateY] = DTile.Stairs;

            // per section: tree clumps, a pond, rock clusters, a chest, slimes, maybe an NPC
            for (int s = 1; s <= sections; s++)
            {
                int y0 = Bottom + (s - 1) * SectionH, y1 = y0 + SectionH - 1;
                for (int k = 0; k < 9; k++) g.Blob(r, reserved, DTile.Tree, 1.3 + r.NextDouble() * 1.5, y0, y1);
                if (r.NextDouble() < 0.6) g.Blob(r, reserved, DTile.Water, 1.2 + r.NextDouble() * 1.0, y0, y1);
                g.Blob(r, reserved, DTile.Bush, 0.8, y0, y1);
                int clusters = 2 + s / 3;
                for (int c = 0; c < clusters; c++)
                {
                    int cx = r.Next(3, W - 3), cy = r.Next(y0, y1 + 1), n = 2 + r.Next(0, 3);
                    for (int k = 0; k < n; k++)
                    {
                        int x = cx + r.Next(-1, 2), y = cy + r.Next(-1, 2);
                        if (g.FreeFor(x, y, reserved, y0, y1)) g.tiles[x, y] = g.RollOre(r, s);
                    }
                }
            }
            // chests and slimes need the reachable area, so place them after the scenery
            var reach = g.Reachable();
            for (int s = 1; s <= sections; s++)
            {
                int y0 = Bottom + (s - 1) * SectionH, y1 = y0 + SectionH - 1;
                g.PlaceOn(r, reach, reserved, DTile.ChestWood, y0, y1);
                if (s >= 4) g.PlaceOn(r, reach, reserved, DTile.ChestIron, y0, y1);
                if (s == sections) g.PlaceOn(r, reach, reserved, DTile.ChestGold, y0, y1);
            }
            reach = g.Reachable();
            for (int s = 1; s <= sections; s++)
            {
                int y0 = Bottom + (s - 1) * SectionH, y1 = y0 + SectionH - 1;
                int want = slimesBase + (s - 1) / 2, got = 0;
                for (int tries = 0; tries < 3000 && got < want; tries++)
                {
                    int x = r.Next(1, W - 1), y = r.Next(Math.Max(y0, 8), y1 + 1);
                    if (!reach[x, y] || g.tiles[x, y] != DTile.Floor) continue;
                    g.slimeSpawns.Add(new[] { x, y, (int)Monsters.Pick(s, r) }); got++;
                }
                if (s == 3 || s == 6)
                {
                    int ay = y0 + SectionH / 2, ax = -1;
                    for (int x = 2; x < W - 2 && ax < 0; x++) if (g.tiles[x, ay] == DTile.Path) ax = x + 4;
                    if (ax > W - 3) ax = W - 3;
                    g.tiles[ax, ay] = DTile.Floor;
                    g.spots.Add(new Spot { id = "altar_" + s, label = "보너스 제단", x = ax, y = ay });
                }
                if (s % 2 == 0 && s < sections)
                {
                    int ny = y0 + SectionH / 2;
                    int nx = -1;
                    for (int x = 2; x < W - 2 && nx < 0; x++) if (g.tiles[x, ny] == DTile.Path) nx = x - 2;
                    if (nx < 1) nx = 1;
                    g.tiles[nx, ny] = DTile.Floor; g.tiles[nx + 1, ny] = DTile.Floor;
                    g.spots.Add(new Spot { id = "npc_" + s, label = NpcName(s), x = nx, y = ny, npc = true });
                }
            }
            g.Paint(dominant, weekSeed ^ daySeed);
            return g;
        }

        /// <summary>Name of the traveller NPC in a section.</summary>
        public static string NpcName(int section)
        {
            switch (section) { case 2: return "길 잃은 견습생 루미"; case 4: return "나무꾼 토르"; default: return "떠돌이 상인 미아"; }
        }
    }

    /// <summary>Boss room: an open hall with four pillars, no rocks or slimes.</summary>
    public static class BossRoomGen
    {
        public const int W = 26, H = 16;

        /// <summary>Builds the boss hall for a region.</summary>
        public static MapGrid Generate(int region)
        {
            var g = new MapGrid(W, H) { id = "boss", region = region };
            for (int x = 0; x < W; x++)
                for (int y = 0; y < H; y++)
                    g.tiles[x, y] = (x == 0 || y == 0 || x == W - 1 || y == H - 1) ? DTile.Wall : DTile.Floor;
            foreach (var p in new[] { new[] { 6, 4 }, new[] { W - 7, 4 }, new[] { 6, H - 5 }, new[] { W - 7, H - 5 } })
                g.tiles[p[0], p[1]] = DTile.Wall;
            g.spawnX = 4; g.spawnY = H / 2;
            return g;
        }
    }

    /// <summary>Generation helpers shared by the map builders.</summary>
    static class MapGridGenExt
    {
        internal static bool FreeFor(this MapGrid g, int x, int y, bool[,] reserved, int y0, int y1)
        {
            return x > 0 && x < g.W - 1 && y >= y0 && y <= y1 && y > 0 && y < g.H - 1 && !reserved[x, y] && g.tiles[x, y] == DTile.Floor;
        }

        internal static void Blob(this MapGrid g, Random r, bool[,] reserved, DTile t, double radius, int y0, int y1)
        {
            int cx = r.Next(2, g.W - 2), cy = r.Next(y0, y1 + 1);
            for (int x = cx - 3; x <= cx + 3; x++)
                for (int y = cy - 3; y <= cy + 3; y++)
                {
                    double dx = x - cx, dy = (y - cy) * 1.2;
                    if (dx * dx + dy * dy <= radius * radius && g.FreeFor(x, y, reserved, y0, y1)) g.tiles[x, y] = t;
                }
        }

        internal static DTile RollOre(this MapGrid g, Random r, int section)
        {
            double p = r.NextDouble();
            double iron = g.region >= 2 ? 0.32 : (section >= 3 ? 0.06 + section * 0.02 : 0);
            double crystal = 0.12, copper = g.region >= 2 ? 0.25 : 0.38;
            if (p < iron) return DTile.Iron;
            if (p < iron + crystal) return DTile.Crystal;
            if (p < iron + crystal + copper) return DTile.Copper;
            return DTile.Rock;
        }

        internal static void PlaceOn(this MapGrid g, Random r, bool[,] reach, bool[,] reserved, DTile t, int y0, int y1)
        {
            for (int tries = 0; tries < 2000; tries++)
            {
                int x = r.Next(1, g.W - 1), y = r.Next(y0, y1 + 1);
                if (!g.In(x, y) || !reach[x, y] || !g.FreeFor(x, y, reserved, y0, y1)) continue;
                g.tiles[x, y] = t; return;
            }
        }

        internal static void Paint(this MapGrid g, Subject dominant, int seed)
        {
            var dr = new Random(seed);
            for (int x = 0; x < g.W; x++)
                for (int y = 0; y < g.H; y++)
                    g.crystalSubject[x, y] = dr.NextDouble() < 0.7 ? dominant : (Subject)dr.Next(0, SubjectInfo.Count);
        }
    }

    /// <summary>A square body that moves on a map and slides along walls. (x, y) is the centre.</summary>
    public class TopBody
    {
        public float x, y, half;

        /// <summary>Creates a body of the given half size at a position.</summary>
        public TopBody(float x, float y, float half) { this.x = x; this.y = y; this.half = half; }

        /// <summary>Moves one axis at a time in small steps; a blocked axis stops, the other keeps going.</summary>
        public void Move(float dx, float dy, MapGrid f)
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
        public bool Blocked(MapGrid f)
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

    /// <summary>Chest contents (same tables as the first prototype, deterministic given the Random).</summary>
    public static class ChestLoot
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
