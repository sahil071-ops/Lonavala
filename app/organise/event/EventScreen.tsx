"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { OrganiserGate } from "@/components/OrganiserGate";
import { Top } from "@/components/Top";
import type { Snapshot } from "@/lib/client/store";
import { admin } from "@/lib/client/admin";
import { fromIstInput, toIstInput } from "@/lib/views";

export function EventScreen() {
  return <OrganiserGate>{(snap) => <EventView snap={snap} />}</OrganiserGate>;
}




function EventView({ snap }: { snap: Snapshot }) {
  const e = snap.state.event;
  const router = useRouter();
  const [name, setName] = useState(e.name);
  const [starts, setStarts] = useState(e.starts_on ?? "");
  const [ends, setEnds] = useState(e.ends_on ?? "");
  const [deadline, setDeadline] = useState(toIstInput(e.logging_deadline));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    setBusy(true);
    setError("");
    const r = await admin("/api/admin/event", "PATCH", { name, starts_on: starts, ends_on: ends, logging_deadline: fromIstInput(deadline) });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push("/organise");
  }

  return (
    <main className="screen">
      <Top back="/organise" backLabel="Organise" title="Dates and name" sub="Times are India time" />
      <form onSubmit={save} style={{ flex: 1, padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
        <label className="field-label">Name<input className="field" value={name} maxLength={80} onChange={(x) => setName(x.target.value)} required /></label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <label className="field-label">First day<input type="date" className="field" value={starts} onChange={(x) => setStarts(x.target.value)} /></label>
          <label className="field-label">Last day<input type="date" className="field" value={ends} onChange={(x) => setEnds(x.target.value)} /></label>
        </div>
        <label className="field-label">
          Logging closes
          <input type="datetime-local" className="field" value={deadline} onChange={(x) => setDeadline(x.target.value)} />
          <span className="note-small" style={{ fontWeight: 500 }}>Climbs made before this but sent late, from a phone with no signal, are accepted for 3 more hours. Leave it empty for no deadline.</span>
        </label>
        {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
        <button type="submit" className="btn btn-ink" disabled={busy} style={{ marginTop: "auto" }}>{busy ? "Saving…" : "Save"}</button>
      </form>
    </main>
  );
}
