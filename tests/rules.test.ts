import { describe, expect, it } from "vitest";
import { loggingClosedReason } from "../lib/rules";
import scoring from "../seed/scoring.json";
import type { ScoringConfig } from "../lib/scoring";

const deadline = "2027-01-10T12:30:00Z";
const ev = (o: { locked_at?: string | null; logging_deadline?: string | null } = {}) => ({
  id: "e", name: "", starts_on: null, ends_on: null, scoring: scoring as ScoringConfig,
  logging_deadline: deadline, locked_at: null, ...o,
});
const climber = { id: "c", role: "climber" as const, team_id: "t" };
const organiser = { id: "o", role: "organiser" as const, team_id: null };
const at = (s: string) => new Date(s);

describe("logging window", () => {
  it("is open before the deadline", () => {
    expect(loggingClosedReason(ev(), at("2027-01-10T12:00:00Z"), at("2027-01-10T11:59:00Z"), climber)).toBeNull();
  });
  it("accepts a climb made before the deadline for 3 hours", () => {
    expect(loggingClosedReason(ev(), at("2027-01-10T15:29:00Z"), at("2027-01-10T12:00:00Z"), climber)).toBeNull();
    expect(loggingClosedReason(ev(), at("2027-01-10T15:31:00Z"), at("2027-01-10T12:00:00Z"), climber)).not.toBeNull();
  });
  it("refuses a climb made after the deadline", () => {
    expect(loggingClosedReason(ev(), at("2027-01-10T13:00:00Z"), at("2027-01-10T12:45:00Z"), climber)).not.toBeNull();
  });
  it("the lock is final for everyone, organisers too", () => {
    const locked = ev({ locked_at: "2027-01-10T13:00:00Z" });
    expect(loggingClosedReason(locked, at("2027-01-10T12:00:00Z"), at("2027-01-10T11:00:00Z"), climber)).not.toBeNull();
    expect(loggingClosedReason(locked, at("2027-01-10T12:00:00Z"), at("2027-01-10T11:00:00Z"), organiser)).not.toBeNull();
  });
  it("organisers can fix climbs after the deadline until locked", () => {
    expect(loggingClosedReason(ev(), at("2027-01-11T12:00:00Z"), at("2027-01-10T11:00:00Z"), organiser)).toBeNull();
  });
  it("no deadline means open", () => {
    expect(loggingClosedReason(ev({ logging_deadline: null }), at("2030-01-01T00:00:00Z"), at("2030-01-01T00:00:00Z"), climber)).toBeNull();
  });
});

import { checkCheckin } from "../lib/rules";

describe("check-in", () => {
  const state = { teams: [{ id: "t", name: "A" }, { id: "u", name: "B" }], crags: [] } as unknown as Parameters<typeof checkCheckin>[0];
  const now = new Date("2027-01-10T10:00:00Z");
  const body = { client_id: "11111111-1111-4111-8111-111111111111", team_id: "t", place: "Waghdhundi", direction: "arrived" };
  it("climbers check in their own team only", () => {
    expect(checkCheckin(state, climber, body, now).ok).toBe(true);
    expect(checkCheckin(state, climber, { ...body, team_id: "u" }, now).ok).toBe(false);
    expect(checkCheckin(state, organiser, { ...body, team_id: "u" }, now).ok).toBe(true);
  });
  it("keeps the phone's time but never a future one", () => {
    const r = checkCheckin(state, climber, { ...body, at: "2027-01-10T09:00:00Z" }, now);
    expect(r.ok && r.value.at).toBe("2027-01-10T09:00:00.000Z");
    const f = checkCheckin(state, climber, { ...body, at: "2027-01-10T11:00:00Z" }, now);
    expect(f.ok && f.value.at).toBe(now.toISOString());
  });
  it("is allowed after the lock: it never affects the score", () => {
    const locked = { ...state, event: { locked_at: "2027-01-01T00:00:00Z" } } as typeof state;
    expect(checkCheckin(locked, climber, body, now).ok).toBe(true);
  });
});
