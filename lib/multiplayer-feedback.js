// Only use the reveal returned by the secure server AFTER this player has answered.
// Never derive an answer from the public question payload.
export function makeMultiplayerFeedback(questionIndex, result) {
  if (!result || result.accepted !== true || !result.reveal) return null;
  const reveal = result.reveal;
  return {
    questionIndex: Number(questionIndex),
    correct: Boolean(result.correct),
    scoreChange: Number(result.scoreChange ?? (result.correct ? 100 : -100)),
    answerText: String(reveal.answerText ?? ""),
    expectedOutput: reveal.expectedOutput == null ? null : String(reveal.expectedOutput),
    explanation: String(reveal.explanation ?? ""),
    correctChoiceIndex: reveal.correctChoiceIndex ?? null,
  };
}
