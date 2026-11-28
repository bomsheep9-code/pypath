import "server-only";
import { NextResponse } from "next/server";
import { AdminApiError } from "@/lib/server/admin-auth";

export async function adminResponse(handler, { label = "Admin API", validationError = null } = {}) {
  try {
    return NextResponse.json({ ok: true, data: await handler() });
  } catch (error) {
    const status = error instanceof AdminApiError ? error.status
      : validationError && error instanceof validationError ? 400 : 500;
    if (status >= 500) console.error(`${label} error`, error);
    const message = status >= 500
      ? "เกิดข้อผิดพลาดภายในระบบ กรุณาลองใหม่"
      : error?.message || "ข้อมูลไม่ถูกต้อง";
    return NextResponse.json({ ok: false, error: { message } }, { status });
  }
}
