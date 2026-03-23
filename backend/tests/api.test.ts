import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { treaty } from "@elysiajs/eden";

// We need to import the app, but it calls app.listen() at module level.
// We'll test by starting the server and hitting it via HTTP instead.

const API_BASE = "http://localhost:3000";

// These tests require the backend to be running and a populated database.
// They are integration tests that verify API contract and response shapes.

describe("API Integration — Health", () => {
  test("GET /health returns ok", async () => {
    const res = await fetch(`${API_BASE}/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
  });
});

describe("API Integration — Categories", () => {
  test("GET /categories returns an array of categories", async () => {
    const res = await fetch(`${API_BASE}/categories`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("categories");
    expect(Array.isArray(body.categories)).toBe(true);
    if (body.categories.length > 0) {
      expect(body.categories[0]).toHaveProperty("name");
      expect(body.categories[0]).toHaveProperty("count");
      expect(typeof body.categories[0].name).toBe("string");
      expect(typeof body.categories[0].count).toBe("number");
    }
  });
});

describe("API Integration — Papers", () => {
  test("GET /papers returns results array with pagination", async () => {
    const res = await fetch(`${API_BASE}/papers?limit=5`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("results");
    expect(Array.isArray(body.results)).toBe(true);
    expect(body).toHaveProperty("hasMore");
    expect(body).toHaveProperty("nextOffset");
  });

  test("GET /papers results have correct shape", async () => {
    const res = await fetch(`${API_BASE}/papers?limit=1`);
    const body = await res.json();
    if (body.results.length > 0) {
      const paper = body.results[0];
      expect(paper).toHaveProperty("id");
      expect(paper).toHaveProperty("title");
      expect(paper).toHaveProperty("authors");
      expect(paper).toHaveProperty("summary");
      expect(paper).toHaveProperty("published");
      expect(paper).toHaveProperty("arxivUrl");
      expect(paper).toHaveProperty("categories");
      expect(paper).toHaveProperty("action");
      expect(Array.isArray(paper.authors)).toBe(true);
      expect(Array.isArray(paper.categories)).toBe(true);
      expect(paper.action).toHaveProperty("isSaved");
      expect(paper.action).toHaveProperty("isHidden");
      expect(paper.action).toHaveProperty("vote");
    }
  });

  test("GET /papers respects limit parameter", async () => {
    const res = await fetch(`${API_BASE}/papers?limit=3`);
    const body = await res.json();
    expect(body.results.length).toBeLessThanOrEqual(3);
  });

  test("GET /papers with category filter", async () => {
    const res = await fetch(`${API_BASE}/papers?category=cs.LG&limit=5`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.results)).toBe(true);
  });

  test("GET /papers/:id returns 404 for nonexistent paper", async () => {
    const res = await fetch(`${API_BASE}/papers/nonexistent-id-12345`);
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toHaveProperty("error");
  });

  test("GET /papers/:id returns paper detail with related", async () => {
    // First get a real paper ID
    const listRes = await fetch(`${API_BASE}/papers?limit=1`);
    const listBody = await listRes.json();
    if (listBody.results.length === 0) return; // skip if no papers

    const paperId = listBody.results[0].id;
    const res = await fetch(`${API_BASE}/papers/${paperId}`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("paper");
    expect(body.paper).toHaveProperty("related");
    expect(Array.isArray(body.paper.related)).toBe(true);
  });
});

describe("API Integration — Search", () => {
  test("GET /search requires q parameter", async () => {
    const res = await fetch(`${API_BASE}/search`);
    // Elysia should return a validation error
    expect(res.status).not.toBe(200);
  });

  test("GET /search returns results", async () => {
    const res = await fetch(`${API_BASE}/search?q=learning`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("results");
    expect(Array.isArray(body.results)).toBe(true);
  });
});

describe("API Integration — Actions", () => {
  test("POST /papers/:id/action rejects with no action fields", async () => {
    // Get a real paper ID first
    const listRes = await fetch(`${API_BASE}/papers?limit=1`);
    const listBody = await listRes.json();
    if (listBody.results.length === 0) return;

    const paperId = listBody.results[0].id;
    const res = await fetch(`${API_BASE}/papers/${paperId}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "test-user" }),
    });
    expect(res.status).toBe(400);
  });

  test("POST /papers/:id/action saves a paper", async () => {
    const listRes = await fetch(`${API_BASE}/papers?limit=1`);
    const listBody = await listRes.json();
    if (listBody.results.length === 0) return;

    const paperId = listBody.results[0].id;
    const res = await fetch(`${API_BASE}/papers/${paperId}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "test-user", saved: true }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("action");
    expect(body.action.isSaved).toBe(true);
  });

  test("POST /papers/:id/action on nonexistent paper returns 404", async () => {
    const res = await fetch(`${API_BASE}/papers/nonexistent-id/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "test-user", saved: true }),
    });
    expect(res.status).toBe(404);
  });

  test("POST /papers/:id/save toggles save state", async () => {
    const listRes = await fetch(`${API_BASE}/papers?limit=1`);
    const listBody = await listRes.json();
    if (listBody.results.length === 0) return;

    const paperId = listBody.results[0].id;

    // Save
    const saveRes = await fetch(`${API_BASE}/papers/${paperId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "test-user-toggle", saved: true }),
    });
    expect(saveRes.status).toBe(200);
    const saveBody = await saveRes.json();
    expect(saveBody.action.isSaved).toBe(true);

    // Unsave
    const unsaveRes = await fetch(`${API_BASE}/papers/${paperId}/save`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "test-user-toggle", saved: false }),
    });
    expect(unsaveRes.status).toBe(200);
    const unsaveBody = await unsaveRes.json();
    expect(unsaveBody.action.isSaved).toBe(false);
  });

  test("POST /papers/:id/vote sets vote value", async () => {
    const listRes = await fetch(`${API_BASE}/papers?limit=1`);
    const listBody = await listRes.json();
    if (listBody.results.length === 0) return;

    const paperId = listBody.results[0].id;
    const res = await fetch(`${API_BASE}/papers/${paperId}/vote`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "test-voter", vote: 1 }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.action.vote).toBe(1);
  });
});

describe("API Integration — Feeds", () => {
  let testFeedId: string | null = null;

  test("GET /feeds returns feeds array", async () => {
    const res = await fetch(`${API_BASE}/feeds?userId=test-feed-user`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("feeds");
    expect(Array.isArray(body.feeds)).toBe(true);
  });

  test("POST /feeds creates a new feed", async () => {
    const res = await fetch(`${API_BASE}/feeds`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "test-feed-user",
        name: "Test Feed",
        query: "transformer",
        category: "cs.LG",
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("feed");
    expect(body.feed.name).toBe("Test Feed");
    expect(body.feed).toHaveProperty("configYaml");
    expect(typeof body.feed.configYaml).toBe("string");
    expect(body).toHaveProperty("matchedCount");
    testFeedId = body.feed.id;
  });

  test("POST /feeds supports YAML-only creation", async () => {
    const res = await fetch(`${API_BASE}/feeds`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "test-feed-user",
        configYaml: "name: YAML Feed\nquery: retrieval\ncategory: cs.IR\n",
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.feed.name).toBe("YAML Feed");
    expect(body.feed.query).toBe("retrieval");
    expect(body.feed.category).toBe("cs.IR");
    expect(body.feed.configYaml).toContain("name:");

    // cleanup yaml-only test feed
    await fetch(`${API_BASE}/feeds/${body.feed.id}?userId=test-feed-user`, {
      method: "DELETE",
    });
  });

  test("POST /feeds rejects malformed YAML", async () => {
    const res = await fetch(`${API_BASE}/feeds`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: "test-feed-user",
        configYaml: "name: [broken",
      }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toHaveProperty("error");
  });

  test("GET /feeds/:id/papers returns papers for feed", async () => {
    if (!testFeedId) return;
    const res = await fetch(
      `${API_BASE}/feeds/${testFeedId}/papers?userId=test-feed-user`,
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("results");
    expect(Array.isArray(body.results)).toBe(true);
    expect(body).toHaveProperty("hasMore");
  });

  test("PUT /feeds/:id updates feed from YAML", async () => {
    if (!testFeedId) return;

    const res = await fetch(`${API_BASE}/feeds/${testFeedId}?userId=test-feed-user`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        configYaml: "name: Updated Feed\nquery: graph\ncategory: cs.LG\n",
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.feed.name).toBe("Updated Feed");
    expect(body.feed.query).toBe("graph");
    expect(body.feed.category).toBe("cs.LG");
    expect(body.feed.configYaml).toContain("name:");
    expect(typeof body.matchedCount).toBe("number");
  });

  test("PUT /feeds/:id rejects schema-invalid YAML", async () => {
    if (!testFeedId) return;

    const res = await fetch(`${API_BASE}/feeds/${testFeedId}?userId=test-feed-user`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        configYaml: "query: no-name\n",
      }),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toHaveProperty("error");
  });

  test("POST /feeds/:id/papers/:paperId/status updates status", async () => {
    if (!testFeedId) return;

    // Get papers in this feed
    const papersRes = await fetch(
      `${API_BASE}/feeds/${testFeedId}/papers?userId=test-feed-user&status=new`,
    );
    const papersBody = await papersRes.json();
    if (papersBody.results.length === 0) return;

    const paperId = papersBody.results[0].id;
    const res = await fetch(
      `${API_BASE}/feeds/${testFeedId}/papers/${paperId}/status?userId=test-feed-user`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "seen" }),
      },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
  });

  test("DELETE /feeds/:id deletes the feed", async () => {
    if (!testFeedId) return;
    const res = await fetch(
      `${API_BASE}/feeds/${testFeedId}?userId=test-feed-user`,
      { method: "DELETE" },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);

    // Verify it's gone
    const listRes = await fetch(`${API_BASE}/feeds?userId=test-feed-user`);
    const listBody = await listRes.json();
    const found = listBody.feeds.find(
      (f: { id: string }) => f.id === testFeedId,
    );
    expect(found).toBeUndefined();
  });
});
