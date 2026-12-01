// PROTOTYPE - NOT FOR PRODUCTION
namespace Academia.Core
{
    /// <summary>School subjects. The order matches SubjectInfo arrays.</summary>
    public enum Subject { Korean = 0, English = 1, Math = 2, Science = 3, Social = 4, History = 5 }

    /// <summary>Display names and crystal ids per subject.</summary>
    public static class SubjectInfo
    {
        public const int Count = 6;

        /// <summary>Korean display name.</summary>
        public static string Name(Subject s)
        {
            switch (s)
            {
                case Subject.Korean: return "국어";
                case Subject.English: return "영어";
                case Subject.Math: return "수학";
                case Subject.Science: return "과학";
                case Subject.Social: return "사회";
                default: return "한국사";
            }
        }

        /// <summary>Item id of the subject crystal mined in expeditions.</summary>
        public static string CrystalId(Subject s) { return "crystal_" + s.ToString().ToLowerInvariant(); }

        /// <summary>Crystal colour as 0xRRGGBB (Math blue, English green, Korean yellow, Science purple, Social/History orange).</summary>
        public static int CrystalRgb(Subject s)
        {
            switch (s)
            {
                case Subject.Math: return 0x3D8BFF;
                case Subject.English: return 0x3DDC84;
                case Subject.Korean: return 0xFFD23D;
                case Subject.Science: return 0xB36BFF;
                default: return 0xFF8A3D;
            }
        }
    }
}
