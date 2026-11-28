// Per-Mission challenge score accounting. Cannot deduct points from another
// mission when a legacy profile has no individual award receipt.
export function challengeScoreAward(firstCompletion, solutionRevealed, receiptExists, normalAmount) {
  const amount = Number(normalAmount);
  return firstCompletion && !solutionRevealed && !receiptExists && Number.isFinite(amount)
    ? Math.max(0, amount) : 0;
}

export function challengeScoreDeduction({ penalty, awardReceipt, challengeBalance, chapterBalance }) {
  if (!awardReceipt || awardReceipt.deducted) return 0;
  const amounts = [penalty, awardReceipt.awarded, challengeBalance, chapterBalance];
  if (amounts.some((value) => !Number.isFinite(Number(value)))) return 0;
  return Math.max(0, Math.min(...amounts.map((value) => Math.max(0, Number(value)))));
}
