"use client";
// รายชื่อบทเรียนดึงจาก Server (collection chapters) แทนค่าที่ฝังในโค้ด
// ระหว่างโหลด / โหลดไม่สำเร็จ ใช้ค่าเริ่มต้นจาก lib/course-content.js เพื่อให้หน้าแสดงผลได้ทันที
import { useEffect, useState } from "react";
import { chapterMeta as DEFAULT_CHAPTERS } from "@/lib/course-content";
import { getSecureChapters } from "@/lib/secure-progress";

export const DEFAULT_STAGE_COUNTS = { 1: 12, 2: 12, 3: 11 };
const fallback = DEFAULT_CHAPTERS.map((chapter) => ({ ...chapter, order: chapter.id, questionCounts: DEFAULT_STAGE_COUNTS }));

let cached = null;
let pending = null;

export function loadChapterList({ force = false } = {}) {
  if (cached && !force) return Promise.resolve(cached);
  if (pending && !force) return pending;
  pending = getSecureChapters()
    .then((result) => {
      const list = Array.isArray(result?.chapters) && result.chapters.length ? result.chapters : fallback;
      cached = list;
      return list;
    })
    .catch(() => fallback)
    .finally(() => { pending = null; });
  return pending;
}

export function useChapters() {
  // Hydration must start with the same list used by the server. A warm
  // browser cache can contain newer chapters; apply it only after mounting.
  const [chapters, setChapters] = useState(fallback);
  useEffect(() => {
    let active = true;
    loadChapterList().then((list) => { if (active) setChapters(list); });
    return () => { active = false; };
  }, []);
  return chapters;
}

// บทถัดไปตามลำดับที่แสดง (ไม่ถือว่าเลขบทต่อกันเสมอ)
export function nextChapterOf(chapters, chapterId) {
  const index = chapters.findIndex((item) => item.id === Number(chapterId));
  return index >= 0 ? chapters[index + 1] || null : null;
}

export const lastChapterOf = (chapters) => chapters[chapters.length - 1] || null;
