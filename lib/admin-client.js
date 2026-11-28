"use client";
import { authenticatedRequest } from "@/lib/authenticated-api";

export const adminRequest = (path, options = {}) => authenticatedRequest(path, options);

export async function loadAdminChapters() {
  const result = await adminRequest("/api/admin/content?type=chapters");
  return result.chapters || [];
}
