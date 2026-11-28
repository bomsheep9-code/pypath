"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export function usePythonRunner() {
  const workerRef = useRef(null);
  const pendingRef = useRef(new Map());
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState("");

  const createWorker = useCallback(() => {
    if (typeof window === "undefined") return;
    setReady(false);
    setBootError("");
    const worker = new Worker("/pyodide-worker.js");
    workerRef.current = worker;
    worker.onmessage = (event) => {
      const data = event.data || {};
      if (data.type === "ready") return void setReady(true);
      if (data.type === "boot-error") return void setBootError(data.error || "โหลด Python runtime ไม่สำเร็จ");
      if (data.type === "result" && data.id) {
        const pending = pendingRef.current.get(data.id);
        if (!pending) return;
        clearTimeout(pending.timer);
        pendingRef.current.delete(data.id);
        pending.resolve(data.result || {});
      }
    };
    worker.onerror = () => setBootError("Python runtime มีปัญหา กรุณา Refresh หน้า");
  }, []);

  useEffect(() => {
    createWorker();
    return () => {
      workerRef.current?.terminate();
      pendingRef.current.forEach((pending) => pending.reject(new Error("Runner closed")));
      pendingRef.current.clear();
    };
  }, [createWorker]);

  const restart = useCallback(() => {
    workerRef.current?.terminate();
    pendingRef.current.forEach((pending) => pending.reject(new Error("Execution timed out")));
    pendingRef.current.clear();
    createWorker();
  }, [createWorker]);

  const runCode = useCallback((code, stdin = "", timeoutMs = 6000) => new Promise((resolve, reject) => {
    if (!ready || !workerRef.current) return reject(new Error("Python runtime ยังโหลดไม่เสร็จ"));
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const timer = setTimeout(() => {
      pendingRef.current.delete(id);
      reject(new Error("โค้ดใช้เวลานานเกิน 6 วินาที ระบบหยุดการทำงานให้แล้ว"));
      restart();
    }, timeoutMs);
    pendingRef.current.set(id, { resolve, reject, timer });
    workerRef.current.postMessage({ id, code, stdin });
  }), [ready, restart]);

  return { ready, bootError, runCode, restart };
}
