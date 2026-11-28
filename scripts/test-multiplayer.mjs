import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  multiplayerClock,
  allActivePlayersAnswered,
  MULTIPLAYER_REVIEW_SECONDS,
} from "../lib/multiplayer-clock.js";

// Load the server action factory with an in-memory database, without Firebase credentials.
const source = readFileSync(
  new URL("../lib/server/multiplayer-game.js", import.meta.url),
  "utf8",
)
  .replace(/^import[\s\S]*?;\s*/gm, "")
  .replace(
    "export function createMultiplayerActions",
    "function createMultiplayerActions",
  );
// Freeze the test clock: cover each countdown boundary without sleeping.
const originalNow = Date.now;
let mockNow = 1_800_000_000_000;
Date.now = () => mockNow;
const startedAtMs = mockNow - 1000;
const roomPath = "multiplayerRooms/test-room";
const documents = new Map([
  [
    roomPath,
    {
      chapterId: 1,
      stage: 1,
      hostUid: "alice",
      status: "playing",
      startedAt: { toMillis: () => startedAtMs },
      questionSeconds: 30,
    },
  ],
  [
    `${roomPath}/players/alice`,
    { uid: "alice", score: 0, answered: {}, status: "active" },
  ],
  [
    `${roomPath}/players/bob`,
    { uid: "bob", score: 0, answered: {}, status: "active" },
  ],
]);
function ref(path) {
  return {
    path,
    collection: (name) => ref(`${path}/${name}`),
    doc: (id) => ref(`${path}/${id}`),
    get: async () => snapshot(path),
  };
}
function snapshot(path) {
  if (path.endsWith("/players")) {
    return {
      docs: [...documents]
        .filter(([key]) => key.startsWith(`${path}/`))
        .map(([key, value]) => ({
          id: key.split("/").at(-1),
          data: () => structuredClone(value),
        })),
    };
  }
  return { exists: documents.has(path), data: () => documents.get(path) };
}
const database = {
  collection: (name) => ref(name),
  runTransaction: async (work) => {
    const writes = [];
    const result = await work({
      get: async (reference) => snapshot(reference.path),
      update: (reference, patch) => writes.push([reference.path, patch]),
    });
    for (const [path, patch] of writes)
      documents.set(path, { ...documents.get(path), ...patch });
    return result;
  },
};
const createActions = new Function(
  "getAdminDb",
  "loadStageQuestions",
  "loadAppSettings",
  "multiplayerClock",
  "allActivePlayersAnswered",
  "MULTIPLAYER_REVIEW_SECONDS",
  `${source}\nreturn createMultiplayerActions;`,
)(
  () => database,
  async () => [{ answer: 1 }, { answer: 2 }],
  async () => ({}),
  multiplayerClock,
  allActivePlayersAnswered,
  MULTIPLAYER_REVIEW_SECONDS,
);
const actions = createActions({
  fail: (status, code, message) => {
    throw Object.assign(new Error(message), { status, code });
  },
  isStage: (stage) => [1, 2, 3].includes(stage),
  requireChapter: async () => {},
  answerIsCorrect: (question, answer) => question.answer === answer,
  answerReveal: (question) => ({ correctChoiceIndex: question.answer }),
});
assert.deepEqual(Object.keys(actions).sort(), [
  "finishMultiplayerRoom",
  "getMultiplayerHistory",
  "leaveMultiplayerRoom",
  "submitMultiplayerAnswer",
]);
const send = (uid, questionIndex, response) =>
  actions.submitMultiplayerAnswer(uid, {
    roomId: "test-room",
    questionIndex,
    response,
  });
const first = await send("alice", 0, 1);
assert.equal(first.correct, true);
assert.equal(documents.get(roomPath).timeSkippedMs, undefined, "Wait for the other player");
await assert.rejects(send("alice", 0, 1), { code: "already-exists" });
const last = await send("bob", 0, 0);
assert.equal(last.correct, false);
assert.equal(documents.get(roomPath).reveal, undefined, "Do not publish answer explanations to the room");
assert.equal(documents.get(`${roomPath}/players/bob`).answered["0"].reveal, undefined,
  "Do not expose the official solution via public player documents");
assert.equal(documents.get(`${roomPath}/players/alice`).score, 100);
assert.equal(documents.get(`${roomPath}/players/bob`).score, -100);
assert.equal(documents.get(roomPath).reviewQuestionIndex, 0);
assert.equal(documents.get(roomPath).reviewPauseMs, 5000);
const reviewStart = multiplayerClock(documents.get(roomPath), mockNow, 30);
assert.equal(reviewStart.phase, "review");
assert.equal(reviewStart.index, 0, "Stay on the answered question while its explanation is shown");
assert.equal(reviewStart.reviewSecondsLeft, 5);
await assert.rejects(send("alice", 0, 1), { code: "deadline-exceeded" });
mockNow += 4000;
const reviewEnd = multiplayerClock(documents.get(roomPath), mockNow, 30);
assert.equal(reviewEnd.phase, "review");
assert.equal(reviewEnd.reviewSecondsLeft, 1);
mockNow += 1000;
const nextQuestion = multiplayerClock(documents.get(roomPath), mockNow, 30);
assert.equal(nextQuestion.phase, "answering");
assert.equal(nextQuestion.index, 1, "Advance automatically after exactly five seconds");
assert.equal(nextQuestion.secondsLeft, 30, "The new question keeps its full timer");
await send("alice", 1, 2);
const finalAnswer = await send("bob", 1, 2);
assert.equal(finalAnswer.correct, true);
const lastReview = multiplayerClock(documents.get(roomPath), mockNow, 30);
assert.equal(lastReview.phase, "review");
assert.equal(lastReview.index, 1, "Final question also shows the explanation for five seconds");
assert.equal(lastReview.reviewSecondsLeft, 5);
assert.equal(documents.get(roomPath).reviewPauseMs, 10000);
mockNow += 5000;
assert.equal(multiplayerClock(documents.get(roomPath), mockNow, 30).index, 2,
  "Final results appear after the five-second review");
Date.now = originalNow;

// UI regression: results component must not reference an undeclared STAGE_NAMES.
const resultComponentSource = readFileSync(
  new URL("../components/MultiplayerResults.js", import.meta.url),
  "utf8",
);
assert.equal(resultComponentSource.includes("STAGE_NAMES["), false);
assert.match(resultComponentSource, /getMultiplayerStageName/);

console.log("Multiplayer server action tests passed");
