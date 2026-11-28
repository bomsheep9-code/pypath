import "server-only";

// ตรวจและจัดรูปข้อมูลเนื้อหา (บท / บทเรียน / คำถาม) ที่แอดมินส่งมา
// ใช้ร่วมกันระหว่าง /api/admin/content และสคริปต์ migrate
import { STAGES } from "@/lib/server/content-store";

export class ContentValidationError extends Error {}

const bad = (message) => { throw new ContentValidationError(message); };
const text = (value, max = 5000) => String(value ?? "").trim().slice(0, max);
const rawText = (value, max = 5000) => String(value ?? "").replace(/\r\n/g, "\n").slice(0, max);
const textList = (value, maxItems, maxLength) => (Array.isArray(value) ? value : [])
  .map((item) => text(item, maxLength))
  .filter(Boolean)
  .slice(0, maxItems);

export const RESPONSE_TYPES = ["choice", "fill_blank", "code_order", "matching", "output"];

export function normalizeChapterInput(input = {}) {
  const title = text(input.title, 120);
  if (!title) bad("กรุณาใส่ชื่อบท");
  return {
    title,
    icon: text(input.icon, 8) || "📘",
    description: text(input.description, 500),
    objectives: textList(input.objectives, 10, 200),
    published: input.published === true,
    ...(Number.isFinite(Number(input.order)) && input.order !== "" && input.order !== null ? { order: Number(input.order) } : {}),
  };
}

export function normalizeLessonInput(input = {}) {
  return {
    title: text(input.title, 200),
    summary: text(input.summary, 3000),
    keyPoints: textList(input.keyPoints, 20, 500),
    examples: (Array.isArray(input.examples) ? input.examples : [])
      .slice(0, 10)
      .map((item) => ({
        title: text(item?.title, 120),
        code: rawText(item?.code, 4000),
        input: rawText(item?.input, 1000),
        output: rawText(item?.output, 2000),
        note: text(item?.note, 500),
      }))
      .filter((item) => item.title || item.code),
    tip: text(input.tip, 1000),
  };
}

// คำถาม 1 ข้อ — เก็บเฉพาะ field ที่ responseType นั้นใช้จริง
export function normalizeQuestionInput(input = {}) {
  const responseType = RESPONSE_TYPES.includes(input.responseType) ? input.responseType : "choice";
  const stage = Number(input.stage);
  if (!STAGES.includes(stage)) bad("Stage ต้องเป็น 1, 2 หรือ 3");
  const question = text(input.question, 2000);
  if (!question) bad("กรุณาใส่โจทย์");
  const base = {
    stage,
    question,
    code: rawText(input.code, 5000),
    difficulty: text(input.difficulty, 50) || (stage === 1 ? "พื้นฐาน" : stage === 2 ? "ประยุกต์" : "ท้าทาย"),
    exp: Math.min(100, Math.max(0, Math.round(Number(input.exp) || 10))),
    skill: text(input.skill, 100) || "Python",
    hint: text(input.hint, 500),
    explanation: text(input.explanation, 2000),
    type: stage === 3 ? "final" : "practice",
    active: input.active !== false,
    ...(Number.isFinite(Number(input.order)) && input.order !== "" && input.order !== null ? { order: Number(input.order) } : {}),
  };
  if (!base.explanation) bad("กรุณาใส่คำอธิบายเฉลย");

  if (responseType === "choice") {
    const choices = textList(input.choices, 6, 300);
    if (choices.length < 2) bad("ต้องมีตัวเลือกอย่างน้อย 2 ข้อ");
    const answer = Number(input.answer);
    if (!Number.isInteger(answer) || answer < 0 || answer >= choices.length) bad("กรุณาเลือกคำตอบที่ถูกต้อง");
    return { ...base, responseType, choices, answer };
  }
  if (responseType === "fill_blank" || responseType === "output") {
    const answerText = responseType === "output" ? rawText(input.answerText, 2000).trim() : text(input.answerText, 300);
    if (!answerText) bad(responseType === "output" ? "กรุณาใส่ Output ที่ถูกต้อง" : "กรุณาใส่คำตอบที่ถูกต้อง");
    const extra = responseType === "output"
      ? (Array.isArray(input.acceptedAnswers) ? input.acceptedAnswers : []).map((item) => rawText(item, 2000).trim()).filter(Boolean).slice(0, 10)
      : textList(input.acceptedAnswers, 10, 300);
    const acceptedAnswers = [...new Set([answerText, ...extra])];
    return { ...base, responseType, answerText, acceptedAnswers, ...(responseType === "output" ? { expectedOutput: answerText } : {}) };
  }
  if (responseType === "code_order") {
    const orderLines = (Array.isArray(input.orderLines) ? input.orderLines : []).map((item) => rawText(item, 300)).filter((item) => item.trim()).slice(0, 15);
    if (orderLines.length < 2) bad("ต้องมีโค้ดอย่างน้อย 2 บรรทัดให้เรียง");
    return { ...base, responseType, orderLines, answerText: orderLines.join(" → ") };
  }
  const matchPairs = (Array.isArray(input.matchPairs) ? input.matchPairs : [])
    .map((pair) => ({ left: text(pair?.left, 200), right: text(pair?.right, 200) }))
    .filter((pair) => pair.left && pair.right)
    .slice(0, 8);
  if (matchPairs.length < 2) bad("ต้องมีคู่จับคู่อย่างน้อย 2 คู่");
  if (new Set(matchPairs.map((pair) => pair.left)).size !== matchPairs.length) bad("คำฝั่งซ้ายต้องไม่ซ้ำกัน");
  return { ...base, responseType, matchPairs };
}

export function countByStage(questions = []) {
  const counts = Object.fromEntries(STAGES.map((stage) => [stage, 0]));
  questions.filter((question) => question.active !== false).forEach((question) => {
    if (counts[question.stage] !== undefined) counts[question.stage] += 1;
  });
  return counts;
}
