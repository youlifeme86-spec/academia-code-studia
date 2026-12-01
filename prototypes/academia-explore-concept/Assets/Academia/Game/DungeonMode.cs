// PROTOTYPE - NOT FOR PRODUCTION
// Top-down floor dungeon (2026-12-01): left thumb = joystick, right thumb = attack.
// Clear a floor's slimes → the stairs open → next floor. The last floor holds the region boss gate.
// Rocks and chests are hit with the same attack button (auto-aim: enemies first, then the nearest rock).
using System.Collections.Generic;
using Academia.Core;
using UnityEngine;

namespace Academia.Game
{
    public class DungeonMode : MonoBehaviour
    {
        class Slime
        {
            public TopBody b; public SpriteRenderer sr, shadow; public int hp = 3; public float moveT, hurtT, kx, ky, dx, dy; public Subject subject; public Sprite normal, squash;
        }
        class Floater { public Vector3 pos; public string text; public Color col; public float t; }

        AcademiaApp app;
        DungeonFloor f;
        GameObject root, floorRoot;
        UnityEngine.Tilemaps.Tilemap tilemap;
        readonly Dictionary<int, UnityEngine.Tilemaps.Tile> tileCache = new Dictionary<int, UnityEngine.Tilemaps.Tile>();
        Material spriteMat;

        TopBody player; SpriteRenderer playerSr, playerShadow, slashSr, crackSr; Sprite[] playerFrames; Transform drone;
        float kx, ky, slashT;
        readonly List<Slime> slimes = new List<Slime>();
        readonly List<Floater> floaters = new List<Floater>();
        readonly Dictionary<int, int> hits = new Dictionary<int, int>();
        readonly Dictionary<string, int> runLoot = new Dictionary<string, int>();
        readonly List<string> lootOrder = new List<string>();
        System.Random rng;
        Subject dominant;
        int region = 1, floorNo = 1, lastFloor = 7;
        bool stairsOpen, gateIsBoss;

        // boss
        BossDef boss; TopBody bossBody; SpriteRenderer bossSr, bossShadow, teleSr; Sprite bossOpen, bossClosed;
        int bossHp, bossState; float bossT, bossFlash, dashX, dashY, teleX, teleY, hop; bool buffShown, bossWon;

        int hearts, maxHearts; float invuln, timeLeft, attackCd, animT;
        float faceX = 1, faceY;
        bool ended; string endReason = ""; List<KeyValuePair<string, int>> finalLoot;

        // input
        readonly HashSet<KeyCode> keys = new HashSet<KeyCode>();
        Vector2 stick; bool attackHeld, attackTap, mouseStick, mouseAttack, pointerHeld; Vector2 pointerScreen;
        float touchSeen = -10f;
        readonly List<Vector2> touches = new List<Vector2>();
        Texture2D ringTex, dotTex;

        int WeaponTier { get { return Catalog.Find(app.data.loadout.equipped[(int)Slot.Weapon]).tier; } }
        int ArmorTier { get { return Catalog.Find(app.data.loadout.equipped[(int)Slot.Armor]).tier; } }
        int PetTier { get { return Catalog.Find(app.data.loadout.equipped[(int)Slot.Pet]).tier; } }
        int PickTier { get { return Catalog.Find(app.data.loadout.equipped[(int)Slot.Tool]).tier; } }

        /// <summary>Starts a dungeon run on floor 1, or straight into a boss room when bossDef is given.</summary>
        public void Begin(AcademiaApp owner, int regionNo, BossDef bossDef)
        {
            app = owner; region = regionNo; var b = app.balance;
            lastFloor = Mathf.Max(1, b.dungeonFloors);
            dominant = app.data.ledger.DominantSubjectToday();
            rng = new System.Random(app.Today.DayOfYear * 31 + app.data.expeditions);
            spriteMat = MakeMaterial();
            if (ringTex == null) { ringTex = Circle(96, true); dotTex = Circle(64, false); }

            root = new GameObject("Dungeon");
            playerFrames = new[] { PixelArt.Player(0), PixelArt.Player(1) };
            playerShadow = MakeSprite("PlayerShadow", PixelArt.ShadowBlob(), -1, root.transform);
            playerSr = MakeSprite("Player", playerFrames[0], 0, root.transform);
            slashSr = MakeSprite("Slash", PixelArt.Slash(), 0, root.transform); slashSr.enabled = false;
            drone = MakeSprite("Partner", PixelArt.Drone(), 0, root.transform).transform;
            AttachSpum();

            maxHearts = b.playerHearts + ArmorTier;
            hearts = maxHearts; invuln = 0; timeLeft = b.exploreSeconds + 20 * PetTier;
            runLoot.Clear(); lootOrder.Clear(); floaters.Clear(); keys.Clear();
            ended = false; finalLoot = null; bossWon = false; buffShown = false; boss = null;

            if (bossDef != null) { timeLeft = b.bossSeconds; EnterBossRoom(bossDef); }
            else { floorNo = 1; BuildFloor(); Float(player.x, player.y + 1.6f, "오늘의 결정: " + SubjectInfo.Name(dominant) + " 색이 더 많이 나와요", new Color(1f, 0.9f, 0.4f)); }
            enabled = true;
        }

        // ---------- floors ----------

        void BuildFloor()
        {
            ClearFloor();
            var b = app.balance;
            int daySeed = app.Today.DayOfYear + app.Today.Year * 400;
            f = DungeonFloor.Generate(region, floorNo, app.Week, daySeed, dominant, DungeonFloor.SlimeCount(floorNo, b), lastFloor);
            f.Apply(app.data.dungeonBroken);
            var rb = BossCatalog.ForRegion(region);
            gateIsBoss = floorNo >= lastFloor && rb != null && region == app.data.progress.unlockedRegion
                         && !app.data.progress.regionBossDefeated && app.data.progress.CanFightRegionBoss(app.data.loadout.GearScore(b));
            MakeTilemap();
            player = new TopBody(f.spawnX + 0.5f, f.spawnY + 0.5f, 0.32f);
            foreach (var s in f.slimeSpawns) SpawnSlime(s[0] + 0.5f, s[1] + 0.5f, 2 + floorNo / 3);
            stairsOpen = slimes.Count == 0;
            PaintStairs();
            SnapCamera();
            string msg = floorNo + "층" + (floorNo >= lastFloor ? (gateIsBoss ? " · 보스 문이 있어요!" : " · 마지막 층") : "");
            Float(player.x, player.y + 2.4f, msg, new Color(0.6f, 0.9f, 1f));
            if (floorNo >= lastFloor && !gateIsBoss && rb != null && !app.data.progress.regionBossDefeated && region == app.data.progress.unlockedRegion)
                Float(player.x, player.y + 3.2f, "장비 점수 " + region + ".00 이상이면 여기에 보스 문이 열려요", new Color(1f, 0.8f, 0.5f));
        }

        void EnterBossRoom(BossDef b)
        {
            ClearFloor();
            boss = b;
            f = DungeonFloor.GenerateBossRoom(region);
            MakeTilemap();
            player = new TopBody(f.spawnX + 0.5f, f.spawnY + 0.5f, 0.32f);
            bossOpen = PixelArt.Boss(b.kind, true); bossClosed = PixelArt.Boss(b.kind, false);
            bossBody = new TopBody(DungeonFloor.W - 6f, DungeonFloor.H / 2f, 1.05f);
            bossShadow = MakeSprite("BossShadow", PixelArt.ShadowBlob(), -1, floorRoot.transform); bossShadow.transform.localScale = new Vector3(3.2f, 3.2f, 1);
            bossSr = MakeSprite("Boss", bossClosed, 0, floorRoot.transform);
            teleSr = MakeSprite("Telegraph", PixelArt.Telegraph(), -2, floorRoot.transform); teleSr.enabled = false;
            bossHp = b.hp; bossState = 0; bossT = 1.5f; hop = 0;
            stairsOpen = false;
            SnapCamera();
            Float(DungeonFloor.W / 2f, DungeonFloor.H / 2f + 3f, b.name + " 등장!", new Color(1f, 0.45f, 0.45f));
        }

        void ClearFloor()
        {
            if (floorRoot != null) Destroy(floorRoot);
            floorRoot = new GameObject("Floor"); floorRoot.transform.SetParent(root.transform);
            slimes.Clear(); hits.Clear(); boss = null; bossSr = null;
            crackSr = MakeSprite("Crack", PixelArt.Crack(), 5000, floorRoot.transform); crackSr.enabled = false;
        }

        void MakeTilemap()
        {
            var gridGo = new GameObject("Grid"); gridGo.transform.SetParent(floorRoot.transform);
            gridGo.AddComponent<Grid>();
            var tmGo = new GameObject("Tiles"); tmGo.transform.SetParent(gridGo.transform);
            tilemap = tmGo.AddComponent<UnityEngine.Tilemaps.Tilemap>();
            var tr = tmGo.AddComponent<UnityEngine.Tilemaps.TilemapRenderer>();
            tr.sortingOrder = -5000;
            if (spriteMat != null) tr.material = spriteMat;
            for (int x = 0; x < DungeonFloor.W; x++) for (int y = 0; y < DungeonFloor.H; y++) Paint(x, y);
        }

        UnityEngine.Tilemaps.Tile TileFor(DTile t, int x, int y)
        {
            int subj = t == DTile.Crystal ? (int)f.crystalSubject[x, y] : 0;
            int variant = t == DTile.Stairs ? (gateIsBoss && stairsOpen ? 2 : stairsOpen ? 1 : 0) : subj;
            int key = ((int)t * 16 + variant) * 8 + region;
            UnityEngine.Tilemaps.Tile a;
            if (!tileCache.TryGetValue(key, out a))
            {
                a = ScriptableObject.CreateInstance<UnityEngine.Tilemaps.Tile>();
                a.sprite = PixelArt.DungeonSprite(t, SubjectInfo.CrystalRgb((Subject)subj), region, variant == 0, variant == 2);
                tileCache[key] = a;
            }
            return a;
        }

        void Paint(int x, int y) { tilemap.SetTile(new Vector3Int(x, y, 0), TileFor(f.tiles[x, y], x, y)); }
        void PaintStairs() { if (f.stairsX >= 0) Paint(f.stairsX, f.stairsY); }

        void SpawnSlime(float x, float y, int hp)
        {
            var subj = (Subject)rng.Next(0, SubjectInfo.Count);
            int rgb = SubjectInfo.CrystalRgb(subj);
            var sl = new Slime { b = new TopBody(x, y, 0.35f), subject = subj, hp = hp, normal = PixelArt.Slime(rgb, false), squash = PixelArt.Slime(rgb, true), moveT = (float)rng.NextDouble() };
            sl.shadow = MakeSprite("SlimeShadow", PixelArt.ShadowBlob(), -1, floorRoot.transform);
            sl.sr = MakeSprite("Slime", sl.normal, 0, floorRoot.transform);
            slimes.Add(sl);
        }

        // ---------- SPUM (optional) ----------
        GameObject spum; Animator spumAnim;

        /// <summary>Put a prefab named "AcademiaPlayer" in any Resources folder to replace the code-drawn player.</summary>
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
            spum.transform.localScale = new Vector3(faceX > 0 ? -sc : sc, sc, sc);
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

        // ---------- frame update ----------

        void Update()
        {
            if (ended) return;
            float dt = Mathf.Min(Time.deltaTime, 1f / 30f);
            var b = app.balance;
            timeLeft -= dt; invuln -= dt; attackCd -= dt; animT += dt; slashT -= dt;
            if (timeLeft <= 0) { if (boss != null) Finish("시간이 다 됐어요. 다음에 다시 도전해요", true); else Finish("탐험 시간이 끝났어요", false); return; }

            ReadTouches();

            // movement: joystick or WASD / arrows
            Vector2 mv = stick;
            if (keys.Contains(KeyCode.A) || keys.Contains(KeyCode.LeftArrow)) mv.x -= 1;
            if (keys.Contains(KeyCode.D) || keys.Contains(KeyCode.RightArrow)) mv.x += 1;
            if (keys.Contains(KeyCode.W) || keys.Contains(KeyCode.UpArrow)) mv.y += 1;
            if (keys.Contains(KeyCode.S) || keys.Contains(KeyCode.DownArrow)) mv.y -= 1;
            if (mv.sqrMagnitude > 1) mv.Normalize();
            bool moving = mv.sqrMagnitude > 0.04f;
            if (moving) { var n = mv.normalized; faceX = n.x; faceY = n.y; }
            player.Move((mv.x * b.moveSpeed + kx) * dt, (mv.y * b.moveSpeed + ky) * dt, f);
            kx *= 0.85f; ky *= 0.85f;

            if ((attackHeld || attackTap || keys.Contains(KeyCode.F) || keys.Contains(KeyCode.J) || keys.Contains(KeyCode.Space)) && attackCd <= 0) { Attack(); attackCd = 0.28f; }
            attackTap = false;
            if (pointerHeld && attackCd <= 0) { ActAtPointer(); attackCd = 0.28f; }

            // stairs
            if (f.stairsX >= 0 && stairsOpen && Mathf.FloorToInt(player.x) == f.stairsX && Mathf.FloorToInt(player.y) == f.stairsY)
            {
                if (floorNo < lastFloor) { floorNo++; BuildFloor(); return; }
                if (gateIsBoss)
                {
                    hearts = Mathf.Min(maxHearts, hearts + 2);
                    timeLeft = Mathf.Max(timeLeft, b.bossSeconds);
                    EnterBossRoom(BossCatalog.ForRegion(region));
                    Float(player.x, player.y + 2f, "보스 문 앞에서 하트 +2", new Color(1f, 0.6f, 0.7f));
                    return;
                }
                Finish(lastFloor + "층까지 탐험 완료!", false); return;
            }

            if (UpdateSlimes(dt)) return;
            if (boss != null && UpdateBoss(dt)) return;
            Visuals(dt, moving);
        }

        bool UpdateSlimes(float dt)
        {
            int alive = 0;
            foreach (var s in slimes)
            {
                if (s.hp <= 0) continue;
                alive++;
                s.moveT -= dt; s.hurtT -= dt;
                float d = player.Dist(s.b.x, s.b.y);
                if (s.moveT <= 0)
                {
                    s.moveT = 0.9f + (float)rng.NextDouble() * 0.5f;
                    if (d < 6.5f) { s.dx = (player.x - s.b.x) / Mathf.Max(d, 0.01f); s.dy = (player.y - s.b.y) / Mathf.Max(d, 0.01f); }
                    else { float a = (float)rng.NextDouble() * Mathf.PI * 2f; s.dx = Mathf.Cos(a); s.dy = Mathf.Sin(a); }
                }
                bool hopping = s.moveT > 0.45f;
                float sp = hopping ? (d < 6.5f ? 2.6f : 1.2f) : 0f;
                s.b.Move((s.dx * sp + s.kx) * dt, (s.dy * sp + s.ky) * dt, f);
                s.kx *= 0.85f; s.ky *= 0.85f;
                s.sr.sprite = hopping ? s.normal : s.squash;
                s.sr.color = s.hurtT > 0 ? new Color(1f, 0.55f, 0.55f) : Color.white;
                float lift = hopping ? Mathf.Sin((s.moveT - 0.45f) / 0.5f * Mathf.PI) * 0.25f : 0f;
                Place(s.sr, s.b.x, s.b.y - 0.35f + lift, s.b.y);
                Place(s.shadow, s.b.x, s.b.y - 0.35f, s.b.y + 0.01f);
                if (player.Overlaps(s.b) && Hurt(s.b.x, s.b.y)) return true;
            }
            if (!stairsOpen && boss == null && alive == 0 && f.stairsX >= 0)
            {
                stairsOpen = true; PaintStairs();
                Float(f.stairsX + 0.5f, f.stairsY + 1.4f, floorNo >= lastFloor ? (gateIsBoss ? "보스 문이 열렸어요!" : "귀환 계단이 열렸어요") : "계단이 열렸어요!", new Color(0.5f, 1f, 0.7f));
            }
            return false;
        }

        void Visuals(float dt, bool moving)
        {
            float bob = moving ? Mathf.Abs(Mathf.Sin(animT * 12f)) * 0.08f : 0f;
            Place(playerSr, player.x, player.y - 0.4f + bob, player.y);
            Place(playerShadow, player.x, player.y - 0.4f, player.y + 0.01f);
            playerSr.flipX = faceX < 0;
            if (spum == null) playerSr.sprite = moving && ((int)(animT * 8) % 2 == 1) ? playerFrames[1] : playerFrames[0];
            SpumAnimate(moving);
            playerSr.color = invuln > 0 && ((int)(animT * 16) % 2 == 0) ? new Color(1, 1, 1, 0.4f) : Color.white;
            slashSr.enabled = slashT > 0;
            if (slashSr.enabled) slashSr.transform.position = new Vector3(player.x, player.y, 0);
            slashSr.sortingOrder = Order(player.y) + 1;
            var dTarget = new Vector3(player.x - Mathf.Sign(faceX == 0 ? 1 : faceX) * 0.9f, player.y + 1.3f + Mathf.Sin(animT * 3f) * 0.15f, 0);
            drone.position = Vector3.Lerp(drone.position, dTarget, dt * 6f);
            drone.GetComponent<SpriteRenderer>().sortingOrder = Order(player.y - 2f);
            for (int i = floaters.Count - 1; i >= 0; i--) { floaters[i].t -= dt; floaters[i].pos.y += dt * 0.8f; if (floaters[i].t <= 0) floaters.RemoveAt(i); }

            var cam = Camera.main;
            if (cam == null) return;
            cam.backgroundColor = boss != null ? (Color)new Color32(0x1A, 0x08, 0x10, 255) : (Color)new Color32(0x0C, 0x0E, 0x18, 255);
            cam.transform.position = Vector3.Lerp(cam.transform.position, CamTarget(cam), dt * 8f);
        }

        Vector3 CamTarget(Camera cam)
        {
            float halfH = cam.orthographicSize, halfW = halfH * cam.aspect;
            float W = DungeonFloor.W, H = DungeonFloor.H;
            float cx = halfW * 2 >= W ? W / 2f : Mathf.Clamp(player.x, halfW, W - halfW);
            float cy = halfH * 2 >= H ? H / 2f : Mathf.Clamp(player.y, halfH, H - halfH);
            return new Vector3(cx, cy, -10);
        }

        void SnapCamera() { var cam = Camera.main; if (cam != null) cam.transform.position = CamTarget(cam); }

        static int Order(float y) { return 1000 - Mathf.RoundToInt(y * 20f); }
        static void Place(SpriteRenderer sr, float x, float y, float sortY) { sr.transform.position = new Vector3(x, y, 0); sr.sortingOrder = Order(sortY); }

        // ---------- combat ----------

        /// <summary>Damages the player (with i-frames and knockback). Returns true if the run ended.</summary>
        bool Hurt(float fromX, float fromY)
        {
            if (invuln > 0 || ended) return false;
            invuln = 1f;
            float d = Mathf.Max(0.01f, player.Dist(fromX, fromY));
            kx = (player.x - fromX) / d * 9f; ky = (player.y - fromY) / d * 9f;
            if (ArmorTier >= 1 && rng.NextDouble() < 0.25) { Float(player.x, player.y + 1.6f, "막았다!", Color.cyan); return false; }
            hearts--; Float(player.x, player.y + 1.6f, "-1", new Color(1f, 0.4f, 0.4f));
            if (hearts > 0) return false;
            Finish(boss != null ? "쓰러졌어요. 공부로 장비를 키워서 다시 도전해요" : "쓰러졌어요. 모은 재료의 절반만 가져가요", true);
            return true;
        }

        /// <summary>Attack button: nearest enemy in reach, otherwise the nearest rock or chest, otherwise a swing.</summary>
        void Attack()
        {
            var b = app.balance;
            SpumAttack();
            float reach = b.attackReach * 0.8f;
            Slime best = null; float bd = 999;
            foreach (var s in slimes) { if (s.hp <= 0) continue; float d = player.Dist(s.b.x, s.b.y); if (d < bd) { bd = d; best = s; } }
            float bossD = boss != null && bossHp > 0 ? player.Dist(bossBody.x, bossBody.y) - bossBody.half : 999;
            if (bossD <= reach && bossD < bd) { Swing(bossBody.x, bossBody.y); HitBoss(); return; }
            if (best != null && bd <= reach) { Swing(best.b.x, best.b.y); Hit(best); return; }

            int bx = -1, by = -1; float cd = 999;
            int px = Mathf.FloorToInt(player.x), py = Mathf.FloorToInt(player.y);
            for (int x = px - 2; x <= px + 2; x++)
                for (int y = py - 2; y <= py + 2; y++)
                {
                    if (!f.In(x, y) || !DungeonFloor.Breakable(f.tiles[x, y])) continue;
                    float d = player.Dist(x + 0.5f, y + 0.5f);
                    // prefer cells in the facing direction
                    float dot = ((x + 0.5f - player.x) * faceX + (y + 0.5f - player.y) * faceY) / Mathf.Max(d, 0.01f);
                    float score = d - dot * 0.4f;
                    if (d <= b.breakReach && score < cd) { cd = score; bx = x; by = y; }
                }
            if (bx >= 0) { Swing(bx + 0.5f, by + 0.5f); HitCell(bx, by); return; }
            Swing(player.x + faceX, player.y + faceY);
        }

        void Swing(float tx, float ty)
        {
            float ang = Mathf.Atan2(ty - player.y, tx - player.x) * Mathf.Rad2Deg;
            slashSr.transform.rotation = Quaternion.Euler(0, 0, ang);
            slashT = 0.12f;
            if (Mathf.Abs(tx - player.x) > 0.1f) faceX = Mathf.Sign(tx - player.x);
        }

        void Hit(Slime s)
        {
            s.hp -= 1 + WeaponTier; s.hurtT = 0.2f;
            float d = Mathf.Max(0.01f, player.Dist(s.b.x, s.b.y));
            s.kx = (s.b.x - player.x) / d * 10f; s.ky = (s.b.y - player.y) / d * 10f;
            if (s.hp > 0) return;
            s.sr.gameObject.SetActive(false); s.shadow.gameObject.SetActive(false);
            if (boss != null) return;   // boss minions drop nothing
            AddLoot("gel", 1 + rng.Next(0, 2), s.b.x, s.b.y + 0.6f);
            if (rng.NextDouble() < 0.3) AddLoot(SubjectInfo.CrystalId(s.subject), 1, s.b.x, s.b.y + 1.1f);
        }

        void HitCell(int x, int y)
        {
            var t = f.tiles[x, y];
            if (DungeonFloor.IsChest(t))
            {
                var got = new List<KeyValuePair<string, int>>();
                DungeonLoot.Roll(t, rng, dominant, got);
                Float(x + 0.5f, y + 1.2f, t == DTile.ChestGold ? "황금 상자!" : t == DTile.ChestIron ? "철 상자!" : "나무 상자!", new Color(1f, 0.85f, 0.3f));
                foreach (var kv in got) AddLoot(kv.Key, kv.Value, x + 0.5f, y + 0.6f);
                Break(x, y);
                return;
            }
            int need = DungeonFloor.Hits(t, PickTier);
            int key = x * 100 + y;
            int h; hits.TryGetValue(key, out h); h++;
            if (h >= need)
            {
                hits.Remove(key); crackSr.enabled = false;
                var drop = f.DropOf(x, y);
                Break(x, y);
                if (drop != null) AddLoot(drop, 1, x + 0.5f, y + 0.5f);
            }
            else
            {
                hits[key] = h;
                crackSr.enabled = true; crackSr.transform.position = new Vector3(x + 0.5f, y + 0.5f, 0);
            }
        }

        void Break(int x, int y)
        {
            string k = DungeonFloor.Key(region, floorNo, x, y);
            if (!app.data.dungeonBroken.Contains(k)) app.data.dungeonBroken.Add(k);
            f.tiles[x, y] = DTile.Floor;
            Paint(x, y);
        }

        /// <summary>Mouse / single tap on a slime, rock or chest (PC convenience).</summary>
        void ActAtPointer()
        {
            var cam = Camera.main; if (cam == null) return;
            var p = cam.ScreenToWorldPoint(new Vector3(pointerScreen.x, Screen.height - pointerScreen.y, 10));
            foreach (var s in slimes)
                if (s.hp > 0 && Mathf.Abs(s.b.x - p.x) < 0.7f && Mathf.Abs(s.b.y - p.y) < 0.8f)
                {
                    if (player.Dist(s.b.x, s.b.y) <= app.balance.attackReach) { Swing(s.b.x, s.b.y); Hit(s); } else Float(p.x, p.y, "너무 멀어요", Color.gray);
                    return;
                }
            if (boss != null && bossHp > 0 && Mathf.Abs(bossBody.x - p.x) < 1.6f && Mathf.Abs(bossBody.y - p.y) < 1.8f)
            {
                if (player.Dist(bossBody.x, bossBody.y) - bossBody.half <= app.balance.attackReach) { Swing(bossBody.x, bossBody.y); HitBoss(); } else Float(p.x, p.y, "너무 멀어요", Color.gray);
                return;
            }
            int x = Mathf.FloorToInt(p.x), y = Mathf.FloorToInt(p.y);
            if (!f.In(x, y) || !DungeonFloor.Breakable(f.tiles[x, y])) return;
            if (player.Dist(x + 0.5f, y + 0.5f) > app.balance.breakReach + 0.3f) { Float(x + 0.5f, y + 0.5f, "너무 멀어요", Color.gray); return; }
            Swing(x + 0.5f, y + 0.5f); HitCell(x, y);
        }

        // ---------- boss ----------

        /// <summary>Boss patterns: jump-slam on a red warning ring, summon slimes, telegraphed dash. Returns true if the run ended.</summary>
        bool UpdateBoss(float dt)
        {
            var bb = bossBody;
            bossT -= dt; bossFlash -= dt;
            float idle = bossHp < boss.hp / 2 ? 0.8f : 1.4f;
            float d = Mathf.Max(0.01f, player.Dist(bb.x, bb.y));
            float ux = (player.x - bb.x) / d, uy = (player.y - bb.y) / d;

            switch (bossState)
            {
                case 0:   // drift toward the player, then pick a pattern
                    bb.Move(ux * 1.3f * dt, uy * 1.3f * dt, f);
                    if (bossT > 0) break;
                    int pick = rng.Next(0, 3);
                    if (pick == 0)
                    {
                        bossState = 1; bossT = 1.0f; teleX = player.x; teleY = player.y;
                        teleSr.enabled = true; teleSr.transform.position = new Vector3(teleX, teleY, 0);
                    }
                    else if (pick == 1)
                    {
                        int alive = 0; foreach (var s in slimes) if (s.hp > 0) alive++;
                        if (alive < 4)
                        {
                            SpawnSlime(Mathf.Clamp(bb.x - 2f, 2, DungeonFloor.W - 2), bb.y, 2); SpawnSlime(Mathf.Clamp(bb.x + 2f, 2, DungeonFloor.W - 2), bb.y, 2);
                            Float(bb.x, bb.y + 2.6f, boss.kind == 0 ? "알림 폭탄!" : "노이즈 소환!", new Color(1f, 0.6f, 0.4f));
                        }
                        bossT = idle;
                    }
                    else { bossState = 2; bossT = 0.7f; dashX = ux; dashY = uy; Float(bb.x, bb.y + 2.6f, "돌진 준비!", new Color(1f, 0.8f, 0.3f)); }
                    break;
                case 1:   // jump toward the ring, land when the timer ends
                    {
                        float k = 1f - Mathf.Clamp01(bossT / 1.0f);
                        bb.x = Mathf.Lerp(bb.x, teleX, dt * 3f); bb.y = Mathf.Lerp(bb.y, teleY, dt * 3f);
                        hop = Mathf.Sin(k * Mathf.PI) * 2.2f;
                        teleSr.color = new Color(1, 1, 1, 0.5f + 0.5f * Mathf.Sin(animT * 20f));
                        if (bossT <= 0)
                        {
                            hop = 0; teleSr.enabled = false; bossState = 0; bossT = idle;
                            while (bb.Blocked(f)) { bb.x += Mathf.Sign(DungeonFloor.W / 2f - bb.x) * 0.2f; bb.y += Mathf.Sign(DungeonFloor.H / 2f - bb.y) * 0.2f; }
                            if (player.Dist(teleX, teleY) < 1.6f && Hurt(teleX, teleY)) return true;
                            Float(teleX, teleY + 1f, "쿵!", new Color(1f, 0.7f, 0.4f));
                        }
                    }
                    break;
                case 2:   // wind-up
                    if (bossT <= 0) { bossState = 3; bossT = 0.9f; }
                    break;
                case 3:   // dash until a wall or the timer
                    {
                        float ox = bb.x, oy = bb.y;
                        bb.Move(dashX * 11f * dt, dashY * 11f * dt, f);
                        bool stuck = Mathf.Abs(bb.x - ox) + Mathf.Abs(bb.y - oy) < 0.02f;
                        if (bossT <= 0 || stuck) { bossState = 0; bossT = idle; }
                    }
                    break;
            }

            bool open = bossState == 2 || bossState == 3 || bossFlash > 0;
            bossSr.sprite = open ? bossOpen : bossClosed;
            bossSr.flipX = ux > 0;
            bossSr.color = bossFlash > 0 ? new Color(1f, 0.55f, 0.55f) : (bossState == 2 && ((int)(animT * 12) % 2 == 0) ? new Color(1f, 1f, 0.6f) : Color.white);
            Place(bossSr, bb.x, bb.y - 1.0f + hop, bb.y);
            Place(bossShadow, bb.x, bb.y - 1.0f, bb.y + 0.01f);
            if (hop < 0.6f && player.Overlaps(bb) && Hurt(bb.x, bb.y)) return true;
            return false;
        }

        void HitBoss()
        {
            float mult = 1f;
            if (app.data.ledger.goalBonusGiven)
            {
                mult = app.balance.goalBuffMultiplier;
                if (!buffShown) { buffShown = true; Float(player.x, player.y + 2f, "오늘 목표 달성 버프! 공격력 x" + mult, new Color(0.5f, 1f, 0.7f)); }
            }
            int dmg = Mathf.CeilToInt((1 + WeaponTier) * mult);
            bossHp -= dmg; bossFlash = 0.15f;
            Float(bossBody.x + Random.Range(-0.6f, 0.6f), bossBody.y + 2.2f, "-" + dmg, new Color(1f, 0.9f, 0.5f));
            if (bossHp > 0) return;
            bossHp = 0; bossWon = true;
            foreach (var s in slimes) if (s.hp > 0) { s.hp = 0; s.sr.gameObject.SetActive(false); s.shadow.gameObject.SetActive(false); }
            Finish(boss.name + " 처치!", false);
        }

        // ---------- loot and ending ----------

        void AddLoot(string id, int n, float x, float y)
        {
            int cur; runLoot.TryGetValue(id, out cur); runLoot[id] = cur + n;
            lootOrder.Remove(id); lootOrder.Insert(0, id);
            Float(x, y, "+" + n + " " + Catalog.MaterialName(id), new Color(0.6f, 1f, 0.75f));
        }

        void Float(float x, float y, string s, Color c) { floaters.Add(new Floater { pos = new Vector3(x, y, 0), text = s, col = c, t = 1.6f }); }

        void Finish(string reason, bool died)
        {
            ended = true; endReason = reason; pointerHeld = false; attackHeld = false; stick = Vector2.zero;
            finalLoot = new List<KeyValuePair<string, int>>();
            foreach (var kv in runLoot)
            {
                int n = died ? Mathf.FloorToInt(kv.Value * app.balance.deathKeepRatio) : kv.Value;
                if (n > 0) finalLoot.Add(new KeyValuePair<string, int>(kv.Key, n));
            }
            if (bossWon) finalLoot.AddRange(boss.rewards);
            app.Save();
        }

        void Close()
        {
            app.EndExplore(finalLoot, bossWon ? boss : null);
            if (root != null) Destroy(root);
            var cam = Camera.main; if (cam != null) { cam.transform.position = new Vector3(0, 0, -10); cam.backgroundColor = new Color32(0x10, 0x14, 0x2A, 255); }
            enabled = false;
        }

        // ---------- input ----------

        Rect rStickArea, rAttack, rBack;
        Vector2 stickCenter; const float StickRadius = 90f;

        /// <summary>
        /// Multi-touch for phones and tablets: any finger in the left part of the screen drives the joystick,
        /// a finger on the attack button keeps attacking. Works with both input backends.
        /// </summary>
        void ReadTouches()
        {
            touches.Clear();
#if ENABLE_INPUT_SYSTEM
            var ts = UnityEngine.InputSystem.Touchscreen.current;
            if (ts != null)
                foreach (var t in ts.touches)
                    if (t.press.isPressed) touches.Add(t.position.ReadValue());
#elif ENABLE_LEGACY_INPUT_MANAGER
            for (int i = 0; i < Input.touchCount; i++)
            {
                var t = Input.GetTouch(i);
                if (t.phase != TouchPhase.Ended && t.phase != TouchPhase.Canceled) touches.Add(t.position);
            }
#endif
            if (touches.Count == 0)
            {
                if (Time.unscaledTime - touchSeen < 0.3f) { stick = Vector2.zero; attackHeld = false; }
                return;
            }
            touchSeen = Time.unscaledTime;
            float u = Screen.height / 720f;
            bool stickFound = false, attackFound = false;
            foreach (var sp in touches)
            {
                var v = new Vector2(sp.x / u, (Screen.height - sp.y) / u);   // virtual GUI coords
                if (rAttack.Contains(v) || (v - rAttack.center).magnitude < rAttack.width * 0.75f) { attackFound = true; continue; }
                if (rBack.Contains(v)) continue;
                if (!stickFound && rStickArea.Contains(v)) { stickFound = true; stick = Vector2.ClampMagnitude((v - stickCenter) / StickRadius, 1f); stick.y = -stick.y; }
            }
            if (!stickFound) stick = Vector2.zero;
            attackHeld = attackFound;
        }

        bool TouchMode { get { return Time.unscaledTime - touchSeen < 0.5f; } }

        void OnGUI()
        {
            var e = Event.current;
            Vector2 raw = e.mousePosition;
            float vw = app.BeginScaledGUI();
            float u = Screen.height / 720f;
            Vector2 v = raw / u;

            stickCenter = new Vector2(150, 720 - 150);
            rStickArea = new Rect(0, 200, vw * 0.45f, 520);
            rAttack = new Rect(vw - 210, 720 - 210, 170, 170);
            rBack = new Rect(vw - 190, 16, 170, 52);

            if (!ended)
            {
                if (e.type == EventType.KeyDown && e.keyCode != KeyCode.None) keys.Add(e.keyCode);
                if (e.type == EventType.KeyUp) keys.Remove(e.keyCode);
                if (e.type == EventType.MouseDown && rBack.Contains(v)) { if (boss != null) Finish("보스전을 포기했어요", true); else Finish("탐험을 마치고 돌아왔어요", false); e.Use(); }
                else if (!TouchMode)   // mouse on PC (touches are read in ReadTouches)
                {
                    if (e.type == EventType.MouseDown)
                    {
                        if ((v - rAttack.center).magnitude < rAttack.width * 0.6f) { mouseAttack = true; attackHeld = true; attackTap = true; e.Use(); }
                        else if ((v - stickCenter).magnitude < StickRadius * 1.6f) { mouseStick = true; e.Use(); }
                        else if (v.y > 90) { pointerHeld = true; pointerScreen = raw; attackCd = 0; e.Use(); }
                    }
                    if ((e.type == EventType.MouseDrag || e.type == EventType.MouseDown) && mouseStick) { stick = Vector2.ClampMagnitude((v - stickCenter) / StickRadius, 1f); stick.y = -stick.y; }
                    if (e.type == EventType.MouseDrag && pointerHeld) pointerScreen = raw;
                    if (e.type == EventType.MouseUp)
                    {
                        if (mouseStick) stick = Vector2.zero;
                        if (mouseAttack) attackHeld = false;
                        mouseStick = mouseAttack = pointerHeld = false; crackSr.enabled = false;
                    }
                }
            }

            // floaters
            var cam = Camera.main;
            if (cam != null)
                foreach (var fl in floaters)
                {
                    var sp = cam.WorldToScreenPoint(fl.pos);
                    var old = GUI.color; GUI.color = new Color(fl.col.r, fl.col.g, fl.col.b, Mathf.Clamp01(fl.t));
                    GUI.Label(new Rect(sp.x / u - 200, (Screen.height - sp.y) / u - 14, 400, 30), "<b>" + fl.text + "</b>", Center(app.Text));
                    GUI.color = old;
                }

            // status
            GUI.Box(new Rect(12, 12, 440, 78), GUIContent.none, app.Panel);
            string heartsTxt = new string('♥', Mathf.Max(0, hearts)) + "<color=#555>" + new string('♥', Mathf.Max(0, maxHearts - hearts)) + "</color>";
            int secs = Mathf.Max(0, Mathf.CeilToInt(timeLeft));
            string where = boss != null ? boss.subtitle : floorNo + "/" + lastFloor + "F";
            GUI.Label(new Rect(26, 16, 420, 34), "<color=#FF6A7A>" + heartsTxt + "</color>   <b>" + (secs / 60) + ":" + (secs % 60).ToString("00") + "</b>   <b>" + where + "</b>", app.Text);
            int left = 0; foreach (var s in slimes) if (s.hp > 0) left++;
            string sub = region + "지역 " + Progress.RegionName(region) + (boss == null ? (stairsOpen ? " · 계단 열림" : " · 남은 슬라임 " + left) : (app.data.ledger.goalBonusGiven ? " · 목표 달성 버프 x" + app.balance.goalBuffMultiplier : " · 오늘 목표를 채우면 공격력 x" + app.balance.goalBuffMultiplier));
            GUI.Label(new Rect(26, 50, 420, 30), sub, app.Small);
            if (boss != null)
            {
                GUI.Label(new Rect(vw / 2 - 260, 20, 520, 30), "<b>" + boss.name + "</b>  " + bossHp + " / " + boss.hp, Center(app.Text));
                app.Bar(new Rect(vw / 2 - 260, 52, 520, 18), bossHp / (float)boss.hp, new Color(1f, 0.35f, 0.4f));
            }
            else if (lootOrder.Count > 0)
            {
                var sb = new System.Text.StringBuilder();
                for (int i = 0; i < lootOrder.Count && i < 5; i++) sb.Append(Catalog.MaterialName(lootOrder[i])).Append(" ").Append(runLoot[lootOrder[i]]).Append("   ");
                GUI.Box(new Rect(470, 12, vw - 680, 44), GUIContent.none, app.Panel); GUI.Label(new Rect(484, 18, vw - 700, 34), sb.ToString(), app.Small);
            }

            if (!ended)
            {
                GUI.Box(rBack, boss != null ? "<b>포기</b>" : "<b>귀환</b>", Center(app.Btn));
                // joystick
                var old = GUI.color;
                GUI.color = new Color(1, 1, 1, 0.35f);
                GUI.DrawTexture(new Rect(stickCenter.x - StickRadius, stickCenter.y - StickRadius, StickRadius * 2, StickRadius * 2), ringTex);
                GUI.color = new Color(1, 1, 1, stick.sqrMagnitude > 0.01f ? 0.85f : 0.55f);
                var knob = stickCenter + new Vector2(stick.x, -stick.y) * StickRadius;
                GUI.DrawTexture(new Rect(knob.x - 42, knob.y - 42, 84, 84), dotTex);
                // attack
                GUI.color = attackHeld ? new Color(1f, 0.55f, 0.55f, 0.95f) : new Color(1f, 0.35f, 0.4f, 0.75f);
                GUI.DrawTexture(rAttack, dotTex);
                GUI.color = old;
                GUI.Label(rAttack, "<size=30><b>공격</b></size>", Center(app.Text));
                if (!TouchMode) GUI.Label(new Rect(vw / 2 - 380, 720 - 40, 760, 30), "WASD·방향키 이동 · F/Space 공격(가까운 적 → 바위·상자 자동 조준) · 바위나 슬라임을 눌러도 공격", Center(app.Small));
            }
            else
            {
                var r = new Rect(vw / 2 - 330, 150, 660, 420);
                GUI.Box(r, GUIContent.none, app.Panel);
                GUILayout.BeginArea(new Rect(r.x + 24, r.y + 18, r.width - 48, r.height - 36));
                GUILayout.Label("<b>" + endReason + "</b>", app.Title);
                GUILayout.Space(8);
                if (finalLoot.Count == 0) GUILayout.Label(boss != null ? "보상 없음. 쓴 게이지는 돌아오지 않아요." : "가져온 재료가 없어요.", app.Text);
                else GUILayout.Label("가져온 것", app.Small);
                foreach (var kv in finalLoot) GUILayout.Label("· " + Catalog.MaterialName(kv.Key) + "  x" + kv.Value, app.Text);
                GUILayout.FlexibleSpace();
                string tip = boss != null
                    ? (bossWon ? (boss.weekly ? "보스 정수로 2등급 장비를 만들 수 있어요." : "지역 보스를 쓰러뜨렸어요! 보스 · 지역 탭에서 다음 지역을 열어 보세요.") : "공부로 게이지를 채우고 장비를 키워서 다시 도전해요.")
                    : "깬 바위와 연 상자는 이번 주 동안 그대로예요. 매주 새 던전이 생겨요.";
                GUILayout.Label(tip, app.Small);
                if (GUILayout.Button("학생 룸으로", app.Btn, GUILayout.Height(52))) Close();
                GUILayout.EndArea();
            }
        }

        // ---------- helpers ----------

        Material MakeMaterial()
        {
            var sh = Shader.Find("Universal Render Pipeline/2D/Sprite-Unlit-Default");
            if (sh == null) sh = Shader.Find("Sprites/Default");
            return sh != null ? new Material(sh) : null;
        }

        SpriteRenderer MakeSprite(string name, Sprite s, int order, Transform parent)
        {
            var go = new GameObject(name); go.transform.SetParent(parent);
            var sr = go.AddComponent<SpriteRenderer>(); sr.sprite = s; sr.sortingOrder = order;
            if (spriteMat != null) sr.material = spriteMat;
            return sr;
        }

        static Texture2D Circle(int size, bool ring)
        {
            var t = new Texture2D(size, size, TextureFormat.RGBA32, false) { filterMode = FilterMode.Bilinear };
            float c = size / 2f;
            for (int x = 0; x < size; x++)
                for (int y = 0; y < size; y++)
                {
                    float d = Mathf.Sqrt((x + 0.5f - c) * (x + 0.5f - c) + (y + 0.5f - c) * (y + 0.5f - c));
                    float a = Mathf.Clamp01(c - d);   // anti-aliased edge
                    if (ring) a *= Mathf.Clamp01(d - (c - 6f));
                    t.SetPixel(x, y, new Color(1, 1, 1, ring ? Mathf.Max(a, d < c ? 0.25f : 0f) : a));
                }
            t.Apply();
            return t;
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
