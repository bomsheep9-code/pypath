"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import MissionLab from "@/components/MissionLab";

function PublicCodeChallengeContent() {
  const params = useSearchParams();
  return <MissionLab
    kind="code"
    title="ฝึกเขียนโค้ด Python"
    icon="💻"
    description="แบบฝึกเขียน Python สำหรับลองทำโจทย์ด้วยตัวเอง มีคำใบ้ให้เปิดดูเมื่อจำเป็น"
    initialChapter={Number(params.get("chapter") || 0)}
  />;
}

export default function PublicCodeChallengePage() {
  return <Suspense fallback={<main className="shell"><section className="content"><div className="panel routeLoading" role="status">กำลังโหลด Code Challenge...</div></section></main>}>
    <PublicCodeChallengeContent />
  </Suspense>;
}
