// PROTOTYPE - NOT FOR PRODUCTION
// Study-timer sounds, all made in code (no audio files, nothing copyrighted):
//   - a soft looping pad (4 slow chords, 16 s loop)
//   - a quiet clock tick-tock (one tick per second)
//   - a small bell when the timer finishes
using UnityEngine;

namespace Academia.Game
{
    public class StudyAudio : MonoBehaviour
    {
        const int Rate = 22050;
        const string PrefKey = "academia_study_sound";
        AudioSource music, tick, chime;
        AudioClip padClip, tickClip, bellClip;

        /// <summary>Sound on/off, remembered between sessions.</summary>
        public bool Enabled
        {
            get { return PlayerPrefs.GetInt(PrefKey, 1) == 1; }
            set { PlayerPrefs.SetInt(PrefKey, value ? 1 : 0); PlayerPrefs.Save(); if (!value) Stop(); }
        }

        void Awake()
        {
            if (FindObjectOfType<AudioListener>() == null) gameObject.AddComponent<AudioListener>();
            music = gameObject.AddComponent<AudioSource>(); music.loop = true; music.volume = 0.22f; music.playOnAwake = false;
            tick = gameObject.AddComponent<AudioSource>(); tick.loop = true; tick.volume = 0.18f; tick.playOnAwake = false;
            chime = gameObject.AddComponent<AudioSource>(); chime.loop = false; chime.volume = 0.35f; chime.playOnAwake = false;
            padClip = MakePad(); tickClip = MakeTick(); bellClip = MakeBell();
            music.clip = padClip; tick.clip = tickClip;
        }

        /// <summary>Starts the music and the clock (if sound is on).</summary>
        public void Play()
        {
            if (!Enabled) return;
            if (!music.isPlaying) music.Play();
            if (!tick.isPlaying) tick.Play();
        }

        /// <summary>Pauses both loops (timer paused).</summary>
        public void Pause() { music.Pause(); tick.Pause(); }

        /// <summary>Stops both loops.</summary>
        public void Stop() { music.Stop(); tick.Stop(); }

        /// <summary>The finish bell.</summary>
        public void Chime() { Stop(); if (Enabled) chime.PlayOneShot(bellClip); }

        // ---------- clip generation ----------

        static float Hz(int midi) { return 440f * Mathf.Pow(2f, (midi - 69) / 12f); }

        static AudioClip MakePad()
        {
            // Cmaj7 → Am7 → Fmaj7 → G6, each 4 s, crossfaded with raised-cosine windows that wrap around the loop.
            int[][] chords = { new[] { 48, 55, 64, 71 }, new[] { 45, 52, 60, 67 }, new[] { 41, 48, 57, 64 }, new[] { 43, 50, 59, 64 } };
            float seg = 4f, len = seg * chords.Length, half = 3f;
            int n = (int)(len * Rate);
            var data = new float[n];
            for (int c = 0; c < chords.Length; c++)
            {
                float center = c * seg + seg / 2f;
                foreach (int note in chords[c])
                {
                    float f = Hz(note);
                    // round each frequency so it fits a whole number of cycles in the loop: no click at the seam
                    f = Mathf.Round(f * len) / len;
                    for (int i = 0; i < n; i++)
                    {
                        float t = i / (float)Rate;
                        float d = Mathf.Abs(t - center); d = Mathf.Min(d, len - d);
                        if (d >= half) continue;
                        float w = 0.5f * (1f + Mathf.Cos(Mathf.PI * d / half));
                        float ph = 2f * Mathf.PI * f * t;
                        data[i] += w * (Mathf.Sin(ph) + 0.25f * Mathf.Sin(2f * ph)) * 0.09f;
                    }
                }
            }
            var clip = AudioClip.Create("study_pad", n, 1, Rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        static AudioClip MakeTick()
        {
            // 2 s: "tick" at 0 s, slightly lower "tock" at 1 s
            int n = Rate * 2;
            var data = new float[n];
            var rng = new System.Random(7);
            for (int k = 0; k < 2; k++)
            {
                float f = k == 0 ? 2600f : 2000f;
                int start = k * Rate, dur = (int)(0.025f * Rate);
                for (int i = 0; i < dur; i++)
                {
                    float t = i / (float)Rate;
                    float env = Mathf.Exp(-t * 260f);
                    float noise = (float)(rng.NextDouble() * 2 - 1) * 0.35f;
                    data[start + i] = env * (Mathf.Sin(2f * Mathf.PI * f * t) * 0.65f + noise) * 0.6f;
                }
            }
            var clip = AudioClip.Create("study_tick", n, 1, Rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        static AudioClip MakeBell()
        {
            int n = (int)(2.2f * Rate);
            var data = new float[n];
            float[] fs = { Hz(76), Hz(83), Hz(88) };
            for (int i = 0; i < n; i++)
            {
                float t = i / (float)Rate, s = 0;
                for (int k = 0; k < fs.Length; k++)
                {
                    float start = k * 0.18f; if (t < start) continue;
                    float u = t - start;
                    s += Mathf.Sin(2f * Mathf.PI * fs[k] * u) * Mathf.Exp(-u * 2.4f) * 0.28f;
                }
                data[i] = s;
            }
            var clip = AudioClip.Create("study_bell", n, 1, Rate, false);
            clip.SetData(data, 0);
            return clip;
        }
    }
}
