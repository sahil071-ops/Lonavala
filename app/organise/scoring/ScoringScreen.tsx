"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { OrganiserGate } from "@/components/OrganiserGate";
import { Top } from "@/components/Top";
import type { Snapshot } from "@/lib/client/store";
import { admin } from "@/lib/client/admin";
import { usedGrades } from "@/lib/admin";

export function ScoringScreen() {
  return <OrganiserGate>{(snap) => <ScoringView snap={snap} />}</OrganiserGate>;
}

type Row = { key: number; grade: string; lead: string; topRope: string; onsightLead: string };

const cell: React.CSSProperties = { height: 48, width: "100%", border: "2px solid var(--ink)", borderRadius: 8, padding: "0 6px", fontSize: 18, textAlign: "center", background: "var(--white)", color: "var(--ink)" };
const decimal = (v: string) => v.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");

function ScoringView({ snap }: { snap: Snapshot }) {
  const { state } = snap;
  const s = state.event.scoring;
  const used = usedGrades(state);
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() =>
    Object.entries(s.grades)
      .sort(([a, x], [b, y]) => x.lead - y.lead || a.localeCompare(b))
      .map(([grade, g], i) => ({ key: i, grade, lead: String(g.lead), topRope: String(g.topRope), onsightLead: String(g.onsightLead) })),
  );
  const [multipliers, setMultipliers] = useState<string[]>(s.pitchMultipliers.map(String));
  const [rest, setRest] = useState(String(s.restFactor));
  const [cap, setCap] = useState(String(s.lapCap));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (key: number, field: keyof Row, v: string) => setRows((r) => r.map((x) => (x.key === key ? { ...x, [field]: v } : x)));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const names = rows.map((r) => r.grade.trim());
    const dupe = names.find((n, i) => names.indexOf(n) !== i);
    if (dupe) return setError(`${dupe} is in the table twice`);
    if (!window.confirm("Save the new points? Every climb is rescored and the leaderboard changes for everyone.")) return;
    setBusy(true);
    const r = await admin("/api/admin/scoring", "PUT", {
      grades: Object.fromEntries(rows.map((r) => [r.grade.trim(), { lead: Number(r.lead), topRope: Number(r.topRope), onsightLead: Number(r.onsightLead) }])),
      pitchMultipliers: multipliers.map(Number),
      restFactor: Number(rest),
      lapCap: Number(cap),
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push("/organise/routes");
  }

  return (
    <main className="screen">
      <Top back="/organise/routes" backLabel="Routes" title="Points per grade" sub="Saving rescores every climb" />
      <form onSubmit={save} style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "8px 16px 16px", display: "flex", flexDirection: "column", gap: 4 }}>
          <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr 1fr 1fr 44px", gap: 6, fontWeight: 700, fontSize: 15, padding: "8px 0", position: "sticky", top: 0, background: "var(--white)", zIndex: 2 }}>
            <span>Grade</span><span style={{ textAlign: "center" }}>Lead</span><span style={{ textAlign: "center" }}>Top-rope</span><span style={{ textAlign: "center" }}>Onsight bonus</span><span />
          </div>
          {rows.map((r) => {
            const inUse = used.has(r.grade.trim());
            return (
              <div key={r.key} style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr 1fr 1fr 44px", gap: 6, alignItems: "center" }}>
                <input aria-label="Grade" style={{ ...cell, fontWeight: 700 }} value={r.grade} maxLength={12} readOnly={inUse} onChange={(e) => set(r.key, "grade", e.target.value)} required />
                <input aria-label={`${r.grade} lead points`} style={cell} inputMode="decimal" value={r.lead} onChange={(e) => set(r.key, "lead", decimal(e.target.value))} required />
                <input aria-label={`${r.grade} top-rope points`} style={cell} inputMode="decimal" value={r.topRope} onChange={(e) => set(r.key, "topRope", decimal(e.target.value))} required />
                <input aria-label={`${r.grade} onsight bonus`} style={cell} inputMode="decimal" value={r.onsightLead} onChange={(e) => set(r.key, "onsightLead", decimal(e.target.value))} required />
                <button type="button" className="btn btn-outline" style={{ width: 44, height: 48, padding: 0, fontSize: 22 }} disabled={inUse}
                  aria-label={inUse ? `${r.grade} is used by a route` : `Remove ${r.grade}`} onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))}>×</button>
              </div>
            );
          })}
          <button type="button" className="btn btn-outline" style={{ height: 48, marginTop: 6 }}
            onClick={() => setRows((x) => [...x, { key: Math.max(0, ...x.map((y) => y.key)) + 1, grade: "", lead: "", topRope: "", onsightLead: "" }])}>Add a grade</button>
          <p className="note-small" style={{ margin: "4px 0 0" }}>A grade a route uses can&apos;t be renamed or removed.</p>

          <h2 className="cond" style={{ fontSize: 28, marginTop: 18 }}>Pitch multipliers</h2>
          <p className="note-small" style={{ margin: 0 }}>Each pitch of a multi-pitch route is worth its grade&apos;s points times this.</p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(88px, 1fr))", gap: 8, marginTop: 6 }}>
            {multipliers.map((m, i) => (
              <label key={i} style={{ display: "flex", flexDirection: "column", gap: 4, fontWeight: 600, fontSize: 15 }}>
                Pitch {i + 1}
                <input style={cell} inputMode="decimal" value={m} onChange={(e) => setMultipliers((x) => x.map((y, j) => (j === i ? decimal(e.target.value) : y)))} required />
              </label>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
            <button type="button" className="btn btn-outline" onClick={() => setMultipliers((x) => [...x, x[x.length - 1] ?? "1"])} disabled={multipliers.length >= 20}>Add a pitch</button>
            <button type="button" className="btn btn-outline" onClick={() => setMultipliers((x) => x.slice(0, -1))} disabled={multipliers.length <= 1}>Remove last</button>
          </div>

          <h2 className="cond" style={{ fontSize: 28, marginTop: 18 }}>Rests and laps</h2>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label className="field-label" style={{ fontSize: 16 }}>
              Rest factor
              <input style={cell} inputMode="decimal" value={rest} onChange={(e) => setRest(decimal(e.target.value))} required />
              <span className="note-small" style={{ fontWeight: 500 }}>Points kept per rest, 0 to 1</span>
            </label>
            <label className="field-label" style={{ fontSize: 16 }}>
              Laps that count
              <input style={cell} inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value.replace(/\D/g, ""))} required />
              <span className="note-small" style={{ fontWeight: 500 }}>Best ascents per climber per route</span>
            </label>
          </div>
          {error && <p role="alert" className="error" style={{ marginTop: 12 }}>{error}</p>}
        </div>
        <div className="actionbar">
          <span style={{ fontWeight: 700 }}>{rows.length} grades</span>
          <button type="submit" className="btn btn-ink" disabled={busy}>{busy ? "Saving…" : "Save points"}</button>
        </div>
      </form>
    </main>
  );
}
