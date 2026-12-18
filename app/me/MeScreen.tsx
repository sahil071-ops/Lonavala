"use client";
import { useMemo } from "react";
import Link from "next/link";
import { AppGate } from "@/components/AppGate";
import { Nav } from "@/components/Nav";
import { OutboxBar } from "@/components/OutboxBar";
import { useApp, useFreshOnOpen, type Snapshot } from "@/lib/client/store";
import { pendingClimb } from "@/lib/client/pending";
import { computeStandings, hardestGrade, openRouteCount, routeIndex, routeLeadValue, type Climb } from "@/lib/standings";
import { formatPoints, ordinal } from "@/lib/scoring";
import { checkRemove } from "@/lib/rules";
import { kolkataDayTime } from "@/lib/views";
import { MyClimbs, SignOutButton, type MyClimb } from "./MyClimbs";

export function MeScreen() {
  useFreshOnOpen();
  return <AppGate>{(snap) => <MeView snap={snap} />}</AppGate>;
}

function MeView({ snap }: { snap: Snapshot }) {
  const { outbox } = useApp();
  const { state, viewer } = snap;
  const config = state.event.scoring;

  const view = useMemo(() => {
    const standings = computeStandings(state);
    const me = standings.climbers.find((c) => c.id === viewer.id);
    const done = standings.doneRoutes.get(viewer.id) ?? new Set<string>();
    const routes = routeIndex(state);
    const now = new Date();
    const mineOut = outbox.filter((i) => i.owner === viewer.id);

    const left = state.crags
      .flatMap((c) => c.routes.filter((r) => r.is_open && !done.has(r.id)).map((r) => ({ r, c, v: routeLeadValue(config, r, c) })))
      .sort((a, b) => b.v - a.v)
      .slice(0, 3);

    const describe = (c: Climb) => {
      const { route } = routes.get(c.route_id)!;
      const r = c.results.find((x) => x.climber_id === viewer.id)!;
      const how = route.pitches.length > 1
        ? `${r.pitches.length} of ${route.pitches.length} pitches`
        : [r.style === "lead" ? (r.onsight ? "onsight" : "lead") : r.rested ? "top-rope, one rest" : "top-rope", r.laps > 1 ? `${r.laps} laps` : ""].filter(Boolean).join(", ");
      const others = c.results.filter((x) => x.climber_id !== viewer.id).map((x) => state.climbers.find((p) => p.id === x.climber_id)?.name).filter(Boolean);
      return { route, how, with: others.length ? `with ${others.join(", ")}` : "" };
    };

    const waiting: MyClimb[] = mineOut
      .filter((i) => i.kind === "log")
      .map((i) => ({ item: i, c: pendingClimb(state, i) }))
      .filter((x): x is { item: typeof x.item; c: Climb } => !!x.c && x.c.results.some((r) => r.climber_id === viewer.id) && routes.has(x.c.route_id))
      .map(({ item, c }) => {
        const d = describe(c);
        return {
          key: item.client_id, kind: "waiting" as const, clientId: item.client_id, climbId: null, routeId: d.route.id,
          grade: hardestGrade(config, d.route), name: d.route.name, how: d.how, with: d.with,
          when: kolkataDayTime.format(new Date(c.climbed_at)), points: "",
          notes: [item.status === "refused" ? `Not saved: ${item.error}` : "Waiting to send"], removed: false, locked: null, busy: item.status === "sending",
        };
      });

    const saved: MyClimb[] = state.climbs
      .filter((c) => c.results.some((r) => r.climber_id === viewer.id))
      .sort((a, b) => (a.climbed_at < b.climbed_at ? 1 : -1))
      .map((c) => {
        const d = describe(c);
        const entry = standings.entries.get(`${c.id}:${viewer.id}`);
        const change = mineOut.find((i) => i.climb_id === c.id && i.status !== "refused");
        const notes = c.removed_at ? ["Removed. It doesn't count."] : [...(entry?.notes ?? [])];
        if (change) notes.unshift(change.kind === "remove" ? "Removal waiting to send" : change.kind === "restore" ? "Put back, waiting to send" : "Change waiting to send");
        return {
          key: c.id, kind: "saved" as const, clientId: c.client_id, climbId: c.id, routeId: d.route.id,
          grade: hardestGrade(config, d.route), name: d.route.name, how: d.how, with: d.with,
          when: kolkataDayTime.format(new Date(c.climbed_at)),
          points: c.removed_at ? "0" : formatPoints(entry?.points ?? 0),
          notes, removed: !!c.removed_at, locked: checkRemove(state, viewer, c, now), busy: !!change,
        };
      });

    return { me, done, left, list: [...waiting, ...saved] };
  }, [state, viewer, outbox, config]);

  const { me, done, left, list } = view;

  return (
    <main className="screen">
      <OutboxBar />
      <div style={{ flex: "none", background: "var(--yellow)", padding: "18px 16px 14px", display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
        <h1 className="cond" style={{ display: "flex", alignItems: "baseline", gap: 8, lineHeight: 0.82 }}>
          <span style={{ fontSize: 120, letterSpacing: -2 }}>{me?.routesDone ?? 0}</span>
          <span style={{ fontSize: 40 }}>of {openRouteCount(state)} done</span>
        </h1>
        <div style={{ textAlign: "right" }}>
          <div className="cond" style={{ fontSize: 48, lineHeight: 0.85 }}>{formatPoints(me?.points ?? 0)}</div>
          <div style={{ marginTop: 4, fontWeight: 600 }}>points, {ordinal(me?.rank ?? 1)}</div>
        </div>
      </div>
      <div style={{ flex: 1, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
        <p style={{ margin: 0, fontWeight: 600 }}>Signed in as {viewer.name}</p>
        {viewer.role === "organiser" && (
          <Link href="/organise" style={{ flex: "none", minHeight: 48, padding: "0 14px", border: "2px solid var(--ink)", borderRadius: 10, textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 17, fontWeight: 700 }}>
            <span>Organise the weekend</span><span style={{ fontWeight: 500, color: "var(--grey)" }}>Only you see this</span>
          </Link>
        )}
        {state.crags.map((c) => {
          const open = c.routes.filter((r) => r.is_open);
          const n = open.filter((r) => done.has(r.id)).length;
          return (
            <div key={c.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 17, fontWeight: 700 }}>
                <span>{c.name}</span><span>{n} of {open.length}</span>
              </div>
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                {open.map((r) => (
                  <a key={r.id} href={`/?crag=${c.slug}&route=${r.number}`} aria-label={`${r.number}, ${r.name}, ${done.has(r.id) ? "done" : "to do"}`}
                    style={{ minWidth: 30, height: 34, padding: "0 4px", borderRadius: 6, border: "2px solid var(--ink)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 700, textDecoration: "none", background: done.has(r.id) ? "var(--yellow)" : "var(--white)" }}>
                    {r.number}
                  </a>
                ))}
              </div>
            </div>
          );
        })}
        {left.length > 0 && (
          <div>
            <h2 className="cond" style={{ marginTop: 4, fontSize: 26, lineHeight: 1.1 }}>Biggest points left</h2>
            {left.map(({ r, c, v }) => (
              <a key={r.id} className="row" href={`/?crag=${c.slug}&route=${r.number}`} style={{ textDecoration: "none" }}>
                <span className="cond" style={{ width: 52, fontSize: 22 }}>{hardestGrade(config, r)}</span>
                <span style={{ flex: 1, fontSize: 17, fontWeight: 600 }}>{r.name}{r.pitches.length > 1 && <span className="muted" style={{ fontWeight: 500 }}>, all led</span>}</span>
                <span className="cond" style={{ fontSize: 24 }}>{formatPoints(v)}</span>
              </a>
            ))}
          </div>
        )}
        <div>
          <h2 className="cond" style={{ fontSize: 26, lineHeight: 1.1 }}>Your climbs</h2>
          {list.length === 0 ? <p className="muted">Nothing logged yet. Pick a route on the wall.</p> : <MyClimbs climbs={list} />}
        </div>
        <SignOutButton />
      </div>
      <Nav current="me" />
    </main>
  );
}
