import { chapterMeta as DEFAULT_CHAPTERS } from "@/lib/course-content";
import { completedCount, includesChapter, normalizeOfficial } from "@/lib/official-defaults";

export function buildHintLevels(question = {}) {
  const skill = question.skill || "Python";
  const first = question.hint || `ทบทวนหลักของ ${skill} ก่อนเลือกคำตอบ`;
  const codeHint = question.code
    ? "ไล่ค่าตัวแปรทีละบรรทัด แล้วจดค่าหลังแต่ละคำสั่งก่อนดูตัวเลือก"
    : "ตัดตัวเลือกที่ขัดกับกฎของ Python ออกก่อน แล้วค่อยเปรียบเทียบตัวเลือกที่เหลือ";
  const third = question.code
    ? `โฟกัสเฉพาะส่วนที่เกี่ยวกับ “${skill}” และตรวจลำดับการทำงานจากบนลงล่าง`
    : `มองหาคีย์เวิร์ดของ “${skill}” ในโจทย์ แล้วเทียบกับรูปแบบ syntax/logic ที่ถูกต้อง`;
  return [first, codeHint, third];
}

// รับค่า official (camelCase) ของผู้เล่น
// chapters = รายชื่อบทจาก useChapters() (ถ้าไม่ส่งมาใช้ค่าเริ่มต้น)
export function getAchievements(officialInput = {}, chapters = DEFAULT_CHAPTERS) {
  const official = normalizeOfficial(officialInput);
  const lastChapter = chapters[chapters.length - 1];
  const complete = chapters.length > 0 && chapters.every((chapter) => includesChapter(official.finalCompletedChapters, chapter.id));
  return [
    { icon: "🐾", name: "First Step", detail: "เริ่มเส้นทางเรียน Python", unlocked: true },
    { icon: "🔥", name: "Combo Learner", detail: "ตอบถูกต่อเนื่อง 5 ข้อ", unlocked: official.maxStreak >= 5 },
    { icon: "📅", name: "3-Day Learner", detail: "เรียนต่อเนื่องอย่างน้อย 3 วัน", unlocked: official.bestLearningStreak >= 3 },
    { icon: "📘", name: "Quiz Finisher", detail: "ผ่าน Quiz ครบ 3 ด่านในหนึ่ง Chapter", unlocked: chapters.some((chapter) => Number(official.stageProgress[`ch${chapter.id}`] || 0) >= 3) },
    { icon: "💻", name: "Code Runner", detail: "ผ่าน Code Challenge อย่างน้อย 1 ภารกิจ", unlocked: completedCount(official, "code") >= 1 },
    { icon: "🐛", name: "Bug Hunter", detail: "แก้ Debug Mission อย่างน้อย 1 ภารกิจ", unlocked: completedCount(official, "debug") >= 1 },
    { icon: "👑", name: "Final Coder", detail: "ผ่าน Final Chapter Challenge อย่างน้อย 1 บท", unlocked: completedCount(official, "final") >= 1 },
    { icon: "🧠", name: "Python Path Complete", detail: `ผ่าน Final Chapter Challenge ถึง Chapter ${lastChapter?.id ?? ""}`, unlocked: complete },
  ];
}
