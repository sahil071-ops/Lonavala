import { describe, expect, it } from "vitest";
import { rankMessage } from "../lib/messages";

const r = (id: string, points: number, rank: number) => ({ id, name: id, points, rank });

describe("rankMessage", () => {
  it("a tie at the top broken counts as taking the lead", () => {
    const m = rankMessage({
      before: { climbers: [r("me", 0, 1), r("asha", 0, 1)], teams: [] },
      after: { climbers: [r("me", 14, 1), r("asha", 0, 2)], teams: [] },
      focusId: "me", focusName: "Sahil", you: true, viewerId: "me", teamId: null,
    });
    expect(m.headline).toBe("You take the lead");
    expect(m.body).not.toMatch(/passed/);
  });

  it("names the closest climber passed, and the rank change", () => {
    const m = rankMessage({
      before: { climbers: [r("dev", 70, 1), r("asha", 55, 2), r("jai", 50, 3), r("me", 48, 4)], teams: [] },
      after: { climbers: [r("dev", 70, 1), r("me", 61.5, 2), r("asha", 55, 3), r("jai", 50, 4)], teams: [] },
      focusId: "me", focusName: "Sahil", you: true, viewerId: "me", teamId: null,
    });
    expect(m.headline).toBe("You move up to 2nd");
    expect(m.body).toBe("You passed asha by 6.5 points. You're now 2nd of 4 climbers, up from 4th. 8.5 behind dev.");
  });

  it("claims nothing when nothing changed", () => {
    const m = rankMessage({
      before: { climbers: [r("dev", 70, 1), r("me", 10, 2)], teams: [] },
      after: { climbers: [r("dev", 70, 1), r("me", 20, 2)], teams: [] },
      focusId: "me", focusName: "Sahil", you: true, viewerId: "me", teamId: null,
    });
    expect(m.headline).toBe("2nd of 2 climbers");
    expect(m.body).toBe("You're 2nd of 2 climbers on 20 points. 50 behind dev.");
  });

  it("team headline wins", () => {
    const m = rankMessage({
      before: { climbers: [r("me", 0, 1)], teams: [r("A", 100, 1), r("B", 95, 2)] },
      after: { climbers: [r("me", 14, 1)], teams: [r("B", 109, 1), r("A", 100, 2)] },
      focusId: "me", focusName: "Sahil", you: true, viewerId: "me", teamId: "B",
    });
    expect(m.headline).toBe("B take the lead");
  });
});
