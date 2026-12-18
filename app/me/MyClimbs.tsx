"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

export type MyClimb = {
  id: string;
  routeId: string;
  grade: string;
  name: string;
  how: string;
  with: string;
  when: string;
  points: string;
  notes: string[];
  removed: boolean;
  /** Why it can't be changed now, if it can't. */
  locked: string | null;
};

export function MyClimbs({ climbs }: { climbs: MyClimb[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function setRemoved(id: string, removed: boolean) {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/climbs/${id}/removed`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ removed }) }).catch(() => null);
    if (res?.ok) {
      router.refresh();
    } else {
      const body = await res?.json().catch(() => ({}));
      setError(body?.error ?? "No signal. Nothing changed. Try again.");
    }
    setBusy(false);
  }

  return (
    <div>
      {error && <p role="alert" className="error">{error}</p>}
      {climbs.map((c) => (
        <div key={c.id} style={{ borderBottom: "1.5px solid var(--hairline)" }}>
          <button onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={open === c.id}
            style={{ width: "100%", minHeight: 44, padding: "6px 0", border: 0, background: "transparent", display: "flex", alignItems: "center", gap: 10, textAlign: "left", opacity: c.removed ? 0.6 : 1 }}>
            <span className="cond" style={{ width: 52, flex: "none", fontSize: 22 }}>{c.grade}</span>
            <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 600, textDecoration: c.removed ? "line-through" : undefined }}>
              {c.name}<span className="muted" style={{ fontWeight: 500 }}>, {c.how}</span>
            </span>
            <span className="cond" style={{ fontSize: 24 }}>{c.points}</span>
          </button>
          {(c.notes.length > 0 || c.removed) && (
            <div className="note-small" style={{ margin: "-4px 0 6px 62px" }}>{c.removed ? "Removed. It doesn't count." : c.notes.join(". ")}</div>
          )}
          {open === c.id && (
            <div style={{ padding: "0 0 12px 62px", display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="note-small">{[c.when, c.with].filter(Boolean).join(", ")}</div>
              {c.locked ? (
                <div className="note-small">{c.locked}</div>
              ) : (
                <div style={{ display: "flex", gap: 8 }}>
                  {!c.removed && <Link href={`/log/${c.routeId}?edit=${c.id}`} className="btn btn-outline" style={{ flex: 1 }}>Edit</Link>}
                  <button className="btn btn-outline" style={{ flex: 1 }} disabled={busy} onClick={() => setRemoved(c.id, !c.removed)}>
                    {c.removed ? "Put back" : "Remove"}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

export function SignOutButton() {
  return (
    <button className="btn btn-outline" style={{ width: "100%", marginTop: 8 }}
      onClick={async () => {
        await fetch("/api/auth/sign-out", { method: "POST" }).catch(() => null);
        window.location.replace("/signin");
      }}>
      Sign out of this phone
    </button>
  );
}
