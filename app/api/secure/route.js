import { NextResponse } from "next/server";
import { getAdminAuth } from "@/lib/server/firebase-admin";
import { AiGradingError } from "@/lib/server/ai-code-grader";
import { SecureApiError, secureActions } from "@/lib/server/secure-game";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// ให้เวลา AI ตรวจโค้ดก่อนที่เซิร์ฟเวอร์จะตัดการเชื่อมต่อ
export const maxDuration = 180;

function getBearerToken(request) {
  const header = request.headers.get("authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

export async function POST(request) {
  try {
    const token = getBearerToken(request);
    if (!token) throw new SecureApiError(401, "unauthenticated", "กรุณาเข้าสู่ระบบก่อน");
    let decoded;
    try {
      decoded = await getAdminAuth().verifyIdToken(token);
    } catch (error) {
      if (error?.message?.includes("Firebase Admin ยังไม่ได้ตั้งค่า")) throw error;
      throw new SecureApiError(401, "invalid-token", "Session หมดอายุหรือ Token ไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่");
    }
    const body = await request.json().catch(() => {
      throw new SecureApiError(400, "invalid-json", "ข้อมูลที่ส่งมาไม่ใช่ JSON ที่ถูกต้อง");
    });
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      throw new SecureApiError(400, "invalid-argument", "ข้อมูลที่ส่งมาไม่ถูกต้อง");
    }
    const action = typeof body.action === "string" ? body.action : "";
    const handler = Object.hasOwn(secureActions, action) ? secureActions[action] : null;
    if (!handler) throw new SecureApiError(404, "not-found", "ไม่พบคำสั่ง Back-end ที่ร้องขอ");
    const data = await handler(decoded.uid, body?.data || {}, decoded);
    return NextResponse.json({ ok: true, data }, { status: 200 });
  } catch (error) {
    const known = error instanceof SecureApiError || error instanceof AiGradingError;
    const missingAdmin = !known && error?.message?.includes("Firebase Admin ยังไม่ได้ตั้งค่า");
    const status = known ? error.status : missingAdmin ? 503 : 500;
    const code = known ? error.code : missingAdmin ? "server-not-configured" : "internal";
    // ไม่ส่งข้อความ Error ภายในเซิร์ฟเวอร์หรือรายละเอียด Credentials ให้เบราว์เซอร์
    const message = known ? error.message : missingAdmin
      ? "ระบบยังไม่ได้ตั้งค่า กรุณาติดต่อผู้ดูแล"
      : "เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่";
    if (status >= 500) console.error("Secure Route Handler error", error);
    return NextResponse.json({ ok: false, error: { code, message } }, { status });
  }
}
