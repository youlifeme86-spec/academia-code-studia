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

        /// <summary>A 1x1 solid texture for IMGUI panels.</summary>
        public static Texture2D Solid(Color col)
        {
            var t = new Texture2D(1, 1) { filterMode = FilterMode.Point };
            t.SetPixel(0, 0, col); t.Apply(); return t;
        }
    }
}
