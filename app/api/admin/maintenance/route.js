import { adminResponse } from "@/lib/server/admin-response";
import { FieldPath } from "firebase-admin/firestore";
import { requireAdmin } from "@/lib/server/admin-auth";
import { unifiedMissionStatus } from "@/lib/server/unified-missions";
import { getAdminDb } from "@/lib/server/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function status() {
  const db = getAdminDb();
  const [missionStatus, chapters, questionParents, users] = await Promise.all([
    unifiedMissionStatus(),
    db.collection("chapters").count().get(),
    // นับเฉพาะคลังคำถามของแต่ละบท (chN) ไม่นับเอกสาร _chapterCounter
    db.collection("questionBank").where(FieldPath.documentId(), ">=", "ch").where(FieldPath.documentId(), "<", "ci").count().get(),
    db.collection("users").count().get(),
  ]);
  return {
    missions: missionStatus,
    chapterCount: chapters.data().count,
    questionBankCount: questionParents.data().count,
    userCount: users.data().count,
  };
}

const respond = (request) => adminResponse(async () => {
  await requireAdmin(request);
  return status();
}, { label: "Admin maintenance API" });

export const GET = (request) => respond(request);
