"use client";

export default function DebugTestRunner({ goals = [], results = [], message = "" }) {
  return (
    <section className="panel debugTester debugGoalPanel" aria-labelledby="debug-goal-title">
      <div className="debugGoalHeader">
        <div>
          <span className="eyebrow">DEBUG MISSIONS</span>
          <h2 id="debug-goal-title">ผลลัพธ์ที่ต้องได้</h2>
        </div>
        <span className="debugGoalHint">Input และ Output ด้านล่างคือกรณีทดสอบที่โจทย์กำหนด ส่วนช่อง Input สำหรับลองรันใช้ทดลองเอง</span>
      </div>

      {goals.length > 0 ? (
        <div className="debugGoalList">
          {goals.map((goal, index) => (
            <div className="debugGoalItem" key={index}>
              <div className="debugGoalValues">
                <div className="debugGoalInputBox">
                  <b>Input </b>
                  <pre className="debugGoalExpected">{goal.input || "(ไม่มี Input)"}</pre>
                </div>
                <div className="debugGoalExpectedBox">
                  <b>Output เป้าหมาย</b>
                  <pre className="debugGoalExpected">{goal.expected}</pre>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="debugGoalNotice" role="status">
          ยังไม่มี Output เป้าหมายของโจทย์นี้ กรุณาตรวจข้อมูลโจทย์
        </div>
      )}

      {results.length > 0 && (
        <div className="debugOfficialChecks" aria-label="ผลตรวจคำตอบกับชุดทดสอบของโจทย์">
          <strong>ผลตรวจคำตอบกับชุดทดสอบของโจทย์</strong>
          {results.map((result, index) => (
            <div className={`debugGoalItem debugTest-${result.status}`} key={index}>
              <b>กรณีทดสอบ {index + 1}: {result.status === "pass" ? "ผ่าน" : result.status === "error" ? "รันไม่สำเร็จ" : "ยังไม่ผ่าน"}</b>
              <span>Output ที่โค้ดรันได้</span>
              <pre className="debugGoalActual">{result.actual || "(ไม่มี Output)"}</pre>
              {result.error && <pre className="debugGoalError">{result.error}</pre>}
            </div>
          ))}
        </div>
      )}
      {message && <p className="debugGoalMessage" role="status" aria-live="polite">{message}</p>}
    </section>
  );
}
