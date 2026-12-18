import { computeStandings, type Climb, type ClimbResult, type Climber, type Crag, type EventState } from "@/lib/standings";
import type { ScoringConfig } from "@/lib/scoring";

/** Points each person would gain from this draft, given what they already have on the route. */
export function previewPoints(scoring: ScoringConfig, crag: Crag, team: Climber[], climbs: Climb[], draft: ClimbResult[], editing: Climb | null) {
  const now = new Date().toISOString();
  const state: EventState = {
    now,
    event: { id: "", name: "", starts_on: null, ends_on: null, logging_deadline: null, locked_at: null, scoring },
    teams: [],
    climbers: team,
    crags: [crag],
    climbs,
    checkins: [],
  };
  const routeId = crag.routes[0].id;
  const before = computeStandings(state, { exclude: editing?.id });
  const draftClimb: Climb = {
    id: "draft",
    team_id: null,
    route_id: routeId,
    logged_by: "",
    climbed_at: editing?.climbed_at ?? now,
    note: "",
    client_id: "",
    removed_at: null,
    removed_by: null,
    created_at: editing?.created_at ?? now,
    results: draft,
  };
  const after = computeStandings(state, { exclude: editing?.id, extra: [draftClimb] });
  const out = new Map<string, { points: number; notes: string[] }>();
  for (const c of team) {
    const key = `${c.id}:${routeId}`;
    const gain = Math.round(((after.routePoints.get(key) ?? 0) - (before.routePoints.get(key) ?? 0)) * 100) / 100;
    out.set(c.id, { points: gain, notes: after.entries.get(`draft:${c.id}`)?.notes ?? [] });
  }
  return out;
}
