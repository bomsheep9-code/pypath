// Client receives only public prompts from the authenticated Back-end.
import { chapterMeta } from "@/lib/course-content";
import { getSecureChapterQuestions, getSecureLesson } from "@/lib/secure-progress";

export { chapterMeta };

// ด่าน (stage) ของคำถามมาจาก field stage ของแต่ละข้อ — แต่ละด่านมีกี่ข้อก็ได้
// Server เรียงคำถามตาม stage → order → id มาให้แล้ว
export function getChapterStageQuestions(_chapterId = 1, stage = 1, sourceQuestions = []) {
  const selectedStage = Math.min(3, Math.max(1, Number(stage) || 1));
  return sourceQuestions
    .filter((question) => Number(question.stage) === selectedStage)
    .map((question) => ({ ...question, stage: selectedStage }));
}

export async function loadChapterQuestions(chapterId = 1) {
  const result = await getSecureChapterQuestions({ chapterId: Number(chapterId) });
  if (!Array.isArray(result?.questions) || result.questions.length === 0) throw new Error("บทนี้ยังไม่มีคำถาม");
  return result.questions;
}

export function getChapterTitle(chapterId = 1, chapters = chapterMeta) {
  return chapters.find((item) => item.id === Number(chapterId))?.title || `Chapter ${chapterId}`;
}

// โหลดเนื้อหาบทเรียนจาก Firestore (lessonBank) ผ่าน Back-end
export async function loadChapterLesson(chapterId = 1) {
  const result = await getSecureLesson({ chapterId: Number(chapterId) });
  if (!result?.lesson) throw new Error("Back-end ไม่ได้ส่งเนื้อหาบทเรียนกลับมา");
  return result.lesson;
}

export function getQuestionFormatLabel(question = {}) {
  const labels = { choice: "เลือกคำตอบ", fill_blank: "เติมคำ", code_order: "เรียง Code", matching: "โยงเส้นจับคู่", output: "ทาย Output" };
  return labels[question.responseType || "choice"] || labels.choice;
}
