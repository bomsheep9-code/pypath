import { adminResponse } from "@/lib/server/admin-response";
import { AdminApiError, requireAdmin } from "@/lib/server/admin-auth";
import { createOfficialDefaults, normalizeOfficial } from "@/lib/official-defaults";
import { getAdminAuth, getAdminDb } from "@/lib/server/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function text(value, max = 120) { return String(value ?? "").trim().slice(0, max); }

async function deleteRefs(refs) {
  const db = getAdminDb();
  for (let i = 0; i < refs.length; i += 400) {
    const batch = db.batch();
    refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

// Firebase Auth and Firestore do not guarantee the same ordering. Paginate Auth,
// then load profiles by UID so accounts beyond the first 500 are not omitted.
async function listUsers() {
  const auth = getAdminAuth();
  const db = getAdminDb();
  const users = [];
  let token;
  do {
    const page = await auth.listUsers(1000, token);
    users.push(...page.users);
    token = page.pageToken;
  } while (token);
  const profileMap = new Map();
  for (let index = 0; index < users.length; index += 200) {
    const refs = users.slice(index, index + 200).map((user) => db.collection("users").doc(user.uid));
    if (!refs.length) continue;
    const snapshots = await db.getAll(...refs);
    snapshots.forEach((snapshot) => { if (snapshot.exists) profileMap.set(snapshot.id, snapshot.data() || {}); });
  }
  return users.map((user) => {
    const profile = profileMap.get(user.uid) || {};
    const official = normalizeOfficial(profile.official);
    return {
      uid: user.uid,
      email: user.email || "",
      username: profile.username || user.displayName || user.email?.split("@")[0] || "",
      level: official.level,
      exp: official.exp,
      totalExp: official.totalExp,
      highestStage: official.highestStage,
      dailyAnswered: official.dailyAnswered,
      dailyCorrect: official.dailyCorrect,
      disabled: user.disabled === true,
      admin: user.customClaims?.admin === true,
      createdAt: user.metadata?.creationTime || null,
    };
  }).sort((a, b) => a.email.localeCompare(b.email));
}

// Deleting a Firestore document does NOT delete its subcollections.
// Reset only score/progress receipts, preserving profile, settings and theme.
async function clearProgressReceipts(uid) {
  const userRef = getAdminDb().collection("users").doc(uid);
  for (const name of ["quizRewards", "quizStageRuns", "missionScoreAwards"]) {
    await getAdminDb().recursiveDelete(userRef.collection(name));
  }
  // An old in-flight Mission attempt must not award EXP after a reset.
  const attempts = await getAdminDb().collection("missionAttempts").where("uid", "==", uid).get();
  await deleteRefs(attempts.docs.map((doc) => doc.ref));
}

async function handle(request, method) {
  const admin = await requireAdmin(request);
  const db = getAdminDb();
  if (method === "GET") return { users: await listUsers() };
  const body = await request.json().catch(() => ({}));
  const uid = text(body.uid, 128);
  if (!uid) throw new AdminApiError(400, "UID ไม่ถูกต้อง");
  if (uid === admin.uid && method === "DELETE") throw new AdminApiError(409, "ลบบัญชี Admin ที่กำลังใช้งานไม่ได้");

  if (method === "PUT") {
    const username = text(body.username, 30);
    if (username.length < 2) throw new AdminApiError(400, "Username ต้องมีอย่างน้อย 2 ตัวอักษร");
    await db.collection("users").doc(uid).set({ username, updatedByAdmin: admin.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return { uid, message: "บันทึก Username แล้ว" };
  }

  if (method === "POST" && body.action === "resetProgress") {
    await clearProgressReceipts(uid);
    await db.collection("users").doc(uid).set({ official: createOfficialDefaults(), progressResetBy: admin.uid, progressResetAt: FieldValue.serverTimestamp() }, { merge: true });
    return { uid, message: "รีเซ็ต Progress แล้ว" };
  }

  if (method === "POST" && body.action === "setDisabled") {
    await getAdminAuth().updateUser(uid, { disabled: body.disabled === true });
    return { uid, message: body.disabled === true ? "ระงับบัญชีแล้ว" : "เปิดบัญชีกลับแล้ว" };
  }

  if (method === "POST" && body.action === "setAdmin") {
    if (uid === admin.uid && body.enabled !== true) throw new AdminApiError(409, "เอาสิทธิ์ Admin ของบัญชีที่กำลังใช้งานออกไม่ได้");
    const user = await getAdminAuth().getUser(uid);
    await getAdminAuth().setCustomUserClaims(uid, { ...(user.customClaims || {}), admin: body.enabled === true });
    return { uid, message: body.enabled === true ? "ให้สิทธิ์ Admin แล้ว (ผู้ใช้ควรออก-เข้าใหม่)" : "ยกเลิกสิทธิ์ Admin แล้ว" };
  }

  if (method === "POST" && body.action === "resetAiUsage") {
    await db.collection("users").doc(uid).set({ aiUsage: FieldValue.delete() }, { merge: true });
    return { uid, message: "รีเซ็ตโควตา AI ของผู้ใช้นี้แล้ว" };
  }

  if (method === "POST" && body.action === "clearMatchHistory") {
    const history = await db.collection("multiplayerHistory").where("uid", "==", uid).get();
    await deleteRefs(history.docs.map((doc) => doc.ref));
    return { uid, message: `ล้างประวัติ Multiplayer แล้ว ${history.size} รายการ` };
  }

  if (method === "DELETE") {
    if (text(body.confirm, 128) !== uid) throw new AdminApiError(400, "กรุณายืนยัน UID ให้ตรงก่อนลบบัญชี");
    const history = await db.collection("multiplayerHistory").where("uid", "==", uid).get();
    const attempts = await db.collection("missionAttempts").where("uid", "==", uid).get();
    await deleteRefs([...history.docs.map((doc) => doc.ref), ...attempts.docs.map((doc) => doc.ref)]);
    await db.recursiveDelete(db.collection("users").doc(uid));
    await getAdminAuth().deleteUser(uid);
    return { uid, message: "ลบบัญชีผู้ใช้และ Subcollections แล้ว" };
  }

  throw new AdminApiError(400, "คำสั่งไม่ถูกต้อง");
}

const respond = (request, method) => adminResponse(
  () => handle(request, method),
  { label: "Admin users API" },
);

export const GET = (request) => respond(request, "GET");
export const PUT = (request) => respond(request, "PUT");
export const POST = (request) => respond(request, "POST");
export const DELETE = (request) => respond(request, "DELETE");
