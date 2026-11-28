"use client";

// หน้าตั้ง username สำหรับบัญชีที่ยังไม่มีชื่อ (เช่น เอกสารผู้เล่นถูกสร้างใหม่)
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ensureAuthenticated } from "@/lib/firebase";
import { setSecureUsername } from "@/lib/secure-progress";
import ButtonIcon from "@/components/ButtonIcon";
import { safeReturnPath } from "@/lib/site-navigation";

const USERNAME_MAX = 30;

function UsernameContent() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";
  const safeNext = safeReturnPath(nextPath);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    ensureAuthenticated().then((user) => {
      if (active && !user) window.location.href = "/login";
    });
    return () => { active = false; };
  }, []);

  async function save() {
    if (busy) return;
    const trimmed = name.trim();
    if (!trimmed) return setMessage("กรุณากรอก username");
    if (trimmed.length > USERNAME_MAX) return setMessage(`username ยาวได้ไม่เกิน ${USERNAME_MAX} ตัวอักษร`);
    setBusy(true);
    setMessage("");
    try {
      const result = await setSecureUsername({ username: trimmed });
      try {
        const profile = JSON.parse(localStorage.getItem("pylearning_player") || "{}");
        localStorage.setItem("pylearning_player", JSON.stringify({ ...profile, username: result.username }));
      } catch {}
      window.location.replace(safeNext);
    } catch (error) {
      setMessage(`บันทึกไม่สำเร็จ: ${error.message}`);
      setBusy(false);
    }
  }

  return (
    <main className="shell">
      <div className="loginWrap">
        <div className="panel loginCard">
          <div style={{ textAlign: "center" }}>
            <div className="mascotIcon">💻</div>
            <h1>ตั้งชื่อผู้เล่น</h1>
            <p>บัญชีนี้ยังไม่มี username กรุณาตั้งชื่อที่จะแสดงในเกมและ Leaderboard</p>
          </div>
          <input
            className="field"
            placeholder="Username"
            value={name}
            maxLength={USERNAME_MAX}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") save(); }}
          />
          <button className="btn gold" style={{ width: "100%", marginTop: 12 }} onClick={save} disabled={busy}>
            <ButtonIcon name="check" /> {busy ? "กำลังบันทึก..." : "บันทึกชื่อ"}
          </button>
          {message && <p>{message}</p>}
        </div>
      </div>
    </main>
  );
}

export default function UsernamePage() {
  return <Suspense fallback={<main className="shell"><p>กำลังโหลด...</p></main>}><UsernameContent /></Suspense>;
}
