import { describe, expect, it } from "vitest";
import { generateCode, normaliseCode, formatCode, hashCode } from "../lib/codes";

describe("codes", () => {
  it("generates 8 characters from the safe alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const c = generateCode();
      expect(c).toMatch(/^[2-9A-HJKMNP-Z]{8}$/);
      expect(c).not.toMatch(/[01OIL]/);
    }
  });
  it("normalises case, spaces and dashes", () => {
    expect(normaliseCode(" k7mq-4xpt ")).toBe("K7MQ4XPT");
    expect(normaliseCode("K7MQ 4XPT")).toBe("K7MQ4XPT");
    expect(normaliseCode("K7MQ-4XP")).toBeNull();
    expect(normaliseCode("K7MQ-4XP0")).toBeNull();
  });
  it("formats and hashes", () => {
    expect(formatCode("K7MQ4XPT")).toBe("K7MQ-4XPT");
    expect(hashCode("K7MQ4XPT", "a")).not.toBe(hashCode("K7MQ4XPT", "b"));
    expect(hashCode("K7MQ4XPT", "a")).toHaveLength(64);
  });
});
