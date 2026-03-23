import { describe, expect, test } from "bun:test";
import {
  FeedConfigSchema,
  feedConfigFromFeedAttributes,
  parseFeedConfigYaml,
  serializeFeedConfigYaml,
} from "../src/feed-config";

describe("FeedConfigSchema", () => {
  test("validates required name with optional query/category", () => {
    const parsed = FeedConfigSchema.parse({
      name: "ML Feed",
      query: "transformer",
      category: "cs.LG",
    });

    expect(parsed.name).toBe("ML Feed");
    expect(parsed.query).toBe("transformer");
    expect(parsed.category).toBe("cs.LG");
  });

  test("normalizes empty query/category to null", () => {
    const parsed = FeedConfigSchema.parse({
      name: "ML Feed",
      query: "   ",
      category: "",
    });

    expect(parsed.query).toBeNull();
    expect(parsed.category).toBeNull();
  });
});

describe("parseFeedConfigYaml", () => {
  test("parses valid yaml into feed config", () => {
    const parsed = parseFeedConfigYaml(`name: ML Feed\nquery: transformer\ncategory: cs.LG\n`);

    expect(parsed).toEqual({
      name: "ML Feed",
      query: "transformer",
      category: "cs.LG",
    });
  });

  test("throws for invalid yaml", () => {
    expect(() => parseFeedConfigYaml("name: [oops")).toThrow();
  });

  test("throws for schema-invalid yaml", () => {
    expect(() => parseFeedConfigYaml("query: only-query")).toThrow();
  });
});

describe("serializeFeedConfigYaml", () => {
  test("serializes config to yaml text", () => {
    const yaml = serializeFeedConfigYaml({
      name: "ML Feed",
      query: "transformer",
      category: "cs.LG",
    });

    expect(yaml).toContain("name:");
    expect(yaml).toContain("query:");
    expect(yaml).toContain("category:");
  });

  test("round-trips config", () => {
    const input = {
      name: "My Feed",
      query: null,
      category: "cs.AI",
    };

    const roundTripped = parseFeedConfigYaml(serializeFeedConfigYaml(input));
    expect(roundTripped).toEqual(input);
  });
});

describe("feedConfigFromFeedAttributes", () => {
  test("builds config from existing attributes", () => {
    const config = feedConfigFromFeedAttributes({
      name: "Legacy Feed",
      query: "llm",
      category: "cs.CL",
    });

    expect(config).toEqual({
      name: "Legacy Feed",
      query: "llm",
      category: "cs.CL",
    });
  });
});
