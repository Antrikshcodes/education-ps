"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { local } from "@/lib/planner/time";

// The browser only requests a fresh server render. The database chooses today.
export function RefreshProgress({ zone }: { zone: string }) {
  const router = useRouter();
  useEffect(() => {
    let day = local(Date.now(), zone).date;
    function refresh() {
      day = local(Date.now(), zone).date;
      router.refresh();
    }
    const check = setInterval(() => {
      if (!document.hidden && day !== local(Date.now(), zone).date) refresh();
    }, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(check);
      window.removeEventListener("focus", refresh);
    };
  }, [zone, router]);
  return null;
}
