"use client";

// A short, consistent explanation for all multiplayer question formats.
// The answer and explanation come from the server's official question data.
export default function MultiplayerAnswerFeedback({ feedback, context = "current" }) {
  if (!feedback) return null;
  const { correct, scoreChange, answerText, expectedOutput, explanation, questionIndex } = feedback;
  const isEarlier = context === "previous";
  const isResult = context === "result";
  return (
    <section
      className={`mpAnswerReview ${correct ? "isCorrect" : "isIncorrect"}`}
      aria-label={`ผลการตอบข้อ ${questionIndex + 1}`}
      aria-live="polite"
    >
      <div className="mpAnswerReviewHeader">
        <strong>{correct ? "ตอบถูกต้อง" : "ตอบไม่ถูกต้อง"} {scoreChange >= 0 ? `+${scoreChange}` : scoreChange} คะแนน</strong>
        {(isEarlier || isResult) && (
          <span>เฉลยข้อ {questionIndex + 1}{isEarlier ? " (ข้อก่อนหน้า)" : ""}</span>
        )}
      </div>
      {answerText && (
        <p className="mpAnswerReviewLine"><b>คำตอบที่ถูก:</b> <span className="mpAnswerReviewValue">{answerText}</span></p>
      )}
      {expectedOutput !== null && (
        <div className="mpAnswerReviewOutput"><b>Output ที่ถูกต้อง</b><pre>{expectedOutput}</pre></div>
      )}
      <div className="mpAnswerReviewExplanation">
        <b>คำอธิบาย</b>
        <p>{explanation.trim() || "คำตอบนี้ตรวจตามเงื่อนไขที่โจทย์กำหนด"}</p>
      </div>
      {!isEarlier && !isResult && <small className="mpAnswerReviewNote">เฉลยข้อนี้แสดงทันทีหลังส่งคำตอบ · เมื่อทุกคนตอบครบ จะมีเวลาอ่านเฉลยอีก 5 วินาที</small>}
    </section>
  );
}
