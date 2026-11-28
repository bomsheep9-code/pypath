import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/server/firebase-admin";

export const DEFAULT_APP_SETTINGS = Object.freeze({
  dailyAnswerGoal: 10,
  dailyCorrectGoal: 7,
  multiplayerQuestionSeconds: 30,
  aiDailyLimit: 50,
});

const ref = () => getAdminDb().collection("appSettings").doc("gameplay");

function clamp(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, Math.round(number))) : fallback;
}

export function normalizeAppSettings(input = {}) {
  const dailyAnswerGoal = clamp(input.dailyAnswerGoal, 1, 100, DEFAULT_APP_SETTINGS.dailyAnswerGoal);
  const dailyCorrectGoal = Math.min(dailyAnswerGoal, clamp(input.dailyCorrectGoal, 1, 100, DEFAULT_APP_SETTINGS.dailyCorrectGoal));
  const multiplayerQuestionSeconds = clamp(input.multiplayerQuestionSeconds, 10, 180, DEFAULT_APP_SETTINGS.multiplayerQuestionSeconds);
  const aiDailyLimit = clamp(input.aiDailyLimit, 1, 500, DEFAULT_APP_SETTINGS.aiDailyLimit);
  return { dailyAnswerGoal, dailyCorrectGoal, multiplayerQuestionSeconds, aiDailyLimit };
}

export async function loadAppSettings() {
  const snapshot = await ref().get();
  return normalizeAppSettings(snapshot.exists ? snapshot.data() : DEFAULT_APP_SETTINGS);
}

export async function saveAppSettings(input, actorUid) {
  const settings = normalizeAppSettings(input);
  await ref().set({ ...settings, updatedBy: actorUid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return settings;
}
