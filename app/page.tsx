import { requireViewer } from "@/lib/server/auth";
import { loadState } from "@/lib/server/state";
import { computeStandings, hardestGrade, routeLeadValue } from "@/lib/standings";
import { loggingOpen } from "@/lib/rules";
import { formatPoints } from "@/lib/scoring";
import { Nav } from "@/components/Nav";
import { NoEvent } from "@/components/NoEvent";
import { Wall, type WallCrag } from "./Wall";

export default async function WallPage({ searchParams }: { searchParams: Promise<{ crag?: string; route?: string }> }) {
  const viewer = await requireViewer();
  const state = await loadState();
  if (!state) return <NoEvent />;
  const standings = computeStandings(state);
  const done = standings.doneRoutes.get(viewer.id) ?? new Set<string>();
  const config = state.event.scoring;

  const crags: WallCrag[] = state.crags.map((c) => ({
    slug: c.slug,
    name: c.name,
    photo: c.photo_path,
    routes: c.routes.map((r) => ({
      id: r.id,
      number: r.number,
      name: r.name,
      grade: hardestGrade(config, r),
      points: formatPoints(routeLeadValue(config, r, c)),
      meta: [
        r.length_m ? `${r.length_m} m` : "",
        r.pitches.length > 1 ? `${r.pitches.length} pitches` : r.bolts ? `${r.bolts} bolts` : "",
      ].filter(Boolean).join(", "),
      warning: r.warning,
      isOpen: r.is_open,
      multi: r.pitches.length > 1,
      line: r.line,
      bolts: r.bolt_points ?? [],
      tag: r.tag,
      done: done.has(r.id),
    })),
  }));

  const sp = await searchParams;
  return (
    <main className="screen wide" style={{ height: "100dvh", minHeight: 0, overflow: "hidden" }}>
      <Wall crags={crags} initialCrag={sp.crag} initialRoute={sp.route ? Number(sp.route) : undefined} loggingOpen={loggingOpen(state.event, new Date())} />
      <Nav current="wall" />
    </main>
  );
}
