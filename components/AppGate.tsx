"use client";
import { useEffect } from "react";
import { useApp, type Snapshot } from "@/lib/client/store";
import { useServiceWorker } from "./ServiceWorker";

/** Shows a screen once the phone has a copy of the event, from the server or its cache. */
export function AppGate({ children }: { children: (snap: Snapshot) => React.ReactNode }) {
  const app = useApp();
  useServiceWorker((app.snap?.state.crags ?? []).map((c) => c.photo_path).filter((p): p is string => !!p));
  useEffect(() => {
    if (app.signedOut) window.location.replace("/signin");
  }, [app.signedOut]);

  if (app.snap) return <>{children(app.snap)}</>;
  if (!app.loaded || app.signedOut) {
    return <main className="screen" style={{ justifyContent: "center", alignItems: "center" }} aria-busy="true"><p className="muted">Loading…</p></main>;
  }
  return (
    <main className="screen" style={{ padding: 20, justifyContent: "center", gap: 12 }}>
      <h1 className="cond" style={{ fontSize: 40, lineHeight: 1 }}>No signal yet</h1>
      <p style={{ margin: 0, lineHeight: 1.45 }}>This phone hasn&apos;t loaded the routes yet. Open the app once with signal and it will work at the crag without any.</p>
      <button className="btn btn-ink" onClick={() => window.location.reload()}>Try again</button>
    </main>
  );
}
