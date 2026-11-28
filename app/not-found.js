import Link from "next/link";

export default function NotFound() {
  return <main className="shell">
    <section className="content">
      <div className="panel routeFeedback" role="status">
        <span className="routeFeedbackCode" aria-hidden="true">404</span>
        <h1>ไม่พบหน้าที่ต้องการ</h1>
        <p>ลิงก์นี้อาจถูกย้ายหรือไม่มีอยู่แล้ว คุณสามารถกลับไปเลือกบทเรียนหรือเริ่มจากหน้าแรกได้</p>
        <div className="routeFeedbackActions">
          <Link className="btn primary" href="/">กลับหน้าแรก</Link>
          <Link className="btn" href="/chapter">เลือกบทเรียน</Link>
        </div>
      </div>
    </section>
  </main>;
}
