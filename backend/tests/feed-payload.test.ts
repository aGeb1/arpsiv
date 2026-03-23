import { describe, expect, test } from "bun:test";
import { resolveFeedConfigInput } from "../src/feed-payload";

describe("resolveFeedConfigInput", () => {
  test("prefers configYaml when provided", () => {
    const config = resolveFeedConfigInput({
      name: "Ignored",
      query: "ignored",
      category: "ignored",
      configYaml: "name: YAML Name\nquery: transformer\ncategory: cs.LG\n",
    });

    expect(config).toEqual({
      name: "YAML Name",
      query: "transformer",
      category: "cs.LG",
    });
  });

  test("supports yaml-only input without structured name", () => {
    const config = resolveFeedConfigInput({
      configYaml: "name: YAML Only\nquery: rag\n",
    });

    expect(config).toEqual({
      name: "YAML Only",
      query: "rag",
      category: null,
    });
  });

  test("falls back to structured fields", () => {
    const config = resolveFeedConfigInput({
      name: "Structured",
      query: "llm",
      category: "cs.CL",
    });

    expect(config).toEqual({
      name: "Structured",
      query: "llm",
      category: "cs.CL",
    });
  });

  test("normalizes empty optional fields to null", () => {
    const config = resolveFeedConfigInput({
      name: "Structured",
      query: "",
      category: "   ",
    });

    expect(config.query).toBeNull();
    expect(config.category).toBeNull();
  });

  test("throws when neither yaml nor name is usable", () => {
    expect(() =>
      resolveFeedConfigInput({
        name: "   ",
        query: null,
        category: null,
      }),
    ).toThrow();
  });
});
