// PROTOTYPE - NOT FOR PRODUCTION
// In-run growth (genre reference 2026-12-01): slimes give XP, each level-up offers 3 perks, pick 1.
// Perks last for one field run only; lasting growth comes from crafted gear (= study time).
using System;
using System.Collections.Generic;

namespace Academia.Core
{
    /// <summary>A perk that can be picked on level-up.</summary>
    public enum Perk { Attack, Speed, Heart, Orb, Reach, Heal }

    /// <summary>XP, level and picked perks for one run.</summary>
    public class RunPerks
    {
        public int xp, level = 1;
        public int attackBonus, hearts, orbs;
        public float speedMul = 1f, reachMul = 1f;
        public readonly List<Perk> picked = new List<Perk>();

        /// <summary>XP needed to go from a level to the next.</summary>
        public static int XpToNext(int level) { return 3 + level * 2; }

        /// <summary>Adds XP. Returns how many level-ups happened.</summary>
        public int AddXp(int n)
        {
            xp += n; int ups = 0;
            while (xp >= XpToNext(level)) { xp -= XpToNext(level); level++; ups++; }
            return ups;
        }

        /// <summary>Three different perks to choose from (Orb stops appearing after 3 orbs).</summary>
        public Perk[] Offer(Random r)
        {
            var pool = new List<Perk> { Perk.Attack, Perk.Speed, Perk.Heart, Perk.Reach, Perk.Heal };
            if (orbs < 3) pool.Add(Perk.Orb);
            var res = new Perk[3];
            for (int i = 0; i < 3; i++) { int k = r.Next(0, pool.Count); res[i] = pool[k]; pool.RemoveAt(k); }
            return res;
        }

        /// <summary>Applies a perk. Heal and Heart return how many hearts to restore.</summary>
        public int Apply(Perk p)
        {
            picked.Add(p);
            switch (p)
            {
                case Perk.Attack: attackBonus++; return 0;
                case Perk.Speed: speedMul += 0.15f; return 0;
                case Perk.Heart: hearts++; return 1;
                case Perk.Orb: orbs++; return 0;
                case Perk.Reach: reachMul += 0.25f; return 0;
                default: return 2;
            }
        }

        /// <summary>Display name.</summary>
        public static string Name(Perk p)
        {
            switch (p)
            {
                case Perk.Attack: return "공격력 +1";
                case Perk.Speed: return "이동 속도 +15%";
                case Perk.Heart: return "최대 하트 +1";
                case Perk.Orb: return "집중 구슬 (몸 주위를 돌며 공격)";
                case Perk.Reach: return "공격 범위 +25%";
                default: return "하트 2개 회복";
            }
        }
    }
}
