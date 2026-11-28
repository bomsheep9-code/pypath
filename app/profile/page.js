"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useChapters } from "@/lib/chapters";
import { getAchievements } from "@/lib/progress";
import { officialOf, refreshOfficialProgress } from "@/lib/secure-progress";
import { completedCount, includesChapter } from "@/lib/official-defaults";
import { completedStagesOf } from "@/lib/unlock-rules";
import { ensureAuthenticated } from "@/lib/firebase";
import ButtonIcon from "@/components/ButtonIcon";
import ExpProgress from "@/components/ExpProgress";
import AchievementIcon from "@/components/AchievementIcon";

export default function Profile() {
  const [profile, setProfile] = useState({ username: "" });
  const [message, setMessage] = useState("กำลังโหลดโปรไฟล์...");
  const chapters = useChapters();

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const user = await ensureAuthenticated();
        if (!active) return;
        if (!user) {
          window.location.href = "/login";
          return;
        }

        const next = await refreshOfficialProgress();
        if (!active) return;
        setProfile(next);
        setMessage("");
      } catch (error) {
        if (active) setMessage(`โหลดโปรไฟล์ไม่สำเร็จ: ${error.message}`);
      }
    }

    loadProfile();
    return () => { active = false; };
  }, []);

  const official = officialOf(profile);
  const achievements = getAchievements(official, chapters);

  return (
    <main className="shell">
      <div className="frame">
        <header className="pageToolbar">
          <div className="pageTitle">
            <ButtonIcon name="badge" className="brandIcon" /> โปรไฟล์และรางวัล
          </div>
          <div className="row">
            <Link className="btn" href="/"><ButtonIcon name="back" /> กลับ</Link>
            <Link className="btn danger" href="/logout"><ButtonIcon name="logout" /> ออกจากระบบ</Link>
          </div>
        </header>

        <section className="content">
          {message && <div className="panel learningNotice uxProfileStatus" role={message.includes("ไม่สำเร็จ") ? "alert" : "status"}>
            <strong>{message.includes("ไม่สำเร็จ") ? "โหลดข้อมูลไม่ได้" : "กำลังเตรียมโปรไฟล์"}</strong>
            <p>{message}</p>
            {message.includes("ไม่สำเร็จ") && <button type="button" className="btn primary" onClick={() => window.location.reload()}>ลองโหลดใหม่</button>}
          </div>}

          {!message && <>
          <div className="profileTop">
            <div className="panel profileIdentity">
              <h1>{profile.username || "Player"}</h1>
              <ExpProgress totalExp={official.totalExp} />
            </div>
            <div className="panel activitySummary">
              <span className="eyebrow">สรุปการเรียน</span>
              <h2>บทที่ {official.resumeChapter || official.highestStage}</h2>
              <p>เรียนต่อเนื่อง: <b>{official.learningStreak} วัน</b> · Best {official.bestLearningStreak}</p>
              <p>คะแนนกิจกรรม: <b>{official.challengeScore}</b></p>
              <p>
                Code: {completedCount(official, "code")} · Debug: {completedCount(official, "debug")}
                {" · "}Final Chapter: {completedCount(official, "final")}
              </p>
              <p>ตอบถูกติดต่อกันสูงสุด: {official.maxStreak} · ข้อที่ต้องทบทวน: {official.mistakeBook.length}</p>
            </div>
          </div>

          <div className="uxProfileActions" aria-label="ทางลัดสำหรับผู้เรียน">
            <Link className="btn primary" href="/chapter">เรียนต่อจากจุดล่าสุด →</Link>
            <Link className="btn" href="/review">ทบทวนคำตอบที่ผิด</Link>
          </div>
          <h2>ความคืบหน้าแต่ละบท</h2>
          <div className="chapterProgressGrid">
            {chapters.map((chapter) => {
              const passed = completedStagesOf(official, chapter.id).length;
              const codeDone = includesChapter(official.codeCompletedChapters, chapter.id);
              const debugDone = includesChapter(official.debugCompletedChapters, chapter.id);
              const finalDone = includesChapter(official.finalCompletedChapters, chapter.id);
              const percent = finalDone ? 100 : passed / 3 * 75;

              return (
                <div className="panel chapterProgress" key={chapter.id}>
                  <b>CH {chapter.id} · {chapter.title}</b>
                  <span>{finalDone ? "เรียนจบบทแล้ว" : `ผ่าน Quiz ${passed}/3 ด่าน`}</span>
                  <div className="progress"><div style={{ width: `${percent}%` }} /></div>
                  <small>
                    Code {codeDone ? "✓" : "-"} · Debug {debugDone ? "✓" : "-"}
                    {" · "}Final Chapter {finalDone ? "✓" : "-"}
                  </small>
                </div>
              );
            })}
          </div>

          <h2>รางวัลที่ได้รับ</h2>
          <div className="badgeGrid">
            {achievements.map((badge) => (
              <div className={`panel badgeCard ${!badge.unlocked ? "badgeLocked" : ""}`} key={badge.name}>
                <div className="badgeIcon"><AchievementIcon name={badge.name} /></div>
                <b>{badge.name}</b>
                <span>{badge.detail}</span>
              </div>
            ))}
          </div>
          </>}
        </section>
      </div>
    </main>
  );
}
