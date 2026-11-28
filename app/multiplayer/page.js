"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  addDoc,
  collection,
  doc,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { useChapters, DEFAULT_STAGE_COUNTS } from "@/lib/chapters";
import {
  db,
  firebaseReady,
  waitForAuthUser,
  ensureAuthenticated,
} from "@/lib/firebase";
import ButtonIcon from "@/components/ButtonIcon";
import { readCachedProfile } from "@/lib/client-profile";

const stages = [
  { id: 1, name: "พื้นฐาน (Foundation)" },
  { id: 2, name: "ประยุกต์ (Application)" },
  { id: 3, name: "สรุปบท (Final)" },
];

export default function MultiplayerLobby() {
  const router = useRouter();
  const chapters = useChapters();
  const [chapterId, setChapterId] = useState(1);
  const counts =
    chapters.find((ch) => ch.id === Number(chapterId))?.questionCounts ||
    DEFAULT_STAGE_COUNTS;
  const [stage, setStage] = useState(1);
  const [roomCode, setRoomCode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    ensureAuthenticated().then((user) => {
      if (active && !user) router.replace("/login");
    });
    return () => {
      active = false;
    };
  }, [router]);

  async function createRoom() {
    setMessage("");
    setBusy(true);
    try {
      if (!firebaseReady) throw new Error("Firebase ยังไม่พร้อมใช้งาน");
      const user = await waitForAuthUser();
      if (!user) throw new Error("กรุณาเข้าสู่ระบบก่อน");
      const profile = readCachedProfile();
      const room = await addDoc(collection(db, "multiplayerRooms"), {
        chapterId: Number(chapterId),
        stage: Number(stage),
        hostUid: user.uid,
        status: "waiting",
        createdAt: serverTimestamp(),
        startedAt: null,
      });
      await setDoc(doc(db, "multiplayerRooms", room.id, "players", user.uid), {
        uid: user.uid,
        username: profile.username || user.email?.split("@")[0] || "Player",
        score: 0,
        answered: {},
        status: "active",
        joinedAt: serverTimestamp(),
      });
      router.push(`/multiplayer/room?id=${room.id}`);
    } catch (error) {
      setMessage(error.message);
      setBusy(false);
    }
  }
  function joinRoom() {
    const id = roomCode.trim();
    if (!id) return setMessage("กรุณาใส่ Room ID");
    router.push(`/multiplayer/room?id=${encodeURIComponent(id)}`);
  }

  return (
    <main className="shell">
      <div className="frame">
        <header className="pageToolbar">
          <div className="pageTitle">
            <ButtonIcon name="users" className="brandIcon" /> แข่งขันกับเพื่อน
          </div>
          <Link className="btn" href="/">
            <ButtonIcon name="back" /> กลับ
          </Link>
        </header>
        <section className="content multiplayerLobby multiplayerSimple">
          <div className="panel learningNotice">
            <b>Multiplayer Challenge</b>
            <br />
            เลือกบทและระดับ แล้วสร้างห้องหรือเข้าร่วมด้วย Room ID
          </div>
          <div className="panel multiplayerCard">
            <h1>1. สร้างห้อง</h1>
            <p>เลือกบทและระดับ แล้วแชร์รหัสห้องที่ระบบสร้างให้เพื่อน</p>
            <label className="fieldLabel">Chapter</label>
            <div
              className="choiceScroller"
              role="group"
              aria-label="เลือก Chapter"
            >
              {chapters.map((ch) => (
                <button
                  type="button"
                  className={`choiceCard ${Number(chapterId) === ch.id ? "selected" : ""}`}
                  aria-pressed={Number(chapterId) === ch.id}
                  key={ch.id}
                  onClick={() => setChapterId(ch.id)}
                >
                  <b>Chapter {ch.id}</b>
                  <span>{ch.title}</span>
                </button>
              ))}
            </div>
            <label className="fieldLabel">ระดับ</label>
            <div
              className="choiceScroller"
              role="group"
              aria-label="เลือกระดับ"
            >
              {stages.map((item) => (
                <button
                  type="button"
                  className={`choiceCard ${Number(stage) === item.id ? "selected" : ""}`}
                  aria-pressed={Number(stage) === item.id}
                  key={item.id}
                  onClick={() => setStage(item.id)}
                >
                  <b>{item.name}</b>
                  <span>{counts[item.id] || 0} ข้อ</span>
                </button>
              ))}
            </div>
            <div className="uxLobbyChoiceSummary" role="status">เลือกบทที่ {chapterId} · {stages.find((item) => item.id === Number(stage))?.name || "ระดับพื้นฐาน"} · {counts[stage] || 0} ข้อ</div>
            <button
              className="btn primary"
              data-tooltip="สร้างห้องแข่งขันและแชร์ Room ID ให้เพื่อน"
              disabled={busy}
              onClick={createRoom}
            >
              {busy ? "กำลังสร้าง..." : "สร้างห้องแข่งขัน"}
            </button>
          </div>
          <div className="panel multiplayerCard">
            <h1>2. เข้าร่วมห้อง</h1>
            <p>หากมีรหัสจากเพื่อนแล้ว ให้กรอกและเข้าร่วมได้เลย</p>
            <label htmlFor="multiplayer-room-code" className="fieldLabel">รหัสห้อง</label>
            <input
              id="multiplayer-room-code"
              className="field roomCodeInput"
              placeholder="เช่น A7K2Q"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              onKeyDown={(event) => { if (event.key === "Enter" && !busy) joinRoom(); }}
              autoComplete="off"
            />
            <button
              className="btn gold"
              data-tooltip="เข้าร่วมห้องด้วย Room ID ที่ได้รับ"
              onClick={joinRoom}
              disabled={busy || !roomCode.trim()}
            >
              เข้าร่วมห้อง
            </button>
            <Link
              className="btn historyButton"
              href="/multiplayer/history"
              data-tooltip="เปิดดูประวัติการแข่งขันของคุณ"
            >
              <ButtonIcon name="clock" /> ดูประวัติการแข่งขัน
            </Link>
          </div>
          {message && <p className="feedback bad" role="alert">{message}</p>}
        </section>
      </div>
    </main>
  );
}
