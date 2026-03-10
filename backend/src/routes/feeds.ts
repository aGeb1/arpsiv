import { and, desc, eq, sql } from "drizzle-orm";
import { Elysia, t } from "elysia";
import {
  feedItems,
  feeds,
  paperActions,
  papers as papersTable,
} from "../db/schema";
import { db } from "../db/utils";
import {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  normalizeUserId,
  rowToPaperListItem,
} from "../utils";

export const feedRoutes = new Elysia()
  .get(
    "/feeds",
    async ({ query }) => {
      const userId = normalizeUserId(query.userId);
      const results = await db
        .select()
        .from(feeds)
        .where(eq(feeds.userId, userId))
        .orderBy(desc(feeds.createdAt));
      return { feeds: results };
    },
    {
      query: t.Object({
        userId: t.Optional(t.String()),
      }),
    },
  )
  .post(
    "/feeds",
    async ({ body }) => {
      const userId = normalizeUserId(body.userId);
      const id = crypto.randomUUID();

      const [newFeed] = await db
        .insert(feeds)
        .values({
          id,
          userId,
          name: body.name,
          query: body.query,
          category: body.category,
        })
        .returning();

      // Backfill existing papers into the new feed
      const allPapers = await db.select().from(papersTable);
      const feedItemsToInsert = [];

      for (const paper of allPapers) {
        let matches = true;

        // Use the same matching logic as the fetcher
        if (body.category && !paper.categories.includes(body.category)) {
          matches = false;
        }

        if (matches && body.query) {
          const q = body.query.toLowerCase();
          const inTitle = paper.title.toLowerCase().includes(q);
          const inSummary = paper.summary.toLowerCase().includes(q);
          const inAuthors = paper.authors.toLowerCase().includes(q);
          if (!inTitle && !inSummary && !inAuthors) {
            matches = false;
          }
        }

        if (matches) {
          feedItemsToInsert.push({
            feedId: id,
            paperId: paper.id,
            status: "new",
          });
        }
      }

      if (feedItemsToInsert.length > 0) {
        // Insert in batches if there are many matches
        await db
          .insert(feedItems)
          .values(feedItemsToInsert)
          .onConflictDoNothing();
      }

      return { feed: newFeed, matchedCount: feedItemsToInsert.length };
    },
    {
      body: t.Object({
        userId: t.Optional(t.String()),
        name: t.String(),
        query: t.Optional(t.String()),
        category: t.Optional(t.String()),
      }),
    },
  )
  .delete(
    "/feeds/:id",
    async ({ params, query }) => {
      const userId = normalizeUserId(query.userId);
      await db
        .delete(feeds)
        .where(and(eq(feeds.id, params.id), eq(feeds.userId, userId)));
      return { success: true };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      query: t.Object({
        userId: t.Optional(t.String()),
      }),
    },
  )
  .get(
    "/feeds/:id/papers",
    async ({ params, query }) => {
      const userId = normalizeUserId(query.userId);
      const status = query.status ?? "new";
      const limit = Math.min(
        Math.max(query.limit ?? DEFAULT_LIMIT, 1),
        MAX_LIMIT,
      );
      const offset = Math.max(query.offset ?? 0, 0);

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
          feedItemId: feedItems.id,
          feedStatus: feedItems.status,
        })
        .from(feedItems)
        .innerJoin(papersTable, eq(feedItems.paperId, papersTable.id))
        .leftJoin(
          paperActions,
          and(
            eq(paperActions.paperId, papersTable.id),
            eq(paperActions.userId, userId),
          ),
        )
        .innerJoin(feeds, eq(feedItems.feedId, feeds.id))
        .where(
          and(
            eq(feeds.id, params.id),
            eq(feeds.userId, userId),
            eq(feedItems.status, status),
          ),
        )
        .orderBy(desc(papersTable.published), desc(papersTable.createdAt))
        .limit(limit + 1)
        .offset(offset);

      const hasMore = rows.length > limit;
      const slicedRows = hasMore ? rows.slice(0, limit) : rows;

      return {
        results: slicedRows.map((row) => rowToPaperListItem(row, false)),
        hasMore,
        nextOffset: offset + slicedRows.length,
      };
    },
    {
      params: t.Object({
        id: t.String(),
      }),
      query: t.Object({
        userId: t.Optional(t.String()),
        status: t.Optional(
          t.Union([
            t.Literal("new"),
            t.Literal("seen"),
            t.Literal("dismissed"),
          ]),
        ),
        limit: t.Optional(t.Number()),
        offset: t.Optional(t.Number()),
      }),
    },
  )
  .post(
    "/feeds/:id/papers/:paperId/status",
    async ({ params, body, query }) => {
      const userId = normalizeUserId(query.userId);

      // Ensure the feed belongs to the user
      const [feed] = await db
        .select()
        .from(feeds)
        .where(and(eq(feeds.id, params.id), eq(feeds.userId, userId)))
        .limit(1);

      if (!feed) {
        throw new Error("Feed not found");
      }

      await db
        .update(feedItems)
        .set({ status: body.status, updatedAt: new Date() })
        .where(
          and(
            eq(feedItems.feedId, params.id),
            eq(feedItems.paperId, params.paperId),
          ),
        );

      return { success: true };
    },
    {
      params: t.Object({
        id: t.String(),
        paperId: t.String(),
      }),
      body: t.Object({
        status: t.Union([
          t.Literal("new"),
          t.Literal("seen"),
          t.Literal("dismissed"),
        ]),
      }),
      query: t.Object({
        userId: t.Optional(t.String()),
      }),
    },
  );
