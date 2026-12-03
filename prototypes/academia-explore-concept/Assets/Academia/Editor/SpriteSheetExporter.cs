// PROTOTYPE - NOT FOR PRODUCTION
// Unity → web game bridge (decided 2026-12-01): design characters in Unity (SPUM or your own prefab),
// then menu  Academia → 웹용 스프라이트 시트 만들기  renders idle / run / attack frames into one PNG + JSON.
// Copy both files to the repo folder src/play/assets/sprites/ and the web game uses them instead of the code-drawn art.
#if UNITY_EDITOR
using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEngine;

namespace Academia.EditorTools
{
    public class SpriteSheetExporter : EditorWindow
    {
        GameObject prefab;
        string sheetName = "player";
        AnimationClip idle, run, attack;
        int framesPerClip = 8, frameSize = 64, fps = 10;
        float margin = 1.35f;
        bool facesLeft = true;   // SPUM characters look left until flipped

        [MenuItem("Academia/웹용 스프라이트 시트 만들기")]
        static void Open() { GetWindow<SpriteSheetExporter>("웹 스프라이트 시트"); }

        void OnGUI()
        {
            EditorGUILayout.HelpBox("1) 캐릭터 프리팹을 넣어요 (SPUM 캐릭터면 Assets/SPUM/... 안의 프리팹).\n2) 대기·달리기·공격 애니메이션 클립을 넣어요.\n3) [PNG 만들기]를 누르면 프로젝트 폴더 옆 WebExport 폴더에 PNG와 JSON이 생겨요.", MessageType.Info);
            prefab = (GameObject)EditorGUILayout.ObjectField("캐릭터 프리팹", prefab, typeof(GameObject), false);
            sheetName = EditorGUILayout.TextField("이름 (player, npc_master …)", sheetName);
            idle = (AnimationClip)EditorGUILayout.ObjectField("대기 (idle)", idle, typeof(AnimationClip), false);
            run = (AnimationClip)EditorGUILayout.ObjectField("달리기 (run)", run, typeof(AnimationClip), false);
            attack = (AnimationClip)EditorGUILayout.ObjectField("공격 (attack)", attack, typeof(AnimationClip), false);
            framesPerClip = EditorGUILayout.IntSlider("클립당 프레임", framesPerClip, 2, 12);
            frameSize = EditorGUILayout.IntPopup("프레임 크기(px)", frameSize, new[] { "48", "64", "96", "128" }, new[] { 48, 64, 96, 128 });
            fps = EditorGUILayout.IntSlider("초당 프레임", fps, 4, 20);
            margin = EditorGUILayout.Slider("여백 (칼이 잘리면 키워요)", margin, 1f, 2f);
            facesLeft = EditorGUILayout.Toggle("기본 방향이 왼쪽", facesLeft);
            GUI.enabled = prefab != null && !string.IsNullOrEmpty(sheetName);
            if (GUILayout.Button("PNG 만들기", GUILayout.Height(36))) Export();
            GUI.enabled = true;
        }

        void Export()
        {
            var clips = new List<KeyValuePair<string, AnimationClip>>();
            if (idle != null) clips.Add(new KeyValuePair<string, AnimationClip>("idle", idle));
            if (run != null) clips.Add(new KeyValuePair<string, AnimationClip>("run", run));
            if (attack != null) clips.Add(new KeyValuePair<string, AnimationClip>("attack", attack));
            if (clips.Count == 0) clips.Add(new KeyValuePair<string, AnimationClip>("idle", null));

            const int layer = 31;
            var origin = new Vector3(10000f, 10000f, 0f);
            var go = (GameObject)PrefabUtility.InstantiatePrefab(prefab);
            go.transform.position = origin;
            foreach (var t in go.GetComponentsInChildren<Transform>(true)) t.gameObject.layer = layer;
            var anim = go.GetComponentInChildren<Animator>();
            var target = anim != null ? anim.gameObject : go;
            if (anim != null) anim.enabled = false;   // we sample clips by hand

            // frame the character using its first idle pose
            if (clips[0].Value != null) clips[0].Value.SampleAnimation(target, 0f);
            var b = Bounds(go);
            float half = Mathf.Max(b.extents.x, b.extents.y) * margin;
            var camGo = new GameObject("SheetCamera") { hideFlags = HideFlags.HideAndDontSave };
            var cam = camGo.AddComponent<Camera>();
            cam.orthographic = true; cam.orthographicSize = half;
            cam.transform.position = new Vector3(b.center.x, b.center.y, origin.z - 10f);
            cam.clearFlags = CameraClearFlags.SolidColor; cam.backgroundColor = new Color(0, 0, 0, 0);
            cam.cullingMask = 1 << layer; cam.enabled = false;
            var rt = new RenderTexture(frameSize, frameSize, 24, RenderTextureFormat.ARGB32) { filterMode = FilterMode.Point };
            cam.targetTexture = rt;

            int cols = framesPerClip, rows = clips.Count;
            var sheet = new Texture2D(cols * frameSize, rows * frameSize, TextureFormat.RGBA32, false);
            var json = new System.Text.StringBuilder();
            json.Append("{\n  \"name\": \"").Append(sheetName).Append("\",\n");
            json.Append("  \"frameW\": ").Append(frameSize).Append(", \"frameH\": ").Append(frameSize).Append(", \"cols\": ").Append(cols).Append(", \"fps\": ").Append(fps).Append(",\n");
            float worldSize = half * 2f;
            float pivotX = (origin.x - (b.center.x - half)) / worldSize, pivotY = (origin.y - (b.center.y - half)) / worldSize;
            json.Append("  \"frameWorld\": ").Append(F(worldSize)).Append(", \"pivotX\": ").Append(F(pivotX)).Append(", \"pivotY\": ").Append(F(pivotY)).Append(",\n");
            json.Append("  \"facesLeft\": ").Append(facesLeft ? "true" : "false").Append(",\n  \"anims\": {");
            try
            {
                for (int r = 0; r < rows; r++)
                {
                    var clip = clips[r].Value;
                    for (int f = 0; f < cols; f++)
                    {
                        if (clip != null) clip.SampleAnimation(target, clip.length * f / cols);
                        cam.Render();
                        RenderTexture.active = rt;
                        sheet.ReadPixels(new Rect(0, 0, frameSize, frameSize), f * frameSize, (rows - 1 - r) * frameSize);   // first clip = top row
                    }
                    json.Append(r == 0 ? "\n" : ",\n").Append("    \"").Append(clips[r].Key).Append("\": { \"row\": ").Append(r).Append(", \"frames\": ").Append(cols).Append(" }");
                }
                sheet.Apply();
            }
            finally
            {
                RenderTexture.active = null;
                cam.targetTexture = null;
                rt.Release();
                DestroyImmediate(camGo);
                DestroyImmediate(go);
            }
            json.Append("\n  }\n}\n");

            var dir = Path.Combine(Path.GetDirectoryName(Application.dataPath), "WebExport");
            Directory.CreateDirectory(dir);
            File.WriteAllBytes(Path.Combine(dir, sheetName + ".png"), sheet.EncodeToPNG());
            File.WriteAllText(Path.Combine(dir, sheetName + ".json"), json.ToString());
            DestroyImmediate(sheet);
            EditorUtility.RevealInFinder(Path.Combine(dir, sheetName + ".png"));
            Debug.Log("[Academia] 스프라이트 시트를 만들었어요: " + dir);
        }

        static Bounds Bounds(GameObject go)
        {
            var rs = go.GetComponentsInChildren<Renderer>();
            if (rs.Length == 0) return new Bounds(go.transform.position + Vector3.up * 0.6f, Vector3.one * 1.2f);
            var b = rs[0].bounds;
            foreach (var r in rs) b.Encapsulate(r.bounds);
            return b;
        }

        static string F(float v) { return v.ToString("0.####", System.Globalization.CultureInfo.InvariantCulture); }
    }
}
#endif
