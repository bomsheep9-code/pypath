import { isStagePassed } from "@/lib/pass-threshold";
import { AiGradingError, generatePythonSolution, gradePythonCode, requireAiConfig, validateSubmission } from "./ai-code-grader.js";
import guidedLessons from "./guided-lessons.json";
import { checkGuidedCode, explainGuidedStep } from "./guided-check.js";
import "server-only";

import { randomUUID } from "node:crypto";
import { answerDigest, verifiedCorrectCount } from "./quiz-receipts.js";
import { Timestamp } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { STAGES, getChapterOrThrow, loadChapters, loadLessonBank, loadMissionBank, loadQuestionBank, loadStageQuestions } from "@/lib/server/content-store";
import { createOfficialDefaults, includesChapter } from "@/lib/official-defaults";
import { getExpProgress, quizExpGain } from "@/lib/exp-progress";
import { challengeScoreAward, challengeScoreDeduction } from "./mission-awards.js";
import { recordStagePass, missionLockReason, missionUnlocked, stageLockReason, stageUnlocked } from "@/lib/unlock-rules";
import { loadAppSettings } from "@/lib/server/app-settings";
import { createMultiplayerActions } from "./multiplayer-game.js";

const PASS_PERCENT = 70;

export class SecureApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const fail = (status, code, message) => {
  throw new SecureApiError(status, code, message);
};

// บทต้องมีอยู่ใน collection chapters และเปิด (published) อยู่ — ไม่ฟิกจำนวนบทในโค้ด
async function requireChapter(chapterId) {
  const id = Number(chapterId);
  if (!Number.isInteger(id) || id < 1) fail(400, "invalid-argument", "Chapter ไม่ถูกต้อง");
  try {
    return await getChapterOrThrow(id);
  } catch {
    return fail(400, "invalid-argument", "Chapter ไม่ถูกต้อง");
  }
}

const isStage = (stage) => STAGES.includes(Number(stage));

const normalizeQuizAnswer = (value) => String(value ?? "")
  .replace(/\r\n/g, "\n")
  .trim()
  .split("\n")
  .map((line) => line.trimEnd())
  .join("\n");

const normalizeFill = (value) => String(value ?? "").trim().replace(/\s+/g, "");

function todayThailand() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function dayNumber(dateKey) {
  const [year, month, day] = String(dateKey || "").split("-").map(Number);
  if (!year || !month || !day) return null;
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function registerOfficialActivity(official) {
  const today = todayThailand();
  if (official.lastLearningDate === today) return official;
  const previous = dayNumber(official.lastLearningDate);
  const current = dayNumber(today);
  const learningStreak = previous !== null && current - previous === 1
    ? Number(official.learningStreak || 0) + 1
    : 1;
  const learningDates = Array.isArray(official.learningDates) ? official.learningDates : [];
  return {
    ...official,
    learningStreak,
    bestLearningStreak: Math.max(Number(official.bestLearningStreak || 0), learningStreak),
    lastLearningDate: today,
    learningDates: [...learningDates.filter((value) => value !== today), today].slice(-60),
  };
}

function parseLocation(data = {}) {
  const chapterId = Number(data.chapterId);
  const stage = Number(data.stage);
  const questionId = Number(data.questionId);
  if (!Number.isInteger(chapterId) || chapterId < 1) fail(400, "invalid-argument", "Chapter ไม่ถูกต้อง");
  if (!Number.isInteger(stage) || !isStage(stage)) fail(400, "invalid-argument", "Stage ไม่ถูกต้อง");
  if (!Number.isInteger(questionId) || questionId < 1) fail(400, "invalid-argument", "Question ไม่ถูกต้อง");
  return { chapterId, stage, questionId };
}

// บันทึกคำตอบของแต่ละรอบแยกจาก Progress เพื่อให้เซิร์ฟเวอร์ตรวจสอบได้
function requireQuizRunId(data = {}) {
  const value = String(data.runId || "");
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)) {
    fail(400, "invalid-argument", "รหัสรอบทำแบบฝึกหัดไม่ถูกต้อง กรุณารีเฟรชหน้าโจทย์");
  }
  return value;
}

// แยกรอบทำแบบฝึกหัดไม่ให้ข้อมูลจากหลายแท็บทับกัน; รอบที่ค้างล้างได้ด้วย TTL
function quizRunRef(uid, chapterId, stage, runId) {
  return getAdminDb().collection("users").doc(uid)
    .collection("quizStageRuns").doc(`ch${chapterId}-s${stage}-${runId}`);
}

function quizRewardRef(uid, chapterId, questionId) {
  return getAdminDb().collection("users").doc(uid)
    .collection("quizRewards").doc(`ch${chapterId}-q${questionId}`);
}

async function getQuestion(chapterId, questionId) {
  const questions = await loadQuestionBank(chapterId);
  const question = questions.find((item) => Number(item.id) === Number(questionId));
  if (!question) fail(404, "not-found", "ไม่พบคำถาม");
  return question;
}

async function getMission(kind, missionId) {
  if (!["code", "debug", "final"].includes(kind)) fail(400, "invalid-argument", "ประเภท Mission ไม่ถูกต้อง");
  const missions = await loadMissionBank(kind);
  const mission = missions.find((item) => item.id === String(missionId || ""));
  if (!mission) fail(404, "not-found", "ไม่พบ Mission");
  return mission;
}

function completedFieldFor(kind) {
  if (kind === "code") return "completedCodeMissions";
  if (kind === "debug") return "completedDebugMissions";
  return "completedFinalMissions";
}

function revealedFieldFor(kind) {
  if (kind === "code") return "revealedCodeSolutions";
  if (kind === "debug") return "revealedDebugSolutions";
  return "revealedFinalSolutions";
}

function chapterCompletedFieldFor(kind) {
  if (kind === "code") return "codeCompletedChapters";
  if (kind === "debug") return "debugCompletedChapters";
  return "finalCompletedChapters";
}

// ใช้เงื่อนไขปลดล็อกชุดเดียวกับหน้าเว็บ
const isAdminToken = (auth) => auth?.admin === true;

function assertMissionUnlocked(rawOfficial, mission, kind, missions, auth) {
  const official = publicOfficial(rawOfficial);
  if (missionUnlocked(official, mission, kind, missions, isAdminToken(auth))) return;
  fail(403, "locked", `ยังไม่ปลดล็อก: ${missionLockReason(official, mission, kind, missions)}`);
}

function parseMatching(value) {
  const pairs = {};
  String(value ?? "").split(",").forEach((entry) => {
    const [left, ...rightParts] = entry.split("→");
    const right = rightParts.join("→");
    if (left?.trim() && right?.trim()) pairs[left.trim()] = right.trim();
  });
  return pairs;
}

function answerIsCorrect(question = {}, response) {
  const type = question.responseType || "choice";
  if (type === "choice") return Number(response) === Number(question.answer);
  if (type === "fill_blank") {
    const accepted = (question.acceptedAnswers?.length ? question.acceptedAnswers : [question.answerText]).map(normalizeFill);
    return accepted.includes(normalizeFill(response));
  }
  if (type === "output") {
    const accepted = (question.acceptedAnswers?.length ? question.acceptedAnswers : [question.answerText]).map(normalizeQuizAnswer);
    return accepted.includes(normalizeQuizAnswer(response));
  }
  if (type === "code_order") return normalizeQuizAnswer(response) === normalizeQuizAnswer((question.orderLines || []).join("\n"));
  if (type === "matching") {
    const submitted = parseMatching(response);
    const expected = Array.isArray(question.matchPairs) ? question.matchPairs : [];
    return expected.length > 0 && expected.every(
      (pair) => submitted[String(pair.left).trim()] === String(pair.right).trim(),
    );
  }
  return false;
}

function rotate(values = []) {
  if (values.length < 2) return [...values];
  return [...values.slice(1), values[0]];
}

function sanitizeQuestion(question = {}) {
  const result = {};
  for (const key of ["id", "stage", "type", "difficulty", "exp", "question", "code", "choices", "hint", "skill", "responseType", "chapterId"]) {
    if (question[key] !== undefined) result[key] = question[key];
  }
  if (question.responseType === "code_order") result.codeLines = rotate(question.orderLines || []);
  if (question.responseType === "matching") {
    result.matchLeft = (question.matchPairs || []).map((pair) => pair.left);
    result.matchRight = [...(question.matchPairs || []).map((pair) => pair.right)].reverse();
  }
  return result;
}

function sanitizeMission(mission = {}, kind = "debug") {
  const result = {};
  for (const key of ["id", "chapterId", "title", "description", "prompt", "starterCode", "exp", "completionScore", "difficulty", "skill", "hint", "hints", "objective", "gradingCriteria", "sampleTests", "sampleInput", "sampleOutput", "expectedOutput", "targetOutput", "exampleInput", "exampleOutput"]) {
    if (mission[key] !== undefined) result[key] = mission[key];
  }
  if (kind === "final") { delete result.hint; delete result.hints; }
  return { ...result, gradingMethod: "ai-source-review" };
}

function answerReveal(question = {}) {
  const type = question.responseType || "choice";
  let answerText = question.answerText;
  if (answerText === undefined && type === "choice") answerText = question.choices?.[question.answer];
  if (answerText === undefined && type === "code_order") answerText = (question.orderLines || []).join(" → ");
  if (answerText === undefined && type === "matching") {
    answerText = (question.matchPairs || []).map((pair) => `${pair.left}→${pair.right}`).join(", ");
  }
  return {
    answerText: String(answerText ?? ""),
    correctChoiceIndex: type === "choice" ? Number(question.answer) : null,
    expectedOutput: question.expectedOutput === undefined ? null : String(question.expectedOutput),
    explanation: String(question.explanation || ""),
  };
}

function emptyOfficial() {
  // ค่ากลางมาจาก lib/official-defaults.js (ใช้ร่วมกับ Browser) ส่วนด้านล่างเป็น field ภายในที่มีเฉพาะฝั่ง Server
  return {
    ...createOfficialDefaults(),
    dailyDate: todayThailand(),
    dailyQuestionKeys: [],
    currentStreak: 0,
    rewardedQuiz: [],
    updatedAt: new Date().toISOString(),
  };
}

function officialFrom(profile = {}) {
  const old = profile.official && typeof profile.official === "object" ? profile.official : {};
  return { ...emptyOfficial(), ...old };
}

function resetDailyIfNeeded(official) {
  const today = todayThailand();
  const lastLearningDay = dayNumber(official.lastLearningDate);
  const todayNumber = dayNumber(today);
  const staleLearningStreak = lastLearningDay !== null && todayNumber - lastLearningDay > 1;
  if (official.dailyDate === today && !staleLearningStreak) return official;
  return {
    ...official,
    ...(official.dailyDate === today ? {} : { dailyDate: today, dailyAnswered: 0, dailyCorrect: 0, dailyQuestionKeys: [] }),
    ...(staleLearningStreak ? { learningStreak: 0 } : {}),
  };
}

function assertStageUnlocked(rawOfficial, chapterId, stage, auth) {
  const official = publicOfficial(rawOfficial);
  if (stageUnlocked(official, chapterId, stage, isAdminToken(auth))) return;
  fail(403, "locked", `ยังไม่ปลดล็อก: ${stageLockReason(official, chapterId, stage)}`);
}

function publicOfficial(official) {
  const xp = getExpProgress(official.totalExp);
  return {
    totalExp: xp.totalExp,
    exp: xp.exp,
    level: xp.level,
    dailyDate: official.dailyDate || todayThailand(),
    dailyAnswered: Number(official.dailyAnswered || 0),
    dailyCorrect: Number(official.dailyCorrect || 0),
    maxStreak: Number(official.maxStreak || 0),
    learningStreak: Number(official.learningStreak || 0),
    bestLearningStreak: Number(official.bestLearningStreak || 0),
    lastLearningDate: String(official.lastLearningDate || ""),
    learningDates: Array.isArray(official.learningDates) ? official.learningDates : [],
    mistakeBook: Array.isArray(official.mistakeBook) ? official.mistakeBook : [],
    highestStage: Number(official.highestStage || 1),
    stageProgress: official.stageProgress || {},
    passedStages: official.passedStages || {},
    resumeChapter: Number(official.resumeChapter || official.highestStage || 1),
    resumeStep: official.resumeStep || "lesson",
    bestScores: official.bestScores || {},
    challengeScore: Number(official.challengeScore || 0),
    chapterChallengeScores: official.chapterChallengeScores || {},
    completedCodeMissions: Array.isArray(official.completedCodeMissions) ? official.completedCodeMissions : [],
    completedDebugMissions: Array.isArray(official.completedDebugMissions) ? official.completedDebugMissions : [],
    completedFinalMissions: Array.isArray(official.completedFinalMissions) ? official.completedFinalMissions : [],
    codeCompletedChapters: Array.isArray(official.codeCompletedChapters) ? official.codeCompletedChapters : [],
    debugCompletedChapters: Array.isArray(official.debugCompletedChapters) ? official.debugCompletedChapters : [],
    finalCompletedChapters: Array.isArray(official.finalCompletedChapters) ? official.finalCompletedChapters : [],
    revealedCodeSolutions: Array.isArray(official.revealedCodeSolutions) ? official.revealedCodeSolutions : [],
    revealedDebugSolutions: Array.isArray(official.revealedDebugSolutions) ? official.revealedDebugSolutions : [],
    revealedFinalSolutions: Array.isArray(official.revealedFinalSolutions) ? official.revealedFinalSolutions : [],
    updatedAt: official.updatedAt || new Date().toISOString(),
  };
}

// email มาจาก ID Token ที่ Firebase ยืนยันแล้ว (ปลอมไม่ได้)
function emailFromToken(auth = {}) {
  return typeof auth.email === "string" ? auth.email.trim().toLowerCase() : "";
}

const USERNAME_MAX = 30;
function cleanUsername(value) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().replace(/\s+/g, " ");
}

export async function getOfficialProgress(uid, data = {}, auth = {}) {
  const userRef = getAdminDb().collection("users").doc(uid);
  const snapshot = await userRef.get();
  const profile = snapshot.exists ? snapshot.data() : {};
  const before = officialFrom(profile);
  const official = resetDailyIfNeeded(before);

  // ถ้ายังไม่มีเอกสาร users/{uid} (เช่น ถูกลบใน Firestore) ให้สร้างใหม่
  // username ให้ผู้เล่นตั้งเองที่หน้า /username (ส่ง needsUsername กลับไป)
  const patch = {};
  const officialChanged = !snapshot.exists || JSON.stringify(publicOfficial(official)) !== JSON.stringify(publicOfficial(before));
  const xp = getExpProgress(official.totalExp);
  const staleExp = Number(before.exp) !== xp.exp || Number(before.level) !== xp.level;
  if (officialChanged || staleExp) patch.official = { ...official, totalExp: xp.totalExp, exp: xp.exp, level: xp.level };
  // เก็บ / อัปเดต email ในเอกสารเดียวกับ username (firestore.rules ให้อ่านได้เฉพาะเจ้าของบัญชี)
  const email = emailFromToken(auth);
  if (email && profile.email !== email) patch.email = email;
  if (Object.keys(patch).length) await userRef.set(patch, { merge: true });

  const username = cleanUsername(profile.username);
  return { official: publicOfficial(official), username, needsUsername: !username };
}

// Theme belongs to the signed-in user and is never mixed with official progress.
const USER_THEMES = new Set(["dark", "light"]);

export async function getUserTheme(uid) {
  const snapshot = await getAdminDb().collection("users").doc(uid).get();
  const value = snapshot.data()?.settings?.theme;
  return { theme: USER_THEMES.has(value) ? value : null };
}

export async function setUserTheme(uid, data = {}) {
  const theme = String(data.theme || "");
  if (!USER_THEMES.has(theme)) fail(400, "invalid-argument", "ไม่พบธีมที่เลือก");
  await getAdminDb().collection("users").doc(uid).set({ settings: { theme } }, { merge: true });
  return { theme };
}

// ผู้เล่นตั้ง / เปลี่ยน username เอง
export async function setUsername(uid, data = {}) {
  const username = cleanUsername(data.username);
  if (!username) fail(400, "invalid-argument", "กรุณากรอก username");
  if (username.length > USERNAME_MAX) fail(400, "invalid-argument", `username ยาวได้ไม่เกิน ${USERNAME_MAX} ตัวอักษร`);
  await getAdminDb().collection("users").doc(uid).set({ username }, { merge: true });
  return { username };
}

// Leaderboard อ่านผ่าน Server เพื่อไม่ส่ง email ของผู้เล่นคนอื่นไปที่ Browser
export async function getLeaderboard(uid, data = {}) {
  // Query the Firestore score index rather than loading the first 500 users and
  // sorting them in memory. totalExp is the source of truth for variable EXP/level.
  const db = getAdminDb();
  const isLevel = data.mode === "level";
  const chapterId = isLevel ? null : Number(data.chapterId);
  if (!isLevel) await requireChapter(chapterId);
  const scoreField = isLevel ? "official.totalExp" : `official.bestScores.ch${chapterId}`;
  const resultSize = isLevel ? 20 : 10;
  const snapshot = await db.collection("users")
    .orderBy(scoreField, "desc")
    .limit(resultSize)
    .get();
  const rows = snapshot.docs
    .filter((doc) => doc.data().official && typeof doc.data().official === "object")
    .map((doc) => {
      const user = doc.data();
      const official = publicOfficial(officialFrom(user));
      const score = isLevel ? official.totalExp : Number(official.bestScores?.[`ch${chapterId}`] || 0);
      return { id: doc.id, username: String(user.username || "Player"), official, score };
    })
    .filter((row) => row.score > 0);
  // Level increases monotonically with cumulative totalExp, so this index
  // also orders players by their level/EXP progress. Ties are not rank-numbered.
  return { rows };
}

export async function clearMistakeNotebook(uid) {
  const userRef = getAdminDb().collection("users").doc(uid);
  return getAdminDb().runTransaction(async (transaction) => {
    const snapshot = await transaction.get(userRef);
    const official = officialFrom(snapshot.exists ? snapshot.data() : {});
    const nextOfficial = { ...official, mistakeBook: [], updatedAt: new Date().toISOString() };
    transaction.set(userRef, { official: nextOfficial }, { merge: true });
    return { official: publicOfficial(nextOfficial) };
  });
}

export async function getPublicChapterQuestions(uid, data = {}) {
  const chapterId = Number(data.chapterId);
  await requireChapter(chapterId);
  const userSnapshot = await getAdminDb().collection("users").doc(uid).get();
  const official = officialFrom(userSnapshot.exists ? userSnapshot.data() : {});
  const questions = await loadQuestionBank(chapterId);
  return { questions: questions.map((question) => sanitizeQuestion({ ...question, chapterId })) };
}

export async function getPublicMissions(uid, data = {}) {
  const kind = String(data.kind || "");
  if (!["code", "debug", "final"].includes(kind)) fail(400, "invalid-argument", "ประเภท Mission ไม่ถูกต้อง");
  const [missions, userSnapshot] = await Promise.all([
    loadMissionBank(kind),
    getAdminDb().collection("users").doc(uid).get(),
  ]);
  const official = officialFrom(userSnapshot.exists ? userSnapshot.data() : {});
  return {
    missions: missions.map((mission) => sanitizeMission(mission, kind)),
  };
}

export async function submitQuizAnswer(uid, data = {}, auth = {}) {
  const { chapterId, stage, questionId } = parseLocation(data);
  const runId = requireQuizRunId(data);
  if (JSON.stringify(data.response ?? null).length > 20000) fail(400, "invalid-argument", "คำตอบยาวเกินกำหนด");
  await requireChapter(chapterId);
  const questionKey = `ch${chapterId}-q${questionId}`;
  const question = await getQuestion(chapterId, questionId);
  if (Number(question.stage) !== stage) fail(400, "invalid-argument", "Question ไม่อยู่ใน Stage ที่ระบุ");
  const userRef = getAdminDb().collection("users").doc(uid);
  const rewardRef = quizRewardRef(uid, chapterId, questionId);
  const runRef = quizRunRef(uid, chapterId, stage, runId);

  return getAdminDb().runTransaction(async (transaction) => {
    // Read all documents before issuing a write (Firestore transaction rule).
    const userSnapshot = await transaction.get(userRef);
    const rewardSnapshot = await transaction.get(rewardRef);
    const runSnapshot = await transaction.get(runRef);
    const profile = userSnapshot.exists ? userSnapshot.data() : {};
    let official = resetDailyIfNeeded(officialFrom(profile));
    assertStageUnlocked(official, chapterId, stage, auth);
    const savedRun = runSnapshot.exists ? runSnapshot.data() : null;
    const sameRun = savedRun?.runId === runId;
    if (sameRun && savedRun?.completed) fail(409, "already-submitted", "แบบฝึกหัดรอบนี้สรุปผลไปแล้ว กรุณาเริ่มรอบใหม่");
    if (sameRun && savedRun?.answers?.[String(questionId)]) fail(409, "already-submitted", "โจทย์ข้อนี้ส่งคำตอบในรอบนี้แล้ว");
    const correct = answerIsCorrect(question, data.response);
    const dailyKey = `${official.dailyDate}-${questionKey}`;
    const dailyKeys = new Set(Array.isArray(official.dailyQuestionKeys) ? official.dailyQuestionKeys : []);
    // Support previously-earned V8.28 rewards without rewriting old progress.
    // New rewards live as per-question receipt docs, keeping users/{uid} bounded.
    const legacyRewarded = new Set(Array.isArray(official.rewardedQuiz) ? official.rewardedQuiz : []);
    const alreadyRewarded = legacyRewarded.has(questionKey) || rewardSnapshot.exists;
    const expGain = quizExpGain(correct, new Set(alreadyRewarded ? [questionKey] : []), questionKey, question.exp);
    const mistakes = Array.isArray(official.mistakeBook) ? official.mistakeBook : [];
    const nextStreak = correct ? Number(official.currentStreak || 0) + 1 : 0;
    const scoreGain = correct ? 100 + Math.min(Math.max(nextStreak - 1, 0), 4) * 10 : 0;
    const xp = getExpProgress(Number(official.totalExp || 0) + expGain);

    if (!dailyKeys.has(dailyKey)) {
      dailyKeys.add(dailyKey);
      official.dailyAnswered = Number(official.dailyAnswered || 0) + 1;
      official.dailyCorrect = Number(official.dailyCorrect || 0) + (correct ? 1 : 0);
    }
    const withoutQuestion = mistakes.filter((item) => `${item.chapterId}-${item.questionId}` !== `${chapterId}-${questionId}`);
    official = registerOfficialActivity({
      ...official,
      totalExp: xp.totalExp,
      exp: xp.exp,
      level: xp.level,
      dailyQuestionKeys: [...dailyKeys],
      // Legacy rewardedQuiz remains read-only. All new earned IDs go into quizRewards docs.
      resumeChapter: chapterId,
      resumeStep: `quiz${stage}`,
      currentStreak: nextStreak,
      maxStreak: Math.max(Number(official.maxStreak || 0), nextStreak),
      mistakeBook: (correct ? withoutQuestion : [...withoutQuestion, { chapterId, questionId }]).slice(-60),
      updatedAt: new Date().toISOString(),
    });
    const receipt = { hash: answerDigest(data.response), correct, checkedAt: Timestamp.now() };
    const answers = sameRun ? { ...(savedRun.answers || {}), [String(questionId)]: receipt } : { [String(questionId)]: receipt };
    transaction.set(runRef, { runId, chapterId, stage, answers, completed: false, updatedAt: Timestamp.now(), expiresAt: Timestamp.fromMillis(Date.now() + 48 * 60 * 60 * 1000) });
    if (expGain > 0 && !alreadyRewarded) {
      transaction.create(rewardRef, { chapterId, questionId, rewardedAt: Timestamp.now(), exp: expGain });
    }
    transaction.set(userRef, { official }, { merge: true });
    return { correct, expGain, scoreGain, official: publicOfficial(official), reveal: answerReveal(question) };
  });
}

export async function completeQuizStage(uid, data = {}, auth = {}) {
  const chapterId = Number(data.chapterId);
  const stage = Number(data.stage);
  if (!Number.isInteger(chapterId) || !isStage(stage)) fail(400, "invalid-argument", "Chapter หรือ Stage ไม่ถูกต้อง");
  const runId = requireQuizRunId(data);
  await requireChapter(chapterId);
  const questions = await loadStageQuestions(chapterId, stage);
  if (!questions.length) fail(404, "not-found", "ด่านนี้ยังไม่มีคำถาม");
  const submitted = Array.isArray(data.answers) ? data.answers : [];
  if (submitted.length !== questions.length) fail(400, "incomplete", "กรุณาตอบคำถามให้ครบทุกข้อก่อนสรุปผล");
  const userRef = getAdminDb().collection("users").doc(uid);
  const runRef = quizRunRef(uid, chapterId, stage, runId);
  return getAdminDb().runTransaction(async (transaction) => {
    const [userSnapshot, runSnapshot] = await Promise.all([transaction.get(userRef), transaction.get(runRef)]);
    const official = officialFrom(userSnapshot.exists ? userSnapshot.data() : {});
    assertStageUnlocked(official, chapterId, stage, auth);
    const run = runSnapshot.exists ? runSnapshot.data() : null;
    if (!run || run.runId !== runId || run.completed) {
      fail(409, "quiz-run-invalid", "รอบการทำแบบฝึกหัดไม่ตรง กรุณาเริ่มทำใหม่");
    }
    // Validate the exact answers against receipts written by the grading endpoint.
    const correctCount = verifiedCorrectCount(questions, submitted, run.answers);
    if (correctCount === null) fail(409, "unverified-answer", "พบคำตอบที่ไม่ได้ผ่านการตรวจโดย Server กรุณาทำโจทย์ใหม่");
    const accuracy = Math.round((correctCount / questions.length) * 100);
    const passed = isStagePassed(correctCount, questions.length, PASS_PERCENT);
    const stageResult = passed ? recordStagePass(official, chapterId, stage) : { stageProgress: official.stageProgress || {}, passedStages: official.passedStages || {} };
    const bestScores = { ...(official.bestScores || {}) };
    const stageKey = `ch${chapterId}`;
    bestScores[stageKey] = Math.max(Number(bestScores[stageKey] || 0), correctCount * 100);
    const nextOfficial = { ...official, ...stageResult, bestScores, resumeChapter: chapterId, resumeStep: passed ? (stage < 3 ? `quiz${stage + 1}` : "code") : `quiz${stage}`, updatedAt: new Date().toISOString() };
    transaction.set(userRef, { official: nextOfficial }, { merge: true });
    // Delete the completed run; later submissions must provide a valid new run.
    transaction.delete(runRef);
    return { correctCount, totalQuestions: questions.length, accuracy, passed, official: publicOfficial(nextOfficial) };
  });
}

function missionAttemptRef(uid, kind, missionId) {
  return getAdminDb().collection("missionAttempts").doc(`${uid}_${kind}_${missionId}`);
}

function missionScoreAwardRef(uid, kind, missionId) {
  return getAdminDb().collection("users").doc(uid)
    .collection("missionScoreAwards").doc(`${kind}_${missionId}`);
}

function parseMissionAttemptId(uid, attemptId) {
  const match = /^(code|debug|final):([A-Za-z0-9-]+):([a-f0-9-]{36})$/.exec(String(attemptId || ""));
  if (!match) fail(400, "invalid-argument", "Mission Attempt ไม่ถูกต้อง");
  return {
    kind: match[1],
    missionId: match[2],
    nonce: match[3],
    ref: missionAttemptRef(uid, match[1], match[2]),
  };
}

export async function startMissionAttempt(uid, data = {}, auth = {}) {
  const kind = String(data.kind || "");
  const mission = await getMission(kind, data.missionId);
  const missionList = await loadMissionBank(kind);
  requireAiConfig(); // All three Mission types use server-reviewed source for official scores.
  const userRef = getAdminDb().collection("users").doc(uid);
  const userSnapshot = await userRef.get();
  assertMissionUnlocked(officialFrom(userSnapshot.exists ? userSnapshot.data() : {}), mission, kind, missionList, auth);
  const nonce = randomUUID();
  const attemptId = `${kind}:${mission.id}:${nonce}`;
  const attemptData = {
    uid, kind, missionId: mission.id, chapterId: Number(mission.chapterId), nonce,
    sample: false, status: "pending",
    expiresAt: Timestamp.fromMillis(Date.now() + 15 * 60 * 1000),
    createdAt: Timestamp.now(),
    assignment: {
      title: mission.title || "", prompt: mission.prompt || "",
      objective: mission.objective || "", gradingCriteria: mission.gradingCriteria || "",
    },
  };
  const db = getAdminDb();
  const appSettings = await loadAppSettings();
  await db.runTransaction(async (transaction) => {
    const latest = (await transaction.get(userRef)).data() || {};
    assertMissionUnlocked(officialFrom(latest), mission, kind, missionList, auth);
    const usage = latest.aiUsage && typeof latest.aiUsage === "object" ? latest.aiUsage : {};
    const date = todayThailand();
    if (Number(usage.lastStartedAt || 0) + 10000 > Date.now()) {
      fail(429, "rate-limited", "กรุณารอ 10 วินาทีก่อนส่งตรวจอีกครั้ง");
    }
    const count = usage.date === date ? Number(usage.count || 0) : 0;
    const aiDailyLimit = Math.max(1, Number(appSettings.aiDailyLimit || 50));
    if (count >= aiDailyLimit) {
      fail(429, "rate-limited", `ส่งตรวจโค้ดครบ ${aiDailyLimit} ครั้งในวันนี้แล้ว กรุณากลับมาพรุ่งนี้`);
    }
    transaction.set(userRef, { aiUsage: { date, count, lastStartedAt: Date.now() } }, { merge: true });
    transaction.set(missionAttemptRef(uid, kind, mission.id), attemptData);
  });
  return { attemptId, gradingMethod: "ai-source-review", tests: [] };
}

export async function submitMissionAttempt(uid, data = {}, auth = {}) {
  const parsed = parseMissionAttemptId(uid, data.attemptId);
  const mission = await getMission(parsed.kind, parsed.missionId);
  const missionList = await loadMissionBank(parsed.kind);
  // Reserve this attempt before the external AI call; transactions may retry, so AI must stay outside them.
  let aiGrade = null;
  { // All official Mission submissions require a server-reviewed source (including Debug).
    validateSubmission(data.code);
    requireAiConfig();
    const assignment = await getAdminDb().runTransaction(async transaction => {
      const snapshot = await transaction.get(parsed.ref);
      if (!snapshot.exists) fail(404, "not-found", "ไม่พบ Mission Attempt กรุณาส่งตรวจใหม่");
      const attempt = snapshot.data();
      if (attempt.uid !== uid || attempt.nonce !== parsed.nonce || !attempt.expiresAt?.toMillis || attempt.expiresAt.toMillis() <= Date.now()) fail(403, "permission-denied", "Mission Attempt หมดอายุหรือไม่ถูกต้อง");
      if (attempt.status !== "pending") fail(409, "already-submitted", "โจทย์นี้กำลังตรวจหรือส่งตรวจไปแล้ว");
      transaction.update(parsed.ref, { status: "grading" });
      return parsed.kind === "debug"
        ? {
            ...attempt.assignment,
            starterCode: mission.starterCode || mission.brokenCode || "",
            gradingCriteria: mission.gradingCriteria || "",
            testCases: (Array.isArray(mission.sampleTests) ? mission.sampleTests : [])
              .filter((test) => test && test.expected != null && String(test.expected).trim() !== "")
              .slice(0, 5)
              .map((test) => ({ input: String(test.input ?? ""), expected: String(test.expected) })),
          }
        : attempt.assignment;
    });
    try { aiGrade = await gradePythonCode({ ...assignment, kind: parsed.kind }, data.code); }
    catch (error) {
      // Release the reservation on AI/provider failures so this attempt can be retried.
      await getAdminDb().runTransaction(async (transaction) => {
        const snapshot = await transaction.get(parsed.ref);
        const attempt = snapshot.data();
        if (attempt?.uid === uid && attempt?.nonce === parsed.nonce && attempt?.status === "grading") {
          transaction.update(parsed.ref, { status: "pending" });
        }
      });
      if (error instanceof AiGradingError) fail(error.status, error.code, error.message);
      throw error;
    }
  }
  // บทถัดไปตามลำดับ (order) ใน collection chapters — ใช้ปลดล็อกเมื่อผ่าน Final Chapter Challenge
  const chapters = await loadChapters();
  const chapterIndex = chapters.findIndex((item) => item.id === Number(mission.chapterId));
  const nextChapter = chapterIndex >= 0 ? chapters[chapterIndex + 1] || null : null;
  const userRef = getAdminDb().collection("users").doc(uid);
  const awardRef = missionScoreAwardRef(uid, parsed.kind, mission.id);
  return getAdminDb().runTransaction(async (transaction) => {
    const [attemptSnapshot, userSnapshot, awardSnapshot] = await Promise.all([
      transaction.get(parsed.ref),
      transaction.get(userRef),
      transaction.get(awardRef),
    ]);
    if (!attemptSnapshot.exists) fail(404, "not-found", "ไม่พบ Mission Attempt กรุณากด Run ใหม่");
    const attempt = attemptSnapshot.data();
    if (attempt.uid !== uid || attempt.nonce !== parsed.nonce || attempt.expiresAt?.toMillis?.() < Date.now()) {
      fail(403, "permission-denied", "Mission Attempt หมดอายุหรือไม่ถูกต้อง");
    }
    if (!aiGrade || attempt.status !== "grading") fail(409, "already-submitted", "สถานะการตรวจไม่ถูกต้อง");
    // Never grade Debug by trusting outputs supplied by the browser.
    const results = aiGrade.checks;
    const allPassed = aiGrade.passed;
    const publicResults = results.map((item) => ({ ...item }));
    transaction.delete(parsed.ref);

    if (attempt.sample) return { sample: true, allPassed, results: publicResults };

    let official = officialFrom(userSnapshot.exists ? userSnapshot.data() : {});
    assertMissionUnlocked(official, mission, parsed.kind, missionList, auth);
    const completedField = completedFieldFor(parsed.kind);
    const chapterField = chapterCompletedFieldFor(parsed.kind);
    const completedMissions = new Set(Array.isArray(official[completedField]) ? official[completedField] : []);
    const completedChapters = new Set((official[chapterField] || []).map(Number));
    const firstCompletion = allPassed && !completedMissions.has(mission.id);
    if (allPassed) completedMissions.add(mission.id);
    const chapterMissions = missionList.filter(
      (item) => Number(item.chapterId) === Number(mission.chapterId) && item.requiredForProgress !== false,
    );
    const chapterStepComplete = chapterMissions.length > 0 && chapterMissions.every((item) => completedMissions.has(item.id));
    if (chapterStepComplete) completedChapters.add(Number(mission.chapterId));

    const expGain = firstCompletion ? Math.max(0, Math.floor(Number(mission.exp || 0))) : 0;
    const revealedField = revealedFieldFor(parsed.kind);
    const revealedSolutions = new Set(Array.isArray(official[revealedField]) ? official[revealedField] : []);
    const solutionWasRevealed = revealedSolutions.has(mission.id);
    const normalScoreGain = Math.max(0, Number(mission.completionScore ?? 300));
    const scoreGain = challengeScoreAward(firstCompletion, solutionWasRevealed, awardSnapshot.exists, normalScoreGain);
    const xp = getExpProgress(Number(official.totalExp || 0) + expGain);
    const chapterKey = `ch${mission.chapterId}`;
    const chapterChallengeScores = { ...(official.chapterChallengeScores || {}) };
    chapterChallengeScores[chapterKey] = Number(chapterChallengeScores[chapterKey] || 0) + scoreGain;
    let highestStage = Number(official.highestStage || 1);
    if (parsed.kind === "final" && chapterStepComplete) {
      highestStage = Math.max(highestStage, nextChapter ? nextChapter.id : Number(mission.chapterId));
    }
    official = registerOfficialActivity({
      ...official,
      totalExp: xp.totalExp,
      exp: xp.exp,
      level: xp.level,
      highestStage,
      resumeChapter: parsed.kind === "final" && chapterStepComplete && nextChapter ? Number(nextChapter.id) : Number(mission.chapterId),
      resumeStep: !chapterStepComplete ? parsed.kind : parsed.kind === "code" ? "debug" : parsed.kind === "debug" ? "final" : "lesson",
      challengeScore: Number(official.challengeScore || 0) + scoreGain,
      chapterChallengeScores,
      [completedField]: [...completedMissions],
      [chapterField]: [...completedChapters].sort((a, b) => a - b),
      updatedAt: new Date().toISOString(),
    });
    const usagePatch = {};
    if (aiGrade) {
      // Charge the daily AI quota once, only after Gemini returned valid grading feedback.
      const date = todayThailand();
      const previousUsage = userSnapshot.data()?.aiUsage || {};
      const count = previousUsage.date === date ? Number(previousUsage.count || 0) : 0;
      usagePatch.aiUsage = { date, count: count + 1, lastStartedAt: Number(previousUsage.lastStartedAt || Date.now()) };
    }
    if (scoreGain > 0) transaction.create(awardRef, {
      uid, kind: parsed.kind, missionId: mission.id, chapterId: Number(mission.chapterId),
      awarded: scoreGain, deducted: false, awardedAt: Timestamp.now(),
    });
    transaction.set(userRef, { official, ...usagePatch }, { merge: true });
    return {
      sample: false,
      ...(aiGrade ? { aiReview: aiGrade, gradingMethod: aiGrade.gradingMethod } : {}),
      allPassed,
      results: publicResults,
      firstCompletion,
      expGain,
      scoreGain,
      scoreForfeitedBySolution: firstCompletion && solutionWasRevealed ? normalScoreGain : 0,
      chapterStepComplete,
      nextChapterUnlocked: parsed.kind === "final" && chapterStepComplete && Boolean(nextChapter),
      nextChapterId: nextChapter ? nextChapter.id : null,
      official: publicOfficial(official),
    };
  });
}


// รายชื่อบทที่เปิดอยู่ (ใช้ทำเมนู / Learning Path แทนค่าที่ฝังในโค้ด)
async function getChapters() {
  const chapters = await loadChapters();
  return {
    chapters: chapters.map(({ id, order, icon, title, description, objectives, questionCounts }) => ({
      id, order, icon, title, description, objectives, questionCounts,
    })),
  };
}

// เนื้อหาบทเรียนของแต่ละ Chapter (อ่านอย่างเดียว ไม่มีเฉลย)
async function getLesson(uid, data) {
  const chapterId = Number(data.chapterId);
  await requireChapter(chapterId);
  return { lesson: await loadLessonBank(chapterId) };
}

async function getGuidedLesson(uid, data) {
  const mission = await getMission("code", data.missionId);
  const steps = guidedLessons[mission.id];
  if (!steps) return { lesson: null };
  return { lesson: { missionId: mission.id, steps: steps.map(({ answer, ...step }) => step) } };
}

async function checkGuidedStep(uid, data) {
  const mission = await getMission("code", data.missionId);
  const steps = guidedLessons[mission.id];
  if (!steps) fail(404, "not-found", "โจทย์นี้ยังไม่มีบทสอนทีละขั้น");
  const index = Number(data.stepIndex);
  if (!Number.isInteger(index) || index < 0 || index >= steps.length) fail(400, "invalid-argument", "ขั้นตอนไม่ถูกต้อง");
  // Examples belong to the tutorial. Viewing them never grants EXP or completion.
  if (data.showExample === true) return { example: steps[index].answer };
  if (!Array.isArray(data.answers) || data.answers.length !== index + 1 || data.answers.some(a => typeof a !== "string" || a.length > 10000)) fail(400, "invalid-argument", "ข้อมูลโค้ดไม่ถูกต้อง");
  const checked = checkGuidedCode(steps, data.answers);
  if (checked.passed) {
    return { ...checked, complete: index === steps.length - 1, message: "ถูกต้อง ไปขั้นต่อไปได้เลย" };
  }
  // บอกจุดที่ต้องแก้ตรง ๆ พร้อมบรรทัดที่ถูกต้อง ไม่ใช้เป็นคำใบ้
  const failed = checked.failedStep;
  const detail = explainGuidedStep(steps[failed].answer, data.answers[failed]);
  const where = failed === index ? "" : `ขั้นที่ ${failed + 1} ยังไม่ผ่าน `;
  return { ...checked, complete: false, message: `${where}${detail}` };
}

async function revealMissionSolution(uid, data = {}, auth = {}) {
  const kind = ["code", "debug", "final"].includes(String(data.kind || "")) ? String(data.kind) : "code";
  // Final Chapter เปิดเฉลยได้เมื่อผู้เรียนยืนยัน โดยบันทึกการเปิดเฉลย
  // และตัดสิทธิ์คะแนน Challenge ของข้อนี้แบบเดียวกับ Code/Debug Mission
  const mission = await getMission(kind, data.missionId);
  const missionList = await loadMissionBank(kind);
  const userRef = getAdminDb().collection("users").doc(uid);
  const preflight = await userRef.get();
  assertMissionUnlocked(officialFrom(preflight.exists ? preflight.data() : {}), mission, kind, missionList, auth);

  let solution = "";
  if (kind === "code") {
    const steps = guidedLessons[mission.id];
    if (Array.isArray(steps) && steps.length) {
      solution = steps.map((step) => String(step.answer || "")).join("\n").trimEnd() + "\n";
    }
  }
  if (!solution) {
    for (const key of ["solution", "solutionCode", "answerCode", "correctCode", "referenceSolution"]) {
      if (typeof mission?.[key] === "string" && mission[key].trim()) {
        solution = mission[key].trimEnd() + "\n";
        break;
      }
    }
  }
  // Debug/Final ในข้อมูลเดิมอาจไม่มี solution field จึงสร้างเฉลยอ้างอิงฝั่ง Server ด้วย Gemini
  // โค้ดเฉลยจะไม่ถูกส่งออกมาก่อนผู้ใช้ยืนยันเปิดเฉลย
  if (!solution) solution = await generatePythonSolution(mission);

  const penalty = Math.max(0, Number(mission.completionScore ?? 300));
  const awardRef = missionScoreAwardRef(uid, kind, mission.id);
  const revealField = revealedFieldFor(kind);
  const completedField = completedFieldFor(kind);

  return getAdminDb().runTransaction(async (transaction) => {
    const [userSnapshot, awardSnapshot] = await Promise.all([
      transaction.get(userRef), transaction.get(awardRef),
    ]);
    const profile = userSnapshot.exists ? userSnapshot.data() : {};
    let official = officialFrom(profile);
    assertMissionUnlocked(official, mission, kind, missionList, auth);

    const revealed = new Set(Array.isArray(official[revealField]) ? official[revealField] : []);
    const alreadyRevealed = revealed.has(mission.id);
    const alreadyCompleted = Array.isArray(official[completedField]) && official[completedField].includes(mission.id);
    let deductedNow = 0;

    if (!alreadyRevealed) {
      revealed.add(mission.id);
      let challengeScore = Number(official.challengeScore || 0);
      const chapterKey = `ch${mission.chapterId}`;
      const chapterChallengeScores = { ...(official.chapterChallengeScores || {}) };

      if (alreadyCompleted && penalty > 0 && awardSnapshot.exists && !awardSnapshot.data()?.deducted) {
        // Never subtract another mission's points if a legacy user has no
        // per-mission award receipt. This is conservative and auditable.
        deductedNow = challengeScoreDeduction({
          penalty,
          awardReceipt: awardSnapshot.data(),
          challengeBalance: challengeScore,
          chapterBalance: chapterChallengeScores[chapterKey] || 0,
        });
        challengeScore -= deductedNow;
        chapterChallengeScores[chapterKey] = Number(chapterChallengeScores[chapterKey] || 0) - deductedNow;
        transaction.update(awardRef, { deducted: true, deductedAt: Timestamp.now(), deductedAmount: deductedNow });
      }

      official = {
        ...official,
        challengeScore,
        chapterChallengeScores,
        [revealField]: [...revealed],
        updatedAt: new Date().toISOString(),
      };
      transaction.set(userRef, { official }, { merge: true });
    }

    return {
      kind,
      missionId: mission.id,
      title: mission.title,
      solution,
      penalty,
      alreadyRevealed,
      alreadyCompleted,
      deductedNow,
      scoreRule: alreadyCompleted
        ? awardSnapshot.exists
          ? `หักคะแนน Challenge ที่เคยได้รับจากข้อนี้สูงสุด ${penalty} คะแนนหนึ่งครั้ง`
          : "ข้อมูลคะแนนเก่าไม่มีหลักฐานรายข้อ จึงไม่หักคะแนนสะสมของโจทย์อื่น"
        : `ข้อนี้จะไม่ได้รับคะแนน Challenge ${penalty} คะแนนเมื่อผ่าน แต่ EXP ยังได้ตามปกติ`,
      official: publicOfficial(official),
    };
  });
}

async function getAppSettings() {
  return { settings: await loadAppSettings() };
}

export const {
  submitMultiplayerAnswer,
  leaveMultiplayerRoom,
  finishMultiplayerRoom,
  getMultiplayerHistory,
} = createMultiplayerActions({
  fail,
  isStage,
  requireChapter,
  answerIsCorrect,
  answerReveal,
});

export const secureActions = {
  getAppSettings,
  getChapters,
  getLeaderboard,
  setUsername,
  getLesson,
  getGuidedLesson,
  checkGuidedStep,
  getOfficialProgress,
  getUserTheme,
  setUserTheme,
  clearMistakeNotebook,
  getPublicChapterQuestions,
  getPublicMissions,
  submitQuizAnswer,
  completeQuizStage,
  startMissionAttempt,
  submitMissionAttempt,
  revealMissionSolution,
  submitMultiplayerAnswer,
  leaveMultiplayerRoom,
  finishMultiplayerRoom,
  getMultiplayerHistory,
};
