"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ensureAuthenticated } from "@/lib/firebase";

// Signed-in users should not remain on login or registration pages.
export function useRedirectAuthenticated() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    ensureAuthenticated().then((user) => {
      if (active && user) router.replace("/");
    });
    return () => { active = false; };
  }, [router]);

  return router;
}
