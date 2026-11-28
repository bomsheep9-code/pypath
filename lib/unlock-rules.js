// Free learning order, shared by browser and server. Authentication and grading remain enforced.
export const COMPLETED_MISSION_FIELD = { code: "completedCodeMissions", debug: "completedDebugMissions", final: "completedFinalMissions" };
export const COMPLETED_CHAPTER_FIELD = { code: "codeCompletedChapters", debug: "debugCompletedChapters", final: "finalCompletedChapters" };
export const MISSION_LABEL = { code: "Code Challenge", debug: "Debug Mission", final: "Final Chapter Challenge" };
const validChapter = (id) => Number.isInteger(Number(id)) && Number(id) > 0;
export function completedStagesOf(official = {}, chapterId) {
  const key = 'ch' + chapterId;
  const saved = official.passedStages?.[key];
  if (Array.isArray(saved)) return [...new Set(saved.map(Number).filter((s) => [1,2,3].includes(s)))];
  // Old progress was sequential, so its highest completed stage implies earlier passes.
  return [1,2,3].filter((stage) => stage <= Number(official.stageProgress?.[key] || 0));
}
export function completedStageOf(official = {}, chapterId) {
  const stages = completedStagesOf(official, chapterId);
  let contiguous = 0;
  while (stages.includes(contiguous + 1)) contiguous++;
  return contiguous;
}
export function recordStagePass(official, chapterId, stage) {
  const key = 'ch' + chapterId;
  const passedStages = { ...official.passedStages, [key]: [...new Set([...completedStagesOf(official, chapterId), Number(stage)])].sort() };
  return { passedStages, stageProgress: { ...official.stageProgress, [key]: completedStageOf({ ...official, passedStages }, chapterId) } };
}
export function chapterUnlocked(official = {}, chapterId) { return validChapter(chapterId); }
export function stageUnlocked(official = {}, chapterId, stage) { return validChapter(chapterId) && [1,2,3].includes(Number(stage)); }
export function missionStepUnlocked(official = {}, kind, chapterId) { return validChapter(chapterId) && Object.hasOwn(COMPLETED_MISSION_FIELD, kind); }
export function missionUnlocked(official = {}, mission, kind) { return Boolean(mission) && missionStepUnlocked(official, kind, mission.chapterId); }
export function missionLockReason() { return "ไม่พบภารกิจที่เลือก"; }
export function stageLockReason() { return "ไม่พบแบบฝึกหัดที่เลือก"; }
