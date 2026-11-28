import { auth } from "@/lib/firebase";
import { authenticatedRequest } from "@/lib/authenticated-api";
import { normalizeOfficial } from "@/lib/official-defaults";
import { readCachedProfile, writeCachedProfile } from "@/lib/client-profile";

export const secureProgressEnabled = process.env.NEXT_PUBLIC_SECURE_PROGRESS !== "false";

// อ่าน progress ของผู้เล่นจาก profile โดยเติมค่าเริ่มต้นให้ครบเสมอ
export function officialOf(profile) {
  return normalizeOfficial(profile?.official);
}

// รวม profile กับ official ล่าสุดจาก Server
export function mergeOfficialProgress(profile = {}, officialInput = profile.official) {
  return { ...profile, official: normalizeOfficial(officialInput) };
}

export function saveOfficialToLocal(official) {
  const profile = readCachedProfile();
  const next = mergeOfficialProgress(profile, official);
  writeCachedProfile(next);
  notifyProfileChange(next);
  return next;
}

function notifyProfileChange(profile) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("pylearning:profile-updated", {
    detail: { uid: auth?.currentUser?.uid, profile },
  }));
}

async function callSecure(name, data = {}) {
  if (!secureProgressEnabled) throw new Error("Secure Progress Mode ยังไม่ได้เปิดใน .env.local");
  return authenticatedRequest("/api/secure", {
    method: "POST",
    body: JSON.stringify({ action: name, data }),
  }, { login: "กรุณาเข้าสู่ระบบก่อน", server: "Back-end" });
}

export async function refreshOfficialProgress() {
  const result = await callSecure("getOfficialProgress");
  const next = saveOfficialToLocal(result.official);
  if (result.username && next.username !== result.username) {
    next.username = result.username;
    writeCachedProfile(next);
    notifyProfileChange(next);
  }
  // ยังไม่มี username (เช่น เอกสารผู้เล่นถูกสร้างใหม่) ให้ไปตั้งชื่อก่อน
  if (result.needsUsername && typeof window !== "undefined" && window.location.pathname !== "/username") {
    const back = `${window.location.pathname}${window.location.search}`;
    window.location.replace(`/username?next=${encodeURIComponent(back)}`);
  }
  return next;
}

export async function clearOfficialMistakeNotebook() {
  const result = await callSecure("clearMistakeNotebook");
  return saveOfficialToLocal(result.official);
}

export const submitSecureQuizAnswer = (data) => callSecure("submitQuizAnswer", data);
export const completeSecureQuizStage = (data) => callSecure("completeQuizStage", data);
export const getSecureChapterQuestions = (data) => callSecure("getPublicChapterQuestions", data);
export const getSecureMissions = (data) => callSecure("getPublicMissions", data);
export const startSecureMissionAttempt = (data) => callSecure("startMissionAttempt", data);
export const submitSecureMissionAttempt = (data) => callSecure("submitMissionAttempt", data);
export const revealSecureMissionSolution = (data) => callSecure("revealMissionSolution", data);
export const submitSecureMultiplayerAnswer = (data) => callSecure("submitMultiplayerAnswer", data);
export const leaveSecureMultiplayerRoom = (data) => callSecure("leaveMultiplayerRoom", data);
export const finishSecureMultiplayerRoom = (data) => callSecure("finishMultiplayerRoom", data);
export const getSecureMultiplayerHistory = () => callSecure("getMultiplayerHistory");

export const getSecureAppSettings = () => callSecure("getAppSettings");
export const getSecureChapters = () => callSecure("getChapters");
export const getSecureLesson = (data) => callSecure("getLesson", data);
export const getSecureLeaderboard = (data) => callSecure("getLeaderboard", data);
export const setSecureUsername = (data) => callSecure("setUsername", data);
export const getSecureGuidedLesson = (data) => callSecure("getGuidedLesson", data);
export const checkSecureGuidedStep = (data) => callSecure("checkGuidedStep", data);

export const getSecureUserTheme = () => callSecure("getUserTheme");
export const setSecureUserTheme = (theme) => callSecure("setUserTheme", { theme });
