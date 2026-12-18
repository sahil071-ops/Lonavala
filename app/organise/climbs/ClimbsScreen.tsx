"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { OrganiserGate } from "@/components/OrganiserGate";
import { Top } from "@/components/Top";
import { OutboxBar } from "@/components/OutboxBar";
import { enqueue, useApp, useFreshOnOpen, type Snapshot } from "@/lib/client/store";
import { computeStandings, routeIndex } from "@/lib/standings";
import { formatPoints } from "@/lib/scoring";
import { checkRemove } from "@/lib/rules";
import { possibleDuplicates } from "@/lib/admin";
import { kolkataDayTime, whoAndHow } from "@/lib/views";
import { newId } from "@/lib/ids";

export function ClimbsScreen() {
  useFreshOnOpen();
  return <OrganiserGate>{(snap) => <ClimbsView snap={snap} />}</OrganiserGate>;
}

const PAGE = 40;

function ClimbsView({ snap }: { snap: Snapshot }) {
  const { state, viewer } = snap;
  const { outbox } = useApp();
  const [teamFilter, setTeamFilter] = useState("");
  const [shown, setShown] = useState(PAGE);

  const rows = useMemo(() => {
    const standings = computeStandings(state);
    const routes = routeIndex(state);
    const dupes = possibleDuplicates(state);
    const name = new Map(state.climbers.map((c) => [c.id, c.id === viewer.id ? "you" : c.name]));
    const team = new Map(state.teams.map((t) => [t.id, t.name]));
    const waiting = new Set(outbox.filter((i) => i.climb_id && i.status !== "refused").map((i) => i.climb_id));
    const now = new Date();
    return [...state.climbs]
      .sort((a, b) => (a.climbed_at < b.climbed_at ? 1 : a.climbed_at > b.climbed_at ? -1 : a.created_at < b.created_at ? 1 : -1))
      .flatMap((c) => {
        const found = routes.get(c.route_id);
        if (!found) return [];
        const multi = found.route.pitches.length > 1;
        const points = c.results.reduce((s, r) => s + (standings.entries.get(`${c.id}:${r.climber_id}`)?.points ?? 0), 0);
        return [{
          climb: c,
          route: found.route,
          crag: found.crag,
          team: c.team_id ? team.get(c.team_id) ?? "No team" : "No team",
          who: whoAndHow(c, state.climbers, viewer.id, multi),
          logged: `Logged by ${name.get(c.logged_by) ?? "someone"}, ${kolkataDayTime.format(new Date(c.climbed_at))}`,
          removed: c.removed_at ? `Removed by ${name.get(c.removed_by ?? "") ?? "someone"}, ${kolkataDayTime.format(new Date(c.removed_at))}` : "",
          points: formatPoints(points),
          dupe: dupes.has(c.id),
          busy: waiting.has(c.id),
          blocked: checkRemove(state, viewer, c, now),
        }];
      });
  }, [state, viewer, outbox]);

  const filtered = teamFilter ? rows.filter((r) => r.climb.team_id === teamFilter) : rows;

  function setRemoved(id: string, routeName: string, removed: boolean) {
    void enqueue({
      client_id: newId(), kind: removed ? "remove" : "restore", url: `/api/climbs/${id}/removed`, method: "POST",
      body: { removed }, climb_id: id, label: `${removed ? "Remove" : "Put back"} ${routeName}`,
    });
  }

  return (
    <main className="screen">
      <Top back="/organise" backLabel="Organise" title="Climbs" sub="Newest first. Nothing is ever deleted." />
      <OutboxBar />
      <div style={{ flex: 1, padding: "8px 16px 16px" }}>
        {state.teams.length > 1 && (
          <label className="field-label" style={{ fontSize: 16, marginBottom: 4 }}>
            Show
            <select className="field" value={teamFilter} onChange={(e) => { setTeamFilter(e.target.value); setShown(PAGE); }}>
              <option value="">Every team ({rows.length})</option>
              {state.teams.map((t) => <option key={t.id} value={t.id}>{t.name} ({rows.filter((r) => r.climb.team_id === t.id).length})</option>)}
            </select>
          </label>
        )}
        {filtered.length === 0 && <p className="muted" style={{ marginTop: 16 }}>Nothing logged yet.</p>}
        {filtered.slice(0, shown).map((r) => {
          const off = !!r.climb.removed_at;
          return (
            <article key={r.climb.id} style={{ padding: "14px 0", borderBottom: "1.5px solid var(--hairline)", display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10 }}>
                <h2 className="cond" style={{ fontSize: 28, lineHeight: 1.05, textDecoration: off ? "line-through" : undefined, color: off ? "var(--grey)" : undefined }}>{r.route.name}</h2>
                <span className="cond" style={{ fontSize: off ? 26 : 30, color: off ? "var(--grey)" : undefined, flex: "none" }}>{off ? "Removed" : r.points}</span>
              </div>
              <div>{r.team}: {r.who}</div>
              <div className="note-small">{r.logged}{r.crag ? ` at ${r.crag.name}` : ""}</div>
              {off && <div className="note-small">{r.removed}</div>}
              {r.climb.note && <div className="note-small">Note: {r.climb.note}</div>}
              {r.dupe && !off && <div style={{ fontWeight: 700 }}>Same climb logged twice? The same people logged this route within 30 minutes.</div>}
              {r.busy ? (
                <div className="note-small" style={{ fontWeight: 700 }}>A change to this climb is waiting to send.</div>
              ) : r.blocked ? (
                <div className="note-small">{r.blocked}</div>
              ) : (
                <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
                  {!off && <Link href={`/log?route=${r.route.id}&edit=${r.climb.id}&from=fix`} className="btn btn-outline" style={{ minWidth: 72 }}>Edit</Link>}
                  <button className="btn btn-outline" style={{ minWidth: 100 }} onClick={() => setRemoved(r.climb.id, r.route.name, !off)}>{off ? "Put back" : "Remove"}</button>
                </div>
              )}
            </article>
          );
        })}
        {filtered.length > shown && (
          <button className="btn btn-outline" style={{ width: "100%", marginTop: 12, height: 50 }} onClick={() => setShown(shown + PAGE)}>
            Show {Math.min(PAGE, filtered.length - shown)} more
          </button>
        )}
      </div>
    </main>
  );
}
