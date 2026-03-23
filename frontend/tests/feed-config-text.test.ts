import { describe, expect, test } from "bun:test";
import { buildFeedConfigText, defaultNewFeedConfigText } from "../src/feed-config-text";

describe("buildFeedConfigText", () => {
  test("renders multiline yaml-like config from feed fields", () => {
    const text = buildFeedConfigText({
      name: "ML Feed",
      query: "transformer",
      category: "cs.LG",
    });

    expect(text).toContain("name: ML Feed");
    expect(text).toContain("query: transformer");
    expect(text).toContain("category: cs.LG");
    expect(text.trim().split("\n").length).toBe(3);
  });

  test("renders nulls explicitly", () => {
    const text = buildFeedConfigText({
      name: "All",
      query: null,
      category: null,
    });

    expect(text).toContain("query: null");
    expect(text).toContain("category: null");
  });

  test("quotes special strings", () => {
    const text = buildFeedConfigText({
      name: "Graph: Feed",
      query: "rag # papers",
      category: "cs.LG",
    });

    expect(text).toContain('name: "Graph: Feed"');
    expect(text).toContain('query: "rag # papers"');
  });
});

describe("defaultNewFeedConfigText", () => {
  test("includes required keys", () => {
    expect(defaultNewFeedConfigText).toContain("name:");
    expect(defaultNewFeedConfigText).toContain("query:");
    expect(defaultNewFeedConfigText).toContain("category:");
  });
});
