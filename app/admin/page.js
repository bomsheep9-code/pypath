"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { waitForAuthUser } from "@/lib/firebase";
import ButtonIcon from "@/components/ButtonIcon";

const sections = [
  { href: "/admin/content", icon: "book", title: "Chapters · Lessons · Quiz", detail: "เพิ่ม/แก้/ซ่อนบทเรียนและคำถาม Quiz ทั้งหมด รวมข้อมูลรุ่นเก่าให้อัตโนมัติ" },
  { href: "/admin/questions?kind=code", icon: "code", title: "Coding Missions", detail: "Code Challenge / Debug / Final อยู่ในคลังเดียว แก้โจทย์เดิมและโจทย์ใหม่ได้ทั้งหมด" },
];

export default function AdminHome() {
  const [status, setStatus] = useState("checking");
  useEffect(() => {
    waitForAuthUser().then(async (user) => {
      if (!user) return void (window.location.href = "/login");
      const token = await user.getIdTokenResult(true);
      setStatus(token.claims.admin === true ? "allowed" : "denied");
    }).catch(() => setStatus("denied"));
  }, []);

  if (status === "checking") return <main className="shell"><div className="frame"><section className="content"><div className="panel">กำลังตรวจสิทธิ์ Admin...</div></section></div></main>;
  if (status === "denied") return <main className="shell"><div className="frame"><section className="content resultScreen"><h1>Admin only</h1><p>บัญชีนี้ไม่มีสิทธิ์จัดการระบบ</p><Link className="btn" href="/">← Home</Link></section></div></main>;

  return <main className="shell"><div className="frame">
    <header className="pageToolbar"><div className="pageTitle"><ButtonIcon name="settings" className="brandIcon" /> ภาพรวมผู้ดูแล</div><Link className="btn" href="/"><ButtonIcon name="home" /> หน้าแรก</Link></header>
    <section className="content adminHome">
      <div className="hero adminHero"><span className="eyebrow">PYLEARNING · ADMIN</span><h1>จัดการบทเรียนและแบบฝึกหัด</h1><p>จัดการบทเรียน แบบทดสอบ และโจทย์เขียนโค้ดได้จากหน้านี้</p></div>
      <div className="adminControlGrid">{sections.map((item) => <Link className="panel adminTypeCard" key={item.href} href={item.href}>
        <div className="adminTypeIcon" aria-hidden="true"><ButtonIcon name={item.icon} /></div><div><h2>{item.title}</h2><p>{item.detail}</p><b>เปิดจัดการ →</b></div>
      </Link>)}</div>
    </section>
  </div></main>;
}
