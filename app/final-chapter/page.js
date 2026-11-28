"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import MissionLab from "@/components/MissionLab";

function FinalChapterContent() {
  const searchParams = useSearchParams();
  const chapter = Number(searchParams.get("chapter") || 0);

  return (
    <MissionLab
      kind="final"
      title="Final Chapter Challenge"
      icon=""
      description="โจทย์เขียนโค้ดสรุปท้าย Chapter ที่รวมหลายทักษะ"
      initialChapter={chapter}
    />
  );
}

export default function FinalChapterPage() {
  return (
    <Suspense
      fallback={
        <main className="shell">
          <p>กำลังโหลด...</p>
        </main>
      }
    >
      <FinalChapterContent />
    </Suspense>
  );
}