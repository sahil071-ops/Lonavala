"use client";
import { useState } from "react";

export function SignInForm() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Couldn't sign in. Try again.");
      window.location.replace("/");
    } catch (err) {
      setError(err instanceof Error && err.message !== "Failed to fetch" ? err.message : "No signal. Try again when you have some.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ flex: "none", background: "var(--ink)", color: "var(--white)", padding: "24px 20px calc(28px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 12 }}>
      <label htmlFor="code" style={{ fontSize: 20, fontWeight: 700 }}>Your code</label>
      <input
        id="code"
        type="text"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        autoComplete="one-time-code"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        placeholder="K7MQ-4XPT"
        className="cond"
        style={{ height: 62, border: 0, borderRadius: 10, padding: "0 16px", background: "var(--white)", color: "var(--ink)", fontSize: 32, letterSpacing: 2 }}
      />
      {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
      <button type="submit" className="btn btn-yellow" style={{ height: 58 }} disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      <p style={{ margin: 0, fontSize: 16, lineHeight: 1.45, color: "var(--on-dark-soft)" }}>
        It&apos;s in the WhatsApp message from your organiser. Tapping the link there signs you in without typing it. Everyone in the group can see your name, climbs and check-ins.
      </p>
    </form>
  );
}
