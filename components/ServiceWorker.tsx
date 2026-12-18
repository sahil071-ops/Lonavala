"use client";
import { useEffect } from "react";

/** Register the service worker, and hand it the wall photos to keep for offline use. */
export function useServiceWorker(photos: string[]) {
  const key = photos.join("|");
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    navigator.serviceWorker.ready
      .then((reg) => reg.active?.postMessage({ type: "cache-photos", urls: key ? key.split("|") : [] }))
      .catch(() => {});
  }, [key]);
}
