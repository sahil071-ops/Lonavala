import { describe, expect, it } from "vitest";
import { checkRoute, checkScoring, climbsCsv, csvCell, possibleDuplicates, usedGrades } from "../lib/admin";
import scoring from "../seed/scoring.json";
import type { ScoringConfig } from "../lib/scoring";
import type { Climb, EventState } from "../lib/standings";

const config = scoring as ScoringConfig;
const route = (id: string, number: number, grades: string[]) => ({
  id, number, name: `Route ${number}`, length_m: 20, bolts: 8, stars: 1, note: "", warning: "", is_open: true,
  line: null, bolt_points: null, tag: null, pitches: grades.map((grade, i) => ({ id: `${id}p${i}`, number: i + 1, grade })),
});
const climb = (id: string, at: string, people: string[], o: Partial<Climb> = {}): Climb => ({
  id, team_id: "t", route_id: "r1", logged_by: people[0], climbed_at: at, note: "", client_id: id, removed_at: null, removed_by: null, created_at: at,
  results: people.map((p) => ({ climber_id: p, laps: 1, style: "lead" as const, onsight: false, rested: false, pitches: [] })), ...o,
});
const state = (climbs: Climb[] = []): EventState => ({
  now: "2027-01-10T10:00:00Z",
  event: { id: "e", name: "Test", starts_on: null, ends_on: null, logging_deadline: null, locked_at: null, scoring: config },
  teams: [{ id: "t", name: "=Team" }],
  climbers: [{ id: "a", name: "Asha", role: "climber", team_id: "t" }, { id: "b", name: "Bo, Jr", role: "climber", team_id: "t" }],
  crags: [{ id: "c", slug: "c", name: "Crag", sort_order: 1, multiplier: 1, photo_path: null, routes: [route("r1", 1, ["6a"]), route("r2", 2, ["5c", "6a"])] }],
  climbs,
  checkins: [],
});

describe("checkScoring", () => {
  it("accepts the seed table", () => {
    const r = checkScoring(config, usedGrades(state()));
    expect(r.ok).toBe(true);
  });
  it("keeps every grade a route uses", () => {
    const grades = { ...config.grades };
    delete grades["6a"];
    const r = checkScoring({ ...config, grades }, usedGrades(state()));
    expect(r).toEqual({ ok: false, error: "6a is used by a route, so it has to stay" });
  });
  it("refuses bad numbers", () => {
    expect(checkScoring({ ...config, restFactor: 2 }, new Set()).ok).toBe(false);
    expect(checkScoring({ ...config, lapCap: 1.5 }, new Set()).ok).toBe(false);
    expect(checkScoring({ ...config, pitchMultipliers: [] }, new Set()).ok).toBe(false);
    expect(checkScoring({ ...config, grades: { "6a": { lead: -1, topRope: 1, onsightLead: 1 } } }, new Set()).ok).toBe(false);
  });
});

describe("checkRoute", () => {
  it("needs a name, a free number and known grades for a new route", () => {
    expect(checkRoute({ crag_id: "c", number: 3, name: "New", pitches: ["6a"] }, state(), true).ok).toBe(true);
    expect(checkRoute({ crag_id: "c", number: 1, name: "New", pitches: ["6a"] }, state(), true)).toEqual({ ok: false, error: "Crag already has a route 1" });
    expect(checkRoute({ crag_id: "c", number: 3, name: "", pitches: ["6a"] }, state(), true).ok).toBe(false);
    expect(checkRoute({ crag_id: "c", number: 3, name: "New", pitches: ["9z"] }, state(), true)).toEqual({ ok: false, error: "9z isn't in the points per grade table" });
  });
  it("only checks the fields given when changing a route", () => {
    expect(checkRoute({ id: "r1", is_open: false }, state(), false)).toEqual({ ok: true, value: { id: "r1", is_open: false } });
    expect(checkRoute({ id: "r1", number: 1 }, state(), false).ok).toBe(true);
    expect(checkRoute({ id: "nope", is_open: false }, state(), false).ok).toBe(false);
  });
  it("keeps line points as fractions of the photo", () => {
    const r = checkRoute({ id: "r1", line: [[0.123456, 0.9], [0.5, 0.1]], tag: [0.2, 0.3] }, state(), false);
    expect(r.ok && r.value.line).toEqual([[0.1235, 0.9], [0.5, 0.1]]);
    expect(r.ok && r.value.tag).toEqual([0.2, 0.3]);
    expect(checkRoute({ id: "r1", line: [[1.5, 0.2]] }, state(), false).ok).toBe(false);
    const cleared = checkRoute({ id: "r1", line: [] }, state(), false);
    expect(cleared.ok && cleared.value.line).toBeNull();
  });
});

describe("csvCell", () => {
  it("stops formulas", () => {
    for (const s of ["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx"]) expect(csvCell(s).replace(/^"/, "").startsWith("'")).toBe(true);
  });
  it("quotes commas, quotes and new lines", () => {
    expect(csvCell("Bo, Jr")).toBe('"Bo, Jr"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(12)).toBe("12");
  });
  it("the whole export is safe", () => {
    const csv = climbsCsv(state([climb("x", "2027-01-10T04:00:00Z", ["a", "b"])]));
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain("'=Team");
    expect(lines[2]).toContain('"Bo, Jr"');
    expect(lines[1].startsWith("2027-01-10 09:30")).toBe(true);
  });
});

describe("possibleDuplicates", () => {
  it("flags the later of two matching climbs within 30 minutes", () => {
    const s = state([climb("x", "2027-01-10T04:00:00Z", ["a", "b"]), climb("y", "2027-01-10T04:20:00Z", ["b", "a"])]);
    expect([...possibleDuplicates(s)]).toEqual(["y"]);
  });
  it("ignores other people, later climbs and removed ones", () => {
    expect(possibleDuplicates(state([climb("x", "2027-01-10T04:00:00Z", ["a"]), climb("y", "2027-01-10T04:10:00Z", ["a", "b"])])).size).toBe(0);
    expect(possibleDuplicates(state([climb("x", "2027-01-10T04:00:00Z", ["a"]), climb("y", "2027-01-10T04:45:00Z", ["a"])])).size).toBe(0);
    expect(possibleDuplicates(state([climb("x", "2027-01-10T04:00:00Z", ["a"]), climb("y", "2027-01-10T04:05:00Z", ["a"], { removed_at: "2027-01-10T05:00:00Z" })])).size).toBe(0);
  });
});
