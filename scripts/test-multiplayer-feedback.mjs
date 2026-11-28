import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeMultiplayerFeedback } from '../lib/multiplayer-feedback.js';

const correct = makeMultiplayerFeedback(0, {
  accepted: true, correct: true, scoreChange: 100,
  reveal: { answerText: 'input', explanation: 'input() รับค่าจากแป้นพิมพ์', correctChoiceIndex: null, expectedOutput: null },
});
assert.deepEqual(correct, {
  questionIndex: 0, correct: true, scoreChange: 100,
  answerText: 'input', expectedOutput: null, explanation: 'input() รับค่าจากแป้นพิมพ์', correctChoiceIndex: null,
});
const wrong = makeMultiplayerFeedback(2, {
  accepted: true, correct: false, scoreChange: -100,
  reveal: { answerText: 'print(name)', explanation: 'เรียก print() เพื่อแสดงค่าตัวแปร', expectedOutput: 'Hello', correctChoiceIndex: 0 },
});
assert.equal(wrong.correct, false);
assert.equal(wrong.answerText, 'print(name)');
assert.equal(wrong.expectedOutput, 'Hello');
assert.equal(wrong.scoreChange, -100);
assert.equal(wrong.correctChoiceIndex, 0, 'Choice index 0 must be preserved');
assert.equal(makeMultiplayerFeedback(1, null), null, 'No reveal before a server response');
assert.equal(makeMultiplayerFeedback(1, { accepted: false, reveal: { answerText: 'SECRET' } }), null);
assert.equal(makeMultiplayerFeedback(1, { accepted: true, correct: true }), null);

const room = readFileSync(new URL('../app/multiplayer/room/page.js', import.meta.url), 'utf8');
const result = readFileSync(new URL('../components/MultiplayerResults.js', import.meta.url), 'utf8');
const feedback = readFileSync(new URL('../components/MultiplayerAnswerFeedback.js', import.meta.url), 'utf8');
assert.match(room, /makeMultiplayerFeedback\(submittedQuestionIndex, result\)/);
assert.match(room, /MultiplayerAnswerFeedback feedback=\{reveal\}/);
assert.doesNotMatch(room, /MultiplayerAnswerFeedback feedback=\{earlierFeedback\}/);
assert.match(room, /clock\.reviewSecondsLeft/);
assert.match(room, /mpReviewCountdown/);
assert.doesNotMatch(room, /lastAnswerFeedback/);
assert.doesNotMatch(result, /lastAnswerFeedback|เฉลยข้อสุดท้ายที่ตอบ|mpResultReview|MultiplayerAnswerFeedback/);
assert.match(result, /resultBoard/);
assert.match(feedback, /คำตอบที่ถูก:/);
assert.match(feedback, /คำอธิบาย/);
assert.match(feedback, /Output ที่ถูกต้อง/);
console.log('Multiplayer correct/wrong answer reveal regression passed');
