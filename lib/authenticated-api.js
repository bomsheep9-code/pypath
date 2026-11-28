"use client";

import { waitForAuthUser } from "@/lib/firebase";

export async function authenticatedRequest(path, options = {}, messages = {}) {
  const user = await waitForAuthUser();
  if (!user) throw new Error(messages.login || "กรุณาเข้าสู่ระบบใหม่");
  const token = await user.getIdToken();
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
    cache: "no-store",
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.ok) {
    throw new Error(payload?.error?.message || `${messages.server || "Server"} ตอบกลับ ${response.status}`);
  }
  return payload.data;
}
