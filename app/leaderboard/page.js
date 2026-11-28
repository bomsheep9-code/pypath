"use client";

// หน้า leaderboard โหลดและแสดงอันดับคะแนนจาก Firestore
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { firebaseReady, waitForAuthUser } from "@/lib/firebase";
import { getSecureLeaderboard } from "@/lib/secure-progress";
import { useChapters } from "@/lib/chapters";
import { getAchievements } from "@/lib/progress";
import { normalizeOfficial } from "@/lib/official-defaults";
import ButtonIcon from "@/components/ButtonIcon";
import AchievementIcon from "@/components/AchievementIcon";

function LeaderboardContent() {
  const searchParams = useSearchParams();
  const chapters = useChapters();
  const levelMode = searchParams.get("view") === "level";
  const chapterId = Number(searchParams.get("chapter") || "1");
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState("กำลังโหลดคะแนน...");
  const [expandedBadges, setExpandedBadges] = useState({});

  useEffect(() => {
    if (!firebaseReady) {
      setMessage("ระบบ Firebase ยังไม่พร้อม จึงไม่สามารถโหลด leaderboard ได้");
      return;
    }

    const loadLeaderboard = async () => {
      try {
        const user = await waitForAuthUser();
        if (!user) {
          window.location.href = "/login";
          return;
        }

        // Server ส่งมาเฉพาะ username และ progress (ไม่มี email)
        const result = await getSecureLeaderboard(levelMode ? { mode: "level" } : { chapterId });
        const nextRows = (result?.rows || []).map((row) => ({ ...row, official: normalizeOfficial(row.official) }));

        setRows(nextRows);
        setMessage(nextRows.length ? "" : levelMode ? "ยังไม่มีผู้เรียนที่มี EXP" : "ยังไม่มีคะแนนใน chapter นี้");
      } catch (error) {
        setRows([]);
        setMessage(`โหลด leaderboard ไม่สำเร็จ: ${error.message}`);
      }
    };

    loadLeaderboard();
  }, [chapterId, levelMode]);

  const toggleBadges = (rowId) => {
    setExpandedBadges((current) => ({ ...current, [rowId]: !current[rowId] }));
  };

  return (
    <main className="shell">
      <div className="frame">
        <header className="pageToolbar">
          <div className="pageTitle"><ButtonIcon name="trophy" className="brandIcon" /> อันดับผู้เรียน</div>
          <Link className="btn" href="/">
            <ButtonIcon name="back" /> กลับ
          </Link>
        </header>

        <section className="content">
          <div className="panel">
            <div className="row" style={{ flexWrap: "wrap", marginBottom: 16 }}>
              <Link className={`btn ${levelMode ? "gold" : ""}`} href="/leaderboard?view=level">
                <ButtonIcon name="level" /> TOP LEVEL
              </Link>
              {chapters.map((chapter) => (
                <Link
                  key={chapter.id}
                  className={`btn ${!levelMode && chapter.id === chapterId ? "primary" : ""}`}
                  href={`/leaderboard?chapter=${chapter.id}`}
                >
                  <ButtonIcon name="trophy" /> CH {chapter.id}
                </Link>
              ))}
            </div>

            <div className="leaderboardTitleRow">
              <div>
                <span className="eyebrow">{levelMode ? "OVERALL RANKING" : "CHAPTER RANKING"}</span>
                <h2>{levelMode ? "Top Level Players" : `Chapter ${chapterId} Scores`}</h2>
              </div>
              <span className="leaderboardHint">{levelMode ? "เรียงตาม Level สูงสุด (เท่ากันดูที่ Total EXP)" : "Level + เหรียญตราที่ปลดล็อกแล้ว"}</span>
            </div>
            {message && <p>{message}</p>}
            <div className="leaderTableHead">
              <span>อันดับ</span>
              <span>ผู้เรียน</span>
              <span>Level</span>
              <span>Badges</span>
              <span>{levelMode ? "Total EXP" : "คะแนน"}</span>
            </div>
            {rows.map((row, index) => {
              const level = row.official.level;
              const badges = getAchievements(row.official, chapters).filter((badge) => badge.unlocked);
              return (
                <div className={`leaderProfileRow ${index < 3 ? `topRank topRank${index + 1}` : ""}`} key={row.id}>
                  <div className="rankCell"><b>#{index + 1}</b><span>{index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : "🐾"}</span></div>
                  <div className="leaderIdentity">
                    <span className="leaderAvatar">🏆</span>
                    <div><b>{row.username || "Player"}</b><small>{row.official.totalExp} Total EXP</small></div>
                  </div>
                  <div className="levelBadge"><span>LV</span><b>{level}</b></div>
                  <div className="leaderBadgesWrap">
                    <div className="leaderBadges">
                      {(expandedBadges[row.id] ? badges : badges.slice(0, 3)).map((badge) => (
                        <span className="leaderAchievement" key={badge.name} title={`${badge.name}: ${badge.detail}`}>
                          <AchievementIcon name={badge.name} compact /><small>{badge.name}</small>
                        </span>
                      ))}
                      {!badges.length && <span className="leaderBadgeEmpty">ยังไม่มี badge</span>}
                    </div>
                    {badges.length > 3 && (
                      <button
                        type="button"
                        className="leaderBadgesToggle"
                        onClick={() => toggleBadges(row.id)}
                        aria-expanded={expandedBadges[row.id] ? "true" : "false"}
                      >
                        {expandedBadges[row.id] ? "พับ badge" : `ดูทั้งหมด +${badges.length - 3}`}
                      </button>
                    )}
                  </div>
                  <div className="leaderScore"><b>{row.score}</b><span>{levelMode ? "EXP" : "⭐"}</span></div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}

export default function Leaderboard(){return <Suspense fallback={<main className="shell"><p>กำลังโหลด...</p></main>}><LeaderboardContent /></Suspense>;}
