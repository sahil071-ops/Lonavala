"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type Phase = { k: "checking" } | { k: "ready"; name: string } | { k: "error"; message: string } | { k: "signing"; name: string };

export function JoinClient() {
  const code = useRef("");
  const [phase, setPhase] = useState<Phase>({ k: "checking" });

  useEffect(() => {
    // Read the fragment once (React may run this effect twice in development).
    if (code.current) return;
    code.current = decodeURIComponent(window.location.hash.slice(1));
    // Clear the code from the address bar and history straight away.
    window.history.replaceState(null, "", "/join");
    if (!code.current) {
      setPhase({ k: "error", message: "This link has no code in it. Type your code instead." });
      return;
    }
    fetch("/api/auth/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: code.current }) })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error ?? "That link didn't work.");
        setPhase({ k: "ready", name: body.name });
      })
      .catch((e) => setPhase({ k: "error", message: e.message === "Failed to fetch" ? "No signal. Open the link again when you have some." : e.message }));
  }, []);

  async function signIn() {
    if (phase.k !== "ready") return;
    setPhase({ k: "signing", name: phase.name });
    const res = await fetch("/api/auth/sign-in", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: code.current }) }).catch(() => null);
    if (res?.ok) {
      code.current = "";
      window.location.replace("/");
    } else {
      const body = await res?.json().catch(() => ({}));
      setPhase({ k: "error", message: body?.error ?? "No signal. Try again when you have some." });
    }
  }

  return (
    <div style={{ flex: "none", background: "var(--ink)", color: "var(--white)", padding: "24px 20px calc(28px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 12, minHeight: 260 }}>
      {phase.k === "checking" && <p style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>Checking your link…</p>}
      {(phase.k === "ready" || phase.k === "signing") && (
        <>
          <p className="cond" style={{ margin: 0, fontSize: 40, lineHeight: 1 }}>Sign in as {phase.name}</p>
          <button className="btn btn-yellow" style={{ height: 58 }} onClick={signIn} disabled={phase.k === "signing"}>
            {phase.k === "signing" ? "Signing in…" : `Sign in as ${phase.name}`}
          </button>
          <p style={{ margin: 0, lineHeight: 1.45, color: "var(--on-dark-soft)" }}>Not {phase.name}? Close this page and ask the organiser for your own link.</p>
        </>
      )}
      {phase.k === "error" && (
        <>
          <p role="alert" style={{ margin: 0, fontSize: 18, fontWeight: 700, lineHeight: 1.35 }}>{phase.message}</p>
          <Link href="/signin" className="btn btn-yellow" style={{ height: 58 }}>Type your code</Link>
        </>
      )}
    </div>
  );
}
