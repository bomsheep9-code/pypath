"use client";

// หน้า login ตรวจข้อมูลและยืนยันตัวตนผ่าน Firebase
import { useState } from "react";
import { signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db, firebaseReady } from "@/lib/firebase";
import { mergeOfficialProgress } from "@/lib/secure-progress";
import { translateAuthError } from "@/lib/authErrors";
import Link from "next/link";
import ButtonIcon from "@/components/ButtonIcon";
import { isValidEmail, hasMinPasswordLength } from "@/lib/auth-input";
import { useRedirectAuthenticated } from "@/hooks/useRedirectAuthenticated";

export default function Login() {
  const router = useRedirectAuthenticated();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState("login"); // "login" | "reset"
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  // ตรวจข้อมูลก่อนส่งไป Firebase เพื่อป้องกัน request ที่ไม่สมบูรณ์
  const validateInput = () => {
    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    if (!trimmedEmail || !trimmedPassword) {
      setMessage("กรุณากรอก email และ password ก่อนเข้าสู่ระบบ");
      return false;
    }

    if (!isValidEmail(trimmedEmail)) {
      setMessage("กรุณากรอก email ให้ถูกต้อง");
      return false;
    }

    if (!hasMinPasswordLength(trimmedPassword)) {
      setMessage("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
      return false;
    }

    return true;
  };


  // เก็บ progress ไว้ในเครื่อง และจำสถานะ login เฉพาะแท็บปัจจุบัน
  const saveLocalProfile = (profile) => {
    localStorage.setItem("pylearning_player", JSON.stringify(profile));
    sessionStorage.setItem("pylearning_authenticated", "true");
  };

  async function login() {
    if (busy) return;
    if (!validateInput()) return;

    if (!firebaseReady) {
      setMessage("ระบบเข้าสู่ระบบยังไม่พร้อม กรุณาลองอีกครั้งภายหลัง");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const credentials = await signInWithEmailAndPassword(
        auth,
        email.trim().toLowerCase(),
        password,
      );

      // โหลด progress เดิมของผู้ใช้หลังตรวจ email และ password สำเร็จ
      const snapshot = await getDoc(doc(db, "users", credentials.user.uid));
      const profile = snapshot.exists()
        ? snapshot.data()
        : { username: "Player" };

      saveLocalProfile(mergeOfficialProgress({ ...profile, uid: credentials.user.uid }));
      router.push("/");
    } catch (error) {
      setMessage(translateAuthError(error));
      setBusy(false);
    }
  }

  function openReset() {
    setMode("reset");
    setMessage("");
    setResetSent(false);
  }

  function backToLogin() {
    setMode("login");
    setMessage("");
    setResetSent(false);
  }

  async function sendReset() {
    if (busy) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      setMessage("กรุณากรอก email ให้ถูกต้องก่อนส่งลิงก์รีเซ็ต");
      return;
    }

    if (!firebaseReady) {
      setMessage("ระบบเข้าสู่ระบบยังไม่พร้อม กรุณาลองอีกครั้งภายหลัง");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      await sendPasswordResetEmail(auth, trimmedEmail.toLowerCase());
      setResetSent(true);
      setMessage("ส่งลิงก์รีเซ็ตรหัสผ่านไปที่อีเมลนี้แล้ว กรุณาตรวจสอบกล่องขาเข้า (และ Junk/Spam)");
    } catch (error) {
      setMessage(translateAuthError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell loginPage">
      <div className="loginWrap">
        <section className="panel loginCard loginCardRefined authReferenceCard" aria-labelledby="login-heading">
          <Link className="authClose" href="/" aria-label="กลับหน้าหลัก">×</Link><div className="loginIntro">
            <img className="authBrandIcon" src="/icon.png" width="64" height="64" alt="" />
            <p className="authOverline">ยินดีต้อนรับกลับสู่ PyLearning</p>
            <h1 id="login-heading">{mode === "reset" ? "ตั้งรหัสผ่านใหม่" : "เข้าสู่ระบบ"}</h1>
            <p>{mode === "reset" ? "กรอกอีเมลที่ใช้สมัคร เราจะส่งลิงก์ให้คุณตั้งรหัสผ่านใหม่" : "เข้าสู่ระบบ แล้วเรียน Python ต่อจากครั้งที่แล้ว"}</p>
          </div>
          <form className="loginForm" onSubmit={(event) => { event.preventDefault(); if (mode === "login") login(); else sendReset(); }}>
            <div className="loginFieldGroup">
              <label htmlFor="login-email">อีเมล</label>
              <input id="login-email" className="field" type="email" autoComplete="email" placeholder="อีเมล" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={busy} />
            </div>
            {mode === "login" && <div className="loginFieldGroup">
              <label htmlFor="login-password">รหัสผ่าน</label>
              <div className="loginPasswordWrap">
                <input id="login-password" className="field" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="กรอกรหัสผ่านของคุณ" value={password} onChange={(event) => setPassword(event.target.value)} required disabled={busy} />
                <button type="button" className="loginReveal" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"} aria-pressed={showPassword}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{showPassword && <path d="m3 3 18 18"/>}</svg></button>
              </div>
            </div>}
            {mode === "login" && <button type="button" className="loginTextButton authForgot" onClick={openReset} disabled={busy}>ลืมรหัสผ่าน?</button>}
            {message && <p className={resetSent ? "loginMessage success" : "loginMessage"} role={resetSent ? "status" : "alert"}>{message}</p>}
            <button className="btn primary loginSubmit" type="submit" disabled={busy || (mode === "reset" && resetSent)}>
              <ButtonIcon name={mode === "login" ? "login" : "reference"} />
              {mode === "login" ? (busy ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ") : (busy ? "กำลังส่ง..." : resetSent ? "ส่งลิงก์แล้ว ✓" : "ส่งลิงก์ตั้งรหัสผ่านใหม่")}
            </button>
            {mode === "reset" && <button className="loginTextButton loginBack" type="button" onClick={backToLogin} disabled={busy}>กลับไปเข้าสู่ระบบ</button>}
          </form>
          {mode === "login" && <p className="authSwitch">ยังไม่มีบัญชี? <Link href="/register">สมัครสมาชิก</Link></p>}

        </section>
      </div>
    </main>
  );
}
