"use client";
import { useState } from "react";
import Link from "next/link";
import { OrganiserGate } from "@/components/OrganiserGate";
import { Nav } from "@/components/Nav";
import { Top } from "@/components/Top";
import { useFreshOnOpen, type Snapshot } from "@/lib/client/store";
import { admin } from "@/lib/client/admin";
import { kolkataDayTime } from "@/lib/views";

export function OrganiseScreen() {
  useFreshOnOpen();
  return <OrganiserGate>{(snap) => <OrganiseView snap={snap} />}</OrganiserGate>;
}

const Chevron = () => (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5l7 7-7 7" /></svg>
);

function OrganiseView({ snap }: { snap: Snapshot }) {
  const { state } = snap;
  const { event } = state;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const now = Date.now();
  const deadline = event.logging_deadline ? new Date(event.logging_deadline) : null;
  const pastDeadline = !!deadline && deadline.getTime() < now;
  const locked = !!event.locked_at;

  const routes = state.crags.flatMap((c) => c.routes);
  const closed = routes.filter((r) => !r.is_open).length;
  const climbers = state.climbers.length;

  let title = "Logging is open";
  let line = deadline ? `Closes by itself at the deadline: ${kolkataDayTime.format(deadline)}.` : "There's no deadline yet. Set one in Dates and name.";
  if (locked) {
    title = "Results are locked";
    line = "Nobody can log or change climbs. You can reopen it.";
  } else if (pastDeadline) {
    title = "Logging has closed";
    line = `The deadline was ${kolkataDayTime.format(deadline!)}. Late climbs made before it are still accepted for 3 hours. Lock the results to stop all changes.`;
  }

  async function flip() {
    if (!locked && !window.confirm("Lock the results? Nobody can log, change or remove climbs until you reopen it.")) return;
    setBusy(true);
    setError("");
    const r = await admin("/api/admin/lock", "POST", { locked: !locked });
    if (!r.ok) setError(r.error);
    setBusy(false);
  }

  const item = (href: string, name: string, sub: string) => (
    <Link href={href} style={{ minHeight: 84, padding: "12px 0", borderBottom: "1.5px solid var(--hairline)", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, textDecoration: "none" }}>
      <span>
        <span className="cond" style={{ display: "block", fontSize: 30, lineHeight: 1.05 }}>{name}</span>
        <span style={{ color: "var(--grey)" }}>{sub}</span>
      </span>
      <Chevron />
    </Link>
  );

  return (
    <main className="screen">
      <Top back="/me" backLabel="My climbs" title="Organise" sub={event.name} />
      <div style={{ flex: "none", background: locked ? "#c9d0d6" : "var(--yellow)", padding: "14px 16px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
        <div>
          <div className="cond" style={{ fontSize: 34, lineHeight: 1 }}>{title}</div>
          <div style={{ marginTop: 4, lineHeight: 1.35 }}>{line}</div>
        </div>
        {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
        <button className="btn btn-ink" onClick={flip} disabled={busy} style={{ height: 52, fontSize: 19 }}>
          {busy ? "Saving…" : locked ? "Reopen logging" : "Lock the results now"}
        </button>
      </div>
      <div style={{ flex: 1, padding: "0 16px 16px", display: "flex", flexDirection: "column" }}>
        {item("/organise/people", "People and codes", `${state.teams.length} ${state.teams.length === 1 ? "team" : "teams"}, ${climbers} ${climbers === 1 ? "climber" : "climbers"}`)}
        {item("/organise/routes", "Routes and scoring", `${routes.length} routes at ${state.crags.length} crags${closed ? `, ${closed} closed` : ""}`)}
        {item("/organise/climbs", "Climbs", "Fix, remove or restore anything logged")}
        <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <Link href="/organise/event" className="btn btn-outline" style={{ height: 50 }}>Dates and name</Link>
          <button className="btn btn-outline" style={{ height: 50 }} aria-expanded={exporting} onClick={() => setExporting(!exporting)}>Export results</button>
        </div>
        {exporting && (
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
            <a href="/api/admin/export?format=csv" download className="btn btn-ink" style={{ height: 50, fontSize: 18 }}>Climbs as a spreadsheet (CSV)</a>
            <a href="/api/admin/export?format=json" download className="btn btn-outline" style={{ height: 50 }}>Everything as JSON</a>
            <p className="note-small" style={{ margin: 0 }}>Scores are worked out at the moment you export. Removed climbs are included and marked.</p>
          </div>
        )}
      </div>
      <Nav current="me" />
    </main>
  );
}
