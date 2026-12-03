// PROTOTYPE - NOT FOR PRODUCTION
using System.Collections.Generic;

namespace Academia.Game
{
    /// <summary>A boss the student can challenge from the 보스 · 지역 tab.</summary>
    public class BossDef
    {
        public string id, name, subtitle, flavor;
        public int kind, hp, region;
        public bool weekly;
        public KeyValuePair<string, int>[] rewards;
    }

    public static class BossCatalog
    {
        public static readonly BossDef Weekly = new BossDef
        {
            id = "weekly_phone", name = "폰 유혹 킹", subtitle = "주간 보스", kind = 0, hp = 24, weekly = true,
            flavor = "알림 풍선을 뿌리며 집중을 끊는다. 이번 주에 공부를 꾸준히 했다면 쉽게 이긴다.",
            rewards = new[] { R("boss_essence", 4), R("gel", 3) }
        };

        static readonly BossDef[] RegionBosses =
        {
            new BossDef { id = "warden", name = "첫 관문의 감시자", subtitle = "1지역 보스 · 3월 모의고사", kind = 1, hp = 40, region = 1,
                flavor = "숲길 꼭대기를 지키는 거대한 눈. 쓰러뜨리면 2지역으로 가는 문이 열린다.",
                rewards = new[] { R("boss_essence", 2), R("iron", 6) } },
            new BossDef { id = "chronos", name = "망각의 성벽 크로노스", subtitle = "2지역 보스 · 1학기 중간고사", kind = 2, hp = 60, region = 2,
                flavor = "외운 것을 모래처럼 흘려 버리게 만드는 모래시계.",
                rewards = new[] { R("boss_essence", 3), R("iron", 8) } },
        };

        /// <summary>The final boss of a region (null if not built yet).</summary>
        public static BossDef ForRegion(int region)
        {
            foreach (var b in RegionBosses) if (b.region == region) return b;
            return null;
        }

        static KeyValuePair<string, int> R(string id, int n) { return new KeyValuePair<string, int>(id, n); }
    }
}
