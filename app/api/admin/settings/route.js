import { adminResponse } from "@/lib/server/admin-response";
import { requireAdmin } from "@/lib/server/admin-auth";
import { loadAppSettings, saveAppSettings } from "@/lib/server/app-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const respond = (request, method) => adminResponse(async () => {
  const admin = await requireAdmin(request);
  if (method === "GET") return { settings: await loadAppSettings() };
  const body = await request.json().catch(() => ({}));
  const settings = await saveAppSettings(body, admin.uid);
  return { settings, message: "บันทึกค่าระบบแล้ว" };
}, { label: "Admin settings API" });

export const GET = (request) => respond(request, "GET");
export const PUT = (request) => respond(request, "PUT");
