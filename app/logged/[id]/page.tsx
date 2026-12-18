import { notFound } from "next/navigation";
import { requireViewer } from "@/lib/server/auth";
import { loadState } from "@/lib/server/state";
import { computeStandings, hardestGrade, openRouteCount, routeIndex, type Climb, type Climber } from "@/lib/standings";
import { formatPoints, round2 } from "@/lib/scoring";
import { rankMessage } from "@/lib/messages";
import { fitLine, toPath } from "@/lib/line";
import { NoEvent } from "@/components/NoEvent";
import { LoggedActions } from "./LoggedActions";

function describe(climb: Climb, climbers: Map<string, Climber>, viewerId: string, multi: boolean): string {
  const who = (id: string) => (id === viewerId ? "you" : climbers.get(id)?.name ?? "someone");
  const list = (ids: string[]) => (ids.length <= 1 ? ids.map(who).join("") : ids.slice(0, -1).map(who).join(", ") + " and " + who(ids[ids.length - 1]));
  if (multi) {
    const n = Math.max(...climb.results.map((r) => r.pitches.length));
    return `${n} ${n === 1 ? "pitch" : "pitches"} by ${list(climb.results.map((r) => r.climber_id))}`;
  }
  const groups: [string, string[]][] = [
    ["onsighted", climb.results.filter((r) => r.style === "lead" && r.onsight).map((r) => r.climber_id)],
    ["led", climb.results.filter((r) => r.style === "lead" && !r.onsight).map((r) => r.climber_id)],
    ["top-roped", climb.results.filter((r) => r.style === "toprope").map((r) => r.climber_id)],
  ];
  const laps = Math.max(...climb.results.map((r) => r.laps));
  return groups.filter(([, ids]) => ids.length).map(([verb, ids]) => `${verb} by ${list(ids)}`).join(", ") + (laps > 1 ? `, ${laps} laps` : "");
}

export default async function LoggedPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  const state = await loadState();
  if (!state) return <NoEvent />;
  const { id } = await params;
  const climb = state.climbs.find((c) => c.id === id);
  if (!climb) notFound();
  const { route, crag } = routeIndex(state).get(climb.route_id)!;
  const climbers = new Map(state.climbers.map((c) => [c.id, c]));
  const multi = route.pitches.length > 1;

  const before = computeStandings(state, { exclude: climb.id });
  const after = computeStandings(state);
  const pts = (s: typeof after, cid: string) => s.climbers.find((c) => c.id === cid)?.points ?? 0;
  const gained = round2(climb.results.reduce((a, r) => a + pts(after, r.climber_id) - pts(before, r.climber_id), 0));

  // Whose progress to describe: you if you climbed it, otherwise the first climber on it.
  const focusId = climb.results.some((r) => r.climber_id === viewer.id) ? viewer.id : climb.results[0]?.climber_id;
  const you = focusId === viewer.id;

  const { headline, body } = rankMessage({
    before, after, focusId, you, viewerId: viewer.id, teamId: climb.team_id,
    focusName: climbers.get(focusId)?.name ?? "",
  });

  const doneCount = after.climbers.find((c) => c.id === viewer.id)?.routesDone ?? 0;
  const total = openRouteCount(state);
  const art = toPath(fitLine(route.line, { x: 250, y: 30, w: 120, h: 450 }));
  const desc = `${multi ? hardestGrade(state.event.scoring, route) : route.pitches[0]?.grade}, ${describe(climb, climbers, viewer.id, multi)}`;

  return (
    <main className="screen yellow">
      <div style={{ position: "relative", flex: "none", height: "min(520px, 58dvh)", overflow: "hidden" }}>
        <svg aria-hidden="true" viewBox="0 0 390 520" preserveAspectRatio="xMaxYMid meet" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", fill: "none", strokeLinecap: "round", strokeLinejoin: "round" }}>
          <path d={art} stroke="#14171a" strokeWidth="16" />
        </svg>
        <div style={{ position: "absolute", left: 20, top: 28, right: 20 }}>
          <div style={{ fontSize: 19, fontWeight: 700 }}>{climb.removed_at ? "Climb removed" : "Climb logged"}</div>
          <div className="cond" style={{ marginLeft: -6, fontSize: "min(200px, 24dvh)", lineHeight: 0.86, letterSpacing: -4, textDecoration: climb.removed_at ? "line-through" : undefined }}>
            +{formatPoints(climb.removed_at ? 0 : gained)}
          </div>
          <h1 className="cond" style={{ margin: "14px 0 0", fontSize: 44, lineHeight: 0.95, maxWidth: 260 }}>{route.name}</h1>
          <div style={{ marginTop: 6, fontSize: 18, fontWeight: 600, maxWidth: 250 }}>{desc}</div>
        </div>
        <div style={{ position: "absolute", left: 20, bottom: 16, fontSize: 16, fontWeight: 600 }}>{doneCount} of {total} routes done</div>
      </div>
      <div style={{ flex: 1, background: "var(--ink)", color: "var(--white)", padding: "22px 20px calc(20px + env(safe-area-inset-bottom))", display: "flex", flexDirection: "column", gap: 14 }}>
        {climb.removed_at ? (
          <div className="cond" style={{ fontSize: 34, lineHeight: 1 }}>Undone. It no longer counts.</div>
        ) : (
          <div>
            <div className="cond" style={{ fontSize: 34, lineHeight: 1 }}>{headline}</div>
            <div style={{ marginTop: 6, fontSize: 17, lineHeight: 1.4 }}>{body}</div>
          </div>
        )}
        <LoggedActions
          climbId={climb.id}
          removed={!!climb.removed_at}
          logHref={`/log/${route.id}`}
          share={{ points: formatPoints(gained), route: route.name, desc, done: `${doneCount} of ${total} routes done`, line: route.line }}
        />
      </div>
    </main>
  );
}
