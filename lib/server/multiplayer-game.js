import "server-only";
import { getAdminDb } from "@/lib/server/firebase-admin";
import { loadStageQuestions } from "@/lib/server/content-store";
import { loadAppSettings } from "@/lib/server/app-settings";
import {
  multiplayerClock,
  allActivePlayersAnswered,
  MULTIPLAYER_REVIEW_SECONDS,
} from "../multiplayer-clock.js";

// Share quiz validation without creating a circular import with secure-game.
export function createMultiplayerActions({
  fail,
  isStage,
  requireChapter,
  answerIsCorrect,
  answerReveal,
}) {
  async function writeMultiplayerHistory(db, roomId, room, players) {
    const historyRef = db.collection("multiplayerHistory");
    const activePlayers = players.filter((p) => p.status !== "forfeit");
    const ranked = [...activePlayers].sort(
      (a, b) => Number(b.score || 0) - Number(a.score || 0),
    );
    const batch = db.batch();
    const endedAt = new Date();
    players.forEach((player) => {
      const ref = historyRef.doc(`${roomId}_${player.uid}`);
      const placement =
        player.status === "forfeit"
          ? null
          : ranked.findIndex((p) => p.uid === player.uid) + 1;
      const result = player.status === "forfeit" ? "forfeit" : "completed";
      batch.set(
        ref,
        {
          roomId,
          uid: player.uid,
          username: String(player.username || "Player"),
          chapterId: Number(room.chapterId),
          stage: Number(room.stage || 1),
          score: Number(player.score || 0),
          totalPlayers: players.length,
          placement,
          result,
          reason:
            player.status === "forfeit"
              ? "ออกจากการแข่งขันก่อนจบ"
              : "การแข่งขันจบตามเวลา",
          startedAt: room.startedAt || null,
          endedAt,
        },
        { merge: true },
      );
    });
    await batch.commit();
  }

  async function leaveMultiplayerRoom(uid, data = {}) {
    const roomId = String(data.roomId || "").trim();
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(roomId))
      fail(400, "invalid-argument", "Room ไม่ถูกต้อง");
    const db = getAdminDb();
    const roomRef = db.collection("multiplayerRooms").doc(roomId);
    const playerRef = roomRef.collection("players").doc(uid);
    const snap = await playerRef.get();
    const roomSnap = await roomRef.get();
    if (!snap.exists || !roomSnap.exists)
      fail(404, "not-found", "ไม่พบห้องหรือผู้เล่น");
    const room = roomSnap.data();
    if (room.status !== "playing") {
      await playerRef.set(
        { status: "left", leftAt: new Date() },
        { merge: true },
      );
      return { accepted: true, forfeited: false };
    }
    await playerRef.set(
      { status: "forfeit", leftAt: new Date(), forfeit: true },
      { merge: true },
    );
    if (room.hostUid === uid) {
      await roomRef.set(
        { status: "finished", finishedAt: new Date(), hostForfeited: true },
        { merge: true },
      );
    }
    const playersSnap = await roomRef.collection("players").get();
    const players = playersSnap.docs.map((d) => ({ uid: d.id, ...d.data() }));
    await writeMultiplayerHistory(db, roomId, room, players);
    return { accepted: true, forfeited: true };
  }

  async function finishMultiplayerRoom(uid, data = {}) {
    const roomId = String(data.roomId || "").trim();
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(roomId))
      fail(400, "invalid-argument", "Room ไม่ถูกต้อง");
    const db = getAdminDb();
    const roomRef = db.collection("multiplayerRooms").doc(roomId);
    const roomSnap = await roomRef.get();
    if (!roomSnap.exists) fail(404, "not-found", "ไม่พบห้อง");
    const room = roomSnap.data();
    if (room.hostUid !== uid)
      fail(403, "permission-denied", "เฉพาะเจ้าของห้องเท่านั้น");
    const playersSnap = await roomRef.collection("players").get();
    const players = playersSnap.docs.map((d) => ({ uid: d.id, ...d.data() }));
    await roomRef.set(
      { status: "finished", finishedAt: new Date() },
      { merge: true },
    );
    await writeMultiplayerHistory(db, roomId, room, players);
    return { accepted: true };
  }

  async function getMultiplayerHistory(uid) {
    const db = getAdminDb();
    const snap = await db
      .collection("multiplayerHistory")
      .where("uid", "==", uid)
      .limit(50)
      .get();
    const history = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        const av =
          a.endedAt?.toMillis?.() || new Date(a.endedAt || 0).getTime();
        const bv =
          b.endedAt?.toMillis?.() || new Date(b.endedAt || 0).getTime();
        return bv - av;
      });
    return { history };
  }

  async function submitMultiplayerAnswer(uid, data = {}) {
    const roomId = String(data.roomId || "").trim();
    const requestedIndex = Number(data.questionIndex);
    if (
      !/^[A-Za-z0-9_-]{4,40}$/.test(roomId) ||
      !Number.isInteger(requestedIndex)
    ) {
      fail(400, "invalid-argument", "Room หรือ Question ไม่ถูกต้อง");
    }
    const db = getAdminDb();
    const roomRef = db.collection("multiplayerRooms").doc(roomId);
    const playerRef = roomRef.collection("players").doc(uid);
    const previewSnapshot = await roomRef.get();
    if (!previewSnapshot.exists) fail(404, "not-found", "ไม่พบห้อง");
    const preview = previewSnapshot.data();
    const previewChapterId = Number(preview.chapterId);
    const previewStage = Number(preview.stage || 1);
    if (!isStage(previewStage))
      fail(400, "invalid-argument", "ข้อมูล Chapter หรือ Stage ไม่ถูกต้อง");
    await requireChapter(previewChapterId);
    // ลำดับข้อในห้อง = ลำดับคำถามของด่านนั้น (index 0, 1, 2, ...)
    const stageQuestions = await loadStageQuestions(
      previewChapterId,
      previewStage,
    );
    const settings = await loadAppSettings();

    return db.runTransaction(async (transaction) => {
      const [roomSnapshot, playerSnapshot, playersSnapshot] = await Promise.all(
        [
          transaction.get(roomRef),
          transaction.get(playerRef),
          transaction.get(roomRef.collection("players")),
        ],
      );
      if (!roomSnapshot.exists || !playerSnapshot.exists)
        fail(404, "not-found", "ไม่พบห้องหรือผู้เล่น");
      const room = roomSnapshot.data();
      if (room.status !== "playing" || !room.startedAt?.toMillis)
        fail(409, "failed-precondition", "ห้องยังไม่เริ่มหรือจบแล้ว");
      const chapterId = Number(room.chapterId);
      const stage = Number(room.stage || 1);
      if (chapterId !== previewChapterId || stage !== previewStage)
        fail(
          409,
          "failed-precondition",
          "ห้องเปลี่ยนชุดคำถามแล้ว กรุณาโหลดใหม่",
        );
      const total = stageQuestions.length;
      const multiplayerQuestionSeconds = Math.max(
        10,
        Number(
          room.questionSeconds || settings.multiplayerQuestionSeconds || 30,
        ),
      );
      const checkedAtMs = Date.now();
      const clock = multiplayerClock(
        room,
        checkedAtMs,
        multiplayerQuestionSeconds,
      );
      const currentIndex = clock.index;
      if (
        clock.phase !== "answering" ||
        requestedIndex !== currentIndex ||
        requestedIndex < 0 ||
        requestedIndex >= total
      ) {
        fail(408, "deadline-exceeded", "หมดเวลาของคำถามนี้แล้ว");
      }
      const player = playerSnapshot.data();
      if (["forfeit", "left"].includes(player.status))
        fail(403, "permission-denied", "คุณออกจากการแข่งขันแล้ว");
      const answered = { ...(player.answered || {}) };
      if (answered[String(requestedIndex)] !== undefined)
        fail(409, "already-exists", "ตอบข้อนี้แล้ว");
      const question = stageQuestions[requestedIndex];
      if (!question) fail(404, "not-found", "ไม่พบคำถาม");
      const correct = answerIsCorrect(question, data.response);
      answered[String(requestedIndex)] = {
        response: data.response ?? null,
        correct,
        format: question.responseType || "choice",
        answeredAt: new Date().toISOString(),
      };
      // ตอบถูก +100 / ตอบผิด −100 (คะแนนติดลบได้) — ไม่ตอบในเวลาไม่หักคะแนน
      const scoreChange = correct ? 100 : -100;
      transaction.update(playerRef, {
        answered,
        score: Number(player.score || 0) + scoreChange,
      });
      const players = playersSnapshot.docs.map((doc) =>
        doc.id === uid ? { ...doc.data(), answered } : doc.data(),
      );
      if (allActivePlayersAnswered(players, currentIndex)) {
        // Keep everybody on this question for five seconds after the last
        // answer. The transition is room-wide and atomic with that answer.
        // Advance by the remaining question time now, but subtract the review
        // pause from elapsed time so the next question receives a full timer.
        const reviewMs = MULTIPLAYER_REVIEW_SECONDS * 1000;
        transaction.update(roomRef, {
          timeSkippedMs:
            Number(room.timeSkippedMs || 0) + clock.skipRemainingMs,
          reviewPauseMs: Number(room.reviewPauseMs || 0) + reviewMs,
          reviewQuestionIndex: currentIndex,
          reviewUntilMs: checkedAtMs + reviewMs,
        });
      }
      // เฉลยส่งกลับเฉพาะคนที่ตอบแล้ว ไม่เก็บลงเอกสารผู้เล่น (ผู้เล่นคนอื่นในห้องอ่านเอกสารนั้นได้)
      return {
        accepted: true,
        correct,
        scoreChange,
        reveal: answerReveal(question),
      };
    });
  }

  return {
    submitMultiplayerAnswer,
    leaveMultiplayerRoom,
    finishMultiplayerRoom,
    getMultiplayerHistory,
  };
}
