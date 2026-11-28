import "server-only";

import { FieldValue } from "firebase-admin/firestore";
import { chapterMeta as DEFAULT_CHAPTERS } from "@/lib/course-content";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { chapterCounterRef, chapterKey, parseChapterKey } from "@/lib/server/content-store";

export async function ensureChapterDocuments(actorUid = "system") {
  const db = getAdminDb();
  const existing = await db.collection("chapters").get();
  const valid = existing.docs.filter((document) => parseChapterKey(document.id));
  if (valid.length) return { created: 0, total: valid.length };

  const batch = db.batch();
  DEFAULT_CHAPTERS.forEach((chapter, index) => {
    const id = Number(chapter.id || index + 1);
    batch.set(db.collection("chapters").doc(chapterKey(id)), {
      order: Number(chapter.order || id),
      icon: chapter.icon || "📘",
      title: chapter.title || `Chapter ${id}`,
      description: chapter.description || "",
      objectives: Array.isArray(chapter.objectives) ? chapter.objectives : [],
      published: true,
      questionCounts: { 1: 0, 2: 0, 3: 0 },
      createdBy: actorUid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
  });
  const maxId = Math.max(1, ...DEFAULT_CHAPTERS.map((chapter) => Number(chapter.id || 0)));
  batch.set(chapterCounterRef(), { lastChapterId: maxId }, { merge: true });
  await batch.commit();
  return { created: DEFAULT_CHAPTERS.length, total: DEFAULT_CHAPTERS.length };
}
