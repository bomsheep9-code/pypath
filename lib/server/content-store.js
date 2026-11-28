import "server-only";

import { getAdminDb } from "@/lib/server/firebase-admin";
import { listUnifiedMissions } from "@/lib/server/unified-missions";
import { chapterMeta as DEFAULT_CHAPTERS } from "@/lib/course-content";

const CACHE_MS = 15 * 1000;
const cache = new Map();
export const STAGES = [1, 2, 3];

function failMissing(label) {
  throw new Error(`ไม่พบ ${label} ใน Firestore กรุณาเปิด Admin Control Center เพื่อตรวจหรือเพิ่มข้อมูล`);
}

async function getCached(key, loader) {
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;
  const value = await loader();
  cache.set(key, { value, expiresAt: Date.now() + CACHE_MS });
  return value;
}

export const chapterKey = (chapterId) => `ch${Number(chapterId)}`;

// เอกสารเก็บเลขบทล่าสุด อยู่ใน questionBank/_chapterCounter
// (ชื่อไม่ตรงรูปแบบ chN จึงไม่ถูกนับเป็นบทหรือคลังคำถาม)
export const CHAPTER_COUNTER_ID = "_chapterCounter";
export const chapterCounterRef = () => getAdminDb().collection("questionBank").doc(CHAPTER_COUNTER_ID);

export function parseChapterKey(value) {
  const match = /^ch([1-9]\d{0,2})$/.exec(String(value || ""));
  return match ? Number(match[1]) : null;
}

function normalizeChapter(id, data = {}) {
  const counts = data.questionCounts && typeof data.questionCounts === "object" ? data.questionCounts : {};
  return {
    id,
    order: Number.isFinite(Number(data.order)) ? Number(data.order) : id,
    icon: String(data.icon || "📘"),
    title: String(data.title || `Chapter ${id}`),
    description: String(data.description || ""),
    objectives: Array.isArray(data.objectives) ? data.objectives.map(String) : [],
    published: data.published !== false,
    questionCounts: Object.fromEntries(STAGES.map((stage) => [stage, Number(counts[stage] || 0)])),
  };
}

// รายชื่อบททั้งหมด (รวมบทที่ยังไม่ published) เรียงตาม order
// ถ้ายังไม่มี collection chapters ใช้ค่าเริ่มต้นจาก lib/course-content.js
export async function loadAllChapters() {
  return getCached("chapters", async () => {
    const snapshot = await getAdminDb().collection("chapters").get();
    const chapters = snapshot.docs
      .map((document) => {
        const id = parseChapterKey(document.id);
        return id ? normalizeChapter(id, document.data()) : null;
      })
      .filter(Boolean);
    if (!chapters.length) {
      return DEFAULT_CHAPTERS.map((chapter) => normalizeChapter(chapter.id, { ...chapter, questionCounts: { 1: 12, 2: 12, 3: 11 } }));
    }
    return chapters.sort((a, b) => a.order - b.order || a.id - b.id);
  });
}

export async function loadChapters() {
  return (await loadAllChapters()).filter((chapter) => chapter.published);
}

// คืนข้อมูลบท ถ้าไม่มีหรือยังไม่เปิด (และไม่ใช่ admin) จะ throw
export async function getChapterOrThrow(chapterId, { includeUnpublished = false } = {}) {
  const id = Number(chapterId);
  if (!Number.isInteger(id) || id < 1) throw new Error("Chapter ไม่ถูกต้อง");
  const list = includeUnpublished ? await loadAllChapters() : await loadChapters();
  const chapter = list.find((item) => item.id === id);
  if (!chapter) throw new Error("Chapter ไม่ถูกต้อง");
  return chapter;
}

function sortQuestions(questions) {
  return questions.sort((a, b) => Number(a.stage) - Number(b.stage)
    || Number(a.order ?? a.id) - Number(b.order ?? b.id)
    || Number(a.id) - Number(b.id));
}

// คำถามของบท: questionBank/{chN}/questions/{id} (1 ข้อ = 1 document)
export async function loadQuestionBank(chapterId, { includeInactive = false } = {}) {
  const id = Number(chapterId);
  if (!Number.isInteger(id) || id < 1) throw new Error("Chapter ไม่ถูกต้อง");
  const all = await getCached(`questionBank/${chapterKey(id)}`, async () => {
    const snapshot = await getAdminDb().collection("questionBank").doc(chapterKey(id)).collection("questions").get();
    return sortQuestions(snapshot.docs.map((document) => ({ ...document.data(), id: Number(document.id) })));
  });
  return includeInactive ? all : all.filter((question) => question.active !== false);
}

export async function loadStageQuestions(chapterId, stage) {
  const questions = await loadQuestionBank(chapterId);
  return questions.filter((question) => Number(question.stage) === Number(stage));
}

export async function loadLessonBank(chapterId) {
  const id = Number(chapterId);
  if (!Number.isInteger(id) || id < 1) throw new Error("Chapter ไม่ถูกต้อง");
  return getCached(`lessonBank/${chapterKey(id)}`, async () => {
    const snapshot = await getAdminDb().collection("lessonBank").doc(chapterKey(id)).get();
    if (!snapshot.exists) failMissing(`lessonBank/${chapterKey(id)}`);
    const data = snapshot.data() || {};
    return {
      chapterId: id,
      title: String(data.title || ""),
      summary: String(data.summary || ""),
      keyPoints: Array.isArray(data.keyPoints) ? data.keyPoints : [],
      examples: Array.isArray(data.examples) ? data.examples : [],
      tip: String(data.tip || ""),
    };
  });
}

export async function loadMissionBank(kind) {
  if (!["code", "debug", "final"].includes(kind)) throw new Error("ประเภท Mission ไม่ถูกต้อง");
  return getCached(`missions/${kind}`, async () => {
    const missions = await listUnifiedMissions(kind, { includeInactive: false });
    if (!missions.length) failMissing(`Mission ประเภท ${kind} ใน collection missions`);
    return missions.map((mission) => {
      const { testCases, testCount, fullTestCount, ...rest } = mission;
      return {
        ...rest,
        gradingMethod: "ai-source-review",
        completionScore: mission.completionScore ?? ((testCases?.length || 3) * 100),
      };
    });
  });
}

export function clearContentCache() {
  cache.clear();
}
