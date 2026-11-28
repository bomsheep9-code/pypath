import "server-only";

import { getAdminDb } from "@/lib/server/firebase-admin";

const VALID_KINDS = new Set(["code", "debug", "final"]);

export const missionsCol = () => getAdminDb().collection("missions");

export function canonicalMissionKind(value) {
  return String(value || "").trim();
}

export async function listUnifiedMissions(kind, { includeInactive = true } = {}) {
  const canonical = canonicalMissionKind(kind);
  if (!VALID_KINDS.has(canonical)) throw new Error("ประเภท Mission ไม่ถูกต้อง");
  const snapshot = await missionsCol().where("kind", "==", canonical).get();
  return snapshot.docs
    .map((document) => ({ ...document.data(), id: document.id, kind: canonical }))
    .filter((mission) => includeInactive || mission.active !== false)
    .sort((a, b) => Number(a.chapterId) - Number(b.chapterId)
      || Number(a.order ?? 999999) - Number(b.order ?? 999999)
      || String(a.title || "").localeCompare(String(b.title || "")));
}

export async function unifiedMissionStatus() {
  const count = (await missionsCol().count().get()).data().count;
  return { migrated: true, unifiedCount: count };
}
