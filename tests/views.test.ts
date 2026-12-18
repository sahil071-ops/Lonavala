import { describe, expect, it } from "vitest";
import { fromIstInput, toIstInput, checkinLine } from "../lib/views";

describe("India time inputs", () => {
  it("round-trips a deadline", () => {
    expect(fromIstInput("2027-01-10T17:00")).toBe("2027-01-10T11:30:00.000Z");
    expect(toIstInput("2027-01-10T11:30:00.000Z")).toBe("2027-01-10T17:00");
  });
  it("writes check-ins plainly", () => {
    expect(checkinLine({ place: "Waghdhundi", direction: "arrived", at: "2027-01-10T09:10:00Z" })).toBe("At Waghdhundi, 2:40 pm");
  });
});

import { whoAndHow } from "../lib/views";
describe("whoAndHow", () => {
  const climbers = [{ id: "a", name: "Dev", role: "climber" as const, team_id: "t" }, { id: "b", name: "Isha", role: "climber" as const, team_id: "t" }];
  const r = (id: string, style: "lead" | "toprope", laps = 1, extra = false) => ({ climber_id: id, laps, style, onsight: style === "lead" && extra, rested: style === "toprope" && extra, pitches: [] });
  it("lists each climber and style", () => {
    expect(whoAndHow({ results: [r("a", "lead"), r("b", "toprope", 2)] }, climbers, "x", false)).toBe("Dev, lead; Isha, top-rope twice");
    expect(whoAndHow({ results: [r("a", "lead", 1, true)] }, climbers, "a", false)).toBe("you, onsight");
    expect(whoAndHow({ results: [r("b", "toprope", 3, true)] }, climbers, "a", false)).toBe("Isha, top-rope 3 times, one rest");
  });
});
