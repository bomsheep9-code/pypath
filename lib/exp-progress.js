// Central EXP curve used by the Server and all UI views.
// Every level requires 50 more EXP than the previous one:
// Lv.1 -> 2: 100, Lv.2 -> 3: 150, Lv.3 -> 4: 200, etc.
// Total EXP stays cumulative; only EXP within the current level resets.
export const EXP_BASE = 100;
export const EXP_GROWTH_PER_LEVEL = 50;

/** EXP required to go from `level` to `level + 1`. */
export function expRequiredForLevel(level) {
  const value = Number(level);
  const safeLevel = Number.isFinite(value) ? Math.max(1, Math.floor(value)) : 1;
  return EXP_BASE + (safeLevel - 1) * EXP_GROWTH_PER_LEVEL;
}

/** Cumulative EXP needed to reach the *start* of `level` (Lv.1 starts at 0). */
export function totalExpForLevel(level) {
  const value = Number(level);
  const steps = Number.isFinite(value) ? Math.max(0, Math.floor(value) - 1) : 0;
  return steps * EXP_BASE + (steps * (steps - 1) * EXP_GROWTH_PER_LEVEL) / 2;
}

export function getExpProgress(total) {
  const raw = Number(total);
  const totalExp = Number.isFinite(raw)
    ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(raw)))
    : 0;

  // Binary search for the current level, avoiding a slow level-by-level loop
  // if old users already have a large amount of cumulative EXP.
  let low = 1;
  let high = 2;
  while (totalExpForLevel(high) <= totalExp) {
    low = high;
    high *= 2;
  }
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (totalExpForLevel(middle) <= totalExp) low = middle;
    else high = middle;
  }

  const level = low;
  const levelStartTotal = totalExpForLevel(level);
  const requiredExp = expRequiredForLevel(level);
  const nextLevelAt = totalExpForLevel(level + 1);
  const exp = totalExp - levelStartTotal;
  const toNext = requiredExp - exp;
  return {
    totalExp,
    exp,
    level,
    requiredExp,
    levelStartTotal,
    nextLevelAt,
    toNext,
    percent: Math.min(99, Math.round((exp / requiredExp) * 100)),
  };
}

export function quizExpGain(correct, rewarded, questionKey, expValue) {
  if (!correct || rewarded.has(questionKey)) return 0;
  const amount = Number(expValue);
  return Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
}
