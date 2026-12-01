"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
const EVENT = "school-data-changed";
const Revision = createContext(0);
export function announceDataChange() {
  window.dispatchEvent(new Event(EVENT));
  try {
    localStorage.setItem(EVENT, crypto.randomUUID());
  } catch {
    /* Same-tab refresh still works with storage disabled. */
  }
}
export function DataRefreshProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [revision, setRevision] = useState(0);
  const router = useRouter();
  useEffect(() => {
    const local = () => setRevision((v) => v + 1);
    const external = () => {
      local();
      router.refresh();
    };
    const storage = (event: StorageEvent) => {
      if (event.key === EVENT) external();
    };
    const visible = () => {
      if (document.visibilityState === "visible") external();
    };
    window.addEventListener(EVENT, local);
    window.addEventListener("storage", storage);
    window.addEventListener("focus", external);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener(EVENT, local);
      window.removeEventListener("storage", storage);
      window.removeEventListener("focus", external);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [router]);
  return <Revision.Provider value={revision}>{children}</Revision.Provider>;
}
export function useDataRevision() {
  return useContext(Revision);
}
