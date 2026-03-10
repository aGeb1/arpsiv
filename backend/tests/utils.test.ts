import { describe, expect, test } from "bun:test";
import {
  clampVote,
  parseJsonStringArray,
  normalizeUserId,
  buildVectorLiteral,
  DEFAULT_USER_ID,
  DEFAULT_LIMIT,
  MAX_LIMIT,
} from "../src/utils";

describe("clampVote", () => {
  test("returns 1 for values > 1", () => {
    expect(clampVote(2)).toBe(1);
    expect(clampVote(100)).toBe(1);
  });

  test("returns -1 for values < -1", () => {
    expect(clampVote(-2)).toBe(-1);
    expect(clampVote(-100)).toBe(-1);
  });

  test("returns the value for -1, 0, 1", () => {
    expect(clampVote(-1)).toBe(-1);
    expect(clampVote(0)).toBe(0);
    expect(clampVote(1)).toBe(1);
  });

  test("returns fractional values within range as-is", () => {
    expect(clampVote(0.5)).toBe(0.5);
    expect(clampVote(-0.5)).toBe(-0.5);
  });
});

describe("parseJsonStringArray", () => {
  test("parses a valid JSON array of strings", () => {
    expect(parseJsonStringArray('["a","b","c"]')).toEqual(["a", "b", "c"]);
  });

  test("trims whitespace from items", () => {
    expect(parseJsonStringArray('[" hello "," world "]')).toEqual([
      "hello",
      "world",
    ]);
  });

  test("filters out empty strings", () => {
    expect(parseJsonStringArray('["a","","b"]')).toEqual(["a", "b"]);
  });

  test("handles non-string items in JSON array gracefully", () => {
    // non-string items should become empty string and be filtered out
    expect(parseJsonStringArray("[1,2,3]")).toEqual([]);
  });

  test("falls back to comma-separated parsing for invalid JSON", () => {
    expect(parseJsonStringArray("a, b, c")).toEqual(["a", "b", "c"]);
  });

  test("falls back to comma-separated and filters empty segments", () => {
    expect(parseJsonStringArray("a,,b,")).toEqual(["a", "b"]);
  });

  test("returns empty array for empty string", () => {
    expect(parseJsonStringArray("")).toEqual([]);
  });

  test("handles single-element JSON array", () => {
    expect(parseJsonStringArray('["cs.LG"]')).toEqual(["cs.LG"]);
  });
});

describe("normalizeUserId", () => {
  test("returns trimmed userId when non-empty", () => {
    expect(normalizeUserId("alice")).toBe("alice");
    expect(normalizeUserId("  bob  ")).toBe("bob");
  });

  test("returns DEFAULT_USER_ID for undefined", () => {
    expect(normalizeUserId(undefined)).toBe(DEFAULT_USER_ID);
  });

  test("returns DEFAULT_USER_ID for empty string", () => {
    expect(normalizeUserId("")).toBe(DEFAULT_USER_ID);
  });

  test("returns DEFAULT_USER_ID for whitespace-only string", () => {
    expect(normalizeUserId("   ")).toBe(DEFAULT_USER_ID);
  });
});

describe("buildVectorLiteral", () => {
  test("builds correct pgvector literal", () => {
    expect(buildVectorLiteral([1, 2, 3])).toBe("'[1,2,3]'::vector");
  });

  test("handles empty array", () => {
    expect(buildVectorLiteral([])).toBe("'[]'::vector");
  });

  test("handles floating point values", () => {
    expect(buildVectorLiteral([0.1, 0.2, 0.3])).toBe(
      "'[0.1,0.2,0.3]'::vector",
    );
  });
});

describe("constants", () => {
  test("DEFAULT_USER_ID is 'default'", () => {
    expect(DEFAULT_USER_ID).toBe("default");
  });

  test("DEFAULT_LIMIT is 25", () => {
    expect(DEFAULT_LIMIT).toBe(25);
  });

  test("MAX_LIMIT is 100", () => {
    expect(MAX_LIMIT).toBe(100);
  });
});
