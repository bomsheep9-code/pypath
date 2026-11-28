import { adminResponse } from "@/lib/server/admin-response";
import { FieldValue } from "firebase-admin/firestore";
import { AdminApiError, requireAdmin } from "@/lib/server/admin-auth";
import { chapterCounterRef, chapterKey, clearContentCache, parseChapterKey } from "@/lib/server/content-store";
import {
  ContentValidationError,
  countByStage,
  normalizeChapterInput,
  normalizeLessonInput,
  normalizeQuestionInput,
} from "@/lib/server/content-admin";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { ensureChapterDocuments } from "@/lib/server/chapter-bootstrap";
import { missionsCol } from "@/lib/server/unified-missions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const chaptersCol = () => getAdminDb().collection("chapters");
const questionsCol = (chapterId) => getAdminDb().collection("questionBank").doc(chapterKey(chapterId)).collection("questions");

function toIso(value) {
  return value?.toDate?.()?.toISOString?.() || null;
}

function chapterFromDoc(document) {
  const data = document.data() || {};
  return {
    id: parseChapterKey(document.id),
    order: Number(data.order ?? parseChapterKey(document.id)),
    icon: data.icon || "📘",
    title: data.title || "",
    description: data.description || "",
    objectives: Array.isArray(data.objectives) ? data.objectives : [],
    published: data.published !== false,
    questionCounts: data.questionCounts || {},
    updatedAt: toIso(data.updatedAt),
  };
}

async function listChapters() {
  await ensureChapterDocuments();
  const snapshot = await chaptersCol().get();
  return snapshot.docs
    .filter((document) => parseChapterKey(document.id))
    .map(chapterFromDoc)
    .sort((a, b) => a.order - b.order || a.id - b.id);
}

async function requireChapterDoc(chapterId) {
  await ensureChapterDocuments();
  const id = Number(chapterId);
  if (!Number.isInteger(id) || id < 1) throw new AdminApiError(400, "Chapter ไม่ถูกต้อง");
  const snapshot = await chaptersCol().doc(chapterKey(id)).get();
  if (!snapshot.exists) throw new AdminApiError(404, `ไม่พบ Chapter ${id}`);
  return id;
}

async function refreshQuestionCounts(chapterId) {
  const snapshot = await questionsCol(chapterId).get();
  const counts = countByStage(snapshot.docs.map((document) => document.data()));
  await chaptersCol().doc(chapterKey(chapterId)).set({ questionCounts: counts, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return counts;
}

async function handleGet(request) {
  const url = new URL(request.url);
  const type = url.searchParams.get("type") || "chapters";
  if (type === "chapters") return { chapters: await listChapters() };
  if (type === "chapter") {
    const chapterId = await requireChapterDoc(url.searchParams.get("chapterId"));
    const db = getAdminDb();
    const [chapterSnap, lessonSnap, questionSnap] = await Promise.all([
      chaptersCol().doc(chapterKey(chapterId)).get(),
      db.collection("lessonBank").doc(chapterKey(chapterId)).get(),
      questionsCol(chapterId).get(),
    ]);
    const questions = questionSnap.docs
      .map((document) => ({ ...document.data(), id: Number(document.id), updatedAt: toIso(document.data().updatedAt), createdAt: toIso(document.data().createdAt) }))
      .sort((a, b) => a.stage - b.stage || Number(a.order ?? a.id) - Number(b.order ?? b.id) || a.id - b.id);
    const lesson = lessonSnap.exists ? lessonSnap.data() : {};
    return {
      chapter: chapterFromDoc(chapterSnap),
      lesson: {
        title: lesson.title || "",
        summary: lesson.summary || "",
        keyPoints: Array.isArray(lesson.keyPoints) ? lesson.keyPoints : [],
        examples: Array.isArray(lesson.examples) ? lesson.examples : [],
        tip: lesson.tip || "",
      },
      questions,
    };
  }
  throw new AdminApiError(400, "type ไม่ถูกต้อง");
}

async function createChapter(body, admin) {
  const data = normalizeChapterInput(body);
  await ensureChapterDocuments(admin.uid);
  const db = getAdminDb();
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(chaptersCol());
    const ids = snapshot.docs.map((document) => parseChapterKey(document.id)).filter(Boolean);
    // เลขบทไม่ใช้ซ้ำแม้บทเดิมถูกลบ เพราะ Progress ของผู้เรียนอ้างอิงด้วย "chN"
    const counterSnap = await transaction.get(chapterCounterRef());
    const id = Math.max(...ids, Number(counterSnap.data()?.lastChapterId || 0)) + 1;
    const orders = snapshot.docs.map((document) => Number(document.data().order ?? parseChapterKey(document.id)));
    transaction.set(chapterCounterRef(), { lastChapterId: id }, { merge: true });
    transaction.set(chaptersCol().doc(chapterKey(id)), {
      order: Math.max(...orders, 0) + 1,
      ...data,
      questionCounts: { 1: 0, 2: 0, 3: 0 },
      createdBy: admin.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.set(db.collection("lessonBank").doc(chapterKey(id)), {
      chapterId: id,
      title: data.title,
      summary: data.description,
      keyPoints: [],
      examples: [],
      tip: "",
      updatedAt: FieldValue.serverTimestamp(),
    });
    // เอกสารแม่ของ sub-collection questions
    transaction.set(db.collection("questionBank").doc(chapterKey(id)), { chapterId: id, updatedAt: FieldValue.serverTimestamp() });
    return { id, message: `สร้าง Chapter ${id} แล้ว (ยังไม่เปิดให้ผู้เล่นเห็นจนกว่าจะตั้ง published)` };
  });
}

async function updateChapter(body, admin) {
  const id = await requireChapterDoc(body.id);
  const data = normalizeChapterInput(body);
  await chaptersCol().doc(chapterKey(id)).set({ ...data, updatedBy: admin.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { id, message: `บันทึก Chapter ${id} แล้ว` };
}

async function updateLesson(body) {
  const chapterId = await requireChapterDoc(body.chapterId);
  const data = normalizeLessonInput(body);
  await getAdminDb().collection("lessonBank").doc(chapterKey(chapterId)).set({ chapterId, ...data, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { chapterId, message: "บันทึกเนื้อหาบทเรียนแล้ว" };
}

async function createQuestion(body, admin) {
  const chapterId = await requireChapterDoc(body.chapterId);
  const data = normalizeQuestionInput(body);
  const db = getAdminDb();
  const counterRef = db.collection("questionBank").doc(chapterKey(chapterId));
  const id = await db.runTransaction(async (transaction) => {
    const [counterSnap, existing] = await Promise.all([transaction.get(counterRef), transaction.get(questionsCol(chapterId))]);
    // เลขข้อไม่ใช้ซ้ำแม้ข้อเดิมถูกซ่อน เพราะ mistakeBook / rewardedQuiz อ้างอิงด้วย "chN-qM"
    const maxExisting = Math.max(0, ...existing.docs.map((document) => Number(document.id)).filter(Number.isFinite));
    const nextId = Math.max(maxExisting, Number(counterSnap.data()?.lastQuestionId || 0)) + 1;
    transaction.set(questionsCol(chapterId).doc(String(nextId)), {
      ...data,
      order: data.order ?? nextId,
      chapterId,
      createdBy: admin.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.set(counterRef, { chapterId, lastQuestionId: nextId, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return nextId;
  });
  const questionCounts = await refreshQuestionCounts(chapterId);
  return { chapterId, id, questionCounts, message: `เพิ่มคำถามข้อ ${id} แล้ว` };
}

async function updateQuestion(body, admin) {
  const chapterId = await requireChapterDoc(body.chapterId);
  const id = Number(body.id);
  if (!Number.isInteger(id) || id < 1) throw new AdminApiError(400, "เลขข้อไม่ถูกต้อง");
  const ref = questionsCol(chapterId).doc(String(id));
  const existing = await ref.get();
  if (!existing.exists) throw new AdminApiError(404, `ไม่พบคำถามข้อ ${id}`);
  const data = normalizeQuestionInput(body);
  // set (ไม่ merge) เพื่อล้าง field เฉลยของ responseType เดิมออก แต่เก็บข้อมูลผู้สร้างไว้
  const keep = existing.data();
  await ref.set({
    ...data,
    order: data.order ?? keep.order ?? id,
    chapterId,
    createdBy: keep.createdBy || null,
    createdAt: keep.createdAt || FieldValue.serverTimestamp(),
    updatedBy: admin.uid,
    updatedAt: FieldValue.serverTimestamp(),
  });
  const questionCounts = await refreshQuestionCounts(chapterId);
  return { chapterId, id, questionCounts, message: `บันทึกคำถามข้อ ${id} แล้ว` };
}

async function hideQuestion(body, admin) {
  const chapterId = await requireChapterDoc(body.chapterId);
  const id = Number(body.id);
  const ref = questionsCol(chapterId).doc(String(id));
  if (!(await ref.get()).exists) throw new AdminApiError(404, `ไม่พบคำถามข้อ ${id}`);
  await ref.set({ active: false, updatedBy: admin.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  const questionCounts = await refreshQuestionCounts(chapterId);
  return { chapterId, id, questionCounts, message: `ซ่อนคำถามข้อ ${id} แล้ว (กู้คืนได้ด้วยการแก้ไขแล้วติ๊ก "เปิดใช้งาน")` };
}


async function deleteQuestion(body) {
  const chapterId = await requireChapterDoc(body.chapterId);
  const id = Number(body.id);
  if (!Number.isInteger(id) || id < 1) throw new AdminApiError(400, "เลขข้อไม่ถูกต้อง");
  if (String(body.confirm || "") !== String(id)) throw new AdminApiError(400, "กรุณายืนยันเลขข้อให้ตรงก่อนลบถาวร");
  const ref = questionsCol(chapterId).doc(String(id));
  if (!(await ref.get()).exists) throw new AdminApiError(404, `ไม่พบคำถามข้อ ${id}`);
  await ref.delete();
  const questionCounts = await refreshQuestionCounts(chapterId);
  return { chapterId, id, questionCounts, message: `ลบคำถามข้อ ${id} ถาวรแล้ว` };
}

// ลบเอกสารทีละไม่เกิน 400 รายการ (Firestore batch จำกัด 500)
async function deleteRefs(refs) {
  const db = getAdminDb();
  for (let index = 0; index < refs.length; index += 400) {
    const batch = db.batch();
    refs.slice(index, index + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

async function deleteChapter(body, admin) {
  const id = await requireChapterDoc(body.id);
  if (Number(body.confirm) !== id) throw new AdminApiError(400, "ยืนยันการลบไม่ถูกต้อง");
  const db = getAdminDb();
  const remaining = (await listChapters()).filter((chapter) => chapter.id !== id);
  if (!remaining.length) throw new AdminApiError(409, "ลบบทสุดท้ายไม่ได้ ต้องมีอย่างน้อย 1 บท");

  const [questionSnap, unifiedMissionSnap] = await Promise.all([
    questionsCol(id).get(),
    missionsCol().where("chapterId", "==", id).get(),
  ]);

  // เก็บเลขบทสูงสุดไว้ เพื่อไม่ให้บทใหม่ได้เลขซ้ำกับบทที่ถูกลบ
  const counterSnap = await chapterCounterRef().get();
  await chapterCounterRef().set({ lastChapterId: Math.max(id, Number(counterSnap.data()?.lastChapterId || 0), ...remaining.map((chapter) => chapter.id)) }, { merge: true });

  const removedMissions = unifiedMissionSnap.size;

  await deleteRefs([
    ...questionSnap.docs.map((document) => document.ref),
    ...unifiedMissionSnap.docs.map((document) => document.ref),
    db.collection("questionBank").doc(chapterKey(id)),
    db.collection("lessonBank").doc(chapterKey(id)),
    chaptersCol().doc(chapterKey(id)),
  ]);
  return { id, message: `ลบบท ${id} แล้ว (คำถาม ${questionSnap.size} ข้อ · โจทย์ Code/Debug/Final ${removedMissions} ข้อ)` };
}

async function handle(request, method) {
  const admin = await requireAdmin(request);
  if (method === "GET") return handleGet(request);
  const body = await request.json().catch(() => ({}));
  let result;
  if (body.type === "chapter" && method === "POST") result = await createChapter(body, admin);
  else if (body.type === "chapter" && method === "PUT") result = await updateChapter(body, admin);
  else if (body.type === "chapter" && method === "DELETE") result = await deleteChapter(body, admin);
  else if (body.type === "lesson" && method === "PUT") result = await updateLesson(body, admin);
  else if (body.type === "question" && method === "POST") result = await createQuestion(body, admin);
  else if (body.type === "question" && method === "PUT") result = await updateQuestion(body, admin);
  else if (body.type === "question" && method === "DELETE") result = body.hard ? await deleteQuestion(body) : await hideQuestion(body, admin);
  else throw new AdminApiError(400, "คำสั่งไม่ถูกต้อง");
  clearContentCache();
  return result;
}

const respond = (request, method) => adminResponse(
  () => handle(request, method),
  { label: "Admin content API", validationError: ContentValidationError },
);

export const GET = (request) => respond(request, "GET");
export const POST = (request) => respond(request, "POST");
export const PUT = (request) => respond(request, "PUT");
export const DELETE = (request) => respond(request, "DELETE");
