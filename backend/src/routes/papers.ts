import { and, desc, eq, ilike, isNull, type SQL, sql } from "drizzle-orm";
import { Elysia, t } from "elysia";
import { paperActions, papers as papersTable } from "../db/schema";
import { db, generateEmbedding, queryClientInstance } from "../db/utils";
import { PaperDetailSchema, type PaperListItem } from "../types";
import {
  buildVectorLiteral,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  normalizeUserId,
  rowToPaperListItem,
} from "../utils";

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

/**
 * Core logic for fetching and filtering papers.
 * Handles vector search, text search, category filtering, and pagination.
 */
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

export const paperRoutes = new Elysia()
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
