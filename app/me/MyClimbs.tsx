"use client";
import { useState } from "react";
import Link from "next/link";
import { discard, enqueue, signOut, useApp } from "@/lib/client/store";
import { newId } from "@/lib/ids";

export type MyClimb = {
  key: string;
  /** Saved on the server, or still waiting in the outbox. */
  kind: "saved" | "waiting";
  clientId: string;
  climbId: string | null;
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
  /** A change to it is already waiting. */
  busy: boolean;
};

export function MyClimbs({ climbs }: { climbs: MyClimb[] }) {
  const [open, setOpen] = useState<string | null>(null);

  function setRemoved(c: MyClimb, removed: boolean) {
    if (!c.climbId) return;
    void enqueue({
      client_id: newId(), kind: removed ? "remove" : "restore", url: `/api/climbs/${c.climbId}/removed`, method: "POST",
      body: { removed }, climb_id: c.climbId, label: `${removed ? "Remove" : "Put back"} ${c.name}`,
    });
    setOpen(null);
  }

  return (
    <div>
      {climbs.map((c) => (
        <div key={c.key} style={{ borderBottom: "1.5px solid var(--hairline)" }}>
          <button onClick={() => setOpen(open === c.key ? null : c.key)} aria-expanded={open === c.key}
            style={{ width: "100%", minHeight: 44, padding: "6px 0", border: 0, background: "transparent", display: "flex", alignItems: "center", gap: 10, textAlign: "left", opacity: c.removed ? 0.6 : 1 }}>
            <span className="cond" style={{ width: 52, flex: "none", fontSize: 22 }}>{c.grade}</span>
            <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 600, textDecoration: c.removed ? "line-through" : undefined }}>
              {c.name}<span className="muted" style={{ fontWeight: 500 }}>, {c.how}</span>
            </span>
            <span className="cond" style={{ fontSize: 24 }}>{c.points}</span>
          </button>
          {c.notes.length > 0 && <div className="note-small" style={{ margin: "-4px 0 6px 62px", fontWeight: c.kind === "waiting" ? 700 : 500 }}>{c.notes.join(". ")}</div>}
          {open === c.key && (
            <div style={{ padding: "0 0 12px 62px", display: "flex", flexDirection: "column", gap: 8 }}>
              <div className="note-small">{[c.when, c.with].filter(Boolean).join(", ")}</div>
              {c.kind === "waiting" ? (
                <div style={{ display: "flex", gap: 8 }}>
                  {!c.busy && <Link href={`/log?route=${c.routeId}&pending=${c.clientId}`} className="btn btn-outline" style={{ flex: 1 }}>Edit</Link>}
                  <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => discard(c.clientId)}>Discard</button>
                </div>
              ) : c.locked ? (
                <div className="note-small">{c.locked}</div>
              ) : c.busy ? (
                <div className="note-small">A change to this climb is waiting to send.</div>
              ) : (
                <div style={{ display: "flex", gap: 8 }}>
                  {!c.removed && <Link href={`/log?route=${c.routeId}&edit=${c.climbId}`} className="btn btn-outline" style={{ flex: 1 }}>Edit</Link>}
                  <button className="btn btn-outline" style={{ flex: 1 }} onClick={() => setRemoved(c, !c.removed)}>{c.removed ? "Put back" : "Remove"}</button>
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
  const { outbox, snap } = useApp();
  const waiting = outbox.filter((i) => i.owner === snap?.viewer.id).length;
  return (
    <button className="btn btn-outline" style={{ width: "100%", marginTop: 8 }}
      onClick={() => {
        if (waiting && !window.confirm(`${waiting} ${waiting === 1 ? "thing hasn't" : "things haven't"} been sent yet. They'll stay on this phone and send when you sign back in. Sign out anyway?`)) return;
        void signOut();
      }}>
      Sign out of this phone
    </button>
  );
}
