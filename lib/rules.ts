// Who may log what, and when. Isomorphic, so the phone can explain a refusal
// before sending, but the server checks every request with the same code.
import { validateEntry, type PitchKind, type Style } from "./scoring";
import { forScoring, routeIndex, type Climb, type ClimbResult, type EventState } from "./standings";

export const GRACE_MS = 3 * 3600 * 1000;
const CLOCK_SKEW_MS = 10 * 60 * 1000;

export type Actor = { id: string; role: "climber" | "organiser"; team_id: string | null };

/** Can a climb made at `climbedAt` be logged, edited or removed at `now`? Returns a reason if not. */
export function loggingClosedReason(event: EventState["event"], now: Date, climbedAt: Date, actor: Actor): string | null {
  if (event.locked_at) return "Results are locked. Ask the organiser if something is wrong.";
  if (climbedAt.getTime() > now.getTime() + CLOCK_SKEW_MS) return "That climb is in the future. Check the phone's clock.";
  if (!event.logging_deadline || actor.role === "organiser") return null;
  const deadline = new Date(event.logging_deadline).getTime();
  if (now.getTime() <= deadline) return null;
  if (climbedAt.getTime() <= deadline && now.getTime() <= deadline + GRACE_MS) return null;
  return "Logging has closed.";
}

export function loggingOpen(event: EventState["event"], now: Date): boolean {
  if (event.locked_at) return false;
  if (!event.logging_deadline) return true;
  return now.getTime() <= new Date(event.logging_deadline).getTime();
}

/** What the phone sends for one climber. Pitches are by pitch number order, pitch 1 first. */
export type ResultInput = {
  climber_id: string;
  style?: Style | null;
  laps?: number;
  onsight?: boolean;
  rested?: boolean;
  pitches?: PitchKind[];
};

export type ClimbInput = {
  client_id: string;
  route_id: string;
  climbed_at: string;
  note?: string;
  results: ResultInput[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type Checked = { ok: true; teamId: string | null; results: ClimbResult[]; note: string; climbedAt: string } | { ok: false; status: number; error: string };

/**
 * Check a climb a person wants to log or save. `existing` is the climb being edited.
 */
export function checkClimb(state: EventState, actor: Actor, input: unknown, now: Date, existing?: Climb): Checked {
  const bad = (error: string, status = 400): Checked => ({ ok: false, status, error });
  if (!input || typeof input !== "object") return bad("Nothing to save");
  const body = input as Partial<ClimbInput>;
  if (!existing && (typeof body.client_id !== "string" || !UUID.test(body.client_id))) return bad("Missing client id");
  const routeId = existing ? existing.route_id : body.route_id;
  const found = typeof routeId === "string" ? routeIndex(state).get(routeId) : undefined;
  if (!found) return bad("Unknown route");
  const { route, crag } = found;
  if (!existing && !route.is_open) return bad("This route is closed");

  const climbedAt = existing ? new Date(existing.climbed_at) : new Date(String(body.climbed_at));
  if (Number.isNaN(climbedAt.getTime())) return bad("Bad time");
  const closed = loggingClosedReason(state.event, now, climbedAt, actor);
  if (closed) return bad(closed, 409);

  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : existing?.note ?? "";
  if (!Array.isArray(body.results) || body.results.length === 0) return bad("Pick who climbed it");
  if (body.results.length > 12) return bad("Too many climbers");

  const climbers = new Map(state.climbers.map((c) => [c.id, c]));
  const seen = new Set<string>();
  const results: ClimbResult[] = [];
  let teamId: string | null | undefined;
  for (const r of body.results) {
    const c = climbers.get(r?.climber_id);
    if (!c) return bad("Unknown climber");
    if (seen.has(c.id)) return bad("A climber is listed twice");
    seen.add(c.id);
    if (teamId === undefined) teamId = c.team_id;
    if (c.team_id !== teamId) return bad("Everyone on one climb must be on the same team");

    const multi = route.pitches.length > 1;
    const entry = multi
      ? { pitches: r.pitches }
      : { style: r.style ?? undefined, laps: r.laps ?? 1, onsight: !!r.onsight, rested: !!r.rested };
    const err = validateEntry(forScoring(route, crag), entry);
    if (err) return bad(`${c.name}: ${err}`);
    results.push(
      multi
        ? {
            climber_id: c.id, laps: 1, style: null, onsight: false, rested: false,
            pitches: route.pitches.flatMap((p, i) => (r.pitches![i] === "none" ? [] : [{ pitch_id: p.id, kind: r.pitches![i] as Exclude<PitchKind, "none"> }])),
          }
        : { climber_id: c.id, laps: entry.laps!, style: entry.style!, onsight: entry.style === "lead" && !!r.onsight, rested: entry.style === "toprope" && !!r.rested, pitches: [] },
    );
  }

  const team = teamId ?? null;
  if (actor.role !== "organiser") {
    if (team !== actor.team_id) return bad("You can only log climbs for your own team", 403);
    if (team === null && results.some((r) => r.climber_id !== actor.id)) return bad("You can only log your own climbs", 403);
    if (existing && existing.team_id !== actor.team_id) return bad("You can only change your own team's climbs", 403);
    if (existing && existing.team_id === null && existing.logged_by !== actor.id) return bad("You can only change your own climbs", 403);
  }
  if (existing && existing.team_id !== team) return bad("A climb can't move to another team");

  return { ok: true, teamId: team, results, note, climbedAt: climbedAt.toISOString() };
}

/** May this person remove or put back this climb? */
export function checkRemove(state: EventState, actor: Actor, climb: Climb, now: Date): string | null {
  if (actor.role !== "organiser") {
    if (climb.team_id !== actor.team_id) return "You can only change your own team's climbs";
    if (climb.team_id === null && climb.logged_by !== actor.id) return "You can only change your own climbs";
  }
  return loggingClosedReason(state.event, now, new Date(climb.climbed_at), actor);
}

export const BASE_CAMP = "Base camp";

/** Places a team can check in at: every crag, then base camp. */
export function checkinPlaces(state: Pick<EventState, "crags">): string[] {
  return [...state.crags.map((c) => c.name), BASE_CAMP];
}

export type CheckinInput = { client_id: string; team_id: string; place: string; direction: "arrived" | "left"; note?: string; at?: string };

export type CheckedCheckin = { ok: true; value: Required<CheckinInput> } | { ok: false; status: number; error: string };

/** Check-ins never affect the score, so they're allowed whatever the deadline or lock. */
export function checkCheckin(state: EventState, actor: Actor, input: unknown, now: Date): CheckedCheckin {
  const bad = (error: string, status = 400): CheckedCheckin => ({ ok: false, status, error });
  const b = (input ?? {}) as Partial<CheckinInput>;
  if (typeof b.client_id !== "string" || !UUID.test(b.client_id)) return bad("Missing client id");
  if (!state.teams.some((t) => t.id === b.team_id)) return bad("Unknown team");
  if (actor.role !== "organiser" && b.team_id !== actor.team_id) return bad("You can only check in your own team", 403);
  const place = typeof b.place === "string" ? b.place.trim() : "";
  if (!place || place.length > 60) return bad("Pick a place");
  if (b.direction !== "arrived" && b.direction !== "left") return bad("Say whether you arrived or left");
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 140) : "";
  // The phone's time, so a check-in sent late keeps its real time. Never in the future.
  let at = b.at ? new Date(b.at) : now;
  if (Number.isNaN(at.getTime()) || at > now) at = now;
  return { ok: true, value: { client_id: b.client_id, team_id: b.team_id!, place, direction: b.direction, note, at: at.toISOString() } };
}
