import { cors } from "@elysiajs/cors";
import { sql } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { z } from "zod";
import { papers as papersTable } from "./db/schema";
import { db, generateEmbedding } from "./db/utils";

const QueryResultSchema = z.object({
  title: z.string(),
  authors: z.string(),
  summary: z.string(),
  published: z.string(),
  arxivUrl: z.string(),
  pdfUrl: z.string(),
  categories: z.string(),
  similarity: z.number(),
});

export type QueryResult = z.infer<typeof QueryResultSchema>;

const app = new Elysia()
  .use(cors({ origin: true }))
  // Health check
  .get("/health", () => ({ status: "ok" }))
  // Search endpoint
  .get(
    "/search",
    async ({ query }) => {
      const { q, limit = 10 } = query;
      const searchText = (q || "").toString().trim();

      if (!searchText) {
        return {
          error: "Missing query parameter 'q'",
          results: [],
        };
      }

      try {
        const queryEmbedding = await generateEmbedding(searchText);

        if (!queryEmbedding || queryEmbedding.length === 0) {
          return {
            error: "Failed to generate embedding for query",
            results: [],
          };
        }

        const results = await db
          .select({
            id: papersTable.id,
            title: papersTable.title,
            authors: papersTable.authors,
            summary: papersTable.summary,
            published: papersTable.published,
            arxivUrl: papersTable.arxivUrl,
            pdfUrl: papersTable.pdfUrl,
            categories: papersTable.categories,
            similarity: sql<number>`1 - (summary_embedding <=> ${sql.raw(
              `'[${queryEmbedding.join(",")}]'::vector`,
            )})`,
          })
          .from(papersTable)
          .orderBy(
            sql`summary_embedding <=> ${sql.raw(
              `'[${queryEmbedding.join(",")}]'::vector`,
            )}`,
          )
          .limit(limit as number);

        const transformedResults = results.map((result) =>
          QueryResultSchema.parse(result),
        );

        return {
          error: null,
          results: transformedResults,
        };
      } catch (error) {
        console.error("Search error:", error);
        return {
          error: String(error),
          results: [],
        };
      }
    },
    {
      query: t.Object({
        q: t.String(),
        limit: t.Optional(t.Number()),
      }),
    },
  );

app.listen(3000, () => {
  console.log("API running at http://localhost:3000");
  console.log("GET /search - Vector search papers");
  console.log("GET /health - Health check");
});

export type App = typeof app;
