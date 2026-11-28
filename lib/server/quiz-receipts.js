// Server-side, pure helpers for verifying Practice stage answer receipts.
// Receipts are written only after secure answer grading; browser data is never
// accepted as proof of correctness.
import { createHash } from "node:crypto";

export function answerDigest(response) {
  return createHash("sha256").update(JSON.stringify(response ?? null)).digest("hex");
}

export function verifiedCorrectCount(questions, submitted, savedAnswers) {
  if (!Array.isArray(questions) || !questions.length || !Array.isArray(submitted)
    || submitted.length !== questions.length || !savedAnswers || typeof savedAnswers !== "object") return null;
  const answerMap = new Map(submitted.map((answer) => [String(answer?.questionId), answer]));
  if (answerMap.size !== questions.length) return null;
  let correctCount = 0;
  for (const question of questions) {
    const answer = answerMap.get(String(question.id));
    const receipt = savedAnswers[String(question.id)];
    if (!answer || !receipt || receipt.hash !== answerDigest(answer.response)) return null;
    if (receipt.correct === true) correctCount += 1;
  }
  return correctCount;
}
