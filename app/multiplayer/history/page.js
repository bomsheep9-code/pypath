"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ensureAuthenticated } from "@/lib/firebase";
import { getSecureMultiplayerHistory } from "@/lib/secure-progress";
import ButtonIcon from "@/components/ButtonIcon";

const stageNames = { 1: "พื้นฐาน (Foundation)", 2: "ประยุกต์ (Application)", 3: "สรุปบท (Final)" };

function formatDate(value) {
  if (!value) return "-";
  const date = value?.seconds
    ? new Date(value.seconds * 1000)
    : new Date(value);
  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" });
}

export default function MultiplayerHistory() {
  const router = useRouter();
  const [history, setHistory] = useState([]);
  const [message, setMessage] = useState("กำลังโหลดประวัติ...");
  useEffect(() => {
    let active = true;
    ensureAuthenticated().then(async (user) => {
      if (!active) return;
      if (!user) {
        router.replace("/login");
        return;
      }
      try {
        const result = await getSecureMultiplayerHistory();
        if (active) {
          setHistory(result.history || []);
          setMessage("");
        }
      } catch (error) {
        if (active) setMessage(`โหลดประวัติไม่สำเร็จ: ${error.message}`);
      }
    });
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="shell">
      <div className="frame">
        <header className="pageToolbar">
          <div className="pageTitle">
            <ButtonIcon name="clock" className="brandIcon" /> ประวัติการแข่งขัน
          </div>
          <Link className="btn" href="/multiplayer">
            <ButtonIcon name="back" /> กลับ Multiplayer
          </Link>
        </header>
        <section className="content">
          <div className="panel historyHeader">
            <h1>ประวัติการแข่งขัน</h1>
            <p>บันทึกผลการแข่งขัน Multiplayer ล่าสุดของคุณ</p>
          </div>
          {message && (
            <p className={message.includes("ไม่สำเร็จ") ? "feedback bad" : ""}>
              {message}
            </p>
          )}
          {!message && history.length === 0 && (
            <div className="panel emptyState">
              <h2>ยังไม่มีประวัติการแข่งขัน</h2>
              <p>เมื่อจบการแข่งขัน ระบบจะบันทึกผลไว้ที่นี่</p>
              <Link className="btn primary" href="/multiplayer">
                <ButtonIcon name="play" /> เริ่มการแข่งขัน
              </Link>
            </div>
          )}
          {!message && history.length > 0 && (
            <div className="historyList">
              {history.map((item) => (
                <article
                  className={`panel historyCard ${item.result === "forfeit" ? "historyForfeit" : ""}`}
                  key={item.id}
                >
                  <div>
                    <span className="eyebrow">
                      CH {item.chapterId} ·{" "}
                      {stageNames[item.stage] || `Stage ${item.stage}`}
                    </span>
                    <h2>
                      {item.result === "forfeit"
                        ? "แพ้ — ออกจากเกม"
                        : "จบการแข่งขัน"}
                    </h2>
                  </div>
                  <div className="historyStats">
                    <span>
                      คะแนน <b>{item.score || 0}</b>
                    </span>
                    <span>
                      อันดับ{" "}
                      <b>{item.placement ? `#${item.placement}` : "-"}</b>
                    </span>
                    <span>
                      ผู้เล่น <b>{item.totalPlayers || 0}</b>
                    </span>
                  </div>
                  <small>{formatDate(item.endedAt)}</small>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
