// PROTOTYPE - NOT FOR PRODUCTION
using System.Collections.Generic;

namespace Academia.Core
{
    /// <summary>One quest on today's list.</summary>
    public class QuestDef
    {
        public string title;
        public Subject subject;
        public int minutes;          // > 0 = done automatically when today's timer minutes in this subject reach it
        public bool needsAccept;     // true = student presses 인증하기, master accepts, then points

        public QuestDef(string title, Subject subject, int minutes, bool needsAccept)
        { this.title = title; this.subject = subject; this.minutes = minutes; this.needsAccept = needsAccept; }

        /// <summary>True when the quest is finished by timer minutes instead of a button.</summary>
        public bool ByTimer { get { return minutes > 0; } }
    }

    /// <summary>
    /// Today's quests. Master quests are fixed for the prototype (later the teacher sets them);
    /// self quests are added by the student, up to <see cref="MaxSelfPerDay"/> a day.
    /// Design doc v1.0 section 4 (하루 루프).
    /// </summary>
    public static class DailyQuests
    {
        public const int MaxSelfPerDay = 3;

        /// <summary>The master's three quests for today.</summary>
        public static readonly QuestDef[] Master =
        {
            new QuestDef("수학 과제 30분", Subject.Math, 30, false),
            new QuestDef("영단어 20개 암기", Subject.English, 0, true),
            new QuestDef("영어 과제 30분", Subject.English, 30, false),
        };

        /// <summary>Kinds of self quest a student can add.</summary>
        public static readonly string[] SelfKinds = { "강의 듣기", "요약정리하기", "심화문제 풀기", "암기하기" };

        /// <summary>Summary notes, hard problems and memorisation need the master's acceptance; a lecture is auto-confirmed.</summary>
        public static bool SelfNeedsAccept(int kind) { return kind != 0; }

        /// <summary>Display title of a self quest, e.g. "수학 · 심화문제 풀기".</summary>
        public static string SelfTitle(Subject s, int kind) { return SubjectInfo.Name(s) + " · " + SelfKinds[kind]; }

        /// <summary>True when today's minutes in the quest's subject reach its target.</summary>
        public static bool MinutesMet(QuestDef q, int[] todayBySubject)
        {
            return q.ByTimer && todayBySubject != null && todayBySubject[(int)q.subject] >= q.minutes;
        }

        /// <summary>
        /// Marks timer quests done (state 0 → 2) when their minutes are met.
        /// Returns the indexes that changed so the caller can pay points and show a toast.
        /// </summary>
        public static List<int> CompleteByTimer(List<int> state, int[] todayBySubject)
        {
            var changed = new List<int>();
            for (int i = 0; i < Master.Length && i < state.Count; i++)
                if (state[i] == 0 && MinutesMet(Master[i], todayBySubject)) { state[i] = 2; changed.Add(i); }
            return changed;
        }

        /// <summary>True when another self quest may be added today.</summary>
        public static bool CanAddSelf(int countToday) { return countToday < MaxSelfPerDay; }
    }
}
