// Checks and builders for the organiser screens. Pure, so they're tested directly.
import type { ScoringConfig } from "./scoring";
import { computeStandings, routeIndex, type EventState, type Point } from "./standings";
import { formatPoints } from "./scoring";

type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = <T,>(error: string): Result<T> => ({ ok: false, error });

const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);

/** A new scoring table. Every grade a route uses must stay in it. */
export function checkScoring(input: unknown, usedGrades: Set<string>): Result<ScoringConfig> {
  const s = input as Partial<ScoringConfig> | null;
  if (!s || typeof s !== "object" || !s.grades || typeof s.grades !== "object") return fail("Missing the grade table");
  const grades: ScoringConfig["grades"] = {};
  for (const [rawGrade, g] of Object.entries(s.grades)) {
    const grade = rawGrade.trim();
    if (!grade || grade.length > 12) return fail("Grades need a name of up to 12 characters");
    const lead = num(g?.lead), topRope = num(g?.topRope), onsightLead = num(g?.onsightLead);
    if (![lead, topRope, onsightLead].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000)) return fail(`Points for ${grade} must be numbers from 0 to 1000`);
    grades[grade] = { lead, topRope, onsightLead };
  }
  for (const g of usedGrades) if (!grades[g]) return fail(`${g} is used by a route, so it has to stay`);
  const pm = Array.isArray(s.pitchMultipliers) ? s.pitchMultipliers.map(num) : [];
  if (!pm.length || pm.length > 20 || !pm.every((n) => Number.isFinite(n) && n > 0 && n <= 10)) return fail("Pitch multipliers must be numbers above 0");
  const restFactor = num(s.restFactor);
  if (!Number.isFinite(restFactor) || restFactor < 0 || restFactor > 1) return fail("The rest factor must be from 0 to 1");
  const lapCap = num(s.lapCap);
  if (!Number.isInteger(lapCap) || lapCap < 1 || lapCap > 10) return fail("The cap must be a whole number from 1 to 10");
  return { ok: true, value: { grades, pitchMultipliers: pm, restFactor, lapCap } };
}

export type RouteFields = {
  id?: string;
  crag_id?: string;
  number?: number;
  name?: string;
  length_m?: number | null;
  bolts?: number | null;
  stars?: number;
  note?: string;
  warning?: string;
  is_open?: boolean;
  pitches?: string[];
  line?: Point[] | null;
  bolt_points?: Point[] | null;
  tag?: Point | null;
};

function points(v: unknown, max: number): Point[] | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (!Array.isArray(v) || v.length > max) return undefined;
  const out: Point[] = [];
  for (const p of v) {
    if (!Array.isArray(p) || p.length !== 2) return undefined;
    const [x, y] = p.map(num);
    if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return undefined;
    out.push([Math.round(x * 10000) / 10000, Math.round(y * 10000) / 10000]);
  }
  return out;
}

/** Fields for a new route, or the ones being changed. Only the fields given are checked. */
export function checkRoute(input: unknown, state: EventState, creating: boolean): Result<RouteFields> {
  const b = (input ?? {}) as Record<string, unknown>;
  const out: RouteFields = {};
  const has = (k: string) => k in b;
  const existing = !creating ? routeIndex(state).get(String(b.id)) : undefined;
  if (!creating && !existing) return fail("Unknown route");
  const cragId = creating ? String(b.crag_id ?? "") : existing!.crag.id;
  const crag = state.crags.find((c) => c.id === cragId);
  if (!crag) return fail("Unknown crag");
  if (creating) out.crag_id = cragId;
  else out.id = existing!.route.id;

  if (creating || has("name")) {
    const name = typeof b.name === "string" ? b.name.trim() : "";
    if (!name || name.length > 80) return fail("Give the route a name");
    out.name = name;
  }
  if (creating || has("number")) {
    const n = num(b.number);
    if (!Number.isInteger(n) || n < 1 || n > 999) return fail("The number must be a whole number");
    if (crag.routes.some((r) => r.number === n && r.id !== out.id)) return fail(`${crag.name} already has a route ${n}`);
    out.number = n;
  }
  for (const k of ["length_m", "bolts"] as const) {
    if (!has(k)) continue;
    if (b[k] === null || b[k] === "") out[k] = null;
    else {
      const n = num(b[k]);
      if (!Number.isInteger(n) || n < 0 || n > 2000) return fail(`${k === "bolts" ? "Bolts" : "Length"} must be a whole number`);
      out[k] = n;
    }
  }
  if (has("stars")) {
    const n = num(b.stars);
    if (!Number.isInteger(n) || n < 0 || n > 3) return fail("Stars are 0 to 3");
    out.stars = n;
  }
  for (const k of ["note", "warning"] as const) {
    if (!has(k)) continue;
    if (typeof b[k] !== "string" || (b[k] as string).length > 300) return fail(`The ${k} is too long`);
    out[k] = (b[k] as string).trim();
  }
  if (has("is_open")) {
    if (typeof b.is_open !== "boolean") return fail("Open must be true or false");
    out.is_open = b.is_open;
  }
  if (creating || has("pitches")) {
    const p = Array.isArray(b.pitches) ? b.pitches.map((g) => String(g).trim()) : [];
    if (!p.length || p.length > 30) return fail("A route needs at least one pitch");
    const unknown = p.find((g) => !state.event.scoring.grades[g]);
    if (unknown) return fail(`${unknown || "That"} isn't in the points per grade table`);
    out.pitches = p;
  }
  for (const [k, max] of [["line", 200], ["bolt_points", 200]] as const) {
    if (!has(k)) continue;
    const v = points(b[k], max);
    if (v === undefined) return fail("Line points must be pairs of numbers from 0 to 1");
    out[k] = v && v.length ? v : null;
  }
  if (has("tag")) {
    const v = b.tag === null ? null : points([b.tag], 1);
    if (v === undefined) return fail("The number label must be a pair of numbers from 0 to 1");
    out.tag = v ? v[0] : null;
  }
  return { ok: true, value: out };
}

/** Stop a spreadsheet from running a cell as a formula. */
export function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const ist = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });

/** One row per climber per climb, with the points that count now. */
export function climbsCsv(state: EventState): string {
  const s = computeStandings(state);
  const routes = routeIndex(state);
  const name = new Map(state.climbers.map((c) => [c.id, c.name]));
  const team = new Map(state.teams.map((t) => [t.id, t.name]));
  const header = ["climbed_at_ist", "crag", "route_number", "route", "grades", "team", "climber", "style", "laps", "onsight", "rested", "pitches", "points", "notes", "logged_by", "removed", "climb_id"];
  const rows = [header.join(",")];
  for (const c of [...state.climbs].sort((a, b) => (a.climbed_at < b.climbed_at ? -1 : 1))) {
    const found = routes.get(c.route_id);
    if (!found) continue;
    const { route, crag } = found;
    for (const r of c.results) {
      const e = s.entries.get(`${c.id}:${r.climber_id}`);
      const kinds = new Map(r.pitches.map((p) => [p.pitch_id, p.kind]));
      rows.push([
        ist.format(new Date(c.climbed_at)).replace(",", ""),
        crag.name, route.number, route.name, route.pitches.map((p) => p.grade).join(" "),
        c.team_id ? team.get(c.team_id) : "", name.get(r.climber_id),
        r.style ?? "", route.pitches.length > 1 ? "" : r.laps, r.onsight ? "yes" : "", r.rested ? "yes" : "",
        route.pitches.length > 1 ? route.pitches.map((p) => kinds.get(p.id) ?? "none").join(" ") : "",
        c.removed_at ? 0 : formatPoints(e?.points ?? 0), c.removed_at ? "" : (e?.notes ?? []).join("; "),
        name.get(c.logged_by), c.removed_at ? "yes" : "", c.id,
      ].map(csvCell).join(","));
    }
  }
  return rows.join("\r\n") + "\r\n";
}

/** Everything, plus the scores worked out from it. */
export function exportJson(state: EventState) {
  const s = computeStandings(state);
  return {
    exported_at: new Date().toISOString(),
    ...state,
    standings: {
      teams: s.teams.map(({ id, name, points, routesDone, rank }) => ({ id, name, points, routes_done: routesDone, rank })),
      climbers: s.climbers.map(({ id, name, team_id, points, routesDone, rank }) => ({ id, name, team_id, points, routes_done: routesDone, rank })),
    },
  };
}

/** Grades any route uses. */
export function usedGrades(state: Pick<EventState, "crags">): Set<string> {
  return new Set(state.crags.flatMap((c) => c.routes.flatMap((r) => r.pitches.map((p) => p.grade))));
}

/** Find likely duplicates: same route and same people within 30 minutes, both still counting. */
export function possibleDuplicates(state: EventState): Set<string> {
  const out = new Set<string>();
  const live = state.climbs.filter((c) => !c.removed_at);
  const key = (c: (typeof live)[number]) => c.route_id + "|" + c.results.map((r) => r.climber_id).sort().join(",");
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      if (key(a) === key(b) && Math.abs(new Date(a.climbed_at).getTime() - new Date(b.climbed_at).getTime()) <= 30 * 60 * 1000) {
        // Flag the later one.
        out.add(a.created_at > b.created_at ? a.id : b.id);
      }
    }
  }
  return out;
}
