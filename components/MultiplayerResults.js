"use client";
import Link from "next/link";
import ButtonIcon from "@/components/ButtonIcon";
import { getMultiplayerStageName } from "@/lib/multiplayer-stages";

export default function MultiplayerResults({ roomId, room, players }) {
  const rows = [...players].sort((a, b) => {
    if ((a.status === "forfeit") !== (b.status === "forfeit"))
      return a.status === "forfeit" ? 1 : -1;
    return (b.score || 0) - (a.score || 0);
  });
  return (
    <main className="shell">
      <div className="frame">
        <header className="pageToolbar">
          <div className="pageTitle">
            <ButtonIcon name="trophy" className="brandIcon" /> FRIEND CHALLENGE
            RESULTS
          </div>
          <div className="resultActions">
            <Link className="btn" href="/multiplayer">
              <ButtonIcon name="users" /> NEW ROOM
            </Link>
            <Link
              className="btn historyButton"
              href="/multiplayer/history"
              data-tooltip="ดูประวัติการแข่งขันที่ผ่านมา"
            >
              <ButtonIcon name="clock" /> ดูประวัติการแข่งขัน
            </Link>
          </div>
        </header>
        <section className="content hero multiplayerResults">
          <h1>
            CH {room?.chapterId} · {getMultiplayerStageName(room?.stage)} COMPLETE
          </h1>
          <p>Room {roomId}</p>
          <div className="panel resultBoard">
            {rows.map((p, i) => (
              <div className="leaderRow" key={p.id}>
                <b>#{i + 1}</b>
                <span>
                  {p.username}{" "}
                  {p.status === "forfeit" && (
                    <small className="forfeitTag">แพ้</small>
                  )}
                </span>
                <b>{p.status === "forfeit" ? "แพ้" : `${p.score || 0} ⭐`}</b>
              </div>
            ))}
          </div>
          <p className="subtitle">
            คะแนนนี้ใช้เพื่อ Social Challenge และแยกจาก Progress การเรียนหลัก
          </p>
        </section>
      </div>
    </main>
  );
}
