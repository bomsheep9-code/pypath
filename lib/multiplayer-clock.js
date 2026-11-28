// Shared timing for the server and every room participant.
// The five-second review is stored on the room, never started by a client's own timer.
export const MULTIPLAYER_REVIEW_SECONDS = 5;

export function multiplayerClock(room, now, questionSeconds) {
  const startedAt = room.startedAt?.toMillis?.() || 0;
  const duration = questionSeconds * 1000;
  const reviewUntilMs = Number(room.reviewUntilMs || 0);
  const reviewQuestionIndex = Number(room.reviewQuestionIndex);
  if (
    Number.isInteger(reviewQuestionIndex) &&
    reviewQuestionIndex >= 0 &&
    reviewUntilMs > now
  ) {
    return {
      phase: "review",
      index: reviewQuestionIndex,
      secondsLeft: 0,
      reviewSecondsLeft: Math.ceil((reviewUntilMs - now) / 1000),
      skipRemainingMs: 0,
    };
  }

  // Each completed round contributes a full 5-second pause. Once the pause
  // ends, the next question starts with its *full* allotted answering time.
  const elapsed = Math.max(
    0,
    now - startedAt + Number(room.timeSkippedMs || 0) - Number(room.reviewPauseMs || 0),
  );
  return {
    phase: "answering",
    index: Math.floor(elapsed / duration),
    secondsLeft: Math.ceil((duration - (elapsed % duration)) / 1000),
    reviewSecondsLeft: 0,
    skipRemainingMs: duration - (elapsed % duration),
  };
}

export function allActivePlayersAnswered(players, index) {
  const active = players.filter(
    (player) => !["forfeit", "left"].includes(player.status),
  );
  return (
    active.length > 0 &&
    active.every((player) => player.answered?.[String(index)] !== undefined)
  );
}
