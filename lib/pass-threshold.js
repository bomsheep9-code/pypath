// Compare exact integer values; never round displayed percentages into a pass.
export function requiredCorrectForPass(total, percent = 70) {
  const safeTotal = Math.max(0, Math.floor(Number(total) || 0));
  return Math.ceil(safeTotal * percent / 100);
}

export function isStagePassed(correct, total, percent = 70) {
  return total > 0 && Number(correct) >= requiredCorrectForPass(total, percent);
}
