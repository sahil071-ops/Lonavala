// Turn outbox items into the shapes the screens use. Waiting climbs are only ever
// used for previews and "waiting to send" rows, never as if they were saved.
import type { Climb, ClimbResult, EventState } from "../standings";
import type { ResultInput } from "../rules";
import type { PitchKind } from "../scoring";
import { routeIndex } from "../standings";
import type { OutboxItem } from "./store";

export function resultsFromInput(state: EventState, routeId: string, inputs: ResultInput[]): ClimbResult[] {
  const route = routeIndex(state).get(routeId)?.route;
  if (!route) return [];
  const multi = route.pitches.length > 1;
  return inputs.map((r) => ({
    climber_id: r.climber_id,
    laps: multi ? 1 : r.laps ?? 1,
    style: multi ? null : r.style ?? null,
    onsight: !multi && r.style === "lead" && !!r.onsight,
    rested: !multi && r.style === "toprope" && !!r.rested,
    pitches: multi
      ? route.pitches.flatMap((p, i) => (!r.pitches || r.pitches[i] === "none" ? [] : [{ pitch_id: p.id, kind: r.pitches[i] as Exclude<PitchKind, "none"> }]))
      : [],
  }));
}

/** A waiting "log" item as a climb, for previews. */
export function pendingClimb(state: EventState, item: OutboxItem): Climb | null {
  if (item.kind !== "log") return null;
  const b = item.body as { client_id: string; route_id: string; climbed_at: string; results: ResultInput[] };
  return {
    id: `pending:${b.client_id}`,
    team_id: null,
    route_id: b.route_id,
    logged_by: item.owner,
    climbed_at: b.climbed_at,
    note: "",
    client_id: b.client_id,
    removed_at: null,
    removed_by: null,
    created_at: item.created_at,
    results: resultsFromInput(state, b.route_id, b.results ?? []),
  };
}

export function pendingClimbs(state: EventState, outbox: OutboxItem[]): Climb[] {
  return outbox.filter((i) => i.status !== "refused").map((i) => pendingClimb(state, i)).filter((c): c is Climb => !!c);
}
