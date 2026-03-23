import { describe, expect, test } from "bun:test";
import {
  PaperActionStateSchema,
  PaperSchema,
  PaperListItemSchema,
  PaperDetailSchema,
  CategoryStatSchema,
  FeedSchema,
  FeedPaperStatusSchema,
} from "../src/types";

describe("PaperActionStateSchema", () => {
  test("validates a correct action state", () => {
    const result = PaperActionStateSchema.parse({
      isSaved: true,
      isHidden: false,
      vote: 1,
    });
    expect(result.isSaved).toBe(true);
    expect(result.isHidden).toBe(false);
    expect(result.vote).toBe(1);
  });

  test("rejects vote outside [-1, 1]", () => {
    expect(() =>
      PaperActionStateSchema.parse({ isSaved: false, isHidden: false, vote: 2 }),
    ).toThrow();
  });

  test("rejects vote of -2", () => {
    expect(() =>
      PaperActionStateSchema.parse({
        isSaved: false,
        isHidden: false,
        vote: -2,
      }),
    ).toThrow();
  });

  test("accepts vote of -1", () => {
    const result = PaperActionStateSchema.parse({
      isSaved: false,
      isHidden: false,
      vote: -1,
    });
    expect(result.vote).toBe(-1);
  });

  test("accepts vote of 0", () => {
    const result = PaperActionStateSchema.parse({
      isSaved: false,
      isHidden: false,
      vote: 0,
    });
    expect(result.vote).toBe(0);
  });

  test("rejects non-integer vote", () => {
    expect(() =>
      PaperActionStateSchema.parse({
        isSaved: false,
        isHidden: false,
        vote: 0.5,
      }),
    ).toThrow();
  });

  test("rejects missing fields", () => {
    expect(() => PaperActionStateSchema.parse({ isSaved: true })).toThrow();
  });
});

describe("PaperSchema", () => {
  const validPaper = {
    id: "2403.12345",
    title: "A Great Paper",
    authors: ["Alice", "Bob"],
    summary: "This paper is great.",
    published: "2024-03-01T00:00:00Z",
    arxivUrl: "https://arxiv.org/abs/2403.12345",
    pdfUrl: "https://arxiv.org/pdf/2403.12345",
    categories: ["cs.LG", "cs.AI"],
  };

  test("validates a correct paper", () => {
    const result = PaperSchema.parse(validPaper);
    expect(result.id).toBe("2403.12345");
    expect(result.authors).toEqual(["Alice", "Bob"]);
  });

  test("allows null pdfUrl", () => {
    const result = PaperSchema.parse({ ...validPaper, pdfUrl: null });
    expect(result.pdfUrl).toBeNull();
  });

  test("rejects missing title", () => {
    const { title, ...noTitle } = validPaper;
    expect(() => PaperSchema.parse(noTitle)).toThrow();
  });

  test("rejects non-array authors", () => {
    expect(() =>
      PaperSchema.parse({ ...validPaper, authors: "Alice" }),
    ).toThrow();
  });
});

describe("PaperListItemSchema", () => {
  const validItem = {
    id: "2403.12345",
    title: "A Paper",
    authors: ["Alice"],
    summary: "Summary",
    published: "2024-03-01T00:00:00Z",
    arxivUrl: "https://arxiv.org/abs/2403.12345",
    pdfUrl: null,
    categories: ["cs.LG"],
    similarity: 0.95,
    action: { isSaved: false, isHidden: false, vote: 0 },
  };

  test("validates a correct list item", () => {
    const result = PaperListItemSchema.parse(validItem);
    expect(result.similarity).toBe(0.95);
    expect(result.action.isSaved).toBe(false);
  });

  test("allows null similarity", () => {
    const result = PaperListItemSchema.parse({ ...validItem, similarity: null });
    expect(result.similarity).toBeNull();
  });

  test("rejects missing action", () => {
    const { action, ...noAction } = validItem;
    expect(() => PaperListItemSchema.parse(noAction)).toThrow();
  });
});

describe("CategoryStatSchema", () => {
  test("validates a correct category stat", () => {
    const result = CategoryStatSchema.parse({ name: "cs.LG", count: 42 });
    expect(result.name).toBe("cs.LG");
    expect(result.count).toBe(42);
  });

  test("rejects negative count", () => {
    expect(() =>
      CategoryStatSchema.parse({ name: "cs.LG", count: -1 }),
    ).toThrow();
  });

  test("rejects non-integer count", () => {
    expect(() =>
      CategoryStatSchema.parse({ name: "cs.LG", count: 1.5 }),
    ).toThrow();
  });
});

describe("FeedSchema", () => {
  const validFeed = {
    id: "feed-1",
    name: "ML Papers",
    query: "transformer",
    category: "cs.LG",
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  test("validates a correct feed", () => {
    const result = FeedSchema.parse(validFeed);
    expect(result.name).toBe("ML Papers");
  });

  test("allows null query and category", () => {
    const result = FeedSchema.parse({
      ...validFeed,
      query: null,
      category: null,
    });
    expect(result.query).toBeNull();
    expect(result.category).toBeNull();
  });

  test("allows optional configYaml", () => {
    const result = FeedSchema.parse({
      ...validFeed,
      configYaml: "name: ML Papers",
    });
    expect(result.configYaml).toContain("name:");
  });

  test("rejects missing name", () => {
    const { name, ...noName } = validFeed;
    expect(() => FeedSchema.parse(noName)).toThrow();
  });
});

describe("FeedPaperStatusSchema", () => {
  const validItem = {
    id: 1,
    userId: "default",
    feedId: "feed-1",
    paperId: "2403.12345",
    status: "new" as const,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  test("validates a correct feed paper status row", () => {
    const result = FeedPaperStatusSchema.parse(validItem);
    expect(result.status).toBe("new");
  });

  test("accepts 'seen' and 'dismissed' status", () => {
    expect(
      FeedPaperStatusSchema.parse({ ...validItem, status: "seen" }).status,
    ).toBe("seen");
    expect(
      FeedPaperStatusSchema.parse({ ...validItem, status: "dismissed" })
        .status,
    ).toBe("dismissed");
  });

  test("rejects invalid status", () => {
    expect(() =>
      FeedPaperStatusSchema.parse({ ...validItem, status: "archived" }),
    ).toThrow();
  });
});

describe("PaperDetailSchema", () => {
  const validDetail = {
    id: "2403.12345",
    title: "A Paper",
    authors: ["Alice"],
    summary: "Summary",
    published: "2024-03-01T00:00:00Z",
    arxivUrl: "https://arxiv.org/abs/2403.12345",
    pdfUrl: null,
    categories: ["cs.LG"],
    similarity: null,
    action: { isSaved: false, isHidden: false, vote: 0 },
    related: [],
  };

  test("validates a detail with empty related", () => {
    const result = PaperDetailSchema.parse(validDetail);
    expect(result.related).toEqual([]);
  });

  test("validates a detail with related papers", () => {
    const related = {
      id: "2403.99999",
      title: "Related Paper",
      authors: ["Bob"],
      summary: "Related summary",
      published: "2024-03-02T00:00:00Z",
      arxivUrl: "https://arxiv.org/abs/2403.99999",
      pdfUrl: null,
      categories: ["cs.LG"],
      similarity: 0.87,
      action: { isSaved: false, isHidden: false, vote: 0 },
    };
    const result = PaperDetailSchema.parse({
      ...validDetail,
      related: [related],
    });
    expect(result.related).toHaveLength(1);
    expect(result.related[0]!.similarity).toBe(0.87);
  });
});
