// Shared scoring. Pure functions, no I/O: the server uses them as the source of
// truth and the phone uses them to preview points. Rules are in docs/SPEC.md §2.

export type GradePoints = { lead: number; topRope: number; onsightLead: number };

export type ScoringConfig = {
  grades: Record<string, GradePoints>;
  /** Index 0 is the multiplier for 1 pitch climbed; the last entry covers that many or more. */
  pitchMultipliers: number[];
  restFactor: number;
  lapCap: number;
};

export type Style = "lead" | "toprope";
export type PitchKind = "led" | "onsight" | "followed" | "rest" | "gear" | "none";

export const PITCH_KINDS: PitchKind[] = ["led", "onsight", "followed", "rest", "gear", "none"];

/** One climber's part of one logged climb. */
export type Entry = {
  id?: string;
  climbedAt?: string;
  removed?: boolean;
  /** Single-pitch only. */
  style?: Style;
  laps?: number;
  onsight?: boolean;
  rested?: boolean;
  /** Multi-pitch only. Pitch 1 first. */
  pitches?: PitchKind[];
};

export type RouteForScoring = {
  /** Grade of each pitch, pitch 1 first. A single-pitch route has one. */
  grades: string[];
  multiplier: number;
};

export type AscentScore = { points: number; counted: boolean };

export type EntryScore = {
  /** Points this entry adds after the cap. */
  points: number;
  ascents: AscentScore[];
  notes: string[];
};

export type RouteScore = {
  points: number;
  entries: EntryScore[];
  /** At least one ascent that is not removed. */
  done: boolean;
};

export const NOTE_ONSIGHT_IGNORED = "Onsight only counts on your first ascent of a route";
export const NOTE_ONSIGHT_ONE_LAP = "Onsight bonus counts on one lap";
export const NOTE_OVER_CAP = "Over the cap, 0 points";

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** 14 → "14", 14.5 → "14.5", 15.95 → "15.95". */
export function formatPoints(n: number): string {
  return String(round2(n));
}

export function isMultiPitch(route: RouteForScoring): boolean {
  return route.grades.length > 1;
}

function gradePoints(config: ScoringConfig, grade: string): GradePoints {
  return config.grades[grade] ?? { lead: 0, topRope: 0, onsightLead: 0 };
}

export function pitchMultiplier(config: ScoringConfig, pitchesClimbed: number): number {
  if (pitchesClimbed <= 0) return 0;
  const m = config.pitchMultipliers;
  return m[Math.min(pitchesClimbed, m.length) - 1];
}

/** Value of one single-pitch ascent before the crag multiplier. */
function singleAscentRaw(config: ScoringConfig, g: GradePoints, e: Entry, withOnsight: boolean): number {
  if (e.style === "lead") return g.lead + (withOnsight ? g.onsightLead : 0);
  if (e.style === "toprope") return g.topRope * (e.rested ? config.restFactor : 1);
  return 0;
}

function multiAscentRaw(config: ScoringConfig, route: RouteForScoring, pitches: PitchKind[], withOnsight: boolean): number {
  let sum = 0;
  let climbed = 0;
  route.grades.forEach((grade, i) => {
    const kind = pitches[i] ?? "none";
    if (kind === "none") return;
    climbed++;
    const g = gradePoints(config, grade);
    if (kind === "led") sum += g.lead;
    else if (kind === "onsight") sum += g.lead + (withOnsight ? g.onsightLead : 0);
    else if (kind === "followed") sum += g.topRope;
    else if (kind === "rest") sum += g.topRope * config.restFactor;
    // gear: 0 points, still counts as a pitch climbed
  });
  return sum * pitchMultiplier(config, climbed);
}

function hasOnsight(e: Entry): boolean {
  if (e.pitches) return e.pitches.includes("onsight");
  return e.style === "lead" && !!e.onsight;
}

function lapsOf(e: Entry, multi: boolean): number {
  if (multi) return 1;
  return Math.max(1, Math.min(3, Math.floor(e.laps ?? 1)));
}

function byTime(a: Entry, b: Entry): number {
  if (!a.climbedAt || !b.climbedAt) return 0;
  return a.climbedAt < b.climbedAt ? -1 : a.climbedAt > b.climbedAt ? 1 : 0;
}

/**
 * Score one climber's entries on one route across the whole event.
 * `entries` are returned in the order given; time order is taken from
 * `climbedAt` when present, otherwise from the order given.
 */
export function scoreRoute(config: ScoringConfig, route: RouteForScoring, entries: Entry[]): RouteScore {
  const multi = isMultiPitch(route);
  const order = entries.map((e, i) => i).sort((a, b) => byTime(entries[a], entries[b]) || a - b);
  const firstLive = order.find((i) => !entries[i].removed);
  const g = gradePoints(config, route.grades[0]);

  const results: EntryScore[] = entries.map(() => ({ points: 0, ascents: [], notes: [] }));
  // Every live ascent, for the cap: [entry index, ascent index, value, time rank]
  const pool: { e: number; a: number; value: number; rank: number }[] = [];
  let rank = 0;

  for (const i of order) {
    const e = entries[i];
    const res = results[i];
    const laps = lapsOf(e, multi);
    const onsightHere = i === firstLive && hasOnsight(e);
    if (!e.removed && hasOnsight(e) && i !== firstLive) res.notes.push(NOTE_ONSIGHT_IGNORED);
    if (!e.removed && onsightHere && laps > 1) res.notes.push(NOTE_ONSIGHT_ONE_LAP);

    for (let lap = 0; lap < laps; lap++) {
      const withOnsight = onsightHere && lap === 0;
      const raw = multi
        ? multiAscentRaw(config, route, e.pitches ?? [], withOnsight)
        : singleAscentRaw(config, g, e, withOnsight);
      const value = round2(raw * route.multiplier);
      res.ascents.push({ points: value, counted: false });
      if (!e.removed) pool.push({ e: i, a: lap, value, rank: rank++ });
    }
  }

  // Keep the best `lapCap` ascents; on a tie the earlier one counts.
  pool.sort((x, y) => y.value - x.value || x.rank - y.rank);
  let total = 0;
  pool.forEach((p, idx) => {
    if (idx < config.lapCap) {
      results[p.e].ascents[p.a].counted = true;
      results[p.e].points = round2(results[p.e].points + p.value);
      total += p.value;
    }
  });
  for (const p of pool.slice(config.lapCap)) {
    const n = results[p.e].notes;
    if (!n.includes(NOTE_OVER_CAP)) n.push(NOTE_OVER_CAP);
  }

  return { points: round2(total), entries: results, done: pool.length > 0 };
}

/** Points for leading the whole route clean (every pitch led), no onsight. */
export function leadValue(config: ScoringConfig, route: RouteForScoring): number {
  if (isMultiPitch(route)) {
    return round2(multiAscentRaw(config, route, route.grades.map(() => "led"), false) * route.multiplier);
  }
  return round2(gradePoints(config, route.grades[0]).lead * route.multiplier);
}

/** Rank items already sorted best first; ties on both keys share a rank. */
export function rankBy<T>(items: T[], points: (t: T) => number, routes: (t: T) => number): (T & { rank: number })[] {
  const sorted = [...items].sort((a, b) => points(b) - points(a) || routes(b) - routes(a));
  let lastRank = 0;
  return sorted.map((t, i) => {
    const prev = sorted[i - 1];
    const tie = prev && points(prev) === points(t) && routes(prev) === routes(t);
    const rank = tie ? lastRank : i + 1;
    lastRank = rank;
    return { ...t, rank };
  });
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Check a single-pitch or multi-pitch entry is something we can store. Returns an error or null. */
export function validateEntry(route: RouteForScoring, e: Entry): string | null {
  if (isMultiPitch(route)) {
    if (!Array.isArray(e.pitches) || e.pitches.length !== route.grades.length) return "Mark each pitch";
    if (e.pitches.some((k) => !PITCH_KINDS.includes(k))) return "Unknown pitch style";
    if (e.pitches.every((k) => k === "none")) return "Mark at least one pitch";
    return null;
  }
  if (e.style !== "lead" && e.style !== "toprope") return "Pick lead or top-rope";
  if (e.style === "lead" && e.rested) return "A lead with a rest is logged once it's done clean";
  if (e.style === "toprope" && e.onsight) return "Onsight is for leads only";
  const laps = e.laps ?? 1;
  if (!Number.isInteger(laps) || laps < 1 || laps > 3) return "Laps must be 1 to 3";
  return null;
}
