// PROTOTYPE - NOT FOR PRODUCTION
// One expedition into region 1 (캠퍼스 지하수로): move, jump, dig, fight slimes, open chests, return with loot.
using System.Collections.Generic;
using Academia.Core;
using UnityEngine;

namespace Academia.Game
{
    public class ExploreMode : MonoBehaviour
    {
        const float MoveSpeed = 6f, JumpSpeed = 18.5f;

        class Slime
        {
            public Body b; public GameObject go; public SpriteRenderer sr; public int hp = 3; public float hopT, hurtT; public Subject subject; public Sprite normal, squash;
        }
        class Floater { public Vector3 pos; public string text; public Color col; public float t; }
        class Shock { public Body b; public GameObject go; public float dir, life; }

        AcademiaApp app;
        WorldGrid world, original;
        GameObject root;
        UnityEngine.Tilemaps.Tilemap tilemap;
        readonly Dictionary<Core.Tile, UnityEngine.Tilemaps.Tile> tileAssets = new Dictionary<Core.Tile, UnityEngine.Tilemaps.Tile>();
        readonly UnityEngine.Tilemaps.Tile[] crystalAssets = new UnityEngine.Tilemaps.Tile[SubjectInfo.Count];
        Material spriteMat;

        Body player; SpriteRenderer playerSr; Sprite[] playerFrames; Transform drone; SpriteRenderer crackSr;
        readonly List<Slime> slimes = new List<Slime>();
        readonly List<Floater> floaters = new List<Floater>();
        readonly Dictionary<long, int> hits = new Dictionary<long, int>();
        readonly Dictionary<string, int> runLoot = new Dictionary<string, int>();
        readonly List<string> lootOrder = new List<string>();
        System.Random rng;
        Subject dominant;
        int region = 1;

        // boss fight
        BossDef boss; Body bossBody; SpriteRenderer bossSr; Sprite bossOpen, bossClosed, shockSprite;
        int bossHp, bossState; float bossT, chargeDir, bossFlash; bool buffShown, bossWon;
        readonly List<Shock> shocks = new List<Shock>();
        GameObject spum; Animator spumAnim;

        int hearts; float invuln, timeLeft, coyote, mineCooldown, animT; int facing = 1;
        bool ended; string endReason = ""; List<KeyValuePair<string, int>> finalLoot;

        // input
        readonly HashSet<KeyCode> keys = new HashSet<KeyCode>();
        bool holdLeft, holdRight, holdJump, holdDown, pointerHeld; Vector2 pointerScreen;
        bool attackPressed;

        int WeaponTier { get { return Catalog.Find(app.data.loadout.equipped[(int)Slot.Weapon]).tier; } }
        int ArmorTier { get { return Catalog.Find(app.data.loadout.equipped[(int)Slot.Armor]).tier; } }
        int PetTier { get { return Catalog.Find(app.data.loadout.equipped[(int)Slot.Pet]).tier; } }
        int PickTier { get { return Catalog.Find(app.data.loadout.equipped[(int)Slot.Tool]).tier; } }

        /// <summary>Builds the map from the region seed plus saved digs and starts an expedition.</summary>
        public void Begin(AcademiaApp owner, int regionNo, BossDef bossDef)
        {
            app = owner; region = regionNo; boss = bossDef;
            var b = app.balance;
            dominant = app.data.ledger.DominantSubjectToday();
            int daySeed = app.Today.DayOfYear + app.Today.Year * 400;
            if (boss != null)
            {
                original = WorldGrid.GenerateArena();
                world = WorldGrid.GenerateArena();
            }
            else
            {
                original = WorldGrid.Generate(1000 + region, daySeed, dominant, region);
                world = WorldGrid.Generate(1000 + region, daySeed, dominant, region);
                world.Apply(app.data.changes, region);
            }
            rng = new System.Random(daySeed * 31 + app.data.expeditions);

            spriteMat = MakeMaterial();
            root = new GameObject("Expedition");
            var gridGo = new GameObject("Grid"); gridGo.transform.SetParent(root.transform);
            gridGo.AddComponent<Grid>();
            var tmGo = new GameObject("Tiles"); tmGo.transform.SetParent(gridGo.transform);
            tilemap = tmGo.AddComponent<UnityEngine.Tilemaps.Tilemap>();
            var tr = tmGo.AddComponent<UnityEngine.Tilemaps.TilemapRenderer>();
            if (spriteMat != null) tr.material = spriteMat;

            foreach (Core.Tile t in System.Enum.GetValues(typeof(Core.Tile)))
            {
                if (t == Core.Tile.Air || t == Core.Tile.Crystal) continue;
                var a = ScriptableObject.CreateInstance<UnityEngine.Tilemaps.Tile>(); a.sprite = PixelArt.TileSprite(t, 0x3D8BFF, region); tileAssets[t] = a;
            }
            for (int i = 0; i < SubjectInfo.Count; i++)
            {
                var a = ScriptableObject.CreateInstance<UnityEngine.Tilemaps.Tile>(); a.sprite = PixelArt.TileSprite(Core.Tile.Crystal, SubjectInfo.CrystalRgb((Subject)i), region); crystalAssets[i] = a;
            }
            for (int x = 0; x < WorldGrid.W; x++) for (int y = 0; y < WorldGrid.H; y++) Paint(x, y);

            playerFrames = new[] { PixelArt.Player(0), PixelArt.Player(1) };
            player = new Body(world.spawnX + 0.5f, world.spawnY, 0.7f, 1.5f);
            playerSr = MakeSprite("Player", playerFrames[0], 10);
            drone = MakeSprite("Partner", PixelArt.Drone(), 11).transform;
            crackSr = MakeSprite("Crack", PixelArt.Crack(), 5); crackSr.enabled = false;
            AttachSpum();

            slimes.Clear(); shocks.Clear();
            if (boss == null)
                foreach (var s in world.slimeSpawns) SpawnSlime(s[0] + 0.5f, s[1], 3);

            hearts = b.playerHearts; invuln = 0; timeLeft = b.exploreSeconds + 20 * PetTier;
            runLoot.Clear(); lootOrder.Clear(); hits.Clear(); floaters.Clear(); keys.Clear();
            ended = false; finalLoot = null; bossWon = false; buffShown = false;
            if (boss != null)
            {
                hearts = b.playerHearts + ArmorTier; timeLeft = b.bossSeconds;
                player.x = WorldGrid.ArenaLeft + 4.5f;
                bossOpen = PixelArt.Boss(boss.kind, true); bossClosed = PixelArt.Boss(boss.kind, false); shockSprite = PixelArt.Shock();
                bossBody = new Body(WorldGrid.ArenaRight - 4f, world.spawnY, 2.6f, 2.5f);
                bossSr = MakeSprite("Boss", bossClosed, 8);
                bossHp = boss.hp; bossState = 0; bossT = 1.5f;
                Float(WorldGrid.W / 2f, world.spawnY + 6f, boss.name + " 등장!", new Color(1f, 0.45f, 0.45f));
            }
            else Float(player.x, player.y + 2.2f, "오늘의 결정: " + SubjectInfo.Name(dominant) + " 색이 더 많이 나와요", new Color(1f, 0.9f, 0.4f));
            enabled = true;
        }

        void SpawnSlime(float x, float y, int hp)
        {
            var subj = (Subject)rng.Next(0, SubjectInfo.Count);
            int rgb = SubjectInfo.CrystalRgb(subj);
            var sl = new Slime { b = new Body(x, y, 0.8f, 0.6f), subject = subj, hp = hp, normal = PixelArt.Slime(rgb, false), squash = PixelArt.Slime(rgb, true), hopT = (float)rng.NextDouble() * 2f };
            sl.sr = MakeSprite("Slime", sl.normal, 9); sl.go = sl.sr.gameObject;
            slimes.Add(sl);
        }

        /// <summary>
        /// Optional SPUM character: put a prefab named "AcademiaPlayer" in any Resources folder and it replaces
        /// the code-drawn player. SPUM units face left, so the prefab is mirrored when walking right.
        /// </summary>
        void AttachSpum()
        {
            spum = null; spumAnim = null;
            var prefab = Resources.Load<GameObject>("AcademiaPlayer");
            if (prefab == null) return;
            spum = Instantiate(prefab, playerSr.transform);
            spum.transform.localPosition = Vector3.zero;
            playerSr.sprite = null;
            spumAnim = spum.GetComponentInChildren<Animator>();
        }

        void SpumAnimate(bool moving)
        {
            if (spum == null) return;
            float sc = Mathf.Abs(spum.transform.localScale.y);
            spum.transform.localScale = new Vector3(facing > 0 ? -sc : sc, sc, sc);
            if (spumAnim == null) return;
            foreach (var p in spumAnim.parameters)
            {
                if (p.type == AnimatorControllerParameterType.Float && p.name == "RunState") spumAnim.SetFloat(p.nameHash, moving ? 0.5f : 0f);
                if (p.type == AnimatorControllerParameterType.Bool && (p.name == "1_Move" || p.name == "Move" || p.name == "isMove")) spumAnim.SetBool(p.nameHash, moving);
            }
        }

        void SpumAttack()
        {
            if (spumAnim == null) return;
            foreach (var p in spumAnim.parameters)
                if (p.type == AnimatorControllerParameterType.Trigger && (p.name == "Attack" || p.name == "2_Attack")) spumAnim.SetTrigger(p.nameHash);
        }

        Material MakeMaterial()
        {
            var sh = Shader.Find("Universal Render Pipeline/2D/Sprite-Unlit-Default");
            if (sh == null) sh = Shader.Find("Sprites/Default");
            return sh != null ? new Material(sh) : null;
        }

        SpriteRenderer MakeSprite(string name, Sprite s, int order)
        {
            var go = new GameObject(name); go.transform.SetParent(root.transform);
            var sr = go.AddComponent<SpriteRenderer>(); sr.sprite = s; sr.sortingOrder = order;
            if (spriteMat != null) sr.material = spriteMat;
            return sr;
        }

        void Paint(int x, int y)
        {
            var t = world.tiles[x, y];
            UnityEngine.Tilemaps.Tile a = null;
            if (t == Core.Tile.Crystal) a = crystalAssets[(int)world.crystalSubject[x, y]];
            else if (t != Core.Tile.Air) tileAssets.TryGetValue(t, out a);
            tilemap.SetTile(new Vector3Int(x, y, 0), a);
        }

        void Update()
        {
            if (ended) return;
            float dt = Mathf.Min(Time.deltaTime, 1f / 30f);
            var b = app.balance;
            timeLeft -= dt; invuln -= dt; mineCooldown -= dt; animT += dt;
            if (timeLeft <= 0) { if (boss != null) Finish("시간이 다 됐어요. 다음에 다시 도전해요", true); else Finish("탐험 시간이 끝났어요", false); return; }

            // player movement
            bool left = holdLeft || keys.Contains(KeyCode.A) || keys.Contains(KeyCode.LeftArrow);
            bool right = holdRight || keys.Contains(KeyCode.D) || keys.Contains(KeyCode.RightArrow);
            bool jump = holdJump || keys.Contains(KeyCode.Space) || keys.Contains(KeyCode.W) || keys.Contains(KeyCode.UpArrow);
            bool down = holdDown || keys.Contains(KeyCode.S) || keys.Contains(KeyCode.DownArrow);
            float dir = (right ? 1 : 0) - (left ? 1 : 0);
            if (dir != 0) facing = dir > 0 ? 1 : -1;
            player.vx = dir * MoveSpeed;
            coyote = player.grounded ? 0.1f : coyote - dt;
            if (jump && coyote > 0) { player.vy = JumpSpeed; coyote = 0; }
            player.dropThrough = down;
            player.Step(dt, world);

            // mining / attacking at the pointer
            if (pointerHeld && mineCooldown <= 0) { ActAtPointer(); mineCooldown = 0.2f; }
            if (attackPressed) { attackPressed = false; AttackNearest(); }

            // slimes
            foreach (var s in slimes)
            {
                if (s.hp <= 0) continue;
                s.hopT -= dt; s.hurtT -= dt;
                if (s.b.grounded) s.b.vx *= 0.8f;
                if (s.b.grounded && s.hopT <= 0)
                {
                    float dx = player.x - s.b.x, dy = player.y - s.b.y;
                    float hop = (dx * dx + dy * dy < 64f) ? Mathf.Sign(dx) : (rng.NextDouble() < 0.5 ? -1 : 1);
                    s.b.vx = hop * 3.5f; s.b.vy = 11f; s.hopT = 1f + (float)rng.NextDouble() * 0.8f;
                }
                s.b.Step(dt, world);
                s.sr.sprite = s.b.grounded ? s.squash : s.normal;
                s.sr.color = s.hurtT > 0 ? new Color(1f, 0.6f, 0.6f) : Color.white;
                s.go.transform.position = new Vector3(s.b.x, s.b.y, 0);
                if (player.Overlaps(s.b) && Hurt(s.b.x)) return;
            }
            if (boss != null && UpdateBoss(dt)) return;

            // visuals
            playerSr.transform.position = new Vector3(player.x, player.y, 0);
            playerSr.flipX = facing < 0;
            if (spum == null) playerSr.sprite = (dir != 0 && player.grounded && ((int)(animT * 8) % 2 == 1)) ? playerFrames[1] : playerFrames[0];
            SpumAnimate(dir != 0);
            playerSr.color = invuln > 0 && ((int)(animT * 16) % 2 == 0) ? new Color(1, 1, 1, 0.4f) : Color.white;
            var dTarget = new Vector3(player.x - facing * 0.9f, player.y + 1.9f + Mathf.Sin(animT * 3f) * 0.15f, 0);
            drone.position = Vector3.Lerp(drone.position, dTarget, dt * 6f);
            for (int i = floaters.Count - 1; i >= 0; i--) { floaters[i].t -= dt; floaters[i].pos.y += dt * 0.8f; if (floaters[i].t <= 0) floaters.RemoveAt(i); }

            var cam = Camera.main;
            if (cam != null)
            {
                float halfH = cam.orthographicSize, halfW = halfH * cam.aspect;
                float cx, cy;
                if (boss != null)
                {
                    float l = WorldGrid.ArenaLeft + halfW, r = WorldGrid.ArenaRight + 1 - halfW;
                    cx = l < r ? Mathf.Clamp(player.x, l, r) : (WorldGrid.ArenaLeft + WorldGrid.ArenaRight + 1) / 2f;
                    cy = WorldGrid.Surface + 1 + halfH - 0.5f;
                    cam.backgroundColor = new Color32(0x1A, 0x08, 0x10, 255);
                }
                else
                {
                    cx = Mathf.Clamp(player.x, Mathf.Min(halfW, WorldGrid.W / 2f), Mathf.Max(WorldGrid.W - halfW, WorldGrid.W / 2f));
                    cy = Mathf.Clamp(player.y + 1f, halfH, WorldGrid.H - halfH);
                    float depth = Mathf.InverseLerp(WorldGrid.Surface, 0, player.y);
                    Color sky = region >= 2 ? (Color)new Color32(0x4A, 0x2E, 0x4E, 255) : (Color)new Color32(0x1B, 0x28, 0x50, 255);
                    cam.backgroundColor = player.y > WorldGrid.Surface ? sky : Color.Lerp(new Color32(0x20, 0x1A, 0x16, 255), new Color32(0x08, 0x06, 0x10, 255), depth);
                }
                cam.transform.position = Vector3.Lerp(cam.transform.position, new Vector3(cx, cy, -10), dt * 8f);
            }
        }

        /// <summary>Damages the player (with i-frames and knockback). Returns true if the run ended.</summary>
        bool Hurt(float fromX)
        {
            if (invuln > 0 || ended) return false;
            invuln = 1f;
            player.vx = Mathf.Sign(player.x - fromX) * 8f; player.vy = 8f;
            if (ArmorTier >= 1 && rng.NextDouble() < 0.25) { Float(player.x, player.y + 2f, "막았다!", Color.cyan); return false; }
            hearts--; Float(player.x, player.y + 2f, "-1", new Color(1f, 0.4f, 0.4f));
            if (hearts > 0) return false;
            if (boss != null) Finish("쓰러졌어요. 공부로 장비를 키워서 다시 도전해요", true);
            else Finish("쓰러졌어요. 모은 재료의 절반만 가져가요", true);
            return true;
        }

        /// <summary>Boss patterns: hop-slam with floor shockwaves, summon slimes, telegraphed charge. Returns true if the run ended.</summary>
        bool UpdateBoss(float dt)
        {
            var bb = bossBody;
            bool wasAir = !bb.grounded;
            bossT -= dt; bossFlash -= dt;
            float idle = bossHp < boss.hp / 2 ? 0.7f : 1.3f;
            float dx = player.x - bb.x;

            if (bossState == 0)
            {
                bb.vx *= 0.85f;
                if (bossT <= 0 && bb.grounded)
                {
                    int pick = rng.Next(0, 3);
                    if (pick == 0) { bb.vy = 16f; bb.vx = Mathf.Sign(dx) * Mathf.Min(Mathf.Abs(dx), 8f) * 0.9f; bossState = 1; }
                    else if (pick == 1)
                    {
                        int alive = 0; foreach (var s in slimes) if (s.hp > 0) alive++;
                        if (alive < 4) { SpawnSlime(bb.x - 2f, bb.y + 1f, 2); SpawnSlime(bb.x + 2f, bb.y + 1f, 2); Float(bb.x, bb.y + 3.4f, boss.kind == 0 ? "알림 폭탄!" : "노이즈 소환!", new Color(1f, 0.6f, 0.4f)); }
                        bossT = idle;
                    }
                    else { bossState = 2; bossT = 0.6f; chargeDir = Mathf.Sign(dx); Float(bb.x, bb.y + 3.4f, "돌진 준비!", new Color(1f, 0.8f, 0.3f)); }
                }
            }
            else if (bossState == 2) { bb.vx = 0; if (bossT <= 0) { bossState = 3; bossT = 1.1f; } }
            else if (bossState == 3) { bb.vx = chargeDir * 10f; if (bossT <= 0) { bossState = 0; bossT = idle; } }

            float vxBefore = bb.vx;
            bb.Step(dt, world);
            if (bossState == 3 && vxBefore != 0 && bb.vx == 0) { bossState = 0; bossT = idle; }
            if (bossState == 1 && wasAir && bb.grounded)
            {
                bossState = 0; bossT = idle;
                for (int d = -1; d <= 1; d += 2)
                {
                    var sh = new Shock { b = new Body(bb.x + d * 1.4f, bb.y, 0.8f, 0.6f), dir = d, life = 2.2f };
                    sh.go = MakeSprite("Shock", shockSprite, 7).gameObject; shocks.Add(sh);
                }
            }
            bossSr.transform.position = new Vector3(bb.x, bb.y, 0);
            bossSr.sprite = (bossState == 2 || bossFlash > 0 || bossState == 3) ? bossOpen : bossClosed;
            bossSr.flipX = dx > 0;
            bossSr.color = bossFlash > 0 ? new Color(1f, 0.55f, 0.55f) : (bossState == 2 && ((int)(animT * 12) % 2 == 0) ? new Color(1f, 1f, 0.6f) : Color.white);

            for (int i = shocks.Count - 1; i >= 0; i--)
            {
                var sh = shocks[i];
                sh.life -= dt; sh.b.x += sh.dir * 9f * dt;
                sh.go.transform.position = new Vector3(sh.b.x, sh.b.y, 0);
                bool wall = world.Solid(Mathf.FloorToInt(sh.b.x + sh.dir * 0.4f), Mathf.FloorToInt(sh.b.y + 0.2f));
                if (sh.life <= 0 || wall) { Destroy(sh.go); shocks.RemoveAt(i); continue; }
                if (player.Overlaps(sh.b) && Hurt(sh.b.x)) return true;
            }
            if (player.Overlaps(bb) && Hurt(bb.x)) return true;
            return false;
        }

        void HitBoss()
        {
            float mult = 1f;
            if (app.data.ledger.goalBonusGiven)
            {
                mult = app.balance.goalBuffMultiplier;
                if (!buffShown) { buffShown = true; Float(player.x, player.y + 2.6f, "오늘 목표 달성 버프! 공격력 x" + mult, new Color(0.5f, 1f, 0.7f)); }
            }
            int dmg = Mathf.CeilToInt((1 + WeaponTier) * mult);
            bossHp -= dmg; bossFlash = 0.15f;
            Float(bossBody.x + Random.Range(-0.6f, 0.6f), bossBody.y + 2.8f, "-" + dmg, new Color(1f, 0.9f, 0.5f));
            if (bossHp <= 0)
            {
                bossHp = 0; bossWon = true;
                foreach (var s in slimes) if (s.hp > 0) { s.hp = 0; s.go.SetActive(false); }
                Finish(boss.name + " 처치!", false);
            }
        }

        Vector3 PointerWorld()
        {
            var cam = Camera.main;
            return cam.ScreenToWorldPoint(new Vector3(pointerScreen.x, Screen.height - pointerScreen.y, 10));
        }

        void ActAtPointer()
        {
            var b = app.balance;
            var p = PointerWorld();
            // slime under the pointer first
            foreach (var s in slimes)
                if (s.hp > 0 && Mathf.Abs(s.b.x - p.x) < 0.8f && p.y > s.b.y - 0.3f && p.y < s.b.y + 1.1f)
                {
                    if (Dist(s.b.x, s.b.y + 0.3f) <= b.attackReach) Hit(s); else Float(p.x, p.y, "너무 멀어요", Color.gray);
                    return;
                }
            if (boss != null)
            {
                if (bossHp > 0 && Mathf.Abs(bossBody.x - p.x) < 1.8f && p.y > bossBody.y - 0.3f && p.y < bossBody.y + 3f)
                {
                    if (Dist(bossBody.x, bossBody.y + 1.2f) <= b.attackReach + 1.3f) HitBoss(); else Float(p.x, p.y, "너무 멀어요", Color.gray);
                }
                return;   // nothing can be dug in a boss arena
            }
            int x = Mathf.FloorToInt(p.x), y = Mathf.FloorToInt(p.y);
            if (!world.In(x, y)) return;
            var t = world.tiles[x, y];
            if (t == Core.Tile.Air) { crackSr.enabled = false; return; }
            if (Dist(x + 0.5f, y + 0.5f) > b.mineReach) { Float(x + 0.5f, y + 0.5f, "너무 멀어요", Color.gray); return; }

            if (WorldGrid.IsChest(t))
            {
                var got = new List<KeyValuePair<string, int>>();
                Loot.Roll(t, rng, dominant, got);
                Float(x + 0.5f, y + 1.2f, t == Core.Tile.ChestGold ? "황금 상자!" : t == Core.Tile.ChestIron ? "철 상자!" : "나무 상자!", new Color(1f, 0.85f, 0.3f));
                foreach (var kv in got) AddLoot(kv.Key, kv.Value, x + 0.5f, y + 0.6f);
                Remove(x, y);
                return;
            }
            int need = WorldGrid.Hardness(t, PickTier);
            if (need < 0) { Float(x + 0.5f, y + 0.5f, "단단해서 못 캐요", Color.gray); return; }
            long key = (long)x * 1000 + y;
            int h; hits.TryGetValue(key, out h); h++;
            if (h >= need)
            {
                hits.Remove(key); crackSr.enabled = false;
                var drop = world.DropOf(x, y);
                Remove(x, y);
                if (drop != null) AddLoot(drop, 1, x + 0.5f, y + 0.5f);
            }
            else
            {
                hits[key] = h;
                crackSr.enabled = true; crackSr.transform.position = new Vector3(x + 0.5f, y + 0.5f, 0);
            }
        }

        void AttackNearest()
        {
            Slime best = null; float bd = 999;
            foreach (var s in slimes) { if (s.hp <= 0) continue; float d = Dist(s.b.x, s.b.y + 0.3f); if (d < bd) { bd = d; best = s; } }
            SpumAttack();
            if (boss != null && bossHp > 0 && Dist(bossBody.x, bossBody.y + 1.2f) <= app.balance.attackReach + 1.3f && Dist(bossBody.x, bossBody.y + 1.2f) - 1.3f < bd) { HitBoss(); return; }
            if (best != null && bd <= app.balance.attackReach) Hit(best); else Float(player.x + facing, player.y + 1f, "휙!", Color.white);
        }

        void Hit(Slime s)
        {
            s.hp -= 1 + WeaponTier; s.hurtT = 0.2f;
            s.b.vx = Mathf.Sign(s.b.x - player.x) * 6f; s.b.vy = 6f;
            if (s.hp <= 0)
            {
                s.go.SetActive(false);
                if (boss != null) return;   // boss minions drop nothing
                AddLoot("gel", 1 + rng.Next(0, 2), s.b.x, s.b.y + 0.6f);
                if (rng.NextDouble() < 0.3) AddLoot(SubjectInfo.CrystalId(s.subject), 1, s.b.x, s.b.y + 1.1f);
            }
        }

        float Dist(float x, float y) { float dx = x - player.x, dy = y - (player.y + 0.8f); return Mathf.Sqrt(dx * dx + dy * dy); }

        void Remove(int x, int y)
        {
            var c = app.data.changes.Find(ch => ch.x == x && ch.y == y && (ch.region == region || (ch.region == 0 && region == 1)));
            if (c == null) app.data.changes.Add(new CellChange { x = x, y = y, original = (byte)original.tiles[x, y], now = (byte)Core.Tile.Air, region = region });
            else c.now = (byte)Core.Tile.Air;
            world.tiles[x, y] = Core.Tile.Air;
            Paint(x, y);
        }

        void AddLoot(string id, int n, float x, float y)
        {
            int cur; runLoot.TryGetValue(id, out cur); runLoot[id] = cur + n;
            lootOrder.Remove(id); lootOrder.Insert(0, id);
            Float(x, y, "+" + n + " " + Catalog.MaterialName(id), new Color(0.6f, 1f, 0.75f));
        }

        void Float(float x, float y, string s, Color c) { floaters.Add(new Floater { pos = new Vector3(x, y, 0), text = s, col = c, t = 1.4f }); }

        void Finish(string reason, bool died)
        {
            ended = true; endReason = reason; pointerHeld = false;
            finalLoot = new List<KeyValuePair<string, int>>();
            if (boss != null)
            {
                if (bossWon) finalLoot.AddRange(boss.rewards);
                app.Save();
                return;
            }
            foreach (var kv in runLoot)
            {
                int n = died ? Mathf.FloorToInt(kv.Value * app.balance.deathKeepRatio) : kv.Value;
                if (n > 0) finalLoot.Add(new KeyValuePair<string, int>(kv.Key, n));
            }
            app.Save();
        }

        void Close()
        {
            app.EndExplore(finalLoot, bossWon ? boss : null);
            if (root != null) Destroy(root);
            var cam = Camera.main; if (cam != null) { cam.transform.position = new Vector3(0, 0, -10); cam.backgroundColor = new Color32(0x10, 0x14, 0x2A, 255); }
            enabled = false;
        }

        // ---------- HUD and input ----------
        Rect rLeft, rRight, rJump, rDown, rAttack, rBack;

        void OnGUI()
        {
            var e = Event.current;
            Vector2 raw = e.mousePosition;                 // screen pixels, before scaling
            float vw = app.BeginScaledGUI();
            float u = Screen.height / 720f;
            Vector2 v = raw / u;                           // virtual coords

            float bs = 96;
            rLeft = new Rect(24, 720 - bs - 24, bs, bs); rRight = new Rect(24 + bs + 16, 720 - bs - 24, bs, bs);
            rDown = new Rect(vw - bs * 3 - 56, 720 - bs - 24, bs, bs); rAttack = new Rect(vw - bs * 2 - 40, 720 - bs - 24, bs, bs); rJump = new Rect(vw - bs - 24, 720 - bs - 24, bs, bs);
            rBack = new Rect(vw - 190, 16, 170, 52);

            if (!ended)
            {
                if (e.type == EventType.KeyDown && e.keyCode != KeyCode.None) { keys.Add(e.keyCode); if (e.keyCode == KeyCode.F || e.keyCode == KeyCode.J) attackPressed = true; }
                if (e.type == EventType.KeyUp) keys.Remove(e.keyCode);
                if (e.type == EventType.MouseDown)
                {
                    if (rLeft.Contains(v)) { holdLeft = true; e.Use(); }
                    else if (rRight.Contains(v)) { holdRight = true; e.Use(); }
                    else if (rJump.Contains(v)) { holdJump = true; e.Use(); }
                    else if (rDown.Contains(v)) { holdDown = true; e.Use(); }
                    else if (rAttack.Contains(v)) { attackPressed = true; e.Use(); }
                    else if (rBack.Contains(v)) { if (boss != null) Finish("보스전을 포기했어요", true); else Finish("탐험을 마치고 돌아왔어요", false); e.Use(); }
                    else if (v.y > 120) { pointerHeld = true; pointerScreen = raw; mineCooldown = 0; e.Use(); }
                }
                if (e.type == EventType.MouseDrag && pointerHeld) pointerScreen = raw;
                if (e.type == EventType.MouseUp) { holdLeft = holdRight = holdJump = holdDown = pointerHeld = false; crackSr.enabled = false; }
            }

            // floaters
            var cam = Camera.main;
            if (cam != null)
                foreach (var f in floaters)
                {
                    var sp = cam.WorldToScreenPoint(f.pos);
                    var old = GUI.color; GUI.color = new Color(f.col.r, f.col.g, f.col.b, Mathf.Clamp01(f.t));
                    GUI.Label(new Rect(sp.x / u - 150, (Screen.height - sp.y) / u - 14, 300, 30), "<b>" + f.text + "</b>", Center(app.Text));
                    GUI.color = old;
                }

            // top-left status
            var L = app.data.ledger;
            GUI.Box(new Rect(12, 12, 430, 108), GUIContent.none, app.Panel);
            string heartsTxt = new string('♥', Mathf.Max(0, hearts)) + "<color=#555>" + new string('♥', Mathf.Max(0, app.balance.playerHearts - hearts)) + "</color>";
            int secs = Mathf.Max(0, Mathf.CeilToInt(timeLeft));
            GUI.Label(new Rect(26, 16, 420, 34), "<color=#FF6A7A>" + heartsTxt + "</color>   <b>" + (secs / 60) + ":" + (secs % 60).ToString("00") + "</b>   " + WorldGrid.LayerName(Mathf.FloorToInt(player.y)) + " <size=15>" + DepthText() + "</size>", app.Text);
            int done = 0; foreach (var q in app.data.questState) if (q == 2) done++;
            GUI.Label(new Rect(26, 50, 420, 30), "오늘 숙제 " + done + "/" + app.data.questState.Count + " · 목표 " + L.studiedToday + "/" + L.goalMinutes + "분", app.Small);
            GUI.Label(new Rect(26, 76, 420, 30), boss != null ? boss.subtitle + (app.data.ledger.goalBonusGiven ? " · 목표 달성 버프 x" + app.balance.goalBuffMultiplier : " · 오늘 목표를 채우면 공격력 x" + app.balance.goalBuffMultiplier) : region + "지역 " + Progress.RegionName(region) + " · 오늘의 결정 " + SubjectInfo.Name(dominant), app.Small);
            if (boss != null)
            {
                GUI.Label(new Rect(vw / 2 - 260, 64, 520, 30), "<b>" + boss.name + "</b>  " + bossHp + " / " + boss.hp, Center(app.Text));
                app.Bar(new Rect(vw / 2 - 260, 96, 520, 18), bossHp / (float)boss.hp, new Color(1f, 0.35f, 0.4f));
            }

            // loot strip
            var sb = new System.Text.StringBuilder();
            for (int i = 0; i < lootOrder.Count && i < 5; i++) sb.Append(Catalog.MaterialName(lootOrder[i])).Append(" ").Append(runLoot[lootOrder[i]]).Append("   ");
            if (sb.Length > 0 && boss == null) { GUI.Box(new Rect(460, 12, vw - 680, 44), GUIContent.none, app.Panel); GUI.Label(new Rect(474, 18, vw - 700, 34), sb.ToString(), app.Small); }

            if (!ended)
            {
                GUI.Box(rBack, boss != null ? "<b>포기</b>" : "<b>귀환</b>", Center(app.Btn));
                Pad(rLeft, "◀", holdLeft); Pad(rRight, "▶", holdRight); Pad(rDown, "▼", holdDown); Pad(rAttack, "공격", false); Pad(rJump, "▲", holdJump);
                if (boss == null) GUI.Label(new Rect(vw / 2 - 360, 720 - 40, 720, 30), "땅이나 상자를 눌러서 캐기 · 슬라임을 눌러서 공격 · A/D 이동, Space 점프, S 내려가기, F 공격", Center(app.Small));
            }
            else
            {
                var r = new Rect(vw / 2 - 330, 150, 660, 420);
                GUI.Box(r, GUIContent.none, app.Panel);
                GUILayout.BeginArea(new Rect(r.x + 24, r.y + 18, r.width - 48, r.height - 36));
                GUILayout.Label("<b>" + endReason + "</b>", app.Title);
                GUILayout.Space(8);
                if (finalLoot.Count == 0) GUILayout.Label(boss != null ? "보상 없음. 쓴 게이지는 돌아오지 않아요." : "가져온 재료가 없어요.", app.Text);
                else if (boss != null) GUILayout.Label("보상", app.Small);
                foreach (var kv in finalLoot) GUILayout.Label("· " + Catalog.MaterialName(kv.Key) + "  x" + kv.Value, app.Text);
                GUILayout.FlexibleSpace();
                GUILayout.Label(boss != null ? (bossWon ? (boss.weekly ? "보스 정수로 2등급 장비를 만들 수 있어요." : "지역 보스를 쓰러뜨렸어요! 보스 · 지역 탭에서 다음 지역을 열어 보세요.") : "공부로 게이지를 채우고 장비를 키워서 다시 도전해요.") : "판 땅은 그대로 남아요. 광석과 상자는 매주 다시 생겨요.", app.Small);
                if (GUILayout.Button("학생 룸으로", app.Btn, GUILayout.Height(52))) Close();
                GUILayout.EndArea();
            }
        }

        string DepthText()
        {
            int d = WorldGrid.Surface - Mathf.FloorToInt(player.y);
            return d > 0 ? "지하 " + d + "m" : (d < 0 ? "높이 " + (-d) + "m" : "");
        }

        void Pad(Rect r, string label, bool held)
        {
            var old = GUI.color; GUI.color = held ? new Color(0.6f, 0.95f, 1f, 0.95f) : new Color(1, 1, 1, 0.7f);
            GUI.Box(r, "<size=30><b>" + label + "</b></size>", Center(app.Btn));
            GUI.color = old;
        }

        static readonly Dictionary<GUIStyle, GUIStyle> centered = new Dictionary<GUIStyle, GUIStyle>();
        static GUIStyle Center(GUIStyle s)
        {
            GUIStyle c;
            if (!centered.TryGetValue(s, out c)) { c = new GUIStyle(s) { alignment = TextAnchor.MiddleCenter }; centered[s] = c; }
            return c;
        }
    }
}
