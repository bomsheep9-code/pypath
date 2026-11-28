"use client";

// หน้า logout ให้ยืนยันด้วย Modal ในธีมของแอป (แทน window.confirm) ก่อนล้าง session และออกจาก Firebase Auth
import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "firebase/auth";
import { auth, firebaseReady } from "@/lib/firebase";
import ButtonIcon from "@/components/ButtonIcon";

export default function LogoutPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function cancel() {
    if (busy) return;
    router.replace("/");
  }

  async function confirmLogout() {
    if (busy) return;
    setBusy(true);

    setMessage("");
    try {
      if (firebaseReady && auth) await signOut(auth);
      try { localStorage.removeItem("pylearning_player"); sessionStorage.removeItem("pylearning_authenticated"); } catch {}
      router.replace("/login");
    } catch {
      setMessage("ออกจากระบบไม่สำเร็จ กรุณาลองอีกครั้ง");
      setBusy(false);
    }
  }

  return (
    <main className="shell">
      <div className="pauseModalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) cancel(); }}>
        <section className="pauseModal" role="dialog" aria-modal="true" aria-labelledby="logout-title">
          <div className="pauseMascot">👋</div>
          <span className="eyebrow">LOGOUT</span>
          <h2 id="logout-title">คุณต้องการออกจากระบบใช่หรือไม่?</h2>
          <p>เข้าสู่ระบบอีกครั้งเพื่อเรียนต่อจากความคืบหน้าเดิมได้</p>
          {message && <p role="alert">{message}</p>}
          <div className="row" style={{ marginTop: 18 }}>
            <button className="btn danger" type="button" style={{ flex: 1 }} onClick={confirmLogout} disabled={busy}>
              <ButtonIcon name="logout" /> {busy ? "กำลังออกจากระบบ..." : "ยืนยันออกจากระบบ"}
            </button>
            <button className="btn ghostBtn" type="button" style={{ flex: 1 }} onClick={cancel} disabled={busy}>
              <ButtonIcon name="back" /> ยกเลิก
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
