// PROTOTYPE - NOT FOR PRODUCTION
// The walkable world (2026-12-01, user's sketch + genre reference):
//   Town  : cozy, no combat. House = study room UI, lab + master NPC, north road = dungeon menu, east road = field.
//   Field : forest path walked upward in 7 sections. Slimes (passive until provoked), rocks, chests,
//           traveller quests, bonus altars at 3 and 6, level-up perk picks, boss gate at the top.
//   Boss  : boss hall (from the field gate or the north road).
// Controls: left joystick + right action/attack button (multi-touch), or WASD + F/Space/E.
using System.Collections.Generic;
using Academia.Core;
using UnityEngine;

namespace Academia.Game
{
    public class WorldMode : MonoBehaviour
    {
        enum Mode { Town, Field, Boss }
        enum Popup { None, Talk, Quest, Perk, Altar, Start, Road, Lab, Result }

        class Slime
        {
            public TopBody b; public SpriteRenderer sr, shadow; public int hp, maxHp, state; public bool aggro;
            public float moveT, hurtT, kx, ky, dx, dy, orbCd, stateT, tx, ty; public Subject subject; public Sprite normal, squash, alt;
            public MonsterKind kind; public MonsterStats st;
        }
        class Shot { public float x, y, vx, vy, life; public SpriteRenderer sr; }
        readonly List<Shot> shots = new List<Shot>();
        Sprite sporeSprite;
        class Floater { public Vector3 pos; public string text; public Color col; public float t; }
        class SpotView { public Spot spot; public SpriteRenderer sr; public bool used; }

        AcademiaApp app;
        Mode mode = Mode.Town;
        MapGrid map;
        GameObject root, mapRoot;
        UnityEngine.Tilemaps.Tilemap tilemap;
        readonly Dictionary<int, UnityEngine.Tilemaps.Tile> tileCache = new Dictionary<int, UnityEngine.Tilemaps.Tile>();
        Material spriteMat;
        int style;

        TopBody player; SpriteRenderer playerSr, playerShadow, slashSr, crackSr; Sprite[] playerFrames; Transform drone;
        float kx, ky, slashT;
        readonly List<Slime> slimes = new List<Slime>();
        readonly List<SpotView> spots = new List<SpotView>();
        readonly List<Floater> floaters = new List<Floater>();
        readonly List<SpriteRenderer> orbs = new List<SpriteRenderer>();
        readonly Dictionary<int, int> hits = new Dictionary<int, int>();
        readonly Dictionary<string, int> runLoot = new Dictionary<string, int>();
        readonly List<string> lootOrder = new List<string>();
        System.Random rng;
        Subject dominant;
        int region = 1, sections = 7, bestSection = 1;
        bool gateIsBoss;
        Sprite[] fireFrames; SpriteRenderer fireSr; SpriteRenderer startSr;
        Texture2D miniTex;

        // run state
        RunPerks perks = new RunPerks();
        QuestBook questBook = new QuestBook();
        int pendingLevelUps; Perk[] offer;
        SpotView talkingTo; FieldQuest offered; string talkText = "";

        // boss
        BossDef boss; TopBody bossBody; SpriteRenderer bossSr, bossShadow, teleSr; Sprite bossOpen, bossClosed;
        int bossHp, bossState; float bossT, bossFlash, dashX, dashY, teleX, teleY, hop, bossOrbCd; bool buffShown, bossWon;

        int hearts, maxHearts; float invuln, timeLeft, attackCd, animT;
        float faceX = 1, faceY;
        Popup popup = Popup.None; string resultTitle = ""; List<KeyValuePair<string, int>> finalLoot;
        string nearGate = "";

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
        bool InRun { get { return mode != Mode.Town; } }
        /// <summary>True while walking in town (no run or boss fight).</summary>
        public bool InTown { get { return mode == Mode.Town; } }

        /// <summary>Hooks the world to the app. Call once.</summary>
        public void Init(AcademiaApp owner)
        {
            app = owner;
            spriteMat = MakeMaterial();
            ringTex = Circle(96, true); dotTex = Circle(64, false);
            fireFrames = new[] { PixelArt.Campfire(0), PixelArt.Campfire(1) };
            root = new GameObject("World");
            playerFrames = new[] { PixelArt.Player(0), PixelArt.Player(1) };
            playerShadow = MakeSprite("PlayerShadow", PixelArt.ShadowBlob(), -1, root.transform);
            playerSr = MakeSprite("Player", playerFrames[0], 0, root.transform);
            slashSr = MakeSprite("Slash", PixelArt.Slash(), 0, root.transform); slashSr.enabled = false;
            drone = MakeSprite("Partner", PixelArt.Drone(), 0, root.transform).transform;
            AttachSpum();
        }

        /// <summary>Shows or hides the world (hidden while the student is inside the house).</summary>
        public void SetVisible(bool v) { if (root != null) root.SetActive(v); enabled = v; }

        // ---------- entering places ----------

        /// <summary>Loads the town. fromHouse puts the player at the house door, otherwise at the east road.</summary>
        public void EnterTown(bool fromHouse)
        {
            mode = Mode.Town; boss = null;
            map = TownGen.Generate(); style = 0;
            BuildMap();
            var at = map.FindSpot(fromHouse ? "house" : "gate_east");
            player = new TopBody(at.x + (fromHouse ? 0.5f : -1.5f), at.y + 0.5f - (fromHouse ? 0.3f : 0f), 0.32f);
            hearts = maxHearts = app.balance.playerHearts + ArmorTier;
            perks = new RunPerks(); RefreshOrbs();
            var cam = Camera.main; if (cam != null) cam.orthographicSize = 6.5f;
            SnapCamera();
            popup = Popup.None; nearGate = "";
        }

        /// <summary>Starts a field run (gauge already paid).</summary>
        public void StartField(int regionNo)
        {
            var b = app.balance;
            region = regionNo; mode = Mode.Field; boss = null;
            sections = Mathf.Max(1, b.dungeonFloors); bestSection = 1;
            dominant = app.data.ledger.DominantSubjectToday();
            rng = new System.Random(app.Today.DayOfYear * 31 + app.data.expeditions);
            int daySeed = app.Today.DayOfYear + app.Today.Year * 400;
            map = FieldGen.Generate(region, sections, app.Week, daySeed, dominant, b.slimesBase);
            map.Apply(app.data.dungeonBroken);
            style = region >= 2 ? 1 : 0;
            var rb = BossCatalog.ForRegion(region);
            gateIsBoss = rb != null && region == app.data.progress.unlockedRegion && app.data.progress.CanFightRegionBoss(app.data.loadout.GearScore(b));
            BuildMap();
            player = new TopBody(map.spawnX + 0.5f, map.spawnY + 0.5f, 0.32f);
            foreach (var s in map.slimeSpawns) { int sec = FieldGen.SectionOf(s[1], sections); SpawnSlime(s[0] + 0.5f, s[1] + 0.5f, sec, false, (MonsterKind)s[2]); }
            StartRunState(b.exploreSeconds + 20 * PetTier);
            MakeMinimap();
            var cam = Camera.main; if (cam != null) cam.orthographicSize = 6.5f;
            SnapCamera();
            Float(player.x, player.y + 1.8f, region + "지역 " + Progress.RegionName(region) + " · 위로 올라가요!", new Color(0.7f, 1f, 0.7f));
            Float(player.x, player.y + 2.6f, "오늘의 결정: " + SubjectInfo.Name(dominant) + " 색이 더 많이 나와요", new Color(1f, 0.9f, 0.4f));
        }

        /// <summary>Starts a boss fight from the north road (gauge already paid).</summary>
        public void StartBoss(BossDef b, int regionNo)
        {
            region = regionNo;
            rng = new System.Random(app.Today.DayOfYear * 37 + app.data.expeditions);
            StartRunState(app.balance.bossSeconds);
            EnterBossRoom(b);
        }

        void StartRunState(float seconds)
        {
            perks = new RunPerks(); questBook = new QuestBook(); pendingLevelUps = 0;
            maxHearts = app.balance.playerHearts + ArmorTier; hearts = maxHearts; invuln = 0; timeLeft = seconds;
            runLoot.Clear(); lootOrder.Clear(); floaters.Clear(); keys.Clear();
            finalLoot = null; bossWon = false; buffShown = false; popup = Popup.None;
            RefreshOrbs();
        }

        void EnterBossRoom(BossDef b)
        {
            mode = Mode.Boss; boss = b; style = 2;
            map = BossRoomGen.Generate(region);
            BuildMap();
            player = new TopBody(map.spawnX + 0.5f, map.spawnY + 0.5f, 0.32f);
            bossOpen = PixelArt.Boss(b.kind, true); bossClosed = PixelArt.Boss(b.kind, false);
            bossBody = new TopBody(BossRoomGen.W - 6f, BossRoomGen.H / 2f, 1.05f);
            bossShadow = MakeSprite("BossShadow", PixelArt.ShadowBlob(), -1, mapRoot.transform); bossShadow.transform.localScale = new Vector3(3.2f, 3.2f, 1);
            bossSr = MakeSprite("Boss", bossClosed, 0, mapRoot.transform);
            teleSr = MakeSprite("Telegraph", PixelArt.Telegraph(), -2, mapRoot.transform); teleSr.enabled = false;
            bossHp = b.hp; bossState = 0; bossT = 1.5f; hop = 0;
            var cam = Camera.main; if (cam != null) cam.orthographicSize = 7.5f;
            SnapCamera();
            Float(BossRoomGen.W / 2f, BossRoomGen.H / 2f + 3f, b.name + " 등장!", new Color(1f, 0.45f, 0.45f));
        }

        void BuildMap()
        {
            if (mapRoot != null) Destroy(mapRoot);
            mapRoot = new GameObject("Map"); mapRoot.transform.SetParent(root.transform);
            slimes.Clear(); spots.Clear(); hits.Clear(); shots.Clear(); bossSr = null; fireSr = null; startSr = null;
            crackSr = MakeSprite("Crack", PixelArt.Crack(), 5000, mapRoot.transform); crackSr.enabled = false;
            var gridGo = new GameObject("Grid"); gridGo.transform.SetParent(mapRoot.transform);
            gridGo.AddComponent<Grid>();
            var tmGo = new GameObject("Tiles"); tmGo.transform.SetParent(gridGo.transform);
            tilemap = tmGo.AddComponent<UnityEngine.Tilemaps.Tilemap>();
            var tr = tmGo.AddComponent<UnityEngine.Tilemaps.TilemapRenderer>();
            tr.sortingOrder = -5000;
            if (spriteMat != null) tr.material = spriteMat;
            for (int x = 0; x < map.W; x++) for (int y = 0; y < map.H; y++) Paint(x, y);

            if (map.id == "town")
            {
                var h = MakeSprite("House", PixelArt.House(), 0, mapRoot.transform);
                h.transform.position = new Vector3(TownGen.HouseX, TownGen.HouseY, 0); h.sortingOrder = Order(TownGen.HouseY);
                var l = MakeSprite("Lab", PixelArt.Lab(), 0, mapRoot.transform);
                l.transform.position = new Vector3(TownGen.LabX, TownGen.LabY, 0); l.sortingOrder = Order(TownGen.LabY);
            }
            foreach (var s in map.spots)
            {
                var v = new SpotView { spot = s };
                Sprite spr = null;
                if (s.npc) spr = PixelArt.Npc(s.id == "master" ? 0 : s.id == "villager" ? 1 : s.id == "npc_2" ? 2 : s.id == "npc_4" ? 3 : 4);
                else if (s.id.StartsWith("altar")) spr = PixelArt.Altar(false);
                else if (s.id == "campfire") spr = fireFrames[0];
                else if (s.id == "gate_east") spr = PixelArt.StartCircle(false);
                else if (s.id == "gate_north") spr = PixelArt.Sign();
                if (spr != null)
                {
                    v.sr = MakeSprite("Spot_" + s.id, spr, 0, mapRoot.transform);
                    float yOff = s.npc || s.id.StartsWith("altar") ? -0.45f : (s.id == "campfire" ? -0.3f : 0f);
                    float xOff = s.id == "gate_north" ? -0.6f : 0f;
                    Place(v.sr, s.x + 0.5f + xOff, s.y + 0.5f + yOff, s.y + 0.5f);
                    if (s.id == "campfire") fireSr = v.sr;
                    if (s.id == "gate_east") { startSr = v.sr; v.sr.transform.position = new Vector3(s.x, s.y + 0.5f, 0); v.sr.sortingOrder = -4000; }
                }
                spots.Add(v);
            }
        }

        UnityEngine.Tilemaps.Tile TileFor(DTile t, int x, int y)
        {
            int subj = t == DTile.Crystal ? (int)map.crystalSubject[x, y] : 0;
            int gate = t == DTile.Stairs ? (gateIsBoss && mode == Mode.Field ? 2 : 1) : 0;
            int variant = (x * 7 + y * 13) % 6;
            int key = (((int)t * 8 + subj) * 4 + gate) * 64 + variant * 4 + style;
            UnityEngine.Tilemaps.Tile a;
            if (!tileCache.TryGetValue(key, out a))
            {
                a = ScriptableObject.CreateInstance<UnityEngine.Tilemaps.Tile>();
                a.sprite = PixelArt.MapSprite(t, SubjectInfo.CrystalRgb((Subject)subj), style, false, gate == 2, variant);
                tileCache[key] = a;
            }
            return a;
        }

        void Paint(int x, int y) { tilemap.SetTile(new Vector3Int(x, y, 0), TileFor(map.tiles[x, y], x, y)); }

        void SpawnSlime(float x, float y, int section, bool aggro, MonsterKind kind = MonsterKind.Slime)
        {
            var subj = (Subject)rng.Next(0, SubjectInfo.Count);
            int rgb = SubjectInfo.CrystalRgb(subj);
            var st = Monsters.Stats(kind, section);
            var sl = new Slime { b = new TopBody(x, y, kind == MonsterKind.Golem ? 0.5f : 0.35f), subject = subj, hp = st.hp, maxHp = st.hp, aggro = aggro, kind = kind, st = st, moveT = (float)rng.NextDouble(), stateT = 1f + (float)rng.NextDouble() };
            switch (kind)
            {
                case MonsterKind.Bat: sl.normal = PixelArt.Bat(0); sl.squash = PixelArt.Bat(1); break;
                case MonsterKind.Mushroom: sl.normal = PixelArt.Mushroom(false); sl.squash = PixelArt.Mushroom(true); break;
                case MonsterKind.Bee: sl.normal = PixelArt.Bee(0, false); sl.squash = PixelArt.Bee(1, false); sl.alt = PixelArt.Bee(0, true); break;
                case MonsterKind.Golem: sl.normal = PixelArt.Golem(0); sl.squash = PixelArt.Golem(1); break;
                default: sl.normal = PixelArt.Slime(rgb, false); sl.squash = PixelArt.Slime(rgb, true); break;
            }
            sl.shadow = MakeSprite("SlimeShadow", PixelArt.ShadowBlob(), -1, mapRoot.transform);
            sl.sr = MakeSprite("Slime", sl.normal, 0, mapRoot.transform);
            slimes.Add(sl);
        }

        void RefreshOrbs()
        {
            while (orbs.Count < perks.orbs) orbs.Add(MakeSprite("Orb", PixelArt.Orb(), 0, root.transform));
            for (int i = 0; i < orbs.Count; i++) orbs[i].enabled = i < perks.orbs;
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
            if (map == null) return;
            float dt = Mathf.Min(Time.deltaTime, 1f / 30f);
            animT += dt;
            if (fireSr != null) fireSr.sprite = fireFrames[(int)(animT * 6) % 2];
            ReadTouches();
            bool paused = popup != Popup.None;
            if (paused) { Visuals(dt, false); return; }

            var b = app.balance;
            invuln -= dt; attackCd -= dt; slashT -= dt;
            if (InRun)
            {
                timeLeft -= dt;
                if (timeLeft <= 0) { Finish(mode == Mode.Boss ? "시간이 다 됐어요. 다음에 다시 도전해요" : "탐험 시간이 끝났어요", mode == Mode.Boss); return; }
            }

            Vector2 mv = stick;
            if (keys.Contains(KeyCode.A) || keys.Contains(KeyCode.LeftArrow)) mv.x -= 1;
            if (keys.Contains(KeyCode.D) || keys.Contains(KeyCode.RightArrow)) mv.x += 1;
            if (keys.Contains(KeyCode.W) || keys.Contains(KeyCode.UpArrow)) mv.y += 1;
            if (keys.Contains(KeyCode.S) || keys.Contains(KeyCode.DownArrow)) mv.y -= 1;
            if (mv.sqrMagnitude > 1) mv.Normalize();
            bool moving = mv.sqrMagnitude > 0.04f;
            if (moving) { var n = mv.normalized; faceX = n.x; faceY = n.y; }
            float speed = b.moveSpeed * perks.speedMul;
            player.Move((mv.x * speed + kx) * dt, (mv.y * speed + ky) * dt, map);
            kx *= 0.85f; ky *= 0.85f;

            bool act = attackHeld || attackTap || keys.Contains(KeyCode.F) || keys.Contains(KeyCode.J) || keys.Contains(KeyCode.Space) || keys.Contains(KeyCode.E);
            attackTap = false;
            if (act && attackCd <= 0) { attackCd = 0.28f; if (!TryInteract()) { if (InRun) Attack(); } }
            if (pointerHeld && attackCd <= 0 && InRun) { ActAtPointer(); attackCd = 0.28f; }

            if (mode == Mode.Town) { TownProximity(); Visuals(dt, moving); return; }

            // field: section tracking and the gate at the top
            if (mode == Mode.Field)
            {
                int sec = FieldGen.SectionOf(Mathf.FloorToInt(player.y), sections);
                if (sec > bestSection) { bestSection = sec; Float(player.x, player.y + 1.8f, sec + " / " + sections + " 구간", new Color(0.7f, 0.95f, 1f)); }
                if (Mathf.FloorToInt(player.x) == map.gateX && Mathf.FloorToInt(player.y) == map.gateY)
                {
                    if (gateIsBoss)
                    {
                        hearts = Mathf.Min(maxHearts, hearts + 2);
                        timeLeft = Mathf.Max(timeLeft, b.bossSeconds);
                        EnterBossRoom(BossCatalog.ForRegion(region));
                        Float(player.x, player.y + 2f, "보스 문 앞에서 하트 +2", new Color(1f, 0.6f, 0.7f));
                        return;
                    }
                    Finish("숲길 끝까지 탐험 완료!", false); return;
                }
            }

            if (UpdateSlimes(dt)) return;
            if (UpdateOrbs(dt)) return;
            if (mode == Mode.Boss && UpdateBoss(dt)) return;
            Visuals(dt, moving);
        }

        // ---------- town and talking ----------

        SpotView NearestSpot(float range)
        {
            SpotView best = null; float bd = range;
            foreach (var v in spots)
            {
                if (v.spot.id == "campfire" && mode != Mode.Town) continue;
                float d = player.Dist(v.spot.x + 0.5f, v.spot.y + 0.5f);
                if (d < bd) { bd = d; best = v; }
            }
            return best;
        }

        string ActionLabel()
        {
            var v = NearestSpot(1.6f);
            if (v == null) return InRun ? "공격" : "";
            switch (v.spot.id)
            {
                case "house": case "lab": return "들어가기";
                case "gate_east": return "출발";
                case "gate_north": return "던전 길";
                case "campfire": return "쉬기";
                default: return v.spot.id.StartsWith("altar") ? (v.used ? "공격" : "기도") : "말하기";
            }
        }

        /// <summary>Uses the nearest NPC, door, gate or altar. Returns false when there is nothing to use.</summary>
        bool TryInteract()
        {
            var v = NearestSpot(1.6f);
            if (v == null) return false;
            var s = v.spot;
            switch (s.id)
            {
                case "house": app.EnterHouse(); return true;
                case "lab": popup = Popup.Lab; return true;
                case "gate_north": popup = Popup.Road; return true;
                case "gate_east": popup = Popup.Start; return true;
                case "campfire":
                    Talk(v, "모닥불이 따뜻해요. 오늘 공부한 시간은 " + app.data.ledger.studiedToday + "분, 포커스 게이지는 " + app.data.ledger.gauge + "이에요.");
                    return true;
                case "master": Talk(v, app.MasterLine()); return true;
                case "villager": Talk(v, VillagerLine()); return true;
            }
            if (s.id.StartsWith("altar"))
            {
                if (v.used) return false;
                talkingTo = v; popup = Popup.Altar; return true;
            }
            if (s.npc)
            {
                talkingTo = v;
                var have = questBook.For(s.id);
                int sec = int.Parse(s.id.Substring(4));
                if (have == null) { offered = QuestBook.Make(s.id, s.label, sec, region); popup = Popup.Quest; }
                else Talk(v, have.state == 2 ? "고마워요! 덕분에 살았어요." : have.text + "  (" + have.Progress + ")");
                return true;
            }
            return false;
        }

        void Talk(SpotView v, string line) { talkingTo = v; talkText = line; popup = Popup.Talk; }

        string VillagerLine()
        {
            string[] lines =
            {
                "오늘도 공부하러 왔구나! 집 책상에서 타이머를 돌리면 포커스 게이지가 차.",
                "게이지가 30 넘으면 오른쪽 길 원판에서 숲길 탐험을 떠날 수 있어.",
                "숲에서 모은 재료로 집 작업대에서 장비를 만들면, 만든 장비에 공부 시간이 새겨진대.",
                "위쪽 길로 가면 주간 보스가 기다리고 있어. 보스 정수를 주거든!",
            };
            return lines[(int)(animT * 7) % lines.Length];
        }

        void TownProximity()
        {
            // walking onto the road ends opens the matching popup once
            var v = NearestSpot(0.9f);
            string id = v != null && (v.spot.id == "gate_east" || v.spot.id == "gate_north") ? v.spot.id : "";
            if (id != "" && id != nearGate) popup = id == "gate_east" ? Popup.Start : Popup.Road;
            nearGate = id;
            if (startSr != null) startSr.sprite = PixelArt.StartCircle(id == "gate_east" || ((int)(animT * 2) % 2 == 0));
        }

        // ---------- slimes, orbs, combat ----------

        bool UpdateSlimes(float dt)
        {
            foreach (var s in slimes)
            {
                if (s.hp <= 0) continue;
                s.moveT -= dt; s.hurtT -= dt; s.orbCd -= dt; s.stateT -= dt;
                float d = player.Dist(s.b.x, s.b.y);
                if (d < s.st.aggroRange || mode == Mode.Boss) s.aggro = true;
                float ux = (player.x - s.b.x) / Mathf.Max(d, 0.01f), uy = (player.y - s.b.y) / Mathf.Max(d, 0.01f);
                float lift = 0f; bool alt = false;
                switch (s.kind)
                {
                    case MonsterKind.Bat:   // flutters toward you in a zigzag once awake
                        {
                            float wob = Mathf.Sin(animT * 7f + s.b.x) * 0.8f;
                            float vx = s.aggro ? (ux - uy * wob) * s.st.speed : Mathf.Cos(animT + s.b.y) * 0.6f;
                            float vy = s.aggro ? (uy + ux * wob) * s.st.speed : Mathf.Sin(animT * 1.3f + s.b.x) * 0.6f;
                            s.b.Move((vx + s.kx) * dt, (vy + s.ky) * dt, map);
                            lift = 0.6f + Mathf.Sin(animT * 6f) * 0.12f;
                            alt = (int)(animT * 10) % 2 == 1;
                        }
                        break;
                    case MonsterKind.Mushroom:   // never moves; puffs a spore at you
                        if (s.aggro && d < s.st.aggroRange + 1f && s.stateT <= 0)
                        {
                            s.stateT = 2.2f;
                            var sh = new Shot { x = s.b.x, y = s.b.y + 0.2f, vx = ux * 4.2f, vy = uy * 4.2f, life = 2.2f };
                            if (sporeSprite == null) sporeSprite = PixelArt.Spore();
                            sh.sr = MakeSprite("Spore", sporeSprite, 0, mapRoot.transform); shots.Add(sh);
                        }
                        alt = s.stateT > 1.9f;
                        s.b.Move(s.kx * dt, s.ky * dt, map);
                        break;
                    case MonsterKind.Bee:   // hovers, flashes, then dashes in a straight line
                        if (s.state == 0)
                        {
                            s.b.Move((Mathf.Cos(animT * 2f + s.b.y) * 0.8f + s.kx) * dt, (Mathf.Sin(animT * 2.4f) * 0.8f + s.ky) * dt, map);
                            if (s.aggro && s.stateT <= 0) { s.state = 1; s.stateT = 0.5f; s.tx = ux; s.ty = uy; }
                        }
                        else if (s.state == 1) { alt = true; if (s.stateT <= 0) { s.state = 2; s.stateT = 0.5f; } }
                        else
                        {
                            float ox = s.b.x, oy = s.b.y;
                            s.b.Move(s.tx * s.st.speed * dt, s.ty * s.st.speed * dt, map);
                            if (s.stateT <= 0 || Mathf.Abs(s.b.x - ox) + Mathf.Abs(s.b.y - oy) < 0.01f) { s.state = 0; s.stateT = 1.6f + (float)rng.NextDouble(); }
                        }
                        lift = 0.5f + Mathf.Sin(animT * 9f) * 0.08f;
                        break;
                    default:   // slime hops, golem plods
                        {
                            if (s.moveT <= 0)
                            {
                                s.moveT = s.kind == MonsterKind.Golem ? 0.6f : 0.9f + (float)rng.NextDouble() * 0.5f;
                                if (s.aggro && d < 9f) { s.dx = ux; s.dy = uy; }
                                else { float a = (float)rng.NextDouble() * Mathf.PI * 2f; s.dx = Mathf.Cos(a); s.dy = Mathf.Sin(a); }
                            }
                            bool hopping = s.kind == MonsterKind.Golem || s.moveT > 0.45f;
                            float sp = hopping ? (s.aggro ? s.st.speed : s.st.speed * 0.35f) : 0f;
                            s.b.Move((s.dx * sp + s.kx) * dt, (s.dy * sp + s.ky) * dt, map);
                            if (s.kind == MonsterKind.Slime) { lift = hopping ? Mathf.Sin((s.moveT - 0.45f) / 0.5f * Mathf.PI) * 0.25f : 0f; alt = !hopping; }
                            else alt = (int)(animT * 4) % 2 == 1 && sp > 0;
                        }
                        break;
                }
                s.kx *= 0.85f; s.ky *= 0.85f;
                s.sr.sprite = s.kind == MonsterKind.Bee && s.state == 1 && (int)(animT * 14) % 2 == 0 ? s.alt : (alt ? s.squash : s.normal);
                s.sr.color = s.hurtT > 0 ? new Color(1f, 0.55f, 0.55f) : Color.white;
                float foot = s.kind == MonsterKind.Golem ? 0.5f : 0.35f;
                Place(s.sr, s.b.x, s.b.y - foot + lift, s.b.y);
                Place(s.shadow, s.b.x, s.b.y - foot, s.b.y + 0.01f);
                if (s.aggro && player.Overlaps(s.b) && Hurt(s.b.x, s.b.y)) return true;
            }
            for (int i = shots.Count - 1; i >= 0; i--)
            {
                var sh = shots[i];
                sh.life -= dt; sh.x += sh.vx * dt; sh.y += sh.vy * dt;
                sh.sr.transform.position = new Vector3(sh.x, sh.y + 0.3f, 0); sh.sr.sortingOrder = Order(sh.y) + 1;
                if (sh.life <= 0 || map.Solid(Mathf.FloorToInt(sh.x), Mathf.FloorToInt(sh.y))) { Destroy(sh.sr.gameObject); shots.RemoveAt(i); continue; }
                if (player.Dist(sh.x, sh.y) < 0.5f) { Destroy(sh.sr.gameObject); shots.RemoveAt(i); if (Hurt(sh.x, sh.y)) return true; }
            }
            return false;
        }

        bool UpdateOrbs(float dt)
        {
            bossOrbCd -= dt;
            for (int i = 0; i < perks.orbs && i < orbs.Count; i++)
            {
                float a = animT * 3.2f + i * Mathf.PI * 2f / perks.orbs;
                float ox = player.x + Mathf.Cos(a) * 1.4f, oy = player.y + Mathf.Sin(a) * 1.4f;
                orbs[i].transform.position = new Vector3(ox, oy, 0); orbs[i].sortingOrder = Order(oy) + 2;
                foreach (var s in slimes)
                    if (s.hp > 0 && s.orbCd <= 0 && s.b.Dist(ox, oy) < 0.6f) { s.orbCd = 0.6f; Hit(s, 1); }
                if (mode == Mode.Boss && bossHp > 0 && bossOrbCd <= 0 && bossBody.Dist(ox, oy) < bossBody.half + 0.3f) { bossOrbCd = 0.6f; HitBoss(1); if (popup == Popup.Result) return true; }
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
            cam.backgroundColor = mode == Mode.Boss ? (Color)new Color32(0x1A, 0x08, 0x10, 255) : (Color)new Color32(0x24, 0x4A, 0x2C, 255);
            cam.transform.position = Vector3.Lerp(cam.transform.position, CamTarget(cam), dt * 8f);
        }

        Vector3 CamTarget(Camera cam)
        {
            float halfH = cam.orthographicSize, halfW = halfH * cam.aspect;
            float cx = halfW * 2 >= map.W ? map.W / 2f : Mathf.Clamp(player.x, halfW, map.W - halfW);
            float cy = halfH * 2 >= map.H ? map.H / 2f : Mathf.Clamp(player.y, halfH, map.H - halfH);
            return new Vector3(cx, cy, -10);
        }

        void SnapCamera() { var cam = Camera.main; if (cam != null) cam.transform.position = CamTarget(cam); }

        static int Order(float y) { return 1000 - Mathf.RoundToInt(y * 20f); }
        static void Place(SpriteRenderer sr, float x, float y, float sortY) { sr.transform.position = new Vector3(x, y, 0); sr.sortingOrder = Order(sortY); }

        /// <summary>Damages the player (with i-frames and knockback). Returns true if the run ended.</summary>
        bool Hurt(float fromX, float fromY)
        {
            if (invuln > 0 || popup == Popup.Result) return false;
            invuln = 1f;
            float d = Mathf.Max(0.01f, player.Dist(fromX, fromY));
            kx = (player.x - fromX) / d * 9f; ky = (player.y - fromY) / d * 9f;
            if (ArmorTier >= 1 && rng.NextDouble() < 0.25) { Float(player.x, player.y + 1.6f, "막았다!", Color.cyan); return false; }
            hearts--; Float(player.x, player.y + 1.6f, "-1", new Color(1f, 0.4f, 0.4f));
            if (hearts > 0) return false;
            Finish(mode == Mode.Boss ? "쓰러졌어요. 공부로 장비를 키워서 다시 도전해요" : "쓰러졌어요. 모은 재료의 절반만 가져가요", true);
            return true;
        }

        int Damage { get { return 1 + WeaponTier + perks.attackBonus; } }

        /// <summary>Attack: nearest enemy in reach, otherwise the nearest rock or chest, otherwise a swing.</summary>
        void Attack()
        {
            var b = app.balance;
            SpumAttack();
            float reach = b.attackReach * 0.8f * perks.reachMul;
            Slime best = null; float bd = 999;
            foreach (var s in slimes) { if (s.hp <= 0) continue; float d = player.Dist(s.b.x, s.b.y); if (d < bd) { bd = d; best = s; } }
            float bossD = mode == Mode.Boss && bossHp > 0 ? player.Dist(bossBody.x, bossBody.y) - bossBody.half : 999;
            if (bossD <= reach && bossD < bd) { Swing(bossBody.x, bossBody.y); HitBoss(Damage); return; }
            if (best != null && bd <= reach) { Swing(best.b.x, best.b.y); Hit(best, Damage); return; }

            int bx = -1, by = -1; float cd = 999;
            int px = Mathf.FloorToInt(player.x), py = Mathf.FloorToInt(player.y);
            for (int x = px - 2; x <= px + 2; x++)
                for (int y = py - 2; y <= py + 2; y++)
                {
                    if (!map.In(x, y) || !MapGrid.Breakable(map.tiles[x, y])) continue;
                    float d = player.Dist(x + 0.5f, y + 0.5f);
                    float dot = ((x + 0.5f - player.x) * faceX + (y + 0.5f - player.y) * faceY) / Mathf.Max(d, 0.01f);
                    float score = d - dot * 0.4f;
                    if (d <= b.breakReach * perks.reachMul && score < cd) { cd = score; bx = x; by = y; }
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

        void Hit(Slime s, int dmg)
        {
            s.hp -= dmg; s.hurtT = 0.2f; s.aggro = true;
            float d = Mathf.Max(0.01f, player.Dist(s.b.x, s.b.y));
            s.kx = (s.b.x - player.x) / d * 10f; s.ky = (s.b.y - player.y) / d * 10f;
            if (s.hp > 0) return;
            s.sr.gameObject.SetActive(false); s.shadow.gameObject.SetActive(false);
            if (mode == Mode.Boss) return;   // boss minions drop nothing
            switch (s.kind)
            {
                case MonsterKind.Golem: AddLoot(region >= 2 || rng.NextDouble() < 0.5 ? "iron" : "copper", 2, s.b.x, s.b.y + 0.6f); if (rng.NextDouble() < 0.6) AddLoot(SubjectInfo.CrystalId(dominant), 1, s.b.x, s.b.y + 1.1f); break;
                case MonsterKind.Bee: AddLoot("copper", 1, s.b.x, s.b.y + 0.6f); break;
                case MonsterKind.Mushroom: AddLoot("clay", 1 + rng.Next(0, 2), s.b.x, s.b.y + 0.6f); AddLoot("gel", 1, s.b.x, s.b.y + 1.1f); break;
                case MonsterKind.Bat: AddLoot("gel", 1, s.b.x, s.b.y + 0.6f); break;
                default:
                    AddLoot("gel", 1 + rng.Next(0, 2), s.b.x, s.b.y + 0.6f);
                    if (rng.NextDouble() < 0.3) AddLoot(SubjectInfo.CrystalId(s.subject), 1, s.b.x, s.b.y + 1.1f);
                    break;
            }
            QuestDone(questBook.OnKill());
            int ups = perks.AddXp(s.st.xp);
            if (ups > 0) { pendingLevelUps += ups; Float(player.x, player.y + 2f, "레벨 업! Lv." + perks.level, new Color(1f, 0.95f, 0.4f)); OpenPerk(); }
        }

        void OpenPerk() { if (popup == Popup.None && pendingLevelUps > 0) { offer = perks.Offer(rng); popup = Popup.Perk; } }

        void HitCell(int x, int y)
        {
            var t = map.tiles[x, y];
            if (MapGrid.IsChest(t))
            {
                var got = new List<KeyValuePair<string, int>>();
                ChestLoot.Roll(t, rng, dominant, got);
                Float(x + 0.5f, y + 1.2f, t == DTile.ChestGold ? "황금 상자!" : t == DTile.ChestIron ? "철 상자!" : "나무 상자!", new Color(1f, 0.85f, 0.3f));
                foreach (var kv in got) AddLoot(kv.Key, kv.Value, x + 0.5f, y + 0.6f);
                Break(x, y);
                QuestDone(questBook.OnChest());
                return;
            }
            int need = MapGrid.Hits(t, PickTier);
            int key = x * 1000 + y;
            int h; hits.TryGetValue(key, out h); h++;
            if (h >= need)
            {
                hits.Remove(key); crackSr.enabled = false;
                var drop = map.DropOf(x, y);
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
            string k = map.Key(x, y);
            if (!app.data.dungeonBroken.Contains(k)) app.data.dungeonBroken.Add(k);
            map.tiles[x, y] = DTile.Floor;
            Paint(x, y);
            if (miniTex != null) { miniTex.SetPixel(x, y, MiniColor(DTile.Floor)); miniTex.Apply(); }
        }

        void QuestDone(List<FieldQuest> done)
        {
            foreach (var q in done)
            {
                Float(player.x, player.y + 2.4f, "퀘스트 완료! " + q.giver, new Color(0.6f, 1f, 1f));
                AddLoot(q.rewardId, q.rewardN, player.x, player.y + 1.6f);
            }
        }

        /// <summary>Mouse / single tap on a slime, rock or chest (PC convenience).</summary>
        void ActAtPointer()
        {
            var cam = Camera.main; if (cam == null) return;
            var p = cam.ScreenToWorldPoint(new Vector3(pointerScreen.x, Screen.height - pointerScreen.y, 10));
            float reach = app.balance.attackReach * perks.reachMul;
            foreach (var s in slimes)
                if (s.hp > 0 && Mathf.Abs(s.b.x - p.x) < 0.7f && Mathf.Abs(s.b.y - p.y) < 0.8f)
                {
                    if (player.Dist(s.b.x, s.b.y) <= reach) { Swing(s.b.x, s.b.y); Hit(s, Damage); } else Float(p.x, p.y, "너무 멀어요", Color.gray);
                    return;
                }
            if (mode == Mode.Boss && bossHp > 0 && Mathf.Abs(bossBody.x - p.x) < 1.6f && Mathf.Abs(bossBody.y - p.y) < 1.8f)
            {
                if (player.Dist(bossBody.x, bossBody.y) - bossBody.half <= reach) { Swing(bossBody.x, bossBody.y); HitBoss(Damage); } else Float(p.x, p.y, "너무 멀어요", Color.gray);
                return;
            }
            int x = Mathf.FloorToInt(p.x), y = Mathf.FloorToInt(p.y);
            if (!map.In(x, y) || !MapGrid.Breakable(map.tiles[x, y])) return;
            if (player.Dist(x + 0.5f, y + 0.5f) > app.balance.breakReach * perks.reachMul + 0.3f) { Float(x + 0.5f, y + 0.5f, "너무 멀어요", Color.gray); return; }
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
                case 0:
                    bb.Move(ux * 1.3f * dt, uy * 1.3f * dt, map);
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
                            SpawnSlime(Mathf.Clamp(bb.x - 2f, 2, map.W - 2), bb.y, 1, true); SpawnSlime(Mathf.Clamp(bb.x + 2f, 2, map.W - 2), bb.y, 1, true);
                            Float(bb.x, bb.y + 2.6f, boss.kind == 0 ? "알림 폭탄!" : "노이즈 소환!", new Color(1f, 0.6f, 0.4f));
                        }
                        bossT = idle;
                    }
                    else { bossState = 2; bossT = 0.7f; dashX = ux; dashY = uy; Float(bb.x, bb.y + 2.6f, "돌진 준비!", new Color(1f, 0.8f, 0.3f)); }
                    break;
                case 1:
                    {
                        float k = 1f - Mathf.Clamp01(bossT / 1.0f);
                        bb.x = Mathf.Lerp(bb.x, teleX, dt * 3f); bb.y = Mathf.Lerp(bb.y, teleY, dt * 3f);
                        hop = Mathf.Sin(k * Mathf.PI) * 2.2f;
                        teleSr.color = new Color(1, 1, 1, 0.5f + 0.5f * Mathf.Sin(animT * 20f));
                        if (bossT <= 0)
                        {
                            hop = 0; teleSr.enabled = false; bossState = 0; bossT = idle;
                            int guard = 0;
                            while (bb.Blocked(map) && guard++ < 60) { bb.x += Mathf.Sign(map.W / 2f - bb.x) * 0.2f; bb.y += Mathf.Sign(map.H / 2f - bb.y) * 0.2f; }
                            if (player.Dist(teleX, teleY) < 1.6f && Hurt(teleX, teleY)) return true;
                            Float(teleX, teleY + 1f, "쿵!", new Color(1f, 0.7f, 0.4f));
                        }
                    }
                    break;
                case 2:
                    if (bossT <= 0) { bossState = 3; bossT = 0.9f; }
                    break;
                case 3:
                    {
                        float ox = bb.x, oy = bb.y;
                        bb.Move(dashX * 11f * dt, dashY * 11f * dt, map);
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

        void HitBoss(int baseDmg)
        {
            float mult = 1f;
            if (app.data.ledger.goalBonusGiven)
            {
                mult = app.balance.goalBuffMultiplier;
                if (!buffShown) { buffShown = true; Float(player.x, player.y + 2f, "오늘 목표 달성 버프! 공격력 x" + mult, new Color(0.5f, 1f, 0.7f)); }
            }
            int dmg = Mathf.CeilToInt(baseDmg * mult);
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
            if (mode == Mode.Field) QuestDone(questBook.OnCollect(id, n));
        }

        void Float(float x, float y, string s, Color c) { floaters.Add(new Floater { pos = new Vector3(x, y, 0), text = s, col = c, t = 1.6f }); }

        void Finish(string reason, bool died)
        {
            resultTitle = reason; popup = Popup.Result; pointerHeld = false; attackHeld = false; stick = Vector2.zero;
            finalLoot = new List<KeyValuePair<string, int>>();
            foreach (var kv in runLoot)
            {
                int n = died ? Mathf.FloorToInt(kv.Value * app.balance.deathKeepRatio) : kv.Value;
                if (n > 0) finalLoot.Add(new KeyValuePair<string, int>(kv.Key, n));
            }
            if (bossWon) finalLoot.AddRange(boss.rewards);
            app.Save();
        }

        void CloseResult()
        {
            app.EndExplore(finalLoot, bossWon ? boss : null);
            EnterTown(false);
        }

        // ---------- minimap ----------

        static Color MiniColor(DTile t)
        {
            switch (t)
            {
                case DTile.Tree: return new Color32(0x24, 0x5A, 0x30, 255);
                case DTile.Water: return new Color32(0x5D, 0xB3, 0xB0, 255);
                case DTile.Path: return new Color32(0xC9, 0xA4, 0x6A, 255);
                case DTile.Stairs: return new Color32(0xFF, 0xE0, 0x7A, 255);
                default: return MapGrid.Breakable(t) ? new Color32(0x9A, 0xA0, 0xAE, 255) : new Color32(0x76, 0xB0, 0x4E, 255);
            }
        }

        void MakeMinimap()
        {
            miniTex = new Texture2D(map.W, map.H, TextureFormat.RGBA32, false) { filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp };
            for (int x = 0; x < map.W; x++) for (int y = 0; y < map.H; y++) miniTex.SetPixel(x, y, MiniColor(map.tiles[x, y]));
            miniTex.Apply();
        }

        void DrawMinimap(Rect r)
        {
            if (miniTex == null || mode != Mode.Field) return;
            const float view = 26f;   // cells shown across
            float x0 = Mathf.Clamp(player.x - view / 2, -2, map.W - view + 2), y0 = Mathf.Clamp(player.y - view / 2, 0, map.H - view);
            var old = GUI.color; GUI.color = new Color(1, 1, 1, 0.9f);
            GUI.DrawTextureWithTexCoords(r, miniTex, new Rect(x0 / map.W, y0 / map.H, view / map.W, view / map.H));
            GUI.color = new Color(0.15f, 0.2f, 0.15f, 0.9f); GUI.DrawTexture(new Rect(r.x - 6, r.y - 6, r.width + 12, r.height + 12), ringTex);
            System.Func<float, float, Vector2> toMini = (wx, wy) => new Vector2(r.x + (wx - x0) / view * r.width, r.y + r.height - (wy - y0) / view * r.height);
            GUI.color = new Color(1f, 0.3f, 0.3f);
            foreach (var s in slimes) { if (s.hp <= 0) continue; var m = toMini(s.b.x, s.b.y); if (r.Contains(m)) GUI.DrawTexture(new Rect(m.x - 3, m.y - 3, 6, 6), dotTex); }
            GUI.color = new Color(0.4f, 0.9f, 1f);
            foreach (var v in spots) { if (!v.spot.npc && !v.spot.id.StartsWith("altar")) continue; var m = toMini(v.spot.x + 0.5f, v.spot.y + 0.5f); if (r.Contains(m)) GUI.DrawTexture(new Rect(m.x - 4, m.y - 4, 8, 8), dotTex); }
            GUI.color = new Color(0.4f, 1f, 0.4f); var pm = toMini(player.x, player.y); GUI.DrawTexture(new Rect(pm.x - 4, pm.y - 4, 8, 8), dotTex);
            GUI.color = old;
        }

        // ---------- input ----------

        Rect rStickArea, rAttack, rBack;
        Vector2 stickCenter; const float StickRadius = 90f;

        /// <summary>
        /// Multi-touch for phones and tablets: any finger in the left part of the screen drives the joystick,
        /// a finger on the action button presses it. Works with both input backends.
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
            if (popup != Popup.None) { stick = Vector2.zero; attackHeld = false; return; }   // popups use taps (IMGUI)
            float u = Screen.height / 720f;
            bool stickFound = false, attackFound = false;
            foreach (var sp in touches)
            {
                var v = new Vector2(sp.x / u, (Screen.height - sp.y) / u);
                if ((v - rAttack.center).magnitude < rAttack.width * 0.75f) { attackFound = true; continue; }
                if (rBack.Contains(v)) continue;
                if (!stickFound && rStickArea.Contains(v)) { stickFound = true; stick = Vector2.ClampMagnitude((v - stickCenter) / StickRadius, 1f); stick.y = -stick.y; }
            }
            if (!stickFound) stick = Vector2.zero;
            if (attackFound && !attackHeld) attackTap = true;
            attackHeld = attackFound && InRun;
        }

        bool TouchMode { get { return Time.unscaledTime - touchSeen < 0.5f; } }

        void OnGUI()
        {
            if (map == null || player == null) return;
            if (Screen.height > Screen.width) return;   // portrait: AcademiaApp shows "rotate your phone"
            var e = Event.current;
            Vector2 raw = e.mousePosition;
            float vw = app.BeginScaledGUI();
            float u = Screen.height / 720f;
            Vector2 v = raw / u;

            stickCenter = new Vector2(150, 720 - 150);
            rStickArea = new Rect(0, 200, vw * 0.45f, 520);
            rAttack = new Rect(vw - 210, 720 - 210, 170, 170);
            rBack = new Rect(vw - 190, 16, 170, 52);

            if (popup == Popup.None)
            {
                if (e.type == EventType.KeyDown && e.keyCode != KeyCode.None) keys.Add(e.keyCode);
                if (e.type == EventType.KeyUp) keys.Remove(e.keyCode);
                if (e.type == EventType.MouseDown && InRun && rBack.Contains(v)) { Finish(mode == Mode.Boss ? "보스전을 포기했어요" : "탐험을 마치고 마을로 돌아왔어요", mode == Mode.Boss); e.Use(); }
                else if (!TouchMode)
                {
                    if (e.type == EventType.MouseDown)
                    {
                        if ((v - rAttack.center).magnitude < rAttack.width * 0.6f) { mouseAttack = true; attackHeld = InRun; attackTap = true; e.Use(); }
                        else if ((v - stickCenter).magnitude < StickRadius * 1.6f) { mouseStick = true; e.Use(); }
                        else if (v.y > 90 && InRun) { pointerHeld = true; pointerScreen = raw; attackCd = 0; e.Use(); }
                    }
                    if ((e.type == EventType.MouseDrag || e.type == EventType.MouseDown) && mouseStick) { stick = Vector2.ClampMagnitude((v - stickCenter) / StickRadius, 1f); stick.y = -stick.y; }
                    if (e.type == EventType.MouseDrag && pointerHeld) pointerScreen = raw;
                    if (e.type == EventType.MouseUp)
                    {
                        if (mouseStick) stick = Vector2.zero;
                        if (mouseAttack) attackHeld = false;
                        mouseStick = mouseAttack = pointerHeld = false; if (crackSr != null) crackSr.enabled = false;
                    }
                }
            }
            else { keys.Clear(); stick = Vector2.zero; attackHeld = false; mouseStick = mouseAttack = pointerHeld = false; }

            var cam = Camera.main;
            // world labels: building and gate names, NPC markers, HP bars
            if (cam != null)
            {
                foreach (var sv in spots)
                {
                    var s = sv.spot;
                    if (s.id == "campfire" || (s.id.StartsWith("altar") && sv.used)) continue;
                    float hgt = s.npc ? 1.9f : (s.id == "house" ? 5.6f : s.id == "lab" ? 6.2f : 1.4f);
                    string mark = "";
                    if (s.npc && mode == Mode.Field) { var q = questBook.For(s.id); mark = q == null ? "<color=#FFE07A>! </color>" : q.state == 2 ? "<color=#7CFFB2>✓ </color>" : "<color=#9FE0FF>… </color>"; }
                    Label(cam, u, s.x + 0.5f, s.y + hgt, mark + s.label, s.npc ? new Color(1f, 1f, 0.9f) : new Color(1f, 0.95f, 0.75f));
                }
                if (InRun)
                {
                    WorldBar(cam, u, player.x, player.y + 1.35f, hearts / (float)maxHearts, new Color(0.3f, 0.95f, 0.4f));
                    foreach (var s in slimes) if (s.hp > 0 && s.hp < s.maxHp) WorldBar(cam, u, s.b.x, s.b.y + (s.kind == MonsterKind.Golem ? 1.4f : s.kind == MonsterKind.Bat || s.kind == MonsterKind.Bee ? 1.3f : 0.75f), s.hp / (float)s.maxHp, new Color(1f, 0.3f, 0.3f));
                }
                foreach (var fl in floaters)
                {
                    var sp = cam.WorldToScreenPoint(fl.pos);
                    var old = GUI.color; GUI.color = new Color(fl.col.r, fl.col.g, fl.col.b, Mathf.Clamp01(fl.t));
                    GUI.Label(new Rect(sp.x / u - 220, (Screen.height - sp.y) / u - 14, 440, 30), "<b>" + fl.text + "</b>", Center(app.Text));
                    GUI.color = old;
                }
            }

            // status
            var L = app.data.ledger;
            GUI.Box(new Rect(12, 12, 470, 78), GUIContent.none, app.Panel);
            if (mode == Mode.Town)
            {
                GUI.Label(new Rect(26, 16, 450, 34), "<b>마을</b>   포커스 게이지 <b>" + L.gauge + "</b> / " + app.balance.gaugeCap, app.Text);
                GUI.Label(new Rect(26, 50, 450, 30), "오늘 " + L.studiedToday + "분 / 목표 " + (L.HasGoal ? L.goalMinutes + "분" : "아직 없음") + " · 집에서 공부하고, 오른쪽 길로 탐험", app.Small);
            }
            else
            {
                string heartsTxt = new string('♥', Mathf.Max(0, hearts)) + "<color=#555>" + new string('♥', Mathf.Max(0, maxHearts - hearts)) + "</color>";
                int secs = Mathf.Max(0, Mathf.CeilToInt(timeLeft));
                GUI.Label(new Rect(26, 16, 450, 34), "<color=#FF6A7A>" + heartsTxt + "</color>   <b>" + (secs / 60) + ":" + (secs % 60).ToString("00") + "</b>   Lv." + perks.level, app.Text);
                app.Bar(new Rect(300, 26, 160, 12), perks.xp / (float)RunPerks.XpToNext(perks.level), new Color(1f, 0.9f, 0.3f));
                string sub = mode == Mode.Boss ? boss.subtitle + (L.goalBonusGiven ? " · 목표 달성 버프 x" + app.balance.goalBuffMultiplier : " · 오늘 목표를 채우면 공격력 x" + app.balance.goalBuffMultiplier)
                                               : region + "지역 " + Progress.RegionName(region) + (questBook.quests.Count > 0 ? " · 퀘스트 " + questBook.Done + "/" + questBook.quests.Count : "");
                GUI.Label(new Rect(26, 50, 450, 30), sub, app.Small);
            }
            if (mode == Mode.Boss)
            {
                GUI.Label(new Rect(vw / 2 - 260, 20, 520, 30), "<b>" + boss.name + "</b>  " + bossHp + " / " + boss.hp, Center(app.Text));
                app.Bar(new Rect(vw / 2 - 260, 52, 520, 18), bossHp / (float)boss.hp, new Color(1f, 0.35f, 0.4f));
            }
            else if (mode == Mode.Field)
            {
                var mr = new Rect(vw - 170, 84, 140, 140);
                DrawMinimap(mr);
                GUI.Label(new Rect(mr.x, mr.yMax + 6, mr.width, 34), "<size=26><b>" + FieldGen.SectionOf(Mathf.FloorToInt(player.y), sections) + " / " + sections + "</b></size>", Center(app.Text));
                if (lootOrder.Count > 0)
                {
                    var sb = new System.Text.StringBuilder();
                    for (int i = 0; i < lootOrder.Count && i < 5; i++) sb.Append(Catalog.MaterialName(lootOrder[i])).Append(" ").Append(runLoot[lootOrder[i]]).Append("   ");
                    GUI.Box(new Rect(500, 12, vw - 710, 44), GUIContent.none, app.Panel); GUI.Label(new Rect(514, 18, vw - 730, 34), sb.ToString(), app.Small);
                }
            }

            if (popup == Popup.None)
            {
                if (InRun) GUI.Box(rBack, mode == Mode.Boss ? "<b>포기</b>" : "<b>귀환</b>", Center(app.Btn));
                var old = GUI.color;
                GUI.color = new Color(1, 1, 1, 0.35f);
                GUI.DrawTexture(new Rect(stickCenter.x - StickRadius, stickCenter.y - StickRadius, StickRadius * 2, StickRadius * 2), ringTex);
                GUI.color = new Color(1, 1, 1, stick.sqrMagnitude > 0.01f ? 0.85f : 0.55f);
                var knob = stickCenter + new Vector2(stick.x, -stick.y) * StickRadius;
                GUI.DrawTexture(new Rect(knob.x - 42, knob.y - 42, 84, 84), dotTex);
                string label = ActionLabel();
                bool isAttack = label == "공격";
                GUI.color = label == "" ? new Color(1, 1, 1, 0.25f) : isAttack ? (attackHeld ? new Color(1f, 0.55f, 0.55f, 0.95f) : new Color(1f, 0.35f, 0.4f, 0.75f)) : new Color(0.45f, 0.85f, 1f, 0.85f);
                GUI.DrawTexture(rAttack, dotTex);
                GUI.color = old;
                GUI.Label(rAttack, "<size=30><b>" + (label == "" ? "·" : label) + "</b></size>", Center(app.Text));
                if (!TouchMode) GUI.Label(new Rect(vw / 2 - 400, 720 - 40, 800, 30), mode == Mode.Town ? "WASD·방향키 이동 · E/Space 말하기·들어가기" : "WASD·방향키 이동 · F/Space 공격(가까운 적 → 바위·상자 자동 조준) · NPC 옆에서 누르면 말하기", Center(app.Small));
            }
            else DrawPopup(vw);
        }

        void Label(Camera cam, float u, float wx, float wy, string text, Color col)
        {
            var sp = cam.WorldToScreenPoint(new Vector3(wx, wy, 0));
            if (sp.x < -100 || sp.x > Screen.width + 100 || sp.y < -50 || sp.y > Screen.height + 50) return;
            var r = new Rect(sp.x / u - 130, (Screen.height - sp.y) / u - 15, 260, 28);
            var old = GUI.color; GUI.color = new Color(0, 0, 0, 0.45f);
            var size = app.Small.CalcSize(new GUIContent(text));
            GUI.DrawTexture(new Rect(sp.x / u - size.x / 2 - 8, r.y + 2, size.x + 16, 24), PanelTex);
            GUI.color = col; GUI.Label(r, text, Center(app.Small)); GUI.color = old;
        }

        void WorldBar(Camera cam, float u, float wx, float wy, float t, Color col)
        {
            var sp = cam.WorldToScreenPoint(new Vector3(wx, wy, 0));
            var r = new Rect(sp.x / u - 26, (Screen.height - sp.y) / u - 5, 52, 9);
            var old = GUI.color;
            GUI.color = new Color(0, 0, 0, 0.7f); GUI.DrawTexture(r, PanelTex);
            GUI.color = col; GUI.DrawTexture(new Rect(r.x + 1, r.y + 1, (r.width - 2) * Mathf.Clamp01(t), r.height - 2), PanelTex);
            GUI.color = old;
        }

        static Texture2D panelTex;
        static Texture2D PanelTex { get { if (panelTex == null) panelTex = PixelArt.Solid(Color.white); return panelTex; } }

        // ---------- popups ----------

        void DrawPopup(float vw)
        {
            var dim = GUI.color; GUI.color = new Color(0, 0, 0, 0.45f); GUI.DrawTexture(new Rect(0, 0, vw, 720), PanelTex); GUI.color = dim;
            float w = popup == Popup.Road || popup == Popup.Lab ? 900 : 680, h = popup == Popup.Road || popup == Popup.Lab ? 560 : 400;
            var r = new Rect(vw / 2 - w / 2, 360 - h / 2, w, h);
            GUI.Box(r, GUIContent.none, app.Panel);
            GUILayout.BeginArea(new Rect(r.x + 24, r.y + 18, r.width - 48, r.height - 36));
            switch (popup)
            {
                case Popup.Talk:
                    GUILayout.Label("<b>" + (talkingTo != null ? talkingTo.spot.label : "") + "</b>", app.Title);
                    GUILayout.Space(10); GUILayout.Label(talkText, app.Text); GUILayout.FlexibleSpace();
                    if (GUILayout.Button("알겠어요", app.Btn, GUILayout.Height(52))) popup = Popup.None;
                    break;
                case Popup.Quest:
                    GUILayout.Label("<b>" + offered.giver + "</b>", app.Title);
                    GUILayout.Space(10); GUILayout.Label("\"" + offered.text + "\"", app.Text);
                    GUILayout.Label("보상: " + Catalog.MaterialName(offered.rewardId) + " " + offered.rewardN, app.Small);
                    GUILayout.FlexibleSpace();
                    GUILayout.BeginHorizontal();
                    if (GUILayout.Button("나중에", app.Btn, GUILayout.Height(52))) popup = Popup.None;
                    if (GUILayout.Button("수락하기", app.Btn, GUILayout.Height(52))) { questBook.Accept(offered); Float(player.x, player.y + 2f, "퀘스트 수락!", new Color(0.6f, 1f, 1f)); popup = Popup.None; }
                    GUILayout.EndHorizontal();
                    break;
                case Popup.Perk:
                    GUILayout.Label("<b>레벨 업! Lv." + perks.level + "</b>  <size=16>하나를 골라요 (이번 탐험 동안)</size>", app.Title);
                    GUILayout.Space(10);
                    foreach (var p in offer)
                        if (GUILayout.Button(RunPerks.Name(p), app.Btn, GUILayout.Height(70)))
                        {
                            int heal = perks.Apply(p);
                            if (p == Perk.Heart) maxHearts++;
                            hearts = Mathf.Min(maxHearts, hearts + heal);
                            RefreshOrbs();
                            pendingLevelUps--; popup = Popup.None; OpenPerk();
                            break;
                        }
                    break;
                case Popup.Altar:
                    GUILayout.Label("<b>보너스 제단</b>  <size=16>둘 중 하나를 골라요</size>", app.Title);
                    GUILayout.Space(10);
                    if (GUILayout.Button("하트 모두 회복", app.Btn, GUILayout.Height(80))) { hearts = maxHearts; UseAltar(); }
                    if (GUILayout.Button("공격력 +1 (이번 탐험 동안)", app.Btn, GUILayout.Height(80))) { perks.attackBonus++; UseAltar(); }
                    break;
                case Popup.Start:
                    int n = app.data.expeditions + 1;
                    GUILayout.Label("<b>" + n + "번째 탐험을 시작합니다</b>", app.Title);
                    GUILayout.Space(8);
                    GUILayout.Label(app.data.exploreRegion + "지역 " + Progress.RegionName(app.data.exploreRegion) + " · 게이지 " + app.balance.exploreCost + " 사용 (지금 " + app.data.ledger.gauge + ") · 5분", app.Text);
                    GUILayout.Label("숲길을 위로 올라가며 몬스터를 잡고, 상자와 바위를 깨서 재료를 모아요. 길에서 만나는 사람에게 말을 걸면 퀘스트를 줘요.", app.Small);
                    if (app.data.progress.unlockedRegion > 1 && GUILayout.Button("탐험지 바꾸기", app.Btn, GUILayout.Height(40)))
                        app.data.exploreRegion = app.data.exploreRegion % app.data.progress.unlockedRegion + 1;
                    GUILayout.FlexibleSpace();
                    GUILayout.BeginHorizontal();
                    if (GUILayout.Button("돌아가기", app.Btn, GUILayout.Height(56))) popup = Popup.None;
                    if (GUILayout.Button("탐험 시작", app.Btn, GUILayout.Height(56))) { popup = Popup.None; app.StartFieldFromTown(); }
                    GUILayout.EndHorizontal();
                    break;
                case Popup.Road:
                    GUILayout.Label("<b>던전 가는 길</b>", app.Title);
                    app.RoadPanel();
                    GUILayout.FlexibleSpace();
                    if (GUILayout.Button("마을로 돌아가기", app.Btn, GUILayout.Height(48))) popup = Popup.None;
                    break;
                case Popup.Lab:
                    GUILayout.Label("<b>스터디코드 연구소</b>", app.Title);
                    app.LabPanel();
                    GUILayout.FlexibleSpace();
                    if (GUILayout.Button("나가기", app.Btn, GUILayout.Height(48))) popup = Popup.None;
                    break;
                case Popup.Result:
                    GUILayout.Label("<b>" + resultTitle + "</b>", app.Title);
                    GUILayout.Space(8);
                    if (finalLoot.Count == 0) GUILayout.Label(mode == Mode.Boss ? "보상 없음. 쓴 게이지는 돌아오지 않아요." : "가져온 재료가 없어요.", app.Text);
                    else GUILayout.Label("가져온 것" + (questBook.Done > 0 ? " · 퀘스트 " + questBook.Done + "개 완료" : "") + " · 최고 Lv." + perks.level, app.Small);
                    foreach (var kv in finalLoot) GUILayout.Label("· " + Catalog.MaterialName(kv.Key) + "  x" + kv.Value, app.Text);
                    GUILayout.FlexibleSpace();
                    string tip = mode == Mode.Boss
                        ? (bossWon ? (boss.weekly ? "보스 정수로 2등급 장비를 만들 수 있어요." : "지역 보스를 쓰러뜨렸어요! 위쪽 던전 길에서 다음 지역 문을 열어 보세요.") : "공부로 게이지를 채우고 장비를 키워서 다시 도전해요.")
                        : "레벨과 고른 능력은 이번 탐험에서만 유지돼요. 오래 남는 성장은 집 작업대의 장비예요.";
                    GUILayout.Label(tip, app.Small);
                    if (GUILayout.Button("마을로", app.Btn, GUILayout.Height(52))) CloseResult();
                    break;
            }
            GUILayout.EndArea();
        }

        void UseAltar()
        {
            talkingTo.used = true;
            if (talkingTo.sr != null) talkingTo.sr.sprite = PixelArt.Altar(true);
            Float(player.x, player.y + 2f, "제단의 축복!", new Color(0.6f, 0.9f, 1f));
            popup = Popup.None;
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
                    float a = Mathf.Clamp01(c - d);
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
