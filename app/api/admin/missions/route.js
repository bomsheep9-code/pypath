import { adminResponse } from "@/lib/server/admin-response";
import { randomUUID } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { AdminApiError, requireAdmin } from "@/lib/server/admin-auth";
import { clearContentCache, getChapterOrThrow } from "@/lib/server/content-store";
import { canonicalMissionKind, listUnifiedMissions, missionsCol } from "@/lib/server/unified-missions";
import { debugTargetsForMission, fixedDebugTests } from "@/lib/debug-test-utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KINDS = new Set(["code", "debug", "final"]);

function text(value, max = 5000) {
  return String(value ?? "").trim().slice(0, max);
}

function normalizeMission(input = {}, forcedKind, existingMission = null) {
  const kind = canonicalMissionKind(forcedKind || input.kind);
  const chapterId = Number(input.chapterId);
  if (!KINDS.has(kind)) throw new AdminApiError(400, "ประเภทโจทย์ไม่ถูกต้อง");
  if (!Number.isInteger(chapterId) || chapterId < 1) throw new AdminApiError(400, "Chapter ไม่ถูกต้อง");
  const title = text(input.title, 120);
  const prompt = text(input.prompt, 2000);
  const starterCode = String(input.starterCode ?? input.brokenCode ?? "").slice(0, 10000);
  const skill = text(input.skill, 100) || (Array.isArray(input.skills) && input.skills[0]) || "Python";
  if (!title || !prompt) throw new AdminApiError(400, "กรุณาใส่ชื่อโจทย์และคำอธิบายโจทย์");

  const enteredTests = kind === "debug" && Array.isArray(input.sampleTests)
    ? input.sampleTests.slice(0, 5).map((item) => ({
        input: String(item?.input ?? "").slice(0, 1000),
        expected: String(item?.expected ?? "").slice(0, 2000),
      })).filter((test) => test.input.trim() || test.expected.trim())
    : [];
  if (enteredTests.some((test) => !test.expected.trim())) {
    throw new AdminApiError(400, "Output เป้าหมายในชุดทดสอบต้องไม่ว่าง");
  }
  // โจทย์เก่าที่ไม่มี sampleTests ยังแก้ข้อความและ Starter Code ได้
  const existingTests = fixedDebugTests(existingMission?.sampleTests);
  const guessedFromKnownData = kind === "debug" ? debugTargetsForMission({ ...existingMission, ...input, sampleTests: [] }) : [];
  const sampleTests = enteredTests.length ? enteredTests : (existingTests.length ? existingTests : guessedFromKnownData);
  if (kind === "debug" && !sampleTests.length && !existingMission) {
    throw new AdminApiError(400, "โจทย์ใหม่ต้องมี Output เป้าหมาย หรือมีข้อมูลเพียงพอให้ระบบกำหนดได้");
  }

  const hints = (Array.isArray(input.hints) ? input.hints : [])
    .map((item) => text(item, 500))
    .filter(Boolean)
    .slice(0, 3);
  while (hints.length < 3) hints.push(`ทบทวนหลักของ ${skill}`);

  return {
    kind,
    chapterId,
    title,
    skill,
    skills: [skill],
    prompt,
    starterCode,
    ...(kind === "debug" ? { brokenCode: starterCode } : {}),
    gradingMethod: "ai-source-review",
    ...(kind === "debug" ? { sampleTests } : {}),
    gradingCriteria: text(input.gradingCriteria, 3000),
    hints,
    exp: Math.min(200, Math.max(0,
      input.exp === undefined || input.exp === null || input.exp === "" || !Number.isFinite(Number(input.exp))
        ? (kind === "final" ? 80 : 25) : Math.floor(Number(input.exp)))),
    difficulty: text(input.difficulty, 50) || (kind === "debug" ? "Debug" : kind === "final" ? "Final" : "Practice"),
    requiredForProgress: input.requiredForProgress === true,
    active: input.active !== false,
    ...(Number.isFinite(Number(input.order)) && input.order !== "" && input.order !== null ? { order: Number(input.order) } : {}),
  };
}

async function assertChapterExists(chapterId) {
  try {
    await getChapterOrThrow(chapterId, { includeUnpublished: true });
  } catch {
    throw new AdminApiError(400, `ไม่พบ Chapter ${chapterId} — สร้างบทที่หน้า Admin Content ก่อน`);
  }
}

function serializeMission(mission = {}) {
  return {
    ...mission,
    createdAt: mission.createdAt?.toDate?.()?.toISOString?.() || mission.createdAt || null,
    updatedAt: mission.updatedAt?.toDate?.()?.toISOString?.() || mission.updatedAt || null,
  };
}

function validateId(value) {
  const id = text(value, 180);
  if (!id || id.includes("/")) throw new AdminApiError(400, "รหัสโจทย์ไม่ถูกต้อง");
  return id;
}

async function handle(request, method) {
  const admin = await requireAdmin(request);
  if (method === "GET") {
    const kind = canonicalMissionKind(new URL(request.url).searchParams.get("kind") || "code");
    if (!KINDS.has(kind)) throw new AdminApiError(400, "ประเภทโจทย์ไม่ถูกต้อง");
    const missions = (await listUnifiedMissions(kind, { includeInactive: true, ensure: false })).map(serializeMission);
    return { missions, unified: true };
  }

  const body = await request.json().catch(() => ({}));
  if (method === "POST") {
    const mission = normalizeMission(body);
    await assertChapterExists(mission.chapterId);
    const id = `admin-${mission.kind}-${randomUUID()}`;
    if (!Number.isFinite(Number(mission.order))) {
      const existing = await listUnifiedMissions(mission.kind, { includeInactive: true, ensure: false });
      const sameChapter = existing.filter((item) => Number(item.chapterId) === mission.chapterId);
      mission.order = Math.max(0, ...sameChapter.map((item) => Number(item.order || 0))) + 1;
    }
    await missionsCol().doc(id).set({
      ...mission,
      id,
      source: "admin",
      createdBy: admin.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedBy: admin.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
    clearContentCache();
    return { id, message: "เพิ่มโจทย์แล้ว — ผู้เรียนจะอ่านจากคลังเดียวทันที" };
  }

  const id = validateId(body.id);
  const ref = missionsCol().doc(id);
  const existing = await ref.get();
  if (!existing.exists) throw new AdminApiError(404, "ไม่พบโจทย์ที่ต้องการจัดการ");
  const old = existing.data() || {};

  if (method === "PUT") {
    const mission = normalizeMission(body, old.kind, old);
    await assertChapterExists(mission.chapterId);
    // เก็บ field เฉพาะทางเดิมที่ Form ไม่ได้แสดง เช่น sampleInput / completionScore / metadata
    const next = {
      ...old,
      ...mission,
      order: Number.isFinite(Number(mission.order)) ? Number(mission.order) : Number(old.order || 9999),
      id,
      kind: canonicalMissionKind(old.kind || mission.kind),
      source: old.source || "official",
      createdBy: old.createdBy || null,
      createdAt: old.createdAt || FieldValue.serverTimestamp(),
      updatedBy: admin.uid,
      updatedAt: FieldValue.serverTimestamp(),
    };
    if (next.kind !== "debug") delete next.brokenCode;
    next.completionScore = old.completionScore ?? ((old.testCases?.length || 3) * 100);
    delete next.testCases;
    delete next.testCount;
    delete next.fullTestCount;
    await ref.set(next);
    clearContentCache();
    return { id, message: "บันทึกโจทย์แล้ว" };
  }

  const hard = body.hard === true;
  if (hard) {
    if (String(body.confirm || "") !== id) throw new AdminApiError(400, "กรุณายืนยันด้วยรหัสโจทย์ให้ตรงก่อนลบถาวร");
    await ref.delete();
    clearContentCache();
    return { id, message: "ลบโจทย์ถาวรแล้ว" };
  }

  await ref.set({ active: false, updatedBy: admin.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  clearContentCache();
  return { id, message: "ปิดใช้งานโจทย์แล้ว (ยังเปิดกลับได้จากหน้า Admin)" };
}

const respond = (request, method) => adminResponse(
  () => handle(request, method),
  { label: "Admin mission API" },
);

export const GET = (request) => respond(request, "GET");
export const POST = (request) => respond(request, "POST");
export const PUT = (request) => respond(request, "PUT");
export const DELETE = (request) => respond(request, "DELETE");
