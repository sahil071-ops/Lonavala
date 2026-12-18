"use client";
import { useState } from "react";
import { discard, tryAgain, useApp } from "@/lib/client/store";

const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });

function countLabel(n: number, kinds: Set<string>) {
  if (kinds.size === 1 && kinds.has("log")) return `${n} ${n === 1 ? "climb" : "climbs"} waiting to send`;
  if (kinds.size === 1 && kinds.has("checkin")) return `${n} ${n === 1 ? "check-in" : "check-ins"} waiting to send`;
  return `${n} ${n === 1 ? "change" : "changes"} waiting to send`;
}

/** "1 climb waiting to send", with Try again and Discard. Also says when the data is old. */
export function OutboxBar() {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const me = app.snap?.viewer.id;
  const mine = app.outbox.filter((i) => i.owner === me);
  const waiting = mine.filter((i) => i.status !== "refused");
  const refused = mine.filter((i) => i.status === "refused");

  if (!mine.length && !app.stale) return null;

  return (
    <div role="status" style={{ flex: "none", background: "#fff6c2", borderBottom: "2px solid var(--ink)", padding: "8px 16px", display: "flex", flexDirection: "column", gap: 8, fontSize: 16 }}>
      {app.stale && app.snap && !mine.length && (
        <div style={{ fontWeight: 600 }}>No signal. Showing what this phone saw at {time.format(new Date(app.snap.fetchedAt))}.</div>
      )}
      {refused.map((i) => (
        <div key={i.client_id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, lineHeight: 1.3 }}><b>{i.label} wasn&apos;t saved.</b> {i.error}{i.error && !/[.!?]$/.test(i.error) ? "." : ""}</div>
          <button className="btn btn-outline" onClick={() => discard(i.client_id)}>Discard</button>
        </div>
      ))}
      {waiting.length > 0 && (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ flex: 1, fontWeight: 700, lineHeight: 1.25 }}>
              {countLabel(waiting.length, new Set(waiting.map((i) => (i.kind === "checkin" ? "checkin" : i.kind === "log" ? "log" : "change"))))}
              {waiting.some((i) => i.status === "sending") && <span className="muted" style={{ fontWeight: 500 }}> · sending</span>}
            </div>
            <button className="btn btn-outline" onClick={tryAgain}>Try again</button>
            <button className="btn btn-outline" onClick={() => setOpen(!open)} aria-expanded={open}>Discard</button>
          </div>
          {waiting.some((i) => i.error) && <div className="note-small">{waiting.find((i) => i.error)?.error}</div>}
          {open && waiting.map((i) => (
            <div key={i.client_id} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ flex: 1 }}>{i.label}<span className="muted">, {time.format(new Date(i.created_at))}</span></div>
              <button className="btn btn-outline" onClick={() => discard(i.client_id)} aria-label={`Discard ${i.label}`}>Discard</button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
