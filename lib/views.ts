// View data for the screens, worked out from the phone's copy of the event.
import { computeStandings, hardestGrade, routeLeadValue, type Climb, type Climber, type EventState, type Point, type Viewer } from "./standings";
import { formatPoints } from "./scoring";

export type WallRoute = {
  id: string;
  number: number;
  name: string;
  grade: string;
  points: string;
  meta: string;
  warning: string;
  isOpen: boolean;
  multi: boolean;
  line: Point[] | null;
  bolts: Point[];
  tag: Point | null;
  done: boolean;
};

export type WallCrag = { slug: string; name: string; photo: string | null; routes: WallRoute[] };

export function wallCrags(state: EventState, viewer: Viewer): WallCrag[] {
  const standings = computeStandings(state);
  const done = standings.doneRoutes.get(viewer.id) ?? new Set<string>();
  const config = state.event.scoring;
  return state.crags.map((c) => ({
    slug: c.slug,
    name: c.name,
    photo: c.photo_path,
    routes: c.routes.map((r) => ({
      id: r.id,
      number: r.number,
      name: r.name,
      grade: hardestGrade(config, r),
      points: formatPoints(routeLeadValue(config, r, c)),
      meta: [r.length_m ? `${r.length_m} m` : "", r.pitches.length > 1 ? `${r.pitches.length} pitches` : r.bolts ? `${r.bolts} bolts` : ""].filter(Boolean).join(", "),
      warning: r.warning,
      isOpen: r.is_open,
      multi: r.pitches.length > 1,
      line: r.line,
      bolts: r.bolt_points ?? [],
      tag: r.tag,
      done: done.has(r.id),
    })),
  }));
}

/** "led by you, top-roped by Asha, 2 laps" or "5 pitches by you and Asha". */
export function describeClimb(climb: Pick<Climb, "results">, climbers: Climber[], viewerId: string, multi: boolean): string {
  const names = new Map(climbers.map((c) => [c.id, c.name]));
  const who = (id: string) => (id === viewerId ? "you" : names.get(id) ?? "someone");
  const list = (ids: string[]) => (ids.length <= 1 ? ids.map(who).join("") : ids.slice(0, -1).map(who).join(", ") + " and " + who(ids[ids.length - 1]));
  if (!climb.results.length) return "";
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

export const kolkataTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" });
export const kolkataDayTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", hour: "numeric", minute: "2-digit" });

/** "At Waghdhundi, 2:40 pm" or "Left Duke's Nose, 11:05 am". */
export function checkinLine(c: { place: string; direction: "arrived" | "left"; at: string; note?: string }): string {
  const t = kolkataTime.format(new Date(c.at)).toLowerCase();
  return `${c.direction === "arrived" ? "At" : "Left"} ${c.place}, ${t}${c.note ? `. ${c.note}` : ""}`;
}

/** An ISO time as the value of a datetime-local input, in India time. */
export function toIstInput(iso: string | null): string {
  if (!iso) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso)).map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** A datetime-local value read as India time (UTC+5:30, no daylight saving). */
export function fromIstInput(v: string): string {
  return v ? new Date(`${v}:00+05:30`).toISOString() : "";
}

/** "Dev, lead; Isha, top-rope twice" or "you, 3 pitches", for the organiser's climb list. */
export function whoAndHow(climb: Pick<Climb, "results">, climbers: Climber[], viewerId: string, multi: boolean): string {
  const names = new Map(climbers.map((c) => [c.id, c.name]));
  return climb.results
    .map((r) => {
      const who = r.climber_id === viewerId ? "you" : names.get(r.climber_id) ?? "someone";
      if (multi) return `${who}, ${r.pitches.length} ${r.pitches.length === 1 ? "pitch" : "pitches"}`;
      const style = r.style === "lead" ? (r.onsight ? "onsight" : "lead") : "top-rope";
      const laps = r.laps === 2 ? " twice" : r.laps > 2 ? ` ${r.laps} times` : "";
      return `${who}, ${style}${laps}${r.rested ? ", one rest" : ""}`;
    })
    .join("; ");
}
