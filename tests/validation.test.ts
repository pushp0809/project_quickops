import { describe, expect, it } from "vitest";
import { validateNewRequest } from "../lib/validation";

const valid = { title: "Fix login", priority: 1, skill: "api", effortPoints: 2 };

describe("validateNewRequest", () => {
  it("accepts valid input, trims the title and drops unknown fields", () => {
    const result = validateNewRequest({ ...valid, title: "  Fix login ", id: "R1", assignedAgentId: "A1" });
    expect(result).toEqual({ ok: true, value: valid });
  });

  it.each([3, 120])("accepts a %i character title", (length) => {
    expect(validateNewRequest({ ...valid, title: "x".repeat(length) }).ok).toBe(true);
  });

  it.each([
    ["title", "ab"],
    ["title", "     "],
    ["title", "x".repeat(121)],
    ["title", 123],
    ["priority", 0],
    ["priority", 4],
    ["priority", "1"],
    ["skill", "design"],
    ["skill", undefined],
    ["effortPoints", 0],
    ["effortPoints", 6],
    ["effortPoints", 1.5],
    ["effortPoints", "2"],
  ])("rejects %s = %j", (field, value) => {
    const result = validateNewRequest({ ...valid, [field]: value });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors)).toEqual([field]);
  });

  it.each([null, [], "text", 5])("rejects a body of %j", (body) => {
    expect(validateNewRequest(body)).toMatchObject({ ok: false, errors: { body: expect.any(String) } });
  });
});
