import { cors } from "@elysiajs/cors";
import { and, desc, eq, ilike, isNull, or, sql, type SQL } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { z } from "zod";
import { paperActions, papers as papersTable } from "./db/schema";
import { db, generateEmbedding, queryClientInstance } from "./db/utils";

const DEFAULT_USER_ID = "default";
const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 100;

const PaperActionStateSchema = z.object({
  isSaved: z.boolean(),
  isHidden: z.boolean(),
  vote: z.number().int().min(-1).max(1),
});

const PaperSchema = z.object({
  id: z.string(),
  title: z.string(),
  authors: z.array(z.string()),
  summary: z.string(),
  published: z.string(),
  arxivUrl: z.string(),
  pdfUrl: z.string().nullable(),
  categories: z.array(z.string()),
});

const PaperListItemSchema = PaperSchema.extend({
  similarity: z.number().nullable(),
  action: PaperActionStateSchema,
});

const CategoryStatSchema = z.object({
  name: z.string(),
  count: z.number().int().nonnegative(),
});

const PaperDetailSchema = PaperListItemSchema.extend({
  related: z.array(PaperListItemSchema),
});

export type PaperActionState = z.infer<typeof PaperActionStateSchema>;
export type Paper = z.infer<typeof PaperSchema>;
export type PaperListItem = z.infer<typeof PaperListItemSchema>;
export type PaperDetail = z.infer<typeof PaperDetailSchema>;
export type CategoryStat = z.infer<typeof CategoryStatSchema>;
export type QueryResult = PaperListItem;

function clampVote(vote: number): number {
  if (vote > 1) return 1;
  if (vote < -1) return -1;
  return vote;
}

function parseJsonStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter((item) => item.length > 0);
    }
  } catch {
    // Fall through to comma-separated fallback.
  }

  return raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function normalizeUserId(userId?: string): string {
  const trimmed = userId?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : DEFAULT_USER_ID;
}

function buildVectorLiteral(embedding: number[]): string {
  return `'[${embedding.join(",")}]'::vector`;
}

function rowToPaperListItem(
  row: {
    id: string;
    title: string;
    authors: string;
    summary: string;
    published: string;
    arxivUrl: string;
    pdfUrl: string | null;
    categories: string;
    similarity: number | null;
    isSaved: boolean | null;
    isHidden: boolean | null;
    vote: number | null;
  },
  includeSimilarity: boolean,
): PaperListItem {
  return PaperListItemSchema.parse({
    id: row.id,
    title: row.title,
    authors: parseJsonStringArray(row.authors),
    summary: row.summary,
    published: row.published,
    arxivUrl: row.arxivUrl,
    pdfUrl: row.pdfUrl,
    categories: parseJsonStringArray(row.categories),
    similarity:
      includeSimilarity && row.similarity !== null ? row.similarity : null,
    action: {
      isSaved: row.isSaved ?? false,
      isHidden: row.isHidden ?? false,
      vote: clampVote(row.vote ?? 0),
    },
  });
}

interface ListPapersOptions {
  q?: string;
  category?: string;
  sort?: "latest" | "relevant";
  limit?: number;
  offset?: number;
  userId?: string;
  includeHidden?: boolean;
  savedOnly?: boolean;
}

async function listPapers(options: ListPapersOptions): Promise<{
  results: PaperListItem[];
  hasMore: boolean;
  nextOffset: number;
}> {
  const q = options.q?.trim() ?? "";
  const category = options.category?.trim();
  const userId = normalizeUserId(options.userId);
  const sort = options.sort ?? (q.length > 0 ? "relevant" : "latest");
  const limit = Math.min(
    Math.max(options.limit ?? DEFAULT_LIMIT, 1),
    MAX_LIMIT,
  );
  const offset = Math.max(options.offset ?? 0, 0);
  const includeHidden = options.includeHidden ?? false;
  const savedOnly = options.savedOnly ?? false;

  let vectorLiteral: string | null = null;
  if (sort === "relevant" && q.length > 0) {
    const queryEmbedding = await generateEmbedding(q);
    if (queryEmbedding.length > 0) {
      vectorLiteral = buildVectorLiteral(queryEmbedding);
    }
  }

  const conditions: SQL<unknown>[] = [];

  if (q.length > 0 && vectorLiteral === null) {
    const match = `%${q}%`;
    conditions.push(
      sql`(
        ${ilike(papersTable.title, match)}
        OR ${ilike(papersTable.summary, match)}
        OR ${ilike(papersTable.authors, match)}
      )`,
    );
  }

  if (vectorLiteral !== null) {
    conditions.push(sql`${papersTable.summaryEmbedding} IS NOT NULL`);
  }

  if (category && category.length > 0) {
    conditions.push(sql`${papersTable.categories} LIKE ${`%"${category}"%`}`);
  }

  if (!includeHidden) {
    conditions.push(
      sql`(
        ${isNull(paperActions.isHidden)}
        OR ${eq(paperActions.isHidden, false)}
      )`,
    );
  }

  if (savedOnly) {
    conditions.push(eq(paperActions.isSaved, true));
  }

  const similaritySql =
    vectorLiteral !== null
      ? sql<number>`1 - (${papersTable.summaryEmbedding} <=> ${sql.raw(vectorLiteral)})`
      : sql<number | null>`NULL`;

  const rows = await db
    .select({
      id: papersTable.id,
      title: papersTable.title,
      authors: papersTable.authors,
      summary: papersTable.summary,
      published: papersTable.published,
      arxivUrl: papersTable.arxivUrl,
      pdfUrl: papersTable.pdfUrl,
      categories: papersTable.categories,
      similarity: similaritySql,
      isSaved: paperActions.isSaved,
      isHidden: paperActions.isHidden,
      vote: paperActions.vote,
    })
    .from(papersTable)
    .leftJoin(
      paperActions,
      and(
        eq(paperActions.paperId, papersTable.id),
        eq(paperActions.userId, userId),
      ),
    )
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(
      vectorLiteral !== null
        ? sql`${papersTable.summaryEmbedding} <=> ${sql.raw(vectorLiteral)}`
        : desc(papersTable.published),
      desc(papersTable.createdAt),
    )
    .limit(limit + 1)
    .offset(offset);

  const hasMore = rows.length > limit;
  const slicedRows = hasMore ? rows.slice(0, limit) : rows;

  return {
    results: slicedRows.map((row) =>
      rowToPaperListItem(row, vectorLiteral !== null),
    ),
    hasMore,
    nextOffset: offset + slicedRows.length,
  };
}

async function assertPaperExists(paperId: string): Promise<void> {
  const paper = await db
    .select({ id: papersTable.id })
    .from(papersTable)
    .where(eq(papersTable.id, paperId))
    .limit(1);

  if (paper.length === 0) {
    throw new Error("Paper not found");
  }
}

async function upsertPaperAction(params: {
  userId: string;
  paperId: string;
  saved?: boolean;
  hidden?: boolean;
  vote?: number;
}): Promise<PaperActionState> {
  const userId = normalizeUserId(params.userId);

  const existing = await db
    .select({
      isSaved: paperActions.isSaved,
      isHidden: paperActions.isHidden,
      vote: paperActions.vote,
    })
    .from(paperActions)
    .where(
      and(
        eq(paperActions.userId, userId),
        eq(paperActions.paperId, params.paperId),
      ),
    )
    .limit(1);

  const current = existing[0];

  const nextAction: PaperActionState = {
    isSaved: params.saved ?? current?.isSaved ?? false,
    isHidden: params.hidden ?? current?.isHidden ?? false,
    vote: clampVote(params.vote ?? current?.vote ?? 0),
  };

  await db
    .insert(paperActions)
    .values({
      userId,
      paperId: params.paperId,
      isSaved: nextAction.isSaved,
      isHidden: nextAction.isHidden,
      vote: nextAction.vote,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [paperActions.userId, paperActions.paperId],
      set: {
        isSaved: nextAction.isSaved,
        isHidden: nextAction.isHidden,
        vote: nextAction.vote,
        updatedAt: new Date(),
      },
    });

  return nextAction;
}

const app = new Elysia()
  .use(cors({ origin: true }))
  .get("/health", () => ({ status: "ok" }))
  .get("/categories", async () => {
    const rows = await db
      .select({ categories: papersTable.categories })
      .from(papersTable)
      .limit(5000);

    const counts = new Map<string, number>();
    for (const row of rows) {
      for (const category of parseJsonStringArray(row.categories)) {
        counts.set(category, (counts.get(category) ?? 0) + 1);
      }
    }

    const categories = Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 150)
      .map(([name, count]) => CategoryStatSchema.parse({ name, count }));

    return { categories };
  })
  .get(
    "/papers",
    async ({ query }) => {
      const { results, hasMore, nextOffset } = await listPapers(query);
      return {
        results,
        hasMore,
        nextOffset,
      };
    },
    {
      query: t.Object({
        q: t.Optional(t.String()),
        category: t.Optional(t.String()),
        sort: t.Optional(t.Union([t.Literal("latest"), t.Literal("relevant")])),
        limit: t.Optional(t.Number({ minimum: 1, maximum: MAX_LIMIT })),
        offset: t.Optional(t.Number({ minimum: 0 })),
        userId: t.Optional(t.String()),
        includeHidden: t.Optional(t.Boolean()),
        savedOnly: t.Optional(t.Boolean()),
      }),
    },
  )
  .get(
    "/papers/:id",
    async ({ params, query, set }) => {
      const userId = normalizeUserId(query.userId);

      const rows = await db
        .select({
          id: papersTable.id,
          title: papersTable.title,
          authors: papersTable.authors,
          summary: papersTable.summary,
          published: papersTable.published,
          arxivUrl: papersTable.arxivUrl,
          pdfUrl: papersTable.pdfUrl,
          categories: papersTable.categories,
          similarity: sql<number | null>`NULL`,
          isSaved: paperActions.isSaved,
          isHidden: paperActions.isHidden,
          vote: paperActions.vote,
        })
        .from(papersTable)
        .leftJoin(
          paperActions,
          and(
            eq(paperActions.paperId, papersTable.id),
            eq(paperActions.userId, userId),
          ),
        )
        .where(eq(papersTable.id, params.id))
        .limit(1);

      const row = rows[0];
      if (!row) {
        set.status = 404;
        return { error: "Paper not found" };
      }

      const relatedRows = await queryClientInstance<
        {
          id: string;
          title: string;
          authors: string;
          summary: string;
          published: string;
          arxivUrl: string;
          pdfUrl: string | null;
          categories: string;
          similarity: number | null;
          isSaved: boolean | null;
          isHidden: boolean | null;
          vote: number | null;
        }[]
      >`
        SELECT
          p.id,
          p.title,
          p.authors,
          p.summary,
          p.published,
          p.arxiv_url AS "arxivUrl",
          p.pdf_url AS "pdfUrl",
          p.categories,
          1 - (p.summary_embedding <=> src.summary_embedding) AS similarity,
          pa.is_saved AS "isSaved",
          pa.is_hidden AS "isHidden",
          pa.vote
        FROM papers AS src
        JOIN papers AS p ON p.id <> src.id
        LEFT JOIN paper_actions AS pa
          ON pa.paper_id = p.id
         AND pa.user_id = ${userId}
        WHERE src.id = ${params.id}
          AND src.summary_embedding IS NOT NULL
          AND p.summary_embedding IS NOT NULL
          AND (pa.is_hidden IS NULL OR pa.is_hidden = false)
        ORDER BY p.summary_embedding <=> src.summary_embedding
        LIMIT 6
      `;

      const detail = PaperDetailSchema.parse({
        ...rowToPaperListItem(row, false),
        related: relatedRows.map((relatedRow) =>
          rowToPaperListItem(relatedRow, true),
        ),
      });

      return { paper: detail };
    },
    {
      query: t.Object({
        userId: t.Optional(t.String()),
      }),
      params: t.Object({
        id: t.String(),
      }),
    },
  )
  .post(
    "/papers/:id/action",
    async ({ params, body, set }) => {
      try {
        await assertPaperExists(params.id);

        if (
          body.saved === undefined &&
          body.hidden === undefined &&
          body.vote === undefined
        ) {
          set.status = 400;
          return {
            error: "At least one of 'saved', 'hidden', or 'vote' is required",
          };
        }

        const action = await upsertPaperAction({
          userId: normalizeUserId(body.userId),
          paperId: params.id,
          saved: body.saved,
          hidden: body.hidden,
          vote: body.vote,
        });

        return { action };
      } catch (error) {
        set.status = 404;
        return { error: String(error) };
      }
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        userId: t.Optional(t.String()),
        saved: t.Optional(t.Boolean()),
        hidden: t.Optional(t.Boolean()),
        vote: t.Optional(t.Number({ minimum: -1, maximum: 1 })),
      }),
    },
  )
  .post(
    "/papers/:id/save",
    async ({ params, body }) => {
      await assertPaperExists(params.id);
      const action = await upsertPaperAction({
        userId: normalizeUserId(body.userId),
        paperId: params.id,
        saved: body.saved,
      });
      return { action };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        userId: t.Optional(t.String()),
        saved: t.Boolean(),
      }),
    },
  )
  .post(
    "/papers/:id/hide",
    async ({ params, body }) => {
      await assertPaperExists(params.id);
      const action = await upsertPaperAction({
        userId: normalizeUserId(body.userId),
        paperId: params.id,
        hidden: body.hidden,
      });
      return { action };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        userId: t.Optional(t.String()),
        hidden: t.Boolean(),
      }),
    },
  )
  .post(
    "/papers/:id/vote",
    async ({ params, body }) => {
      await assertPaperExists(params.id);
      const action = await upsertPaperAction({
        userId: normalizeUserId(body.userId),
        paperId: params.id,
        vote: body.vote,
      });
      return { action };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      body: t.Object({
        userId: t.Optional(t.String()),
        vote: t.Number({ minimum: -1, maximum: 1 }),
      }),
    },
  )
  .get(
    "/search",
    async ({ query }) => {
      const { results } = await listPapers({
        q: query.q,
        sort: "relevant",
        limit: query.limit,
        userId: query.userId,
      });

      return {
        error: null,
        results,
      };
    },
    {
      query: t.Object({
        q: t.String(),
        limit: t.Optional(t.Number({ minimum: 1, maximum: MAX_LIMIT })),
        userId: t.Optional(t.String()),
      }),
    },
  );

app.listen(3000, () => {
  console.log("API running at http://localhost:3000");
  console.log("GET /papers - Feed endpoint with filters");
  console.log("GET /papers/:id - Paper detail + related papers");
  console.log("POST /papers/:id/action - Save/hide/vote state updates");
  console.log("GET /categories - Category counts");
  console.log("GET /search - Vector search");
  console.log("GET /health - Health check");
});

export type App = typeof app;
