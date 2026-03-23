import { describe, expect, test } from "bun:test";
import { paperMatchesFeedConfig } from "../src/feed-matching";

describe("paperMatchesFeedConfig", () => {
  const paper = {
    title: "Transformers for Scientific Discovery",
    summary: "We study LLM methods for science.",
    authors: ["Alice Example", "Bob Researcher"],
    categories: ["cs.LG", "cs.AI"],
  };

  test("matches when no query/category constraints", () => {
    expect(
      paperMatchesFeedConfig(paper, {
        name: "All",
        query: null,
        category: null,
      }),
    ).toBe(true);
  });

  test("matches by category", () => {
    expect(
      paperMatchesFeedConfig(paper, {
        name: "ML",
        query: null,
        category: "cs.LG",
      }),
    ).toBe(true);
  });

  test("does not match wrong category", () => {
    expect(
      paperMatchesFeedConfig(paper, {
        name: "CV",
        query: null,
        category: "cs.CV",
      }),
    ).toBe(false);
  });

  test("matches query in title/summary/authors", () => {
    expect(
      paperMatchesFeedConfig(paper, {
        name: "Q1",
        query: "transformers",
        category: null,
      }),
    ).toBe(true);

    expect(
      paperMatchesFeedConfig(paper, {
        name: "Q2",
        query: "science",
        category: null,
      }),
    ).toBe(true);

    expect(
      paperMatchesFeedConfig(paper, {
        name: "Q3",
        query: "alice",
        category: null,
      }),
    ).toBe(true);
  });

  test("handles json-string encoded authors/categories", () => {
    expect(
      paperMatchesFeedConfig(
        {
          ...paper,
          authors: JSON.stringify(paper.authors),
          categories: JSON.stringify(paper.categories),
        },
        {
          name: "ML",
          query: "bob",
          category: "cs.AI",
        },
      ),
    ).toBe(true);
  });

  test("fails when query does not match any searchable field", () => {
    expect(
      paperMatchesFeedConfig(paper, {
        name: "Nope",
        query: "quantum",
        category: null,
      }),
    ).toBe(false);
  });
});
