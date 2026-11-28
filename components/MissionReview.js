export default function MissionReview({ review, passed, explanation = "", exam = false, inputNotice = null }) {
  if (exam) return <div className={`missionReview missionReviewExam ${passed ? "missionReviewSuccess" : "missionReviewWrong"}`}><h3>{passed ? "ถูก" : "ผิด"}</h3></div>;
  const failedChecks = Array.isArray(review?.checks)
    ? review.checks.filter((check) => !check.passed)
    : [];

  if (passed) {
    return (
      <div className={`missionReview ${inputNotice ? "missionReviewInputNotice" : "missionReviewSuccess"}`}>
        <h3>{inputNotice ? inputNotice.title : "ถูกต้อง ✓"}</h3>
        <p className="missionReviewStaticText">{inputNotice ? inputNotice.description : "โค้ดของคุณผ่านเงื่อนไขของโจทย์ข้อนี้ครบแล้ว"}</p>
        {inputNotice && <p className="missionReviewInputContext">ผลตรวจ Source Code ผ่านแล้ว แต่ผลลองรัน Input ของคุณเป็นการทดลองแยกต่างหาก</p>}
        <section className="missionReviewExplanation" aria-label="คำอธิบาย">
          <h4>คำอธิบาย</h4>
          <p>{explanation || "โค้ดทำงานตามเงื่อนไขหลักที่โจทย์กำหนด และรูปแบบคำตอบครบถ้วน"}</p>
        </section>
      </div>
    );
  }

  return (
    <div className="missionReview missionReviewWrong">
      <h3>ยังไม่ถูกต้อง</h3>
      <p className="missionReviewStaticText">แก้เฉพาะจุดด้านล่าง แล้วส่งตรวจอีกครั้ง</p>

      <section className="missionReviewSection" aria-label="จุดที่ต้องแก้">
        <h4>จุดที่ต้องแก้</h4>
        {failedChecks.length > 0 ? (
          <ol className="missionReviewList missionReviewErrorList">
            {failedChecks.map((check, index) => (
              <li key={index} className="reviewIssueCard">
                <div className="reviewIssueHeader"><span className="reviewIssueNumber">{index + 1}</span><strong>{check.location || check.requirement || `จุดที่ ${index + 1}`}</strong></div>
                <div className="reviewIssueDetails">
                  {check.requirement && check.location && <div className="reviewDetail"><b>เงื่อนไขของโจทย์</b><p>{check.requirement}</p></div>}
                  <div className="reviewDetail reviewProblem"><b>จุดที่ผิด</b><p>{check.reason}</p></div>
                </div>
                <div className="reviewHint"><b>คำใบ้ให้ลองคิดต่อ</b><p>{check.fix || "ลองทบทวนเงื่อนไขของโจทย์ในส่วนนี้"}</p></div>
              </li>
            ))}
          </ol>
        ) : (
          <p>ยังมีเงื่อนไขที่ไม่ครบ กรุณาตรวจโค้ดแล้วส่งใหม่</p>
        )}
      </section>
    </div>
  );
}
