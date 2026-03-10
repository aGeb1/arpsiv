import { describe, expect, test } from "bun:test";
import { rowToPaperListItem } from "../src/utils";

describe("rowToPaperListItem", () => {
  const baseRow = {
    id: "2403.12345",
    title: "Test Paper",
    authors: '["Alice","Bob"]',
    summary: "A test summary",
    published: "2024-03-01T00:00:00Z",
    arxivUrl: "https://arxiv.org/abs/2403.12345",
    pdfUrl: "https://arxiv.org/pdf/2403.12345",
    categories: '["cs.LG","cs.AI"]',
    similarity: 0.92,
    isSaved: true,
    isHidden: false,
    vote: 1,
  };

  test("maps a full row correctly", () => {
    const result = rowToPaperListItem(baseRow, true);
    expect(result.id).toBe("2403.12345");
    expect(result.title).toBe("Test Paper");
    expect(result.authors).toEqual(["Alice", "Bob"]);
    expect(result.categories).toEqual(["cs.LG", "cs.AI"]);
    expect(result.similarity).toBe(0.92);
    expect(result.action.isSaved).toBe(true);
    expect(result.action.isHidden).toBe(false);
    expect(result.action.vote).toBe(1);
  });

  test("sets similarity to null when includeSimilarity is false", () => {
    const result = rowToPaperListItem(baseRow, false);
    expect(result.similarity).toBeNull();
  });

  test("handles null action fields with defaults", () => {
    const row = {
      ...baseRow,
      isSaved: null,
      isHidden: null,
      vote: null,
    };
    const result = rowToPaperListItem(row, false);
    expect(result.action.isSaved).toBe(false);
    expect(result.action.isHidden).toBe(false);
    expect(result.action.vote).toBe(0);
  });

  test("clamps out-of-range vote values", () => {
    const row = { ...baseRow, vote: 5 };
    const result = rowToPaperListItem(row, false);
    expect(result.action.vote).toBe(1);
  });

  test("handles null pdfUrl", () => {
    const row = { ...baseRow, pdfUrl: null };
    const result = rowToPaperListItem(row, false);
    expect(result.pdfUrl).toBeNull();
  });

  test("handles null similarity with includeSimilarity true", () => {
    const row = { ...baseRow, similarity: null };
    const result = rowToPaperListItem(row, true);
    expect(result.similarity).toBeNull();
  });

  test("parses comma-separated authors fallback", () => {
    const row = { ...baseRow, authors: "Alice, Bob, Charlie" };
    const result = rowToPaperListItem(row, false);
    expect(result.authors).toEqual(["Alice", "Bob", "Charlie"]);
  });

  test("parses comma-separated categories fallback", () => {
    const row = { ...baseRow, categories: "cs.LG, cs.AI" };
    const result = rowToPaperListItem(row, false);
    expect(result.categories).toEqual(["cs.LG", "cs.AI"]);
  });
});
