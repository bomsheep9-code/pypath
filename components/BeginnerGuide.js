import Link from "next/link";

export default function BeginnerGuide({ onNavigate }) {
  return <div className="quickStartSteps">
    <div><span>01</span><section><h3>เลือกบทเรียน</h3><p>เปิด Learning Path เลือก Chapter และอ่านเนื้อหา Python</p><Link href="/chapter" onClick={onNavigate}>ไปที่บทเรียน →</Link></section></div>
    <div><span>02</span><section><h3>ลงมือเขียนโค้ด</h3><p>ลองเขียนใน Code Challenge แล้วกดรันเพื่อดู Output</p><Link href="/code-challenge" onClick={onNavigate}>ไปที่ Code Challenge →</Link></section></div>
    <div><span>03</span><section><h3>ค้นหาและแก้ Bug</h3><p>เปิด Debugging ใส่ข้อมูลทดสอบกับผลที่คาดหวัง แล้วกดทดสอบคำตอบ</p><Link href="/debug" onClick={onNavigate}>ไปที่ Debugging →</Link></section></div>
  </div>;
}
