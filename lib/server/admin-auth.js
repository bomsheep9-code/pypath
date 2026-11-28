import "server-only";

import { getAdminAuth } from "@/lib/server/firebase-admin";

export class AdminApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function requireAdmin(request) {
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new AdminApiError(401, "กรุณาเข้าสู่ระบบก่อน");
  let decoded;
  try {
    decoded = await getAdminAuth().verifyIdToken(token);
  } catch {
    throw new AdminApiError(401, "Session หมดอายุ กรุณาเข้าสู่ระบบใหม่");
  }
  if (decoded.admin !== true) throw new AdminApiError(403, "บัญชีนี้ไม่มีสิทธิ์ Admin");
  return decoded;
}
