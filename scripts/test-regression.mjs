import assert from "node:assert/strict";
import { isStagePassed, requiredCorrectForPass } from "../lib/pass-threshold.js";
import { getExpProgress, expRequiredForLevel, totalExpForLevel, quizExpGain } from "../lib/exp-progress.js";
import { normalizeOfficial } from "../lib/official-defaults.js";
import { answerDigest, verifiedCorrectCount } from "../lib/server/quiz-receipts.js";

assert.equal(requiredCorrectForPass(23), 17);
assert.equal(isStagePassed(16, 23), false, "69.565% must not round up to passing");
assert.equal(isStagePassed(17, 23), true);
assert.equal(isStagePassed(7, 10), true);
assert.equal(isStagePassed(6, 10), false);
assert.equal(isStagePassed(0, 0), false);
assert.equal(requiredCorrectForPass(12), 9);
// New EXP/UI tests
assert.deepEqual(getExpProgress(0), {
  totalExp: 0, exp: 0, level: 1, requiredExp: 100,
  levelStartTotal: 0, nextLevelAt: 100, toNext: 100, percent: 0,
});
// Per-level cost grows by exactly +50; total EXP never resets.
for (const [level, cost, cumulative] of [
  [1, 100, 0], [2, 150, 100], [3, 200, 250],
  [4, 250, 450], [5, 300, 700], [6, 350, 1000],
]) {
  assert.equal(expRequiredForLevel(level), cost);
  assert.equal(totalExpForLevel(level), cumulative);
  const beforeNext = getExpProgress(cumulative + cost - 1);
  assert.equal(beforeNext.level, level);
  assert.equal(beforeNext.exp, cost - 1);
  assert.equal(beforeNext.toNext, 1);
  const next = getExpProgress(cumulative + cost);
  assert.equal(next.level, level + 1);
  assert.equal(next.exp, 0);
  assert.equal(next.totalExp, cumulative + cost);
}
assert.equal(getExpProgress(99).level, 1);
assert.equal(getExpProgress(100).level, 2);
assert.equal(getExpProgress(250).level, 3);
assert.equal(getExpProgress(250).exp, 0);
assert.equal(getExpProgress(350).level, 3);
assert.equal(getExpProgress(350).exp, 100);
assert.equal(getExpProgress(350).requiredExp, 200);
assert.equal(getExpProgress(700).level, 5);
assert.equal(getExpProgress(1000).level, 6);
assert.equal(getExpProgress(1400).level, 7);
assert.equal(getExpProgress(-50).totalExp, 0);
assert.equal(getExpProgress("bad").totalExp, 0);
assert.equal(getExpProgress(5_000_000).exp + getExpProgress(5_000_000).levelStartTotal, 5_000_000);
assert.equal(getExpProgress(Number.MAX_SAFE_INTEGER).totalExp, Number.MAX_SAFE_INTEGER);
const rewarded = new Set(Array.from({ length: 300 }, (_, i) => `ch1-q${i + 1}`));
assert.equal(quizExpGain(true, rewarded, "ch1-q1", 20), 0, "Reattempt must never re-award EXP even after >240 different questions");
assert.equal(quizExpGain(false, rewarded, "ch1-q999", 20), 0);
assert.equal(quizExpGain(true, rewarded, "ch1-q999", 20), 20);
assert.equal(normalizeOfficial({ totalExp: 150, exp: 5, level: 1 }).level, 2);
assert.equal(normalizeOfficial({ totalExp: 150, exp: 5, level: 1 }).exp, 50);
assert.equal(normalizeOfficial({ totalExp: 250, exp: 0, level: 3 }).level, 3);
assert.equal(normalizeOfficial({ totalExp: 450, exp: 50, level: 5 }).level, 4);
console.log("Regression tests passed (70% threshold and EXP rules)");

// Server-issued quiz receipts: cannot complete with a forged answer or a missing question.
const quizQuestions = [{id:1},{id:2},{id:3}];
const quizAnswers = [{questionId:1,response:"A"},{questionId:2,response:"B"},{questionId:3,response:1}];
const quizReceipts = {
  1: {hash: answerDigest("A"), correct:true},
  2: {hash: answerDigest("B"), correct:false},
  3: {hash: answerDigest(1), correct:true},
};
assert.equal(verifiedCorrectCount(quizQuestions, quizAnswers, quizReceipts), 2);
assert.equal(verifiedCorrectCount(quizQuestions, [...quizAnswers.slice(0,2),{questionId:3,response:2}], quizReceipts), null, "Forged response must fail");
assert.equal(verifiedCorrectCount(quizQuestions, quizAnswers.slice(0,2), quizReceipts), null, "Missing response must fail");
assert.equal(verifiedCorrectCount(quizQuestions, [quizAnswers[0],quizAnswers[0],quizAnswers[2]], quizReceipts), null, "Duplicate question must fail");
assert.equal(verifiedCorrectCount(quizQuestions, quizAnswers, {1:quizReceipts[1],2:quizReceipts[2]}), null, "Unverified question must fail");
console.log("Quiz receipt regression tests passed");

// V8.31 score accounting: never deduct other missions' balances.
const { challengeScoreAward, challengeScoreDeduction } = await import("../lib/server/mission-awards.js");
assert.equal(challengeScoreAward(true, false, false, 300), 300);
assert.equal(challengeScoreAward(true, true, false, 300), 0);
assert.equal(challengeScoreAward(true, false, true, 300), 0);
assert.equal(challengeScoreAward(false, false, false, 300), 0);
assert.equal(challengeScoreDeduction({ penalty: 300, awardReceipt: { awarded: 200, deducted: false }, challengeBalance: 1000, chapterBalance: 500 }), 200);
assert.equal(challengeScoreDeduction({ penalty: 300, awardReceipt: { awarded: 200, deducted: true }, challengeBalance: 1000, chapterBalance: 500 }), 0);
assert.equal(challengeScoreDeduction({ penalty: 300, awardReceipt: null, challengeBalance: 1000, chapterBalance: 500 }), 0);
assert.equal(challengeScoreDeduction({ penalty: 300, awardReceipt: { awarded: 300, deducted: false }, challengeBalance: 1000, chapterBalance: 40 }), 40);
console.log("Mission score attribution regression tests passed");

const { multiplayerClock, allActivePlayersAnswered } = await import("../lib/multiplayer-clock.js");
const roomClock = { startedAt: { toMillis: () => 1000 } };
const answeredPlayer = { answered: { 0: { correct: false } } };
assert.equal(allActivePlayersAnswered([answeredPlayer, { answered: {} }], 0), false);
assert.equal(allActivePlayersAnswered([answeredPlayer, answeredPlayer], 0), true, "Incorrect answers also count as submitted");
assert.equal(allActivePlayersAnswered([answeredPlayer, { status: "forfeit", answered: {} }], 0), true);
assert.equal(allActivePlayersAnswered([{ status: "left", answered: {} }], 0), false);
assert.equal(allActivePlayersAnswered([], 0), false);
const beforeAdvance = multiplayerClock(roomClock, 6000, 30);
assert.equal(beforeAdvance.index, 0);
assert.equal(beforeAdvance.secondsLeft, 25);
const advancedRoom = { ...roomClock, timeSkippedMs: beforeAdvance.skipRemainingMs };
assert.equal(multiplayerClock(advancedRoom, 6000, 30).index, 1);
assert.equal(multiplayerClock(advancedRoom, 6000, 30).secondsLeft, 30);
const reviewRoom = {
  ...advancedRoom,
  reviewPauseMs: 5000,
  reviewQuestionIndex: 0,
  reviewUntilMs: 11000,
};
assert.equal(multiplayerClock(reviewRoom, 6000, 30).phase, "review");
assert.equal(multiplayerClock(reviewRoom, 10999, 30).reviewSecondsLeft, 1);
assert.equal(multiplayerClock(reviewRoom, 11000, 30).index, 1);
assert.equal(multiplayerClock(reviewRoom, 11000, 30).secondsLeft, 30);

assert.equal(allActivePlayersAnswered([answeredPlayer, answeredPlayer], 1), false, "Old answers must not skip the next question");
assert.equal(multiplayerClock(advancedRoom, 36000, 30).index, 2, "Unanswered questions still advance on timeout");
const lastClock = multiplayerClock(advancedRoom, 11000, 30);
assert.equal(multiplayerClock({ ...advancedRoom, timeSkippedMs: advancedRoom.timeSkippedMs + lastClock.skipRemainingMs }, 11000, 30).index, 2, "Completing the final question reaches the results boundary");
console.log("Multiplayer early advance and 5-second review regression tests passed");
