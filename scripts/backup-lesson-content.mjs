import { writeFile } from "node:fs/promises";
import { getFirestore } from "firebase-admin/firestore";
import { getAdminApp } from "./firebase-admin-app.mjs";

const db = getFirestore(getAdminApp());
const lessons = [];
for (let chapterId = 1; chapterId <= 6; chapterId += 1) {
  const snapshot = await db.collection("lessonBank").doc(`ch${chapterId}`).get();
  if (!snapshot.exists) throw new Error(`Missing lessonBank/ch${chapterId}; backup aborted without writing.`);
  const data = snapshot.data();
  lessons.push({
    ...data,
    updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || null,
  });
}
const path = new URL("./seed-data/lessons-before-edit.json", import.meta.url);
await writeFile(path, `${JSON.stringify(lessons, null, 2)}\n`, "utf8");
console.log(`Backed up ${lessons.length} lesson documents to ${path.pathname}.`);
