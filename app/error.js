"use client";

import Link from "next/link";

export default function PageError({ reset }) {
  return <main className="shell">
    <section className="content">
      <div className="panel routeFeedback" role="alert">
        <span className="routeFeedbackCode" aria-hidden="true">!</span>
        <h1>เกิดปัญหาขณะเปิดหน้านี้</h1>
        <p>ยังไม่สามารถแสดงข้อมูลได้ในขณะนี้ กรุณาลองอีกครั้ง หากยังมีปัญหาให้กลับหน้าแรกแล้วเข้าใหม่</p>
        <div className="routeFeedbackActions">
          <button className="btn primary" type="button" onClick={() => reset()}>ลองอีกครั้ง</button>
          <Link className="btn" href="/">กลับหน้าแรก</Link>
        </div>
      </div>
    </section>
  </main>;
}
