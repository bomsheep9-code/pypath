"use client";

// หน้า register ตรวจข้อมูลและสร้างบัญชีผู้ใช้ใน Firebase
import Link from "next/link";
import { useState } from "react";
import { createUserWithEmailAndPassword, deleteUser } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { auth, db, firebaseReady } from "@/lib/firebase";
import { translateAuthError } from "@/lib/authErrors";
import { mergeOfficialProgress } from "@/lib/secure-progress";
import { isValidEmail, hasMinPasswordLength } from "@/lib/auth-input";
import { useRedirectAuthenticated } from "@/hooks/useRedirectAuthenticated";

export default function Register() {
  const router = useRedirectAuthenticated();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);


  const validateInput = () => {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedName || !trimmedEmail || !password) {
      setMessage("กรุณากรอก username, email และ password");
      return false;
    }

    if (!isValidEmail(trimmedEmail)) {
      setMessage("กรุณากรอก email ให้ถูกต้อง");
      return false;
    }

    if (!hasMinPasswordLength(password)) {
      setMessage("รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร");
      return false;
    }

    return true;
  };

  async function register() {
    if (busy) return;
    if (!validateInput()) return;

    if (!firebaseReady) {
      setMessage("ระบบสมัครสมาชิกยังไม่พร้อม กรุณาลองอีกครั้งภายหลัง");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const normalizedEmail = email.trim().toLowerCase();
      const credentials = await createUserWithEmailAndPassword(
        auth,
        normalizedEmail,
        password,
      );
      const profile = {
        username: name.trim(),
        email: normalizedEmail,
      };

      try {
        await setDoc(doc(db, "users", credentials.user.uid), profile);
      } catch (firestoreError) {
        await deleteUser(credentials.user);
        throw firestoreError;
      }

      localStorage.setItem(
        "pylearning_player",
        JSON.stringify(mergeOfficialProgress({ ...profile, uid: credentials.user.uid })),
      );
      sessionStorage.setItem("pylearning_authenticated", "true");
      router.push("/");
    } catch (error) {
      if (error.code === "permission-denied") {
        setMessage("ยังสร้างบัญชีไม่ได้ กรุณาติดต่อผู้ดูแลระบบ");
      } else {
        setMessage(translateAuthError(error));
      }
      setBusy(false);
    }
  }

  return (
    <main className="shell loginPage registerPage"><div className="loginWrap">
      <section className="panel loginCard loginCardRefined authReferenceCard" aria-labelledby="register-heading">
        <Link className="authClose" href="/" aria-label="กลับหน้าหลัก">×</Link>
        <div className="loginIntro"><img className="authBrandIcon" src="/icon.png" width="64" height="64" alt="" /><p className="authOverline">สมัครสมาชิก PyLearning</p><h1 id="register-heading">เริ่มต้นเรียนรู้ Python</h1></div>
        <form className="loginForm" onSubmit={(event) => { event.preventDefault(); register(); }}>
          <div className="loginFieldGroup"><label htmlFor="register-email">อีเมล</label><input id="register-email" className="field" type="email" autoComplete="email" placeholder="อีเมล" value={email} onChange={(event) => setEmail(event.target.value)} required disabled={busy}/></div>
          <div className="loginFieldGroup"><label htmlFor="register-name">ชื่อผู้ใช้</label><input id="register-name" className="field" autoComplete="nickname" placeholder="ชื่อผู้ใช้" value={name} onChange={(event) => setName(event.target.value)} required disabled={busy}/></div>
          <div className="loginFieldGroup"><label htmlFor="register-password">รหัสผ่าน</label><div className="loginPasswordWrap"><input id="register-password" className="field" type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="รหัสผ่าน อย่างน้อย 6 ตัวอักษร" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required disabled={busy}/><button className="loginReveal" type="button" aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"} aria-pressed={showPassword} onClick={() => setShowPassword((current) => !current)}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>{showPassword && <path d="m3 3 18 18"/>}</svg></button></div></div>
          {message && <p className="loginMessage" role="alert">{message}</p>}
          <button className="btn primary loginSubmit" type="submit" disabled={busy}>{busy ? "กำลังสร้างบัญชี..." : "สร้างบัญชี"}</button>
        </form>
        <p className="authSwitch">มีบัญชีอยู่แล้ว? <Link href="/login">เข้าสู่ระบบ</Link></p>
      </section>
    </div></main>
  );
}
