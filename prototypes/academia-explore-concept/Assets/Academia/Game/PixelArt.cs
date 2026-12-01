// PROTOTYPE - NOT FOR PRODUCTION
// Placeholder pixel art drawn in code so the prototype runs with no imported assets.
// Swap these for SPUM / hand-made sprites later.
using System;
using System.Collections.Generic;
using Academia.Core;
using UnityEngine;

namespace Academia.Game
{
    public static class PixelArt
    {
        public const int PPU = 16;

        class Canvas
        {
            public readonly int w, h; public readonly Color32[] px;
            public Canvas(int w, int h) { this.w = w; this.h = h; px = new Color32[w * h]; }
            public void Set(int x, int y, Color32 c) { if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c; }
            public Color32 Get(int x, int y) { return (x >= 0 && y >= 0 && x < w && y < h) ? px[y * w + x] : new Color32(0, 0, 0, 0); }
            public void Fill(int x, int y, int fw, int fh, Color32 c) { for (int i = x; i < x + fw; i++) for (int j = y; j < y + fh; j++) Set(i, j, c); }
            public void Ellipse(float cx, float cy, float rx, float ry, Color32 c)
            {
                for (int x = 0; x < w; x++) for (int y = 0; y < h; y++)
                {
                    float dx = (x + 0.5f - cx) / rx, dy = (y + 0.5f - cy) / ry;
                    if (dx * dx + dy * dy <= 1f) Set(x, y, c);
                }
            }
            public void Outline(Color32 c)
            {
                var copy = (Color32[])px.Clone();
                for (int x = 0; x < w; x++) for (int y = 0; y < h; y++)
                {
                    if (copy[y * w + x].a != 0) continue;
                    bool near = false;
                    for (int d = 0; d < 4 && !near; d++)
                    {
                        int nx = x + (d == 0 ? 1 : d == 1 ? -1 : 0), ny = y + (d == 2 ? 1 : d == 3 ? -1 : 0);
                        if (nx >= 0 && ny >= 0 && nx < w && ny < h && copy[ny * w + nx].a != 0) near = true;
                    }
                    if (near) px[y * w + x] = c;
                }
            }
            public Sprite ToSprite(Vector2 pivot)
            {
                var t = new Texture2D(w, h, TextureFormat.RGBA32, false) { filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp };
                t.SetPixels32(px); t.Apply();
                return Sprite.Create(t, new Rect(0, 0, w, h), pivot, PPU);
            }
        }

        static Color32 C(int rgb, byte a = 255) { return new Color32((byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb, a); }
        static Color32 Shade(Color32 c, float f) { return new Color32((byte)Mathf.Clamp(c.r * f, 0, 255), (byte)Mathf.Clamp(c.g * f, 0, 255), (byte)Mathf.Clamp(c.b * f, 0, 255), c.a); }
        static float Hash(int x, int y, int s) { unchecked { int h = x * 374761393 + y * 668265263 + s * 982451653; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) & 0xFFFF) / 65535f; } }

        static readonly Color32 Ink = C(0x141428);

        /// <summary>A 16x16 terrain tile sprite.</summary>
        public static Sprite TileSprite(Tile t, int subjectRgb = 0x3D8BFF, int region = 1)
        {
            var c = new Canvas(16, 16);
            int seed = (int)t * 31 + 7;
            // region palette: 1 = 캠퍼스 지하수로 (brown/grey), 2 = 망각의 성벽 (sand/rust)
            bool r2 = region >= 2;
            var dirt = C(r2 ? 0xB08A50 : 0x6B4A2E); var grass = C(r2 ? 0xB8A642 : 0x3FAE5A); var grassHi = C(r2 ? 0xE0CC6A : 0x6CD47E);
            var stone = C(r2 ? 0x8A7461 : 0x5B6275); var stoneK = C(r2 ? 0x6E5B4A : 0x464C5C);
            var deep = C(r2 ? 0x4A3238 : 0x2E2A44); var deepK = C(r2 ? 0x37252A : 0x221F33);
            switch (t)
            {
                case Tile.Grass: Noise(c, dirt, seed, 0.18f); c.Fill(0, 12, 16, 4, grass); for (int x = 0; x < 16; x += 3) c.Set(x, 11, grass); c.Fill(0, 15, 16, 1, grassHi); break;
                case Tile.Dirt: Noise(c, dirt, seed, 0.18f); break;
                case Tile.Clay: Noise(c, C(r2 ? 0xC46A3A : 0xB0643C), seed, 0.15f); for (int y = 3; y < 16; y += 5) c.Fill(0, y, 16, 1, C(0x9A5432)); break;
                case Tile.Stone: Noise(c, stone, seed, 0.14f); Cracks(c, seed, stoneK); break;
                case Tile.Deep: Noise(c, deep, seed, 0.18f); Cracks(c, seed, deepK); break;
                case Tile.Bedrock: Noise(c, C(0x15131E), seed, 0.35f); break;
                case Tile.Copper: Noise(c, stone, seed, 0.14f); Gems(c, seed, C(0xE08A3C), C(0xFFC27A)); break;
                case Tile.Iron: Noise(c, r2 ? dirt : deep, seed, 0.14f); Gems(c, seed, C(0xC9CED8), C(0xFFFFFF)); break;
                case Tile.Crystal:
                    Noise(c, C(0x3A3550), seed, 0.14f);
                    var cc = C(subjectRgb); var hi = Shade(cc, 1.5f);
                    for (int i = 0; i < 3; i++) { int x = 3 + i * 4, hgt = 6 + (i % 2) * 4; c.Fill(x, 2, 3, hgt, cc); c.Fill(x + 1, 2 + hgt, 1, 2, cc); c.Fill(x, 4, 1, hgt - 3, hi); }
                    break;
                case Tile.Platform: c.Fill(0, 10, 16, 6, C(0x9B6A3C)); c.Fill(0, 15, 16, 1, C(0xC9925A)); c.Fill(0, 10, 16, 1, C(0x5E3E22)); c.Fill(4, 10, 1, 6, C(0x5E3E22)); c.Fill(12, 10, 1, 6, C(0x5E3E22)); break;
                case Tile.ChestWood: Chest(c, C(0x9B5E2E), C(0xF2C14E)); break;
                case Tile.ChestIron: Chest(c, C(0x7D8696), C(0x45E0FF)); break;
                case Tile.ChestGold: Chest(c, C(0xE8B83A), C(0xFFFFFF)); break;
            }
            return c.ToSprite(new Vector2(0.5f, 0.5f));
        }

        static void Noise(Canvas c, Color32 baseC, int seed, float amt)
        {
            for (int x = 0; x < c.w; x++) for (int y = 0; y < c.h; y++)
                c.Set(x, y, Shade(baseC, 1f - amt + Hash(x / 2, y / 2, seed) * amt * 2f));
        }
        static void Cracks(Canvas c, int seed, Color32 col)
        {
            int x = (int)(Hash(1, 2, seed) * 12) + 2, y = 3;
            for (int i = 0; i < 6; i++) { c.Set(x, y, col); x += Hash(i, 9, seed) > 0.5f ? 1 : -1; y += 1; }
        }
        static void Gems(Canvas c, int seed, Color32 col, Color32 hi)
        {
            for (int i = 0; i < 4; i++)
            {
                int x = (int)(Hash(i, 1, seed) * 12) + 1, y = (int)(Hash(i, 2, seed) * 12) + 1;
                c.Fill(x, y, 3, 2, col); c.Set(x, y + 1, hi);
            }
        }
        static void Chest(Canvas c, Color32 body, Color32 latch)
        {
            c.Fill(2, 1, 12, 7, body); c.Fill(2, 8, 12, 4, Shade(body, 1.2f)); c.Fill(2, 8, 12, 1, Shade(body, 0.6f));
            c.Fill(7, 6, 2, 3, latch); c.Outline(Ink);
        }

        /// <summary>The player: long brown hair, cyan visor, navy blazer, red tie (pivot at the feet).</summary>
        public static Sprite Player(int frame)
        {
            var c = new Canvas(18, 26);
            var hair = C(0x7A4A2A); var skin = C(0xFFD9B8); var navy = C(0x23305E); var pants = C(0x1C2238);
            int lift = frame == 1 ? 1 : 0;
            c.Fill(5 + lift, 1, 2, 2, C(0x2A2A3A)); c.Fill(10 - lift, 1, 2, 2, C(0x2A2A3A));
            c.Fill(5 + lift, 3, 2, 4, pants); c.Fill(10 - lift, 3, 2, 4, pants);
            c.Fill(4, 7, 9, 7, navy); c.Fill(7, 8, 3, 6, C(0xE8EEF5)); c.Fill(8, 9, 1, 4, C(0xE04848));
            c.Fill(3, 8, 1, 5, navy); c.Fill(13, 8, 1, 5, navy); c.Set(3, 8, skin); c.Set(13, 8, skin);
            c.Fill(3, 12, 11, 10, hair);
            c.Fill(5, 14, 7, 7, skin);
            c.Fill(4, 19, 9, 3, hair); c.Fill(3, 22, 11, 2, hair); c.Fill(6, 23, 4, 1, C(0xA0683C));
            c.Fill(10, 16, 1, 2, Ink); c.Fill(5, 16, 4, 2, C(0x35E0FF)); c.Set(5, 17, C(0xB8F6FF));
            c.Set(8, 15, C(0xD46A7A));
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 1f / 26f));
        }

        /// <summary>A noise slime in a subject colour (pivot at the bottom).</summary>
        public static Sprite Slime(int rgb, bool squash)
        {
            var c = new Canvas(14, 11);
            var col = C(rgb, 235);
            if (squash) c.Ellipse(7, 3.5f, 6, 3.4f, col); else c.Ellipse(7, 4.5f, 5.2f, 4.4f, col);
            c.Fill(4, squash ? 4 : 5, 2, 2, C(0xFFFFFF)); c.Set(5, squash ? 4 : 5, Ink);
            c.Fill(8, squash ? 4 : 5, 2, 2, C(0xFFFFFF)); c.Set(9, squash ? 4 : 5, Ink);
            c.Set(4, squash ? 6 : 8, Shade(col, 1.6f)); c.Set(5, squash ? 6 : 8, Shade(col, 1.6f));
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 1f / 11f));
        }

        /// <summary>The partner drone that floats beside the player.</summary>
        public static Sprite Drone()
        {
            var c = new Canvas(12, 9);
            c.Ellipse(6, 4.5f, 5, 3.5f, C(0xAEB6C6)); c.Fill(3, 4, 6, 2, C(0x1C2238)); c.Fill(4, 4, 2, 2, C(0x45E0FF)); c.Fill(7, 4, 1, 2, C(0x45E0FF));
            c.Fill(5, 8, 2, 1, C(0xFF5A5A));
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 0.5f));
        }

        /// <summary>
        /// Boss sprites (pivot at the bottom). kind 0 = 폰 유혹 킹 (weekly), 1 = 첫 관문의 감시자 (region 1),
        /// 2 = 망각의 성벽 크로노스 (region 2). Every boss has the shared glowing red core.
        /// </summary>
        public static Sprite Boss(int kind, bool open)
        {
            var c = new Canvas(46, 44);
            var red = C(0xFF3B4E); var redHi = C(0xFFB0B8);
            if (kind == 0)
            {
                c.Fill(9, 4, 28, 36, C(0x22253A)); c.Fill(12, 9, 22, 26, open ? C(0xFF5A6A) : C(0x2DB8E8));
                c.Fill(15, 22, 4, 3, Ink); c.Fill(27, 22, 4, 3, Ink); c.Fill(17, 15, 12, 2, Ink); c.Set(16, 16, Ink); c.Set(29, 16, Ink);
                c.Fill(20, 5, 6, 2, C(0x555A70));
                c.Fill(11, 40, 24, 3, C(0xF2C14E)); for (int i = 0; i < 4; i++) c.Fill(12 + i * 6, 43, 3, 1, C(0xF2C14E));
                c.Ellipse(37, 34, 5, 5, red); c.Fill(36, 33, 2, 2, C(0xFFFFFF));
                c.Fill(13, 0, 4, 4, C(0x22253A)); c.Fill(29, 0, 4, 4, C(0x22253A));
            }
            else if (kind == 1)
            {
                c.Ellipse(23, 19, 20, 17, C(0x3A3F5A)); c.Ellipse(23, 19, 17, 14, C(0x4C5275));
                c.Fill(6, 33, 5, 8, C(0x3A3F5A)); c.Fill(35, 33, 5, 8, C(0x3A3F5A));
                c.Ellipse(23, 20, 11, open ? 9 : 3, C(0xF4F1E8));
                c.Ellipse(23, 20, 5, open ? 5 : 2, red); c.Fill(21, 21, 2, 2, redHi);
                c.Fill(8, 0, 6, 4, C(0x2A2E44)); c.Fill(32, 0, 6, 4, C(0x2A2E44));
            }
            else
            {
                c.Fill(8, 0, 30, 4, C(0x8A5A2A)); c.Fill(8, 40, 30, 4, C(0x8A5A2A));
                for (int y = 4; y < 40; y++) { int half = 4 + (int)(Math.Abs(y - 22) * 0.7f); c.Fill(23 - half, y, half * 2, 1, C(0xD9B56A)); }
                c.Fill(10, 4, 3, 36, C(0x6B4520)); c.Fill(33, 4, 3, 36, C(0x6B4520));
                c.Ellipse(23, 22, 8, 8, C(0xF4F1E8)); c.Ellipse(23, 22, open ? 5 : 3, open ? 5 : 3, red);
                c.Fill(23, 22, 1, 6, Ink); c.Fill(23, 22, 5, 1, Ink);
            }
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 1f / 44f));
        }

        /// <summary>A shockwave puff that runs along the arena floor.</summary>
        public static Sprite Shock()
        {
            var c = new Canvas(12, 10);
            c.Ellipse(6, 3, 5.5f, 3.5f, C(0xFF7A3D, 220)); c.Ellipse(6, 3, 3, 2, C(0xFFE07A, 240));
            return c.ToSprite(new Vector2(0.5f, 0f));
        }

        /// <summary>A crack overlay used while a tile is being mined.</summary>
        public static Sprite Crack()
        {
            var c = new Canvas(16, 16); var k = C(0x000000, 170);
            int[] path = { 8, 9, 7, 10, 6, 11, 5, 12, 9, 6, 10, 5, 11, 4, 7, 3 };
            for (int i = 0; i < path.Length - 1; i += 2) c.Set(path[i], path[i + 1], k);
            c.Fill(7, 7, 2, 2, k);
            return c.ToSprite(new Vector2(0.5f, 0.5f));
        }

        // ---------- top-down maps (town, field, boss hall) ----------

        /// <summary>
        /// A 16x16 top-down map cell. style 0 = green grass (town, 1지역 숲길), 1 = sand (2지역), 2 = stone hall (boss).
        /// For the gate (Stairs): locked = closed until the way is clear, bossGate = the red boss door.
        /// </summary>
        public static Sprite MapSprite(DTile t, int subjectRgb, int style, bool locked = false, bool bossGate = false, int variant = 0)
        {
            var c = new Canvas(16, 16);
            int seed = (int)t * 31 + 11 + variant * 7;
            var grass = C(style == 1 ? 0xC8A86A : 0x76B04E); var grassD = C(style == 1 ? 0xB08F52 : 0x5E9A3E); var grassL = C(style == 1 ? 0xE6CC90 : 0xA8D872);
            // ground under everything except walls and water
            if (style == 2) { Noise(c, C(0x6A6E7C), seed, 0.06f); c.Fill(0, 0, 16, 1, C(0x4E5260)); c.Fill(0, 0, 1, 16, C(0x4E5260)); if (Hash(1, 1, variant) > 0.6f) c.Set(5, 9, C(0x4E5260)); }
            else
            {
                Noise(c, Hash(variant, 3, 1) > 0.7f ? grassD : grass, seed, 0.05f);
                for (int i = 0; i < 3; i++) { int x = (int)(Hash(i, variant, 5) * 15), y = (int)(Hash(variant, i, 6) * 15); c.Set(x, y, grassL); c.Set(x, y + 1, Shade(grass, 0.85f)); }
            }
            switch (t)
            {
                case DTile.Path:
                    Noise(c, C(style == 1 ? 0xE2C48A : 0xC9A46A), seed, 0.07f);
                    for (int i = 0; i < 3; i++) c.Fill((int)(Hash(i, 8, variant) * 14), (int)(Hash(8, i, variant) * 14), 2, 1, C(0xA88450));
                    break;
                case DTile.Flower:
                    { var fc = new[] { C(0xFF8FB0), C(0xFFE07A), C(0xFFFFFF), C(0xB89CFF) }; for (int i = 0; i < 3; i++) { int x = 2 + (int)(Hash(i, 2, variant) * 11), y = 2 + (int)(Hash(2, i, variant) * 11); c.Set(x, y, fc[(i + variant) % 4]); c.Set(x + 1, y, fc[(i + variant) % 4]); c.Set(x, y - 1, C(0x3E7A2E)); } }
                    break;
                case DTile.Tree:
                    {
                        var dk = C(style == 1 ? 0x6E7A3A : 0x2E6B3A); var md = C(style == 1 ? 0x8A9A48 : 0x3F8A4A); var lt = C(style == 1 ? 0xA8B85A : 0x5BAA5E);
                        c.Fill(7, 0, 2, 3, C(0x6B4520));
                        for (int row = 0; row < 3; row++) { int y = 2 + row * 4, half = 7 - row * 2; c.Fill(8 - half, y, half * 2, 5, row == 0 ? dk : md); c.Fill(8 - half + 1, y + 3, half * 2 - 3, 1, lt); }
                        c.Fill(7, 14, 2, 2, md);
                        if (variant % 5 == 0) { for (int x = 0; x < 16; x++) for (int y = 2; y < 16; y++) { var px = c.Get(x, y); if (px.Equals(md)) c.Set(x, y, C(0x9A5A5A)); } }
                        c.Outline(Ink);
                    }
                    break;
                case DTile.Fence:
                    c.Fill(0, 6, 16, 2, C(0x9B6A3C)); c.Fill(0, 10, 16, 2, C(0x9B6A3C)); c.Fill(2, 3, 2, 11, C(0x7A4E28)); c.Fill(11, 3, 2, 11, C(0x7A4E28));
                    break;
                case DTile.Wall:
                    Noise(c, C(0x3A3E4C), seed, 0.08f);
                    for (int y = 0; y < 16; y += 4) c.Fill(0, y, 16, 1, C(0x2A2D38));
                    for (int y = 0, k = 0; y < 16; y += 4, k++) for (int x = (k % 2) * 4; x < 16; x += 8) c.Fill(x, y, 1, 4, C(0x2A2D38));
                    c.Fill(0, 15, 16, 1, C(0x5A5E70));
                    break;
                case DTile.Water:
                    Noise(c, C(style == 1 ? 0x4E9A9A : 0x5DB3B0), seed, 0.04f);
                    for (int i = 0; i < 3; i++) { int x = (int)(Hash(i, 3, variant) * 10) + 1, y = 3 + i * 5; c.Fill(x, y, 4, 1, C(0xB8F0E8)); }
                    break;
                case DTile.Bush:
                    c.Ellipse(8, 7.5f, 7, 6.5f, C(style == 1 ? 0x7A8A3A : 0x3F8A4A)); c.Ellipse(6, 9, 3.5f, 3, C(style == 1 ? 0x9AAA4A : 0x5BAA5E));
                    c.Set(10, 6, C(0xFF6A8A)); c.Set(4, 5, C(0xFFE07A)); c.Outline(Ink);
                    break;
                case DTile.Rock: Boulder(c, C(0x9AA0AE), null, seed); break;
                case DTile.Copper: Boulder(c, C(0x8A90A0), C(0xE08A3C), seed); break;
                case DTile.Iron: Boulder(c, C(0x6A7084), C(0xE6EAF2), seed); break;
                case DTile.Crystal:
                    { var cc = C(subjectRgb); var hi = Shade(cc, 1.5f);
                      c.Fill(3, 3, 3, 7, cc); c.Fill(7, 3, 3, 10, cc); c.Fill(11, 3, 3, 6, cc); c.Fill(7, 5, 1, 7, hi); c.Fill(3, 4, 1, 5, hi);
                      c.Fill(2, 2, 13, 1, C(0x3A3550)); c.Outline(Ink); }
                    break;
                case DTile.ChestWood: Chest(c, C(0xB0703A), C(0xF2C14E)); break;
                case DTile.ChestIron: Chest(c, C(0x7D8696), C(0x45E0FF)); break;
                case DTile.ChestGold: Chest(c, C(0xE8B83A), C(0xFFFFFF)); break;
                case DTile.Stairs:
                    if (bossGate) { c.Fill(2, 1, 12, 14, C(0x2A0A14)); c.Ellipse(8, 8, 5, 6, C(0xFF3B4E)); c.Ellipse(8, 8, 3, 4, C(0x5A0A1A)); c.Outline(Ink); break; }
                    // portal ring home
                    c.Fill(1, 1, 14, 14, C(0x7A6A58)); c.Fill(2, 2, 12, 12, C(0x8E7E6A));
                    c.Ellipse(8, 8, 6, 6, locked ? C(0x6A6A70) : C(0xFFF2B0)); c.Ellipse(8, 8, 4, 4, locked ? C(0x4A4A50) : C(0xFFFFFF)); c.Ellipse(8, 8, 2.5f, 2.5f, locked ? C(0x3A3A40) : C(0xFFE07A));
                    break;
                case DTile.Block: break;
            }
            return c.ToSprite(new Vector2(0.5f, 0.5f));
        }

        /// <summary>The student's house: cozy cottage, 5x4 cells plus roof (pivot bottom-left).</summary>
        public static Sprite House()
        {
            var c = new Canvas(80, 84);
            c.Fill(2, 0, 76, 46, C(0xF2E2C0)); c.Fill(2, 0, 76, 3, C(0xC9B08A));
            for (int x = 2; x < 78; x += 6) c.Fill(x, 3, 1, 43, C(0xE0CCA4));
            c.Fill(33, 0, 14, 26, C(0x8A5A30)); c.Fill(35, 2, 10, 22, C(0xA06A3A)); c.Set(42, 12, C(0xF2C14E)); c.Set(43, 12, C(0xF2C14E));
            foreach (int wx in new[] { 10, 56 }) { c.Fill(wx, 18, 14, 14, C(0x6B4520)); c.Fill(wx + 2, 20, 10, 10, C(0x9FE0FF)); c.Fill(wx + 6, 20, 2, 10, C(0x6B4520)); c.Fill(wx + 2, 24, 10, 2, C(0x6B4520)); c.Fill(wx, 16, 14, 2, C(0x7CC060)); c.Set(wx + 3, 17, C(0xFF8FB0)); c.Set(wx + 9, 17, C(0xFFE07A)); }
            for (int y = 46; y < 80; y++) { int inset = (y - 46) * 38 / 34; c.Fill(inset, y, 80 - inset * 2, 1, (y / 4) % 2 == 0 ? C(0xC0504A) : C(0xA8403C)); }
            c.Fill(56, 62, 8, 18, C(0x8A7A70)); c.Fill(55, 78, 10, 3, C(0x6A5A50));
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0f, 0f));
        }

        /// <summary>스터디코드 연구소: stone and teal fantasy workshop with a glowing crystal (pivot bottom-left).</summary>
        public static Sprite Lab()
        {
            var c = new Canvas(96, 92);
            c.Fill(2, 0, 92, 50, C(0xB8C0CC)); for (int y = 0; y < 50; y += 6) c.Fill(2, y, 92, 1, C(0x9AA2B0));
            c.Fill(40, 0, 16, 30, C(0x2E5E6E)); c.Fill(42, 2, 12, 26, C(0x3E8A9A)); c.Fill(47, 2, 2, 26, C(0x2E5E6E));
            foreach (int wx in new[] { 10, 70 }) { c.Fill(wx, 18, 16, 18, C(0x2E5E6E)); c.Fill(wx + 2, 20, 12, 14, C(0x9FF4FF)); c.Fill(wx + 2, 26, 12, 1, C(0x2E5E6E)); }
            for (int y = 50; y < 76; y++) { int inset = (y - 50) * 30 / 26; c.Fill(inset, y, 96 - inset * 2, 1, (y / 3) % 2 == 0 ? C(0x2E7A8A) : C(0x256A78)); }
            c.Fill(44, 76, 8, 6, C(0x8A93A6)); c.Fill(45, 82, 6, 8, C(0x35E0FF)); c.Fill(47, 84, 2, 5, C(0xC8FAFF)); c.Fill(46, 90, 4, 2, C(0x35E0FF));
            c.Fill(30, 38, 36, 8, C(0x6B4520)); c.Fill(31, 39, 34, 6, C(0xE8C890));
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0f, 0f));
        }

        /// <summary>
        /// A person (pivot at the feet). kind 0 = master 차이안 (white coat, teal hair, glasses), 1 = villager, 2 = apprentice,
        /// 3 = woodcutter, 4 = merchant.
        /// </summary>
        public static Sprite Npc(int kind)
        {
            int[] hair = { 0x2FB8B0, 0xE8A040, 0x8A5AD0, 0x5A3A20, 0xD04A6A };
            int[] cloth = { 0xF4F6FA, 0x6FA84A, 0x3A5AC0, 0xB0402A, 0x8A6A3A };
            var c = new Canvas(16, 24);
            var skin = C(0xFFD9B8); var h = C(hair[kind % 5]); var cl = C(cloth[kind % 5]);
            c.Fill(5, 0, 2, 3, C(0x2A2A3A)); c.Fill(9, 0, 2, 3, C(0x2A2A3A));
            c.Fill(4, 3, 8, 8, cl); if (kind == 0) { c.Fill(7, 4, 2, 7, C(0x35C8F0)); c.Fill(3, 3, 1, 7, cl); c.Fill(12, 3, 1, 7, cl); }
            c.Fill(3, 5, 1, 4, skin); c.Fill(12, 5, 1, 4, skin);
            c.Fill(4, 11, 8, 8, skin); c.Fill(3, 16, 10, 5, h); c.Fill(3, 12, 2, 5, h); c.Fill(11, 12, 2, 5, h);
            c.Fill(6, 13, 1, 2, Ink); c.Fill(9, 13, 1, 2, Ink);
            if (kind == 0) { c.Fill(5, 13, 3, 1, C(0x35E0FF)); c.Fill(8, 13, 3, 1, C(0x35E0FF)); }
            if (kind == 3) c.Fill(3, 20, 10, 2, C(0xC04A3A));
            if (kind == 4) { c.Fill(2, 20, 12, 1, C(0x8A6A3A)); c.Fill(4, 21, 8, 2, C(0x8A6A3A)); }
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 1f / 24f));
        }

        /// <summary>A campfire on a stone ring (two frames).</summary>
        public static Sprite Campfire(int frame)
        {
            var c = new Canvas(16, 20);
            c.Ellipse(8, 4, 7, 3.5f, C(0x6A6A70)); c.Ellipse(8, 4.5f, 5, 2.4f, C(0x3A2A22));
            c.Fill(4, 4, 8, 2, C(0x8A5A30));
            int f = frame % 2;
            c.Ellipse(8, 9 + f, 4, 5 + f, C(0xFF8A2A)); c.Ellipse(8 - f, 9, 2.5f, 3.5f, C(0xFFD24A)); c.Ellipse(8, 8, 1.2f, 2, C(0xFFFFFF));
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 0.15f));
        }

        /// <summary>The expedition start circle in town (glows).</summary>
        public static Sprite StartCircle(bool glow)
        {
            var c = new Canvas(32, 32);
            c.Fill(0, 0, 32, 32, C(0x9A7A52)); c.Fill(1, 1, 30, 30, C(0xB08E62));
            c.Ellipse(16, 16, 13, 13, C(0x5A4A3A)); c.Ellipse(16, 16, 11, 11, glow ? C(0xFFF2B0) : C(0xD8C890)); c.Ellipse(16, 16, 8, 8, C(0x7A6A58)); c.Ellipse(16, 16, 6, 6, glow ? C(0xFFFFFF) : C(0xE8DCB0));
            return c.ToSprite(new Vector2(0.5f, 0.5f));
        }

        /// <summary>A stone altar with a floating gem (bonus choice).</summary>
        public static Sprite Altar(bool used)
        {
            var c = new Canvas(16, 22);
            c.Fill(2, 0, 12, 4, C(0x6A6E7C)); c.Fill(4, 4, 8, 6, C(0x8A8E9C)); c.Fill(3, 10, 10, 2, C(0x6A6E7C));
            if (!used) { c.Fill(6, 14, 4, 5, C(0x35E0FF)); c.Fill(7, 13, 2, 7, C(0x35E0FF)); c.Fill(7, 15, 1, 3, C(0xC8FAFF)); }
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 1f / 22f));
        }

        // ---------- field monsters (pivot at the bottom) ----------

        /// <summary>졸음 박쥐: sleepy purple bat, wings up/down.</summary>
        public static Sprite Bat(int frame)
        {
            var c = new Canvas(18, 12); var body = C(0x6A4A9A); var wing = C(0x4A3478);
            c.Ellipse(9, 6, 3.5f, 3.5f, body);
            if (frame % 2 == 0) { c.Fill(1, 6, 5, 2, wing); c.Fill(0, 8, 3, 2, wing); c.Fill(12, 6, 5, 2, wing); c.Fill(15, 8, 3, 2, wing); }
            else { c.Fill(1, 4, 5, 2, wing); c.Fill(0, 2, 3, 2, wing); c.Fill(12, 4, 5, 2, wing); c.Fill(15, 2, 3, 2, wing); }
            c.Fill(7, 6, 2, 1, C(0xFFE07A)); c.Fill(10, 6, 2, 1, C(0xFFE07A));   // half-closed sleepy eyes
            c.Fill(7, 9, 1, 2, body); c.Fill(10, 9, 1, 2, body);
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 0f));
        }

        /// <summary>미루기 버섯: lazy mushroom that puffs spores (puff = cap squashed).</summary>
        public static Sprite Mushroom(bool puff)
        {
            var c = new Canvas(16, 16);
            c.Fill(5, 0, 6, 6, C(0xF2E2C0)); c.Fill(6, 2, 1, 2, Ink); c.Fill(9, 2, 1, 2, Ink); c.Fill(7, 1, 2, 1, C(0xC9B08A));
            int top = puff ? 10 : 12;
            c.Ellipse(8, puff ? 7.5f : 8.5f, 7.5f, puff ? 3.5f : 4.5f, C(0xC0504A));
            c.Fill(4, top - 3, 2, 2, C(0xFFF2E0)); c.Fill(10, top - 2, 2, 2, C(0xFFF2E0)); c.Fill(7, top - 1, 2, 1, C(0xFFF2E0));
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 0f));
        }

        /// <summary>알림 벌: notification bee with a red badge; flash = about to dash.</summary>
        public static Sprite Bee(int frame, bool flash)
        {
            var c = new Canvas(16, 14);
            var y = flash ? C(0xFFFFFF) : C(0xFFC83A);
            c.Ellipse(8, 6, 5, 4, y); c.Fill(6, 3, 1, 6, Ink); c.Fill(9, 3, 1, 6, Ink);
            var w = C(0xD8F4FF, 220);
            if (frame % 2 == 0) { c.Ellipse(5, 11, 3, 2, w); c.Ellipse(11, 11, 3, 2, w); } else { c.Ellipse(5, 10, 3, 1.4f, w); c.Ellipse(11, 10, 3, 1.4f, w); }
            c.Fill(12, 5, 1, 1, Ink); c.Fill(13, 8, 3, 3, C(0xFF3B4E)); c.Set(14, 9, C(0xFFFFFF));
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 0f));
        }

        /// <summary>시험지 골렘: a stack of exam papers with a red-pen face.</summary>
        public static Sprite Golem(int frame)
        {
            var c = new Canvas(22, 26);
            int step = frame % 2;
            c.Fill(4, 0 + step, 5, 5, C(0xD8D4C8)); c.Fill(13, 1 - step, 5, 5, C(0xD8D4C8));
            c.Fill(3, 5, 16, 14, C(0xF4F1E8)); for (int yy = 7; yy < 19; yy += 3) c.Fill(5, yy, 12, 1, C(0xB8C4D8));
            c.Fill(0, 9, 3, 8, C(0xE0DCD0)); c.Fill(19, 9, 3, 8, C(0xE0DCD0));
            c.Fill(5, 19, 12, 6, C(0xF4F1E8)); c.Fill(7, 21, 2, 2, C(0xFF3B4E)); c.Fill(13, 21, 2, 2, C(0xFF3B4E));
            c.Fill(8, 13, 6, 1, C(0xFF3B4E)); c.Fill(13, 12, 1, 1, C(0xFF3B4E)); c.Fill(7, 14, 1, 1, C(0xFF3B4E));   // a red "check" scribble
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 0f));
        }

        /// <summary>A sleepy spore shot by the mushroom.</summary>
        public static Sprite Spore()
        {
            var c = new Canvas(8, 8); c.Ellipse(4, 4, 3.5f, 3.5f, C(0xB89CFF, 230)); c.Ellipse(3, 5, 1.4f, 1.4f, C(0xFFFFFF));
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 0.5f));
        }

        /// <summary>A small glowing focus orb that circles the player (perk).</summary>
        public static Sprite Orb()
        {
            var c = new Canvas(8, 8); c.Ellipse(4, 4, 3.6f, 3.6f, C(0x35E0FF, 230)); c.Ellipse(3.5f, 4.5f, 1.6f, 1.6f, C(0xFFFFFF));
            return c.ToSprite(new Vector2(0.5f, 0.5f));
        }

        /// <summary>A wooden signpost.</summary>
        public static Sprite Sign()
        {
            var c = new Canvas(16, 18);
            c.Fill(7, 0, 2, 10, C(0x6B4520)); c.Fill(1, 9, 14, 7, C(0xB0803E)); c.Fill(2, 10, 12, 5, C(0xC8945A)); c.Fill(4, 12, 8, 1, C(0x6B4520));
            c.Outline(Ink);
            return c.ToSprite(new Vector2(0.5f, 0f));
        }

        static void Boulder(Canvas c, Color32 col, Color32? ore, int seed)
        {
            c.Ellipse(8, 7, 7, 6, Shade(col, 0.7f)); c.Ellipse(8, 8, 6.5f, 5.5f, col); c.Ellipse(6, 10, 2.5f, 1.6f, Shade(col, 1.3f));
            if (ore.HasValue)
                for (int i = 0; i < 3; i++)
                {
                    int x = (int)(Hash(i, 1, seed) * 8) + 4, y = (int)(Hash(i, 2, seed) * 6) + 4;
                    c.Fill(x, y, 2, 2, ore.Value); c.Set(x, y + 1, Shade(ore.Value, 1.4f));
                }
            c.Outline(Ink);
        }

        /// <summary>A red ring that warns where a boss attack will land (pivot centre, 3 tiles wide).</summary>
        public static Sprite Telegraph()
        {
            var c = new Canvas(48, 48);
            c.Ellipse(24, 24, 23.5f, 23.5f, C(0xFF3B4E, 200)); c.Ellipse(24, 24, 21.5f, 21.5f, C(0xFF3B4E, 70));
            return c.ToSprite(new Vector2(0.5f, 0.5f));
        }

        /// <summary>A short white arc shown when the player swings (pivot at the player side).</summary>
        public static Sprite Slash()
        {
            var c = new Canvas(16, 16);
            for (int a = -50; a <= 50; a += 4)
            {
                float rad = a * Mathf.Deg2Rad;
                for (float rr = 9f; rr < 13f; rr += 0.7f) c.Set((int)(Mathf.Cos(rad) * rr), (int)(8 + Mathf.Sin(rad) * rr), C(0xFFFFFF, (byte)(rr > 11.5f ? 255 : 150)));
            }
            return c.ToSprite(new Vector2(0f, 0.5f));
        }

        /// <summary>A soft dark ellipse drawn under characters.</summary>
        public static Sprite ShadowBlob()
        {
            var c = new Canvas(14, 6); c.Ellipse(7, 3, 6.5f, 2.6f, C(0x000000, 90));
            return c.ToSprite(new Vector2(0.5f, 0.5f));
        }

        /// <summary>A 1x1 solid texture for IMGUI panels.</summary>
        public static Texture2D Solid(Color col)
        {
            var t = new Texture2D(1, 1) { filterMode = FilterMode.Point };
            t.SetPixel(0, 0, col); t.Apply(); return t;
        }
    }
}
