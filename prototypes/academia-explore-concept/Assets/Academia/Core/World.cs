// PROTOTYPE - NOT FOR PRODUCTION
using System;
using System.Collections.Generic;

namespace Academia.Core
{
    /// <summary>Tile kinds in an expedition map.</summary>
    public enum Tile : byte
    {
        Air, Bedrock, Grass, Dirt, Clay, Stone, Deep, Copper, Iron, Crystal, Platform, ChestWood, ChestIron, ChestGold
    }

    /// <summary>A saved change to the generated map (a dug or placed cell).</summary>
    [Serializable]
    public class CellChange { public int x, y; public byte original; public byte now; public int region; }

    /// <summary>
    /// Region 1 map: about 3 screens wide, surface in the middle, 3 sky layers up and 4 layers down
    /// (design v0.3: 좌우는 좁게, 위아래는 균형 있게). Generated from a fixed seed so saved digs line up.
    /// </summary>
    public class WorldGrid
    {
        public const int W = 60, H = 96, Surface = 58;
        public readonly Tile[,] tiles = new Tile[W, H];
        public readonly Subject[,] crystalSubject = new Subject[W, H];
        public readonly List<int[]> slimeSpawns = new List<int[]>();
        public readonly int spawnX = W / 2, spawnY = Surface + 1;

        /// <summary>Layer name for a y coordinate (shown on the HUD).</summary>
        public static string LayerName(int y)
        {
            if (y > Surface + 24) return "하늘섬";
            if (y > Surface + 12) return "공중 다리";
            if (y > Surface + 2) return "탑";
            if (y >= Surface - 1) return "지상";
            if (y >= 46) return "지하";
            if (y >= 32) return "돌층";
            if (y >= 16) return "동굴";
            return "심층";
        }

        /// <summary>
        /// Builds the map. seed fixes the terrain; daySeed + dominant decide crystal colours
        /// (70% the subject studied most today).
        /// </summary>
        public static WorldGrid Generate(int seed, int daySeed, Subject dominant, int region = 1)
        {
            var g = new WorldGrid();
            var r = new Random(seed);
            for (int x = 0; x < W; x++)
            {
                int surf = Surface + (int)Math.Round(Math.Sin(x * 0.21) * 1.2);
                for (int y = 0; y < H; y++)
                {
                    Tile t;
                    if (x == 0 || x == W - 1 || y == 0) t = Tile.Bedrock;
                    else if (y > surf) t = Tile.Air;
                    else if (y == surf) t = Tile.Grass;
                    else if (y >= 46) t = r.NextDouble() < 0.18 ? Tile.Clay : Tile.Dirt;
                    else if (y >= 16) t = Tile.Stone;
                    else t = Tile.Deep;
                    g.tiles[x, y] = t;
                }
            }
            // caves in the 동굴 layer and a few pockets above
            for (int c = 0; c < 9; c++) g.Carve(r, r.Next(4, W - 4), r.Next(17, 33), r.Next(30, 70));
            for (int c = 0; c < 4; c++) g.Carve(r, r.Next(4, W - 4), r.Next(34, 50), r.Next(8, 20));
            for (int c = 0; c < 4; c++) g.Carve(r, r.Next(4, W - 4), r.Next(3, 15), r.Next(15, 35));

            // ores
            if (region >= 2) g.Sprinkle(r, Tile.Iron, 46, 57, 0.045, Tile.Dirt, Tile.Clay);   // 망각의 성벽: iron near the surface
            g.Sprinkle(r, Tile.Copper, 46, 57, region >= 2 ? 0.02 : 0.05, Tile.Dirt, Tile.Clay);
            g.Sprinkle(r, Tile.Copper, 16, 45, 0.07, Tile.Stone);
            g.Sprinkle(r, Tile.Iron, 1, 30, 0.035, Tile.Stone, Tile.Deep);
            g.Sprinkle(r, Tile.Crystal, 1, 40, 0.03, Tile.Stone, Tile.Deep);

            // sky: platform rows every 3 tiles, two or three segments each, gold chest on the top islands
            for (int y = Surface + 4, row = 0; y < H - 3; y += 3, row++)
            {
                int segs = 2 + (row % 2);
                for (int s = 0; s < segs; s++)
                {
                    int len = r.Next(4, 8);
                    int x0 = 2 + (int)((W - 4 - len) * ((s + 0.5 + (row % 2) * 0.35) / (segs + 0.35)));
                    x0 = Math.Max(1, Math.Min(W - 1 - len, x0 + r.Next(-2, 3)));
                    for (int x = x0; x < x0 + len; x++) g.tiles[x, y] = Tile.Platform;
                    if (y > Surface + 12 && r.NextDouble() < 0.25) g.tiles[x0 + len / 2, y + 1] = Tile.Crystal;
                    if (y >= H - 8 && s == 0) g.tiles[x0 + 1, y + 1] = Tile.ChestGold;
                }
            }

            // chests resting on cave floors
            int wood = 0, iron = 0;
            for (int tries = 0; tries < 4000 && (wood < 7 || iron < 4); tries++)
            {
                int x = r.Next(2, W - 2), y = r.Next(2, Surface - 2);
                if (g.tiles[x, y] != Tile.Air || !g.Solid(x, y - 1)) continue;
                if (y >= 32 && wood < 7) { g.tiles[x, y] = Tile.ChestWood; wood++; }
                else if (y < 32 && iron < 4) { g.tiles[x, y] = Tile.ChestIron; iron++; }
            }

            // slime spawns: open air above solid ground, spread through all layers
            for (int tries = 0; tries < 6000 && g.slimeSpawns.Count < 16; tries++)
            {
                int x = r.Next(2, W - 2), y = r.Next(2, H - 2);
                if (Math.Abs(x - g.spawnX) < 6 && Math.Abs(y - g.spawnY) < 4) continue;
                if (g.slimeSpawns.Count < 11 && y >= Surface - 1) continue;   // most slimes live underground
                if (g.tiles[x, y] == Tile.Air && g.tiles[x, y + 1] == Tile.Air && g.Solid(x, y - 1)) g.slimeSpawns.Add(new[] { x, y });
            }

            // clear the spawn spot
            for (int y = g.spawnY; y < g.spawnY + 3; y++) g.tiles[g.spawnX, y] = Tile.Air;

            // crystal colours for today
            var dr = new Random(seed ^ daySeed);
            for (int x = 0; x < W; x++)
                for (int y = 0; y < H; y++)
                    g.crystalSubject[x, y] = dr.NextDouble() < 0.7 ? dominant : (Subject)dr.Next(0, SubjectInfo.Count);
            return g;
        }

        /// <summary>Applies saved digs for one region (region 0 in old saves means region 1).</summary>
        public void Apply(List<CellChange> changes, int region = 1)
        {
            foreach (var c in changes)
                if ((c.region == region || (c.region == 0 && region == 1)) && In(c.x, c.y)) tiles[c.x, c.y] = (Tile)c.now;
        }

        /// <summary>Boss arena: a closed room around the spawn point with three one-way platforms. Nothing can be dug.</summary>
        public static WorldGrid GenerateArena()
        {
            var g = new WorldGrid();
            for (int x = 0; x < W; x++)
                for (int y = 0; y < H; y++)
                    g.tiles[x, y] = (x >= ArenaLeft && x <= ArenaRight && y > Surface && y <= Surface + 14) ? Tile.Air : Tile.Bedrock;
            for (int x = ArenaLeft + 3; x <= ArenaLeft + 9; x++) g.tiles[x, Surface + 4] = Tile.Platform;
            for (int x = ArenaRight - 9; x <= ArenaRight - 3; x++) g.tiles[x, Surface + 4] = Tile.Platform;
            for (int x = W / 2 - 4; x <= W / 2 + 3; x++) g.tiles[x, Surface + 7] = Tile.Platform;
            return g;
        }

        public const int ArenaLeft = 12, ArenaRight = 47;

        /// <summary>Removes changes that should reset on a new week (ores and chests respawn, dug dirt stays).</summary>
        public static int ResetWeekly(List<CellChange> changes)
        {
            return changes.RemoveAll(c => Respawns((Tile)c.original));
        }

        /// <summary>True for tiles that come back every week.</summary>
        public static bool Respawns(Tile t)
        {
            return t == Tile.Copper || t == Tile.Iron || t == Tile.Crystal || IsChest(t);
        }

        /// <summary>Number of hits to break a tile with a pickaxe of the given tier (-1 = cannot break).</summary>
        public static int Hardness(Tile t, int pickTier)
        {
            int h;
            switch (t)
            {
                case Tile.Grass: case Tile.Dirt: case Tile.Clay: case Tile.Platform: h = 1; break;
                case Tile.Stone: h = 2; break;
                case Tile.Copper: case Tile.Crystal: case Tile.Deep: h = 3; break;
                case Tile.Iron: h = 4; break;
                default: return -1;
            }
            return Math.Max(1, h - pickTier);
        }

        /// <summary>Material dropped when a tile breaks (null = nothing).</summary>
        public string DropOf(int x, int y)
        {
            switch (tiles[x, y])
            {
                case Tile.Grass: case Tile.Dirt: return "dirt";
                case Tile.Clay: return "clay";
                case Tile.Stone: case Tile.Deep: return "stone";
                case Tile.Copper: return "copper";
                case Tile.Iron: return "iron";
                case Tile.Crystal: return SubjectInfo.CrystalId(crystalSubject[x, y]);
                default: return null;
            }
        }

        /// <summary>True for chest tiles.</summary>
        public static bool IsChest(Tile t) { return t == Tile.ChestWood || t == Tile.ChestIron || t == Tile.ChestGold; }

        /// <summary>True when the cell blocks movement. Outside the map counts as solid.</summary>
        public bool Solid(int x, int y)
        {
            if (!In(x, y)) return true;
            var t = tiles[x, y];
            return t != Tile.Air && !IsChest(t);
        }

        /// <summary>Solid for sideways and upward movement: one-way platforms let bodies pass.</summary>
        public bool SolidNoPlatform(int x, int y)
        {
            return Solid(x, y) && (!In(x, y) || tiles[x, y] != Tile.Platform);
        }

        /// <summary>Bounds check.</summary>
        public bool In(int x, int y) { return x >= 0 && y >= 0 && x < W && y < H; }

        void Carve(Random r, int x, int y, int steps)
        {
            for (int i = 0; i < steps; i++)
            {
                for (int dx = -1; dx <= 1; dx++)
                    for (int dy = -1; dy <= 0; dy++)
                    {
                        int cx = x + dx, cy = y + dy;
                        if (cx > 0 && cx < W - 1 && cy > 1 && cy < Surface - 3) tiles[cx, cy] = Tile.Air;
                    }
                x += r.Next(-1, 2); y += r.Next(-1, 2);
                x = Math.Max(2, Math.Min(W - 3, x)); y = Math.Max(3, Math.Min(Surface - 4, y));
            }
        }

        void Sprinkle(Random r, Tile ore, int y0, int y1, double p, params Tile[] into)
        {
            for (int x = 1; x < W - 1; x++)
                for (int y = y0; y <= y1; y++)
                    if (Array.IndexOf(into, tiles[x, y]) >= 0 && r.NextDouble() < p)
                    {
                        tiles[x, y] = ore;
                        if (r.NextDouble() < 0.5 && x + 1 < W - 1 && Array.IndexOf(into, tiles[x + 1, y]) >= 0) tiles[x + 1, y] = ore;
                    }
        }
    }

    /// <summary>Axis-aligned body with simple tile collisions. (x, y) is the bottom centre.</summary>
    public class Body
    {
        public float x, y, vx, vy, w, h;
        public bool grounded;
        public bool dropThrough;   // set while "down" is held to fall through one-way platforms

        /// <summary>Creates a body of the given size at a position.</summary>
        public Body(float x, float y, float w, float h) { this.x = x; this.y = y; this.w = w; this.h = h; }

        /// <summary>Integrates gravity and velocity, resolving collisions one axis at a time.</summary>
        public void Step(float dt, WorldGrid g, float gravity = 38f, float maxFall = 20f)
        {
            vy = Math.Max(-maxFall, vy - gravity * dt);
            MoveX(vx * dt, g);
            grounded = false;
            MoveY(vy * dt, g);
        }

        /// <summary>True if this body overlaps another.</summary>
        public bool Overlaps(Body o)
        {
            return Math.Abs(x - o.x) * 2 < (w + o.w) && y < o.y + o.h && o.y < y + h;
        }

        void MoveX(float d, WorldGrid g)
        {
            x += d;
            int y0 = (int)Math.Floor(y + 0.01f), y1 = (int)Math.Floor(y + h - 0.01f);
            if (d > 0)
            {
                int cx = (int)Math.Floor(x + w / 2);
                for (int ty = y0; ty <= y1; ty++) if (g.SolidNoPlatform(cx, ty)) { x = cx - w / 2 - 0.001f; vx = 0; break; }
            }
            else if (d < 0)
            {
                int cx = (int)Math.Floor(x - w / 2);
                for (int ty = y0; ty <= y1; ty++) if (g.SolidNoPlatform(cx, ty)) { x = cx + 1 + w / 2 + 0.001f; vx = 0; break; }
            }
        }

        void MoveY(float d, WorldGrid g)
        {
            float prevY = y;
            y += d;
            int x0 = (int)Math.Floor(x - w / 2 + 0.01f), x1 = (int)Math.Floor(x + w / 2 - 0.01f);
            if (d < 0)
            {
                int cy = (int)Math.Floor(y);
                for (int tx = x0; tx <= x1; tx++)
                {
                    bool hit = g.SolidNoPlatform(tx, cy) || (g.Solid(tx, cy) && prevY >= cy + 1 - 0.001f && !dropThrough);
                    if (hit) { y = cy + 1; vy = 0; grounded = true; break; }
                }
            }
            else if (d > 0)
            {
                int cy = (int)Math.Floor(y + h);
                for (int tx = x0; tx <= x1; tx++) if (g.SolidNoPlatform(tx, cy)) { y = cy - h - 0.001f; vy = 0; break; }
            }
        }
    }

    /// <summary>Loot tables for chests (deterministic given the Random).</summary>
    public static class Loot
    {
        /// <summary>Rolls a chest's contents into the given list of (material, count).</summary>
        public static void Roll(Tile chest, Random r, Subject dominant, List<KeyValuePair<string, int>> into)
        {
            switch (chest)
            {
                case Tile.ChestWood:
                    into.Add(new KeyValuePair<string, int>("copper", r.Next(2, 5)));
                    into.Add(new KeyValuePair<string, int>("gel", r.Next(1, 3)));
                    break;
                case Tile.ChestIron:
                    into.Add(new KeyValuePair<string, int>("copper", r.Next(4, 7)));
                    into.Add(new KeyValuePair<string, int>("iron", r.Next(1, 3)));
                    into.Add(new KeyValuePair<string, int>(SubjectInfo.CrystalId(dominant), 1));
                    break;
                case Tile.ChestGold:
                    into.Add(new KeyValuePair<string, int>("iron", r.Next(2, 4)));
                    into.Add(new KeyValuePair<string, int>(SubjectInfo.CrystalId(dominant), 2));
                    into.Add(new KeyValuePair<string, int>("boss_essence", 1));
                    break;
            }
        }
    }
}
