// PROTOTYPE - NOT FOR PRODUCTION
// Entry point: builds everything in code. Open an empty scene whose name starts with "Academia"
// (for example AcademiaProto) and press Play, or add this component to any GameObject.
using System;
using System.Collections.Generic;
using Academia.Core;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace Academia.Game
{
    [Serializable]
    public class SaveData
    {
        public GaugeLedger ledger = new GaugeLedger();
        public Loadout loadout = new Loadout();
        public List<CellChange> changes = new List<CellChange>();       // old side-view map (unused since the dungeon)
        public List<string> dungeonBroken = new List<string>();         // rocks broken / chests opened this week
        public string lastDay = "";
        public int lastWeek = -1;
        public int dayOffset;
        public Progress progress = new Progress();
        public int exploreRegion = 1;
        public List<string> masterLog = new List<string>();
        public List<int> questState = new List<int>();   // 0 todo, 1 waiting for master, 2 done
        public int expeditions;
        public bool inHouse;
        public List<string> selfTitles = new List<string>();      // today's self quests (max 3)
        public List<int> selfState = new List<int>();             // 0 todo, 1 waiting for master, 2 done
        public List<bool> selfNeedsAccept = new List<bool>();                                            // false = walking in town
    }

    public class AcademiaApp : MonoBehaviour
    {
        public static AcademiaApp Instance;
        const string SaveKey = "academia_explore_concept_v1";

        public Balance balance = new Balance();
        public SaveData data;
        public bool testSpeed;              // 1 second = 1 minute
        WorldMode world;

        // timer state
        enum TimerState { Idle, Running, Paused, Check }
        TimerState timer = TimerState.Idle;
        Subject timerSubject = Subject.Math;
        int timerMinutes = 60;
        float elapsedSec, pausedSec;
        int pauses, awayCount;
        int understanding = 1;
        string summary = "";
        int finishGauge;                    // gauge paid when the timer reached its end
        int confirm;                        // 0 none, 1 leave the house during a timer, 2 quit the timer
        StudyAudio audioFx;
        Subject selfSubject = Subject.Math;
        int selfKind;

        // ui state
        int tab;
        int goalDraft = 90;
        string toast = ""; float toastT;
        bool showTools;
        Vector2 scroll;
        GUIStyle sTitle, sText, sSmall, sBtn, sPanel, sBar, sBarFill, sChip;

        static QuestDef[] Quests { get { return DailyQuests.Master; } }
        static readonly string[] Understand = { "완벽", "대충", "모르겠음" };

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            if (Instance != null) return;
            if (!SceneManager.GetActiveScene().name.StartsWith("Academia")) return;
            new GameObject("AcademiaApp").AddComponent<AcademiaApp>();
        }

        void Awake()
        {
            if (Instance != null && Instance != this) { Destroy(gameObject); return; }
            Instance = this;
            var json = Resources.Load<TextAsset>("academia_balance");
            if (json != null) JsonUtility.FromJsonOverwrite(json.text, balance);
            Load();
            RollDays();
            EnsureCamera();
            audioFx = gameObject.AddComponent<StudyAudio>();
            world = gameObject.AddComponent<WorldMode>();
            world.Init(this);
            world.EnterTown(true);
            world.SetVisible(!data.inHouse);
            if (data.ledger.HasGoal) goalDraft = data.ledger.goalMinutes;
        }

        // ---------- persistence ----------
        void Load()
        {
            var s = PlayerPrefs.GetString(SaveKey, "");
            data = string.IsNullOrEmpty(s) ? new SaveData() : JsonUtility.FromJson<SaveData>(s);
            if (data.ledger.todayBySubject == null || data.ledger.todayBySubject.Length != SubjectInfo.Count) data.ledger.todayBySubject = new int[SubjectInfo.Count];
            if (data.ledger.totalBySubject == null || data.ledger.totalBySubject.Length != SubjectInfo.Count) data.ledger.totalBySubject = new int[SubjectInfo.Count];
            if (data.loadout.equipped == null || data.loadout.equipped.Length != 4) data.loadout.equipped = new[] { "training_blade", "uniform", "pet_ribbon", "old_pick" };
            if (data.loadout.lastCraftTotals == null || data.loadout.lastCraftTotals.Length != SubjectInfo.Count) data.loadout.lastCraftTotals = new int[SubjectInfo.Count];
            while (data.questState.Count < Quests.Length) data.questState.Add(0);
            if (data.selfTitles == null) data.selfTitles = new List<string>();
            if (data.selfState == null) data.selfState = new List<int>();
            if (data.selfNeedsAccept == null) data.selfNeedsAccept = new List<bool>();
            while (data.selfState.Count < data.selfTitles.Count) data.selfState.Add(0);
            while (data.selfNeedsAccept.Count < data.selfTitles.Count) data.selfNeedsAccept.Add(false);
            if (data.progress == null) data.progress = new Progress();
            if (data.dungeonBroken == null) data.dungeonBroken = new List<string>();
            data.exploreRegion = Mathf.Clamp(data.exploreRegion, 1, data.progress.unlockedRegion);
        }

        /// <summary>Writes the save to PlayerPrefs.</summary>
        public void Save() { PlayerPrefs.SetString(SaveKey, JsonUtility.ToJson(data)); PlayerPrefs.Save(); }

        public DateTime Today { get { return DateTime.Now.Date.AddDays(data.dayOffset); } }
        public string TodayStr { get { return Today.ToString("yyyy-MM-dd"); } }
        public int Week { get { return (int)((Today - new DateTime(2026, 1, 5)).TotalDays / 7); } }

        void RollDays()
        {
            if (data.lastDay != TodayStr)
            {
                if (!string.IsNullOrEmpty(data.lastDay)) data.ledger.NewDay();
                data.lastDay = TodayStr;
                for (int i = 0; i < data.questState.Count; i++) data.questState[i] = 0;
                data.selfTitles.Clear(); data.selfState.Clear(); data.selfNeedsAccept.Clear();
            }
            int week = Week;
            if (week != data.lastWeek)
            {
                if (data.lastWeek >= 0) { data.dungeonBroken.Clear(); Toast("새 주가 시작됐어요. 던전 구조가 바뀌고 바위와 상자가 다시 생겼어요"); }
                data.lastWeek = week;
            }
            Save();
        }

        void EnsureCamera()
        {
            var cam = Camera.main;
            if (cam == null) { cam = new GameObject("Main Camera").AddComponent<Camera>(); cam.tag = "MainCamera"; }
            cam.orthographic = true; cam.orthographicSize = 7.5f;
            cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = new Color32(0x10, 0x14, 0x2A, 255);
            cam.transform.position = new Vector3(0, 0, -10);
        }

        /// <summary>Shows a short message at the top of the screen.</summary>
        public void Toast(string s) { toast = s; toastT = 3.5f; }

        // ---------- timer ----------
        void Update()
        {
            if (toastT > 0) toastT -= Time.unscaledDeltaTime;
            float speed = testSpeed ? 60f : 1f;
            if (timer == TimerState.Running)
            {
                elapsedSec += Time.unscaledDeltaTime * speed;
                if (elapsedSec >= timerMinutes * 60f) { elapsedSec = timerMinutes * 60f; FinishTimer(); }
            }
            else if (timer == TimerState.Paused)
            {
                pausedSec += Time.unscaledDeltaTime * speed;
                if (pausedSec > balance.maxPauseSeconds) ResetTimer("일시정지가 10분을 넘어서 타이머가 처음으로 돌아갔어요");
            }
        }

        void OnApplicationFocus(bool focus)
        {
            if (!focus && timer == TimerState.Running) awayCount++;
        }

        void StartTimer()
        {
            if (!data.ledger.HasGoal) { Toast("먼저 오늘의 목표를 정해 주세요"); return; }
            timer = TimerState.Running; elapsedSec = 0; pausedSec = 0; pauses = 0; awayCount = 0; summary = ""; understanding = 1; confirm = 0;
            audioFx.Play();
            Toast("공부 시작! 중간에 방을 나가면 타이머가 처음으로 돌아가요");
        }

        void PauseTimer()
        {
            if (pauses >= balance.maxPauses) { Toast("일시정지는 두 번까지예요"); return; }
            pauses++; timer = TimerState.Paused; audioFx.Pause();
        }

        void ResumeTimer() { timer = TimerState.Running; audioFx.Play(); }

        /// <summary>Leaving the room or quitting: the run is thrown away, no gauge.</summary>
        void ResetTimer(string why)
        {
            int minutes = Mathf.FloorToInt(elapsedSec / 60f);
            Log(SubjectInfo.Name(timerSubject) + " " + timerMinutes + "분 타이머 리셋 (" + minutes + "분에서 멈춤, 인정 0분)");
            timer = TimerState.Idle; confirm = 0; audioFx.Stop();
            Toast(why);
            Save();
        }

        /// <summary>The timer reached its end: pay the gauge now, finish timer quests, then show the check popup.</summary>
        void FinishTimer()
        {
            int before = data.ledger.gauge;
            data.ledger.AddStudy(timerSubject, timerMinutes, true, balance);
            foreach (int i in DailyQuests.CompleteByTimer(data.questState, data.ledger.todayBySubject))
            {
                data.ledger.AddQuest(balance);
                Log("퀘스트 완료: " + Quests[i].title);
            }
            finishGauge = data.ledger.gauge - before;
            timer = TimerState.Check; confirm = 0;
            audioFx.Chime();
            Save();
        }

        void SubmitCheck()
        {
            int before = data.ledger.gauge;
            bool wrote = summary.Trim().Length > 0;
            if (wrote) data.ledger.AddSummary(balance);
            Log(SubjectInfo.Name(timerSubject) + " " + timerMinutes + "분 완주 · 이해도 " + Understand[understanding] + (wrote ? " · 요약: " + summary.Trim() : "") + " · 멈춤 " + pauses + "회 · 자리 비움 " + awayCount + "회");
            timer = TimerState.Idle;
            int extra = data.ledger.gauge - before;
            Toast("마스터에게 보냈어요!" + (extra > 0 ? " 요약 보너스 게이지 +" + extra : ""));
            Save();
        }

        void Log(string s) { data.masterLog.Insert(0, DateTime.Now.ToString("HH:mm") + "  " + s); if (data.masterLog.Count > 40) data.masterLog.RemoveAt(40); }

        // ---------- town, house and runs ----------

        /// <summary>Walks into the house: the study room screen.</summary>
        public void EnterHouse()
        {
            data.inHouse = true; world.SetVisible(false); Save();
            var cam = Camera.main; if (cam != null) { cam.transform.position = new Vector3(0, 0, -10); cam.backgroundColor = new Color32(0x10, 0x14, 0x2A, 255); }
        }

        void LeaveHouse() { data.inHouse = false; world.SetVisible(true); world.EnterTown(true); Save(); }

        /// <summary>The east road start circle: pays the gauge and starts a field run.</summary>
        public void StartFieldFromTown()
        {
            if (!data.ledger.TrySpend(balance.exploreCost)) { Toast("게이지가 " + balance.exploreCost + " 필요해요. 집 책상에서 공부해서 채워 주세요!"); return; }
            data.expeditions++;
            Save();
            world.StartField(data.exploreRegion);
        }

        void StartBoss(BossDef b)
        {
            if (!data.ledger.TrySpend(balance.bossCost)) { Toast("보스전에는 게이지 " + balance.bossCost + "이 필요해요"); return; }
            data.expeditions++;
            Save();
            world.StartBoss(b, b.weekly ? data.exploreRegion : b.region);
        }

        /// <summary>Called by WorldMode when a field run or boss fight ends.</summary>
        public void EndExplore(List<KeyValuePair<string, int>> loot, BossDef defeated)
        {
            foreach (var kv in loot) data.loadout.Add(kv.Key, kv.Value);
            if (defeated != null)
            {
                if (defeated.weekly) data.progress.OnWeeklyBossDefeated(Week);
                else data.progress.OnRegionBossDefeated();
            }
            Save();
        }

        /// <summary>What the master NPC (차이안) says in town: today's state and the next thing to do.</summary>
        public string MasterLine()
        {
            var L = data.ledger;
            int done = 0; foreach (var q in data.questState) if (q == 2) done++;
            if (!L.HasGoal) return "왔구나! 오늘 목표부터 정하자. 집 책상에서 30분~180분 중에 골라. 목표가 곧 오늘 게이지 크기야.";
            if (L.goalBonusGiven) return "오늘 목표 달성! 잘했어. 오늘은 보스에게 주는 피해가 " + balance.goalBuffMultiplier + "배야. 위쪽 길의 주간 보스에 도전해 봐.";
            if (done < data.questState.Count) return "오늘 숙제 " + done + "/" + data.questState.Count + "개 했네. 남은 숙제를 인증하면 게이지가 +" + balance.questGauge + "씩 생겨.";
            return "오늘 " + L.studiedToday + "분 공부했어. 목표까지 " + Mathf.Max(0, L.goalMinutes - L.studiedToday) + "분 남았어. 게이지가 " + L.gauge + " 있으니 숲길 탐험도 다녀와.";
        }

        /// <summary>North road menu: weekly / monthly bosses, the grade dungeons and the next region door.</summary>
        public void RoadPanel()
        {
            var pr = data.progress; float score = data.loadout.GearScore(balance);
            string ok = "<color=#7CFFB2>✔</color>", no = "<color=#FF7A7A>✘</color>";
            var wk = BossCatalog.Weekly;
            GUILayout.BeginHorizontal();
            GUILayout.Label("<b>주간 보스 · " + wk.name + "</b>  <size=15>체력 " + wk.hp + " · 게이지 " + balance.bossCost + " · 보상 " + RewardText(wk) + "</size>", sText, GUILayout.Width(620));
            bool wkOpen = pr.CanFightWeekly(Week);
            if (GUILayout.Button(wkOpen ? "도전" : "이번 주 완료", sBtn, GUILayout.Width(180), GUILayout.Height(40)) && wkOpen) StartBoss(wk);
            GUILayout.EndHorizontal();
            GUILayout.Label("<b>월간 보스</b>  <size=15><color=#8FB8FF>준비 중이에요.</color></size>", sText);
            GUILayout.Label("<b>성적 동굴 (국영수 평균)</b>  <size=15><color=#8FB8FF>중간·기말이 끝나고 마스터가 점수를 넣으면 2주 동안 열려요. 지금은 잠겨 있어요.</color></size>", sText);
            GUILayout.Label("<b>사회·과학·한국사 보너스 스테이지</b>  <size=15><color=#8FB8FF>시험 점수 80~100점일 때 열려요. 지금은 잠겨 있어요.</color></size>", sText);
            GUILayout.Space(8);
            var rb = BossCatalog.ForRegion(pr.unlockedRegion);
            if (rb != null)
            {
                bool gearOk = score >= pr.unlockedRegion - 0.0001f;
                GUILayout.Label("<b>" + pr.unlockedRegion + "지역 보스 · " + rb.name + "</b>  <size=15>숲길 맨 위의 보스 문에서 도전해요</size>", sText);
                GUILayout.Label((gearOk ? ok : no) + " 장비 점수 " + pr.unlockedRegion + ".00 이상 (지금 " + score.ToString("0.00") + ")    " + (pr.regionBossDefeated ? ok : no) + " 보스 처치", sSmall);
            }
            int next = pr.unlockedRegion + 1;
            GUILayout.BeginHorizontal();
            GUILayout.Label("<b>" + next + "지역 " + Progress.RegionName(next) + "</b>", sText, GUILayout.Width(620));
            if (pr.unlockedRegion >= Progress.LastBuiltRegion) GUILayout.Label("<size=15>다음 시제품에서</size>", sText);
            else
            {
                GUI.enabled = Loadout.CanUnlockNext(pr.unlockedRegion, score, pr.regionBossDefeated);
                if (GUILayout.Button("문 열기", sBtn, GUILayout.Width(180), GUILayout.Height(40)) && pr.TryUnlockNext(score))
                {
                    data.exploreRegion = pr.unlockedRegion;
                    Log(pr.unlockedRegion + "지역 " + Progress.RegionName(pr.unlockedRegion) + " 해금");
                    Toast(pr.unlockedRegion + "지역 " + Progress.RegionName(pr.unlockedRegion) + "이 열렸어요! 숲길 탐험에서 고를 수 있어요.");
                    Save();
                }
                GUI.enabled = true;
            }
            GUILayout.EndHorizontal();
        }

        /// <summary>Inside the lab: homework status and what was sent to the master.</summary>
        public void LabPanel()
        {
            GUILayout.Label("<b>오늘의 숙제</b>", sText);
            for (int i = 0; i < Quests.Length; i++)
                GUILayout.Label("· " + Quests[i].title + "   " + StateText(data.questState[i], Quests[i]), sSmall);
            for (int i = 0; i < data.selfTitles.Count; i++)
                GUILayout.Label("· [셀프] " + data.selfTitles[i] + "   " + StateText(data.selfState[i], null), sSmall);
            GUILayout.Space(8);
            GUILayout.Label("<b>마스터에게 보낸 기록</b>  <size=15><color=#8FB8FF>실제 앱에서는 선생님 화면(구글 시트)으로 가요</color></size>", sText);
            if (data.masterLog.Count == 0) GUILayout.Label("아직 보낸 기록이 없어요.", sSmall);
            for (int i = 0; i < data.masterLog.Count && i < 6; i++) GUILayout.Label(data.masterLog[i], sSmall);
        }

        // ---------- UI ----------
        float U, VW; const float VH = 720f;

        Font fontR, fontB;

        /// <summary>Korean font shipped in Resources/Fonts (WebGL has no system Korean font).</summary>
        void LoadFonts()
        {
            if (fontR != null) return;
            fontR = Resources.Load<Font>("Fonts/NanumSquareRoundR");
            fontB = Resources.Load<Font>("Fonts/NanumSquareRoundB");
            if (fontB == null) fontB = fontR;
        }

        void Styles()
        {
            LoadFonts();
            if (fontR != null) GUI.skin.font = fontR;
            if (sTitle != null) return;
            sTitle = new GUIStyle(GUI.skin.label) { fontSize = 26, fontStyle = FontStyle.Bold, richText = true }; sTitle.normal.textColor = new Color(0.85f, 0.95f, 1f);
            sText = new GUIStyle(GUI.skin.label) { fontSize = 19, wordWrap = true, richText = true }; sText.normal.textColor = new Color(0.86f, 0.9f, 0.98f);
            sSmall = new GUIStyle(sText) { fontSize = 15 }; sSmall.normal.textColor = new Color(0.6f, 0.7f, 0.85f);
            sBtn = new GUIStyle(GUI.skin.button) { fontSize = 19, fontStyle = FontStyle.Bold, richText = true };
            sBtn.normal.background = PixelArt.Solid(new Color32(0x22, 0x3A, 0x6E, 255)); sBtn.hover.background = PixelArt.Solid(new Color32(0x2D, 0x4C, 0x8E, 255)); sBtn.active.background = PixelArt.Solid(new Color32(0x35, 0xC8, 0xF0, 255));
            sBtn.normal.textColor = sBtn.hover.textColor = Color.white; sBtn.active.textColor = new Color32(0x10, 0x14, 0x2A, 255);
            sChip = new GUIStyle(sBtn) { fontSize = 17, fontStyle = FontStyle.Normal };
            if (fontR != null)
            {
                // a real bold face looks cleaner than Unity's fake bold
                sTitle.font = fontB; sTitle.fontStyle = FontStyle.Normal;
                sBtn.font = fontB; sBtn.fontStyle = FontStyle.Normal;
                sText.font = sSmall.font = sChip.font = fontR;
            }
            sChip.onNormal.background = sChip.onHover.background = PixelArt.Solid(new Color32(0x35, 0xC8, 0xF0, 255)); sChip.onNormal.textColor = sChip.onHover.textColor = new Color32(0x10, 0x14, 0x2A, 255);
            sPanel = new GUIStyle(GUI.skin.box); sPanel.normal.background = PixelArt.Solid(new Color32(0x16, 0x1E, 0x3C, 235));
            sBar = new GUIStyle(); sBar.normal.background = PixelArt.Solid(new Color32(0x0B, 0x10, 0x22, 255));
            sBarFill = new GUIStyle(); sBarFill.normal.background = PixelArt.Solid(new Color32(0x35, 0xC8, 0xF0, 255));
        }

        public GUIStyle Btn { get { Styles(); return sBtn; } }
        public GUIStyle Text { get { Styles(); return sText; } }
        public GUIStyle Small { get { Styles(); return sSmall; } }
        public GUIStyle Panel { get { Styles(); return sPanel; } }
        public GUIStyle Title { get { Styles(); return sTitle; } }

        /// <summary>Scales IMGUI to a 720-tall virtual screen. Returns the virtual width.</summary>
        public float BeginScaledGUI()
        {
            Styles();
            U = Screen.height / VH; VW = Screen.width / U;
            GUI.matrix = Matrix4x4.TRS(Vector3.zero, Quaternion.identity, new Vector3(U, U, 1));
            return VW;
        }

        public void Bar(Rect r, float t, Color? col = null)
        {
            GUI.Box(r, GUIContent.none, sBar);
            var old = GUI.color; if (col.HasValue) GUI.color = col.Value;
            GUI.Box(new Rect(r.x + 2, r.y + 2, Mathf.Max(0, (r.width - 4) * Mathf.Clamp01(t)), r.height - 4), GUIContent.none, sBarFill);
            GUI.color = old;
        }

        void OnGUI()
        {
            float vw = BeginScaledGUI();
            if (Screen.height > Screen.width) { RotateHint(vw); return; }
            GUI.depth = 0;
            if (!data.inHouse)
            {
                // the world draws its own HUD; only tools and toasts here
                if (world.InTown) QuestTracker();
                if (GUI.Button(new Rect(vw - 150, 272, 130, 36), showTools ? "도구 닫기" : "테스트 도구", sChip)) showTools = !showTools;
                if (showTools) Tools(vw);
                if (toastT > 0) { GUI.Box(new Rect(vw / 2 - 330, 100, 660, 46), GUIContent.none, sPanel); GUI.Label(new Rect(vw / 2 - 318, 108, 640, 34), toast, sText); }
                return;
            }
            var L = data.ledger;

            // top bar
            GUI.Box(new Rect(0, 0, vw, 74), GUIContent.none, sPanel);
            GUI.Label(new Rect(20, 8, 620, 34), "학생 집 <size=16><color=#8FB8FF>· " + Today.ToString("M월 d일") + " · 탐험지 " + data.exploreRegion + "지역 " + Progress.RegionName(data.exploreRegion) + "</color></size>", sTitle);
            GUI.Label(new Rect(20, 42, 160, 28), "포커스 게이지", sSmall);
            Bar(new Rect(130, 46, 300, 20), L.gauge / (float)balance.gaugeCap);
            GUI.Label(new Rect(440, 40, 200, 30), "<b>" + L.gauge + "</b> / " + balance.gaugeCap, sText);
            if (GUI.Button(new Rect(vw - 300, 14, 280, 48), "마을로 나가기", sBtn) && confirm == 0)
            {
                if (timer == TimerState.Running || timer == TimerState.Paused) confirm = 1;
                else if (timer == TimerState.Check) Toast("먼저 공부 점검을 마스터에게 보내 주세요");
                else { LeaveHouse(); return; }
            }

            // tabs
            string[] tabs = { "책상 · 타이머", "작업대 · 장비", "가방", "마스터 기록" };
            for (int i = 0; i < tabs.Length; i++)
                if (GUI.Toggle(new Rect(20 + i * 170, 86, 160, 40), tab == i, tabs[i], sChip) && tab != i) { tab = i; scroll = Vector2.zero; }

            var area = new Rect(20, 138, vw - 40, VH - 158);
            GUI.Box(area, GUIContent.none, sPanel);
            GUILayout.BeginArea(new Rect(area.x + 18, area.y + 14, area.width - 36, area.height - 28));
            scroll = GUILayout.BeginScrollView(scroll);
            switch (tab)
            {
                case 0: DeskTab(); break;
                case 1: WorkbenchTab(); break;
                case 2: BagTab(); break;
                default: LogTab(); break;
            }
            GUILayout.EndScrollView();
            GUILayout.EndArea();

            // test tools
            if (GUI.Button(new Rect(vw - 150, VH - 52, 130, 36), showTools ? "도구 닫기" : "테스트 도구", sChip)) showTools = !showTools;
            if (showTools) Tools(vw);

            if (timer == TimerState.Check) CheckPopup(vw);
            if (confirm != 0 && ConfirmPopup(vw)) return;
            if (toastT > 0) { GUI.Box(new Rect(vw / 2 - 330, 80, 660, 46), GUIContent.none, sPanel); GUI.Label(new Rect(vw / 2 - 318, 88, 640, 34), toast, sText); }
        }

        /// <summary>Phones held upright: the game is landscape-only, so ask to rotate.</summary>
        void RotateHint(float vw)
        {
            GUI.depth = -100;
            GUI.Box(new Rect(0, 0, vw, VH), GUIContent.none, sBar);
            var c = new GUIStyle(sTitle) { alignment = TextAnchor.MiddleCenter, wordWrap = true, fontSize = 34 };
            GUI.Label(new Rect(20, VH / 2 - 120, vw - 40, 240), "휴대폰을 <color=#35C8F0>가로로</color> 돌려 주세요\n\n<size=24>아카데미아는 가로 화면에서 플레이해요</size>", c);
        }

        void DeskTab()
        {
            var L = data.ledger;
            GUILayout.Label("<b>1. 오늘의 목표</b>", sText);
            if (!L.HasGoal) GUILayout.Label("목표를 정해야 게이지가 생겨요. 오늘 목표 시간이 곧 오늘 게이지의 크기예요.", sSmall);
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("−30", sChip, GUILayout.Width(70), GUILayout.Height(40))) goalDraft = balance.ClampGoal(goalDraft - balance.goalStep);
            GUILayout.Label("<b>" + goalDraft + "분</b>", sTitle, GUILayout.Width(110));
            if (GUILayout.Button("+30", sChip, GUILayout.Width(70), GUILayout.Height(40))) goalDraft = balance.ClampGoal(goalDraft + balance.goalStep);
            GUILayout.Space(16);
            if (GUILayout.Button(L.HasGoal ? "목표 올리기" : "목표 정하기", sBtn, GUILayout.Width(170), GUILayout.Height(40)))
            {
                if (L.SetGoal(goalDraft, balance)) { Toast("오늘 목표 " + L.goalMinutes + "분! 지키면 보너스 게이지 +" + balance.goalBonusGauge); Save(); }
                else Toast("오늘 정한 목표는 줄일 수 없어요");
            }
            GUILayout.EndHorizontal();
            if (L.HasGoal)
            {
                GUILayout.Label("오늘 " + L.studiedToday + "분 / 목표 " + L.goalMinutes + "분" + (L.goalBonusGiven ? "  <color=#7CFFB2>목표 달성!</color>" : ""), sText);
                var r = GUILayoutUtility.GetRect(400, 18); r.width = Mathf.Min(r.width, 520); Bar(r, L.GoalProgress, new Color(0.5f, 1f, 0.7f));
            }

            GUILayout.Space(18);
            GUILayout.Label("<b>2. 집중 타이머</b>  <size=15><color=#8FB8FF>과목과 시간을 고르고 시작해요. 끝까지 가면 게이지가 들어와요.</color></size>", sText);
            if (timer == TimerState.Idle)
            {
                GUILayout.BeginHorizontal();
                for (int i = 0; i < SubjectInfo.Count; i++)
                    if (GUILayout.Toggle(timerSubject == (Subject)i, SubjectInfo.Name((Subject)i), sChip, GUILayout.Width(92), GUILayout.Height(38))) timerSubject = (Subject)i;
                GUILayout.EndHorizontal();
                GUILayout.BeginHorizontal();
                foreach (int m in new[] { 30, 60, 90 })
                    if (GUILayout.Toggle(timerMinutes == m, m + "분", sChip, GUILayout.Width(92), GUILayout.Height(38))) timerMinutes = m;
                GUILayout.Space(16);
                if (GUILayout.Button("공부 시작", sBtn, GUILayout.Width(170), GUILayout.Height(40))) StartTimer();
                GUILayout.Space(16);
                bool snd = GUILayout.Toggle(audioFx.Enabled, audioFx.Enabled ? "♪ 소리 켜짐" : "소리 꺼짐", sChip, GUILayout.Width(140), GUILayout.Height(38));
                if (snd != audioFx.Enabled) audioFx.Enabled = snd;
                GUILayout.EndHorizontal();
                GUILayout.Label("끝까지 하면 " + timerMinutes + "분만큼 게이지가 들어와요. <color=#FFD23D>중간에 방을 나가면 타이머가 처음으로 돌아가요.</color>", sSmall);
            }
            else if (timer != TimerState.Check)
            {
                float left = timerMinutes * 60f - elapsedSec;
                GUILayout.Label("<size=40><b>" + Mathf.FloorToInt(left / 60f).ToString("00") + ":" + Mathf.FloorToInt(left % 60f).ToString("00") + "</b></size>   " + SubjectInfo.Name(timerSubject) + " " + timerMinutes + "분" + (timer == TimerState.Paused ? "  <color=#FFD23D>일시정지</color>" : ""), sText);
                var r = GUILayoutUtility.GetRect(400, 18); r.width = Mathf.Min(r.width, 520); Bar(r, elapsedSec / (timerMinutes * 60f));
                GUILayout.BeginHorizontal();
                if (timer == TimerState.Running && GUILayout.Button("일시정지 (" + (balance.maxPauses - pauses) + "번 남음)", sChip, GUILayout.Width(220), GUILayout.Height(38))) PauseTimer();
                if (timer == TimerState.Paused && GUILayout.Button("다시 시작", sBtn, GUILayout.Width(220), GUILayout.Height(38))) ResumeTimer();
                if (GUILayout.Button("그만하기", sChip, GUILayout.Width(160), GUILayout.Height(38)) && confirm == 0) confirm = 2;
                bool snd = GUILayout.Toggle(audioFx.Enabled, audioFx.Enabled ? "♪ 소리 켜짐" : "소리 꺼짐", sChip, GUILayout.Width(140), GUILayout.Height(38));
                if (snd != audioFx.Enabled) { audioFx.Enabled = snd; if (snd && timer == TimerState.Running) audioFx.Play(); }
                GUILayout.EndHorizontal();
                GUILayout.Label("<color=#FFD23D>지금 방을 나가거나 그만하면 타이머가 처음으로 돌아가고 게이지를 받지 못해요.</color>", sSmall);
            }

            GUILayout.Space(18);
            GUILayout.Label("<b>3. 오늘의 퀘스트</b>  <size=15><color=#8FB8FF>마스터가 준 퀘스트 · 완료하면 게이지 +" + balance.questGauge + "</color></size>", sText);
            for (int i = 0; i < Quests.Length; i++)
            {
                var q = Quests[i];
                GUILayout.BeginHorizontal();
                string how = q.ByTimer ? " <size=14>(" + SubjectInfo.Name(q.subject) + " 타이머 " + Mathf.Min(q.minutes, L.todayBySubject[(int)q.subject]) + "/" + q.minutes + "분)</size>" : q.needsAccept ? " <size=14>(마스터 수락 필요)</size>" : "";
                GUILayout.Label("· " + q.title + how + "   " + StateText(data.questState[i], q), sText, GUILayout.Width(640));
                if (!q.ByTimer && data.questState[i] == 0 && GUILayout.Button("인증하기", sChip, GUILayout.Width(120), GUILayout.Height(34)))
                {
                    if (q.needsAccept) { data.questState[i] = 1; Log("퀘스트 인증 요청: " + q.title); Toast("마스터에게 인증을 요청했어요"); }
                    else { data.questState[i] = 2; int g = data.ledger.AddQuest(balance); Log("퀘스트 확정: " + q.title); Toast("퀘스트 확정! 게이지 +" + g); }
                    Save();
                }
                if (data.questState[i] == 1 && showTools && GUILayout.Button("마스터 수락(테스트)", sChip, GUILayout.Width(200), GUILayout.Height(34)))
                { data.questState[i] = 2; int g = data.ledger.AddQuest(balance); Toast("마스터가 수락했어요! 게이지 +" + g); Save(); }
                GUILayout.EndHorizontal();
            }

            GUILayout.Space(18);
            GUILayout.Label("<b>4. 셀프 퀘스트</b>  <size=15><color=#8FB8FF>내가 정하는 공부 · 하루 " + DailyQuests.MaxSelfPerDay + "개까지 (" + data.selfTitles.Count + "/" + DailyQuests.MaxSelfPerDay + ")</color></size>", sText);
            for (int i = 0; i < data.selfTitles.Count; i++)
            {
                GUILayout.BeginHorizontal();
                GUILayout.Label("· " + data.selfTitles[i] + (data.selfNeedsAccept[i] ? " <size=14>(마스터 수락 필요)</size>" : "") + "   " + StateText(data.selfState[i], null), sText, GUILayout.Width(640));
                if (data.selfState[i] == 0 && GUILayout.Button("인증하기", sChip, GUILayout.Width(120), GUILayout.Height(34)))
                {
                    if (data.selfNeedsAccept[i]) { data.selfState[i] = 1; Log("셀프 퀘스트 인증 요청: " + data.selfTitles[i]); Toast("마스터에게 인증을 요청했어요"); }
                    else { data.selfState[i] = 2; int g = data.ledger.AddQuest(balance); Log("셀프 퀘스트 확정: " + data.selfTitles[i]); Toast("셀프 퀘스트 완료! 게이지 +" + g); }
                    Save();
                }
                if (data.selfState[i] == 1 && showTools && GUILayout.Button("마스터 수락(테스트)", sChip, GUILayout.Width(200), GUILayout.Height(34)))
                { data.selfState[i] = 2; int g = data.ledger.AddQuest(balance); Toast("마스터가 수락했어요! 게이지 +" + g); Save(); }
                GUILayout.EndHorizontal();
            }
            if (DailyQuests.CanAddSelf(data.selfTitles.Count))
            {
                GUILayout.BeginHorizontal();
                for (int i = 0; i < SubjectInfo.Count; i++)
                    if (GUILayout.Toggle(selfSubject == (Subject)i, SubjectInfo.Name((Subject)i), sChip, GUILayout.Width(92), GUILayout.Height(36))) selfSubject = (Subject)i;
                GUILayout.EndHorizontal();
                GUILayout.BeginHorizontal();
                for (int k = 0; k < DailyQuests.SelfKinds.Length; k++)
                    if (GUILayout.Toggle(selfKind == k, DailyQuests.SelfKinds[k], sChip, GUILayout.Width(150), GUILayout.Height(36))) selfKind = k;
                GUILayout.Space(16);
                if (GUILayout.Button("추가", sBtn, GUILayout.Width(110), GUILayout.Height(38)))
                {
                    string t = DailyQuests.SelfTitle(selfSubject, selfKind);
                    if (data.selfTitles.Contains(t)) Toast("이미 같은 셀프 퀘스트가 있어요");
                    else
                    {
                        data.selfTitles.Add(t); data.selfState.Add(0); data.selfNeedsAccept.Add(DailyQuests.SelfNeedsAccept(selfKind));
                        Log("셀프 퀘스트 추가: " + t); Toast("셀프 퀘스트 추가: " + t); Save();
                    }
                }
                GUILayout.EndHorizontal();
            }
            else GUILayout.Label("오늘 셀프 퀘스트는 다 정했어요.", sSmall);
        }

        string StateText(int st, QuestDef q)
        {
            if (st == 2) return "<color=#7CFFB2>완료</color>";
            if (st == 1) return "<color=#FFD23D>수락 대기</color>";
            return q != null && q.ByTimer ? "타이머로 진행" : "할 일";
        }

        /// <summary>Today's quests, always on screen in town.</summary>
        void QuestTracker()
        {
            int rows = Quests.Length + data.selfTitles.Count;
            var r = new Rect(12, 98, 470, 40 + rows * 26);
            GUI.Box(r, GUIContent.none, sPanel);
            GUI.Label(new Rect(26, 102, 440, 30), "<b>오늘의 퀘스트</b>", sText);
            float y = 134;
            for (int i = 0; i < Quests.Length; i++, y += 26)
            {
                var q = Quests[i]; string prog = q.ByTimer && data.questState[i] != 2 ? " " + Mathf.Min(q.minutes, data.ledger.todayBySubject[(int)q.subject]) + "/" + q.minutes + "분" : "";
                GUI.Label(new Rect(26, y, 450, 26), (data.questState[i] == 2 ? "<color=#7CFFB2>✔</color> " : "□ ") + q.title + "<color=#8FB8FF>" + prog + "</color>" + (data.questState[i] == 1 ? " <color=#FFD23D>수락 대기</color>" : ""), sSmall);
            }
            for (int i = 0; i < data.selfTitles.Count; i++, y += 26)
                GUI.Label(new Rect(26, y, 450, 26), (data.selfState[i] == 2 ? "<color=#7CFFB2>✔</color> " : "□ ") + "[셀프] " + data.selfTitles[i] + (data.selfState[i] == 1 ? " <color=#FFD23D>수락 대기</color>" : ""), sSmall);
        }

        /// <summary>"Leaving resets the timer" question. Returns true when the house was left.</summary>
        bool ConfirmPopup(float vw)
        {
            var r = new Rect(vw / 2 - 330, 200, 660, 250);
            GUI.Box(new Rect(0, 0, vw, VH), GUIContent.none, sBar);
            GUI.Box(r, GUIContent.none, sPanel);
            GUILayout.BeginArea(new Rect(r.x + 24, r.y + 18, r.width - 48, r.height - 36));
            GUILayout.Label("<b>" + (confirm == 1 ? "지금 나가면 타이머가 처음으로 돌아가요" : "그만하면 타이머가 처음으로 돌아가요") + "</b>", sTitle);
            GUILayout.Label("지금까지 " + Mathf.FloorToInt(elapsedSec / 60f) + "분 공부했어요. 끝까지 해야 게이지 " + timerMinutes + "을 받아요.", sText);
            GUILayout.Space(16);
            bool left = false;
            GUILayout.BeginHorizontal();
            if (GUILayout.Button("계속 공부하기", sBtn, GUILayout.Height(50))) confirm = 0;
            if (GUILayout.Button(confirm == 1 ? "나가기 (리셋)" : "그만하기 (리셋)", sChip, GUILayout.Height(50)))
            {
                bool leave = confirm == 1;
                ResetTimer("타이머가 처음으로 돌아갔어요");
                if (leave) { LeaveHouse(); left = true; }
            }
            GUILayout.EndHorizontal();
            GUILayout.EndArea();
            return left;
        }

        void CheckPopup(float vw)
        {
            var r = new Rect(vw / 2 - 360, 150, 720, 440);
            GUI.Box(new Rect(0, 0, vw, VH), GUIContent.none, sBar);
            GUI.Box(r, GUIContent.none, sPanel);
            GUILayout.BeginArea(new Rect(r.x + 24, r.y + 18, r.width - 48, r.height - 36));
            GUILayout.Label("<b>공부 완료!</b>  " + SubjectInfo.Name(timerSubject) + " " + timerMinutes + "분", sTitle);
            GUILayout.Label("<color=#7CFFB2><b>포커스 게이지 +" + finishGauge + "</b></color>  (지금 " + data.ledger.gauge + " / " + balance.gaugeCap + ")", sText);
            GUILayout.Space(6);
            GUILayout.Label("이해도는 어땠어요?", sText);
            GUILayout.BeginHorizontal();
            for (int i = 0; i < 3; i++) if (GUILayout.Toggle(understanding == i, Understand[i], sChip, GUILayout.Height(40))) understanding = i;
            GUILayout.EndHorizontal();
            GUILayout.Space(8);
            GUILayout.Label("한 줄 요약 (쓰면 게이지 +" + balance.summaryGauge + ")", sText);
            summary = GUILayout.TextField(summary, 60, GUILayout.Height(40));
            GUILayout.Space(16);
            if (GUILayout.Button("마스터에게 보내기", sBtn, GUILayout.Height(50))) SubmitCheck();
            GUILayout.EndArea();
        }

        void WorkbenchTab()
        {
            var lo = data.loadout;
            float score = lo.GearScore(balance);
            GUILayout.Label("<b>장착 중인 메인 장비</b>  <size=15><color=#8FB8FF>공격템 + 방어템 + 펫템 평균이 지역 해금 기준이에요</color></size>", sText);
            string[] slotNames = { "공격템", "방어템", "펫템", "도구" };
            for (int s = 0; s < 4; s++)
            {
                var d = Catalog.Find(lo.equipped[s]);
                string eng = "";
                for (int i = lo.owned.Count - 1; i >= 0; i--) if (lo.owned[i].id == lo.equipped[s]) { eng = lo.owned[i].engraving; break; }
                GUILayout.Label(slotNames[s] + ": <b>" + d.name + "</b> (" + d.tier + "등급)" + (eng.Length > 0 ? "  <size=15><color=#FFD23D>" + eng + "</color></size>" : ""), sText);
            }
            GUILayout.Label("장비 점수 <b>" + score.ToString("0.00") + "</b>", sTitle);

            GUILayout.Label("<size=15><color=#8FB8FF>다음 지역을 여는 조건은 마을 위쪽 던전 길에서 확인해요.</color></size>", sText);

            GUILayout.Space(14);
            GUILayout.Label("<b>제작</b>", sText);
            foreach (var r in Catalog.Recipes)
            {
                GUILayout.BeginHorizontal();
                var parts = new List<string>();
                foreach (var kv in r.inputs)
                {
                    int have = lo.Count(kv.Key);
                    parts.Add((have >= kv.Value ? "" : "<color=#FF7A7A>") + Catalog.MaterialName(kv.Key) + " " + have + "/" + kv.Value + (have >= kv.Value ? "" : "</color>"));
                }
                GUILayout.Label("<b>" + r.output.name + "</b> <size=15>(" + slotNames[(int)r.output.slot] + " " + r.output.tier + "등급)</size>\n<size=15>" + string.Join(" · ", parts.ToArray()) + "  <color=#8FB8FF>" + r.output.desc + "</color></size>", sText, GUILayout.Width(760));
                GUI.enabled = lo.CanCraft(r);
                if (GUILayout.Button("만들기", sBtn, GUILayout.Width(120), GUILayout.Height(44)))
                {
                    var g = lo.Craft(r, data.ledger.SnapshotTotals(), TodayStr);
                    Toast(r.output.name + " 완성! \"" + g.engraving + "\"");
                    Save();
                }
                GUI.enabled = true;
                GUILayout.EndHorizontal();
                GUILayout.Space(6);
            }
        }

        static string RewardText(BossDef b)
        {
            var parts = new List<string>();
            foreach (var kv in b.rewards) parts.Add(Catalog.MaterialName(kv.Key) + " " + kv.Value);
            return string.Join(", ", parts.ToArray());
        }

        void BagTab()
        {
            var lo = data.loadout;
            GUILayout.Label("<b>재료</b>", sText);
            bool any = false;
            for (int i = 0; i < lo.matIds.Count; i++)
            {
                if (lo.matCounts[i] <= 0) continue; any = true;
                GUILayout.Label("· " + Catalog.MaterialName(lo.matIds[i]) + "  x" + lo.matCounts[i], sText);
            }
            if (!any) GUILayout.Label("아직 재료가 없어요. 공부해서 게이지를 채우고 탐험을 떠나요.", sSmall);
            GUILayout.Space(10);
            GUILayout.Label("<b>만든 장비</b>", sText);
            foreach (var g in lo.owned) GUILayout.Label("· " + Catalog.Find(g.id).name + "  <size=15><color=#FFD23D>" + g.engraving + "</color> · " + g.madeOn + "</size>", sText);
            GUILayout.Space(10);
            var L = data.ledger;
            GUILayout.Label("<b>지금까지 공부한 시간</b>", sText);
            for (int i = 0; i < SubjectInfo.Count; i++) if (L.totalBySubject[i] > 0) GUILayout.Label("· " + SubjectInfo.Name((Subject)i) + " " + Loadout.FormatMinutes(L.totalBySubject[i]), sText);
            GUILayout.Label("탐험 " + data.expeditions + "회", sSmall);
        }

        void LogTab()
        {
            GUILayout.Label("<b>마스터에게 보낸 기록</b>  <size=15><color=#8FB8FF>실제 앱에서는 이 내용이 선생님 화면(구글 시트)으로 갑니다</color></size>", sText);
            if (data.masterLog.Count == 0) GUILayout.Label("아직 보낸 기록이 없어요.", sSmall);
            foreach (var s in data.masterLog) GUILayout.Label(s, sText);
        }

        void Tools(float vw)
        {
            var r = new Rect(vw / 2 - 155, VH - 330, 310, 270);
            GUI.Box(r, GUIContent.none, sPanel);
            GUILayout.BeginArea(new Rect(r.x + 12, r.y + 10, r.width - 24, r.height - 20));
            testSpeed = GUILayout.Toggle(testSpeed, testSpeed ? "배속 켜짐 (1초 = 1분)" : "타이머 배속 (1초 = 1분)", sChip, GUILayout.Height(36));
            if (GUILayout.Button("게이지 +100", sChip, GUILayout.Height(36))) { data.ledger.gauge = Mathf.Min(balance.gaugeCap, data.ledger.gauge + 100); Save(); }
            if (GUILayout.Button("다음 날로 넘기기", sChip, GUILayout.Height(36))) { data.dayOffset++; RollDays(); goalDraft = 90; Toast("다음 날이에요. 남은 게이지는 그대로 이월됐어요."); }
            if (GUILayout.Button("재료 세트 받기", sChip, GUILayout.Height(36))) { data.loadout.Add("copper", 20); data.loadout.Add("gel", 10); data.loadout.Add("clay", 10); data.loadout.Add("iron", 10); data.loadout.Add("boss_essence", 4); Save(); }
            if (GUILayout.Button("저장 지우고 처음부터", sChip, GUILayout.Height(36))) { PlayerPrefs.DeleteKey(SaveKey); data = new SaveData(); Load(); RollDays(); timer = TimerState.Idle; Toast("처음부터 다시 시작해요"); }
            GUILayout.EndArea();
        }
    }
}
