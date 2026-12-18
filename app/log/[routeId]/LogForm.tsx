"use client";
import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BackIcon } from "@/components/Icons";
import { formatPoints, type PitchKind, type ScoringConfig, type Style } from "@/lib/scoring";
import type { Climb, ClimbResult, Climber, Crag } from "@/lib/standings";
import type { ResultInput } from "@/lib/rules";
import { newId } from "@/lib/ids";
import { previewPoints } from "./preview";

export type LogProps = {
  viewerId: string;
  scoring: ScoringConfig;
  crag: Crag;
  team: Climber[];
  climbs: Climb[];
  editing: Climb | null;
  grade: string;
  closed: string | null;
};

type Single = { style?: Style; extra?: boolean };

export function LogForm(p: LogProps) {
  const route = p.crag.routes[0];
  const multi = route.pitches.length > 1;
  const router = useRouter();
  const clientId = useRef(newId());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Single-pitch state
  const [laps, setLaps] = useState(() => (p.editing ? Math.max(...p.editing.results.map((r) => r.laps)) : 1));
  const [single, setSingle] = useState<Record<string, Single>>(() => {
    if (p.editing) {
      return Object.fromEntries(p.editing.results.map((r) => [r.climber_id, { style: r.style ?? undefined, extra: r.style === "lead" ? r.onsight : r.rested }]));
    }
    return { [p.viewerId]: { style: "lead" } };
  });

  // Multi-pitch state: climber -> kind per pitch, pitch 1 first
  const empty = () => route.pitches.map(() => "none" as PitchKind);
  const [cells, setCells] = useState<Record<string, PitchKind[]>>(() => {
    const out: Record<string, PitchKind[]> = Object.fromEntries(p.team.map((c) => [c.id, empty()]));
    for (const r of p.editing?.results ?? []) {
      const kinds = new Map(r.pitches.map((x) => [x.pitch_id, x.kind]));
      out[r.climber_id] = route.pitches.map((pt) => kinds.get(pt.id) ?? "none");
    }
    return out;
  });
  const [brush, setBrush] = useState<PitchKind>("led");

  const inputs: ResultInput[] = useMemo(() => {
    if (multi) {
      return p.team.filter((c) => cells[c.id]?.some((k) => k !== "none")).map((c) => ({ climber_id: c.id, pitches: cells[c.id] }));
    }
    return p.team
      .filter((c) => single[c.id]?.style)
      .map((c) => {
        const s = single[c.id];
        return { climber_id: c.id, style: s.style, laps, onsight: s.style === "lead" && !!s.extra, rested: s.style === "toprope" && !!s.extra };
      });
  }, [multi, p.team, cells, single, laps]);

  const preview = useMemo(() => {
    const draft: ClimbResult[] = inputs.map((r) => ({
      climber_id: r.climber_id,
      laps: r.laps ?? 1,
      style: r.style ?? null,
      onsight: !!r.onsight,
      rested: !!r.rested,
      pitches: multi ? route.pitches.flatMap((pt, i) => (r.pitches![i] === "none" ? [] : [{ pitch_id: pt.id, kind: r.pitches![i] as Exclude<PitchKind, "none"> }])) : [],
    }));
    return previewPoints(p.scoring, p.crag, p.team, p.climbs, draft, p.editing);
  }, [inputs, multi, route.pitches, p.scoring, p.crag, p.team, p.climbs, p.editing]);

  const total = inputs.reduce((a, r) => a + (preview.get(r.climber_id)?.points ?? 0), 0);

  async function submit() {
    if (!inputs.length) {
      setError(multi ? "Tap at least one pitch." : "Pick lead or top-rope for someone.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = p.editing
        ? await fetch(`/api/climbs/${p.editing.id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ results: inputs }) })
        : await fetch("/api/climbs", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ client_id: clientId.current, route_id: route.id, climbed_at: new Date().toISOString(), results: inputs }),
          });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Couldn't save. Try again.");
      router.push(p.editing ? "/me" : `/logged/${body.id}`);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "No signal. Nothing was saved. Try again.");
      setBusy(false);
    }
  }

  const backHref = `/?crag=${p.crag.slug}&route=${route.number}`;

  return (
    <main className="screen">
      <div className="top" style={{ paddingTop: 8, gap: multi ? 6 : 8 }}>
        <Link href={p.editing ? "/me" : backHref} className="back"><BackIcon />{p.editing ? "Back to my climbs" : "Back to the wall"}</Link>
        {multi ? (
          <>
            <h1 className="cond" style={{ fontSize: 40, lineHeight: 0.95 }}>{route.name}</h1>
            {route.warning && <div style={{ color: "var(--on-dark-soft)" }}>{route.warning}</div>}
          </>
        ) : (
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
            <h1 className="cond" style={{ fontSize: 44, lineHeight: 0.95 }}>{route.name}</h1>
            <span className="cond" style={{ fontSize: 36, lineHeight: 1 }}>{p.grade}</span>
          </div>
        )}
      </div>

      <div style={{ flex: 1, padding: multi ? "12px 16px 16px" : "14px 16px 16px", display: "flex", flexDirection: "column", gap: multi ? 10 : 12 }}>
        {p.closed && <p className="error" style={{ margin: 0 }}>{p.closed}</p>}
        {multi ? (
          <Pitches {...p} cells={cells} setCells={setCells} brush={brush} setBrush={setBrush} preview={preview} />
        ) : (
          <>
            <h2 style={{ fontSize: 18 }}>Who climbed it, and how?</h2>
            {p.team.map((c) => {
              const s = single[c.id] ?? {};
              const set = (v: Single) => setSingle({ ...single, [c.id]: v });
              const pv = preview.get(c.id);
              return (
                <div key={c.id} style={{ display: "flex", flexDirection: "column", gap: 6, paddingBottom: 12, borderBottom: "1.5px solid var(--hairline)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 18, fontWeight: 700, lineHeight: 1.2 }}>
                    <span>{c.id === p.viewerId ? "You" : c.name}</span>
                    <span>{s.style ? formatPoints(pv?.points ?? 0) : ""}</span>
                  </div>
                  <div role="group" aria-label={`How ${c.id === p.viewerId ? "you" : c.name} climbed it`} style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                    <button className="pill" aria-pressed={s.style === "lead"} onClick={() => set(s.style === "lead" ? {} : { style: "lead" })}>Lead</button>
                    <button className="pill" aria-pressed={s.style === "toprope"} onClick={() => set(s.style === "toprope" ? {} : { style: "toprope" })}>Top-rope</button>
                    <button className="pill" aria-pressed={!!s.extra} disabled={!s.style} onClick={() => set({ ...s, extra: !s.extra })}>
                      {s.style === "toprope" ? "One rest" : "Onsight"}
                    </button>
                  </div>
                  {s.style && pv?.notes.map((n) => <div key={n} className="note-small">{n}</div>)}
                </div>
              );
            })}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 18, fontWeight: 700 }}>Times done</div>
                <div style={{ fontSize: 15, color: "var(--grey)" }}>Up to {p.scoring.lapCap} laps score</div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <button onClick={() => setLaps(Math.max(1, laps - 1))} aria-label="One lap fewer" style={stepper}>−</button>
                <span className="cond" aria-live="polite" style={{ width: 44, textAlign: "center", fontSize: 32 }}>{laps}</span>
                <button onClick={() => setLaps(Math.min(3, laps + 1))} aria-label="One lap more" style={stepper}>+</button>
              </div>
            </div>
            <p className="note-small" style={{ margin: 0 }}>A lead with a fall or a hang isn&apos;t logged until you do it clean.</p>
          </>
        )}
        {error && <p role="alert" className="error" style={{ margin: 0 }}>{error}</p>}
      </div>

      <div className="actionbar">
        <div>
          <div className="cond" style={{ fontSize: multi ? 46 : 50, lineHeight: 0.85 }}>{formatPoints(total)}</div>
          <div style={{ fontSize: 15, fontWeight: 600, marginTop: 6 }}>points for the team</div>
        </div>
        <button className="btn btn-ink" onClick={submit} disabled={busy || !!p.closed}>
          {busy ? "Saving…" : p.editing ? "Save changes" : "Log climb"}
        </button>
      </div>
    </main>
  );
}

const stepper: React.CSSProperties = { width: 48, height: 48, border: "2px solid var(--ink)", borderRadius: 10, background: "var(--white)", fontSize: 26, fontWeight: 700, lineHeight: 1 };

const KIND: Record<Exclude<PitchKind, "none">, { label: string; bg: string; fg: string }> = {
  led: { label: "Led", bg: "#14171a", fg: "#ffffff" },
  onsight: { label: "Onsight", bg: "#2349e0", fg: "#ffffff" },
  followed: { label: "Followed", bg: "#c9d0d6", fg: "#14171a" },
  rest: { label: "One rest", bg: "#ffffff", fg: "#14171a" },
  gear: { label: "On gear", bg: "#ffe3d6", fg: "#14171a" },
};

function Pitches(p: LogProps & {
  cells: Record<string, PitchKind[]>;
  setCells: (c: Record<string, PitchKind[]>) => void;
  brush: PitchKind;
  setBrush: (b: PitchKind) => void;
  preview: Map<string, { points: number; notes: string[] }>;
}) {
  const route = p.crag.routes[0];
  const cols = `62px repeat(${p.team.length}, minmax(64px, 1fr))`;
  const name = (c: Climber) => (c.id === p.viewerId ? "You" : c.name);
  const brushes: PitchKind[] = ["led", "onsight", "followed", "rest", "gear", "none"];

  function swap() {
    const [a, b] = p.team;
    if (!a) return;
    const next = { ...p.cells };
    next[a.id] = route.pitches.map((_, i) => (i % 2 ? "followed" : "led"));
    if (b) next[b.id] = route.pitches.map((_, i) => (i % 2 ? "led" : "followed"));
    p.setCells(next);
  }

  const notes = [...new Set([...p.preview.values()].flatMap((v) => v.notes))];

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <h2 style={{ fontSize: 18 }}>Pick how, then tap pitches</h2>
        {p.team.length > 0 && <button className="btn btn-outline" onClick={swap}>Swap leads</button>}
      </div>
      <div role="group" aria-label="How" style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
        {brushes.map((k) => (
          <button key={k} onClick={() => p.setBrush(k)} aria-pressed={p.brush === k}
            style={{ height: 44, padding: "0 8px", borderRadius: 10, border: "2px solid var(--ink)", fontSize: 16, fontWeight: 700, background: p.brush === k ? "var(--yellow)" : "var(--white)", color: "var(--ink)" }}>
            {k === "none" ? "Clear" : KIND[k].label}
          </button>
        ))}
      </div>
      <div style={{ overflowX: "auto", margin: "0 -16px", padding: "0 16px" }}>
        <div style={{ display: "grid", gridTemplateColumns: cols, gap: 5, alignItems: "end", fontSize: 16, fontWeight: 700, marginBottom: 5 }}>
          <span />
          {p.team.map((c) => <span key={c.id} style={{ textAlign: "center", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name(c)}</span>)}
        </div>
        {[...route.pitches].reverse().map((pt) => {
          const i = pt.number - 1;
          return (
            <div key={pt.id} style={{ display: "grid", gridTemplateColumns: cols, gap: 5, alignItems: "center", marginBottom: 5 }}>
              <div style={{ lineHeight: 1 }}>
                <div className="cond" style={{ fontSize: 22 }}>P{pt.number}</div>
                <div style={{ fontSize: 15, color: "var(--grey)" }}>{pt.grade}</div>
              </div>
              {p.team.map((c) => {
                const k = p.cells[c.id]?.[i] ?? "none";
                const look = k === "none" ? null : KIND[k];
                return (
                  <button key={c.id}
                    aria-label={`${name(c)}, pitch ${pt.number}, ${look ? look.label : "not climbed"}`}
                    onClick={() => {
                      const row = [...(p.cells[c.id] ?? route.pitches.map(() => "none" as PitchKind))];
                      row[i] = row[i] === p.brush ? "none" : p.brush;
                      p.setCells({ ...p.cells, [c.id]: row });
                    }}
                    style={{ height: 48, padding: 0, border: `2px solid ${look ? "#14171a" : "#aeb6bd"}`, borderRadius: 10, fontSize: 14, fontWeight: 700, background: look?.bg ?? "#ffffff", color: look?.fg ?? "#14171a" }}>
                    {look?.label ?? ""}
                  </button>
                );
              })}
            </div>
          );
        })}
        <div style={{ display: "grid", gridTemplateColumns: cols, gap: 5, alignItems: "baseline" }}>
          <span style={{ fontSize: 15, color: "var(--grey)" }}>Points</span>
          {p.team.map((c) => {
            const pts = p.preview.get(c.id)?.points ?? 0;
            const any = p.cells[c.id]?.some((k) => k !== "none");
            return <span key={c.id} className="cond" style={{ textAlign: "center", fontSize: 24 }}>{any ? formatPoints(pts) : "–"}</span>;
          })}
        </div>
      </div>
      {notes.map((n) => <p key={n} className="note-small" style={{ margin: 0 }}>{n}</p>)}
      <p className="note-small" style={{ margin: 0 }}>Led and onsight are clean leads. On gear means you pulled on draws: 0 points, but it counts as a pitch.</p>
    </>
  );
}
