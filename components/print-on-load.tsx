"use client";
import { useEffect } from "react";
export function PrintOnLoad() {
  useEffect(() => {
    let canceled = false;
    Promise.all([
      document.fonts.ready,
      ...Array.from(document.images).map((img) => img.decode().catch(() => {})),
    ]).then(() => {
      if (!canceled) window.print();
    });
    return () => {
      canceled = true;
    };
  }, []);
  return null;
}
