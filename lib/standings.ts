// Event data as event_state() returns it, and scores worked out from it.
// Isomorphic: the server uses it for the truth, the phone for previews.
import { leadValue, rankBy, round2, scoreRoute, type Entry, type EntryScore, type PitchKind, type RouteForScoring, type ScoringConfig } from "./scoring";

export type Pitch = { id: string; number: number; grade: string };
export type Point = [number, number];

export type Route = {
  id: string;
  number: number;
  name: string;
  length_m: number | null;
  bolts: number | null;
  stars: number;
  note: string;
  warning: string;
  is_open: boolean;
  line: Point[] | null;
  bolt_points: Point[] | null;
  tag: Point | null;
  pitches: Pitch[];
};

export type Crag = {
  id: string;
  slug: string;
  name: string;
  sort_order: number;
  multiplier: number;
  photo_path: string | null;
  routes: Route[];
};

export type ClimbResult = {
  climber_id: string;
  laps: number;
  style: "lead" | "toprope" | null;
  onsight: boolean;
  rested: boolean;
  pitches: { pitch_id: string; kind: Exclude<PitchKind, "none"> }[];
};

export type Climb = {
  id: string;
  team_id: string | null;
  route_id: string;
  logged_by: string;
  climbed_at: string;
  note: string;
  client_id: string;
  removed_at: string | null;
  removed_by: string | null;
  created_at: string;
  results: ClimbResult[];
};

export type Viewer = { id: string; name: string; role: "climber" | "organiser"; team_id: string | null; event_id: string };

export type Climber = { id: string; name: string; role: "climber" | "organiser"; team_id: string | null };
export type Team = { id: string; name: string };

export type EventInfo = {
  id: string;
  name: string;
  starts_on: string | null;
  ends_on: string | null;
  logging_deadline: string | null;
  locked_at: string | null;
  scoring: ScoringConfig;
};

export type Checkin = {
  id: string;
  team_id: string;
  climber_id: string;
  place: string;
  direction: "arrived" | "left";
  note: string;
  at: string;
  client_id: string;
};

export type EventState = {
  now: string;
  event: EventInfo;
  teams: Team[];
  climbers: Climber[];
  crags: Crag[];
  climbs: Climb[];
  /** Newest first. */
  checkins: Checkin[];
};

export type ClimberStanding = Climber & { points: number; routesDone: number; rank: number };
export type TeamStanding = Team & { points: number; routesDone: number; rank: number; climberIds: string[] };

export type Standings = {
  climbers: ClimberStanding[];
  teams: TeamStanding[];
  /** Scored entry for each climb result, keyed `${climbId}:${climberId}`. */
  entries: Map<string, EntryScore>;
  /** Routes each climber has done (non-removed ascent), any open state. */
  doneRoutes: Map<string, Set<string>>;
  /** Points each climber has on each route, keyed `${climberId}:${routeId}`. */
  routePoints: Map<string, number>;
};

export function routeIndex(state: Pick<EventState, "crags">) {
  const routes = new Map<string, { route: Route; crag: Crag }>();
  for (const crag of state.crags) for (const route of crag.routes) routes.set(route.id, { route, crag });
  return routes;
}

export function forScoring(route: Route, crag: Crag): RouteForScoring {
  return { grades: route.pitches.map((p) => p.grade), multiplier: Number(crag.multiplier) };
}

export function routeLeadValue(config: ScoringConfig, route: Route, crag: Crag): number {
  return leadValue(config, forScoring(route, crag));
}

/** A route's grade for display: the hardest pitch, by lead points. */
export function hardestGrade(config: ScoringConfig, route: Route): string {
  let best = route.pitches[0]?.grade ?? "";
  for (const p of route.pitches) {
    if ((config.grades[p.grade]?.lead ?? 0) > (config.grades[best]?.lead ?? 0)) best = p.grade;
  }
  return best;
}

export function toEntry(climb: Climb, result: ClimbResult, route: Route): Entry {
  const base = { id: climb.id, climbedAt: climb.climbed_at, removed: !!climb.removed_at };
  if (route.pitches.length > 1) {
    const kinds = new Map(result.pitches.map((p) => [p.pitch_id, p.kind]));
    return { ...base, pitches: route.pitches.map((p) => kinds.get(p.id) ?? "none") };
  }
  return { ...base, style: result.style ?? undefined, laps: result.laps, onsight: result.onsight, rested: result.rested };
}

/** Work out every score from the stored climbs. `extra` climbs are added (for previews). */
export function computeStandings(state: EventState, opts: { exclude?: string; extra?: Climb[] } = {}): Standings {
  const config = state.event.scoring;
  const routes = routeIndex(state);
  const climbs = [...state.climbs.filter((c) => c.id !== opts.exclude), ...(opts.extra ?? [])];

  // climber -> route -> entries in time order
  const groups = new Map<string, { climb: Climb; result: ClimbResult }[]>();
  for (const climb of climbs) {
    if (!routes.has(climb.route_id)) continue;
    for (const result of climb.results) {
      const key = `${result.climber_id}:${climb.route_id}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push({ climb, result });
    }
  }

  const entries = new Map<string, EntryScore>();
  const points = new Map<string, number>();
  const routePoints = new Map<string, number>();
  const doneRoutes = new Map<string, Set<string>>();
  const doneOpen = new Map<string, Set<string>>();

  for (const [key, list] of groups) {
    const [climberId, routeId] = key.split(":");
    const { route, crag } = routes.get(routeId)!;
    list.sort((a, b) => (a.climb.climbed_at < b.climb.climbed_at ? -1 : a.climb.climbed_at > b.climb.climbed_at ? 1 : a.climb.created_at < b.climb.created_at ? -1 : 1));
    const scored = scoreRoute(config, forScoring(route, crag), list.map((x) => toEntry(x.climb, x.result, route)));
    list.forEach((x, i) => entries.set(`${x.climb.id}:${climberId}`, scored.entries[i]));
    points.set(climberId, round2((points.get(climberId) ?? 0) + scored.points));
    routePoints.set(key, scored.points);
    if (scored.done) {
      if (!doneRoutes.has(climberId)) doneRoutes.set(climberId, new Set());
      doneRoutes.get(climberId)!.add(routeId);
      if (route.is_open) {
        if (!doneOpen.has(climberId)) doneOpen.set(climberId, new Set());
        doneOpen.get(climberId)!.add(routeId);
      }
    }
  }

  const climberRows = state.climbers.map((c) => ({ ...c, points: points.get(c.id) ?? 0, routesDone: doneOpen.get(c.id)?.size ?? 0 }));
  const rankedClimbers = rankBy(climberRows, (c) => c.points, (c) => c.routesDone);

  const teamRows = state.teams.map((t) => {
    const members = state.climbers.filter((c) => c.team_id === t.id);
    const routesDone = new Set<string>();
    for (const m of members) for (const r of doneOpen.get(m.id) ?? []) routesDone.add(r);
    return {
      ...t,
      climberIds: members.map((m) => m.id),
      points: round2(members.reduce((a, m) => a + (points.get(m.id) ?? 0), 0)),
      routesDone: routesDone.size,
    };
  });
  const rankedTeams = rankBy(teamRows, (t) => t.points, (t) => t.routesDone);

  return { climbers: rankedClimbers, teams: rankedTeams, entries, doneRoutes, routePoints };
}

export function openRouteCount(state: Pick<EventState, "crags">): number {
  return state.crags.reduce((a, c) => a + c.routes.filter((r) => r.is_open).length, 0);
}
