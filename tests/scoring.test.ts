import { describe, expect, it } from "vitest";
import cases from "../seed/score-tests.json";
import scoring from "../seed/scoring.json";
import routesFile from "../seed/routes.json";
import { scoreRoute, rankBy, formatPoints, leadValue, validateEntry, NOTE_ONSIGHT_IGNORED, NOTE_OVER_CAP, type Entry, type ScoringConfig } from "../lib/scoring";

const config = scoring as ScoringConfig;
const allRoutes: { name: string; pitches: string[] }[] = routesFile.crags.flatMap((c) => c.routes as { name: string; pitches: string[] }[]);

function routeNamed(name: string) {
  const r = allRoutes.find((x) => x.name === name);
  if (!r) throw new Error("No route " + name);
  return r;
}

describe("seed/score-tests.json", () => {
  for (const c of cases as { name: string; cragMultiplier: number; entriesInTimeOrder: (Entry & { route: string })[]; expected: number }[]) {
    it(c.name, () => {
      const r = routeNamed(c.entriesInTimeOrder[0].route);
      const result = scoreRoute(config, { grades: r.pitches, multiplier: c.cragMultiplier }, c.entriesInTimeOrder);
      expect(result.points).toBe(c.expected);
    });
  }
});

describe("details", () => {
  const godfather = { grades: ["6b"], multiplier: 1 };

  it("marks ascents over the cap and keeps them", () => {
    const r = scoreRoute(config, godfather, [{ style: "toprope", laps: 3 }, { style: "lead", laps: 2 }]);
    expect(r.entries[0].ascents.map((a) => a.counted)).toEqual([true, false, false]);
    expect(r.entries[0].notes).toContain(NOTE_OVER_CAP);
    expect(r.entries[1].points).toBe(28);
  });

  it("notes an ignored onsight", () => {
    const r = scoreRoute(config, godfather, [{ style: "lead" }, { style: "lead", onsight: true }]);
    expect(r.entries[1].notes).toContain(NOTE_ONSIGHT_IGNORED);
    expect(r.points).toBe(28);
  });

  it("uses climbedAt for time order", () => {
    const r = scoreRoute(config, godfather, [
      { style: "lead", onsight: true, climbedAt: "2027-01-02T10:00:00Z" },
      { style: "toprope", climbedAt: "2027-01-02T09:00:00Z" },
    ]);
    expect(r.points).toBe(22.5);
  });

  it("removed climbs don't count toward done", () => {
    expect(scoreRoute(config, godfather, [{ style: "lead", removed: true }]).done).toBe(false);
  });

  it("formats without trailing zeros", () => {
    expect(formatPoints(14)).toBe("14");
    expect(formatPoints(14.5)).toBe("14.5");
    expect(formatPoints(15.950000000000001)).toBe("15.95");
  });

  it("lead value of Duke's Nose is 102", () => {
    expect(leadValue(config, { grades: ["5c", "5c", "5c", "6b+", "5a"], multiplier: 1 })).toBe(102);
  });

  it("shares ranks on equal points and routes", () => {
    const r = rankBy([{ p: 10, r: 2 }, { p: 12, r: 1 }, { p: 10, r: 2 }, { p: 10, r: 1 }], (x) => x.p, (x) => x.r);
    expect(r.map((x) => x.rank)).toEqual([1, 2, 2, 4]);
  });

  it("rejects a lead with a rest", () => {
    expect(validateEntry(godfather, { style: "lead", rested: true })).not.toBeNull();
    expect(validateEntry(godfather, { style: "toprope", rested: true, laps: 2 })).toBeNull();
  });
});
