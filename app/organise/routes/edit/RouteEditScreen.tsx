"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { OrganiserGate } from "@/components/OrganiserGate";
import { Top } from "@/components/Top";
import type { Snapshot } from "@/lib/client/store";
import { admin } from "@/lib/client/admin";
import type { Crag, Point, Route } from "@/lib/standings";

export function RouteEditScreen() {
  return <OrganiserGate>{(snap) => <RouteEditView snap={snap} />}</OrganiserGate>;
}

type Mode = "line" | "bolts" | "tag";
const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "line", label: "Line", hint: "Tap along the route, starting at the bottom." },
  { id: "bolts", label: "Bolts", hint: "Tap each bolt." },
  { id: "tag", label: "Number", hint: "Tap where the route number should sit." },
];

const r4 = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 10000) / 10000;

function RouteEditView({ snap }: { snap: Snapshot }) {
  const { state } = snap;
  const sp = useSearchParams();
  const router = useRouter();
  const routeId = sp.get("route");
  let crag: Crag | undefined;
  let route: Route | undefined;
  if (routeId) {
    crag = state.crags.find((c) => c.routes.some((r) => r.id === routeId));
    route = crag?.routes.find((r) => r.id === routeId);
  } else {
    crag = state.crags.find((c) => c.slug === sp.get("crag")) ?? state.crags[0];
  }
  if (!crag || (routeId && !route)) {
    return (
      <main className="screen">
        <Top back="/organise/routes" backLabel="Routes" title="Route not found" />
      </main>
    );
  }
  return <RouteForm key={route?.id ?? crag.id} snap={snap} crag={crag} route={route} onDone={() => router.push(`/organise/routes?crag=${crag!.slug}`)} />;
}

function RouteForm({ snap, crag, route, onDone }: { snap: Snapshot; crag: Crag; route?: Route; onDone: () => void }) {
  const table = snap.state.event.scoring.grades;
  // The database keeps keys in its own order, so sort by points.
  const grades = Object.keys(table).sort((a, b) => table[a].lead - table[b].lead || a.localeCompare(b));
  const nextNumber = Math.max(0, ...crag.routes.map((r) => r.number)) + 1;
  const [number, setNumber] = useState(String(route?.number ?? nextNumber));
  const [name, setName] = useState(route?.name ?? "");
  const [pitches, setPitches] = useState<string[]>(route?.pitches.map((p) => p.grade) ?? [grades[0] ?? ""]);
  const [length, setLength] = useState(route?.length_m == null ? "" : String(route.length_m));
  const [bolts, setBolts] = useState(route?.bolts == null ? "" : String(route.bolts));
  const [stars, setStars] = useState(route?.stars ?? 0);
  const [note, setNote] = useState(route?.note ?? "");
  const [warning, setWarning] = useState(route?.warning ?? "");
  const [isOpen, setIsOpen] = useState(route?.is_open ?? true);
  const [line, setLine] = useState<Point[]>(route?.line ?? []);
  const [boltPts, setBoltPts] = useState<Point[]>(route?.bolt_points ?? []);
  const [tag, setTag] = useState<Point | null>(route?.tag ?? null);
  const [mode, setMode] = useState<Mode>("line");
  const [ratio, setRatio] = useState(1.45);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const others = crag.routes.filter((r) => r.id !== route?.id && r.line && r.line.length > 1);
  const VW = 1000;
  const VH = VW / ratio;

  function tap(e: React.PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const p: Point = [r4((e.clientX - box.left) / box.width), r4((e.clientY - box.top) / box.height)];
    if (mode === "line") setLine((l) => (l.length >= 200 ? l : [...l, p]));
    else if (mode === "bolts") setBoltPts((b) => (b.length >= 200 ? b : [...b, p]));
    else setTag(p);
  }
  function undo() {
    if (mode === "line") setLine((l) => l.slice(0, -1));
    else if (mode === "bolts") setBoltPts((b) => b.slice(0, -1));
    else setTag(null);
  }
  function clear() {
    if (mode === "line") setLine([]);
    else if (mode === "bolts") setBoltPts([]);
    else setTag(null);
  }
  const count = mode === "line" ? line.length : mode === "bolts" ? boltPts.length : tag ? 1 : 0;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (line.length === 1) return setError("A line needs at least two points. Add another, or clear it.");
    setBusy(true);
    setError("");
    const body = {
      crag_id: crag.id,
      number: Number(number),
      name,
      pitches,
      length_m: length === "" ? null : Number(length),
      bolts: bolts === "" ? null : Number(bolts),
      stars,
      note,
      warning,
      is_open: isOpen,
      line: line.length ? line : null,
      bolt_points: boltPts.length ? boltPts : null,
      tag,
    };
    const r = route ? await admin(`/api/admin/routes/${route.id}`, "PATCH", body) : await admin("/api/admin/routes", "POST", body);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onDone();
  }

  const px = (p: Point) => [p[0] * VW, p[1] * VH] as const;
  const path = (pts: Point[]) => pts.map((p, i) => `${i ? "L" : "M"}${px(p)[0].toFixed(1)} ${px(p)[1].toFixed(1)}`).join(" ");

  return (
    <main className="screen">
      <Top back={`/organise/routes?crag=${crag.slug}`} backLabel="Routes" title={route ? route.name : "Add a route"} sub={crag.name} />
      <form onSubmit={save} style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <section aria-label="Draw the line" style={{ background: "var(--ink)", padding: "0 0 12px" }}>
          {crag.photo_path ? (
            <div style={{ position: "relative", width: "100%", aspectRatio: String(ratio), touchAction: "manipulation" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={crag.photo_path}
                alt={`${crag.name} wall`}
                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" }}
                onLoad={(e) => { const i = e.currentTarget; if (i.naturalHeight) setRatio(i.naturalWidth / i.naturalHeight); }}
              />
              <svg viewBox={`0 0 ${VW} ${VH}`} onPointerDown={tap} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", cursor: "crosshair" }} role="img" aria-label={`Drawing area. ${line.length} line points, ${boltPts.length} bolts.`}>
                {others.map((o) => <path key={o.id} d={path(o.line!)} fill="none" stroke="#ffffff" strokeOpacity={0.55} strokeWidth={4} strokeDasharray="10 8" />)}
                {line.length > 1 && <path d={path(line)} fill="none" stroke="var(--ink)" strokeWidth={13} strokeLinejoin="round" strokeLinecap="round" />}
                {line.length > 1 && <path d={path(line)} fill="none" stroke="var(--yellow)" strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />}
                {line.map((p, i) => <circle key={`l${i}`} cx={px(p)[0]} cy={px(p)[1]} r={i === 0 ? 11 : 7} fill={i === 0 ? "var(--yellow)" : "var(--ink)"} stroke="var(--yellow)" strokeWidth={3} />)}
                {boltPts.map((p, i) => <circle key={`b${i}`} cx={px(p)[0]} cy={px(p)[1]} r={8} fill="#ffffff" stroke="var(--ink)" strokeWidth={4} />)}
                {tag && (
                  <g transform={`translate(${px(tag)[0]} ${px(tag)[1]})`}>
                    <rect x={-26} y={-26} width={52} height={52} rx={8} fill="var(--yellow)" stroke="var(--ink)" strokeWidth={4} />
                    <text x={0} y={12} textAnchor="middle" fontSize={34} fontWeight={700} fontFamily="var(--cond)" fill="var(--ink)">{number || "?"}</text>
                  </g>
                )}
              </svg>
            </div>
          ) : (
            <p style={{ color: "var(--white)", padding: 16, margin: 0 }}>This crag has no photo yet. Add one from Routes and scoring to draw lines.</p>
          )}
          {crag.photo_path && (
            <div style={{ padding: "10px 16px 0", display: "flex", flexDirection: "column", gap: 8 }}>
              <div role="radiogroup" aria-label="What a tap adds" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                {MODES.map((m) => (
                  <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className="pill"
                    style={{ background: mode === m.id ? "var(--yellow)" : "var(--white)", color: "var(--ink)", borderColor: mode === m.id ? "var(--yellow)" : "var(--white)" }}
                    onClick={() => setMode(m.id)}>{m.label}</button>
                ))}
              </div>
              <div style={{ color: "var(--on-dark-soft)" }}>{MODES.find((m) => m.id === mode)!.hint}</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <button type="button" className="btn btn-outline-light" disabled={!count} onClick={undo}>Undo last</button>
                <button type="button" className="btn btn-outline-light" disabled={!count} onClick={clear}>Clear {mode === "tag" ? "number" : mode}</button>
              </div>
            </div>
          )}
        </section>

        <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "90px 1fr", gap: 10 }}>
            <label className="field-label">Number<input className="field" inputMode="numeric" value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))} required /></label>
            <label className="field-label">Name<input className="field" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} required /></label>
          </div>

          <fieldset style={{ border: 0, padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            <legend className="field-label" style={{ marginBottom: 6 }}>{pitches.length > 1 ? "Pitch grades, bottom first" : "Grade"}</legend>
            {pitches.map((g, i) => (
              <div key={i} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {pitches.length > 1 && <span style={{ width: 64, fontWeight: 700 }}>Pitch {i + 1}</span>}
                <select className="field" aria-label={pitches.length > 1 ? `Pitch ${i + 1} grade` : "Grade"} value={g} onChange={(e) => setPitches((p) => p.map((x, j) => (j === i ? e.target.value : x)))}>
                  {grades.map((x) => <option key={x} value={x}>{x}</option>)}
                </select>
                {pitches.length > 1 && (
                  <button type="button" className="btn btn-outline" style={{ flex: "none", height: 54 }} aria-label={`Remove pitch ${i + 1}`} onClick={() => setPitches((p) => p.filter((_, j) => j !== i))}>Remove</button>
                )}
              </div>
            ))}
            <button type="button" className="btn btn-outline" style={{ height: 48 }} onClick={() => setPitches((p) => [...p, p[p.length - 1] ?? grades[0]])}>Add a pitch</button>
          </fieldset>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <label className="field-label">Length (m)<input className="field" inputMode="numeric" value={length} onChange={(e) => setLength(e.target.value.replace(/\D/g, ""))} /></label>
            <label className="field-label">Bolts<input className="field" inputMode="numeric" value={bolts} onChange={(e) => setBolts(e.target.value.replace(/\D/g, ""))} /></label>
          </div>

          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="field-label" style={{ marginBottom: 6 }}>Stars</legend>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
              {[0, 1, 2, 3].map((n) => <button key={n} type="button" className="pill" aria-pressed={stars === n} onClick={() => setStars(n)}>{n === 0 ? "None" : "★".repeat(n)}</button>)}
            </div>
          </fieldset>

          <label className="field-label">Note<input className="field" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="Shown under the route" /></label>
          <label className="field-label">Warning<input className="field" value={warning} maxLength={300} onChange={(e) => setWarning(e.target.value)} placeholder="Loose block, wasps, that kind of thing" /></label>

          <label style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 48, fontSize: 18, fontWeight: 700 }}>
            <input type="checkbox" checked={isOpen} onChange={(e) => setIsOpen(e.target.checked)} style={{ width: 28, height: 28 }} />
            Open for logging
          </label>

          {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
          {route && <p className="note-small" style={{ margin: 0 }}>Changing grades rescores every climb on this route. A pitch someone has logged can&apos;t be removed.</p>}
        </div>
        <div className="actionbar">
          <span style={{ fontWeight: 700 }}>{line.length > 1 ? `${line.length} points drawn` : "No line yet"}</span>
          <button type="submit" className="btn btn-ink" disabled={busy}>{busy ? "Saving…" : route ? "Save route" : "Add route"}</button>
        </div>
      </form>
    </main>
  );
}
