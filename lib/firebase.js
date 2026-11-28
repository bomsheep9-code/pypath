// ตั้งค่า Firebase Auth และ Firestore เมื่อมี environment variables ครบ
import { initializeApp, getApps } from "firebase/app";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const hasValidFirebaseConfig = Boolean(
  config.apiKey &&
    config.authDomain &&
    config.projectId &&
    config.storageBucket &&
    config.messagingSenderId &&
    config.appId &&
    !String(config.apiKey).includes("YOUR_")
);

export const firebaseReady = hasValidFirebaseConfig;

let app = null;
let auth = null;
let db = null;

if (firebaseReady) {
  app = getApps().length ? getApps()[0] : initializeApp(config);
  auth = getAuth(app);
  db = getFirestore(app);
}

export { auth, db };

// รอให้ Firebase โหลด session เดิมเสร็จก่อนเรียก Firestore
export function waitForAuthUser() {
  if (!auth) return Promise.resolve(null);

  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(user);
    });
  });
}

// ตรวจสถานะ login จริงจาก Firebase Auth แทนการเช็ค sessionStorage ตรงๆ
// Firebase Auth persistence คงอยู่ข้ามแท็บ/ปิดเปิดเบราว์เซอร์ใหม่ได้ ต่างจาก sessionStorage ที่เป็นแบบต่อแท็บ
// หน้าเว็บที่ต้อง login ก่อนถึงจะเข้าได้ควรเรียกฟังก์ชันนี้แทนการเช็ค sessionStorage ตรงๆ
export async function ensureAuthenticated() {
  const user = await waitForAuthUser();
  if (typeof window !== "undefined") {
    if (user) {
      sessionStorage.setItem("pylearning_authenticated", "true");
    } else {
      sessionStorage.removeItem("pylearning_authenticated");
    }
  }
  return user;
}
