import { notFound, redirect } from "next/navigation";
import { requireViewer } from "@/lib/server/auth";
import { loadState } from "@/lib/server/state";
import { hardestGrade, routeIndex } from "@/lib/standings";
import { loggingClosedReason } from "@/lib/rules";
import { NoEvent } from "@/components/NoEvent";
import { LogForm, type LogProps } from "./LogForm";

export default async function LogPage({ params, searchParams }: { params: Promise<{ routeId: string }>; searchParams: Promise<{ edit?: string }> }) {
  const viewer = await requireViewer();
  const state = await loadState();
  if (!state) return <NoEvent />;
  const { routeId } = await params;
  const { edit } = await searchParams;
  const found = routeIndex(state).get(routeId);
  if (!found) notFound();
  const { route, crag } = found;

  const editing = edit ? state.climbs.find((c) => c.id === edit && c.route_id === routeId) : undefined;
  if (edit && !editing) notFound();

  // The people you can log for: you, then your teammates. Editing keeps the climb's own team.
  const teamId = editing ? editing.team_id : viewer.team_id;
  const team = state.climbers
    .filter((c) => (teamId ? c.team_id === teamId : c.id === viewer.id))
    .sort((a, b) => (a.id === viewer.id ? -1 : b.id === viewer.id ? 1 : a.name.localeCompare(b.name)));
  const ids = new Set(team.map((c) => c.id));
  if (editing && viewer.role !== "organiser" && editing.team_id !== viewer.team_id) redirect("/me");

  const closed = loggingClosedReason(state.event, new Date(), editing ? new Date(editing.climbed_at) : new Date(), viewer)
    ?? (!editing && !route.is_open ? "This route is closed. You can read it but not log it." : null);

  const props: LogProps = {
    viewerId: viewer.id,
    scoring: state.event.scoring,
    crag: { ...crag, routes: [route] },
    team: team.map((c) => ({ id: c.id, name: c.name, role: c.role, team_id: c.team_id })),
    // Climbs these people already have on this route, so the preview applies the cap and onsight rules.
    climbs: state.climbs.filter((c) => c.route_id === route.id && c.results.some((r) => ids.has(r.climber_id))),
    editing: editing ?? null,
    grade: hardestGrade(state.event.scoring, route),
    closed,
  };
  return <LogForm {...props} />;
}
