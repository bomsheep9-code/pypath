"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import MissionLab from "@/components/MissionLab";

function DebugContent() {
  const params = useSearchParams();
  const chapterId = Number(params.get("chapter") || 0);

  return (
    <MissionLab
      kind="debug"
      title="Debug Missions"
      icon=""
      description="อ่าน Error และแก้โค้ดที่ผิดให้ผ่านระบบตรวจอัตโนมัติ เพื่อฝึก Debugging จริง"
      initialChapter={chapterId}
    />
  );
}

export default function DebugPage() {
  return (
    <Suspense fallback={<main className="shell"><section className="content"><div className="panel routeLoading" role="status">กำลังโหลด Debugging Lab...</div></section></main>}>
      <DebugContent />
    </Suspense>
  );
}
