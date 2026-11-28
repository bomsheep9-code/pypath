"use client";
import { readCachedProfile } from "@/lib/client-profile";
import Link from "next/link";

import MultiplayerResults from "@/components/MultiplayerResults";
import MultiplayerAnswerFeedback from "@/components/MultiplayerAnswerFeedback";
import { makeMultiplayerFeedback } from "@/lib/multiplayer-feedback";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import MixedQuestionInteraction from "@/components/MixedQuestionInteraction";
import ButtonIcon from "@/components/ButtonIcon";
import {
  getChapterStageQuestions,
  getQuestionFormatLabel,
  loadChapterQuestions,
} from "@/lib/questions";
import { db, firebaseReady, waitForAuthUser } from "@/lib/firebase";
import { multiplayerClock } from "@/lib/multiplayer-clock";
import { getMultiplayerStageName } from "@/lib/multiplayer-stages";
import {
  finishSecureMultiplayerRoom,
  getSecureAppSettings,
  leaveSecureMultiplayerRoom,
  submitSecureMultiplayerAnswer,
} from "@/lib/secure-progress";

function MultiplayerRoomContent() {

  const router = useRouter();
  const searchParams = useSearchParams();
  const roomId = searchParams.get("id");
  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState({});
  const [now, setNow] = useState(0);
  const [message, setMessage] = useState("กำลังเชื่อมต่อห้อง...");
  const [leaving, setLeaving] = useState(false);
  const [reveals, setReveals] = useState({});
  const [submittingIndex, setSubmittingIndex] = useState(null);
  const leaveRef = useRef(false);
  const [idToken, setIdToken] = useState("");
  const [questionSeconds, setQuestionSeconds] = useState(30);
  useEffect(() => {
    let active = true;
    waitForAuthUser().then((current) => {
      if (!active) return;
      if (!current) {
        router.replace("/login");
        return;
      }
      setUser(current);
      setProfile(readCachedProfile());
      current
        .getIdToken()
        .then(setIdToken)
        .catch(() => {});
      getSecureAppSettings()
        .then((result) => {
          if (active)
            setQuestionSeconds(
              Math.max(
                10,
                Number(result?.settings?.multiplayerQuestionSeconds || 30),
              ),
            );
        })
        .catch(() => {});
    });
    return () => {
      active = false;
    };
  }, [router]);
  useEffect(() => {
    if (!roomId || !user || !idToken) return;
    const onPageHide = () => {
      if (leaveRef.current || room?.status !== "playing") return;
      fetch("/api/secure", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          action: "leaveMultiplayerRoom",
          data: { roomId },
        }),
        keepalive: true,
      }).catch(() => {});
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [roomId, user, idToken, room?.status]);

  useEffect(() => {
    if (!roomId || !firebaseReady || !user) return;
    const roomRef = doc(db, "multiplayerRooms", roomId);
    const stopRoom = onSnapshot(
      roomRef,
      (s) => {
        if (!s.exists()) return setMessage("ไม่พบห้องนี้");
        setRoom({ id: s.id, ...s.data() });
        setMessage("");
      },
      (e) => setMessage(`โหลดห้องไม่สำเร็จ: ${e.message}`),
    );
    const stopPlayers = onSnapshot(collection(roomRef, "players"),
      (s) => setPlayers(s.docs.map((x) => ({ id: x.id, ...x.data() }))),
      (error) => setMessage(`โหลดผู้เล่นไม่สำเร็จ: ${error.message}`));
    return () => {
      stopRoom();
      stopPlayers();
    };
  }, [roomId, user]);
  useEffect(() => {
    if (room?.status !== "playing") return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [room?.status]);
  useEffect(() => {
    if (!room?.chapterId) return;
    let active = true;
    loadChapterQuestions(room.chapterId)
      .then((bank) => {
        if (active)
          setQuestions(
            getChapterStageQuestions(room.chapterId, room.stage || 1, bank),
          );
      })
      .catch((error) => {
        if (active) setMessage(`โหลดคำถามไม่สำเร็จ: ${error.message}`);
      });
    return () => {
      active = false;
    };
  }, [room?.chapterId, room?.stage]);
  useEffect(() => {
    if (!roomId || !user || !room || players.some((p) => p.uid === user.uid))
      return;
    const add = async () => {
      const playerRef = doc(
        db,
        "multiplayerRooms",
        roomId,
        "players",
        user.uid,
      );
      await setDoc(
        playerRef,
        {
          uid: user.uid,
          username: profile.username || user.email?.split("@")[0] || "Player",
          score: 0,
          answered: {},
          joinedAt: serverTimestamp(),
        },
        { merge: true },
      );
    };
    add().catch((e) => setMessage(e.message));
  }, [roomId, user, room, players, profile]);

  const player = players.find((p) => p.uid === user?.uid);
  const startedAt = room?.startedAt?.toMillis?.() || 0;
  const effectiveQuestionSeconds = Math.max(
    10,
    Number(room?.questionSeconds || questionSeconds || 30),
  );
  const clock = multiplayerClock(
    room || {},
    Math.max(now, Date.now()),
    effectiveQuestionSeconds,
  );
  const questionIndex =
    room?.status === "playing" && startedAt
      ? Math.min(questions.length - 1, clock.index)
      : 0;
  const secondsLeft = startedAt ? clock.secondsLeft : effectiveQuestionSeconds;
  const isFinished =
    room?.status === "finished" ||
    (room?.status === "playing" &&
      startedAt &&
      questions.length > 0 &&
      clock.index >= questions.length);
  const question = questions[questionIndex];
  const answerRecord = player?.answered?.[questionIndex];
  const answered = answerRecord !== undefined || Boolean(reveals[questionIndex]);
  const selected = answerRecord?.response ?? null;
  const isHost = user?.uid === room?.hostUid;
  // ผลของข้อนี้: ใช้คำตอบจาก Server ถ้ามี ไม่งั้นอ่าน field correct ที่บันทึกในเอกสารผู้เล่น (กรณีรีเฟรชหน้า)
  const reveal = reveals[questionIndex];
  const isCorrect = answered
    ? reveal
      ? reveal.correct
      : Boolean(answerRecord?.correct)
    : null;
  const correctChoiceIndex = answered
    ? (reveal?.correctChoiceIndex ?? (isCorrect ? selected : null))
    : null;
  const reviewing = clock.phase === "review";
  useEffect(() => {
    if (isFinished && room?.status === "playing" && isHost) {
      finishSecureMultiplayerRoom({ roomId }).catch((error) =>
        setMessage(`บันทึกผลการแข่งขันไม่สำเร็จ: ${error.message}`),
      );
    }
  }, [isFinished, room?.status, isHost, roomId]);
  async function leaveGame() {
    if (leaving) return;
    setLeaving(true);
    leaveRef.current = true;
    try {
      if (room?.status === "playing")
        await leaveSecureMultiplayerRoom({ roomId });
    } catch (error) {
      setMessage(`บันทึกการออกจากเกมไม่สำเร็จ: ${error.message}`);
      leaveRef.current = false;
      setLeaving(false);
      return;
    }

    router.replace("/multiplayer");
  }
  async function startGame() {
    await updateDoc(doc(db, "multiplayerRooms", roomId), {
      status: "playing",
      startedAt: serverTimestamp(),
      questionSeconds,
    });
  }
  async function answer(_clientCorrect, response) {
    if (!player || answered || submittingIndex !== null || !question || reviewing || secondsLeft <= 0 || isFinished)
      return;
    const submittedQuestionIndex = questionIndex;
    setSubmittingIndex(submittedQuestionIndex);
    try {
      setMessage("กำลังตรวจคำตอบกับ Server...");
      const result = await submitSecureMultiplayerAnswer({
        roomId,
        questionIndex: submittedQuestionIndex,
        response,
      });
      const feedback = makeMultiplayerFeedback(submittedQuestionIndex, result);
      if (feedback) {
        // Keep the result visible even when the last answer advances the whole room immediately.
        setReveals((current) => ({ ...current, [submittedQuestionIndex]: feedback }));
      }

      setMessage("");
    } catch (error) {
      setMessage(`ส่งคำตอบไม่สำเร็จ: ${error.message}`);
    } finally {
      setSubmittingIndex(null);
    }
  }
  if (!roomId) return <main className="shell"><section className="content"><h1>ไม่พบรหัสห้องแข่งขัน</h1><p>กลับไปใส่รหัสห้องหรือสร้างห้องใหม่</p><Link className="btn primary" href="/multiplayer">กลับหน้าแข่งขันกับเพื่อน</Link></section></main>;
  if (isFinished || room?.status === "finished")
    return <MultiplayerResults roomId={roomId} room={room} players={players} />;
  return (
    <main className="shell">
      <div className="frame">
        <header className="pageToolbar">
          <div className="pageTitle">
            <ButtonIcon name="users" className="brandIcon" /> CH{" "}
            {room?.chapterId || "..."} · {getMultiplayerStageName(room?.stage)}
          </div>
          <button
            className={room?.status === "waiting" ? "btn" : "btn danger"}
            type="button"
            onClick={leaveGame}
            disabled={leaving}
          >
            <ButtonIcon name={room?.status === "waiting" ? "back" : "door"} />{" "}
            {room?.status === "waiting"
              ? "ย้อนกลับ"
              : leaving
                ? "กำลังบันทึกผล..."
                : "ออกจากเกม (แพ้)"}
          </button>
        </header>
        <section className="content">
          {message && <p>{message}</p>}
          {room?.status === "waiting" && (
            <div className="panel roomWaiting">
              <h1>รอผู้เล่น</h1>
              <p>
                Room ID: <b>{roomId}</b>
              </p>
              <p>
                {questions.length} Questions · {effectiveQuestionSeconds}s
                ต่อข้อ · ผู้เล่น {players.length} คน
              </p>
              <p className="subtitle">
                รองรับ 4 Choices · เติมคำ · เรียง Code · Matching · Output
              </p>
              {isHost && (
                <button className="btn primary" onClick={startGame}>
                  START CHALLENGE
                </button>
              )}
            </div>
          )}
          {room?.status === "playing" && question && (
            <div className="multiplayerGame">
              <div className="panel multiplayerStatus">
                <b>
                  ข้อ {questionIndex + 1}/{questions.length}
                </b>
                <b className={reviewing ? "timer mpReviewClock" : secondsLeft <= 10 ? "timer warning" : "timer"} aria-live={reviewing ? "polite" : "off"}>
                  {reviewing
                    ? `เฉลย · ${questionIndex === questions.length - 1 ? "สรุปผล" : "ข้อถัดไป"}ใน ${clock.reviewSecondsLeft} วินาที`
                    : `⏱ ${secondsLeft}s`}
                </b>
                <span className={(player?.score || 0) < 0 ? "mpNegative" : ""}>
                  ⭐ {player?.score || 0}
                </span>
              </div>
              <div
                className={`panel question ${answered ? (isCorrect ? "mpCorrect" : "mpWrong") : ""}`}
              >
                <div className="questionMeta">
                  <span>{question.skill}</span>
                  <span>{getQuestionFormatLabel(question)}</span>
                </div>
                <h2>{question.question}</h2>
                {question.code && <div className="code">{question.code}</div>}
                <MixedQuestionInteraction
                  key={`${questionIndex}-${question.id}`}
                  question={question}
                  answered={answered || submittingIndex === questionIndex}
                  selected={selected}
                  correctChoiceIndex={correctChoiceIndex}
                  onResult={answer}
                />
                {reveal ? (
                  <MultiplayerAnswerFeedback feedback={reveal} />
                ) : answered ? (
                  <p className="mpAnswerPending" role="status">
                    {isCorrect ? "ตอบถูกต้อง" : "ตอบไม่ถูกต้อง"} · ระบบบันทึกคำตอบแล้ว
                  </p>
                ) : reviewing ? (
                  <p className="mpAnswerPending" role="status">ทุกคนตอบครบแล้ว · กำลังเตรียมข้อถัดไป</p>
                ) : null}
                {answered && !reviewing && (
                  <p className="mpWaitingAnswers" role="status">ตอบข้อนี้แล้ว · รอผู้เล่นคนอื่นตอบเพื่อดูเฉลย 5 วินาทีพร้อมกัน</p>
                )}
                {reviewing && (
                  <p className="mpReviewCountdown" role="status">
                    {questionIndex === questions.length - 1 ? "สรุปผลการแข่งขัน" : "ข้อถัดไป"}จะเริ่มอัตโนมัติใน <strong>{clock.reviewSecondsLeft}</strong> วินาที
                  </p>
                )}
              </div>
              <div className="panel">
                <h3>ผู้เล่นในห้อง</h3>
                {players.map((item) => (
                  <div className="leaderRow" key={item.id}>
                    <span>{item.username}</span>
                    <b>{item.score || 0} ⭐</b>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export default function MultiplayerRoom() {
  return (
    <Suspense
      fallback={
        <main className="shell">
          <p>กำลังโหลด...</p>
        </main>
      }
    >
      <MultiplayerRoomContent />
    </Suspense>
  );
}
