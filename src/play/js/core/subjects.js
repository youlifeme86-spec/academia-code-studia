// Subjects: names, crystal ids and colours.

/** Subject ids (stored as numbers in saves). */
export const Subject = { Korean: 0, English: 1, Math: 2, Science: 3, Social: 4, History: 5 };
/** Number of subjects. */
export const SUBJECT_COUNT = 6;
const NAMES = ['국어', '영어', '수학', '과학', '사회', '한국사'];
const KEYS = ['korean', 'english', 'math', 'science', 'social', 'history'];

/** Korean display name of a subject. */
export function subjectName(s) { return NAMES[s] ?? '한국사'; }
/** Material id of the subject crystal, e.g. "crystal_math". */
export function crystalId(s) { return 'crystal_' + KEYS[s]; }
/** Crystal colour as 0xRRGGBB. */
export function crystalRgb(s) {
  switch (s) {
    case Subject.Math: return 0x3d8bff;
    case Subject.English: return 0x3ddc84;
    case Subject.Korean: return 0xffd23d;
    case Subject.Science: return 0xb36bff;
    default: return 0xff8a3d;
  }
}
/** A zeroed per-subject minutes array. */
export function zeroSubjects() { return new Array(SUBJECT_COUNT).fill(0); }
