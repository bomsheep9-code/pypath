import { getExpProgress } from "./exp-progress.js";

// ค่าเริ่มต้นของ progress ทางการ (users.official) ใช้ร่วมกันทั้ง Server และ Browser
// ชื่อ field เป็น camelCase ตรงกับที่เก็บใน Firestore

export function createOfficialDefaults() {
  return {
    totalExp: 0,
    exp: 0,
    level: 1,
    dailyDate: "",
    dailyAnswered: 0,
    dailyCorrect: 0,
    maxStreak: 0,
    learningStreak: 0,
    bestLearningStreak: 0,
    lastLearningDate: "",
    learningDates: [],
    mistakeBook: [],
    highestStage: 1,
    stageProgress: {},
    passedStages: {},
    resumeStep: "lesson",
    bestScores: {},
    challengeScore: 0,
    chapterChallengeScores: {},
    completedCodeMissions: [],
    completedDebugMissions: [],
    completedFinalMissions: [],
    codeCompletedChapters: [],
    debugCompletedChapters: [],
    finalCompletedChapters: [],
    revealedCodeSolutions: [],
    revealedDebugSolutions: [],
    revealedFinalSolutions: [],
  };
}

const isPlainObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

// เติมค่าที่ขาดและแก้ชนิดข้อมูลให้ถูกต้อง เพื่อให้หน้าเว็บอ่านได้โดยไม่ต้องเช็ก undefined
export function normalizeOfficial(input) {
  const source = isPlainObject(input) ? input : {};
  const defaults = createOfficialDefaults();
  const result = { ...source };
  for (const [key, fallback] of Object.entries(defaults)) {
    const value = source[key];
    if (Array.isArray(fallback)) result[key] = Array.isArray(value) ? value : fallback;
    else if (isPlainObject(fallback)) result[key] = isPlainObject(value) ? value : fallback;
    else if (typeof fallback === "number") result[key] = Number.isFinite(Number(value)) && value !== null && value !== "" ? Number(value) : fallback;
    else result[key] = value == null ? fallback : String(value);
  }
  // Total EXP is the single source of truth. Repair stale derived values for display
  // without mutating Firestore documents from the client.
  const xp = getExpProgress(result.totalExp);
  result.totalExp = xp.totalExp;
  result.exp = xp.exp;
  result.level = xp.level;
  return result;
}

// จำนวนภารกิจที่ผ่าน (เดิมคือ coding_completed / debug_completed / final_completed)
export const completedCount = (official, kind) => {
  const field = kind === "debug" ? "completedDebugMissions" : kind === "final" ? "completedFinalMissions" : "completedCodeMissions";
  return Array.isArray(official?.[field]) ? official[field].length : 0;
};

// ตรวจว่า chapter อยู่ในรายการที่ผ่านแล้วหรือไม่ (เก็บเป็นตัวเลขหรือข้อความก็ได้)
export const includesChapter = (list, chapterId) => (Array.isArray(list) ? list : []).map(Number).includes(Number(chapterId));
